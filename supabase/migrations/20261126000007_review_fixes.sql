-- Fixes from the Plan 1 whole-branch review.

-- 1) request_unlock: NULL-safe QR check (a never/once-rotated station accepted any code)
-- 2) request_unlock: lock the chosen order and verify the courier claim actually succeeded
create or replace function public.request_unlock(p_station uuid, p_code text, p_order uuid default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['customer', 'courier']::public.user_role[]);
  v_role public.user_role := public.auth_role();
  v_st public.stations;
  v_code text := upper(trim(coalesce(p_code, '')));
  v_candidates jsonb;
  v_count int;
  v_order_id uuid;
  v_comp_id uuid;
  v_comp_no int;
  v_cmd uuid;
begin
  select * into v_st from public.stations where id = p_station;
  if not found then raise exception 'station_not_found' using errcode = 'P0001'; end if;

  if v_code = '' or not (
    coalesce(v_st.nonce_expires_at >= now() and v_code in (upper(v_st.current_nonce), v_st.current_short_code), false)
    or coalesce(v_st.prev_nonce_expires_at >= now() and v_code in (upper(v_st.prev_nonce), v_st.prev_short_code), false)
  ) then
    raise exception 'qr_expired' using errcode = 'P0001';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', o.id, 'code', o.code, 'compartment_id', o.compartment_id,
           'compartment_number', c.number, 'size', o.size) order by c.number), '[]')
  into v_candidates
  from public.orders o join public.compartments c on c.id = o.compartment_id
  where o.station_id = p_station
    and (p_order is null or o.id = p_order)
    and (
      (v_role = 'customer' and o.customer_id = v_uid and o.status in ('ready_for_pickup', 'overdue'))
      or (v_role = 'courier' and o.status in ('awaiting_dropoff', 'in_transit')
          and (o.courier_id = v_uid or o.courier_id is null))
    );

  v_count := jsonb_array_length(v_candidates);
  if v_count = 0 then raise exception 'no_eligible_order' using errcode = 'P0001'; end if;

  if v_count > 1 then
    return jsonb_build_object('status', 'choose_order', 'orders',
      (select jsonb_agg(e - 'compartment_id') from jsonb_array_elements(v_candidates) e));
  end if;

  v_order_id := (v_candidates -> 0 ->> 'id')::uuid;
  v_comp_id := (v_candidates -> 0 ->> 'compartment_id')::uuid;
  v_comp_no := (v_candidates -> 0 ->> 'compartment_number')::int;

  -- re-check under a row lock: another courier may have claimed it, or its status changed
  perform 1 from public.orders o
  where o.id = v_order_id
    and (
      (v_role = 'customer' and o.status in ('ready_for_pickup', 'overdue'))
      or (v_role = 'courier' and o.status in ('awaiting_dropoff', 'in_transit')
          and (o.courier_id = v_uid or o.courier_id is null))
    )
  for update;
  if not found then raise exception 'no_eligible_order' using errcode = 'P0001'; end if;

  if v_role = 'courier' then
    update public.orders set courier_id = v_uid where id = v_order_id and courier_id is null;
  end if;

  insert into public.unlock_commands (station_id, compartment_id, order_id, actor_id, purpose)
  values (p_station, v_comp_id, v_order_id, v_uid,
          case when v_role = 'courier' then 'dropoff' else 'pickup' end)
  returning id into v_cmd;

  return jsonb_build_object('status', 'unlocking', 'command_id', v_cmd,
                            'compartment_number', v_comp_no, 'order_id', v_order_id);
end;
$$;

-- 3) promo quota: decrement only while quota remains; never negative
alter table public.promos add constraint promos_quota_nonnegative check (quota is null or quota >= 0);

create or replace function public.pay_order(p_order uuid, p_method public.payment_method, p_pin text default null)
returns public.orders
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
  v_pin_hash text;
  v_balance int;
begin
  select * into v_order from public.orders where id = p_order for update;
  if not found or v_order.customer_id is distinct from v_uid then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if v_order.status <> 'pending_payment' then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  -- the cron job expire_reservations() persists the expiry; raising here rolls back any write
  if v_order.reserved_until <= now() then raise exception 'reservation_expired' using errcode = 'P0001'; end if;

  if v_order.promo_code is not null then
    update public.promos set quota = quota - 1
    where code = v_order.promo_code and quota is not null and quota > 0;
    if not found and exists (select 1 from public.promos where code = v_order.promo_code and quota is not null) then
      raise exception 'promo_exhausted' using errcode = 'P0001';
    end if;
  end if;

  if p_method = 'lokta_credit' then
    select pin_hash into v_pin_hash from public.profiles where id = v_uid;
    if v_pin_hash is null then raise exception 'pin_not_set' using errcode = 'P0001'; end if;
    if p_pin is null or crypt(p_pin, v_pin_hash) <> v_pin_hash then
      raise exception 'invalid_pin' using errcode = 'P0001';
    end if;
    select balance into v_balance from public.wallets where user_id = v_uid for update;
    if v_balance < v_order.total then raise exception 'insufficient_balance' using errcode = 'P0001'; end if;
    update public.wallets set balance = balance - v_order.total where user_id = v_uid;
    insert into public.wallet_transactions (user_id, amount, kind, order_id)
    values (v_uid, -v_order.total, 'payment', v_order.id);
  end if;

  insert into public.payments (order_id, method, amount, status) values (v_order.id, p_method, v_order.total, 'success');

  update public.orders set status = 'awaiting_dropoff', paid_at = now() where id = v_order.id returning * into v_order;
  insert into public.order_events (order_id, status, description)
  values (v_order.id, 'awaiting_dropoff', 'Payment received, waiting for courier drop-off');
  perform public._notify(v_uid, 'payment_success', 'Payment successful!',
                         'Order ' || v_order.code || ' has been paid.', jsonb_build_object('order_id', v_order.id));
  return v_order;
end;
$$;

-- 4) set_pin: changing an existing PIN requires the current one; stronger bcrypt cost
drop function public.set_pin(text);
create function public.set_pin(p_pin text, p_old_pin text default null) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
  v_hash text;
begin
  if v_uid is null then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_pin is null or p_pin !~ '^[0-9]{6}$' then
    raise exception 'invalid_pin_format' using errcode = 'P0001';
  end if;
  select pin_hash into v_hash from public.profiles where id = v_uid;
  if v_hash is not null and (p_old_pin is null or crypt(p_old_pin, v_hash) <> v_hash) then
    raise exception 'invalid_pin' using errcode = 'P0001';
  end if;
  update public.profiles set pin_hash = crypt(p_pin, gen_salt('bf', 10)) where id = v_uid;
end;
$$;

revoke execute on function public.set_pin(text, text) from public, anon;
grant execute on function public.set_pin(text, text) to authenticated;
