-- ============================================================
-- 0068 (2026-12-21, owner: "notification ka system bnao taki sab ko har chij ki notification milti rhe" and
--       "jinki membership ko main approve kru ... luxury video type animation", Platinum first).
--
-- New objects only. Nothing here changes an existing table, function or trigger, so applying it alone changes
-- nothing on the live site: the triggers that FEED these tables are in 0069, applied when the owner says go.
--
-- * user_notifications: one row per notice per person. RLS: a signed-in person reads only their own rows;
--   nobody writes from the browser — every write is a function below.
-- * notification_broadcasts: the owner's announcements (admin page "Notifications"), fanned out into
--   user_notifications for everyone / members / one tier.
-- * membership_welcome: one pending "welcome" film per member, played once on their next visit, then marked
--   seen. Only the tiers in membership_welcome_tiers() get one (Platinum for now; Silver and Gold later).
-- Links are always paths on our own site (start with "/"), so a notice can never send anyone elsewhere.
-- ============================================================

create table if not exists public.notification_broadcasts (
  id          bigint generated always as identity primary key,
  title       text not null check (length(btrim(title)) between 1 and 120),
  body        text check (body is null or length(body) <= 400),
  link        text check (link is null or (length(link) <= 300 and link ~ '^/([^/\\].*)?$')),
  audience    text not null check (audience in ('everyone', 'members', 'silver', 'gold', 'platinum')),
  recipients  integer not null default 0,
  created_at  timestamptz not null default now(),
  created_by  uuid
);
alter table public.notification_broadcasts enable row level security;
revoke all on public.notification_broadcasts from anon, authenticated;

create table if not exists public.user_notifications (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  kind          text not null check (kind ~ '^[a-z_]{2,40}$'),
  title         text not null check (length(title) between 1 and 120),
  body          text check (body is null or length(body) <= 400),
  link          text check (link is null or (length(link) <= 300 and link ~ '^/([^/\\].*)?$')),
  ref           text check (ref is null or length(ref) <= 200),
  broadcast_id  bigint references public.notification_broadcasts(id) on delete cascade,
  created_at    timestamptz not null default now(),
  read_at       timestamptz
);
-- ref makes a notice idempotent: the same event can never notify the same person twice.
create unique index if not exists user_notifications_ref_ux on public.user_notifications (user_id, ref) where ref is not null;
create index if not exists user_notifications_user_ix on public.user_notifications (user_id, id desc);
create index if not exists user_notifications_unread_ix on public.user_notifications (user_id) where read_at is null;
alter table public.user_notifications enable row level security;
revoke all on public.user_notifications from anon, authenticated;
grant select on public.user_notifications to authenticated;
drop policy if exists "own notifications" on public.user_notifications;
create policy "own notifications" on public.user_notifications for select to authenticated using (user_id = auth.uid());

create table if not exists public.membership_welcome (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  tier        text not null check (tier in ('silver', 'gold', 'platinum')),
  reason      text not null check (reason in ('approved', 'upgraded', 'replay')),
  created_at  timestamptz not null default now(),
  seen_at     timestamptz
);
create unique index if not exists membership_welcome_pending_ux on public.membership_welcome (user_id) where seen_at is null;
alter table public.membership_welcome enable row level security;
revoke all on public.membership_welcome from anon, authenticated;

-- ------------------------------------------------------------
-- Internal helpers (not callable from the browser).
-- ------------------------------------------------------------

/** The tiers whose members get the welcome film. Owner 2026-12-21: "Pehle sirf platinum ka bnao". */
create or replace function public.membership_welcome_tiers()
returns text[] language sql immutable as $$ select array['platinum']::text[] $$;

create or replace function public.notify_user(p_user uuid, p_kind text, p_title text, p_body text default null,
                                              p_link text default null, p_ref text default null, p_broadcast bigint default null)
returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  if p_user is null then return false; end if;
  insert into public.user_notifications (user_id, kind, title, body, link, ref, broadcast_id)
  values (p_user, p_kind, left(p_title, 120), left(nullif(btrim(coalesce(p_body, '')), ''), 400), p_link, p_ref, p_broadcast)
  on conflict (user_id, ref) where ref is not null do nothing;
  return found;
end;
$$;

