begin;
set local plpgsql.check_asserts = on;

insert into public.events (
  slug, title, description, venue, screening_room, city, starts_at, ends_at,
  capacity, ticket_price_cents, sales_enabled
) values (
  'admin-test', 'Test', 'Synthetic data', 'Test', 'Test', 'Test',
  now() + interval '1 day', now() + interval '2 days', 4, 800, true
);

insert into auth.users (id) values
  ('79ae5dcb-af24-40b6-9fcc-b33c0698ff00'),
  ('79ae5dcb-af24-40b6-9fcc-b33c0698ff01'),
  ('79ae5dcb-af24-40b6-9fcc-b33c0698ff02'),
  ('79ae5dcb-af24-40b6-9fcc-b33c0698ff03');
insert into public.admin_users (user_id, full_name, role, active) values
  ('79ae5dcb-af24-40b6-9fcc-b33c0698ff00', 'Test Beheer', 'admin', true),
  ('79ae5dcb-af24-40b6-9fcc-b33c0698ff01', 'Test Inactief', 'admin', false),
  ('79ae5dcb-af24-40b6-9fcc-b33c0698ff02', 'Test Scanner', 'check_in', true);

set local role service_role;

do $$
declare
  admin_id uuid := '79ae5dcb-af24-40b6-9fcc-b33c0698ff00';
  admin_hash text := repeat('a',64);
  fixture_order_id uuid := '3f36d922-6a25-4440-a24b-932b79121eaa';
  other_order uuid := gen_random_uuid();
  dashboard record;
  detail jsonb;
  sample_ticket bigint;
begin
  assert not has_function_privilege('anon', 'public.admin_order_detail(text,uuid)', 'EXECUTE');
  assert not has_function_privilege('authenticated', 'public.admin_export_rows(text,text,text,text)', 'EXECUTE');
  assert not has_function_privilege('authenticated', 'public.enqueue_admin_resend(text,uuid,uuid,text)', 'EXECUTE');
  assert not has_table_privilege('service_role', 'ticketing_private.admin_sessions', 'SELECT');
  assert not public.open_admin_session('79ae5dcb-af24-40b6-9fcc-b33c0698ff01', repeat('b', 64), 3600);
  assert public.open_admin_session('79ae5dcb-af24-40b6-9fcc-b33c0698ff02', repeat('c', 64), 3600);
  assert not exists (select 1 from public.read_admin_session('79ae5dcb-af24-40b6-9fcc-b33c0698ff02', repeat('c', 64)));
  assert not public.open_admin_session('79ae5dcb-af24-40b6-9fcc-b33c0698ff03', repeat('d', 64), 3600);
  assert public.open_admin_session(admin_id, admin_hash, 3600);
  assert (select full_name from public.read_admin_session(admin_id, admin_hash)) = 'Test Beheer';
  assert not exists (select 1 from public.read_admin_session(admin_id, repeat('f', 64)));

  perform public.reserve_tickets('admin-test', fixture_order_id, 2, 'Koper Eén', 'one@example.com',
    array['Bezoeker Één', 'Bezoeker Twee'], 'test', 'test');
  perform public.reserve_tickets('admin-test', other_order, 1, 'Koper Twee', 'two@example.com',
    array['Bezoeker Drie'], 'test', 'test');
  assert public.enqueue_admin_resend('admin-test', fixture_order_id, admin_id, admin_hash) = 'unavailable';
  perform public.fulfill_stripe_checkout(fixture_order_id, 'cs_test_administration', 'pi_administration', 'paid', 2,
    800, 1600, 'EUR', now() + interval '35 minutes', 'evt_administration', 'checkout.session.completed',
    array[repeat(md5(gen_random_uuid()::text), 2), repeat(md5(gen_random_uuid()::text), 2)]);
  assert (select count(*) from public.admin_list_orders('admin-test', 'one@example', 'paid', 25, 0)) = 1;
  assert (select count(*) from public.admin_list_orders('admin-test', '%', null, 25, 0)) = 0;
  assert (select count(*) from public.admin_list_tickets('admin-test', 'bezoeker', 'valid', 25, 0)) = 2;
  select min(t.ticket_number) into sample_ticket from public.admin_list_tickets('admin-test', '', null, 25, 0) as t;
  assert (select count(*) from public.admin_list_tickets(
    'admin-test', 'NNM-' || lpad(sample_ticket::text, greatest(4, length(sample_ticket::text)), '0'), null, 25, 0
  )) = 1;
  assert jsonb_array_length(public.admin_export_rows('admin-test', 'orders', '', 'paid')) = 1;
  assert jsonb_array_length(public.admin_export_rows('admin-test', 'tickets', '', null)) = 2;

  select * into strict dashboard from public.admin_dashboard('admin-test');
  assert dashboard.revenue_cents = 1600 and dashboard.sold = 2 and dashboard.reserved = 1
    and dashboard.available = 1 and dashboard.order_count = 2
    and dashboard.checked_in = 0 and dashboard.awaiting_check_in = 2;
  detail := public.admin_order_detail('admin-test', fixture_order_id);
  assert jsonb_array_length(detail->'attendees') = 2 and jsonb_array_length(detail->'mail') = 1;
  assert not (detail::text like '%secure_qr_token%' or detail::text like '%encrypted_provider_payload%');
  assert public.admin_order_detail('nanegenmaanden', fixture_order_id) is null;
  assert public.enqueue_admin_resend('admin-test', fixture_order_id, admin_id, admin_hash) = 'already_queued';
