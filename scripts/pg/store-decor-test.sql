-- Behaviour of 0071 on the stand-in schema. Each check raises if it fails; the script ends by printing ALL PASS.
\set ON_ERROR_STOP on
-- Owner A: a Platinum member with 4,000 points and a live store with 3 products. Owner B: not a member.
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
insert into public.creator_partners values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Asha', 'asha', 'active'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Bina', 'bina', 'active');
insert into public.membership_members (user_id, status, expires_at) values ('00000000-0000-0000-0000-00000000000a', 'active', now() + interval '60 days');
insert into public.sora_points_ledger (user_id, delta, kind, note) values ('00000000-0000-0000-0000-00000000000a', 4000, 'join', 'Platinum');
insert into public.products (id, name, sale_price, original_price) select g, 'P' || g, 100 * g, 130 * g from generate_series(1, 20) g;
insert into public.creator_stores (id, creator_id, slug, title, status, published_at) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'asha', 'Asha’s picks', 'live', now()),
  ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 'bina', 'Bina’s picks', 'live', now());
insert into public.creator_store_items (store_id, product_id, position) select '20000000-0000-0000-0000-00000000000a', g, g from generate_series(1, 3) g;
insert into public.creator_store_items (store_id, product_id, position) values ('20000000-0000-0000-0000-00000000000b', 9, 1);

create function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FAIL: %', msg; end if; raise notice 'PASS: %', msg; end $$;

-- Existing stores keep working and default to Studio with nothing on show.
select pg_temp.ok((public.store_public('asha')->'store'->>'level') = 'studio', 'existing store is Studio');
select pg_temp.ok((public.store_public('asha')->'store'->'decor') = '{}'::jsonb, 'existing store has no decor');
select pg_temp.ok(jsonb_array_length(public.store_public('asha')->'items') = 3, 'existing store still lists its 3 products');
select pg_temp.ok(public.store_decor_rare_now() is not null, 'a rare piece is on offer this week');
select pg_temp.ok((select count(*) from jsonb_array_elements(public.store_decor_catalog()) x where (x->>'rare')::boolean) = 1, 'catalogue shows only this week''s rare piece');

-- Signed out / not a creator.
select set_config('test.uid', '', false);
select pg_temp.ok((public.my_store_buy('sign_brass')->>'reason') = 'not_a_creator', 'signed out cannot buy');

-- Owner B: no membership, so no points to spend.
select set_config('test.uid', '00000000-0000-0000-0000-00000000000b', false);
select pg_temp.ok((public.my_store_decor()->>'member_active')::boolean = false, 'non-member sees member_active false');
select pg_temp.ok((public.my_store_buy('sign_brass')->>'reason') = 'inactive', 'non-member cannot spend');

-- Owner A.
select set_config('test.uid', '00000000-0000-0000-0000-00000000000a', false);
select pg_temp.ok((public.my_store_decor()->>'points')::int = 4000, 'owner sees 4,000 points');
select pg_temp.ok((public.my_store_buy('sign_gilded')->>'reason') = 'level', 'golden signboard needs Boutique');
select pg_temp.ok((public.my_store_buy('level_maison')->>'reason') = 'order', 'levels go in order');
select pg_temp.ok((public.my_store_buy('nope')->>'reason') = 'item', 'unknown item refused');
select pg_temp.ok((public.my_store_buy('rare_' || 'x')->>'reason') = 'item', 'unknown rare refused');
select pg_temp.ok((public.my_store_buy((select id from public.store_decor_items where rare and id <> public.store_decor_rare_now() limit 1))->>'reason') = 'not_this_week', 'other weeks'' rare piece refused');
select pg_temp.ok((select (public.my_store_buy('level_boutique'))->>'level') = 'boutique', 'buys Boutique');
select pg_temp.ok(public.sora_points_balance('00000000-0000-0000-0000-00000000000a') = 3600, 'Boutique cost 400');
select pg_temp.ok((public.my_store_buy('level_boutique')->>'reason') = 'owned', 'cannot buy Boutique twice');
select pg_temp.ok((public.my_store_buy('level_maison')->>'reason') = 'needs_items', 'Maison needs 8 products');
select pg_temp.ok((public.my_store_buy('sign_gilded')->'decor'->>'sign') = 'sign_gilded', 'golden signboard bought and on show');
select pg_temp.ok((public.my_store_buy('sign_gilded')->>'reason') = 'owned', 'cannot buy the same piece twice');
select pg_temp.ok((select count(*) from public.sora_points_ledger where kind = 'decor') = 2, 'one ledger line per purchase');
select pg_temp.ok((select note from public.sora_points_ledger where kind = 'decor' order by id desc limit 1) = 'SORA Store: Golden signboard', 'ledger note names the piece');

