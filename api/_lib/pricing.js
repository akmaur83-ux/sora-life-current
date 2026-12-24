// ============================================================
// TRUSTED SERVER-SIDE PRICING
//
// The browser sends only product identifiers, variant identifiers and
// quantities. Every price and the final payable amount are recalculated here
// from the database row, so a tampered price/amount in DevTools cannot change
// what is actually charged.
//
// Kept dependency-free and side-effect-free so it can be unit-tested
// directly (see scripts/test-payment-logic.mjs).
// ============================================================
import { computeTax, getTaxConfig, round2 } from './tax.js';

// Mirrors the delivery options shown at checkout. Server-authoritative.
//
// Standard is the ONLY method this store offers. Brands ship standard, so
// Express and Scheduled were withdrawn and the published Shipping Policy has
// documented Standard-only since a651320. Their absence from this map is what
// makes them unbuyable: the method resolution below falls back to 'std' for
// anything it does not recognise, so a payload naming 'exp' is priced AND
// stored as Standard at ₹0 rather than rejected — a tampered payload gets the
// honest price, and the payment path gains no new failure mode. Orders placed
// before the withdrawal keep the method and the fee they were charged;
// nothing re-prices a placed order.
//
// The fee is ABSOLUTE: Standard is free at every basket size because its fee
// is ₹0, not because a threshold zeroed it. A threshold used to exist here and
// silently made a ₹700 basket ship Express for free.
export const DELIVERY_FEES = { std: 0 };
export const MAX_QTY_PER_LINE = 20;

// ---- SORA Creator Store (0062, owner 2026-12-18) ----
// 0074 (owner, 2026-12-22): a store sells anything from the three catalogues at SORA's price plus whole rupees of the
// owner's choosing, never above the MRP and never below SORA's price. The owner earns SORA's margin on SORA's price plus
// all of what they added. The rupees and the margin come from the database (shop_terms), never the browser. The same
// arithmetic as src/lib/creatorStore.js.
export const STORE_SHARE_MAX = 0.95; // a guard on the share of a line, matching the database's own ceiling
export const STORE_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/;
export function storeLinePrice(base, mrp, add) {
  const b = Math.round(Number(base) || 0);
  if (b <= 0) return 0;
  const cap = Math.max(b, Math.round(Number(mrp) || 0));
  return Math.max(b, Math.min(cap, b + Math.max(0, Math.round(Number(add) || 0))));
}
/**
 * A store line's price: what the live store asks, capped by what the shopper SAW (so a price raised after they added it
 * never surprises them). No live store, or a product it doesn't sell: SORA's price and no store on the line.
 * storeMarkup (a percentage) is what carts saved before 0074 carry.
 */
export function storeLine(item, ref, unit, unitMrp, storeTerms) {
  const t = item.store && storeTerms instanceof Map ? storeTerms.get(`${item.store}|${ref}`) : null;
  if (!t) return { unit, extra: null };
  const seen = item.storeAdd != null ? item.storeAdd : item.storeMarkup != null ? Math.round((unit * item.storeMarkup) / 100) : Infinity;
  return { unit: storeLinePrice(unit, unitMrp, Math.min(Number(t.add) || 0, seen)),
    extra: { store_slug: item.store, store_id: t.storeId, store_base_unit: unit, store_margin_pct: Number(t.margin) || 0 } };
}
/** The share of a store line's price the creator earns: (margin × base + markup in ₹) ÷ price. */
export function storeEarnShare(base, unit, margin) {
  const b = Number(base) || 0; const u = Math.max(b, Number(unit) || 0);
  if (u <= 0) return 0;
  return Math.min(STORE_SHARE_MAX, (b * (Number(margin) || 0) / 100 + (u - b)) / u);
}
export const MAX_LINES = 50;

/**
 * Collapse repeated lines for the same product+variant into one line.
 *
 * A cart can legitimately carry the same SKU twice (added from the PDP and
 * again from a quick-add), and stock was previously validated per line — so
 * "qty 4" plus "qty 5" of a variant with 6 in stock passed twice and oversold.
 * Merging first means every downstream quantity/stock check sees the real
 * total the customer is asking for.
 *
 * Returns { ok: true, items } or { ok: false, error }.
 */
