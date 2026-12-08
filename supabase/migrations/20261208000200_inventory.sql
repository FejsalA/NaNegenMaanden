begin;

-- Used by availability and reservation so both count the same order states.
-- Refunds do not reopen inventory. Expiry timestamps only schedule reconciliation.
create function ticketing_private.allocated_seats(p_event_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(o.quantity), 0)::integer
  from public.orders as o
  where o.event_id = p_event_id
    and o.payment_status in ('pending', 'processing', 'paid', 'refunded');
$$;

create function ticketing_private.reserve_tickets(
  p_event_slug text,
  p_order_id uuid,
  p_quantity integer,
  p_purchaser_name text,
  p_purchaser_email text,
  p_attendee_names text[],
  p_terms_version text,
  p_privacy_version text
)
returns public.orders
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  event_row public.events;
  order_row public.orders;
  normalized_names text[];
begin
  if p_order_id is null or p_quantity is null or p_quantity not between 1 and 56
      or array_ndims(p_attendee_names) is distinct from 1
      or cardinality(p_attendee_names) is distinct from p_quantity
      or btrim(p_purchaser_name) is null or char_length(btrim(p_purchaser_name)) > 120
      or p_purchaser_name !~ '[^[:space:]]'
      or p_purchaser_email is null or char_length(btrim(p_purchaser_email)) > 254
      or btrim(p_purchaser_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
      or p_terms_version is null or char_length(btrim(p_terms_version)) not between 1 and 80
      or p_privacy_version is null or char_length(btrim(p_privacy_version)) not between 1 and 80 then
    raise exception using errcode = '22023', message = 'invalid_reservation';
  end if;

  if exists (
    select 1 from unnest(p_attendee_names) as n(full_name)
    where n.full_name is null or n.full_name !~ '[^[:space:]]' or char_length(btrim(n.full_name)) > 120
  ) then
    raise exception using errcode = '22023', message = 'invalid_attendee_name';
  end if;

  select array_agg(btrim(n.full_name) order by n.position)
  into normalized_names
  from unnest(p_attendee_names) with ordinality as n(full_name, position);

  -- Write the event row so simultaneous reservations serialize. At stricter
  -- isolation levels a conflicting snapshot fails instead of using stale counts.
  update public.events as e
  set updated_at = clock_timestamp()
  where e.slug = p_event_slug
  returning e.* into event_row;

  if not found then
    raise exception using errcode = 'PT404', message = 'event_not_found';
  end if;

  select o.* into order_row from public.orders as o where o.id = p_order_id;
  if found then
    if order_row.event_id <> event_row.id
        or order_row.quantity <> p_quantity
        or order_row.purchaser_name <> btrim(p_purchaser_name)
        or order_row.purchaser_email <> btrim(p_purchaser_email)
        or order_row.terms_version <> btrim(p_terms_version)
        or order_row.privacy_version <> btrim(p_privacy_version)
        or normalized_names is distinct from (
          select array_agg(a.full_name order by a.position)
          from public.order_attendees as a where a.order_id = p_order_id
        ) then
      raise exception using errcode = 'PT409', message = 'checkout_attempt_conflict';
    end if;
    return order_row;
  end if;

  if not event_row.sales_enabled or event_row.starts_at <= clock_timestamp() then
    raise exception using errcode = 'PT409', message = 'sales_closed';
  end if;

  if p_quantity > event_row.capacity - ticketing_private.allocated_seats(event_row.id) then
    raise exception using errcode = 'PT409', message = 'insufficient_inventory';
  end if;

  insert into public.orders (
    id, event_id, purchaser_name, purchaser_email, quantity,
    unit_price_cents, currency, reservation_expires_at, terms_version, privacy_version
  ) values (
    p_order_id, event_row.id, btrim(p_purchaser_name), btrim(p_purchaser_email), p_quantity,
    event_row.ticket_price_cents, event_row.currency, clock_timestamp() + interval '35 minutes',
    btrim(p_terms_version), btrim(p_privacy_version)
  ) returning * into order_row;

  insert into public.order_attendees (order_id, position, full_name)
  select order_row.id, n.position::integer, n.full_name
  from unnest(normalized_names) with ordinality as n(full_name, position);

  return order_row;
end;
$$;

create function public.ticket_availability(p_event_slug text)
returns table (
  capacity integer,
  available_tickets integer,
  sales_open boolean,
  unit_price_cents integer,
  currency text
)
language sql
stable
set search_path = ''
as $$
  select e.capacity, greatest(0, e.capacity - ticketing_private.allocated_seats(e.id)),
    e.sales_enabled and e.starts_at > statement_timestamp(), e.ticket_price_cents, e.currency
  from public.events as e
  where e.slug = p_event_slug;
$$;

create function public.reserve_tickets(
  p_event_slug text,
  p_order_id uuid,
  p_quantity integer,
  p_purchaser_name text,
  p_purchaser_email text,
  p_attendee_names text[],
  p_terms_version text,
  p_privacy_version text
)
returns table (
  order_id uuid,
  order_number bigint,
  quantity integer,
  unit_price_cents integer,
  total_amount_cents integer,
  currency text,
  payment_status text,
  reservation_expires_at timestamptz
)
language sql
volatile
set search_path = ''
as $$
  select o.id, o.order_number, o.quantity, o.unit_price_cents, o.total_amount_cents,
    o.currency, o.payment_status, o.reservation_expires_at
  from ticketing_private.reserve_tickets(
    p_event_slug, p_order_id, p_quantity, p_purchaser_name, p_purchaser_email,
    p_attendee_names, p_terms_version, p_privacy_version
  ) as o;
$$;

revoke all on function ticketing_private.allocated_seats(uuid),
  ticketing_private.reserve_tickets(text, uuid, integer, text, text, text[], text, text),
  public.ticket_availability(text),
  public.reserve_tickets(text, uuid, integer, text, text, text[], text, text)
  from public, anon, authenticated, service_role;

grant usage on schema ticketing_private to service_role;
grant execute on function ticketing_private.allocated_seats(uuid),
  ticketing_private.reserve_tickets(text, uuid, integer, text, text, text[], text, text),
  public.ticket_availability(text),
  public.reserve_tickets(text, uuid, integer, text, text, text[], text, text)
  to service_role;

commit;
