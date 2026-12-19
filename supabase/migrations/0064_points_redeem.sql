-- ============================================================
-- 0064 (2026-12-19, owner: "ab hume redeem system bnana hai"): spend SORA Points at checkout.
--
-- The owner's rules:
--   * 1 point = ₹1 off; up to 30% of the WHOLE order (after any coupon, delivery and fees included);
--   * online payment only (no points on cash on delivery);
--   * only an ACTIVE member may spend points;
--   * points and a coupon may be used together (coupon first).
--
-- How it holds together, the same way 0039 holds stock and coupon uses:
--   create-order   the server works out the points (never the browser) and HOLDS them on the unpaid order
--                  for the payment window. A held point is not spendable anywhere else.
--   paid           verify/webhook SETTLE it: one 'redeem' line in the ledger, for good.
--   failed/changed the hold is RELEASED at once; an unpaid hold that lapses simply stops counting.
--   cancelled      (or fully refunded) a settled order puts the points back: one 'refund' line.
-- Every ledger line an order writes carries its order_id, and (order_id, kind) is unique, so a retried
-- verify, a webhook racing verify, or a cancel saved twice can never take or return points twice.
-- Only the server's service role may call these; nothing in the browser can hold or spend a point.
-- ============================================================

alter table public.sora_points_ledger add column if not exists order_id uuid references public.orders(id) on delete set null;
create unique index if not exists sora_points_ledger_order_kind_uk on public.sora_points_ledger (order_id, kind) where order_id is not null;

