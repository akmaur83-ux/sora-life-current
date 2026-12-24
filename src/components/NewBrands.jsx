import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useStorefrontSection } from '../lib/storefrontSections.js';
import {
  SKININSPIRED, SKININSPIRED_SECTION, SKININSPIRED_TILES,
  HOLY_KITCHEN, HOLY_KITCHEN_SECTION, HOLY_KITCHEN_TILES,
} from '../lib/newBrands.js';
import { smallPhoto, cardWidth } from '../lib/productImageVariants.js';

// ============================================================
// New brands band (homepage, under Luxiyomart's) — newBrands.js has what is shown and why.
// Two panels side by side on a desktop (SkinInspired light and cool, Holy Kitchen dark and warm),
// each with its words, three photographs in a row and its button; on a phone one above the other.
// A panel hidden in Storefronts leaves the other the full width; both hidden, nothing.
// ============================================================
export { SKININSPIRED_SECTION, HOLY_KITCHEN_SECTION };

function Panel({ id, tone, s, brand, tiles }) {
  const to = s.link || brand.href;
  return (
    <article className={`hx-nb__panel hx-nb__panel--${tone}`} aria-labelledby={`hx-nb-${id}`}>
      <div className="hx-nb__copy">
        {s.eyebrow && <p className="hx-nb__eyebrow">{s.eyebrow}</p>}
        <h2 className="hx-nb__h" id={`hx-nb-${id}`}>{s.title}</h2>
        {s.text && <p className="hx-nb__text">{s.text}</p>}
      </div>
      <ul className="hx-nb__grid">
        {tiles.map((t) => (
          <li key={t.id}>
            <Link to={t.href} className="hx-nb__tile">
              <span className="hx-nb__ph"><img src={smallPhoto(t.image, cardWidth())} alt={t.alt} width="600" height="750" loading="lazy" decoding="async" /></span>
              <span className="hx-nb__name"><em>{t.kind}</em>{t.label}</span>
            </Link>
          </li>
        ))}
      </ul>
      {s.cta && <Link to={to} className="hx-nb__cta">{s.cta} <Icon name="arrowRight" size={16} /></Link>}
    </article>
  );
}

export default function NewBrands({ skinTiles = SKININSPIRED_TILES, kitchenTiles = HOLY_KITCHEN_TILES } = {}) {
  const si = useStorefrontSection('wellness', 'skinInspired', SKININSPIRED_SECTION);
  const hk = useStorefrontSection('wellness', 'holyKitchen', HOLY_KITCHEN_SECTION);
  const showSi = !si.hidden && skinTiles.length > 0;
  const showHk = !hk.hidden && kitchenTiles.length > 0;
  if (!showSi && !showHk) return null;
  return (
    <section className="hx hx-nb" aria-label="New brands on SORA">
      <div className={`hx-wrap hx-nb__wrap${showSi && showHk ? '' : ' hx-nb__wrap--one'}`}>
        {showSi && <Panel id="si" tone="skin" s={si} brand={SKININSPIRED} tiles={skinTiles} />}
        {showHk && <Panel id="hk" tone="kitchen" s={hk} brand={HOLY_KITCHEN} tiles={kitchenTiles} />}
      </div>
    </section>
  );
}
