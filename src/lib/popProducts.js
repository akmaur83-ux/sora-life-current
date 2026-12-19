import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { products as wellnessProducts, isPurchasable, isCatalogHydrated } from '../data/products.js';
import { cataloguePrice } from './newArrivals.js';

// ============================================================
// Products that pop up inside the homepage chapter plates and banners (owner, 2026-12-19: "har ek banner ke
// products usi banner mein animations se pop up hote rehne chahiye randomly").
//
// Real products only, each with its own picture and its own price: wellness from the catalogue the site already
// loaded, fashion and Home & Living from one read of catalogue_products, made once and only when the first plate
// carrying pop-ups comes near the screen. A product with no picture or no payable price is left out; a pool that
// comes back empty shows nothing (never a stand-in).
// ============================================================
const JEWEL = /\b(rings?|necklaces?|bangles?|pendants?|earrings?|bracelets?|mangalsutras?|anklets?|jhumk[ai]s?|chains?|chokers?|nose ?pins?|kadas?|studs?)\b/i;
const GIFT = /\b(gift|hamper|wallets?|shawls?|stoles?|handbags?|bags?|belts?|box(es)?)\b/i;

const thumb = (src) => {
  if (!src) return null;
  const s = String(src);
  return /^https:\/\/cdn\.shopify\.com\//.test(s)
    ? (/[?&]width=\d+/.test(s) ? s.replace(/([?&])width=\d+/, '$1width=240') : `${s}${s.includes('?') ? '&' : '?'}width=240`)
    : s;
};

let rowsPromise = null;
/** The fashion and Home & Living rows, read once per page load; a failed read counts as none. */
export function loadCatalogueRows(client = supabase) {
  if (!rowsPromise) {
    rowsPromise = !client ? Promise.resolve([]) : Promise.resolve(
      client.from('catalogue_products')
        .select('id, store, name, slug, brand, mrp, sale_price, images')
        .eq('is_active', true).in('store', ['fashion', 'homeliving'])
        .limit(500),
    ).then((r) => (!r?.error && Array.isArray(r?.data) ? r.data : []), () => []);
  }
  return rowsPromise;
}

/**
 * Resolves true once the real wellness catalogue has replaced the bundled seed (whose prices can be stale), false
 * after ~8 s without it: then wellness is left out rather than shown with figures that may not be today's.
 */
function catalogueReady() {
  return new Promise((done) => {
    let n = 0;
    const tick = () => { if (isCatalogHydrated()) return done(true); n += 1; if (n > 27) return done(false); setTimeout(tick, 300); return undefined; };
    tick();
  });
}

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Every product as a pop card: { key, store, name, brand, image, price, mrp }. */
export function popItems(rows = [], wellness = []) {
  const out = [];
  for (const p of wellness) {
    if (!p?.image || !isPurchasable(p)) continue;
    out.push({ key: `w-${p.id}`, store: 'wellness', href: p.slug ? `/product/${p.slug}` : null, name: p.name, brand: p.brand || '', image: thumb(p.image), price: Number(p.price) || 0, mrp: Number(p.mrp) || 0 });
  }
  for (const r of rows) {
    const price = cataloguePrice(r);
    const image = Array.isArray(r.images) ? r.images.find(Boolean) : null;
    if (!(price > 0) || !image || !r.slug) continue;
    out.push({ key: `${r.store}-${r.id}`, store: r.store, href: `/${r.store}/p/${r.slug}`, name: String(r.name || '').trim(), brand: String(r.brand || '').trim(), image: thumb(image), price, mrp: Number(r.mrp) || 0 });
  }
  return out;
}

/** Picks one interleaved list of up to `n` items, one per brand at a time, so no brand floods a plate. */
function byBrand(list, n) {
  const groups = new Map();
  for (const it of shuffle(list)) { const b = it.brand || it.store; if (!groups.has(b)) groups.set(b, []); groups.get(b).push(it); }
  const lanes = [...groups.values()]; const out = [];
  while (out.length < n && lanes.some((l) => l.length)) for (const l of lanes) { if (l.length && out.length < n) out.push(l.shift()); }
  return out;
}

export const POOLS = Object.freeze({
  offers: (all) => all.filter((it) => it.mrp > it.price),
  makers: (all) => all,
  wellness: (all) => all.filter((it) => it.store === 'wellness'),
  fashion: (all) => all.filter((it) => it.store === 'fashion' && !JEWEL.test(it.name)),
  jewellery: (all) => all.filter((it) => it.store === 'fashion' && JEWEL.test(it.name)),
  home: (all) => all.filter((it) => it.store === 'homeliving'),
  gifting: (all) => all.filter((it) => it.store !== 'wellness' && GIFT.test(it.name)),
  mixed: (all) => all,
});

/** The pool's items once `ready` (the plate is near the screen); null while loading. */
export function usePopPool(pool, ready, n = 24) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    if (!ready) return undefined;
    let live = true;
    const needsRows = pool !== 'wellness';
    Promise.all([needsRows ? loadCatalogueRows() : Promise.resolve([]), catalogueReady()]).then(([rows, real]) => {
      if (!live) return;
      const pick = POOLS[pool] || POOLS.mixed;
      setItems(byBrand(pick(popItems(rows, real ? wellnessProducts : [])), n));
    });
    return () => { live = false; };
  }, [pool, ready, n]);
  return items;
}

/** Every pop item across the stores once `ready`, unshuffled; null while loading. For figures worked out from real prices. */
export function useAllPopItems(ready) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    if (!ready) return undefined;
    let live = true;
    Promise.all([loadCatalogueRows(), catalogueReady()]).then(([rows, real]) => { if (live) setItems(popItems(rows, real ? wellnessProducts : [])); });
    return () => { live = false; };
  }, [ready]);
  return items;
}
