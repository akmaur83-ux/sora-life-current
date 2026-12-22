-- ============================================================
-- SORA Stores (owner, 2026-12-22: "creator apna store khud decorate kr ske full customize ... store pe sab products lgane
-- ka option ho jitne bhi sora lifestyle pe available hain ... admin se approve hoga ... store owner sab kuch dekh skega ...
-- products ka rate store wala bhi decide kr skega ... uske store ka link direct uske store ke andr hi khulega").
-- Built on 0062/0071; their tables and functions stay (the site served before this release keeps working).
--   * creator_store_goods: what a store sells, from all three catalogues, by one kind of reference:
--     w:<products.id>, f:<catalogue id> (fashion), h:<catalogue id> (home & living). The owner's own price is SORA's price
--     plus add_price in whole rupees, never above the MRP (Legal Metrology), never below SORA's price.
--   * creator_stores gains design (the look, cleaned by the browser when shown; size-limited here), sell_all (the whole of
--     SORA in one switch) with all_add_pct, approved_at (admin approves a store once, before it first goes live), and the
--     status 'review'.
--   * The 20% total cap is gone (owner: "agar usko 100 200 uper krna hai to uski marzi"): the owner earns SORA's margin on
--     SORA's price plus all of what they added. What limits it is the MRP.
--   * creator_store_media: photos an owner uploads; shown to shoppers only after admin approves them.
--   * creator_store_visits: a daily count per store. No visitor is recorded.
--   * creator_conversions.contact_ok: the shopper ticked "share my contact" at checkout. Without it an owner sees the first
--     name, the city and what was bought; with it also the full name, phone and email. The street address is never shown.
-- Rollback: rollback/0074_shops_down.sql
-- ============================================================

alter table public.creator_stores add column if not exists design jsonb not null default '{}'::jsonb;
alter table public.creator_stores add column if not exists sell_all boolean not null default false;
alter table public.creator_stores add column if not exists all_add_pct numeric(5,2) not null default 0;
alter table public.creator_stores add column if not exists approved_at timestamptz;
do $$ begin alter table public.creator_stores add constraint creator_stores_design_ck check (length(design::text) <= 16000); exception when duplicate_object then null; end $$;
do $$ begin alter table public.creator_stores add constraint creator_stores_all_add_ck check (all_add_pct between 0 and 100); exception when duplicate_object then null; end $$;
alter table public.creator_stores drop constraint if exists creator_stores_status_check;
alter table public.creator_stores add constraint creator_stores_status_check check (status in ('draft', 'review', 'live'));
update public.creator_stores set approved_at = coalesce(published_at, now()) where approved_at is null and status = 'live';

create table if not exists public.creator_store_goods (
  store_id     uuid not null references public.creator_stores(id) on delete cascade,
  ref          text not null check (ref ~ '^(w:[0-9]{1,12}|[fh]:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$'),
  add_price    int not null default 0 check (add_price between 0 and 1000000),
  note         text check (note is null or length(note) <= 140),
  featured     boolean not null default false,
  shelf        text check (shelf is null or length(shelf) between 1 and 30),
  position     int not null default 0,
  added_at     timestamptz not null default now(),
  primary key (store_id, ref)
);
alter table public.creator_store_goods enable row level security;
revoke all on public.creator_store_goods from anon, authenticated;

create table if not exists public.store_catalogue_terms (
  ref         text primary key,
  margin_pct  numeric(5,2) not null default 15 check (margin_pct between 0 and 60),
  enabled     boolean not null default true,
  updated_at  timestamptz not null default now()
);
alter table public.store_catalogue_terms enable row level security;
revoke all on public.store_catalogue_terms from anon, authenticated;

create table if not exists public.creator_store_media (
  id         bigint generated always as identity primary key,
  store_id   uuid not null references public.creator_stores(id) on delete cascade,
  path       text not null unique check (length(path) between 40 and 200),
  status     text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  note       text check (note is null or length(note) <= 200),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.creator_store_media enable row level security;
revoke all on public.creator_store_media from anon, authenticated;
create index if not exists creator_store_media_store_ix on public.creator_store_media (store_id, status);

create table if not exists public.creator_store_visits (
  store_id uuid not null references public.creator_stores(id) on delete cascade,
  day      date not null,
  views    int not null default 0,
  primary key (store_id, day)
);
alter table public.creator_store_visits enable row level security;
revoke all on public.creator_store_visits from anon, authenticated;

alter table public.creator_product_requests add column if not exists photos text[] not null default '{}';
alter table public.creator_conversions add column if not exists contact_ok boolean not null default false;
alter table public.creator_conversions drop constraint if exists creator_conversions_rate_override_ck;
alter table public.creator_conversions add constraint creator_conversions_rate_override_ck check (rate_override is null or (rate_override >= 0 and rate_override <= 95));

-- Every product SORA sells, one row each, priced exactly as the checkout prices it.
create or replace view public.shop_products as
  select 'w:' || p.id as ref, 'w'::text as kind, coalesce(p.biosash_id::text, p.id::text) as key, p.name, p.slug, coalesce(p.brand, '') as brand,
         coalesce((select m.public_url from public.product_media m where m.product_id = p.id order by m.is_primary desc, m.sort_order limit 1), p.image_url) as image,
         coalesce(p.category, '') as category, public.store_base_price(p) as base, greatest(public.store_base_price(p), round(coalesce(p.original_price, 0))) as mrp,
         coalesce(p.stock, true) as in_stock, public.store_margin(p.id) as margin, public.store_enabled(p.id) as enabled, coalesce(p.sort_order, 0) as sort, p.created_at
    from public.products p where p.is_active and public.store_base_price(p) > 0
  union all
  select case c.store when 'fashion' then 'f:' else 'h:' end || c.id, case c.store when 'fashion' then 'f' else 'h' end, c.id::text, c.name, c.slug, coalesce(c.brand, ''),
         c.images[1], coalesce(k.name, ''), b.base, greatest(b.base, round(c.mrp)),
         (coalesce(c.stock, 0) > 0 or exists (select 1 from public.catalogue_variants v where v.product_id = c.id and v.is_active and v.stock > 0)),
         coalesce(t.margin_pct, 15), coalesce(t.enabled, true), coalesce(c.sort_order, 0), c.created_at
    from public.catalogue_products c
    left join public.catalogue_categories k on k.id = c.category_id
    left join public.store_catalogue_terms t on t.ref = (case c.store when 'fashion' then 'f:' else 'h:' end || c.id)
    cross join lateral (select round(case when c.store = 'homeliving' then case when c.sale_price > 0 and c.sale_price < c.mrp then c.sale_price else c.mrp end
                                          else case when c.sale_price > 0 then c.sale_price else c.mrp end end) as base) b
   where c.is_active and c.store in ('fashion', 'homeliving') and b.base > 0;
revoke all on public.shop_products from public, anon, authenticated;

-- The goods of 0062 stores, carried over (a percentage becomes rupees on today's price).
insert into public.creator_store_goods (store_id, ref, add_price, note, position, added_at)
select i.store_id, 'w:' || i.product_id, greatest(0, round(public.store_base_price(p) * public.store_effective_markup(i.markup_pct, i.product_id) / 100))::int, i.note, i.position, i.added_at
  from public.creator_store_items i join public.products p on p.id = i.product_id
on conflict do nothing;

create or replace function public.shop_unit(p_base numeric, p_mrp numeric, p_add numeric)
returns numeric language sql immutable as $$ select greatest(p_base, least(greatest(p_base, coalesce(p_mrp, 0)), p_base + greatest(0, coalesce(p_add, 0)))) $$;

-- A live store by its link; null when it isn't open.
create or replace function public.shop_live(p_slug text)
returns public.creator_stores language sql stable security definer set search_path = public as $$
  select s.* from public.creator_stores s join public.creator_partners c on c.id = s.creator_id
   where s.slug = lower(btrim(coalesce(p_slug, ''))) and s.status = 'live' and not s.admin_hold and c.status = 'active' $$;
revoke all on function public.shop_live(text) from public, anon, authenticated;

-- What one store sells, priced. Internal: every public function below reads this.
create or replace function public.shop_goods(p_store uuid)
returns table (ref text, kind text, key text, name text, slug text, brand text, image text, category text, base numeric, mrp numeric, price numeric,
  add_price numeric, in_stock boolean, margin numeric, note text, featured boolean, shelf text, pos int, chosen boolean, sort int, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select v.ref, v.kind, v.key, v.name, v.slug, v.brand, v.image, v.category, v.base, v.mrp,
         public.shop_unit(v.base, v.mrp, a.amt), public.shop_unit(v.base, v.mrp, a.amt) - v.base, v.in_stock, v.margin, g.note, coalesce(g.featured, false), g.shelf,
         coalesce(g.position, 1000000), g.ref is not null, v.sort, v.created_at
    from public.creator_stores s
    join public.shop_products v on v.enabled
    left join public.creator_store_goods g on g.store_id = s.id and g.ref = v.ref
    cross join lateral (select case when g.ref is not null then g.add_price::numeric else round(v.base * s.all_add_pct / 100) end as amt) a
   where s.id = p_store and (s.sell_all or g.ref is not null) $$;
revoke all on function public.shop_goods(uuid) from public, anon, authenticated;

create or replace function public.shop_good_json(g record)
returns jsonb language plpgsql immutable as $$ begin return jsonb_build_object('ref', g.ref, 'kind', g.kind, 'key', g.key, 'name', g.name, 'slug', g.slug, 'brand', g.brand, 'image', g.image,
  'category', g.category, 'base', g.base, 'mrp', g.mrp, 'price', g.price, 'add', g.add_price, 'in_stock', g.in_stock, 'note', g.note, 'featured', g.featured, 'shelf', g.shelf); end $$;

-- ---------- for shoppers ----------
create or replace function public.shop_home(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s public.creator_stores := public.shop_live(p_slug); n text;
begin
  if s.id is null then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  select display_name into n from public.creator_partners where id = s.creator_id;
  return jsonb_build_object('ok', true,
    'store', jsonb_build_object('slug', s.slug, 'title', s.title, 'tagline', s.tagline, 'bio', s.bio, 'owner', n, 'design', s.design, 'theme', s.theme, 'layout', s.layout,
      'sell_all', s.sell_all, 'level', s.level, 'since', s.published_at,
      'media', (select coalesce(jsonb_object_agg(m.id, m.path), '{}') from public.creator_store_media m where m.store_id = s.id and m.status = 'approved')),
    'total', (select count(*) from public.shop_goods(s.id)),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('name', q.category, 'kind', q.kind, 'n', q.n) order by q.n desc), '[]')
       from (select category, min(kind) as kind, count(*) n from public.shop_goods(s.id) where category <> '' group by category order by count(*) desc limit 24) q),
    'shelves', (select coalesce(jsonb_agg(distinct g.shelf), '[]') from public.creator_store_goods g where g.store_id = s.id and g.shelf is not null),
    'picks', (select coalesce(jsonb_agg(public.shop_good_json(q)), '[]') from (select * from public.shop_goods(s.id) where chosen order by featured desc, pos, created_at limit 60) q));
end; $$;

create or replace function public.shop_browse(p_slug text, p_q text default null, p_category text default null, p_shelf text default null, p_kind text default null,
  p_sort text default 'picks', p_max numeric default null, p_page int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s public.creator_stores := public.shop_live(p_slug); pg int := least(200, greatest(0, coalesce(p_page, 0))); needle text := nullif(left(lower(btrim(coalesce(p_q, ''))), 60), '');
begin
  if s.id is null then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  return (with f as (select * from public.shop_goods(s.id) g
      where (needle is null or not exists (select 1 from regexp_split_to_table(needle, '\s+') w where position(w in lower(g.name || ' ' || g.brand || ' ' || g.category)) = 0))
        and (p_category is null or g.category = p_category) and (p_shelf is null or g.shelf = p_shelf) and (p_kind is null or g.kind = p_kind) and (p_max is null or g.price <= p_max)),
    o as (select * from f order by in_stock desc, case when p_sort = 'low' then price end asc, case when p_sort = 'high' then price end desc, case when p_sort = 'new' then created_at end desc,
      chosen desc, featured desc, pos, sort, ref limit 24 offset pg * 24)
    select jsonb_build_object('ok', true, 'total', (select count(*) from f), 'page', pg, 'items', (select coalesce(jsonb_agg(public.shop_good_json(o)), '[]') from o)));
end; $$;

-- One product in one store: its price there. Used by the store's product page.
create or replace function public.shop_item(p_slug text, p_kind text, p_product text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s public.creator_stores := public.shop_live(p_slug); g record;
begin
  if s.id is null then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  select * into g from public.shop_goods(s.id) x where x.kind = p_kind and x.slug = p_product limit 1;
  if not found then return jsonb_build_object('ok', false, 'reason', 'product'); end if;
  return jsonb_build_object('ok', true, 'item', public.shop_good_json(g));
end; $$;

create or replace function public.shop_directory()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', s.slug, 'title', s.title, 'tagline', s.tagline, 'owner', c.display_name, 'design', s.design, 'theme', s.theme, 'level', s.level, 'since', s.published_at,
      'sell_all', s.sell_all, 'media', (select coalesce(jsonb_object_agg(m.id, m.path), '{}') from public.creator_store_media m where m.store_id = s.id and m.status = 'approved'),
      'peek', (select coalesce(jsonb_agg(jsonb_build_object('name', q.name, 'image', q.image)), '[]') from (select v.name, v.image from public.creator_store_goods g join public.shop_products v on v.ref = g.ref and v.enabled
         where g.store_id = s.id and v.image is not null order by g.featured desc, g.position limit 4) q)) order by s.published_at), '[]')
    from public.creator_stores s join public.creator_partners c on c.id = s.creator_id where s.status = 'live' and not s.admin_hold and c.status = 'active' $$;

create or replace function public.shop_visit(p_slug text)
returns void language sql security definer set search_path = public as $$
  insert into public.creator_store_visits (store_id, day, views) select (public.shop_live(p_slug)).id, (now() at time zone 'Asia/Kolkata')::date, 1 where (public.shop_live(p_slug)).id is not null
  on conflict (store_id, day) do update set views = least(1000000, creator_store_visits.views + 1) $$;

-- ---------- for the checkout server ----------
create or replace function public.shop_terms(p_slug text, p_refs text[])
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.creator_stores := public.shop_live(p_slug);
begin
  if s.id is null then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  return jsonb_build_object('ok', true, 'store_id', s.id, 'creator_id', s.creator_id,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('ref', g.ref, 'add', g.asked, 'margin_pct', g.margin)), '[]') from (
      select v.ref, v.margin, case when k.ref is not null then k.add_price::numeric else round(v.base * s.all_add_pct / 100) end as asked
        from public.shop_products v left join public.creator_store_goods k on k.store_id = s.id and k.ref = v.ref
       where v.ref = any(coalesce(p_refs, '{}')) and v.enabled and (s.sell_all or k.ref is not null)) g));
