-- 0076 (owner, 2026-12-22: "store ke liye admin ka approval nhi chahiye vo easily live ho jana chahiye"): a store goes live the moment its owner opens it.
-- Unchanged: it needs at least one product, a store SORA has put on hold stays closed, a paused or suspended creator can't open one, and photos are still checked.
create or replace function public.my_shop_status(p_live boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid := public.my_shop_id(); s public.creator_stores;
begin
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  select * into s from public.creator_stores where id = sid for update;
  if not p_live then
    update public.creator_stores set status = 'draft', updated_at = now() where id = sid;
    return jsonb_build_object('ok', true, 'status', 'draft');
  end if;
  if s.admin_hold then return jsonb_build_object('ok', false, 'reason', 'held'); end if;
  if not s.sell_all and not exists (select 1 from public.creator_store_goods where store_id = sid) then return jsonb_build_object('ok', false, 'reason', 'empty'); end if;
  update public.creator_partners set status = 'active' where id = s.creator_id and status = 'pending';
  if not exists (select 1 from public.creator_partners where id = s.creator_id and status = 'active') then return jsonb_build_object('ok', false, 'reason', 'not_active'); end if;
  update public.creator_stores set status = 'live', admin_note = null, approved_at = coalesce(approved_at, now()), published_at = coalesce(published_at, now()), updated_at = now() where id = sid;
  return jsonb_build_object('ok', true, 'status', 'live');
end; $$;
