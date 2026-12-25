-- Undo 0085: the five functions exactly as they were live before it (read from the database, 2026-12-25).
CREATE OR REPLACE FUNCTION public.join_membership_waitlist(p_tier text, p_name text, p_contact text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c text := lower(btrim(coalesce(p_contact, '')));
  n text := btrim(coalesce(p_name, ''));
  digits text := regexp_replace(c, '[^0-9]', '', 'g');
  r record;
begin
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
  select tier into r from public.membership_waitlist where contact = c and status = 'pending' limit 1;
  if found then
    if r.tier = p_tier then return jsonb_build_object('ok', true, 'already', true, 'tier', r.tier); end if;
    return jsonb_build_object('ok', false, 'reason', 'pending', 'tier', r.tier);
  end if;
  if exists (select 1 from public.membership_waitlist where contact = c and tier = p_tier and status = 'rejected') then
    return jsonb_build_object('ok', false, 'reason', 'rejected', 'tier', p_tier);
  end if;
  insert into public.membership_waitlist (tier, name, contact, user_id, status)
  values (p_tier, left(n, 80), c, auth.uid(), 'pending')
  on conflict (contact, tier) do nothing;
  return jsonb_build_object('ok', true, 'tier', p_tier);
end;
$function$;

CREATE OR REPLACE FUNCTION public.membership_waitlist_admin()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return jsonb_build_object(
    'counts', (select coalesce(jsonb_object_agg(tier, n), '{}') from (select tier, count(*) n from public.membership_waitlist group by tier) x),
    'seats', public.membership_seats(),
    'rows', (select coalesce(jsonb_agg(r order by r.created_at desc), '[]') from (select id, created_at, tier, name, contact, status, decided_at from public.membership_waitlist order by created_at desc limit 500) r));
end;
$function$;

CREATE OR REPLACE FUNCTION public.membership_members_admin()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return (select coalesce(jsonb_agg(r order by r.status = 'cancelled', r.tier, r.serial), '[]') from (
    select m.user_id, m.tier, m.serial, m.card_name, m.application_id, m.activated_at, m.expires_at, m.status, m.status_note,
           m.status_changed_at, m.admin_note, u.email, public.sora_points_balance(m.user_id) as points
    from public.membership_members m left join auth.users u on u.id = m.user_id) r);
end;
$function$;

CREATE OR REPLACE FUNCTION public.membership_activate(p_application_id bigint, p_email text DEFAULT NULL::text, p_card_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  values (uid, public.membership_tier_points(a.tier), 'join', 'Welcome to SORA ' || public.membership_tier_name(a.tier), auth.uid());
  update public.membership_waitlist set user_id = uid where id = a.id and user_id is null;
  return jsonb_build_object('ok', true, 'serial', nxt, 'points', public.membership_tier_points(a.tier));
end;
$function$;

CREATE OR REPLACE FUNCTION public.membership_add_member(p_email text, p_tier text, p_card_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare em text := lower(btrim(coalesce(p_email, ''))); uid uuid; aid bigint; nm text := btrim(coalesce(p_card_name, ''));
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  if p_tier not in ('silver', 'gold', 'platinum', 'royal') then return jsonb_build_object('ok', false, 'reason', 'tier'); end if;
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
$function$;

drop function if exists public.account_by_contact(text);
