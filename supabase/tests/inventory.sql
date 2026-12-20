-- Run as the database owner on an isolated development database with all migrations.
-- Fixtures and changes are rolled back.
begin;
set local plpgsql.check_asserts = on;

do $$
declare
  row_data record;
  table_name text;
  api_role text;
  reserve_signature text := 'public.reserve_tickets(text,uuid,integer,text,text,text[],text,text)';
begin
  select * into strict row_data from public.ticket_availability('nanegenmaanden');
  assert row_data.capacity = 56 and row_data.available_tickets = 56
    and row_data.unit_price_cents = 800 and row_data.currency = 'EUR' and not row_data.sales_open,
    'Premiere must start closed with 56 seats at EUR 8.00';

  foreach table_name in array array['events', 'orders', 'order_attendees', 'admin_users', 'tickets',
      'scan_logs', 'processed_webhook_events', 'email_delivery'] loop
    assert (select relrowsecurity from pg_class where oid = ('public.' || table_name)::regclass);
    foreach api_role in array array['anon', 'authenticated'] loop
      assert not has_table_privilege(api_role, 'public.' || table_name, 'SELECT,INSERT,UPDATE,DELETE');
    end loop;
    assert has_table_privilege('service_role', 'public.' || table_name, 'SELECT');
    assert not has_table_privilege('service_role', 'public.' || table_name, 'INSERT,UPDATE,DELETE');
  end loop;

  foreach api_role in array array['anon', 'authenticated'] loop
    assert not exists (
      select 1
      from pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and has_function_privilege(api_role, p.oid, 'EXECUTE')
        and not exists (
          select 1 from pg_depend d
          where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
        )
    ), format('A public application function granted EXECUTE to %s', api_role);
    assert not has_schema_privilege(api_role, 'ticketing_private', 'USAGE');
  end loop;
  assert has_function_privilege('service_role', reserve_signature, 'EXECUTE');
end;
$$;

insert into public.events (
  slug, title, description, venue, screening_room, city, starts_at, ends_at,
  capacity, ticket_price_cents, sales_enabled
) values (
  'inventory-test', 'Test', 'Synthetic data', 'Test', 'Test', 'Test',
  now() + interval '1 day', now() + interval '1 day 2 hours', 56, 800, true
);

set local role service_role;

do $$
declare
  first_request uuid := gen_random_uuid();
  last_request uuid := gen_random_uuid();
  names text[] := array(select 'Testbezoeker ' || n from generate_series(1, 55) as n);
  first_order record;
  repeated_order record;
begin
  begin
    perform public.reserve_tickets('nanegenmaanden', gen_random_uuid(), 1, 'Koper',
      'test@example.com', array['Testbezoeker'], 'terms-test', 'privacy-test');
    raise exception 'Closed sales unexpectedly accepted a reservation';
  exception when sqlstate 'PT409' then
    assert sqlerrm = 'sales_closed';
  end;

  begin
    perform public.reserve_tickets('inventory-test', gen_random_uuid(), 2, 'Koper',
      'test@example.com', array['Testbezoeker'], 'terms-test', 'privacy-test');
    raise exception 'Mismatched attendee count unexpectedly accepted';
  exception when invalid_parameter_value then
    assert sqlerrm = 'invalid_reservation';
  end;

  select * into strict first_order
  from public.reserve_tickets('inventory-test', first_request, 55, ' Testkoper ',
    'test@example.com', names, 'terms-test', 'privacy-test');
  select * into strict repeated_order
  from public.reserve_tickets('inventory-test', first_request, 55, 'Testkoper',
    'test@example.com', names, 'terms-test', 'privacy-test');

  assert first_order = repeated_order;
  assert first_order.total_amount_cents = 44000 and first_order.payment_status = 'pending';
  assert (select count(*) from public.order_attendees where order_id = first_request) = 55;
  assert (select available_tickets from public.ticket_availability('inventory-test')) = 1;

  begin
    perform public.reserve_tickets('inventory-test', first_request, 55, 'Anders',
      'test@example.com', names, 'terms-test', 'privacy-test');
    raise exception 'Changed input unexpectedly accepted for an existing attempt';
  exception when sqlstate 'PT409' then
    assert sqlerrm = 'checkout_attempt_conflict';
  end;

  perform public.reserve_tickets('inventory-test', last_request, 1, 'Testkoper',
    'test@example.com', array['Laatste plaats'], 'terms-test', 'privacy-test');
  assert (select available_tickets from public.ticket_availability('inventory-test')) = 0;

  begin
    perform public.reserve_tickets('inventory-test', gen_random_uuid(), 1, 'Testkoper',
      'test@example.com', array['Boven limiet'], 'terms-test', 'privacy-test');
    raise exception 'Reservation for the 57th seat unexpectedly accepted';
  exception when sqlstate 'PT409' then
    assert sqlerrm = 'insufficient_inventory';
  end;

  begin
    update public.orders set payment_status = 'expired' where id = last_request;
    raise exception 'service_role unexpectedly allowed to overwrite order status directly';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

reset role;

-- Simulate state already verified by a provider. Payment transitions are added in phase 5.
update public.orders set payment_status = 'processing', reservation_expires_at = now() - interval '1 hour'
where event_id = (select id from public.events where slug = 'inventory-test') and quantity = 1;
update public.orders set payment_status = 'refunded', paid_at = now()
where event_id = (select id from public.events where slug = 'inventory-test') and quantity = 55;

do $$
begin
  assert (select available_tickets from public.ticket_availability('inventory-test')) = 0,
    'Processing and refunded orders must remain allocated';
end;
$$;

update public.orders set payment_status = 'expired'
where event_id = (select id from public.events where slug = 'inventory-test') and quantity = 1;

do $$
begin
  assert (select available_tickets from public.ticket_availability('inventory-test')) = 1,
    'A terminal expired order must release its seat';
end;
$$;

rollback;
