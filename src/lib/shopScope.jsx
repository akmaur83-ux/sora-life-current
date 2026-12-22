import { createContext, useContext, useMemo } from 'react';
import { storePrice } from './creatorStore.js';

// ============================================================
// A product page opened inside a SORA store (owner, 2026-12-22: "store mein jitne bhi product honge sabka pdp ache se
// khulna chahiye … bs purchase uske store se count hogi"). The three product pages are the same ones SORA uses; the scope
// tells them the store, the owner's rupees on top, and to leave out the rails that would lead out of the store.
// Outside a store the scope is null and nothing on a product page changes.
// ============================================================
const Ctx = createContext(null);
export const ShopScope = Ctx.Provider;
/** { slug, title, owner, add } of the store this product page is open in, or null. */
export const useShopScope = () => useContext(Ctx);

const off = (price, mrp) => (mrp > price && mrp > 0 ? Math.round(((mrp - price) / mrp) * 100) : 0);
/** A product as this store sells it: the same product at the store's price (never above its MRP). */
export function shopView(kind, p, add) {
  if (!p) return p;
  const n = Math.max(0, Math.round(Number(add) || 0));
  const price = storePrice(p.price, p.mrp, n); const pct = off(price, Number(p.mrp) || 0);
  if (kind === 'w') {
    return { ...p, price, salePrice: price, discountPct: pct, onSale: pct > 0, variants: Array.isArray(p.variants) ? p.variants.map((v) => { if (!v || v.price == null) return v; const m = Number(v.mrp) || Number(p.mrp); const u = storePrice(v.price, m, n); return { ...v, price: u, discountPct: off(u, m) }; }) : p.variants };
  }
  const variants = Array.isArray(p.variants) ? p.variants.map((v) => (v && v.price_override != null ? { ...v, price_override: storePrice(v.price_override, p.mrp, n) } : v)) : p.variants;
  if (kind === 'f') return { ...p, price, sale: price < Number(p.mrp) ? price : null, hasDiscount: pct > 0, discountPct: pct, variants, minPrice: Math.min(price, ...(variants || []).filter((v) => v?.price_override != null).map((v) => v.price_override)) };
  return { ...p, price, sale_price: price < Number(p.mrp) ? price : null, discount_percent: pct, variants };
}
export function useShopView(kind, p) {
  const shop = useShopScope();
  return useMemo(() => (shop ? shopView(kind, p, shop.add) : p), [kind, p, shop]);
}
export const shopPath = (slug) => `/s/${slug}`;
export const shopItemPath = (slug, kind, product) => `/s/${slug}/p/${kind}/${product}`;
const KIND_OF = [[/^\/product\/([^/?#]+)/, 'w'], [/^\/fashion\/p\/([^/?#]+)/, 'f'], [/^\/homeliving\/p\/([^/?#]+)/, 'h']];
// Pages that are SORA's, in a store or out of it.
const LEAVE = /^\/(?:cart|checkout|account|wishlist|wallet|stores|s\/|help|contact|privacy|terms|shipping|returns|refund|grievance|compare|chirpy|guides|membership|fashion\/wishlist|homeliving\/wishlist)/;
/** Where a SORA link goes when it is tapped inside a store: a product opens in the store, a search or a shelf goes to the store's own. */
export function insideShop(slug, href) {
  const h = String(href || ''); if (!h.startsWith('/') || LEAVE.test(h)) return null;
  for (const [re, kind] of KIND_OF) { const m = h.match(re); if (m) return shopItemPath(slug, kind, m[1]); }
  const q = new URLSearchParams(h.split('?')[1] || '').get('q');
  return q ? `${shopPath(slug)}?q=${encodeURIComponent(q)}` : shopPath(slug);
}
