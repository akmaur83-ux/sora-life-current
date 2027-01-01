import { Link } from 'react-router-dom';
import ProductPops from './ProductPops.jsx';
import FunNote from './FunNote.jsx';
// ============================================================
// The homepage, told in chapters (2026-12-19, owner: "different layout with alot of stickers and 2d models ...
// more creative and look very premium elite"). Each part of the page opens with a chapter plate: a roman
// numeral, the chapter's name in the display serif with an italic line under it, a gold rule with a diamond,
// one Blender model (our own renders) and a scatter of gold 2D stickers — sparkles, a laurel, a sprig, a seal.
// Light plates are ivory; the brands and jewellery plates are forest with gold. No words are baked into any
// image; every word is live text. Motion is transform/opacity only and stops for reduced motion (v2-home.css).
// ============================================================
const ART = {
  coin: '/public/img/3d/coin.webp', boutique: '/public/img/3d/boutique.webp', bottle: '/public/img/3d/st-bottle.webp',
  bag: '/public/img/3d/st-bag.webp', ring: '/public/img/3d/st-ring.webp', gift: '/public/img/3d/st-gift.webp',
  sprig: '/public/img/3d/st-sprig.webp', linen: '/public/img/3d/st-linen.webp',
  berries: '/public/img/3d/st-berries.webp', jar: '/public/img/3d/st-jar.webp', candle: '/public/img/3d/st-candle.webp',
  juice: '/public/img/3d/st-juice.webp', capsule: '/public/img/3d/st-capsule.webp', baubles: '/public/img/3d/st-baubles.webp',
  heart: '/public/img/3d/st-heart.webp', star: '/public/img/3d/st-star.webp', earrings: '/public/img/3d/st-earrings.webp',
  plant: '/public/img/3d/st-plant.webp', santa: '/public/img/3d/xmas-santa.webp', tree: '/public/img/3d/xmas-tree.webp',
};

export const Sparkle = ({ className = '', style }) => (
  <span className={`hc2-st hc2-st--spark ${className}`} style={style} aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M20 1c1.6 10.6 7.4 16.4 18 18-10.6 1.6-16.4 7.4-18 18-1.6-10.6-7.4-16.4-18-18C12.6 17.4 18.4 11.6 20 1z" /></svg></span>
);
const Laurel = ({ className = '', style }) => (
  <svg className={`hc2-st hc2-st--laurel ${className}`} style={style} viewBox="0 0 80 60" aria-hidden="true">
    <path d="M40 56C22 52 10 40 8 18" fill="none" />
    {[0, 1, 2, 3, 4].map((i) => <ellipse key={`l${i}`} cx={10 + i * 5.5} cy={20 + i * 7.5} rx="3.2" ry="7" transform={`rotate(${-40 + i * 10} ${10 + i * 5.5} ${20 + i * 7.5})`} />)}
    <path d="M40 56C58 52 70 40 72 18" fill="none" />
    {[0, 1, 2, 3, 4].map((i) => <ellipse key={`r${i}`} cx={70 - i * 5.5} cy={20 + i * 7.5} rx="3.2" ry="7" transform={`rotate(${40 - i * 10} ${70 - i * 5.5} ${20 + i * 7.5})`} />)}
  </svg>
);
const Crescent = ({ className = '', style }) => (
  <span className={`hc2-st hc2-st--moon ${className}`} style={style} aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M27 4a17 17 0 1 0 9 26A14 14 0 1 1 27 4z" /></svg></span>
);
const Diamond = ({ className = '', style }) => (
  <span className={`hc2-st hc2-st--gem ${className}`} style={style} aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M8 14l6-8h12l6 8-12 20zM8 14h24M14 6l6 8 6-8M20 14v20" /></svg></span>
);

/** A round seal with its words running round the rim (live SVG text). */
export function Seal({ id, ring, center, sub }) {
  return (
    <span className="hc2-seal" role="img" aria-label={`${center}${sub ? ` ${sub}` : ''}`}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="57" className="hc2-seal__edge" />
        <circle cx="60" cy="60" r="34" className="hc2-seal__core" />
        <text x="60" y={sub ? 58 : 65} textAnchor="middle" className="hc2-seal__c">{center}</text>
        {sub && <text x="60" y="74" textAnchor="middle" className="hc2-seal__s">{sub}</text>}
      </svg>
      {/* The ring is its own picture, in a span: the browser can turn a span by itself, but a turning drawing (or words inside one) is laid out and painted again every frame on a phone. */}
      <span className="hc2-seal__spin" aria-hidden="true"><svg viewBox="0 0 120 120">
        <defs><path id={`hc2-arc-${id}`} d="M60 60m-44 0a44 44 0 1 1 88 0a44 44 0 1 1-88 0" /></defs>
        <text className="hc2-seal__ring"><textPath href={`#hc2-arc-${id}`} startOffset="0">{ring}</textPath></text>
      </svg></span>
    </span>
  );
}

/** The four promises as seals (the same facts as the trust strip). */
export function HomeSeals() {
  return (
    <section className="hc2-seals" aria-label="Our promises">
      <div className="hc2-seals__row">
        <Seal id="d" ring="FREE DELIVERY · ON ORDERS OF ₹999 OR MORE · " center="Free" sub="delivery" />
        <Seal id="g" ring="GENUINE PRODUCTS · STRAIGHT FROM THE MAKERS · " center="100%" sub="genuine" />
        <Seal id="r" ring="EASY RETURNS · WITHIN 7 DAYS · EASY RETURNS · " center="7-day" sub="returns" />
        <Seal id="s" ring="SUPPORT · 9 AM TO 6 PM IST · SUPPORT · " center="Real" sub="support" />
      </div>
    </section>
  );
}