export function normalizeCartLines(items) {
  const merged = new Map();
  for (const item of items) {
    // Same product AND same variant is the same physical thing. A line with
    // no variant is kept distinct from a variant line of the same product.
    // A fashion or Home & Living line lives in a different catalogue, so its
    // key says so: products of two stores can never merge, whatever their ids
    // look like. A wellness line carries no catalogue, so its key is unchanged.
    // A SORA Store line (0062) is its own line: the same product bought from a creator's store is priced by that
    // store, so it never merges with — or prices — the same product bought straight from SORA.
    const key = `${item.catalogue ? `${item.catalogue}:` : ''}${item.store ? `store:${item.store}:` : ''}${item.id}::${item.variantId ?? ''}`;
    const seen = merged.get(key);
    if (seen) {
      seen.qty += item.qty;
      // Keep the first non-empty label; it is only ever used for display and
      // is overwritten by the trusted variant row when one resolves.
      if (!seen.variant && item.variant) seen.variant = item.variant;
    } else {
      merged.set(key, { ...item });
    }
  }
  const out = [...merged.values()];
  for (const line of out) {
    // The per-line cap must hold for the MERGED quantity, otherwise splitting
    // one oversized line into several was enough to walk straight past it.
    if (line.qty > MAX_QTY_PER_LINE) {
      return { ok: false, error: 'Invalid quantity in cart.' };
    }
  }
  return { ok: true, items: out };
}

/**
 * Validate the raw cart payload shape from the browser.
 * Returns { ok: true, items } or { ok: false, error }.
 */
export function validateCartPayload(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, error: 'Your cart is empty.' };
  }
  if (rawItems.length > MAX_LINES) {
    return { ok: false, error: 'Too many items in cart.' };
  }
  const items = [];
  for (const raw of rawItems) {
    if (!raw || (typeof raw.id !== 'string' && typeof raw.id !== 'number')) {
      return { ok: false, error: 'Invalid item in cart.' };
    }
    const qty = Number(raw.qty);
    // Integer, positive, bounded — blocks 0, negatives, fractions, NaN.
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_LINE) {
      return { ok: false, error: 'Invalid quantity in cart.' };
    }
    items.push({
      id: String(raw.id),
      qty,
      // Identifier only. Its price is looked up server-side; a price sent
      // alongside it is ignored entirely.
      variantId: raw.variantId != null ? String(raw.variantId).slice(0, 64) : null,
      variant: typeof raw.variant === 'string' ? raw.variant.slice(0, 120) : null,
      // Which catalogue the id belongs to. A closed list — anything else is
      // dropped, so an unknown store's line is looked up in the wellness
      // tables, found missing, and refused. A wellness line carries nothing,
      // exactly as before this field existed.
      ...(raw.catalogue === 'fashion' || raw.catalogue === 'homeliving' ? { catalogue: raw.catalogue } : {}),
      // A SORA Store line (0062): the store's link, and the markup the shopper SAW, used only to cap the price —
      // never to raise it. Anything malformed is dropped and the line is priced as SORA's.
      ...(typeof raw.store === 'string' && STORE_SLUG_RE.test(raw.store)
        ? { store: raw.store, ...(raw.storeAdd != null && Number.isFinite(Number(raw.storeAdd)) && Number(raw.storeAdd) >= 0 ? { storeAdd: Math.round(Number(raw.storeAdd)) }
          : raw.storeMarkup != null && Number.isFinite(Number(raw.storeMarkup)) && Number(raw.storeMarkup) >= 0 ? { storeMarkup: Math.min(Number(raw.storeMarkup), 100) } : {}) }
        : {}),
    });
  }
  return normalizeCartLines(items);
}

/**
 * The price a customer actually pays for one unit, taken from the DB row.
 * Prefers the stored sale_price; falls back to recomputing it from
 * original_price + discount_percent if sale_price is absent/stale.
 */
export function trustedUnitPrice(row) {
  const original = Number(row.original_price) || 0;
  const discount = Number(row.discount_percent) || 0;
  const sale = row.sale_price == null ? null : Number(row.sale_price);
  if (sale != null && Number.isFinite(sale) && sale > 0) return Math.round(sale);
  if (original > 0) return Math.round(original * (1 - discount / 100));
  return 0;
}

/** The undiscounted reference price (MRP) for one unit. */
export function trustedUnitMrp(row) {
  const original = Number(row.original_price) || 0;
  if (original > 0) return Math.round(original);
  return trustedUnitPrice(row);
}

/**
 * Resolve the trusted price for a specific variant.
 *
 * A variant row carries its own absolute mrp/sale_price rather than a delta,
 * so "750 ml costs more than 250 ml" is expressed as data, not arithmetic in
 * a UI component. Returns null when the variant is unusable, so the caller
 * can reject the line instead of silently charging the base price for a
 * larger pack.
 */
