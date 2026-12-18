// ============================================================
// SORA Creator Store at checkout (0062, owner 2026-12-18). Two jobs, both server-side:
//   1. storeTermsForCart(): for every store named in the basket, ask the database (store_checkout_terms, service role)
//      for that LIVE store's effective markup and margin on the basket's products. computeOrderTotal() prices store
//      lines from this map; a store that isn't live, or a product it doesn't sell, simply prices at SORA's price.
//   2. storeConversionFor(): after the order is created, split the server's own lines: store lines become the store
//      owner's conversion, at a rate worked out from those lines (margin × SORA price + markup, over the line price,
//      on the net value), capped at 20%. Non-store lines keep the usual link attribution.
// Both are pure apart from the injected RPC caller, and neither ever reads a price from the browser.
// ============================================================
import { STORE_SLUG_RE, storeEarnShare } from './pricing.js';

const MAX_STORES = 3;

/** Map `${slug}|${productDbId}` → { markup, margin, storeId, creatorId }. Never throws: no terms means SORA's price. */
export async function storeTermsForCart(items, productRows, rpc) {
  const out = new Map();
  try {
    const slugs = [...new Set((items || []).filter((i) => i && i.store && !i.catalogue && STORE_SLUG_RE.test(i.store)).map((i) => i.store))].slice(0, MAX_STORES);
    if (!slugs.length) return out;
    const byKey = new Map();
    for (const r of productRows || []) {
      if (r?.biosash_id != null) byKey.set(String(r.biosash_id), r);
      if (r?.id != null) byKey.set(String(r.id), r);
    }
    for (const slug of slugs) {
      const ids = [...new Set(items.filter((i) => i.store === slug).map((i) => byKey.get(String(i.id))?.id).filter((v) => v != null))];
      if (!ids.length) continue;
      const res = await rpc('store_checkout_terms', { p_slug: slug, p_product_ids: ids });
      const data = Array.isArray(res) ? res[0] : res;
      if (!data || data.ok !== true || !Array.isArray(data.items)) continue;
      for (const t of data.items) {
        out.set(`${slug}|${t.product_id}`, { markup: Number(t.markup_pct) || 0, margin: Number(t.margin_pct) || 0, storeId: data.store_id, creatorId: data.creator_id });
      }
    }
  } catch { /* a store lookup must never break checkout: SORA's price applies */ }
  return out;
}

/**
 * From the server's own priced lines: the store part of the order (one store — the first in the basket) with its
 * rate, and the lines left for link attribution. Each line keeps its index in the order.
 * @returns { store: null | { storeId, slug, rate, lines }, rest: lines[] }
 */
export function splitStoreLines(lines) {
  const all = Array.isArray(lines) ? lines.map((l, i) => ({ ...l, __i: i })) : [];
  const first = all.find((l) => l.store_id);
  if (!first) return { store: null, rest: all };
  const mine = all.filter((l) => l.store_id === first.store_id);
  const rest = all.filter((l) => l.store_id !== first.store_id && !l.store_id);
  let earn = 0; let net = 0;
  for (const l of mine) {
    const value = l.taxable_value != null ? Number(l.taxable_value) : Number(l.line_total) || 0;
    const share = storeEarnShare(l.store_base_unit, l.unit_price, l.store_margin_pct);
    earn += value * share; net += value;
  }
  const rate = net > 0 ? Math.min(20, Math.round((earn / net) * 100 * 1000) / 1000) : 0;
  return { store: { storeId: first.store_id, slug: first.store_slug, rate, lines: mine }, rest };
}