end;
$$;

reset role;
update public.email_delivery set delivery_status = 'failed' where order_id = '3f36d922-6a25-4440-a24b-932b79121eaa';
update public.tickets set ticket_status = 'checked_in', checked_in_at = now(), checked_in_by = '79ae5dcb-af24-40b6-9fcc-b33c0698ff00'
where order_id = '3f36d922-6a25-4440-a24b-932b79121eaa' and attendee_position = 1;

set local role service_role;
do $$
declare
  admin_id uuid := '79ae5dcb-af24-40b6-9fcc-b33c0698ff00';
  admin_hash text := repeat('a',64);
  fixture_order_id uuid := '3f36d922-6a25-4440-a24b-932b79121eaa';
begin
  assert (select checked_in = 1 and awaiting_check_in = 1 from public.admin_dashboard('admin-test'));
  assert (select count(*) from public.admin_list_tickets('admin-test', '', 'checked_in', 25, 0)) = 1;
  assert public.enqueue_admin_resend('admin-test', fixture_order_id, admin_id, repeat('f', 64)) = 'forbidden';
  assert public.enqueue_admin_resend('admin-test', fixture_order_id, admin_id, admin_hash) = 'queued';
  assert public.enqueue_admin_resend('admin-test', fixture_order_id, admin_id, admin_hash) = 'already_queued';
  assert (select count(*) from public.email_delivery as d where d.order_id = fixture_order_id
    and d.message_kind = 'resend' and d.requested_by = admin_id) = 1;
  perform public.close_admin_session(admin_hash);
  assert not exists (select 1 from public.read_admin_session(admin_id, admin_hash));
  assert public.enqueue_admin_resend('admin-test', fixture_order_id, admin_id, admin_hash) = 'forbidden';
  assert public.open_admin_session(admin_id, repeat('b',64), 3600);
end;
$$;

reset role;
update public.admin_users set active = false where user_id = '79ae5dcb-af24-40b6-9fcc-b33c0698ff00';
set local role service_role;
do $$
begin
  assert not exists (select 1 from public.read_admin_session('79ae5dcb-af24-40b6-9fcc-b33c0698ff00', repeat('b',64)));
end;
$$;

reset role;
update public.admin_users set active = true where user_id = '79ae5dcb-af24-40b6-9fcc-b33c0698ff00';
set local role service_role;
do $$
begin
  assert not exists (select 1 from public.read_admin_session('79ae5dcb-af24-40b6-9fcc-b33c0698ff00', repeat('b',64))),
    'Reactivating a member must not reactivate an old session';
end;
$$;

rollback;
