-- Rollback for 0069_notification_triggers.sql: stops new notices. Orders, memberships and points are untouched.
drop trigger if exists notify_membership_change on public.membership_members;
drop trigger if exists notify_waitlist_selected on public.membership_waitlist;
drop trigger if exists notify_points_line on public.sora_points_ledger;
drop trigger if exists notify_order_change on public.orders;
drop function if exists public.notify_on_membership_change();
drop function if exists public.notify_on_waitlist_selected();
drop function if exists public.notify_on_points_line();
drop function if exists public.notify_on_order_change();