end; $$;
revoke all on function public.shop_terms(text, text[]) from public, anon, authenticated;
grant execute on function public.shop_terms(text, text[]) to service_role;

create or replace function public.shop_sale(p_order_id uuid, p_order_number text, p_store_id uuid, p_user_id uuid, p_totals jsonb, p_items jsonb, p_rate numeric, p_contact_ok boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb; v numeric := least(greatest(coalesce(p_rate, 0), 0), 95);
begin
  r := public.record_store_conversion(p_order_id, p_order_number, p_store_id, p_user_id, p_totals, p_items, least(v, 20));
  if coalesce((r->>'ok')::boolean, false) and not coalesce((r->>'duplicate')::boolean, false) then
    update public.creator_conversions set rate_override = v, contact_ok = coalesce(p_contact_ok, false) where id = (r->>'conversion_id')::uuid and status in ('pending', 'self_referral');
  end if;
  return r;
end; $$;
revoke all on function public.shop_sale(uuid, text, uuid, uuid, jsonb, jsonb, numeric, boolean) from public, anon, authenticated;
grant execute on function public.shop_sale(uuid, text, uuid, uuid, jsonb, jsonb, numeric, boolean) to service_role;

-- The commission trigger of 0062, with its store ceiling moved from 20% to 95%. Nothing else in it changes.
do $$ declare d text; n text; begin
  select pg_get_functiondef('public.creator_conversion_commission_sync()'::regprocedure) into d;
  n := replace(d, 'least(greatest(new.rate_override, 0), 20)', 'least(greatest(new.rate_override, 0), 95)');
  if n = d and position('least(greatest(new.rate_override, 0), 95)' in d) = 0 then raise exception '0074: the commission trigger is not the one 0062 wrote'; end if;
  execute n;
end $$;

-- ---------- for the owner ----------
create or replace function public.my_shop_id() returns uuid language sql stable security definer set search_path = public as $$ select id from public.creator_stores where creator_id = public.current_creator_id() $$;
revoke all on function public.my_shop_id() from public, anon, authenticated;

create or replace function public.my_shop()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid uuid := public.current_creator_id(); c record; s public.creator_stores;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'reason', 'signed_out'); end if;
  select id, display_name, status into c from public.creator_partners where id = cid; select * into s from public.creator_stores where creator_id = cid;
  return jsonb_build_object('ok', true, 'owner', c.display_name, 'account', c.status, 'open', coalesce((public.store_config()->>'open')::boolean, true),
    'store', case when s.id is null then null else jsonb_build_object('id', s.id, 'slug', s.slug, 'title', s.title, 'tagline', s.tagline, 'bio', s.bio, 'theme', s.theme, 'layout', s.layout, 'design', s.design, 'status', s.status,
      'approved', s.approved_at is not null, 'held', s.admin_hold, 'note', s.admin_note, 'sell_all', s.sell_all, 'all_add_pct', s.all_add_pct, 'level', s.level, 'since', s.published_at) end,
    'media', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'path', m.path, 'status', m.status, 'note', m.note) order by m.id desc), '[]') from public.creator_store_media m where m.store_id = s.id),
    'goods', (select coalesce(jsonb_agg(public.shop_good_json(q)), '[]') from (select * from public.shop_goods(s.id) where chosen order by pos, created_at limit 500) q),
    'goods_n', (select count(*) from public.creator_store_goods g where g.store_id = s.id));
