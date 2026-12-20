begin;
set local plpgsql.check_asserts = on;

insert into public.events (
  slug, title, description, venue, screening_room, city, starts_at, ends_at,
  capacity, ticket_price_cents, sales_enabled
) values
  ('check-in-test', 'Test', 'Synthetic data', 'Test', 'Test', 'Test', now()+interval '1 day', now()+interval '2 days', 4, 800, true),
  ('check-in-other', 'Test', 'Synthetic data', 'Test', 'Test', 'Test', now()+interval '1 day', now()+interval '2 days', 2, 800, true);

insert into auth.users (id) values
  ('86fb5271-cde5-4db4-b0fb-f6878ace8681'),
  ('86fb5271-cde5-4db4-b0fb-f6878ace8682');
insert into public.admin_users (user_id, full_name, role, active) values
  ('86fb5271-cde5-4db4-b0fb-f6878ace8681', 'Test Beheer', 'admin', true),
  ('86fb5271-cde5-4db4-b0fb-f6878ace8682', 'Test Toegang', 'check_in', true);

do $$
declare
  order_id uuid := 'dd57c369-b768-48c3-8cee-eda8c4c0c155';
  other_order uuid := gen_random_uuid();
  pending_order uuid := gen_random_uuid();
  refunded_order uuid := gen_random_uuid();
begin
  perform public.reserve_tickets('check-in-test', order_id, 3, 'Test', 'test@example.com',
    array['Één', 'Twee', 'Drie'], 'test', 'test');
  perform public.fulfill_stripe_checkout(order_id, 'cs_test_admit', 'pi_admit', 'paid', 3,
    800, 2400, 'EUR', now()+interval '35 minutes', 'evt_admit', 'checkout.session.completed',
    array[repeat('1',64), repeat('2',64), repeat('3',64)]);
  update public.tickets as t set ticket_status = 'cancelled'
  where t.secure_qr_token_hash = decode(repeat('3',64),'hex');

  perform public.reserve_tickets('check-in-other', other_order, 1, 'Test', 'test@example.com', array['Ander evenement'], 'test', 'test');
  perform public.fulfill_stripe_checkout(other_order, 'cs_test_admitother', 'pi_admitother', 'paid', 1,
    800, 800, 'EUR', now()+interval '35 minutes', 'evt_admitother', 'checkout.session.completed', array[repeat('4',64)]);
  perform public.reserve_tickets('check-in-other', refunded_order, 1, 'Test', 'test@example.com', array['Terugbetaald'], 'test', 'test');
  perform public.fulfill_stripe_checkout(refunded_order, 'cs_test_admitrefund', 'pi_admitrefund', 'paid', 1,
    800, 800, 'EUR', now()+interval '35 minutes', 'evt_admitrefund', 'checkout.session.completed', array[repeat('7',64)]);
  update public.orders as o set payment_status = 'refunded' where o.id = refunded_order;

  -- Corrupted fixture: a ticket whose order is unpaid must still fail validation.
  perform public.reserve_tickets('check-in-test', pending_order, 1, 'Test', 'test@example.com', array['Onbetaald'], 'test', 'test');
  insert into public.tickets (order_id, event_id, attendee_position, secure_qr_token_hash)
  select pending_order, o.event_id, 1, decode(repeat('5',64),'hex') from public.orders as o where o.id = pending_order;
end;
$$;

set local role service_role;

do $$
declare
  admin_id uuid := '86fb5271-cde5-4db4-b0fb-f6878ace8681';
  scanner_id uuid := '86fb5271-cde5-4db4-b0fb-f6878ace8682';
  admin_hash text := repeat('a',64);
  scanner_hash text := repeat('b',64);
  first_result jsonb;
  repeated_result jsonb;
  manual_ticket uuid;
  scanned_ticket uuid;
  original_time timestamptz;
  audit record;
  code text;
