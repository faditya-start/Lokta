-- Admin views (PRD §6.4, ADM-1..3, ADM-5, part of ADM-7). Read-only, admin only.

create or replace function public.admin_network_summary() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['admin']::public.user_role[]);
begin
  return (
    select jsonb_build_object(
      'stations_total', (select count(*) from public.stations),
      'stations_online', (select count(*) from public.stations where is_online),
      'compartments_total', (select count(*) from public.compartments),
      'compartments_occupied', (select count(*) from public.compartments where status = 'occupied'),
      'occupancy', coalesce((
        select round(count(*) filter (where status = 'occupied')::numeric
                     / nullif(count(*) filter (where status <> 'maintenance'), 0), 2)
        from public.compartments), 0),
      'active_orders', (select count(*) from public.orders
                        where status in ('awaiting_dropoff', 'in_transit', 'ready_for_pickup', 'overdue')),
      'open_anomalies', (select count(*) from public.anomalies where resolved_at is null),
      'open_critical', (select count(*) from public.anomalies where resolved_at is null and severity = 'high')
    )
  );
end;
$$;

create or replace function public.admin_stations()
returns table (id uuid, name text, type text, address text, lat double precision, lng double precision,
               is_online boolean, battery_pct int, solar_watt int, last_heartbeat_at timestamptz,
               avg_temp_c numeric, compartments_total int, occupied int, available int, maintenance int,
               open_anomalies int)
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['admin']::public.user_role[]);
begin
  return query
  select s.id, s.name, s.type, s.address, s.lat, s.lng, s.is_online, s.battery_pct, s.solar_watt, s.last_heartbeat_at,
         c.avg_temp, coalesce(c.total, 0), coalesce(c.occ, 0), coalesce(c.avail, 0), coalesce(c.maint, 0),
         coalesce(a.open, 0)
  from public.stations s
  left join lateral (
    select round(avg(temperature_c), 1) as avg_temp, count(*)::int as total,
           (count(*) filter (where status = 'occupied'))::int as occ,
           (count(*) filter (where status = 'available'))::int as avail,
           (count(*) filter (where status = 'maintenance'))::int as maint
    from public.compartments where station_id = s.id
  ) c on true
  left join lateral (
    select count(*)::int as open from public.anomalies where station_id = s.id and resolved_at is null
  ) a on true
  order by s.name;
end;
$$;

create or replace function public.admin_station_compartments(p_station uuid)
returns table (id uuid, number int, size public.compartment_size, status public.compartment_status,
               door_state public.door_state, has_parcel boolean, temperature_c numeric,
               order_id uuid, order_code text, order_status public.order_status, ready_at timestamptz,
               customer_name text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['admin']::public.user_role[]);
begin
  return query
  select c.id, c.number, c.size, c.status, c.door_state, c.has_parcel, c.temperature_c,
         o.id, o.code, o.status, o.ready_at, p.full_name
  from public.compartments c
  left join lateral (
    select * from public.orders x
    where x.compartment_id = c.id and x.status in ('awaiting_dropoff', 'in_transit', 'ready_for_pickup', 'overdue')
    order by x.created_at desc limit 1
  ) o on true
  left join public.profiles p on p.id = o.customer_id
  where c.station_id = p_station
  order by c.number;
end;
$$;

create or replace function public.admin_anomalies(p_open_only boolean default true, p_station uuid default null)
returns table (id uuid, station_id uuid, station_name text, compartment_number int, type public.anomaly_type,
               severity public.severity, note text, created_at timestamptz, resolved_at timestamptz,
               resolved_by_name text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['admin']::public.user_role[]);
begin
  return query
  select a.id, a.station_id, s.name, c.number, a.type, a.severity, a.note, a.created_at, a.resolved_at, r.full_name
  from public.anomalies a
  join public.stations s on s.id = a.station_id
  left join public.compartments c on c.id = a.compartment_id
  left join public.profiles r on r.id = a.resolved_by
  where (not p_open_only or a.resolved_at is null)
    and (p_station is null or a.station_id = p_station)
  order by (a.resolved_at is null) desc,
           case a.severity when 'high' then 0 when 'medium' then 1 else 2 end,
           a.created_at desc
  limit 200;
end;
$$;

create or replace function public.admin_daily_stats(p_days int default 7)
returns table (day date, orders int, dropoffs int, pickups int)
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['admin']::public.user_role[]);
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  if p_days is null or p_days < 1 or p_days > 31 then
    raise exception 'invalid_range' using errcode = 'P0001';
  end if;
  return query
  select d::date,
         (select count(*)::int from public.orders o where (o.paid_at at time zone 'Asia/Jakarta')::date = d::date),
         (select count(*)::int from public.order_events e
          where e.status = 'ready_for_pickup' and (e.created_at at time zone 'Asia/Jakarta')::date = d::date),
         (select count(*)::int from public.order_events e
          where e.status = 'picked_up' and (e.created_at at time zone 'Asia/Jakarta')::date = d::date)
  from generate_series(v_today - (p_days - 1), v_today, interval '1 day') d
  order by d;
end;
$$;

revoke execute on function public.admin_network_summary(), public.admin_stations(), public.admin_station_compartments(uuid),
  public.admin_anomalies(boolean, uuid), public.admin_daily_stats(int) from public, anon;
grant execute on function public.admin_network_summary(), public.admin_stations(), public.admin_station_compartments(uuid),
  public.admin_anomalies(boolean, uuid), public.admin_daily_stats(int) to authenticated;
