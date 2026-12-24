import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useWinterDeals, HERO_EVERY_MS } from '../lib/winterDeals.js';
import { Sleigh, Hat } from './ChristmasShop.jsx';
import { smallPhoto } from '../lib/productImageVariants.js';

// ============================================================
// The winter band (owner, 2026-11-20). Night-blue; snow in three layers swaying in the
// wind, gusts sweeping across; the heading in round, knitted lettering with a striped
// muffler that wraps itself round it and keeps turning, its ends flapping; the hero tile
// turning through the deals every 1.5 s. Nothing moves for a shopper whose device asks
// for less motion (sora-ds.css). Every number comes from lib/winterDeals.js.
// ============================================================
const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

// Hanging ornaments (left %, string length px, swing seconds, delay s), twinkling stars
// (left %, top %, size px, delay s) and the pom-poms along the hem — round 25, 2026-11-20.
// Doubled (owner, 2026-12-07: "blue wali mein snow and santa clause add krdo and animations and effects double krdo").
export const ORNAMENTS = Object.freeze([[6, 34, 3.4, 0], [17, 18, 2.9, .6], [83, 22, 3.1, .3], [94, 38, 3.6, .9], [28, 12, 3.3, 1.2], [39, 26, 2.8, .2], [61, 16, 3.5, .7], [72, 30, 3, 1.4]]);
export const TWINKLES = Object.freeze([[12, 30, 10, 0], [30, 14, 7, 1.1], [70, 12, 8, .5], [88, 46, 9, 1.6], [50, 6, 6, 2.2], [4, 62, 7, .8], [22, 52, 8, 1.9], [44, 34, 6, .3], [58, 48, 9, 2.6], [78, 28, 7, 1.3], [96, 18, 6, .6], [36, 70, 8, 2.9]]);
export const POMPOMS = 24;

// Snow in three layers (round 27): far (tiny, slow), mid, near (big, soft, fast). Spread by a
// fixed rule, not Math.random, so the band is the same on every render:
// [left %, size px, fall seconds, delay s, wind drift px].
const layer = (n, size, secs, drift, seed) => Object.freeze(Array.from({ length: n }, (_, k) => [
  (k * 37 + seed * 11) % 100,
  size[0] + ((k * 7 + seed) % (size[1] - size[0] + 1)),
  secs[0] + ((k * 5 + seed) % (secs[1] - secs[0] + 1)),
  (k * 1.7 + seed) % secs[1],
  (k % 2 ? -1 : 1) * (drift[0] + ((k * 13) % (drift[1] - drift[0] + 1))),
]));
// Counts kept low for phones (2026-11-21, speed): enough to read as snowfall, no more.
export const FAR_FLAKES = layer(24, [2, 3], [13, 18], [10, 30], 3);
export const FLAKES = layer(26, [4, 7], [9, 13], [20, 50], 5);
export const NEAR_FLAKES = layer(10, [9, 13], [6, 8], [40, 80], 7);
// Gusts of wind: [top %, seconds, delay s, curl].
export const GUSTS = Object.freeze([[18, 4.5, 0, 1], [46, 5.5, 1.8, -1], [70, 5, 3.2, 1], [32, 6, 4.4, -1]]);

function Flake() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className="sora-winter__star">
      <path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M12 2l-2 2.5M12 2l2 2.5M12 22l-2-2.5M12 22l2-2.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

// One sheet of snow per layer (2026-12-22, speed: "site lag kar rahi hai"). Sixty flakes each moving by themselves kept
// a phone's processor busy all the time. The same flakes are now painted once on a sheet that repeats every SHEET
// pixels, and only the sheet slides down: three moving things instead of sixty, and the snow looks the same.
export const SHEET = 420;
export function snowSheet(flakes) {
  return flakes.map(([x, s, d, delay]) => { const y = Math.round(((delay * 97 + x * 53 + d * 31) % 100) * (SHEET / 100)); const r = s / 2; return `radial-gradient(circle at ${x}% ${Math.min(SHEET - s, Math.max(s, y))}px, #fff 0 ${(r * 0.45).toFixed(1)}px, rgba(255,255,255,.55) ${(r * 0.8).toFixed(1)}px, transparent ${(r * 1.25).toFixed(1)}px)`; }).join(',');
}
// Not on phones (owner, 2026-12-24: "chahe to snow particles rok sakte ho"): the settled snow, Santa and the lights stay.
const snowing = () => typeof window === 'undefined' || window.innerWidth > 760;
function Snow({ flakes, className }) {
  if (!snowing()) return null;
  const secs = flakes.reduce((n, f) => n + f[2], 0) / flakes.length;
  return (
    <div className={`sora-winter__snow ${className}`} aria-hidden="true">
      <b style={{ backgroundImage: snowSheet(flakes), '--d': `${((secs * SHEET) / 760).toFixed(1)}s`, '--h': `${SHEET}px` }} />
    </div>
  );
}

