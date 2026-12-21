-- 0070 (owner, 2026-12-21): "number wala system bhi hide kro kisi member ko pta nhi chlna chahiye ki vo 50 seats mein
-- se konsi seat pe hai yeh sirf admin ko dikhna chahiye". A member's seat number (membership_members.serial) is for
-- the admin only. Nothing a member can call returns it any more, and their notices no longer mention it:
--   * my_membership(): the wallet; no 'serial'.
--   * my_membership_welcome(): the welcome film; no 'serial'.
--   * notify_on_membership_change(): the approval and tier-change notices are worded without the number.
--   * notices already sent with the number are reworded.
-- The table itself has no member access (RLS on, no policies, no grants); the admin RPCs (membership_members_admin,
-- membership_activate, membership_member_manage) still return it, behind is_sora_admin(). Seat totals per tier
-- (50, 300, 1,000) stay public: they are on the membership page.

create or replace function public.my_membership()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); m record;
begin
  if uid is null then return null; end if;
  select * into m from public.membership_members where user_id = uid and status <> 'cancelled';
  return jsonb_build_object(
    'member', case when m.user_id is null then null else jsonb_build_object(
      'tier', m.tier, 'seats', public.membership_tier_seats(m.tier), 'card_name', m.card_name,
      'activated_at', m.activated_at, 'expires_at', m.expires_at, 'status', m.status,
      'active', m.status = 'active' and m.expires_at > now(), 'suspended', m.status = 'suspended') end,
    'points', public.sora_points_available(uid),
    'on_hold', public.sora_points_on_hold(uid),
    'history', (select coalesce(jsonb_agg(h order by h.created_at desc), '[]') from (
      select delta, kind, note, created_at from public.sora_points_ledger where user_id = uid order by created_at desc limit 30) h));
end;
$$;

create or replace function public.my_membership_welcome()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); w record; m record;
begin
  if uid is null then return null; end if;
  select * into w from public.membership_welcome where user_id = uid and seen_at is null
     and created_at > now() - interval '60 days' order by id desc limit 1;
  if w.id is null then return null; end if;
  select * into m from public.membership_members where user_id = uid;
  if m.user_id is null or m.status <> 'active' or m.expires_at <= now() or m.tier <> w.tier
     or not (m.tier = any (public.membership_welcome_tiers())) then return null; end if;
  return jsonb_build_object('id', w.id, 'reason', w.reason, 'tier', m.tier,
    'seats', public.membership_tier_seats(m.tier), 'card_name', m.card_name, 'expires_at', m.expires_at,
    'tier_points', public.membership_tier_points(m.tier), 'points', public.sora_points_available(uid));
end;
$$;

create or replace function public.notify_on_membership_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare tn text := initcap(new.tier); d text := to_char(new.expires_at at time zone 'Asia/Kolkata', 'FMDD Mon YYYY');
        approved boolean := tg_op = 'INSERT' or new.activated_at is distinct from old.activated_at;
begin
  begin
    if approved then
      if new.status = 'active' then
        perform public.notify_user(new.user_id, 'member_approved', 'Welcome to SORA ' || tn || ', ' || split_part(new.card_name, ' ', 1),
          'You are now a ' || tn || ' member. Your card and ' || to_char(public.membership_tier_points(new.tier), 'FM9,99,999')
          || ' SORA Points are in your wallet.', '/wallet',
          'member_approved:' || to_char(new.activated_at, 'YYYYMMDDHH24MISSUS'));
        perform public.membership_welcome_queue(new.user_id, 'approved');
      end if;
      return null;
    end if;

    if new.tier is distinct from old.tier and new.status = 'active' then
      perform public.notify_user(new.user_id, 'member_tier', 'You are now a SORA ' || tn || ' member',
        'Your new ' || tn || ' card is in your wallet. Your benefits have changed with it.', '/wallet',
        'member_tier:' || new.tier || ':' || to_char(now(), 'YYYYMMDDHH24MISSUS'));
      if public.membership_tier_seats(new.tier) < public.membership_tier_seats(old.tier) then
        perform public.membership_welcome_queue(new.user_id, 'upgraded');
      end if;
    end if;

    if new.status is distinct from old.status then
      if new.status = 'suspended' then
        perform public.notify_user(new.user_id, 'member_paused', 'Your ' || tn || ' membership is paused',
          'Your card and points are on hold for now. Write to us on WhatsApp if you have a question.', '/wallet',
          'member_status:suspended:' || to_char(now(), 'YYYYMMDDHH24MISS'));
      elsif new.status = 'active' then
        perform public.notify_user(new.user_id, 'member_active', 'Your ' || tn || ' membership is active again',
          'Your card and SORA Points are ready to use.', '/wallet', 'member_status:active:' || to_char(now(), 'YYYYMMDDHH24MISS'));
      elsif new.status = 'cancelled' then
        perform public.notify_user(new.user_id, 'member_ended', 'Your ' || tn || ' membership has ended',
          'Thank you for being part of SORA. You can still shop with us any time.', '/membership',
          'member_status:cancelled:' || to_char(now(), 'YYYYMMDDHH24MISS'));
      end if;
    end if;

    if new.status = 'active' and new.expires_at > old.expires_at then
      perform public.notify_user(new.user_id, 'member_extended', 'More time on your ' || tn || ' membership',
        'It now runs until ' || d || ', and your SORA Points last as long.', '/wallet',
        'member_extended:' || to_char(new.expires_at, 'YYYYMMDD'));
    end if;
  exception when others then null;
  end;
  return null;
end;
$$;

-- notices already sent with the number in them
update public.user_notifications
   set body = regexp_replace(body, '^You are ([A-Za-z]+) member No\. [0-9]+\. ', 'You are now a \1 member. ')
 where kind = 'member_approved' and body ~ '^You are [A-Za-z]+ member No\. [0-9]+\. ';
update public.user_notifications
   set body = regexp_replace(body, '^Your new card is No\. [0-9]+ of [0-9]+\. ', 'Your new card is in your wallet. ')
 where kind = 'member_tier' and body ~ '^Your new card is No\. [0-9]+ of [0-9]+\. ';
