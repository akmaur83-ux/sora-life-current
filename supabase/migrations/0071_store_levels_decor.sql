-- ============================================================
-- SORA Store levels and decorations (owner, 2026-12-22, on a call): rebuild the SORA Store in a luxury style inside the
-- store feature that already exists; owners decorate their store, spend their SORA Points on it, and feel special for
-- building one. Names in English (owner: no Hindi names). Levels: Studio, Boutique, Maison, Flagship.
--   * creator_stores gains level (studio … flagship), decor (what is on show, one item per slot) and window_ids (up to
--     three of the store's own products shown in the front window).
--   * store_decor_items: what can be bought, with its points price. Levels are items too (slot 'level'), bought in order.
--     Rare pieces (rare = true) are sold one at a time, a different one each week (Monday to Sunday, India time).
--   * creator_store_decor_owned: what each store has bought, and the ledger line that paid for it.
--   * sora_points_ledger gains the kind 'decor': points spent on a store. Nothing else about points changes: how they
--     are earned, the 30% rule at checkout, holds, refunds and expiry are untouched. A purchase takes the same per-member
--     lock as an order's points hold, so the two can't spend the same points, and needs an active membership, as
--     spending points at checkout does.
--   * store_public also returns the level, the decor that is really owned, the window and the opening date.
--   * my_points_ledger also totals points spent on a store ('store') and leaves them out of 'adjusted'.
-- Prices, checkout, payment, earnings and the store's products are not touched.
-- Rollback: rollback/0071_store_levels_decor_down.sql
-- ============================================================

-- ---------- points: a new way to spend ----------
alter table public.sora_points_ledger drop constraint if exists sora_points_ledger_kind_check;
alter table public.sora_points_ledger add constraint sora_points_ledger_kind_check
  check (kind in ('join', 'bonus', 'adjust', 'redeem', 'refund', 'expire', 'decor'));

-- ---------- the store's look ----------
alter table public.creator_stores add column if not exists level text not null default 'studio';
do $$ begin
  alter table public.creator_stores add constraint creator_stores_level_ck check (level in ('studio', 'boutique', 'maison', 'flagship'));
exception when duplicate_object then null; end $$;
alter table public.creator_stores add column if not exists decor jsonb not null default '{}'::jsonb;
alter table public.creator_stores add column if not exists window_ids bigint[] not null default '{}';
do $$ begin
  alter table public.creator_stores add constraint creator_stores_window_ck check (coalesce(array_length(window_ids, 1), 0) <= 3);
exception when duplicate_object then null; end $$;

create table if not exists public.store_decor_items (
  id         text primary key check (id ~ '^[a-z][a-z0-9_]{2,39}$'),
  slot       text not null check (slot in ('level', 'sign', 'awning', 'drape', 'light', 'window', 'entrance', 'rare')),
  name       text not null check (length(btrim(name)) between 2 and 60),
  cost       int not null check (cost > 0 and cost <= 100000),
  min_level  text not null default 'studio' check (min_level in ('studio', 'boutique', 'maison', 'flagship')),
  rare       boolean not null default false,
  active     boolean not null default true,
  sort       int not null default 0
);
alter table public.store_decor_items enable row level security;
revoke all on public.store_decor_items from anon, authenticated;

insert into public.store_decor_items (id, slot, name, cost, min_level, rare, sort) values
  ('level_boutique', 'level', 'Boutique', 400, 'studio', false, 1),
  ('level_maison', 'level', 'Maison', 1000, 'boutique', false, 2),
  ('level_flagship', 'level', 'Flagship', 2000, 'maison', false, 3),
  ('sign_brass', 'sign', 'Brass lettering', 250, 'studio', false, 10),
  ('sign_gilded', 'sign', 'Golden signboard', 700, 'boutique', false, 11),
  ('sign_marble', 'sign', 'Engraved marble sign', 1100, 'maison', false, 12),
  ('awning_navy', 'awning', 'Navy canopy', 300, 'studio', false, 20),
  ('awning_wine', 'awning', 'Wine scalloped awning', 450, 'boutique', false, 21),
  ('drape_velvet', 'drape', 'Velvet curtains', 500, 'studio', false, 30),
  ('drape_silk', 'drape', 'Ivory silk drapes', 500, 'boutique', false, 31),
  ('light_lanterns', 'light', 'Brass lanterns', 300, 'studio', false, 40),
  ('light_chandelier', 'light', 'Crystal chandelier', 900, 'boutique', false, 41),
  ('window_display', 'window', 'Front window', 600, 'studio', false, 50),
  ('entrance_planters', 'entrance', 'Topiary planters', 350, 'studio', false, 60),
  ('entrance_carpet', 'entrance', 'Wine carpet and brass ropes', 800, 'maison', false, 61),
  ('rare_garland', 'rare', 'Winter garland', 750, 'studio', true, 100),
  ('rare_clock', 'rare', 'Gilded street clock', 750, 'studio', true, 101),
  ('rare_urns', 'rare', 'Lily urns', 750, 'studio', true, 102),
  ('rare_crest', 'rare', 'Gold crest', 750, 'studio', true, 103)
on conflict (id) do nothing;

create table if not exists public.creator_store_decor_owned (
  store_id   uuid not null references public.creator_stores(id) on delete cascade,
  item_id    text not null references public.store_decor_items(id),
  points     int not null check (points > 0),
  ledger_id  bigint references public.sora_points_ledger(id) on delete set null,
  bought_at  timestamptz not null default now(),
  primary key (store_id, item_id)
);
alter table public.creator_store_decor_owned enable row level security;
revoke all on public.creator_store_decor_owned from anon, authenticated;

-- ---------- helpers ----------
create or replace function public.store_level_rank(p_level text)
returns int language sql immutable as $$
  select case p_level when 'boutique' then 1 when 'maison' then 2 when 'flagship' then 3 else 0 end;
$$;

-- Monday of this week, India time. Rare pieces change at Monday 00:00 IST.
create or replace function public.store_decor_week_start()
returns date language sql stable as $$
  select date_trunc('week', now() at time zone 'Asia/Kolkata')::date;
$$;

-- This week's rare piece: the rare items take turns, one a week, counted from Monday 21 December 2026.
create or replace function public.store_decor_rare_now()
returns text language sql stable security definer set search_path = public as $$
  with r as (select id, row_number() over (order by sort, id) - 1 as n, count(*) over () as c
               from public.store_decor_items where rare and active)
  select id from r
   where n = (((public.store_decor_week_start() - date '2026-12-21') / 7) % greatest(c, 1) + greatest(c, 1)) % greatest(c, 1)
   limit 1;
$$;
revoke all on function public.store_decor_rare_now() from public;

create or replace function public.store_decor_catalog()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'slot', slot, 'name', name, 'cost', cost, 'min_level', min_level,
      'rare', rare) order by sort, id), '[]')
    from public.store_decor_items where active and (not rare or id = public.store_decor_rare_now());
