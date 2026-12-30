import { deliveryFeeFor } from '../lib/deliveryRule.js';
import { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { products, getCatalogVersion, isPurchasable } from '../data/products.js';
import { POINTS_CAP, fmt, pointsSplit } from '../lib/membership.js';
import { smallPhoto, cardWidth } from '../lib/productImageVariants.js';

// ============================================================
// "Shop with your points" (owner, 2026-12-21: "reedem points ke niche products show ho ek horizontal line mein and
// unke niche har product mein sora points dikhe and ... points ke sath extra discount milke discouted price dikhe").
// A sideways row under the Redeem Points bar in the member wallet: each product with the SORA Points it takes and
// what is left to pay.
//
// The figure is the checkout's own, for an order of just that item: points_quote (0064) gives
// min(points available, floor(15% of the order total)), and on the live store an order's total is the item's price
// (shipping ₹0, no platform or packaging fee, tax inside the price). pointsSplit is that same sum in whole-number
// arithmetic, and `balance` is my_membership's points, which is sora_points_available, the figure points_quote reads.
// Only for an active member, who is the only one the checkout lets use points. Products with sizes are left out,
// because the size picked on the product page sets the price. Display only: the checkout server decides.
//
// Which products (owner, 2026-12-21: "randomly aate rehne chahiye ... har 1.5 sec mein ... shuffle ... puri site ke"):
// every eligible product in the store's catalogue, in a random order drawn once per page load (a seed fixed when this
// module loads), so tiles never jump while someone reads them. The row slides one tile every 1.5 s, and stands still
// while a finger, mouse or keyboard is on it (and for a few seconds after), when it is off screen or the tab is
// hidden, and for anyone who asks their device for reduced motion.
// ============================================================
export const WALLET_SHOP_LIMIT = 16;
export const WALLET_SHOP_SLIDE_MS = 1500;
export const WALLET_SHOP_RESUME_MS = 3000;

/** A small seeded random number generator (mulberry32), so one page load gives one order. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const PAGE_SEED = Math.floor(Math.random() * 4294967296);

/** `list` in a random order fixed by `seed`: the same products and seed always give the same order. Pure. */
export function shuffled(list, seed = PAGE_SEED) {
  const a = [...(Array.isArray(list) ? list : [])].sort((x, y) => String(x?.id).localeCompare(String(y?.id)));
  const rnd = seeded(seed);
  for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** The tiles: { key, name, href, image, price, points, pay }, in the order given. Pure. */
export function walletShopItems(list, balance, limit = WALLET_SHOP_LIMIT) {
  const out = [];
  for (const p of Array.isArray(list) ? list : []) {
    if (out.length >= limit) break;
    if (!p?.slug || !p.image || !(Number(p.stock) > 0) || p.priceVerified === false || !isPurchasable(p)) continue;
    if (Array.isArray(p.variants) && p.variants.length) continue;
    const price = Math.round(Number(p.price) || 0);
    if (deliveryFeeFor(price) > 0) continue;   // "You pay" is exact only where delivery adds nothing
    const sp = pointsSplit(price, balance);
    if (sp.points <= 0) continue;
    out.push({ key: String(p.id), name: String(p.name || '').trim(), href: `/product/${p.slug}`, image: p.image, price, points: sp.points, pay: sp.cash });
  }
  return out;
}

/** Slide the row one tile every `every` ms, unless it is held, off screen, hidden, or motion is reduced. */
function useAutoSlide(ref, count, every = WALLET_SHOP_SLIDE_MS) {
  useEffect(() => {
    const row = ref.current;
    if (!row || count < 2 || typeof window === 'undefined') return undefined;
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let held = false; let seen = true; let quietUntil = 0;
    const hold = () => { held = true; };
    const release = () => { held = false; quietUntil = Date.now() + WALLET_SHOP_RESUME_MS; };
    const nudge = () => { quietUntil = Date.now() + WALLET_SHOP_RESUME_MS; };
    const enter = (e) => { if (e.pointerType === 'mouse') hold(); };
    const leave = (e) => { if (e.pointerType === 'mouse') release(); };
    const on = [['pointerenter', enter], ['pointerleave', leave], ['pointerdown', hold], ['pointerup', release], ['pointercancel', release],
      ['touchstart', hold], ['touchend', release], ['touchmove', nudge], ['wheel', nudge], ['focusin', hold], ['focusout', release]];
    on.forEach(([t, f]) => row.addEventListener(t, f, { passive: true }));
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; }, { threshold: 0.3 }) : null;
    io?.observe(row);
    const tick = () => {
      if (held || !seen || document.hidden || mq?.matches || Date.now() < quietUntil) return;
      const first = row.firstElementChild;
      if (!first) return;
      const step = first.getBoundingClientRect().width + (parseFloat(getComputedStyle(row).columnGap) || 0);
      const end = row.scrollWidth - row.clientWidth;
      if (row.scrollLeft >= end - 4) row.scrollTo({ left: 0, behavior: 'smooth' });
      else row.scrollBy({ left: step, behavior: 'smooth' });
    };
    const id = setInterval(tick, every);
    return () => { clearInterval(id); io?.disconnect(); on.forEach(([t, f]) => row.removeEventListener(t, f)); };
  }, [ref, count, every]);
}

export default function WalletPointsShop({ balance, tier = 'gold' }) {
  const version = getCatalogVersion();
  const items = useMemo(() => walletShopItems(shuffled(products), balance), [version, balance]);
  const rowRef = useRef(null);
  useAutoSlide(rowRef, items.length);
  if (!items.length) return null;
  return (
    <section className="wl-shop" aria-label="Shop with your SORA Points">
      <h3 className="wl-rule"><span>Shop with Points</span></h3>
      <ul className="wl-shop__row" ref={rowRef}>
        {items.map((it) => (
          <li key={it.key}>
            <Link className="wl-shop__card" to={it.href}
              aria-label={`${it.name}: ${fmt(it.points)} SORA Points take ₹${fmt(it.points)} off. You pay ₹${fmt(it.pay)} instead of ₹${fmt(it.price)}.`}>
              <span className="wl-shop__img" aria-hidden="true">
                <img src={smallPhoto(it.image, cardWidth())} alt="" width="300" height="300" loading="lazy" decoding="async" />
                <span className="wl-shop__tag"><small>Save</small>₹{fmt(it.points)}</span>
              </span>
              <span className="wl-shop__name" aria-hidden="true">{it.name}</span>
              <span className={`wl-shop__val${fmt(it.points).length > 3 ? ' is-long' : ''}`} aria-hidden="true">
                <span className="wl-shop__pts">
                  <img src={`/public/img/3d/coin-${tier}.webp`} alt="" width="30" height="29" loading="lazy" />
                  <b>{fmt(it.points)}</b>
                  <small>SORA<br />Points</small>
                </span>
                <span className="wl-shop__pay">
                  <small>You pay</small>
                  <b>₹{fmt(it.pay)}</b>
                  <s>₹{fmt(it.price)}</s>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="wl-fine">Each price is for that item on its own, paid online. Points cover up to {POINTS_CAP}% of an order, from your {fmt(balance)}.</p>
    </section>
  );
}
