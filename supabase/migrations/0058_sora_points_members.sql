-- ============================================================
-- SORA Points wallet and member cards (owner, 2026-12-18: "sora coin wala wallet bna do ... card pe proper uska name
-- hoga person ka and serial number and points"; the name is SORA Points — not coins or tokens).
--   * membership_members: one row per member — tier, serial number within the tier (1..seats), the name on the card,
--     12 months from activation. Made only by an admin, from a SELECTED application, after the owner has the fee
--     (payments aren't online yet: the owner collects it and activates by hand).
--   * sora_points_ledger: every change to a balance, signed. The joining points are written at activation.
--     Points are store value for shopping on SORA LIFESTYLE only: never cash, never withdrawn, never transferred.
--     Spending them at checkout is a later, separate step (not here).
-- Both tables are closed to the browser; read through my_membership() (your own) and the admin functions.
-- Rollback: rollback/0058_sora_points_members_down.sql
-- ============================================================
create table if not exists public.membership_members (
  user_id         uuid primary key references auth.users(id) on delete cascade,
  tier            text not null check (tier in ('silver', 'gold', 'platinum')),
  serial          int not null check (serial >= 1),
  card_name       text not null check (length(btrim(card_name)) between 1 and 26),
  application_id  bigint references public.membership_waitlist(id) on delete set null,
  activated_at    timestamptz not null default now(),
  expires_at      timestamptz not null,
  activated_by    uuid,
  constraint membership_members_serial_uk unique (tier, serial)
);
alter table public.membership_members enable row level security;
revoke all on public.membership_members from anon, authenticated;

create table if not exists public.sora_points_ledger (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  delta       int not null check (delta <> 0),
  kind        text not null check (kind in ('join', 'bonus', 'adjust', 'redeem', 'refund', 'expire')),
  note        text check (note is null or length(note) <= 140),
  created_at  timestamptz not null default now(),
  created_by  uuid
);
create index if not exists sora_points_ledger_user_ix on public.sora_points_ledger (user_id, created_at desc);
alter table public.sora_points_ledger enable row level security;
revoke all on public.sora_points_ledger from anon, authenticated;

create or replace function public.membership_tier_points(p_tier text)
returns int language sql immutable as $$
  select case p_tier when 'silver' then 700 when 'gold' then 2000 when 'platinum' then 4000 else 0 end;
$$;

create or replace function public.sora_points_balance(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(delta), 0)::int from public.sora_points_ledger where user_id = p_user;
$$;
revoke all on function public.sora_points_balance(uuid) from public;

-- Your own card, balance and recent history (signed in). Null when you aren't a member and have no points.
create or replace function public.my_membership()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); m record;
begin
  if uid is null then return null; end if;
  select * into m from public.membership_members where user_id = uid;
  return jsonb_build_object(
    'member', case when m.user_id is null then null else jsonb_build_object(
      'tier', m.tier, 'serial', m.serial, 'seats', public.membership_tier_seats(m.tier), 'card_name', m.card_name,
      'activated_at', m.activated_at, 'expires_at', m.expires_at, 'active', m.expires_at > now()) end,
    'points', public.sora_points_balance(uid),
    'history', (select coalesce(jsonb_agg(h order by h.created_at desc), '[]') from (
      select delta, kind, note, created_at from public.sora_points_ledger where user_id = uid order by created_at desc limit 30) h));
end;
$$;
revoke all on function public.my_membership() from public;
grant execute on function public.my_membership() to authenticated;

-- Admin: turn a SELECTED application into a member (the owner has the fee). The account is the application's own,
-- or the one with p_email. Gives the next serial in the tier and the tier's joining points. Safe to repeat.
create or replace function public.membership_activate(p_application_id bigint, p_email text default null, p_card_name text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; uid uuid; em text; nxt int; nm text;
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  select * into a from public.membership_waitlist where id = p_application_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  if a.status <> 'selected' then return jsonb_build_object('ok', false, 'reason', 'not_selected'); end if;
  uid := a.user_id;
  em := lower(btrim(coalesce(nullif(p_email, ''), case when a.contact like '%@%' then a.contact end, '')));
  if uid is null and em <> '' then select id into uid from auth.users where lower(email) = em limit 1; end if;
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'no_account'); end if;
  if exists (select 1 from public.membership_members where user_id = uid) then
    return jsonb_build_object('ok', false, 'reason', 'already');
  end if;
  perform pg_advisory_xact_lock(hashtext('membership_serial_' || a.tier));
  select coalesce(max(serial), 0) + 1 into nxt from public.membership_members where tier = a.tier;
  if nxt > public.membership_tier_seats(a.tier) then return jsonb_build_object('ok', false, 'reason', 'full'); end if;
  nm := left(btrim(coalesce(nullif(p_card_name, ''), a.name)), 26);
  insert into public.membership_members (user_id, tier, serial, card_name, application_id, expires_at, activated_by)
  values (uid, a.tier, nxt, nm, a.id, now() + interval '12 months', auth.uid());
  insert into public.sora_points_ledger (user_id, delta, kind, note, created_by)
  values (uid, public.membership_tier_points(a.tier), 'join', 'Welcome to SORA ' || initcap(a.tier), auth.uid());
  update public.membership_waitlist set user_id = uid where id = a.id and user_id is null;
  return jsonb_build_object('ok', true, 'serial', nxt, 'points', public.membership_tier_points(a.tier));
end;
$$;
revoke all on function public.membership_activate(bigint, text, text) from public;
grant execute on function public.membership_activate(bigint, text, text) to authenticated;

-- Admin: add or take away points by hand (birthday, festival, a correction). Never below zero.
create or replace function public.sora_points_adjust(p_user uuid, p_delta int, p_note text)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  if p_delta = 0 or abs(p_delta) > 100000 then return jsonb_build_object('ok', false, 'reason', 'amount'); end if;
  if length(btrim(coalesce(p_note, ''))) < 3 then return jsonb_build_object('ok', false, 'reason', 'note'); end if;
  perform pg_advisory_xact_lock(hashtext('sora_points_' || p_user::text));
  if public.sora_points_balance(p_user) + p_delta < 0 then return jsonb_build_object('ok', false, 'reason', 'negative'); end if;
  insert into public.sora_points_ledger (user_id, delta, kind, note, created_by)
  values (p_user, p_delta, case when p_delta > 0 then 'bonus' else 'adjust' end, left(btrim(p_note), 140), auth.uid());
  return jsonb_build_object('ok', true, 'balance', public.sora_points_balance(p_user));
end;
$$;
revoke all on function public.sora_points_adjust(uuid, int, text) from public;
grant execute on function public.sora_points_adjust(uuid, int, text) to authenticated;

-- Admin list of members, with their account email and balance.
create or replace function public.membership_members_admin()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return (select coalesce(jsonb_agg(r order by r.tier, r.serial), '[]') from (
    select m.user_id, m.tier, m.serial, m.card_name, m.application_id, m.activated_at, m.expires_at, u.email,
           public.sora_points_balance(m.user_id) as points
    from public.membership_members m left join auth.users u on u.id = m.user_id) r);
end;
$$;
revoke all on function public.membership_members_admin() from public;
grant execute on function public.membership_members_admin() to authenticated;