$$;
revoke all on function public.store_decor_catalog() from public;

-- What a store owns, and the slots on show limited to that (a slot shows only an item the store owns, of that slot).
create or replace function public.store_decor_shown(p_store_id uuid, p_decor jsonb)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
    from jsonb_each(coalesce(p_decor, '{}'::jsonb)) e
    join public.store_decor_items d on d.id = (e.value #>> '{}') and d.slot = e.key and d.slot not in ('level')
    join public.creator_store_decor_owned o on o.store_id = p_store_id and o.item_id = d.id;
$$;
revoke all on function public.store_decor_shown(uuid, jsonb) from public;

-- The window: only the store's own products that are still on sale, in the owner's order, at most three.
create or replace function public.store_window_shown(p_store_id uuid, p_ids bigint[])
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.pid order by x.ord), '[]')
    from unnest(coalesce(p_ids, '{}')) with ordinality as x(pid, ord)
    join public.creator_store_items i on i.store_id = p_store_id and i.product_id = x.pid
    join public.products p on p.id = x.pid and p.is_active
   where public.store_enabled(x.pid)
     and exists (select 1 from public.creator_store_decor_owned o where o.store_id = p_store_id and o.item_id = 'window_display');
$$;
revoke all on function public.store_window_shown(uuid, bigint[]) from public;

-- ---------- for the store owner (signed in, their own store only) ----------
create or replace function public.my_store_decor()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); cid uuid := public.current_creator_id(); s record; act boolean;
begin
  if cid is null or uid is null then return jsonb_build_object('ok', false, 'reason', 'not_a_creator'); end if;
  select * into s from public.creator_stores where creator_id = cid;
  if s.id is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  act := public.sora_points_member_active(uid);
  return jsonb_build_object('ok', true, 'level', s.level, 'status', s.status, 'held', s.admin_hold,
    'since', s.published_at,
    'items', (select count(*) from public.creator_store_items where store_id = s.id),
    'owned', (select coalesce(jsonb_agg(item_id order by bought_at), '[]') from public.creator_store_decor_owned where store_id = s.id),
    'decor', public.store_decor_shown(s.id, s.decor),
    'window', (select coalesce(jsonb_agg(x order by o), '[]') from unnest(s.window_ids) with ordinality as w(x, o)),
    'member_active', act,
    'points', case when act then public.sora_points_available(uid) else 0 end,
    'spent', (select coalesce(sum(points), 0) from public.creator_store_decor_owned where store_id = s.id),
    'catalog', public.store_decor_catalog(),
    'names', (select coalesce(jsonb_object_agg(id, name), '{}') from public.store_decor_items),
    'rare_now', public.store_decor_rare_now(),
    'rare_until', public.store_decor_week_start() + 7);
