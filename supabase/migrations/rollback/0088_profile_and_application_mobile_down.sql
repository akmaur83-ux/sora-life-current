-- Undo 0088: back to 0085's functions; admin_customers loses the profile number.
create or replace function public.join_membership_waitlist(p_tier text, p_name text, p_contact text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c text := lower(btrim(coalesce(p_contact, '')));
  n text := btrim(coalesce(p_name, ''));
  digits text := regexp_replace(c, '[^0-9]', '', 'g');
  me uuid := auth.uid();
  r record;
begin
  if me is null then return jsonb_build_object('ok', false, 'reason', 'signin'); end if;
  if p_tier not in ('silver', 'gold', 'platinum', 'royal') then return jsonb_build_object('ok', false, 'reason', 'tier'); end if;
  if length(n) < 1 or length(n) > 80 then return jsonb_build_object('ok', false, 'reason', 'name'); end if;
  if c ~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' and length(c) <= 120 then
    null;
  elsif length(digits) between 10 and 13 and c !~ '[a-z]' then
    c := right(digits, 10);
  else
    return jsonb_build_object('ok', false, 'reason', 'contact');
  end if;
  select tier into r from public.membership_waitlist where contact = c and status = 'selected' limit 1;
  if found then return jsonb_build_object('ok', false, 'reason', 'member', 'tier', r.tier); end if;
  select tier into r from public.membership_waitlist where (contact = c or user_id = me) and status = 'pending' limit 1;
  if found then
    if r.tier = p_tier then return jsonb_build_object('ok', true, 'already', true, 'tier', r.tier); end if;
    return jsonb_build_object('ok', false, 'reason', 'pending', 'tier', r.tier);
  end if;
  if exists (select 1 from public.membership_waitlist where contact = c and tier = p_tier and status = 'rejected') then
    return jsonb_build_object('ok', false, 'reason', 'rejected', 'tier', p_tier);
  end if;
  insert into public.membership_waitlist (tier, name, contact, user_id, status)
  values (p_tier, left(n, 80), c, me, 'pending')
  on conflict (contact, tier) do nothing;
  return jsonb_build_object('ok', true, 'tier', p_tier);
end;
$$;
create or replace function public.membership_waitlist_admin()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return jsonb_build_object(
    'counts', (select coalesce(jsonb_object_agg(tier, n), '{}') from (select tier, count(*) n from public.membership_waitlist group by tier) x),
    'seats', public.membership_seats(),
    'rows', (select coalesce(jsonb_agg(r order by r.created_at desc), '[]') from (
      select w.id, w.created_at, w.tier, w.name, w.contact, w.status, w.decided_at, (u.id is not null) as has_account,
             coalesce(nullif(u.email, ''), case when u.phone <> '' then '+' || u.phone end) as account
        from public.membership_waitlist w
        left join auth.users u on u.id = coalesce(w.user_id, public.account_by_contact(w.contact))
       order by w.created_at desc limit 500) r));
end;
$$;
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
      exists (select 1 from public.newsletter_subscribers n where lower(n.email) = lower(u.email) and n.unsubscribed_at is null) as newsletter,
      public.marketing_ok(u.email, 'email') as email_ok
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
create or replace function public.membership_members_admin()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return (select coalesce(jsonb_agg(r order by r.status = 'cancelled', r.tier, r.serial), '[]') from (
    select m.user_id, m.tier, m.serial, m.card_name, m.application_id, m.activated_at, m.expires_at, m.status, m.status_note,
           m.status_changed_at, m.admin_note, coalesce(nullif(u.email, ''), case when u.phone <> '' then '+' || u.phone end) as email,
           public.sora_points_balance(m.user_id) as points
    from public.membership_members m left join auth.users u on u.id = m.user_id) r);
end;
$$;
drop function if exists public.account_reach_phone(uuid);