end; $$;

create or replace function public.shop_slug_problem(p_slug text, p_mine uuid) returns text language sql stable security definer set search_path = public as $$
  select case when p_slug !~ '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$' then 'slug'
    when p_slug in ('admin', 'sora', 'soralife', 'soralifestyle', 'store', 'stores', 'shop', 'support', 'help', 'official', 'checkout', 'cart', 'account', 'api', 'login', 'chirpy') then 'reserved'
    when exists (select 1 from public.creator_stores where slug = p_slug and id is distinct from p_mine) then 'slug_taken' end $$;
revoke all on function public.shop_slug_problem(text, uuid) from public, anon, authenticated;

-- Anyone signed in may open a store. It is a draft until they ask for it to go live and admin approves it once.
create or replace function public.my_shop_open(p_name text, p_slug text, p_title text, p_agreed boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare cid uuid; sl text := lower(btrim(coalesce(p_slug, ''))); bad text; r jsonb; sid uuid;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'reason', 'signed_out'); end if;
  if p_agreed is not true then return jsonb_build_object('ok', false, 'reason', 'terms'); end if;
  if not coalesce((public.store_config()->>'open')::boolean, true) then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if length(btrim(coalesce(p_title, ''))) not between 2 and 60 then return jsonb_build_object('ok', false, 'reason', 'title'); end if;
  if length(btrim(coalesce(p_name, ''))) not between 2 and 60 then return jsonb_build_object('ok', false, 'reason', 'name'); end if;
  bad := public.shop_slug_problem(sl, public.my_shop_id()); if bad is not null then return jsonb_build_object('ok', false, 'reason', bad); end if;
  cid := public.current_creator_id();
  if cid is null then
    r := public.apply_as_creator(btrim(p_name), null, 'store', true);
    if not coalesce((r->>'ok')::boolean, false) then return r; end if;
    cid := public.current_creator_id();
  end if;
  insert into public.creator_stores (creator_id, slug, title) values (cid, sl, btrim(p_title)) on conflict (creator_id) do nothing returning id into sid;
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'have_store'); end if;
  return jsonb_build_object('ok', true, 'slug', sl);
