begin;

create table ticketing_private.admin_sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references public.admin_users (user_id) on delete cascade,
  expires_at timestamptz not null
);
create index admin_sessions_user_idx on ticketing_private.admin_sessions (user_id);
create index admin_sessions_expiry_idx on ticketing_private.admin_sessions (expires_at);
alter table ticketing_private.admin_sessions enable row level security;
revoke all on ticketing_private.admin_sessions from public, anon, authenticated, service_role;

create function ticketing_private.revoke_changed_admin_sessions()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from ticketing_private.admin_sessions where user_id = new.user_id;
  return new;
end;
$$;

revoke all on function ticketing_private.revoke_changed_admin_sessions() from public, anon, authenticated, service_role;

create trigger admin_access_changed
after update of active, role on public.admin_users
for each row when (old.active is distinct from new.active or old.role is distinct from new.role)
execute function ticketing_private.revoke_changed_admin_sessions();

alter table public.email_delivery add column requested_by uuid references public.admin_users (user_id) on delete set null;
create index email_delivery_requested_by_idx on public.email_delivery (requested_by);

create function public.admin_member(p_user_id uuid)
returns table (user_id uuid, full_name text)
language sql stable set search_path = ''
as $$
  select a.user_id, a.full_name from public.admin_users as a
  where a.user_id = p_user_id and a.active and a.role = 'admin';
$$;

create function ticketing_private.open_admin_session(p_user_id uuid, p_token_hash text, p_seconds integer)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if p_seconds is null or p_seconds not between 1 and 3600 then
    raise exception using errcode = '22023', message = 'invalid_session_duration';
  end if;

  delete from ticketing_private.admin_sessions where expires_at <= statement_timestamp();
  insert into ticketing_private.admin_sessions (token_hash, user_id, expires_at)
  select p_token_hash, a.user_id, statement_timestamp() + make_interval(secs => p_seconds)
  from public.admin_member(p_user_id) as a
  on conflict (token_hash) do nothing;
  return found;
end;
$$;

create function ticketing_private.read_admin_session(p_user_id uuid, p_token_hash text)
returns table (user_id uuid, full_name text)
language sql stable security definer set search_path = ''
as $$
  select a.user_id, a.full_name from public.admin_member(p_user_id) as a
  join ticketing_private.admin_sessions as s on s.user_id = a.user_id
  where s.token_hash = p_token_hash and s.expires_at > statement_timestamp();
$$;

create function ticketing_private.close_admin_session(p_token_hash text)
returns void
language sql security definer set search_path = ''
as $$ delete from ticketing_private.admin_sessions where token_hash = p_token_hash; $$;

create function public.open_admin_session(p_user_id uuid, p_token_hash text, p_seconds integer)
returns boolean language sql set search_path = ''
as $$ select ticketing_private.open_admin_session(p_user_id, p_token_hash, p_seconds); $$;

create function public.read_admin_session(p_user_id uuid, p_token_hash text)
returns table (user_id uuid, full_name text)
language sql stable set search_path = ''
as $$ select * from ticketing_private.read_admin_session(p_user_id, p_token_hash); $$;

create function public.close_admin_session(p_token_hash text)
returns void language sql set search_path = ''
as $$ select ticketing_private.close_admin_session(p_token_hash); $$;

create function public.admin_dashboard(p_event_slug text)
returns table (
  capacity integer, revenue_cents bigint, sold bigint, reserved bigint, available integer,
  refunded bigint, order_count bigint, checked_in bigint, awaiting_check_in bigint
)
language sql stable set search_path = ''
as $$
  select e.capacity, orders.revenue, orders.sold, orders.reserved, a.available_tickets,
    orders.refunded, orders.order_count, admission.checked_in, admission.awaiting
  from public.events as e
  cross join lateral public.ticket_availability(e.slug) as a
  cross join lateral (
    select coalesce(sum(o.total_amount_cents) filter (where o.payment_status = 'paid'), 0) as revenue,
      coalesce(sum(o.quantity) filter (where o.payment_status = 'paid'), 0) as sold,
      coalesce(sum(o.quantity) filter (where o.payment_status in ('pending', 'processing')), 0) as reserved,
      coalesce(sum(o.quantity) filter (where o.payment_status = 'refunded'), 0) as refunded,
      count(*) as order_count
    from public.orders as o where o.event_id = e.id
  ) as orders
  cross join lateral (
    select count(*) filter (where t.ticket_status = 'checked_in') as checked_in,
      count(*) filter (where t.ticket_status = 'valid') as awaiting
    from public.tickets as t join public.orders as o on o.id = t.order_id
    where t.event_id = e.id and o.payment_status = 'paid'
  ) as admission
  where e.slug = p_event_slug;
