-- Undo 0089. Messages already sent stay in people's bells as ordinary notices.
drop function if exists public.admin_notify_users(uuid[], text, text, text, boolean, text);
drop function if exists public.my_popup();
drop function if exists public.popup_seen(bigint, boolean);
drop function if exists public.admin_user_messages(uuid);
drop function if exists public.admin_message_withdraw(bigint);
drop index if exists public.user_notifications_popup_ix;
alter table public.user_notifications drop constraint if exists user_notifications_ask_check;
alter table public.user_notifications drop column if exists popup, drop column if exists popup_seen_at, drop column if exists ask;
