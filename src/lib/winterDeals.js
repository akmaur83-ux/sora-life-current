import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { cataloguePrice } from './newArrivals.js';

// ============================================================
// Winter deals (owner, 2026-11-20: "winter theme ... animation ke sath"). A seasonal
// band at the top of the homepage: one hero deal and four tiles. Every number on it is
// read from the live catalogue — "Up to N% off" is the biggest discount on an item in
// stock in that tile right now, the hero's prices are the product's own — so nothing on
// the band can promise more than the shop gives. A tile with fewer than 2 such items is
// left out; fewer than 3 tiles and the band does not show. Shown 1 Nov to end of Feb.
// ============================================================
export const WINTER_TILES = Object.freeze([
  // Each tile opens its category page straight away (owner, 2026-12-07: "click kre … sidha usi category ke page pe").
  // 2026-12-18 (owner: "shawls vgera rehne do or coat bhi, baki sab mein biosash ke products or mom trust ya baki brands"):
  // jackets and caps gave way to two wellness brands (BRAND_TILES); shawls and coats stay.
  { id: 'shawls', title: 'Shawls & stoles', href: '/fashion/c/womens-shawls', slugs: ['womens-shawls', 'mens-shawls', 'stoles'] },
  { id: 'coats', title: 'Leather coats', href: '/fashion/c/mens-leather-coats', slugs: ['mens-leather-coats', 'womens-leather-coats'] },
]);
/**
 * Wellness brand tiles, from the wellness catalogue already in memory (data/products.js): products of that brand in
 * stock with a picture. "Up to" is the biggest discount among them, rounded down; 0 shows as a gift pick instead.
 */
