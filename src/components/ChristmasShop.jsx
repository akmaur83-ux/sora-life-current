import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PICK_EVERY_MS, TILE_EVERY_MS, RAIL_EVERY_MS, useGiftRail } from '../lib/christmasShop.js';
import { products as wellnessProducts } from '../data/products.js';
import { smallPhoto } from '../lib/productImageVariants.js';

// ============================================================
// The Christmas panel (owner, 2026-12-07, after Blinkit's and Zepto's Christmas pages).
// Our own drawing of the idea: a deep green band, holly in the corners, baubles swinging on
// their strings, snow, the word "Christmas" in gold; then the tiles in festive red — a tall
// "gift pick" turning through real deals every 2 s and four gift tiles — and a rail of gifts
// under ₹999 on the green. Every number comes from lib/christmasShop.js. Only transform and
// opacity move; everything sleeps off screen and stands still under reduced motion.
// ============================================================
const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const short = (name) => String(name || '').split(/\s+[|–—-]\s+/)[0];

// Baubles: [left %, string px, swing s, delay s, colour]; twinkles: [left %, top %, size px, delay s].
export const BAUBLES = Object.freeze([[4, 26, 3.2, 0, 'red'], [11, 52, 3.8, .7, 'gold'], [89, 46, 3.5, .3, 'gold'], [96, 24, 3, 1.1, 'red']]);
export const TWINKLES = Object.freeze([[22, 18, 9, 0], [78, 16, 8, .8], [31, 40, 6, 1.6], [69, 38, 7, 2.3], [50, 6, 6, 1.2]]);
// Snow, spread by a fixed rule (not Math.random) so every render is the same: [left %, size px, fall s, delay s, drift px].
export const SNOW = Object.freeze(Array.from({ length: 16 }, (_, k) => [
  (k * 37 + 7) % 100, 2 + ((k * 7) % 4), 9 + ((k * 5) % 7), (k * 1.3) % 12, (k % 2 ? -1 : 1) * (12 + ((k * 11) % 26)),
]));

function Holly({ flip }) {
  return (
    <svg className={`sora-xmas__holly${flip ? ' sora-xmas__holly--r' : ''}`} viewBox="0 0 120 70" aria-hidden="true">
      <path className="sora-xmas__leaf" d="M6 8c10 2 14 10 24 9-2 6 3 10 9 10-4 6-1 12 5 14-8 4-20 1-28-8C9 24 5 16 6 8z" />
      <path className="sora-xmas__leaf sora-xmas__leaf--b" d="M38 4c8 6 18 4 24 12-6 2-6 8-2 12-7 1-10 7-8 13-9-3-15-13-16-23C35 13 35 8 38 4z" />
      <path className="sora-xmas__vein" d="M8 10c12 6 22 16 34 30M40 6c4 10 8 22 12 34" />
      <circle className="sora-xmas__berry" cx="47" cy="44" r="6" />
      <circle className="sora-xmas__berry" cx="58" cy="39" r="5.5" />
      <circle className="sora-xmas__berry" cx="53" cy="52" r="5" />
      <circle className="sora-xmas__shine" cx="45" cy="42" r="1.6" />
      <circle className="sora-xmas__shine" cx="56.5" cy="37.2" r="1.4" />
    </svg>
  );
}

function Bauble({ tone }) {
  return (
    <svg viewBox="0 0 40 52" width="26" height="34" aria-hidden="true" className={`sora-xmas__ball sora-xmas__ball--${tone}`}>
      <rect x="15" y="2" width="10" height="8" rx="2" className="sora-xmas__cap" />
      <circle cx="20" cy="30" r="18" className="sora-xmas__glass" />
      <path d="M4 28c10 5 22 5 32 0M5 35c9 4 21 4 30 0" className="sora-xmas__band" />
      <ellipse cx="13" cy="22" rx="4" ry="6" className="sora-xmas__gleam" transform="rotate(30 13 22)" />
    </svg>
  );
}

/** The divider under the tiles: a gold ribbon with holly at its middle. */
function Ribbon() {
  return (
    <svg className="sora-xmas__ribbon" viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 14 C 80 2, 150 22, 200 12 S 320 2, 400 14" />
      <path d="M0 18 C 80 6, 150 26, 200 16 S 320 6, 400 18" className="sora-xmas__ribbon2" />
    </svg>
  );
}

