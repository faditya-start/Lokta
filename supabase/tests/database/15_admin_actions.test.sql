begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

create temp table ids (name text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

insert into public.stations (id, name, type, lat, lng, is_online, last_heartbeat_at) values
  ('00000000-0000-4000-8000-0000000015a1', 'Action Station', 'mrt', -6.29, 106.79, true, now() - interval '10 minutes');
insert into public.compartments (id, station_id, number, size, status) values
  ('00000000-0000-4000-8000-0000000015c1', '00000000-0000-4000-8000-0000000015a1', 1, 'S', 'available'),
  ('00000000-0000-4000-8000-0000000015c2', '00000000-0000-4000-8000-0000000015a1', 2, 'S', 'reserved');
insert into public.anomalies (id, station_id, type, severity) values
  ('00000000-0000-4000-8000-0000000015f1', '00000000-0000-4000-8000-0000000015a1', 'sensor_error', 'medium');

insert into ids values
  ('admin', tests.create_user('act-admin@test.local', 'admin')),
  ('cust', tests.create_user('act-cust@test.local')),
  ('kur', tests.create_user('act-kur@test.local', 'courier'));

-- maintenance on / off
select tests.authenticate_as((select id from ids where name = 'admin'));
select is(public.admin_set_maintenance('00000000-0000-4000-8000-0000000015c1', true, 'Engsel longgar'),
          'maintenance'::public.compartment_status, 'available -> maintenance');
select throws_ok($$ select public.admin_set_maintenance('00000000-0000-4000-8000-0000000015c2', true, 'x') $$,
                 'P0001', 'compartment_in_use', 'reserved compartment refused');
select throws_ok($$ select public.admin_set_maintenance('00000000-0000-4000-8000-0000000015c1', false, '  ') $$,
                 'P0001', 'reason_required', 'blank reason refused');
select is(public.admin_set_maintenance('00000000-0000-4000-8000-0000000015c1', false, 'Sudah diperbaiki'),
          'available'::public.compartment_status, 'maintenance -> available');
select throws_ok($$ select public.admin_set_maintenance('00000000-0000-4000-8000-0000000015c1', false, 'lagi') $$,
                 'P0001', 'invalid_status', 'ending maintenance on an available compartment');

-- resolve
select lives_ok($$ select public.admin_resolve_anomaly('00000000-0000-4000-8000-0000000015f1', 'Sudah dicek') $$, 'resolve');
select throws_ok($$ select public.admin_resolve_anomaly('00000000-0000-4000-8000-0000000015f1') $$,
                 'P0001', 'already_resolved', 'cannot resolve twice');
select throws_ok($$ select public.admin_resolve_anomaly('00000000-0000-4000-8000-0000000015ff') $$,
                 'P0001', 'not_found', 'unknown anomaly');
select tests.clear_auth();
select is((select resolved_by from public.anomalies where id = '00000000-0000-4000-8000-0000000015f1'),
          (select id from ids where name = 'admin'), 'resolved by the admin');
select is((select array_agg(action || ':' || coalesce(reason, '') order by id) from public.audit_logs
           where actor_id = (select id from ids where name = 'admin')),
          array['set_maintenance:Engsel longgar', 'clear_maintenance:Sudah diperbaiki', 'resolve_anomaly:Sudah dicek'],
          'every action audited with its reason');

-- critical anomalies notify every admin
with a as (
  insert into public.anomalies (station_id, type, severity, note) values
    ('00000000-0000-4000-8000-0000000015a1', 'forced_open', 'high', 'Pintu #1')
  returning id
) insert into ids select 'an', id from a;
-- scoped to this anomaly: the cron keeps adding offline alerts on a used database
select is((select count(*)::int from public.notifications n join public.profiles p on p.id = n.user_id
           where p.role = 'admin' and n.type = 'anomaly' and n.data ->> 'anomaly_id' = (select id from ids where name = 'an')::text),
          (select count(*)::int from public.profiles where role = 'admin'), 'each admin notified once');
select is((select body from public.notifications where user_id = (select id from ids where name = 'admin') and type = 'anomaly'),
          'Door forced open — Pintu #1', 'body names the anomaly');
insert into public.anomalies (station_id, type, severity) values ('00000000-0000-4000-8000-0000000015a1', 'parcel_too_big', 'low');
select is((select count(*)::int from public.notifications where user_id = (select id from ids where name = 'admin') and type = 'anomaly'),
          1, 'low severity does not notify');

-- the offline cron raises a critical anomaly, so admins hear about it
select public.mark_offline_stations();
-- scoped to this station: the same call also flags any seed station whose heartbeat has expired
select is((select count(*)::int from public.notifications where user_id = (select id from ids where name = 'admin') and type = 'anomaly'
           and data ->> 'station_id' = '00000000-0000-4000-8000-0000000015a1' and title like 'Critical anomaly%'
           and body like 'Locker offline%'),
          1, 'offline station notifies admins');

-- non-admins
select tests.authenticate_as((select id from ids where name = 'cust'));
select throws_ok($$ select public.admin_set_maintenance('00000000-0000-4000-8000-0000000015c1', true, 'x') $$,
                 'P0001', 'forbidden', 'customer refused');
select tests.authenticate_as((select id from ids where name = 'kur'));
select throws_ok($$ select public.admin_resolve_anomaly('00000000-0000-4000-8000-0000000015f1') $$,
                 'P0001', 'forbidden', 'courier refused');

select tests.clear_auth();
select is((select count(*)::int from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'anomalies'),
          1, 'anomalies published to realtime');

select * from finish();
rollback;
