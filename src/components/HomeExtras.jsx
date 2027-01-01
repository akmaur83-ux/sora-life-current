import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { money } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { products, productById } from '../data/products.js';
import { useStorefrontSection } from '../lib/storefrontSections.js';
import { MODICARE_SECTION, modicarePicks } from '../lib/modicare.js';
import { smallPhoto, cardWidth } from '../lib/productImageVariants.js';
import { pageMoving } from '../lib/motion.js';

// ============================================================
// Three small homepage sections (owner, 2026-11-10: more features):
//
//   * TopDeals — the wellness products with the biggest verified discount right now,
//     in stock, biggest first (the same % off the product page shows). Editable in
//     Storefronts → Wellness → Top deals (hide, heading).
//   * WishlistRail — "From your wishlist": the visitor's saved wellness products, so
//     they are one tap away from the homepage. Two or more to show.
//   * BagReminder — a slim line when the bag already holds something: how many, and
//     the way to it. Reads the bag's count only; nothing in the bag changes.
// ============================================================
// 2026-12-19 (owner: "top deals mein na atomy ke products lgao"): Atomy joins the row. Atomy is sold at its own
// price with no discount, so its cards carry an "Atomy" tag, never a saving, and the heading says so.
export const TOP_DEALS_SECTION = Object.freeze({ hidden: false, title: 'Top deals & Atomy picks' });
export const SAVED_SECTION = Object.freeze({ hidden: false, title: 'From your wishlist' });

/** In-stock products with a real discount, biggest first. Pure. */
export function topDeals(list, max = 8) {
  return (Array.isArray(list) ? list : [])
    .filter((p) => p && p.slug && p.price > 0 && Number(p.stock) > 0 && Number(p.discountPct) > 0 && p.mrp > p.price)
    .sort((a, b) => b.discountPct - a.discountPct || (b.mrp - b.price) - (a.mrp - a.price))
    .slice(0, max);
}

/** The deals and in-stock Atomy products, taking turns (deal, Atomy, deal …), up to `max`. Pure. */
export function dealsWithAtomy(list, max = 12) {
  const all = Array.isArray(list) ? list : [];
  const deals = topDeals(all, max);
  const atomy = all.filter((p) => p && p.slug && p.price > 0 && Number(p.stock) > 0 && /atomy/i.test(p.brand || '') && !deals.includes(p));
  const out = [];
  for (let i = 0; out.length < max && (i < deals.length || i < atomy.length); i += 1) {
    if (deals[i]) out.push(deals[i]);
    if (atomy[i] && out.length < max) out.push(atomy[i]);
  }
  return out;
}

/** In-stock Biosash products for the Biosash row, in catalogue order. Pure. */
export function biosashPicks(list, max = 16) {
  return (Array.isArray(list) ? list : [])
    .filter((p) => p && p.slug && p.price > 0 && Number(p.stock) > 0 && /biosash/i.test(p.brand || ''))
    .slice(0, max);
}

/**
 * Steps a row one card along every `ms` (owner, 2026-12-19: "har 1 sec mein product aage badhta rhega"), back to the
 * start at the end. Only while the row is on screen and not hovered, focused or touched; never for reduced motion.
 */
function useAutoStep(ref, ms) {
  useEffect(() => {
    const el = ref.current;
    if (!ms || !el || typeof window === 'undefined') return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    let onScreen = false; let held = false;
    const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }, { threshold: 0.3 }) : null;
    if (io) io.observe(el); else onScreen = true;
    const hold = () => { held = true; }; const free = () => { held = false; };
    const evs = [['mouseenter', hold], ['mouseleave', free], ['focusin', hold], ['focusout', free], ['touchstart', hold], ['touchend', free]];
    for (const [e, f] of evs) el.addEventListener(e, f, { passive: true });
    const t = window.setInterval(() => {
      if (!onScreen || held) return;
      if (pageMoving()) return;
      const card = el.querySelector('li');
      if (!card) return;
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 4) el.scrollTo({ left: 0, behavior: 'smooth' });
      else el.scrollBy({ left: card.offsetWidth + gap, behavior: 'smooth' });
    }, ms);
    return () => { window.clearInterval(t); if (io) io.disconnect(); for (const [e, f] of evs) el.removeEventListener(e, f); };
  }, [ref, ms]);
}

