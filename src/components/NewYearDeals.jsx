import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useWinterDeals, HERO_EVERY_MS } from '../lib/winterDeals.js';
import { NEW_YEAR, newYearLine, newYearCountdown } from '../lib/newYear.js';
import { smallPhoto } from '../lib/productImageVariants.js';

// ============================================================
// The New Year band (owner, 2026-12-27). First: "christmas theme hta ke ab new year theme bnao achi si";
// then "make it beautiful … little bit snow on the products and change layout also of upper products";
// then, with a picture of an icy blue winter banner: "just like this use this colour and cute snowman and
// kids playing animation". So: a pale winter sky with soft clouds and bunting, snowy hills with pines, our
// own snowman holding a sparkler and waving, a child throwing snowballs, the year 2027 with snow on its
// numerals rolling over from 2026, a live countdown, light snowfall — and the deals as one New Year
// invitation and four admit-one tickets, each with fresh snow settled on top. All drawings are SORA's own.
// The deals are the live ones (lib/winterDeals.js): every number is the shop's own.
// Only transform and opacity move; the band sleeps off screen; nothing moves under reduced motion.
// ============================================================
const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const pad = (n) => String(n).padStart(2, '0');

// Snow, painted once on a sheet that slides down (one moving layer). White flakes with a cool rim so
// they read against a pale sky.
export const SHEET = 440;
export const SNOW_SHEET = Array.from({ length: 20 }, (_, k) => {
  const x = (k * 37 + 7) % 100; const s = 3 + ((k * 7 + 5) % 4);
  const y = Math.round(((k * 61 + x * 17) % 100) * (SHEET / 100));
  return `radial-gradient(circle at ${x}% ${y}px, #fff 0 ${(s * 0.45).toFixed(1)}px, rgba(150,190,225,.55) ${(s * 0.62).toFixed(1)}px, transparent ${(s * 0.9).toFixed(1)}px)`;
}).join(',');
// Bunting flags across the top, in turn: coral, gold, sky, mint.
export const FLAGS = 18;
// Pines on the far hill: [left %, size px].
export const PINES = Object.freeze([[3, 34], [9, 46], [15, 30], [84, 32], [90, 48], [96, 36]]);

const reducedMotion = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

function Bunting() {
  return (
    <div className="sora-ny__bunting" aria-hidden="true">
      <svg className="sora-ny__cord" viewBox="0 0 1000 40" preserveAspectRatio="none"><path d="M0 4 Q 250 34 500 8 T 1000 4" /></svg>
      {Array.from({ length: FLAGS }, (_, k) => {
        const t = (k + 0.5) / FLAGS;
        const y = t < 0.5 ? 4 + Math.sin(t * 2 * Math.PI) * 15 : 8 + Math.sin((t - 0.5) * 2 * Math.PI) * -9 + 4;
        return <i key={k} className={`sora-ny__flag sora-ny__flag--${k % 4}`} style={{ '--x': `${(t * 100).toFixed(2)}%`, '--y': `${Math.max(3, y).toFixed(1)}px`, '--k': k }} />;
      })}
    </div>
  );
}

function Pine({ size, x }) {
  return (
    <svg className="sora-ny__pine" viewBox="0 0 40 56" style={{ '--x': `${x}%`, '--s': `${size}px` }} aria-hidden="true">
      <path d="M20 2 L34 22 H27 L37 38 H28 L38 52 H2 L12 38 H3 L13 22 H6 Z" fill="#9CC6E3" />
      <path d="M20 2 L28 13 Q24 15 20 12 Q16 15 12 13 Z M13 22 L27 22 L31 28 Q25 30 20 27 Q15 30 9 28 Z M12 38 L28 38 L32 44 Q26 46 20 43 Q14 46 8 44 Z" fill="#fff" />
      <rect x="17.5" y="52" width="5" height="4" fill="#8DAFCB" />
    </svg>
  );
}

