import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icon from './Icon.jsx';
import ProductCard from './ProductCard.jsx';
import { products } from '../data/products.js';
import { POINTS_CAP } from '../lib/membership.js';
import { useBootstrapReady } from '../lib/bootstrapReady.js';

// ============================================================
// The Platinum member's experience, the parts (loaded on demand by Platinum.jsx, members only, 2026-12-21).
// Styles: src/styles/member-theme.css (.pt-*). Every figure shown is the member's own (points, end date) or a
// standing rule (points pay up to 30% of an order). Nothing here changes a price, an offer or the checkout.
// ============================================================

const fmt = (n) => Number(n || 0).toLocaleString('en-IN');
const firstName = (name) => {
  const w = String(name || '').trim().split(/\s+/)[0] || '';
  return w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : '';
};
const dateLabel = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};
const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
const quiet = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** True the first time this session a key is asked for: the lounge plays its opening once per visit. */
function firstThisSession(key) {
  try { if (sessionStorage.getItem(key)) return false; sessionStorage.setItem(key, '1'); return true; } catch { return false; }
}

/** The Platinum crest: gold ring, navy field, a crown that settles. `draw` animates the ring on. */
export function Crest({ size = 28, draw = false, className = '' }) {
  return (
    <svg className={`pt-crest${draw ? ' pt-crest--draw' : ''} ${className}`.trim()} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="ptg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F6E6B4" /><stop offset=".45" stopColor="#B8913E" /><stop offset=".7" stopColor="#F3DE9C" /><stop offset="1" stopColor="#A98030" />
        </linearGradient>
        <radialGradient id="ptn" cx=".4" cy=".35" r=".75"><stop offset="0" stopColor="#24407F" /><stop offset="1" stopColor="#0A1430" /></radialGradient>
      </defs>
      <circle className="pt-crest__disc" cx="32" cy="32" r="29" fill="url(#ptn)" />
      <circle className="pt-crest__ring" cx="32" cy="32" r="29.5" fill="none" stroke="url(#ptg)" strokeWidth="3" pathLength="100" />
      <circle cx="32" cy="32" r="24" fill="none" stroke="#E8CF8E" strokeOpacity=".6" strokeWidth=".8" strokeDasharray="1.5 2.4" />
      <g className="pt-crest__crown">
        <path d="M19 41 17 23l8.5 7L32 18l6.5 12 8.5-7-2 18Z" fill="url(#ptg)" />
        <rect x="19" y="43" width="26" height="3.6" rx="1.6" fill="url(#ptg)" />
        <circle cx="17" cy="22" r="2" fill="#F6E6B4" /><circle cx="32" cy="16.5" r="2.2" fill="#F6E6B4" /><circle cx="47" cy="22" r="2" fill="#F6E6B4" />
      </g>
    </svg>
  );
}

/** Under every store header: a wine satin ribbon with their name, points and a small menu. */
function Bar({ member }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const name = firstName(member.name);
  return (
    <div className="pt-bar" ref={box}>
      <button type="button" className="pt-bar__btn" aria-expanded={open} aria-controls="pt-menu" onClick={() => setOpen((v) => !v)}>
        <span className="pt-bar__bow" aria-hidden="true" />
        <Crest size={22} />
        <span className="pt-bar__tier">Platinum</span>
        {name && <span className="pt-bar__hi">Welcome, {name}</span>}
        <span className="pt-bar__pts"><b>{fmt(member.points)}</b> points</span>
        <Icon name="chevronDown" size={15} />
      </button>
      {open && (
        <div id="pt-menu" className="pt-menu" role="menu" aria-label="Your Platinum membership">
          <p className="pt-menu__h"><Crest size={30} /><span><b>SORA Platinum</b>{member.expires ? <em>Member until {dateLabel(member.expires)}</em> : null}</span></p>
          <Link role="menuitem" to="/wallet"><Icon name="card" size={17} /> Wallet and SORA Points <i>{fmt(member.points)}</i></Link>
          <Link role="menuitem" to="/#platinum-picks"><Icon name="sparkle" size={17} /> The Private Collection</Link>
          <Link role="menuitem" to="/account/orders"><Icon name="package" size={17} /> My orders</Link>
          <Link role="menuitem" to="/membership"><Icon name="crown" size={17} /> My Platinum benefits</Link>
        </div>
      )}
    </div>
  );
}

