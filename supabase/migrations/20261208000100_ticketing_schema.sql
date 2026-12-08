begin;

create schema ticketing_private;
revoke all on schema ticketing_private from public, anon, authenticated, service_role;

create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  description text not null,
  venue text not null,
  screening_room text not null,
  city text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  time_zone text not null default 'Europe/Amsterdam',
  capacity integer not null check (capacity between 1 and 56),
  ticket_price_cents integer not null check (ticket_price_cents > 0),
  currency text not null default 'EUR' check (currency = 'EUR'),
  sales_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key,
  event_id uuid not null references public.events (id),
  order_number bigint generated always as identity unique,
  purchaser_name text not null check (
    char_length(purchaser_name) <= 120 and purchaser_name ~ '[^[:space:]]'
  ),
  purchaser_email text not null check (
    char_length(purchaser_email) <= 254 and purchaser_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  quantity integer not null check (quantity between 1 and 56),
  unit_price_cents integer not null check (unit_price_cents > 0),
  total_amount_cents integer generated always as (quantity * unit_price_cents) stored,
  currency text not null check (currency = 'EUR'),
  payment_status text not null default 'pending' check (
    payment_status in ('pending', 'processing', 'paid', 'failed', 'expired', 'cancelled', 'refunded')
  ),
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  reservation_expires_at timestamptz not null,
  paid_at timestamptz,
  terms_version text not null check (char_length(btrim(terms_version)) between 1 and 80),
  privacy_version text not null check (char_length(btrim(privacy_version)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, event_id),
  check ((paid_at is not null) = (payment_status in ('paid', 'refunded')))
);

create table public.order_attendees (
  order_id uuid not null references public.orders (id) on delete cascade,
  position integer not null check (position between 1 and 56),
  full_name text not null check (char_length(full_name) <= 120 and full_name ~ '[^[:space:]]'),
  primary key (order_id, position)
);

create table public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) <= 120 and full_name ~ '[^[:space:]]'),
  role text not null default 'admin' check (role in ('admin', 'check_in')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  event_id uuid not null,
  attendee_position integer not null,
  ticket_number bigint generated always as identity unique,
  secure_qr_token_hash bytea not null unique check (octet_length(secure_qr_token_hash) = 32),
  encrypted_qr_token bytea,
  ticket_status text not null default 'valid' check (ticket_status in ('valid', 'checked_in', 'cancelled')),
  checked_in_at timestamptz,
  checked_in_by uuid references public.admin_users (user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, attendee_position),
  foreign key (order_id, event_id) references public.orders (id, event_id),
  foreign key (order_id, attendee_position) references public.order_attendees (order_id, position),
  check (ticket_status <> 'checked_in' or checked_in_at is not null),
  check (ticket_status <> 'valid' or (checked_in_at is null and checked_in_by is null)),
  check (checked_in_by is null or checked_in_at is not null)
);

create table public.scan_logs (
  id bigint generated always as identity primary key,
  ticket_id uuid references public.tickets (id) on delete set null,
  scanned_by uuid references public.admin_users (user_id) on delete set null,
  operation text not null check (operation in ('scan', 'manual_check_in', 'correction')),
  scan_result text not null check (scan_result in ('accepted', 'duplicate', 'invalid', 'corrected')),
  previous_status text check (previous_status in ('valid', 'checked_in', 'cancelled')),
  resulting_status text check (resulting_status in ('valid', 'checked_in', 'cancelled')),
  reason text check (char_length(reason) <= 500),
  scanned_at timestamptz not null default now()
);

create table public.processed_webhook_events (
  stripe_event_id text primary key,
  event_type text not null,
  order_id uuid references public.orders (id),
  result text not null,
  processed_at timestamptz not null default now()
);

create table public.email_delivery (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  message_kind text not null check (message_kind in ('confirmation', 'resend')),
  delivery_status text not null default 'queued' check (
    delivery_status in ('queued', 'sending', 'sent', 'delivered', 'failed')
  ),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  next_attempt_at timestamptz not null default now(),
  provider_reference text unique,
  last_error_code text check (char_length(last_error_code) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index orders_event_status_idx on public.orders (event_id, payment_status);
create index orders_pending_expiry_idx on public.orders (reservation_expires_at)
  where payment_status in ('pending', 'processing');
create index tickets_event_status_idx on public.tickets (event_id, ticket_status);
create index tickets_checked_in_by_idx on public.tickets (checked_in_by);
create index scan_logs_ticket_time_idx on public.scan_logs (ticket_id, scanned_at desc);
create index scan_logs_scanned_by_idx on public.scan_logs (scanned_by);
create index processed_webhook_events_order_idx on public.processed_webhook_events (order_id);
create index email_delivery_order_idx on public.email_delivery (order_id);
create index email_delivery_queue_idx on public.email_delivery (next_attempt_at)
  where delivery_status in ('queued', 'failed');
create unique index email_delivery_one_confirmation_idx on public.email_delivery (order_id)
  where message_kind = 'confirmation';

create function ticketing_private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

revoke all on function ticketing_private.touch_updated_at() from public, anon, authenticated, service_role;

create trigger events_updated_at before update on public.events
  for each row execute function ticketing_private.touch_updated_at();
create trigger orders_updated_at before update on public.orders
  for each row execute function ticketing_private.touch_updated_at();
create trigger tickets_updated_at before update on public.tickets
  for each row execute function ticketing_private.touch_updated_at();
create trigger email_delivery_updated_at before update on public.email_delivery
  for each row execute function ticketing_private.touch_updated_at();

alter table public.events enable row level security;
alter table public.orders enable row level security;
alter table public.order_attendees enable row level security;
alter table public.admin_users enable row level security;
alter table public.tickets enable row level security;
alter table public.scan_logs enable row level security;
alter table public.processed_webhook_events enable row level security;
alter table public.email_delivery enable row level security;

-- RLS defaults to denial. All application writes go through explicitly granted RPCs.
revoke all on public.events, public.orders, public.order_attendees, public.admin_users,
  public.tickets, public.scan_logs, public.processed_webhook_events, public.email_delivery
  from public, anon, authenticated, service_role;
grant select on public.events, public.orders, public.order_attendees, public.admin_users,
  public.tickets, public.scan_logs, public.processed_webhook_events, public.email_delivery
  to service_role;

revoke all on sequence public.orders_order_number_seq, public.tickets_ticket_number_seq,
  public.scan_logs_id_seq from public, anon, authenticated, service_role;

insert into public.events (
  slug, title, description, venue, screening_room, city, starts_at, ends_at,
  time_zone, capacity, ticket_price_cents, currency, sales_enabled
) values (
  'nanegenmaanden', 'Documentairepremière NaNegenMaanden',
  'NaNegenMaanden is een documentaire die aandacht vraagt voor postnatale depressie. Door persoonlijke verhalen en verschillende perspectieven zichtbaar te maken, willen we bijdragen aan meer begrip, herkenning en openheid rondom mentale gezondheid na de bevalling.',
  'LAB111', 'LAB2', 'Amsterdam', '2027-01-06T18:30:00+01:00', '2027-01-06T20:30:00+01:00',
  'Europe/Amsterdam', 56, 800, 'EUR', false
);

commit;
