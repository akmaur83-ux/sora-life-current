// ============================================================
// Supabase data access — public storefront reads + authenticated
// admin CRUD. Every write here is also enforced server-side by
// Postgres RLS (see supabase/migrations/0001_admin_extensions.sql):
// only a session whose auth.uid() exists in public.admin_users can
// write to products/categories/site_settings/storage.
// This file does not "trust" the client — it's a thin wrapper.
// ============================================================
import { supabase } from './supabase.js';
import { BIOSASH_PRODUCTS } from '../data/biosash.js';
import { normalizeContentPatch } from './productContent.js';
import {
  MediaOperationError, persistUploadedMedia, removeMediaObject, settlePrimaryMedia, commitStagedMedia,
  IMAGE_UPLOAD_TYPES, IMAGE_UPLOAD_MAX_BYTES, validateImageMetadata, validateImageUpload,
} from './productMediaOperations.js';


// The pre-existing `products.stock` column (created before this admin
// system existed) is a boolean "in stock" flag, NOT a quantity — confirmed
// by Postgres rejecting a numeric value with
// `invalid input syntax for type boolean: "40"`. The rest of the app uses
// a numeric stock convention (0 = out, >0 = in stock, used for low-stock
// UI thresholds), so these two helpers are the single conversion boundary:
// DB boolean <-> app numeric. Nothing outside this file needs to know.
const IN_STOCK_QTY = 40; // stand-in quantity used app-side when stock=true

function stockToDbBoolean(appStock) {
  if (typeof appStock === 'boolean') return appStock;
  return Number(appStock) > 0;
}
function stockFromDbValue(dbStock) {
  if (typeof dbStock === 'boolean') return dbStock ? IN_STOCK_QTY : 0;
  return Number(dbStock) > 0 ? IN_STOCK_QTY : 0; // tolerate a numeric column too
}

// ---------------------------------------------------------------
// Mapping: DB row <-> the app's normalized product shape
// ---------------------------------------------------------------
export function dbRowToProduct(row) {
  return {
    dbId: row.id,
    id: row.biosash_id || row.id,
    slug: row.slug,
    name: row.name,
    brand: row.brand || row.brand_name || row.manufacturer || null,
    category: row.category,
    categories: [row.category],
    form: row.form || null,
    originalPrice: Number(row.original_price) || 0,
    discountPercent: Number(row.discount_percent) || 0,
    salePrice: row.sale_price != null ? Number(row.sale_price) : null,
    image: row.image_url,
    gallery: row.gallery_urls || [],
    permalink: row.source_url || null,
    rating: Number(row.rating) || 0,
    reviewCount: Number(row.review_count) || 0,
    stock: stockFromDbValue(row.stock),
    inStock: typeof row.stock === 'boolean' ? row.stock : Number(row.stock) > 0,
    description: row.description || '',
    isNew: !!row.is_new,
    isBestseller: !!row.is_bestseller,
    isFeatured: !!row.is_featured,
    sortOrder: Number(row.sort_order) || 0,
    isActive: row.is_active !== false,
    biosashId: row.biosash_id || null,
    // The optimistic-concurrency token. The editor captures this on load and
    // sends it back with the save; the write is refused if it no longer matches.
    updatedAt: row.updated_at || null,
    // Content columns added by migration 0025. Absent until it is applied,
    // and null until the ingest or an admin fills them — in both cases the
    // PDP section that reads them hides itself rather than showing a shell.
    benefits: row.benefits || null,
    ingredients: row.ingredients || null,
    howToUse: row.how_to_use || null,
    specifications: row.specifications || null,
    keyClaims: row.key_claims || null,
    netContent: row.net_content || null,
    contentSource: row.content_source || null,
    contentUpdatedAt: row.content_updated_at || null,
  };
}

/** The three price columns, the sale price derived as the storefront derives it. */
function priceColumns(originalPrice, discountPercent) {
  return {
    original_price: originalPrice,
    discount_percent: discountPercent,
    sale_price: originalPrice > 0 ? Math.round(originalPrice * (1 - discountPercent / 100)) : 0,
  };
}

function productToDbRow(p) {
  const discountPercent = Number(p.discountPercent) || 0;
  const originalPrice = Number(p.originalPrice) || 0;
  const row = {
    name: p.name,
    slug: p.slug,
    category: p.category,
    image_url: p.image || null,
    ...priceColumns(originalPrice, discountPercent),
    is_active: p.isActive !== false,
    form: p.form || null,
    stock: stockToDbBoolean(p.inStock !== undefined ? p.inStock : p.stock),
    source_url: p.permalink || null,
    is_new: !!p.isNew,
    is_bestseller: !!p.isBestseller,
    is_featured: !!p.isFeatured,
    rating: Number(p.rating) || 0,
    review_count: Number(p.reviewCount) || 0,
  };
  if (p.biosashId) row.biosash_id = p.biosashId;

  // sort_order is ABSENT-OR-PRESENT, like description below. It used to read
  // `Number(p.sortOrder) || 0`, and neither the product editor nor the Pricing
  // screen carries a sortOrder — so every save from either wrote 0, and the
  // product dropped out of its merchandised place in the shop. Only the
  // Products list's Move up/down sets the order now; a caller that carries the
  // key (the content importer passes the whole product) writes it unchanged.
  if (p.sortOrder !== undefined && p.sortOrder !== null) row.sort_order = Number(p.sortOrder) || 0;

  // description and gallery_urls are ABSENT-OR-PRESENT, never defaulted.
  //
  // They used to read `p.description || ''` and `p.gallery || []`. Because
  // adminUpdateProduct sends this whole object as an .update(), any caller
  // that did not carry those keys wrote an empty string and an empty array
  // over whatever the row held — destroying an ingested description and the
  // validated gallery (the URL set that stopped the PDP's thumbnail strip
  // rendering dead tiles) without ever intending to.
  //
  // Omitting the key leaves the column alone; PostgREST writes only what it is
  // given. The distinction is ABSENT (key missing -> don't touch) versus
  // DELIBERATELY EMPTIED (admin cleared the field -> write the empty value),
  // so '' and [] still go through when a caller actually supplies them.
  //
  // SCOPE: ProductForm always sends both keys, so on its own this does not
  // stop a form loaded before an import from saving its stale '' back over
  // fresh copy. That read-modify-write race is closed separately, by the
  // updated_at precondition in adminUpdateProduct — which covers the whole
  // row, these content columns included. What this clause closes is the
  // different, wider class of caller that simply omits a field.
  if (p.description !== undefined && p.description !== null) row.description = p.description;
  if (Array.isArray(p.gallery)) row.gallery_urls = p.gallery;

  // ---- content columns (migration 0025) ----
  //
  // Same absent-or-present rule, and it matters more here than anywhere else:
  // the Biosash ingest is FILL-ONLY and will never restore what an admin save
  // destroys. A form that does not carry `benefits` must leave the column
  // alone, not blank forty ingested rows.
  //
  // Shapes are normalised through the shared module rather than trusted from
  // the caller. React cannot render an object as a child, so a malformed
  // benefits row reaching the PDP is a white screen, and the admin editor is
  // not the only caller — the CSV importer writes through here too.
  const contentInput = {};
  const carry = (formKey, dbKey) => {
    if (p[formKey] !== undefined) contentInput[dbKey] = p[formKey];
  };
  carry('brand', 'brand');
  carry('netContent', 'net_content');
  carry('keyClaims', 'key_claims');
  carry('benefits', 'benefits');
  carry('ingredients', 'ingredients');
  carry('howToUse', 'how_to_use');
  carry('specifications', 'specifications');
  Object.assign(row, normalizeContentPatch(contentInput));

  // Provenance, so the coverage view can tell ingested content from authored
  // content. Only stamped when the caller actually touched a content field —
  // saving the Basics tab must not relabel ingested copy as hand-written.
  if (Object.keys(contentInput).length > 0) {
    row.content_source = p.contentSource || 'manual';
    row.content_updated_at = new Date().toISOString();
  }

  return row;
}

