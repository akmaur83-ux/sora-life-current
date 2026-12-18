import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { TIERS, TIER_ORDER, tierBenefits, cleanContact, joinWaitlist } from '../lib/membership.js';
import { Coin3D, Render3D } from '../components/Sora3D.jsx';
import { usePageMeta } from '../lib/pageMeta.js';

// ============================================================
// /membership — SORA LIFESTYLE membership, opening soon (owner, 2026-12-18: "Creator + 40% rates + membership
// waitlist"). The planned tiers and benefits, our photoreal 3D cards, and a waitlist. No payment is taken.
// ============================================================
const Check = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>;
const Lock = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
const Spark = ({ style }) => <svg className="sc-spark" style={style} viewBox="0 0 20 20" aria-hidden="true"><path d="M10 0c.7 5.6 3.4 8.6 10 10-6.6 1.4-9.3 4.4-10 10-.7-5.6-3.4-8.6-10-10 6.6-1.4 9.3-4.4 10-10z" /></svg>;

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
      <NavLink to="/creators" className={cls}><b>Creator</b><span>Earn up to 40%</span></NavLink>
      <NavLink to="/membership" className={cls}><b>Membership</b><span>Opening soon</span></NavLink>
      <NavLink to="/account/creator" className={cls}><b>My dashboard</b><span>Links &amp; earnings</span></NavLink>
    </nav>
  );
}

function Waitlist({ tier, setTier }) {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [state, setState] = useState('idle'); // idle | busy | done | error
  const [msg, setMsg] = useState('');
  async function submit(e) {
    e.preventDefault();
    const c = cleanContact(contact);
    if (!name.trim()) { setState('error'); setMsg('Please add your name.'); return; }
    if (!c) { setState('error'); setMsg('Add a 10-digit mobile number or an email address.'); return; }
    setState('busy'); setMsg('');
    const res = await joinWaitlist(tier, name.trim(), c);
    if (res?.ok) { setState('done'); }
    else { setState('error'); setMsg(res?.reason === 'contact' ? 'That number or email doesn’t look right.' : 'Couldn’t save that just now. Please try again.'); }
  }
  if (state === 'done') {
    return (
      <div className="sc-join__done" role="status">
        <span className="sc-join__tick"><Check /></span>
        <div><strong>You’re on the list for {TIERS[tier].name}.</strong><p>We’ll tell you the day membership opens. Nothing to pay until then.</p></div>
      </div>
    );
  }
  return (
    <form className="sc-join__form" onSubmit={submit} noValidate>
      <div className="sc-join__tiers" role="radiogroup" aria-label="Membership you’re interested in">
        {TIER_ORDER.map((id) => (
          <button key={id} type="button" role="radio" aria-checked={tier === id} className={`sc-join__tier${tier === id ? ' is-on' : ''}`} onClick={() => setTier(id)}>
            {TIERS[id].name}<span>{TIERS[id].price}</span>
          </button>
        ))}
      </div>
      <label className="sc-field"><span>Your name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" required /></label>
      <label className="sc-field"><span>Mobile number or email</span><input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={120} autoComplete="tel" inputMode="email" required /></label>
      {state === 'error' && <p className="sc-join__err" role="alert">{msg}</p>}
      <button className="sc-cta" type="submit" disabled={state === 'busy'}><span className="sc-sheen" aria-hidden="true" />{state === 'busy' ? 'Saving…' : `Join the ${TIERS[tier].name} waitlist`}</button>
      <p className="sc-fine">We use your number or email only to tell you when membership opens.</p>
    </form>
  );
}

