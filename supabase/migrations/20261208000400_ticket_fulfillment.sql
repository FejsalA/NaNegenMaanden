begin;

alter table public.email_delivery
  add column lease_id uuid,
  add column first_attempt_at timestamptz,
  add column encrypted_provider_payload text check (char_length(encrypted_provider_payload) <= 4000000);

create function ticketing_private.issue_paid_tickets(p_order_id uuid, p_hashes text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  order_row public.orders;
begin
  select * into order_row from public.orders where id = p_order_id for update;
  if not found or order_row.payment_status <> 'paid' then
    raise exception using errcode = 'PT409', message = 'order_not_paid';
  end if;

  if array_ndims(p_hashes) is distinct from 1 or cardinality(p_hashes) is distinct from order_row.quantity
    or exists (select 1 from unnest(p_hashes) as h(hash) where h.hash is null or h.hash !~ '^[0-9a-f]{64}$')
    or (select count(*) from public.order_attendees where order_id = p_order_id) <> order_row.quantity then
    raise exception using errcode = '22023', message = 'invalid_ticket_hashes';
  end if;

  if exists (
    select 1 from public.tickets as t
    join unnest(p_hashes) with ordinality as h(hash, position) on t.attendee_position = h.position
    where t.order_id = p_order_id and t.secure_qr_token_hash <> decode(h.hash, 'hex')
  ) then
    raise exception using errcode = 'PT409', message = 'ticket_hash_mismatch';
  end if;

  insert into public.tickets (order_id, event_id, attendee_position, secure_qr_token_hash)
  select order_row.id, order_row.event_id, a.position, decode(h.hash, 'hex')
  from public.order_attendees as a
  join unnest(p_hashes) with ordinality as h(hash, position) on a.position = h.position
  where a.order_id = p_order_id
  order by a.position
  on conflict (order_id, attendee_position) do nothing;

  if (select count(*) from public.tickets where order_id = p_order_id) <> order_row.quantity then
    raise exception using errcode = 'PT409', message = 'incomplete_ticket_order';
  end if;

  insert into public.email_delivery (order_id, message_kind)
  values (p_order_id, 'confirmation')
  on conflict (order_id) where message_kind = 'confirmation' do nothing;
end;
$$;

create function public.issue_paid_tickets(p_order_id uuid, p_hashes text[])
returns void
language sql
set search_path = ''
as $$ select ticketing_private.issue_paid_tickets(p_order_id, p_hashes); $$;

create function public.fulfill_stripe_checkout(
  p_order_id uuid, p_session_id text, p_payment_intent_id text, p_state text,
  p_quantity integer, p_unit_price_cents integer, p_total_cents integer, p_currency text,
  p_expires_at timestamptz, p_event_id text, p_event_type text, p_ticket_hashes text[]
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  outcome text;
begin
  outcome := ticketing_private.sync_stripe_checkout(
    p_order_id, p_session_id, p_payment_intent_id, p_state, p_quantity, p_unit_price_cents,
    p_total_cents, p_currency, p_expires_at, p_event_id, p_event_type
  );
  if outcome = 'paid' and p_state = 'paid' then
    perform ticketing_private.issue_paid_tickets(p_order_id, p_ticket_hashes);
  end if;
  return outcome;
end;
$$;

-- Prevent runtime callers from bypassing the atomic issue function.
revoke execute on function public.sync_stripe_checkout(
  uuid, text, text, text, integer, integer, integer, text, timestamptz, text, text
) from service_role;

create function public.paid_orders_needing_tickets()
returns table (order_id uuid, quantity integer)
language sql
stable
set search_path = ''
as $$
  select o.id, o.quantity from public.orders as o
  where o.payment_status = 'paid' and not exists (
    select 1 from public.email_delivery as d where d.order_id = o.id and d.message_kind = 'confirmation'
  )
  order by o.paid_at, o.id
  limit 56;
$$;

create function public.read_ticket_bundle(p_order_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'order_id', o.id, 'order_number', o.order_number, 'purchaser_name', o.purchaser_name,
    'purchaser_email', o.purchaser_email, 'quantity', o.quantity,
    'unit_price_cents', o.unit_price_cents, 'total_amount_cents', o.total_amount_cents,
    'email_status', (select d.delivery_status from public.email_delivery as d
      where d.order_id = o.id and d.message_kind = 'confirmation'),
    'event', jsonb_build_object(
      'title', e.title, 'venue', e.venue, 'screening_room', e.screening_room, 'city', e.city,
      'starts_at', e.starts_at, 'ends_at', e.ends_at, 'time_zone', e.time_zone
    ),
    'tickets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'position', a.position, 'name', a.full_name, 'ticket_number', t.ticket_number,
        'hash', encode(t.secure_qr_token_hash, 'hex')
      ) order by a.position)
      from public.tickets as t
      join public.order_attendees as a on a.order_id = t.order_id and a.position = t.attendee_position
      where t.order_id = o.id and t.ticket_status in ('valid', 'checked_in')
    ), '[]'::jsonb)
  )
  from public.orders as o join public.events as e on e.id = o.event_id
  where o.id = p_order_id and o.payment_status = 'paid';
$$;

