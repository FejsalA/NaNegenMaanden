-- Run as database owner against a separate development database. Fixtures roll back.
begin;
set local plpgsql.check_asserts = on;

insert into public.events (
  slug, title, description, venue, screening_room, city, starts_at, ends_at,
  capacity, ticket_price_cents, sales_enabled
) values (
  'stripe-test', 'Test', 'Synthetic data', 'Test', 'Test', 'Test',
  now() + interval '1 day', now() + interval '2 days', 1, 800, true
);

set local role service_role;

do $$
declare
  first_order uuid := gen_random_uuid();
  second_order uuid := gen_random_uuid();
  third_order uuid := gen_random_uuid();
  expiry timestamptz := now() + interval '35 minutes';
  outcome text;
  limit_key text := 'af' || replace(gen_random_uuid()::text, '-', '') || repeat('0', 30);
begin
  assert not has_function_privilege('anon', 'public.claim_stripe_creation(uuid)', 'EXECUTE');
  assert not has_function_privilege('authenticated', 'public.sync_stripe_checkout(uuid,text,text,text,integer,integer,integer,text,timestamptz,text,text)', 'EXECUTE');
  for attempt in 1..15 loop
    assert public.take_checkout_rate_limit(limit_key);
  end loop;
  assert not public.take_checkout_rate_limit(limit_key);
  assert (select available_tickets from public.checkout_availability('stripe-test')) = 1;

  perform public.reserve_tickets('stripe-test', first_order, 1, 'Test', 'test@example.com', array['Test'], 'test', 'test');
  assert public.claim_stripe_creation(first_order) = 1;
  assert public.claim_stripe_creation(first_order) = 2;
  assert ticketing_private.sync_stripe_checkout(first_order, null, null, 'creation_rejected',
    null, null, null, null, null, null, null) = 'pending', 'An uncertain retry must stay allocated';
  assert (select available_tickets = 0 and not sold_out from public.checkout_availability('stripe-test'));

  begin
    perform ticketing_private.sync_stripe_checkout(first_order, 'cs_test_bad', 'pi_bad', 'paid', 1, 800, 799,
      'EUR', expiry, 'evt_bad', 'checkout.session.completed');
    raise exception 'Wrong amount accepted';
  exception when sqlstate 'PT409' then
    assert sqlerrm = 'checkout_session_mismatch';
  end;
  assert not exists (select 1 from public.processed_webhook_events where stripe_event_id = 'evt_bad');

  outcome := ticketing_private.sync_stripe_checkout(first_order, 'cs_test_first', 'pi_first', 'processing', 1,
    800, 800, 'EUR', expiry, 'evt_processing', 'checkout.session.completed');
  assert outcome = 'processing';
  outcome := ticketing_private.sync_stripe_checkout(first_order, 'cs_test_first', 'pi_first', 'expired', 1,
    800, 800, 'EUR', expiry, 'evt_expired', 'checkout.session.expired');
  assert outcome = 'processing', 'Processing payment cannot be released by expiry';

  outcome := ticketing_private.sync_stripe_checkout(first_order, 'cs_test_first', 'pi_first', 'failed', 1,
    800, 800, 'EUR', expiry, 'evt_failed', 'checkout.session.async_payment_failed');
  assert outcome = 'failed';
  assert (select available_tickets from public.checkout_availability('stripe-test')) = 1;

  perform public.reserve_tickets('stripe-test', second_order, 1, 'Test', 'test@example.com', array['Test'], 'test', 'test');
  assert public.claim_stripe_creation(second_order) = 1;
  outcome := ticketing_private.sync_stripe_checkout(second_order, 'cs_test_second', null, 'expired', 1,
    800, 800, 'EUR', expiry, 'evt_abandoned', 'checkout.session.expired');
  assert outcome = 'expired';
  assert (select available_tickets from public.checkout_availability('stripe-test')) = 1;

  perform public.reserve_tickets('stripe-test', third_order, 1, 'Test', 'test@example.com', array['Test'], 'test', 'test');
  assert public.claim_stripe_creation(third_order) = 1;
  outcome := ticketing_private.sync_stripe_checkout(third_order, 'cs_test_third', 'pi_third', 'paid', 1,
    800, 800, 'EUR', expiry, 'evt_paid', 'checkout.session.async_payment_succeeded');
  assert outcome = 'paid';
  assert (select sold_out from public.checkout_availability('stripe-test'));
  perform ticketing_private.sync_stripe_checkout(third_order, 'cs_test_third', 'pi_third', 'paid', 1,
    800, 800, 'EUR', expiry, 'evt_paid', 'checkout.session.async_payment_succeeded');
  assert (select count(*) from public.processed_webhook_events where stripe_event_id = 'evt_paid') = 1;
  outcome := ticketing_private.sync_stripe_checkout(third_order, 'cs_test_third', 'pi_third', 'processing', 1,
    800, 800, 'EUR', expiry, 'evt_late', 'checkout.session.completed');
  assert outcome = 'paid', 'Late processing event cannot undo paid status';
  assert not exists (select 1 from public.tickets where order_id = third_order);
end;
$$;

rollback;
