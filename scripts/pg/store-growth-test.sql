\set ON_ERROR_STOP on
-- 0082, after shops-test.sql and shops-open-test.sql, on their data. Run: see scripts/test-store-growth-db.sh
create or replace function pg_temp.ok(b boolean, m text) returns void language plpgsql as $$ begin if b is not true then raise exception 'FAIL %', m; end if; end $$;
create table public.user_notifications (id bigint generated always as identity primary key, user_id uuid, kind text, title text check (length(title) between 1 and 120), body text check (length(body) <= 400), link text, ref text, broadcast_id bigint, created_at timestamptz default now(), read_at timestamptz);
create unique index on public.user_notifications (user_id, ref) where ref is not null;
create function public.notify_user(p_user uuid, p_kind text, p_title text, p_body text default null, p_link text default null, p_ref text default null, p_broadcast bigint default null) returns boolean language plpgsql security definer set search_path = public as $$
begin if p_user is null then return false; end if; insert into public.user_notifications (user_id, kind, title, body, link, ref, broadcast_id) values (p_user, p_kind, left(p_title, 120), left(p_body, 400), p_link, p_ref, p_broadcast) on conflict (user_id, ref) where ref is not null do nothing; return found; end $$;
create table public.pings (path text, body jsonb); create function public.email_ping(p_path text, p_body jsonb) returns void language sql as $$ insert into public.pings values (p_path, p_body) $$;
create table public.email_log (kind text constraint email_log_kind_check check (kind in ('test')));
\i supabase/migrations/0082_store_growth.sql
\i supabase/migrations/0082_store_growth.sql
update creator_stores set status = 'live', admin_hold = false where slug = 'meera'; update creator_partners set status = 'active';
select set_config('test.uid', '', false); select id as sid from creator_stores where slug = 'meera' \gset
delete from creator_store_visits; update creator_stores set sell_all = false where id = :'sid'; insert into creator_store_goods (store_id, ref) values (:'sid', 'w:1') on conflict do nothing; delete from creator_store_goods where store_id = :'sid' and ref = 'w:2';
select shop_visit('meera'), shop_count('meera', 'visit', 'whatsapp'), shop_count('meera', 'visit', 'whatsapp'), shop_count('meera', 'visit', 'evil<script>'), shop_count('meera', 'view', 'w/lemon-soap'), shop_count('meera', 'cart', 'w/lemon-soap'), shop_count('meera', 'view', 'w/serum'), shop_count('meera', 'view', 'w/nothing'), shop_count('meera', 'share', 'link'), shop_count('nobody', 'visit', 'qr'), shop_count('meera', null, null);
select pg_temp.ok((select sum(views) from creator_store_visits) = 1, 'a visit counts'); select pg_temp.ok((select string_agg(kind || key || n, ',' order by kind) from creator_store_counts) = 'cartw:11,vieww:11,visitwhatsapp2', 'only known sources and goods in the store');
select set_config('test.uid', (select user_id::text from creator_partners where id = (select creator_id from creator_stores where slug = 'meera')), false);
select shop_visit('meera'), shop_count('meera', 'visit', 'qr'); select pg_temp.ok((select sum(views) from creator_store_visits) = 1 and not exists (select 1 from creator_store_counts where key = 'qr'), 'the owner is not a visitor');
select pg_temp.ok(not (my_shop_traffic(30)->>'shared_ever')::boolean, 'not shared yet'); select pg_temp.ok(my_shop_shared('fax')->>'ok' = 'false', 'unknown way'); select pg_temp.ok(my_shop_shared('whatsapp')->>'ok' = 'true', 'shared');
select pg_temp.ok((t->>'shared_today')::boolean and (t->>'share_days')::int = 1 and (t->>'views')::int = 1 and (t->>'carts')::int = 1 and t->'products'->0->>'name' = 'Lemon Soap' and t->'sources'->0->>'key' = 'whatsapp', 'the owner reads it back') from (select my_shop_traffic(30) t) x;
-- a sale: cash on delivery is told at once, with the final rate; twice changes nothing; an unpaid online order waits for the money; the owner's own order says nothing
insert into orders (id, payment_method, payment_status) values ('dddddddd-0000-0000-0000-000000000001', 'cod', 'pending'), ('dddddddd-0000-0000-0000-000000000002', 'razorpay', 'pending'), ('dddddddd-0000-0000-0000-000000000003', 'cod', 'pending');
select shop_sale('dddddddd-0000-0000-0000-000000000001', 'G1', :'sid', null, '{"gross_item_sales":280,"eligible_sales":280}', '[{"order_item_index":0,"product_id":"1","product_name":"Lemon Soap","quantity":2,"unit_price":140,"line_amount":280,"eligible_amount":280}]', 39.286, false);
select pg_temp.ok((select count(*) from user_notifications) = 1 and (select body from user_notifications) = 'Lemon Soap × 2. You earn about ₹110.00 once the return window closes.', 'told once, right amount: ' || (select string_agg(body, '|') from user_notifications)); select pg_temp.ok((select count(*) from pings where path = '/api/email/store') = 1, 'one email asked for');
select shop_sale('dddddddd-0000-0000-0000-000000000001', 'G1', :'sid', null, '{"gross_item_sales":280,"eligible_sales":280}', '[]', 39.286, false); select pg_temp.ok((select count(*) from user_notifications) = 1, 'a repeat says nothing');
select shop_sale('dddddddd-0000-0000-0000-000000000002', 'G2', :'sid', null, '{"gross_item_sales":140,"eligible_sales":140}', '[]', 20, false); select pg_temp.ok((select count(*) from user_notifications) = 1, 'unpaid: silence');
update orders set payment_status = 'paid' where id = 'dddddddd-0000-0000-0000-000000000002'; update orders set payment_status = 'paid' where id = 'dddddddd-0000-0000-0000-000000000002'; select pg_temp.ok((select count(*) from user_notifications) = 2, 'paid: told');
select shop_sale('dddddddd-0000-0000-0000-000000000003', 'G3', :'sid', current_setting('test.uid')::uuid, '{"gross_item_sales":140,"eligible_sales":140}', '[]', 20, false); select pg_temp.ok((select count(*) from user_notifications) = 2, 'own order: silence');
-- a broken notifier never stops a sale
drop function public.notify_user(uuid, text, text, text, text, text, bigint); insert into orders (id, payment_method) values ('dddddddd-0000-0000-0000-000000000004', 'cod');
select pg_temp.ok((shop_sale('dddddddd-0000-0000-0000-000000000004', 'G4', :'sid', null, '{"gross_item_sales":140,"eligible_sales":140}', '[]', 20, false)->>'ok')::boolean, 'the sale stands'); update orders set payment_status = 'paid' where id = 'dddddddd-0000-0000-0000-000000000004';
-- who may call what
select pg_temp.ok(has_function_privilege('anon', 'shop_count(text,text,text)', 'execute') and not has_function_privilege('anon', 'my_shop_traffic(int)', 'execute') and not has_function_privilege('anon', 'my_shop_shared(text)', 'execute') and not has_function_privilege('authenticated', 'store_tell_owner(uuid)', 'execute') and not has_table_privilege('anon', 'creator_store_counts', 'select') and not has_table_privilege('authenticated', 'creator_store_counts', 'select'), 'grants');
insert into email_log values ('store_sale'); \i supabase/migrations/rollback/0082_store_growth_down.sql
select set_config('test.uid', '', false); select shop_visit('meera'); select pg_temp.ok((select sum(views) from creator_store_visits) = 2, 'rolled back');
select 'ALL PASS 0082';
