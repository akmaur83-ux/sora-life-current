-- ============================================================
-- Membership runs 3 months, not 12 (owner, 2026-12-18: "yeh membership 3 mhine ki hogi 12 month ki nhi"). Activation now
-- sets expires_at three months out; points are shown as valid while the membership is. No member existed when this ran.
-- Rollback: rollback/0059_membership_three_months_down.sql
-- ============================================================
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
