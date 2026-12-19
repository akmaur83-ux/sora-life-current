import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAllPopItems } from '../lib/popProducts.js';
import { money } from '../lib/format.js';
import ProductPops, { DealParade } from './ProductPops.jsx';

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
const POSTER_POPS = { m: [[4, 3, 44], [80, 2, 46], [6, 46, 40], [82, 44, 42]], d: [[4, 8, 76], [5, 64, 70], [88, 8, 72], [87, 62, 76]] };
const off = (it) => Math.round((1 - it.price / it.mrp) * 100);
const Spark = ({ className = '' }) => (
  <svg className={`os-spark ${className}`} viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1c1.6 10.6 7.4 16.4 18 18-10.6 1.6-16.4 7.4-18 18-1.6-10.6-7.4-16.4-18-18C12.6 17.4 18.4 11.6 20 1z" /></svg>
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
  const onSale = (all || []).filter((it) => it.href && it.mrp > it.price && it.price > 0);
  const top = onSale.reduce((best, it) => (!best || off(it) > off(best) ? it : best), null);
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

          <Link to={top.href} className="os__poster">
            <span className="os__rays" aria-hidden="true" />
            <Spark className="os-s1" /><Spark className="os-s2" /><Spark className="os-s3" /><Spark className="os-s4" />
            <ProductPops pool="offers" tone="light" slots={POSTER_POPS} />
            <span className="os__ribbon">Spotlight deal</span>
            <span className="os__pic"><span className="os__halo" aria-hidden="true" /><img src={top.image} alt="" decoding="async" /></span>
            <span className="os__copy">
              {top.brand && <small className="os__brand">{top.brand}</small>}
              <span className="os__name">{top.name}</span>
              <span className="os__pct"><b>{off(top)}%</b><i>off</i></span>
              <span className="os__prices"><b>{money(top.price)}</b><s>MRP {money(top.mrp)}</s><span>You save {money(top.mrp - top.price)}</span></span>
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
