import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { TIERS, POINTS_CAP, fmt, fetchMyMembership } from '../lib/membership.js';

// ============================================================
// The member card and SORA Points (owner, 2026-12-18: "jo bhi silver gold platinum lega uska card wala section bhi and
// card pe proper uska name hoga person ka and serial number and points bhi waha show ho usi card pe, luxury"). The card
// itself is our Blender render, face on and without words; the member's name, serial, points and validity are set over
// it in HTML, styled for each metal. It tilts under the finger (transform only) and a sheen runs across it.
// Spending points at checkout comes later, as its own step.
// ============================================================
const CARD = (tier) => `/public/img/3d/lux-${tier}.webp`;
const pad = (n, w) => String(n).padStart(String(w).length, '0');
const validTill = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(-2)}`;
};

/** The card: picture + the member's details. Pure display. */
export function MemberCard({ tier, name, serial, seats, points, expiresAt }) {
  const t = TIERS[tier] || TIERS.silver;
  const ref = useRef(null);
  const move = (e) => {
    const el = ref.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) - 0.5; const y = ((e.clientY - r.top) / r.height) - 0.5;
    el.style.setProperty('--ry', `${(x * 14).toFixed(2)}deg`); el.style.setProperty('--rx', `${(-y * 12).toFixed(2)}deg`);
    el.style.setProperty('--sx', `${(x * 120).toFixed(1)}%`);
  };
  const leave = () => { const el = ref.current; if (!el) return; el.style.setProperty('--ry', '0deg'); el.style.setProperty('--rx', '0deg'); el.style.setProperty('--sx', '-60%'); };
  return (
    <div className="mc-stage">
      <div ref={ref} className={`mc-card mc-card--${t.id}`} onPointerMove={move} onPointerLeave={leave} role="img"
        aria-label={`SORA ${t.name} membership card for ${name}, number ${serial} of ${seats}, ${fmt(points)} SORA Points, valid till ${validTill(expiresAt)}`}>
        <img className="mc-card__art" src={CARD(t.id)} alt="" width="1200" height="789" decoding="async" />
        <span className="mc-card__sheen" aria-hidden="true" />
        <div className="mc-card__face" aria-hidden="true">
          <span className="mc-brand">SORA LIFESTYLE</span>
          <span className="mc-tier">{t.name} member</span>
          <span className="mc-points"><small>SORA Points</small><b>{fmt(points)}</b></span>
          <span className="mc-valid"><small>Valid till</small>{validTill(expiresAt)}</span>
          <span className="mc-name">{name}</span>
          <span className="mc-serial"><small>No.</small>{pad(serial, seats)}<i>/{seats}</i></span>
        </div>
      </div>
    </div>
  );
}

const KIND = { join: 'Joined', bonus: 'Bonus', adjust: 'Adjusted', redeem: 'Spent', refund: 'Returned', expire: 'Expired' };

/** Account → Membership & points: your card, balance and history; or where you stand if you aren't a member yet. */
export default function MembershipTab() {
  const [d, setD] = useState(undefined);
  useEffect(() => { let live = true; fetchMyMembership().then((v) => { if (live) setD(v); }); return () => { live = false; }; }, []);
  if (d === undefined) return <div className="mc-wrap"><p className="muted">Loading your card…</p></div>;
  const m = d?.member;
  if (!m) {
    return (
      <div className="mc-wrap">
        <div className="mc-empty">
          <img src={CARD('gold')} alt="" width="1200" height="789" loading="lazy" decoding="async" />
          <h2>Your SORA card lives here</h2>
          <p>Silver, Gold and Platinum members get a numbered card with their name on it, and SORA Points to shop with. Seats are limited.</p>
          <Link className="btn btn-lg" to="/membership">See membership and apply</Link>
          {d?.points > 0 && <p className="mc-note">You have <b>{fmt(d.points)} SORA Points</b>.</p>}
        </div>
      </div>
    );
  }
  const history = Array.isArray(d.history) ? d.history : [];
  return (
    <div className="mc-wrap">
      <MemberCard tier={m.tier} name={m.card_name} serial={m.serial} seats={m.seats} points={d.points} expiresAt={m.expires_at} />
      {!m.active && <p className="mc-note mc-note--warn">Your membership ended on {new Date(m.expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>}
      <div className="mc-facts">
        <div><b>{fmt(d.points)}</b><span>SORA Points</span></div>
        <div><b>{POINTS_CAP}%</b><span>of any order, max</span></div>
        <div><b>{new Date(m.expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</b><span>valid till</span></div>
      </div>
      <p className="mc-note">1 SORA Point = ₹1 off, for up to {POINTS_CAP}% of an order. Paying with points at checkout is opening soon; your balance is safe here till then. Points are for shopping on SORA LIFESTYLE only: never cash, never withdrawn or transferred.</p>
      <h3 className="mc-h">Points history</h3>
      {history.length === 0 ? <p className="muted">Nothing yet.</p> : (
        <ul className="mc-history">
          {history.map((h, k) => (
            <li key={k}>
              <span><b>{KIND[h.kind] || 'Points'}</b>{h.note ? ` · ${h.note}` : ''}<small>{new Date(h.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</small></span>
              <b className={h.delta > 0 ? 'is-plus' : 'is-minus'}>{h.delta > 0 ? '+' : '−'}{fmt(Math.abs(h.delta))}</b>
            </li>
          ))}
        </ul>
      )}
      <p className="mc-links"><Link to="/membership">Your {TIERS[m.tier]?.name} benefits →</Link></p>
    </div>
  );
}