export function trustedVariantPrice(variantRow) {
  if (!variantRow || variantRow.is_active === false) return null;
  const sale = variantRow.sale_price == null ? null : Number(variantRow.sale_price);
  const mrp = variantRow.mrp == null ? null : Number(variantRow.mrp);
  const price = sale != null && Number.isFinite(sale) && sale > 0
    ? Math.round(sale)
    : (mrp != null && Number.isFinite(mrp) && mrp > 0 ? Math.round(mrp) : null);
  if (price == null || price <= 0) return null;
  return {
    price,
    mrp: mrp != null && Number.isFinite(mrp) && mrp > 0 ? Math.round(mrp) : price,
    sku: variantRow.sku || null,
    label: variantRow.label || null,
    gstRate: Number.isFinite(Number(variantRow.gst_rate)) ? Number(variantRow.gst_rate) : null,
    stock: variantRow.stock,
  };
}

/**
 * The trusted price of one fashion variant: the variant's own override when
 * it carries one, otherwise the product's sale price, otherwise its MRP.
 * Whole rupees, like every other payable figure here. Returns null when
 * nothing usable is priced, so the caller refuses the line rather than
 * charging zero.
 */
export function trustedFashionPrice(productRow, variantRow) {
  if (!productRow || !variantRow) return null;
  const num = (v) => (v == null ? null : (Number.isFinite(Number(v)) ? Number(v) : null));
  const mrp = num(productRow.mrp);
  const sale = num(productRow.sale_price);
  const override = num(variantRow.price_override);
  const price = override != null && override > 0 ? Math.round(override)
    : sale != null && sale > 0 ? Math.round(sale)
      : mrp != null && mrp > 0 ? Math.round(mrp) : null;
  if (price == null || price <= 0) return null;
  const unitMrp = mrp != null && mrp > 0 ? Math.round(mrp) : price;
  return { price, mrp: Math.max(unitMrp, price), sku: variantRow.sku || null, label: [variantRow.size, variantRow.colour].filter(Boolean).join(' · ') || null };
}

/**
 * The trusted price of one Home & Living line: the variant's override when it
 * carries one, else the product's sale price when it is set AND below MRP,
 * else MRP. The `sale < mrp` test is what the storefront's priceOf() applies,
 * so the figure charged is the figure the product page showed.
 * (trustedFashionPrice deliberately differs: it takes any positive sale
 * price.) Whole rupees. `variantRow` is null for a product without variants.
 * Returns null when nothing usable is priced, so the caller refuses the line.
 */
export function trustedHomeLivingPrice(productRow, variantRow) {
  if (!productRow) return null;
  const num = (v) => (v == null ? null : (Number.isFinite(Number(v)) ? Number(v) : null));
  const mrp = num(productRow.mrp);
  const sale = num(productRow.sale_price);
  const override = variantRow ? num(variantRow.price_override) : null;
  const base = sale != null && sale > 0 && mrp != null && sale < mrp ? sale : mrp;
  const price = override != null && override > 0 ? Math.round(override)
    : base != null && base > 0 ? Math.round(base) : null;
  if (price == null || price <= 0) return null;
  const unitMrp = mrp != null && mrp > 0 ? Math.round(mrp) : price;
  return {
    price,
    mrp: Math.max(unitMrp, price),
    sku: (variantRow && variantRow.sku) || productRow.sku || null,
    label: variantRow ? [variantRow.size, variantRow.colour].filter(Boolean).join(' · ') || null : null,
  };
}

/**
 * Interpret a stock value from the database into { tracked, available }.
 *
 * The two stock columns in this project do NOT agree on a type, and the
 * difference matters at checkout:
 *   * products.stock       — a BOOLEAN "in stock" flag (predates the admin
 *                            system; see src/lib/adminApi.js).
 *   * product_variants.stock — an integer COUNT.
 * A null/undefined value means the row simply does not track stock, which
 * must stay purchasable rather than becoming un-buyable.
 */
export function resolveStock(value) {
  if (value == null) return { tracked: false, available: Infinity };
  if (typeof value === 'boolean') {
    // Boolean flag: in stock means "no quantity ceiling we know of".
    return { tracked: true, available: value ? Infinity : 0 };
  }
  const n = Number(value);
  if (!Number.isFinite(n)) return { tracked: false, available: Infinity };
  return { tracked: true, available: Math.max(0, Math.floor(n)) };
}