/** The top of the homepage: the Platinum Lounge, opening with velvet curtains once a visit. */
function Welcome({ member }) {
  const intro = useMemo(() => !quiet() && firstThisSession('sora-pt-lounge'), []);
  // The homepage stays hidden while its catalogue settles (Layout.jsx); the opening waits for it, so it is seen.
  const ready = useBootstrapReady();
  const name = firstName(member.name);
  const until = dateLabel(member.expires);
  return (
    <section className={`pt-lounge${intro ? ` is-intro${ready ? ' is-go' : ''}` : ''}`} aria-label="The Platinum Lounge">
      {intro && <div className="pt-curtain" aria-hidden="true"><i /><i /></div>}
      <span className="pt-lounge__rays" aria-hidden="true" />
      <span className="pt-lounge__stars" aria-hidden="true" />
      <div className="pt-lounge__in">
        <Crest size={84} draw={intro} className="pt-lounge__crest" />
        <p className="pt-lounge__eyebrow"><span>The Platinum Lounge</span></p>
        <h2 className="pt-lounge__h">{greeting()}{name ? <>, <em>{name}</em></> : null}</h2>
        <p className="pt-lounge__sub">Your private side of SORA. Every store, dressed for you.</p>
        <div className="pt-lounge__stats">
          <div><b>{fmt(member.points)}</b><span>SORA Points to spend</span></div>
          <div><b>Up to {POINTS_CAP}%</b><span>of any order, in points</span></div>
          {until && <div><b>{until}</b><span>Platinum until</span></div>}
        </div>
        <div className="pt-lounge__go">
          <Link to="/wallet" className="pt-btn pt-btn--gold">Shop with points <Icon name="arrowRight" size={16} /></Link>
          <a href="#platinum-picks" className="pt-btn pt-btn--line">The Private Collection</a>
        </div>
      </div>
    </section>
  );
}

/** A members-only rail: the finest of the wellness store, one per brand first, each under a Platinum Pick ribbon. */
function Picks() {
  const picks = useMemo(() => {
    const ok = products.filter((p) => p && p.slug && Number(p.price) > 0 && p.stock !== 0 && p.image);
    ok.sort((a, b) => Number(b.price) - Number(a.price));
    const seen = new Set(); const first = []; const rest = [];
    ok.forEach((p) => { const k = p.brand || p.category || p.id; if (!seen.has(k)) { seen.add(k); first.push(p); } else rest.push(p); });
    return [...first, ...rest].slice(0, 10);
  }, [products]); // eslint-disable-line react-hooks/exhaustive-deps
  if (picks.length < 3) return null;
  return (
    <section id="platinum-picks" className="pt-picks" aria-labelledby="pt-picks-h">
      <div className="pt-picks__head">
        <p className="pt-picks__eyebrow">Members only</p>
        <h2 id="pt-picks-h" className="pt-picks__h">The Private Collection</h2>
        <p className="pt-picks__sub">Our finest pieces, set aside for Platinum members.</p>
      </div>
      <div className="pt-picks__rail">
        {picks.map((p) => (
          <div key={p.id} className="pt-pick">
            <span className="pt-pick__ribbon" aria-hidden="true">Platinum pick</span>
            <ProductCard product={p} />
          </div>
        ))}
      </div>
    </section>
  );
}

/** The empty cart and the order-placed page: a short personal note. */
function Note({ member, kind }) {
  const name = firstName(member.name);
  if (kind === 'order') {
    return (
      <div className="pt-note pt-note--order">
        <Crest size={44} />
        <p><b>Thank you{name ? `, ${name}` : ''}.</b> Your order is placed as a SORA Platinum member.</p>
      </div>
    );
  }
  return (
    <div className="pt-note">
      <Crest size={44} />
      <p><b>{fmt(member.points)} SORA Points are waiting.</b> They pay for up to {POINTS_CAP}% of any order.</p>
      <Link to="/#platinum-picks" className="pt-btn pt-btn--gold">See the Private Collection</Link>
    </div>
  );
}

export default function PlatinumParts({ part, member, ...rest }) {
  if (part === 'bar') return <Bar member={member} />;
  if (part === 'welcome') return <Welcome member={member} />;
  if (part === 'picks') return <Picks />;
  if (part === 'cart') return <Note member={member} kind="cart" />;
  if (part === 'order') return <Note member={member} kind="order" {...rest} />;
  return null;
}
