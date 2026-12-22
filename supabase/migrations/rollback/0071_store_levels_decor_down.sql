-- Rollback of 0071 (SORA Store levels and decorations).
-- Points already spent on stores stay spent: their ledger lines are kept and relabelled 'adjust' (same delta, same note),
-- so every member's balance is exactly what it was. Then the 0062 store_public and the 0063 my_points_ledger come back.
begin;
drop function if exists public.my_store_dress(jsonb, bigint[]);
drop function if exists public.my_store_buy(text);
drop function if exists public.my_store_decor();
drop function if exists public.store_window_shown(uuid, bigint[]);
drop function if exists public.store_decor_shown(uuid, jsonb);
drop function if exists public.store_decor_catalog();
drop function if exists public.store_decor_rare_now();
drop function if exists public.store_decor_week_start();
drop function if exists public.store_level_rank(text);
drop table if exists public.creator_store_decor_owned;
drop table if exists public.store_decor_items;
alter table public.creator_stores drop constraint if exists creator_stores_window_ck;
alter table public.creator_stores drop constraint if exists creator_stores_level_ck;
alter table public.creator_stores drop column if exists window_ids;
alter table public.creator_stores drop column if exists decor;
alter table public.creator_stores drop column if exists level;
update public.sora_points_ledger set kind = 'adjust' where kind = 'decor';
alter table public.sora_points_ledger drop constraint if exists sora_points_ledger_kind_check;
alter table public.sora_points_ledger add constraint sora_points_ledger_kind_check
  check (kind in ('join', 'bonus', 'adjust', 'redeem', 'refund', 'expire'));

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
commit;
\echo 'Now re-run 0063_wallet_records.sql to restore my_points_ledger() without the store total.'
