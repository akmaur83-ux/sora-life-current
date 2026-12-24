-- Undo 0082. The counts are lost; sales, prices, commissions and visits per day are untouched.
drop trigger if exists store_paid_tell on public.orders; drop trigger if exists store_sale_tell on public.creator_conversions;
drop function if exists public.store_paid_tell_trg(); drop function if exists public.store_sale_tell_trg(); drop function if exists public.store_tell_owner(uuid);
drop function if exists public.my_shop_traffic(int); drop function if exists public.my_shop_shared(text); drop function if exists public.shop_count(text, text, text);
drop table if exists public.creator_store_counts;
create or replace function public.shop_visit(p_slug text)
returns void language sql security definer set search_path = public as $$
  insert into public.creator_store_visits (store_id, day, views) select (public.shop_live(p_slug)).id, (now() at time zone 'Asia/Kolkata')::date, 1 where (public.shop_live(p_slug)).id is not null
  on conflict (store_id, day) do update set views = least(1000000, creator_store_visits.views + 1) $$;
delete from public.email_log where kind = 'store_sale';
alter table public.email_log drop constraint if exists email_log_kind_check;
alter table public.email_log add constraint email_log_kind_check check (kind in ('welcome', 'weekly', 'order_confirmed', 'order_shipped', 'order_delivered', 'test'));
