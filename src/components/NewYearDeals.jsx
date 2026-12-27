import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useWinterDeals, HERO_EVERY_MS } from '../lib/winterDeals.js';
import { NEW_YEAR, newYearLine } from '../lib/newYear.js';
import { smallPhoto } from '../lib/productImageVariants.js';

// ============================================================
// The New Year band (owner, 2026-12-27: "christmas theme hta ke ab new year theme bnao achi si").
// Midnight blue-black, champagne gold, the year in gold foil, a few stars that breathe, three
// quiet bursts of gold light and, on wide screens only, a slow fall of gold dust. The deals are
// the same live ones the winter band showed (lib/winterDeals.js): every number is the shop's own.
// Only transform and opacity move; the band sleeps off screen; nothing moves under reduced motion
// (new-year.css). Dates and the off switch live in lib/newYear.js.
// ============================================================
const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

// Stars: [left %, top %, size px, delay s]. Fixed, so the band is the same on every render.
export const NY_STARS = Object.freeze([[6, 18, 9, 0], [14, 58, 6, 1.4], [23, 12, 7, 2.1], [31, 40, 5, .7], [69, 14, 6, 1.1], [77, 46, 8, 2.6], [86, 20, 10, .4], [94, 62, 6, 1.8], [48, 8, 5, 3], [58, 30, 6, 2.3], [40, 66, 5, .9], [3, 80, 6, 2.8]]);
// Bursts of light: [left %, top %, size px, delay s].
export const NY_BURSTS = Object.freeze([[11, 20, 120, 0], [88, 16, 150, 2.4], [74, 52, 90, 4.6]]);
// Gold dust, painted once on a sheet that slides down (as the winter snow does): [left %, size px, seed].
export const NY_DUST = Object.freeze(Array.from({ length: 22 }, (_, k) => [(k * 41 + 7) % 100, 2 + (k % 3), k]));
export const DUST_SHEET = 460;
export function dustSheet(dots = NY_DUST) {
  return dots.map(([x, s, k]) => {
    const y = Math.round(((k * 61 + x * 17) % 100) * (DUST_SHEET / 100));
    const c = k % 3 === 0 ? '255,240,200' : '232,201,138';
    return `radial-gradient(circle at ${x}% ${y}px, rgba(${c},.95) 0 ${(s * 0.45).toFixed(1)}px, rgba(${c},.35) ${(s * 0.8).toFixed(1)}px, transparent ${(s * 1.2).toFixed(1)}px)`;
  }).join(',');
}
const wide = () => typeof window !== 'undefined' && window.innerWidth > 760;
const reducedMotion = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/** A burst of light: thin rays and a ring of points, drawn once; it only scales and fades. */
function Burst() {
  const rays = Array.from({ length: 16 }, (_, k) => {
    const a = (k / 16) * Math.PI * 2; const r1 = 14; const r2 = k % 2 ? 40 : 48;
    return <path key={k} d={`M${(50 + Math.cos(a) * r1).toFixed(1)} ${(50 + Math.sin(a) * r1).toFixed(1)} L${(50 + Math.cos(a) * r2).toFixed(1)} ${(50 + Math.sin(a) * r2).toFixed(1)}`} />;
  });
  const dots = Array.from({ length: 12 }, (_, k) => {
    const a = ((k + 0.5) / 12) * Math.PI * 2;
    return <circle key={k} cx={(50 + Math.cos(a) * 34).toFixed(1)} cy={(50 + Math.sin(a) * 34).toFixed(1)} r="1.4" />;
  });
  return <svg viewBox="0 0 100 100" aria-hidden="true">{rays}{dots}</svg>;
}

/** The four-point star used for sparkles. */
function Star() {
  return <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 0 C10.8 6.4 13.6 9.2 20 10 C13.6 10.8 10.8 13.6 10 20 C9.2 13.6 6.4 10.8 0 10 C6.4 9.2 9.2 6.4 10 0 Z" /></svg>;
}

/** The line under the heading, kept current once a minute. */
function useLine() {
  const [line, setLine] = useState(() => newYearLine());
  useEffect(() => {
    const t = window.setInterval(() => setLine(newYearLine()), 60000);
    return () => window.clearInterval(t);
  }, []);
  return line;
}

