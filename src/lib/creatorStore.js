// ============================================================
// SORA Creator Store (owner, 2026-12-18): a creator's own SORA store, Shopify-Collective style.
//   * The creator picks SORA products; SORA packs, ships and handles returns.
//   * SORA gives a store margin per product, 15% to 20% (admin sets it; default 15%).
//   * The creator may price above SORA's price, but the total they earn on a product is at most 20% of SORA's price
//     ("limit 20% tak rakhenge bs"), and the price is never above the MRP (Legal Metrology: no sale above MRP).
//     So the markup is 0 … (20 − margin)% and price = SORA price × (1 + markup), capped at the MRP.
//   * What they earn on a unit = margin% × SORA price + (store price − SORA price). It's booked as a creator commission
//     (the usual hold, return reversal and payout), on the order's net value (GST and shipping out).
// The server repeats this arithmetic in api/_lib/pricing.js (storeLinePrice) and never trusts the browser's figure;
// the database clamps every stored markup too. Themes and layouts are the creator's choice, within what admin allows.
// ============================================================
export const STORE_CAP = 20;
export const MARGIN_MIN = 15;
export const MARGIN_MAX = 20;
export const MAX_ITEMS = 60;

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/** How far above SORA's price the creator may go, in %, for a product with this store margin. */
export function maxMarkup(margin) {
  const m = Math.min(MARGIN_MAX, Math.max(MARGIN_MIN, num(margin) || MARGIN_MIN));
  return Math.max(0, STORE_CAP - m);
}

/** The store price of one unit: SORA price + markup, never above the MRP, never below SORA price. Whole rupees. */
export function storeUnitPrice(base, mrp, markup) {
  const b = Math.round(num(base));
  if (b <= 0) return 0;
  const cap = Math.max(b, Math.round(num(mrp)));
  const m = Math.max(0, num(markup));
  return Math.max(b, Math.min(cap, Math.round(b * (1 + m / 100))));
}

/**
 * SORA Stores (0074): the store price of one unit is SORA's price plus the owner's own rupees, never above the MRP, never
 * below SORA's price. The server repeats this in api/_lib/pricing.js (storeLinePrice). Whole rupees.
 */
export function storePrice(base, mrp, add) {
  const b = Math.round(num(base));
  if (b <= 0) return 0;
  return Math.max(b, Math.min(Math.max(b, Math.round(num(mrp))), b + Math.max(0, Math.round(num(add)))));
}
/**
 * What the server is told about a line bought in a store: which store, and the rupees over SORA's price the shopper saw
 * (it only ever lowers the charge). Until 2026-12-22 this was never sent, so store sales were charged at SORA's price and
 * credited to nobody. Nothing on a line bought straight from SORA.
 */
export const storePayload = (l) => (l?.store ? { store: l.store, ...(l.storeAdd != null ? { storeAdd: l.storeAdd } : l.storeMarkup != null ? { storeMarkup: l.storeMarkup } : {}) } : {});
/** What a cart line bought in a store costs here. storeMarkup (a percentage) is what carts saved before 0074 carry. */
export function storeLineUnit(line, base, mrp) {
  if (base == null || !line?.store) return base;
  return storePrice(base, mrp, line.storeAdd != null ? line.storeAdd : Math.round((num(base) * num(line.storeMarkup)) / 100));
}

/** What the creator earns on one unit, before the GST/coupon adjustment the server makes. */
export function earningPerUnit(base, unit, margin) {
  const b = num(base); const u = Math.max(b, num(unit));
  return Math.round((b * num(margin) / 100 + (u - b)) * 100) / 100;
}

