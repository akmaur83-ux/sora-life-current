import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { TIERS, TIER_ORDER, PERKS, TERM_MONTHS, fmt, fetchSeats } from '../lib/membership.js';
import ProductPops from './ProductPops.jsx';
import { DEFAULT_LADDER } from '../lib/creatorTiers.js';
import { EARN_WAYS } from '../lib/earnWays.js';
import { MARGIN_MIN } from '../lib/creatorStore.js';
import { pageMoving } from '../lib/motion.js';

/*
 * The two homepage promotions (owner, 2026-12-19: "membership wale ki ache se promotion kro and sora creator ki bhi").
 * Every figure comes from the same files the Membership and Creators pages use (TIERS, the default ladder,
 * EARN_WAYS, the store margin bounds), so the banners cannot drift from what those pages promise.
 * Live text only; the pictures are the Blender renders already in /img/3d.
 */
const IMG = '/public/img/3d';
const Spark = ({ className = '' }) => (
  <span className={`hp-spark ${className}`} aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M20 1c1.6 10.6 7.4 16.4 18 18-10.6 1.6-16.4 7.4-18 18-1.6-10.6-7.4-16.4-18-18C12.6 17.4 18.4 11.6 20 1z" /></svg></span>
);
const Arrow = () => <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" /></svg>;

/* Four highlights per tier, straight from the membership page's own lists: two from SORA Points, two from the next group. */
const highlights = (id) => {
  const g = PERKS[id] || [];
  return [...(g[0]?.[1] || []).slice(0, 2), ...(g[1]?.[1] || []).slice(0, 2)];
};
const CREATOR_POPS = { m: [[3, 3, 44], [83, 2, 44], [2, 22, 40], [85, 22, 42]], d: [[3, 6, 78], [36, 4, 74], [4, 70, 80], [35, 72, 82], [19, 84, 66]] };
const ROTATE_MS = 1500;

function useOnScreen(ref) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setOn(true); return undefined; }
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return on;
}

export function MemberPromo() {
  const ref = useRef(null);
  const onScreen = useOnScreen(ref);
  const [active, setActive] = useState(1);
  const [held, setHeld] = useState(false);
  const [chosen, setChosen] = useState(false);
  const [seats, setSeats] = useState(null);
  const [reduced, setReduced] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    setReduced(!!mq?.matches);
  }, []);
  useEffect(() => {
    if (!onScreen || held || chosen || reduced || open) return undefined;
    const t = window.setInterval(() => { if (!pageMoving()) setActive((i) => (i + 1) % TIER_ORDER.length); }, ROTATE_MS);
    return () => window.clearInterval(t);
  }, [onScreen, held, chosen, reduced, open]);
  useEffect(() => {
    if (!onScreen || seats) return;
    let live = true;
    fetchSeats().then((d) => { if (live && d) setSeats(d); });
    return () => { live = false; };
  }, [onScreen, seats]);

  const navigate = useNavigate();
  const id = TIER_ORDER[active];
  // A tap on a card peeking out from behind opens that card's page, not the front one's.
  const openCard = (e) => { const k = e.target.closest?.('[data-tier]')?.dataset.tier; if (!k || k === id || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); navigate(`/membership?tier=${k}`); };
  const t = TIERS[id];
  const left = seats?.[id]?.left;
  return (
    <section ref={ref} className={`hp hp--member hp--m-${id}`} aria-labelledby="hp-member-h"
      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <div className="hp__in">
        {TIER_ORDER.map((k) => <span key={k} className={`hp__bg hp__bg--${k}${k === id ? ' is-on' : ''}`} aria-hidden="true" />)}
        <Spark className="hp-s1" /><Spark className="hp-s2" /><Spark className="hp-s3" /><Spark className="hp-s4" />
        <div className="hp__copy">
          <p className="hp__eyebrow">SORA LIFESTYLE Membership · limited seats</p>
          <h2 id="hp-member-h" className="hp__h">Pay once. <em>Shop with points.</em></h2>
          <div className="hp__tabs" role="tablist" aria-label="Membership tiers">
            {TIER_ORDER.map((k, i) => (
              <button key={k} type="button" role="tab" aria-selected={k === id} aria-controls="hp-member-panel"
                className={`hp__tab hp__tab--${k}${k === id ? ' is-on' : ''}`} onClick={() => { setActive(i); setChosen(true); }}>
                <b>{TIERS[k].short || TIERS[k].name}</b><span>{TIERS[k].price}</span>
                {k === id && !chosen && !reduced && <i className="hp__timer" style={{ animationDuration: `${ROTATE_MS}ms` }} />}
              </button>
            ))}
          </div>
          <div id="hp-member-panel" role="tabpanel" className="hp__panel" key={id}>
            <p className="hp__tag">{t.tag}</p>
            <div className="hp__nums">
              <div><b>{t.price}</b><span>once, for {TERM_MONTHS} months</span></div>
              <div><b>{fmt(t.points)}</b><span>SORA Points</span></div>
              <div><b>{left != null ? fmt(left) : fmt(t.seats)}</b><span>{left != null ? `of ${fmt(t.seats)} seats left` : 'seats in all'}</span></div>
            </div>
            <button type="button" className={`hp__more${open ? ' is-open' : ''}`} aria-expanded={open} aria-controls="hp-member-perks"
              onClick={() => setOpen((o) => !o)}>
              {open ? 'Hide benefits' : `See ${t.name} benefits`}
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" /></svg>
            </button>
            {open && (
              <ul className="hp__perks" id="hp-member-perks">
                {highlights(id).map(([benefit, detail]) => <li key={benefit}><b>{benefit}</b><span>{detail}</span></li>)}
              </ul>
            )}
          </div>
          <Link to={`/membership?tier=${id}`} className="hp__cta">See {t.name} membership <Arrow /></Link>
          <p className="hp__fine">Applying is free. SORA Points can’t be withdrawn, transferred or exchanged for cash.</p>
        </div>
        <Link to={`/membership?tier=${id}`} className="hp__art hp__art--cards" tabIndex={-1} aria-hidden="true" onClick={openCard}>
          <span className="hp__aura" />
          {TIER_ORDER.map((k, i) => {
            const role = (i - active + TIER_ORDER.length) % TIER_ORDER.length;
            return (
              <span key={k} data-tier={k} className={`hp__mcard hp__mcard--${k} hp__mcard--r${role}`}>
                <img src={`${IMG}/metal-${k}.webp`} alt="" loading="lazy" decoding="async" />
                <span className="hp__glint" style={{ WebkitMaskImage: `url(${IMG}/metal-${k}.webp)`, maskImage: `url(${IMG}/metal-${k}.webp)` }} />
                <span className="hp__mcard-name">{TIERS[k].name}</span>
                <span className="hp__mcard-foot"><span>SORA LIFESTYLE · Member</span><span>One of {fmt(TIERS[k].seats)}</span></span>
              </span>
            );
          })}
          <img className="hp__coin hp__coin--a" src={`${IMG}/coin.webp`} alt="" loading="lazy" decoding="async" />
          <img className="hp__coin hp__coin--b" src={`${IMG}/coin.webp`} alt="" loading="lazy" decoding="async" />
          <img className="hp__mini--crown" src={`${IMG}/rank-crown.webp`} alt="" loading="lazy" decoding="async" />
        </Link>
      </div>
    </section>
  );
}

