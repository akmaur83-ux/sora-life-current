-- ============================================================
-- SORA LIFESTYLE membership seats (owner, 2026-12-18): limited seats — Silver 1,000, Gold 300, Platinum 50 — chosen by
-- the owner from the applications. Applying is free; nobody pays until selected (payments open later).
--   * One application at a time: a contact may hold one pending application, in one tier.
--   * Rejected in a tier: may apply to another tier, never the same one again.
--   * Selected: is a member; no further applications.
-- Seats left are real: seats minus applications marked selected. Applications are written only through
-- join_membership_waitlist(); statuses only through membership_application_decide() (admins).
-- Rollback: rollback/0057_membership_seats_down.sql
-- ============================================================
alter table public.membership_waitlist add column if not exists status text not null default 'pending';
alter table public.membership_waitlist add column if not exists decided_at timestamptz;
do $$ begin
  alter table public.membership_waitlist add constraint membership_waitlist_status_ck check (status in ('pending', 'selected', 'rejected'));
exception when duplicate_object then null; end $$;
create unique index if not exists membership_waitlist_one_pending on public.membership_waitlist (contact) where status = 'pending';

create or replace function public.membership_tier_seats(p_tier text)
returns int language sql immutable as $$
  select case p_tier when 'silver' then 1000 when 'gold' then 300 when 'platinum' then 50 else 0 end;
$$;

create or replace function public.join_membership_waitlist(p_tier text, p_name text, p_contact text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c text := lower(btrim(coalesce(p_contact, '')));
  n text := btrim(coalesce(p_name, ''));
  digits text := regexp_replace(c, '[^0-9]', '', 'g');
  r record;
begin
  if p_tier not in ('silver', 'gold', 'platinum') then return jsonb_build_object('ok', false, 'reason', 'tier'); end if;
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
$$;
revoke all on function public.join_membership_waitlist(text, text, text) from public;
grant execute on function public.join_membership_waitlist(text, text, text) to anon, authenticated;

-- Seats for the page: total and left per tier. Counts only, never who.
create or replace function public.membership_seats()
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_object_agg(t, jsonb_build_object('seats', public.membership_tier_seats(t),
    'left', greatest(public.membership_tier_seats(t) - (select count(*) from public.membership_waitlist w where w.tier = t and w.status = 'selected'), 0)))
  from unnest(array['silver', 'gold', 'platinum']) t;
$$;
revoke all on function public.membership_seats() from public;
grant execute on function public.membership_seats() to anon, authenticated;

-- The owner's choice: select or reject an application (or put it back to pending). A full tier takes no more selections.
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

create or replace function public.membership_waitlist_admin()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return jsonb_build_object(
    'counts', (select coalesce(jsonb_object_agg(tier, n), '{}') from (select tier, count(*) n from public.membership_waitlist group by tier) x),
    'seats', public.membership_seats(),
    'rows', (select coalesce(jsonb_agg(r order by r.created_at desc), '[]') from (select id, created_at, tier, name, contact, status, decided_at from public.membership_waitlist order by created_at desc limit 500) r));
end;
$$;
revoke all on function public.membership_waitlist_admin() from public;
grant execute on function public.membership_waitlist_admin() to authenticated;
