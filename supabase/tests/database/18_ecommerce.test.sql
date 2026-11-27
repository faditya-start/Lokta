begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

create temp table ids (name text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

insert into public.stations (id, name, type, lat, lng, is_online, current_nonce, nonce_expires_at) values
  ('00000000-0000-4000-8000-0000000018a1', 'Shop Station', 'mrt', -6.29245, 106.79295, true, 'abcabcabcabcabca', now() + interval '1 hour'),
  ('00000000-0000-4000-8000-0000000018a2', 'Offline Station', 'mrt', -6.27, 106.79, false, null, null);
insert into public.compartments (station_id, number, size) values
  ('00000000-0000-4000-8000-0000000018a1', 1, 'M'),
  ('00000000-0000-4000-8000-0000000018a2', 1, 'M');

insert into ids values
  ('a', tests.create_user('eco-a@test.local')),
  ('b', tests.create_user('eco-b@test.local')),
  ('k', tests.create_user('eco-k@test.local', 'courier'));
update public.wallets set balance = 50000 where user_id = (select id from ids where name = 'a');

-- checkout
select tests.authenticate_as((select id from ids where name = 'a'));
insert into ids select 'o', (public.ecommerce_checkout('00000000-0000-4000-8000-0000000018a1', 'M', 'Toko Contoh LOKTA',
  '[{"name":"Kaus Polos","price":79000,"qty":2}]', 'TOKO-0001')).id;
select tests.clear_auth();
select is((select source from public.orders where id = (select id from ids where name = 'o')), 'ecommerce', 'shop order');
select is((select status from public.orders where id = (select id from ids where name = 'o')), 'awaiting_dropoff'::public.order_status, 'paid at the shop');
select ok((select paid_at is not null and reserved_until is null from public.orders where id = (select id from ids where name = 'o')), 'paid, no hold timer');
select is((select c.status from public.orders o join public.compartments c on c.id = o.compartment_id where o.id = (select id from ids where name = 'o')),
          'reserved'::public.compartment_status, 'compartment reserved');
select is((select balance from public.wallets where user_id = (select id from ids where name = 'a')), 50000, 'LOKTA Credit untouched');
select is((select count(*)::int from public.order_events where order_id = (select id from ids where name = 'o') and lat is not null), 1, 'one seller waypoint');
select is((select location from public.order_events where order_id = (select id from ids where name = 'o') and lat is not null), 'Gudang Penjual, BSD City', 'seller location');
select is((select count(*)::int from public.notifications where user_id = (select id from ids where name = 'a') and type = 'payment_success'), 1, 'customer told it is paid');

select tests.authenticate_as((select id from ids where name = 'a'));
select throws_ok($$ select public.ecommerce_checkout('00000000-0000-4000-8000-0000000018a2', 'M', 'Toko', '[{"name":"X","price":1,"qty":1}]', 'R') $$,
                 'P0001', 'station_offline', 'offline station refused');
select throws_ok($$ select public.ecommerce_checkout('00000000-0000-4000-8000-0000000018a1', 'S', 'Toko', '[]', 'R') $$,
                 'P0001', 'invalid_items', 'empty cart refused');
select tests.clear_auth();
select is((select count(*)::int from public.orders where customer_id = (select id from ids where name = 'a')), 1, 'no order from a refused checkout');

-- the journey
select tests.authenticate_as((select id from ids where name = 'a'));
select is((public.ecommerce_advance((select id from ids where name = 'o'))).location, 'Pusat Sortir, Tangerang', 'step 1: sorting');
select tests.clear_auth();
select is((select status from public.orders where id = (select id from ids where name = 'o')), 'in_transit'::public.order_status, 'now in transit');
select is((select count(*)::int from public.notifications where user_id = (select id from ids where name = 'a') and type = 'in_transit'), 1, 'told it is on the way');
select tests.authenticate_as((select id from ids where name = 'a'));
select is((public.ecommerce_advance((select id from ids where name = 'o'))).location, 'Transit Hub, Jakarta Selatan', 'step 2: transit hub');
select ok((select (e.lat between -6.29245 and -6.2615) from public.ecommerce_advance((select id from ids where name = 'o')) e),
          'step 3: on the way, between the hub and the station');
select throws_ok(format('select public.ecommerce_advance(%L)', (select id from ids where name = 'o')), 'P0001', 'journey_complete', 'no step after the last');
select tests.clear_auth();
select is((select count(*)::int from public.order_events where order_id = (select id from ids where name = 'o') and lat is not null), 4, 'four waypoints, no duplicates');

-- others
select tests.authenticate_as((select id from ids where name = 'b'));
select throws_ok(format('select public.ecommerce_advance(%L)', (select id from ids where name = 'o')), 'P0001', 'forbidden', 'another customer refused');

-- a courier claims the parcel at the hub, so the customer can follow them
select tests.authenticate_as((select id from ids where name = 'k'));
select is((public.courier_pickup((select id from ids where name = 'o'))).status, 'in_transit'::public.order_status,
          'an unclaimed in-transit parcel can be claimed, status unchanged');
select tests.clear_auth();
select is((select courier_id from public.orders where id = (select id from ids where name = 'o')),
          (select id from ids where name = 'k'), 'now carried by this courier');
select tests.authenticate_as((select id from ids where name = 'k'));
select public.courier_update_location(-6.27, 106.80);
select tests.authenticate_as((select id from ids where name = 'a'));
select ok(jsonb_typeof(public.order_tracking((select id from ids where name = 'o')) -> 'courier') = 'object',
          'the customer sees the courier once claimed');
select tests.authenticate_as((select id from ids where name = 'k'));
select throws_ok(format('select public.courier_pickup(%L)', (select id from ids where name = 'o')), 'P0001', 'invalid_status',
                 'claiming it twice is refused');

-- the courier drops it
select tests.authenticate_as((select id from ids where name = 'k'));
select is(public.request_unlock('00000000-0000-4000-8000-0000000018a1', 'abcabcabcabcabca', (select id from ids where name = 'o')) ->> 'status',
          'unlocking', 'courier drops the shop parcel');

select * from finish();
rollback;
