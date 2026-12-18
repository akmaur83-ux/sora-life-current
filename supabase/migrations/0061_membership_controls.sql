-- ============================================================
-- Membership controls for the owner (2026-12-18: "suspend krna ho to vo nhi ho rha reject wala option kaam nhi kr rha and
-- usko or bhi ache se options do taki sabki membership humare control mein rhe").
-- Why it broke: Select / Reject / Undo changed only the APPLICATION; an activated member was untouched, so Reject or Undo
-- on a member's application did nothing visible (and left the owner's own Platinum card active with its application back
-- in "waiting"). Now:
--   * a member has a status: active, suspended or cancelled (with a reason and when);
--   * membership_member_manage(): suspend, reactivate, cancel (optionally clearing their points), extend by months,
--     set the end date, change tier (next free card number in the new tier), rename the card, keep a private note;
--   * membership_add_member(): make someone a member directly from their account email (no application needed);
--   * membership_application_delete(): remove an application (test or spam) that isn't a live member;
--   * applications of live members can't be rejected or put back to waiting: the member controls do that;
--   * seats count live members (not cancelled) plus selected applications still waiting for the fee; a cancelled
--     member's card number is free again.
-- Rollback: rollback/0061_membership_controls_down.sql
-- ============================================================
alter table public.membership_members add column if not exists status text not null default 'active';
do $$ begin
  alter table public.membership_members add constraint membership_members_status_ck check (status in ('active', 'suspended', 'cancelled'));
exception when duplicate_object then null; end $$;
alter table public.membership_members add column if not exists status_note text;
alter table public.membership_members add column if not exists status_changed_at timestamptz;
alter table public.membership_members add column if not exists admin_note text;
do $$ begin
  alter table public.membership_members add constraint membership_members_notes_ck check ((status_note is null or length(status_note) <= 200) and (admin_note is null or length(admin_note) <= 500));
exception when duplicate_object then null; end $$;
alter table public.membership_members drop constraint if exists membership_members_serial_uk;
create unique index if not exists membership_members_serial_live on public.membership_members (tier, serial) where status <> 'cancelled';

-- Seats in use: live members of the tier, plus selected applications not (yet) a live member.
create or replace function public.membership_seats_used(p_tier text)
returns int language sql stable security definer set search_path = public as $$
  select ((select count(*) from public.membership_members m where m.tier = p_tier and m.status <> 'cancelled')
        + (select count(*) from public.membership_waitlist w where w.tier = p_tier and w.status = 'selected'
             and not exists (select 1 from public.membership_members m where m.application_id = w.id and m.status <> 'cancelled')))::int;
$$;
revoke all on function public.membership_seats_used(text) from public;

-- The lowest card number in the tier that no live member holds; null when the tier is full.
create or replace function public.membership_next_serial(p_tier text)
returns int language sql stable security definer set search_path = public as $$
  select min(s)::int from generate_series(1, public.membership_tier_seats(p_tier)) s
   where not exists (select 1 from public.membership_members m where m.tier = p_tier and m.serial = s and m.status <> 'cancelled');
$$;
revoke all on function public.membership_next_serial(text) from public;

create or replace function public.membership_seats()
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_object_agg(t, jsonb_build_object('seats', public.membership_tier_seats(t),
    'left', greatest(public.membership_tier_seats(t) - public.membership_seats_used(t), 0)))
  from unnest(array['silver', 'gold', 'platinum']) t;
$$;
revoke all on function public.membership_seats() from public;
grant execute on function public.membership_seats() to anon, authenticated;

