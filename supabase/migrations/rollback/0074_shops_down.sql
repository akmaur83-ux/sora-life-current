-- Undo 0074. Stores that were waiting for approval go back to draft; photos, visits and the new goods list are dropped.
update public.creator_stores set status = 'draft' where status = 'review';
do $$ declare r record; begin for r in select p.oid::regprocedure as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname like 'my\_shop%' or p.proname like 'shop\_%' or p.proname like 'admin\_shop\_%' or p.proname = 'admin_shops_waiting') loop execute format('drop function if exists %s cascade', r.f); end loop; end $$;
drop view if exists public.shop_products;
drop table if exists public.creator_store_goods, public.store_catalogue_terms, public.creator_store_media, public.creator_store_visits;
alter table public.creator_stores drop constraint if exists creator_stores_status_check;
alter table public.creator_stores add constraint creator_stores_status_check check (status in ('draft', 'live'));
alter table public.creator_stores drop column if exists design, drop column if exists sell_all, drop column if exists all_add_pct, drop column if exists approved_at;
alter table public.creator_product_requests drop column if exists photos;
alter table public.creator_conversions drop column if exists contact_ok;
