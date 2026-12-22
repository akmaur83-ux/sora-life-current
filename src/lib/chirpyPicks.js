// ============================================================
// What Chirpy suggests (owner, 2026-12-22: "products rakho jinko chirpy suggest karega aur sora points se discount bhi
// batayega"). Real products from the catalogue that can be bought right now, at their real price, in an order that
// changes each day (and when someone asks for more), no more than two from one category. The points figure is the
// checkout's own sum (pointsSplit: up to 30% of the order, one point one rupee, never more than the balance).
// He only says he likes a thing. He makes no claim about what it does, and invents no discount.
// ============================================================
import { isPurchasable } from '../data/products.js';
import { pointsSplit } from './membership.js';

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h ^ (h >>> 15)) >>> 0; };
export function chirpyPicks(list, { seed = '', count = 6, skip = [], perCategory = 2 } = {}) {
  const ok = (Array.isArray(list) ? list : []).filter((p) => p?.slug && p.image && Number(p.stock) > 0 && p.priceVerified !== false && isPurchasable(p) && Number(p.price) > 0 && !(Array.isArray(p.variants) && p.variants.length) && !skip.includes(p.id));
  const order = ok.map((p) => [hash(`${seed}|${p.id}`), p]).sort((a, b) => a[0] - b[0]); const seen = {}; const out = [];
  for (const [, p] of order) { const c = p.category || 'x'; if ((seen[c] = (seen[c] || 0) + 1) > perCategory) continue; out.push(p); if (out.length >= count) break; }
  return out;
}
/** What a product costs with SORA Points. balance null: what a member could save at most. */
export function withPoints(price, balance = null) { const s = pointsSplit(price, balance === null ? Infinity : balance); return { off: s.points, pay: s.cash }; }

export const PICK_LINES = ['Ye wala. Pucca.', 'Mera dil toh ispe aa gaya.', 'Main hota toh yahi leta. Haath nahi hain, warna…', 'Chonch se sign karke deta hoon: mast hai.', 'Ghosle mein ek rakha hai maine bhi. (Mazaak!)', 'Dekho toh sahi, dekhne ke paise nahi lagte.', 'Isko dekh ke pankh apne aap hilne lage.', 'Shortlist mein number one, meri taraf se.'];