function DealRow({ id, title, items, more, autoMs = 0 }) {
  const rowRef = useRef(null);
  useAutoStep(rowRef, autoMs);
  return (
    <section className="hx hx-deals" aria-labelledby={`hx-deals-${id}-h`}>
      <div className="hx-wrap">
        <div className="hx-deals__head">
          <h2 className="hx-deals__h" id={`hx-deals-${id}-h`}>{title}</h2>
          {more && <Link to={more.href} className="hx-more">{more.label} <Icon name="arrowRight" size={15} /></Link>}
        </div>
        <ul className="hx-deals__row" ref={rowRef}>
          {items.map((p) => (
            <li key={p.id}>
              <Link to={`/product/${p.slug}`} className="hx-deals__card">
                <span className="hx-deals__img">
                  {p.image && <img src={smallPhoto(p.image, cardWidth())} alt="" width="300" height="300" loading="lazy" decoding="async" />}
                  {p.discountPct > 0 && p.mrp > p.price
                    ? <b className="hx-deals__pct">−{Math.round(p.discountPct)}%</b>
                    : /atomy/i.test(p.brand || '') && <b className="hx-deals__pct hx-deals__pct--brand">Atomy</b>}
                </span>
                <span className="hx-deals__name">{p.name}</span>
                <span className="hx-deals__price"><b>{money(p.price)}</b>{p.mrp > p.price && <s>{money(p.mrp)}</s>}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function TopDeals() {
  const s = useStorefrontSection('wellness', 'topDeals', TOP_DEALS_SECTION);
  const items = dealsWithAtomy(products);
  if (s.hidden || items.length < 3) return null;
  return <DealRow id="deals" title={s.title} items={items} more={{ href: '/shop?sort=discount', label: 'See all deals' }} />;
}

export const BIOSASH_SECTION = Object.freeze({ title: 'The Biosash range' });

/** The Biosash row under the membership banner, one card along every second. */
export function BiosashRail() {
  const items = biosashPicks(products);
  if (items.length < 3) return null;
  return <DealRow id="biosash" title={BIOSASH_SECTION.title} items={items} more={{ href: '/brands/biosash', label: 'All of Biosash' }} autoMs={1000} />;
}

/** The Modicare row, under Biosash's and moving the same way (owner, 2026-12-29). Editable in Storefronts → Wellness. */
export function ModicareRail() {
  const s = useStorefrontSection('wellness', 'modicare', MODICARE_SECTION);
  const items = modicarePicks(products);
  if (s.hidden || items.length < 3) return null;
  return <DealRow id="modicare" title={s.title} items={items} more={{ href: '/brands/modicare', label: 'All of Modicare' }} autoMs={1000} />;
}

export function WishlistRail() {
  const s = useStorefrontSection('wellness', 'savedRail', SAVED_SECTION);
  const { wishlist } = useStore();
  const items = (wishlist || []).map((id) => productById[id]).filter((p) => p && p.slug && p.price > 0).slice(0, 8);
  if (s.hidden || items.length < 2) return null;
  return <DealRow id="saved" title={s.title} items={items} more={{ href: '/wishlist', label: 'Your wishlist' }} />;
}

/** phone={false}: desktop only, where the page has its own bag bar on a phone (the wellness home). */
export function BagReminder({ wrap = 'hx-wrap', phone = true }) {
  const { cartCount } = useStore();
  if (!(cartCount > 0)) return null;
  return (
    <div className={wrap}>
      <p className={`hx-bagnote${phone ? '' : ' hx-bagnote--desk'}`} role="status">
        <Icon name="bag" size={18} />
        <span>Your bag has <b>{cartCount} {cartCount === 1 ? 'item' : 'items'}</b>, ready when you are.</span>
        <Link to="/cart" className="hx-bagnote__go">View bag <Icon name="arrowRight" size={15} /></Link>
      </p>
    </div>
  );
}