exception when unique_violation then return jsonb_build_object('ok', false, 'reason', 'slug_taken');
end; $$;

create or replace function public.my_shop_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid := public.my_shop_id(); s public.creator_stores; sl text; bad text; ti text; ap numeric;
begin
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  select * into s from public.creator_stores where id = sid for update;
  sl := lower(btrim(coalesce(p->>'slug', s.slug))); ti := btrim(coalesce(p->>'title', s.title));
  if sl <> s.slug then bad := public.shop_slug_problem(sl, sid); if bad is not null then return jsonb_build_object('ok', false, 'reason', bad); end if; end if;
  if length(ti) not between 2 and 60 then return jsonb_build_object('ok', false, 'reason', 'title'); end if;
  if p ? 'design' and (jsonb_typeof(p->'design') <> 'object' or length((p->'design')::text) > 16000) then return jsonb_build_object('ok', false, 'reason', 'design'); end if;
  begin ap := coalesce((p->>'all_add_pct')::numeric, s.all_add_pct); exception when others then ap := s.all_add_pct; end;
  update public.creator_stores set slug = sl, title = ti,
    tagline = case when p ? 'tagline' then nullif(left(btrim(p->>'tagline'), 140), '') else tagline end, bio = case when p ? 'bio' then nullif(left(btrim(p->>'bio'), 600), '') else bio end,
    design = coalesce(p->'design', design), sell_all = coalesce((p->>'sell_all')::boolean, sell_all), all_add_pct = least(100, greatest(0, ap)), updated_at = now() where id = sid;
  return jsonb_build_object('ok', true, 'slug', sl);
