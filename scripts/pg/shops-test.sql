\set ON_ERROR_STOP on
create or replace function pg_temp.ok(b boolean, m text) returns void language plpgsql as $$ begin if b is not true then raise exception 'FAIL %', m; end if; end $$;
insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b1');
insert into products (id, biosash_id, name, slug, brand, category, sale_price, original_price, discount_percent, image_url) values (1, 'bs1', 'Lemon Soap', 'lemon-soap', 'Biosash', 'bath', 100, 150, 33, '/a.webp'), (2, null, 'Serum', 'serum', 'Biosash', 'skin', null, 500, 0, '/b.webp'), (3, null, 'Off', 'off', 'X', 'skin', 10, 20, 0, null);
insert into product_store_terms (product_id, margin_pct, enabled) values (3, 15, false);
insert into catalogue_categories (id, store, name) values ('11111111-1111-1111-1111-111111111111', 'fashion', 'Shawls');
insert into catalogue_products (id, store, name, slug, brand, images, category_id, mrp, sale_price, stock) values
 ('aaaaaaaa-0000-0000-0000-000000000001', 'fashion', 'Paisley Shawl', 'paisley-shawl', 'Weavers Villa', '{/s.webp}', '11111111-1111-1111-1111-111111111111', 1699, 999, 0), ('aaaaaaaa-0000-0000-0000-000000000002', 'homeliving', 'Bedsheet', 'bedsheet', 'H', '{}', null, 800, null, 4), ('aaaaaaaa-0000-0000-0000-000000000003', 'grocery', 'Rice', 'rice', 'H', '{}', null, 80, 70, 4);