/**
 * A chapter plate. n: roman numeral; title: the chapter; line: the italic line under it; art: a model from ART;
 * tone: 'light' | 'dark'; side: which side the model sits on.
 */
/* Where products pop up on a plate: round the model on a phone, in the open middle on a wide screen. [x%, y%, px] */
const POP_RIGHT = { m: [[55, 5, 46], [85, 4, 42], [84, 70, 48], [56, 70, 44]], d: [[49, 10, 84], [58, 50, 92], [66, 8, 78], [50, 62, 76], [68, 46, 70]] };
const POP_LEFT = { m: [[2, 5, 46], [32, 4, 42], [2, 70, 48], [33, 70, 44]], d: [[70, 10, 84], [79, 50, 92], [87, 8, 78], [71, 62, 76], [89, 52, 70]] };

/** Gold art-deco corner, used four times round every plate's frame. */
const Corner = ({ className }) => (
  <svg className={`hc2-corner ${className}`} viewBox="0 0 48 48" aria-hidden="true"><path d="M2 46V14C2 7 7 2 14 2h32" /><path d="M8 46V18c0-6 4-10 10-10h28" /><circle cx="14" cy="14" r="3" /><path d="M24 2l3 3-3 3-3-3z" /><path d="M2 24l3 3-3 3-3-3z" /></svg>
);

export default function HomeChapter({ n, title, line, art, props = [], tone = 'light', side = 'right', id, theme = 'plain', to, chips = [], cta, pops }) {
  const Inner = to ? Link : 'div';
  return (
    <header className={`hc2 hc2--${tone} hc2--${side} hc2--t-${theme}`} id={id}>
      <span className="hc2__pattern" aria-hidden="true" />
      <span className="hc2__frame" aria-hidden="true"><Corner className="hc2-corner--tl" /><Corner className="hc2-corner--tr" /><Corner className="hc2-corner--bl" /><Corner className="hc2-corner--br" /></span>
      {pops && <ProductPops pool={pops} tone={tone} slots={side === 'left' ? POP_LEFT : POP_RIGHT} />}
      <Inner className={`hc2__in${to ? ' hc2__link' : ''}`} {...(to ? { to } : {})}>
        {tone === 'dark' && <span className="hc2__dust" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--x': `${(i * 37) % 100}%`, '--d': `${(i % 7) * 0.9}s`, '--s': `${3 + (i % 4)}px` }} />)}</span>}
        <Sparkle className="hc2-a" /><Sparkle className="hc2-b" /><Crescent className="hc2-c" /><Diamond className="hc2-d" /><Sparkle className="hc2-e" />
        <div className="hc2__txt">
          <span className="hc2__n" aria-hidden="true">{n}</span>
          <p className="hc2__eyebrow"><span>Chapter {n}</span></p>
          <h2 className="hc2__t">{title}</h2>
          {line && <p className="hc2__line">{line}</p>}
          <span className="hc2__rule" aria-hidden="true"><i /><b /><i /></span>
          {chips.length > 0 && <ul className="hc2__chips">{chips.map((c) => <li key={c}>{c}</li>)}</ul>}
          {to && <span className="hc2__cta">{cta || 'Explore'}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" /></svg></span>}
        </div>
        {art && (
          <div className="hc2__art" aria-hidden="true">
            <Laurel className="hc2-laurel" />
            <span className="hc2__halo" />
            <img src={ART[art]} alt="" width="600" height="600" loading="lazy" decoding="async" />
            {art !== 'sprig' && <img className="hc2__sprig" src={ART.sprig} alt="" width="600" height="600" loading="lazy" decoding="async" />}
            {props.map((p, i) => <img key={p} className={`hc2__prop hc2__prop--${i}`} src={ART[p]} alt="" width="600" height="600" loading="lazy" decoding="async" />)}
          </div>
        )}
      </Inner>
    </header>
  );
}

/**
 * A sticker peeker row (2026-12-19, "spacing thodi si bhi khali na lge"): a zero-height strip between two sections
 * with small 3D models half-tucked behind the page edges and gold sparkles, so the seams between sections carry
 * something to look at. Decorative only: no layout space, no pointer events.
 */
export function Deco({ left = [], right = [], tone = 'light', say = 0 }) {
  // With `say`, a little joke sits between the stickers (owner, 2026-12-19: "funny stickers and lines or add kro").
  if (say) {
    return (
      <div className="v2-wrap fun-deco">
        <FunNote set="home" seed={say} className="fun--inline fun--home" />
      </div>
    );
  }
  return (
    <div className={`hc2-deco hc2-deco--${tone}`} aria-hidden="true">
      {left.map((p, i) => <img key={`l${p}`} className={`hc2-deco__l hc2-deco__l--${i}`} src={ART[p]} alt="" width="600" height="600" loading="lazy" decoding="async" />)}
      {right.map((p, i) => <img key={`r${p}`} className={`hc2-deco__r hc2-deco__r--${i}`} src={ART[p]} alt="" width="600" height="600" loading="lazy" decoding="async" />)}
      <Sparkle className="hc2-deco__s1" /><Sparkle className="hc2-deco__s2" />
    </div>
  );
}

/** A running gold ribbon of the promises (live text, the same facts as the seals). */
export function GoldRibbon() {
  const items = ['Free delivery on ₹999+', 'Genuine products', 'Easy 7-day returns', 'Secure checkout', 'Partner brands at their own prices', 'Support 9 am – 6 pm'];
  const run = [...items, ...items];
  return (
    <div className="hc2-ribbon" role="note" aria-label={items.join(', ')}>
      <div className="hc2-ribbon__track" aria-hidden="true">
        {run.map((t, i) => <span key={i}>{t}<Sparkle className="hc2-ribbon__s" /></span>)}
      </div>
    </div>
  );
}
