-- ============================================================
-- SORA Creator Store (owner, 2026-12-18: "khud ka store bna ske creator ... sora life se product select krke apne store
-- pe daal ske ... price bhi humare price se zayada rakh sakta ho kam nhi ... shopify wali chij", then "har product pe
-- margin 15% ya 25% tak", then "limit 20% tak rakhenge bs"; "creator apne store ka colour theme bhi change kr ske or
-- different layout bhi and iska control humare pass admin mein sab hona chahiye").
--   * creator_stores: one store per creator — link (slug), name, tagline, bio, theme, layout; draft or live; an admin
--     hold with a note.
--   * creator_store_items: the SORA products in a store, each with the creator's markup (0 to 20 − margin %), a note
--     and a position.
--   * product_store_terms: per product, the store margin (15–20%, default 15) and whether stores may sell it.
--   * creator_product_requests: a creator proposes a new product; admin approves or rejects with a note.
--   * site_settings 'creator_store': stores open or not, the themes and layouts creators may pick.
--   * creator_conversions gains source ('link' | 'store'), store_id and rate_override; a store sale is a conversion
--     with its own rate (margin + markup, at most 20%), so the usual hold, return reversal, level and payout apply.
-- Prices: SORA price ≤ store price ≤ MRP, and what the creator earns ≤ 20% of SORA's price. The server prices every
-- store line itself (store_checkout_terms) and never takes a price from the browser.
-- Rollback: rollback/0062_creator_stores_down.sql
-- ============================================================

create table if not exists public.creator_stores (
  id          uuid primary key default gen_random_uuid(),
  creator_id  uuid not null unique references public.creator_partners(id) on delete cascade,
  slug        text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$'),
  title       text not null check (length(btrim(title)) between 2 and 60),
  tagline     text check (tagline is null or length(tagline) <= 140),
  bio         text check (bio is null or length(bio) <= 600),
  theme       text not null default 'forest' check (length(theme) <= 20),
  layout      text not null default 'grid' check (length(layout) <= 20),
  status      text not null default 'draft' check (status in ('draft', 'live')),
  admin_hold  boolean not null default false,
  admin_note  text check (admin_note is null or length(admin_note) <= 300),
  published_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.creator_stores enable row level security;
revoke all on public.creator_stores from anon, authenticated;

create table if not exists public.creator_store_items (
  store_id    uuid not null references public.creator_stores(id) on delete cascade,
  product_id  bigint not null references public.products(id) on delete cascade,
  markup_pct  numeric(5,2) not null default 0 check (markup_pct >= 0 and markup_pct <= 5),
  note        text check (note is null or length(note) <= 140),
  position    int not null default 0,
  added_at    timestamptz not null default now(),
  primary key (store_id, product_id)
);
alter table public.creator_store_items enable row level security;
revoke all on public.creator_store_items from anon, authenticated;

create table if not exists public.product_store_terms (
  product_id  bigint primary key references public.products(id) on delete cascade,
  margin_pct  numeric(5,2) not null default 15 check (margin_pct between 15 and 20),
  enabled     boolean not null default true,
  updated_at  timestamptz not null default now(),
  updated_by  uuid
);
alter table public.product_store_terms enable row level security;
revoke all on public.product_store_terms from anon, authenticated;

create table if not exists public.creator_product_requests (
  id          bigint generated always as identity primary key,
  creator_id  uuid not null references public.creator_partners(id) on delete cascade,
  name        text not null check (length(btrim(name)) between 2 and 120),
  brand       text check (brand is null or length(brand) <= 80),
  category    text check (category is null or length(category) <= 60),
  description text check (description is null or length(description) <= 1500),
  price       numeric(10,2) not null check (price > 0),
  mrp         numeric(10,2) not null check (mrp >= price),
  link        text check (link is null or length(link) <= 400),
  image_url   text check (image_url is null or length(image_url) <= 400),
  licences    text check (licences is null or length(licences) <= 300),
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note  text check (admin_note is null or length(admin_note) <= 300),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz
);
alter table public.creator_product_requests enable row level security;
revoke all on public.creator_product_requests from anon, authenticated;
create index if not exists creator_product_requests_status_ix on public.creator_product_requests (status, created_at desc);

alter table public.creator_conversions add column if not exists source text not null default 'link';
do $$ begin
  alter table public.creator_conversions add constraint creator_conversions_source_ck check (source in ('link', 'store'));
exception when duplicate_object then null; end $$;
alter table public.creator_conversions add column if not exists store_id uuid references public.creator_stores(id) on delete set null;
alter table public.creator_conversions add column if not exists rate_override numeric(6,3);
do $$ begin
  alter table public.creator_conversions add constraint creator_conversions_rate_override_ck check (rate_override is null or (rate_override >= 0 and rate_override <= 20));
exception when duplicate_object then null; end $$;

insert into public.site_settings (key, value)
values ('creator_store', jsonb_build_object('open', true,
  'themes', jsonb_build_array('forest', 'noir', 'blush', 'sage', 'ocean', 'sunset', 'lavender', 'ivory', 'festive'),
  'layouts', jsonb_build_array('grid', 'editorial', 'list', 'spotlight')))
on conflict (key) do nothing;

-- ---------- helpers ----------
create or replace function public.store_config()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select value from public.site_settings where key = 'creator_store'),
    '{"open": true, "themes": ["forest"], "layouts": ["grid"]}'::jsonb);
