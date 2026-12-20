begin;

alter table public.scan_logs
  add column previous_checked_in_at timestamptz,
  add column previous_checked_in_by uuid references public.admin_users (user_id) on delete set null;

create index scan_logs_actor_time_idx on public.scan_logs (scanned_by, scanned_at desc);
create index scan_logs_previous_actor_idx on public.scan_logs (previous_checked_in_by);

create function public.staff_member(p_user_id uuid)
returns table (user_id uuid, full_name text, role text)
language sql stable set search_path = ''
as $$
  select a.user_id, a.full_name, a.role from public.admin_users as a
  where a.user_id = p_user_id and a.active and a.role in ('admin', 'check_in');
$$;

create or replace function ticketing_private.open_admin_session(p_user_id uuid, p_token_hash text, p_seconds integer)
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
  from public.staff_member(p_user_id) as a
  on conflict (token_hash) do nothing;
  return found;
end;
$$;

create function ticketing_private.read_staff_session(p_user_id uuid, p_token_hash text)
returns table (user_id uuid, full_name text, role text)
language sql stable security definer set search_path = ''
as $$
  select a.user_id, a.full_name, a.role
  from public.staff_member(p_user_id) as a
  join ticketing_private.admin_sessions as s on s.user_id = a.user_id
  where s.token_hash = p_token_hash and s.expires_at > statement_timestamp();
$$;

create function public.read_staff_session(p_user_id uuid, p_token_hash text)
returns table (user_id uuid, full_name text, role text)
language sql stable set search_path = ''
as $$ select * from ticketing_private.read_staff_session(p_user_id, p_token_hash); $$;

create function public.check_in_lookup(p_event_slug text, p_user_id uuid, p_token_hash text, p_search text)
returns table (
  ticket_id uuid, ticket_number bigint, attendee_name text, admission_status text, checked_in_at timestamptz
)
language sql stable set search_path = ''
as $$
  select t.id, t.ticket_number, a.full_name,
    case when t.ticket_status = 'cancelled' or o.payment_status = 'refunded' then 'cancelled'
      when o.payment_status <> 'paid' then 'invalid' else t.ticket_status end,
    t.checked_in_at
  from public.tickets as t
  join public.events as e on e.id = t.event_id
  join public.orders as o on o.id = t.order_id
  join public.order_attendees as a on a.order_id = t.order_id and a.position = t.attendee_position
  where e.slug = p_event_slug and char_length(btrim(p_search)) between 1 and 100
    and exists (select 1 from ticketing_private.read_staff_session(p_user_id, p_token_hash))
    and (strpos(lower(a.full_name), lower(btrim(p_search))) > 0
      or strpos(t.ticket_number::text, btrim(p_search)) > 0
      or strpos('nnm-' || lpad(t.ticket_number::text, greatest(4, length(t.ticket_number::text)), '0'), lower(btrim(p_search))) > 0)
  order by t.ticket_number
  limit 12;
$$;

