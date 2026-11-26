begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

create temp table ids (name text primary key, id uuid) on commit drop;
create temp table vals (name text primary key, v text) on commit drop;
grant select, insert, update on ids, vals to authenticated;

insert into public.stations (id, name, type, lat, lng, is_online) values
  ('00000000-0000-4000-8000-0000000000f1', 'MRT Fatmawati', 'mrt', -6.2925, 106.7975, true),
  ('00000000-0000-4000-8000-0000000000f2', 'MRT Cipete Raya', 'mrt', -6.2783, 106.7975, true);
insert into public.compartments (id, station_id, number, size) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000f1', 13, 'M'),
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000f1', 14, 'S'),
  ('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000f1', 15, 'S'),
  ('00000000-0000-4000-8000-0000000000c9', '00000000-0000-4000-8000-0000000000f2', 1, 'M');

insert into ids values
  ('a', tests.create_user('unl-a@test.local')),
  ('k', tests.create_user('unl-k@test.local', 'courier')),
  ('admin', tests.create_user('unl-admin@test.local', 'admin')),
  ('dev_x', tests.create_user('unl-devx@test.local', 'device', '00000000-0000-4000-8000-0000000000f1')),
  ('dev_y', tests.create_user('unl-devy@test.local', 'device', '00000000-0000-4000-8000-0000000000f2'));

-- paid order for A in compartment #13 at X
insert into public.orders (id, code, customer_id, station_id, compartment_id, size, status, paid_at)
values ('00000000-0000-4000-8000-0000000000e1', 'LKT100001', (select id from ids where name = 'a'),
        '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c1', 'M', 'awaiting_dropoff', now());
update public.compartments set status = 'reserved' where id = '00000000-0000-4000-8000-0000000000c1';

-- device X rotates twice: N1 then N2; then N1 is made stale
select tests.authenticate_as((select id from ids where name = 'dev_x'));
insert into vals select 'n1', public.device_rotate_nonce() ->> 'nonce';
select ok((select v from vals where name = 'n1') ~ '^[0-9a-f]{16}$', 'device gets a 16-hex nonce');
insert into vals select 'r2', public.device_rotate_nonce()::text;
insert into vals select 'n2', (v::jsonb) ->> 'nonce' from vals where name = 'r2';
insert into vals select 'code', (v::jsonb) ->> 'short_code' from vals where name = 'r2';
select ok((select v from vals where name = 'code') ~ '^[A-HJ-NP-Z2-9]{6}$', 'short code is 6 unambiguous chars');
select tests.clear_auth();
update public.stations set prev_nonce_expires_at = now() - interval '10 seconds'
where id = '00000000-0000-4000-8000-0000000000f1';
-- device Y nonce
select tests.authenticate_as((select id from ids where name = 'dev_y'));
insert into vals select 'ny', public.device_rotate_nonce() ->> 'nonce';

-- customer before drop-off
select tests.authenticate_as((select id from ids where name = 'a'));
select throws_ok(format('select public.request_unlock(%L, %L)', '00000000-0000-4000-8000-0000000000f1', (select v from vals where name = 'n2')),
                 'P0001', 'no_eligible_order', 'customer cannot open before drop-off');
select throws_ok(format('select public.request_unlock(%L, %L)', '00000000-0000-4000-8000-0000000000f1', (select v from vals where name = 'n1')),
                 'P0001', 'qr_expired', 'stale QR rejected');
select throws_ok(format('select public.request_unlock(%L, %L)', '00000000-0000-4000-8000-0000000000f2', (select v from vals where name = 'ny')),
                 'P0001', 'no_eligible_order', 'wrong station rejected');
select throws_ok($$ select public.device_heartbeat(90, 40) $$, 'P0001', 'forbidden', 'non-device cannot report');

-- courier drop-off: first attempt closes the door without a parcel
select tests.authenticate_as((select id from ids where name = 'k'));
select is(public.request_unlock('00000000-0000-4000-8000-0000000000f1', (select v from vals where name = 'n2')) ->> 'status',
          'unlocking', 'courier unlocks for drop-off');
select is((select courier_id from public.orders where id = '00000000-0000-4000-8000-0000000000e1'),
          (select id from ids where name = 'k'), 'courier claimed the order');

select tests.authenticate_as((select id from ids where name = 'dev_x'));
select public.device_report('00000000-0000-4000-8000-0000000000c1', 'door_open');
select is((select status from public.unlock_commands order by created_at desc limit 1),
          'executed'::public.unlock_status, 'door_open marks command executed');
select public.device_report('00000000-0000-4000-8000-0000000000c1', 'door_close');
select is((select status from public.orders where id = '00000000-0000-4000-8000-0000000000e1'),
          'awaiting_dropoff'::public.order_status, 'closing empty door keeps order waiting');
select is((select status from public.compartments where id = '00000000-0000-4000-8000-0000000000c1'),
          'reserved'::public.compartment_status, 'compartment stays reserved');

-- courier retries and drops the parcel
select tests.authenticate_as((select id from ids where name = 'k'));
select is(public.request_unlock('00000000-0000-4000-8000-0000000000f1', (select v from vals where name = 'n2')) ->> 'status',
          'unlocking', 'courier can scan again');
