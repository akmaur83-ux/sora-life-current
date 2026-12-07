import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { cataloguePrice } from './newArrivals.js';

// ============================================================
// The Christmas shop (owner, 2026-12-07: Blinkit's and Zepto's Christmas pages — "same
// animations and christmas theme chahiye apni site pe"). A December panel at the top of the
// homepage (the winter band's tiles merged into it since round 63): a tall "gift pick" tile turning
// through real deals, gift and winter tiles, and a rail of gifts under ₹999.
//
// As with the winter band, every number is read from the live catalogue: the pick's prices
// are the product's own (only items whose price is below their MRP), "From ₹N" is the lowest
// price in stock in that tile, and the rail shows each item's own price and MRP. A tile with
// fewer than 2 items in stock is left out; fewer than 3 tiles and the panel does not show.
// No countdowns, no "limited", nothing the shop cannot back.
// ============================================================

export const CHRISTMAS_TILES = Object.freeze([
  Object.freeze({ id: 'jewellery', title: 'Jewellery gifts', href: '/fashion/jewellery', slugs: ['earrings', 'pendants', 'rings', 'bracelets', 'necklaces'] }),
  Object.freeze({ id: 'boxes', title: 'Gift boxes', href: '/gifts', slugs: ['shawl-gift-sets', 'leather-gift-sets'] }),
  Object.freeze({ id: 'bags', title: 'Bags & wallets', href: '/fashion/c/leather-goods', slugs: ['handbags', 'sling-bags', 'clutches', 'mens-wallets', 'card-holders'] }),
  Object.freeze({ id: 'shawls', title: 'Shawls & stoles', href: '/fashion/winter#winter-shawls', slugs: ['womens-shawls', 'stoles', 'mens-shawls'] }),
  // The winter band's tiles, merged in (owner, 2026-12-07: "winter wala section … christmas mein merge kro").
  Object.freeze({ id: 'jackets', title: 'Leather jackets', href: '/fashion/winter', slugs: ['mens-leather-jackets', 'womens-leather-jackets'] }),
  Object.freeze({ id: 'coats', title: 'Leather coats', href: '/fashion/leather#leather-coats', slugs: ['mens-leather-coats', 'womens-leather-coats'] }),
  Object.freeze({ id: 'caps', title: 'Mufflers & caps', href: '/fashion/winter#winter-caps', slugs: ['mufflers-caps'] }),
]);
const ALL_SLUGS = [...new Set(CHRISTMAS_TILES.flatMap((t) => t.slugs))];
export const XMAS_MIN_TILES = 3;
export const PICK_UNDER = 499;
export const PICK_MAX = 8;
export const PICK_EVERY_MS = 2000;
export const RAIL_UNDER = 999;
export const RAIL_MAX = 12;
export const TILE_PICS = 9;
export const TILE_EVERY_MS = 2400;
export const RAIL_EVERY_MS = 1500;

