-- LOKTA demo seed (PRD §14). Local development only.
-- Demo passwords follow the role: customer123, courier123, admin123, device123

select setseed(0.42);

-- ---------- stations ----------
insert into public.stations (id, name, type, address, lat, lng, is_online, battery_pct, solar_watt, last_heartbeat_at) values
  ('5a000000-0000-4000-8000-000000000001', 'MRT Fatmawati',        'mrt',       'Jl. RS Fatmawati Raya, Cilandak, Jakarta Selatan',      -6.29245, 106.79295, true, 92, 180, now()),
  ('5a000000-0000-4000-8000-000000000002', 'MRT Cipete Raya',      'mrt',       'Jl. RS Fatmawati Raya, Cipete, Jakarta Selatan',        -6.27836, 106.79770, true, 88, 165, now()),
  ('5a000000-0000-4000-8000-000000000003', 'MRT Haji Nawi',        'mrt',       'Jl. RS Fatmawati Raya, Gandaria, Jakarta Selatan',      -6.26672, 106.79735, true, 76, 150, now()),
  ('5a000000-0000-4000-8000-000000000004', 'MRT Blok M',           'mrt',       'Jl. Sisingamangaraja, Kebayoran Baru, Jakarta Selatan', -6.24413, 106.79852, true, 81, 172, now()),
  ('5a000000-0000-4000-8000-000000000005', 'Stasiun KRL Serpong',  'krl',       'Jl. Stasiun Serpong, Tangerang Selatan',                -6.32003, 106.66553, true, 95, 190, now()),
  ('5a000000-0000-4000-8000-000000000006', 'Stasiun KRL Tebet',    'krl',       'Jl. Tebet Raya, Jakarta Selatan',                       -6.22618, 106.85823, true, 69, 120, now()),
  ('5a000000-0000-4000-8000-000000000007', 'Apartemen Kalibata City', 'apartment', 'Jl. Raya Kalibata, Pancoran, Jakarta Selatan',     -6.25790, 106.84957, true, 84, 160, now()),
  ('5a000000-0000-4000-8000-000000000008', 'Kampus UPN Veteran Jakarta', 'campus', 'Jl. RS Fatmawati Raya, Pondok Labu, Jakarta Selatan', -6.31571, 106.79486, true, 90, 175, now());

-- 16 compartments per station: #1-8 S, #9-13 M, #14-16 L
insert into public.compartments (station_id, number, size, temperature_c)
select s.id, n,
       case when n <= 8 then 'S' when n <= 13 then 'M' else 'L' end::public.compartment_size,
       round((27 + random() * 4)::numeric, 1)
from public.stations s cross join generate_series(1, 16) n;

-- ---------- demo accounts ----------
create or replace function pg_temp.demo_user(p_id uuid, p_email text, p_name text, p_phone text,
                                             p_role public.user_role, p_station uuid default null)
