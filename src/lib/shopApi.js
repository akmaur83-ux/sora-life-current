import { supabase, SUPABASE_PUBLIC } from './supabase.js';
import { categoryBySlug } from '../data/categories.js';
import { visitSource } from './shopGrowth.js';

// SORA Stores (0074): the calls, the photo addresses and the words for each refusal. Prices are the database's.
const run = async (fn, args) => { try { const { data, error } = await supabase.rpc(fn, args); return error ? { ok: false, reason: 'server' } : data; } catch { return { ok: false, reason: 'server' }; } };

// ---------- for shoppers ----------
// A visitor who opens a store's own link: its answer is asked for as the site starts, not after the page's code has come in
// three steps (2026-12-24). It is used once; every later look asks again.
const early = new Map();
export const startShopHome = (slug) => { early.set(slug, run('shop_home', { p_slug: slug })); };
export const shopHome = (slug) => { const e = early.get(slug); early.delete(slug); return e || run('shop_home', { p_slug: slug }); };
export const shopBrowse = (slug, { q = null, category = null, shelf = null, kind = null, sort = 'picks', max = null, page = 0 } = {}) => run('shop_browse', { p_slug: slug, p_q: q || null, p_category: category, p_shelf: shelf, p_kind: kind, p_sort: sort, p_max: max, p_page: page });
export const shopItem = (slug, kind, product) => run('shop_item', { p_slug: slug, p_kind: kind, p_product: product });
export const shopDirectory = async () => { const d = await run('shop_directory'); return Array.isArray(d) ? d : null; };
const once = (k) => { try { if (sessionStorage.getItem(k)) return false; sessionStorage.setItem(k, '1'); } catch { /* counted anyway */ } return true; };
/** One visit per store per browser session, and where it came from. The owner's own visits are left out by the database. */
export function countVisit(slug, inside = false) {
  if (!once(`sora:shop-seen:${slug}`)) return;
  run('shop_visit', { p_slug: slug });
  run('shop_count', { p_slug: slug, p_kind: 'visit', p_key: visitSource({ search: window.location.search, referrer: document.referrer, inside }) });
}
/** A product opened ('view') or put in the cart ('cart') in a store: once per product per browser session, a count and nothing else. */
export function countGood(slug, what, kind, product) { if (slug && product && once(`sora:shop-${what}:${slug}:${kind}:${product}`)) run('shop_count', { p_slug: slug, p_kind: what, p_key: `${kind}/${product}` }); }

// ---------- for the owner ----------
/** Only an active Platinum or Ruby member can open a new store (0077); the database checks it again. */
export const mayOpen = async () => { const d = await run('my_membership'); return d?.member?.active === true && ['platinum', 'royal'].includes(d.member.tier); };
export const myShop = () => run('my_shop');
export const openShop = ({ name, slug, title, agreed }) => run('my_shop_open', { p_name: name, p_slug: slug, p_title: title, p_agreed: agreed === true });
export const saveShop = (p) => run('my_shop_save', { p });
export const setShopLive = (live) => run('my_shop_status', { p_live: live });
export const pickGoods = ({ q = null, kind = null, category = null, page = 0 } = {}) => run('my_shop_pick', { p_q: q || null, p_kind: kind, p_category: category, p_page: page });
export const addGoods = (refs) => run('my_shop_goods_add', { p_refs: refs });
export const removeGoods = (refs) => run('my_shop_goods_remove', { p_refs: refs });
export const orderGoods = (refs) => run('my_shop_goods_order', { p_refs: refs });
export const saveGood = (ref, { add = 0, note = '', featured = false, shelf = '' }) => run('my_shop_good_save', { p_ref: ref, p_add: add, p_note: note, p_featured: featured, p_shelf: shelf });
export const shopNumbers = () => run('my_shop_numbers');
export const shopOrders = (page = 0) => run('my_shop_orders', { p_page: page });
export const shopTraffic = (days = 30) => run('my_shop_traffic', { p_days: days });
/** The owner shared something: 'whatsapp', 'instagram', 'link' or 'picture'. */
export const noteShared = (via) => run('my_shop_shared', { p_via: via });
export const shopCustomers = () => run('my_shop_customers');
export const requestProduct = (p, photos) => run('my_shop_request', { p, p_photos: photos });
export const myRequests = async () => { const d = await run('my_shop_requests'); return Array.isArray(d) ? d : []; };
export const removePhoto = (id) => run('my_shop_photo_remove', { p_id: id });