$$;
revoke all on function public.store_config() from public;
grant execute on function public.store_config() to anon, authenticated;

-- The store margin of a product (15 unless admin set it) and whether stores may sell it.
create or replace function public.store_margin(p_product_id bigint)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select margin_pct from public.product_store_terms where product_id = p_product_id), 15);
$$;
create or replace function public.store_enabled(p_product_id bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select enabled from public.product_store_terms where product_id = p_product_id), true);
$$;
revoke all on function public.store_margin(bigint) from public;
revoke all on function public.store_enabled(bigint) from public;

-- SORA's price and MRP of a product, as the checkout prices it (sale_price, else original less discount).
create or replace function public.store_base_price(p public.products)
returns numeric language sql immutable as $$
  select case when p.sale_price is not null and p.sale_price > 0 then round(p.sale_price)
              when coalesce(p.original_price, 0) > 0 then round(p.original_price * (1 - coalesce(p.discount_percent, 0) / 100.0))
              else 0 end;
$$;

-- The markup a store may actually charge on a product: what the creator set, within 20 − margin and within the MRP.
create or replace function public.store_effective_markup(p_markup numeric, p_product_id bigint)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare p public.products; b numeric; room numeric; bymrp numeric;
begin
  select * into p from public.products where id = p_product_id;
  if not found then return 0; end if;
  b := public.store_base_price(p);
  room := greatest(0, 20 - public.store_margin(p_product_id));
  bymrp := case when b > 0 and coalesce(p.original_price, 0) > b then floor(((p.original_price - b) / b) * 10000) / 100 else 0 end;
  return greatest(0, least(coalesce(p_markup, 0), room, bymrp));
end;
$$;
revoke all on function public.store_effective_markup(numeric, bigint) from public;

-- ---------- for the creator (signed in, their own store only) ----------
create or replace function public.my_store()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid uuid := public.current_creator_id(); c record; s record;
begin
  if cid is null then return jsonb_build_object('ok', false, 'reason', 'not_a_creator'); end if;
  select id, display_name, creator_code, status into c from public.creator_partners where id = cid;
  select * into s from public.creator_stores where creator_id = cid;
  return jsonb_build_object('ok', true, 'config', public.store_config(),
    'creator', jsonb_build_object('name', c.display_name, 'code', c.creator_code, 'status', c.status),
    'store', case when s.id is null then null else jsonb_build_object('id', s.id, 'slug', s.slug, 'title', s.title, 'tagline', s.tagline,
      'bio', s.bio, 'theme', s.theme, 'layout', s.layout, 'status', s.status, 'held', s.admin_hold, 'hold_note', s.admin_note,
      'published_at', s.published_at) end,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('product_id', i.product_id, 'key', coalesce(p.biosash_id::text, p.id::text),
        'markup_pct', public.store_effective_markup(i.markup_pct, i.product_id), 'note', i.note, 'position', i.position,
        'margin_pct', public.store_margin(i.product_id), 'enabled', public.store_enabled(i.product_id) and p.is_active)
        order by i.position, i.added_at), '[]')
      from public.creator_store_items i join public.products p on p.id = i.product_id where i.store_id = s.id),
    'sales', (select jsonb_build_object('orders', count(*), 'pending', count(*) filter (where cv.status = 'pending'),
        'confirmed', count(*) filter (where cv.status = 'eligible'),
        'earned', coalesce((select sum(l.amount) from public.creator_commission_ledger l join public.creator_conversions x on x.id = l.conversion_id
           where x.creator_id = cid and x.source = 'store' and l.type = 'commission' and l.status <> 'reversed'), 0))
      from public.creator_conversions cv where cv.creator_id = cid and cv.source = 'store'));