/** Whether the Christmas panel is in season on this date (India time): all of December. */
export function isChristmasSeason(now = Date.now()) {
  return Number(new Date(now).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata', month: 'numeric' })) === 12;
}

export const CHRISTMAS_SECTION = Object.freeze({
  hidden: false,
  kicker: 'The season of giving',
  title: 'Christmas',
  text: 'Gifts and winter wear, at the price on each piece',
  railTitle: 'Gifts under ₹999',
});

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const offOf = (mrp, price) => (mrp > 0 && price > 0 && price < mrp ? Math.floor((1 - price / mrp) * 100) : 0);
export const hrefOf = (r) => (r.store === 'homeliving' ? `/homeliving/p/${r.slug}` : `/fashion/p/${r.slug}`);

/** A name without its code or colour ("Wallet (LF-1)", "Gift Set — Black") — so a rail is not five of one thing. */
const family = (name) => String(name || '').toLowerCase().replace(/\s*[(—–].*$/, '').trim();

/** Round-robin across the lists; one image, or one product in another colour, never twice. */
function mix(lists, max) {
  const out = []; const seen = new Set(); const at = lists.map(() => 0);
  for (let moved = true; moved && out.length < max;) {
    moved = false;
    lists.forEach((l, k) => {
      while (at[k] < l.length && out.length < max) {
        const r = l[at[k]++];
        if (seen.has(r.image) || seen.has(family(r.name))) continue;
        seen.add(r.image); seen.add(family(r.name)); out.push(r); moved = true; break;
      }
    });
  }
  return out;
}

/** Rows (catalogue_deal_rows, in stock) → { picks, tiles, rail }, or null when too little to show. Pure. */
export function christmasShop(rows) {
  const live = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r?.slug || !r.image || !r.category_slug || r.in_stock === false) continue;
    const price = cataloguePrice(r); if (!(price > 0)) continue;
    const mrp = num(r.mrp);
    live.push({ store: r.store, slug: r.slug, name: r.name, image: r.image, cat: r.category_slug, sort: num(r.sort_order), price, mrp: mrp > price ? mrp : 0, off: offOf(mrp, price) });
  }
  const bySort = (a, b) => a.sort - b.sort;
  const tiles = CHRISTMAS_TILES.map((t) => {
    const items = live.filter((r) => t.slugs.includes(r.cat));
    if (items.length < 2) return null;
    // Up to three sets of three pictures; the tile turns through them (owner, 2026-12-07: "har product change hote rehna chahiye").
    const pics = mix(t.slugs.map((s) => items.filter((r) => r.cat === s).sort(bySort)), TILE_PICS);
    // "Up to N% off": the biggest discount on an item in stock in the tile, rounded down (as the winter band's).
    const upTo = Math.max(0, ...items.map((r) => r.off));
    return { id: t.id, title: t.title, href: t.href, from: Math.min(...items.map((r) => r.price)), upTo: upTo >= 10 ? upTo : 0, images: pics.map((r) => r.image) };
  }).filter(Boolean);
  if (tiles.length < XMAS_MIN_TILES) return null;
  // The gift pick: real deals at or under ₹499, cheapest first in each tile, taken in turn.
  const picks = mix(CHRISTMAS_TILES.map((t) => live.filter((r) => t.slugs.includes(r.cat) && r.off >= 10 && r.price <= PICK_UNDER)
    .sort((a, b) => a.price - b.price || b.off - a.off)), PICK_MAX)
    .map((r) => ({ name: r.name, href: hrefOf(r), image: r.image, price: r.price, mrp: r.mrp, off: r.off }));
  // The rail: gifts at or under ₹999, taken in turn from each tile so it is not all one thing.
  const rail = mix(CHRISTMAS_TILES.map((t) => live.filter((r) => t.slugs.includes(r.cat) && r.price <= RAIL_UNDER).sort((a, b) => b.off - a.off || bySort(a, b))), RAIL_MAX)
    .map((r) => ({ key: `${r.store}-${r.slug}`, name: r.name, href: hrefOf(r), image: r.image, price: r.price, mrp: r.mrp, off: r.off }));
  return { picks, tiles, rail };
}

export async function fetchChristmasRows(client = supabase) {
  if (!client) return [];
  const { data, error } = await client.from('catalogue_deal_rows')
    .select('store, slug, name, mrp, sale_price, sort_order, image, category_slug, in_stock')
    .in('store', ['fashion', 'homeliving']).eq('in_stock', true).in('category_slug', ALL_SLUGS)
    .order('sort_order', { ascending: true }).limit(2500);
  return error || !Array.isArray(data) ? [] : data;
}

