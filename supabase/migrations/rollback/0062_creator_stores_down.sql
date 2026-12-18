-- Undo 0062: the 0031 commission trigger, no stores. Store conversions stay as plain conversions (their rate is snapshotted on the ledger).
create or replace function public.creator_conversion_commission_sync()
returns trigger language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_rate   numeric;
  v_amount numeric;
  v_hold   int;
  v_ccl    public.creator_commission_ledger%rowtype;
  v_bucket text;
  v_delta  numeric;
  v_tier   jsonb;
  v_lifetime numeric;
  v_delivered timestamptz;
begin
  -- EARN: on transition into 'eligible', create exactly one commission entry.
  if new.status = 'eligible' and (tg_op = 'INSERT' or old.status is distinct from 'eligible') then
    if not exists (select 1 from public.creator_commission_ledger where conversion_id = new.id and type = 'commission') then
      -- 0031 RATE: the tier the creator has EARNED on confirmed lifetime sales
      -- at this moment. Snapshotted on the row; a later tier change never
      -- touches it. A campaign override still wins outright; the creator's
      -- default_commission_rate acts as a floor so a negotiated rate above
      -- the ladder is honoured.
      v_lifetime := public.creator_confirmed_sales_total(new.creator_id);
      v_tier := public.creator_tier_for_sales(v_lifetime);
      select coalesce(
               (select commission_rate_override from public.creator_campaigns where id = new.campaign_id),
               greatest(coalesce((v_tier->>'rate')::numeric, 0),
                        coalesce((select default_commission_rate from public.creator_partners where id = new.creator_id), 0)),
               0)
        into v_rate;
      v_hold := coalesce((public.creator_payout_config()->>'settlement_hold_days')::int, 7);
      v_amount := round(coalesce(new.eligible_sales,0) * v_rate / 100.0, 2);
      -- 0031 MATURITY: confirmation is hold days after DELIVERY, so the row
      -- has no available_at until the order is marked delivered (the orders
      -- trigger below fills it in). An order already delivered gets it now.
      select delivered_at into v_delivered from public.orders where id = new.order_id;
      insert into public.creator_commission_ledger (
        creator_id, conversion_id, order_id, type, status, amount, currency,
        commission_rate, eligible_sales, available_at, metadata
      ) values (
        new.creator_id, new.id, new.order_id, 'commission', 'held', v_amount, coalesce(new.currency,'INR'),
        v_rate, new.eligible_sales,
        case when v_delivered is not null then v_delivered + make_interval(days => v_hold) else null end,
        jsonb_build_object('source','conversion_eligible',
          'tier_level', (v_tier->>'level')::int, 'tier_rank', v_tier->>'rank', 'tier_rate', (v_tier->>'rate')::numeric,
          'lifetime_confirmed_sales_at_earn', v_lifetime)
      );
    end if;
  end if;

  -- REVERSE: eligible_sales dropped (refund/partial) on a conversion that has a
  -- commission. Reverse the delta at the ORIGINAL snapshot rate, into the same
  -- bucket the money currently sits in (held/available); if already reserved or
  -- paid, book the reversal as an available debt (offsets future earnings).
  if tg_op = 'UPDATE' and coalesce(new.eligible_sales,0) < coalesce(old.eligible_sales,0) then
    select * into v_ccl from public.creator_commission_ledger where conversion_id = new.id and type = 'commission';
    if found then
      v_delta := round((coalesce(old.eligible_sales,0) - coalesce(new.eligible_sales,0)) * coalesce(v_ccl.commission_rate,0) / 100.0, 2);
      if v_delta > 0 then
        v_bucket := case when v_ccl.status in ('held') then 'held' else 'available' end;
        -- 0031: a held reversal matures WITH its commission. Without this it
        -- had no available_at, never left 'held', and was never deducted.
        insert into public.creator_commission_ledger (
          creator_id, conversion_id, order_id, type, status, amount, currency,
          commission_rate, eligible_sales, available_at, metadata
        ) values (
          v_ccl.creator_id, new.id, new.order_id, 'reversal', v_bucket, -v_delta, v_ccl.currency,
          v_ccl.commission_rate, new.eligible_sales,
          case when v_bucket = 'held' then v_ccl.available_at else null end,
          jsonb_build_object('reason','conversion_refund','from_eligible',old.eligible_sales,'to_eligible',new.eligible_sales)
        );
      end if;
    end if;
  end if;

  -- Full cancel/reversal that wasn't a numeric drop: mark commission reversed.
  if tg_op = 'UPDATE' and new.status in ('cancelled','reversed') and old.status not in ('cancelled','reversed') then
    update public.creator_commission_ledger
      set status = 'reversed'
      where conversion_id = new.id and type = 'commission' and status in ('held','available');
  end if;

  return new;
end $$;

drop function if exists public.store_config();
drop function if exists public.store_margin(bigint);
drop function if exists public.store_enabled(bigint);
drop function if exists public.store_effective_markup(numeric, bigint);
drop function if exists public.my_store();
drop function if exists public.my_store_save(text, text, text, text, text, text);
drop function if exists public.my_store_set_status(text);
drop function if exists public.my_store_item_put(bigint, numeric, text, int);
drop function if exists public.my_store_item_remove(bigint);
drop function if exists public.my_store_order(bigint[]);
drop function if exists public.store_pickable_products();
drop function if exists public.my_product_request(jsonb);
drop function if exists public.my_product_requests();
drop function if exists public.store_public(text);
drop function if exists public.store_checkout_terms(text, bigint[]);
drop function if exists public.record_store_conversion(uuid, text, uuid, uuid, jsonb, jsonb, numeric);
drop function if exists public.admin_stores();
drop function if exists public.admin_store_items(uuid);
drop function if exists public.admin_store_manage(uuid, text, text);
drop function if exists public.admin_store_terms();
drop function if exists public.admin_store_terms_set(bigint[], numeric, boolean);
drop function if exists public.admin_store_config_set(boolean, text[], text[]);
drop function if exists public.admin_product_requests();
drop function if exists public.admin_product_request_decide(bigint, text, text);
drop function if exists public.store_base_price(public.products);
alter table public.creator_conversions drop constraint if exists creator_conversions_rate_override_ck;
alter table public.creator_conversions drop constraint if exists creator_conversions_source_ck;
alter table public.creator_conversions drop column if exists rate_override, drop column if exists store_id, drop column if exists source;
drop table if exists public.creator_product_requests;
drop table if exists public.product_store_terms;
drop table if exists public.creator_store_items;
drop table if exists public.creator_stores;
delete from public.site_settings where key = 'creator_store';