/** Santa, waving (our own drawing): hat, beard, rosy cheeks, a mitten that waves. */
export function Santa({ className = '' }) {
  return (
    <svg className={`sora-xmas__santa ${className}`} viewBox="0 0 130 140" aria-hidden="true">
      <path className="sx-coat" d="M14 140c3-24 22-36 46-36s43 12 46 36z" />
      <path className="sx-fur" d="M52 104h16v36H52z" />
      <g className="sx-arm">
        <path className="sx-coat" d="M100 118c8-6 12-18 14-30l10 3c-2 16-8 28-18 34z" />
        <rect className="sx-fur" x="108" y="80" width="18" height="9" rx="4" transform="rotate(14 117 84)" />
        <circle className="sx-mitt" cx="120" cy="74" r="9" />
      </g>
      <path className="sx-beard" d="M30 72c-4 26 12 50 30 52 18-2 34-26 30-52-6 12-16 17-30 17S36 84 30 72z" />
      <circle className="sx-skin" cx="60" cy="68" r="23" />
      <circle className="sx-cheek" cx="46" cy="74" r="5" /><circle className="sx-cheek" cx="74" cy="74" r="5" />
      <path className="sx-eye" d="M49 64q3-4 6 0M65 64q3-4 6 0" />
      <circle className="sx-nose" cx="60" cy="72" r="4.5" />
      <path className="sx-beard" d="M60 80c-6-6-18-6-22 2 8 3 16 2 22-2zM60 80c6-6 18-6 22 2-8 3-16 2-22-2z" />
      <path className="sx-mouth" d="M55 88q5 4 10 0" />
      <path className="sx-hat" d="M30 50C36 20 68 6 98 14l6 10c-18-2-20 14-8 26z" />
      <circle className="sx-fur" cx="104" cy="20" r="9" />
      <rect className="sx-fur" x="24" y="44" width="74" height="15" rx="7.5" />
    </svg>
  );
}

/** Santa's sleigh and two reindeer, a gold silhouette crossing the sky now and then. */
export function Sleigh() {
  return (
    <svg className="sora-xmas__sleigh" viewBox="0 0 220 60" aria-hidden="true">
      <g className="sx-sil">
        <path d="M8 30c6-6 18-6 26-2l6-8 3 2-4 8c4 2 6 6 4 10l-3-1 1 10-3 1-2-9-12 1-2 9-3-1 1-10c-6-2-10-6-12-10z" />
        <path d="M40 20l-3-8m3 8l4-9m-4 9l-7-4" className="sx-antler" />
        <path d="M58 30c6-6 18-6 26-2l6-8 3 2-4 8c4 2 6 6 4 10l-3-1 1 10-3 1-2-9-12 1-2 9-3-1 1-10c-6-2-10-6-12-10z" />
        <path d="M90 20l-3-8m3 8l4-9m-4 9l-7-4" className="sx-antler" />
        <path d="M96 34l26 2" className="sx-rein" />
        <path d="M120 26h52c6 0 10-6 12-12l6 2c-2 10-8 18-18 20h-46c-6 0-8-4-6-10z" />
        <circle cx="150" cy="18" r="7" />
        <path d="M144 14l10-10 6 8z" />
        <path d="M116 46c20 4 60 4 80-2" className="sx-runner" />
      </g>
    </svg>
  );
}

/** A small Santa hat for the gift-pick tile's corner. */
export function Hat() {
  return (
    <svg className="sora-xmas__hat" viewBox="0 0 64 48" aria-hidden="true">
      <path className="sx-hat" d="M6 36C10 16 30 4 52 8l4 8c-12 0-14 10-6 20z" />
      <circle className="sx-fur" cx="56" cy="12" r="6" />
      <rect className="sx-fur" x="2" y="32" width="52" height="11" rx="5.5" />
    </svg>
  );
}

