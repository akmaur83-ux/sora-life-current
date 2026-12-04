-- Rollback for 0051_order_alerts.sql: removes the alert triggers and tables. Orders are untouched.
drop trigger if exists notify_new_order_insert on public.orders;
drop trigger if exists notify_new_order_paid on public.orders;
drop function if exists public.notify_new_order();
drop table if exists public.order_notifications;
drop table if exists public.admin_push_subscriptions;
drop table if exists public.push_keys;
-- pg_net is left installed (other features may come to use it).