end;
$$;
revoke all on function public.my_store() from public;
grant execute on function public.my_store() to authenticated;

create or replace function public.my_store_save(p_slug text, p_title text, p_tagline text, p_bio text, p_theme text, p_layout text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.current_creator_id(); cfg jsonb := public.store_config(); sl text := lower(btrim(coalesce(p_slug, ''))); sid uuid;
begin
  if cid is null then return jsonb_build_object('ok', false, 'reason', 'not_a_creator'); end if;
  if sl !~ '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$' then return jsonb_build_object('ok', false, 'reason', 'slug'); end if;
  if sl in ('admin', 'sora', 'soralife', 'soralifestyle', 'store', 'stores', 'shop', 'support', 'help', 'official', 'checkout', 'cart', 'account', 'api', 'login')
    then return jsonb_build_object('ok', false, 'reason', 'reserved'); end if;
  if length(btrim(coalesce(p_title, ''))) not between 2 and 60 then return jsonb_build_object('ok', false, 'reason', 'title'); end if;
  if not coalesce(cfg->'themes', '[]'::jsonb) ? coalesce(p_theme, '') then return jsonb_build_object('ok', false, 'reason', 'theme'); end if;
  if not coalesce(cfg->'layouts', '[]'::jsonb) ? coalesce(p_layout, '') then return jsonb_build_object('ok', false, 'reason', 'layout'); end if;
  select id into sid from public.creator_stores where creator_id = cid;
  if sid is null and not coalesce((cfg->>'open')::boolean, true) then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if exists (select 1 from public.creator_stores where slug = sl and creator_id <> cid) then return jsonb_build_object('ok', false, 'reason', 'slug_taken'); end if;
  insert into public.creator_stores (creator_id, slug, title, tagline, bio, theme, layout)
  values (cid, sl, btrim(p_title), nullif(left(btrim(coalesce(p_tagline, '')), 140), ''), nullif(left(btrim(coalesce(p_bio, '')), 600), ''), p_theme, p_layout)
  on conflict (creator_id) do update set slug = excluded.slug, title = excluded.title, tagline = excluded.tagline, bio = excluded.bio,
    theme = excluded.theme, layout = excluded.layout, updated_at = now();
  return jsonb_build_object('ok', true, 'slug', sl);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'reason', 'slug_taken');
end;
$$;
revoke all on function public.my_store_save(text, text, text, text, text, text) from public;
grant execute on function public.my_store_save(text, text, text, text, text, text) to authenticated;

