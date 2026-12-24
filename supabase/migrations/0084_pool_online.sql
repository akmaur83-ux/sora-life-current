-- 0084: Chirpy Pool online (owner, 2026-12-24: "8 ball pool wali game lgao site pe"). Two people play from their own phones: with
-- a room code, or with whoever else is looking ("Play now"). For fun only: no account, no stake, no prize, no SORA Points, and nothing here touches an order or a wallet.
-- A phone sends how the cue was struck, never where the balls went: both phones play the same shot through the same arithmetic
-- (src/games/pool.js) and must agree on whose turn it is; if they don't, the game is called off with no winner.
-- Rooms and names go 12 hours after the last shot. Strangers at a "Play now" table are given birds' names. Uses ludo_name from 0083.
create table if not exists public.pool_rooms (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{5}$'), phase text not null default 'lobby' check (phase in ('lobby', 'play', 'over')), ver int not null, quick boolean not null default false,
  seed int not null default 1, first int not null default 0 check (first in (0, 1)), turn int not null default 0 check (turn in (0, 1)), shots jsonb not null default '[]', winner int check (winner in (0, 1)), why text,
  says jsonb not null default '[]', n int not null default 0, v int not null default 1, turn_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.pool_seats (
  code text not null references public.pool_rooms(code) on delete cascade, k int not null check (k in (0, 1)), token uuid not null default gen_random_uuid(), name text not null check (length(name) between 1 and 14),
  misses int not null default 0, gone boolean not null default false, said_at timestamptz, seen_at timestamptz not null default now(), primary key (code, k));
create index if not exists pool_rooms_updated on public.pool_rooms (updated_at); create index if not exists pool_rooms_wait on public.pool_rooms (ver) where phase = 'lobby' and quick;
alter table public.pool_rooms enable row level security; alter table public.pool_seats enable row level security;
revoke all on public.pool_rooms, public.pool_seats from anon, authenticated;

create or replace function public.pool_save(r public.pool_rooms) returns void language sql volatile set search_path = public as $$
  update public.pool_rooms set phase = r.phase, seed = r.seed, first = r.first, turn = r.turn, shots = r.shots, winner = r.winner, why = r.why, says = r.says, n = r.n, v = pool_rooms.v + 1, turn_at = r.turn_at, updated_at = now() where code = r.code $$;
create or replace function public.pool_view(r public.pool_rooms, me int) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('ok', true, 'code', r.code, 'phase', r.phase, 'v', r.v, 'k', me, 'quick', r.quick, 'seed', r.seed, 'first', r.first, 'turn', r.turn, 'shots', r.shots, 'winner', r.winner, 'why', r.why, 'says', r.says, 'n', r.n,
    'left', case when r.phase = 'play' then greatest(0, round((45 - extract(epoch from clock_timestamp() - r.turn_at))::numeric, 1)) end,
    'seats', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'name', name, 'here', not gone and seen_at > now() - interval '25 seconds') order by k), '[]') from public.pool_seats where code = r.code)) $$;
/* a new rack; whoever didn't break last time breaks */
create or replace function public.pool_begin(r public.pool_rooms, again boolean) returns public.pool_rooms language plpgsql volatile set search_path = public as $$
declare b bytea := uuid_send(gen_random_uuid());
begin r.seed := 1 + ((get_byte(b, 0) % 127) * 16777216 + get_byte(b, 1) * 65536 + get_byte(b, 2) * 256 + get_byte(b, 3)); r.first := case when again then 1 - r.first else get_byte(b, 4) % 2 end; r.turn := r.first; r.shots := '[]'; r.winner := null; r.why := null; r.says := '[]'; r.phase := 'play'; r.turn_at := clock_timestamp() + interval '3 seconds';
  update public.pool_seats set misses = 0 where code = r.code; return r; end $$;
create or replace function public.pool_new(p_ver int, p_quick boolean) returns public.pool_rooms language plpgsql volatile set search_path = public as $$
declare c text; r public.pool_rooms; b bytea; abc text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if (select count(*) from public.pool_rooms) >= 3000 then return null; end if;
  for a in 1..8 loop b := uuid_send(gen_random_uuid()); c := ''; foreach a in array array[0, 1, 2, 3, 4] loop c := c || substr(abc, 1 + get_byte(b, a) % 32, 1); end loop;
    insert into public.pool_rooms (code, ver, quick) values (c, p_ver, p_quick) on conflict do nothing returning * into r; exit when r.code is not null; end loop; return r;
end $$;