// Fetched once per visit, like the winter band's rows.
let cache = null;            // { at, value }
let pending = null;
const TTL_MS = 5 * 60 * 1000;
function load() {
  if (cache && Date.now() - cache.at < TTL_MS) return Promise.resolve(cache.value);
  if (!pending) {
    pending = fetchChristmasRows().then((r) => { const value = christmasShop(r); cache = { at: Date.now(), value }; return value; })
      .finally(() => { pending = null; });
  }
  return pending;
}

/** undefined while loading, null when the panel should not show. */
export function useChristmasShop(now = Date.now()) {
  const season = isChristmasSeason(now);
  const fresh = cache && Date.now() - cache.at < TTL_MS ? cache.value : undefined;
  const [shop, setShop] = useState(season ? fresh : null);
  useEffect(() => {
    if (!season) return undefined;
    let live = true;
    load().then((v) => { if (live) setShop(v); }, () => { if (live) setShop(null); });
    return () => { live = false; };
  }, [season]);
  return shop;
}

// ============================================================
// The gifts-under-₹999 rail from the whole site (owner, 2026-12-07: "999 ke under wale site pe jitni bhi
// chije hain sab ani chahiye or change hoti rehni chahiye"): every product in stock at ₹999 or less —
// fashion, home & living and wellness — in a random order, a new mix each time the rail comes round.
// Prices and MRPs are each product's own.
// ============================================================
export const RAIL_POOL_MAX = 40;

/** Fisher–Yates on a copy; `rand` is injectable so a test can fix the order. */
export function shuffle(list, rand = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** All rows (catalogue_deal_rows) + wellness products → a random rail of gifts ≤ ₹999, one of each family. Pure but for `rand`. */
export function giftRailPool(rows, wellness = [], rand = Math.random, max = RAIL_POOL_MAX) {
  const all = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r?.slug || !r.image || r.in_stock === false) continue;
    const price = cataloguePrice(r); const mrp = num(r.mrp);
    if (!(price > 0) || price > RAIL_UNDER) continue;
    all.push({ key: `${r.store}-${r.slug}`, name: r.name, href: hrefOf(r), image: r.image, price, mrp: mrp > price ? mrp : 0, off: offOf(mrp, price) });
  }
  for (const p of Array.isArray(wellness) ? wellness : []) {
    const price = num(p?.price); const mrp = num(p?.mrp || p?.original_price);
    if (!p?.slug || !p.image || !(price > 0) || price > RAIL_UNDER || !(num(p.stock) > 0 || p.stock === true)) continue;
    all.push({ key: `wellness-${p.slug}`, name: p.name, href: `/product/${p.slug}`, image: p.image, price, mrp: mrp > price ? mrp : 0, off: offOf(mrp, price) });
  }
  const out = []; const seen = new Set();
  for (const c of shuffle(all, rand)) {
    const f = family(c.name);
    if (seen.has(c.image) || seen.has(f)) continue;
    seen.add(c.image); seen.add(f); out.push(c);
    if (out.length >= max) break;
  }
  return out;
}

let railRows = null;
let railPending = null;
export async function fetchRailRows(client = supabase) {
  if (!client) return [];
  const { data, error } = await client.from('catalogue_deal_rows')
    .select('store, slug, name, mrp, sale_price, image, in_stock')
    .in('store', ['fashion', 'homeliving']).eq('in_stock', true).limit(4000);
  return error || !Array.isArray(data) ? [] : data;
}

/** The rail's cards (null while loading) and `again()` for a fresh random mix. */
export function useGiftRail(wellness) {
  const [pool, setPool] = useState(() => (railRows ? giftRailPool(railRows, wellness) : null));
  useEffect(() => {
    if (railRows) return undefined;
    let live = true;
    if (!railPending) railPending = fetchRailRows().then((r) => { railRows = r; return r; }).finally(() => { railPending = null; });
    railPending.then((r) => { if (live) setPool(giftRailPool(r, wellness)); }, () => { if (live) setPool([]); });
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const again = useCallback(() => setPool(giftRailPool(railRows || [], wellness)), [wellness]);
  return [pool, again];
}
