-- Run by scripts/test-chirpy-nest.mjs on a scratch database. chirpy_today() is replaced so days can be walked through.
\set ON_ERROR_STOP 1
create or replace function public.chirpy_today() returns date language sql stable as $$ select current_setting('test.day')::date $$;
create or replace function pg_temp.ok(p boolean, m text) returns void language plpgsql as $$ begin if p is distinct from true then raise exception 'FAILED: %', m; end if; end $$;
create or replace function pg_temp.fullday(p date) returns jsonb language plpgsql as $$
declare m text; r jsonb; begin perform set_config('test.day', p::text, false); foreach m in array public.chirpy_missions(p) loop r := public.my_chirpy_do(m); end loop; return r; end $$;
insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b2');
insert into public.membership_members (user_id, status, expires_at) values ('00000000-0000-0000-0000-0000000000b2', 'active', now() + interval '30 days');
insert into public.sora_points_ledger (user_id, delta, kind) values ('00000000-0000-0000-0000-0000000000b2', 350, 'join');
select set_config('test.day', '2026-12-21', false);
select pg_temp.ok(public.my_chirpy()->>'reason' = 'signed_out', 'signed out');
select set_config('test.uid', '00000000-0000-0000-0000-0000000000a1', false);
select pg_temp.ok(public.my_chirpy()->'missions' = '["feed","look3","riddle"]', 'monday list');
select pg_temp.ok((public.my_chirpy_do('feed')->>'paid')::int = 5, 'feed pays 5');
select pg_temp.ok((public.my_chirpy_do('feed')->>'paid')::int = 0, 'not twice');
select pg_temp.ok(public.my_chirpy_do('wish')->>'reason' = 'not_today', 'not on today''s list');
select pg_temp.ok((pg_temp.fullday('2026-12-21')->>'seeds')::int = 30, 'a full day is 30');
select pg_temp.ok(public.my_chirpy_buy('party')->>'reason' = 'seeds', 'too few seeds');
select pg_temp.ok(public.my_chirpy_buy('bowtie')->>'look' = 'bowtie', 'day one buys the bow tie and wears it');
select pg_temp.ok((public.my_chirpy()->>'seeds')::int = 0, 'seeds spent');
select pg_temp.ok(public.my_chirpy_buy('bowtie')->>'reason' = 'owned', 'not twice');
select pg_temp.ok(public.my_chirpy_buy('crown')->>'reason' = 'inactive', 'points pieces need a membership');
select pg_temp.ok(public.my_chirpy_wear('golden')->>'reason' = 'not_owned', 'cannot wear what is not owned');
select pg_temp.fullday('2026-12-22');
select pg_temp.ok((pg_temp.fullday('2026-12-24')->>'streak')::int = 3, 'one missed day forgiven');
select pg_temp.ok((pg_temp.fullday('2026-12-26')->>'streak')::int = 1, 'a second miss in the week starts again');
select set_config('test.day', '2026-12-30', false);
select pg_temp.ok((public.my_chirpy()->>'streak')::int = 0 and (public.my_chirpy()->>'best')::int = 3, 'lapsed streak reads 0, best kept');
-- a week, as a non-member: seeds only
do $$ declare i int; r jsonb; begin for i in 0..6 loop r := pg_temp.fullday(date '2027-02-01' + i); end loop;
  perform pg_temp.ok((r->>'week')::boolean and (r->>'paid')::int = 65 and (r->>'points_paid')::int = 0, 'week bonus, seeds only'); end $$;
select pg_temp.ok(not exists (select 1 from public.sora_points_ledger where user_id = '00000000-0000-0000-0000-0000000000a1'), 'no points for a non-member');
select pg_temp.ok(public.my_chirpy_buy('santa')->>'reason' = 'item', 'santa not sold in February');
-- a member: +10 points for the week, and points pieces
select set_config('test.uid', '00000000-0000-0000-0000-0000000000b2', false);
do $$ declare i int; r jsonb; begin for i in 0..6 loop r := pg_temp.fullday(date '2027-02-01' + i); end loop;
  perform pg_temp.ok((r->>'points_paid')::int = 10 and (r->>'points')::int = 360, 'member week pays 10'); end $$;
select pg_temp.ok(public.my_chirpy_buy('golden')->>'reason' = 'points', 'not enough points');
select pg_temp.ok((public.my_chirpy_buy('crown')->>'points')::int = 60, 'crown costs 300 points');
select pg_temp.ok((public.my_points_ledger()->'totals'->>'chirpy')::int = 300 and (public.my_points_ledger()->'totals'->>'adjusted')::int = 0, 'wallet totals');
select pg_temp.ok(public.my_chirpy_wear(null)->>'look' is null, 'take it off');
set role authenticated;
do $$ begin perform 1 from public.chirpy_nests; raise exception 'FAILED: table readable'; exception when insufficient_privilege then null; end $$;
reset role; set role anon;
do $$ begin perform public.my_chirpy(); raise exception 'FAILED: anon may call'; exception when insufficient_privilege then null; end $$;
reset role;
select 'CHIRPY NEST OK';
