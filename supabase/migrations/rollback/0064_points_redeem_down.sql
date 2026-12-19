drop trigger if exists sora_points_on_order_change on public.orders;
drop function if exists public.points_on_order_change();
drop function if exists public.points_release_order(uuid);
drop function if exists public.points_settle_order(uuid);
drop function if exists public.points_hold_for_order(uuid, uuid, int, int);
drop function if exists public.points_quote(uuid, numeric);
drop function if exists public.sora_points_member_active(uuid);
-- my_membership: re-run 0061's definition (points = sora_points_balance) before dropping these two.
drop function if exists public.sora_points_available(uuid);
drop function if exists public.sora_points_on_hold(uuid);
drop table if exists public.sora_points_holds;
drop index if exists public.sora_points_ledger_order_kind_uk;
alter table public.sora_points_ledger drop column if exists order_id;
