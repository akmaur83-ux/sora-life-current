-- ============================================================
-- 0073 Chirpy's home and luxury wardrobe (owner, 2026-12-22): "sora points se dress change … luxury chirpy … chirpy ke
-- ghar ko sajane ke liye bhi sora points … kitne honge vo main admin se decide karunga".
--
--   * Everything he can own is one list (chirpy_looks, now with a slot): outfits, places to live, nests, lamps, rugs.
--   * A piece can cost Seeds, SORA Points, or either. The owner sets both prices, and what is on sale, in the admin.
--   * Whoever buys sends the price they were shown; if the owner changed it meanwhile, nothing is taken.
--   * Spending points keeps the rules of 0072: active members, same lock, ledger kind 'chirpy'. A price change never
--     touches what someone already owns.
-- Rollback: rollback/0073_chirpy_home_down.sql
-- ============================================================
alter table public.chirpy_looks add column if not exists slot text not null default 'look'
  check (slot in ('look', 'place', 'nest', 'left', 'right', 'hang', 'rug'));
alter table public.chirpy_looks drop constraint if exists chirpy_looks_check;
alter table public.chirpy_looks add constraint chirpy_looks_priced check (seeds is not null or points is not null);
alter table public.chirpy_nests add column if not exists home jsonb not null default '{}';

update public.chirpy_looks l set points = v.p from (values ('bowtie', 20), ('santa', 40), ('party', 50), ('flowers', 80), ('shades', 100),
  ('chef', 150), ('headphones', 200), ('wizard', 250), ('turban', 300)) v(id, p) where l.id = v.id and l.points is null;

insert into public.chirpy_looks (id, name, slot, seeds, points, sort) values
  ('tophat',      'Top hat and monocle', 'look',  null, 350, 22),
  ('tiara',       'Diamond tiara set',   'look',  null, 450, 23),
  ('peacock',     'Peacock Chirpy',      'look',  null, 500, 24),
  ('rosegold',    'Rose gold Chirpy',    'look',  null, 500, 25),
  ('platinum',    'Platinum Chirpy',     'look',  null, 800, 26),
  ('beach',       'Sunset beach',        'place', null, 150, 1),
  ('snow',        'Snowy cabin',         'place', null, 200, 2),
  ('festival',    'Festival rooftop',    'place', null, 250, 3),
  ('clouds',      'Rainbow clouds',      'place', null, 400, 4),
  ('palace',      'Royal palace',        'place', null, 500, 5),
  ('petal',       'Flower nest',         'nest',  300,  100, 1),
  ('cushion',     'Velvet cushion',      'nest',  null, 150, 2),
  ('goldnest',    'Golden nest',         'nest',  null, 400, 3),
  ('palm',        'Potted palm',         'left',  150,  60,  1),
  ('lamp',        'Rose lamp',           'left',  null, 80,  2),
  ('gramophone',  'Gramophone',          'left',  null, 180, 3),
  ('gifts',       'Gift stack',          'right', 150,  60,  1),
  ('chest',       'Treasure chest',      'right', null, 200, 2),
  ('fountain',    'Marble fountain',     'right', null, 300, 3),
  ('fairylights', 'Fairy lights',        'hang',  180,  70,  1),
  ('lanterns',    'Paper lanterns',      'hang',  null, 90,  2),
  ('chandelier',  'Crystal chandelier',  'hang',  null, 450, 3),
  ('rug',         'Woven rug',           'rug',   150,  60,  1),
  ('carpet',      'Royal carpet',        'rug',   null, 220, 2)
on conflict (id) do nothing;

create or replace function public.my_chirpy()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); d date := public.chirpy_today(); n record; act boolean; dn text[]; ls jsonb;
begin
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'signed_out'); end if;
  select * into n from public.chirpy_nests where user_id = uid;
  select done into dn from public.chirpy_days where user_id = uid and day = d;
  act := public.sora_points_member_active(uid);
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'slot', l.slot, 'seeds', l.seeds, 'points', l.points,
      'until', l.to_md, 'on_sale', l.active and public.chirpy_on_sale(l.from_md, l.to_md, d)) order by l.sort, l.id), '[]') into ls
    from public.chirpy_looks l
   where (l.active and public.chirpy_on_sale(l.from_md, l.to_md, d))
      or exists (select 1 from public.chirpy_owned o where o.user_id = uid and o.look_id = l.id);
  return jsonb_build_object('ok', true, 'day', d, 'missions', to_jsonb(public.chirpy_missions(d)), 'done', to_jsonb(coalesce(dn, '{}')),
    'seeds', coalesce(n.seeds, 0), 'earned', coalesce(n.earned, 0), 'look', n.look, 'home', coalesce(n.home, '{}'), 'full_days', coalesce(n.full_days, 0),
    'streak', public.chirpy_streak_now(coalesce(n.streak, 0), n.last_full, n.rested_on, d), 'best', coalesce(n.best, 0),
    'member_active', act, 'points', case when act then public.sora_points_available(uid) else 0 end,
    'owned', (select coalesce(jsonb_agg(look_id order by got_at), '[]') from public.chirpy_owned where user_id = uid),
    'looks', (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(ls) x where x->>'slot' = 'look'),
    'things', (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(ls) x where x->>'slot' <> 'look'));
end;
$$;