/**
 * Validate and apply a coupon. Coupons are resolved from trusted data passed
 * in by the caller (never from the browser). Returns the discount in WHOLE
 * rupees.
 *
 * Whole, not round2: every payable figure in this cart is a whole rupee —
 * trustedUnitPrice and trustedVariantPrice both Math.round — and the coupon
 * discount sits between them in the same column. This used to return paise
 * (15% of ₹3,723 was 558.45), which put "−₹558.4" beside "₹3,723" in the
 * summary and would have had Razorpay's own window show ₹3,164.55 for a cart
 * that showed whole rupees everywhere else. The customer loses at most 49
 * paise to the rounding; the alternative was a cart that could not agree
 * with itself.
 *
 * round2 is still right for the tax lines, which are apportioned from these
 * figures and are informational rather than payable.
 */
export function computeCouponDiscount(coupon, eligibleAmount) {
  if (!coupon || coupon.is_active === false) return 0;
  const min = Number(coupon.min_order_value) || 0;
  if (eligibleAmount < min) return 0;
  let off = 0;
  if (coupon.type === 'percent') {
    off = eligibleAmount * (Number(coupon.value) || 0) / 100;
    const cap = Number(coupon.max_discount) || 0;
    if (cap > 0) off = Math.min(off, cap);
  } else {
    off = Number(coupon.value) || 0;
  }
  // Never discount below zero or beyond the eligible amount.
  return Math.round(Math.max(0, Math.min(off, eligibleAmount)));
}

/**
 * Given validated cart items and the trusted product rows loaded from the
 * database, compute the authoritative order total and full billing breakdown.
 *
 * `productRows` are rows from public.products. A cart id may be either the
 * row's biosash_id (imported catalogue) or its numeric id (admin-created),
 * because the storefront derives product.id as `biosash_id || id`.
 *
 * `opts` (all optional, all trusted/server-supplied):
 *   variantRows  rows from public.product_variants
 *   coupon       trusted coupon record
 *   taxConfig    from getTaxConfig(); defaults to environment
 *   buyerState   customer's state, for CGST/SGST vs IGST
 *   fees         { platform, packaging } in rupees
 *
 * Returns { ok, lines, subtotal, shipping, total, amountPaise, breakdown, ... }
 * or { ok:false, error }. The pre-existing fields keep their original meaning
 * so callers and tests written against the older signature still work.
 */