function Wind() {
  // Gusts as small streaks sliding across (transform + opacity only: no repainting).
  return (
    <div className="sora-winter__wind" aria-hidden="true">
      {GUSTS.map(([top, d, delay, curl], k) => (
        <span key={k} style={{ '--top': `${top}%`, '--d': `${d}s`, '--delay': `${delay}s` }}>
          <svg viewBox="0 0 120 20" width="120" height="20"><path d={curl > 0 ? 'M2 12 C 30 2, 55 18, 80 9 S 112 4, 118 10' : 'M2 8 C 30 18, 55 2, 80 11 S 112 16, 118 10'} /></svg>
        </span>
      ))}
    </div>
  );
}

// The muffler (round 28, owner 2026-11-21: "muffler smoothly text ke andr bahr se slide kre"):
// a knitted band in a wave that threads through the letters — over one, under the next —
// slides in from the left, rests and ripples, then slides out to the right and comes again.
// Over/under is two copies of the band: one under the letters, one over them shown only in
// alternate columns, so as the band moves it goes in and out of the words.
const WAVE = 'M-6 104 Q 19 90 44 104 T 94 104 T 144 104 T 194 104 T 244 104 T 294 104 T 344 104 T 394 104 T 420 100';

/** One copy of the knitted band (static drawing; it moves as a whole layer — cheap to animate). */
function Band({ ends }) {
  return (
    <svg viewBox="0 26 400 106" aria-hidden="true" overflow="visible">
      <path d={WAVE} className="sora-muffler__base" />
      <path d={WAVE} className="sora-muffler__stripe" />
      <path d={WAVE} className="sora-muffler__knit" />
      {ends && (
        <>
          <path d="M-6 97 l-10 -3 M-6 101 l-11 -1 M-6 105 l-11 1 M-6 109 l-10 3" className="sora-muffler__fringe" />
          <path d="M420 93 l10 -4 M420 97 l11 -2 M420 101 l11 0 M420 105 l11 2" className="sora-muffler__fringe" />
        </>
      )}
    </svg>
  );
}

/**
 * The heading: big round lettering with a dark rim, a muffler threading through it.
 * Speed (2026-11-21, measured 11 fps on the homepage): three stacked layers instead of one
 * animated SVG — the band under the words, the words (never repainted), and the band over
 * them seen through fixed columns. Only whole layers slide, which the GPU does for free.
 */
function Title() {
  return (
    <h2 className="sora-winter__title" aria-label="Christmas deals">
      <span className="sora-muffler sora-muffler--under" aria-hidden="true"><span className="sora-muffler__slide"><Band ends /></span></span>
      <svg className="sora-winter__words" viewBox="0 26 400 106" aria-hidden="true" overflow="visible">
        <defs>
          {/* Smooth, solid gold with a metallic shine (owner, 2026-12-18: "font mein koi texture na ho, smooth plain, full
              yellow colour, metalic shine"): bands of light and shade across the letters, and a gloss that glints. */}
          <linearGradient id="sw-gold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFF6B8" />
            <stop offset=".32" stopColor="#FFD83A" />
            <stop offset=".5" stopColor="#F2B90E" />
            <stop offset=".62" stopColor="#FFE36A" />
            <stop offset=".82" stopColor="#E3A40C" />
            <stop offset="1" stopColor="#B97F06" />
          </linearGradient>
          <linearGradient id="sw-gloss" x1="0" y1="0" x2="1" y2=".35">
            <stop offset=".38" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset=".46" stopColor="#FFFFFF" stopOpacity=".95" />
            <stop offset=".54" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <text x="200" y="92" textAnchor="middle" textLength="384" lengthAdjust="spacingAndGlyphs" className="sora-winter__halo sora-winter__t15">christmas deals</text>
        <text x="200" y="92" textAnchor="middle" textLength="384" lengthAdjust="spacingAndGlyphs" className="sora-winter__puff sora-winter__t15 sora-winter__gold" fill="url(#sw-gold)">christmas deals</text>
        <text x="200" y="92" textAnchor="middle" textLength="384" lengthAdjust="spacingAndGlyphs" className="sora-winter__puff sora-winter__t15 sora-winter__gloss" fill="url(#sw-gloss)">christmas deals</text>
      </svg>
      <span className="sora-muffler sora-muffler--over" aria-hidden="true"><span className="sora-muffler__slide"><Band /></span></span>
    </h2>
  );
}

