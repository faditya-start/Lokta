begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

create temp table ids (name text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

-- station X: online, one M compartment. station Y: online, one M compartment. station Z: one L.
insert into public.stations (id, name, type, lat, lng, is_online) values
  ('00000000-0000-4000-8000-00000000000a', 'Station X', 'mrt', -6.29, 106.79, true),
  ('00000000-0000-4000-8000-00000000000b', 'Station Y', 'mrt', -6.27, 106.80, true),
  ('00000000-0000-4000-8000-00000000000c', 'Station Z', 'krl', -6.32, 106.67, true),
  ('00000000-0000-4000-8000-00000000000d', 'Station Off', 'krl', -6.30, 106.70, false);
insert into public.compartments (station_id, number, size) values
  ('00000000-0000-4000-8000-00000000000a', 1, 'M'),
  ('00000000-0000-4000-8000-00000000000b', 1, 'M'),
  ('00000000-0000-4000-8000-00000000000c', 1, 'L'),
  ('00000000-0000-4000-8000-00000000000d', 1, 'M');
insert into public.promos (code, kind, value) values ('DISKON50', 'percent', 50);

insert into ids values
  ('a', tests.create_user('ord-a@test.local')),
  ('b', tests.create_user('ord-b@test.local'));
update public.wallets set balance = 20000 where user_id = (select id from ids where name = 'a');

-- quotes
select tests.authenticate_as((select id from ids where name = 'a'));
select is((public.quote_price('M') ->> 'total')::int, 10000, 'M = 8000 + 2000 fee');
select is((public.quote_price('M', 'DISKON50') ->> 'discount')::int, 4000, '50% promo on base');
select is((public.quote_price('M', 'NOPE') ->> 'promo_valid')::boolean, false, 'unknown promo ignored');

-- create order as A
select lives_ok($$ select public.set_pin('123456') $$, 'A sets PIN');
select throws_ok($$ select public.set_pin('12ab') $$, 'P0001', 'invalid_pin_format', 'PIN must be 6 digits');
insert into ids select 'order1', (public.create_order('00000000-0000-4000-8000-00000000000a', 'M', 'RESI-1')).id;
select is((select status from public.orders where id = (select id from ids where name = 'order1')),
          'pending_payment'::public.order_status, 'order created');
select is((select status from public.compartments where station_id = '00000000-0000-4000-8000-00000000000a'),
          'reserved'::public.compartment_status, 'compartment reserved');
select throws_ok($$ select public.create_order('00000000-0000-4000-8000-00000000000d', 'M', 'RESI-X') $$,
                 'P0001', 'station_offline', 'offline station rejected');

-- B competes for the same last compartment
select tests.authenticate_as((select id from ids where name = 'b'));
select throws_ok($$ select public.create_order('00000000-0000-4000-8000-00000000000a', 'M', 'RESI-2') $$,
                 'P0001', 'no_compartment_available', 'second order fails when full');
select throws_ok(format('select public.pay_order(%L, %L)', (select id from ids where name = 'order1'), 'dana'),
                 'P0001', 'forbidden', 'B cannot pay A''s order');

-- A pays
select tests.authenticate_as((select id from ids where name = 'a'));
select throws_ok(format('select public.pay_order(%L, %L, %L)', (select id from ids where name = 'order1'), 'lokta_credit', '000000'),
                 'P0001', 'invalid_pin', 'wrong PIN rejected');
select is((select balance from public.wallets where user_id = auth.uid()), 20000, 'balance unchanged after wrong PIN');
select is((public.pay_order((select id from ids where name = 'order1'), 'lokta_credit', '123456')).status,
          'awaiting_dropoff'::public.order_status, 'paid with credit');
select is((select balance from public.wallets where user_id = auth.uid()), 10000, 'balance deducted by total');
select throws_ok(format('select public.pay_order(%L, %L)', (select id from ids where name = 'order1'), 'dana'),
                 'P0001', 'invalid_status', 'cannot pay twice');

-- insufficient balance: L costs 14000, balance 10000
insert into ids select 'order3', (public.create_order('00000000-0000-4000-8000-00000000000c', 'L', 'RESI-3')).id;
select throws_ok(format('select public.pay_order(%L, %L, %L)', (select id from ids where name = 'order3'), 'lokta_credit', '123456'),
                 'P0001', 'insufficient_balance', 'insufficient balance rejected');

-- expired reservation
insert into ids select 'order2', (public.create_order('00000000-0000-4000-8000-00000000000b', 'M', 'RESI-4')).id;
select tests.clear_auth();
update public.orders set reserved_until = now() - interval '1 minute' where id = (select id from ids where name = 'order2');
select tests.authenticate_as((select id from ids where name = 'a'));
select throws_ok(format('select public.pay_order(%L, %L)', (select id from ids where name = 'order2'), 'gopay'),
                 'P0001', 'reservation_expired', 'expired reservation rejected');

select tests.clear_auth();
select is(public.expire_reservations(), 1, 'cron job expires the stale reservation');
select is((select status from public.orders where id = (select id from ids where name = 'order2')),
          'expired'::public.order_status, 'order marked expired');

select * from finish();
rollback;