-- A live order hold counts: points held for checkout can't be spent on the store.
insert into public.sora_points_holds values (gen_random_uuid(), '00000000-0000-0000-0000-00000000000a', 2700, 'held', now() + interval '30 minutes');
select pg_temp.ok((public.my_store_buy('light_chandelier')->>'reason') = 'balance', 'points held by an order are not spendable');
delete from public.sora_points_holds;
select pg_temp.ok((public.my_store_buy('light_chandelier')->'decor'->>'light') = 'light_chandelier', 'chandelier bought after the hold ends');

-- Dressing: only owned pieces, right slot, window only with the Front window and the store's own products.
select pg_temp.ok((public.my_store_dress('{"drape":"drape_velvet"}', null)->>'reason') = 'not_owned', 'cannot show a piece you don''t own');
select pg_temp.ok((public.my_store_dress('{"sign":"light_chandelier"}', null)->>'reason') = 'not_owned', 'a piece only goes in its own slot');
select pg_temp.ok((public.my_store_dress('{"level":"level_boutique"}', null)->>'reason') = 'decor', 'level is not a dress slot');
select pg_temp.ok((public.my_store_dress('{}', array[1,2]::bigint[])->>'reason') = 'not_owned', 'window needs the Front window');
select pg_temp.ok((public.my_store_buy('window_display')->>'ok')::boolean, 'buys the Front window');
select pg_temp.ok((public.my_store_dress('{"sign":"sign_gilded"}', array[9]::bigint[])->>'reason') = 'window', 'window takes only the store''s own products');
select pg_temp.ok((public.my_store_dress('{"sign":"sign_gilded","light":null}', array[3,1,1]::bigint[])->'window') = '[3,1]'::jsonb, 'window saved in order, duplicates dropped; light taken off');
select pg_temp.ok((public.store_public('asha')->'store'->'window') = '[3,1]'::jsonb, 'visitors see the window');
select pg_temp.ok((public.store_public('asha')->'store'->'decor') = '{"sign":"sign_gilded"}'::jsonb, 'visitors see only what is on show');
-- A product leaving the store leaves the window too.
delete from public.creator_store_items where store_id = '20000000-0000-0000-0000-00000000000a' and product_id = 3;
select pg_temp.ok((public.store_public('asha')->'store'->'window') = '[1]'::jsonb, 'removed product drops out of the window');
-- Decor written straight into the table but not owned never shows.
update public.creator_stores set decor = decor || '{"drape":"drape_velvet"}' where slug = 'asha';
select pg_temp.ok(not ((public.store_public('asha')->'store'->'decor') ? 'drape'), 'unowned decor never shows');

-- Not enough points.
update public.creator_stores set level = 'maison' where slug = 'asha';
select set_config('test.uid', '00000000-0000-0000-0000-00000000000a', false);
select pg_temp.ok((public.my_store_buy('entrance_carpet')->>'ok')::boolean, 'carpet bought at Maison');
select pg_temp.ok(public.sora_points_balance('00000000-0000-0000-0000-00000000000a') = 4000 - 400 - 700 - 900 - 600 - 800, 'balance is exactly the sum of purchases');
select pg_temp.ok((public.my_store_buy('sign_marble')->>'reason') = 'balance', 'refused when points are short');
select pg_temp.ok(public.sora_points_balance('00000000-0000-0000-0000-00000000000a') = 600, 'a refusal takes nothing');

-- Membership ended: no spending.
update public.membership_members set expires_at = now() - interval '1 day';
select pg_temp.ok((public.my_store_buy('awning_navy')->>'reason') = 'inactive', 'ended membership cannot spend');
-- Held store: no spending, and hidden from visitors as before.
update public.membership_members set expires_at = now() + interval '1 day';
update public.creator_stores set admin_hold = true where slug = 'asha';
select pg_temp.ok((public.my_store_buy('awning_navy')->>'reason') = 'held', 'held store cannot spend');
select pg_temp.ok((public.store_public('asha')->>'ok')::boolean = false, 'held store still hidden');
update public.creator_stores set admin_hold = false where slug = 'asha';

-- Wallet totals.
select pg_temp.ok((public.my_points_ledger()->'totals'->>'store')::int = 3400, 'wallet totals points spent on the store');
select pg_temp.ok((public.my_points_ledger()->'totals'->>'adjusted')::int = 0, 'store spending is not counted as adjusted');

-- Privileges: browsers can't touch the new tables; anon can't call owner functions.
select pg_temp.ok(not has_table_privilege('anon', 'public.store_decor_items', 'select'), 'anon cannot read items table');
select pg_temp.ok(not has_table_privilege('authenticated', 'public.creator_store_decor_owned', 'insert'), 'users cannot write owned table');
select pg_temp.ok(not has_function_privilege('anon', 'public.my_store_buy(text)', 'execute'), 'anon cannot buy');
select pg_temp.ok(has_function_privilege('anon', 'public.store_public(text)', 'execute'), 'anon can view a store');
\echo ALL PASS