exception when unique_violation then return jsonb_build_object('ok', false, 'reason', 'slug_taken');
end; $$;

create or replace function public.my_shop_status(p_live boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid := public.my_shop_id(); s public.creator_stores; nx text;
begin
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  select * into s from public.creator_stores where id = sid for update;
  if not p_live then nx := 'draft';
  else
    if s.admin_hold then return jsonb_build_object('ok', false, 'reason', 'held'); end if;
    if not s.sell_all and not exists (select 1 from public.creator_store_goods where store_id = sid) then return jsonb_build_object('ok', false, 'reason', 'empty'); end if;
    if exists (select 1 from public.creator_partners where id = s.creator_id and status in ('paused', 'suspended', 'archived')) then return jsonb_build_object('ok', false, 'reason', 'not_active'); end if;
    nx := case when s.approved_at is null then 'review' else 'live' end;
  end if;
  update public.creator_stores set status = nx, updated_at = now(), published_at = case when nx = 'live' then coalesce(published_at, now()) else published_at end where id = sid;
  return jsonb_build_object('ok', true, 'status', nx);
end; $$;

-- The whole SORA catalogue, for choosing from, with the store's own figures on what it already sells.
create or replace function public.my_shop_pick(p_q text default null, p_kind text default null, p_category text default null, p_page int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare sid uuid := public.my_shop_id(); needle text := nullif(left(lower(btrim(coalesce(p_q, ''))), 60), ''); pg int := least(300, greatest(0, coalesce(p_page, 0)));
begin
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  return (with f as (select v.*, g.ref is not null as mine from public.shop_products v left join public.creator_store_goods g on g.store_id = sid and g.ref = v.ref
      where v.enabled and (p_kind is null or v.kind = p_kind) and (p_category is null or v.category = p_category)
        and (needle is null or not exists (select 1 from regexp_split_to_table(needle, '\s+') w where position(w in lower(v.name || ' ' || v.brand || ' ' || v.category)) = 0))),
    o as (select * from f order by in_stock desc, sort, ref limit 30 offset pg * 30)
    select jsonb_build_object('ok', true, 'total', (select count(*) from f), 'items', (select coalesce(jsonb_agg(jsonb_build_object('ref', o.ref, 'kind', o.kind, 'key', o.key, 'name', o.name, 'slug', o.slug, 'brand', o.brand,
      'image', o.image, 'category', o.category, 'base', o.base, 'mrp', o.mrp, 'margin', o.margin, 'in_stock', o.in_stock, 'mine', o.mine)), '[]') from o),
      'categories', (select coalesce(jsonb_agg(q.category order by q.n desc), '[]') from (select category, count(*) n from public.shop_products where enabled and category <> '' and (p_kind is null or kind = p_kind) group by category order by count(*) desc limit 60) q)));
end; $$;

create or replace function public.my_shop_goods_add(p_refs text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid := public.my_shop_id(); n int; k int;
begin
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  if coalesce(array_length(p_refs, 1), 0) not between 1 and 200 then return jsonb_build_object('ok', false, 'reason', 'product'); end if;
  select count(*), coalesce(max(position), 0) into n, k from public.creator_store_goods where store_id = sid;
  if n + array_length(p_refs, 1) > 500 then return jsonb_build_object('ok', false, 'reason', 'full'); end if;
  insert into public.creator_store_goods (store_id, ref, position) select sid, v.ref, k + row_number() over (order by array_position(p_refs, v.ref)) from public.shop_products v where v.ref = any(p_refs) and v.enabled on conflict do nothing;
  get diagnostics n = row_count; update public.creator_stores set updated_at = now() where id = sid;
  return jsonb_build_object('ok', true, 'added', n);
end; $$;

create or replace function public.my_shop_good_save(p_ref text, p_add int, p_note text, p_featured boolean, p_shelf text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid := public.my_shop_id(); v record;
begin
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  select base, mrp into v from public.shop_products where ref = p_ref; if not found then return jsonb_build_object('ok', false, 'reason', 'product'); end if;
  if coalesce(p_add, 0) < 0 or coalesce(p_add, 0) > v.mrp - v.base then return jsonb_build_object('ok', false, 'reason', 'over_mrp', 'max', v.mrp - v.base); end if;
  update public.creator_store_goods set add_price = coalesce(p_add, 0), note = nullif(left(btrim(coalesce(p_note, '')), 140), ''), featured = coalesce(p_featured, false), shelf = nullif(left(btrim(coalesce(p_shelf, '')), 30), '') where store_id = sid and ref = p_ref;
  if not found then return jsonb_build_object('ok', false, 'reason', 'product'); end if;
  return jsonb_build_object('ok', true);
end; $$;

create or replace function public.my_shop_goods_remove(p_refs text[])
returns jsonb language plpgsql security definer set search_path = public as $$
begin delete from public.creator_store_goods where store_id = public.my_shop_id() and ref = any(coalesce(p_refs, '{}')); return jsonb_build_object('ok', true); end; $$;

create or replace function public.my_shop_goods_order(p_refs text[])
returns jsonb language plpgsql security definer set search_path = public as $$
begin update public.creator_store_goods g set position = o.n from unnest(coalesce(p_refs, '{}')) with ordinality o(ref, n) where g.store_id = public.my_shop_id() and g.ref = o.ref; return jsonb_build_object('ok', true); end; $$;

create or replace function public.my_shop_photo(p_path text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid := public.my_shop_id(); i bigint;
begin
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  if p_path !~ ('^' || auth.uid()::text || '/[a-z0-9-]{8,60}\.(webp|jpg|jpeg|png)$') then return jsonb_build_object('ok', false, 'reason', 'photo'); end if;
  if (select count(*) from public.creator_store_media where store_id = sid) >= 40 then return jsonb_build_object('ok', false, 'reason', 'photos_full'); end if;
  insert into public.creator_store_media (store_id, path) values (sid, p_path) on conflict (path) do nothing returning id into i;
  return jsonb_build_object('ok', i is not null, 'id', i);
end; $$;
create or replace function public.my_shop_photo_remove(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
begin delete from public.creator_store_media where id = p_id and store_id = public.my_shop_id(); return jsonb_build_object('ok', true); end; $$;

-- The owner's own numbers: visits, orders, money.
create or replace function public.my_shop_numbers()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare sid uuid := public.my_shop_id(); d0 date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  return jsonb_build_object('ok', true,
    'days', (select jsonb_agg(jsonb_build_object('day', x.d, 'views', coalesce(v.views, 0), 'orders', (select count(*) from public.creator_conversions c where c.store_id = sid and c.status <> 'self_referral' and (c.created_at at time zone 'Asia/Kolkata')::date = x.d)) order by x.d)
       from (select d0 - g as d from generate_series(0, 29) g) x left join public.creator_store_visits v on v.store_id = sid and v.day = x.d),
    'orders', (select count(*) from public.creator_conversions where store_id = sid and status in ('pending', 'eligible')),
    'sales', (select coalesce(sum(gross_item_sales), 0) from public.creator_conversions where store_id = sid and status in ('pending', 'eligible')),
    'earned', (select coalesce(sum(l.amount), 0) from public.creator_commission_ledger l join public.creator_conversions c on c.id = l.conversion_id where c.store_id = sid and l.status <> 'reversed'),
    'coming', (select coalesce(sum(round(eligible_sales * rate_override / 100, 2)), 0) from public.creator_conversions where store_id = sid and status = 'pending'),
    'customers', (select count(distinct lower(o.customer->>'email')) from public.creator_conversions c join public.orders o on o.id = c.order_id where c.store_id = sid and c.status in ('pending', 'eligible')));
end; $$;

create or replace function public.my_shop_orders(p_page int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare sid uuid := public.my_shop_id();
begin
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  return jsonb_build_object('ok', true, 'total', (select count(*) from public.creator_conversions where store_id = sid), 'orders', (select coalesce(jsonb_agg(x.j), '[]') from (
    select jsonb_build_object('no', c.order_number, 'at', c.created_at, 'state', c.status, 'paid', o.payment_status, 'method', o.payment_method, 'delivery', coalesce(o.fulfillment_status, 'unfulfilled'), 'delivered_at', o.delivered_at,
      'name', case when c.contact_ok then btrim(coalesce(o.customer->>'firstName', '') || ' ' || coalesce(o.customer->>'lastName', '')) else coalesce(o.customer->>'firstName', 'Customer') end,
      'city', o.customer->>'city', 'region', o.customer->>'state', 'phone', case when c.contact_ok then o.customer->>'phone' end, 'email', case when c.contact_ok then o.customer->>'email' end, 'shared', c.contact_ok,
      'value', c.gross_item_sales, 'earn', round(c.eligible_sales * c.rate_override / 100, 2),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.product_name_snapshot, 'variant', i.variant_label_snapshot, 'qty', i.quantity, 'unit', i.unit_price, 'total', i.line_amount) order by i.order_item_index), '[]') from public.creator_conversion_items i where i.conversion_id = c.id)) as j
    from public.creator_conversions c join public.orders o on o.id = c.order_id where c.store_id = sid order by c.created_at desc limit 20 offset least(500, greatest(0, coalesce(p_page, 0))) * 20) x));
end; $$;

create or replace function public.my_shop_customers()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare sid uuid := public.my_shop_id();
begin
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  return jsonb_build_object('ok', true, 'customers', (select coalesce(jsonb_agg(jsonb_build_object('name', case when x.ok then x.full_name else x.first end, 'city', x.city, 'region', x.region, 'orders', x.n, 'spent', x.spent, 'last', x.last, 'first_order', x.first_at,
      'phone', case when x.ok then x.phone end, 'email', case when x.ok then x.email end, 'shared', x.ok) order by x.last desc), '[]') from (
    select bool_or(c.contact_ok) as ok, count(*) n, sum(c.gross_item_sales) spent, max(c.created_at) as last, min(c.created_at) as first_at,
      (array_agg(coalesce(o.customer->>'firstName', 'Customer') order by c.created_at desc))[1] as first, (array_agg(btrim(coalesce(o.customer->>'firstName', '') || ' ' || coalesce(o.customer->>'lastName', '')) order by c.contact_ok desc, c.created_at desc))[1] as full_name,
      (array_agg(o.customer->>'city' order by c.created_at desc))[1] as city, (array_agg(o.customer->>'state' order by c.created_at desc))[1] as region,
      (array_agg(o.customer->>'phone' order by c.contact_ok desc, c.created_at desc))[1] as phone, (array_agg(o.customer->>'email' order by c.contact_ok desc, c.created_at desc))[1] as email
    from public.creator_conversions c join public.orders o on o.id = c.order_id where c.store_id = sid and c.status in ('pending', 'eligible') group by lower(coalesce(o.customer->>'email', o.id::text)) order by max(c.created_at) desc limit 300) x));
end; $$;

-- A product SORA doesn't sell yet, asked for with its details and photos.
create or replace function public.my_shop_request(p jsonb, p_photos text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.current_creator_id(); pr numeric; mr numeric; ph text[] := coalesce(p_photos, '{}'); x text;
begin
  if public.my_shop_id() is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  if length(btrim(coalesce(p->>'name', ''))) not between 2 and 120 then return jsonb_build_object('ok', false, 'reason', 'pname'); end if;
  begin pr := (p->>'price')::numeric; mr := (p->>'mrp')::numeric; exception when others then return jsonb_build_object('ok', false, 'reason', 'price'); end;
  if pr is null or mr is null or pr <= 0 or mr < pr or mr > 1000000 then return jsonb_build_object('ok', false, 'reason', 'price'); end if;
  if coalesce(array_length(ph, 1), 0) not between 1 and 6 then return jsonb_build_object('ok', false, 'reason', 'photo'); end if;
  foreach x in array ph loop if x !~ ('^' || auth.uid()::text || '/[a-z0-9-]{8,60}\.(webp|jpg|jpeg|png)$') then return jsonb_build_object('ok', false, 'reason', 'photo'); end if; end loop;
  if (select count(*) from public.creator_product_requests where creator_id = cid and status = 'pending') >= 20 then return jsonb_build_object('ok', false, 'reason', 'requests_full'); end if;
  insert into public.creator_product_requests (creator_id, name, brand, category, description, price, mrp, link, licences, photos)
  values (cid, btrim(p->>'name'), nullif(left(btrim(coalesce(p->>'brand', '')), 80), ''), nullif(left(btrim(coalesce(p->>'category', '')), 60), ''), nullif(left(btrim(coalesce(p->>'description', '')), 1500), ''), pr, mr,
    nullif(left(btrim(coalesce(p->>'link', '')), 400), ''), nullif(left(btrim(coalesce(p->>'licences', '')), 300), ''), ph);
  return jsonb_build_object('ok', true);
end; $$;
create or replace function public.my_shop_requests()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'price', price, 'mrp', mrp, 'status', status, 'note', admin_note, 'photos', photos, 'at', created_at) order by created_at desc), '[]') from public.creator_product_requests where creator_id = public.current_creator_id() $$;

-- ---------- admin ----------
create or replace function public.admin_shops_waiting()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return jsonb_build_object('stores', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'slug', s.slug, 'title', s.title, 'tagline', s.tagline, 'bio', s.bio, 'owner', c.display_name, 'email', c.email, 'design', s.design, 'theme', s.theme, 'sell_all', s.sell_all,
       'goods', (select count(*) from public.creator_store_goods g where g.store_id = s.id), 'at', s.updated_at) order by s.updated_at), '[]') from public.creator_stores s join public.creator_partners c on c.id = s.creator_id where s.status = 'review'),
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'path', m.path, 'store', s.title, 'slug', s.slug, 'at', m.created_at) order by m.id), '[]') from public.creator_store_media m join public.creator_stores s on s.id = m.store_id where m.status = 'pending'),
    'requests', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'brand', r.brand, 'category', r.category, 'description', r.description, 'price', r.price, 'mrp', r.mrp, 'link', r.link, 'licences', r.licences, 'photos', r.photos, 'image_url', r.image_url,
       'owner', c.display_name, 'email', c.email, 'at', r.created_at) order by r.created_at), '[]') from public.creator_product_requests r join public.creator_partners c on c.id = r.creator_id where r.status = 'pending'));