const reducedMotion = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/** The tall tile, turning through the gift picks. */
function GiftPick({ picks }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = picks.length;
  useEffect(() => {
    if (n < 2 || paused || reducedMotion()) return undefined;
    const t = window.setInterval(() => { if (!document.hidden) setI((v) => (v + 1) % n); }, PICK_EVERY_MS);
    return () => window.clearInterval(t);
  }, [n, paused]);
  useEffect(() => { if (n > 1) { const img = new Image(); img.src = smallPhoto(picks[(i + 1) % n].image, 160); } }, [i, n, picks]);
  const p = picks[i % n];
  return (
    <Link to={p.href} className="sora-xmas__pick" style={{ '--n': 0 }}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <Hat />
      <span className="sora-xmas__eyebrow">Gift pick</span>
      <span key={i} className="sora-xmas__pickin">
        <s className="sora-xmas__mrp" aria-label={`MRP ${rupees(p.mrp)}`}>{rupees(p.mrp)}</s>
        <strong className="sora-xmas__price">{rupees(p.price)}</strong>
        <span className="sora-xmas__pname">{short(p.name)}</span>
        <span className="sora-xmas__pimg">
          <img src={smallPhoto(p.image, 160)} alt="" width="160" height="160" decoding="async" />
          <span className="sora-xmas__save">{p.off}% off</span>
        </span>
      </span>
      {n > 1 && (
        <span className="sora-xmas__dots" aria-hidden="true">
          {picks.map((x, k) => <i key={x.href} className={k === i % n ? 'is-on' : ''} />)}
        </span>
      )}
    </Link>
  );
}

/** One gift tile, turning through its pictures three at a time; each tile on its own beat. */
function GiftTile({ t, n, awake }) {
  const sets = [];
  for (let k = 0; k < t.images.length; k += 3) if (t.images.length - k >= 3 || k === 0) sets.push(t.images.slice(k, k + 3));
  const [i, setI] = useState(0);
  const m = sets.length;
  useEffect(() => {
    if (m < 2 || !awake || reducedMotion()) return undefined;
    let t2 = null;
    const t1 = window.setTimeout(() => {
      t2 = window.setInterval(() => { if (!document.hidden) setI((v) => (v + 1) % m); }, TILE_EVERY_MS);
    }, n * 450);
    return () => { window.clearTimeout(t1); if (t2) window.clearInterval(t2); };
  }, [m, n, awake]);
  useEffect(() => { if (m > 1) sets[(i + 1) % m].forEach((src) => { const img = new Image(); img.src = smallPhoto(src, 96); }); }, [i, m]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Link to={t.href} className="sora-xmas__tile" style={{ '--n': n + 1 }}>
      <span className="sora-xmas__tname">{t.title}</span>
      {/* One line: the biggest real discount in the tile when there is one, else its starting price. */}
      {t.upTo > 0
        ? <span className="sora-xmas__badge">Up to <b>{t.upTo}%</b> off</span>
        : <span className="sora-xmas__from">From {rupees(t.from)}</span>}
      <span key={i} className="sora-xmas__pile">
        {sets[i % m].map((src, k) => <img key={src} src={smallPhoto(src, 96)} alt="" width="96" height="96" decoding="async" style={{ '--k': k }} />)}
      </span>
    </Link>
  );
}

/** The gift rail moves on by one card every 1.5 s (owner, 2026-12-07), back to the start at the end;
 * it holds while a finger or the pointer is on it, while it is off screen, and under reduced motion. */
function useAutoRail(ref, awake, count, onLap) {
  const [hold, setHold] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || count < 2 || hold || !awake || reducedMotion()) return undefined;
    const t = window.setInterval(() => {
      if (document.hidden) return;
      const card = el.querySelector('li');
      const step = card ? card.getBoundingClientRect().width + parseFloat(getComputedStyle(el).columnGap || '12') : 160;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      // Round the end: a fresh random mix of gifts from the start (owner, 2026-12-07: "change hoti rehni chahiye").
      if (atEnd) { el.scrollTo({ left: 0 }); if (onLap) onLap(); return; }
      el.scrollTo({ left: el.scrollLeft + step, behavior: 'smooth' });
    }, RAIL_EVERY_MS);
    return () => window.clearInterval(t);
  }, [ref, awake, count, hold, onLap]);
  const on = () => setHold(true);
  const off = () => setHold(false);
  return { onPointerEnter: on, onPointerLeave: off, onTouchStart: on, onTouchEnd: () => window.setTimeout(off, 2500), onFocus: on, onBlur: off };
}

function useAwake() {
  const ref = useRef(null);
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver !== 'function') return undefined;
    const io = new IntersectionObserver(([e]) => setAwake(e.isIntersecting), { rootMargin: '80px 0px' });
    io.observe(el);
    return () => io.disconnect();
  });
  return [ref, awake];
}

