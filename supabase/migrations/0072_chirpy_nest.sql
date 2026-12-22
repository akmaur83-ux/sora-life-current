-- ============================================================
-- 0072 Chirpy's Nest (owner, 2026-12-22, on a call): small daily missions, a seven-day streak, and new clothes for
-- Chirpy, so people enjoy coming back.
--
-- Two kinds of reward, on purpose:
--   * Seeds: what missions pay, for everyone with an account. Seeds buy clothes for Chirpy and nothing else. They are
--     not SORA Points, have no rupee value, never touch a price, and cannot be sent to anyone.
--   * SORA Points: every full week, an ACTIVE member also gets 10 points (ledger kind 'mission'). That is the only
--     way this pays points. Two pieces are bought with points instead of seeds (ledger kind 'chirpy').
-- The streak forgives: one missed day in any seven does not break it.
-- Missions are reported by the page; the server decides the day (India time), today's list, and pays each once a day.
-- Reviews are deliberately never a mission: a paid review is not an honest one.
-- Checkout, prices, the 30% rule and how points are held are untouched. Spending points takes the same lock and the
-- same active-membership check as my_store_buy (0071).
-- Rollback: rollback/0072_chirpy_nest_down.sql
-- ============================================================
alter table public.sora_points_ledger drop constraint if exists sora_points_ledger_kind_check;
alter table public.sora_points_ledger add constraint sora_points_ledger_kind_check
  check (kind in ('join', 'bonus', 'adjust', 'redeem', 'refund', 'expire', 'decor', 'mission', 'chirpy'));

create table if not exists public.chirpy_looks (
  id         text primary key check (id ~ '^[a-z][a-z0-9_]{2,29}$'),
  name       text not null check (length(btrim(name)) between 2 and 40),
  seeds      int check (seeds > 0 and seeds <= 100000),
  points     int check (points > 0 and points <= 100000),
  from_md    text check (from_md ~ '^\d\d-\d\d$'),   -- a seasonal piece is sold from this month-day ...
  to_md      text check (to_md ~ '^\d\d-\d\d$'),     -- ... to this one (may cross New Year); it stays yours after that
  active     boolean not null default true,
  sort       int not null default 0,
  check ((seeds is null) <> (points is null)),
  check ((from_md is null) = (to_md is null))
);
insert into public.chirpy_looks (id, name, seeds, points, from_md, to_md, sort) values
  ('bowtie',     'Dapper bow tie',      30,  null, null, null, 1),
  ('santa',      'Santa hat and scarf', 60,  null, '12-01', '01-06', 2),
  ('party',      'Party hat',           90,  null, null, null, 3),
  ('flowers',    'Flower crown',        150, null, null, null, 4),
  ('shades',     'Cool shades',         240, null, null, null, 5),
  ('chef',       'Head chef',           350, null, null, null, 6),
  ('headphones', 'DJ headphones',       500, null, null, null, 7),
  ('wizard',     'Star wizard',         700, null, null, null, 8),
  ('turban',     'Royal turban',        900, null, null, null, 9),
  ('crown',      'Crown and cape',      null, 300, null, null, 20),
  ('golden',     'Golden Chirpy',       null, 600, null, null, 21)
on conflict (id) do nothing;

create table if not exists public.chirpy_nests (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  seeds      int not null default 0 check (seeds >= 0),
  earned     int not null default 0 check (earned >= 0),
  look       text references public.chirpy_looks(id),
  streak     int not null default 0,
  best       int not null default 0,
  full_days  int not null default 0,
  last_full  date,
  rested_on  date,
  created_at timestamptz not null default now()
);
create table if not exists public.chirpy_days (
  user_id  uuid not null references auth.users(id) on delete cascade,
  day      date not null,
  done     text[] not null default '{}',
  is_full  boolean not null default false,
  primary key (user_id, day)
);
create table if not exists public.chirpy_owned (
  user_id   uuid not null references auth.users(id) on delete cascade,
  look_id   text not null references public.chirpy_looks(id),
  seeds     int,
  points    int,
  ledger_id bigint references public.sora_points_ledger(id) on delete set null,
  got_at    timestamptz not null default now(),
  primary key (user_id, look_id)
);
alter table public.chirpy_looks enable row level security;
alter table public.chirpy_nests enable row level security;
alter table public.chirpy_days enable row level security;
alter table public.chirpy_owned enable row level security;
revoke all on public.chirpy_looks, public.chirpy_nests, public.chirpy_days, public.chirpy_owned from anon, authenticated;