begin
  assert not has_function_privilege('authenticated', 'public.check_in_lookup(text,uuid,text,text)', 'EXECUTE');
  assert not has_function_privilege('anon', 'public.change_check_in(text,uuid,text,text,text,uuid,timestamptz,text)', 'EXECUTE');
  assert public.open_admin_session(admin_id, admin_hash, 3600);
  assert public.open_admin_session(scanner_id, scanner_hash, 3600);
  assert (select role from public.read_staff_session(scanner_id, scanner_hash)) = 'check_in';
  assert not exists (select 1 from public.read_admin_session(scanner_id, scanner_hash));
  assert not exists (select 1 from public.check_in_lookup('check-in-test', scanner_id, admin_hash, 'Twee'));
  select ticket_id into strict manual_ticket from public.check_in_lookup('check-in-test', scanner_id, scanner_hash, 'Twee');
  assert (select admission_status from public.check_in_lookup('check-in-test', scanner_id, scanner_hash, 'Onbetaald')) = 'invalid';

  first_result := public.change_check_in('check-in-test', scanner_id, scanner_hash, 'scan', repeat('1',64), null, null, null);
  repeated_result := public.change_check_in('check-in-test', admin_id, admin_hash, 'scan', repeat('1',64), null, null, null);
  assert first_result->>'outcome' = 'accepted' and repeated_result->>'outcome' = 'duplicate';
  assert first_result->>'checked_in_at' = repeated_result->>'checked_in_at';
  assert first_result->>'attendee_name' = 'Één';
  original_time := (first_result->>'checked_in_at')::timestamptz;
  select t.id into strict scanned_ticket from public.tickets as t where t.secure_qr_token_hash = decode(repeat('1',64),'hex');
  assert (select t.checked_in_by from public.tickets as t where t.id = scanned_ticket) = scanner_id;

  assert public.change_check_in('check-in-test', scanner_id, scanner_hash, 'manual_check_in', null, manual_ticket, null, null)->>'outcome' = 'accepted';
  foreach code in array array[repeat('3',64), repeat('4',64), repeat('5',64), repeat('6',64), null] loop
    assert public.change_check_in('check-in-test', scanner_id, scanner_hash, 'scan', code, null, null, null)
      = '{"outcome":"invalid"}'::jsonb;
  end loop;
  assert public.change_check_in('check-in-other', scanner_id, scanner_hash, 'scan', repeat('7',64), null, null, null)
    = '{"outcome":"invalid"}'::jsonb;
  assert (select count(*) from public.scan_logs where scanned_by = scanner_id and scan_result = 'invalid'
    and reason in ('cancelled_ticket', 'different_event', 'unpaid_order', 'unknown_ticket')) = 6;

  assert public.change_check_in('check-in-test', scanner_id, scanner_hash, 'correction', null, scanned_ticket, original_time, 'Test')->>'outcome' = 'forbidden';
  assert public.change_check_in('check-in-test', admin_id, admin_hash, 'correction', null, scanned_ticket, original_time + interval '1 second', 'Test')->>'outcome' = 'stale';
  assert public.change_check_in('check-in-test', admin_id, admin_hash, 'correction', null, scanned_ticket, original_time, 'Verkeerd ticket')->>'outcome' = 'corrected';
  assert (select t.ticket_status = 'valid' and t.checked_in_at is null and t.checked_in_by is null
    from public.tickets as t where t.id = scanned_ticket);
  select * into strict audit from public.scan_logs where ticket_id = scanned_ticket and scan_result = 'corrected';
  assert audit.scanned_by = admin_id and audit.previous_checked_in_by = scanner_id
    and audit.previous_checked_in_at = original_time and audit.reason = 'Verkeerd ticket';

  assert public.change_check_in('check-in-test', scanner_id, scanner_hash, 'scan', repeat('1',64), null, null, null)->>'outcome' = 'accepted';
  assert public.change_check_in('check-in-test', admin_id, admin_hash, 'correction', null, scanned_ticket, original_time, 'Oude poging')->>'outcome' = 'stale';
  perform public.close_admin_session(scanner_hash);
  assert public.change_check_in('check-in-test', scanner_id, scanner_hash, 'scan', repeat('1',64), null, null, null)->>'outcome' = 'forbidden';
end;
$$;

rollback;