/** shop: undefined while loading (placeholders drawn), else { picks, tiles, rail }. s: the editable words. */
export default function ChristmasShop({ shop, s }) {
  const [ref, awake] = useAwake();
  const railRef = useRef(null);
  const loading = shop === undefined || shop === null;
  const tiles = loading ? [] : shop.tiles;
  const picks = loading ? [] : shop.picks;
  // The rail: every gift ≤ ₹999 on the site, mixed at random (useGiftRail); the panel's own rail until it loads.
  const [pool, again] = useGiftRail(wellnessProducts);
  const rail = loading ? [] : (pool && pool.length >= 4 ? pool : shop.rail);
  const railHold = useAutoRail(railRef, awake, rail.length, pool && pool.length >= 4 ? again : null);
  return (
    <section ref={ref} className={`sora-xmas${awake ? '' : ' is-asleep'}`} aria-label="Christmas gifts">
      <div className="sora-xmas__snow" aria-hidden="true">
        {SNOW.map(([x, sz, d, delay, drift], k) => (
          <i key={k} style={{ '--x': `${x}%`, '--s': `${sz}px`, '--d': `${d}s`, '--delay': `-${delay}s`, '--drift': `${drift}px` }} />
        ))}
      </div>
      <div className="sora-xmas__deco" aria-hidden="true">
        <Holly />
        <Holly flip />
        {BAUBLES.map(([x, len, d, delay, tone], k) => (
          <span key={k} className="sora-xmas__orn" style={{ '--x': `${x}%`, '--len': `${len}px`, '--d': `${d}s`, '--delay': `-${delay}s` }}><Bauble tone={tone} /></span>
        ))}
        <span className="sora-xmas__sky"><Sleigh /></span>
        {TWINKLES.map(([x, y, sz, delay], k) => (
          <span key={k} className="sora-xmas__twinkle" style={{ '--x': `${x}%`, '--y': `${y}%`, '--s': `${sz}px`, '--delay': `${delay}s` }} />
        ))}
      </div>
      <div className="sora-xmas__in">
        <div className="sora-xmas__head">
          {s.kicker && <p className="sora-xmas__kicker"><span aria-hidden="true">✦</span> {s.kicker} <span aria-hidden="true">✦</span></p>}
          <h2 className="sora-xmas__title">{s.title}</h2>
          {s.text && <p className="sora-xmas__sub">{s.text}</p>}
        </div>
        <div className="sora-xmas__gridwrap">
        <Santa className="sora-xmas__santa--peek" />
        <div className={`sora-xmas__grid${picks.length || loading ? '' : ' sora-xmas__grid--nopick'}`} aria-busy={loading || undefined}>
          {loading && [0, 1, 2, 3, 4, 5, 6, 7].map((k) => <span key={k} className={`sora-xmas__ghost${k === 0 ? ' sora-xmas__ghost--pick' : ''}`} aria-hidden="true" />)}
          {picks.length > 0 && <GiftPick picks={picks} />}
          {tiles.map((t, n) => <GiftTile key={t.id} t={t} n={n} awake={awake} />)}
          {!loading && tiles.length === 7 && (
            <Link to="/fashion/winter" className="sora-xmas__more">
              <b>The winter edit</b>
              <span>Every jacket, shawl and muffler in one place</span>
              <i>Shop now ›</i>
            </Link>
          )}
        </div>
        </div>
        <Ribbon />
        {rail.length > 0 && (
          <div className="sora-xmas__rail">
            <div className="sora-xmas__railhead">
              <h3 className="sora-xmas__railtitle">{s.railTitle}</h3>
              <Link to="/gifts" className="sora-xmas__seeall">See all gifts <span aria-hidden="true">›</span></Link>
            </div>
            <ul className="sora-xmas__cards" ref={railRef} {...railHold}>
              {rail.map((p, k) => (
                <li key={p.key} style={{ '--k': Math.min(k, 6) }}>
                  <Link to={p.href} className="sora-xmas__card">
                    <span className="sora-xmas__cimg"><img src={smallPhoto(p.image, 180)} alt="" width="180" height="180" loading="lazy" decoding="async" /></span>
                    <span className="sora-xmas__cname">{short(p.name)}</span>
                    {p.off > 0 && <span className="sora-xmas__coff">{p.off}% OFF</span>}
                    <span className="sora-xmas__cprice"><b>{rupees(p.price)}</b>{p.mrp > 0 && <s aria-label={`MRP ${rupees(p.mrp)}`}>{rupees(p.mrp)}</s>}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
