-- ============================================================
-- 0065 (2026-12-19, owner: "admin mein yeh system bnao ki jo bhi account ho unsab ki details sab waha show ho
-- taki record rhe"). Admin → Customers: every account on the site with what we know about it, and one
-- customer in full. Read-only, admin-only (is_sora_admin), nothing here changes an account.
-- ============================================================

-- Every account, newest first.
create or replace function public.admin_customers()
returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return (select coalesce(jsonb_agg(r order by r.created_at desc), '[]'::jsonb) from (
    select
      u.id, u.email, u.created_at, u.last_sign_in_at, (u.email_confirmed_at is not null) as email_confirmed,
      coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), nullif(u.raw_user_meta_data->>'name', ''),
               nullif(trim(coalesce(a.first_name, '') || ' ' || coalesce(a.last_name, '')), '')) as name,
      coalesce(nullif(u.phone, ''), a.phone) as phone,
      a.city, a.state, a.pin,
      coalesce(u.raw_app_meta_data->>'provider', 'email') as provider,
      coalesce(o.orders, 0) as orders, coalesce(o.placed, 0) as placed, coalesce(o.paid, 0) as paid_rupees, o.last_order,
      m.tier as membership, m.status as membership_status, m.expires_at as membership_ends,
      public.sora_points_balance(u.id) as points,
      cp.creator_code, cp.status as creator_status,
      coalesce(w.n, 0) as wishlist,
      exists (select 1 from public.newsletter_subscribers n where lower(n.email) = lower(u.email) and n.unsubscribed_at is null) as newsletter
    from auth.users u
    left join lateral (select first_name, last_name, phone, city, state, pin from public.customer_addresses ca
                        where ca.user_id = u.id order by ca.is_default desc, ca.updated_at desc limit 1) a on true
    left join lateral (select count(*) as orders,
                              count(*) filter (where payment_status = 'paid' or payment_method = 'cod') as placed,
                              round(coalesce(sum(amount_paise) filter (where payment_status = 'paid'), 0) / 100.0) as paid,
                              max(created_at) as last_order
                         from public.orders where user_id = u.id) o on true
    left join public.membership_members m on m.user_id = u.id
    left join public.creator_partners cp on cp.user_id = u.id
    left join lateral (select count(*) as n from public.customer_wishlist cw where cw.user_id = u.id) w on true
  ) r);
end;
$$;
revoke all on function public.admin_customers() from public, anon;
grant execute on function public.admin_customers() to authenticated;

-- One customer in full: addresses, orders, points history.
create or replace function public.admin_customer_detail(p_user uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return jsonb_build_object(
    'addresses', (select coalesce(jsonb_agg(to_jsonb(a) - 'user_id' order by a.is_default desc, a.updated_at desc), '[]'::jsonb)
                    from public.customer_addresses a where a.user_id = p_user),
    'orders', (select coalesce(jsonb_agg(jsonb_build_object(
                  'order_number', o.order_number, 'created_at', o.created_at, 'amount', o.amount_paise / 100.0,
                  'payment_method', o.payment_method, 'payment_status', o.payment_status,
                  'fulfillment_status', o.fulfillment_status, 'items', jsonb_array_length(coalesce(o.items, '[]'::jsonb)),
                  'points', o.billing->'points'->'used') order by o.created_at desc), '[]'::jsonb)
                 from public.orders o where o.user_id = p_user),
    'points', (select coalesce(jsonb_agg(jsonb_build_object('delta', l.delta, 'kind', l.kind, 'note', l.note, 'created_at', l.created_at)
                  order by l.created_at desc), '[]'::jsonb)
                 from (select * from public.sora_points_ledger where user_id = p_user order by created_at desc limit 100) l));
end;
$$;
revoke all on function public.admin_customer_detail(uuid) from public, anon;
grant execute on function public.admin_customer_detail(uuid) to authenticated;
