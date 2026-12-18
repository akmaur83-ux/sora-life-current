import { useState } from 'react';
import { Link } from 'react-router-dom';
import { WalletView } from '../components/MemberCard.jsx';
import { TIERS, TIER_ORDER, TERM_MONTHS } from '../lib/membership.js';
import { usePageMeta } from '../lib/pageMeta.js';

// ============================================================
// /membership/preview (owner, 2026-12-18: "muje preview dekhna hai wallet ka ache se"): the member wallet exactly as a
// member sees it, with a sample member in each tier, marked as a preview on the page and on every card's label.
// Nothing here is anyone's real card or balance.
// ============================================================
const SAMPLE = { silver: { serial: 427, bonus: 100, bonusNote: 'Birthday points' }, gold: { serial: 42, bonus: 150, bonusNote: 'Order over ₹3,000' }, platinum: { serial: 7, bonus: 360, bonusNote: '10% back on a ₹3,600 order' } };
const POINTS = { silver: 700, gold: 2000, platinum: 4000 };

export function sampleWallet(tier, now = Date.now()) {
  const day = 86400000;
  const start = new Date(now - 12 * day); const end = new Date(start); end.setMonth(end.getMonth() + TERM_MONTHS);
  const s = SAMPLE[tier];
  const history = [
    { kind: 'redeem', delta: -300, note: 'Order of ₹1,000', created_at: new Date(now - 2 * day).toISOString() },
    { kind: 'bonus', delta: s.bonus, note: s.bonusNote, created_at: new Date(now - 6 * day).toISOString() },
    { kind: 'join', delta: POINTS[tier], note: `Welcome to SORA ${TIERS[tier].name}`, created_at: start.toISOString() },
  ];
  return {
    member: { tier, serial: s.serial, seats: TIERS[tier].seats, card_name: 'Your Name', activated_at: start.toISOString(), expires_at: end.toISOString(), active: true },
    points: history.reduce((n, h) => n + h.delta, 0),
    history,
  };
}

export default function MembershipPreview() {
  usePageMeta({ title: 'SORA membership wallet · preview', description: 'A preview of the SORA LIFESTYLE member wallet: your numbered card, SORA Points and membership, with a sample member.', path: '/membership/preview' });
  const [tier, setTier] = useState('gold');
  return (
    <div className="mc-preview">
      <div className="mc-preview__bar" role="note"><b>Preview</b> A sample member, to show how the wallet looks. Not a real card or balance.</div>
      <div className="mc-preview__tabs" role="tablist" aria-label="Tier to preview">
        {TIER_ORDER.map((id) => <button key={id} type="button" role="tab" aria-selected={tier === id} className={`mc-preview__tab${tier === id ? ' is-on' : ''}`} onClick={() => setTier(id)}>{TIERS[id].name}</button>)}
      </div>
      <WalletView key={tier} data={sampleWallet(tier)} preview />
      <p className="mc-links"><Link to="/membership">Membership: Silver, Gold and Platinum →</Link></p>
    </div>
  );
}
