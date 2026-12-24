import { Link } from 'react-router-dom';
import { products } from '../data/products.js';
import { BRANDS } from '../lib/brands.js';
import { money } from '../lib/format.js';
import { smallPhoto, cardWidth } from '../lib/productImageVariants.js';

/*
 * "New tie-ups" on the homepage (owner, 2026-12-19: "2 tie ups isko dalo and iski jhalak homepage pe daal dena").
 * One panel per new partner (the brands marked tieUp in brands.js): who they are, four of their products that can be
 * bought — a mix of their kinds, not four of one — and the way to their whole range. Real products only, at the
 * brand's own price; a brand with fewer than two such products is left out, and with none at all, so is the band.
 */
const brandOf = (p) => String(p?.brand || '').trim().toLowerCase();

/** Up to `n` of a brand's buyable products, its categories taking turns. Pure. */
export function tieUpPicks(list, name, n = 4) {
  const mine = (Array.isArray(list) ? list : []).filter((p) => p && p.slug && p.image && Number(p.price) > 0 && Number(p.stock) > 0 && brandOf(p) === String(name).toLowerCase());
  const lanes = new Map();
  for (const p of mine) { if (!lanes.has(p.category)) lanes.set(p.category, []); lanes.get(p.category).push(p); }
  const qs = [...lanes.values()]; const out = [];
  while (out.length < n && qs.some((q) => q.length)) for (const q of qs) if (q.length && out.length < n) out.push(q.shift());
  return out;
}

const Star = () => (
  <svg className="tu__star" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1c1.6 10.6 7.4 16.4 18 18-10.6 1.6-16.4 7.4-18 18-1.6-10.6-7.4-16.4-18-18C12.6 17.4 18.4 11.6 20 1z" /></svg>
);

export default function NewTieUps() {
  const panels = BRANDS.filter((b) => b.tieUp).map((b) => ({ b, items: tieUpPicks(products, b.name) })).filter((x) => x.items.length >= 2);
  if (!panels.length) return null;
  return (
    <section className="tu" aria-labelledby="tu-h">
      <div className="tu__wrap">
        <div className="tu__head">
          <p className="tu__eyebrow"><span />New on SORA</p>
          <h2 id="tu-h" className="tu__h">New <em>tie-ups</em></h2>
        </div>
        <div className="tu__panels">
          {panels.map(({ b, items }) => (
            <article key={b.id} className={`tu__panel tu__panel--${b.id}`} aria-labelledby={`tu-${b.id}`}>
              <span className="tu__seal" aria-hidden="true"><Star />New tie-up</span>
              <div className="tu__brand">
                <h3 id={`tu-${b.id}`} className="tu__name">{b.name}</h3>
                <p className="tu__text">{b.text}</p>
                <Link to={b.page} className="tu__all">Shop all {b.name} <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" /></svg></Link>
              </div>
              <ul className="tu__grid">
                {items.map((p) => (
                  <li key={p.id}>
                    <Link to={`/product/${p.slug}`} className="tu__card">
                      <span className="tu__img"><img src={smallPhoto(p.image, cardWidth())} alt="" width="800" height="800" loading="lazy" decoding="async" /></span>
                      <span className="tu__pname">{p.name}</span>
                      <b className="tu__price">{money(p.price)}</b>
                    </Link>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
