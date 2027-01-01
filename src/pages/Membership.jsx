import { useEffect, useState } from 'react';
import FunNote from '../components/FunNote.jsx';
import { Link, NavLink } from 'react-router-dom';
import { TIERS, TIER_ORDER, PERKS, COMPARE, CREATOR_PERKS, POINTS_CAP, TERM_MONTHS, fmt, perkCount, pointsSplit, joinWaitlist, fetchSeats } from '../lib/membership.js';
import { normaliseIndianMobile } from '../lib/authExtras.js';
import { accountName, accountPhone } from '../lib/accountName.js';
import { Coin3D, Render3D } from '../components/Sora3D.jsx';
import { usePageMeta } from '../lib/pageMeta.js';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { afterSignIn } from '../lib/afterSignIn.js';

// ============================================================
// /membership — SORA LIFESTYLE membership, opening soon (owner, 2026-12-18: "Creator + 40% rates + membership
// waitlist"). The planned tiers and benefits, our photoreal 3D cards, and a waitlist. No payment is taken.
// ============================================================
const Check = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>;
const Spark = ({ style }) => <span className="sc-spark" style={style} aria-hidden="true"><svg viewBox="0 0 20 20"><path d="M10 0c.7 5.6 3.4 8.6 10 10-6.6 1.4-9.3 4.4-10 10-.7-5.6-3.4-8.6-10-10 6.6-1.4 9.3-4.4 10-10z" /></svg></span>;

export function Backdrop() {
  return (
    <div className="sc-bg" aria-hidden="true">
      <span className="sc-orb sc-orb--a" /><span className="sc-orb sc-orb--b" />
      <svg className="sc-grain" width="100%" height="100%"><filter id="scGrain"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" /><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.9 0" /></filter><rect width="100%" height="100%" filter="url(#scGrain)" /></svg>
      {Array.from({ length: 14 }, (_, k) => <i key={k} className="sc-dust" style={{ left: `${(k * 37) % 100}%`, top: `${180 + (k * 53) % 420}px`, animationDelay: `-${(k * 0.55).toFixed(2)}s` }} />)}
    </div>
  );
}

// The hub's chrome follows the tier (owner, 2026-12-18: "cod wali bar htao ... white strip background se blend
// kro ... logo golden, silver theme pe black, platinum pe burgundy"). The store header lives outside this page,
// so the page marks <html>; circle.css hides the announcement bar, blends the header and recolours the logo.
// The logo is recoloured through a mask of its own artwork, read same-origin (the bundled mark otherwise).
const DEFAULT_MARK = '/assets/sora-lifestyle-bird-header.webp';
export function useHubChrome(theme) {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('sora-hub');
    root.dataset.hub = theme;
    const img = document.querySelector('.v2-hdr__brand img');
    let mark = DEFAULT_MARK;
    try { const u = new URL(img?.currentSrc || img?.src || '', window.location.href); if (u.origin === window.location.origin) mark = u.pathname; } catch { /* keep the bundled mark */ }
    root.style.setProperty('--hub-logo', `url("${mark}")`);
    return () => { root.classList.remove('sora-hub'); delete root.dataset.hub; root.style.removeProperty('--hub-logo'); };
  }, [theme]);
}

// The SORA Creator hub (owner, 2026-12-18: the bar's Creator tab, "usi mein membership vgera sab"): one
// switch on top of /creators and /membership so both read as one place, plus the creator's own dashboard.
export function HubSwitch() {
  const cls = ({ isActive }) => `sc-hub__item${isActive ? ' is-on' : ''}`;
  return (
    <nav className="sc-hub" aria-label="SORA Creator and Membership">
      <NavLink to="/creators" className={cls}><b>Creator</b><span>Share &amp; earn</span></NavLink>
      <NavLink to="/membership" className={cls}><b>Membership</b><span>Limited seats</span></NavLink>
      <NavLink to="/wallet" className={cls}><b>Wallet</b><span>SORA Points</span></NavLink>
    </nav>
  );
}