function HeroDeal({ heroes }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = heroes.length;
  useEffect(() => {
    if (n < 2 || paused || reducedMotion()) return undefined;
    const t = window.setInterval(() => { if (!document.hidden) setI((v) => (v + 1) % n); }, HERO_EVERY_MS * 2);
    return () => window.clearInterval(t);
  }, [n, paused]);
  useEffect(() => { if (n > 1) { const img = new Image(); img.src = smallPhoto(heroes[(i + 1) % n].image, 160); } }, [i, n, heroes]);
  const h = heroes[i % n];
  return (
    <Link to={h.href} className="sora-ny__hero"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <span className="sora-ny__eyebrow">New Year deal</span>
      <span key={i} className="sora-ny__heroin">
        <span className="sora-ny__heroimg">
          <img src={smallPhoto(h.image, 160)} alt="" width="160" height="160" decoding="async" />
          <span className="sora-ny__save">{h.off}% off</span>
        </span>
        <span className="sora-ny__name">{h.name.split(' - ')[0]}</span>
        <span className="sora-ny__prices">
          <strong className="sora-ny__price">{rupees(h.price)}</strong>
          <s className="sora-ny__mrp" aria-label={`MRP ${rupees(h.mrp)}`}>{rupees(h.mrp)}</s>
        </span>
      </span>
      {n > 1 && (
        <span className="sora-ny__dots" aria-hidden="true">
          {heroes.map((x, k) => <i key={x.href} className={k === i % n ? 'is-on' : ''} />)}
        </span>
      )}
    </Link>
  );
}

/** Asleep off screen, so the rest of the page scrolls at full speed. */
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
  const line = useLine();
  const year = String(NEW_YEAR.year);
  if (deals === null) return null;
  const loading = deals === undefined;
  const tiles = loading ? [] : deals.tiles;
  const heroes = loading ? [] : deals.heroes?.length ? deals.heroes : deals.hero ? [deals.hero] : [];
  return (
    <section ref={ref} className={`sora-ny${awake ? '' : ' is-asleep'}`} aria-label={`Happy New Year ${year} deals`}>
      <div className="sora-ny__sky" aria-hidden="true">
        <span className="sora-ny__glow" />
        {NY_BURSTS.map(([x, y, s, delay], k) => (
          <span key={k} className="sora-ny__burst" style={{ '--x': `${x}%`, '--y': `${y}%`, '--s': `${s}px`, '--delay': `${delay}s` }}><Burst /></span>
        ))}
        {NY_STARS.map(([x, y, s, delay], k) => (
          <span key={k} className="sora-ny__star" style={{ '--x': `${x}%`, '--y': `${y}%`, '--s': `${s}px`, '--delay': `${delay}s` }}><Star /></span>
        ))}
        {wide() && <span className="sora-ny__dust"><b style={{ backgroundImage: dustSheet(), '--h': `${DUST_SHEET}px` }} /></span>}
      </div>
      <div className="sora-ny__in">
        <header className="sora-ny__head">
          <span className="sora-ny__kicker"><i />SORA LIFE<i /></span>
          <h2 className="sora-ny__title">
            <span className="sora-ny__happy">Happy New Year</span>
            <span className="sora-ny__year" data-year={year}>{year}</span>
          </h2>
          <p className={`sora-ny__line sora-ny__line--${line.kind}`}>
            {line.kind === 'count' && <span className="sora-ny__pulse" aria-hidden="true" />}
            {line.kind === 'count' ? <>The countdown to {year} · <b>{line.text}</b></> : line.text}
          </p>
        </header>
        <div className={`sora-ny__grid${heroes.length || loading ? '' : ' sora-ny__grid--nohero'}`} aria-busy={loading || undefined}>
          {loading && [0, 1, 2, 3, 4].map((k) => <span key={k} className={`sora-ny__ghost${k === 0 ? ' sora-ny__ghost--hero' : ''}`} aria-hidden="true" />)}
          {heroes.length > 0 && <HeroDeal heroes={heroes} />}
          {tiles.map((t) => (
            <Link key={t.id} to={t.href} className="sora-ny__tile">
              {t.upTo > 0
                ? <span className="sora-ny__badge">Up to <b>{t.upTo}%</b> off</span>
                : <span className="sora-ny__badge sora-ny__badge--pick">Gift pick</span>}
              <span className="sora-ny__tname">{t.title}</span>
              <span className="sora-ny__pile">
                {t.images.map((src, k) => <img key={k} src={smallPhoto(src, 72)} alt="" width="72" height="72" loading="lazy" decoding="async" style={{ '--k': k }} />)}
              </span>
            </Link>
          ))}
        </div>
        <Link to="/gifts" className="sora-ny__all">
          <span><b>Begin {year} beautifully</b><em>Gifts in wellness, care and winter wear</em></span>
          <span aria-hidden="true">›</span>
        </Link>
      </div>
    </section>
  );
}