create or replace function public.pool_open(p_name text, p_ver int) returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.pool_rooms; tok uuid;
begin
  if p_ver is null then return jsonb_build_object('ok', false, 'reason', 'old'); end if; delete from public.pool_rooms where updated_at < now() - interval '12 hours'; r := public.pool_new(p_ver, false); if r.code is null then return jsonb_build_object('ok', false, 'reason', 'busy'); end if;
  insert into public.pool_seats (code, k, name) values (r.code, 0, public.ludo_name(p_name)) returning token into tok; return public.pool_view(r, 0) || jsonb_build_object('token', tok);
end $$;
create or replace function public.pool_join(p_code text, p_name text, p_ver int) returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.pool_rooms; tok uuid;
begin
  select * into r from public.pool_rooms where code = upper(btrim(p_code)) and not quick for update; if not found then return jsonb_build_object('ok', false, 'reason', 'none'); end if;
  if r.phase <> 'lobby' or exists (select 1 from public.pool_seats where code = r.code and k = 1) then return jsonb_build_object('ok', false, 'reason', 'full'); end if; if r.ver is distinct from p_ver then return jsonb_build_object('ok', false, 'reason', 'old'); end if;
  insert into public.pool_seats (code, k, name) values (r.code, 1, public.ludo_name(p_name)) returning token into tok; r := public.pool_begin(r, false); perform public.pool_save(r); r.v := r.v + 1; return public.pool_view(r, 1) || jsonb_build_object('token', tok);
end $$;
/* Play now: whoever has waited longest, else wait. One at a time, so two people looking at once meet. */
create or replace function public.pool_match(p_ver int) returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.pool_rooms; tok uuid; s int := 0; nick text;
begin
  if p_ver is null then return jsonb_build_object('ok', false, 'reason', 'old'); end if;
  perform pg_advisory_xact_lock(83084); delete from public.pool_rooms where updated_at < now() - interval '12 hours' or (quick and phase = 'lobby' and not exists (select 1 from public.pool_seats z where z.code = pool_rooms.code and z.seen_at > now() - interval '10 seconds'));
  select * into r from public.pool_rooms q where q.quick and q.phase = 'lobby' and q.ver = p_ver order by q.turn_at limit 1 for update;
  if r.code is null then r := public.pool_new(p_ver, true); if r.code is null then return jsonb_build_object('ok', false, 'reason', 'busy'); end if; else s := 1; end if;
  select x into nick from unnest(array['Koyal', 'Mor', 'Bulbul', 'Maina', 'Tota', 'Baaz', 'Hans', 'Titar', 'Bater', 'Papiha', 'Neelkanth', 'Kabootar', 'Gauraiya', 'Chakor']) x where not exists (select 1 from public.pool_seats where code = r.code and name like x || ' %') order by md5(x || gen_random_uuid()::text) limit 1;
  insert into public.pool_seats (code, k, name) values (r.code, s, nick || ' ' || (10 + get_byte(uuid_send(gen_random_uuid()), 0) % 90)) returning token into tok;
  if s = 1 then r := public.pool_begin(r, false); perform public.pool_save(r); r.v := r.v + 1; end if; return public.pool_view(r, s) || jsonb_build_object('token', tok);
end $$;
/* how many people are at a table or looking for one right now */
create or replace function public.pool_now() returns int language sql stable security definer set search_path = public as $$ select count(*)::int from public.pool_seats z join public.pool_rooms r on r.code = z.code where not z.gone and z.seen_at > now() - interval '25 seconds' and r.phase <> 'over' $$;

/* Everything a player does. p_do: see, shot, say, again, void, leave.
   see: { v } the version already on screen. shot: { n: how many went before, a, p, s, c: the strike, next: whose turn it leaves, over, win, ms: how long the balls roll }. say: { x }. */