export default function Membership() {
  usePageMeta({ title: 'SORA LIFESTYLE Membership · Silver, Gold, Platinum', description: 'Your fee back as shopping credits with a bonus, member prices, gifts and care. SORA LIFESTYLE membership opens soon: join the waitlist.', path: '/membership' });
  const [tier, setTier] = useState('gold');
  const t = TIERS[tier];
  useHubChrome(tier);
  const { groups, on, total } = tierBenefits(tier);
  // A button, not a #join hash link: the router owns the URL, and a hash jump did nothing on some phones.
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
        <section className="sc-hero">
          <div className="sc-hero__text">
            <p className="sc-eyebrow"><span />SORA LIFESTYLE Membership · opening soon</p>
            <h1 className="sc-h1">{t.h1a} <em className="sc-shimmer">{t.h1b}</em></h1>
            <p className="sc-lede">{t.intro}</p>
            <div className="sc-tabs" role="tablist" aria-label="Membership tier">
              {TIER_ORDER.map((id) => (
                <button key={id} type="button" role="tab" aria-selected={tier === id} className={`sc-tab${tier === id ? ' is-on' : ''}`} onClick={() => setTier(id)}>{TIERS[id].name}</button>
              ))}
            </div>
          </div>
          <div className="sc-stage" aria-hidden="true">
            <div className="sc-rays"><span /></div>
            <Render3D name={`card-${tier}`} size={360} className="sc-stage__card" eager key={tier} />
            <Coin3D size={92} className="sc-stage__coin" />
            <Coin3D size={52} delay={1.2} className="sc-stage__coin2" />
            <Spark style={{ left: '14%', top: '10%', width: 20 }} /><Spark style={{ right: '10%', top: '16%', width: 14, animationDelay: '-1s' }} /><Spark style={{ right: '22%', bottom: '8%', width: 16, animationDelay: '-.5s' }} />
          </div>
        </section>

        <section className="sc-price sc-ring" aria-label={`${t.name} at a glance`}>
          <div className="sc-price__top">
            <div><span className="sc-muted">{t.tag}</span><strong className="sc-price__fig">{t.price}</strong></div>
            <span className="sc-muted">one-time · 12 months</span>
          </div>
          <div className="sc-price__stats">
            <div><b>{t.credits}</b><span>shopping credits back ({t.bonus} bonus)</span></div>
            <div><b>{t.discount}</b><span>off every order</span></div>
            <div><b>{on}/{total}</b><span>benefits unlocked</span></div>
          </div>
          <button type="button" className="sc-cta" onClick={goJoin}><span className="sc-sheen" aria-hidden="true" />Join the {t.name} waitlist</button>
        </section>

        <div className="sc-orn" aria-hidden="true"><span /><svg viewBox="0 0 12 12"><path d="M6 0l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" /></svg><span /></div>

        <section className="sc-benefits" aria-label={`Everything in ${t.name}`}>
          <h2 className="sc-h2">Everything in <em>{t.name}</em></h2>
          <div className="sc-benefits__grid">
            {groups.map((g) => (
              <div key={g.title} className="sc-group">
                <h3 className="sc-group__title">{g.title}<span /></h3>
                <ul>
                  {g.rows.map((r) => (
                    <li key={r.label} className={r.on ? 'is-on' : 'is-off'}>
                      <span className="sc-group__ico">{r.on ? <Check /> : <Lock />}</span>
                      <span className="sc-group__label">{r.label}</span>
                      <span className="sc-group__val">{r.value}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="sc-band sc-ring" aria-label="Share and earn">
          <span className="sc-sheen" aria-hidden="true" />
          <div className="sc-band__art" aria-hidden="true">
            <Render3D name="rank-crown" size={130} float className="sc-band__crown" />
            <Coin3D size={78} delay={0.6} className="sc-band__coin" />
            <Render3D name="medal-sona" size={96} float delay={1.4} className="sc-band__medal" />
          </div>
          <p className="sc-eyebrow"><span />Share &amp; earn · in every tier</p>
          <h2 className="sc-h2">Share what you love. <em className="sc-shimmer">Earn on every sale.</em></h2>
          <p className="sc-lede">Membership comes with SORA Creator, and it is free for everyone else too. Every delivered order through your link earns commission, from 12% on your first sale up to 40%.</p>
          <div className="sc-band__stats"><div><b>12–40%</b><span>on each sale</span></div><div><b>14</b><span>levels, Rise to Crown</span></div><div><b>₹0</b><span>to join</span></div></div>
          <p className="sc-fine">Your tier never changes your commission: only your sales do.</p>
          <Link className="sc-ghost" to="/creators">See ranks and rewards →</Link>
        </section>

        <section id="join" className="sc-join sc-ring" aria-label="Join the waitlist">
          <p className="sc-eyebrow"><span />Opening soon</p>
          <h2 className="sc-h2">Be first in.</h2>
          <p className="sc-lede">Membership isn’t on sale yet. Leave your number and we’ll tell you the day it opens.</p>
          <Waitlist tier={tier} setTier={setTier} />
        </section>

        <ul className="sc-trust">
          <li><Render3D name="coin" size={56} />1 Credit = ₹1, always</li>
          <li><Render3D name="rank-premium" size={56} />Earn by selling, never by joining</li>
          <li><Render3D name="medal-heera" size={56} />Store credit, not an investment</li>
        </ul>
        <p className="sc-note">Prices and benefits shown are planned for launch and may change before membership opens. Shopping credits are for SORA LIFESTYLE only and can’t be withdrawn.</p>
      </div>
    </div>
  );
}