create or replace function public.my_store_set_status(p_status text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.current_creator_id(); s record; st text;
begin
  if cid is null then return jsonb_build_object('ok', false, 'reason', 'not_a_creator'); end if;
  if p_status not in ('draft', 'live') then return jsonb_build_object('ok', false, 'reason', 'status'); end if;
  select * into s from public.creator_stores where creator_id = cid for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  if p_status = 'live' then
    select status into st from public.creator_partners where id = cid;
    if st <> 'active' then return jsonb_build_object('ok', false, 'reason', 'not_active'); end if;
    if s.admin_hold then return jsonb_build_object('ok', false, 'reason', 'held'); end if;
    if not exists (select 1 from public.creator_store_items where store_id = s.id) then return jsonb_build_object('ok', false, 'reason', 'empty'); end if;
  end if;
  update public.creator_stores set status = p_status, updated_at = now(),
    published_at = case when p_status = 'live' then coalesce(published_at, now()) else published_at end where id = s.id;
  return jsonb_build_object('ok', true, 'status', p_status);
end;
$$;
revoke all on function public.my_store_set_status(text) from public;
grant execute on function public.my_store_set_status(text) to authenticated;

create or replace function public.my_store_item_put(p_product_id bigint, p_markup numeric, p_note text, p_position int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.current_creator_id(); sid uuid; p public.products; m numeric := coalesce(p_markup, 0); pos int;
begin
  if cid is null then return jsonb_build_object('ok', false, 'reason', 'not_a_creator'); end if;
  select id into sid from public.creator_stores where creator_id = cid;
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  select * into p from public.products where id = p_product_id;
  if not found or not p.is_active or not public.store_enabled(p_product_id) or public.store_base_price(p) <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'product');
  end if;
  if m < 0 or m > public.store_effective_markup(1000, p_product_id) + 0.001 then return jsonb_build_object('ok', false, 'reason', 'markup'); end if;
  if not exists (select 1 from public.creator_store_items where store_id = sid and product_id = p_product_id)
     and (select count(*) from public.creator_store_items where store_id = sid) >= 60 then
    return jsonb_build_object('ok', false, 'reason', 'full');
  end if;
  pos := coalesce(p_position, (select coalesce(max(position), 0) + 1 from public.creator_store_items where store_id = sid));
  insert into public.creator_store_items (store_id, product_id, markup_pct, note, position)
  values (sid, p_product_id, round(m, 2), nullif(left(btrim(coalesce(p_note, '')), 140), ''), pos)
  on conflict (store_id, product_id) do update set markup_pct = excluded.markup_pct, note = excluded.note,
    position = coalesce(p_position, creator_store_items.position);
  update public.creator_stores set updated_at = now() where id = sid;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.my_store_item_put(bigint, numeric, text, int) from public;
grant execute on function public.my_store_item_put(bigint, numeric, text, int) to authenticated;

create or replace function public.my_store_item_remove(p_product_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid := (select id from public.creator_stores where creator_id = public.current_creator_id());
begin
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  delete from public.creator_store_items where store_id = sid and product_id = p_product_id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.my_store_item_remove(bigint) from public;
grant execute on function public.my_store_item_remove(bigint) to authenticated;

create or replace function public.my_store_order(p_ids bigint[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid := (select id from public.creator_stores where creator_id = public.current_creator_id()); i int;
begin
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  for i in 1 .. coalesce(array_length(p_ids, 1), 0) loop
    update public.creator_store_items set position = i where store_id = sid and product_id = p_ids[i];
  end loop;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.my_store_order(bigint[]) from public;
grant execute on function public.my_store_order(bigint[]) to authenticated;

-- What a creator can add: active SORA products that stores may sell, with each one's margin and room to price up.
create or replace function public.store_pickable_products()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.current_creator_id() is null then return jsonb_build_object('ok', false, 'reason', 'not_a_creator'); end if;
  return jsonb_build_object('ok', true, 'items', (select coalesce(jsonb_agg(jsonb_build_object(
      'product_id', p.id, 'key', coalesce(p.biosash_id::text, p.id::text), 'margin_pct', public.store_margin(p.id),
      'max_markup', public.store_effective_markup(1000, p.id)) order by p.sort_order, p.id), '[]')
    from public.products p where p.is_active and public.store_enabled(p.id) and public.store_base_price(p) > 0));
end;
$$;
revoke all on function public.store_pickable_products() from public;
grant execute on function public.store_pickable_products() to authenticated;

create or replace function public.my_product_request(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.current_creator_id(); pr numeric; mr numeric;
begin
  if cid is null then return jsonb_build_object('ok', false, 'reason', 'not_a_creator'); end if;
  if length(btrim(coalesce(p->>'name', ''))) not between 2 and 120 then return jsonb_build_object('ok', false, 'reason', 'name'); end if;
  begin pr := (p->>'price')::numeric; mr := (p->>'mrp')::numeric; exception when others then return jsonb_build_object('ok', false, 'reason', 'price'); end;
  if pr is null or mr is null or pr <= 0 or mr < pr or mr > 1000000 then return jsonb_build_object('ok', false, 'reason', 'price'); end if;
  if coalesce(btrim(p->>'link'), '') = '' and coalesce(btrim(p->>'image_url'), '') = '' then return jsonb_build_object('ok', false, 'reason', 'link'); end if;
  if (select count(*) from public.creator_product_requests where creator_id = cid and status = 'pending') >= 10 then
    return jsonb_build_object('ok', false, 'reason', 'full');
  end if;
  insert into public.creator_product_requests (creator_id, name, brand, category, description, price, mrp, link, image_url, licences)
  values (cid, btrim(p->>'name'), nullif(left(btrim(coalesce(p->>'brand', '')), 80), ''), nullif(left(btrim(coalesce(p->>'category', '')), 60), ''),
    nullif(left(btrim(coalesce(p->>'description', '')), 1500), ''), pr, mr, nullif(left(btrim(coalesce(p->>'link', '')), 400), ''),
    nullif(left(btrim(coalesce(p->>'image_url', '')), 400), ''), nullif(left(btrim(coalesce(p->>'licences', '')), 300), ''));
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.my_product_request(jsonb) from public;
grant execute on function public.my_product_request(jsonb) to authenticated;

create or replace function public.my_product_requests()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'brand', brand, 'price', price, 'mrp', mrp, 'status', status,
    'admin_note', admin_note, 'created_at', created_at) order by created_at desc), '[]')
  from public.creator_product_requests where creator_id = public.current_creator_id();
$$;
revoke all on function public.my_product_requests() from public;
grant execute on function public.my_product_requests() to authenticated;

-- ---------- public: a live store ----------
create or replace function public.store_public(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s record; c record;
begin
  select * into s from public.creator_stores where slug = lower(btrim(coalesce(p_slug, '')));
  if not found or s.status <> 'live' or s.admin_hold then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  select display_name, status into c from public.creator_partners where id = s.creator_id;
  if c.status <> 'active' then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  return jsonb_build_object('ok', true, 'store', jsonb_build_object('slug', s.slug, 'title', s.title, 'tagline', s.tagline, 'bio', s.bio,
      'theme', s.theme, 'layout', s.layout, 'creator', c.display_name),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('product_id', i.product_id, 'key', coalesce(p.biosash_id::text, p.id::text),
        'markup_pct', public.store_effective_markup(i.markup_pct, i.product_id), 'note', i.note, 'position', i.position)
        order by i.position, i.added_at), '[]')
      from public.creator_store_items i join public.products p on p.id = i.product_id
      where i.store_id = s.id and p.is_active and public.store_enabled(i.product_id)));