insert into catalogue_variants (product_id, stock) values ('aaaaaaaa-0000-0000-0000-000000000001', 3);
select pg_temp.ok((select count(*) from shop_products) = 5, 'grocery is out, both others in');
select pg_temp.ok((select in_stock from shop_products where slug = 'paisley-shawl'), 'variant stock counts');
-- signed out
select pg_temp.ok(my_shop()->>'reason' = 'signed_out', 'signed out');
set test.uid = '00000000-0000-0000-0000-0000000000a1';
select pg_temp.ok(my_shop()->'store' = 'null'::jsonb, 'no store yet');
select pg_temp.ok(my_shop_open('Meera', 'admin', 'Meera Edit', true)->>'reason' = 'reserved', 'reserved'); select pg_temp.ok(my_shop_open('Meera', 'meera', 'Meera Edit', false)->>'reason' = 'terms', 'terms');
select pg_temp.ok((my_shop_open('Meera', 'meera', 'Meera Edit', true)->>'ok')::boolean, 'open'); select pg_temp.ok(my_shop_open('Meera', 'meera2', 'Again', true)->>'reason' = 'have_store', 'one each');
select pg_temp.ok(my_shop_status(true)->>'reason' = 'empty', 'empty');
select pg_temp.ok((my_shop_goods_add(array['w:1', 'w:2', 'w:3', 'f:aaaaaaaa-0000-0000-0000-000000000001', 'h:aaaaaaaa-0000-0000-0000-000000000002'])->>'added')::int = 4, 'adds four, not the one stores may not sell');
select pg_temp.ok(my_shop_good_save('w:1', 51, null, false, null)->>'reason' = 'over_mrp', 'never above MRP'); select pg_temp.ok(my_shop_good_save('w:2', 1, null, false, null)->>'reason' = 'over_mrp', 'at MRP there is no room'); select pg_temp.ok(my_shop_good_save('w:1', -5, null, false, null)->>'reason' = 'over_mrp', 'never below SORA');
select pg_temp.ok((my_shop_good_save('w:1', 40, 'Love it', true, 'Mornings')->>'ok')::boolean, 'price up 40'); select my_shop_good_save('f:aaaaaaaa-0000-0000-0000-000000000001', 200, null, false, null);
select pg_temp.ok((my_shop_save('{"design":{"palette":"wine"},"tagline":"Hi","sell_all":false}')->>'ok')::boolean, 'save');
select pg_temp.ok(my_shop_status(true)->>'status' = 'review', 'first time waits for admin'); select pg_temp.ok(shop_home('meera')->>'reason' = 'missing', 'not public before approval');
do $$ begin perform admin_shop_decide((select id from creator_stores where slug = 'meera'), true); raise exception 'FAIL admin gate'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end $$;
set test.admin = 'on'; select pg_temp.ok(jsonb_array_length(admin_shops_waiting()->'stores') = 1, 'waiting'); select pg_temp.ok((admin_shop_decide((select id from creator_stores where slug = 'meera'), true)->>'ok')::boolean, 'approve'); set test.admin = 'off';
select pg_temp.ok((shop_home('meera')->>'total')::int = 4 and shop_home('meera')->'picks'->0->>'name' = 'Lemon Soap' and (shop_home('meera')->'picks'->0->>'price')::int = 140, 'home');
select pg_temp.ok((shop_browse('meera', 'shawl')->'items'->0->>'price')::int = 1199, 'search and price'); select pg_temp.ok((shop_browse('meera', null, null, 'Mornings')->>'total')::int = 1, 'shelf'); select pg_temp.ok((shop_browse('meera', null, null, null, null, 'low')->'items'->0->>'name') = 'Lemon Soap', 'sort');
select pg_temp.ok(shop_item('meera', 'w', 'off')->>'reason' = 'product', 'switched off product'); select pg_temp.ok((shop_item('meera', 'f', 'paisley-shawl')->'item'->>'add')::int = 200, 'item');
-- everything
select my_shop_save('{"sell_all":true,"all_add_pct":10}'); insert into products (id, name, slug, sale_price, original_price, category) values (4, 'New Thing', 'new-thing', 200, 210, 'bath');
select pg_temp.ok((shop_item('meera', 'w', 'new-thing')->'item'->>'price')::int = 210, 'sell all: 10% more, stopped at the MRP'); select pg_temp.ok((shop_item('meera', 'w', 'lemon-soap')->'item'->>'price')::int = 140, 'own price wins');
select pg_temp.ok((select count(*) from jsonb_array_elements(shop_terms('meera', array['w:1', 'w:4', 'w:3', 'w:99'])->'items')) = 2, 'terms');
select shop_visit('meera'); select shop_visit('meera'); select shop_visit('nope'); select pg_temp.ok((select sum(views) from creator_store_visits) = 2, 'visits');
-- a sale: 140 with base 100, margin 15 → 55 of 140
insert into orders (id, customer) values ('cccccccc-0000-0000-0000-000000000001', '{"firstName":"Asha","lastName":"Rao","phone":"99","email":"a@x.in","city":"Pune","state":"MH","address":"Secret lane"}'), ('cccccccc-0000-0000-0000-000000000002', '{"firstName":"Ravi","lastName":"K","phone":"88","email":"r@x.in","city":"Delhi","state":"DL","address":"Secret lane"}');
select shop_sale('cccccccc-0000-0000-0000-000000000001', 'S1', (select id from creator_stores where slug = 'meera'), null, '{"gross_item_sales":140,"eligible_sales":140}', '[{"order_item_index":0,"product_id":"1","product_name":"Lemon Soap","quantity":1,"unit_price":140,"line_amount":140,"eligible_amount":140}]', 39.286, false);
select shop_sale('cccccccc-0000-0000-0000-000000000002', 'S2', (select id from creator_stores where slug = 'meera'), null, '{"gross_item_sales":140,"eligible_sales":140}', '[]', 39.286, true);
update creator_conversions set status = 'eligible' where order_number = 'S1'; select pg_temp.ok((select amount from creator_commission_ledger) = 55.00, 'wallet gets margin plus what was added');
select pg_temp.ok((select count(*) from jsonb_array_elements(my_shop_orders()->'orders')) = 2, 'orders'); select pg_temp.ok(my_shop_orders()::text not like '%Secret lane%' and my_shop_customers()::text not like '%Secret lane%', 'never the address');
select pg_temp.ok((select bool_and((o->>'phone' is null) = (o->>'no' = 'S1') and (o->>'name' = case o->>'no' when 'S1' then 'Asha' else 'Ravi K' end)) from jsonb_array_elements(my_shop_orders()->'orders') o), 'contact only with consent');
select pg_temp.ok((my_shop_numbers()->>'orders')::int = 2 and (my_shop_numbers()->>'coming')::numeric = 55.00, 'numbers');
-- photos and requests
select pg_temp.ok(my_shop_photo('00000000-0000-0000-0000-0000000000b1/abcdefgh12.webp')->>'reason' = 'photo', 'own folder only'); select pg_temp.ok((my_shop_photo('00000000-0000-0000-0000-0000000000a1/abcdefgh12.webp')->>'ok')::boolean, 'photo');
select pg_temp.ok(shop_home('meera')->'store'->'media' = '{}'::jsonb, 'hidden until approved'); set test.admin = 'on'; select admin_shop_photo((select id from creator_store_media), true); select pg_temp.ok(shop_home('meera')->'store'->'media' <> '{}'::jsonb, 'shown once approved');
select admin_shop_margins('f', 20, null); select pg_temp.ok((select margin from shop_products where kind = 'f') = 20, 'margins'); set test.admin = 'off';
select pg_temp.ok(my_shop_request('{"name":"Soap dish","price":100,"mrp":120}', '{}')->>'reason' = 'photo', 'a photo is needed'); select pg_temp.ok((my_shop_request('{"name":"Soap dish","price":100,"mrp":120}', array['00000000-0000-0000-0000-0000000000a1/abcdefgh13.webp'])->>'ok')::boolean, 'request');
-- another person sees none of it
set test.uid = '00000000-0000-0000-0000-0000000000b1'; select pg_temp.ok(my_shop_orders()->>'reason' = 'no_store' and my_shop_customers()->>'reason' = 'no_store', 'only the owner');
select pg_temp.ok(jsonb_array_length(shop_directory()) = 1 and my_shop_pick('shawl')->>'reason' = 'no_store', 'directory');
set role anon; do $$ begin perform * from creator_store_goods; raise exception 'FAIL anon table'; exception when insufficient_privilege then null; end $$; do $$ begin perform * from shop_products; raise exception 'FAIL anon view'; exception when insufficient_privilege then null; end $$; do $$ begin perform shop_goods(null); raise exception 'FAIL anon goods'; exception when insufficient_privilege then null; end $$; do $$ begin perform shop_terms('meera', '{}'); raise exception 'FAIL anon terms'; exception when insufficient_privilege then null; end $$; select 1 from shop_home('meera'); reset role;
select 'ALL PASS';
