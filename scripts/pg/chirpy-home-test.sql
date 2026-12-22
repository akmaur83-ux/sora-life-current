-- Run after chirpy-nest-test.sql on the same scratch database, with 0073 applied.
\set ON_ERROR_STOP 1
create or replace function public.is_sora_admin() returns boolean language sql stable as $$ select coalesce(current_setting('test.admin', true), '') = '1' $$;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000b2', false);
insert into public.sora_points_ledger (user_id, delta, kind) values ('00000000-0000-0000-0000-0000000000b2', 1000, 'bonus');
create function pg_temp.pts() returns int language plpgsql as $$ begin return (public.my_chirpy()->>'points')::int; end $$;
select pg_temp.ok(pg_temp.pts() = 1060, 'starts at 1060');
select pg_temp.ok(jsonb_array_length(public.my_chirpy()->'things') = 19 and public.my_chirpy()->'home' = '{}', 'nineteen things for the home');
select pg_temp.ok(not exists (select 1 from jsonb_array_elements(public.my_chirpy()->'looks') x where x->>'slot' <> 'look'), 'looks are only looks');
select pg_temp.ok(public.my_chirpy_buy('palace', 'points', 450)->>'reason' = 'price' and pg_temp.pts() = 1060, 'a stale price takes nothing');
select pg_temp.ok(public.my_chirpy_buy('palace', 'seeds')->>'reason' = 'item', 'no seeds price, no seeds sale');
select pg_temp.ok(public.my_chirpy_buy('palace', 'points', 500)->'home' = '{"place": "palace"}' and pg_temp.pts() = 560, 'palace: 500 points, moved in');
select pg_temp.ok(public.my_chirpy_buy('palace', 'points', 500)->>'reason' = 'owned' and pg_temp.pts() = 560, 'once only');
select pg_temp.ok(public.my_chirpy_buy('rug', 'points', 60)->'home' = '{"rug": "rug", "place": "palace"}', 'rug beside it');
select pg_temp.ok(public.my_chirpy_home('place', null)->'home' = '{"rug": "rug"}', 'back to the garden');
select pg_temp.ok(public.my_chirpy_home('place', 'palace')->'home'->>'place' = 'palace', 'and back');
select pg_temp.ok(public.my_chirpy_home('place', 'rug')->>'reason' = 'not_owned', 'a rug is not a place');
select pg_temp.ok(public.my_chirpy_home('look', 'crown')->>'reason' = 'item', 'no such spot');
select pg_temp.ok(public.my_chirpy_wear('palace')->>'reason' = 'not_owned', 'nobody wears a palace');
select pg_temp.ok(public.my_chirpy_buy('platinum', 'points')->>'reason' = 'points' and pg_temp.pts() = 500, 'too few points, nothing taken');
select pg_temp.ok((public.my_chirpy_buy('bowtie', 'points', 20)->>'look') = 'bowtie' and pg_temp.pts() = 480, 'a simple dress with points');
select pg_temp.ok((public.my_points_ledger()->'totals'->>'chirpy')::int = 880, 'the wallet shows it all');
-- a non-member
select set_config('test.uid', '00000000-0000-0000-0000-0000000000a1', false);
select pg_temp.ok(public.my_chirpy_buy('rug', 'points', 60)->>'reason' = 'inactive', 'points need a membership');
update public.chirpy_nests set seeds = 500 where user_id = '00000000-0000-0000-0000-0000000000a1';
select pg_temp.ok((public.my_chirpy_buy('rug', 'seeds', 150)->>'seeds')::int = 350, 'the same rug with seeds');
-- prices belong to the owner
do $$ begin perform public.chirpy_item_set('rug', null, 10, true); raise exception 'FAILED: anyone can price'; exception when others then if sqlerrm like 'FAILED%' then raise; end if; end $$;
do $$ begin perform public.chirpy_items_admin(); raise exception 'FAILED: anyone can list'; exception when others then if sqlerrm like 'FAILED%' then raise; end if; end $$;
select set_config('test.admin', '1', false);
select pg_temp.ok(public.chirpy_item_set('platinum', null, 700, true) = '{"ok": true}', 'price set');
select pg_temp.ok(public.chirpy_item_set('platinum', null, null, true)->>'reason' = 'price' and public.chirpy_item_set('platinum', 0, 5, true)->>'reason' = 'range' and public.chirpy_item_set('zz', 1, null, true)->>'reason' = 'item', 'bad prices refused');
select pg_temp.ok(public.chirpy_item_set('rug', null, 90, false) = '{"ok": true}', 'taken off sale');
select pg_temp.ok((select (x->>'owned')::int = 2 and (x->>'spent')::int = 60 from jsonb_array_elements(public.chirpy_items_admin()->'items') x where x->>'id' = 'rug'), 'who has it, what it brought');
select pg_temp.ok(public.my_chirpy()->'home'->>'rug' = 'rug' and exists (select 1 from jsonb_array_elements(public.my_chirpy()->'things') x where x->>'id' = 'rug' and x->>'on_sale' = 'false'), 'owners keep it');
select pg_temp.ok(exists (select 1 from jsonb_array_elements(public.my_chirpy()->'looks') x where x->>'id' = 'platinum' and (x->>'points')::int = 700), 'the shop shows the new price');
set role anon;
select pg_temp.ok(jsonb_array_length(public.chirpy_shop()) > 25 and not exists (select 1 from jsonb_array_elements(public.chirpy_shop()) x where x->>'id' = 'rug'), 'visitors see what is on sale');
do $$ begin perform public.my_chirpy_home('place', null); raise exception 'FAILED: anon may call'; exception when insufficient_privilege then null; end $$;
reset role;
select 'CHIRPY HOME OK';
