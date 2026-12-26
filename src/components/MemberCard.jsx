import { useEffect, useRef, useState } from 'react';
import FunNote from './FunNote.jsx';
import CardShare from './CardShare.jsx';
import WalletPointsShop from './WalletPointsShop.jsx';
import { Link } from 'react-router-dom';
import { TIERS, TIER_ORDER, PERKS, POINTS_CAP, TERM_MONTHS, fmt, pointsSplit, fetchMyMembership, fetchPointsLedger } from '../lib/membership.js';

// ============================================================
// The member card and SORA Points (owner, 2026-12-18: "jo bhi silver gold platinum lega uska card wala section bhi and
// card pe proper uska name hoga person ka and serial number and points bhi waha show ho usi card pe, luxury"). The card
// itself is our Blender render, face on and without words; the member's name, serial, points and validity are set over
// it in HTML, styled for each metal. It tilts under the finger (transform only) and a sheen runs across it.
// Spending points at checkout (0064, 2026-12-19): an active member turns on “Use SORA Points” when paying online.
// The SORA Points card (2026-12-18, "wallet normal logo ko bhi dikhe ... ek normal sa card sabko milega"): everyone signed
// in has one, a forest-green Blender card with their name and points; members see their metal card instead.
// ============================================================
const CARD = (tier) => `/public/img/3d/lux-${tier}.webp`;
const pad = (n, w) => String(n).padStart(String(w).length, '0');
const validTill = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(-2)}`;
};

/** The card: picture + the member's details. Pure display. `art`: a larger picture of the same card, for close-ups. */
export function MemberCard({ tier, name, serial, seats, points, expiresAt, art }) {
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
        aria-label={`SORA ${t.name} membership card for ${name}${serial != null ? `, number ${serial} of ${seats}` : ''}, ${fmt(points)} SORA Points, valid till ${validTill(expiresAt)}`}>
        <img className="mc-card__art" src={art || CARD(t.id)} alt="" width="1200" height="789" decoding="async" />
        <span className="mc-card__sheen" aria-hidden="true" />
        <div className="mc-card__face" aria-hidden="true">
          <span className="mc-brand">SORA LIFESTYLE</span>
          <span className="mc-tier">{t.name} member</span>
          <span className="mc-points"><small>SORA Points</small><b>{fmt(points)}</b></span>
          <span className="mc-valid"><small>Valid till</small>{validTill(expiresAt)}</span>
          <span className="mc-name">{name}</span>
          {/* The seat number is the admin's alone (owner, 2026-12-21); members' own data no longer carries it (0070). */}
          {serial != null && <span className="mc-serial"><small>No.</small>{pad(serial, seats)}<i>/{seats}</i></span>}
        </div>
      </div>
    </div>
  );
}

/** The everyone card: SORA Points and the holder's name. Pure display. */
export function PointsCard({ name, points, sample = false }) {
  const ref = useRef(null);
  const move = (e) => {
    const el = ref.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) - 0.5; const y = ((e.clientY - r.top) / r.height) - 0.5;
    el.style.setProperty('--ry', `${(x * 14).toFixed(2)}deg`); el.style.setProperty('--rx', `${(-y * 12).toFixed(2)}deg`); el.style.setProperty('--sx', `${(x * 120).toFixed(1)}%`);
  };
  const leave = () => { const el = ref.current; if (!el) return; el.style.setProperty('--ry', '0deg'); el.style.setProperty('--rx', '0deg'); el.style.setProperty('--sx', '-60%'); };
  return (
    <div className="mc-stage">
      <div ref={ref} className="mc-card mc-card--classic" onPointerMove={move} onPointerLeave={leave} role="img"
        aria-label={`SORA Points card${sample ? ' (sample)' : ''} for ${name}, ${fmt(points)} SORA Points`}>
        <img className="mc-card__art" src={CARD('classic')} alt="" width="1200" height="789" decoding="async" />
        <span className="mc-card__sheen" aria-hidden="true" />
        <div className="mc-card__face" aria-hidden="true">
          <span className="mc-brand">SORA LIFESTYLE</span>
          <span className="mc-tier">Points card</span>
          <span className="mc-points"><small>SORA Points</small><b>{fmt(points)}</b></span>
          <span className="mc-valid"><small>1 point</small>= ₹1 off</span>
          <span className="mc-name">{name}</span>
        </div>
      </div>
    </div>
  );
}

const KIND = { join: 'Joined', bonus: 'Bonus', adjust: 'Adjusted', redeem: 'Spent on an order', refund: 'Returned', expire: 'Expired', decor: 'Spent on your SORA store', mission: 'A week with Chirpy', chirpy: 'Spent on Chirpy' };
const ICON = { join: '★', bonus: '+', adjust: '±', redeem: '−', refund: '↺', expire: '⌛', decor: '◆' };
const DAY = 86400000;
const dateLong = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
const dateShort = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

// ============================================================
// Your full points record (owner, 2026-12-19: "wallet mein sab details ache se add krna sab record vgera sab kuch"):
// totals for all time, your membership record, every points line month by month with a filter, older lines a page at a
// time, and a statement you can download. Read-only: it shows the ledger, it never changes it.
// ============================================================
const FILTERS = [['all', 'All'], ['in', 'Earned'], ['used', 'Used'], ['other', 'Other']];
const SPENT = (k) => k === 'redeem' || k === 'decor';
const inFilter = (f, h) => f === 'all' || (f === 'in' ? h.delta > 0 : f === 'used' ? SPENT(h.kind) : h.delta < 0 && !SPENT(h.kind));
const monthOf = (iso) => new Date(iso).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
const csvCell = (v) => { const x = String(v ?? ''); return /[",\n]/.test(x) || /^[=+\-@]/.test(x) ? `"${x.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : x; };

