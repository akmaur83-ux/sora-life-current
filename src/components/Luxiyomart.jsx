import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useStorefrontSection } from '../lib/storefrontSections.js';
import { LUXIYOMART, LUXIYOMART_SECTION, LUXIYOMART_TILES } from '../lib/luxiyomart.js';
import { smallPhoto, cardWidth } from '../lib/productImageVariants.js';

// ============================================================
// Luxiyomart banner (homepage, high up: under the store circles) — luxiyomart.js has what is
// shown and why. A deep herbal-green band: the words and the button on the left, four product
// photographs on the right (desktop); on a phone the words, the four two by two, the button.
// ============================================================
export { LUXIYOMART_SECTION };

export default function Luxiyomart({ tiles = LUXIYOMART_TILES } = {}) {
  const s = useStorefrontSection('wellness', 'luxiyomart', LUXIYOMART_SECTION);
  if (s.hidden || !tiles.length) return null;
  const to = s.link || LUXIYOMART.href;
  return (
    <section className="hx hx-lx" aria-labelledby="hx-lx-h">
      <div className="hx-wrap hx-lx__wrap">
        <div className="hx-lx__copy">
          {s.eyebrow && <p className="hx-lx__eyebrow">{s.eyebrow}</p>}
          <h2 className="hx-lx__h" id="hx-lx-h">{s.title}</h2>
          {s.text && <p className="hx-lx__text">{s.text}</p>}
          {s.cta && <Link to={to} className="hx-lx__cta">{s.cta} <Icon name="arrowRight" size={16} /></Link>}
        </div>
        <ul className="hx-lx__grid">
          {tiles.map((t) => (
            <li key={t.id}>
              <Link to={t.href} className="hx-lx__tile">
                <span className="hx-lx__ph"><img src={smallPhoto(t.image, cardWidth())} alt={t.alt} width="600" height="750" loading="lazy" decoding="async" /></span>
                <span className="hx-lx__name"><em>{t.kind}</em>{t.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