end;
$$;
revoke all on function public.store_public(text) from public;
grant execute on function public.store_public(text) to anon, authenticated;

-- ---------- for the checkout server (service role only) ----------
-- A live store's terms for the products in a basket: the effective markup and the margin of each.
create or replace function public.store_checkout_terms(p_slug text, p_product_ids bigint[])
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s record; c record;
begin
  select * into s from public.creator_stores where slug = lower(btrim(coalesce(p_slug, '')));
  if not found or s.status <> 'live' or s.admin_hold then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  select id, user_id, status into c from public.creator_partners where id = s.creator_id;
  if c.status <> 'active' then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  return jsonb_build_object('ok', true, 'store_id', s.id, 'creator_id', c.id, 'creator_user_id', c.user_id,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('product_id', i.product_id,
        'markup_pct', public.store_effective_markup(i.markup_pct, i.product_id), 'margin_pct', public.store_margin(i.product_id))), '[]')
      from public.creator_store_items i join public.products p on p.id = i.product_id
      where i.store_id = s.id and i.product_id = any(coalesce(p_product_ids, '{}')) and p.is_active and public.store_enabled(i.product_id)));
end;
$$;
revoke all on function public.store_checkout_terms(text, bigint[]) from public, anon, authenticated;
grant execute on function public.store_checkout_terms(text, bigint[]) to service_role;

-- Record a store sale as the store owner's conversion, with the rate the server worked out from the order's lines.
-- One conversion per order (as before); a store owner buying from their own store earns nothing (self_referral).
create or replace function public.record_store_conversion(p_order_id uuid, p_order_number text, p_store_id uuid, p_user_id uuid,
  p_totals jsonb, p_items jsonb, p_rate numeric)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare s record; c record; v_conv_id uuid; v_elig numeric; v_self boolean; it jsonb; v_rate numeric;
begin
  select id into v_conv_id from public.creator_conversions where order_id = p_order_id;
  if v_conv_id is not null then return jsonb_build_object('ok', true, 'duplicate', true, 'conversion_id', v_conv_id); end if;
  select * into s from public.creator_stores where id = p_store_id;
  if not found then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  select id, user_id, status into c from public.creator_partners where id = s.creator_id;
  if c.status <> 'active' then return jsonb_build_object('ok', false, 'reason', 'not_active'); end if;
  v_rate := least(greatest(coalesce(p_rate, 0), 0), 20);
  v_elig := coalesce((p_totals->>'eligible_sales')::numeric, 0);
  v_self := c.user_id is not null and p_user_id is not null and c.user_id = p_user_id;
  insert into public.creator_conversions (order_id, order_number, creator_id, customer_user_id, matched_code, attribution_model,
    status, gross_item_sales, discounts, tax, shipping, eligible_sales, eligible_sales_original, source, store_id, rate_override)
  values (p_order_id, p_order_number, c.id, p_user_id, 'store:' || s.slug, 'store',
    case when v_self then 'self_referral' else 'pending' end,
    coalesce((p_totals->>'gross_item_sales')::numeric, 0), coalesce((p_totals->>'discounts')::numeric, 0),
    coalesce((p_totals->>'tax')::numeric, 0), coalesce((p_totals->>'shipping')::numeric, 0),
    case when v_self then 0 else v_elig end, case when v_self then 0 else v_elig end, 'store', s.id, v_rate)
  on conflict (order_id) do nothing
  returning id into v_conv_id;
  if v_conv_id is null then
    select id into v_conv_id from public.creator_conversions where order_id = p_order_id;
    return jsonb_build_object('ok', true, 'duplicate', true, 'conversion_id', v_conv_id);
  end if;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    insert into public.creator_conversion_items (conversion_id, order_item_index, product_id, variant_id,
      product_name_snapshot, variant_label_snapshot, quantity, unit_price, line_amount, eligible_amount)
    values (v_conv_id, (it->>'order_item_index')::int, it->>'product_id', it->>'variant_id', it->>'product_name', it->>'variant_label',
      coalesce((it->>'quantity')::int, 0), coalesce((it->>'unit_price')::numeric, 0), coalesce((it->>'line_amount')::numeric, 0),
      case when v_self then 0 else coalesce((it->>'eligible_amount')::numeric, 0) end);
  end loop;
  insert into public.creator_conversion_audit (conversion_id, order_id, from_status, to_status, eligible_delta, reason)
  values (v_conv_id, p_order_id, null, case when v_self then 'self_referral' else 'pending' end, case when v_self then 0 else v_elig end, 'store_sale');
  return jsonb_build_object('ok', true, 'conversion_id', v_conv_id, 'self_referral', v_self, 'rate', v_rate);
