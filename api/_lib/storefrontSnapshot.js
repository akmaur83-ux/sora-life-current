// ============================================================
// GET /api/storefront (rewritten to /api/sitemap?feed=storefront by vercel.json)
//
// The six public reads every page starts with (products, categories, settings, pack sizes, photos,
// promotions) in one answer, kept at Vercel's edge (2026-12-22). A visitor no longer waits for the
// database to wake up before the homepage can show.
//
// Read with the PUBLIC key only: exactly the rows the browser could already read itself, nothing more.
// The browser treats this as a first draft: if the copy is older than two minutes it reads the live rows
// in the background and corrects the page (src/lib/storefrontSnapshot.js). Prices are always worked out
// again by the server at checkout. If any read fails the answer is a 503 that is not kept, and the
// browser reads the tables directly as before.
// ============================================================
export const SNAPSHOT_READS = {
  products: 'products?select=*&is_active=eq.true&order=sort_order.asc',
  categories: 'categories?select=*&is_active=eq.true&order=sort_order.asc',
  settings: 'site_settings?select=key,value&key=in.(branding,announcement,contact,homepage,storefront_theme)',
  variants: 'product_variants?select=id,product_id,label,size,unit,sku,mrp,sale_price,stock,image_url,sort_order&is_active=eq.true&order=sort_order.asc',
  media: 'product_media?select=id,product_id,public_url,alt_text,sort_order,is_primary&order=product_id.asc,is_primary.desc,sort_order.asc',
  promotions: 'promotions?select=*&is_active=eq.true&order=sort_order.asc',
};

export async function storefrontSnapshot({ url, key, fetchImpl = fetch }) {
  const names = Object.keys(SNAPSHOT_READS);
  const rows = await Promise.all(names.map(async (n) => {
    const r = await fetchImpl(`${url}/rest/v1/${SNAPSHOT_READS[n]}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`${n} ${r.status}`);
    const list = await r.json();
    if (!Array.isArray(list)) throw new Error(`${n} not a list`);
    return list;
  }));
  const out = Object.fromEntries(names.map((n, i) => [n, rows[i]]));
  if (!out.products.length) throw new Error('no products');
  return { at: new Date().toISOString(), ...out };
}

export async function snapshotHandler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).end();
  }
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  try {
    if (!url || !key) throw new Error('not configured');
    const snap = await storefrontSnapshot({ url, key });
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=86400');
    return res.status(200).json(snap);
  } catch (e) {
    console.error('[storefront] snapshot failed:', e?.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ error: 'unavailable' });
  }
}