// ============================================================
// Round 74 (owner, 2026-12-08: "jo theme hai na usme snow giri hui add kro and christmas ki chije"):
// settled snow — a snowy eave with icicles along the top, thick drifts with drips on every tile and the
// edit link, and a snowbank at the foot — and Christmas things: a decorated tree with its star, presents, a snowman who waves, a candy cane and a second little tree.
// All our own drawings; only transform and opacity move; asleep off screen; still under reduced motion.
// ============================================================
// The fairy lights under the eave were taken out the same night (owner, 2026-12-08: "colourful lights htao").

// The drawn tree gave way to our 3D render (/img/3d/xmas-tree.webp), 2026-12-18.

/** Presents under the tree. */
function Gifts({ className = '' }) {
  return (
    <svg className={`sora-winter__gifts ${className}`} viewBox="0 0 64 44" aria-hidden="true">
      <g className="sora-winter__gift">
        <rect x="2" y="18" width="30" height="24" rx="2" fill="#D93A42" />
        <rect x="14" y="18" width="6" height="24" fill="#F2C14E" /><rect x="2" y="27" width="30" height="5" fill="#F2C14E" />
        <path d="M17 18 c-8 -8 -14 -2 -8 1 z M17 18 c8 -8 14 -2 8 1 z" fill="#F7D35C" />
        <rect x="2" y="17" width="30" height="3" rx="1.5" fill="#fff" />
      </g>
      <g className="sora-winter__gift sora-winter__gift--b">
        <rect x="34" y="24" width="26" height="18" rx="2" fill="#2F6FD6" />
        <rect x="44" y="24" width="5" height="18" fill="#fff" /><rect x="34" y="31" width="26" height="4" fill="#fff" />
        <path d="M46.5 24 c-6 -7 -11 -1 -6 1 z M46.5 24 c6 -7 11 -1 6 1 z" fill="#fff" />
      </g>
      <g className="sora-winter__gift sora-winter__gift--c">
        <rect x="24" y="4" width="16" height="13" rx="1.5" fill="#1F8A57" />
        <rect x="30" y="4" width="4" height="13" fill="#E5484D" />
        <path d="M32 4 c-4 -5 -8 -1 -4 1 z M32 4 c4 -5 8 -1 4 1 z" fill="#E5484D" />
      </g>
    </svg>
  );
}

/** A snowman in a scarf and top hat, waving a stick arm. */
function Snowman({ className = '' }) {
  return (
    <svg className={`sora-winter__snowman ${className}`} viewBox="0 0 56 74" aria-hidden="true">
      <path d="M14 44 L3 34 M8 39 l-4 1" stroke="#6B4425" strokeWidth="2" strokeLinecap="round" fill="none" />
      <g className="sora-winter__wave"><path d="M42 44 L53 32 M48 38 l4 1" stroke="#6B4425" strokeWidth="2" strokeLinecap="round" fill="none" /></g>
      <circle cx="28" cy="57" r="16" fill="#fff" /><circle cx="28" cy="57" r="16" fill="none" stroke="#C9DAF2" strokeWidth="1.5" />
      <circle cx="28" cy="34" r="11.5" fill="#fff" /><circle cx="28" cy="34" r="11.5" fill="none" stroke="#C9DAF2" strokeWidth="1.5" />
      <circle cx="28" cy="51" r="1.7" fill="#1F2937" /><circle cx="28" cy="58" r="1.7" fill="#1F2937" /><circle cx="28" cy="65" r="1.7" fill="#1F2937" />
      <path d="M17 41 Q28 47 39 41 L39 45 Q28 51 17 45 Z" fill="#D93A42" /><path d="M33 45 l2 10 4 -1 -2 -10 z" fill="#D93A42" />
      <path d="M17 42.5 Q28 48.5 39 42.5" stroke="#fff" strokeWidth="1" strokeDasharray="2 2" fill="none" />
      <circle cx="24" cy="32" r="1.5" fill="#1F2937" /><circle cx="32" cy="32" r="1.5" fill="#1F2937" />
      <path d="M28 35 l9 2 -9 1.6 z" fill="#F08A24" />
      <path d="M23.5 39 q4.5 2.6 9 0" stroke="#1F2937" strokeWidth="1.1" strokeLinecap="round" fill="none" />
      <rect x="15" y="22" width="26" height="3.5" rx="1.5" fill="#1F2937" />
      <rect x="19" y="8" width="18" height="15" rx="1.5" fill="#1F2937" /><rect x="19" y="18" width="18" height="3" fill="#D93A42" />
    </svg>
  );
}

