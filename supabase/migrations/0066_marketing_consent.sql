-- ============================================================
-- 0066 (2026-12-19, owner: "email bnao soralifestyle ke naam se and uss se pehle permission liya kro ... taki hum
-- unko notifications vgera sab bej ske and koi issue na ho aage jake").
-- A record of who said yes (or no) to hearing from SORA LIFESTYLE, by channel. Every change is a new line
-- (never edited or deleted), so for any address we can show when and where the person agreed or stopped.
-- Only the person themselves can change their own choice (from the site or an email's stop link); the admin
-- can read it. Nothing is ever sent to anyone whose latest line for that channel is not a yes.
-- ============================================================
create table if not exists public.marketing_consents (
  id          bigint generated always as identity primary key,
  user_id     uuid references auth.users(id) on delete set null,
  email       text not null check (length(email) between 3 and 320),
  channel     text not null check (channel in ('email', 'sms', 'push')),
  granted     boolean not null,
  source      text not null check (source in ('signup', 'banner', 'account', 'checkout', 'unsubscribe_link', 'admin_import')),
  created_at  timestamptz not null default now()
);
create index if not exists marketing_consents_email_ix on public.marketing_consents (lower(email), channel, created_at desc);
create index if not exists marketing_consents_user_ix on public.marketing_consents (user_id, channel, created_at desc);
alter table public.marketing_consents enable row level security;
revoke all on public.marketing_consents from anon, authenticated;

-- The latest choice for an address and channel: true, false, or null (never asked).
create or replace function public.marketing_ok(p_email text, p_channel text default 'email')
returns boolean language sql stable security definer set search_path = public as $$
  select c.granted from public.marketing_consents c
   where lower(c.email) = lower(p_email) and c.channel = p_channel
   order by c.created_at desc, c.id desc limit 1;
$$;
revoke all on function public.marketing_ok(text, text) from public, anon, authenticated;
grant execute on function public.marketing_ok(text, text) to service_role;

-- Your own choice, signed in: { email: true|false|null, sms: …, push: … }.
create or replace function public.my_marketing()
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare uid uuid := auth.uid(); em text;
begin
  if uid is null then return null; end if;
  select email into em from auth.users where id = uid;
  return jsonb_build_object('email', public.marketing_ok(em, 'email'), 'sms', public.marketing_ok(em, 'sms'), 'push', public.marketing_ok(em, 'push'));
end;
$$;
revoke all on function public.my_marketing() from public, anon;
grant execute on function public.my_marketing() to authenticated;

-- Change your own choice, signed in. The address is your account's, never one sent from the browser.
create or replace function public.set_my_marketing(p_channel text, p_granted boolean, p_source text)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid(); em text;
begin
  if uid is null then raise exception 'sign in first'; end if;
  if p_channel not in ('email', 'sms', 'push') or p_source not in ('signup', 'banner', 'account', 'checkout') or p_granted is null then
    raise exception 'bad request';
  end if;
  select email into em from auth.users where id = uid;
  if em is null then raise exception 'no email on this account'; end if;
  -- Saying the same thing twice writes nothing.
  if public.marketing_ok(em, p_channel) is not distinct from p_granted then return public.my_marketing(); end if;
  insert into public.marketing_consents (user_id, email, channel, granted, source) values (uid, em, p_channel, p_granted, p_source);
  return public.my_marketing();
end;
$$;
revoke all on function public.set_my_marketing(text, boolean, text) from public, anon;
grant execute on function public.set_my_marketing(text, boolean, text) to authenticated;

-- The admin reads the whole record for one address (who agreed, when, where).
create or replace function public.admin_marketing_history(p_email text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('channel', channel, 'granted', granted, 'source', source, 'created_at', created_at)
            order by created_at desc), '[]'::jsonb) from public.marketing_consents where lower(email) = lower(p_email));
end;
$$;
revoke all on function public.admin_marketing_history(text) from public, anon;
grant execute on function public.admin_marketing_history(text) to authenticated;

-- Admin → Customers shows each account's latest email choice.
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
revoke all on function public.admin_customers() from public, anon;
grant execute on function public.admin_customers() to authenticated;