export function computeOrderTotal(items, productRows, deliveryMethod, opts = {}) {
  const byKey = new Map();
  for (const row of productRows) {
    if (row.biosash_id != null) byKey.set(String(row.biosash_id), row);
    if (row.id != null) byKey.set(String(row.id), row);
  }

  // Variants indexed by their own id, and by product for membership checks.
  const variantById = new Map();
  for (const v of opts.variantRows || []) {
    if (v && v.id != null) variantById.set(String(v.id), v);
  }

  // The fashion catalogue's rows, indexed the same way. Empty for a wellness
  // cart, in which case nothing below this comment changes what happens.
  const fashionById = new Map();
  for (const p of opts.fashionProductRows || []) if (p && p.id != null) fashionById.set(String(p.id), p);
  const fashionVariantById = new Map();
  for (const v of opts.fashionVariantRows || []) if (v && v.id != null) fashionVariantById.set(String(v.id), v);

  // The Home & Living rows, and EVERY active variant of each product: whether
  // a product has variants decides whether a line naming none is finished.
  const homeLivingById = new Map();
  for (const p of opts.homeLivingProductRows || []) if (p && p.id != null) homeLivingById.set(String(p.id), p);
  const homeLivingVariantsByProduct = new Map();
  for (const v of opts.homeLivingVariantRows || []) {
    if (!v || v.product_id == null || v.is_active === false) continue;
    const k = String(v.product_id);
    if (!homeLivingVariantsByProduct.has(k)) homeLivingVariantsByProduct.set(k, []);
    homeLivingVariantsByProduct.get(k).push(v);
  }

  // Repeated lines for the same product+variant are merged BEFORE any stock
  // or quantity check, so two lines of the same SKU cannot each pass a check
  // that their combined quantity would fail.
  const normalized = normalizeCartLines(items);
  if (!normalized.ok) return { ok: false, error: normalized.error };

  const lines = [];
  let subtotal = 0;   // what the customer pays for goods, after product discount
  let mrpTotal = 0;   // undiscounted reference total

  for (const item of normalized.items) {
    // ---- Fashion: product + one size × colour variant, priced from the
    // fashion tables. Every fashion line names a variant, because stock and
    // the price override are per combination; a line without one is a line
    // the customer has not finished choosing.
    if (item.catalogue === 'fashion') {
      const fRow = fashionById.get(item.id);
      if (!fRow) return { ok: false, error: 'One or more items are no longer available.' };
      if (fRow.is_active === false) return { ok: false, error: `"${fRow.name}" is no longer available.` };
      if (!item.variantId) return { ok: false, error: `Please choose a size and colour for "${fRow.name}".` };
      const fVar = fashionVariantById.get(item.variantId);
      if (!fVar || fVar.is_active === false) return { ok: false, error: `The chosen size and colour of "${fRow.name}" is no longer available.` };
      if (String(fVar.product_id) !== String(fRow.id)) return { ok: false, error: 'The selected size does not match the product.' };
      const priced = trustedFashionPrice(fRow, fVar);
      if (!priced) return { ok: false, error: `"${fRow.name}" is not available for purchase right now.` };
      const st = storeLine(item, `f:${fRow.id}`, priced.price, priced.mrp, opts.storeTerms);
      priced.price = st.unit;
      const stock = resolveStock(fVar.stock);
      const outName = `${fRow.name}${priced.label ? ` (${priced.label})` : ''}`;
      if (stock.tracked && stock.available === 0) return { ok: false, error: `"${outName}" is out of stock.` };
      if (stock.tracked && item.qty > stock.available) {
        return { ok: false, error: `Only ${stock.available} of "${outName}" ${stock.available === 1 ? 'is' : 'are'} left.` };
      }
      const lineTotal = priced.price * item.qty;
      const lineMrp = priced.mrp * item.qty;
      subtotal += lineTotal;
      mrpTotal += lineMrp;
      lines.push({
        catalogue: 'fashion',
        product_id: fRow.id,
        biosash_id: null,
        variant_id: String(fVar.id),
        name: fRow.name,
        sku: priced.sku,
        unit_price: priced.price,
        unit_mrp: priced.mrp,
        qty: item.qty,
        variant: priced.label,
        line_mrp: lineMrp,
        line_discount: round2(lineMrp - lineTotal),
        line_total: lineTotal,
        // Fashion rows carry no per-line GST slab; the configured default applies.
        gst_rate: null,
        ...(st.extra || {}),
      });
      continue;
    }

    // ---- Home & Living: catalogue_products (store 'homeliving'), with size ×
    // colour variants when the product has them and its own row stock when it
    // does not. Nothing the browser sent is a price; every gate is a refusal.
    if (item.catalogue === 'homeliving') {
      const hRow = homeLivingById.get(item.id);
      if (!hRow) return { ok: false, error: 'One or more items are no longer available.' };
      if (hRow.is_active === false) return { ok: false, error: `"${hRow.name}" is no longer available.` };
      const siblings = homeLivingVariantsByProduct.get(String(hRow.id)) || [];
      let hVar = null;
      if (item.variantId) {
        // Not among THIS product's active variants: gone, retired, or borrowed
        // from another product. One refusal covers all three.
        hVar = siblings.find((v) => String(v.id) === String(item.variantId)) || null;
        if (!hVar) return { ok: false, error: `The option you chose for "${hRow.name}" is no longer available.` };
      } else if (siblings.length) {
        return { ok: false, error: `Please choose an option for "${hRow.name}".` };
      }
      const priced = trustedHomeLivingPrice(hRow, hVar);
      if (!priced) return { ok: false, error: `"${hRow.name}" is not available for purchase right now.` };
      const st = storeLine(item, `h:${hRow.id}`, priced.price, priced.mrp, opts.storeTerms);
      priced.price = st.unit;
      // A product WITH variants is stocked per variant; one without, on its
      // row. Both columns are integer NOT NULL (0033, 0034); a missing value is
      // read as none in stock, never as "not tracked", so this cannot fail open.
      const stock = resolveStock(Number.isFinite(Number(hVar ? hVar.stock : hRow.stock)) ? Number(hVar ? hVar.stock : hRow.stock) : 0);
      const outName = `${hRow.name}${priced.label ? ` (${priced.label})` : ''}`;
      if (stock.available === 0) return { ok: false, error: `"${outName}" is out of stock.` };
      if (item.qty > stock.available) {
        return { ok: false, error: `Only ${stock.available} of "${outName}" ${stock.available === 1 ? 'is' : 'are'} left.` };
      }
      const lineTotal = priced.price * item.qty;
      const lineMrp = priced.mrp * item.qty;
      subtotal += lineTotal;
      mrpTotal += lineMrp;
      lines.push({
        catalogue: 'homeliving',
        product_id: hRow.id,
        biosash_id: null,
        variant_id: hVar ? String(hVar.id) : null,
        name: hRow.name,
        sku: priced.sku,
        unit_price: priced.price,
        unit_mrp: priced.mrp,
        qty: item.qty,
        variant: priced.label,
        line_mrp: lineMrp,
        line_discount: round2(lineMrp - lineTotal),
        line_total: lineTotal,
        // Deliberately null, like fashion: the configured default slab applies.
        // catalogue_products.gst_rate is not read — no Home & Living product
        // has one filled in (0035 left them NULL), and honouring an admin field
        // nobody has reviewed could charge whatever was typed into it. Before
        // the row's slab is honoured, every product's HSN code and rate must be
        // audited, and this line changed in its own reviewed commit.
        gst_rate: null,
        ...(st.extra || {}),
      });
      continue;
    }

    const row = byKey.get(item.id);
    // Unknown or inactive product -> reject rather than silently skip, so a
    // tampered/nonexistent id can never quietly reduce the amount.
    if (!row) return { ok: false, error: 'One or more items are no longer available.' };
    if (row.is_active === false) return { ok: false, error: `"${row.name}" is no longer available.` };

    let unit;
    let unitMrp;
    let sku = row.sku || null;
    // Deliberately NOT seeded from item.variant: a label the browser sent is
    // untrusted display text. It is only adopted below when a real variant
    // row resolves, so a cart line cannot claim "750 ml" while being priced
    // and shipped as the base product.
    let variantLabel = null;
    let variantId = null;
    let gstRate = Number.isFinite(Number(row.gst_rate)) ? Number(row.gst_rate) : null;

    if (item.variantId) {
      const vRow = variantById.get(item.variantId);
      // A variant id that does not exist, is inactive, belongs to a different
      // product, or has no usable price must fail the order — never fall back
      // to the cheaper base price for a pack the customer did not choose.
      if (!vRow) return { ok: false, error: 'The selected size is no longer available.' };
      if (String(vRow.product_id) !== String(row.id)) {
        return { ok: false, error: 'The selected size does not match the product.' };
      }
      const priced = trustedVariantPrice(vRow);
      if (!priced) return { ok: false, error: 'The selected size is not available for purchase right now.' };

      // Stock is a QUANTITY here, so the ordered quantity must fit inside it —
      // checking only for zero let a customer buy 9 of something with 5 left.
      const stock = resolveStock(vRow.stock);
      const outName = `${row.name}${priced.label ? ` ${priced.label}` : ''}`;
      if (stock.tracked && stock.available === 0) {
        return { ok: false, error: `"${outName}" is out of stock.` };
      }
      if (stock.tracked && item.qty > stock.available) {
        return {
          ok: false,
          error: `Only ${stock.available} of "${outName}" ${stock.available === 1 ? 'is' : 'are'} left.`,
        };
      }

      unit = priced.price;
      unitMrp = priced.mrp;
      sku = priced.sku || sku;
      variantLabel = priced.label || null;
      variantId = String(vRow.id);
      if (priced.gstRate != null) gstRate = priced.gstRate;
    } else {
      // Base products were never stock-checked at all, so a sold-out item
      // could be bought as long as it had no variants.
      const stock = resolveStock(row.stock);
      if (stock.tracked && stock.available === 0) {
        return { ok: false, error: `"${row.name}" is out of stock.` };
      }
      if (stock.tracked && item.qty > stock.available) {
        return {
          ok: false,
          error: `Only ${stock.available} of "${row.name}" ${stock.available === 1 ? 'is' : 'are'} left.`,
        };
      }
      unit = trustedUnitPrice(row);
      unitMrp = trustedUnitMrp(row);
    }

    if (!Number.isFinite(unit) || unit <= 0) {
      return { ok: false, error: `"${row.name}" is not available for purchase right now.` };
    }
    if (!Number.isFinite(unitMrp) || unitMrp < unit) unitMrp = unit;

    // A SORA Store line: the live store's markup for this product (as the database allows it), capped by what the
    // shopper saw, on top of SORA's price and within the MRP. No live store or no such product in it: SORA's price.
    const st = storeLine(item, `w:${row.id}`, unit, unitMrp, opts.storeTerms);
    unit = st.unit;

    const lineTotal = unit * item.qty;
    const lineMrp = unitMrp * item.qty;
    subtotal += lineTotal;
    mrpTotal += lineMrp;

    lines.push({
      product_id: row.id,
      biosash_id: row.biosash_id ?? null,
      variant_id: variantId,
      name: row.name,
      sku,
      unit_price: unit,
      unit_mrp: unitMrp,
      qty: item.qty,
      variant: variantLabel,
      line_mrp: lineMrp,
      line_discount: round2(lineMrp - lineTotal),
      line_total: lineTotal,
      gst_rate: gstRate,
      ...(st.extra || {}),
    });
  }

  const method = Object.prototype.hasOwnProperty.call(DELIVERY_FEES, deliveryMethod)
    ? deliveryMethod
    : 'std';

  const productDiscount = round2(mrpTotal - subtotal);

  // Coupon applies to the post-product-discount goods value.
  const coupon = opts.coupon || null;
  const couponDiscount = computeCouponDiscount(coupon, subtotal);
  const goodsAfterDiscount = round2(subtotal - couponDiscount);

  // Shipping does NOT depend on basket value: Standard is ₹0 at every
  // subtotal, and Standard is the only method offered. The ₹699 threshold this
  // replaced zeroed the withdrawn paid methods on larger baskets, so the
  // courier cost was absorbed on exactly the orders that cost most to ship.
  const shippingBase = DELIVERY_FEES[method];
  const shipping = shippingBase;
  // Nothing is ever waived now; Standard simply costs nothing. Retained so
  // the breakdown shape stays stable for stored orders and the admin views.
  const shippingWaived = false;

  const fees = opts.fees || {};
  const platformFee = Number(fees.platform) > 0 ? round2(Number(fees.platform)) : 0;
  const packagingFee = Number(fees.packaging) > 0 ? round2(Number(fees.packaging)) : 0;
  const feeTotal = round2(platformFee + packagingFee);

  const taxConfig = opts.taxConfig || getTaxConfig();
  // Coupon reduces the taxable value proportionally across lines.
  const discountRatio = subtotal > 0 ? goodsAfterDiscount / subtotal : 1;
  const taxLines = lines.map((l) => ({
    lineTotal: round2(l.line_total * discountRatio),
    gstRate: l.gst_rate,
  }));
  const tax = computeTax(taxLines, round2(shipping + feeTotal), taxConfig, opts.buyerState);

  // In inclusive mode (the default) tax is already inside the prices, so the
  // payable is unchanged. In exclusive mode it is added on top.
  const preTaxPayable = round2(goodsAfterDiscount + shipping + feeTotal);
  const total = tax && taxConfig.mode === 'exclusive'
    ? round2(preTaxPayable + tax.totalTax)
    : preTaxPayable;

  if (!Number.isFinite(total) || total <= 0) {
    return { ok: false, error: 'Could not calculate a valid order total.' };
  }

  // Attach per-line tax figures for the invoice.
  if (tax) {
    for (let i = 0; i < lines.length; i += 1) {
      const l = lines[i];
      const rate = Number.isFinite(l.gst_rate) && l.gst_rate > 0 ? l.gst_rate : taxConfig.rate;
      const gross = taxLines[i].lineTotal;
      if (!rate) { l.taxable_value = gross; l.tax_amount = 0; continue; }
      if (taxConfig.mode === 'inclusive') {
        const net = gross / (1 + rate / 100);
        l.taxable_value = round2(net);
        l.tax_amount = round2(gross - net);
      } else {
        l.taxable_value = round2(gross);
        l.tax_amount = round2(gross * (rate / 100));
      }
    }
  }

  const breakdown = {
    currency: 'INR',
    mrpTotal: round2(mrpTotal),
    itemTotal: round2(subtotal),
    productDiscount,
    coupon: coupon ? { code: coupon.code || null, discount: couponDiscount } : null,
    couponDiscount,
    subtotal: goodsAfterDiscount,
    shipping,
    shippingWaived,
    shippingLabel: shipping === 0 ? 'FREE' : null,
    platformFee,
    packagingFee,
    feeTotal,
    tax,
    grandTotal: total,
    totalSavings: round2(productDiscount + couponDiscount + (shippingWaived ? shippingBase : 0)),
  };

  return {
    ok: true,
    lines,
    subtotal: goodsAfterDiscount,
    shipping,
    total,
    // Razorpay expects the smallest currency unit: ₹100 -> 10000 paise.
    amountPaise: Math.round(total * 100),
    deliveryMethod: method,
    breakdown,
  };
}