end; $$;

create or replace function public.admin_shop_decide(p_store uuid, p_yes boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.creator_stores;
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  select * into s from public.creator_stores where id = p_store for update; if not found or s.status <> 'review' then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  if p_yes then
    update public.creator_partners set status = 'active' where id = s.creator_id and status = 'pending';
    update public.creator_stores set status = 'live', approved_at = now(), published_at = coalesce(published_at, now()), admin_note = null, updated_at = now() where id = s.id;
  else
    if length(btrim(coalesce(p_note, ''))) < 3 then return jsonb_build_object('ok', false, 'reason', 'note'); end if;
    update public.creator_stores set status = 'draft', admin_note = left(btrim(p_note), 300), updated_at = now() where id = s.id;
  end if;
  return jsonb_build_object('ok', true);
end; $$;

create or replace function public.admin_shop_photo(p_id bigint, p_yes boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  update public.creator_store_media set status = case when p_yes then 'approved' else 'rejected' end, note = nullif(left(btrim(coalesce(p_note, '')), 200), ''), decided_at = now() where id = p_id;
  return jsonb_build_object('ok', found);
end; $$;

-- The margin for a whole catalogue ('w', 'f' or 'h'), or whether stores may sell it.
create or replace function public.admin_shop_margins(p_kind text default null, p_margin numeric default null, p_enabled boolean default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  if p_kind in ('f', 'h') then
    if p_margin is not null and p_margin not between 0 and 60 then return jsonb_build_object('ok', false, 'reason', 'margin'); end if;
    insert into public.store_catalogue_terms (ref, margin_pct, enabled) select p_kind || ':' || c.id, coalesce(p_margin, 15), coalesce(p_enabled, true) from public.catalogue_products c where c.store = case p_kind when 'f' then 'fashion' else 'homeliving' end
    on conflict (ref) do update set margin_pct = coalesce(p_margin, store_catalogue_terms.margin_pct), enabled = coalesce(p_enabled, store_catalogue_terms.enabled), updated_at = now();
  end if;
  return (select jsonb_build_object('ok', true, 'kinds', jsonb_agg(jsonb_build_object('kind', q.kind, 'n', q.n, 'on', q.on_n, 'low', q.lo, 'high', q.hi) order by q.kind)) from (select kind, count(*) n, count(*) filter (where enabled) on_n, min(margin) lo, max(margin) hi from public.shop_products group by kind) q);
end; $$;

-- ---------- who may call what ----------
do $$ declare f text; begin
  foreach f in array array['shop_home(text)', 'shop_browse(text,text,text,text,text,text,numeric,int)', 'shop_item(text,text,text)', 'shop_directory()', 'shop_visit(text)'] loop
    execute format('revoke all on function public.%s from public', f); execute format('grant execute on function public.%s to anon, authenticated', f); end loop;
  foreach f in array array['my_shop()', 'my_shop_open(text,text,text,boolean)', 'my_shop_save(jsonb)', 'my_shop_status(boolean)', 'my_shop_pick(text,text,text,int)', 'my_shop_goods_add(text[])', 'my_shop_good_save(text,int,text,boolean,text)',
    'my_shop_goods_remove(text[])', 'my_shop_goods_order(text[])', 'my_shop_photo(text)', 'my_shop_photo_remove(bigint)', 'my_shop_numbers()', 'my_shop_orders(int)', 'my_shop_customers()', 'my_shop_request(jsonb,text[])', 'my_shop_requests()',
    'admin_shops_waiting()', 'admin_shop_decide(uuid,boolean,text)', 'admin_shop_photo(bigint,boolean,text)', 'admin_shop_margins(text,numeric,boolean)'] loop
    execute format('revoke all on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop;
end $$;

-- ---------- photos ----------
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('store-media', 'store-media', true, 5242880, array['image/webp', 'image/jpeg', 'image/png']) on conflict (id) do nothing;
    execute 'drop policy if exists "store media own upload" on storage.objects';
    execute 'create policy "store media own upload" on storage.objects for insert to authenticated with check (bucket_id = ''store-media'' and (storage.foldername(name))[1] = auth.uid()::text)';
    execute 'drop policy if exists "store media own delete" on storage.objects';
    execute 'create policy "store media own delete" on storage.objects for delete to authenticated using (bucket_id = ''store-media'' and (storage.foldername(name))[1] = auth.uid()::text)';
  end if;
end $$;
select 'SORA Stores ready.' as status;
