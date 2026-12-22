// ============================================================
// SORA Store levels and decorations (0071, owner 2026-12-22): a store grows from a Studio to a Boutique, a Maison and a
// Flagship, and its owner dresses the shopfront with pieces bought with SORA Points. The database holds the prices and
// checks every rule (my_store_buy / my_store_dress); this file only names things and draws nothing.
// English names only (owner, 2026-12-22).
// ============================================================
export const LEVELS = Object.freeze([
  { id: 'studio', name: 'Studio', blurb: 'Where every SORA store begins: your name over a neat little shopfront.', needs: null },
  { id: 'boutique', name: 'Boutique', blurb: 'A proper shopfront with a cornice, a display window and room for finer pieces.', needs: 'Your store is live' },
  { id: 'maison', name: 'Maison', blurb: 'An ivory stone house with columns, an arched window and double doors.', needs: '8 products in your store' },
  { id: 'flagship', name: 'Flagship', blurb: 'A glass showroom lit from within. The finest address on SORA.', needs: '15 products in your store' },
]);
export const levelRank = (id) => Math.max(0, LEVELS.findIndex((l) => l.id === id));
export const levelById = (id) => LEVELS[levelRank(id)];

export const SLOTS = Object.freeze([
  { id: 'sign', name: 'Signboard' },
  { id: 'awning', name: 'Awning' },
  { id: 'drape', name: 'Curtains' },
  { id: 'light', name: 'Lighting' },
  { id: 'window', name: 'Front window' },
  { id: 'entrance', name: 'Entrance' },
  { id: 'rare', name: 'Rare pieces' },
]);
export const DRESS_SLOTS = Object.freeze(['sign', 'awning', 'drape', 'light', 'entrance', 'rare']);

export const ITEM_NOTE = Object.freeze({
  level_boutique: 'Upgrade your shopfront to a Boutique.',
  level_maison: 'Upgrade your shopfront to a Maison.',
  level_flagship: 'Upgrade your shopfront to a Flagship.',
  sign_brass: 'Raised brass letters on a dark board.',
  sign_gilded: 'Your store’s name in gold on a gilded board.',
  sign_marble: 'White marble with your name cut in gold.',
  awning_navy: 'A straight navy canopy with a gold edge.',
  awning_wine: 'A wine awning with a scalloped hem.',
  drape_velvet: 'Wine velvet, tied back with gold cord.',
  drape_silk: 'Ivory silk, softly gathered.',
  light_lanterns: 'A pair of brass lanterns beside the door.',
  light_chandelier: 'A crystal chandelier lit inside the window.',
  window_display: 'Show up to three of your favourite products in the window.',
  entrance_planters: 'Two clipped topiaries in stone pots.',
  entrance_carpet: 'A wine carpet to the door between brass posts.',
  rare_garland: 'Pine and gold ribbon swagged over your sign.',
  rare_clock: 'A gilded clock on a bracket beside the door.',
  rare_urns: 'Two stone urns of white lilies at the door.',
  rare_crest: 'A gold crest with your initial above the sign.',
});

export const MAX_WINDOW = 3;

/** True when a store has anything beyond the plain Studio: then the page shows its shopfront. */
export function hasShopfront(store) {
  if (!store) return false;
  const decor = store.decor && typeof store.decor === 'object' ? store.decor : {};
  return levelRank(store.level) > 0 || Object.keys(decor).length > 0 || (Array.isArray(store.window) && store.window.length > 0);
}

/** The decor object kept to known slots and string ids (what the server sends is already checked; this is belt and braces). */
export function cleanDecor(decor) {
  const out = {};
  if (!decor || typeof decor !== 'object') return out;
  for (const k of DRESS_SLOTS) if (typeof decor[k] === 'string' && decor[k]) out[k] = decor[k];
  return out;
}

export const fmtPts = (n) => Math.round(Number(n) || 0).toLocaleString('en-IN');

/** "Sunday 27 December" for the last day a rare piece is on sale (rare_until is the next Monday). */
export function rareLastDay(until) {
  if (!until) return '';
  const d = new Date(`${until}T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() - 1);
  return d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });
}

export const DECOR_REASON = {
  not_a_creator: 'Your creator account isn’t set up yet.', no_store: 'Create your store first.', held: 'Your store is on hold. Message SORA support.',
  item: 'That piece isn’t available.', owned: 'You already have this.', not_this_week: 'That rare piece isn’t on sale this week.',
  order: 'Upgrade one level at a time.', needs_live: 'Put your store live first.', level: 'Upgrade your store to use this piece.',
  inactive: 'SORA Points can be spent while your membership is active.', balance: 'You don’t have enough SORA Points for this.',
  not_owned: 'Buy this piece first.', window: 'Pick products from your own store.', window_full: `The window holds up to ${MAX_WINDOW} products.`,
  decor: 'Couldn’t save that. Try again.',
};
export function decorReason(r, extra = {}) {
  if (r === 'needs_items') return `Add ${extra.need} products to your store first (you have ${extra.have}).`;
  if (r === 'level' && extra.need) return `Needs a ${levelById(extra.need).name} store.`;
  return DECOR_REASON[r] || 'Couldn’t do that. Try again.';
}
