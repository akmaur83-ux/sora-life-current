import { Link } from 'react-router-dom';
import FlowStickers from './FlowStickers.jsx';
import { money } from '../lib/format.js';
import { POINTS_CAP } from '../lib/membership.js';
import { useSoraWallet, pointsFor } from '../lib/soraWallet.js';

// ============================================================
// "With SORA Points" (owner, 2026-12-19): what this costs when part is paid with SORA Points.
// An active member with points sees their own figure; anyone else sees what a member pays, with the way in.
// The rule shown is the checkout's: 1 point = ₹1, up to 30% of an order, online payment. Shown for a whole
// order of just this item; the checkout works it out on the real basket. Display only.
// ============================================================
export default function PointsPrice({ total, variant = 'pdp', className = '' }) {
  const w = useSoraWallet();
  const t = Math.round(Number(total) || 0);
  if (!w.ready || t < 10) return null;
  const mine = w.active && w.points > 0;
  const use = mine ? pointsFor(t, w.points) : pointsFor(t);
  if (use <= 0) return null;
  const tier = mine ? (w.tier || 'gold') : 'gold';
  return (
    <div className={`spp spp--${variant}${mine ? ' spp--mine' : ''} ${className}`.trim()}>
      <span className="spp__coin" aria-hidden="true"><img src={`/public/img/3d/coin-${tier}.webp`} alt="" width="44" height="42" loading="lazy" /></span>
      <span className="spp__body">
        <small>{mine ? 'With your SORA Points' : 'SORA members pay'}</small>
        <b><span className="spp__pay">{money(t - use)}</span> <span className="spp__plus">+</span> <span className="spp__pts">{use.toLocaleString('en-IN')} points</span></b>
        <em>{mine
          ? `You have ${w.points.toLocaleString('en-IN')} points · up to ${POINTS_CAP}% of an order, paying online`
          : `1 point = ₹1 · up to ${POINTS_CAP}% of an order, paying online`}</em>
      </span>
      {!mine && !w.active && variant !== 'toast' && <Link className="spp__cta" to="/membership">Join <span aria-hidden="true">→</span></Link>}
      <i className="spp__shine" aria-hidden="true" />
      {variant === 'pdp' && <FlowStickers set="pdp" />}
    </div>
  );
}
