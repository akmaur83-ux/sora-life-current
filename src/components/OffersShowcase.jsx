import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAllPopItems } from '../lib/popProducts.js';
import { money } from '../lib/format.js';
import ProductPops, { DealParade } from './ProductPops.jsx';
import { smallPhoto } from '../lib/productImageVariants.js';

/*
 * The homepage offers showcase (owner, 2026-12-19: "preview offer ko more detailed bnao, simple lag rha hai").
 * Built only from real prices: the deepest saving on the site right now as the poster, the deepest saving in each
 * store as a tile, and the parade of everything on sale. A saving is MRP above today's price, worked out from the
 * two, never typed in. Nothing on sale anywhere: no section at all. Offers the admin creates in Promotions still
 * show below it, in their own block.
 */
const PHOTO = '/public/img/home-cats';
const STORES = [
  { id: 'wellness', name: 'Wellness', to: '/offers', photo: 'wellness' },
  { id: 'fashion', name: 'Fashion & jewellery', to: '/fashion', photo: 'clothing' },
  { id: 'homeliving', name: 'Home & Living', to: '/homeliving', photo: 'home-living' },
];
const SPOT_MS = 2000; // a new deal in the spotlight every 2 s (owner, 2026-12-19)
const POSTER_POPS = { m: [[4, 3, 44], [80, 2, 46], [6, 46, 40], [82, 44, 42]], d: [[4, 8, 76], [5, 64, 70], [88, 8, 72], [87, 62, 76]] };
const off = (it) => Math.round((1 - it.price / it.mrp) * 100);
const Spark = ({ className = '' }) => (
  <span className={`os-spark ${className}`} aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M20 1c1.6 10.6 7.4 16.4 18 18-10.6 1.6-16.4 7.4-18 18-1.6-10.6-7.4-16.4-18-18C12.6 17.4 18.4 11.6 20 1z" /></svg></span>
);

export default function OffersShowcase() {
  const ref = useRef(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setNear(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '700px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const all = useAllPopItems(near);
  const onSale = useMemo(() => (all || []).filter((it) => it.href && it.mrp > it.price && it.price > 0), [all]);
  const top = onSale.reduce((best, it) => (!best || off(it) > off(best) ? it : best), null);

  // The spotlight: the deepest saving first, then a different deal on sale, picked at random, every SPOT_MS.
  // Only while on screen and not hovered or focused; never for prefers-reduced-motion.
  const [pick, setPick] = useState(null);
  const [held, setHeld] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [reduced, setReduced] = useState(false);
  useEffect(() => { setReduced(!!(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)); }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setOnScreen(true); return undefined; }
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (onSale.length < 2 || reduced || held || !onScreen) return undefined;
    const t = window.setInterval(() => setPick((k) => {
      let next = onSale[Math.floor(Math.random() * onSale.length)];
      if (next.key === k) next = onSale[(onSale.indexOf(next) + 1) % onSale.length];
      return next.key;
    }), SPOT_MS);
    return () => window.clearInterval(t);
  }, [onSale, reduced, held, onScreen]);
  const deal = (pick && onSale.find((it) => it.key === pick)) || top;
  const tiles = STORES.map((s) => {
    const mine = onSale.filter((it) => it.store === s.id);
    return mine.length ? { ...s, best: Math.max(...mine.map(off)) } : null;
  }).filter(Boolean);

  return (
    <section ref={ref} className="os" aria-labelledby="os-h">
      {top && (
        <div className="os__wrap">
          <div className="os__head">
            <p className="os__eyebrow"><span />Offers, worked out from real prices</p>
            <h2 id="os-h" className="os__h">Current <em>offers</em></h2>
          </div>

          <Link to={deal.href} className="os__poster" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
            <span className="os__rays" aria-hidden="true" />
            <Spark className="os-s1" /><Spark className="os-s2" /><Spark className="os-s3" /><Spark className="os-s4" />
            <ProductPops pool="offers" tone="light" slots={POSTER_POPS} />
            <span className="os__ribbon">Spotlight deal</span>
            <span className="os__pic" key={`p-${deal.key}`}><span className="os__halo" aria-hidden="true" /><img src={smallPhoto(deal.image, 320)} alt="" decoding="async" /></span>
            <span className="os__copy" key={`c-${deal.key}`}>
              {deal.brand && <small className="os__brand">{deal.brand}</small>}
              <span className="os__name">{deal.name}</span>
              <span className="os__pct"><b>{off(deal)}%</b><i>off</i></span>
              <span className="os__prices"><b>{money(deal.price)}</b><s>MRP {money(deal.mrp)}</s><span>You save {money(deal.mrp - deal.price)}</span></span>
              <span className="os__cta">Shop this deal <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" /></svg></span>
            </span>
          </Link>

          {tiles.length > 0 && (
            <ul className="os__tiles">
              {tiles.map((t) => (
                <li key={t.id}>
                  <Link to={t.to} className={`os__tile os__tile--${t.id}`}>
                    <img className="os__tile-photo" src={`${PHOTO}/${t.photo}.webp`} alt="" loading="lazy" decoding="async" />
                    <span className="os__tile-shade" aria-hidden="true" />
                    <span className="os__tile-up">Up to</span>
                    <b className="os__tile-pct">{t.best}% off</b>
                    <span className="os__tile-name">{t.name}</span>
                    <small>Shop the sale →</small>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <DealParade title="Everything on sale" />
          <p className="os__fine">Savings are the difference between each product’s MRP and today’s price, as shown on its page.</p>
        </div>
      )}
    </section>
  );
}
