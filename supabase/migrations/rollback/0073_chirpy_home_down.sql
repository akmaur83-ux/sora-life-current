-- Undo 0073. Things bought for the home are forgotten; points already spent stay in the ledger as they are.
drop function if exists public.chirpy_shop(); drop function if exists public.chirpy_items_admin(); drop function if exists public.chirpy_item_set(text, int, int, boolean);
drop function if exists public.my_chirpy_home(text, text); drop function if exists public.my_chirpy_buy(text, text, int);
update public.chirpy_nests set look = null where look in ('tophat', 'tiara', 'peacock', 'rosegold', 'platinum');
delete from public.chirpy_owned where look_id in (select id from public.chirpy_looks where slot <> 'look' or id in ('tophat', 'tiara', 'peacock', 'rosegold', 'platinum'));
delete from public.chirpy_looks where slot <> 'look' or id in ('tophat', 'tiara', 'peacock', 'rosegold', 'platinum');
update public.chirpy_looks set points = null where seeds is not null;
alter table public.chirpy_looks drop constraint if exists chirpy_looks_priced;
alter table public.chirpy_looks add constraint chirpy_looks_check check ((seeds is null) <> (points is null));
create or replace function public.my_chirpy()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); d date := public.chirpy_today(); n record; act boolean; dn text[];
begin
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'signed_out'); end if;
  select * into n from public.chirpy_nests where user_id = uid;
  select done into dn from public.chirpy_days where user_id = uid and day = d;
  act := public.sora_points_member_active(uid);
  return jsonb_build_object('ok', true, 'day', d, 'missions', to_jsonb(public.chirpy_missions(d)), 'done', to_jsonb(coalesce(dn, '{}')),
    'seeds', coalesce(n.seeds, 0), 'earned', coalesce(n.earned, 0), 'look', n.look, 'full_days', coalesce(n.full_days, 0),
    'streak', public.chirpy_streak_now(coalesce(n.streak, 0), n.last_full, n.rested_on, d), 'best', coalesce(n.best, 0),
    'member_active', act, 'points', case when act then public.sora_points_available(uid) else 0 end,
    'owned', (select coalesce(jsonb_agg(look_id order by got_at), '[]') from public.chirpy_owned where user_id = uid),
    'looks', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'seeds', l.seeds, 'points', l.points,
        'until', l.to_md, 'on_sale', l.active and public.chirpy_on_sale(l.from_md, l.to_md, d)) order by l.sort), '[]')
      from public.chirpy_looks l
      where (l.active and public.chirpy_on_sale(l.from_md, l.to_md, d))
         or exists (select 1 from public.chirpy_owned o where o.user_id = uid and o.look_id = l.id)));
end;
$$;

create or replace function public.my_chirpy_buy(p_look text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); l record; n record; av int; lid bigint;
begin
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'signed_out'); end if;
  select * into l from public.chirpy_looks where id = coalesce(p_look, '') and active;
  if not found or not public.chirpy_on_sale(l.from_md, l.to_md, public.chirpy_today()) then return jsonb_build_object('ok', false, 'reason', 'item'); end if;
  perform pg_advisory_xact_lock(hashtext('sora_points:' || uid::text));
  insert into public.chirpy_nests (user_id) values (uid) on conflict do nothing;
  select * into n from public.chirpy_nests where user_id = uid for update;
  if exists (select 1 from public.chirpy_owned where user_id = uid and look_id = l.id) then return jsonb_build_object('ok', false, 'reason', 'owned'); end if;
  if l.points is not null then
    if not public.sora_points_member_active(uid) then return jsonb_build_object('ok', false, 'reason', 'inactive'); end if;
    av := public.sora_points_available(uid);
    if av < l.points then return jsonb_build_object('ok', false, 'reason', 'points', 'have', av, 'need', l.points); end if;
    insert into public.sora_points_ledger (user_id, delta, kind, note, created_by) values (uid, -l.points, 'chirpy', left(l.name, 140), uid) returning id into lid;
  else
    if n.seeds < l.seeds then return jsonb_build_object('ok', false, 'reason', 'seeds', 'have', n.seeds, 'need', l.seeds); end if;
    update public.chirpy_nests set seeds = seeds - l.seeds where user_id = uid;
  end if;
  insert into public.chirpy_owned (user_id, look_id, seeds, points, ledger_id) values (uid, l.id, l.seeds, l.points, lid);
  update public.chirpy_nests set look = l.id where user_id = uid;
  return public.my_chirpy() || jsonb_build_object('bought', l.id);
end;
$$;

create or replace function public.my_chirpy_wear(p_look text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'signed_out'); end if;
  if p_look is not null and not exists (select 1 from public.chirpy_owned where user_id = uid and look_id = p_look) then
    return jsonb_build_object('ok', false, 'reason', 'not_owned');
  end if;
  update public.chirpy_nests set look = p_look where user_id = uid;
  return public.my_chirpy();
end;
$$;

alter table public.chirpy_nests drop column if exists home;
alter table public.chirpy_looks drop column if exists slot;
revoke all on function public.my_chirpy_buy(text) from public, anon;
grant execute on function public.my_chirpy_buy(text) to authenticated;
