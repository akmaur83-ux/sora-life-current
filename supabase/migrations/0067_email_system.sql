-- ============================================================
-- 0067 (2026-12-20, owner: "1 2 3 kro" — welcome + weekly funny emails, order emails).
--
-- * email_log: one line per email we sent (kind + what it was about). Its unique key is what makes every
--   mail go out at most once, however many times something asks for it.
-- * weekly_email_recipients(): the people whose LATEST choice for email is yes (marketing_consents, 0066),
--   plus newsletter subscribers who never said no. Nobody else is ever on it.
-- * unsubscribe_email(): the one-tap stop link writes a "no" line (source 'unsubscribe_link') and marks
--   the newsletter row unsubscribed.
-- * Two small triggers ask the website to send mail (pg_net, fire-and-forget, after the row is written):
--     - orders: when an order is paid / placed as COD, shipped or delivered  -> /api/email/order
--     - auth.users: when an email is confirmed (or a Google sign-up arrives)  -> /api/email/welcome
--   The website re-reads the order / user itself and decides what (if anything) is due, so a trigger can
--   never make it send something that is not true. A failure here is swallowed: an email can never stop an
--   order or a sign-up from saving.
-- Everything is service-role only; nothing is readable from the browser.
-- ============================================================
create extension if not exists pg_net with schema extensions;

create table if not exists public.email_log (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind in ('welcome', 'weekly', 'order_confirmed', 'order_shipped', 'order_delivered', 'test')),
  ref         text not null check (length(ref) between 1 and 200),
  email       text not null check (length(email) between 3 and 320),
  provider_id text,
  created_at  timestamptz not null default now(),
  unique (kind, ref)
);
create index if not exists email_log_created_ix on public.email_log (created_at desc);
alter table public.email_log enable row level security;
revoke all on public.email_log from anon, authenticated;

-- Claim the right to send one email. True only for the first caller; everyone after gets false.
create or replace function public.email_claim(p_kind text, p_ref text, p_email text)
returns boolean language plpgsql security definer set search_path = public as $$
declare got bigint;
begin
  insert into public.email_log (kind, ref, email) values (p_kind, p_ref, lower(btrim(p_email)))
  on conflict (kind, ref) do nothing returning id into got;
  return got is not null;
end;
$$;
revoke all on function public.email_claim(text, text, text) from public, anon, authenticated;
grant execute on function public.email_claim(text, text, text) to service_role;

-- If the send failed, give the claim back so a later attempt can try again.
create or replace function public.email_unclaim(p_kind text, p_ref text)
returns void language sql security definer set search_path = public as $$
  delete from public.email_log where kind = p_kind and ref = p_ref and provider_id is null;
$$;
revoke all on function public.email_unclaim(text, text) from public, anon, authenticated;
grant execute on function public.email_unclaim(text, text) to service_role;

create or replace function public.email_mark_sent(p_kind text, p_ref text, p_provider_id text)
returns void language sql security definer set search_path = public as $$
  update public.email_log set provider_id = left(coalesce(p_provider_id, 'sent'), 200) where kind = p_kind and ref = p_ref;
$$;
revoke all on function public.email_mark_sent(text, text, text) from public, anon, authenticated;
grant execute on function public.email_mark_sent(text, text, text) to service_role;

-- Who gets the weekly email: latest email choice is yes, or on the newsletter and never said no.
create or replace function public.weekly_email_recipients()
returns table (email text, name text)
language sql stable security definer set search_path = public, auth as $$
  with latest as (
    select distinct on (lower(c.email)) lower(c.email) as email, c.granted, c.user_id
      from public.marketing_consents c
     where c.channel = 'email'
     order by lower(c.email), c.created_at desc, c.id desc
  ), yes as (
    select l.email, l.user_id from latest l where l.granted
    union
    select n.email, null::uuid from public.newsletter_subscribers n
     where n.status = 'subscribed'
       and not exists (select 1 from latest l where l.email = n.email and not l.granted)
  )
  select y.email,
         coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), nullif(u.raw_user_meta_data->>'name', '')) as name
    from (select distinct on (email) email, user_id from yes order by email, user_id nulls last) y
    left join auth.users u on u.id = y.user_id or (y.user_id is null and lower(u.email) = y.email);
$$;
revoke all on function public.weekly_email_recipients() from public, anon, authenticated;
grant execute on function public.weekly_email_recipients() to service_role;

-- The stop link: a "no" line in the consent record, and the newsletter row marked unsubscribed.
create or replace function public.unsubscribe_email(p_email text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare em text := lower(btrim(p_email)); uid uuid;
begin
  if em is null or length(em) < 3 then return; end if;
  select id into uid from auth.users where lower(email) = em limit 1;
  if public.marketing_ok(em, 'email') is distinct from false then
    insert into public.marketing_consents (user_id, email, channel, granted, source) values (uid, em, 'email', false, 'unsubscribe_link');
  end if;
  update public.newsletter_subscribers set status = 'unsubscribed', unsubscribed_at = now(), updated_at = now()
   where email = em and status <> 'unsubscribed';
end;
$$;
revoke all on function public.unsubscribe_email(text) from public, anon, authenticated;
grant execute on function public.unsubscribe_email(text) to service_role;

-- ---------------- triggers that ask the site to send ----------------
create or replace function public.email_ping(p_path text, p_body jsonb)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_post(
    url := 'https://www.soralifestyle.in' || p_path,
    body := p_body,
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 8000
  );
exception when others then
  -- Never let an email stop the write that caused it.
  null;
end;
$$;
revoke all on function public.email_ping(text, jsonb) from public, anon, authenticated;

create or replace function public.orders_email_trg()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT' and new.payment_method = 'cod')
     or (new.payment_status = 'paid' and (tg_op = 'INSERT' or old.payment_status is distinct from 'paid'))
     or (new.fulfillment_status in ('shipped', 'delivered') and (tg_op = 'INSERT' or old.fulfillment_status is distinct from new.fulfillment_status)) then
    perform public.email_ping('/api/email/order', jsonb_build_object('order_id', new.id));
  end if;
  return null;
end;
$$;
drop trigger if exists orders_email on public.orders;
create trigger orders_email after insert or update of payment_status, fulfillment_status on public.orders
  for each row execute function public.orders_email_trg();

create or replace function public.users_welcome_trg()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email_confirmed_at is not null and (tg_op = 'INSERT' or old.email_confirmed_at is null) then
    perform public.email_ping('/api/email/welcome', jsonb_build_object('user_id', new.id));
  end if;
  return null;
end;
$$;
drop trigger if exists users_welcome_email on auth.users;
create trigger users_welcome_email after insert or update of email_confirmed_at on auth.users
  for each row execute function public.users_welcome_trg();