end;
$$;
revoke all on function public.my_store_decor() from public;
grant execute on function public.my_store_decor() to authenticated;

-- Buy a level or a decoration with SORA Points. Returns my_store_decor() with ok, or { ok: false, reason, ... }.
-- A refusal writes nothing. Levels go in order and ask a little of the store too: Boutique needs the store live,
-- Maison 8 products, Flagship 15. A decoration may need a level. Rare pieces sell only in their week.
create or replace function public.my_store_buy(p_item text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); cid uuid := public.current_creator_id(); s record; d record; n int; av int; lid bigint; lvl text;
begin
  if cid is null or uid is null then return jsonb_build_object('ok', false, 'reason', 'not_a_creator'); end if;
  select * into d from public.store_decor_items where id = coalesce(p_item, '') and active;
  if not found then return jsonb_build_object('ok', false, 'reason', 'item'); end if;
  perform pg_advisory_xact_lock(hashtext('sora_points:' || uid::text));
  select * into s from public.creator_stores where creator_id = cid for update;
  if s.id is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  if s.admin_hold then return jsonb_build_object('ok', false, 'reason', 'held'); end if;
  if exists (select 1 from public.creator_store_decor_owned where store_id = s.id and item_id = d.id) then
    return jsonb_build_object('ok', false, 'reason', 'owned');
  end if;
  if d.rare and d.id is distinct from public.store_decor_rare_now() then
    return jsonb_build_object('ok', false, 'reason', 'not_this_week');
  end if;
  if d.slot = 'level' then
    lvl := replace(d.id, 'level_', '');
    if public.store_level_rank(s.level) >= public.store_level_rank(lvl) then return jsonb_build_object('ok', false, 'reason', 'owned'); end if;
    if public.store_level_rank(lvl) <> public.store_level_rank(s.level) + 1 then return jsonb_build_object('ok', false, 'reason', 'order'); end if;
    select count(*) into n from public.creator_store_items where store_id = s.id;
    if lvl = 'boutique' and s.status <> 'live' then return jsonb_build_object('ok', false, 'reason', 'needs_live'); end if;
    if lvl = 'maison' and n < 8 then return jsonb_build_object('ok', false, 'reason', 'needs_items', 'need', 8, 'have', n); end if;
    if lvl = 'flagship' and n < 15 then return jsonb_build_object('ok', false, 'reason', 'needs_items', 'need', 15, 'have', n); end if;
  elsif public.store_level_rank(s.level) < public.store_level_rank(d.min_level) then
    return jsonb_build_object('ok', false, 'reason', 'level', 'need', d.min_level);
  end if;
  if not public.sora_points_member_active(uid) then return jsonb_build_object('ok', false, 'reason', 'inactive'); end if;
  av := public.sora_points_available(uid);
  if av < d.cost then return jsonb_build_object('ok', false, 'reason', 'balance', 'available', av, 'cost', d.cost); end if;
  insert into public.sora_points_ledger (user_id, delta, kind, note, created_by)
  values (uid, -d.cost, 'decor', left('SORA Store: ' || d.name, 140), uid)
  returning id into lid;
  insert into public.creator_store_decor_owned (store_id, item_id, points, ledger_id) values (s.id, d.id, d.cost, lid);
  if d.slot = 'level' then
    update public.creator_stores set level = lvl, updated_at = now() where id = s.id;
  else
    -- A new piece goes on show straight away, in place of what was in its slot.
    update public.creator_stores set decor = coalesce(decor, '{}'::jsonb) || jsonb_build_object(d.slot, d.id), updated_at = now() where id = s.id;
  end if;
  return public.my_store_decor() || jsonb_build_object('bought', d.id);
end;
$$;
revoke all on function public.my_store_buy(text) from public;
grant execute on function public.my_store_buy(text) to authenticated;