$$;

create function public.admin_list_orders(
  p_event_slug text, p_search text, p_status text, p_limit integer, p_offset integer
)
returns table (
  id uuid, order_number bigint, purchaser_name text, purchaser_email text, quantity integer,
  total_amount_cents integer, payment_status text, created_at timestamptz, paid_at timestamptz, email_status text
)
language sql stable set search_path = ''
as $$
  select o.id, o.order_number, o.purchaser_name, o.purchaser_email, o.quantity,
    o.total_amount_cents, o.payment_status, o.created_at, o.paid_at, recent.delivery_status
  from public.orders as o join public.events as e on e.id = o.event_id
  left join lateral (
    select d.delivery_status from public.email_delivery as d where d.order_id = o.id
    order by d.created_at desc, d.id desc limit 1
  ) as recent on true
  where e.slug = p_event_slug and (p_status is null or o.payment_status = p_status)
    and (p_search = '' or strpos(lower(o.purchaser_name), lower(p_search)) > 0
      or strpos(lower(o.purchaser_email), lower(p_search)) > 0
      or strpos(o.order_number::text, p_search) > 0)
  order by coalesce(o.paid_at, o.created_at) desc, o.order_number desc
  limit p_limit offset p_offset;
$$;

create function public.admin_list_tickets(
  p_event_slug text, p_search text, p_status text, p_limit integer, p_offset integer
)
returns table (
  id uuid, order_id uuid, ticket_number bigint, attendee_name text, purchaser_name text,
  order_number bigint, payment_status text, admission_status text,
  checked_in_at timestamptz, checked_in_by text
)
language sql stable set search_path = ''
as $$
  select t.id, o.id, t.ticket_number, a.full_name, o.purchaser_name, o.order_number,
    o.payment_status, admission.status, t.checked_in_at, member.full_name
  from public.tickets as t
  join public.events as e on e.id = t.event_id
  join public.orders as o on o.id = t.order_id
  join public.order_attendees as a on a.order_id = t.order_id and a.position = t.attendee_position
  left join public.admin_users as member on member.user_id = t.checked_in_by
  cross join lateral (
    select case when t.ticket_status = 'cancelled' or o.payment_status = 'refunded' then 'cancelled'
      when o.payment_status <> 'paid' then 'invalid'
      when t.ticket_status = 'checked_in' then 'checked_in' else 'valid' end as status
  ) as admission
  where e.slug = p_event_slug and (p_status is null or p_status = admission.status)
    and (p_search = '' or strpos(lower(a.full_name), lower(p_search)) > 0
      or strpos(lower(o.purchaser_name), lower(p_search)) > 0
      or strpos(t.ticket_number::text, p_search) > 0
      or strpos('nnm-' || lpad(t.ticket_number::text, greatest(4, length(t.ticket_number::text)), '0'), lower(p_search)) > 0)
  order by t.ticket_number
  limit p_limit offset p_offset;
$$;

create function public.admin_order_detail(p_event_slug text, p_order_id uuid)
returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', o.id, 'order_number', o.order_number, 'purchaser_name', o.purchaser_name,
    'purchaser_email', o.purchaser_email, 'quantity', o.quantity, 'unit_price_cents', o.unit_price_cents,
    'total_amount_cents', o.total_amount_cents, 'payment_status', o.payment_status,
    'created_at', o.created_at, 'paid_at', o.paid_at,
    'attendees', coalesce((
      select jsonb_agg(jsonb_build_object('name', a.full_name, 'ticket_number', t.ticket_number,
        'status', case when t.ticket_status = 'cancelled' or o.payment_status = 'refunded' then 'cancelled'
          when t.id is null or o.payment_status <> 'paid' then 'invalid'
          else t.ticket_status end) order by a.position)
      from public.order_attendees as a
      left join public.tickets as t on t.order_id = a.order_id and t.attendee_position = a.position
      where a.order_id = o.id
    ), '[]'::jsonb),
    'mail', coalesce((
      select jsonb_agg(to_jsonb(d) order by d.created_at desc, d.id desc) from (
        select m.id, m.message_kind, m.delivery_status, m.attempt_count, m.created_at,
          m.updated_at, member.full_name as requested_by
        from public.email_delivery as m
        left join public.admin_users as member on member.user_id = m.requested_by
        where m.order_id = o.id order by m.created_at desc, m.id desc limit 10
      ) as d
    ), '[]'::jsonb),
    'can_resend', o.payment_status = 'paid'
      and exists (select 1 from public.tickets as t where t.order_id = o.id and t.ticket_status in ('valid', 'checked_in'))
      and not exists (select 1 from public.email_delivery as m where m.order_id = o.id and m.delivery_status in ('queued', 'sending'))
  )
  from public.orders as o join public.events as e on e.id = o.event_id
  where o.id = p_order_id and e.slug = p_event_slug;
