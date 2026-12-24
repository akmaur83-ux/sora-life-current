-- 0082: helping a store sell (owner, 2026-12-24: "kro charo"). Four things, none of which touches a price, a rate or a payout:
--   1. creator_store_counts: per day, where visits came from, which products were opened and put in a cart, and when the
--      owner shared. Counts only: no visitor, no address, no device is stored.
--   2. shop_count (shoppers), my_shop_shared and my_shop_traffic (the owner). The owner's own visits no longer count.
--   3. The owner is told about a sale, in the bell and by email, once the order is real (cash on delivery, or paid).
--      Two after-triggers read the sale that shop_sale() already recorded. A failure in them can never stop an order.
--   4. email_log learns one more kind, store_sale.
create table if not exists public.creator_store_counts (
  store_id uuid not null references public.creator_stores(id) on delete cascade,
  day      date not null,
  kind     text not null check (kind in ('visit', 'view', 'cart', 'share')),
  key      text not null check (length(key) between 1 and 60),
  n        int not null default 0,
  primary key (store_id, day, kind, key)
);
alter table public.creator_store_counts enable row level security;
revoke all on public.creator_store_counts from anon, authenticated;

-- The owner looking at their own store is not a visitor.
create or replace function public.shop_visit(p_slug text)
returns void language sql security definer set search_path = public as $$
  insert into public.creator_store_visits (store_id, day, views)
  select s.id, (now() at time zone 'Asia/Kolkata')::date, 1 from public.shop_live(p_slug) s where s.id is not null and s.creator_id is distinct from public.current_creator_id()
  on conflict (store_id, day) do update set views = least(1000000, creator_store_visits.views + 1) $$;

-- One count: 'visit' with a source from the list, or 'view' / 'cart' with a product the store really sells ("f/its-link").
create or replace function public.shop_count(p_slug text, p_kind text, p_key text)
returns void language plpgsql security definer set search_path = public as $$
declare s public.creator_stores := public.shop_live(p_slug); k text;
begin
  if s.id is null or s.creator_id is not distinct from public.current_creator_id() then return; end if;
  if p_kind = 'visit' then
    k := case when p_key in ('whatsapp', 'instagram', 'facebook', 'youtube', 'qr', 'link', 'search', 'sora', 'direct', 'other') then p_key end;
  elsif p_kind in ('view', 'cart') and p_key ~ '^[wfh]/[^/]{1,200}$' then
    select v.ref into k from public.shop_products v where v.kind = left(p_key, 1) and v.slug = substr(p_key, 3) and v.enabled
       and (s.sell_all or exists (select 1 from public.creator_store_goods g where g.store_id = s.id and g.ref = v.ref)) limit 1;
  end if;
  if k is null then return; end if;
  insert into public.creator_store_counts as c (store_id, day, kind, key, n) values (s.id, (now() at time zone 'Asia/Kolkata')::date, p_kind, k, 1)
  on conflict (store_id, day, kind, key) do update set n = least(1000000, c.n + 1);
end; $$;

