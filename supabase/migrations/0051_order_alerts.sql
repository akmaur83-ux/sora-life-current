-- ============================================================
-- SORA LIFESTYLE — new-order alerts on the owner's phone (owner, 2026-12-04:
-- "order aate hi phone pe notification aaye, taaki admin baar-baar kholna na pade").
-- Migration 0051. Additive, idempotent. Changes NO order, payment, stock or
-- coupon logic: orders gains one AFTER trigger that only queues an HTTP call
-- (pg_net, asynchronous) and swallows any error of its own, so an order is
-- saved exactly as before whether or not an alert can be sent.
--
--   1. admin_push_subscriptions — the phones and browsers an admin switched
--      alerts on from Admin › Orders (Web Push: endpoint + its two public keys).
--      An admin sees and removes only their own.
--   2. order_notifications — one row per order alerted, so no order alerts twice.
--      Service role only.
--   3. push_keys — the site's own Web Push (VAPID) key pair, made by the edge
--      function the first time it runs and never leaving the project. Service role only.
--   4. notify_new_order trigger — when an order needs packing: a cash-on-delivery
--      order as it is placed; an online order once its payment is marked paid.
--      It asks the edge function notify-new-order to send the alert; that
--      function re-reads the order itself and trusts nothing from the caller.
-- ============================================================

create extension if not exists pg_net with schema extensions;

create table if not exists public.admin_push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://' and length(endpoint) < 1000),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null check (length(p256dh) between 40 and 200),
  auth text not null check (length(auth) between 10 and 100),
  user_agent text check (length(user_agent) < 400),
  created_at timestamptz not null default now()
);
create index if not exists admin_push_subscriptions_user_idx on public.admin_push_subscriptions (user_id);
alter table public.admin_push_subscriptions enable row level security;

drop policy if exists "admin push: own rows" on public.admin_push_subscriptions;
create policy "admin push: own rows" on public.admin_push_subscriptions
  for all to authenticated
  using (user_id = auth.uid() and exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (user_id = auth.uid() and exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create table if not exists public.order_notifications (
  order_id uuid primary key references public.orders (id) on delete cascade,
  sent_at timestamptz not null default now(),
  devices integer not null default 0
);
alter table public.order_notifications enable row level security;
-- No policies: only the service role (the edge function) reads or writes it.

create table if not exists public.push_keys (
  id smallint primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null,
  created_at timestamptz not null default now()
);
alter table public.push_keys enable row level security;
-- No policies: only the service role reads it.

create or replace function public.notify_new_order()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  begin
    perform net.http_post(
      url := 'https://sjqtevgcexumcmmjbehv.supabase.co/functions/v1/notify-new-order',
      body := jsonb_build_object('order_id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 10000
    );
  exception when others then
    -- An alert is a convenience: never let it stop an order.
    null;
  end;
  return new;
end;
$$;
revoke all on function public.notify_new_order() from public, anon, authenticated;

drop trigger if exists notify_new_order_insert on public.orders;
create trigger notify_new_order_insert
  after insert on public.orders
  for each row
  when (new.payment_method = 'cod' or new.payment_status = 'paid')
  execute function public.notify_new_order();

drop trigger if exists notify_new_order_paid on public.orders;
create trigger notify_new_order_paid
  after update of payment_status on public.orders
  for each row
  when (new.payment_status = 'paid' and old.payment_status is distinct from 'paid' and new.payment_method is distinct from 'cod')
  execute function public.notify_new_order();
