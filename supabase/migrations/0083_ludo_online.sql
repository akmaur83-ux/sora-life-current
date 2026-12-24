-- 0083: Chirpy Ludo online (owner, 2026-12-24: "online multiplayer bhi bnate hain"). Friends play from their own phones with a
-- five-letter room code, or are put at a table with whoever else is looking ("Play now"). For fun only: no account, no stake, no prize, no SORA Points, and nothing here touches an order or a wallet.
-- The database throws every dice and checks every move; a phone only asks. Rooms and names go 12 hours after the last move.
-- At a "Play now" table strangers meet, so the database gives everyone a bird's name: nobody's own name, and nothing rude, is shown.
-- The rules are src/games/ludo.js written again in SQL; scripts/test-ludo-online.mjs plays both against each other.
create table if not exists public.ludo_rooms (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{5}$'), phase text not null default 'lobby' check (phase in ('lobby', 'play', 'over')),
  pieces int not null check (pieces in (2, 4)), opt jsonb not null default '{}', want int check (want in (2, 4)), bots int not null default 0 check (bots between 0 and 3),
  g jsonb, ev jsonb not null default '[]', n int not null default 0, v int not null default 1, turn_at timestamptz not null default now(), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.ludo_seats (
  code text not null references public.ludo_rooms(code) on delete cascade, k int not null check (k between 0 and 3), token uuid not null default gen_random_uuid(), name text not null check (length(name) between 1 and 14),
  gone boolean not null default false, misses int not null default 0, said_at timestamptz, seen_at timestamptz not null default now(), primary key (code, k));
create index if not exists ludo_rooms_updated on public.ludo_rooms (updated_at); create index if not exists ludo_rooms_wait on public.ludo_rooms (want, pieces) where phase = 'lobby' and want is not null;
alter table public.ludo_rooms enable row level security; alter table public.ludo_seats enable row level security;
revoke all on public.ludo_rooms, public.ludo_seats from anon, authenticated;

-- ---------- the rules ----------
create or replace function public.ludo_sq(seat int, p int) returns int language sql immutable set search_path = public as $$ select case when p between 0 and 50 then (seat * 13 + p) % 52 else -1 end $$;
create or replace function public.ludo_safe(sq int) returns boolean language sql immutable set search_path = public as $$ select sq < 0 or sq % 13 in (0, 8) $$;
create or replace function public.ludo_moves(g jsonb, d int) returns int[] language sql immutable set search_path = public as $$
  select coalesce(array_agg((o - 1)::int order by o), '{}') from jsonb_array_elements_text(g->'players'->(g->>'turn')::int->'at') with ordinality t(p, o)
   where case when p::int = -1 then d = 6 or (d = 1 and coalesce((g->'opt'->>'easy')::boolean, false)) else p::int < 56 and p::int + d <= 56 end $$;
create or replace function public.ludo_pass(g jsonb) returns jsonb language plpgsql immutable set search_path = public as $$
declare n int := jsonb_array_length(g->'players'); t int := (g->>'turn')::int;
begin for i in 1..n loop t := (t + 1) % n; exit when (g->'players'->t->>'place')::int = 0; end loop; return g || jsonb_build_object('turn', t, 'dice', null, 'sixes', 0); end $$;
create or replace function public.ludo_rolled(g jsonb, d int) returns jsonb language plpgsql immutable set search_path = public as $$
declare s int := case when d = 6 then (g->>'sixes')::int + 1 else 0 end;
begin if s = 3 or cardinality(public.ludo_moves(g, d)) = 0 then return public.ludo_pass(g); end if; return g || jsonb_build_object('dice', d, 'sixes', s); end $$;
create or replace function public.ludo_moved(g jsonb, i int) returns jsonb language plpgsql immutable set search_path = public as $$
declare t int := (g->>'turn')::int; d int := (g->>'dice')::int; me jsonb := g->'players'->t; p int := (me->'at'->>i)::int; dest int; sq int; took int := 0; won boolean; ps jsonb := g->'players'; o int; left_n int; bots_only boolean; done boolean; plc int;
begin
  if d is null or not (i = any (public.ludo_moves(g, d))) then return null; end if;
  dest := case when p = -1 then 0 else p + d end; ps := jsonb_set(ps, array[t::text, 'at', i::text], to_jsonb(dest)); sq := public.ludo_sq((me->>'seat')::int, dest);
  if not public.ludo_safe(sq) then
    for k in 0..jsonb_array_length(ps) - 1 loop continue when k = t; for j in 0..(g->>'pieces')::int - 1 loop o := (ps->k->'at'->>j)::int;
      if public.ludo_sq((ps->k->>'seat')::int, o) = sq then ps := jsonb_set(ps, array[k::text, 'at', j::text], '-1'); took := took + 1; end if; end loop; end loop;
  end if;
  ps := jsonb_set(ps, array[t::text, 'caught'], to_jsonb(coalesce((me->>'caught')::int, 0) + took));
  won := not exists (select 1 from jsonb_array_elements_text(ps->t->'at') x where x::int <> 56);
  if won then select 1 + count(*) into plc from jsonb_array_elements(ps) q where (q->>'place')::int > 0; ps := jsonb_set(ps, array[t::text, 'place'], to_jsonb(plc)); end if;
  select count(*), coalesce(bool_and((q->>'bot')::boolean), true) into left_n, bots_only from jsonb_array_elements(ps) q where (q->>'place')::int = 0;
  done := left_n <= 1 or (won and bots_only); g := g || jsonb_build_object('players', ps, 'over', done);
  if done then return g || '{"dice":null}'; end if;
  if not won and (d = 6 or took > 0 or dest = 56) then return g || jsonb_build_object('dice', null, 'sixes', case when d = 6 then (g->>'sixes')::int else 0 end); end if;
  return public.ludo_pass(g);
end $$;
/* a sensible move, for a bird or for someone who has stepped away */
create or replace function public.ludo_best(g jsonb) returns int language plpgsql immutable set search_path = public as $$
declare t int := (g->>'turn')::int; d int := (g->>'dice')::int; me jsonb := g->'players'->t; st int := (me->>'seat')::int; best int; top numeric := -1e9; v numeric; i int; p int; dest int; a int; b int; hit numeric; r0 int; r1 int;
begin
  foreach i in array public.ludo_moves(g, d) loop
    p := (me->'at'->>i)::int; dest := case when p = -1 then 0 else p + d end; a := public.ludo_sq(st, p); b := public.ludo_sq(st, dest);
    select coalesce(sum(50 + x.o * 0.5) filter (where x.s >= 0 and x.s = b and not public.ludo_safe(b)), 0), count(*) filter (where x.s >= 0 and not public.ludo_safe(a) and (a - x.s + 52) % 52 between 1 and 6), count(*) filter (where x.s >= 0 and not public.ludo_safe(b) and (b - x.s + 52) % 52 between 1 and 6) into hit, r0, r1
      from (select e::int o, public.ludo_sq((q->>'seat')::int, e::int) s from jsonb_array_elements(g->'players') with ordinality z(q, k), jsonb_array_elements_text(q->'at') e where k - 1 <> t) x;
    v := dest * 0.12 + hit + case when dest = 56 then 60 else 0 end + case when p = -1 then 34 else 0 end + case when p <= 50 and dest > 50 then 24 else 0 end + case when b >= 0 and public.ludo_safe(b) then 12 else 0 end + r0 * (8 + p * 0.3) - r1 * (8 + dest * 0.3);
    if v > top then top := v; best := i; end if;
  end loop; return best;
end $$;

-- ---------- a room ----------
create or replace function public.ludo_dice() returns int language plpgsql volatile set search_path = public as $$ declare b int; begin loop b := get_byte(uuid_send(gen_random_uuid()), 0); exit when b < 252; end loop; return 1 + b % 6; end $$;
create or replace function public.ludo_name(p text) returns text language sql immutable set search_path = public as $$ select coalesce(nullif(left(btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[[:cntrl:]<>]', '', 'g'), '\s+', ' ', 'g')), 14), ''), 'Player') $$;
create or replace function public.ludo_note(r public.ludo_rooms, e jsonb) returns public.ludo_rooms language plpgsql immutable set search_path = public as $$
begin r.n := r.n + 1; r.ev := r.ev || jsonb_build_array(e || jsonb_build_object('n', r.n)); while jsonb_array_length(r.ev) > 40 loop r.ev := r.ev - 0; end loop; return r; end $$;
create or replace function public.ludo_save(r public.ludo_rooms) returns void language sql volatile set search_path = public as $$
  update public.ludo_rooms set phase = r.phase, bots = r.bots, g = r.g, ev = r.ev, n = r.n, v = ludo_rooms.v + 1, turn_at = r.turn_at, updated_at = now() where code = r.code $$;
create or replace function public.ludo_play(r public.ludo_rooms, i int) returns public.ludo_rooms language plpgsql volatile set search_path = public as $$
declare t int := (r.g->>'turn')::int; x jsonb := public.ludo_moved(r.g, i);
begin if x is null then return r; end if; r := public.ludo_note(r, jsonb_build_object('t', 'move', 'k', t, 'i', i)); r.g := x; r.turn_at := now(); if (x->>'over')::boolean then r.phase := 'over'; end if; return r; end $$;
create or replace function public.ludo_throw(r public.ludo_rooms) returns public.ludo_rooms language plpgsql volatile set search_path = public as $$
declare d int := public.ludo_dice(); m int[];
begin r := public.ludo_note(r, jsonb_build_object('t', 'roll', 'k', (r.g->>'turn')::int, 'd', d)); r.g := public.ludo_rolled(r.g, d); r.turn_at := now();
  if r.g->>'dice' is not null then m := public.ludo_moves(r.g, d); if cardinality(m) = 1 then r := public.ludo_play(r, m[1]); end if; end if; return r; end $$;
/* seconds a turn may take: a bird is quick, someone who missed two turns is played for quickly until they are back */
create or replace function public.ludo_wait(r public.ludo_rooms) returns numeric language sql stable set search_path = public as $$
  select case when (r.g->'players'->(r.g->>'turn')::int->>'bot')::boolean then 1.6 when coalesce((select misses from public.ludo_seats where code = r.code and k = (r.g->>'turn')::int), 9) >= 2 then 3 else 30 end $$;
create or replace function public.ludo_view(r public.ludo_rooms, me int) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('ok', true, 'code', r.code, 'phase', r.phase, 'v', r.v, 'k', me, 'pieces', r.pieces, 'opt', r.opt, 'want', r.want, 'g', r.g, 'ev', r.ev, 'n', r.n,
    'starts', case when r.phase = 'lobby' and r.want is not null then greatest(0, ceil(20 - extract(epoch from clock_timestamp() - r.turn_at))) end,
    'left', case when r.phase = 'play' then greatest(0, round(public.ludo_wait(r) - extract(epoch from clock_timestamp() - r.turn_at), 1)) end,
    'host', (select min(k) from public.ludo_seats where code = r.code and not gone), 'seats', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'name', name, 'here', not gone and seen_at > now() - interval '25 seconds') order by k), '[]') from public.ludo_seats where code = r.code and not gone)) $$;