/** Our snowman: a top hat with a gold band, a coral scarf, a sparkler in one twig hand, the other waving. */
function Snowman() {
  return (
    <svg className="sora-ny__snowman" viewBox="0 0 120 160" aria-hidden="true">
      <defs>
        <radialGradient id="ny-snowball" cx=".38" cy=".32" r=".75"><stop offset=".55" stopColor="#FFFFFF" /><stop offset="1" stopColor="#D3E6F5" /></radialGradient>
      </defs>
      <ellipse cx="60" cy="152" rx="40" ry="6" fill="rgba(70,120,170,.18)" />
      <g className="sora-ny__sm-body">
        <circle cx="60" cy="118" r="32" fill="url(#ny-snowball)" />
        <circle cx="60" cy="76" r="24" fill="url(#ny-snowball)" />
        <path d="M38 72 L15 58 M22 62.5 L17 52" stroke="#7A4B2A" strokeWidth="3" strokeLinecap="round" fill="none" />
        {/* The sparkler in the left hand. */}
        <path d="M16 57 L8 37" stroke="#8E8E9A" strokeWidth="1.6" strokeLinecap="round" />
        <g className="sora-ny__spark">
          <path d="M8 26 L9.6 33 L16 35 L9.6 37 L8 44 L6.4 37 L0 35 L6.4 33 Z" fill="#FFD66B" />
          <circle cx="8" cy="35" r="2.6" fill="#FFF6D8" />
          <circle cx="15" cy="27" r="1.1" fill="#FFC94D" /><circle cx="1" cy="28" r="1" fill="#FFE29A" /><circle cx="14" cy="43" r="1" fill="#FFE29A" />
        </g>
        <g className="sora-ny__sm-wave"><path d="M82 72 L104 54 M97 59.5 L104 48" stroke="#7A4B2A" strokeWidth="3" strokeLinecap="round" fill="none" /></g>
        <circle cx="60" cy="68" r="2.4" fill="#2A3550" /><circle cx="60" cy="79" r="2.4" fill="#2A3550" />
        <circle cx="60" cy="106" r="3" fill="#2A3550" /><circle cx="60" cy="119" r="3" fill="#2A3550" />
        <circle cx="60" cy="40" r="19" fill="url(#ny-snowball)" />
        <path d="M41 54 Q60 65 79 54 L79 61 Q60 72 41 61 Z" fill="#E8505B" />
        <path d="M47 57 L47 64 M55 59.5 L55 66.5 M65 59.5 L65 66.5 M73 57 L73 64" stroke="#F3C350" strokeWidth="2" />
        <path d="M65 61 L71 84 L63 86 L58 63 Z" fill="#E8505B" />
        <path d="M64 85 L63 89 M67 84.5 L66.5 88.5 M70 84 L70.5 88" stroke="#E8505B" strokeWidth="1.4" strokeLinecap="round" />
        <g className="sora-ny__blink"><circle cx="53" cy="37" r="2.3" fill="#2A3550" /><circle cx="67" cy="37" r="2.3" fill="#2A3550" /></g>
        <ellipse cx="48.5" cy="44" rx="3.6" ry="2.3" fill="#F7A1B1" opacity=".8" /><ellipse cx="71.5" cy="44" rx="3.6" ry="2.3" fill="#F7A1B1" opacity=".8" />
        <path d="M60 40.5 L77 44 L60 46.5 Z" fill="#F28A2E" />
        <circle cx="53.5" cy="48.5" r="1.1" fill="#2A3550" /><circle cx="56.5" cy="50.6" r="1.1" fill="#2A3550" /><circle cx="60" cy="51.3" r="1.1" fill="#2A3550" /><circle cx="63.5" cy="50.6" r="1.1" fill="#2A3550" /><circle cx="66.5" cy="48.5" r="1.1" fill="#2A3550" />
        <g transform="rotate(-9 60 24)">
          <rect x="40" y="21" width="40" height="5" rx="2.5" fill="#1E2F55" />
          <rect x="46" y="1" width="28" height="22" rx="2.5" fill="#1E2F55" />
          <rect x="46" y="15" width="28" height="4.5" fill="#E3B55C" />
          <path d="M70 15 l3 -5 l2 5 z" fill="#4BA36B" /><circle cx="71" cy="14.5" r="1.6" fill="#E8505B" />
        </g>
      </g>
    </svg>
  );
}

