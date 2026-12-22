-- 0077 (owner, 2026-12-22: "jinke pass platinum membership hai whi store khol paye"): only an active Platinum member can open a new store.
-- A store that has already been open keeps running and can be closed and reopened by its owner.
create or replace function public.shop_may_open(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membership_members m where m.user_id = p_user and m.tier = 'platinum' and m.status = 'active' and m.expires_at > now()) $$;
revoke all on function public.shop_may_open(uuid) from public, anon, authenticated;

create or replace function public.my_shop_open(p_name text, p_slug text, p_title text, p_agreed boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare cid uuid; sl text := lower(btrim(coalesce(p_slug, ''))); bad text; r jsonb; sid uuid;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'reason', 'signed_out'); end if;
  if not public.shop_may_open(auth.uid()) then return jsonb_build_object('ok', false, 'reason', 'platinum'); end if;
  if p_agreed is not true then return jsonb_build_object('ok', false, 'reason', 'terms'); end if;
  if not coalesce((public.store_config()->>'open')::boolean, true) then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if length(btrim(coalesce(p_title, ''))) not between 2 and 60 then return jsonb_build_object('ok', false, 'reason', 'title'); end if;
  if length(btrim(coalesce(p_name, ''))) not between 2 and 60 then return jsonb_build_object('ok', false, 'reason', 'name'); end if;
  bad := public.shop_slug_problem(sl, public.my_shop_id()); if bad is not null then return jsonb_build_object('ok', false, 'reason', bad); end if;
  cid := public.current_creator_id();
  if cid is null then
    r := public.apply_as_creator(btrim(p_name), null, 'store', true);
    if not coalesce((r->>'ok')::boolean, false) then return r; end if;
    cid := public.current_creator_id();
  end if;
  insert into public.creator_stores (creator_id, slug, title) values (cid, sl, btrim(p_title)) on conflict (creator_id) do nothing returning id into sid;
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'have_store'); end if;
  return jsonb_build_object('ok', true, 'slug', sl);
exception when unique_violation then return jsonb_build_object('ok', false, 'reason', 'slug_taken');
end; $$;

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
  if s.approved_at is null and not public.shop_may_open(auth.uid()) then return jsonb_build_object('ok', false, 'reason', 'platinum'); end if;
  if not s.sell_all and not exists (select 1 from public.creator_store_goods where store_id = sid) then return jsonb_build_object('ok', false, 'reason', 'empty'); end if;
  update public.creator_partners set status = 'active' where id = s.creator_id and status = 'pending';
  if not exists (select 1 from public.creator_partners where id = s.creator_id and status = 'active') then return jsonb_build_object('ok', false, 'reason', 'not_active'); end if;
  update public.creator_stores set status = 'live', admin_note = null, approved_at = coalesce(approved_at, now()), published_at = coalesce(published_at, now()), updated_at = now() where id = sid;
  return jsonb_build_object('ok', true, 'status', 'live');
end; $$;