/* seats everyone, adds the birds and begins */
create or replace function public.ludo_begin(r public.ludo_rooms, birds int) returns public.ludo_rooms language plpgsql volatile set search_path = public as $$
declare cnt int; nam text[]; tot int; seats int[];
begin
  select count(*), array_agg(name order by k) into cnt, nam from public.ludo_seats where code = r.code; r.bots := least(4 - cnt, greatest(case when cnt < 2 then 1 else 0 end, coalesce(birds, 0))); tot := cnt + r.bots;
  for i in 0..cnt - 1 loop /* close the gaps from the front, one at a time: two seats may never share a number, even for a moment */
    update public.ludo_seats set k = i where code = r.code and k = (select min(k) from public.ludo_seats where code = r.code and k >= i) and k <> i; end loop;
  update public.ludo_seats set misses = 0 where code = r.code; seats := case tot when 2 then array[3, 1] when 3 then array[3, 0, 1] else array[3, 0, 1, 2] end; nam := nam || (array['Chirpy', 'Mithu', 'Pinky'])[1:r.bots];
  r.g := jsonb_build_object('pieces', r.pieces, 'opt', r.opt, 'turn', get_byte(uuid_send(gen_random_uuid()), 0) % tot, 'dice', null, 'sixes', 0, 'over', false, 'players', (select jsonb_agg(jsonb_build_object('name', nam[x], 'bot', x > cnt, 'seat', seats[x], 'place', 0, 'caught', 0,
    'at', (select jsonb_agg(case when y = 1 and (r.opt->>'out')::boolean then 0 else -1 end order by y) from generate_series(1, r.pieces) y)) order by x) from generate_series(1, tot) x));
  r.phase := 'play'; r.turn_at := clock_timestamp() + interval '1 second'; r.ev := '[]'; return public.ludo_note(r, '{"t":"start"}');
