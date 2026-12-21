-- Use a separate production database. Existing events remain in sandbox mode.
alter table public.events add column stripe_live boolean not null default false;

create function ticketing_private.guard_stripe_mode()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.stripe_live <> old.stripe_live and
    (old.sales_enabled or exists (select 1 from public.orders where event_id = old.id)) then
    raise exception 'Stripe mode requires a closed event without orders';
  end if;
  return new;
end;
$$;

revoke all on function ticketing_private.guard_stripe_mode() from public, anon, authenticated, service_role;
create trigger guard_stripe_mode before update of stripe_live on public.events
  for each row execute function ticketing_private.guard_stripe_mode();

create function ticketing_private.guard_order_mode()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select stripe_live from public.events where id = new.event_id)
      is distinct from (new.terms_version = 'v1-live') then
    raise exception 'Incorrect checkout environment';
  end if;
  return new;
end;
$$;

revoke all on function ticketing_private.guard_order_mode() from public, anon, authenticated, service_role;
create trigger guard_order_mode before insert on public.orders
  for each row execute function ticketing_private.guard_order_mode();

create or replace function ticketing_private.sync_stripe_checkout(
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

  if p_session_id is null or p_session_id !~ (
    select case when e.stripe_live then '^cs_live_[a-zA-Z0-9]+$' else '^cs_test_[a-zA-Z0-9]+$' end
    from public.events e where e.id = order_row.event_id
  )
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