create function ticketing_private.claim_ticket_email(p_order_id uuid)
returns table (job_id uuid, order_id uuid, lease_id uuid, encrypted_payload text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The provider guarantees replay only within 24h. Stop automatic retries
  -- early, including interrupted sends whose lease was never completed.
  update public.email_delivery as d
  set delivery_status = 'failed', lease_id = null, encrypted_provider_payload = null,
    last_error_code = 'automatic_retry_window_closed'
  where d.delivery_status in ('queued', 'sending') and d.next_attempt_at <= clock_timestamp()
    and (d.attempt_count >= 6 or d.first_attempt_at <= clock_timestamp() - interval '23 hours')
    and (p_order_id is null or d.order_id = p_order_id);

  return query
  with candidate as (
    select d.id from public.email_delivery as d join public.orders as o on o.id = d.order_id
    where d.delivery_status in ('queued', 'sending') and d.next_attempt_at <= clock_timestamp()
      and o.payment_status = 'paid' and (p_order_id is null or d.order_id = p_order_id)
    order by d.next_attempt_at, d.id
    limit 1 for update of d skip locked
  )
  update public.email_delivery as d
  set delivery_status = 'sending', lease_id = gen_random_uuid(), attempt_count = d.attempt_count + 1,
    first_attempt_at = coalesce(d.first_attempt_at, clock_timestamp()),
    next_attempt_at = clock_timestamp() + interval '2 minutes'
  from candidate as c where d.id = c.id
  returning d.id, d.order_id, d.lease_id, d.encrypted_provider_payload;
end;
$$;

create function public.claim_ticket_email(p_order_id uuid)
returns table (job_id uuid, order_id uuid, lease_id uuid, encrypted_payload text)
language sql set search_path = ''
as $$ select * from ticketing_private.claim_ticket_email(p_order_id); $$;

create function ticketing_private.store_ticket_email_payload(p_job_id uuid, p_lease_id uuid, p_payload text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  update public.email_delivery as d set encrypted_provider_payload = p_payload
  where d.id = p_job_id and d.lease_id = p_lease_id and d.delivery_status = 'sending'
    and d.next_attempt_at > clock_timestamp() and d.encrypted_provider_payload is null
    and p_payload is not null;
  return found;
end;
$$;

create function public.store_ticket_email_payload(p_job_id uuid, p_lease_id uuid, p_payload text)
returns boolean
language sql set search_path = ''
as $$ select ticketing_private.store_ticket_email_payload(p_job_id, p_lease_id, p_payload); $$;

create function ticketing_private.finish_ticket_email(
  p_job_id uuid, p_lease_id uuid, p_provider_reference text, p_error_code text, p_retry boolean
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if (p_provider_reference is null) = (p_error_code is null) or p_retry is null then
    raise exception using errcode = '22023', message = 'invalid_email_result';
  end if;

  update public.email_delivery as d
  set delivery_status = case when p_provider_reference is not null then 'sent'
      when p_retry and d.attempt_count < 6 then 'queued' else 'failed' end,
    lease_id = null, provider_reference = p_provider_reference, last_error_code = p_error_code,
    encrypted_provider_payload = case when p_provider_reference is null and p_retry and d.attempt_count < 6
      then d.encrypted_provider_payload else null end,
    next_attempt_at = clock_timestamp() + make_interval(
      mins => (array[1, 5, 15, 30, 60, 120])[least(d.attempt_count, 6)]
    )
  where d.id = p_job_id and d.lease_id = p_lease_id and d.delivery_status = 'sending';
  return found;
end;
$$;

create function public.finish_ticket_email(
  p_job_id uuid, p_lease_id uuid, p_provider_reference text, p_error_code text, p_retry boolean
)
returns boolean
language sql set search_path = ''
as $$
  select ticketing_private.finish_ticket_email(p_job_id, p_lease_id, p_provider_reference, p_error_code, p_retry);
$$;

revoke all on function
  ticketing_private.issue_paid_tickets(uuid, text[]), public.issue_paid_tickets(uuid, text[]),
  public.fulfill_stripe_checkout(uuid, text, text, text, integer, integer, integer, text, timestamptz, text, text, text[]),
  public.paid_orders_needing_tickets(), public.read_ticket_bundle(uuid),
  ticketing_private.claim_ticket_email(uuid), public.claim_ticket_email(uuid),
  ticketing_private.store_ticket_email_payload(uuid, uuid, text), public.store_ticket_email_payload(uuid, uuid, text),
  ticketing_private.finish_ticket_email(uuid, uuid, text, text, boolean),
  public.finish_ticket_email(uuid, uuid, text, text, boolean)
from public, anon, authenticated, service_role;

grant execute on function
  ticketing_private.issue_paid_tickets(uuid, text[]), public.issue_paid_tickets(uuid, text[]),
  public.fulfill_stripe_checkout(uuid, text, text, text, integer, integer, integer, text, timestamptz, text, text, text[]),
  public.paid_orders_needing_tickets(), public.read_ticket_bundle(uuid),
  ticketing_private.claim_ticket_email(uuid), public.claim_ticket_email(uuid),
  ticketing_private.store_ticket_email_payload(uuid, uuid, text), public.store_ticket_email_payload(uuid, uuid, text),
  ticketing_private.finish_ticket_email(uuid, uuid, text, text, boolean),
  public.finish_ticket_email(uuid, uuid, text, text, boolean)
to service_role;

commit;