end $$;
/* a waiting table begins when it is full, or after 20 seconds with birds in the empty places; whoever closed the page is not waited for */
create or replace function public.ludo_due(r public.ludo_rooms, me int) returns public.ludo_rooms language plpgsql volatile set search_path = public as $$
declare cnt int;
begin delete from public.ludo_seats where code = r.code and k <> me and seen_at < now() - interval '12 seconds'; select count(*) into cnt from public.ludo_seats where code = r.code;
  if cnt >= r.want or r.turn_at < clock_timestamp() - interval '20 seconds' then r := public.ludo_begin(r, r.want - cnt); end if; return r; end $$;

create or replace function public.ludo_open(p_name text, p_pieces int, p_opt jsonb default '{}') returns jsonb language plpgsql security definer set search_path = public as $$
declare c text; r public.ludo_rooms; tok uuid; abc text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea;
begin
  delete from public.ludo_rooms where updated_at < now() - interval '12 hours';
  if (select count(*) from public.ludo_rooms) >= 3000 then return jsonb_build_object('ok', false, 'reason', 'busy'); end if;
  for a in 1..8 loop b := uuid_send(gen_random_uuid()); c := ''; foreach a in array array[0, 1, 2, 3, 4] loop c := c || substr(abc, 1 + get_byte(b, a) % 32, 1); end loop;
    insert into public.ludo_rooms (code, pieces, opt) values (c, case when p_pieces = 4 then 4 else 2 end, jsonb_build_object('out', coalesce(p_opt->>'out', '') = 'true', 'easy', coalesce(p_opt->>'easy', '') = 'true')) on conflict do nothing returning * into r; exit when r.code is not null; end loop;
  if r.code is null then return jsonb_build_object('ok', false, 'reason', 'busy'); end if;
  insert into public.ludo_seats (code, k, name) values (r.code, 0, public.ludo_name(p_name)) returning token into tok; return public.ludo_view(r, 0) || jsonb_build_object('token', tok);
