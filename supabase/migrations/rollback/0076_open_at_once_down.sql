-- To undo: my_shop_status() from 0074, where a first opening waits for the admin.
create or replace function public.my_shop_status(p_live boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid := public.my_shop_id(); s public.creator_stores; nx text;
begin
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  select * into s from public.creator_stores where id = sid for update;
  if not p_live then nx := 'draft';
  else
    if s.admin_hold then return jsonb_build_object('ok', false, 'reason', 'held'); end if;
    if not s.sell_all and not exists (select 1 from public.creator_store_goods where store_id = sid) then return jsonb_build_object('ok', false, 'reason', 'empty'); end if;
    if exists (select 1 from public.creator_partners where id = s.creator_id and status in ('paused', 'suspended', 'archived')) then return jsonb_build_object('ok', false, 'reason', 'not_active'); end if;
    nx := case when s.approved_at is null then 'review' else 'live' end;
  end if;
  update public.creator_stores set status = nx, updated_at = now(), published_at = case when nx = 'live' then coalesce(published_at, now()) else published_at end where id = sid;
  return jsonb_build_object('ok', true, 'status', nx);
end; $$;
