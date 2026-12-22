-- Minimal stand-ins for the live schema, so 0062 + 0071 can be tested on a plain Postgres 16.
-- Used only by scripts/test-store-decor.mjs (it creates and drops a scratch database).
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role service_role; exception when duplicate_object then null; end $$;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table public.site_settings (key text primary key, value jsonb);
create table public.products (id bigint primary key, biosash_id text, name text, is_active boolean default true, sale_price numeric,
  original_price numeric, discount_percent numeric, sort_order int default 0);
create table public.creator_partners (id uuid primary key, user_id uuid, display_name text, creator_code text, status text, email text);
create function public.current_creator_id() returns uuid language sql stable security definer set search_path = public as $$
  select id from public.creator_partners where user_id = auth.uid() limit 1 $$;
create function public.is_sora_admin() returns boolean language sql stable as $$ select false $$;
create table public.creator_conversions (id uuid primary key default gen_random_uuid(), order_id uuid unique, creator_id uuid, status text);
create table public.orders (id uuid primary key);
create table public.membership_members (user_id uuid primary key, status text, expires_at timestamptz);
create table public.sora_points_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  delta int not null check (delta <> 0),
  kind text not null constraint sora_points_ledger_kind_check check (kind in ('join', 'bonus', 'adjust', 'redeem', 'refund', 'expire')),
  note text check (note is null or length(note) <= 140),
  created_at timestamptz not null default now(), created_by uuid, order_id uuid);
create table public.membership_waitlist (id bigint primary key, created_at timestamptz);
alter table public.membership_members add column application_id bigint;
create table public.sora_points_holds (order_id uuid primary key, user_id uuid, points int, status text, expires_at timestamptz);
create function public.sora_points_balance(p_user uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(delta), 0)::int from public.sora_points_ledger where user_id = p_user $$;
create function public.sora_points_on_hold(p_user uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(points), 0)::int from public.sora_points_holds where user_id = p_user and status = 'held' and expires_at > now() $$;
create function public.sora_points_available(p_user uuid) returns int language sql stable security definer set search_path = public as $$
  select greatest(0, public.sora_points_balance(p_user) - public.sora_points_on_hold(p_user)) $$;
create function public.sora_points_member_active(p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membership_members where user_id = p_user and status = 'active' and expires_at > now()) $$;
create table public.creator_commission_ledger (id uuid primary key default gen_random_uuid(), conversion_id uuid, amount numeric, type text, status text);