function CandyCane({ className = '' }) {
  return (
    <svg className={`sora-winter__cane ${className}`} viewBox="0 0 24 56" aria-hidden="true">
      <path d="M8 54 V16 a8 8 0 0 1 16 0 v3" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M8 54 V16 a8 8 0 0 1 16 0 v3" stroke="#E5484D" strokeWidth="6" strokeDasharray="4 5" fill="none" />
    </svg>
  );
}

// Glints on the snowbank: [left %, bottom px, delay s].
export const GLINTS = Object.freeze([[18, 10, 0], [36, 6, 1.2], [52, 12, .6], [64, 5, 1.9], [80, 9, .9], [93, 4, 2.4]]);

/** The snowbank at the band's foot, with the tree, presents, snowman and candy cane standing in it. */
function Ground() {
  return (
    <div className="sora-winter__ground" aria-hidden="true">
      <svg className="sora-winter__bank sora-winter__bank--back" viewBox="0 0 400 40" preserveAspectRatio="none">
        <path d="M0 16 C 28 4, 62 6, 92 15 S 152 26, 192 13 S 262 2, 302 13 S 372 23, 400 10 V40 H0 Z" fill="#CFE0F7" />
      </svg>
      <img className="sora-winter__tree3d sora-winter__tree--a" src="/public/img/3d/xmas-tree.webp" alt="" width="249" height="360" loading="lazy" decoding="async" />
      <Gifts />
      <img className="sora-winter__tree3d sora-winter__tree--b" src="/public/img/3d/xmas-tree.webp" alt="" width="249" height="360" loading="lazy" decoding="async" />
      <CandyCane className="sora-winter__cane--a" />
      <CandyCane className="sora-winter__cane--b" />
      <Gifts className="sora-winter__gifts--b" />
      <Snowman />
      <svg className="sora-winter__bank sora-winter__bank--front" viewBox="0 0 400 40" preserveAspectRatio="none">
        <path d="M0 26 C 34 15, 74 17, 116 24 S 198 34, 242 22 S 330 12, 400 24 V40 H0 Z" fill="#fff" />
        <path d="M0 26 C 34 15, 74 17, 116 24 S 198 34, 242 22 S 330 12, 400 24" fill="none" stroke="#E3EDFB" strokeWidth="2" />
      </svg>
      {GLINTS.map(([x, b, delay], k) => <i key={k} className="sora-winter__glint" style={{ '--x': `${x}%`, '--b': `${b}px`, '--delay': `${delay}s` }} />)}
    </div>
  );
}

const reducedMotion = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/** The hero tile, turning through the deals (owner: "har 1.5 second mein product change"). */
function HeroDeal({ heroes }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = heroes.length;
  useEffect(() => {
    if (n < 2 || paused || reducedMotion()) return undefined;
    const t = window.setInterval(() => { if (!document.hidden) setI((v) => (v + 1) % n); }, HERO_EVERY_MS);
    return () => window.clearInterval(t);
  }, [n, paused]);
  // The next picture is fetched ahead, so the change never shows an empty frame.
  useEffect(() => { if (n > 1) { const img = new Image(); img.src = smallPhoto(heroes[(i + 1) % n].image, 160); } }, [i, n, heroes]);
  const h = heroes[i % n];
  return (
    <Link to={h.href} className="sora-winter__hero" style={{ '--n': 0 }}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <Hat />
      <span className="sora-winter__eyebrow">Christmas deal</span>
      <span key={i} className="sora-winter__heroin">
        <s className="sora-winter__mrp" aria-label={`MRP ${rupees(h.mrp)}`}>{rupees(h.mrp)}</s>
        <strong className="sora-winter__price">{rupees(h.price)}</strong>
        <span className="sora-winter__name">{h.name.split(' - ')[0]}</span>
        <span className="sora-winter__heroimg">
          <img src={smallPhoto(h.image, 160)} alt="" width="160" height="160" decoding="async" />
          <span className="sora-winter__save">{h.off}% off</span>
        </span>
      </span>
      {n > 1 && (
        <span className="sora-winter__dots" aria-hidden="true">
          {heroes.map((x, k) => <i key={x.href} className={k === i % n ? 'is-on' : ''} />)}
        </span>
      )}
    </Link>
  );
}

/**
 * The band sleeps off screen (2026-11-21, speed): its animations pause once it has scrolled
 * out of view and wake when it comes back, so the rest of the page scrolls at full speed.
 */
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