export const BRAND_TILES = Object.freeze([
  { id: 'biosash', title: 'BioSash wellness', href: '/brands/biosash', test: (p) => /^bio\s*sash$/i.test(String(p?.brand || '').trim()) || /^bio\s*sash\b/i.test(String(p?.name || '')) },
  { id: 'momstrust', title: 'Mom’s Trust care', href: '/category/mom-trust', test: (p) => /\bmom[’'`]?s?[\s-]*trust\b/i.test(`${p?.name || ''} ${p?.brand || ''}`) || p?.category === 'mom-trust' },
]);
/** The hero deal turns through these brands' discounted products (owner, 2026-12-18), biggest discount first. */
const HERO_BRANDS = [/^bio\s*sash$/i, /^skin\s*inspired$/i, /^luxiyomart$/i];
/** The band's tile order: fashion and wellness alternating. */
export const TILE_ORDER = Object.freeze(['shawls', 'biosash', 'coats', 'momstrust']);
/** The hero deal comes from the everyday winter pieces, cheapest first. */
const HERO_SLUGS = ['mufflers-caps', 'stoles', 'womens-shawls', 'mens-shawls'];
const ALL_SLUGS = [...new Set([...WINTER_TILES.flatMap((t) => t.slugs), ...HERO_SLUGS])];
export const WINTER_MIN_TILES = 3;
export const HERO_MAX = 8;
/** How many pictures a New Year ticket turns through. */
export const GALLERY_MAX = 8;
/** How many deals the New Year band's grid can show (six on a phone, twelve on a wide screen). */
export const PICKS_MAX = 12;
export const HERO_EVERY_MS = 1500;

/** Whether the band is in season on this date (India time): November to February. */
let monthNow = { at: 0, winter: false }; // asked for every product: worked out once a minute (2026-12-24)
export function isWinterSeason(now = null) {
  if (now === null) { const t = Date.now(); if (Math.abs(t - monthNow.at) > 60000) monthNow = { at: t, winter: isWinterSeason(t) }; return monthNow.winter; }
  const m = Number(new Date(now).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata', month: 'numeric' }));
  return m === 11 || m === 12 || m === 1 || m === 2;
}

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const inStock = (r) => {
  const vs = (Array.isArray(r?.variants) ? r.variants : []).filter((v) => v && v.is_active !== false);
  return vs.length ? vs.some((v) => num(v.stock) > 0) : num(r?.stock) > 0;
};
/** Whole-number discount, rounded down so the band never says more than the price does. */
export const offPct = (r) => {
  const mrp = num(r?.mrp); const price = cataloguePrice(r || {});
  // A hair over the floor (1e-9) so 270 of 300 reads 10%, not 9% from float error; never rounds a real 9.5% up.
  return mrp > 0 && price > 0 && price < mrp ? Math.floor((1 - price / mrp) * 100 + 1e-9) : 0;
};

/** Rows → { hero, tiles } for the band, or null when there is too little to show. Pure. */
export function winterDeals(rows) {
  const live = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    const image = Array.isArray(r?.images) ? r.images.find(Boolean) : null;
    const slug = r?.category?.slug;
    if (!r?.slug || !image || !slug || r.is_demo || !inStock(r) || !(cataloguePrice(r) > 0)) continue;
    live.push({ ...r, cat: slug, image, price: cataloguePrice(r), mrp: num(r.mrp), off: offPct(r) });
  }
  const tiles = WINTER_TILES.map((t) => {
    const items = live.filter((r) => t.slugs.includes(r.cat) && r.off > 0)
      .sort((a, b) => b.off - a.off || num(a.sort_order) - num(b.sort_order));
    // gallery (2026-12-27): up to eight pictures, one picture each, for the New Year tickets that show products one after another.
    const seenG = new Set(); const gallery = items.map((r) => r.image).filter((src) => (seenG.has(src) ? false : (seenG.add(src), true))).slice(0, GALLERY_MAX);
    return items.length >= 2 ? { ...t, upTo: items[0].off, images: items.slice(0, 3).map((r) => r.image), gallery } : null;
  }).filter(Boolean);
  // The hero tile turns through up to HERO_MAX deals (owner, 2026-11-20: "har 1.5 second mein
  // product change"): the cheapest discounted everyday pieces, one picture each, no repeats.
  const seen = new Set();
  const heroes = live.filter((r) => HERO_SLUGS.includes(r.cat) && r.off >= 10)
    .sort((a, b) => a.price - b.price || b.off - a.off)
    .filter((r) => (seen.has(r.image) ? false : (seen.add(r.image), true)))
    .slice(0, HERO_MAX)
    .map((r) => ({ name: r.name, href: `/fashion/p/${r.slug}`, image: r.image, price: r.price, mrp: r.mrp, off: r.off }));
  return { tiles, hero: heroes[0] || null, heroes };
}

const pct = (p) => {
  const mrp = num(p?.mrp ?? p?.originalPrice); const price = num(p?.price);
  return mrp > 0 && price > 0 && price < mrp ? Math.floor((1 - price / mrp) * 100 + 1e-9) : 0;
};
const liveWellness = (p) => p?.slug && p?.image && num(p?.stock) > 0 && p?.priceVerified !== false && num(p?.price) > 0;

/** Wellness products (data/products.js shape) → { tiles, heroes } for the brand side of the band. Pure. */
export function brandDeals(list) {
  const live = (Array.isArray(list) ? list : []).filter(liveWellness).map((p) => ({ ...p, off: pct(p) }));
  const tiles = BRAND_TILES.map((t) => {
    const items = live.filter(t.test).sort((a, b) => b.off - a.off || num(a.sortOrder) - num(b.sortOrder));
    const seen = new Set();
    const all = items.map((p) => p.image).filter((src) => (seen.has(src) ? false : (seen.add(src), true)));
    const images = all.slice(0, 3);
    // A brand with nothing discounted today still shows, as a gift pick with no number (never an invented one).
    return images.length >= 2 ? { id: t.id, title: t.title, href: t.href, upTo: items[0].off, images, gallery: all.slice(0, GALLERY_MAX) } : null;
  }).filter(Boolean);
  // The hero turns through the brands in turn (BioSash, Mom's Trust, SkinInspired, Luxiyomart), each brand's
  // biggest discount first, one picture each, so it never shows eight soaps in a row.
  const key = (p) => BRAND_TILES.find((t) => t.test(p))?.id || String(p.brand || '').toLowerCase().replace(/\s+/g, '');
  const groups = new Map();
  for (const p of live) {
    if (p.off < 10 || !(BRAND_TILES.some((t) => t.test(p)) || HERO_BRANDS.some((re) => re.test(String(p.brand || '').trim())))) continue;
    const k = key(p); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p);
  }
  for (const g of groups.values()) g.sort((a, b) => b.off - a.off || num(a.price) - num(b.price));
  const seen = new Set(); const heroes = []; const queues = [...groups.values()];
  for (let round = 0; heroes.length < HERO_MAX && queues.some((q) => q.length); round++) {
    for (const q of queues) {
      while (q.length && seen.has(q[0].image)) q.shift();
      const p = q.shift(); if (!p || heroes.length >= HERO_MAX) continue;
      seen.add(p.image);
      heroes.push({ name: p.name, href: `/product/${p.slug}`, image: p.image, price: num(p.price), mrp: num(p.mrp ?? p.originalPrice), off: p.off });
    }
  }
  return { tiles, heroes };
}

/** Fashion side + brand side → the band, or null when fewer than WINTER_MIN_TILES tiles. Brand deals lead the hero. Pure. */
export function combineDeals(fashion, brand) {
  const byId = new Map([...(fashion?.tiles || []), ...(brand?.tiles || [])].map((t) => [t.id, t]));
  const tiles = TILE_ORDER.map((id) => byId.get(id)).filter(Boolean);
  if (tiles.length < WINTER_MIN_TILES) return null;
  const heroes = brand?.heroes?.length ? brand.heroes : (fashion?.heroes || []);
  // picks (2026-12-27, owner: "zayada products ek hi screen pe dikhe"): wellness and fashion deals taken in turn,
  // one picture each, for the New Year band's product grid. Every price is the product's own.
  const picks = []; const seen = new Set(); const a = [...(brand?.heroes || [])]; const b = [...(fashion?.heroes || [])];
  while ((a.length || b.length) && picks.length < PICKS_MAX) {
    for (const q of [a, b]) { const p = q.shift(); if (p && !seen.has(p.image) && picks.length < PICKS_MAX) { seen.add(p.image); picks.push(p); } }
  }
  return { tiles, hero: heroes[0] || null, heroes, picks };
}

/**
 * The band's rows (2026-11-21, speed): from catalogue_deal_rows (0049) — one small row per
 * live product, first picture only, in stock already decided — shaped like the full rows
 * winterDeals() reads. 34 KB instead of 113 KB; the full query stays as the fallback.
 */
export const dealRowToRow = (r) => ({
  slug: r.slug, name: r.name, mrp: r.mrp, sale_price: r.sale_price, sort_order: r.sort_order,
  images: r.image ? [r.image] : [], stock: 1, is_demo: false, category: { slug: r.category_slug },
});
export async function fetchWinterRows(client = supabase) {
  if (!client) return [];
  try {
    const { data, error } = await client.from('catalogue_deal_rows')
      .select('slug, name, mrp, sale_price, sort_order, image, category_slug')
      .eq('store', 'fashion').eq('in_stock', true).in('category_slug', ALL_SLUGS)
      .order('sort_order', { ascending: true }).limit(1200);
    if (!error && Array.isArray(data)) return data.map(dealRowToRow);
  } catch { /* fall back to the full rows */ }
  const { data, error } = await client.from('catalogue_products')
    .select('id, name, slug, mrp, sale_price, images, stock, is_demo, sort_order, category:catalogue_categories!inner(slug), variants:catalogue_variants(stock, is_active)')
    .eq('store', 'fashion').eq('is_active', true).in('category.slug', ALL_SLUGS)
    .order('sort_order', { ascending: true }).limit(1200);
  return error || !Array.isArray(data) ? [] : data;
}

/** Wellness brand rows for the band, from the products table, shaped like data/products.js. */
export const brandRowToProduct = (r) => ({
  slug: r.slug, name: r.name, brand: r.brand, category: r.category, image: r.image_url,
  price: Number(r.sale_price) > 0 ? Number(r.sale_price) : Number(r.original_price), mrp: Number(r.original_price),
  stock: r.stock ? 1 : 0, priceVerified: Number(r.original_price) > 0, sortOrder: r.sort_order,
});
export async function fetchBrandRows(client = supabase) {
  if (!client) return [];
  try {
    const { data, error } = await client.from('products')
      .select('slug, name, brand, category, image_url, original_price, sale_price, stock, sort_order')
      .eq('is_active', true).eq('stock', true).not('image_url', 'is', null)
      .or('brand.ilike.biosash,brand.ilike.skininspired,brand.ilike.luxiyomart,name.ilike.biosash%,name.ilike.%trust%,category.eq.mom-trust')
      .limit(600);
    return error || !Array.isArray(data) ? [] : data.map(brandRowToProduct);
  } catch { return []; }
}

/** The band's data: undefined while loading, null when it should not show. */
// Fetched once per visit (2026-11-21, speed): back to the homepage draws the band at once.
let dealsCache = null;            // { at, value }
let dealsPending = null;
const DEALS_TTL_MS = 5 * 60 * 1000;
function loadDeals() {
  if (dealsCache && Date.now() - dealsCache.at < DEALS_TTL_MS) return Promise.resolve(dealsCache.value);
  if (!dealsPending) {
    dealsPending = Promise.all([fetchWinterRows(), fetchBrandRows()])
      .then(([r, b]) => { const value = combineDeals(winterDeals(r), brandDeals(b)); dealsCache = { at: Date.now(), value }; return value; })
      .finally(() => { dealsPending = null; });
  }
  return dealsPending;
}

export function useWinterDeals(now = Date.now()) {
  const season = isWinterSeason(now);
  const fresh = dealsCache && Date.now() - dealsCache.at < DEALS_TTL_MS ? dealsCache.value : undefined;
  const [deals, setDeals] = useState(season ? fresh : null);
  useEffect(() => {
    if (!season) return undefined;
    let live = true;
    loadDeals().then((v) => { if (live) setDeals(v); }, () => { if (live) setDeals(null); });
    return () => { live = false; };
  }, [season]);
  return deals;
}