// ---------------------------------------------------------------
// PUBLIC reads (storefront bootstrap) — no auth required, RLS
// exposes only is_active rows to anonymous sessions.
// ---------------------------------------------------------------
export async function fetchPublicCatalog() {
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return (data || []).map(dbRowToProduct);
}

export async function fetchPublicCategories() {
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return (data || []).map(dbCategoryToApp);
}
function dbCategoryToApp(c) {
  return {
    slug: c.slug, name: c.name, tagline: c.tagline || '', blurb: c.blurb || '',
    tone: c.tone || 'forest', icon: 'leaf', image: c.image_url || null,
  };
}

/** Draft preview (?preview=draft): the storefront drafts. Admin-read only (RLS), so anyone else gets []. */
export async function fetchStorefrontDraftsForPreview() {
  const { data, error } = await supabase.from('storefront_drafts').select('store, content');
  if (error) throw error;
  return data || [];
}

export async function fetchPublicSettings() {
  const { data, error } = await supabase.from('site_settings').select('key, value');
  if (error) throw error;
  return dbSettingsToApp(data);
}
function dbSettingsToApp(rows) {
  const out = {};
  (rows || []).forEach((row) => { out[row.key] = row.value; });
  return out;
}
/** The rows of /api/storefront (src/lib/storefrontSnapshot.js) in the same shapes the fetchPublic* reads give. */
export function snapshotToPublicData(s) {
  return {
    catalog: s.products.map(dbRowToProduct),
    categories: s.categories.map(dbCategoryToApp),
    settings: dbSettingsToApp(s.settings),
    variants: s.variants.map(dbVariantToApp),
    media: s.media.map(dbMediaToApp),
    promotions: s.promotions,
  };
}

// ---- Storefront theme (admin) ----
// Read is admin-scoped here (admins can read every key via the admin for-all
// policy); the storefront reads the same key via the public-read allowlist.
export async function adminGetTheme() {
  const { data, error } = await supabase.from('site_settings').select('value').eq('key', 'storefront_theme').maybeSingle();
  if (error) return null;
  return data?.value || null;
}

// Writes ONLY through the validating, admin-gated RPC — never a raw table write.
export async function adminSetTheme(theme) {
  const { data, error } = await supabase.rpc('admin_set_storefront_theme', { p_theme: theme });
  if (error) return { ok: false, reason: error.message };
  return data;
}

// ---------------------------------------------------------------
// ADMIN: products
// ---------------------------------------------------------------
export async function adminListProducts() {
  // id breaks ties, so products sharing a position always list in the same
  // order and Move up/down acts on the neighbour the screen shows.
  const { data, error } = await supabase.from('products').select('*').order('sort_order', { ascending: true }).order('id', { ascending: true });
  if (error) throw error;
  return (data || []).map(dbRowToProduct);
}

/**
 * Thrown when a save is refused because the row moved under the editor.
 * Typed so the form can tell "somebody else changed this" apart from a
 * genuine failure and say so, instead of showing a database message.
 */
export class StaleWriteError extends Error {
  constructor(message) {
    super(message);
    this.name = 'StaleWriteError';
    this.isStaleWrite = true;
  }
}

export async function adminCreateProduct(product) {
  const row = productToDbRow(product);
  if (!row.slug) row.slug = slugify(product.name);
  // Stamped explicitly rather than left to a column default: every write path
  // has to move updated_at or the optimistic-concurrency check below has
  // nothing dependable to compare against.
  row.updated_at = new Date().toISOString();
  const { data, error } = await supabase.from('products').insert(row).select().single();
  if (error) throw error;
  return dbRowToProduct(data);
}

/**
 * Update a product, refusing the write if the row changed since it was read.
 *
 * `expectedUpdatedAt` is the updated_at the editor loaded. It becomes an
 * equality filter on the UPDATE, so the write applies to zero rows when
 * anything has touched the product since — and zero rows is what tells us to
 * reject rather than clobber.
 *
 * The race this closes is real and has already happened here: a form opened
 * while a product had no description, saved after an import filled one in,
 * wrote its stale empty string straight back over the new copy, and did the
 * same to is_active and the validated gallery in the same request.
 *
 * Omitting `expectedUpdatedAt` keeps the old last-write-wins behaviour, so an
 * existing caller cannot be broken by this; ProductForm passes it.
 */
export async function adminUpdateProduct(dbId, product, expectedUpdatedAt = null) {
  const row = productToDbRow(product);
  row.updated_at = new Date().toISOString();

  if (expectedUpdatedAt) return dbRowToProduct(await updateUnlessMoved('products', dbId, row, expectedUpdatedAt, { what: 'product' }));

  const { data, error } = await supabase.from('products').update(row).eq('id', dbId).select();
  if (error) throw error;
  if (!data || data.length === 0) throw new Error('Product update affected no rows.');
  return dbRowToProduct(data[0]);
}

/**
 * Change ONLY a product's price — MRP, discount and the sale price derived
 * from them — refusing the write if the product moved since it was read.
 *
 * The Pricing screen used to save through adminUpdateProduct with the whole
 * row it loaded when the page opened, and no updated_at. A price change
 * therefore wrote back that stale name, description, image, gallery, stock
 * flag and active state: a product delisted in another tab came back on sale
 * the moment its price was saved here. This writes the three price columns
 * and nothing else.
 */
export async function adminUpdateProductPrice(dbId, { originalPrice, discountPercent }, expectedUpdatedAt) {
  if (!expectedUpdatedAt) throw new StaleWriteError('Reload the page before saving: it did not record which version of this product it showed.');
  const original = Number(originalPrice) || 0;
  // The editor refuses a zero price for the same reason: it renders "Price
  // coming soon" and checkout refuses the line, so the product cannot sell.
  if (!(original > 0)) throw new Error('Enter an original price of at least ₹1 — a product with no price cannot be purchased.');
  const row = { ...priceColumns(original, Number(discountPercent) || 0), updated_at: new Date().toISOString() };
  return dbRowToProduct(await updateUnlessMoved('products', dbId, row, expectedUpdatedAt, { what: 'product' }));
}

/**
 * Apply `row` to one row only if it still carries the updated_at the editor
 * loaded. That precondition is an equality filter on the UPDATE, so a row
 * that moved since matches nothing — and nothing applied is the signal to
 * refuse rather than clobber.
 *
 * `.select()` without `.single()`: zero rows is the expected outcome of a lost
 * race, and `.single()` would surface it as a generic PGRST116 error
 * indistinguishable from a genuine failure. The follow-up read tells the two
 * refusals apart: a row that still exists moved on, a row that is gone was
 * deleted.
 */
async function updateUnlessMoved(table, id, row, expectedUpdatedAt, { what, movedHint = '' }) {
  const { data, error } = await supabase.from(table).update(row).eq('id', id).eq('updated_at', expectedUpdatedAt).select();
  if (error) throw error;
  if (data && data.length) return data[0];
  const { data: current } = await supabase.from(table).select('id').eq('id', id).maybeSingle();
  if (current) {
    throw new StaleWriteError(
      `This ${what} was modified elsewhere after you opened it.${movedHint ? ` ${movedHint}` : ''} `
      + 'Reload the page to see the current values, then reapply your changes.',
    );
  }
  throw new StaleWriteError(`This ${what} no longer exists. It may have been deleted while you were editing.`);
}

