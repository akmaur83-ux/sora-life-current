import { PRODUCT_CARD_KEYS } from '../data/productCards.js';
import { cardWidth, sizedPhoto } from './photoSize.js';

const PRODUCT_OBJECT_MARKER = '/storage/v1/object/public/product-images/products/';

export const PRODUCT_CARD_PROFILE = Object.freeze({ width: 700, quality: 86, version: 1 });

export function productObjectFilename(src) {
  if (typeof src !== 'string' || !src) return null;
  try {
    const url = new URL(src);
    const at = url.pathname.indexOf(PRODUCT_OBJECT_MARKER);
    if (at < 0) return null;
    const filename = decodeURIComponent(url.pathname.slice(at + PRODUCT_OBJECT_MARKER.length));
    if (!filename || filename.includes('/') || !/\.(?:png|jpe?g|webp)$/i.test(filename)) return null;
    return filename;
  } catch {
    return null;
  }
}

export function productCardObjectName(src, profile = PRODUCT_CARD_PROFILE) {
  const filename = productObjectFilename(src);
  if (!filename) return null;
  const key = filename.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/\./g, '-');
  return `${key}-card-${profile.width}-q${profile.quality}.webp`;
}

/** The small copy's file name: the upload's own name, made safe. Same rule as scripts/build-product-cards.py. */
export function productCardKey(src) {
  const filename = productObjectFilename(src);
  return filename ? filename.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/\./g, '-') : null;
}

// The small copy is served by the site itself (/img/pcard/), not Supabase Storage (2026-12-22). Uploads use
// random names and are never overwritten, so a copy never goes out of date. A photo with no copy yet returns
// null, so the page asks for the original once instead of asking for a file that is not there first.
const copies = new Map(); // the answer for an address never changes
export function productCardImageUrl(src) {
  if (copies.has(src)) return copies.get(src);
  const url = findCopy(src); if (copies.size < 6000) copies.set(src, url);
  return url;
}
function findCopy(src) {
  const key = productCardKey(src);
  if (key && PRODUCT_CARD_KEYS.has(key.slice(0, 8))) return `/img/pcard/${key}.webp`;
  // Every other photo: its 560 px copy, or the partner's own at that size (2026-12-30: a product card drew a 1000 or 1300 px photo in a
  // 280 px box, and the graphics card stopped for a third of a second taking them in). /img/b*.png have their own srcset.
  if (typeof window === 'undefined' || typeof src !== 'string' || /^\/img\/[^/]+\.(?:png|jpe?g)$/i.test(src)) return null;
  const sized = sizedPhoto(src, 280, 2);
  return sized !== src ? sized : null;
}

/** A photo for a tile or thumbnail `css` pixels wide: the light copy of it when there is one, otherwise the photo as given. */
export const smallPhoto = (src, css = 240, dpr = undefined) => { const sized = sizedPhoto(src, css, dpr); return sized !== src ? sized : productCardImageUrl(src) || src; };
export { cardWidth };
