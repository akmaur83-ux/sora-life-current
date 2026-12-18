import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { TIERS, PERKS, POINTS_CAP, TERM_MONTHS, fmt, pointsSplit, fetchMyMembership } from '../lib/membership.js';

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

const KIND = { join: 'Joined', bonus: 'Bonus', adjust: 'Adjusted', redeem: 'Spent on an order', refund: 'Returned', expire: 'Expired' };
const ICON = { join: '★', bonus: '+', adjust: '±', redeem: '−', refund: '↺', expire: '⌛' };
const DAY = 86400000;
const dateLong = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
const dateShort = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** The wallet: card, balance, membership, how points are earned and used, history, rules. Pure display (data in). */
export function WalletView({ data, preview = false }) {
  const m = data.member; const t = TIERS[m.tier] || TIERS.silver;
  const points = Number(data.points) || 0;
  const start = new Date(m.activated_at).getTime(); const end = new Date(m.expires_at).getTime(); const now = Date.now();
  const daysLeft = Math.max(0, Math.ceil((end - now) / DAY));
  const used = Math.min(1, Math.max(0, (now - start) / Math.max(1, end - start)));
  const earn = (PERKS[m.tier] || []).find(([g]) => g === 'SORA Points')?.[1] || [];
  // Running balance after each entry, newest first.
  let run = points;
  const history = (Array.isArray(data.history) ? data.history : []).map((h) => { const after = run; run -= Number(h.delta) || 0; return { ...h, after }; });
  return (
    <div className={`mc-wrap mc-wrap--${t.id}`}>
      <div className="mc-head"><h2>Your SORA wallet</h2><span className={`mc-chip mc-chip--${t.id}`}>{t.name} member</span></div>
      <MemberCard tier={m.tier} name={m.card_name} serial={m.serial} seats={m.seats} points={points} expiresAt={m.expires_at} />
      {!m.active && <p className="mc-note mc-note--warn">Your membership ended on {dateLong(m.expires_at)}.</p>}
      {m.active && daysLeft <= 14 && <p className="mc-note mc-note--soon">Your membership ends in {daysLeft} {daysLeft === 1 ? 'day' : 'days'}. We’ll message you before it does, to renew.</p>}

      <section className="mc-panel mc-balance" aria-label="Your SORA Points">
        <img className="mc-balance__coin" src="/public/img/3d/coin.webp" alt="" width="64" height="64" loading="lazy" />
        <div className="mc-balance__n"><small>SORA Points</small><b>{fmt(points)}</b><span>= ₹{fmt(points)} off your shopping</span></div>
        <div className="mc-balance__use">
          <p>Use them for up to <b>{POINTS_CAP}%</b> of any order:</p>
          <ul>{[1000, 2000, 5000].map((o) => { const sp = pointsSplit(o, points); return <li key={o}><span>₹{fmt(o)} order</span><b>{fmt(sp.points)} points off</b><small>you pay ₹{fmt(sp.cash)}</small></li>; })}</ul>
        </div>
      </section>

      <section className="mc-panel" aria-label="Your membership">
        <h3 className="mc-h">Your membership</h3>
        <dl className="mc-dl">
          <div><dt>Tier</dt><dd>{t.name}</dd></div>
          <div><dt>Card number</dt><dd>No. {String(m.serial).padStart(String(m.seats).length, '0')} of {fmt(m.seats)}</dd></div>
          <div><dt>Joined</dt><dd>{dateShort(m.activated_at)}</dd></div>
          <div><dt>Valid till</dt><dd>{dateShort(m.expires_at)}</dd></div>
        </dl>
        <div className="mc-term" aria-label={`${daysLeft} days left of ${TERM_MONTHS} months`}><span style={{ transform: `scaleX(${used.toFixed(3)})` }} /></div>
        <p className="mc-note">{daysLeft} {daysLeft === 1 ? 'day' : 'days'} left of your {TERM_MONTHS}-month membership. Your points stay valid till {dateLong(m.expires_at)}.</p>
      </section>

      <section className="mc-panel" aria-label="How you earn points">
        <h3 className="mc-h">How you earn points</h3>
        <ul className="mc-earn">{earn.map(([label, detail]) => <li key={label}><b>{label}</b><small>{detail}</small></li>)}</ul>
      </section>

      <section className="mc-panel" aria-label="How to use points">
        <h3 className="mc-h">How to use them</h3>
        <ol className="mc-how">
          <li><b>Shop as usual</b><small>Anything on SORA LIFESTYLE.</small></li>
          <li><b>At checkout, choose “Use SORA Points”</b><small>Opening soon. Your balance is safe here till then.</small></li>
          <li><b>Up to {POINTS_CAP}% comes off</b><small>The rest you pay as usual. Points on a returned order come back to you.</small></li>
        </ol>
      </section>

      <section className="mc-panel" aria-label="Points history">
        <h3 className="mc-h">Points history</h3>
        {history.length === 0 ? <p className="muted">Nothing yet.</p> : (
          <ul className="mc-history">
            {history.map((h, k) => (
              <li key={k}>
                <i className={`mc-ico mc-ico--${h.kind}`} aria-hidden="true">{ICON[h.kind] || '•'}</i>
                <span><b>{KIND[h.kind] || 'Points'}</b>{h.note ? <em>{h.note}</em> : null}<small>{dateShort(h.created_at)} · balance {fmt(h.after)}</small></span>
                <b className={h.delta > 0 ? 'is-plus' : 'is-minus'}>{h.delta > 0 ? '+' : '−'}{fmt(Math.abs(h.delta))}</b>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="mc-note">1 SORA Point = ₹1 off, for up to {POINTS_CAP}% of an order. Points are for shopping on SORA LIFESTYLE only: never cash, never withdrawn, never transferred. They stay valid while your membership does.</p>
      <p className="mc-links">{preview ? <Link to="/membership">See membership and apply →</Link> : <Link to="/membership">Your {t.name} benefits →</Link>}</p>
    </div>
  );
}

/** Account → Membership & Points: your wallet; or where you stand if you aren't a member yet. */
export default function MembershipTab() {
  const [d, setD] = useState(undefined);
  useEffect(() => { let live = true; fetchMyMembership().then((v) => { if (live) setD(v); }); return () => { live = false; }; }, []);
  if (d === undefined) return <div className="mc-wrap"><p className="muted">Loading your wallet…</p></div>;
  if (!d?.member) {
    return (
      <div className="mc-wrap">
        <div className="mc-empty">
          <img src={CARD('gold')} alt="" width="1200" height="789" loading="lazy" decoding="async" />
          <h2>Your SORA wallet lives here</h2>
          <p>Silver, Gold and Platinum members get a numbered card with their name on it, and SORA Points to shop with. Seats are limited.</p>
          <div className="mc-empty__cta"><Link className="btn btn-lg" to="/membership">See membership and apply</Link><Link className="mc-preview-link" to="/membership/preview">See a wallet preview →</Link></div>
          {d?.points > 0 && <p className="mc-note">You have <b>{fmt(d.points)} SORA Points</b>.</p>}
        </div>
      </div>
    );
  }
  return <WalletView data={d} />;
}
