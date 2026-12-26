-- ============================================================
-- 0088 (owner, 2026-12-26: "membership ke liye jo apply krta hai usko phone number mandatory krdo jo admin mein show hoga"; "profile
-- update nhi ho rhi").
--  * applying for a card needs a mobile number; the account's email is known already because they are signed in;
--  * one person, one application: an earlier one is found by account as well as by number, now that the contact is always a number;
--  * the admin sees the number of each application (for an old one made with an email: the number on the account or its address);
--  * Admin > Customers shows the name and number people save in their profile, or the number they applied with.
-- Rollback: rollback/0088_profile_and_application_mobile_down.sql
-- ============================================================
-- The number to reach an account on: the one they log in with, their profile's, their address's, or the one they applied for a card
-- with. Internal: only the admin functions below use it, and nobody can call it from the site.
create or replace function public.account_reach_phone(p_user uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select coalesce(case when u.phone_confirmed_at is not null then nullif(u.phone, '') end, nullif(u.raw_user_meta_data->>'contact_phone', '')) from auth.users u where u.id = p_user),
    (select ca.phone from public.customer_addresses ca where ca.user_id = p_user and coalesce(ca.phone, '') <> '' order by ca.is_default desc, ca.updated_at desc limit 1),
    (select w.contact from public.membership_waitlist w where w.user_id = p_user and w.contact !~ '@' order by w.created_at desc limit 1));
$$;
revoke all on function public.account_reach_phone(uuid) from public, anon, authenticated;

create or replace function public.join_membership_waitlist(p_tier text, p_name text, p_contact text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  n text := btrim(coalesce(p_name, ''));
  digits text := regexp_replace(coalesce(p_contact, ''), '[^0-9]', '', 'g');
  c text;
  me uuid := auth.uid();
  r record;
begin
  if me is null then return jsonb_build_object('ok', false, 'reason', 'signin'); end if;
  if p_tier not in ('silver', 'gold', 'platinum', 'royal') then return jsonb_build_object('ok', false, 'reason', 'tier'); end if;
  if length(n) < 1 or length(n) > 80 then return jsonb_build_object('ok', false, 'reason', 'name'); end if;
  c := right(digits, 10);
  if p_contact ~ '[a-zA-Z@]' or length(digits) not between 10 and 13 or c !~ '^[6-9][0-9]{9}$' then return jsonb_build_object('ok', false, 'reason', 'phone'); end if;
  select tier into r from public.membership_waitlist where (contact = c or user_id = me) and status = 'selected' limit 1;
  if found then return jsonb_build_object('ok', false, 'reason', 'member', 'tier', r.tier); end if;
  select tier into r from public.membership_waitlist where (contact = c or user_id = me) and status = 'pending' limit 1;
  if found then
    if r.tier = p_tier then
      -- sent again, now with a number: keep the number (an old application may only have an email)
      update public.membership_waitlist set contact = c where user_id = me and tier = p_tier and status = 'pending' and contact like '%@%'
        and not exists (select 1 from public.membership_waitlist o where o.contact = c and o.tier = p_tier);
      return jsonb_build_object('ok', true, 'already', true, 'tier', r.tier);
    end if;
    return jsonb_build_object('ok', false, 'reason', 'pending', 'tier', r.tier);
  end if;
  if exists (select 1 from public.membership_waitlist where (contact = c or user_id = me) and tier = p_tier and status = 'rejected') then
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
             coalesce(nullif(u.email, ''), case when u.phone <> '' then '+' || u.phone end) as account,
             case when w.contact !~ '@' then w.contact else public.account_reach_phone(u.id) end as phone
        from public.membership_waitlist w
        left join auth.users u on u.id = coalesce(w.user_id, public.account_by_contact(w.contact))
       order by w.created_at desc limit 500) r));
end;
$$;

create or replace function public.membership_members_admin()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return (select coalesce(jsonb_agg(r order by r.status = 'cancelled', r.tier, r.serial), '[]') from (
    select m.user_id, m.tier, m.serial, m.card_name, m.application_id, m.activated_at, m.expires_at, m.status, m.status_note,
           m.status_changed_at, m.admin_note, coalesce(nullif(u.email, ''), case when u.phone <> '' then '+' || u.phone end) as email,
           public.account_reach_phone(m.user_id) as phone,
           public.sora_points_balance(m.user_id) as points
    from public.membership_members m left join auth.users u on u.id = m.user_id) r);
end;
$$;

-- Admin > Customers: 0066's function, with the number above and the name they chose in Profile (Google writes its own name over
-- full_name at every sign-in).
do $$
declare d text;
begin
  select pg_get_functiondef('public.admin_customers()'::regprocedure) into d;
  if d !~ 'account_reach_phone' then
    d := replace(d, 'coalesce(nullif(u.phone, ''''), a.phone) as phone', 'public.account_reach_phone(u.id) as phone');
    d := replace(d, 'coalesce(nullif(u.raw_user_meta_data->>''full_name'', '''')', 'coalesce(nullif(u.raw_user_meta_data->>''sora_name'', ''''), nullif(u.raw_user_meta_data->>''full_name'', '''')');
    if d !~ 'account_reach_phone' or d !~ 'sora_name' then raise exception 'admin_customers is not the version this expects'; end if;
    execute d;
  end if;
end $$;
