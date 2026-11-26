-- Admin actions (PRD §6.4, ADM-4, ADM-5) and critical-anomaly alerts (NTF-2).
-- Every action is audited with its reason. Remote unlock (admin_unlock) already exists.

create or replace function public.admin_set_maintenance(p_compartment uuid, p_on boolean, p_reason text)
returns public.compartment_status
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['admin']::public.user_role[]);
  v_comp public.compartments;
begin
  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  select * into v_comp from public.compartments where id = p_compartment for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;

  if p_on then
    if v_comp.status <> 'available' then raise exception 'compartment_in_use' using errcode = 'P0001'; end if;
    update public.compartments set status = 'maintenance' where id = p_compartment;
  else
    if v_comp.status <> 'maintenance' then raise exception 'invalid_status' using errcode = 'P0001'; end if;
    update public.compartments set status = 'available' where id = p_compartment;
  end if;

  insert into public.audit_logs (actor_id, action, target, reason)
  values (v_uid, case when p_on then 'set_maintenance' else 'clear_maintenance' end, p_compartment::text, trim(p_reason));
  return case when p_on then 'maintenance' else 'available' end::public.compartment_status;
end;
$$;

create or replace function public.admin_resolve_anomaly(p_anomaly uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['admin']::public.user_role[]);
  v_resolved timestamptz;
begin
  select resolved_at into v_resolved from public.anomalies where id = p_anomaly for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if v_resolved is not null then raise exception 'already_resolved' using errcode = 'P0001'; end if;

  update public.anomalies set resolved_at = now(), resolved_by = v_uid where id = p_anomaly;
  insert into public.audit_logs (actor_id, action, target, reason)
  values (v_uid, 'resolve_anomaly', p_anomaly::text, nullif(trim(coalesce(p_note, '')), ''));
end;
$$;

revoke execute on function public.admin_set_maintenance(uuid, boolean, text), public.admin_resolve_anomaly(uuid, text)
  from public, anon;
grant execute on function public.admin_set_maintenance(uuid, boolean, text), public.admin_resolve_anomaly(uuid, text)
  to authenticated;

-- ---------- critical anomalies alert every admin ----------
create or replace function public._anomaly_label_en(p_type public.anomaly_type) returns text
language sql immutable as $$
  select case p_type
    when 'forced_open' then 'Door forced open'
    when 'sensor_error' then 'Sensor error'
    when 'offline' then 'Locker offline'
    when 'low_battery' then 'Low battery'
    when 'door_left_open' then 'Door left open'
    when 'overheat' then 'Overheating'
    when 'compartment_broken' then 'Compartment broken'
    when 'parcel_too_big' then 'Parcel too big'
  end
$$;

create or replace function public._notify_admins_of_anomaly() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_station text;
begin
  if new.severity <> 'high' then return new; end if;
  select name into v_station from public.stations where id = new.station_id;
  insert into public.notifications (user_id, type, title, body, data)
  select p.id, 'anomaly', 'Critical anomaly at ' || v_station,
         public._anomaly_label_en(new.type) || coalesce(' — ' || new.note, ''),
         jsonb_build_object('anomaly_id', new.id, 'station_id', new.station_id)
  from public.profiles p where p.role = 'admin';
  return new;
end;
$$;

create trigger anomalies_notify_admins
  after insert on public.anomalies
  for each row execute function public._notify_admins_of_anomaly();

revoke execute on function public._notify_admins_of_anomaly(), public._anomaly_label_en(public.anomaly_type)
  from public, anon, authenticated;

alter publication supabase_realtime add table public.anomalies;
