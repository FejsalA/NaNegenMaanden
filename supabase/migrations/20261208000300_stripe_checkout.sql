begin;

alter table public.orders
  add column stripe_creation_attempts integer not null default 0 check (stripe_creation_attempts >= 0),
  add column checkout_checked_at timestamptz;

create table ticketing_private.checkout_rate_limits (
  scope_hash text not null,
  window_start timestamptz not null,
  request_count integer not null,
  primary key (scope_hash, window_start)
);

alter table ticketing_private.checkout_rate_limits enable row level security;
revoke all on ticketing_private.checkout_rate_limits from public, anon, authenticated, service_role;

create function ticketing_private.take_checkout_rate_limit(p_scope_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_window timestamptz := date_bin(interval '5 minutes', clock_timestamp(), '2000-01-01T00:00:00Z'::timestamptz);
begin
  if p_scope_hash is null or p_scope_hash !~ '^[a-f0-9]{64}$' then
    raise exception using errcode = '22023', message = 'invalid_rate_limit_scope';
  end if;

  delete from ticketing_private.checkout_rate_limits where window_start < current_window - interval '1 hour';
  insert into ticketing_private.checkout_rate_limits as current_limit (scope_hash, window_start, request_count)
  values (p_scope_hash, current_window, 1)
  on conflict (scope_hash, window_start) do update
  set request_count = current_limit.request_count + 1
  where current_limit.request_count < 15;
  return found;
end;
$$;

create function public.take_checkout_rate_limit(p_scope_hash text)
returns boolean
language sql
set search_path = ''
as $$ select ticketing_private.take_checkout_rate_limit(p_scope_hash); $$;

create function ticketing_private.claim_stripe_creation(p_order_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  attempts integer;
begin
  update public.orders as o
  set stripe_creation_attempts = o.stripe_creation_attempts + 1
  where o.id = p_order_id and o.stripe_checkout_session_id is null and o.payment_status = 'pending'
    and o.stripe_creation_attempts < 5
    and o.reservation_expires_at > clock_timestamp() + interval '31 minutes'
  returning o.stripe_creation_attempts into attempts;

  return attempts;
end;
$$;

create function public.claim_stripe_creation(p_order_id uuid)
returns integer
language sql
set search_path = ''
as $$ select ticketing_private.claim_stripe_creation(p_order_id); $$;

create function public.checkout_availability(p_event_slug text)
returns table (capacity integer, available_tickets integer, sales_open boolean, unit_price_cents integer, sold_out boolean)
language sql
stable
set search_path = ''
as $$
  select a.capacity, a.available_tickets, a.sales_open, a.unit_price_cents,
    a.capacity <= coalesce((
      select sum(o.quantity) from public.orders as o
      join public.events as e on e.id = o.event_id
      where e.slug = p_event_slug and o.payment_status in ('paid', 'refunded')
    ), 0)
  from public.ticket_availability(p_event_slug) as a;
$$;

create function ticketing_private.sync_stripe_checkout(
  p_order_id uuid, p_session_id text, p_payment_intent_id text, p_state text,
  p_quantity integer, p_unit_price_cents integer, p_total_cents integer, p_currency text,
  p_expires_at timestamptz, p_event_id text, p_event_type text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  order_row public.orders;
  outcome text;
begin
  if p_state is null or p_state not in ('open', 'processing', 'paid', 'failed', 'expired', 'not_created', 'creation_rejected')
      or (p_event_id is null) <> (p_event_type is null) then
    raise exception using errcode = '22023', message = 'invalid_checkout_state';
  end if;

  -- Keep the lock order shared with reservation: event first, then order.
  update public.events as e set updated_at = clock_timestamp()
  where e.id = (select o.event_id from public.orders as o where o.id = p_order_id);
  select o.* into order_row from public.orders as o where o.id = p_order_id for update;
  if not found then
    return 'unknown';
  end if;

  if p_event_id is not null and exists (
    select 1 from public.processed_webhook_events as w where w.stripe_event_id = p_event_id
  ) then
    return order_row.payment_status;
  end if;

  if p_state in ('not_created', 'creation_rejected') then
    if order_row.payment_status = 'pending' and order_row.stripe_checkout_session_id is null
      and (
        (p_state = 'not_created' and order_row.stripe_creation_attempts = 0
          and order_row.reservation_expires_at <= clock_timestamp())
        or (p_state = 'creation_rejected' and order_row.stripe_creation_attempts = 1)
      ) then
      outcome := case when p_state = 'not_created' then 'expired' else 'failed' end;
      update public.orders set payment_status = outcome where id = p_order_id;
      return outcome;
    end if;
    return order_row.payment_status;
  end if;

  if p_session_id is null or p_session_id !~ '^cs_test_[a-zA-Z0-9]+$'
    or (order_row.stripe_checkout_session_id is not null and order_row.stripe_checkout_session_id <> p_session_id)
    or (order_row.stripe_payment_intent_id is not null and p_payment_intent_id is not null
      and order_row.stripe_payment_intent_id <> p_payment_intent_id)
    or (p_state in ('paid', 'processing', 'failed') and p_payment_intent_id is null)
    or p_quantity is distinct from order_row.quantity
    or p_unit_price_cents is distinct from order_row.unit_price_cents
    or p_total_cents is distinct from order_row.total_amount_cents
    or p_currency is distinct from order_row.currency
    or p_expires_at is null then
    raise exception using errcode = 'PT409', message = 'checkout_session_mismatch';
  end if;

  outcome := order_row.payment_status;
  if outcome in ('pending', 'processing') and p_state <> 'open' then
    -- Expiration of the Checkout page never releases an in-flight payment.
    if outcome = 'pending' or p_state <> 'expired' then
      outcome := p_state;
    end if;
  elsif outcome in ('expired', 'failed', 'cancelled') and p_state = 'paid' then
    raise exception using errcode = 'PT409', message = 'payment_requires_reconciliation';
  end if;

  update public.orders as o set
    stripe_checkout_session_id = p_session_id,
    stripe_payment_intent_id = coalesce(p_payment_intent_id, o.stripe_payment_intent_id),
    reservation_expires_at = case when o.stripe_checkout_session_id is null then p_expires_at else o.reservation_expires_at end,
    payment_status = outcome,
    paid_at = case when outcome = 'paid' then coalesce(o.paid_at, clock_timestamp()) else o.paid_at end,
    checkout_checked_at = clock_timestamp()
  where o.id = p_order_id;

  if p_event_id is not null then
    insert into public.processed_webhook_events (stripe_event_id, event_type, order_id, result)
    values (p_event_id, p_event_type, p_order_id, outcome);
  end if;
  return outcome;
end;
$$;

create function public.sync_stripe_checkout(
  p_order_id uuid, p_session_id text, p_payment_intent_id text, p_state text,
  p_quantity integer, p_unit_price_cents integer, p_total_cents integer, p_currency text,
  p_expires_at timestamptz, p_event_id text, p_event_type text
)
returns text
language sql
set search_path = ''
as $$
  select ticketing_private.sync_stripe_checkout(
    p_order_id, p_session_id, p_payment_intent_id, p_state, p_quantity, p_unit_price_cents,
    p_total_cents, p_currency, p_expires_at, p_event_id, p_event_type
  );
$$;

revoke all on function
  ticketing_private.take_checkout_rate_limit(text), public.take_checkout_rate_limit(text),
  ticketing_private.claim_stripe_creation(uuid), public.claim_stripe_creation(uuid),
  public.checkout_availability(text),
  ticketing_private.sync_stripe_checkout(uuid, text, text, text, integer, integer, integer, text, timestamptz, text, text),
  public.sync_stripe_checkout(uuid, text, text, text, integer, integer, integer, text, timestamptz, text, text)
from public, anon, authenticated, service_role;

grant execute on function
  ticketing_private.take_checkout_rate_limit(text), public.take_checkout_rate_limit(text),
  ticketing_private.claim_stripe_creation(uuid), public.claim_stripe_creation(uuid),
  public.checkout_availability(text),
  ticketing_private.sync_stripe_checkout(uuid, text, text, text, integer, integer, integer, text, timestamptz, text, text),
  public.sync_stripe_checkout(uuid, text, text, text, integer, integer, integer, text, timestamptz, text, text)
to service_role;

commit;
