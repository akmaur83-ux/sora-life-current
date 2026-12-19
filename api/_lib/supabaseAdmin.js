// ============================================================
// Server-only Supabase access for order writes.
//
// Uses the service-role key, which bypasses RLS. This module must ONLY
// ever be imported by server-side API routes — never by anything that is
// bundled for the browser. The orders table has no public insert/update
// policy, so this is the only path that can create or mark an order paid.
// ============================================================

const REST_TIMEOUT_MS = 10000;

export function getSupabaseConfig() {
  // The Supabase URL is already configured for the frontend build; the same
  // value is reused at runtime here. The service-role key is server-only.
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  // Anon/publishable key, used only as the apikey when validating a
  // customer's access token (least privilege). Optional — falls back to the
  // service key server-side if unset. Never sent to the browser.
  const anonKey =
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || null;
  return { url, serviceKey, anonKey, configured: Boolean(url && serviceKey) };
}

/**
 * Resolve the authenticated customer's user id from a Supabase access token
 * carried in the `Authorization: Bearer <token>` header — or null when there
 * is no token / it is invalid / expired / cannot be checked.
 *
 * Security: the id is taken from Supabase's own /auth/v1/user response AFTER
 * it validates the JWT's signature. A client-supplied user_id is NEVER
 * trusted (this function ignores the request body entirely). Failure is
 * intentionally non-fatal and returns null, so a bad/missing token simply
 * produces a guest order rather than blocking checkout.
 */