end;
$$;
revoke all on function public.record_store_conversion(uuid, text, uuid, uuid, jsonb, jsonb, numeric) from public, anon, authenticated;
grant execute on function public.record_store_conversion(uuid, text, uuid, uuid, jsonb, jsonb, numeric) to service_role;

-- ---------- admin ----------
create or replace function public.admin_stores()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return jsonb_build_object('config', public.store_config(), 'stores', (select coalesce(jsonb_agg(r order by r.created_at desc), '[]') from (
    select s.id, s.slug, s.title, s.theme, s.layout, s.status, s.admin_hold, s.admin_note, s.created_at, s.published_at,
           c.display_name as creator, c.email, c.status as creator_status,
           (select count(*) from public.creator_store_items i where i.store_id = s.id) as items,
           (select count(*) from public.creator_conversions v where v.store_id = s.id and v.status in ('pending', 'eligible')) as orders,
           (select coalesce(sum(v.gross_item_sales), 0) from public.creator_conversions v where v.store_id = s.id and v.status = 'eligible') as sales,
           (select coalesce(sum(l.amount), 0) from public.creator_commission_ledger l join public.creator_conversions v on v.id = l.conversion_id
             where v.store_id = s.id and l.type = 'commission' and l.status <> 'reversed') as earned
    from public.creator_stores s join public.creator_partners c on c.id = s.creator_id) r));
end;
$$;
revoke all on function public.admin_stores() from public;
grant execute on function public.admin_stores() to authenticated;

create or replace function public.admin_store_items(p_store_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('product_id', i.product_id, 'name', p.name, 'markup_pct', i.markup_pct,
      'effective_markup', public.store_effective_markup(i.markup_pct, i.product_id), 'margin_pct', public.store_margin(i.product_id),
      'base', public.store_base_price(p), 'mrp', p.original_price, 'note', i.note) order by i.position), '[]')
    from public.creator_store_items i join public.products p on p.id = i.product_id where i.store_id = p_store_id);
end;
$$;
revoke all on function public.admin_store_items(uuid) from public;
grant execute on function public.admin_store_items(uuid) to authenticated;

-- hold (needs a note) / release / note / unpublish / remove_item (p_value = product id).
create or replace function public.admin_store_manage(p_store_id uuid, p_action text, p_value text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s record; note text := left(btrim(coalesce(p_value, '')), 300);
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  select * into s from public.creator_stores where id = p_store_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  if p_action = 'hold' then
    if length(note) < 3 then return jsonb_build_object('ok', false, 'reason', 'note'); end if;
    update public.creator_stores set admin_hold = true, admin_note = note, updated_at = now() where id = s.id;
  elsif p_action = 'release' then
    update public.creator_stores set admin_hold = false, updated_at = now() where id = s.id;
  elsif p_action = 'note' then
    update public.creator_stores set admin_note = nullif(note, ''), updated_at = now() where id = s.id;
  elsif p_action = 'unpublish' then
    update public.creator_stores set status = 'draft', updated_at = now() where id = s.id;
  elsif p_action = 'remove_item' then
    delete from public.creator_store_items where store_id = s.id and product_id = (case when p_value ~ '^\d+$' then p_value::bigint end);
  else
    return jsonb_build_object('ok', false, 'reason', 'action');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_store_manage(uuid, text, text) from public;
grant execute on function public.admin_store_manage(uuid, text, text) to authenticated;

create or replace function public.admin_store_terms()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('product_id', p.id, 'name', p.name, 'brand', coalesce(p.brand, ''), 'category', p.category,
      'active', p.is_active, 'base', public.store_base_price(p), 'mrp', p.original_price, 'margin_pct', public.store_margin(p.id),
      'enabled', public.store_enabled(p.id), 'max_markup', public.store_effective_markup(1000, p.id),
      'in_stores', (select count(*) from public.creator_store_items i where i.product_id = p.id)) order by p.brand nulls last, p.name), '[]')
    from public.products p);