export function WalletRecords({ points, history, member, live = false, empty }) {
  const [rec, setRec] = useState(null);
  const [rows, setRows] = useState(() => (Array.isArray(history) ? history : []));
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!live) return undefined;
    let on = true;
    fetchPointsLedger().then((r) => { if (on && r && Array.isArray(r.rows)) { setRec(r); setRows(r.rows); } });
    return () => { on = false; };
  }, [live]);
  const more = async () => {
    const last = rows[rows.length - 1]; if (!last?.id || busy) return;
    setBusy(true);
    const r = await fetchPointsLedger(last.id);
    if (r && Array.isArray(r.rows)) { setRows((v) => [...v, ...r.rows]); setRec((v) => ({ ...v, more: r.more })); }
    setBusy(false);
  };
  // Running balance after each line, newest first, from today's balance.
  let run = Number(rec?.totals?.balance ?? points) || 0;
  const all = rows.map((h) => { const after = run; run -= Number(h.delta) || 0; return { ...h, after }; });
  const tot = rec?.totals || {
    earned: all.reduce((n, h) => n + (h.delta > 0 ? h.delta : 0), 0),
    used: all.reduce((n, h) => n + (h.kind === 'redeem' ? -h.delta : 0), 0),
    store: all.reduce((n, h) => n + (h.kind === 'decor' ? -h.delta : 0), 0),
    expired: all.reduce((n, h) => n + (h.kind === 'expire' ? -h.delta : 0), 0),
    adjusted: all.reduce((n, h) => n + (h.delta < 0 && !SPENT(h.kind) && h.kind !== 'expire' ? -h.delta : 0), 0),
    entries: all.length,
  };
  const shown = all.filter((h) => inFilter(filter, h));
  const groups = [];
  for (const h of shown) { const k = monthOf(h.created_at); const g = groups[groups.length - 1]; if (g && g.k === k) g.items.push(h); else groups.push({ k, items: [h] }); }
  const download = () => {
    const lines = [['Date', 'Type', 'Note', 'Points', 'Balance after'].join(',')]
      .concat(all.map((h) => [dateShort(h.created_at), KIND[h.kind] || 'Points', h.note || '', h.delta, h.after].map(csvCell).join(',')));
    const url = URL.createObjectURL(new Blob([`\ufeff${lines.join('\n')}\n`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'sora-points-statement.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const status = member ? (member.suspended ? 'Paused' : member.active ? 'Active' : 'Ended') : null;
  return (
    <div className="wr__body">
      <dl className="wr__tot">
        <div><dt>Balance</dt><dd>{fmt(Number(rec?.totals?.balance ?? points) || 0)}</dd></div>
        <div><dt>Earned in all</dt><dd className="is-plus">+{fmt(tot.earned)}</dd></div>
        <div><dt>Used on orders</dt><dd>{fmt(tot.used)}</dd></div>
        {Number(tot.store) > 0 && <div><dt>Spent on your store</dt><dd>{fmt(tot.store)}</dd></div>}
        <div><dt>Expired or adjusted</dt><dd>{fmt((tot.expired || 0) + (tot.adjusted || 0))}</dd></div>
      </dl>
      {member && (
        <dl className="wr__rec">
          {rec?.applied_at && <div><dt>Applied on</dt><dd>{dateShort(rec.applied_at)}</dd></div>}
          <div><dt>Card activated</dt><dd>{dateShort(member.activated_at)}</dd></div>
          <div><dt>Valid till</dt><dd>{dateShort(member.expires_at)}</dd></div>
          <div><dt>Status</dt><dd className={`wr__st wr__st--${status.toLowerCase()}`}>{status}</dd></div>
          <div><dt>Name on card</dt><dd>{member.card_name}</dd></div>
          <div><dt>Points entries</dt><dd>{fmt(tot.entries ?? all.length)}</dd></div>
        </dl>
      )}
      {all.length === 0 ? <p className="muted">{empty}</p> : (
        <>
          <div className="wr__bar">
            <div className="wr__filters" role="group" aria-label="Show">
              {FILTERS.map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id} className={`wr__chip${filter === id ? ' is-on' : ''}`} onClick={() => setFilter(id)}>{label}</button>)}
            </div>
            <button type="button" className="wr__dl" onClick={download}>Download statement</button>
          </div>
          {groups.length === 0 ? <p className="muted">Nothing here yet.</p> : groups.map((g) => (
            <div key={g.k} className="wr__month">
              <h4>{g.k}</h4>
              <ul className="mc-history">
                {g.items.map((h, k) => (
                  <li key={h.id || `${g.k}-${k}`}>
                    <i className={`mc-ico mc-ico--${h.kind}`} aria-hidden="true">{ICON[h.kind] || '•'}</i>
                    <span><b>{KIND[h.kind] || 'Points'}</b>{h.note ? <em>{h.note}</em> : null}<small>{dateShort(h.created_at)} · balance {fmt(h.after)}</small></span>
                    <b className={h.delta > 0 ? 'is-plus' : 'is-minus'}>{h.delta > 0 ? '+' : '−'}{fmt(Math.abs(h.delta))}</b>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {rec?.more && <button type="button" className="wr__more" onClick={more} disabled={busy}>{busy ? 'Loading…' : 'Show older entries'}</button>}
        </>
      )}
    </div>
  );
}

// Small line icons for the wallet (2026-12-19), drawn in currentColor.
const Crown = () => <svg className="wl-ico" viewBox="0 0 32 26" aria-hidden="true"><path d="M3 7.5l7 6.5L16 3l6 11 7-6.5-2.6 13.5H5.6L3 7.5z" fill="currentColor" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" /><rect x="5.6" y="22.5" width="20.8" height="2.6" rx="1" fill="currentColor" /></svg>;
const Gift = () => <svg className="wl-gift" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><rect x="5.5" y="14" width="21" height="14" rx="1" /><rect x="4" y="9.5" width="24" height="4.5" rx="1" /><path d="M16 9.5V28M16 9.5c-1.5-4.5-7-5.5-7-2.3 0 2.3 4.5 2.3 7 2.3zm0 0c1.5-4.5 7-5.5 7-2.3 0 2.3-4.5 2.3-7 2.3z" /></svg>;
const Arrow = () => <svg className="wl-arrow" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 8h11M9 3.5 13.5 8 9 12.5" /></svg>;

/** The wallet: card, balance, membership, how points are earned and used, history, rules. Pure display (data in). */
export function WalletView({ data, preview = false }) {
  const m = data.member; const t = TIERS[m.tier] || TIERS.silver;
  const points = Number(data.points) || 0;
  const start = new Date(m.activated_at).getTime(); const end = new Date(m.expires_at).getTime(); const now = Date.now();
  const daysLeft = Math.max(0, Math.ceil((end - now) / DAY));
  const used = Math.min(1, Math.max(0, (now - start) / Math.max(1, end - start)));
  const earn = (PERKS[m.tier] || []).find(([g]) => g === 'SORA Points')?.[1] || [];
  return (
    <div className={`mc-wrap mc-wrap--${t.id} wl-view wl-view--${t.id}`}>
      <img className="wl-ribbon wl-ribbon--top" src="/public/img/wallet/ribbon-top.webp" alt="" aria-hidden="true" width="780" height="640" />
      <img className="wl-ribbon wl-ribbon--low" src="/public/img/wallet/ribbon-low.webp" alt="" aria-hidden="true" width="780" height="260" loading="lazy" />
      <header className="wl-hero">
        <div className="wl-hero__t">
          <h2 className="wl-title">Your SORA Wallet</h2>
          <p className="wl-tag">Live better <i aria-hidden="true">•</i> Earn more</p>
        </div>
        <Link className="wl-pill" to={`/membership?tier=${t.id}`}><Crown /><span className="wl-pill__t">{t.name}<br />Member</span><Arrow /></Link>
      </header>
      <MemberCard tier={m.tier} name={m.card_name} seats={m.seats} points={points} expiresAt={m.expires_at} />
      {!preview && m.active && <CardShare member={{ ...m, points }} />}
      <img className="wl-band" src="/public/img/wallet/ribbon-band.webp" alt="" aria-hidden="true" width="780" height="240" loading="lazy" />
      {m.suspended && <p className="mc-note mc-note--warn">Your membership is paused for now. Message us on WhatsApp and we’ll sort it out; your points are safe.</p>}
      {!m.active && !m.suspended && <p className="mc-note mc-note--warn">Your membership ended on {dateLong(m.expires_at)}.</p>}
      {m.active && daysLeft <= 14 && <p className="mc-note mc-note--soon">Your membership ends in {daysLeft} {daysLeft === 1 ? 'day' : 'days'}. We’ll message you before it does, to renew.</p>}

      <section className="wl-points" aria-label="Your SORA Points">
        <img className="wl-coin" src={`/public/img/3d/coin-${t.id}.webp`} alt="" width="240" height="231" loading="lazy" />
        <div className="mc-balance__n"><small>SORA Points</small><b>{fmt(points)}</b><span>= ₹{fmt(points)} off your shopping</span></div>
        <Link className="wl-btn" to="/cart">Redeem<br />Points <Arrow /></Link>
      </section>
      {!preview && m.active && points > 0 && <WalletPointsShop balance={points} tier={t.id} />}

      <section className="wl-rewards" aria-label="Exclusive rewards">
        <h3 className="wl-rule"><span>Exclusive Rewards</span></h3>
        <ul>{[1000, 2000, 5000].map((o) => { const sp = pointsSplit(o, points); return (
          <li key={o}><Gift /><span><small>₹{fmt(o)} order</small><b>{fmt(sp.points)} points off</b></span><Link className="wl-use" to="/shop">Use Now <Arrow /></Link></li>
        ); })}</ul>
        <p className="wl-fine">At checkout, turn on “Use SORA Points” and pay online: up to {POINTS_CAP}% of your order comes off.</p>
      </section>
      <FunNote set="wallet" className="fun--inline fun--wallet" />

      <section className="mc-panel" aria-label="Your membership">
        <h3 className="mc-h">Your membership</h3>
        <dl className="mc-dl">
          <div><dt>Tier</dt><dd>{t.name}</dd></div>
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

      <section className="mc-panel" id="wl-use" aria-label="How to use points">
        <h3 className="mc-h">How to use them</h3>
        <ol className="mc-how">
          <li><b>Shop as usual</b><small>Anything on SORA LIFESTYLE.</small></li>
          <li><b>At checkout, turn on “Use SORA Points”</b><small>With online payment (not cash on delivery), while your membership is active.</small></li>
          <li><b>Up to {POINTS_CAP}% of the order comes off</b><small>The rest you pay online. If the order is cancelled, the points come back to your wallet.</small></li>
        </ol>
      </section>

      <section className="mc-panel wr" aria-label="Points history">
        <h3 className="mc-h">Points history</h3>
        <WalletRecords points={points} history={data.history} member={m} live={!preview} empty="Nothing yet." />
      </section>

      <p className="mc-note">1 SORA Point = ₹1 off, for up to {POINTS_CAP}% of an order. Points are for shopping on SORA LIFESTYLE only: never cash, never withdrawn, never transferred. They stay valid while your membership does.</p>
      <p className="mc-links">{preview ? <Link to="/membership">See membership and apply →</Link> : <Link to={`/membership?tier=${t.id}`}>Your {t.name} benefits →</Link>}</p>
      <div className="wl-wave" aria-hidden="true" />
    </div>
  );
}

/** The wallet for everyone who isn't a member: the SORA Points card, the balance, how points come, how they're used,
 * history and the rules, and the three memberships. Pure display (data in). */
export function PointsWallet({ data, name, sample = false }) {
  const points = Number(data?.points) || 0;
  return (
    <div className="mc-wrap mc-wrap--classic">
      <div className="mc-head"><h2>Your SORA wallet</h2><span className="mc-chip mc-chip--classic">SORA Points</span></div>
      <PointsCard name={name} points={points} sample={sample} />
      <section className="mc-panel mc-balance" aria-label="Your SORA Points">
        <img className="mc-balance__coin" src="/public/img/3d/coin.webp" alt="" width="64" height="64" loading="lazy" />
        <div className="mc-balance__n"><small>SORA Points</small><b>{fmt(points)}</b><span>= ₹{fmt(points)} off your shopping</span></div>
        <div className="mc-balance__use">
          <p>Use them for up to <b>{POINTS_CAP}%</b> of any order:</p>
          <ul>{[1000, 2000, 5000].map((o) => { const sp = pointsSplit(o, Math.max(points, 1500)); return <li key={o}><span>₹{fmt(o)} order</span><b>up to {fmt(sp.points)} off</b><small>you pay ₹{fmt(sp.cash)}</small></li>; })}</ul>
        </div>
      </section>
      <section className="mc-panel" aria-label="How you get points">
        <h3 className="mc-h">How points come to you</h3>
        <ul className="mc-earn">
          {TIER_ORDER.map((id) => <li key={id}><b>{fmt(TIERS[id].points)} points with {TIERS[id].name}</b><small>The moment your {TIERS[id].name} membership starts.</small></li>)}
          <li><b>SORA offers</b><small>Festival and launch offers that give points are announced on the site. They land here.</small></li>
        </ul>
      </section>
      <section className="mc-panel" aria-label="How to use points">
        <h3 className="mc-h">How to use them</h3>
        <ol className="mc-how">
          <li><b>Shop as usual</b><small>Anything on SORA LIFESTYLE.</small></li>
          <li><b>At checkout, turn on “Use SORA Points”</b><small>With online payment (not cash on delivery), while your membership is active.</small></li>
          <li><b>Up to {POINTS_CAP}% of the order comes off</b><small>The rest you pay online. If the order is cancelled, the points come back to your wallet.</small></li>
        </ol>
      </section>
      <section className="mc-panel wr" aria-label="Points history">
        <h3 className="mc-h">Points history</h3>
        <WalletRecords points={points} history={data?.history} live={!sample} empty="No points yet. They’ll show here the moment any come in." />
      </section>
      <section className="mc-panel mc-upsell" aria-label="Memberships">
        <h3 className="mc-h">Want a metal member card?</h3>
        <div className="mc-upsell__cards">
          {TIER_ORDER.map((id) => (
            <Link key={id} to={`/membership?tier=${id}`} className={`mc-upsell__card mc-upsell__card--${id}`}>
              <img src={CARD(id)} alt="" width="1200" height="789" loading="lazy" decoding="async" />
              <b>{TIERS[id].short || TIERS[id].name}</b><small>{TIERS[id].price} · {fmt(TIERS[id].points)} points</small>
            </Link>
          ))}
        </div>
        <p className="muted">Every membership comes with your name on a metal card, joining points and member prices. Seats are limited.</p>
      </section>
      <p className="mc-note">1 SORA Point = ₹1 off, for up to {POINTS_CAP}% of an order. Points are for shopping on SORA LIFESTYLE only: never cash, never withdrawn, never transferred.</p>
      <p className="mc-links"><Link to="/membership/preview">See a member wallet preview →</Link></p>
    </div>
  );
}

/** Account → Membership & Points: your wallet; the SORA Points card if you aren't a member yet. */
export default function MembershipTab({ name }) {
  const [d, setD] = useState(undefined);
  useEffect(() => { let live = true; fetchMyMembership().then((v) => { if (live) setD(v); }); return () => { live = false; }; }, []);
  if (d === undefined) return <div className="mc-wrap"><p className="muted">Loading your wallet…</p></div>;
  if (!d?.member) return <PointsWallet data={d} name={name || 'SORA Member'} />;
  return <WalletView data={d} />;
}