export async function adminSetProductActive(dbId, isActive) {
  const { error } = await supabase.from('products').update({ is_active: isActive, updated_at: new Date().toISOString() }).eq('id', dbId);
  if (error) throw error;
}

export async function adminDeleteProduct(dbId) {
  const { error } = await supabase.from('products').delete().eq('id', dbId);
  if (error) throw error;
}

/**
 * Save a new product order. `productsInOrder` is the whole list as it should
 * now stand, each product carrying the sortOrder it was loaded with. A
 * product's position is its index, and only products whose stored position
 * differs are written, so moving one past its neighbour writes those two
 * rather than every product. (A list whose stored positions tie — every
 * product the editor used to save was given 0 — is numbered once, by the
 * first move.)
 *
 * Every write is checked: one that errors, or matches no row (the product was
 * deleted, or the session no longer has admin rights), makes this throw,
 * so a failed move is never shown as saved. Returns the number written.
 */
export async function adminReorderProducts(productsInOrder) {
  // updated_at moves here too. A write that does not stamp it is a write
  // the staleness check cannot see, which would let a form saved after a
  // reorder silently win.
  const now = new Date().toISOString();
  return writePositions(productsInOrder.map((p, i) => ({ id: p.dbId, from: p.sortOrder, to: i })), 'product',
    (m) => supabase.from('products').update({ sort_order: m.to, updated_at: now }).eq('id', m.id).select('id'));
}

/** Write each changed position; throw, after all have been tried, if any did not save. */
async function writePositions(positions, what, write) {
  const moves = positions.filter((m) => Number(m.from) !== m.to);
  const results = await Promise.allSettled(moves.map(async (m) => {
    const { data, error } = await write(m);
    if (error) throw error;
    if (!data || !data.length) throw new Error(`the ${what} was not found, or this session can no longer edit it`);
  }));
  const failed = results.filter((r) => r.status === 'rejected');
  if (failed.length) {
    const reason = failed[0].reason?.message || String(failed[0].reason);
    throw new Error(`The new order was not saved: ${failed.length} of ${moves.length} ${what} position${moves.length === 1 ? '' : 's'} could not be written (${reason}).`);
  }
  return moves.length;
}

function slugify(s) {
  return String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

/**
 * One-time import of the 149 real Biosash products from the bundled
 * biosash.js into Supabase. Runs as the logged-in admin, so it is subject to
 * the same RLS as any other admin write.
 *
 * It only ADDS products. A row whose biosash_id is already in the table is
 * skipped outright (ON CONFLICT DO NOTHING), so running it again, or on a
 * catalogue that is not empty, changes no live product: not its name, slug,
 * category, image, stock flag or form, which it used to overwrite from the
 * bundle's old snapshot. Returns { added, total }.
 *
 * `is_active` and `description` are deliberately NOT in the payload — see the
 * comment on the row below.
 */
export async function adminImportBiosashCatalog(onProgress) {
  const rows = BIOSASH_PRODUCTS.map((p) => {
    // is_active and description are ABSENT, never defaulted — the same rule
    // productToDbRow applies, and for the same reason: PostgREST's
    // ON CONFLICT DO UPDATE only assigns the columns it is given, so a key
    // that is missing leaves the live value alone.
    //
    // Both used to be written on every row, which made this button — sitting
    // on the admin Dashboard, the first page an admin lands on — a one-click
    // way to undo two decisions the bundled data knows nothing about:
    //
    //   is_active: true   reactivated all 30 products delisted for making
    //                     disease and treatment claims, putting them back on
    //                     sale. That set is a compliance decision; a catalogue
    //                     refresh has no business overruling it.
    //   original_price    reset a hand-adjusted price back to the bundle's
    //   discount_percent  stale snapshot, and took the discount and sale
    //   sale_price        price with it. Neither of those is even bundle
    //                     data: the discount came from
    //                     DISCOUNT_TIERS[id % 4], a deterministic tier
    //                     table, and the sale price was derived from it.
    //                     Commercial terms belong in the admin, not in an
    //                     id modulo four.
    //   sort_order        reset merchandising order to the bundle's array
    //                     index, which is not catalogue data either.
    //   is_new            cleared every merchandising flag, because all
    //   is_bestseller     three were hardcoded false here. The bundle has no
    //   is_featured       opinion about them at all — it carries no such
    //                     field — so writing false was inventing an answer
    //                     rather than restoring one.
    //   description: ''   blanked all 148 ingested descriptions. The Biosash
    //                     ingest is fill-only and will never rewrite a row it
    //                     has already populated, so that copy does not come
    //                     back on its own.
    //
    // An EXISTING row — which is all 148 of them — is now skipped outright,
    // so this button can no longer undo any of those decisions, nor rewrite
    // the columns it does send.
    //
    // For a genuinely new product the columns fall back to their defaults,
    // and that is worth being clear about rather than glossing: is_active is
    // NOT NULL DEFAULT true so the row inserts active exactly as before, and
    // description is nullable so it inserts empty and waits for the ingest.
    // is_new, is_bestseller and is_featured are NOT NULL DEFAULT false, so an
    // inserted row gets exactly what the hardcoded false used to give it —
    // omitting them costs nothing in either direction.
    //
    // The price columns are the one place where that is not true:
    // original_price and sale_price insert NULL, discount_percent 0,
    // sort_order 0, so a newly bundled product arrives UNPRICED and has to be
    // priced in the admin before it can sell. That is the intended trade — a
    // human setting a price beats a tier table keyed on an id, and it fails
    // visibly rather than shipping a wrong one.
    return {
      biosash_id: p.id,
      name: p.name,
      slug: p.slug,
      category: p.category,
      image_url: p.image,
      // ABSENT when the bundle has nothing to say, for the same reason
      // is_active and description are absent above: PostgREST assigns only
      // the columns it is given, so an omitted key leaves the live value
      // alone. The bundled galleries are empty now — every image they held
      // pointed at biosash.com and 389 of those were dead — and the live
      // galleries have been migrated onto our own storage. Sending [] here
      // would wipe all 608 of them on one click of the Dashboard button.
      ...(p.gallery && p.gallery.length ? { gallery_urls: p.gallery } : {}),
      form: p.form || null,
      stock: !!p.inStock, // boolean "in stock" flag — the DB column is boolean, not a quantity
      source_url: p.permalink || null,
      rating: p.rating || 0,
      review_count: p.reviewCount || 0,
    };
  });

  const chunkSize = 25;
  let done = 0;
  let added = 0;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    // ignoreDuplicates: a product already in the table is left exactly as it
    // is, and only the rows actually inserted come back.
    const { data, error } = await supabase.from('products')
      .upsert(chunk, { onConflict: 'biosash_id', ignoreDuplicates: true })
      .select('biosash_id');
    if (error) throw error;
    added += (data || []).length;
    done += chunk.length;
    if (onProgress) onProgress(done, rows.length);
  }
  return { added, total: rows.length };
}

