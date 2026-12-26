// ============================================================
// GET /product/:slug, /fashion/p/:slug, /homeliving/p/:slug (rewritten by vercel.json
// to /api/sitemap?kind=…, which hands them here: the plan allows twelve functions;
// owner, 2026-11-08: more features)
//
// A product link pasted into WhatsApp, Instagram or Facebook shows a card built
// from the page's <head>, read by a bot that does not run JavaScript, so every
// product used to share as the bare site name. This serves the same app page
// (index.html, unchanged otherwise) with that product's title, description,
// picture and price in the <head>, and its Product data for search engines. The
// app then starts exactly as before.
//
// Reads with the public key only the rows anyone can see. Anything missing or
// failing serves index.html as it is: a share card is decoration, never a reason
// for a product page not to open. Cached at the edge for ten minutes.
// ============================================================
import { readFileSync } from 'node:fs';

const ORIGIN = 'https://www.soralifestyle.in';
const SITE = 'SORA LIFESTYLE';
const SLUG = /^[a-z0-9][a-z0-9-]{0,160}$/i;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (s, n) => { const t = String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : t; };
const abs = (u) => (!u ? '' : /^https?:\/\//.test(u) ? u : `${ORIGIN}${u.startsWith('/') ? '' : '/'}${u}`);
const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

let shell = null;
function readShell() {
  if (shell) return shell;
  // Bundled with the function when the platform traces it; otherwise read from the site itself below.
  try { shell = readFileSync(new URL('../../index.html', import.meta.url), 'utf8'); } catch { shell = null; }
  return shell;
}

async function readRow(url, key, table, query) {
  try {
    const res = await fetch(`${url}/rest/v1/${table}?${query}`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const rows = await res.json();
    return Array.isArray(rows) && rows[0] ? rows[0] : null;
  } catch { return null; }
}

/** The page's facts from a row: { title, description, image, price, mrp, brand, inStock, path }. Pure. */
export function shareFacts(kind, row, slug) {
  if (!row) return null;
  if (kind === 'product') {
    const mrp = Number(row.original_price) || 0;
    const price = Number(row.sale_price) > 0 ? Number(row.sale_price) : mrp;
    return { name: row.name, description: row.description, image: row.image_url, price, mrp, brand: row.brand, inStock: Number(row.stock) > 0, path: `/product/${slug}` };
  }
  const mrp = Number(row.mrp) || 0;
  const price = row.sale_price != null && Number(row.sale_price) > 0 && Number(row.sale_price) < mrp ? Number(row.sale_price) : mrp;
  const image = Array.isArray(row.images) ? row.images.find(Boolean) : null;
  const variants = Array.isArray(row.catalogue_variants) ? row.catalogue_variants.filter((v) => v.is_active !== false) : [];
  const inStock = variants.length ? variants.some((v) => Number(v.stock) > 0) : Number(row.stock) > 0;
  return { name: row.name, description: row.description, image, price, mrp, brand: row.brand, inStock, path: kind === 'fashion' ? `/fashion/p/${slug}` : `/homeliving/p/${slug}` };
}

/** index.html with the product's head; pure, so a test can call it. */
export function withProductHead(html, f) {
  if (!html || !f || !f.name || !(f.price > 0)) return html;
  const off = f.mrp > f.price ? ` (${Math.round((1 - f.price / f.mrp) * 100)}% off)` : '';
  const title = `${f.name} — ${rupees(f.price)}${off} | ${f.store || SITE}`;
  const desc = clip(f.description || `${f.name}${f.brand ? ` by ${f.brand}` : ''}. Free delivery in 6–7 business days, cash on delivery available.`, 180);
  const url = `${ORIGIN}${f.path}`;
  const image = abs(f.image);
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: f.name, ...(image ? { image: [image] } : {}),
    ...(f.brand ? { brand: { '@type': 'Brand', name: f.brand } } : {}), description: desc,
    offers: { '@type': 'Offer', url, priceCurrency: 'INR', price: Number(f.price).toFixed(2), availability: f.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', itemCondition: 'https://schema.org/NewCondition' },
  };
  const head = [
    `<meta property="og:type" content="product" />`,
    `<meta property="og:site_name" content="${SITE}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(desc)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    image ? `<meta property="og:image" content="${esc(image)}" />` : '',
    `<meta property="product:price:amount" content="${Number(f.price).toFixed(2)}" />`,
    `<meta property="product:price:currency" content="INR" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<link rel="canonical" href="${esc(f.canonical ? `${ORIGIN}${f.canonical}` : url)}" />`,
    `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
  ].filter(Boolean).join('\n    ');
  // The site's own card (index.html) makes way for the product's: one of each tag.
  return html
    .replace(/\n?[ \t]*<meta (?:property="og:[^"]*"|name="twitter:[^"]*")[^>]*>/g, '')
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${esc(desc)}" />`)
    .replace('</head>', `    ${head}\n  </head>`);
}

/**
 * The store pages' own cards (owner, 2026-11-20): a link to /fashion or /gifts pasted
 * into WhatsApp says what is behind it, not just the site. Fixed words, no lookup.
 */
export const PAGE_CARDS = {
  fashion: { title: `Fashion — leather, shawls, ethnic and everyday wear | ${SITE}`, description: 'Leather jackets and bags, shawls, sarees and everyday wear from Indian makers. Cash on delivery available.' },
  homeliving: { title: `Home & Living — bedsheets, quilts and rugs | ${SITE}`, description: 'Bedsheets, quilts, rugs, cushion covers and table covers for every room. Cash on delivery available.' },
  gifts: { title: `Gift finder — ideas for everyone | ${SITE}`, description: 'Pick who it is for and your budget: gift ideas from fashion, home and wellness.' },
  guides: { title: `Care guides — leather and shawls | ${SITE}`, description: 'How to clean, store and look after leather and shawls so they last.' },
  stores: { title: `Stores run by people you like | ${SITE}`, description: 'Each store is somebody’s own taste: their picks and their prices. SORA packs, ships and takes returns.' },
  sell: { title: `Sell with ${SITE}`, description: 'Indian brands and makers: list your products on SORA LIFESTYLE. Tell us about your range.' },
};

/** index.html with a store page's title and description; pure. Unknown pages are left as they are. */
export function withPageHead(html, page) {
  const c = Object.prototype.hasOwnProperty.call(PAGE_CARDS, page) ? PAGE_CARDS[page] : null;
  if (!html || !c) return html;
  const url = `${ORIGIN}/${page}`;
  return html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(c.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${esc(c.description)}" />`)
    .replace(/<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${esc(c.title)}" />`)
    .replace(/<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${esc(c.description)}" />`)
    .replace('</head>', `    <meta property="og:url" content="${esc(url)}" />\n    <link rel="canonical" href="${esc(url)}" />\n  </head>`);
}

// ---------- SORA Stores (0074, owner 2026-12-22): a store's link shows the store, a product shared from it shows the store's price ----------
async function rpc(url, key, fn, args) {
  try { const r = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(4000) }); return r.ok ? await r.json() : null; } catch { return null; }
}
/** index.html with a store's name, line and picture (its cover photo, or its first pick). Pure. */
export function withStoreHead(html, d, base = '') {
  const s = d?.ok ? d.store : null; if (!html || !s) return html;
  const title = `${s.title} · a SORA store by ${s.owner}`; const desc = clip(s.tagline || `${s.owner}’s own picks on ${SITE}. Packed and shipped by SORA.`, 180); const url = `${ORIGIN}/s/${s.slug}`;
  const cover = s.media?.[s.design?.cover]; const pick = (d.picks || []).find((g) => g.image); const image = cover ? `${base}/storage/v1/object/public/store-media/${cover}` : abs(pick?.image);
  const head = [`<meta property="og:type" content="website" />`, `<meta property="og:site_name" content="${SITE}" />`, `<meta property="og:title" content="${esc(title)}" />`, `<meta property="og:description" content="${esc(desc)}" />`, `<meta property="og:url" content="${esc(url)}" />`,
    image ? `<meta property="og:image" content="${esc(image)}" />` : '', `<meta name="twitter:card" content="summary_large_image" />`, `<link rel="canonical" href="${esc(url)}" />`].filter(Boolean).join('\n    ');
  return html.replace(/\n?[ \t]*<meta (?:property="og:[^"]*"|name="twitter:[^"]*")[^>]*>/g, '').replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/?>/, () => `<meta name="description" content="${esc(desc)}" />`).replace('</head>', () => `    ${head}\n  </head>`);
}
// ---------- a member's shared card (0087): their name and tier, nothing else; kept out of search ----------
export const CARD_TIERS = { silver: 'Silver', gold: 'Gold', platinum: 'Platinum', royal: 'Ruby' };
export function withCardHead(html, d, code) {
  const tier = d?.ok && Object.prototype.hasOwnProperty.call(CARD_TIERS, d.tier) ? CARD_TIERS[d.tier] : null; if (!html || !tier) return html;
  const first = clip(String(d.card_name || '').trim().split(/\s+/)[0] || 'A friend', 30); const title = `${first} is a SORA ${tier} member`; const desc = `See ${first}’s ${tier} card, and what ${SITE} members get.`; const url = `${ORIGIN}/card/${code}`;
  const head = [`<meta name="robots" content="noindex" />`, `<meta property="og:type" content="website" />`, `<meta property="og:site_name" content="${SITE}" />`, `<meta property="og:title" content="${esc(title)}" />`, `<meta property="og:description" content="${esc(desc)}" />`, `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${ORIGIN}/public/img/share/og-${d.tier}.jpg" />`, `<meta property="og:image:width" content="1200" />`, `<meta property="og:image:height" content="630" />`, `<meta name="twitter:card" content="summary_large_image" />`].join('\n    ');
  return html.replace(/\n?[ \t]*<meta (?:property="og:[^"]*"|name="twitter:[^"]*")[^>]*>/g, '').replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/?>/, () => `<meta name="description" content="${esc(desc)}" />`).replace('</head>', () => `    ${head}\n  </head>`);
}
const SORA_PATH = { w: '/product/', f: '/fashion/p/', h: '/homeliving/p/' };
export function storeItemFacts(store, item) {
  if (!store || !item) return null;
  return { name: item.name, description: item.note || `From ${store.title} on ${SITE}. Packed and shipped by SORA, free.`, image: item.image, price: Number(item.price), mrp: Number(item.mrp), brand: item.brand, inStock: !!item.in_stock, store: store.title, path: `/s/${store.slug}/p/${item.kind}/${item.slug}`, canonical: `${SORA_PATH[item.kind]}${item.slug}` };
}

export async function shareHandler(req, res) {
  const kind = String(req.query?.kind || '');
  const slug = String(req.query?.slug || '');
  let html = readShell();
  if (!html) {
    try { const r = await fetch(`${ORIGIN}/`, { signal: AbortSignal.timeout(4000) }); html = r.ok ? await r.text() : ''; } catch { html = ''; }
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (!html) return res.status(500).send('<!doctype html><title>SORA LIFESTYLE</title><p>Please refresh the page.</p>');
  if (kind === 'page') {
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
    return res.status(200).send(withPageHead(html, slug));
  }
  let facts = null;
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (kind === 'card') {
    const code = slug.toLowerCase(); const d = url && key && /^[a-z2-9]{8}$/.test(code) ? await rpc(url, key, 'card_share_page', { p_code: code }) : null;
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).send(withCardHead(html, d, code));
  }
  if (kind === 'store' || kind === 'storeitem') {
    const store = String(req.query?.store || ''); const type = String(req.query?.type || ''); const card = url && key && SLUG.test(store) ? await rpc(url, key, 'shop_home', { p_slug: store }) : null;
    const item = card?.ok && kind === 'storeitem' && /^[wfh]$/.test(type) && SLUG.test(slug) ? await rpc(url, key, 'shop_item', { p_slug: store, p_kind: type, p_product: slug }) : null;
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
    return res.status(200).send(item?.ok ? withProductHead(html, storeItemFacts(card.store, item.item)) : withStoreHead(html, card, url));
  }
  if (url && key && SLUG.test(slug) && ['product', 'fashion', 'homeliving'].includes(kind)) {
    const row = kind === 'product'
      ? await readRow(url, key, 'products', `select=name,description,image_url,original_price,sale_price,brand,stock&slug=eq.${encodeURIComponent(slug)}&is_active=eq.true&limit=1`)
      : await readRow(url, key, 'catalogue_products', `select=name,description,images,mrp,sale_price,brand,stock,catalogue_variants(stock,is_active)&store=eq.${kind}&slug=eq.${encodeURIComponent(slug)}&is_active=eq.true&limit=1`);
    facts = shareFacts(kind, row, slug);
  }
  res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
  return res.status(200).send(withProductHead(html, facts));
}