end $$;
create or replace function public.ludo_join(p_code text, p_name text) returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.ludo_rooms; s int; tok uuid;
begin
  select * into r from public.ludo_rooms where code = upper(btrim(p_code)) and want is null for update; if not found then return jsonb_build_object('ok', false, 'reason', 'none'); end if;
  if r.phase <> 'lobby' then return jsonb_build_object('ok', false, 'reason', 'started'); end if;
  select min(x) into s from generate_series(0, 3) x where not exists (select 1 from public.ludo_seats where code = r.code and k = x); if s is null then return jsonb_build_object('ok', false, 'reason', 'full'); end if;
  insert into public.ludo_seats (code, k, name) values (r.code, s, public.ludo_name(p_name)) returning token into tok; perform public.ludo_save(r); r.v := r.v + 1; return public.ludo_view(r, s) || jsonb_build_object('token', tok);
end $$;
/* Play now: the table that has waited longest with a place free, else a new one. One at a time, so two people looking at once meet. */
create or replace function public.ludo_match(p_want int, p_pieces int default 2) returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.ludo_rooms; c text; s int; tok uuid; w int := case when p_want = 4 then 4 else 2 end; pc int := case when p_pieces = 4 then 4 else 2 end; b bytea; nick text; abc text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  perform pg_advisory_xact_lock(83083); delete from public.ludo_rooms where updated_at < now() - interval '12 hours' or (want is not null and phase = 'lobby' and not exists (select 1 from public.ludo_seats z where z.code = ludo_rooms.code and z.seen_at > now() - interval '12 seconds'));
  select * into r from public.ludo_rooms q where q.want = w and q.pieces = pc and q.phase = 'lobby' and q.turn_at > clock_timestamp() - interval '19 seconds' and (select count(*) from public.ludo_seats z where z.code = q.code and z.seen_at > now() - interval '12 seconds') < w order by q.turn_at limit 1 for update;
  if r.code is null then
    if (select count(*) from public.ludo_rooms) >= 3000 then return jsonb_build_object('ok', false, 'reason', 'busy'); end if;
    for a in 1..8 loop b := uuid_send(gen_random_uuid()); c := ''; foreach a in array array[0, 1, 2, 3, 4] loop c := c || substr(abc, 1 + get_byte(b, a) % 32, 1); end loop;
      insert into public.ludo_rooms (code, pieces, opt, want) values (c, pc, '{"out":true,"easy":false}', w) on conflict do nothing returning * into r; exit when r.code is not null; end loop;
    if r.code is null then return jsonb_build_object('ok', false, 'reason', 'busy'); end if;
  end if;
  delete from public.ludo_seats where code = r.code and seen_at < now() - interval '12 seconds'; select min(x) into s from generate_series(0, 3) x where not exists (select 1 from public.ludo_seats where code = r.code and k = x);
  select x into nick from unnest(array['Koyal', 'Mor', 'Bulbul', 'Maina', 'Tota', 'Baaz', 'Hans', 'Titar', 'Bater', 'Papiha', 'Neelkanth', 'Kabootar', 'Gauraiya', 'Chakor']) x where not exists (select 1 from public.ludo_seats where code = r.code and name like x || ' %') order by md5(x || gen_random_uuid()::text) limit 1;
  nick := nick || ' ' || (10 + get_byte(uuid_send(gen_random_uuid()), 0) % 90); insert into public.ludo_seats (code, k, name) values (r.code, s, nick) returning token into tok;
  r := public.ludo_due(r, s); perform public.ludo_save(r); r.v := r.v + 1; select k into s from public.ludo_seats where token = tok; return public.ludo_view(r, s) || jsonb_build_object('token', tok);