// ---------------------------------------------------------------
// ADMIN: orders
// Payment/order creation stays server-side. The only admin write is the
// narrow 0022 RPC, which validates admin membership in Postgres and can
// update fulfillment columns only.
// ---------------------------------------------------------------
export async function adminListOrders(limit = 100) {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

// Order item photographs (owner, 2026-12-04: "orders ki pic nhi dikhti, pta ni chlta konsa order hai").
// An order's items carry a name, SKU and product id but no picture, so the Orders page looks the
// products up — read-only, by id: wellness rows (numeric ids) in `products`, fashion and
// home-living rows (uuids) in `catalogue_products`. Nothing about the order changes. A product
// since deleted simply has no photograph. Returns { [product_id]: { image, href } }.
export function orderItemKey(item) {
  return item && item.product_id != null ? String(item.product_id) : '';
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function adminOrderItemPictures(orders) {
  const ids = new Set();
  for (const o of orders || []) for (const it of (Array.isArray(o?.items) ? o.items : [])) { const k = orderItemKey(it); if (k) ids.add(k); }
  const uuids = [...ids].filter((k) => UUID.test(k));
  const nums = [...ids].filter((k) => /^\d+$/.test(k)).map(Number);
  const out = {};
  const [w, c] = await Promise.all([
    nums.length ? supabase.from('products').select('id, slug, image_url').in('id', nums) : { data: [] },
    uuids.length ? supabase.from('catalogue_products').select('id, slug, store, images').in('id', uuids) : { data: [] },
  ]);
  for (const r of w.data || []) out[String(r.id)] = { image: r.image_url || '', href: r.slug ? `/product/${r.slug}` : '' };
  for (const r of c.data || []) {
    const href = !r.slug ? '' : r.store === 'fashion' ? `/fashion/p/${r.slug}` : r.store === 'homeliving' ? `/homeliving/p/${r.slug}` : '';
    out[String(r.id)] = { image: (Array.isArray(r.images) && r.images[0]) || '', href };
  }
  return out;
}

/** A small copy of a product photograph for a thumbnail, where the image host can make one. */
export function orderThumb(url, width = 160) {
  const u = String(url || '');
  if (/^https:\/\/cdn\.shopify\.com\//.test(u)) return /[?&]width=\d+/.test(u) ? u.replace(/([?&])width=\d+/, `$1width=${width}`) : `${u}${u.includes('?') ? '&' : '?'}width=${width}`;
  if (/^https:\/\/image\.atomy\.com\//.test(u)) return u.replace(/\?.*$/, '') + `?w=${width}&h=${width}`;
  return u;
}

export async function adminUpdateOrderFulfillment(orderId, input, actions = {}) {
  if (!orderId) throw new Error('Order ID is required.');
  const { data, error } = await supabase.rpc('admin_update_order_fulfillment', {
    p_order_id: orderId,
    p_fulfillment_status: input?.fulfillmentStatus ?? null,
    p_carrier_name: input?.carrierName ?? null,
    p_tracking_number: input?.trackingNumber ?? null,
    p_tracking_url: input?.trackingUrl ?? null,
    p_mark_shipped: actions.markShipped === true,
    p_mark_delivered: actions.markDelivered === true,
  });
  if (error) throw error;
  return data;
}

/**
 * Record that a cash-on-delivery order's cash has been collected: it becomes
 * paid and is issued its invoice number. Goes through the admin-checked
 * /api/admin/mark-cod-collected route with the admin's own session; no secret
 * is held here. Resolves with the order's new payment fields.
 */
export async function adminMarkCodCollected(orderNumber, { fetchImpl = globalThis.fetch } = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error('Your admin session has ended. Sign in again, then try.');
  let response;
  try {
    response = await fetchImpl('/api/admin/mark-cod-collected', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ orderNumber }),
    });
  } catch {
    throw new Error('Could not reach the server. Nothing was recorded; try again.');
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.ok) throw new Error(body.error || `Recording the payment failed (HTTP ${response.status}).`);
  return body.order;
}

/**
 * The admin actions recorded against one order (migration 0040), oldest first
 * — today, who marked a COD order's cash collected. Admin-read only (RLS).
 * [] before 0040 is applied, so the Orders page simply shows nothing extra.
 */
export async function adminListOrderEvents(orderId) {
  const { data, error } = await supabase
    .from('order_admin_events')
    .select('action, admin_email, created_at')
    .eq('order_id', orderId)
    .order('created_at', { ascending: true });
  if (error) {
    if (['42P01', 'PGRST205', 'PGRST106'].includes(error.code)) return [];
    throw error;
  }
  return data || [];
}

// ---------------------------------------------------------------
// ADMIN: categories
// ---------------------------------------------------------------
export async function adminListCategories() {
  const { data, error } = await supabase.from('categories').select('*').order('sort_order', { ascending: true });
  if (error) throw error;
  return data || [];
}

/**
 * Save a category from the admin form.
 *
 * One that exists (it has an id) is updated by that id, and its slug is left
 * as it is: products name their category by slug and the category page's
 * address is built from it, so a changed slug would leave both pointing at
 * nothing. (Saving by slug, as this used to, turned a slug edit into a second
 * category beside the first.)
 *
 * A new one is inserted, and refused when its slug — typed, or made from the
 * name — is already taken. (An upsert on slug overwrote that category instead,
 * blanking its tagline and image.)
 */
export async function adminSaveCategory(category) {
  const row = {
    name: category.name,
    tagline: category.tagline || '',
    blurb: category.blurb || '',
    image_url: category.image_url || null,
    tone: category.tone || 'forest',
    sort_order: Number(category.sort_order) || 0,
    is_active: category.is_active !== false,
  };
  if (category.id) {
    const { data, error } = await supabase.from('categories')
      .update({ ...row, updated_at: new Date().toISOString() }).eq('id', category.id).select();
    if (error) throw error;
    if (!data || !data.length) throw new Error('This category was not saved: it no longer exists, or this session can no longer edit it. Reload the page.');
    return data[0];
  }
  const slug = category.slug || slugify(category.name);
  const { data, error } = await supabase.from('categories').insert({ ...row, slug }).select().single();
  if (error?.code === '23505') {
    throw new Error(`A category with the slug "${slug}" already exists. Edit that category instead, or give this one a different slug.`);
  }
  if (error) throw error;
  return data;
}

export async function adminDeleteCategory(id) {
  const { error } = await supabase.from('categories').delete().eq('id', id);
  if (error) throw error;
}

const DEFAULT_CATEGORY_SEED = [
  { slug: 'wellness', name: 'Wellness', tagline: 'Everyday Himalayan wellness', tone: 'forest', blurb: 'Sea-buckthorn health essentials for daily balance and vitality.', sort_order: 0 },
  { slug: 'juices-drinks', name: 'Juices & Drinks', tagline: 'Cold-pressed nutrition', tone: 'lime', blurb: 'Nutritional juices and drinks powered by Himalayan sea buckthorn.', sort_order: 1 },
  { slug: 'supplements', name: 'Supplements', tagline: 'Herbal & Ayurvedic support', tone: 'clay', blurb: 'Ayurvedic and herbal supplements for targeted daily support.', sort_order: 2 },
  { slug: 'skin-care', name: 'Skin Care', tagline: 'Radiance, naturally', tone: 'rose', blurb: 'Serums, creams and cleansers rich in sea-buckthorn oil.', sort_order: 3 },
  { slug: 'hair-care', name: 'Hair Care', tagline: 'Roots to ends', tone: 'plum', blurb: 'Shampoos, oils and treatments for stronger, healthier hair.', sort_order: 4 },
  { slug: 'bath-body', name: 'Bath & Body', tagline: 'Soaps & body rituals', tone: 'teal', blurb: 'Handmade soaps, body oils and washes for nourished skin.', sort_order: 5 },
  { slug: 'mens-care', name: "Men's Care", tagline: 'Grooming essentials', tone: 'moss', blurb: 'Beard, shave and grooming essentials made for men.', sort_order: 6 },
  { slug: 'personal-care', name: 'Personal Care', tagline: 'Hygiene & daily care', tone: 'sky', blurb: 'Everyday hygiene and personal-care essentials.', sort_order: 7 },
];
export async function adminSeedDefaultCategories() {
  const { error } = await supabase.from('categories').upsert(DEFAULT_CATEGORY_SEED, { onConflict: 'slug', ignoreDuplicates: true });
  if (error) throw error;
}

// ---------------------------------------------------------------
// ADMIN: site settings (branding / announcement / homepage / contact)
// ---------------------------------------------------------------
export async function adminGetSetting(key) {
  const { data, error } = await supabase.from('site_settings').select('value').eq('key', key).maybeSingle();
  if (error) throw error;
  return data ? data.value : null;
}

export async function adminSetSetting(key, value) {
  const { error } = await supabase.from('site_settings').upsert(
    { key, value, updated_at: new Date().toISOString() },
    { onConflict: 'key' }
  );
  if (error) throw error;
}

// ---------------------------------------------------------------
// ADMIN: file upload (Supabase Storage). RLS on storage.objects
// enforces admin-only writes for both buckets — see the migrations.
// ---------------------------------------------------------------
async function uploadToBucket(bucket, file, folder, opts = {}) {
  if (!/^[a-z0-9][a-z0-9/_-]{0,63}$/i.test(folder) || folder.includes('..') || folder.includes('//')) {
    throw new Error('Invalid upload destination.');
  }
  if (!opts.extension || !/^[a-z0-9]{2,5}$/.test(opts.extension)) throw new Error('A validated file type is required.');
  const path = `${folder}/${cryptoRandomId()}.${opts.extension}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: opts.cacheControl || '3600',
    upsert: false,
    contentType: opts.contentType,
  });
  if (error) throw error;
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadImage(file, folder = 'products') {
  const validated = await validateImageUpload(file);
  return uploadToBucket('product-images', file, folder, { extension: validated.extension, contentType: validated.mime });
}

function cryptoRandomId() {
  const secure = globalThis.window?.crypto || globalThis.crypto;
  if (secure?.randomUUID) return secure.randomUUID();
  if (secure?.getRandomValues) {
    const bytes = new Uint8Array(16); secure.getRandomValues(bytes);
    return [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');
  }
  throw new Error('Secure random storage naming is unavailable.');
}

/**
 * Public read of active product variants (pack sizes) for the storefront.
 *
 * Returns [] when the table does not exist yet (migration 0006 pending), so
 * the catalogue keeps rendering with base prices instead of failing.
 */
export async function fetchPublicVariants() {
  const { data, error } = await supabase
    .from('product_variants')
    .select('id,product_id,label,size,unit,sku,mrp,sale_price,stock,image_url,sort_order')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });
  if (error) {
    // 42P01 / PGRST205 = relation not found -> treat as "no variants yet".
    if (error.code === '42P01' || error.code === 'PGRST205') return [];
    throw error;
  }
  return (data || []).map(dbVariantToApp);
}
function dbVariantToApp(v) {
  return {
    id: String(v.id),
    productId: v.product_id,
    label: v.label,
    size: v.size != null ? Number(v.size) : null,
    unit: v.unit || null,
    sku: v.sku || null,
    mrp: v.mrp != null ? Number(v.mrp) : null,
    price: v.sale_price != null ? Number(v.sale_price) : (v.mrp != null ? Number(v.mrp) : null),
    stock: v.stock != null ? Number(v.stock) : null,
    image: v.image_url || null,
    sortOrder: v.sort_order ?? 0,
  };
}

// ---------------------------------------------------------------
// ADMIN: product variants (pack sizes)
//
// These sit ALONGSIDE the base product pricing, never replacing it. A product
// with no variant rows keeps selling at products.sale_price exactly as before;
// variants only add optional per-size pricing on top.
//
// Writes are guarded by the "product_variants admin write" RLS policy, so a
// non-admin session is refused by the database regardless of the UI.
// ---------------------------------------------------------------

/** Every variant of one product, including inactive ones (admin view). */
export async function adminListVariants(productId) {
  const { data, error } = await supabase
    .from('product_variants')
    .select('*')
    .eq('product_id', productId)
    .order('sort_order', { ascending: true });
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') {
      throw new Error('The product_variants table does not exist yet. Run supabase/migrations/0006_variants_billing_invoices.sql first.');
    }
    throw error;
  }
  return data || [];
}

/**
 * Map the form's values onto real columns.
 *
 * Blank optional fields become NULL rather than 0 or '' — a variant with no
 * SKU must not claim the empty-string SKU, and a variant with no explicit GST
 * rate must fall through to the configured default rather than assert 0%.
 */
function variantRow(v, productId) {
  const num = (x) => (x === '' || x == null ? null : Number(x));
  const txt = (x) => {
    const t = String(x ?? '').trim();
    return t === '' ? null : t;
  };
  return {
    product_id: productId,
    label: txt(v.label),
    size: num(v.size),
    unit: txt(v.unit),
    sku: txt(v.sku),
    mrp: num(v.mrp),
    sale_price: num(v.sale_price),
    gst_rate: num(v.gst_rate),
    stock: num(v.stock),
    volume_ml: v.unit === 'ml' ? num(v.size) : null,
    weight_grams: v.unit === 'g' ? num(v.size) : null,
    is_active: v.is_active !== false,
    sort_order: num(v.sort_order) ?? 0,
  };
}

export async function adminCreateVariant(productId, v) {
  const { data, error } = await supabase
    .from('product_variants')
    .insert(variantRow(v, productId))
    .select()
    .single();
  if (error) throw error;
  return data;
}

/**
 * Save a pack size, refusing the write if the row moved since the editor
 * opened it.
 *
 * Its stock is a real count: since 0039 every paid order and every COD order
 * takes units from it. The form carries the stock it loaded, so saving a form
 * opened before an order — even only to fix the price — wrote that old count
 * back and put the sold unit on sale again. Orders move updated_at, so the
 * precondition below refuses exactly that save.
 */
export async function adminUpdateVariant(id, productId, v, expectedUpdatedAt) {
  if (!expectedUpdatedAt) throw new StaleWriteError('Reload this pack size before saving: the editor did not record which version it opened.');
  const row = { ...variantRow(v, productId), updated_at: new Date().toISOString() };
  return updateUnlessMoved('product_variants', id, row, expectedUpdatedAt, {
    what: 'pack size',
    movedHint: 'An order may have taken stock from it, or another tab saved it.',
  });
}

/** Activate / deactivate without losing the row or its price history. */
export async function adminSetVariantActive(id, isActive) {
  // updated_at moves with every write, so an editor still holding the
  // previous version is refused rather than saving over this change.
  const { error } = await supabase
    .from('product_variants')
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function adminDeleteVariant(id) {
  const { error } = await supabase.from('product_variants').delete().eq('id', id);
  if (error) throw error;
}

// ---------------------------------------------------------------
// PRODUCT MEDIA (multi-image gallery) — migration 0016.
//
// Reads are public (RLS: select using true). Writes are admin-only and also
// enforced server-side by RLS (is_sora_admin) + the single-primary trigger.
// The storefront never writes here; only the admin editor and the server
// importer do. Storage paths are always generated (cryptoRandomId), never
// taken from client input, so no arbitrary path can be written.
// ---------------------------------------------------------------
export const MEDIA_ALLOWED_TYPES = Object.keys(IMAGE_UPLOAD_TYPES);
export const MEDIA_MAX_BYTES = IMAGE_UPLOAD_MAX_BYTES; // 8MB per product image

export function validateMediaFile(file) {
  validateImageMetadata(file, { allowedTypes: MEDIA_ALLOWED_TYPES, maxBytes: MEDIA_MAX_BYTES });
  return true;
}

function dbMediaToApp(row) {
  return {
    id: row.id,
    productId: row.product_id,
    storagePath: row.storage_path || null,
    url: row.public_url,
    alt: row.alt_text || '',
    sortOrder: Number(row.sort_order) || 0,
    isPrimary: !!row.is_primary,
  };
}

// Upload one image into the product-images bucket and return BOTH the generated
// storage path (kept on the media row so the object can be deleted later) and
// its public URL. The path is server-side-random — never client-controlled.
export async function uploadProductMediaFile(given) {
  // A heavy photo is made light first; the converter loads only then, so shoppers never download it.
  const file = given?.size > 200000 ? await import('./storeCatalogueImage.js').then((m) => m.lighterPhoto(given), () => given) : given;
  const validated = await validateImageUpload(file, { allowedTypes: MEDIA_ALLOWED_TYPES, maxBytes: MEDIA_MAX_BYTES });
  const path = `products/${cryptoRandomId()}.${validated.extension}`;
  try {
    const { error } = await supabase.storage.from('product-images').upload(path, file, {
      cacheControl: '3600', upsert: false, contentType: validated.mime,
    });
    if (error) throw error;
  } catch (error) {
    // Upload can have committed even if its response was lost.
    await removeMediaObject(path, removeProductMediaObject);
    throw error;
  }
  const { data } = supabase.storage.from('product-images').getPublicUrl(path);
  return { storagePath: path, publicUrl: data.publicUrl };
}

// Public: every product's media (storefront bootstrap), primary-first.
export async function fetchPublicProductMedia() {
  const { data, error } = await supabase
    .from('product_media')
    .select('id,product_id,public_url,alt_text,sort_order,is_primary')
    .order('product_id', { ascending: true })
    .order('is_primary', { ascending: false })
    .order('sort_order', { ascending: true });
  if (error) return [];
  return (data || []).map(dbMediaToApp);
}

// Admin: media for one product (uses the public-read policy; ordered for editing).
export async function adminListProductMedia(productId) {
  const { data, error } = await supabase
    .from('product_media')
    .select('*')
    .eq('product_id', productId)
    .order('is_primary', { ascending: false })
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return (data || []).map(dbMediaToApp);
}

export async function adminAddProductMedia({ productId, storagePath = null, publicUrl, altText = '', sortOrder = 0, isPrimary = false }) {
  if (!productId) throw new Error('A product id is required to attach media.');
  if (!publicUrl) throw new Error('An image URL is required.');
  const row = {
    product_id: productId,
    storage_path: storagePath,
    public_url: publicUrl,
    alt_text: altText || '',
    sort_order: sortOrder,
    is_primary: isPrimary,
  };
  const { data, error } = await supabase.from('product_media').insert(row).select().single();
  if (error) throw error;
  return dbMediaToApp(data);
}

// Every mutation is scoped by BOTH id AND product_id, so an id belonging to a
// different product can never be reordered/updated/deleted/replaced by mistake
// (a mismatched pair matches zero rows). Defence-in-depth on top of admin RLS.
export async function adminUpdateProductMedia(productId, id, patch) {
  const row = {};
  if (patch.altText !== undefined) row.alt_text = patch.altText;
  if (patch.sortOrder !== undefined) row.sort_order = patch.sortOrder;
  const { data, error } = await supabase.from('product_media').update(row)
    .eq('id', id).eq('product_id', productId).select().single();
  if (error) throw error;
  return dbMediaToApp(data);
}

// Low-level selection used only by the checked synchronization operation.
// The DB trigger atomically demotes the other rows for this product.
async function selectPrimaryMediaRow(productId, id) {
  const { data, error } = await supabase.from('product_media').update({ is_primary: true })
    .eq('id', id).eq('product_id', productId).select().single();
  if (error) throw error;
  if (!data?.is_primary) throw new Error('Primary selection was not confirmed.');
  return dbMediaToApp(data);
}

async function removeProductMediaObject(path) {
  const bucket = supabase.storage.from('product-images');
  const { data, error } = await bucket.remove([path]);
  if (error) throw error;
  if (Array.isArray(data) && data.some((object) => object.name === path)) return;
  const { error: infoError } = await bucket.info(path);
  if (Number(infoError?.status) === 404 || (Number(infoError?.status) === 400 && infoError?.code === 'NoSuchKey')) return;
  throw new Error('Storage deletion was not confirmed.');
}

async function findProductMediaByPath(productId, path) {
  const { data, error } = await supabase.from('product_media').select('*')
    .eq('product_id', productId).eq('storage_path', path).maybeSingle();
  if (error) throw error;
  return data ? dbMediaToApp(data) : null;
}

function productMediaOperations(productId) {
  return {
    list: () => adminListProductMedia(productId),
    select: (id) => selectPrimaryMediaRow(productId, id),
    sync: (url) => adminSyncPrimaryToProduct(productId, url),
    upload: uploadProductMediaFile,
    add: (row) => adminAddProductMedia({ ...row, productId }),
    find: (path) => findProductMediaByPath(productId, path),
    remove: removeProductMediaObject,
  };
}

export async function adminEnsurePrimaryMedia(productId, preferredId = null) {
  const state = await settlePrimaryMedia(productMediaOperations(productId), preferredId);
  if (!state.ok) throw new MediaOperationError(state.primaryError ? 'primary' : 'sync',
    [state.primaryError, state.syncError].filter(Boolean).join(' '), state);
  return state;
}

export async function adminSetPrimaryMedia(productId, id) {
  return (await adminEnsurePrimaryMedia(productId, id)).primary;
}

// Used by both new-product staging and live multi-upload. Per-file failures
// are retained; primary/sync failures are reported separately, never swallowed.
export async function adminCommitStagedProductMedia(productId, items) {
  return commitStagedMedia(items, productMediaOperations(productId));
}

export async function adminReorderProductMedia(productId, idsInOrder) {
  const results = await Promise.all(idsInOrder.map((id, i) =>
    supabase.from('product_media').update({ sort_order: i }).eq('id', id).eq('product_id', productId)
  ));
  const failed = results.find((result) => result.error);
  if (failed) throw failed.error;
}

// Delete a media row and, if we host the object, remove it from storage too.
// Existing products' seeded primary rows have storage_path=null (bundled /img
// or a pre-existing URL) so nothing is ever deleted from storage for those.
export async function adminDeleteProductMedia(productId, id) {
  const { data: existing, error: readError } = await supabase.from('product_media')
    .select('storage_path').eq('id', id).eq('product_id', productId).maybeSingle();
  if (readError) throw readError;
  if (!existing) return false; // id does not belong to this product — no-op
  const { error } = await supabase.from('product_media').delete().eq('id', id).eq('product_id', productId);
  if (error) throw error;
  const path = existing?.storage_path;
  // Still synchronize the auto-promoted primary if object cleanup fails.
  let cleanupError;
  if (path) { try { await removeMediaObject(path, removeProductMediaObject); } catch (e) { cleanupError = e; } }
  try { await adminEnsurePrimaryMedia(productId); }
  catch (error) {
    if (cleanupError) { error.cleanupPending = cleanupError.cleanupPending; error.message += ' ' + cleanupError.message; }
    throw error;
  }
  if (cleanupError) throw cleanupError;
  return true;
}

// Replace the image on an existing row: upload the new file, point the row at
// it, then remove the old hosted object and synchronize the actual primary.
export async function adminReplaceProductMedia(productId, id, file) {
  const { data: existing, error: readError } = await supabase.from('product_media')
    .select('storage_path').eq('id', id).eq('product_id', productId).maybeSingle();
  if (readError) throw readError;
  if (!existing) throw new Error('That image no longer belongs to this product.');
  const { storagePath, publicUrl } = await uploadProductMediaFile(file);
  const row = await persistUploadedMedia({ storagePath }, async () => {
    const { data, error } = await supabase.from('product_media')
      .update({ storage_path: storagePath, public_url: publicUrl })
      .eq('id', id).eq('product_id', productId).select().single();
    if (error) throw error;
    return dbMediaToApp(data);
  }, (path) => findProductMediaByPath(productId, path), removeProductMediaObject);
  const old = existing?.storage_path;
  let cleanupError;
  if (old && old !== storagePath) { try { await removeMediaObject(old, removeProductMediaObject); } catch (e) { cleanupError = e; } }
  try { await adminEnsurePrimaryMedia(productId); }
  catch (error) {
    if (cleanupError) { error.cleanupPending = cleanupError.cleanupPending; error.message += ' ' + cleanupError.message; }
    throw error;
  }
  if (cleanupError) throw cleanupError;
  return row;
}

// Keep products.image_url in sync with the current primary so the grid,
// search, cart, wishlist and passport (which read product.image) stay correct.
export async function adminSyncPrimaryToProduct(dbId, primaryUrl) {
  if (!dbId) throw new Error('A product id is required to synchronize media.');
  const url = primaryUrl || null;
  const { data, error } = await supabase.from('products')
    .update({ image_url: url, updated_at: new Date().toISOString() }).eq('id', dbId).select('id,image_url').single();
  if (error) throw new Error('Product image synchronization failed: ' + error.message);
  if (!data || data.image_url !== url) throw new Error('Product image synchronization was not confirmed.');
}

// ---- Media importer (server endpoint /api/admin/import-media, admin only) ----
// The admin's Supabase access token proves admin identity to the server, which
// does the SSRF-safe fetch + copy into our storage. Discover never copies;
// import copies only the explicitly selected URLs.
async function adminAuthHeader() {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function adminDiscoverMedia(url) {
  const headers = { 'Content-Type': 'application/json', ...(await adminAuthHeader()) };
  const res = await fetch('/api/admin/import-media', { method: 'POST', headers, body: JSON.stringify({ action: 'discover', url }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) throw new Error(data.error || `Discover failed (${res.status}).`);
  return data; // { source, images: [{url, host}] }
}

export async function adminImportMedia(productId, urls) {
  const headers = { 'Content-Type': 'application/json', ...(await adminAuthHeader()) };
  const res = await fetch('/api/admin/import-media', { method: 'POST', headers, body: JSON.stringify({ action: 'import', productId, urls }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    const error = new Error(data.error || `Import failed (${res.status}).`);
    error.details = data; // retain partial results; never blindly re-import them
    throw error;
  }
  return data; // { imported: [...], skipped: [...] }
}

// ---------------------------------------------------------------
// PROMOTIONS  (migration 0017) — marketing posters / offer cards.
//
// DISPLAY LAYER ONLY. A promotion's coupon_code is a string the storefront
// shows and lets the customer copy; it is never resolved against
// public.coupons here and no promotion changes any price, cart total or
// order. Writes are additionally gated by the "promotions admin all" RLS
// policy, so a non-admin session is refused by the database.
// ---------------------------------------------------------------
const PROMO_PLACEMENTS = ['home', 'pdp', 'cart'];
const PROMO_TYPES = ['poster', 'offer'];
const PROMO_THEMES = ['forest', 'cream', 'orange', 'dark', 'minimal'];
const PROMO_MISSING = 'The promotions table does not exist yet. Run supabase/migrations/0017_promotions.sql in the Supabase SQL editor first.';

function isMissingPromotions(error) {
  return error && (error.code === '42P01' || error.code === 'PGRST205' || error.code === 'PGRST106');
}

/**
 * Public read for the storefront bootstrap. Active promotions only; the
 * date-window filter is enforced by RLS and re-checked client-side.
 *
 * Returns NULL when the table has not been migrated yet ("not provisioned",
 * an unknown state) and [] when the table exists but holds no live rows
 * ("the store genuinely has no promotions"). main.jsx applies an array and
 * skips null, so an empty table correctly clears the list while a missing
 * table leaves the starting list alone — which is [] on any deployed host,
 * so nothing is shown either way before the migration runs.
 */
export async function fetchPublicPromotions() {
  const { data, error } = await supabase
    .from('promotions')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });
  if (error) {
    if (isMissingPromotions(error)) return null;
    throw error;
  }
  return data || [];
}

/** Every promotion, including drafts / scheduled / expired (admin view). */
export async function adminListPromotions() {
  const { data, error } = await supabase
    .from('promotions')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) {
    if (isMissingPromotions(error)) throw new Error(PROMO_MISSING);
    throw error;
  }
  return data || [];
}

// Mirrors the promotions_cta_url_chk DB constraint so an admin gets a clear
// message instead of a raw Postgres check-constraint violation. NULL / '' |
// internal absolute path ("/shop") | absolute https URL only.
function safeAdminCtaUrl(v) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s === '') return null;
  if (/\s/.test(s)) throw new Error('CTA link cannot contain spaces or line breaks.');
  if (s.startsWith('/') && !s.startsWith('//')) return s.slice(0, 500);
  if (/^https:\/\//i.test(s)) return s.slice(0, 500);
  throw new Error('CTA link must be an internal path starting with "/" or an absolute https:// URL.');
}

function promotionRow(p) {
  const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const nullable = (v, max) => { const s = clean(v, max); return s === '' ? null : s; };
  const placements = Array.isArray(p.placements)
    ? [...new Set(p.placements.filter((x) => PROMO_PLACEMENTS.includes(x)))]
    : [];
  return {
    type: PROMO_TYPES.includes(p.type) ? p.type : 'poster',
    title: clean(p.title, 160),
    subtitle: clean(p.subtitle, 320),
    coupon_code: p.coupon_code ? clean(p.coupon_code, 40).toUpperCase().replace(/[^A-Z0-9_-]/g, '') || null : null,
    cta_text: clean(p.cta_text, 60),
    cta_url: safeAdminCtaUrl(p.cta_url),
    badge_text: clean(p.badge_text, 40),
    image_url: nullable(p.image_url, 1000),
    // Optional artwork for >= 1024px (0029). Same URL rules as image_url.
    desktop_image_url: nullable(p.desktop_image_url, 1000),
    theme_variant: PROMO_THEMES.includes(p.theme_variant) ? p.theme_variant : 'forest',
    text_align: p.text_align === 'center' ? 'center' : 'left',
    placements,
    is_active: p.is_active !== false,
    starts_at: p.starts_at || null,
    ends_at: p.ends_at || null,
    sort_order: Number(p.sort_order) || 0,
  };
}

/** Only canonical public URLs generated by this client's promo-media bucket. */
export function promoImageStoragePath(imageUrl) {
  if (typeof imageUrl !== 'string' || !imageUrl || /[\s\\%?#]/.test(imageUrl)) return null;
  try {
    const base = new URL(supabase.storage.from('promo-media').getPublicUrl('').data.publicUrl);
    const url = new URL(imageUrl);
    const rawPath = imageUrl.match(/^https?:\/\/[^/]+(\/.*)$/)?.[1];
    const prefix = '/storage/v1/object/public/promo-media/';
    if (!['https:', 'http:'].includes(base.protocol) || base.pathname !== prefix
      || url.origin !== base.origin || url.username || url.password
      || url.search || url.hash || rawPath !== url.pathname || !rawPath.startsWith(prefix)) return null;
    const path = rawPath.slice(prefix.length);
    // The uploader uses ASCII UUID filenames. Reject encoded/ambiguous paths
    // rather than normalizing them into a different object or bucket.
    if (!path || path.split('/').some((s) => !/^[A-Za-z0-9._-]+$/.test(s) || s === '.' || s === '..')) return null;
    return path;
  } catch { return null; }
}

async function readPromotionImage(id) {
  const { data, error } = await supabase.from('promotions').select('id,image_url,desktop_image_url').eq('id', id).single();
  if (error) throw error;
  if (!data) throw new Error('Promotion could not be read. Reload before retrying.');
  return data;
}

// The compare-and-set guards BOTH artwork columns: the write lands only if
// neither image changed under us between the read and the write, so a
// concurrent edit can never make this one delete an object it just chose.
function matchingPromotionImages(query, previous) {
  let q = previous.image_url == null ? query.is('image_url', null) : query.eq('image_url', previous.image_url);
  q = previous.desktop_image_url == null ? q.is('desktop_image_url', null) : q.eq('desktop_image_url', previous.desktop_image_url);
  return q;
}

function referencesSamePromoImage(previousUrl, nextUrl) {
  // Comparison only: URL aliases may preserve a reference, but NEVER authorize
  // deletion. Destructive paths must still pass promoImageStoragePath.
  try {
    const previous = new URL(previousUrl), next = new URL(nextUrl);
    return previous.origin === next.origin
      && decodeURIComponent(previous.pathname) === decodeURIComponent(next.pathname);
  } catch { return false; }
}

/**
 * Remove a storage object that a promotion has stopped referencing.
 *
 * @param stillHeld  URLs this same promotion still references in its OTHER
 *                   column after the write. The reference query below excludes
 *                   this promotion's own row, so without this a single upload
 *                   used as both the mobile and the desktop image would be
 *                   deleted the moment one of the two was changed.
 */
async function removePromotionImage(imageUrl, promotionId, stillHeld = []) {
  const path = promoImageStoragePath(imageUrl);
  if (!path) return false; // External / other-bucket / unproven URLs are never deleted.
  if (stillHeld.some((u) => u && referencesSamePromoImage(u, imageUrl))) return false;
  try {
    // An admin may reuse a URL, in either column of any other promotion.
    // Preserve an object still used anywhere.
    for (const column of ['image_url', 'desktop_image_url']) {
      const { data: references, error: referenceError } = await supabase.from('promotions')
        .select('id').eq(column, imageUrl).neq('id', promotionId).limit(1);
      if (referenceError) throw referenceError;
      if (!Array.isArray(references)) throw new Error('Could not confirm other image references.');
      if (references.length) return false;
    }
    const bucket = supabase.storage.from('promo-media');
    const { error } = await bucket.remove([path]);
    if (error) throw error;
    // A Storage DELETE can return an empty success under RLS. Confirm absence;
    // authorization, bucket errors and an unreadable result are not proof.
    const { data: remaining, error: infoError } = await bucket.info(path);
    const status = Number(infoError?.status || infoError?.statusCode);
    const absent = !remaining && [400, 404].includes(status)
      && (infoError?.code === 'NoSuchKey'
        || (!infoError?.code && /^object not found\.?$/i.test(infoError?.message || '')));
    if (!absent) throw infoError || new Error('Storage object removal was not confirmed.');
    return true;
  } catch (cause) {
    const error = new Error(`Image cleanup unresolved for promo-media/${path}: ${cause.message || String(cause)}`);
    error.cause = cause;
    error.cleanupPending = [path];
    throw error;
  }
}

export async function adminUpsertPromotion(p) {
  const row = promotionRow(p);
  try {
    if (p.id) {
      const previous = await readPromotionImage(p.id);
      const { data, error } = await matchingPromotionImages(
        supabase.from('promotions').update(row).eq('id', p.id), previous,
      ).select().single();
      if (error) throw error;
      if (!data || data.image_url !== row.image_url || (data.desktop_image_url ?? null) !== row.desktop_image_url) {
        throw new Error('Promotion update could not be confirmed. Reload before retrying; the previous image was not removed.');
      }
      // Each column that changed gets its old object cleaned up, unless the
      // promotion still holds that URL in its other column.
      const held = [data.image_url, data.desktop_image_url];
      for (const column of ['image_url', 'desktop_image_url']) {
        const was = previous[column]; const now = data[column];
        if (was == null || was === now || referencesSamePromoImage(was, now)) continue;
        try { await removePromotionImage(was, p.id, held); }
        catch (cleanupError) {
          // The new image has already been saved. Keep that success distinct
          // from the unresolved old-object cleanup; never imply a rolled-back save.
          cleanupError.message = `Promotion saved, but the previous image needs cleanup. ${cleanupError.message}`;
          cleanupError.savedPromotion = data;
          throw cleanupError;
        }
      }
      return data;
    }
    const { data, error } = await supabase.from('promotions').insert(row).select().single();
    if (error) throw error;
    return data;
  } catch (error) {
    if (isMissingPromotions(error)) throw new Error(PROMO_MISSING);
    throw error;
  }
}

export async function adminSetPromotionActive(id, isActive) {
  const { error } = await supabase.from('promotions').update({ is_active: !!isActive }).eq('id', id);
  if (error) { if (isMissingPromotions(error)) throw new Error(PROMO_MISSING); throw error; }
}

export async function adminDeletePromotion(id) {
  let imageRemoved = false;
  try {
    const previous = await readPromotionImage(id);
    // Both objects go, unless something else still references them. A URL
    // used in both columns of this promotion is one object, removed once.
    imageRemoved = await removePromotionImage(previous.image_url, id);
    if (previous.desktop_image_url && !referencesSamePromoImage(previous.desktop_image_url, previous.image_url || '')) {
      imageRemoved = (await removePromotionImage(previous.desktop_image_url, id)) || imageRemoved;
    }
    const { data, error } = await matchingPromotionImages(
      supabase.from('promotions').delete().eq('id', id), previous,
    ).select('id').single();
    if (error) throw error;
    if (!data) throw new Error('Promotion row deletion could not be confirmed.');
  } catch (cause) {
    const detail = isMissingPromotions(cause) ? PROMO_MISSING : cause.message || String(cause);
    const error = new Error(imageRemoved
      ? `The promo image was removed, but promotion row deletion could not be confirmed. Reload before retrying. ${detail}`
      : `Promotion deletion stopped. ${detail}`);
    error.cause = cause;
    error.imageRemoved = imageRemoved;
    if (cause.cleanupPending) error.cleanupPending = cause.cleanupPending;
    throw error;
  }
}

/**
 * Save a new promotion order: `promotionsInOrder` is the list as it should now
 * stand, as loaded (with sort_order). As adminReorderProducts: only changed
 * positions are written, and a write that fails or matches nothing throws.
 * (The promotions trigger stamps updated_at.)
 */
export async function adminReorderPromotions(promotionsInOrder) {
  return writePositions(promotionsInOrder.map((p, i) => ({ id: p.id, from: p.sort_order, to: i })), 'promotion',
    (m) => supabase.from('promotions').update({ sort_order: m.to }).eq('id', m.id).select('id'));
}

const PROMO_IMAGE_MAX_BYTES = 6 * 1024 * 1024; // 6MB — posters should be light

/** Upload a poster / offer image into the dedicated promo-media bucket. */
export async function uploadPromoImage(file) {
  const validated = await validateImageUpload(file, { allowedTypes: MEDIA_ALLOWED_TYPES, maxBytes: PROMO_IMAGE_MAX_BYTES });
  const path = `promo/${cryptoRandomId()}.${validated.extension}`;
  const { error } = await supabase.storage.from('promo-media').upload(path, file, {
    cacheControl: '3600', upsert: false, contentType: validated.mime,
  });
  if (error) throw error;
  const { data } = supabase.storage.from('promo-media').getPublicUrl(path);
  return data.publicUrl;
}