-- Applications: select / reject / back to waiting. Not for a live member's application (use the member controls).
create or replace function public.membership_application_decide(p_id bigint, p_status text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  if p_status not in ('pending', 'selected', 'rejected') then return jsonb_build_object('ok', false, 'reason', 'status'); end if;
  select * into r from public.membership_waitlist where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  if exists (select 1 from public.membership_members m where m.application_id = p_id and m.status <> 'cancelled') then
    return jsonb_build_object('ok', false, 'reason', 'member');
  end if;
  if p_status = 'selected' and r.status <> 'selected' and public.membership_seats_used(r.tier) >= public.membership_tier_seats(r.tier) then
    return jsonb_build_object('ok', false, 'reason', 'full');
  end if;
  if p_status = 'pending' and exists (select 1 from public.membership_waitlist where contact = r.contact and status = 'pending' and id <> p_id) then
    return jsonb_build_object('ok', false, 'reason', 'pending');
  end if;
  update public.membership_waitlist set status = p_status, decided_at = case when p_status = 'pending' then null else now() end where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.membership_application_decide(bigint, text) from public;
grant execute on function public.membership_application_decide(bigint, text) to authenticated;

-- Activate a SELECTED application (the owner has the fee). A cancelled member can be activated again (fresh 3 months,
-- the tier's joining points again, the lowest free card number).
create or replace function public.membership_activate(p_application_id bigint, p_email text default null, p_card_name text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; uid uuid; em text; nxt int; nm text; old record;
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  select * into a from public.membership_waitlist where id = p_application_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  if a.status <> 'selected' then return jsonb_build_object('ok', false, 'reason', 'not_selected'); end if;
  uid := a.user_id;
  em := lower(btrim(coalesce(nullif(p_email, ''), case when a.contact like '%@%' then a.contact end, '')));
  if uid is null and em <> '' then select id into uid from auth.users where lower(email) = em limit 1; end if;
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
  values (uid, public.membership_tier_points(a.tier), 'join', 'Welcome to SORA ' || initcap(a.tier), auth.uid());
  update public.membership_waitlist set user_id = uid where id = a.id and user_id is null;
  return jsonb_build_object('ok', true, 'serial', nxt, 'points', public.membership_tier_points(a.tier));
end;
$$;
revoke all on function public.membership_activate(bigint, text, text) from public;
grant execute on function public.membership_activate(bigint, text, text) to authenticated;

-- Everything the owner can do to a member. Returns the member's row after the change.
create or replace function public.membership_member_manage(p_user uuid, p_action text, p_value text default null, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare m record; n int; d timestamptz; nxt int; bal int; note text := left(btrim(coalesce(p_note, '')), 200);
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  select * into m from public.membership_members where user_id = p_user for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  if p_action in ('suspend', 'cancel') and length(note) < 3 then return jsonb_build_object('ok', false, 'reason', 'note'); end if;
  if m.status = 'cancelled' and p_action not in ('reactivate', 'note') then return jsonb_build_object('ok', false, 'reason', 'cancelled'); end if;

  if p_action = 'suspend' then
    if m.status = 'suspended' then return jsonb_build_object('ok', false, 'reason', 'same'); end if;
    update public.membership_members set status = 'suspended', status_note = note, status_changed_at = now() where user_id = p_user;
  elsif p_action = 'reactivate' then
    if m.status = 'active' then return jsonb_build_object('ok', false, 'reason', 'same'); end if;
    if m.status = 'cancelled' then
      perform pg_advisory_xact_lock(hashtext('membership_serial_' || m.tier));
      if public.membership_seats_used(m.tier) >= public.membership_tier_seats(m.tier) then return jsonb_build_object('ok', false, 'reason', 'full'); end if;
      nxt := m.serial;
      if exists (select 1 from public.membership_members x where x.tier = m.tier and x.serial = m.serial and x.status <> 'cancelled') then
        nxt := public.membership_next_serial(m.tier);
      end if;
      update public.membership_members set serial = nxt where user_id = p_user;
      update public.membership_waitlist set status = 'selected', decided_at = now() where id = m.application_id;
    end if;
    update public.membership_members set status = 'active', status_note = nullif(note, ''), status_changed_at = now() where user_id = p_user;
  elsif p_action = 'cancel' then
    update public.membership_members set status = 'cancelled', status_note = note, status_changed_at = now() where user_id = p_user;
    update public.membership_waitlist set status = 'rejected', decided_at = now() where id = m.application_id;
    if p_value = 'clear_points' then
      perform pg_advisory_xact_lock(hashtext('sora_points_' || p_user::text));
      bal := public.sora_points_balance(p_user);
      if bal > 0 then
        insert into public.sora_points_ledger (user_id, delta, kind, note, created_by) values (p_user, -bal, 'expire', 'Membership cancelled', auth.uid());
      end if;
    end if;
  elsif p_action = 'extend' then
    n := case when coalesce(p_value, '') ~ '^[0-9]{1,2}$' then p_value::int end;
    if n is null or n < 1 or n > 12 then return jsonb_build_object('ok', false, 'reason', 'months'); end if;
    update public.membership_members set expires_at = greatest(expires_at, now()) + make_interval(months => n) where user_id = p_user;
  elsif p_action = 'expires' then
    begin d := (p_value || ' 23:59:59+05:30')::timestamptz; exception when others then return jsonb_build_object('ok', false, 'reason', 'date'); end;
    if p_value !~ '^\d{4}-\d{2}-\d{2}$' or d <= m.activated_at or d > now() + interval '3 years' then return jsonb_build_object('ok', false, 'reason', 'date'); end if;
    update public.membership_members set expires_at = d where user_id = p_user;
  elsif p_action = 'tier' then
    if p_value not in ('silver', 'gold', 'platinum') then return jsonb_build_object('ok', false, 'reason', 'tier'); end if;
    if p_value = m.tier then return jsonb_build_object('ok', false, 'reason', 'same'); end if;
    perform pg_advisory_xact_lock(hashtext('membership_serial_' || p_value));
    if public.membership_seats_used(p_value) >= public.membership_tier_seats(p_value) then return jsonb_build_object('ok', false, 'reason', 'full'); end if;
    nxt := public.membership_next_serial(p_value);
    if nxt is null then return jsonb_build_object('ok', false, 'reason', 'full'); end if;
    update public.membership_members set tier = p_value, serial = nxt where user_id = p_user;
  elsif p_action = 'rename' then
    if length(btrim(coalesce(p_value, ''))) not between 1 and 26 then return jsonb_build_object('ok', false, 'reason', 'name'); end if;
    update public.membership_members set card_name = btrim(p_value) where user_id = p_user;
  elsif p_action = 'note' then
    update public.membership_members set admin_note = nullif(left(btrim(coalesce(p_value, '')), 500), '') where user_id = p_user;
  else
    return jsonb_build_object('ok', false, 'reason', 'action');
  end if;
  select * into m from public.membership_members where user_id = p_user;
  return jsonb_build_object('ok', true, 'tier', m.tier, 'serial', m.serial, 'status', m.status, 'expires_at', m.expires_at, 'card_name', m.card_name);
end;
$$;
revoke all on function public.membership_member_manage(uuid, text, text, text) from public;
grant execute on function public.membership_member_manage(uuid, text, text, text) to authenticated;

-- Make someone a member straight from their account email (no application needed): records a selected application for
-- the tier, then activates it the usual way.
create or replace function public.membership_add_member(p_email text, p_tier text, p_card_name text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare em text := lower(btrim(coalesce(p_email, ''))); uid uuid; aid bigint; nm text := btrim(coalesce(p_card_name, ''));
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  if p_tier not in ('silver', 'gold', 'platinum') then return jsonb_build_object('ok', false, 'reason', 'tier'); end if;
  if length(nm) not between 1 and 26 then return jsonb_build_object('ok', false, 'reason', 'name'); end if;
  select id into uid from auth.users where lower(email) = em limit 1;
  if uid is null then return jsonb_build_object('ok', false, 'reason', 'no_account'); end if;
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
revoke all on function public.membership_add_member(text, text, text) from public;
grant execute on function public.membership_add_member(text, text, text) to authenticated;

-- Remove an application (a test or spam). Not one that is a live member's.
create or replace function public.membership_application_delete(p_id bigint)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  if exists (select 1 from public.membership_members m where m.application_id = p_id and m.status <> 'cancelled') then
    return jsonb_build_object('ok', false, 'reason', 'member');
  end if;
  delete from public.membership_waitlist where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.membership_application_delete(bigint) from public;
grant execute on function public.membership_application_delete(bigint) to authenticated;

-- Admin list of members: status, notes, application, account email and balance.
create or replace function public.membership_members_admin()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return (select coalesce(jsonb_agg(r order by r.status = 'cancelled', r.tier, r.serial), '[]') from (
    select m.user_id, m.tier, m.serial, m.card_name, m.application_id, m.activated_at, m.expires_at, m.status, m.status_note,
           m.status_changed_at, m.admin_note, u.email, public.sora_points_balance(m.user_id) as points
    from public.membership_members m left join auth.users u on u.id = m.user_id) r);
end;
$$;
revoke all on function public.membership_members_admin() from public;
grant execute on function public.membership_members_admin() to authenticated;

-- A member's points history for the admin.
create or replace function public.membership_member_history_admin(p_user uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return (select coalesce(jsonb_agg(h order by h.created_at desc), '[]') from (
    select delta, kind, note, created_at from public.sora_points_ledger where user_id = p_user order by created_at desc limit 100) h);
end;
$$;
revoke all on function public.membership_member_history_admin(uuid) from public;
grant execute on function public.membership_member_history_admin(uuid) to authenticated;

-- Your own card (signed in): now with its status. A cancelled membership shows no card; points stay unless cleared.
create or replace function public.my_membership()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); m record;
begin
  if uid is null then return null; end if;
  select * into m from public.membership_members where user_id = uid and status <> 'cancelled';
  return jsonb_build_object(
    'member', case when m.user_id is null then null else jsonb_build_object(
      'tier', m.tier, 'serial', m.serial, 'seats', public.membership_tier_seats(m.tier), 'card_name', m.card_name,
      'activated_at', m.activated_at, 'expires_at', m.expires_at, 'status', m.status,
      'active', m.status = 'active' and m.expires_at > now(), 'suspended', m.status = 'suspended') end,
    'points', public.sora_points_balance(uid),
    'history', (select coalesce(jsonb_agg(h order by h.created_at desc), '[]') from (
      select delta, kind, note, created_at from public.sora_points_ledger where user_id = uid order by created_at desc limit 30) h));
end;
$$;
revoke all on function public.my_membership() from public;
grant execute on function public.my_membership() to authenticated;

-- The owner's own test: their card was activated, then its application was put back to "waiting". Line it up again.
update public.membership_waitlist w set status = 'selected', decided_at = coalesce(w.decided_at, now())
 where w.status <> 'selected' and exists (select 1 from public.membership_members m where m.application_id = w.id and m.status <> 'cancelled');