select tests.authenticate_as((select id from ids where name = 'dev_x'));
select public.device_report('00000000-0000-4000-8000-0000000000c1', 'door_open');
select public.device_report('00000000-0000-4000-8000-0000000000c1', 'parcel_in');
select public.device_report('00000000-0000-4000-8000-0000000000c1', 'door_close');
select is((select status from public.orders where id = '00000000-0000-4000-8000-0000000000e1'),
          'ready_for_pickup'::public.order_status, 'parcel detected -> ready');
select is((select status from public.compartments where id = '00000000-0000-4000-8000-0000000000c1'),
          'occupied'::public.compartment_status, 'compartment occupied');
select tests.clear_auth();
select is((select body from public.notifications where user_id = (select id from ids where name = 'a') and type = 'ready_for_pickup'),
          'Locker #13 at MRT Fatmawati', 'customer notified with locker and station');

-- customer picks up with the manual short code in lower case
select tests.authenticate_as((select id from ids where name = 'a'));
select is(public.request_unlock('00000000-0000-4000-8000-0000000000f1', lower((select v from vals where name = 'code'))) ->> 'status',
          'unlocking', 'manual short code works');
select tests.authenticate_as((select id from ids where name = 'dev_x'));
select public.device_report('00000000-0000-4000-8000-0000000000c1', 'door_open');
select public.device_report('00000000-0000-4000-8000-0000000000c1', 'parcel_out');
select public.device_report('00000000-0000-4000-8000-0000000000c1', 'door_close');
select is((select status from public.orders where id = '00000000-0000-4000-8000-0000000000e1'),
          'completed'::public.order_status, 'pickup completes order');
select is((select status from public.compartments where id = '00000000-0000-4000-8000-0000000000c1'),
          'available'::public.compartment_status, 'compartment freed');

-- two ready orders at X -> choose_order, no command created
select tests.clear_auth();
insert into public.orders (code, customer_id, station_id, compartment_id, size, status, ready_at) values
  ('LKT100002', (select id from ids where name = 'a'), '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c2', 'S', 'ready_for_pickup', now()),
  ('LKT100003', (select id from ids where name = 'a'), '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c3', 'S', 'ready_for_pickup', now() - interval '25 hours');
update public.compartments set status = 'occupied', has_parcel = true
where id in ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000c3');
insert into vals select 'cmds', count(*)::text from public.unlock_commands;
select tests.authenticate_as((select id from ids where name = 'a'));
select is(jsonb_array_length(public.request_unlock('00000000-0000-4000-8000-0000000000f1', (select v from vals where name = 'n2')) -> 'orders'),
          2, 'two eligible orders -> choose_order list');
select tests.clear_auth();
select is((select count(*)::text from public.unlock_commands), (select v from vals where name = 'cmds'), 'no command created while choosing');

-- overdue
select is(public.mark_overdue_orders(), 1, 'one order past free storage');
select is((select status from public.orders where code = 'LKT100003'), 'overdue'::public.order_status, 'order marked overdue');
select tests.authenticate_as((select id from ids where name = 'a'));
select throws_ok(format('select public.request_unlock(%L, %L, %L)', '00000000-0000-4000-8000-0000000000f1',
                        (select v from vals where name = 'n2'), (select id from public.orders where code = 'LKT100003')),
                 'P0001', 'overdue_fee_unpaid', 'overdue order is blocked until the fee is paid');

-- QR state never initialised / rotated only once must not accept arbitrary codes
select tests.clear_auth();
insert into public.stations (id, name, type, lat, lng, is_online)
values ('00000000-0000-4000-8000-0000000000f3', 'Fresh Station', 'office', -6.2, 106.8, true);
insert into ids values ('dev_z', tests.create_user('unl-devz@test.local', 'device', '00000000-0000-4000-8000-0000000000f3'));
select tests.authenticate_as((select id from ids where name = 'k'));
select throws_ok($$ select public.request_unlock('00000000-0000-4000-8000-0000000000f3', 'TOTALLY-WRONG') $$,
                 'P0001', 'qr_expired', 'never-rotated station rejects any code');
select tests.authenticate_as((select id from ids where name = 'dev_z'));
select public.device_rotate_nonce();
select tests.authenticate_as((select id from ids where name = 'k'));
select throws_ok($$ select public.request_unlock('00000000-0000-4000-8000-0000000000f3', 'WRONG2') $$,
                 'P0001', 'qr_expired', 'once-rotated station rejects a wrong code');

-- a second courier cannot take an order already claimed by another courier
select tests.clear_auth();
insert into ids values ('k2', tests.create_user('unl-k2@test.local', 'courier'));
insert into public.orders (code, customer_id, courier_id, station_id, compartment_id, size, status, paid_at)
values ('LKT100004', (select id from ids where name = 'a'), (select id from ids where name = 'k'),
        '00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000c9', 'M', 'awaiting_dropoff', now());
select tests.authenticate_as((select id from ids where name = 'k2'));
select throws_ok(format('select public.request_unlock(%L, %L)', '00000000-0000-4000-8000-0000000000f2', (select v from vals where name = 'ny')),
                 'P0001', 'no_eligible_order', 'courier cannot unlock an order claimed by another courier');

-- admin
select tests.authenticate_as((select id from ids where name = 'admin'));
select throws_ok($$ select public.admin_unlock('00000000-0000-4000-8000-0000000000c1', '') $$,
                 'P0001', 'reason_required', 'admin must give a reason');

select * from finish();
rollback;