returns uuid language plpgsql as $$
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change, email_change_token_new)
  values (p_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email,
          extensions.crypt(p_role::text || '123', extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}',
          jsonb_build_object('full_name', p_name, 'phone', p_phone), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
  values (gen_random_uuid(), p_id, p_id::text,
          jsonb_build_object('sub', p_id::text, 'email', p_email, 'email_verified', true),
          'email', now(), now(), now());
  update public.profiles set role = p_role, station_id = p_station where id = p_id;
  return p_id;
end;
$$;

select pg_temp.demo_user('ac000000-0000-4000-8000-000000000001', 'customer@lokta.test', 'Daffa Aditya', '08878876554', 'customer');
select pg_temp.demo_user('ac000000-0000-4000-8000-000000000002', 'courier@lokta.test', 'Budi Kurir', '081200000002', 'courier');
select pg_temp.demo_user('ac000000-0000-4000-8000-000000000003', 'admin@lokta.test', 'Admin LOKTA', '081200000003', 'admin');

select pg_temp.demo_user(
  ('de000000-0000-4000-8000-00000000000' || right(s.id::text, 1))::uuid,
  'device-' || right(s.id::text, 1) || '@lokta.test',
  'Device ' || s.name, null, 'device', s.id)
from public.stations s;

update public.profiles
set address = 'Jalan Gang Haji Ipin No. 11, Pangkalan Jati, Cinere, Kota Depok, Jawa Barat 16514',
    pin_hash = extensions.crypt('123456', extensions.gen_salt('bf'))
where id = 'ac000000-0000-4000-8000-000000000001';
update public.wallets set balance = 150000 where user_id = 'ac000000-0000-4000-8000-000000000001';

insert into public.promos (code, kind, value, valid_until) values ('LOKTA20', 'percent', 20, now() + interval '90 days');

-- ---------- 30 days of usage history (for advisor & analytics) ----------
insert into public.compartment_events (compartment_id, type, created_at)
select c.id, ev.type, ev.at
from public.compartments c
cross join lateral (
  select (now() - interval '30 days') + (d || ' days')::interval + ((7 + floor(random() * 12)) || ' hours')::interval as t_in,
         (1 + floor(random() * 20))::int as stay_h
  from generate_series(0, 28) d
  where random() < 0.55
    and c.id is not null -- correlate with the outer row so random() is re-evaluated per compartment
) s
cross join lateral (values ('parcel_in', s.t_in), ('parcel_out', s.t_in + make_interval(hours => s.stay_h))) ev(type, at)
where ev.at < now() - interval '1 day';

-- ---------- one demo order per status for the customer ----------
do $$
declare
  v_cust constant uuid := 'ac000000-0000-4000-8000-000000000001';
  v_courier constant uuid := 'ac000000-0000-4000-8000-000000000002';
  r record;
  v_comp uuid;
  v_station uuid;
begin
  for r in
    select * from (values
      ('LKT000101', 'awaiting_dropoff'::public.order_status, '5a000000-0000-4000-8000-000000000001'::uuid, 'M'::public.compartment_size, 'Shopee Products'),
      ('LKT000102', 'in_transit',       '5a000000-0000-4000-8000-000000000005', 'S', 'Toko Teknologi'),
      ('LKT000103', 'ready_for_pickup', '5a000000-0000-4000-8000-000000000001', 'S', 'Package From Nilla'),
      -- two more parcels ready at MRT Fatmawati so the QR demo can run three times without a reset
      ('LKT000107', 'ready_for_pickup', '5a000000-0000-4000-8000-000000000001', 'S', 'Paket Buku Kuliah'),
      ('LKT000108', 'ready_for_pickup', '5a000000-0000-4000-8000-000000000001', 'S', 'Paket Aksesoris HP'),
      ('LKT000104', 'ready_for_pickup', '5a000000-0000-4000-8000-000000000002', 'M', 'Package From Kofipah'),
      ('LKT000105', 'completed',        '5a000000-0000-4000-8000-000000000003', 'L', 'Toko Elektronik'),
      ('LKT000106', 'expired',          '5a000000-0000-4000-8000-000000000004', 'S', 'Toko Buku')
    ) t(code, status, station, size, shop)
  loop
    select id into v_comp from public.compartments
    where station_id = r.station and size = r.size and status = 'available' order by number limit 1;

    insert into public.orders (code, customer_id, courier_id, station_id, compartment_id, package_ref, source, shop_name,
                               items, size, status, base_price, service_fee, total, paid_at, ready_at, picked_up_at, created_at)
    values (r.code, v_cust,
            case when r.status in ('in_transit', 'ready_for_pickup', 'completed') then v_courier end,
            r.station, v_comp, 'RESI' || right(r.code, 6),
            case when r.shop like 'Shopee%' then 'ecommerce' else 'app' end, r.shop,
            '[{"name":"Cat Food","price":100000,"qty":2},{"name":"Necklace Accessories","price":100000,"qty":2}]',
            r.size, r.status,
            (select base_price from public.pricing_config where size = r.size), 2000,
            (select base_price from public.pricing_config where size = r.size) + 2000,
            case when r.status <> 'expired' then now() - interval '2 days' end,
            case when r.status in ('ready_for_pickup', 'completed') then now() - interval '3 hours' end,
            case when r.status = 'completed' then now() - interval '1 hour' end,
            now() - interval '2 days');

    update public.compartments set
      status = case when r.status in ('awaiting_dropoff', 'in_transit') then 'reserved'
                    when r.status = 'ready_for_pickup' then 'occupied'
                    else status end::public.compartment_status,
      has_parcel = (r.status = 'ready_for_pickup')
    where id = v_comp and r.status in ('awaiting_dropoff', 'in_transit', 'ready_for_pickup');
  end loop;

  insert into public.order_events (order_id, status, description, location, created_at)
  select o.id, e.status, e.descr, e.loc, o.created_at + e.off
  from public.orders o
  cross join lateral (values
    ('awaiting_dropoff'::public.order_status, 'Picked up from seller', 'Seller''s Location, BSD City, Serpong', interval '1 hour'),
    ('in_transit', 'Arrived at sorting center', 'Sorting Tangerang', interval '10 hours'),
    ('in_transit', 'In transit', 'Transit Hub Tangerang', interval '20 hours')
  ) e(status, descr, loc, off)
  where o.customer_id = v_cust and o.status not in ('expired', 'pending_payment');
end $$;

insert into public.notifications (user_id, type, title, body, created_at) values
  ('ac000000-0000-4000-8000-000000000001', 'promo', 'Exclusive Offer!', 'Get 20% off on your next package delivery with code LOKTA20', now() - interval '10 minutes'),
  ('ac000000-0000-4000-8000-000000000001', 'ready_for_pickup', 'Your package is ready for pickup!', 'Locker #1 at MRT Fatmawati', now() - interval '3 hours');