-- Choose what is on show: one owned piece (or none) per slot, and up to three of the store's products in the window.
create or replace function public.my_store_dress(p_decor jsonb, p_window bigint[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.current_creator_id(); s record; e record; w bigint[] := '{}'; x bigint; clean jsonb := '{}'::jsonb;
begin
  if cid is null then return jsonb_build_object('ok', false, 'reason', 'not_a_creator'); end if;
  select * into s from public.creator_stores where creator_id = cid for update;
  if s.id is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  if p_decor is not null and jsonb_typeof(p_decor) <> 'object' then return jsonb_build_object('ok', false, 'reason', 'decor'); end if;
  for e in select key, value from jsonb_each(coalesce(p_decor, '{}'::jsonb)) loop
    if e.key not in ('sign', 'awning', 'drape', 'light', 'entrance', 'rare') then return jsonb_build_object('ok', false, 'reason', 'decor'); end if;
    if jsonb_typeof(e.value) = 'null' then continue; end if;
    if not exists (select 1 from public.creator_store_decor_owned o join public.store_decor_items d on d.id = o.item_id
                    where o.store_id = s.id and d.id = (e.value #>> '{}') and d.slot = e.key) then
      return jsonb_build_object('ok', false, 'reason', 'not_owned');
    end if;
    clean := clean || jsonb_build_object(e.key, e.value #>> '{}');
  end loop;
  if coalesce(array_length(p_window, 1), 0) > 0 then
    if not exists (select 1 from public.creator_store_decor_owned where store_id = s.id and item_id = 'window_display') then
      return jsonb_build_object('ok', false, 'reason', 'not_owned');
    end if;
    foreach x in array p_window loop
      if x is null or x = any(w) then continue; end if;
      if not exists (select 1 from public.creator_store_items where store_id = s.id and product_id = x) then
        return jsonb_build_object('ok', false, 'reason', 'window');
      end if;
      w := w || x;
    end loop;
    if coalesce(array_length(w, 1), 0) > 3 then return jsonb_build_object('ok', false, 'reason', 'window_full'); end if;
  end if;
  update public.creator_stores set decor = clean, window_ids = w, updated_at = now() where id = s.id;
  return public.my_store_decor();
end;
$$;
revoke all on function public.my_store_dress(jsonb, bigint[]) from public;
grant execute on function public.my_store_dress(jsonb, bigint[]) to authenticated;

-- ---------- public: a live store, now with its level and look ----------
create or replace function public.store_public(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s record; c record;
begin
  select * into s from public.creator_stores where slug = lower(btrim(coalesce(p_slug, '')));
  if not found or s.status <> 'live' or s.admin_hold then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  select display_name, status into c from public.creator_partners where id = s.creator_id;
  if c.status <> 'active' then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  return jsonb_build_object('ok', true, 'store', jsonb_build_object('slug', s.slug, 'title', s.title, 'tagline', s.tagline, 'bio', s.bio,
      'theme', s.theme, 'layout', s.layout, 'creator', c.display_name,
      'level', s.level, 'decor', public.store_decor_shown(s.id, s.decor), 'window', public.store_window_shown(s.id, s.window_ids),
      'since', s.published_at),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('product_id', i.product_id, 'key', coalesce(p.biosash_id::text, p.id::text),
        'markup_pct', public.store_effective_markup(i.markup_pct, i.product_id), 'note', i.note, 'position', i.position)
        order by i.position, i.added_at), '[]')
      from public.creator_store_items i join public.products p on p.id = i.product_id
      where i.store_id = s.id and p.is_active and public.store_enabled(i.product_id)));
end;
$$;
revoke all on function public.store_public(text) from public;
grant execute on function public.store_public(text) to anon, authenticated;

-- ---------- the wallet record: points spent on a store get their own total ----------
create or replace function public.my_points_ledger(p_before bigint default null, p_limit int default 40)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); lim int := least(greatest(coalesce(p_limit, 40), 1), 100); rows jsonb; more boolean;
begin
  if uid is null then return null; end if;
  select coalesce(jsonb_agg(r order by r.id desc), '[]') into rows from (
    select id, delta, kind, note, created_at from public.sora_points_ledger
     where user_id = uid and (p_before is null or id < p_before)
     order by id desc limit lim) r;
  select exists (select 1 from public.sora_points_ledger where user_id = uid
    and id < coalesce((select min((x->>'id')::bigint) from jsonb_array_elements(rows) x), 0)) into more;
  return jsonb_build_object('rows', rows, 'more', more,
    'totals', case when p_before is null then (
      select jsonb_build_object(
        'balance', coalesce(sum(delta), 0),
        'earned', coalesce(sum(delta) filter (where delta > 0), 0),
        'used', coalesce(-sum(delta) filter (where kind = 'redeem'), 0),
        'store', coalesce(-sum(delta) filter (where kind = 'decor'), 0),
        'expired', coalesce(-sum(delta) filter (where kind = 'expire'), 0),
        'adjusted', coalesce(-sum(delta) filter (where delta < 0 and kind not in ('redeem', 'expire', 'decor')), 0),
        'entries', count(*),
        'first_at', min(created_at))
      from public.sora_points_ledger where user_id = uid) end,
    'applied_at', case when p_before is null then (
      select w.created_at from public.membership_members m join public.membership_waitlist w on w.id = m.application_id
       where m.user_id = uid) end);
end;
$$;
revoke all on function public.my_points_ledger(bigint, int) from public;
grant execute on function public.my_points_ledger(bigint, int) to authenticated;
