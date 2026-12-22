-- 0075: the owner sees SORA's margin on each chosen product, so the dashboard can say what a sale earns. Only my_shop() changes (0074's, plus 'margin').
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
    'goods', (select coalesce(jsonb_agg(public.shop_good_json(q) || jsonb_build_object('margin', q.margin)), '[]') from (select * from public.shop_goods(s.id) where chosen order by pos, created_at limit 500) q),
    'goods_n', (select count(*) from public.creator_store_goods g where g.store_id = s.id));
end; $$;