/** A child in a puffer coat and bobble hat, throwing snowballs. */
function Kid() {
  return (
    <svg className="sora-ny__kid" viewBox="0 0 100 150" aria-hidden="true">
      <ellipse cx="50" cy="145" rx="26" ry="5" fill="rgba(70,120,170,.18)" />
      <g className="sora-ny__kid-body">
        <rect x="38" y="110" width="9" height="24" rx="4.5" fill="#56658A" /><rect x="53" y="110" width="9" height="24" rx="4.5" fill="#56658A" />
        <ellipse cx="41" cy="136" rx="8.5" ry="5" fill="#5A3B33" /><ellipse cx="59" cy="136" rx="8.5" ry="5" fill="#5A3B33" />
        <path d="M68 80 Q80 92 75 105" stroke="#F27DA0" strokeWidth="10" strokeLinecap="round" fill="none" />
        <circle cx="75" cy="107" r="5.5" fill="#2EA3A6" />
        <path d="M30 76 Q50 64 70 76 L75 116 Q50 125 25 116 Z" fill="#F27DA0" />
        <path d="M28.5 92 Q50 99 71.5 92 M27 106 Q50 113 73 106" stroke="#E2628A" strokeWidth="1.6" fill="none" />
        <path d="M50 72 L50 120" stroke="#E2628A" strokeWidth="1.4" />
        <rect x="35" y="66" width="30" height="7" rx="3.5" fill="#F4C542" /><path d="M58 70 L62 86 L56 87 L53 72 Z" fill="#F4C542" />
        <path d="M33 46 Q32 58 36 62 M67 46 Q68 58 64 62" stroke="#5A3A2A" strokeWidth="4" strokeLinecap="round" fill="none" />
        <circle cx="50" cy="52" r="17" fill="#F8D2B0" />
        <path d="M42 54 q3 -3.4 6 0 M52 54 q3 -3.4 6 0" stroke="#3A2A2A" strokeWidth="1.7" strokeLinecap="round" fill="none" />
        <ellipse cx="40.5" cy="59" rx="3.4" ry="2.2" fill="#F59AAE" opacity=".85" /><ellipse cx="59.5" cy="59" rx="3.4" ry="2.2" fill="#F59AAE" opacity=".85" />
        <path d="M46 61 Q50 67 54 61 Z" fill="#C2455E" />
        <g className="sora-ny__kid-hat">
          <path d="M32 49 Q33 28 50 27 Q67 28 68 49 Z" fill="#2EA3A6" />
          <rect x="31" y="44" width="38" height="8" rx="4" fill="#238C8F" />
          <path d="M37 44 V52 M44 44 V52 M51 44 V52 M58 44 V52 M65 44 V52" stroke="#2EA3A6" strokeWidth="1.2" />
          <circle className="sora-ny__pom" cx="50" cy="25" r="6.5" fill="#fff" />
        </g>
        <g className="sora-ny__kid-arm">
          <path d="M33 79 Q22 70 19 58" stroke="#F27DA0" strokeWidth="10" strokeLinecap="round" fill="none" />
          <circle cx="18.5" cy="56" r="5.5" fill="#2EA3A6" />
          <circle className="sora-ny__inhand" cx="16" cy="51" r="5.5" fill="#fff" stroke="#C7DCEE" strokeWidth="1.2" />
        </g>
      </g>
    </svg>
  );
}

/** The year, snow on its numerals, its last digit rolling over from the old year once when the band appears. */
function Year({ year }) {
  const y = String(year); const prev = String(year - 1);
  return (
    <span className="sora-ny__year" aria-label={y}>
      {y.slice(0, 3).split('').map((c, k) => <span key={k} className="sora-ny__digit" aria-hidden="true">{c}</span>)}
      <span className="sora-ny__roll" aria-hidden="true"><span className="sora-ny__rollin"><span className="sora-ny__digit">{prev[3]}</span><span className="sora-ny__digit">{y[3]}</span></span></span>
    </span>
  );
}

function Countdown({ year }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(t); }, []);
  const c = newYearCountdown(now, year);
  if (!c) return <p className="sora-ny__line">{newYearLine(now, year).text}</p>;
  return (
    <div className="sora-ny__count" role="timer" aria-label={`${c.d} days ${c.h} hours ${c.m} minutes to ${year}`}>
      <span className="sora-ny__cells" aria-hidden="true">
        <span className="sora-ny__cell"><b>{pad(c.d)}</b><small>Days</small></span><i>:</i>
        <span className="sora-ny__cell"><b>{pad(c.h)}</b><small>Hrs</small></span><i>:</i>
        <span className="sora-ny__cell"><b>{pad(c.m)}</b><small>Mins</small></span>
      </span>
    </div>
  );
}