// ---------- 2D stickers: our own vector drawings; words in them are live SVG text, never pictures ----------
/** A round stamp whose rim text turns slowly: "LIMITED SEATS · 50 ONLY ·". */
function SeatStamp({ seats }) {
  const id = `ss-${seats}`;
  return (
    <>
    <svg className="sc-stamp" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="56" className="sc-stamp__disc" />
      <circle cx="60" cy="60" r="34" className="sc-stamp__core" />
      <text x="60" y="58" textAnchor="middle" className="sc-stamp__n">{fmt(seats)}</text>
      <text x="60" y="74" textAnchor="middle" className="sc-stamp__s">SEATS</text>
    </svg>
    {/* the rim turns by itself, in a span (HomeChapter.jsx, Seal) */}
    <span className="sc-stamp__rim" aria-hidden="true"><svg viewBox="0 0 120 120">
      <defs><path id={id} d="M60 60 m-44 0 a44 44 0 1 1 88 0 a44 44 0 1 1 -88 0" /></defs>
      <text><textPath href={`#${id}`} startOffset="0">LIMITED SEATS · {fmt(seats)} ONLY · LIMITED SEATS · {fmt(seats)} ONLY ·</textPath></text>
    </svg></span>
    </>
  );
}
/** A torn-edge ticket: "One of 300" (no seat numbers in public, owner 2026-12-21). */
function Ticket({ tier }) {
  return (
    <svg className="sc-ticket" viewBox="0 0 150 64" aria-hidden="true">
      <path className="sc-ticket__body" d="M8 2h134a6 6 0 0 1 6 6v14a10 10 0 0 0 0 20v14a6 6 0 0 1-6 6H8a6 6 0 0 1-6-6V42a10 10 0 0 0 0-20V8a6 6 0 0 1 6-6z" />
      <path className="sc-ticket__cut" d="M44 8v48" />
      <text x="23" y="38" textAnchor="middle" className="sc-ticket__no">★</text>
      <text x="96" y="30" textAnchor="middle" className="sc-ticket__big">{tier.short || tier.name}</text>
      <text x="96" y="48" textAnchor="middle" className="sc-ticket__sm">One of {fmt(tier.seats)}</text>
    </svg>
  );
}
/** The 15% cap as a ring: the part of an order points can pay. */
function PointsMeter() {
  const r = 46; const c = 2 * Math.PI * r;
  return (
    <svg className="sc-meter" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r={r} className="sc-meter__track" />
      <circle cx="60" cy="60" r={r} className="sc-meter__fill" strokeDasharray={`${(c * POINTS_CAP) / 100} ${c}`} transform="rotate(-90 60 60)" />
      <text x="60" y="62" textAnchor="middle" className="sc-meter__n">{POINTS_CAP}%</text>
      <text x="60" y="80" textAnchor="middle" className="sc-meter__s">IN POINTS</text>
    </svg>
  );
}

const REASONS = {
  pending: (t) => `You already have an application for ${TIERS[t]?.name || 'a tier'} waiting. One at a time: you can choose another tier once that one is decided.`,
  rejected: (t) => `Your application for ${TIERS[t]?.name || 'this tier'} wasn’t selected this time. You can apply for another tier.`,
  member: (t) => `You’re already a ${TIERS[t]?.name || ''} member.`,
  signin: () => 'Your sign-in has run out. Please log in again, then apply.',
  phone: () => 'Add your 10-digit mobile number, so we can reach you.',
};

