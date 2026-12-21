begin;
set local plpgsql.check_asserts = on;

update public.events set stripe_live = true where slug = 'nanegenmaanden';
update public.events set sales_enabled = true where slug = 'nanegenmaanden';

do $$
declare
  order_id uuid := gen_random_uuid();
  expiry timestamptz := now() + interval '35 minutes';
  outcome text;
begin
  begin
    perform public.reserve_tickets('nanegenmaanden', gen_random_uuid(), 1, 'Test', 'test@example.com',
      array['Test'], 'test', 'test');
    raise exception 'Unexpected sandbox reservation';
  exception when raise_exception then
    assert sqlerrm = 'Incorrect checkout environment';
  end;
  perform public.reserve_tickets('nanegenmaanden', order_id, 1, 'Test', 'test@example.com',
    array['Test'], 'v1-live', 'v1-live');
  begin
    perform ticketing_private.sync_stripe_checkout(order_id, 'cs_test_fixture', null, 'open',
      1, 800, 800, 'EUR', expiry, null, null);
    raise exception 'Unexpected sandbox session';
  exception when sqlstate 'PT409' then
    assert sqlerrm = 'checkout_session_mismatch';
  end;
  outcome := ticketing_private.sync_stripe_checkout(order_id, 'cs_live_fixture', 'pi_fixture', 'paid',
    1, 800, 800, 'EUR', expiry, 'evt_fixture', 'checkout.session.completed');
  assert outcome = 'paid';
  assert (select available_tickets from public.checkout_availability('nanegenmaanden')) = 55;
end;
$$;
rollback;