/** Queue the welcome film for a member if their tier has one. Replaces an unseen one. */
create or replace function public.membership_welcome_queue(p_user uuid, p_reason text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare m record;
begin
  select * into m from public.membership_members where user_id = p_user;
  if m.user_id is null or m.status <> 'active' or not (m.tier = any (public.membership_welcome_tiers())) then return false; end if;
  delete from public.membership_welcome where user_id = p_user and seen_at is null;
  insert into public.membership_welcome (user_id, tier, reason) values (p_user, m.tier, p_reason);
  return true;
end;
$$;

/** Reminders that need no scheduler: written the first time the person's notices are read inside the window. */
create or replace function public.notify_due_reminders(p_user uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare m record; d text;
begin
  select * into m from public.membership_members where user_id = p_user and status = 'active';
  if m.user_id is null then return; end if;
  if m.expires_at > now() and m.expires_at <= now() + interval '7 days' then
    d := to_char(m.expires_at at time zone 'Asia/Kolkata', 'FMDD Mon YYYY');
    perform public.notify_user(p_user, 'member_expiring', 'Your ' || initcap(m.tier) || ' membership ends on ' || d,
      'Your SORA Points last as long as your membership does, so this is a good week to use them.',
      '/wallet', 'member_expiring:' || to_char(m.expires_at, 'YYYYMMDD'));
  end if;
exception when others then null;  -- a reminder must never stop the list from loading
end;
$$;

revoke all on function public.membership_welcome_tiers() from public;
revoke all on function public.notify_user(uuid, text, text, text, text, text, bigint) from public, anon, authenticated;
revoke all on function public.membership_welcome_queue(uuid, text) from public, anon, authenticated;
revoke all on function public.notify_due_reminders(uuid) from public, anon, authenticated;
grant execute on function public.membership_welcome_tiers() to anon, authenticated;

-- ------------------------------------------------------------
-- The signed-in person's own notices.
-- ------------------------------------------------------------

/** Unread count only: what the bell asks for while a page is open. */
create or replace function public.my_notifications_unread()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return 0; end if;
  perform public.notify_due_reminders(uid);
  return (select count(*)::int from public.user_notifications where user_id = uid and read_at is null);
end;
$$;

/** The newest notices, a page at a time: { rows, unread, more }. */
create or replace function public.my_notifications(p_before bigint default null, p_limit integer default 30)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); lim int := least(greatest(coalesce(p_limit, 30), 1), 50); r jsonb;
begin
  if uid is null then return null; end if;
  perform public.notify_due_reminders(uid);
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]') into r from (
    select id, kind, title, body, link, created_at, read_at from public.user_notifications
     where user_id = uid and (p_before is null or id < p_before) order by id desc limit lim + 1) x;
  return jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(e), '[]') from (select e from jsonb_array_elements(r) e limit lim) s),
    'more', jsonb_array_length(r) > lim,
    'unread', (select count(*)::int from public.user_notifications where user_id = uid and read_at is null));
end;
$$;

/** Mark some (or, with null, all) of your own notices read. Returns the new unread count. */
create or replace function public.notifications_mark_read(p_ids bigint[] default null)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return 0; end if;
  update public.user_notifications set read_at = now()
   where user_id = uid and read_at is null and (p_ids is null or id = any (p_ids));
  return (select count(*)::int from public.user_notifications where user_id = uid and read_at is null);
end;
$$;

/** The welcome film waiting for you, if any: tier, number, name, points. Null when there is none to play. */
create or replace function public.my_membership_welcome()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); w record; m record;
begin
  if uid is null then return null; end if;
  select * into w from public.membership_welcome where user_id = uid and seen_at is null
     and created_at > now() - interval '60 days' order by id desc limit 1;
  if w.id is null then return null; end if;
  select * into m from public.membership_members where user_id = uid;
  -- Only while it is still true: an active membership of the same tier, and a tier that has a film.
  if m.user_id is null or m.status <> 'active' or m.expires_at <= now() or m.tier <> w.tier
     or not (m.tier = any (public.membership_welcome_tiers())) then return null; end if;
  return jsonb_build_object('id', w.id, 'reason', w.reason, 'tier', m.tier, 'serial', m.serial,
    'seats', public.membership_tier_seats(m.tier), 'card_name', m.card_name, 'expires_at', m.expires_at,
    'tier_points', public.membership_tier_points(m.tier), 'points', public.sora_points_available(uid));
