import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useStorefrontSection } from '../lib/storefrontSections.js';
import { MOMS_TRUST, MOMS_TRUST_SECTION, MOMS_TRUST_TILES } from '../lib/momsTrust.js';
import { smallPhoto, cardWidth } from '../lib/productImageVariants.js';

// ============================================================
// Mom's Trust banner (homepage, under the store circles) — momsTrust.js has what is shown and why.
// A warm sand band: the name centred, five product photographs in a row (desktop); on a phone
// the first large and the other four two by two; the button under them.
// ============================================================
export { MOMS_TRUST_SECTION };

export default function MomsTrust({ tiles = MOMS_TRUST_TILES } = {}) {
  const s = useStorefrontSection('wellness', 'momsTrust', MOMS_TRUST_SECTION);
  if (s.hidden || !tiles.length) return null;
  const to = s.link || MOMS_TRUST.href;
  return (
    <section className="hx hx-mt" aria-labelledby="hx-mt-h">
      <div className="hx-wrap">
        <div className="hx-mt__head">
          {s.eyebrow && <p className="hx-mt__eyebrow">{s.eyebrow}</p>}
          <h2 className="hx-mt__h" id="hx-mt-h">{s.title}</h2>
          {s.text && <p className="hx-mt__text">{s.text}</p>}
        </div>
        <ul className="hx-mt__grid">
          {tiles.map((t, i) => (
            <li key={t.id} className={i === 0 ? 'hx-mt__cell hx-mt__cell--lead' : 'hx-mt__cell'}>
              <Link to={t.href} className="hx-mt__tile">
                <span className="hx-mt__ph"><img src={smallPhoto(t.image, cardWidth())} alt={t.alt} width="640" height="640" loading="lazy" decoding="async" /></span>
                <span className="hx-mt__name">{t.label}<em>{t.size}</em></span>
              </Link>
            </li>
          ))}
        </ul>
        {s.cta && <div className="hx-mt__foot"><Link to={to} className="hx-mt__cta">{s.cta} <Icon name="arrowRight" size={16} /></Link></div>}
      </div>
    </section>
  );
}