// ---------- photos ----------
export const mediaUrl = (path) => (path ? `${SUPABASE_PUBLIC.url}/storage/v1/object/public/store-media/${path}` : null);
/** A file as a data address, which the site may show. */
export const asData = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
/** Make a photo small enough for a page (longest side `side`, WebP or JPEG), so a 12 MB phone photo uploads as ~300 KB. */
export async function shrinkPhoto(file, side = 1600) {
  try {
    // read as data: the live site's safety rule doesn't open blob addresses as pictures, so every upload was failing (2026-12-25)
    const url = await asData(file);
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    for (const [type, ext] of [['image/webp', 'webp'], ['image/jpeg', 'jpg']]) { const b = await new Promise((ok) => { c.toBlob(ok, type, 0.85); }); if (b && b.type === type) return { blob: b, ext, type }; }
    return null;
  } catch { return null; }
}
async function upload(file, userId, side) {
  if (!file || !/^image\//.test(file.type)) return { ok: false, reason: 'photo' };
  const small = await shrinkPhoto(file, side); if (!small) return { ok: false, reason: 'photo' };
  const path = `${userId}/${crypto.randomUUID()}.${small.ext}`;
  const { error } = await supabase.storage.from('store-media').upload(path, small.blob, { contentType: small.type, cacheControl: '31536000' });
  return error ? { ok: false, reason: 'upload' } : { ok: true, path };
}
/** A photo for the store itself: uploaded, then waits for SORA's OK before shoppers see it. */
export async function addStorePhoto(file, userId) { const u = await upload(file, userId, 1800); if (!u.ok) return u; const r = await run('my_shop_photo', { p_path: u.path }); return r.ok ? { ok: true, id: r.id, path: u.path } : r; }
/** A photo sent with a product request. */
export const addRequestPhoto = (file, userId) => upload(file, userId, 1600);

// ---------- for the admin ----------
export const adminWaiting = () => run('admin_shops_waiting');
export const adminDecideShop = (id, yes, note = null) => run('admin_shop_decide', { p_store: id, p_yes: yes, p_note: note });
export const adminDecidePhoto = (id, yes, note = null) => run('admin_shop_photo', { p_id: id, p_yes: yes, p_note: note });
export const adminMargins = (kind = null, margin = null, enabled = null) => run('admin_shop_margins', { p_kind: kind, p_margin: margin, p_enabled: enabled });

export const KIND_NAME = { w: 'Wellness & beauty', f: 'Fashion', h: 'Home & living' };
/** A category as people read it: wellness categories are stored as slugs. */
export const categoryName = (c) => categoryBySlug[c]?.name || String(c || '').replace(/(^|-)([a-z])/g, (_, d, x) => `${d ? ' ' : ''}${x.toUpperCase()}`);

export const SHOP_REASON = {
  signed_out: 'Sign in first.', platinum: 'Opening a store is for Platinum and Ruby members.', server: 'That didn’t go through. Check your connection and try again.', terms: 'Tick the box to agree first.', closed: 'New stores are paused for now.',
  title: 'Store name: 2 to 60 characters.', name: 'Your name: 2 to 60 characters.', slug: 'Store link: 3 to 30 small letters, numbers or dashes.', reserved: 'That link is reserved. Try another.', slug_taken: 'That link is taken. Try another.',
  have_store: 'You already have a store.', no_store: 'Open your store first.', design: 'That design is too large to save. Remove a section and try again.', held: 'Your store is on hold. Message SORA support.',
  empty: 'Add at least one product first.', not_active: 'Your creator account is paused. Message SORA support.', product: 'That product can’t be added right now.', full: 'A store can hold 500 chosen products. Turn on “the whole SORA catalogue” for more.',
  over_mrp: 'That would go above the MRP, which the law doesn’t allow.', photo: 'Choose a JPG, PNG or WebP photo.', photos_full: 'You have 40 photos. Remove one first.', upload: 'The photo didn’t upload. Try again.',
  pname: 'Product name: 2 to 120 characters.', price: 'Enter the price and the MRP. The MRP can’t be below the price.', requests_full: 'You have 20 requests waiting. SORA will get to them first.', note: 'Write the reason, so they know what to change.', missing: 'It’s no longer waiting.', margin: 'Margin: 0 to 60%.',
};
export const shopReason = (r) => SHOP_REASON[r] || SHOP_REASON.server;
