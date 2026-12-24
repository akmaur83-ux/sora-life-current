import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePopPool } from '../lib/popProducts.js';
import { money } from '../lib/format.js';
import { smallPhoto } from '../lib/productImageVariants.js';

/*
 * Real products popping up, one after another at random spots, inside a plate or banner (owner, 2026-12-19).
 * Decorative: the plate or banner around it is the link, so this layer is hidden from assistive technology and
 * takes no clicks. It loads its pool only when near the screen, runs only while on screen, and under
 * prefers-reduced-motion shows a few products standing still instead.
 *
 * slots: { m: [[x%, y%, sizePx], …], d: [[x%, y%, sizePx], …] } for phones and for 900px and wider;
 * mirror flips x for plates whose art sits on the left.
 */
const DESK = '(min-width: 900px)';
const LIFE_MS = 3400;
const EVERY_MS = 950;

function useMedia(query) {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(query).matches);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia(query); const sync = () => setOn(mq.matches);
    sync(); mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, [query]);
  return on;
}

export default function ProductPops({ pool = 'mixed', slots, mirror = false, tone = 'light', className = '' }) {
  const ref = useRef(null);
  const [near, setNear] = useState(false);
  const [visible, setVisible] = useState(false);
  const desk = useMedia(DESK);
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  const items = usePopPool(pool, near);
  const spots = (desk ? slots?.d : slots?.m) || [];
  const [shown, setShown] = useState([]);
  const cursor = useRef(0);
  const last = useRef(-1);
  const keyN = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setNear(true); setVisible(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { rootMargin: '600px 0px' });
    const vo = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.05 });
    io.observe(el); vo.observe(el);
    return () => { io.disconnect(); vo.disconnect(); };
  }, []);

  // A fresh slot table (phone ↔ desktop) starts empty.
  useEffect(() => { setShown([]); }, [spots.length]);

  useEffect(() => {
    if (!items?.length || !spots.length || reduced || !visible) return undefined;
    const fire = () => {
      let s = Math.floor(Math.random() * spots.length);
      if (s === last.current && spots.length > 1) s = (s + 1) % spots.length;
      last.current = s;
      const it = items[cursor.current % items.length]; cursor.current += 1; keyN.current += 1;
      const k = keyN.current;
      setShown((cur) => { const next = cur.slice(); next[s] = { it, k }; return next; });
      window.setTimeout(() => setShown((cur) => { if (cur[s]?.k !== k) return cur; const next = cur.slice(); next[s] = null; return next; }), LIFE_MS + 60);
    };
    fire();
    const t = window.setInterval(fire, EVERY_MS);
    return () => window.clearInterval(t);
  }, [items, spots.length, reduced, visible]);

  const still = reduced && items?.length ? spots.map((_, i) => ({ it: items[i % items.length], k: `r${i}` })) : null;
  const list = still || shown;

  return (
    <span ref={ref} className={`pp pp--${tone} ${className}`} aria-hidden="true">
      {spots.map(([x, y, size], i) => {
        const cell = list[i];
        if (!cell) return null;
        const { it, k } = cell;
        const off = it.mrp > it.price ? Math.round((1 - it.price / it.mrp) * 100) : 0;
        return (
          <span key={k} className={`pp__pop${still ? ' is-still' : ''}`}
            style={{ left: mirror ? `calc(${100 - x}% - ${size}px)` : `${x}%`, top: `${y}%`, '--pp': `${size}px`, '--tilt': `${((i * 7) % 13) - 6}deg` }}>
            <span className="pp__ring"><img src={smallPhoto(it.image, 160)} alt="" decoding="async" /></span>
            {off >= 5 && <i className="pp__off">−{off}%</i>}
            <b className="pp__price">{money(it.price)}</b>
          </span>
        );
      })}
    </span>
  );
}

/**
 * A slow parade of real products on sale (MRP above today's price), for the homepage offers block: picture, name,
 * today's price, the struck MRP and the saving worked out from the two. Each card links to its product. It pauses
 * on hover and focus, and stands still under prefers-reduced-motion. No products on sale: nothing at all.
 */
export function DealParade({ pool = 'offers', title = 'On sale right now', sale = true, n = 18, className = '' }) {
  const ref = useRef(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setNear(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '400px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const items = (usePopPool(pool, near, n) || []).filter((it) => it.href && (!sale || it.mrp > it.price));
  return (
    <div ref={ref} className={`dp ${className}`} aria-label={title} role="region">
      {items.length > 0 && (
        <>
          <p className="dp__label"><span className="dp__dot" aria-hidden="true" />{title}</p>
          <div className="dp__view">
            <ul className="dp__track" style={{ '--dp-n': items.length }}>
              {[...items, ...items].map((it, i) => {
                const off = it.mrp > it.price ? Math.round((1 - it.price / it.mrp) * 100) : 0;
                const dup = i >= items.length;
                return (
                  <li key={`${it.key}-${i}`} aria-hidden={dup || undefined}>
                    <Link to={it.href} className="dp__card" tabIndex={dup ? -1 : undefined}>
                      <span className="dp__img"><img src={smallPhoto(it.image, 160)} alt="" loading="lazy" decoding="async" />{off > 0 && <i>−{off}%</i>}</span>
                      <span className="dp__txt">
                        {it.brand && <small>{it.brand}</small>}
                        <span className="dp__name">{it.name}</span>
                        <span className="dp__price"><b>{money(it.price)}</b>{it.mrp > it.price && <s>{money(it.mrp)}</s>}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