function Apply({ tier, setTier, seats }) {
  // Signed in first (owner, 2026-12-25): the card then lands on the right account and nobody has to be asked for an email later.
  const { user, loading } = useCustomerAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  useEffect(() => {
    if (!user) return;
    setName((v) => v || accountName(user));
    setPhone((v) => v || accountPhone(user));
  }, [user]);
  const [state, setState] = useState('idle'); // idle | busy | done | error
  const [msg, setMsg] = useState('');
  async function submit(e) {
    e.preventDefault();
    const to = normaliseIndianMobile(phone);
    if (!name.trim()) { setState('error'); setMsg('Please add your name.'); return; }
    if (!to) { setState('error'); setMsg(REASONS.phone()); return; }
    setState('busy'); setMsg('');
    const res = await joinWaitlist(tier, name.trim(), to.slice(-10));
    if (res?.ok) { setState('done'); return; }
    setState('error');
    setMsg((REASONS[res?.reason] || (() => 'Couldn’t save that just now. Please try again.'))(res?.tier));
  }
  if (state === 'done') {
    return (
      <div className="sc-join__done" role="status">
        <span className="sc-join__tick"><Check /></span>
        <div><strong>Your application for {TIERS[tier].name} is in.</strong><p>We choose members ourselves, seat by seat. If you’re selected we’ll message you; you pay only then. Nothing to pay now.</p></div>
      </div>
    );
  }
  return (
    <form className="sc-join__form" onSubmit={submit} noValidate>
      <div className="sc-join__tiers" role="radiogroup" aria-label="The tier you’re applying for">
        {TIER_ORDER.map((id) => {
          const left = seats?.[id]?.left;
          return (
            <button key={id} type="button" role="radio" aria-checked={tier === id} className={`sc-join__tier${tier === id ? ' is-on' : ''}`} onClick={() => setTier(id)}>
              {TIERS[id].short || TIERS[id].name}<span>{TIERS[id].price}</span><small>{left != null ? `${fmt(left)} of ${fmt(TIERS[id].seats)} seats` : `${fmt(TIERS[id].seats)} seats`}</small>
            </button>
          );
        })}
      </div>
      {!user ? (
        <div className="sc-join__gate">
          <p><strong>Log in first, then apply.</strong> Your card and SORA Points live in your SORA account, so we need to know which one is yours. It’s free.</p>
          <Link className="sc-cta" to="/account" aria-disabled={loading || undefined} onClick={() => afterSignIn(`/membership?apply=${tier}`)}><span className="sc-sheen" aria-hidden="true" />Log in or create an account</Link>
          <p className="sc-fine">You’ll come straight back here to finish your {TIERS[tier].name} application.</p>
        </div>
      ) : (<>
      <p className="sc-join__as">Applying as <b>{user.email || `+${user.phone}`}</b></p>
      <label className="sc-field"><span>Your name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" required /></label>
      <label className="sc-field"><span>Mobile number (we’ll call or message you on this)</span><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={16} autoComplete="tel-national" inputMode="numeric" placeholder="98765 43210" required /></label>
      {state === 'error' && <p className="sc-join__err" role="alert">{msg}</p>}
      <button className="sc-cta" type="submit" disabled={state === 'busy'}><span className="sc-sheen" aria-hidden="true" />{state === 'busy' ? 'Sending…' : `Apply for a ${TIERS[tier].name} seat`}</button>
      <p className="sc-fine">Free to apply. One application at a time; if it isn’t selected, you can apply for another tier. We use your number only for your application and membership.</p>
      </>)}
    </form>
  );
}

const STEPS = [
  ['Apply, free', 'Log in, choose one tier and leave your name and number. Nothing to pay.'],
  ['We choose', 'Seats are limited, so we pick members ourselves, seat by seat.'],
  ['Pay when selected', 'If you’re in, we message you. You pay then, within 48 hours, or the seat goes to the next person.'],
  ['Your card and points', 'Your card with your name on it, your welcome letter and your SORA Points arrive the moment you join.'],
];

