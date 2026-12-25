import { cardPhoto } from './ShopFront.jsx';
import { palette, shopFont } from '../../lib/shopDesign.js';
import { money } from '../../lib/format.js';

// Pictures an owner can post, drawn in the browser from the store's own design. Nothing is uploaded.
/** A photo as an image a canvas may keep; null when its server doesn't allow that. */
export const drawable = (src) => new Promise((ok) => { if (!src) { ok(null); return; } const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { try { const c = document.createElement('canvas'); c.width = 2; c.height = 2; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 2, 2); x.getImageData(0, 0, 1, 1); ok(i); } catch { ok(null); } }; i.onerror = () => ok(null); i.src = src; });
/** The store's own type, once its stylesheet and letters are here (3 seconds at most, then the next best). */
async function typeReady(design, f) {
  const l = document.querySelector(`link[data-shop-font="${f.id}"]`);
  if (l && !l.sheet) await new Promise((ok) => { l.addEventListener('load', ok, { once: true }); l.addEventListener('error', ok, { once: true }); window.setTimeout(ok, 3000); });
  await Promise.race([Promise.all([`500 64px ${f.head}`, `400 40px ${f.body}`, `600 40px ${f.body}`].map((x) => document.fonts?.load(x, 'Aa₹1').catch(() => {}))), new Promise((ok) => { window.setTimeout(ok, 3000); })]);
}
export function wrapLines(ctx, text, width, most) {
  const out = ['']; let cut = false;
  for (const w of String(text).split(' ')) { const t = out[out.length - 1] ? `${out[out.length - 1]} ${w}` : w; if (ctx.measureText(t).width > width && out[out.length - 1]) { if (out.length === most) { cut = true; break; } out.push(w); } else out[out.length - 1] = t; }
  if (cut) { let l = out[out.length - 1]; while (l && ctx.measureText(`${l}…`).width > width) l = l.slice(0, -1); out[out.length - 1] = `${l.replace(/[\s,.·-]+$/, '')}…`; }
  return out;
}
/** One product for a story: 1080 × 1920, everything between the places Instagram and WhatsApp cover with their own buttons. */
export async function productStory(g, design, store) {
  // the large photo; where its server won't let a picture be made from it, SORA's own copy
  const im = (await drawable(cardPhoto(g.image, 1080))) || (await drawable(cardPhoto(g.image, 560))); if (!im) return null;
  const p = palette(design); const f = shopFont(design.font); await typeReady(design, f);
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const x = c.getContext('2d');
  x.fillStyle = p.bg; x.fillRect(0, 0, 1080, 1920); x.strokeStyle = p.trim; x.lineWidth = 2; x.strokeRect(44, 44, 992, 1832); x.strokeRect(56, 56, 968, 1808);
  x.textAlign = 'center'; x.fillStyle = p.muted; x.font = `500 32px ${f.body}`; x.fillText(wrapLines(x, `From ${store.title}`, 820, 1)[0], 540, 236);
  const quiet = String(g.note || '').trim().length <= 2; const S = quiet ? 880 : 820; const X = (1080 - S) / 2; const Y = 282; x.save(); x.shadowColor = 'rgba(12,8,2,.34)'; x.shadowBlur = 60; x.shadowOffsetY = 26; x.fillStyle = '#FFFFFF'; x.beginPath(); x.roundRect(X, Y, S, S, 20); x.fill(); x.restore();
  x.save(); x.beginPath(); x.roundRect(X, Y, S, S, 20); x.clip(); const r = im.naturalWidth / im.naturalHeight; const k = (r > 0.72 && r < 1.4 ? Math.max : Math.min)(S / im.naturalWidth, S / im.naturalHeight); const w = im.naturalWidth * k; const h = im.naturalHeight * k; x.drawImage(im, X + (S - w) / 2, Y + (S - h) / 2, w, h); x.restore();
  x.strokeStyle = p.trim; x.lineWidth = 3; x.beginPath(); x.roundRect(X, Y, S, S, 20); x.stroke();
  let y = Y + S + 94; let size = 62 * (f.big || 1); let name; do { x.font = `500 ${size}px ${f.head}`; name = wrapLines(x, g.name, 860, 2); size -= 4; } while (size > 42 && name[name.length - 1].endsWith('…'));
  x.fillStyle = p.ink; for (const l of name) { x.fillText(l, 540, y); y += size * 1.28; }
  const now = money(g.price); const was = g.mrp > g.price ? `MRP ${money(g.mrp)}` : ''; y += 22; x.font = `600 58px ${f.body}`; const a = x.measureText(now).width; x.font = `400 36px ${f.body}`; const b = was ? x.measureText(was).width + 26 : 0; let left = 540 - (a + b) / 2;
  x.textAlign = 'left'; x.fillStyle = p.ink; x.font = `600 58px ${f.body}`; x.fillText(now, left, y); left += a + 26; if (was) { x.fillStyle = p.muted; x.font = `400 36px ${f.body}`; x.fillText(was, left, y - 3); x.fillRect(left, y - 15, b - 26, 2.5); } x.textAlign = 'center';
  const note = String(g.note || '').trim(); if (note.length > 2) { y += 66; x.fillStyle = p.muted; x.font = `italic 400 36px ${f.body}`; for (const l of wrapLines(x, `“${note}”`, 820, 2)) { x.fillText(l, 540, y); y += 48; } }
  const url = `soralifestyle.in/s/${store.slug}`; x.font = `600 38px ${f.body}`; const u = Math.max(520, x.measureText(url).width + 110); x.fillStyle = p.accent; x.beginPath(); const at = Math.min(1580, y + (quiet ? 86 : 44)); x.roundRect(540 - u / 2, at, u, 100, 50); x.fill(); x.fillStyle = p.on; x.fillText(url, 540, at + 63);
  x.fillStyle = p.muted; x.font = `400 26px ${f.body}`; x.fillText('#ad I earn from my store', 540, at + 148);
  return new Promise((ok) => { c.toBlob(ok, 'image/jpeg', 0.93); });
}
