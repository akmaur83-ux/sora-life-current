-- ============================================================
-- 0085 (owner, 2026-12-25): a card always belongs to an account the site already knows, so the admin never has to ask for an email.
--  * applying for a card needs a signed-in account (reason 'signin' otherwise); one waiting application per account;
--  * the admin list shows the account behind every application;
--  * people who sign in with a mobile number are found by that number wherever an email was needed.
-- Rollback: rollback/0085_card_accounts_down.sql
-- ============================================================

-- The account for an email or an Indian mobile number that has been CONFIRMED by code. Internal: no one can call it from the site.
create or replace function public.account_by_contact(p_contact text)
returns uuid language sql stable security definer set search_path = public as $$
  select case
    when position('@' in coalesce(p_contact, '')) > 0 then
      (select u.id from auth.users u where lower(u.email) = lower(btrim(p_contact)) limit 1)
    when length(regexp_replace(coalesce(p_contact, ''), '[^0-9]', '', 'g')) between 10 and 13 then
      (select u.id from auth.users u where u.phone = '91' || right(regexp_replace(p_contact, '[^0-9]', '', 'g'), 10) and u.phone_confirmed_at is not null limit 1)
  end;
$$;
revoke all on function public.account_by_contact(text) from public, anon, authenticated;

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

-- As 0061, with one change: the account is found by email or by confirmed mobile number.
create or replace function public.membership_activate(p_application_id bigint, p_email text default null, p_card_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; uid uuid; nxt int; nm text; old record;
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  select * into a from public.membership_waitlist where id = p_application_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  if a.status <> 'selected' then return jsonb_build_object('ok', false, 'reason', 'not_selected'); end if;
  uid := coalesce(a.user_id, public.account_by_contact(coalesce(nullif(btrim(p_email), ''), a.contact)));
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'no_account'); end if;
  select * into old from public.membership_members where user_id = uid for update;
  if found and old.status <> 'cancelled' then return jsonb_build_object('ok', false, 'reason', 'already'); end if;
  perform pg_advisory_xact_lock(hashtext('membership_serial_' || a.tier));
  nxt := public.membership_next_serial(a.tier);
  if nxt is null then return jsonb_build_object('ok', false, 'reason', 'full'); end if;
  nm := left(btrim(coalesce(nullif(p_card_name, ''), a.name)), 26);
  if old.user_id is not null then
    update public.membership_members set tier = a.tier, serial = nxt, card_name = nm, application_id = a.id, activated_at = now(),
           expires_at = now() + interval '3 months', activated_by = auth.uid(), status = 'active', status_note = null, status_changed_at = now()
     where user_id = uid;
  else
    insert into public.membership_members (user_id, tier, serial, card_name, application_id, expires_at, activated_by)
    values (uid, a.tier, nxt, nm, a.id, now() + interval '3 months', auth.uid());
  end if;
  insert into public.sora_points_ledger (user_id, delta, kind, note, created_by)
  values (uid, public.membership_tier_points(a.tier), 'join', 'Welcome to SORA ' || public.membership_tier_name(a.tier), auth.uid());
  update public.membership_waitlist set user_id = uid where id = a.id and user_id is null;
  return jsonb_build_object('ok', true, 'serial', nxt, 'points', public.membership_tier_points(a.tier));
end;
$$;

create or replace function public.membership_add_member(p_email text, p_tier text, p_card_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare em text := lower(btrim(coalesce(p_email, ''))); uid uuid; aid bigint; nm text := btrim(coalesce(p_card_name, ''));
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  if p_tier not in ('silver', 'gold', 'platinum', 'royal') then return jsonb_build_object('ok', false, 'reason', 'tier'); end if;
  if length(nm) not between 1 and 26 then return jsonb_build_object('ok', false, 'reason', 'name'); end if;
  uid := public.account_by_contact(em);
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'no_account'); end if;
  if em not like '%@%' then em := right(regexp_replace(em, '[^0-9]', '', 'g'), 10); end if;
  if exists (select 1 from public.membership_members where user_id = uid and status <> 'cancelled') then return jsonb_build_object('ok', false, 'reason', 'already'); end if;
  if public.membership_seats_used(p_tier) >= public.membership_tier_seats(p_tier) then return jsonb_build_object('ok', false, 'reason', 'full'); end if;
  update public.membership_waitlist set status = 'rejected', decided_at = now() where contact = em and status = 'pending' and tier <> p_tier;
  insert into public.membership_waitlist (tier, name, contact, user_id, status, decided_at)
  values (p_tier, nm, em, uid, 'selected', now())
  on conflict (contact, tier) do update set status = 'selected', decided_at = now(), user_id = excluded.user_id, name = excluded.name
  returning id into aid;
  return public.membership_activate(aid, em, nm);
end;
$$;
