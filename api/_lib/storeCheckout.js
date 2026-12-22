// ============================================================
// SORA Stores at checkout (0062, 0074). Two jobs, both server-side:
//   1. storeTermsForCart(): for every store named in the basket, ask the database (shop_terms, service role) for that
//      LIVE store's own rupees and margin on the basket's products, from any of the three catalogues.
//      computeOrderTotal() prices store lines from this map; a store that isn't live, or a product it doesn't sell,
//      simply prices at SORA's price.
//   2. splitStoreLines(): after the order is created, split the server's own lines: store lines become the store
//      owner's sale, at a rate worked out from those lines (margin × SORA price + what they added, over the line price,
//      on the net value). Non-store lines keep the usual link attribution.
// Both are pure apart from the injected RPC caller, and neither ever reads a price from the browser.
// ============================================================
import { STORE_SLUG_RE, STORE_SHARE_MAX, storeEarnShare } from './pricing.js';

const MAX_STORES = 3;
const PREFIX = { fashion: 'f:', homeliving: 'h:' };

/** Map `${slug}|${ref}` → { add, margin, storeId, creatorId }. Never throws: no terms means SORA's price. */
export async function storeTermsForCart(items, productRows, rpc) {
  const out = new Map();
  try {
    const mine = (items || []).filter((i) => i && i.store && STORE_SLUG_RE.test(i.store));
    const slugs = [...new Set(mine.map((i) => i.store))].slice(0, MAX_STORES);
    if (!slugs.length) return out;
    const byKey = new Map();
    for (const r of productRows || []) {
      if (r?.biosash_id != null) byKey.set(String(r.biosash_id), r);
      if (r?.id != null) byKey.set(String(r.id), r);
    }
    const refOf = (i) => {
      if (i.catalogue) return PREFIX[i.catalogue] ? PREFIX[i.catalogue] + String(i.id).toLowerCase() : null;
      const id = byKey.get(String(i.id))?.id; return id == null ? null : `w:${id}`;
    };
    for (const slug of slugs) {
      const refs = [...new Set(mine.filter((i) => i.store === slug).map(refOf).filter(Boolean))];
      if (!refs.length) continue;
      const res = await rpc('shop_terms', { p_slug: slug, p_refs: refs });
      const data = Array.isArray(res) ? res[0] : res;
      if (!data || data.ok !== true || !Array.isArray(data.items)) continue;
      for (const t of data.items) out.set(`${slug}|${t.ref}`, { add: Number(t.add) || 0, margin: Number(t.margin_pct) || 0, storeId: data.store_id, creatorId: data.creator_id });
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
  const rate = net > 0 ? Math.min(STORE_SHARE_MAX * 100, Math.round((earn / net) * 100 * 1000) / 1000) : 0;
  return { store: { storeId: first.store_id, slug: first.store_slug, rate, lines: mine }, rest };
}