end;
$$;
revoke all on function public.admin_store_terms() from public;
grant execute on function public.admin_store_terms() to authenticated;

-- Set margin and/or on-off for many products at once. A lower room to price up trims stored markups to fit.
create or replace function public.admin_store_terms_set(p_product_ids bigint[], p_margin numeric default null, p_enabled boolean default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  if p_margin is not null and (p_margin < 15 or p_margin > 20) then return jsonb_build_object('ok', false, 'reason', 'margin'); end if;
  insert into public.product_store_terms (product_id, margin_pct, enabled, updated_at, updated_by)
  select id, coalesce(p_margin, public.store_margin(id)), coalesce(p_enabled, public.store_enabled(id)), now(), auth.uid()
    from public.products where id = any(coalesce(p_product_ids, '{}'))
  on conflict (product_id) do update set margin_pct = excluded.margin_pct, enabled = excluded.enabled, updated_at = now(), updated_by = auth.uid();
  get diagnostics n = row_count;
  update public.creator_store_items set markup_pct = least(markup_pct, greatest(0, 20 - public.store_margin(product_id)))
   where product_id = any(coalesce(p_product_ids, '{}'));
  return jsonb_build_object('ok', true, 'updated', n);
end;
$$;
revoke all on function public.admin_store_terms_set(bigint[], numeric, boolean) from public;
grant execute on function public.admin_store_terms_set(bigint[], numeric, boolean) to authenticated;

create or replace function public.admin_store_config_set(p_open boolean, p_themes text[], p_layouts text[])
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  if coalesce(array_length(p_themes, 1), 0) < 1 or coalesce(array_length(p_layouts, 1), 0) < 1 then return jsonb_build_object('ok', false, 'reason', 'empty'); end if;
  insert into public.site_settings (key, value) values ('creator_store', jsonb_build_object('open', coalesce(p_open, true),
      'themes', to_jsonb(p_themes), 'layouts', to_jsonb(p_layouts)))
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_store_config_set(boolean, text[], text[]) from public;
grant execute on function public.admin_store_config_set(boolean, text[], text[]) to authenticated;

create or replace function public.admin_product_requests()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'creator', c.display_name, 'email', c.email, 'name', r.name, 'brand', r.brand,
      'category', r.category, 'description', r.description, 'price', r.price, 'mrp', r.mrp, 'link', r.link, 'image_url', r.image_url,
      'licences', r.licences, 'status', r.status, 'admin_note', r.admin_note, 'created_at', r.created_at, 'decided_at', r.decided_at)
      order by r.status = 'pending' desc, r.created_at desc), '[]')
    from public.creator_product_requests r join public.creator_partners c on c.id = r.creator_id);
end;
$$;
revoke all on function public.admin_product_requests() from public;
grant execute on function public.admin_product_requests() to authenticated;