end $$;
/* how many people are at a table or looking for one right now */
create or replace function public.ludo_now() returns int language sql stable security definer set search_path = public as $$ select count(*)::int from public.ludo_seats z join public.ludo_rooms r on r.code = z.code where not z.gone and z.misses < 2 and z.seen_at > now() - interval '25 seconds' and r.phase <> 'over' $$;
/* Everything a player does. p_do: see, start, roll, move, say, again, leave. p_x is the piece, the saying, the number of birds, or for 'see' the version already on screen. */
create or replace function public.ludo_do(p_code text, p_token uuid, p_do text, p_x int default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.ludo_rooms; s public.ludo_seats; mine boolean; changed boolean := false;
begin
  select * into s from public.ludo_seats where code = p_code and token = p_token and not gone; if not found then return jsonb_build_object('ok', false, 'reason', 'none'); end if;
  if s.seen_at < now() - interval '3 seconds' then update public.ludo_seats set seen_at = now() where code = s.code and k = s.k; end if;
  if p_do = 'see' then
    select * into r from public.ludo_rooms where code = p_code;
    if r.phase = 'lobby' and r.want is not null and r.turn_at < clock_timestamp() - interval '20 seconds' then
      select * into r from public.ludo_rooms where code = p_code for update; if r.phase = 'lobby' then r := public.ludo_due(r, s.k); perform public.ludo_save(r); r.v := r.v + 1; select * into s from public.ludo_seats where code = p_code and token = p_token; end if;
    end if;
    if r.phase = 'play' and r.turn_at < clock_timestamp() - make_interval(secs => public.ludo_wait(r)::float8) then
      select * into r from public.ludo_rooms where code = p_code for update;
      if r.phase = 'play' and r.turn_at < clock_timestamp() - make_interval(secs => public.ludo_wait(r)::float8) then
        if not (r.g->'players'->(r.g->>'turn')::int->>'bot')::boolean then update public.ludo_seats set misses = misses + 1 where code = r.code and k = (r.g->>'turn')::int; end if;
        if r.g->>'dice' is null then r := public.ludo_throw(r); else r := public.ludo_play(r, public.ludo_best(r.g)); end if; perform public.ludo_save(r); r.v := r.v + 1;
      end if;
    end if;
    if r.v = p_x and r.phase <> 'lobby' then return jsonb_build_object('ok', true, 'same', true, 'left', public.ludo_view(r, s.k)->'left'); end if; return public.ludo_view(r, s.k);
  end if;
  select * into r from public.ludo_rooms where code = p_code for update; mine := r.phase = 'play' and (r.g->>'turn')::int = s.k;
  if p_do = 'start' and r.phase = 'lobby' and r.want is null and s.k = (select min(k) from public.ludo_seats where code = r.code) then
    r := public.ludo_begin(r, p_x); changed := true; select * into s from public.ludo_seats where code = p_code and token = p_token;
  elsif p_do = 'roll' and mine and r.g->>'dice' is null then r := public.ludo_throw(r); changed := true; update public.ludo_seats set misses = 0 where code = r.code and k = s.k;
  elsif p_do = 'move' and mine and p_x = any (public.ludo_moves(r.g, (r.g->>'dice')::int)) then r := public.ludo_play(r, p_x); changed := true; update public.ludo_seats set misses = 0 where code = r.code and k = s.k;
  elsif p_do = 'say' and r.phase <> 'lobby' and p_x between 0 and 7 and coalesce(s.said_at, '-infinity') < now() - interval '2 seconds' then r := public.ludo_note(r, jsonb_build_object('t', 'say', 'k', s.k, 'x', p_x)); changed := true; update public.ludo_seats set said_at = now() where code = r.code and k = s.k;
  elsif p_do = 'again' and r.phase = 'over' and r.want is null then delete from public.ludo_seats where code = r.code and gone; r.phase := 'lobby'; r.g := null; r.ev := '[]'; changed := true;
  elsif p_do = 'leave' then
    if r.phase = 'lobby' then delete from public.ludo_seats where code = r.code and k = s.k; else update public.ludo_seats set gone = true where code = r.code and k = s.k; if r.phase = 'play' then r.g := jsonb_set(r.g, array['players', s.k::text, 'bot'], 'true'); r := public.ludo_note(r, jsonb_build_object('t', 'left', 'k', s.k)); r.turn_at := clock_timestamp(); end if; end if;
    if not exists (select 1 from public.ludo_seats where code = r.code and not gone) then delete from public.ludo_rooms where code = r.code; else perform public.ludo_save(r); end if; return jsonb_build_object('ok', true, 'left_room', true);
  end if;
  if changed then perform public.ludo_save(r); r.v := r.v + 1; end if; return public.ludo_view(r, s.k);
end $$;

do $$ declare f record; begin
  for f in select oid::regprocedure p, proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'ludo\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.p); if f.proname in ('ludo_open', 'ludo_join', 'ludo_match', 'ludo_now', 'ludo_do') then execute format('grant execute on function %s to anon, authenticated', f.p); end if; end loop; end $$;
select 'Ludo rooms ready.' as status;