const LOW = DEFAULT_LADDER[0].rate;
const HIGH = DEFAULT_LADDER[DEFAULT_LADDER.length - 1].rate;
const MEDALS = ['rank-rise', 'rank-premium', 'rank-elite', 'rank-royale', 'rank-prime', 'rank-supreme', 'rank-crown'];

export function CreatorPromo() {
  return (
    <section className="hp hp--creator" aria-labelledby="hp-creator-h">
      <Link to="/creators" className="hp__in">
        <span className="hp__glow" aria-hidden="true" />
        <ProductPops pool="mixed" tone="dark" slots={CREATOR_POPS} />
        <Spark className="hp-s1" /><Spark className="hp-s2" /><Spark className="hp-s3" /><Spark className="hp-s4" />
        <div className="hp__copy">
          <p className="hp__eyebrow">SORA Creator · free to join</p>
          <h2 id="hp-creator-h" className="hp__h">Share what you love. <em>Earn as you grow.</em></h2>
          <p className="hp__lede">Recommend products you genuinely use, or open your own SORA store. SORA and its partner brands ship every order.</p>
          <ul className="hp__facts">
            <li><b>{LOW}% → {HIGH}%</b><span>commission across {DEFAULT_LADDER.length} levels</span></li>
            <li><b>Your own store</b><span>{MARGIN_MIN}% margin on store sales, plus whatever you add up to the MRP. For Platinum and Ruby members</span></li>
            <li><b>{EARN_WAYS.length} ways</b><span>to earn, from links to corporate orders</span></li>
          </ul>
          <span className="hp__cta">Become a creator <Arrow /></span>
          <p className="hp__fine">Joining is free. You earn on product sales and approved work, never on bringing in other people.</p>
        </div>
        <div className="hp__art hp__art--medals" aria-hidden="true">
          <img className="hp__shop" src={`${IMG}/boutique.webp`} alt="" loading="lazy" decoding="async" />
          {MEDALS.map((m, i) => <img key={m} className={`hp__medal hp__medal--${i}`} src={`${IMG}/${m}.webp`} alt="" loading="lazy" decoding="async" />)}
        </div>
      </Link>
    </section>
  );
}