create table if not exists public.sora_points_holds (
  order_id    uuid primary key references public.orders(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  points      int not null check (points > 0),
  status      text not null check (status in ('held', 'committed', 'released', 'restored')),
  expires_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists sora_points_holds_live_ix on public.sora_points_holds (user_id) where status = 'held';
alter table public.sora_points_holds enable row level security;
revoke all on public.sora_points_holds from anon, authenticated;

-- Points held by unpaid orders right now (a lapsed hold no longer counts).
create or replace function public.sora_points_on_hold(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(points), 0)::int from public.sora_points_holds
   where user_id = p_user and status = 'held' and expires_at > now();
$$;
revoke all on function public.sora_points_on_hold(uuid) from public, anon, authenticated;

-- What a member can spend now: the ledger balance less live holds.
create or replace function public.sora_points_available(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select greatest(0, public.sora_points_balance(p_user) - public.sora_points_on_hold(p_user));
$$;
revoke all on function public.sora_points_available(uuid) from public, anon, authenticated;

create or replace function public.sora_points_member_active(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membership_members
                  where user_id = p_user and status = 'active' and expires_at > now());
$$;
revoke all on function public.sora_points_member_active(uuid) from public, anon, authenticated;

-- What this buyer may take off an order whose total (after coupon, with delivery and fees) is p_total rupees.
-- { active, available, cap, usable }. Read-only.
create or replace function public.points_quote(p_user uuid, p_total numeric)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare act boolean; av int; cap int;
begin
  if p_user is null or p_total is null or p_total <= 0 then
    return jsonb_build_object('active', false, 'available', 0, 'cap', 0, 'usable', 0);
  end if;
  act := public.sora_points_member_active(p_user);
  av := public.sora_points_available(p_user);
  cap := floor(p_total * 0.30)::int;
  return jsonb_build_object('active', act, 'available', av, 'cap', cap,
    'usable', case when act then greatest(0, least(av, cap)) else 0 end);
end;
$$;
revoke all on function public.points_quote(uuid, numeric) from public, anon, authenticated;

-- Hold p_points for an unpaid online order of p_user. { ok: true, status: 'held'|'already' } or
-- { ok: false, reason: 'inactive'|'balance'|'order', available? }. A refusal writes nothing.
-- One buyer's holds are serialised by an advisory lock, so two checkouts cannot both spend the same points.
create or replace function public.points_hold_for_order(p_order_id uuid, p_user uuid, p_points int, p_hold_minutes int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o record; h record; av int;
begin
  if p_order_id is null or p_user is null or coalesce(p_points, 0) <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'order');
  end if;
  perform pg_advisory_xact_lock(hashtext('sora_points:' || p_user::text));
  select id, user_id, payment_method, payment_status into o from public.orders where id = p_order_id for update;
  if o.id is null or o.user_id is distinct from p_user or o.payment_method <> 'razorpay' or o.payment_status = 'paid' then
    return jsonb_build_object('ok', false, 'reason', 'order');
  end if;
  select * into h from public.sora_points_holds where order_id = p_order_id for update;
  if h.order_id is not null then
    if h.points <> p_points then return jsonb_build_object('ok', false, 'reason', 'order'); end if;
    if h.status = 'held' and h.expires_at > now() then return jsonb_build_object('ok', true, 'status', 'already'); end if;
    if h.status = 'committed' then return jsonb_build_object('ok', true, 'status', 'already'); end if;
  end if;
  if not public.sora_points_member_active(p_user) then
    return jsonb_build_object('ok', false, 'reason', 'inactive');
  end if;
  av := public.sora_points_available(p_user);
  if av < p_points then return jsonb_build_object('ok', false, 'reason', 'balance', 'available', av); end if;
  insert into public.sora_points_holds (order_id, user_id, points, status, expires_at)
       values (p_order_id, p_user, p_points, 'held', now() + make_interval(mins => greatest(1, coalesce(p_hold_minutes, 30))))
  on conflict (order_id) do update set status = 'held', expires_at = excluded.expires_at, updated_at = now();
  return jsonb_build_object('ok', true, 'status', 'held');
end;
$$;
revoke all on function public.points_hold_for_order(uuid, uuid, int, int) from public, anon, authenticated;

-- The order is PAID: take its points for good. A lapsed or released hold is still taken (the discount was
-- given and the money moved); if that leaves the balance short, it is written to orders.hold_warnings.
create or replace function public.points_settle_order(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare h record; num text; bal int;
begin
  select * into h from public.sora_points_holds where order_id = p_order_id for update;
  if h.order_id is null then return jsonb_build_object('status', 'none'); end if;
  if h.status in ('committed', 'restored') then return jsonb_build_object('status', 'already'); end if;
  perform pg_advisory_xact_lock(hashtext('sora_points:' || h.user_id::text));
  select order_number into num from public.orders where id = p_order_id;
  insert into public.sora_points_ledger (user_id, delta, kind, note, order_id)
       values (h.user_id, -h.points, 'redeem', left('Order ' || coalesce(num, ''), 140), p_order_id)
  on conflict do nothing;
  update public.sora_points_holds set status = 'committed', updated_at = now() where order_id = p_order_id;
  bal := public.sora_points_balance(h.user_id);
  if bal < 0 then
    update public.orders set hold_warnings = coalesce(hold_warnings, '[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('kind', 'points', 'points', h.points, 'short', -bal))
     where id = p_order_id;
  end if;
  return jsonb_build_object('status', 'committed', 'points', h.points);
end;
$$;
revoke all on function public.points_settle_order(uuid) from public, anon, authenticated;

-- The payment failed or the customer changed their checkout: let the points go now.
create or replace function public.points_release_order(p_order_id uuid)
returns int language sql security definer set search_path = public as $$
  with r as (update public.sora_points_holds set status = 'released', updated_at = now()
              where order_id = p_order_id and status = 'held' returning 1)
  select count(*)::int from r;
$$;
revoke all on function public.points_release_order(uuid) from public, anon, authenticated;

-- A paid order with points is cancelled or fully refunded: the points go back, once.
create or replace function public.points_on_order_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare h record;
begin
  if not ((new.fulfillment_status = 'cancelled' and old.fulfillment_status is distinct from 'cancelled')
       or (new.payment_status = 'refunded' and old.payment_status is distinct from 'refunded')) then
    return new;
  end if;
  select * into h from public.sora_points_holds where order_id = new.id for update;
  if h.order_id is null then return new; end if;
  if h.status = 'held' then
    update public.sora_points_holds set status = 'released', updated_at = now() where order_id = new.id;
  elsif h.status = 'committed' then
    insert into public.sora_points_ledger (user_id, delta, kind, note, order_id)
         values (h.user_id, h.points, 'refund', left('Order ' || coalesce(new.order_number, '') || ' cancelled', 140), new.id)
    on conflict do nothing;
    update public.sora_points_holds set status = 'restored', updated_at = now() where order_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.points_on_order_change() from public, anon, authenticated;
drop trigger if exists sora_points_on_order_change on public.orders;
create trigger sora_points_on_order_change
  after update of fulfillment_status, payment_status on public.orders
  for each row execute function public.points_on_order_change();

-- Your wallet shows what you can spend: points held by an unpaid checkout are not counted twice.
create or replace function public.my_membership()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); m record;
begin
  if uid is null then return null; end if;
  select * into m from public.membership_members where user_id = uid and status <> 'cancelled';
  return jsonb_build_object(
    'member', case when m.user_id is null then null else jsonb_build_object(
      'tier', m.tier, 'serial', m.serial, 'seats', public.membership_tier_seats(m.tier), 'card_name', m.card_name,
      'activated_at', m.activated_at, 'expires_at', m.expires_at, 'status', m.status,
      'active', m.status = 'active' and m.expires_at > now(), 'suspended', m.status = 'suspended') end,
    'points', public.sora_points_available(uid),
    'on_hold', public.sora_points_on_hold(uid),
    'history', (select coalesce(jsonb_agg(h order by h.created_at desc), '[]') from (
      select delta, kind, note, created_at from public.sora_points_ledger where user_id = uid order by created_at desc limit 30) h));
end;
$$;
revoke all on function public.my_membership() from public;
grant execute on function public.my_membership() to authenticated;

-- The server (service role) is the only caller.
grant execute on function public.sora_points_on_hold(uuid) to service_role;
grant execute on function public.sora_points_available(uuid) to service_role;
grant execute on function public.sora_points_member_active(uuid) to service_role;
grant execute on function public.points_quote(uuid, numeric) to service_role;
grant execute on function public.points_hold_for_order(uuid, uuid, int, int) to service_role;
grant execute on function public.points_settle_order(uuid) to service_role;
grant execute on function public.points_release_order(uuid) to service_role;
grant select, insert, update on public.sora_points_holds to service_role;