$$;

create function public.admin_export_rows(p_event_slug text, p_dataset text, p_search text, p_status text)
returns jsonb
language sql stable set search_path = ''
as $$
  select case p_dataset
    when 'orders' then (select coalesce(jsonb_agg(to_jsonb(o) order by coalesce(o.paid_at, o.created_at) desc, o.order_number desc), '[]'::jsonb)
      from public.admin_list_orders(p_event_slug, p_search, p_status, null, 0) as o)
    when 'tickets' then (select coalesce(jsonb_agg(to_jsonb(t) order by t.ticket_number), '[]'::jsonb)
      from public.admin_list_tickets(p_event_slug, p_search, p_status, null, 0) as t)
  end;
$$;

create function ticketing_private.enqueue_admin_resend(
  p_event_slug text, p_order_id uuid, p_user_id uuid, p_token_hash text
)
returns text
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.admin_users as a
  join ticketing_private.admin_sessions as s on s.user_id = a.user_id
  where a.active and a.role = 'admin' and a.user_id = p_user_id and s.token_hash = p_token_hash
    and s.expires_at > clock_timestamp()
  for share of a, s;
  if not found then return 'forbidden'; end if;

  perform 1 from public.orders as o join public.events as e on e.id = o.event_id
  where o.id = p_order_id and e.slug = p_event_slug and o.payment_status = 'paid'
  for update of o;
  if not found or not exists (
    select 1 from public.tickets as t where t.order_id = p_order_id and t.ticket_status in ('valid', 'checked_in')
  ) then return 'unavailable'; end if;

  if exists (
    select 1 from public.email_delivery as m where m.order_id = p_order_id
      and (m.delivery_status in ('queued', 'sending')
        or (m.message_kind = 'resend' and m.created_at > clock_timestamp() - interval '1 minute'))
  ) then return 'already_queued'; end if;

  insert into public.email_delivery (order_id, message_kind, requested_by)
  values (p_order_id, 'resend', p_user_id);
  return 'queued';
end;
$$;

create function public.enqueue_admin_resend(p_event_slug text, p_order_id uuid, p_user_id uuid, p_token_hash text)
returns text language sql set search_path = ''
as $$ select ticketing_private.enqueue_admin_resend(p_event_slug, p_order_id, p_user_id, p_token_hash); $$;

revoke all on function
  public.admin_member(uuid),
  ticketing_private.open_admin_session(uuid, text, integer), public.open_admin_session(uuid, text, integer),
  ticketing_private.read_admin_session(uuid, text), public.read_admin_session(uuid, text),
  ticketing_private.close_admin_session(text), public.close_admin_session(text),
  public.admin_dashboard(text), public.admin_list_orders(text, text, text, integer, integer),
  public.admin_list_tickets(text, text, text, integer, integer), public.admin_order_detail(text, uuid),
  public.admin_export_rows(text, text, text, text),
  ticketing_private.enqueue_admin_resend(text, uuid, uuid, text), public.enqueue_admin_resend(text, uuid, uuid, text)
from public, anon, authenticated, service_role;

grant execute on function
  public.admin_member(uuid),
  ticketing_private.open_admin_session(uuid, text, integer), public.open_admin_session(uuid, text, integer),
  ticketing_private.read_admin_session(uuid, text), public.read_admin_session(uuid, text),
  ticketing_private.close_admin_session(text), public.close_admin_session(text),
  public.admin_dashboard(text), public.admin_list_orders(text, text, text, integer, integer),
  public.admin_list_tickets(text, text, text, integer, integer), public.admin_order_detail(text, uuid),
  public.admin_export_rows(text, text, text, text),
  ticketing_private.enqueue_admin_resend(text, uuid, uuid, text), public.enqueue_admin_resend(text, uuid, uuid, text)
to service_role;

commit;