export default function Membership() {
  usePageMeta({ title: 'SORA LIFESTYLE Membership · Silver, Gold, Platinum, Ruby', description: 'Silver ₹499, Gold ₹999, Platinum ₹1,999, Ruby ₹4,999: SORA Points to shop with, early access, member deals and more. Limited seats. Apply free.', path: '/membership' });
  // Back from signing in: ?apply=<tier> keeps the tier they chose and takes them to the form.
  const [back] = useState(() => { const v = typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('apply'); return TIERS[v] ? v : ''; });
  // ?tier=<tier>: the card they tapped somewhere else on the site (owner, 2026-12-26: "platinum pe click kre vo platinum wala page hi khule").
  const [tier, setTier] = useState(() => { const v = back || (typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('tier')); return TIERS[v] ? v : 'gold'; });
  const [seats, setSeats] = useState(null);
  useEffect(() => { let live = true; fetchSeats().then((v) => { if (live) setSeats(v); }); return () => { live = false; }; }, []);
  const t = TIERS[tier];
  useHubChrome(tier);
  const left = seats?.[tier]?.left;
  const eg = pointsSplit(2000, t.points);
  useEffect(() => { if (!back) return undefined; const id = window.setTimeout(() => document.getElementById('join')?.scrollIntoView({ block: 'start' }), 350); return () => window.clearTimeout(id); }, [back]);
  const goJoin = () => {
    const el = document.getElementById('join');
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => el.querySelector('input')?.focus({ preventScroll: true }), 650);
  };
  return (
    <div className={`sc sc--${tier}`}>
      <Backdrop />
      <span className="sc-flash" key={`flash-${tier}`} aria-hidden="true" />
      <div className="sc-wrap">
        <HubSwitch />
        <FunNote set="wallet" className="fun--inline fun--hub" />
        <section className="sc-hero">
          <div className="sc-hero__text">
            <p className="sc-eyebrow"><span />SORA LIFESTYLE Membership · limited seats</p>
            <h1 className="sc-h1">{t.h1a} <em className="sc-shimmer">{t.h1b}</em></h1>
            <p className="sc-lede">{t.intro}</p>
            <div className="sc-tabs" role="tablist" aria-label="Membership tier">
              {TIER_ORDER.map((id) => (
                <button key={id} type="button" role="tab" aria-selected={tier === id} className={`sc-tab${tier === id ? ' is-on' : ''}`} onClick={() => setTier(id)}>{TIERS[id].short || TIERS[id].name}</button>
              ))}
            </div>
          </div>
          <div className="sc-stage" aria-hidden="true">
            <div className="sc-rays"><span /></div>
            <Render3D name={`metal-${tier}`} size={360} className="sc-stage__card" eager key={tier} />
            <Coin3D size={92} className="sc-stage__coin" />
            <Coin3D size={52} delay={1.2} className="sc-stage__coin2" />
            <span className="sc-stage__stamp" key={`st-${tier}`}><SeatStamp seats={t.seats} /></span>
            <span className="sc-stage__ticket" key={`tk-${tier}`}><Ticket tier={t} /></span>
            <Spark style={{ left: '14%', top: '10%', width: 20 }} /><Spark style={{ right: '10%', top: '16%', width: 14, animationDelay: '-1s' }} /><Spark style={{ right: '22%', bottom: '8%', width: 16, animationDelay: '-.5s' }} />
          </div>
        </section>

        <section className="sc-price sc-ring" aria-label={`${t.name} at a glance`}>
          <div className="sc-price__top">
            <div><span className="sc-muted">{t.tag}</span><strong className="sc-price__fig">{t.price}</strong></div>
            <span className="sc-muted">for {TERM_MONTHS} months · pay only if selected</span>
          </div>
          <div className="sc-price__stats">
            <div><b>{fmt(t.points)}</b><span>SORA Points to shop with</span></div>
            <div><b>{left != null ? fmt(left) : fmt(t.seats)}</b><span>{left != null ? `of ${fmt(t.seats)} seats left` : 'seats in all'}</span></div>
            <div><b>{perkCount(tier)}</b><span>benefits</span></div>
          </div>
          <button type="button" className="sc-cta" onClick={goJoin}><span className="sc-sheen" aria-hidden="true" />Apply for a {t.name} seat</button>
        </section>

        <section className="sc-coins sc-ring" aria-label="SORA Points">
          <span className="sc-sheen" aria-hidden="true" />
          <div className="sc-coins__art" aria-hidden="true"><Coin3D size={120} className="sc-coins__coin" /><PointsMeter /></div>
          <div className="sc-coins__text">
            <p className="sc-eyebrow"><span />SORA Points</p>
            <h2 className="sc-h2">Pay {t.price}. <em className="sc-shimmer">Shop with {fmt(t.points)}.</em></h2>
            <p className="sc-lede">One SORA Point takes ₹1 off. Use them on any order, for up to {POINTS_CAP}% of it.</p>
            <div className="sc-coins__eg"><span>On a ₹2,000 order</span><b>{fmt(eg.points)} points</b><span>+ you pay ₹{fmt(eg.cash)}</span></div>
            <p className="sc-fine">Points last as long as your membership: {TERM_MONTHS} months. They’re for shopping on SORA LIFESTYLE only: never cash, never withdrawn, never transferred.</p>
          </div>
        </section>

        <div className="sc-orn" aria-hidden="true"><span /><svg viewBox="0 0 12 12"><path d="M6 0l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" /></svg><span /></div>

        <section className="sc-benefits" aria-label={`Everything in ${t.name}`} key={`perks-${tier}`}>
          <h2 className="sc-h2">Everything in <em>{t.name}</em></h2>
          <div className="sc-benefits__grid">
            {PERKS[tier].map(([title, rows]) => (
              <div key={title} className="sc-group">
                <h3 className="sc-group__title">{title}<span /></h3>
                <ul>
                  {rows.map(([label, detail], k) => (
                    <li key={label} className="is-on sc-perk" style={{ '--k': k }}>
                      <span className="sc-group__ico"><Check /></span>
                      <span className="sc-group__label"><b>{label}</b><small>{detail}</small></span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="sc-compare" aria-label="Compare the tiers">
          <h2 className="sc-h2">Side by <em>side</em></h2>
          <div className="sc-compare__scroll" tabIndex={0} role="region" aria-label="Compare the memberships">
            <table className="sc-compare__t">
              <thead><tr><th scope="col"><span className="sr-only">Benefit</span></th>{TIER_ORDER.map((id) => <th key={id} scope="col" className={id === tier ? 'is-on' : ''}>{TIERS[id].name}</th>)}</tr></thead>
              {COMPARE.map((g) => (
                <tbody key={g.title}>
                  <tr className="sc-compare__g"><th scope="rowgroup" colSpan={TIER_ORDER.length + 1}>{g.title}</th></tr>
                  {g.rows.map(([label, vals]) => (
                    <tr key={label}><th scope="row">{label}</th>{vals.map((v, i) => <td key={i} className={TIER_ORDER[i] === tier ? 'is-on' : ''}>{v ?? <span className="sc-dash" aria-label="Not included">–</span>}</td>)}</tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        </section>

        <section className="sc-seats" aria-label="How seats work">
          <p className="sc-eyebrow"><span />How seats work</p>
          <h2 className="sc-h2">Few seats. <em className="sc-shimmer">Chosen by hand.</em></h2>
          <ol className="sc-steps sc-steps--seats">
            {STEPS.map(([h, p], k) => <li key={h}><span className="sc-steps__n">{k + 1}</span><div><b>{h}</b><p>{p}</p></div></li>)}
          </ol>
        </section>

        <section className="sc-band sc-ring" aria-label="SORA Creator perks">
          <span className="sc-sheen" aria-hidden="true" />
          <div className="sc-band__art" aria-hidden="true">
            <Render3D name="rank-crown" size={130} float className="sc-band__crown" />
            <Coin3D size={78} delay={0.6} className="sc-band__coin" />
            <Render3D name="medal-sona" size={96} float delay={1.4} className="sc-band__medal" />
          </div>
          <p className="sc-eyebrow"><span />SORA Creator perks</p>
          <h2 className="sc-h2">Share what you love. <em className="sc-shimmer">We’ll back you.</em></h2>
          <p className="sc-lede">SORA Creator is free for everyone. Members get help and recognition on top.</p>
          <ul className="sc-cperks">
            {CREATOR_PERKS.map(([label, vals]) => (
              <li key={label}><span>{label}</span><b className={vals[TIERS[tier].i] ? '' : 'is-off'}>{vals[TIERS[tier].i] ?? '–'}</b></li>
            ))}
          </ul>
          <p className="sc-fine">Your tier never changes your commission rate: only your sales do.</p>
          <Link className="sc-ghost" to="/creators">See how SORA Creator works →</Link>
        </section>

        <section id="join" className="sc-join sc-ring" aria-label="Apply for a seat">
          <p className="sc-eyebrow"><span />Applications open</p>
          <h2 className="sc-h2">Apply for your seat.</h2>
          <p className="sc-lede">Free to apply. We’ll message you if you’re selected, and you pay only then.</p>
          <Apply tier={tier} setTier={setTier} seats={seats} />
        </section>

        <ul className="sc-trust">
          <li><Render3D name="coin" size={56} />1 SORA Point = ₹1 off</li>
          <li><Render3D name="rank-premium" size={56} />Earn by selling, never by joining</li>
          <li><Render3D name="medal-heera" size={56} />Points are for shopping, not cash</li>
        </ul>
        <p className="sc-already"><Link to="/membership/preview">See a preview of the member wallet →</Link><br /><Link to="/account/membership">Already a member? See your card and points →</Link></p>
        <p className="sc-note">Benefits are those planned for launch and may change before payments open; members are told first. SORA Points can be used only on SORA LIFESTYLE, for up to {POINTS_CAP}% of an order, and can’t be exchanged for cash, withdrawn or transferred. Seats left count only members already selected.</p>
      </div>
    </div>
  );
}
