// ============================================================
// Modicare (owner, 2026-12-29: "modicare ki company ke sath tie up hua hai … atomy biosash jaise isko main rakhna").
// Their products sit in the wellness store, brand "Modicare", at Modicare's own MRP
// (supabase/data/partners-modicare-2026-12-29.json). A main brand: third in Shop by brand, with its own row on the
// homepage beside Biosash's and its own page, not in the "New tie-ups" band.
// ============================================================
export const MODICARE_LISTING = '/shop?q=modicare';
export const MODICARE_SECTION = Object.freeze({ hidden: false, title: 'The Modicare range' });

/** The kinds people come for first; home care last. */
const ORDER = ['skin-care', 'makeup', 'supplements', 'pantry', 'hair-care', 'kitchen', 'bath-body', 'home-care', 'juices-drinks', 'wellness', 'mens-care', 'body-building', 'personal-care'];

/** Up to `max` buyable Modicare products, their kinds taking turns, each in the catalogue's order. Pure. */
export function modicarePicks(list, max = 16) {
  const lanes = new Map(ORDER.map((c) => [c, []]));
  for (const p of Array.isArray(list) ? list : []) {
    if (!p || !p.slug || !p.image || !(p.price > 0) || !(Number(p.stock) > 0) || String(p.brand || '').trim().toLowerCase() !== 'modicare') continue;
    if (!lanes.has(p.category)) lanes.set(p.category, []);
    lanes.get(p.category).push(p);
  }
  const queues = [...lanes.values()]; const out = [];
  while (out.length < max && queues.some((q) => q.length)) for (const q of queues) if (q.length && out.length < max) out.push(q.shift());
  return out;
}