export default function WinterDeals() {
  // Fashion (shawls, coats) and the wellness brands (BioSash, Mom's Trust, SkinInspired, Luxiyomart), 2026-12-18.
  const deals = useWinterDeals();
  const [ref, awake] = useAwake();
  // While the deals load (undefined) the band is drawn at once — heading, snow, tiles as
  // placeholders — so the page's largest paint does not wait on the catalogue (2026-11-21:
  // it waited 8.6 s on a slow phone). Out of season or nothing to show (null): no band.
  if (deals === null) return null;
  const loading = deals === undefined;
  const tiles = loading ? [] : deals.tiles;
  const heroes = loading ? [] : deals.heroes?.length ? deals.heroes : deals.hero ? [deals.hero] : [];
  return (
    <section ref={ref} className={`sora-winter sora-winter--snowy${awake ? '' : ' is-asleep'}`} aria-label="Christmas deals">
      <span className="sora-winter__eave" aria-hidden="true" />
      {/* A soft string of warm bulbs under the eave (owner, 2026-12-18: "halki fulki light bulbs"; warm white only,
          after "colourful lights htao" on 2026-12-08). Our render, tiled; the bulbs light in turn and the string sways (transform and opacity only). */}
      <span className="sora-winter__string" aria-hidden="true">{[0, 1, 2, 3].map((k) => <i key={k} style={{ '--k': k }} />)}</span>
      <Snow flakes={FAR_FLAKES} className="sora-winter__snow--far" />
      <Snow flakes={FLAKES} className="" />
      <Wind />
      <div className="sora-winter__deco" aria-hidden="true">
        {ORNAMENTS.map(([x, len, d, delay], k) => (
          <span key={k} className="sora-winter__orn" style={{ '--x': `${x}%`, '--len': `${len}px`, '--d': `${d}s`, '--delay': `-${delay}s` }}><Flake /></span>
        ))}
        <span className="sora-winter__sky"><Sleigh /></span>
        <span className="sora-winter__sky sora-winter__sky--2"><Sleigh /></span>
        {TWINKLES.map(([x, y, s, delay], k) => (
          <span key={k} className="sora-winter__twinkle" style={{ '--x': `${x}%`, '--y': `${y}%`, '--s': `${s}px`, '--delay': `${delay}s` }} />
        ))}
      </div>
      <div className="sora-winter__in">
        <div className="sora-winter__head">
          <Title />
          {/* Two 3D Santas on the heading (owner, 2026-12-18: "santa uspe overlap krdo and santa ka ek or 3d moving model
              doosri side"): ours, rendered in Blender — one standing, one waving (a 16-frame strip stepped by transform). */}
          <img className="sora-winter__santa sora-winter__santa--3d" src="/public/img/3d/xmas-santa.webp" alt="" width="267" height="320" decoding="async" />
          <span className="sora-winter__waver" aria-hidden="true"><img src="/public/img/3d/xmas-santa-wave.webp" alt="" width="2928" height="200" decoding="async" /></span>
        </div>
        <div className="sora-winter__gridwrap">
        <div className={`sora-winter__grid${heroes.length || loading ? '' : ' sora-winter__grid--nohero'}`} aria-busy={loading || undefined}>
          {loading && [0, 1, 2, 3, 4].map((k) => <span key={k} className={`sora-winter__ghost${k === 0 ? ' sora-winter__ghost--hero' : ''}`} aria-hidden="true" />)}
          {heroes.length > 0 && <HeroDeal heroes={heroes} />}
          {tiles.map((t, n) => (
            <Link key={t.id} to={t.href} className="sora-winter__tile" style={{ '--n': n + 1 }}>
              {t.upTo > 0
                ? <span className="sora-winter__badge"><span>Up to</span><b>{t.upTo}%<small>OFF</small></b></span>
                : <span className="sora-winter__badge sora-winter__badge--pick"><b>Gift pick</b></span>}
              <span className="sora-winter__tname">{t.title}</span>
              <span className="sora-winter__pile">
                {t.images.map((src, k) => <img key={k} src={smallPhoto(src, 72)} alt="" width="72" height="72" loading="lazy" decoding="async" style={{ '--k': k }} />)}
              </span>
            </Link>
          ))}
        </div>
        </div>
        <Link to="/gifts" className="sora-winter__all">
          <span><b>The Christmas gift shop</b> — wellness, care and winter wear in one place</span>
          <span aria-hidden="true">›</span>
        </Link>
      </div>
      <Snow flakes={NEAR_FLAKES} className="sora-winter__snow--near" />
      {/* The pom-pom hem (sora-winter__hem, round 25) gave way to the snowbank in round 74. */}
      <Ground />
    </section>
  );
}