create or replace function public.admin_product_request_decide(p_id bigint, p_status text, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  if p_status not in ('pending', 'approved', 'rejected') then return jsonb_build_object('ok', false, 'reason', 'status'); end if;
  if p_status = 'rejected' and length(btrim(coalesce(p_note, ''))) < 3 then return jsonb_build_object('ok', false, 'reason', 'note'); end if;
  update public.creator_product_requests set status = p_status, admin_note = nullif(left(btrim(coalesce(p_note, '')), 300), ''),
    decided_at = case when p_status = 'pending' then null else now() end where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_product_request_decide(bigint, text, text) from public;
grant execute on function public.admin_product_request_decide(bigint, text, text) to authenticated;

-- ---------- the commission trigger: a store sale's own rate (copied from 0031 with the rate_override branch) ----------
create or replace function public.creator_conversion_commission_sync()
returns trigger language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_rate   numeric;
  v_amount numeric;
  v_hold   int;
  v_ccl    public.creator_commission_ledger%rowtype;
  v_bucket text;
  v_delta  numeric;
  v_tier   jsonb;
  v_lifetime numeric;
  v_delivered timestamptz;
begin
  -- EARN: on transition into 'eligible', create exactly one commission entry.
  if new.status = 'eligible' and (tg_op = 'INSERT' or old.status is distinct from 'eligible') then
    if not exists (select 1 from public.creator_commission_ledger where conversion_id = new.id and type = 'commission') then
      -- 0031 RATE: the tier the creator has EARNED on confirmed lifetime sales
      -- at this moment. Snapshotted on the row; a later tier change never
      -- touches it. A campaign override still wins outright; the creator's
      -- default_commission_rate acts as a floor so a negotiated rate above
      -- the ladder is honoured.
      v_lifetime := public.creator_confirmed_sales_total(new.creator_id);
      v_tier := public.creator_tier_for_sales(v_lifetime);
      -- 0062: a SORA Store sale carries its own rate (store margin + the creator's markup, worked out by the server
      -- from the order's own lines, capped at 20%); the ladder doesn't apply to it.
      if new.rate_override is not null then
        v_rate := least(greatest(new.rate_override, 0), 20);
      else
      select coalesce(
               (select commission_rate_override from public.creator_campaigns where id = new.campaign_id),
               greatest(coalesce((v_tier->>'rate')::numeric, 0),
                        coalesce((select default_commission_rate from public.creator_partners where id = new.creator_id), 0)),
               0)
        into v_rate;
      end if;
      v_hold := coalesce((public.creator_payout_config()->>'settlement_hold_days')::int, 7);
      v_amount := round(coalesce(new.eligible_sales,0) * v_rate / 100.0, 2);
      -- 0031 MATURITY: confirmation is hold days after DELIVERY, so the row
      -- has no available_at until the order is marked delivered (the orders
      -- trigger below fills it in). An order already delivered gets it now.
      select delivered_at into v_delivered from public.orders where id = new.order_id;
      insert into public.creator_commission_ledger (
        creator_id, conversion_id, order_id, type, status, amount, currency,
        commission_rate, eligible_sales, available_at, metadata
      ) values (
        new.creator_id, new.id, new.order_id, 'commission', 'held', v_amount, coalesce(new.currency,'INR'),
        v_rate, new.eligible_sales,
        case when v_delivered is not null then v_delivered + make_interval(days => v_hold) else null end,
        jsonb_build_object('source','conversion_eligible',
          'tier_level', (v_tier->>'level')::int, 'tier_rank', v_tier->>'rank', 'tier_rate', (v_tier->>'rate')::numeric,
          'lifetime_confirmed_sales_at_earn', v_lifetime)
      );
    end if;
  end if;

  -- REVERSE: eligible_sales dropped (refund/partial) on a conversion that has a
  -- commission. Reverse the delta at the ORIGINAL snapshot rate, into the same
  -- bucket the money currently sits in (held/available); if already reserved or
  -- paid, book the reversal as an available debt (offsets future earnings).
  if tg_op = 'UPDATE' and coalesce(new.eligible_sales,0) < coalesce(old.eligible_sales,0) then
    select * into v_ccl from public.creator_commission_ledger where conversion_id = new.id and type = 'commission';
    if found then
      v_delta := round((coalesce(old.eligible_sales,0) - coalesce(new.eligible_sales,0)) * coalesce(v_ccl.commission_rate,0) / 100.0, 2);
      if v_delta > 0 then
        v_bucket := case when v_ccl.status in ('held') then 'held' else 'available' end;
        -- 0031: a held reversal matures WITH its commission. Without this it
        -- had no available_at, never left 'held', and was never deducted.
        insert into public.creator_commission_ledger (
          creator_id, conversion_id, order_id, type, status, amount, currency,
          commission_rate, eligible_sales, available_at, metadata
        ) values (
          v_ccl.creator_id, new.id, new.order_id, 'reversal', v_bucket, -v_delta, v_ccl.currency,
          v_ccl.commission_rate, new.eligible_sales,
          case when v_bucket = 'held' then v_ccl.available_at else null end,
          jsonb_build_object('reason','conversion_refund','from_eligible',old.eligible_sales,'to_eligible',new.eligible_sales)
        );
      end if;
    end if;
  end if;

  -- Full cancel/reversal that wasn't a numeric drop: mark commission reversed.
  if tg_op = 'UPDATE' and new.status in ('cancelled','reversed') and old.status not in ('cancelled','reversed') then
    update public.creator_commission_ledger
      set status = 'reversed'
      where conversion_id = new.id and type = 'commission' and status in ('held','available');
  end if;

  return new;
end $$;
