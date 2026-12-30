import { SMALL_PHOTO_KEYS } from '../data/smallPhotos.js';

// ============================================================
// The right size of a product photo for the place it is shown (owner, 2026-12-24: the homepage weighed 6 MB because a 56 px
// tile was fetching a 1000 px photo). Quality is kept: the copy asked for has the real pixels the screen can show there, and a product's own page keeps asking for the full photo. Originals are never touched.
//   * Partners' image servers make any width themselves (Shopify, the ImageKit one, Atomy, Amazon).
//   * Photos on servers that can't have two small copies on our own CDN, /img/s/<key>-240.webp and -560.webp, made by
//     scripts/build-small-photos.py and listed in src/data/smallPhotos.js. A photo not listed is shown as it is.
// ============================================================
const STEPS = [120, 160, 240, 320, 400, 480, 560, 700, 840, 1000];
/** A short, steady name for a photo's address (FNV-1a). The same rule is in scripts/build-small-photos.py. */
export function photoKey(src) {
  const s = String(src).replace(/^https:\/\/www\.soralifestyle\.in(?=\/)/, '').replace(/\?.*$/, '');
  let h = 0x811c9dc5; for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36).padStart(7, '0');
}
/** Real pixels for `css` pixels on this screen, up to the next step. More than 3 to 1 can't be seen. */
export function pixelsFor(css, dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1) {
  const need = css * Math.min(3, Math.max(1, dpr)); return STEPS.find((w) => w >= need) || STEPS[STEPS.length - 1];
}
/** How wide a product card is drawn: two to a row on a phone, about 300 px on a computer. */
export const cardWidth = () => (typeof window === 'undefined' ? 300 : window.innerWidth <= 760 ? Math.ceil(window.innerWidth / 2) : 300);

/** `src` at the size its place needs, or `src` itself when there is nothing smaller. `css` is the drawn width in CSS pixels. */
export function sizedPhoto(src, css = 180, dpr = undefined) {
  if (typeof src !== 'string' || !src || (dpr === undefined && typeof window === 'undefined')) return src;
  const w = pixelsFor(css, dpr);
  if (/^https:\/\/cdn\.shopify\.com\//.test(src)) {
    const now = src.match(/[?&]width=(\d+)/); if (now) return Number(now[1]) <= w ? src : src.replace(/([?&])width=\d+/, `$1width=${w}`);
    return `${src}${src.includes('?') ? '&' : '?'}width=${w}`;
  }
  if (/^https:\/\/d1311wbk6unapo\.cloudfront\.net\/.*\/tr:/.test(src)) return src.replace(/\bw-(\d+)\b/, (all, n) => (Number(n) <= w ? all : `w-${w}`));
  if (/^https:\/\/image\.atomy\.com\//.test(src)) { const now = src.match(/[?&]w=(\d+)/); return now && Number(now[1]) <= w ? src : `${src.replace(/\?.*$/, '')}?w=${w}&h=${w}`; }
  // Modicare's server keeps a 470 px copy beside its 1300 px "_Big" pictures; '#full' marks the few that have none.
  if (/^https:\/\/media\.modicare\.com\//.test(src) && w <= 560 && !src.endsWith('#full') && /_[Bb]ig(?=[_.%])/.test(src)) return src.replace(/_([Bb])ig(?=[_.%])/, (all, b) => (b === 'B' ? '_Small' : '_small'));
  if (/^https:\/\/m\.media-amazon\.com\/.*_SL\d+_/.test(src)) return src.replace(/_SL(\d+)_/, (all, n) => (Number(n) <= w ? all : `_SL${w}_`));
  if (w > 700) return src;
  const key = photoKey(src); return SMALL_PHOTO_KEYS.has(key) ? `/img/s/${key}-${w <= 240 ? 240 : 560}.webp` : src;
}