drop function if exists public.my_chirpy_buy(text);
-- p_with: 'seeds' or 'points'; left out, Seeds when the piece has a Seeds price. p_expect: the price the page showed.
create or replace function public.my_chirpy_buy(p_look text, p_with text default null, p_expect int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); l record; n record; av int; lid bigint; w text; price int;
begin
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'signed_out'); end if;
  select * into l from public.chirpy_looks where id = coalesce(p_look, '') and active;
  if not found or not public.chirpy_on_sale(l.from_md, l.to_md, public.chirpy_today()) then return jsonb_build_object('ok', false, 'reason', 'item'); end if;
  w := coalesce(p_with, case when l.seeds is not null then 'seeds' else 'points' end);
  price := case w when 'seeds' then l.seeds when 'points' then l.points end;
  if price is null then return jsonb_build_object('ok', false, 'reason', 'item'); end if;
  if p_expect is not null and p_expect <> price then return jsonb_build_object('ok', false, 'reason', 'price', 'need', price); end if;
  perform pg_advisory_xact_lock(hashtext('sora_points:' || uid::text));
  insert into public.chirpy_nests (user_id) values (uid) on conflict do nothing;
  select * into n from public.chirpy_nests where user_id = uid for update;
  if exists (select 1 from public.chirpy_owned where user_id = uid and look_id = l.id) then return jsonb_build_object('ok', false, 'reason', 'owned'); end if;
  if w = 'points' then
    if not public.sora_points_member_active(uid) then return jsonb_build_object('ok', false, 'reason', 'inactive'); end if;
    av := public.sora_points_available(uid);
    if av < price then return jsonb_build_object('ok', false, 'reason', 'points', 'have', av, 'need', price); end if;
    insert into public.sora_points_ledger (user_id, delta, kind, note, created_by) values (uid, -price, 'chirpy', left(l.name, 140), uid) returning id into lid;
  else
    if n.seeds < price then return jsonb_build_object('ok', false, 'reason', 'seeds', 'have', n.seeds, 'need', price); end if;
    update public.chirpy_nests set seeds = seeds - price where user_id = uid;
  end if;
  insert into public.chirpy_owned (user_id, look_id, seeds, points, ledger_id)
  values (uid, l.id, case when w = 'seeds' then price end, case when w = 'points' then price end, lid);
  if l.slot = 'look' then update public.chirpy_nests set look = l.id where user_id = uid;
  else update public.chirpy_nests set home = home || jsonb_build_object(l.slot, l.id) where user_id = uid; end if;
  return public.my_chirpy() || jsonb_build_object('bought', l.id);
end;
$$;

create or replace function public.my_chirpy_wear(p_look text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'signed_out'); end if;
  if p_look is not null and not exists (select 1 from public.chirpy_owned o join public.chirpy_looks l on l.id = o.look_id
      where o.user_id = uid and o.look_id = p_look and l.slot = 'look') then
    return jsonb_build_object('ok', false, 'reason', 'not_owned');
  end if;
  update public.chirpy_nests set look = p_look where user_id = uid;
  return public.my_chirpy();
end;
$$;

-- Put a piece you own in its spot, or null to clear the spot (the garden and the twig nest are always there, free).
create or replace function public.my_chirpy_home(p_slot text, p_item text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'signed_out'); end if;
  if coalesce(p_slot, '') not in ('place', 'nest', 'left', 'right', 'hang', 'rug') then return jsonb_build_object('ok', false, 'reason', 'item'); end if;
  if p_item is not null and not exists (select 1 from public.chirpy_owned o join public.chirpy_looks l on l.id = o.look_id
      where o.user_id = uid and o.look_id = p_item and l.slot = p_slot) then
    return jsonb_build_object('ok', false, 'reason', 'not_owned');
  end if;
  update public.chirpy_nests set home = case when p_item is null then home - p_slot else home || jsonb_build_object(p_slot, p_item) end where user_id = uid;
  return public.my_chirpy();
end;
$$;

-- What is on sale today and for how much, for visitors who are only looking.
create or replace function public.chirpy_shop()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slot', slot, 'seeds', seeds, 'points', points, 'until', to_md, 'on_sale', true) order by sort, id), '[]')
    from public.chirpy_looks where active and public.chirpy_on_sale(from_md, to_md, public.chirpy_today());
$$;

-- ---------- the owner's price list ----------
create or replace function public.chirpy_items_admin()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'slot', l.slot, 'seeds', l.seeds, 'points', l.points, 'active', l.active,
        'from', l.from_md, 'to', l.to_md, 'owned', coalesce(o.n, 0), 'spent', coalesce(o.p, 0)) order by l.sort, l.id), '[]')
      from public.chirpy_looks l left join (select look_id, count(*) n, sum(points) p from public.chirpy_owned group by look_id) o on o.look_id = l.id),
    'nests', (select count(*) from public.chirpy_nests),
    'today', (select count(*) from public.chirpy_days where day = public.chirpy_today()));
end;
$$;

create or replace function public.chirpy_item_set(p_id text, p_seeds int, p_points int, p_active boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  if p_seeds is null and p_points is null then return jsonb_build_object('ok', false, 'reason', 'price'); end if;
  if p_seeds not between 1 and 100000 or p_points not between 1 and 100000 then return jsonb_build_object('ok', false, 'reason', 'range'); end if;
  update public.chirpy_looks set seeds = p_seeds, points = p_points, active = coalesce(p_active, active) where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'reason', 'item'); end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.my_chirpy(), public.my_chirpy_buy(text, text, int), public.my_chirpy_wear(text), public.my_chirpy_home(text, text),
  public.chirpy_items_admin(), public.chirpy_item_set(text, int, int, boolean) from public, anon;
grant execute on function public.my_chirpy(), public.my_chirpy_buy(text, text, int), public.my_chirpy_wear(text), public.my_chirpy_home(text, text),
  public.chirpy_items_admin(), public.chirpy_item_set(text, int, int, boolean) to authenticated;
revoke all on function public.chirpy_shop() from public;
grant execute on function public.chirpy_shop() to anon, authenticated;
