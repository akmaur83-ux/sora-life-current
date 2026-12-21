-- Rollback for 0068_notifications.sql (run 0069's rollback first). Removes the notices, announcements and welcome films.
drop function if exists public.admin_membership_welcome_replay(uuid);
drop function if exists public.admin_notification_broadcasts();
drop function if exists public.admin_notification_broadcast(text, text, text, text);
drop function if exists public.membership_welcome_seen(bigint);
drop function if exists public.my_membership_welcome();
drop function if exists public.notifications_mark_read(bigint[]);
drop function if exists public.my_notifications(bigint, integer);
drop function if exists public.my_notifications_unread();
drop function if exists public.notify_due_reminders(uuid);
drop function if exists public.membership_welcome_queue(uuid, text);
drop function if exists public.notify_user(uuid, text, text, text, text, text, bigint);
drop function if exists public.membership_welcome_tiers();
drop table if exists public.membership_welcome;
drop table if exists public.user_notifications;
drop table if exists public.notification_broadcasts;
