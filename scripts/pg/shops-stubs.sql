-- What 0074 needs beyond store-decor-stubs.sql.
alter table public.products add column slug text, add column brand text, add column image_url text, add column category text, add column stock boolean default true, add column created_at timestamptz default now();
create table public.product_media (id uuid default gen_random_uuid(), product_id bigint, public_url text, is_primary boolean, sort_order int);
create table public.catalogue_categories (id uuid primary key default gen_random_uuid(), store text, name text);
create table public.catalogue_products (id uuid primary key default gen_random_uuid(), store text, name text, slug text, brand text, images text[] default '{}', category_id uuid, mrp numeric, sale_price numeric, stock int default 0, is_active boolean default true, sort_order int default 0, created_at timestamptz default now());
create table public.catalogue_variants (id uuid primary key default gen_random_uuid(), product_id uuid, is_active boolean default true, stock int);
create or replace function public.apply_as_creator(p_display_name text, p_social_url text, p_platform text, p_agreed boolean) returns jsonb language plpgsql security definer as $$ begin
  insert into public.creator_partners (id, user_id, display_name, status, email) values (gen_random_uuid(), auth.uid(), p_display_name, 'pending', auth.uid() || '@x.in'); return jsonb_build_object('ok', true); end $$;
create or replace function public.is_sora_admin() returns boolean language sql stable as $$ select coalesce(current_setting('test.admin', true), '') = 'on' $$;
create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]); create table storage.objects (bucket_id text, name text);
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
alter table public.creator_conversions add column order_number text, add column customer_user_id uuid, add column matched_code text, add column attribution_model text, add column campaign_id uuid, add column currency text default 'INR', add column gross_item_sales numeric, add column discounts numeric, add column tax numeric, add column shipping numeric,
  add column eligible_sales numeric, add column eligible_sales_original numeric, add column created_at timestamptz default now();
create table public.creator_conversion_items (conversion_id uuid, order_item_index int, product_id text, variant_id text, product_name_snapshot text, variant_label_snapshot text, quantity int, unit_price numeric, line_amount numeric, eligible_amount numeric);
create table public.creator_conversion_audit (conversion_id uuid, order_id uuid, from_status text, to_status text, eligible_delta numeric, reason text);
alter table public.orders add column customer jsonb default '{}', add column payment_status text default 'pending', add column payment_method text default 'cod', add column fulfillment_status text, add column delivered_at timestamptz;
alter table public.creator_commission_ledger add column creator_id uuid, add column order_id uuid, add column currency text, add column commission_rate numeric(5,2), add column eligible_sales numeric, add column available_at timestamptz, add column metadata jsonb;
create function public.creator_confirmed_sales_total(p uuid) returns numeric language sql as $$ select 0::numeric $$; create function public.creator_tier_for_sales(n numeric) returns jsonb language sql as $$ select '{"rate":10}'::jsonb $$; create function public.creator_payout_config() returns jsonb language sql as $$ select '{}'::jsonb $$;
create trigger t_commission after insert or update on public.creator_conversions for each row execute function public.creator_conversion_commission_sync();

-- Supabase Storage, as far as 0074 uses it.
create schema if not exists storage;
create table if not exists storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