create or replace function public.pool_do(p_code text, p_token uuid, p_do text, p_x jsonb default '{}') returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.pool_rooms; s public.pool_seats; changed boolean := false; x jsonb := coalesce(p_x, '{}'); m int;
begin
  select * into s from public.pool_seats where code = p_code and token = p_token and not gone; if not found then return jsonb_build_object('ok', false, 'reason', 'none'); end if;
  if s.seen_at < now() - interval '3 seconds' then update public.pool_seats set seen_at = now() where code = s.code and k = s.k; end if;
  select * into r from public.pool_rooms where code = p_code;
  if p_do = 'see' and not (r.phase = 'play' and r.turn_at < clock_timestamp() - interval '45 seconds') then
    if r.v = public.pool_int(x->'v') then return jsonb_build_object('ok', true, 'same', true, 'v', r.v, 'left', public.pool_view(r, s.k)->'left', 'here', (select bool_and(seen_at > now() - interval '25 seconds') from public.pool_seats where code = r.code)); end if; return public.pool_view(r, s.k); end if;
  select * into r from public.pool_rooms where code = p_code for update;
  if r.phase = 'play' and r.turn_at < clock_timestamp() - interval '45 seconds' then /* out of time: the table goes over, and twice running loses the game */
    update public.pool_seats set misses = misses + 1 where code = r.code and k = r.turn returning misses into m; r.shots := r.shots || '[{"t":"miss"}]'::jsonb; r.turn := 1 - r.turn; r.turn_at := clock_timestamp(); changed := true; if m >= 2 then r.phase := 'over'; r.winner := r.turn; r.why := 'away'; end if;
  elsif p_do = 'shot' and r.phase = 'play' and r.turn = s.k and public.pool_int(x->'n') = jsonb_array_length(r.shots) and jsonb_array_length(r.shots) < 400 and public.pool_int(x->'a'->0) is not null and public.pool_int(x->'a'->1) is not null and public.pool_int(x->'p') between 1 and 100 then
    r.shots := r.shots || jsonb_build_array(jsonb_build_object('a', jsonb_build_array(public.pool_int(x->'a'->0), public.pool_int(x->'a'->1)), 'p', public.pool_int(x->'p'), 's', jsonb_build_array(coalesce(public.pool_int(x->'s'->0), 0), coalesce(public.pool_int(x->'s'->1), 0)),
      'c', case when public.pool_int(x->'c'->0) is not null and public.pool_int(x->'c'->1) is not null then jsonb_build_array(public.pool_int(x->'c'->0), public.pool_int(x->'c'->1)) end));
    r.turn := case when public.pool_int(x->'next') = 1 then 1 else 0 end; r.turn_at := clock_timestamp() + make_interval(secs => least(20000, greatest(0, coalesce(public.pool_int(x->'ms'), 0)))::float8 / 1000); update public.pool_seats set misses = 0 where code = r.code and k = s.k; changed := true;
    if x->'over' = 'true'::jsonb then r.phase := 'over'; r.winner := case when public.pool_int(x->'win') = 1 then 1 else 0 end; r.why := 'play'; end if;
  elsif p_do = 'void' and jsonb_array_length(r.shots) > 0 and r.why is distinct from 'void' and r.why is distinct from 'left' then r.phase := 'over'; r.winner := null; r.why := 'void'; changed := true;
  elsif p_do = 'say' and r.phase <> 'lobby' and public.pool_int(x->'x') between 0 and 7 and coalesce(s.said_at, '-infinity') < now() - interval '2 seconds' then
    r.n := r.n + 1; r.says := r.says || jsonb_build_array(jsonb_build_object('n', r.n, 'k', s.k, 'x', public.pool_int(x->'x'))); while jsonb_array_length(r.says) > 6 loop r.says := r.says - 0; end loop; update public.pool_seats set said_at = now() where code = r.code and k = s.k; changed := true;
  elsif p_do = 'again' and r.phase = 'over' and not r.quick and not exists (select 1 from public.pool_seats where code = r.code and gone) then r := public.pool_begin(r, true); changed := true;
  elsif p_do = 'leave' then
    if r.phase = 'lobby' then delete from public.pool_rooms where code = r.code; return jsonb_build_object('ok', true); end if; update public.pool_seats set gone = true where code = r.code and k = s.k; if r.phase = 'play' then r.phase := 'over'; r.winner := 1 - s.k; r.why := 'left'; end if;
    if not exists (select 1 from public.pool_seats where code = r.code and not gone) then delete from public.pool_rooms where code = r.code; else perform public.pool_save(r); end if; return jsonb_build_object('ok', true);
  end if;
  if changed then perform public.pool_save(r); r.v := r.v + 1; end if; return public.pool_view(r, s.k);
end $$;
/* a whole number from what a phone sent, or null: nothing else is ever stored */
create or replace function public.pool_int(j jsonb) returns int language sql immutable set search_path = public as $$ select case when jsonb_typeof(j) = 'number' and abs((j #>> '{}')::numeric) <= 1000000 and (j #>> '{}')::numeric = trunc((j #>> '{}')::numeric) then (j #>> '{}')::numeric::int end $$;

do $$ declare f record; begin
  for f in select oid::regprocedure p, proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'pool\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.p); if f.proname in ('pool_open', 'pool_join', 'pool_match', 'pool_now', 'pool_do') then execute format('grant execute on function %s to anon, authenticated', f.p); end if; end loop; end $$;
select 'Pool rooms ready.' as status;