end;
$$;

/** The film was shown: never play it again. */
create or replace function public.membership_welcome_seen(p_id bigint)
returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then return false; end if;
  update public.membership_welcome set seen_at = now() where id = p_id and user_id = auth.uid() and seen_at is null;
  return found;
end;
$$;

-- ------------------------------------------------------------
-- Admin.
-- ------------------------------------------------------------

/** Send an announcement to everyone, to active members, or to one tier. Returns { ok, id, recipients }. */
create or replace function public.admin_notification_broadcast(p_title text, p_body text, p_link text, p_audience text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t text := btrim(coalesce(p_title, '')); b text := nullif(btrim(coalesce(p_body, '')), '');
        l text := nullif(btrim(coalesce(p_link, '')), ''); bid bigint; n int;
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  if length(t) not between 1 and 120 then return jsonb_build_object('ok', false, 'reason', 'title'); end if;
  if b is not null and length(b) > 400 then return jsonb_build_object('ok', false, 'reason', 'body'); end if;
  if l is not null and (length(l) > 300 or l !~ '^/([^/\\].*)?$') then return jsonb_build_object('ok', false, 'reason', 'link'); end if;
  if p_audience not in ('everyone', 'members', 'silver', 'gold', 'platinum') then return jsonb_build_object('ok', false, 'reason', 'audience'); end if;
  insert into public.notification_broadcasts (title, body, link, audience, created_by) values (t, b, l, p_audience, auth.uid()) returning id into bid;
  insert into public.user_notifications (user_id, kind, title, body, link, ref, broadcast_id)
  select u.id, 'announcement', t, b, l, 'broadcast:' || bid, bid from auth.users u
   where p_audience = 'everyone'
      or exists (select 1 from public.membership_members m where m.user_id = u.id and m.status = 'active' and m.expires_at > now()
                  and (p_audience = 'members' or m.tier = p_audience))
  on conflict (user_id, ref) where ref is not null do nothing;
  get diagnostics n = row_count;
  update public.notification_broadcasts set recipients = n where id = bid;
  return jsonb_build_object('ok', true, 'id', bid, 'recipients', n);
end;
$$;

/** The last 50 announcements with how many people have read each. */
create or replace function public.admin_notification_broadcasts()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]') from (
    select b.id, b.title, b.body, b.link, b.audience, b.recipients, b.created_at,
           (select count(*) from public.user_notifications n where n.broadcast_id = b.id and n.read_at is not null)::int as read
      from public.notification_broadcasts b order by b.id desc limit 50) x);
end;
$$;

/** Play a member's welcome film again on their next visit (to show it again, or to test it). */
create or replace function public.admin_membership_welcome_replay(p_user uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare m record;
begin
  if not public.is_sora_admin() then raise exception 'admin only'; end if;
  select * into m from public.membership_members where user_id = p_user;
  if m.user_id is null then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  if m.status <> 'active' then return jsonb_build_object('ok', false, 'reason', 'inactive'); end if;
  if not (m.tier = any (public.membership_welcome_tiers())) then return jsonb_build_object('ok', false, 'reason', 'no_film'); end if;
  perform public.membership_welcome_queue(p_user, 'replay');
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.my_notifications_unread() from public, anon;
revoke all on function public.my_notifications(bigint, integer) from public, anon;
revoke all on function public.notifications_mark_read(bigint[]) from public, anon;
revoke all on function public.my_membership_welcome() from public, anon;
revoke all on function public.membership_welcome_seen(bigint) from public, anon;
revoke all on function public.admin_notification_broadcast(text, text, text, text) from public, anon;
revoke all on function public.admin_notification_broadcasts() from public, anon;
revoke all on function public.admin_membership_welcome_replay(uuid) from public, anon;
grant execute on function public.my_notifications_unread() to authenticated;
grant execute on function public.my_notifications(bigint, integer) to authenticated;
grant execute on function public.notifications_mark_read(bigint[]) to authenticated;
grant execute on function public.my_membership_welcome() to authenticated;
grant execute on function public.membership_welcome_seen(bigint) to authenticated;
grant execute on function public.admin_notification_broadcast(text, text, text, text) to authenticated;
grant execute on function public.admin_notification_broadcasts() to authenticated;
grant execute on function public.admin_membership_welcome_replay(uuid) to authenticated;
