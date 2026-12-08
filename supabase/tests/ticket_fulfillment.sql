begin;
set local plpgsql.check_asserts = on;

insert into public.events (
  slug, title, description, venue, screening_room, city, starts_at, ends_at,
  capacity, ticket_price_cents, sales_enabled
) values (
  'fulfillment-test', 'Test', 'Synthetic data', 'Test', 'Test', 'Test',
  now() + interval '1 day', now() + interval '2 days', 2, 800, true
);

set local role service_role;

do $$
declare
  checkout_id uuid := gen_random_uuid();
  session_expiry timestamptz := now() + interval '35 minutes';
  hashes text[] := array[repeat(md5(gen_random_uuid()::text), 2), repeat(md5(gen_random_uuid()::text), 2)];
  bundle jsonb;
  job record;
begin
  assert not has_function_privilege('anon', 'public.read_ticket_bundle(uuid)', 'EXECUTE');
  assert not has_function_privilege('authenticated', 'public.claim_ticket_email(uuid)', 'EXECUTE');
  assert not has_function_privilege('service_role', 'public.sync_stripe_checkout(uuid,text,text,text,integer,integer,integer,text,timestamptz,text,text)', 'EXECUTE');

  perform public.reserve_tickets('fulfillment-test', checkout_id, 2, 'Test', 'test@example.com',
    array['Bezoeker Één', 'Bezoeker Twee'], 'test', 'test');
  assert public.read_ticket_bundle(checkout_id) is null;
  assert not exists (select 1 from public.claim_ticket_email(checkout_id));

  begin
    perform public.fulfill_stripe_checkout(checkout_id, 'cs_test_tickettest', 'pi_tickettest', 'paid', 2,
      800, 1600, 'EUR', session_expiry, 'evt_ticket_bad', 'checkout.session.completed', array[hashes[1]]);
    raise exception 'Incomplete fulfillment unexpectedly succeeded';
  exception when invalid_parameter_value then
    assert (select payment_status from public.orders where id = checkout_id) = 'pending';
    assert not exists (select 1 from public.processed_webhook_events where stripe_event_id = 'evt_ticket_bad');
  end;
  assert public.fulfill_stripe_checkout(checkout_id, 'cs_test_tickettest', 'pi_tickettest', 'paid', 2,
    800, 1600, 'EUR', session_expiry, 'evt_ticket_paid', 'checkout.session.completed', hashes) = 'paid';
  perform public.fulfill_stripe_checkout(checkout_id, 'cs_test_tickettest', 'pi_tickettest', 'paid', 2,
    800, 1600, 'EUR', session_expiry, 'evt_ticket_paid', 'checkout.session.completed', hashes);
  assert (select count(*) from public.email_delivery where order_id = checkout_id) = 1;
  assert (select count(distinct secure_qr_token_hash) from public.tickets where order_id = checkout_id and encrypted_qr_token is null) = 2;
  bundle := public.read_ticket_bundle(checkout_id);
  assert jsonb_array_length(bundle -> 'tickets') = 2;
  assert bundle #>> '{tickets,0,name}' = 'Bezoeker Één';
  assert bundle #>> '{tickets,1,hash}' = hashes[2];

  select * into strict job from public.claim_ticket_email(checkout_id);
  assert not exists (select 1 from public.claim_ticket_email(checkout_id)), 'A second worker must not lease the same job';
  assert not public.store_ticket_email_payload(job.job_id, gen_random_uuid(), 'fixture');
  assert public.store_ticket_email_payload(job.job_id, job.lease_id, 'fixture');
  assert not public.store_ticket_email_payload(job.job_id, job.lease_id, 'different');
  assert public.finish_ticket_email(job.job_id, job.lease_id, null, 'test_timeout', true);
  assert (select delivery_status = 'queued' and encrypted_provider_payload = 'fixture' from public.email_delivery where id = job.job_id);
  assert not exists (select 1 from public.claim_ticket_email(checkout_id)), 'Retry should respect the next attempt timestamp';

  perform set_config('nanegenmaanden.test_email_job', job.job_id::text, true);
end;
$$;

reset role;

update public.email_delivery set next_attempt_at = now() - interval '1 minute'
where id = current_setting('nanegenmaanden.test_email_job')::uuid;

set local role service_role;

do $$
declare
  job record;
  first_job uuid := current_setting('nanegenmaanden.test_email_job')::uuid;
  checkout_id uuid;
begin
  select order_id into strict checkout_id from public.email_delivery where id = first_job;
  select * into strict job from public.claim_ticket_email(checkout_id);
  assert job.job_id = first_job and job.encrypted_payload = 'fixture';
  assert public.finish_ticket_email(job.job_id, job.lease_id, 'provider-ticket-test', null, false);
  assert (select delivery_status = 'sent' and attempt_count = 2 and encrypted_provider_payload is null
    from public.email_delivery where id = first_job);
  assert not exists (select 1 from public.claim_ticket_email(checkout_id));
end;
$$;

reset role;

insert into public.events (
  slug, title, description, venue, screening_room, city, starts_at, ends_at,
  capacity, ticket_price_cents, sales_enabled
) values (
  'fulfillment-backfill', 'Test', 'Synthetic data', 'Test', 'Test', 'Test',
  now() + interval '1 day', now() + interval '2 days', 1, 800, true
);

set local role service_role;

do $$
declare
  checkout_id uuid := gen_random_uuid();
  hashes text[] := array[repeat(md5(gen_random_uuid()::text), 2)];
begin
  perform public.reserve_tickets('fulfillment-backfill', checkout_id, 1, 'Test', 'test@example.com',
    array['Test'], 'test', 'test');
  perform ticketing_private.sync_stripe_checkout(checkout_id, 'cs_test_ticketold', 'pi_ticketold', 'paid', 1,
    800, 800, 'EUR', now() + interval '35 minutes', 'evt_ticket_old', 'checkout.session.completed');
  assert exists (select 1 from public.paid_orders_needing_tickets() where order_id = checkout_id);
  perform public.issue_paid_tickets(checkout_id, hashes);
  perform public.issue_paid_tickets(checkout_id, hashes);
  assert not exists (select 1 from public.paid_orders_needing_tickets() where order_id = checkout_id);
  assert (select count(*) from public.email_delivery where order_id = checkout_id) = 1;
end;
$$;

rollback;
