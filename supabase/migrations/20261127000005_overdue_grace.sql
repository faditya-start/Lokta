-- Review fix: paying the overdue fee must leave time to walk to the locker.
-- Charging only "the block now running" could buy seconds of access right before a block edge,
-- so the next block is charged too when less than overdue_min_grace_minutes would remain.

alter table public.app_config add column overdue_min_grace_minutes int not null default 30;

create or replace function public.overdue_due(o public.orders) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_end timestamptz := public.access_window_end(o);
  v_cfg public.app_config;
  v_blocks int := 0;
begin
  select * into v_cfg from public.app_config;
  if v_end is not null and now() > v_end then
    v_blocks := ceil(
      extract(epoch from now() + make_interval(mins => v_cfg.overdue_min_grace_minutes) - v_end)
      / (v_cfg.overdue_block_hours * 3600.0)
    )::int;
  end if;
  return jsonb_build_object(
    'window_end', v_end,
    'overdue', v_blocks > 0,
    'blocks_due', v_blocks,
    'amount_due', v_blocks * v_cfg.overdue_fee
  );
end;
$$;

revoke execute on function public.overdue_due(public.orders) from public, anon, authenticated;
