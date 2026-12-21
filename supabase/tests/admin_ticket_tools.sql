begin;
set local plpgsql.check_asserts = on;
do $test$
declare
  actor uuid;
  event uuid;
  oid uuid := gen_random_uuid();
  token text := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
  before_count integer;
  num bigint;
  second_num bigint;
  test_id uuid := gen_random_uuid();
begin
  actor := gen_random_uuid();
  insert into auth.users(id,email,email_confirmed_at) values(actor, actor::text || '@example.invalid',now());
  insert into public.admin_users(user_id,full_name) values(actor,'Test');
  select id into strict event from public.events where slug='nanegenmaanden' and not stripe_live;
  insert into ticketing_private.admin_sessions values(token, actor, now()+interval '1 minute');
  before_count := ticketing_private.allocated_seats(event);
  insert into public.orders(id,event_id,purchaser_name,purchaser_email,quantity,unit_price_cents,payment_status,
    reservation_expires_at,paid_at,terms_version,privacy_version,currency)
  values(oid,event,'Test','test@example.invalid',2,800,'paid',now(),now(),'test','test','EUR');
  insert into public.order_attendees values(oid,1,'One'),(oid,2,'Two');
  perform public.issue_paid_tickets(oid,array[repeat('1',64),repeat('2',64)]);
  select min(ticket_number),max(ticket_number) into num,second_num from public.tickets where order_id=oid;
  assert ticketing_private.allocated_seats(event)=before_count+2;
  assert public.admin_cancel_ticket('nanegenmaanden',oid,num,actor,'wrong','test')='forbidden';
  assert public.admin_cancel_ticket('nanegenmaanden',oid,num,actor,token,'test')='busy';
  update public.email_delivery set delivery_status='failed' where order_id=oid;
  assert public.admin_cancel_ticket('nanegenmaanden',oid,num,actor,token,'test')='cancelled';
  assert public.admin_cancel_ticket('nanegenmaanden',oid,num,actor,token,'test')='unavailable';
  assert ticketing_private.allocated_seats(event)=before_count+1;
  assert public.change_check_in('nanegenmaanden',actor,token,'scan',repeat('1',64),null,null,null)->>'outcome'='invalid';
  assert public.change_check_in('nanegenmaanden',actor,token,'scan',repeat('2',64),null,null,null)->>'outcome'='accepted';
  assert public.admin_cancel_ticket('nanegenmaanden',oid,second_num,actor,token,'test')='unavailable';
  assert jsonb_array_length(public.read_ticket_bundle(oid)->'tickets')=1;
  assert (select total_amount_cents=1600 and payment_status='paid' from public.orders where id=oid);
  assert public.register_sandbox_run(actor,test_id,'cs_test_' || test_id::text);
  assert (select count(*)=1 from public.read_sandbox_runs(actor,test_id));
  assert (select count(*)=0 from public.read_sandbox_runs(gen_random_uuid(),test_id));
  assert public.finish_sandbox_run(actor,test_id);
  assert (select sent_at is not null from public.read_sandbox_runs(actor,test_id));
  assert ticketing_private.allocated_seats(event)=before_count+1;
end
$test$;
rollback;