/** The deal of the moment as a New Year invitation, turning through the deals. */
function Invitation({ heroes, year }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = heroes.length;
  useEffect(() => {
    if (n < 2 || paused || reducedMotion()) return undefined;
    const t = window.setInterval(() => { if (!document.hidden) setI((v) => (v + 1) % n); }, HERO_EVERY_MS * 2);
    return () => window.clearInterval(t);
  }, [n, paused]);
  useEffect(() => { if (n > 1) { const img = new Image(); img.src = smallPhoto(heroes[(i + 1) % n].image, 320); } }, [i, n, heroes]);
  const h = heroes[i % n];
  return (
    <Link to={h.href} className="sora-ny__invite sora-ny__snowy"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <span className="sora-ny__ribbon" aria-hidden="true"><span>New Year deal</span></span>
      <span key={i} className="sora-ny__invitein">
        <span className="sora-ny__inviteimg">
          <img src={smallPhoto(h.image, 320)} alt="" width="320" height="320" decoding="async" />
          <span className="sora-ny__save">{h.off}% off</span>
        </span>
        <span className="sora-ny__invitebody">
          <span className="sora-ny__eyebrow">Start {year} with</span>
          <span className="sora-ny__name">{h.name.split(' - ')[0]}</span>
          <span className="sora-ny__prices">
            <strong className="sora-ny__price">{rupees(h.price)}</strong>
            <s className="sora-ny__mrp" aria-label={`MRP ${rupees(h.mrp)}`}>{rupees(h.mrp)}</s>
          </span>
          <span className="sora-ny__cta">Shop now <span aria-hidden="true">→</span></span>
          {n > 1 && (
            <span className="sora-ny__dots" aria-hidden="true">
              {heroes.map((x, k) => <i key={x.href} className={k === i % n ? 'is-on' : ''} />)}
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}

/**
 * The products inside a ticket, one after another (owner, 2026-12-27: "ek ke baad ek product ate rhne chahiye and
 * thode bade show ho"): a big arched window of snow-frosted glass, the next product sliding in every 2.6 s, each
 * ticket a little after the one before so they don't all turn at once. Holds while off screen, while the tab is
 * hidden, under a finger or pointer, and for reduced motion.
 */
export const SHOW_EVERY_MS = 2600;
function TicketShow({ pics, awake, n }) {
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const count = pics.length;
  useEffect(() => {
    if (count < 2 || !awake || hold || reducedMotion()) return undefined;
    let t = 0;
    const start = window.setTimeout(() => {
      setI((v) => (v + 1) % count);
      t = window.setInterval(() => { if (!document.hidden) setI((v) => (v + 1) % count); }, SHOW_EVERY_MS);
    }, SHOW_EVERY_MS + n * 650);
    return () => { window.clearTimeout(start); window.clearInterval(t); };
  }, [count, awake, hold, n]);
  const prev = (i - 1 + count) % count;
  return (
    <span className="sora-ny__show" onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} onTouchStart={() => setHold(true)} onTouchEnd={() => window.setTimeout(() => setHold(false), 2500)}>
      <span className="sora-ny__window">
        {pics.map((src, k) => (
          <img key={src} src={smallPhoto(src, 240)} alt="" width="240" height="240" loading={k < 2 ? 'eager' : 'lazy'} decoding="async"
            className={k === i ? 'is-on' : k === prev && count > 1 ? 'is-out' : ''} />
        ))}
        <span className="sora-ny__frost" aria-hidden="true" />
      </span>
      {count > 1 && <span className="sora-ny__showdots" aria-hidden="true">{pics.map((src, k) => <i key={src} className={k === i ? 'is-on' : ''} />)}</span>}
    </span>
  );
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
  }, []);
  return [ref, awake];
}

