begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into public.stations (id, name, type, lat, lng, is_online)
values ('00000000-0000-4000-8000-0000000000b1', 'Avail Station', 'office', -6.2, 106.8, true);
insert into public.compartments (station_id, number, size, status) values
  ('00000000-0000-4000-8000-0000000000b1', 1, 'S', 'available'),
  ('00000000-0000-4000-8000-0000000000b1', 2, 'S', 'available'),
  ('00000000-0000-4000-8000-0000000000b1', 3, 'S', 'reserved'),
  ('00000000-0000-4000-8000-0000000000b1', 4, 'M', 'available');

select tests.authenticate_as(tests.create_user('avail@test.local'));

select is((select available_of_size from public.station_availability('S') where station_id = '00000000-0000-4000-8000-0000000000b1'),
          2, 'counts available S');
select is((select total_of_size from public.station_availability('S') where station_id = '00000000-0000-4000-8000-0000000000b1'),
          3, 'counts total S');
select is((select available_total from public.station_availability('S') where station_id = '00000000-0000-4000-8000-0000000000b1'),
          3, 'counts all available compartments');
select is((select predicted_occupancy from public.station_availability('S') where station_id = '00000000-0000-4000-8000-0000000000b1'),
          0.5::numeric, 'defaults to 0.5 without history');
select is((select anomalies_30d from public.station_availability('S') where station_id = '00000000-0000-4000-8000-0000000000b1'),
          0, 'no anomalies');

select * from finish();
rollback;