/** The markup actually allowed: what the creator asked, clamped to the product's room and the MRP. */
export function effectiveMarkup(markup, margin, base, mrp) {
  const room = maxMarkup(margin);
  const b = num(base); const cap = num(mrp);
  const byMrp = b > 0 && cap > b ? ((cap - b) / b) * 100 : 0;
  return Math.max(0, Math.min(num(markup), room, Math.floor(byMrp * 100) / 100));
}

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/;
export function cleanSlug(s) {
  return String(s || '').toLowerCase().trim().replace(/['’`]/g, '').replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
}

// Colour themes (2026-12-18: "creator apne store ka colour theme bhi change kr ske"). Each is a full palette plus its
// own sticker set drawn on the page. Admin can switch any off for new choices.
export const THEMES = Object.freeze([
  { id: 'forest', name: 'Forest & Gold', bg: '#0F2A1E', surface: '#163A2A', ink: '#F4EBD6', muted: '#BFD1C4', accent: '#E3C47E', on: '#1A1206', sticker: 'leaf' },
  { id: 'noir', name: 'Noir', bg: '#0B0B0C', surface: '#17171A', ink: '#F5F1E8', muted: '#ABA79F', accent: '#D9B566', on: '#16110A', sticker: 'star' },
  { id: 'blush', name: 'Blush', bg: '#FBEFEF', surface: '#FFFFFF', ink: '#3A1D24', muted: '#8A6870', accent: '#C9576F', on: '#FFFFFF', sticker: 'heart' },
  { id: 'sage', name: 'Sage', bg: '#EEF2EA', surface: '#FFFFFF', ink: '#20301F', muted: '#61705F', accent: '#5E7D4F', on: '#FFFFFF', sticker: 'leaf' },
  { id: 'ocean', name: 'Ocean', bg: '#EAF3F7', surface: '#FFFFFF', ink: '#0E2A3A', muted: '#57707E', accent: '#1F6E8C', on: '#FFFFFF', sticker: 'wave' },
  { id: 'sunset', name: 'Sunset', bg: '#FFF2E6', surface: '#FFFFFF', ink: '#3B1F0E', muted: '#8A6650', accent: '#E0702E', on: '#FFFFFF', sticker: 'sun' },
  { id: 'lavender', name: 'Lavender', bg: '#F2EEFA', surface: '#FFFFFF', ink: '#2A2040', muted: '#6E6489', accent: '#7559B5', on: '#FFFFFF', sticker: 'sparkle' },
  { id: 'ivory', name: 'Ivory', bg: '#FAF6EE', surface: '#FFFFFF', ink: '#26211A', muted: '#776E60', accent: '#9C7A3C', on: '#FFFFFF', sticker: 'star' },
  { id: 'festive', name: 'Festive', bg: '#2A0E12', surface: '#3A151B', ink: '#FBEFD8', muted: '#D8B8A8', accent: '#E9C46A', on: '#2A0E12', sticker: 'snow' },
]);
export const LAYOUTS = Object.freeze([
  { id: 'grid', name: 'Grid', hint: 'Two products a row on phones, clean cards.' },
  { id: 'editorial', name: 'Editorial', hint: 'Big pictures, one at a time, with your note.' },
  { id: 'list', name: 'List', hint: 'Compact rows: quick to scan and add.' },
  { id: 'spotlight', name: 'Spotlight', hint: 'Your top pick large, the rest in a grid.' },
]);
export const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES[0];
export const layoutById = (id) => LAYOUTS.find((l) => l.id === id) || LAYOUTS[0];

/** CSS custom properties for a theme, set on the store page. */
export function themeVars(id) {
  const t = themeById(id);
  return { '--st-bg': t.bg, '--st-surface': t.surface, '--st-ink': t.ink, '--st-muted': t.muted, '--st-accent': t.accent, '--st-on': t.on };
}

/** Join a store's items to catalogue products and price each one. Items whose product is gone or unbuyable drop out. */
export function storeProducts(items, productByKey) {
  return (Array.isArray(items) ? items : [])
    .map((it) => {
      const p = productByKey(String(it.key ?? it.product_id));
      if (!p || p.isActive === false) return null;
      const base = num(p.price); const mrp = num(p.mrp) || base;
      const markup = num(it.markup_pct);
      return { ...it, product: p, base, mrp, markup, price: storeUnitPrice(base, mrp, markup) };
    })
    .filter(Boolean)
    .sort((a, b) => num(a.position) - num(b.position));
}

export const STORE_REASON = {
  not_a_creator: 'Your creator account isn’t set up yet.', not_active: 'Your creator account needs to be active first.',
  slug: 'Store link: 3–30 letters, numbers or dashes.', slug_taken: 'That store link is taken. Try another.', reserved: 'That store link is reserved. Try another.',
  title: 'Store name: 2–60 characters.', theme: 'Pick a theme from the list.', layout: 'Pick a layout from the list.', closed: 'New stores are paused for now.',
  no_store: 'Save your store first.', empty: 'Add at least one product before going live.', held: 'Your store is on hold. Message SORA support.',
  product: 'That product can’t be added to stores.', markup: 'That price is above what this product allows.', full: `A store can hold up to ${MAX_ITEMS} products.`,
  name: 'Product name: 2–120 characters.', price: 'Enter a price and an MRP (MRP at least the price).', link: 'Add a link or a picture so we can check it.',
};