/** The share of an order SORA Points may pay (owner, 2026-12-24: up to 15% of the whole order; 30% before). points_quote (0081) says the same. */
export const POINTS_SHARE = 0.15;

/**
 * Pay part of a priced order with SORA Points (0064). 1 point = ₹1.
 *
 * Points are applied AFTER the order is priced: the coupon, tax and every invoice figure stay exactly as
 * computed, and grandTotal is still the order's total. The points are a part-payment of it, like a gift
 * balance: breakdown.points = { used, value } and breakdown.amountDue is what is charged online. The
 * caller passes a figure the database has already allowed (points_quote); this only enforces the shape:
 * whole points, never above 15% of the total, and something left to pay.
 */
export function applyPointsToTotals(totals, points) {
  const used = Math.floor(Number(points) || 0);
  // In whole paise and percent, so it always lands on the same rupee as the database's exact arithmetic.
  const cap = Math.floor((Math.round(totals.total * 100) * Math.round(POINTS_SHARE * 100)) / 10000);
  if (used <= 0 || used > cap || used >= totals.total) return totals;
  const amountDue = round2(totals.total - used);
  const breakdown = {
    ...totals.breakdown,
    points: { used, value: used },
    amountDue,
  };
  return { ...totals, breakdown, amountDue, amountPaise: Math.round(amountDue * 100) };
}

