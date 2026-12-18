-- ============================================================
-- SORA LIFE membership waitlist (owner, 2026-12-18: membership page live with a waitlist, no payment yet).
-- One row per contact and tier. Written only through join_membership_waitlist(); read only by admins.
-- The contact is kept only to tell the person when paid membership opens.
-- Rollback: rollback/0054_membership_waitlist_down.sql
-- ============================================================
create table if not exists public.membership_waitlist (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  tier        text not null check (tier in ('silver', 'gold', 'platinum')),
  name        text not null check (length(btrim(name)) between 1 and 80),
  contact     text not null check (length(contact) between 5 and 120),
  user_id     uuid,
  constraint membership_waitlist_uk unique (contact, tier)
);
alter table public.membership_waitlist enable row level security;
revoke all on public.membership_waitlist from anon, authenticated;

create or replace function public.join_membership_waitlist(p_tier text, p_name text, p_contact text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c text := lower(btrim(coalesce(p_contact, '')));
  n text := btrim(coalesce(p_name, ''));
  digits text := regexp_replace(c, '[^0-9]', '', 'g');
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
  if (select count(*) from public.membership_waitlist where contact = c) >= 3 then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  insert into public.membership_waitlist (tier, name, contact, user_id)
  values (p_tier, left(n, 80), c, auth.uid())
  on conflict (contact, tier) do update set name = excluded.name;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.join_membership_waitlist(text, text, text) from public;
grant execute on function public.join_membership_waitlist(text, text, text) to anon, authenticated;

create or replace function public.membership_waitlist_admin()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return jsonb_build_object(
    'counts', (select coalesce(jsonb_object_agg(tier, n), '{}') from (select tier, count(*) n from public.membership_waitlist group by tier) x),
    'rows', (select coalesce(jsonb_agg(r order by r.created_at desc), '[]') from (select created_at, tier, name, contact from public.membership_waitlist order by created_at desc limit 500) r));
end;
$$;
revoke all on function public.membership_waitlist_admin() from public;
grant execute on function public.membership_waitlist_admin() to authenticated;
