\set ON_ERROR_STOP on
-- 0076: opening needs a product and an account in good standing, nothing else. Runs after shops-test.sql, on its data.
create or replace function pg_temp.ok(b boolean, m text) returns void language plpgsql as $$ begin if b is not true then raise exception 'FAIL %', m; end if; end $$;
update creator_stores set status = 'draft', approved_at = null, admin_hold = false; update creator_partners set status = 'pending' where id = (select creator_id from creator_stores where slug = 'meera');
select set_config('test.uid', (select user_id::text from creator_partners where id = (select creator_id from creator_stores where slug = 'meera')), false);
select pg_temp.ok(my_shop_status(true)->>'status' = 'live', 'live at once'); select pg_temp.ok((shop_home('meera')->>'ok')::boolean, 'open to everyone');
select pg_temp.ok(my_shop_status(false)->>'status' = 'draft', 'closed by the owner'); select pg_temp.ok(shop_home('meera')->>'reason' = 'missing', 'closed');
update creator_stores set admin_hold = true where slug = 'meera'; select pg_temp.ok(my_shop_status(true)->>'reason' = 'held', 'a hold stands'); update creator_stores set admin_hold = false;
update creator_partners set status = 'suspended' where id = (select creator_id from creator_stores where slug = 'meera'); select pg_temp.ok(my_shop_status(true)->>'reason' = 'not_active', 'a suspended creator stays out');
-- 0077: a new store needs an active Platinum membership; one that has been open doesn't.
drop table if exists membership_members cascade; create table membership_members (user_id uuid primary key, tier text, status text, expires_at timestamptz); update creator_partners set status = 'active';
\i supabase/migrations/0077_platinum_only.sql
select pg_temp.ok(my_shop_status(true)->>'status' = 'live', 'been open before: reopens'); update creator_stores set status = 'draft', approved_at = null where slug = 'meera'; select pg_temp.ok(my_shop_status(true)->>'reason' = 'platinum', 'first opening needs Platinum');
insert into membership_members values (current_setting('test.uid')::uuid, 'gold', 'active', now() + interval '1 month'); select pg_temp.ok(my_shop_status(true)->>'reason' = 'platinum', 'gold is not enough');
update membership_members set tier = 'platinum', expires_at = now() - interval '1 day'; select pg_temp.ok(my_shop_status(true)->>'reason' = 'platinum', 'expired'); update membership_members set status = 'suspended', expires_at = now() + interval '1 month'; select pg_temp.ok(my_shop_status(true)->>'reason' = 'platinum', 'suspended');
update membership_members set status = 'active'; select pg_temp.ok(my_shop_status(true)->>'status' = 'live', 'Platinum opens');
select set_config('test.uid', '00000000-0000-0000-0000-0000000000b1', false); select pg_temp.ok(my_shop_open('B', 'bee-shop', 'Bee Shop', true)->>'reason' = 'platinum', 'no membership, no store'); insert into membership_members values ('00000000-0000-0000-0000-0000000000b1', 'platinum', 'active', now() + interval '1 month'); select pg_temp.ok(my_shop_open('B', 'bee-shop', 'Bee Shop', true)->>'reason' is distinct from 'platinum', 'a Platinum member may open');
select 'ALL PASS 0076 0077';