/**
 * Human-readable order reference: SORA-, the base36 millisecond timestamp,
 * then a 6-character random suffix.
 *
 * orders.order_number is unique, so checkouts landing in the same
 * millisecond must not draw the same suffix. The previous 3-digit
 * Math.random suffix collided 1 time in 900 for such a pair, failing the
 * second customer's insert; CSPRNG bytes (as for invoice numbers below) make
 * it ~1 in 2 billion, and create-order retries once with a fresh number.
 */
export function generateOrderNumber() {
  return `SORA-${Date.now().toString(36).toUpperCase()}${randomToken(6)}`;
}

/**
 * Invoice reference, prefixed with the Indian financial year (Apr-Mar).
 *
 * Uniqueness is ultimately enforced by the unique index on
 * orders.invoice_number, but the generator itself needs enough entropy that
 * concurrent checkouts in the same millisecond do not collide and fail the
 * insert. Math.random alone gave ~8 collisions per 500 rapid calls, so this
 * uses CSPRNG bytes.
 */
export function generateInvoiceNumber(date = new Date()) {
  const y = date.getFullYear();
  const fyStart = date.getMonth() + 1 >= 4 ? y : y - 1;
  const fy = `${String(fyStart).slice(-2)}${String(fyStart + 1).slice(-2)}`;
  const stamp = Date.now().toString(36).toUpperCase().slice(-6);
  return `SL/${fy}/${stamp}${randomToken(6)}`;
}