export default function NewYearDeals() {
  const deals = useWinterDeals();
  const [ref, awake] = useAwake();
  const year = NEW_YEAR.year;
  if (deals === null) return null;
  const loading = deals === undefined;
  const tiles = loading ? [] : deals.tiles;
  const heroes = loading ? [] : deals.heroes?.length ? deals.heroes : deals.hero ? [deals.hero] : [];
  return (
    <section ref={ref} className={`sora-ny${awake ? '' : ' is-asleep'}`} aria-label={`Happy New Year ${year} deals`}>
      <div className="sora-ny__scene">
        <div className="sora-ny__sky" aria-hidden="true">
          <span className="sora-ny__sun" />
          <span className="sora-ny__cloud sora-ny__cloud--a" /><span className="sora-ny__cloud sora-ny__cloud--b" /><span className="sora-ny__cloud sora-ny__cloud--c" />
          <span className="sora-ny__bird sora-ny__bird--a"><svg viewBox="0 0 24 10"><path d="M1 7 Q6 1 12 6 Q18 1 23 7" /></svg></span>
          <span className="sora-ny__bird sora-ny__bird--b"><svg viewBox="0 0 24 10"><path d="M1 7 Q6 1 12 6 Q18 1 23 7" /></svg></span>
        </div>
        <Bunting />
        {/* Ruby's own touches (shown only by the Ruby member sheet, member-ruby.css): a hanging emerald and a crest line. */}
        <span className="sora-ny__gem" aria-hidden="true"><i className="sora-ny__gemchain" />
          <svg viewBox="0 0 40 48"><defs><linearGradient id="ny-em" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7FE3B5" /><stop offset=".5" stopColor="#1D8A5C" /><stop offset="1" stopColor="#0B4A30" /></linearGradient></defs>
            <path d="M20 2 L37 16 L20 46 L3 16 Z" fill="url(#ny-em)" stroke="#E9B08A" strokeWidth="1.6" />
            <path d="M3 16 H37 M12 16 L20 2 L28 16 M12 16 L20 46 L28 16" stroke="rgba(255,255,255,.45)" strokeWidth=".9" fill="none" />
            <path d="M9 13 L15 8" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity=".85" />
          </svg>
        </span>
        <header className="sora-ny__head">
          <span className="sora-ny__kicker"><i />SORA LIFESTYLE<i /></span>
          <span className="sora-ny__crest" aria-hidden="true"><svg viewBox="0 0 24 16"><path d="M2 14 L4 4 L9 9 L12 2 L15 9 L20 4 L22 14 Z" /></svg>Ruby member<svg viewBox="0 0 24 16"><path d="M2 14 L4 4 L9 9 L12 2 L15 9 L20 4 L22 14 Z" /></svg></span>
          <h2 className="sora-ny__title">
            <span className="sora-ny__happy">Happy New Year</span>
            <Year year={year} />
          </h2>
          <Countdown year={year} />
        </header>
        <div className="sora-ny__land" aria-hidden="true">
          {PINES.map(([x, s], k) => <Pine key={k} x={x} size={s} />)}
          <svg className="sora-ny__hill sora-ny__hill--back" viewBox="0 0 1000 100" preserveAspectRatio="none"><path d="M0 40 C 120 10, 260 12, 380 38 S 620 70, 760 34 S 930 8, 1000 26 V100 H0 Z" /></svg>
          <span className="sora-ny__actor sora-ny__actor--snowman"><Snowman /></span>
          <span className="sora-ny__actor sora-ny__actor--kid"><Kid /><i className="sora-ny__flyball" /><i className="sora-ny__poof" /></span>
          <svg className="sora-ny__hill sora-ny__hill--front" viewBox="0 0 1000 100" preserveAspectRatio="none"><path d="M0 58 C 140 40, 300 44, 450 60 S 760 74, 1000 52 V100 H0 Z" /><path className="sora-ny__hill-edge" d="M0 58 C 140 40, 300 44, 450 60 S 760 74, 1000 52" /></svg>
        </div>
      </div>
      <span className="sora-ny__fall" aria-hidden="true"><b style={{ backgroundImage: SNOW_SHEET, '--h': `${SHEET}px` }} /></span>
      <div className="sora-ny__in">
        {/* One row (2026-12-27, owner: "page bohut lamba ho rha hai"): the invitation and the four tickets side by side,
            a swipeable row on a phone, five across on a wide screen, so the band stays short. */}
        <div className={`sora-ny__row${heroes.length || loading ? '' : ' sora-ny__row--nohero'}`} aria-busy={loading || undefined}>
          {loading && [0, 1, 2, 3, 4].map((k) => <span key={k} className={`sora-ny__ghost${k === 0 ? ' sora-ny__ghost--invite' : ''}`} aria-hidden="true" />)}
          {heroes.length > 0 && <Invitation heroes={heroes} year={year} />}
          {tiles.map((t, n) => (
            <Link key={t.id} to={t.href} className="sora-ny__ticket sora-ny__snowy">
              <span className="sora-ny__tickettop">
                <span className="sora-ny__tname">{t.title}</span>
                {t.upTo > 0
                  ? <span className="sora-ny__off"><small>Up to</small><b>{t.upTo}%</b><small>off</small></span>
                  : <span className="sora-ny__off sora-ny__off--pick"><b>Gift pick</b></span>}
              </span>
              <TicketShow pics={t.gallery?.length ? t.gallery : t.images} awake={awake} n={n} />
            </Link>
          ))}
        </div>
        <Link to="/gifts" className="sora-ny__all sora-ny__snowy">
          <span className="sora-ny__allbow" aria-hidden="true" />
          <span><b>Begin {year} beautifully</b><em>Gifts in wellness, care and winter wear</em></span>
          <span aria-hidden="true">›</span>
        </Link>
      </div>
    </section>
  );
}