create function ticketing_private.change_check_in(
  p_event_slug text, p_user_id uuid, p_token_hash text, p_operation text,
  p_qr_hash text, p_ticket_id uuid, p_expected_at timestamptz, p_reason text
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  actor_role text;
  ticket_row public.tickets%rowtype;
  target_order uuid;
  target_ticket uuid;
  target_event uuid;
  payment text;
  attendee text;
  outcome text;
  audit_result text;
  audit_reason text;
  previous_at timestamptz;
  previous_by uuid;
  previous_status text;
  check_time timestamptz;
  final_status text;
begin
  if p_operation is null or p_operation not in ('scan', 'manual_check_in', 'correction')
    or (p_operation = 'scan' and p_ticket_id is not null)
    or (p_operation <> 'scan' and (p_qr_hash is not null or p_ticket_id is null))
    or (p_operation = 'correction' and (p_expected_at is null or p_reason is null
      or p_reason !~ '[^[:space:]]' or char_length(btrim(p_reason)) > 500)) then
    raise exception using errcode = '22023', message = 'invalid_check_in_request';
  end if;

  -- The member row serializes the per-person rate limit and access revocation.
  select a.role into actor_role
  from public.admin_users as a join ticketing_private.admin_sessions as s on s.user_id = a.user_id
  where a.user_id = p_user_id and a.active and a.role in ('admin', 'check_in')
    and s.token_hash = p_token_hash and s.expires_at > clock_timestamp()
  for update of a for share of s;
  if not found or (p_operation = 'correction' and actor_role <> 'admin') then
    return jsonb_build_object('outcome', 'forbidden');
  end if;

  if (select count(*) from public.scan_logs as l
    where l.scanned_by = p_user_id and l.scanned_at > clock_timestamp() - interval '1 minute') >= 120 then
    return jsonb_build_object('outcome', 'rate_limited');
  end if;

  if p_operation = 'scan' and p_qr_hash ~ '^[0-9a-f]{64}$' then
    select t.id, t.order_id, t.event_id into target_ticket, target_order, target_event
    from public.tickets as t where t.secure_qr_token_hash = decode(p_qr_hash, 'hex');
  elsif p_operation <> 'scan' then
    select t.id, t.order_id, t.event_id into target_ticket, target_order, target_event
    from public.tickets as t where t.id = p_ticket_id;
  end if;

  if target_ticket is null then
    audit_reason := 'unknown_ticket';
  elsif not exists (select 1 from public.events as e where e.id = target_event and e.slug = p_event_slug) then
    audit_reason := 'different_event';
  else
    -- Payment and fulfillment also lock the order before changing ticket state.
    select o.payment_status into payment from public.orders as o where o.id = target_order for update;
    select t.* into ticket_row from public.tickets as t where t.id = target_ticket for update;
    previous_status := ticket_row.ticket_status;
    previous_at := ticket_row.checked_in_at;
    previous_by := ticket_row.checked_in_by;
    final_status := previous_status;

    if not found then
      audit_reason := 'unknown_ticket';
      target_ticket := null;
    elsif ticket_row.ticket_status = 'cancelled' or payment = 'refunded' then
      audit_reason := 'cancelled_ticket';
    elsif payment is distinct from 'paid' then
      audit_reason := 'unpaid_order';
    elsif p_operation = 'correction' then
      if previous_status = 'checked_in' and previous_at = p_expected_at then
        update public.tickets as t set ticket_status = 'valid', checked_in_at = null, checked_in_by = null
        where t.id = target_ticket;
        outcome := 'corrected';
        final_status := 'valid';
        audit_reason := btrim(p_reason);
      else
        outcome := 'stale';
        audit_reason := 'check_in_changed';
      end if;
    elsif previous_status = 'checked_in' then
      outcome := 'duplicate';
      check_time := previous_at;
    elsif previous_status = 'valid' then
      update public.tickets as t set
        ticket_status = 'checked_in', checked_in_at = clock_timestamp(), checked_in_by = p_user_id
      where t.id = target_ticket and t.ticket_status = 'valid'
      returning t.checked_in_at into check_time;
      outcome := 'accepted';
      final_status := 'checked_in';
    end if;
  end if;

  outcome := coalesce(outcome, 'invalid');
  audit_result := case when outcome = 'stale' then 'invalid' else outcome end;
  insert into public.scan_logs (
    ticket_id, scanned_by, operation, scan_result, previous_status, resulting_status, reason,
    previous_checked_in_at, previous_checked_in_by
  ) values (
    target_ticket, p_user_id, p_operation, audit_result, previous_status, final_status, audit_reason,
    previous_at, previous_by
  );

  if outcome in ('accepted', 'duplicate', 'corrected') then
    select a.full_name into attendee from public.order_attendees as a
    where a.order_id = target_order and a.position = ticket_row.attendee_position;
    return jsonb_build_object('outcome', outcome, 'attendee_name', attendee,
      'ticket_number', ticket_row.ticket_number, 'checked_in_at', check_time);
  end if;

  return jsonb_build_object('outcome', outcome);
end;
$$;

create function public.change_check_in(
  p_event_slug text, p_user_id uuid, p_token_hash text, p_operation text,
  p_qr_hash text, p_ticket_id uuid, p_expected_at timestamptz, p_reason text
)
returns jsonb language sql set search_path = ''
as $$
  select ticketing_private.change_check_in(
    p_event_slug, p_user_id, p_token_hash, p_operation, p_qr_hash, p_ticket_id, p_expected_at, p_reason
  );
$$;

revoke all on function
  public.staff_member(uuid), ticketing_private.read_staff_session(uuid, text), public.read_staff_session(uuid, text),
  public.check_in_lookup(text, uuid, text, text),
  ticketing_private.change_check_in(text, uuid, text, text, text, uuid, timestamptz, text),
  public.change_check_in(text, uuid, text, text, text, uuid, timestamptz, text)
from public, anon, authenticated, service_role;

grant execute on function
  public.staff_member(uuid), ticketing_private.read_staff_session(uuid, text), public.read_staff_session(uuid, text),
  public.check_in_lookup(text, uuid, text, text),
  ticketing_private.change_check_in(text, uuid, text, text, text, uuid, timestamptz, text),
  public.change_check_in(text, uuid, text, text, text, uuid, timestamptz, text)
to service_role;

commit;