/** Uppercase base36 token from a CSPRNG when available. */
function randomToken(len) {
  const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let bytes;
  try {
    // Available in Node (Vercel functions) and in modern browsers.
    const g = globalThis.crypto;
    if (g && typeof g.getRandomValues === 'function') {
      bytes = g.getRandomValues(new Uint8Array(len));
    }
  } catch { /* fall through */ }
  let out = '';
  for (let i = 0; i < len; i += 1) {
    const n = bytes ? bytes[i] : Math.floor(Math.random() * 256);
    out += alphabet[n % alphabet.length];
  }
  return out;
}

/**
 * The invoice columns to attach to an order's PAID transition.
 *
 * An invoice is a record that money was taken, so it is issued at the moment
 * payment is confirmed — never at order creation. Previously the prepaid
 * branch of create-order stamped an invoice_number onto every pending
 * Razorpay order, which meant abandoned and failed attempts consumed invoice
 * numbers, and /verify (the common settlement path) then never wrote an
 * invoiced_at at all — so most paid orders carried a number with no date.
 *
 * Both settlement paths (/api/razorpay/verify and the webhook) call this so
 * they cannot drift apart.
 *
 * Both fields are filled ONLY when missing:
 *   * a legacy row that already carries an invoice_number keeps it — invoice
 *     numbers are never reissued or renumbered;
 *   * a row that already carries an invoiced_at keeps that timestamp.
 *
 * Callers must apply the result inside the `unlessPaid` conditional update,
 * which is what guarantees a single writer: the loser of a /verify-vs-webhook
 * race matches zero rows, so its generated number is discarded rather than
 * persisted. Returns {} when both fields are already present.
 */
export function invoicePatchForPaidTransition(order, now = new Date()) {
  return {
    ...(order?.invoice_number ? {} : { invoice_number: generateInvoiceNumber(now) }),
    ...(order?.invoiced_at ? {} : { invoiced_at: now.toISOString() }),
  };
}
