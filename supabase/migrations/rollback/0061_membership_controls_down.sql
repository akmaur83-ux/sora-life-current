-- Undo 0061: back to the 0057/0058/0059 functions; member status, notes and the live-serial index go.
drop function if exists public.membership_member_manage(uuid, text, text, text);
drop function if exists public.membership_add_member(text, text, text);
drop function if exists public.membership_application_delete(bigint);
drop function if exists public.membership_member_history_admin(uuid);
create or replace function public.membership_seats()
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_object_agg(t, jsonb_build_object('seats', public.membership_tier_seats(t),
    'left', greatest(public.membership_tier_seats(t) - (select count(*) from public.membership_waitlist w where w.tier = t and w.status = 'selected'), 0)))
  from unnest(array['silver', 'gold', 'platinum']) t;
$$;
revoke all on function public.membership_seats() from public;
grant execute on function public.membership_seats() to anon, authenticated;

create or replace function public.membership_application_decide(p_id bigint, p_status text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  if p_status not in ('pending', 'selected', 'rejected') then return jsonb_build_object('ok', false, 'reason', 'status'); end if;
  select * into r from public.membership_waitlist where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  if p_status = 'selected' and r.status <> 'selected' and
     (select count(*) from public.membership_waitlist where tier = r.tier and status = 'selected') >= public.membership_tier_seats(r.tier) then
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
  values (uid, a.tier, nxt, nm, a.id, now() + interval '3 months', auth.uid());
  insert into public.sora_points_ledger (user_id, delta, kind, note, created_by)
  values (uid, public.membership_tier_points(a.tier), 'join', 'Welcome to SORA ' || initcap(a.tier), auth.uid());
  update public.membership_waitlist set user_id = uid where id = a.id and user_id is null;
  return jsonb_build_object('ok', true, 'serial', nxt, 'points', public.membership_tier_points(a.tier));
end;
$$;
revoke all on function public.membership_activate(bigint, text, text) from public;
grant execute on function public.membership_activate(bigint, text, text) to authenticated;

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

drop function if exists public.membership_next_serial(text);
drop function if exists public.membership_seats_used(text);
delete from public.membership_members where status = 'cancelled';
drop index if exists public.membership_members_serial_live;
alter table public.membership_members add constraint membership_members_serial_uk unique (tier, serial);
alter table public.membership_members drop constraint if exists membership_members_notes_ck;
alter table public.membership_members drop constraint if exists membership_members_status_ck;
alter table public.membership_members drop column if exists admin_note, drop column if exists status_changed_at, drop column if exists status_note, drop column if exists status;
