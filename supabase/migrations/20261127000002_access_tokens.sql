-- Mode 2 access tokens: the customer's phone shows a QR, the kiosk redeems it (PRD §6.3).
-- A token lives until the order's access window ends and dies when access_version is bumped.

alter table public.access_tokens
  add column access_version int not null default 1,
  add column created_at timestamptz not null default now(),
  add constraint access_tokens_token_hash_key unique (token_hash);

create or replace function public.issue_access_token(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_order public.orders;
  v_token text;
  v_expires timestamptz;
begin
  select * into v_order from public.orders where id = p_order;
  if not found or v_order.customer_id is distinct from auth.uid() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if v_order.status not in ('ready_for_pickup', 'overdue') then
    raise exception 'not_ready' using errcode = 'P0001';
  end if;
  if (public.overdue_due(v_order) ->> 'overdue')::boolean then
    raise exception 'overdue_fee_unpaid' using errcode = 'P0001';
  end if;

  v_token := 'lk_' || replace(translate(encode(gen_random_bytes(24), 'base64'), '+/', '-_'), '=', '');
  v_expires := public.access_window_end(v_order);

  insert into public.access_tokens (order_id, token_hash, expires_at, access_version)
  values (v_order.id, encode(digest(v_token, 'sha256'), 'hex'), v_expires, v_order.access_version);

  return jsonb_build_object(
    'token', v_token,
    'qr', 'LOKTA:A:' || v_token,
    'expires_at', v_expires,
    'access_version', v_order.access_version
  );
end;
$$;

create or replace function public.device_redeem_token(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_station uuid := public._require_device();
  v_token public.access_tokens;
  v_order public.orders;
  v_comp_no int;
  v_cmd uuid;
begin
  select * into v_token from public.access_tokens
  where token_hash = encode(digest(coalesce(trim(p_token), ''), 'sha256'), 'hex');
  if not found then raise exception 'invalid_token' using errcode = 'P0001'; end if;

  select * into v_order from public.orders where id = v_token.order_id for update;
  if v_order.station_id <> v_station then raise exception 'wrong_station' using errcode = 'P0001'; end if;
  if v_order.status in ('picked_up', 'completed') then raise exception 'already_picked_up' using errcode = 'P0001'; end if;
  if v_order.status not in ('ready_for_pickup', 'overdue') then raise exception 'not_ready' using errcode = 'P0001'; end if;
  if v_token.access_version <> v_order.access_version then raise exception 'access_revoked' using errcode = 'P0001'; end if;
  if (public.overdue_due(v_order) ->> 'overdue')::boolean then
    raise exception 'overdue_fee_unpaid' using errcode = 'P0001';
  end if;

  select number into v_comp_no from public.compartments where id = v_order.compartment_id;
  insert into public.unlock_commands (station_id, compartment_id, order_id, actor_id, purpose)
  values (v_station, v_order.compartment_id, v_order.id, v_order.customer_id, 'pickup')
  returning id into v_cmd;
  update public.access_tokens set used_at = now() where id = v_token.id;

  return jsonb_build_object('status', 'unlocking', 'command_id', v_cmd, 'order_id', v_order.id,
                            'compartment_number', v_comp_no);
end;
$$;

revoke execute on function public.issue_access_token(uuid), public.device_redeem_token(text) from public, anon;
grant execute on function public.issue_access_token(uuid), public.device_redeem_token(text) to authenticated;
