-- Order, payment and reservation RPCs (PRD §6.2, §7.3)

create or replace function public._require_role(p_roles public.user_role[]) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not (public.auth_role() = any (p_roles)) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return v_uid;
end;
$$;

create or replace function public._notify(p_user uuid, p_type text, p_title text, p_body text, p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, type, title, body, data) values (p_user, p_type, p_title, p_body, p_data);
$$;

-- ---------- quote ----------
create or replace function public.quote_price(p_size public.compartment_size, p_promo text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_base int;
  v_fee int;
  v_promo public.promos;
  v_discount int := 0;
begin
  select base_price into v_base from public.pricing_config where size = p_size;
  select service_fee into v_fee from public.app_config;

  if p_promo is not null then
    select * into v_promo from public.promos
    where upper(code) = upper(trim(p_promo))
      and (valid_until is null or valid_until > now())
      and (quota is null or quota > 0);
    if found then
      v_discount := case v_promo.kind
        when 'percent' then floor(v_base * v_promo.value / 100.0)::int
        else least(v_promo.value, v_base) end;
    end if;
  end if;

  return jsonb_build_object(
    'base_price', v_base,
    'service_fee', v_fee,
    'discount', v_discount,
    'total', v_base + v_fee - v_discount,
    'promo_valid', v_promo.code is not null
  );
end;
$$;

-- ---------- create ----------
create or replace function public.create_order(
  p_station uuid,
  p_size public.compartment_size,
  p_package_ref text,
  p_pickup_window tstzrange default null,
  p_promo text default null,
  p_source text default 'app',
  p_shop_name text default null,
  p_items jsonb default '[]'
) returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['customer']::public.user_role[]);
  v_station public.stations;
  v_comp_id uuid;
  v_quote jsonb := public.quote_price(p_size, p_promo);
  v_hold int;
  v_order public.orders;
begin
  select * into v_station from public.stations where id = p_station;
  if not found then raise exception 'station_not_found' using errcode = 'P0001'; end if;
  if not v_station.is_online then raise exception 'station_offline' using errcode = 'P0001'; end if;

  select id into v_comp_id from public.compartments
  where station_id = p_station and size = p_size and status = 'available'
  order by number
  for update skip locked
  limit 1;
  if v_comp_id is null then raise exception 'no_compartment_available' using errcode = 'P0001'; end if;

  update public.compartments set status = 'reserved' where id = v_comp_id;
  select reservation_hold_min into v_hold from public.app_config;

  insert into public.orders (
    code, customer_id, station_id, compartment_id, package_ref, source, shop_name, items, size,
    pickup_window, base_price, service_fee, discount, total, promo_code, reserved_until
  ) values (
    'LKT' || lpad((floor(random() * 1000000))::int::text, 6, '0'),
    v_uid, p_station, v_comp_id, p_package_ref, p_source, p_shop_name, coalesce(p_items, '[]'), p_size,
    p_pickup_window, (v_quote ->> 'base_price')::int, (v_quote ->> 'service_fee')::int,
    (v_quote ->> 'discount')::int, (v_quote ->> 'total')::int,
    case when (v_quote ->> 'promo_valid')::boolean then upper(trim(p_promo)) end,
    now() + make_interval(mins => v_hold)
  ) returning * into v_order;

  insert into public.order_events (order_id, status, description, location)
  values (v_order.id, 'pending_payment', 'Order created', v_station.name);

  return v_order;
end;
$$;

-- ---------- PIN ----------
create or replace function public.set_pin(p_pin text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_pin is null or p_pin !~ '^[0-9]{6}$' then
    raise exception 'invalid_pin_format' using errcode = 'P0001';
  end if;
  update public.profiles set pin_hash = crypt(p_pin, gen_salt('bf')) where id = v_uid;
end;
$$;

-- ---------- pay ----------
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
  if v_order.promo_code is not null then
    update public.promos set quota = quota - 1 where code = v_order.promo_code and quota is not null;
  end if;

  update public.orders set status = 'awaiting_dropoff', paid_at = now() where id = v_order.id returning * into v_order;
  insert into public.order_events (order_id, status, description)
  values (v_order.id, 'awaiting_dropoff', 'Payment received, waiting for courier drop-off');
  perform public._notify(v_uid, 'payment_success', 'Payment successful!',
                         'Order ' || v_order.code || ' has been paid.', jsonb_build_object('order_id', v_order.id));
  return v_order;
end;
$$;

-- ---------- top up (simulated) ----------
create or replace function public.topup_wallet(p_amount int) returns int
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_balance int;
begin
  if v_uid is null then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_amount is null or p_amount < 10000 or p_amount > 5000000 then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;
  update public.wallets set balance = balance + p_amount where user_id = v_uid returning balance into v_balance;
  insert into public.wallet_transactions (user_id, amount, kind) values (v_uid, p_amount, 'topup');
  return v_balance;
end;
$$;

-- ---------- expire (cron) ----------
create or replace function public.expire_reservations() returns int
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  with expired as (
    update public.orders set status = 'expired'
    where status = 'pending_payment' and reserved_until <= now()
    returning id, compartment_id, customer_id, code
  ), freed as (
    update public.compartments c set status = 'available'
    from expired e where c.id = e.compartment_id and c.status = 'reserved'
    returning c.id
  ), ev as (
    insert into public.order_events (order_id, status, description)
    select id, 'expired', 'Reservation expired before payment' from expired
  ), nt as (
    insert into public.notifications (user_id, type, title, body, data)
    select customer_id, 'reservation_expired', 'Reservation expired',
           'Order ' || code || ' was not paid in time.', jsonb_build_object('order_id', id)
    from expired
  )
  select count(*) into v_count from expired;
  return v_count;
end;
$$;

-- only authenticated users may call the public RPCs; internal helpers stay private
revoke execute on function public._require_role(public.user_role[]), public._notify(uuid, text, text, text, jsonb),
  public.expire_reservations() from public, anon, authenticated;
revoke execute on function public.quote_price(public.compartment_size, text),
  public.create_order(uuid, public.compartment_size, text, tstzrange, text, text, text, jsonb),
  public.set_pin(text), public.pay_order(uuid, public.payment_method, text), public.topup_wallet(int)
  from public, anon;
grant execute on function public.quote_price(public.compartment_size, text),
  public.create_order(uuid, public.compartment_size, text, tstzrange, text, text, text, jsonb),
  public.set_pin(text), public.pay_order(uuid, public.payment_method, text), public.topup_wallet(int)
  to authenticated;

select cron.schedule('expire-reservations', '* * * * *', 'select public.expire_reservations()');
