-- Station availability for the AI Locker Advisor (PRD §9) + Realtime publication

create or replace function public.station_availability(p_size public.compartment_size)
returns table (
  station_id uuid,
  name text,
  type text,
  lat double precision,
  lng double precision,
  is_online boolean,
  available_of_size int,
  total_of_size int,
  available_total int,
  predicted_occupancy numeric,
  anomalies_30d int
)
language sql stable security definer set search_path = public as $$
  with sized as (
    select c.station_id,
           count(*) filter (where c.size = p_size and c.status = 'available')::int as available_of_size,
           count(*) filter (where c.size = p_size and c.status <> 'maintenance')::int as total_of_size,
           count(*) filter (where c.status = 'available')::int as available_total
    from public.compartments c
    group by c.station_id
  ),
  -- occupancy history: each parcel_in..parcel_out stay, sampled at the current hour-of-day / day-of-week
  stays as (
    select c.station_id, c.id as compartment_id, e.created_at as t_in,
           coalesce((select min(o.created_at) from public.compartment_events o
                     where o.compartment_id = e.compartment_id and o.type = 'parcel_out' and o.created_at > e.created_at),
                    now()) as t_out
    from public.compartment_events e
    join public.compartments c on c.id = e.compartment_id
    where e.type = 'parcel_in' and c.size = p_size and e.created_at > now() - interval '30 days'
  ),
  samples as (
    -- the same hour on the same weekday, for each of the last 4 weeks
    select generate_series(1, 4) as w
  ),
  occ as (
    select s.station_id,
           avg(( select count(*) from stays st
                 where st.station_id = s.station_id
                   and st.t_in <= now() - make_interval(weeks => sm.w)
                   and st.t_out > now() - make_interval(weeks => sm.w) )::numeric
               / nullif(s.total_of_size, 0)) as ratio
    from sized s cross join samples sm
    where exists (select 1 from stays st where st.station_id = s.station_id)
    group by s.station_id
  ),
  an as (
    select a.station_id, count(*)::int as n
    from public.anomalies a
    where a.created_at > now() - interval '30 days'
    group by a.station_id
  )
  select st.id, st.name, st.type, st.lat, st.lng, st.is_online,
         coalesce(s.available_of_size, 0), coalesce(s.total_of_size, 0), coalesce(s.available_total, 0),
         round(least(1, coalesce(o.ratio, 0.5)), 3),
         coalesce(an.n, 0)
  from public.stations st
  left join sized s on s.station_id = st.id
  left join occ o on o.station_id = st.id
  left join an on an.station_id = st.id
  order by st.name
$$;

revoke execute on function public.station_availability(public.compartment_size) from public, anon;
grant execute on function public.station_availability(public.compartment_size) to authenticated;

alter publication supabase_realtime add table
  public.stations, public.compartments, public.orders, public.order_events, public.unlock_commands, public.notifications;