create or replace function public.my_shop_shared(p_via text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid := public.my_shop_id();
begin
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  if p_via is null or p_via not in ('whatsapp', 'instagram', 'link', 'picture') then return jsonb_build_object('ok', false, 'reason', 'server'); end if;
  insert into public.creator_store_counts as c (store_id, day, kind, key, n) values (sid, (now() at time zone 'Asia/Kolkata')::date, 'share', p_via, 1)
  on conflict (store_id, day, kind, key) do update set n = least(1000, c.n + 1);
  return jsonb_build_object('ok', true);
end; $$;

create or replace function public.my_shop_traffic(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare sid uuid := public.my_shop_id(); today date := (now() at time zone 'Asia/Kolkata')::date; d0 date := (now() at time zone 'Asia/Kolkata')::date - (least(90, greatest(1, coalesce(p_days, 30))) - 1);
begin
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'no_store'); end if;
  return jsonb_build_object('ok', true,
    'sources', (select coalesce(jsonb_agg(jsonb_build_object('key', q.key, 'n', q.n) order by q.n desc, q.key), '[]') from (select key, sum(n) n from public.creator_store_counts where store_id = sid and kind = 'visit' and day >= d0 group by key) q),
    'views', (select coalesce(sum(n), 0) from public.creator_store_counts where store_id = sid and kind = 'view' and day >= d0),
    'carts', (select coalesce(sum(n), 0) from public.creator_store_counts where store_id = sid and kind = 'cart' and day >= d0),
    'orders', (select count(*) from public.creator_conversions where store_id = sid and status in ('pending', 'eligible') and (created_at at time zone 'Asia/Kolkata')::date >= d0),
    'products', (select coalesce(jsonb_agg(jsonb_build_object('ref', q.ref, 'name', q.name, 'image', q.image, 'views', q.v, 'carts', q.c) order by q.c desc, q.v desc, q.name), '[]') from (
       select v.ref, v.name, v.image, sum(c.n) filter (where c.kind = 'view') v, sum(c.n) filter (where c.kind = 'cart') c from public.creator_store_counts c join public.shop_products v on v.ref = c.key
        where c.store_id = sid and c.kind in ('view', 'cart') and c.day >= d0 group by v.ref, v.name, v.image order by coalesce(sum(c.n) filter (where c.kind = 'cart'), 0) desc, sum(c.n) desc limit 8) q),
    'share_days', (select count(distinct day) from public.creator_store_counts where store_id = sid and kind = 'share' and day > today - 7),
    'shared_today', exists (select 1 from public.creator_store_counts where store_id = sid and kind = 'share' and day = today),
    'shared_ever', exists (select 1 from public.creator_store_counts where store_id = sid and kind = 'share'));
end; $$;

-- ---------- telling the owner about a sale ----------
create or replace function public.store_tell_owner(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare c record; what text; earn numeric; told boolean;
begin
  select v.id, v.order_number, v.status, v.eligible_sales, v.rate_override, p.user_id, s.title, o.payment_method, o.payment_status into c
    from public.creator_conversions v join public.creator_stores s on s.id = v.store_id join public.creator_partners p on p.id = v.creator_id join public.orders o on o.id = v.order_id
   where v.order_id = p_order and v.store_id is not null;
  if not found or c.user_id is null or c.status not in ('pending', 'eligible') or not (coalesce(c.payment_method, '') = 'cod' or coalesce(c.payment_status, '') = 'paid') then return; end if;
  select string_agg(q.t, ', ') into what from (select i.product_name_snapshot || case when i.quantity > 1 then ' × ' || i.quantity else '' end as t from public.creator_conversion_items i where i.conversion_id = c.id order by i.order_item_index limit 3) q;
  earn := round(coalesce(c.eligible_sales, 0) * coalesce(c.rate_override, 0) / 100, 2);
  told := public.notify_user(c.user_id, 'store_sale', 'New order in ' || left(c.title, 60),
    coalesce(left(what, 220) || '. ', '') || 'You earn about ₹' || trim(to_char(earn, 'FM99999990.00')) || ' once the return window closes.', '/stores/my/orders', 'order:' || p_order || ':store_sale');
  if told then perform public.email_ping('/api/email/store', jsonb_build_object('order_id', p_order)); end if;
end; $$;
revoke all on function public.store_tell_owner(uuid) from public, anon, authenticated;

create or replace function public.store_sale_tell_trg()
returns trigger language plpgsql security definer set search_path = public as $$
begin begin if new.store_id is not null then perform public.store_tell_owner(new.order_id); end if; exception when others then null; end; return null; end; $$;
-- shop_sale() writes the sale, then sets its rate: the rate being set is the moment the earning is known.
drop trigger if exists store_sale_tell on public.creator_conversions;
create trigger store_sale_tell after update of rate_override on public.creator_conversions for each row execute function public.store_sale_tell_trg();

create or replace function public.store_paid_tell_trg()
returns trigger language plpgsql security definer set search_path = public as $$
begin begin if new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then perform public.store_tell_owner(new.id); end if; exception when others then null; end; return null; end; $$;
drop trigger if exists store_paid_tell on public.orders;
create trigger store_paid_tell after update of payment_status on public.orders for each row execute function public.store_paid_tell_trg();

alter table public.email_log drop constraint if exists email_log_kind_check;
alter table public.email_log add constraint email_log_kind_check check (kind in ('welcome', 'weekly', 'order_confirmed', 'order_shipped', 'order_delivered', 'store_sale', 'test'));

revoke all on function public.shop_count(text, text, text) from public; grant execute on function public.shop_count(text, text, text) to anon, authenticated;
do $$ declare f text; begin foreach f in array array['my_shop_shared(text)', 'my_shop_traffic(int)'] loop
  execute format('revoke all on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop; end $$;
select 'Store growth ready.' as status;
