begin;

create table ticketing_private.ticket_cancellations (
  ticket_id uuid primary key references public.tickets(id),
  cancelled_by uuid not null,
  reason text not null check (char_length(btrim(reason)) between 3 and 300),
  cancelled_at timestamptz not null default clock_timestamp()
);
alter table ticketing_private.ticket_cancellations enable row level security;
revoke all on ticketing_private.ticket_cancellations from public, anon, authenticated, service_role;

-- A refund by itself still holds the seat. Only an explicit cancellation releases it.
create or replace function ticketing_private.allocated_seats(p_event_id uuid)
returns integer language sql stable set search_path = ''
as $$
  select coalesce(sum(o.quantity - (select count(*) from public.tickets t
    where t.order_id=o.id and t.ticket_status='cancelled')),0)::integer
  from public.orders o where o.event_id=p_event_id
    and o.payment_status in ('pending','processing','paid','refunded');
$$;

create function public.admin_cancel_ticket(p_event_slug text, p_order_id uuid, p_ticket_number bigint,
  p_user_id uuid, p_token_hash text, p_reason text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  target_event uuid;
  target_ticket uuid;
begin
  perform 1 from public.admin_users a join ticketing_private.admin_sessions s on s.user_id=a.user_id
    where a.user_id=p_user_id and a.active and a.role='admin' and s.token_hash=p_token_hash
      and s.expires_at>clock_timestamp() for share of a,s;
  if not found then return 'forbidden'; end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 300 then return 'invalid'; end if;

  -- Same lock order as reservation, fulfillment and check-in.
  select id into target_event from public.events where slug=p_event_slug for update;
  perform 1 from public.orders where id=p_order_id and event_id=target_event
    and payment_status='paid' for update;
  if not found then return 'unavailable'; end if;
  if exists (select 1 from public.email_delivery where order_id=p_order_id and delivery_status in ('queued','sending'))
    then return 'busy'; end if;

  update public.tickets set ticket_status='cancelled'
    where order_id=p_order_id and ticket_number=p_ticket_number and ticket_status='valid'
      and checked_in_at is null returning id into target_ticket;
  if not found then return 'unavailable'; end if;
  insert into ticketing_private.ticket_cancellations(ticket_id,cancelled_by,reason)
    values (target_ticket,p_user_id,btrim(p_reason));
  return 'cancelled';
end;
$$;
revoke all on function public.admin_cancel_ticket(text,uuid,bigint,uuid,text,text) from public,anon,authenticated;
grant execute on function public.admin_cancel_ticket(text,uuid,bigint,uuid,text,text) to service_role;

-- No foreign key to live orders, tickets, inventory, or the real mail queue.
create table ticketing_private.admin_sandbox_runs (
  id uuid primary key,
  owner_id uuid not null references public.admin_users(user_id) on delete cascade,
  session_id text unique not null check (left(session_id,8)='cs_test_'),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table ticketing_private.admin_sandbox_runs enable row level security;
revoke all on ticketing_private.admin_sandbox_runs from public,anon,authenticated,service_role;

create function public.register_sandbox_run(p_owner uuid,p_id uuid,p_session text)
returns boolean language sql security definer set search_path = ''
as $$
  delete from ticketing_private.admin_sandbox_runs where created_at < now() - interval '1 day';
  insert into ticketing_private.admin_sandbox_runs(owner_id,id,session_id) values(p_owner,p_id,p_session) returning true;
$$;

create function public.read_sandbox_runs(p_owner uuid,p_id uuid)
returns table(id uuid,session_id text,sent_at timestamptz,recipient text)
language sql stable security definer set search_path = ''
as $$
  select r.id,r.session_id,r.sent_at,u.email::text
  from ticketing_private.admin_sandbox_runs r
  join public.admin_users a on r.owner_id=a.user_id
  join auth.users u on u.id=a.user_id
  where r.owner_id=p_owner and a.active and a.role='admin' and u.email_confirmed_at is not null
    and r.created_at > now() - interval '23 hours'
    and (r.id=p_id or (p_id is null and r.sent_at is null and r.created_at > now() - interval '1 hour'))
  order by r.created_at desc limit 5;
$$;

create function public.finish_sandbox_run(p_owner uuid,p_id uuid)
returns boolean language sql security definer set search_path = ''
as $$
  update ticketing_private.admin_sandbox_runs set sent_at=now()
    where owner_id=p_owner and id=p_id and sent_at is null returning true;
$$;
revoke all on function public.register_sandbox_run(uuid,uuid,text), public.read_sandbox_runs(uuid,uuid),
  public.finish_sandbox_run(uuid,uuid) from public,anon,authenticated;
grant execute on function public.register_sandbox_run(uuid,uuid,text), public.read_sandbox_runs(uuid,uuid),
  public.finish_sandbox_run(uuid,uuid) to service_role;

notify pgrst, 'reload schema';
commit;