export async function getUserIdFromToken(authHeader, cfg) {
  const raw = typeof authHeader === 'string' ? authHeader : '';
  const token = raw.startsWith('Bearer ') ? raw.slice(7).trim() : '';
  if (!token) return null;

  const apikey = cfg?.anonKey || cfg?.serviceKey;
  if (!cfg?.url || !apikey) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REST_TIMEOUT_MS);
  try {
    const res = await fetch(`${cfg.url}/auth/v1/user`, {
      headers: { apikey, Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const user = await res.json();
    return user && typeof user.id === 'string' ? user.id : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function rest(path, { method = 'GET', body, headers = {}, url, serviceKey } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REST_TIMEOUT_MS);
  try {
    const res = await fetch(`${url}/rest/v1/${path}`, {
      method,
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const err = new Error(data?.message || `Supabase responded ${res.status}`);
      err.status = res.status;
      err.details = data;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

/** Load the trusted product rows for a set of cart ids (biosash_id or numeric id). */
export async function fetchProductsForCart(ids, cfg) {
  const quoted = ids.map((i) => `"${String(i).replace(/"/g, '')}"`).join(',');
  const numeric = ids.filter((i) => /^\d+$/.test(String(i)));

  // `stock` is required for the sold-out check in computeOrderTotal. It is a
  // boolean "in stock" flag on this table, not a count (see adminApi.js).
  const select = 'id,biosash_id,name,original_price,discount_percent,sale_price,is_active,stock';
  const byBiosash = await rest(
    `products?select=${select}&biosash_id=in.(${quoted})`,
    cfg
  );
  let byId = [];
  if (numeric.length) {
    byId = await rest(`products?select=${select}&id=in.(${numeric.join(',')})`, cfg);
  }

  const merged = new Map();
  [...byBiosash, ...byId].forEach((r) => merged.set(r.id, r));
  return [...merged.values()];
}

// Columns introduced by migration 0006. If that migration has not been run
// on this project yet, PostgREST rejects the insert with PGRST204 ("column
// not found"). Checkout must not break because a migration is pending, so the
// insert is retried once without them — the order is still created with a
// correct, server-computed amount_paise, just without the itemised billing.
const OPTIONAL_ORDER_COLUMNS = [
  'billing', 'mrp_total', 'item_total', 'product_discount', 'coupon_code',
  'coupon_discount', 'shipping_fee', 'platform_fee', 'packaging_fee',
  'taxable_amount', 'tax_total', 'tax_mode', 'billing_address',
  'invoice_number', 'invoiced_at',
  // Added by migration 0018. Same tolerance as the 0006 columns: an
  // un-migrated deployment loses duplicate-submit protection but still
  // checks out.
  'idempotency_key',
];

export async function insertOrder(order, cfg) {
  try {
    const rows = await rest('orders', {
      ...cfg,
      method: 'POST',
      body: order,
      headers: { Prefer: 'return=representation' },
    });
    return Array.isArray(rows) ? rows[0] : rows;
  } catch (err) {
    const unknownColumn = err?.details?.code === 'PGRST204'
      || /column .* does not exist/i.test(err?.message || '');
    if (!unknownColumn) throw err;

    const stripped = { ...order };
    for (const c of OPTIONAL_ORDER_COLUMNS) delete stripped[c];
    console.warn('[orders] billing columns missing — run migration 0006. Inserting core order only.');
    const rows = await rest('orders', {
      ...cfg,
      method: 'POST',
      body: stripped,
      headers: { Prefer: 'return=representation' },
    });
    return Array.isArray(rows) ? rows[0] : rows;
  }
}

export async function findOrderByRazorpayOrderId(razorpayOrderId, cfg) {
  const rows = await rest(
    `orders?select=*&razorpay_order_id=eq.${encodeURIComponent(razorpayOrderId)}&limit=1`,
    cfg
  );
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

/** Used by the guest order-lookup route (Purchase Passport). Returns the
 * full row — callers must check ownership (email match) before returning
 * anything to the browser, and must sanitize before sending it. */
export async function findOrderByNumber(orderNumber, cfg) {
  const rows = await rest(
    `orders?select=*&order_number=eq.${encodeURIComponent(orderNumber)}&limit=1`,
    cfg
  );
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

/**
 * Patch an order by id.
 *
 * `opts.unlessPaid` adds a WHERE clause so the update only touches an order
 * that is not already paid. That guard is what makes payment state MONOTONIC:
 * a late `payment.failed` webhook, a replayed callback, or a forged /verify
 * attempt racing a genuine one can no longer flip a captured order back to
 * failed. Postgres evaluates the filter and the write in one statement, so
 * two concurrent callers cannot both win.
 *
 * Returns the updated row, or undefined when the guard matched nothing —
 * which callers read as "someone else already settled this order".
 */
export async function updateOrderById(id, patch, cfg, opts = {}) {
  const filters = [`id=eq.${encodeURIComponent(id)}`];
  if (opts.unlessPaid) {
    // payment_status may legitimately be NULL on very old rows, and a bare
    // `neq.paid` would skip those (SQL three-valued logic), so match them
    // explicitly rather than silently refusing to update them.
    filters.push('or=(payment_status.is.null,payment_status.neq.paid)');
  }
  if (opts.ifRazorpayOrderMissing) {
    filters.push('razorpay_order_id=is.null');
  }
  const rows = await rest(`orders?${filters.join('&')}`, {
    ...cfg,
    method: 'PATCH',
    body: { ...patch, updated_at: new Date().toISOString() },
    headers: { Prefer: 'return=representation' },
  });
  return Array.isArray(rows) ? rows[0] : rows;
}

/**
 * Look up an order previously created under the same client idempotency key.
 * Returns null when the key is unknown OR when migration 0018 has not been
 * applied yet (the column simply does not exist), so checkout keeps working
 * on an un-migrated deployment exactly as it does today.
 */
export async function findOrderByIdempotencyKey(key, cfg) {
  if (!key) return null;
  try {
    const rows = await rest(
      `orders?select=*&idempotency_key=eq.${encodeURIComponent(key)}&limit=1`,
      cfg
    );
    return Array.isArray(rows) && rows.length ? rows[0] : null;
  } catch (err) {
    // PGRST100/42703 = the column is not there yet. Not a fault.
    if (isMissingRelation(err) || err?.details?.code === '42703') return null;
    if (/column .* does not exist/i.test(err?.message || '')) return null;
    return null;
  }
}

// ============================================================
// Variants, coupons and payment transactions.
//
// All of these read tables introduced by migration 0006. Until that
// migration is applied the tables do not exist and PostgREST answers 404 /
// PGRST205. Every helper below therefore degrades to "no data" instead of
// throwing, so an un-migrated deployment keeps checking out exactly as it
// does today (base product prices, no tax block) rather than erroring.
// ============================================================

/** True when the failure means "relation does not exist", not a real fault. */
function isMissingRelation(err) {
  const code = err?.details?.code;
  return err?.status === 404 || code === 'PGRST205' || code === '42P01';
}

/**
 * Trusted variant rows for the variant ids present in the cart.
 * Only active variants are returned; an inactive one simply will not resolve
 * and computeOrderTotal then rejects the line.
 */
export async function fetchVariantsForCart(variantIds, cfg) {
  const ids = [...new Set((variantIds || []).filter(Boolean).map(String))];
  if (!ids.length) return [];
  const quoted = ids.map((i) => `"${i.replace(/"/g, '')}"`).join(',');
  const select = 'id,product_id,label,sku,mrp,sale_price,gst_rate,stock,is_active,weight_grams,volume_ml,image_url';
  try {
    return await rest(`product_variants?select=${select}&id=in.(${quoted})`, cfg);
  } catch (err) {
    if (isMissingRelation(err)) {
      console.warn('[variants] product_variants table not present — run migration 0006. Falling back to base prices.');
      return [];
    }
    throw err;
  }
}

// ---- Fashion catalogue (0033) ------------------------------------------------
// Read the same way the wellness rows above are: the browser sent ids, the
// price is whatever these rows say. Both tables are absent until 0033 is
// applied; a fashion line against a missing table is then simply "no longer
// available" rather than a crash.
export async function fetchFashionProductsForCart(ids, cfg) {
  const clean = [...new Set((ids || []).filter(Boolean).map(String))];
  if (!clean.length) return [];
  const quoted = clean.map((i) => `"${i.replace(/"/g, '')}"`).join(',');
  const select = 'id,name,slug,mrp,sale_price,is_active';
  try {
    return await rest(`fashion_products?select=${select}&id=in.(${quoted})`, cfg);
  } catch (err) {
    if (isMissingRelation(err)) { console.warn('[fashion] fashion_products table not present — run migration 0033.'); return []; }
    throw err;
  }
}

export async function fetchFashionVariantsForCart(variantIds, cfg) {
  const ids = [...new Set((variantIds || []).filter(Boolean).map(String))];
  if (!ids.length) return [];
  const quoted = ids.map((i) => `"${i.replace(/"/g, '')}"`).join(',');
  const select = 'id,product_id,size,colour,colour_hex,sku,stock,price_override,is_active';
  try {
    return await rest(`fashion_variants?select=${select}&id=in.(${quoted})`, cfg);
  } catch (err) {
    if (isMissingRelation(err)) return [];
    throw err;
  }
}

/**
 * Every trusted row a priced cart needs, from both catalogues. Wellness ids
 * go to products/product_variants exactly as before; fashion ids go to the
 * fashion tables. The two never mix.
 */
// ---- Home & Living (0035) ----------------------------------------------------
// Read from the BASE tables with an explicit store filter, not through a
// compatibility view: 0034 created fashion_products / fashion_variants as views
// over catalogue_* where store = 'fashion', and no such view exists for this
// store. Filtering here needs no migration. The store column is NOT NULL with a
// CHECK, cannot be changed after insert, and a variant's store must match its
// product's (0034's triggers), so no row reaches this filter from another store.
export async function fetchHomeLivingProductsForCart(ids, cfg) {
  const clean = [...new Set((ids || []).filter(Boolean).map(String))];
  if (!clean.length) return [];
  const quoted = clean.map((i) => `"${i.replace(/"/g, '')}"`).join(',');
  // gst_rate is not selected: the line is charged at the default slab (pricing.js).
  const select = 'id,name,slug,sku,mrp,sale_price,stock,is_active';
  try {
    return await rest(`catalogue_products?select=${select}&store=eq.homeliving&id=in.(${quoted})`, cfg);
  } catch (err) {
    if (isMissingRelation(err)) { console.warn('[homeliving] catalogue_products not present — run migrations 0034 and 0035.'); return []; }
    throw err;
  }
}

// EVERY active variant of the cart's products, not just the ids the browser
// named: the server has to know whether a product HAS variants before it can
// decide that a line naming none is unfinished rather than variant-less.
export async function fetchHomeLivingVariantsForCart(productIds, cfg) {
  const clean = [...new Set((productIds || []).filter(Boolean).map(String))];
  if (!clean.length) return [];
  const quoted = clean.map((i) => `"${i.replace(/"/g, '')}"`).join(',');
  const select = 'id,product_id,size,colour,sku,stock,price_override,is_active';
  try {
    return await rest(`catalogue_variants?select=${select}&store=eq.homeliving&is_active=eq.true&product_id=in.(${quoted})`, cfg);
  } catch (err) {
    if (isMissingRelation(err)) return [];
    throw err;
  }
}

export async function fetchCartRows(items, cfg) {
  // A line with no catalogue is wellness. Grocery never arrives here (Cart
  // blocks it); a catalogue the server does not know was already dropped by
  // validateCartPayload, so such a line is wellness and is refused there.
  const wellness = items.filter((i) => !i.catalogue);
  const fashion = items.filter((i) => i.catalogue === 'fashion');
  const homeliving = items.filter((i) => i.catalogue === 'homeliving');
  const [products, variantRows, fashionProductRows, fashionVariantRows, homeLivingProductRows, homeLivingVariantRows] = await Promise.all([
    wellness.length ? fetchProductsForCart(wellness.map((i) => i.id), cfg) : Promise.resolve([]),
    wellness.length ? fetchVariantsForCart(wellness.map((i) => i.variantId), cfg) : Promise.resolve([]),
    fetchFashionProductsForCart(fashion.map((i) => i.id), cfg),
    fetchFashionVariantsForCart(fashion.map((i) => i.variantId), cfg),
    fetchHomeLivingProductsForCart(homeliving.map((i) => i.id), cfg),
    fetchHomeLivingVariantsForCart(homeliving.map((i) => i.id), cfg),
  ]);
  return { products, variantRows, fashionProductRows, fashionVariantRows, homeLivingProductRows, homeLivingVariantRows };
}

/** All active variants for a product (admin/PDP hydration). */
export async function fetchVariantsForProducts(productIds, cfg) {
  const ids = [...new Set((productIds || []).filter((n) => /^\d+$/.test(String(n))))];
  if (!ids.length) return [];
  const select = 'id,product_id,label,size,unit,sku,mrp,sale_price,gst_rate,stock,is_active,sort_order,image_url';
  try {
    return await rest(
      `product_variants?select=${select}&product_id=in.(${ids.join(',')})&is_active=eq.true&order=sort_order.asc`,
      cfg
    );
  } catch (err) {
    if (isMissingRelation(err)) return [];
    throw err;
  }
}

/**
 * Look up a coupon by code WITHOUT judging it.
 *
 * This replaced fetchCouponByCode, which folded the active/window/limit
 * checks into its SQL and returned null for every kind of failure. That was
 * fine while create-order was the only caller — it just needed "usable or
 * not" — but it cannot tell a customer WHICH rule they fell foul of, and a
 * second copy of the rules living in a PostgREST query string is exactly the
 * drift this build exists to remove.
 *
 * The row comes back unjudged; validateCoupon() in coupons.js is now the
 * single place that decides, for the quote and for the order alike.
 */
export async function fetchCouponRowByCode(code, cfg) {
  const clean = typeof code === 'string' ? code.trim().toUpperCase().slice(0, 40) : '';
  if (!clean) return null;
  try {
    const rows = await rest(
      `coupons?select=*&code=eq.${encodeURIComponent(clean)}&limit=1`,
      cfg,
    );
    return rows?.[0] ?? null;
  } catch (err) {
    if (isMissingRelation(err)) return null;
    throw err;
  }
}

/**
 * Every coupon that is switched on. The date window, minimum order value and
 * the limits are applied by validateCoupon() against the cart in hand, so
 * this deliberately filters on nothing but is_active.
 *
 * Service-role only. coupons has no public read policy — the storefront
 * reaches these through /api/coupons/eligible rather than reading the table,
 * so a customer still cannot enumerate codes.
 */
export async function fetchActiveCoupons(cfg) {
  try {
    return (await rest('coupons?select=*&is_active=eq.true&limit=200', cfg)) || [];
  } catch (err) {
    if (isMissingRelation(err)) return [];
    throw err;
  }
}

/** How many times this buyer has already redeemed this coupon. */
export async function countCouponUsesForUser(couponId, userId, cfg) {
  if (!couponId || !userId) return null;
  try {
    const rows = await rest(
      `coupon_redemptions?select=id&coupon_id=eq.${encodeURIComponent(couponId)}`
      + `&user_id=eq.${encodeURIComponent(userId)}&limit=100`,
      cfg,
    );
    return Array.isArray(rows) ? rows.length : null;
  } catch (err) {
    if (isMissingRelation(err)) return null;
    throw err;
  }
}

/**
 * Has this buyer paid for an order before? Drives first_order_only.
 *
 * Returns null when the buyer is not identified, and null is NOT "no" —
 * validateCoupon only refuses on a definite true, so an anonymous checkout is
 * never wrongly told it is a returning customer.
 */
export async function hasPriorPaidOrder(userId, cfg) {
  if (!userId) return null;
  try {
    // payment_status, not status: status also moves on through the
    // fulfilment lifecycle (shipped, delivered, cancelled), so matching it
    // against 'paid' would stop recognising a customer's first order the
    // moment it shipped.
    const rows = await rest(
      `orders?select=id&user_id=eq.${encodeURIComponent(userId)}`
      + '&payment_status=eq.paid&limit=1',
      cfg,
    );
    return Array.isArray(rows) && rows.length > 0;
  } catch (err) {
    if (isMissingRelation(err)) return null;
    throw err;
  }
}

/**
 * Record a gateway event. gateway_payment_id is UNIQUE, so a replayed
 * webhook conflicts instead of inserting a second row. Returns
 * { inserted: false, duplicate: true } on replay rather than throwing.
 */
export async function recordPaymentTransaction(tx, cfg) {
  try {
    const rows = await rest('payment_transactions', {
      ...cfg,
      method: 'POST',
      body: tx,
      headers: { Prefer: 'return=representation' },
    });
    return { inserted: true, duplicate: false, row: rows?.[0] || null };
  } catch (err) {
    // 23505 = unique_violation -> this payment id was already recorded.
    if (err?.details?.code === '23505') return { inserted: false, duplicate: true, row: null };
    if (isMissingRelation(err)) {
      console.warn('[payments] payment_transactions table not present — run migration 0006.');
      return { inserted: false, duplicate: false, row: null };
    }
    throw err;
  }
}

/**
 * Call a Postgres function (RPC) with the service-role key. Used for the
 * atomic coupon-consume and rate-limit functions, which run their logic
 * inside the database where it can be made race-safe.
 */
export async function callRpc(fn, args, cfg) {
  return rest(`rpc/${fn}`, {
    ...cfg,
    method: 'POST',
    body: args || {},
    headers: { Prefer: 'return=representation' },
  });
}

/**
 * Consume a coupon for an order that has just been CONFIRMED PAID.
 *
 * All the enforcement lives in the DB function consume_coupon (migration
 * 0009): it locks the coupon row, so concurrent orders cannot exceed
 * usage_limit, and it is idempotent per order, so a duplicate verify/webhook
 * for the same order never double-counts. This wrapper is deliberately
 * non-fatal: the order is already paid, so a coupon-ledger hiccup (or a
 * pending 0009 migration) must never break payment confirmation.
 *
 * Returns { status } where status is one of:
 *   'consumed' | 'already' | 'exhausted' | 'user_limit' | 'no_coupon' | 'skipped'
 */
export async function consumeCouponForOrder(order, cfg) {
  const code = order?.coupon_code;
  if (!code) return { status: 'no_coupon' };
  try {
    const result = await callRpc('consume_coupon', {
      p_code: code,
      p_order_id: order.id ?? null,
      p_user_id: order.user_id ?? null,
      p_order_number: order.order_number ?? null,
    }, cfg);
    // The function returns a bare text value; PostgREST delivers it as a JSON
    // string (or, defensively, a single-element array).
    const status = typeof result === 'string'
      ? result
      : (Array.isArray(result) ? result[0] : (result?.consume_coupon ?? 'unknown'));
    return { status: status || 'unknown' };
  } catch (err) {
    // Missing function (0009 not applied yet) answers PGRST202 / 404 — treat
    // exactly like the other "migration pending" paths: log and carry on.
    console.warn('[coupon] consume skipped:', err?.message);
    return { status: 'skipped' };
  }
}

// ============================================================
// Order holds (migration 0039): stock and coupon uses held for an order.
//
// Until 0039 is applied the functions do not exist and PostgREST answers
// 404 / PGRST202. Each helper then says so ({ skipped }) and the caller
// behaves exactly as checkout did before 0039: no stock moves, and the coupon
// is consumed by consume_coupon on payment (COD: on placement).
// ============================================================

/** True when the failure means "this function does not exist yet". */
function isMissingFunction(err) {
  const code = err?.details?.code;
  return err?.status === 404 || code === 'PGRST202' || code === '42883';
}

/** A jsonb result as PostgREST delivers it: the object, or (defensively) wrapped. */
function rpcObject(out, fn) {
  if (Array.isArray(out)) return out[0] && typeof out[0] === 'object' ? (out[0][fn] ?? out[0]) : null;
  if (out && typeof out === 'object' && fn in out) return out[fn];
  return out && typeof out === 'object' ? out : null;
}

/**
 * Hold (online payment) or take (cash on delivery) what an order needs, right
 * after its row is written. Returns the database's verdict —
 *   { ok: true, reserved_until }                              placed
 *   { ok: false, reason, line?, available? }                  refused; nothing written
 * — or { skipped: true } before 0039. Any other failure THROWS: the caller
 * cannot know what was held, and a retry of the same submit asks again
 * (the function is idempotent per order).
 */
export async function reserveOrderHolds({ orderId, commit, holdMinutes, couponCode, userId, lines }, cfg) {
  try {
    const out = await callRpc('reserve_order_holds', {
      p_order_id: orderId,
      p_commit: Boolean(commit),
      p_hold_minutes: commit ? null : holdMinutes,
      p_coupon_code: couponCode || null,
      p_user_id: userId || null,
      p_lines: Array.isArray(lines) ? lines : [],
    }, cfg);
    return rpcObject(out, 'reserve_order_holds') || { ok: false, reason: 'unknown' };
  } catch (err) {
    if (isMissingFunction(err)) {
      console.warn('[holds] reserve_order_holds not present — run migration 0039. Placing the order without holds.');
      return { skipped: true };
    }
    throw err;
  }
}

/**
 * Take an online order's holds now that it is PAID. Non-fatal by contract:
 * the money has moved, so nothing here may fail the payment confirmation.
 * Before 0039 it consumes the coupon exactly as consumeCouponForOrder did.
 */
export async function settleOrderHolds(order, lines, cfg) {
  if (!order?.id) return { status: 'skipped' };
  try {
    const out = rpcObject(await callRpc('settle_order_holds', {
      p_order_id: order.id,
      p_coupon_code: order.coupon_code || null,
      p_user_id: order.user_id || null,
      p_lines: Array.isArray(lines) ? lines : [],
    }, cfg), 'settle_order_holds') || {};
    if (Array.isArray(out.warnings) && out.warnings.length) {
      // Written to orders.hold_warnings too, where the admin sees it.
      console.warn('[holds] paid order not fully honoured:', order.order_number, JSON.stringify(out.warnings));
    }
    const points = await settleOrderPoints(order, cfg);
    return { status: 'settled', ...out, points };
  } catch (err) {
    if (isMissingFunction(err)) {
      await settleOrderPoints(order, cfg);
      const consumed = await consumeCouponForOrder(order, cfg);
      return { status: 'legacy', coupon: consumed.status };
    }
    console.warn('[holds] settle failed:', err?.message);
    await settleOrderPoints(order, cfg);
    return { status: 'error' };
  }
}

/**
 * Let go of an unpaid order's live holds: its payment failed, or the customer
 * started a changed checkout. Non-fatal; an unreleased hold lapses anyway.
 */
export async function releaseOrderHolds(orderId, cfg) {
  if (!orderId) return 0;
  await releaseOrderPoints(orderId, cfg);
  try {
    const out = await callRpc('release_order_holds', { p_order_id: orderId }, cfg);
    return Number(Array.isArray(out) ? out[0] : out) || 0;
  } catch (err) {
    if (!isMissingFunction(err)) console.warn('[holds] release failed:', err?.message);
    return 0;
  }
}

// ------------------------------------------------------------
// SORA Points at checkout (0064). The server decides how many points an order uses; these only ask the
// database, which holds, takes and returns them under its own locks. Settle and release are non-fatal by
// contract (the money has moved, or nothing was charged); quote and hold are asked BEFORE any payment exists.
// ------------------------------------------------------------

/** { active, available, cap, usable } for a buyer and an order total in rupees; null when it cannot be asked. */
export async function quoteOrderPoints(userId, total, cfg) {
  if (!userId) return null;
  try {
    return rpcObject(await callRpc('points_quote', { p_user: userId, p_total: total }, cfg), 'points_quote');
  } catch (err) {
    console.warn('[points] quote failed:', err?.message);
    return null;
  }
}

/** Hold points on an unpaid online order. { ok, status } or { ok: false, reason }; throws when there is no answer. */
export async function holdOrderPoints({ orderId, userId, points, holdMinutes }, cfg) {
  const out = await callRpc('points_hold_for_order', {
    p_order_id: orderId, p_user: userId, p_points: points, p_hold_minutes: holdMinutes,
  }, cfg);
  return rpcObject(out, 'points_hold_for_order') || { ok: false, reason: 'unknown' };
}

async function settleOrderPoints(order, cfg) {
  if (!order?.id) return null;
  try {
    return rpcObject(await callRpc('points_settle_order', { p_order_id: order.id }, cfg), 'points_settle_order');
  } catch (err) {
    if (!isMissingFunction(err)) console.warn('[points] settle failed:', order.order_number, err?.message);
    return null;
  }
}

async function releaseOrderPoints(orderId, cfg) {
  try {
    await callRpc('points_release_order', { p_order_id: orderId }, cfg);
  } catch (err) {
    if (!isMissingFunction(err)) console.warn('[points] release failed:', err?.message);
  }
}

/**
 * Mark a cash-on-delivery order's cash collected AND record which admin did
 * it, in one transaction (migration 0040's mark_cod_collected). Returns the
 * order's new payment fields with `collected_by`; null when the guard matched
 * nothing (not COD, already paid, or cancelled); or { skipped: true } before
 * 0040 is applied, when the caller falls back to the unrecorded write.
 */
export async function markCodCollected(orderId, admin, invoiceNumber, cfg) {
  try {
    const out = await callRpc('mark_cod_collected', {
      p_order_id: orderId,
      p_admin_user_id: admin.id,
      p_admin_email: admin.email || null,
      p_invoice_number: invoiceNumber,
    }, cfg);
    return rpcObject(out, 'mark_cod_collected');
  } catch (err) {
    if (isMissingFunction(err)) {
      console.warn('[orders] mark_cod_collected not present — run migration 0040. Recording the cash without the admin.');
      return { skipped: true };
    }
    throw err;
  }
}

/**
 * Remove an order row that was never placed: written a moment ago, then
 * refused its holds (the reservation writes nothing on a refusal). Guarded to
 * an unpaid row, so it can never touch an order that has taken money.
 */
export async function deleteUnplacedOrder(orderId, cfg) {
  if (!orderId) return;
  await rest(`orders?id=eq.${encodeURIComponent(orderId)}&payment_status=eq.pending`, { ...cfg, method: 'DELETE' });
}

/**
 * Creator Program Part 2 — record an attributed-sale conversion for an order.
 *
 * Non-fatal by contract: attribution must NEVER block a legitimate order. The
 * creator identity and amounts are resolved/validated inside the DB function;
 * this passes only the order id, the opaque visitor id, the authenticated
 * user id, and the SERVER-computed totals (never browser amounts).
 */
export async function recordConversion({ orderId, orderNumber, visitorId, userId, totals, items }, cfg) {
  try {
    const out = await callRpc('record_conversion', {
      p_order_id: orderId,
      p_order_number: orderNumber ?? null,
      p_visitor_id: visitorId ?? null,
      p_user_id: userId ?? null,
      p_totals: totals || {},
      p_items: items || [],
    }, cfg);
    return (out && typeof out === 'object' && !Array.isArray(out)) ? out : (Array.isArray(out) ? out[0] : { ok: false });
  } catch (err) {
    // Missing table/function (0013 not applied) or any hiccup: skip silently.
    console.warn('[attribution] conversion skipped:', err?.message);
    return { ok: false, reason: 'skipped' };
  }
}

/** Transition an order's conversion (e.g. pending -> eligible on paid). Non-fatal. */
export async function setConversionStatus(orderId, status, reason, cfg) {
  try {
    return await callRpc('set_conversion_status', { p_order_id: orderId, p_status: status, p_reason: reason ?? null }, cfg);
  } catch (err) {
    console.warn('[attribution] status transition skipped:', err?.message);
    return { ok: false, reason: 'skipped' };
  }
}

/** Payment trail for one order (admin order detail). */
export async function fetchPaymentTransactions(orderId, cfg) {
  if (!orderId) return [];
  try {
    return await rest(
      `payment_transactions?select=*&order_id=eq.${encodeURIComponent(orderId)}&order=created_at.desc`,
      cfg
    );
  } catch (err) {
    if (isMissingRelation(err)) return [];
    throw err;
  }
}
