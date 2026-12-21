-- ============================================================
-- 0069 (2026-12-21): what feeds the notices of 0068. Applied when the owner says go live.
--
-- Four AFTER triggers. Each one only ADDS a row to user_notifications (and, for a Platinum approval, to
-- membership_welcome). None of them changes the row that fired it, and each body runs inside its own
-- exception block, so a notice that cannot be written is skipped and the order, the membership or the
-- points line still saves exactly as before. Existing functions and triggers are not touched.
--
--   membership_members   approved (and the welcome film), moved to another tier, paused, active again,
--                        ended, more time added
--   membership_waitlist  application selected (checked at commit, so "add a member" — which selects and
--                        activates in one go — sends only "approved")
--   sora_points_ledger   points added, taken off, used on an order, returned, expired
--   orders               confirmed (paid online, or placed as COD), being packed, shipped, delivered, cancelled
-- ============================================================

create or replace function public.notify_on_membership_change()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare tn text := initcap(new.tier); d text := to_char(new.expires_at at time zone 'Asia/Kolkata', 'FMDD Mon YYYY');
        approved boolean := tg_op = 'INSERT' or new.activated_at is distinct from old.activated_at;
begin
  begin
    if approved then
      if new.status = 'active' then
        perform public.notify_user(new.user_id, 'member_approved', 'Welcome to SORA ' || tn || ', ' || split_part(new.card_name, ' ', 1),
          'You are ' || tn || ' member No. ' || new.serial || '. Your card and ' || to_char(public.membership_tier_points(new.tier), 'FM9,99,999')
          || ' SORA Points are in your wallet.', '/wallet',
          'member_approved:' || to_char(new.activated_at, 'YYYYMMDDHH24MISSUS'));
        perform public.membership_welcome_queue(new.user_id, 'approved');
      end if;
      return null;
    end if;

    if new.tier is distinct from old.tier and new.status = 'active' then
      perform public.notify_user(new.user_id, 'member_tier', 'You are now a SORA ' || tn || ' member',
        'Your new card is No. ' || new.serial || ' of ' || public.membership_tier_seats(new.tier) || '. Your benefits have changed with it.', '/wallet',
        'member_tier:' || new.tier || ':' || new.serial || ':' || to_char(now(), 'YYYYMMDDHH24MISS'));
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
  exception when others then null;  -- a notice must never stop a membership change
  end;
  return null;
end;
$$;

create or replace function public.notify_on_waitlist_selected()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    -- Checked at commit: skip when the same transaction already made them a member (admin "Add a member").
    if new.user_id is not null and new.status = 'selected'
       and exists (select 1 from public.membership_waitlist w where w.id = new.id and w.status = 'selected')
       and not exists (select 1 from public.membership_members m where m.user_id = new.user_id and m.status = 'active') then
      perform public.notify_user(new.user_id, 'application_selected', 'Your SORA ' || initcap(new.tier) || ' application is selected',
        'A seat is kept for you. Our team will contact you to complete your membership.', '/membership',
        'application_selected:' || new.id);
    end if;
  exception when others then null;
  end;
  return null;
end;
$$;

create or replace function public.notify_on_points_line()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare n text := to_char(abs(new.delta), 'FM9,99,999'); note text := nullif(btrim(coalesce(new.note, '')), '');
begin
  begin
    if new.kind = 'bonus' then
      perform public.notify_user(new.user_id, 'points_added', n || ' SORA Points added', note, '/wallet', 'points:' || new.id);
    elsif new.kind = 'adjust' then
      perform public.notify_user(new.user_id, 'points_adjusted', n || ' SORA Points taken off', note, '/wallet', 'points:' || new.id);
    elsif new.kind = 'redeem' then
      perform public.notify_user(new.user_id, 'points_used', n || ' SORA Points used', coalesce('On ' || note, 'On your order') || '.', '/wallet', 'points:' || new.id);
    elsif new.kind = 'refund' then
      perform public.notify_user(new.user_id, 'points_returned', n || ' SORA Points returned to you', note, '/wallet', 'points:' || new.id);
    elsif new.kind = 'expire' then
      perform public.notify_user(new.user_id, 'points_expired', n || ' SORA Points have expired', note, '/wallet', 'points:' || new.id);
    end if;  -- 'join' is part of the approval notice
  exception when others then null;
  end;
  return null;
end;
$$;

create or replace function public.notify_on_order_change()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare num text := coalesce(new.order_number, ''); lnk text := '/account/orders';
begin
  begin
    if new.user_id is null then return null; end if;
    if (tg_op = 'INSERT' and new.payment_method = 'cod')
       or (new.payment_status = 'paid' and (tg_op = 'INSERT' or old.payment_status is distinct from 'paid')) then
      perform public.notify_user(new.user_id, 'order_confirmed', 'Order ' || num || ' is confirmed',
        'Thank you for shopping with SORA. We will tell you when it is packed and on its way.', lnk, 'order:' || new.id || ':confirmed');
    end if;
    if new.fulfillment_status is not null and (tg_op = 'INSERT' or old.fulfillment_status is distinct from new.fulfillment_status) then
      if new.fulfillment_status = 'processing' then
        perform public.notify_user(new.user_id, 'order_packing', 'Order ' || num || ' is being packed', null, lnk, 'order:' || new.id || ':processing');
      elsif new.fulfillment_status = 'shipped' then
        perform public.notify_user(new.user_id, 'order_shipped', 'Order ' || num || ' is on its way',
          case when new.carrier_name is not null then 'Shipped with ' || new.carrier_name
               || coalesce(', tracking number ' || new.tracking_number, '') || '.' end, lnk, 'order:' || new.id || ':shipped');
      elsif new.fulfillment_status = 'delivered' then
        perform public.notify_user(new.user_id, 'order_delivered', 'Order ' || num || ' is delivered',
          'We hope you love it. A review helps other shoppers choose.', lnk, 'order:' || new.id || ':delivered');
      elsif new.fulfillment_status = 'cancelled' then
        perform public.notify_user(new.user_id, 'order_cancelled', 'Order ' || num || ' is cancelled',
          'Any SORA Points used on it go back to your wallet. Questions? Write to us on WhatsApp.', lnk, 'order:' || new.id || ':cancelled');
      end if;
    end if;
  exception when others then null;  -- a notice must never stop an order from saving
  end;
  return null;
end;
$$;

revoke all on function public.notify_on_membership_change() from public, anon, authenticated;
revoke all on function public.notify_on_waitlist_selected() from public, anon, authenticated;
revoke all on function public.notify_on_points_line() from public, anon, authenticated;
revoke all on function public.notify_on_order_change() from public, anon, authenticated;

drop trigger if exists notify_membership_change on public.membership_members;
create trigger notify_membership_change after insert or update of status, tier, activated_at, expires_at on public.membership_members
  for each row execute function public.notify_on_membership_change();

drop trigger if exists notify_waitlist_selected on public.membership_waitlist;
create constraint trigger notify_waitlist_selected after update of status on public.membership_waitlist
  deferrable initially deferred for each row when (new.status = 'selected' and old.status is distinct from 'selected')
  execute function public.notify_on_waitlist_selected();

drop trigger if exists notify_points_line on public.sora_points_ledger;
create trigger notify_points_line after insert on public.sora_points_ledger
  for each row execute function public.notify_on_points_line();

drop trigger if exists notify_order_change on public.orders;
create trigger notify_order_change after insert or update of payment_status, fulfillment_status on public.orders
  for each row execute function public.notify_on_order_change();
