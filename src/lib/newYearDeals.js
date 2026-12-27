import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { cataloguePrice } from './newArrivals.js';

// ============================================================
// The New Year band's category tiles (owner, 2026-12-27: "sab categories mein product change hote rehne chahiye
// ek ke baad ek … 2 sec mein … ek category bioshash ki ek atomy ki then suits then shawls then leather jackets and
// shawls mein men or women dono ek mein hi … aise hi baki ki categories jinme random products aate rhenge").
// Each tile is one category; its products are shuffled once per visit and turned through one after another.
// Every price is the product's own. A category with fewer than two products in stock with a picture is left out.
// ============================================================

/** The categories in the owner's order: the first six show on a phone, twelve on a wide screen. */
export const NY_CATEGORIES = Object.freeze([
  { id: 'biosash', title: 'BioSash', href: '/brands/biosash', wellness: (p) => /^bio\s*sash$/i.test(String(p.brand || '').trim()) || /^bio\s*sash\b/i.test(String(p.name || '')) },
  { id: 'atomy', title: 'Atomy', href: '/brands/atomy', wellness: (p) => /^atomy$/i.test(String(p.brand || '').trim()) },
  { id: 'suits', title: 'Suits', href: '/fashion/c/suits-dress-materials', slugs: ['suits-dress-materials'] },
  { id: 'shawls', title: 'Shawls', href: '/fashion/c/womens-shawls', slugs: ['womens-shawls', 'mens-shawls'] },
  { id: 'jackets', title: 'Leather jackets', href: '/fashion/c/mens-leather-jackets', slugs: ['mens-leather-jackets', 'womens-leather-jackets'] },
  { id: 'momstrust', title: 'Mom’s Trust', href: '/category/mom-trust', wellness: (p) => /\bmom[’'`]?s?[\s-]*trust\b/i.test(`${p.name || ''} ${p.brand || ''}`) || p.category === 'mom-trust' },
  { id: 'coats', title: 'Leather coats', href: '/fashion/c/mens-leather-coats', slugs: ['mens-leather-coats', 'womens-leather-coats'] },
  { id: 'jewellery', title: 'Jewellery', href: '/fashion/jewellery', slugs: ['bangles', 'rings', 'necklaces', 'pendants', 'mangalsutra', 'bracelets', 'earrings'] },
  { id: 'skininspired', title: 'SkinInspired', href: '/shop?q=skininspired', wellness: (p) => /^skin\s*inspired$/i.test(String(p.brand || '').trim()) },
  { id: 'bags', title: 'Bags', href: '/fashion/c/handbags', slugs: ['handbags', 'sling-bags', 'clutches'] },
  { id: 'dupattas', title: 'Dupattas', href: '/fashion/c/dupattas-phulkari', slugs: ['dupattas-phulkari', 'stoles'] },
  { id: 'wallets', title: 'Wallets', href: '/fashion/c/mens-wallets', slugs: ['mens-wallets', 'card-holders'] },
]);
export const NY_PER_TILE = 12;
export const NY_TURN_MS = 2000;
/** Rows read per fashion tile; a tile shows twelve of them, picked at random. */
export const NY_FASHION_PER_QUERY = 200;

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const off = (price, mrp) => (mrp > 0 && price > 0 && price < mrp ? Math.floor((1 - price / mrp) * 100 + 1e-9) : 0);

/** A small seeded shuffle, so a test can fix the order and a visit gets its own. */
export function shuffle(list, seed) {
  const a = [...list]; let s = (seed >>> 0) || 1;
  for (let i = a.length - 1; i > 0; i -= 1) { s = (s * 1664525 + 1013904223) >>> 0; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Fashion rows (catalogue_deal_rows) + wellness rows (products) → the tiles. Pure. */
export function buildNYCategories(fashionRows, wellnessRows, seed = 1) {
  const fashion = (Array.isArray(fashionRows) ? fashionRows : []).filter((r) => r?.slug && r?.image && r?.category_slug).map((r) => {
    const price = cataloguePrice(r); const mrp = num(r.mrp);
    return { cat: r.category_slug, name: r.name, href: `/fashion/p/${r.slug}`, image: r.image, price, mrp, off: off(price, mrp) };
  }).filter((p) => p.price > 0);
  const wellness = (Array.isArray(wellnessRows) ? wellnessRows : []).filter((r) => r?.slug && r?.image_url).map((r) => {
    const mrp = num(r.original_price); const sale = num(r.sale_price); const price = sale > 0 ? sale : mrp;
    return { brand: r.brand, category: r.category, name: r.name, href: `/product/${r.slug}`, image: r.image_url, price, mrp, off: off(price, mrp) };
  }).filter((p) => p.price > 0);
  return NY_CATEGORIES.map((c, k) => {
    const pool = c.slugs ? fashion.filter((p) => c.slugs.includes(p.cat)) : wellness.filter(c.wellness);
    const seen = new Set();
    const items = shuffle(pool, seed + k * 7919).filter((p) => (seen.has(p.image) ? false : (seen.add(p.image), true))).slice(0, NY_PER_TILE)
      .map(({ name, href, image, price, mrp, off: o }) => ({ name, href, image, price, mrp, off: o }));
    if (items.length < 2) return null;
    return { id: c.id, title: c.title, href: c.href, upTo: Math.max(0, ...pool.map((p) => p.off)), items };
  }).filter(Boolean);
}

async function fetchRows(client = supabase) {
  if (!client) return [[], []];
  // One small query per fashion tile: the API returns at most 1,000 rows a call, and one query for every slug
  // (about 1,550 rows) came back filled with jackets, coats and shawls, which left Suits, Jewellery and the rest out.
  const fashionTile = (slugs) => client.from('catalogue_deal_rows').select('slug, name, mrp, sale_price, image, category_slug')
    .eq('store', 'fashion').eq('in_stock', true).in('category_slug', slugs).limit(NY_FASHION_PER_QUERY);
  const groups = NY_CATEGORIES.filter((c) => c.slugs).map((c) => c.slugs);
  const [w, ...fs] = await Promise.all([
    client.from('products').select('slug, name, brand, category, image_url, original_price, sale_price')
      .eq('is_active', true).eq('stock', true).not('image_url', 'is', null)
      .or('brand.ilike.biosash,brand.ilike.atomy,brand.ilike.skininspired,name.ilike.biosash%,name.ilike.%trust%,category.eq.mom-trust')
      .limit(800),
    ...groups.map(fashionTile),
  ]);
  return [fs.flatMap((f) => (f.error ? [] : f.data || [])), w.error ? [] : w.data || []];
}

// Once per visit: back to the homepage draws the tiles at once, in the same order.
let cache = null; let pending = null;
const SEED = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
function load() {
  if (cache) return Promise.resolve(cache);
  if (!pending) pending = fetchRows().then(([f, w]) => { cache = buildNYCategories(f, w, SEED); return cache; }).finally(() => { pending = null; });
  return pending;
}

/** undefined while loading, [] when there is nothing to show, else the tiles. */
export function useNYCategories() {
  const [tiles, setTiles] = useState(cache || undefined);
  useEffect(() => {
    let live = true;
    load().then((v) => { if (live) setTiles(v); }, () => { if (live) setTiles([]); });
    return () => { live = false; };
  }, []);
  return tiles;
}