create or replace function public.chirpy_today()
returns date language sql stable set search_path = public as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- Today's three: feed Chirpy, look at three products, and one that changes each day.
create or replace function public.chirpy_missions(p_day date)
returns text[] language sql immutable set search_path = public as $$
  select array['feed', 'look3', (array['riddle', 'store', 'wish'])[1 + ((p_day - date '2026-12-21') % 3 + 3) % 3]];
$$;

create or replace function public.chirpy_on_sale(p_from text, p_to text, p_day date)
returns boolean language sql immutable set search_path = public as $$
  select case when p_from is null then true
    when p_from <= p_to then to_char(p_day, 'MM-DD') between p_from and p_to
    else to_char(p_day, 'MM-DD') >= p_from or to_char(p_day, 'MM-DD') <= p_to end;
$$;

-- The streak as it stands on p_day: 0 once it can no longer be continued. One missed day is allowed if none was in the last week.
create or replace function public.chirpy_streak_now(p_streak int, p_last date, p_rested date, p_day date)
returns int language sql immutable set search_path = public as $$
  select case when p_last is null then 0
    when p_last >= p_day - 1 then p_streak
    when p_last = p_day - 2 and (p_rested is null or p_rested < p_day - 7) then p_streak
    else 0 end;
$$;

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

-- One of today's missions is done. Pays once; doing it again changes nothing.
create or replace function public.my_chirpy_do(p_mission text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); d date := public.chirpy_today(); ms text[] := public.chirpy_missions(d); dn text[]; n record;
  pay int; s int; rest date; pts int := 0; week boolean := false; isfull boolean := false;
begin
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'signed_out'); end if;
  if p_mission is null or not (p_mission = any (ms)) then return jsonb_build_object('ok', false, 'reason', 'not_today'); end if;
  insert into public.chirpy_nests (user_id) values (uid) on conflict do nothing;
  select * into n from public.chirpy_nests where user_id = uid for update;
  insert into public.chirpy_days (user_id, day) values (uid, d) on conflict do nothing;
  select done into dn from public.chirpy_days where user_id = uid and day = d;
  if p_mission = any (dn) then return public.my_chirpy() || jsonb_build_object('paid', 0); end if;
  dn := dn || p_mission;
  pay := case p_mission when 'feed' then 5 else 10 end;
  isfull := dn @> ms;
  if isfull then
    pay := pay + 5;
    s := public.chirpy_streak_now(n.streak, n.last_full, n.rested_on, d) + 1;
    rest := case when s > 1 and n.last_full = d - 2 then d - 1 else n.rested_on end;
    if s % 7 = 0 then
      week := true; pay := pay + 50;
      if public.sora_points_member_active(uid) then
        pts := 10;
        insert into public.sora_points_ledger (user_id, delta, kind, note) values (uid, pts, 'mission', 'Seven days with Chirpy');
      end if;
    end if;
    update public.chirpy_nests set streak = s, best = greatest(best, s), full_days = full_days + 1, last_full = d, rested_on = rest where user_id = uid;
  end if;
  update public.chirpy_days set done = dn, is_full = isfull where user_id = uid and day = d;
  update public.chirpy_nests set seeds = seeds + pay, earned = earned + pay where user_id = uid;
  return public.my_chirpy() || jsonb_build_object('paid', pay, 'full', isfull, 'week', week, 'points_paid', pts);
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

-- Put on something you own, or null for Chirpy as he is.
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

revoke all on function public.chirpy_today(), public.chirpy_missions(date), public.chirpy_on_sale(text, text, date), public.chirpy_streak_now(int, date, date, date) from public, anon, authenticated;
revoke all on function public.my_chirpy(), public.my_chirpy_do(text), public.my_chirpy_buy(text), public.my_chirpy_wear(text) from public, anon;
grant execute on function public.my_chirpy(), public.my_chirpy_do(text), public.my_chirpy_buy(text), public.my_chirpy_wear(text) to authenticated;

-- ---------- the wallet record: points spent on Chirpy get their own total ----------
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
        'chirpy', coalesce(-sum(delta) filter (where kind = 'chirpy'), 0),
        'expired', coalesce(-sum(delta) filter (where kind = 'expire'), 0),
        'adjusted', coalesce(-sum(delta) filter (where delta < 0 and kind not in ('redeem', 'expire', 'decor', 'chirpy')), 0),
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
