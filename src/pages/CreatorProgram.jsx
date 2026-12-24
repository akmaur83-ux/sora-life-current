import { useState } from 'react';
import FunNote from '../components/FunNote.jsx';
import { Link } from 'react-router-dom';
import { DEFAULT_LADDER } from '../lib/creatorTiers.js';
import { Coin3D, Render3D } from '../components/Sora3D.jsx';
import Icon from '../components/Icon.jsx';
import EarnWays from '../components/EarnWays.jsx';
import { Backdrop, HubSwitch, useHubChrome } from './Membership.jsx';
import { usePageMeta } from '../lib/pageMeta.js';

// ============================================================
// /creators — SORA Creator, "Share & earn" (owner, 2026-12-18). The live ladder (0060: 14 levels,
// 10% to 25%, a reward at every level; DEFAULT_LADDER mirrors it), photoreal rank crests and league medals, a first-year example
// and the rules. Applying happens in Account › Creator Program. Payouts are not open yet and the page says so.
// ============================================================
const inr = (n) => Math.round(n).toLocaleString('en-IN');
const LEAGUE_OF = { Rise: 'kaansa', Premium: 'kaansa', Elite: 'chandi', Royale: 'sona', Prime: 'sona', Supreme: 'heera', Crown: 'heera' };
const LEAGUES = [
  ['Kaansa', 'Bronze', 'Levels 1–3', 'kaansa'], ['Chandi', 'Silver', 'Levels 4–6', 'chandi'],
  ['Sona', 'Gold', 'Levels 7–10', 'sona'], ['Heera', 'Diamond', 'Levels 11 and up', 'heera'],
];

/** The ranks, two levels each: rank, levels, sales from, rate range, and the levels themselves. Pure. */
export function rankRows(ladder = DEFAULT_LADDER) {
  const out = [];
  for (const l of ladder) {
    const last = out[out.length - 1];
    if (last && last.rank === l.rank) { last.to = l.level; last.rateTo = l.rate; last.levels.push(l); } else out.push({ rank: l.rank, from: l.level, to: l.level, threshold: l.threshold, rate: l.rate, rateTo: l.rate, levels: [l] });
  }
  return out;
}

/** Month by month at a steady monthly sales figure: the rate climbs with lifetime sales. Pure. */
export function firstYear(monthly, ladder = DEFAULT_LADDER) {
  const at = (total) => ladder.reduce((cur, l) => (total >= l.threshold ? l : cur), ladder[0]);
  let total = 0; let year = 0; let first = null; let last = null;
  for (let m = 1; m <= 12; m += 1) {
    const l = at(total); const earn = monthly * l.rate / 100;
    if (m === 1) first = { earn, rate: l.rate };
    if (m === 12) last = { earn, rate: l.rate };
    year += earn; total += monthly;
  }
  return { first, last, year, end: at(total) };
}

const STEPS = [
  ['Apply, free', 'Tell us where you share: Instagram, YouTube or your community. We review every application.'],
  ['Verify once', 'PAN and bank details, needed before your first payout. Kept private.'],
  ['Share your link and code', 'Every order through them for 30 days is yours.'],
  ['Earn on every delivered order', 'From 10% on your first sale. Each level lifts the rate on every sale after it, up to 25%, and brings a reward.'],
];
const NEVER = [
  'Charge you to become a Creator, or sell a faster way up.',
  'Let a paid membership raise your commission.',
  'Pay on anyone’s joining fee. Only delivered product orders earn.',
  'Pay for levels deep in a team. You earn on your own audience only.',
  'Count your own orders, cancellations or returns.',
];

export default function CreatorProgram() {
  usePageMeta({ title: 'SORA Creator · Share & earn up to 25%', description: 'Share the SORA LIFESTYLE products you love and earn 10% to 25% on every delivered order. Free to join, 14 levels from Rise to Crown, a reward at every level.', path: '/creators' });
  const [sales, setSales] = useState(20000);
  const y = firstYear(sales);
  const ranks = rankRows();
  useHubChrome('gold');
  return (
    <div className="sc sc--gold sc--creator">
      <Backdrop />
      <div className="sc-wrap">
        <HubSwitch />
        <FunNote set="creator" className="fun--inline fun--hub" />
        <section className="sc-hero">
          <div className="sc-hero__text">
            <p className="sc-eyebrow"><span />SORA Creator · free for everyone</p>
            <h1 className="sc-h1">Share. Earn. <em className="sc-shimmer">Rise to Crown.</em></h1>
            <p className="sc-lede">Share the SORA LIFESTYLE products you love. Every delivered order through your link earns you commission: 10% from your first sale, up to 25% at Crown, with a reward at every level.</p>
            <div className="sc-hero__cta">
              <Link className="sc-cta" to="/account/creator"><span className="sc-sheen" aria-hidden="true" />Apply free</Link>
              <Link className="sc-ghost" to="/creator">Creator sign in</Link>
            </div>
          </div>
          <div className="sc-stage sc-stage--creator" aria-hidden="true">
            <div className="sc-rays"><span /></div>
            <Render3D name="rank-crown" size={250} float eager className="sc-stage__crest" />
            <Coin3D size={96} className="sc-stage__coin" />
            <Render3D name="medal-heera" size={110} float delay={1.3} className="sc-stage__medal" />
            <Coin3D size={50} delay={1.6} className="sc-stage__coin2" />
          </div>
        </section>

        <ol className="sc-steps">
          {STEPS.map(([title, body], i) => (
            <li key={title}><span className="sc-steps__n">{i + 1}</span><div><strong>{title}</strong><p>{body}</p></div></li>
          ))}
        </ol>

        <EarnWays />

        <section className="sc-store" aria-labelledby="sc-store-h">
          <img className="sc-store__art" src="/public/img/3d/boutique.webp" alt="" width="720" height="720" loading="lazy" decoding="async" />
          <div className="sc-store__txt">
            <p className="sc-eyebrow"><span />New · SORA Store</p>
            <h2 className="sc-h2" id="sc-store-h">Your own store, <em>your prices</em></h2>
            <ul>
              <li>Your link, your name, your own shopfront: six 3D shopfronts, twelve colour themes, eight textures.</li>
              <li>Earn SORA’s margin on every sale, plus whatever you add up to the MRP.</li>
              <li>SORA packs, ships and handles returns. You just share.</li>
              <li>Opening a store is for Platinum and Platinum Royal members.</li>
            </ul>
            <Link className="sc-cta" to="/stores"><span className="sc-sheen" aria-hidden="true" />See SORA Stores</Link>
          </div>
        </section>

        <div className="sc-orn" aria-hidden="true"><span /><svg viewBox="0 0 12 12"><path d="M6 0l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" /></svg><span /></div>

        <section className="sc-calc sc-ring" aria-label="Your first year">
          <p className="sc-eyebrow"><span />Your first year</p>
          <h2 className="sc-h2">See where you could reach</h2>
          <label className="sc-calc__label" htmlFor="sc-sales">Your followers buy, each month: <strong>₹{inr(sales)}</strong></label>
          <input id="sc-sales" type="range" min="2000" max="150000" step="1000" value={sales} onChange={(e) => setSales(Number(e.target.value))} />
          <div className="sc-calc__pair">
            <div><span>Month 1, at {y.first.rate}%</span><b>₹{inr(y.first.earn)}</b></div>
            <div><span>Month 12, at {y.last.rate}%</span><b>₹{inr(y.last.earn)}</b></div>
          </div>
          <div className="sc-calc__end"><span className="sc-sheen" aria-hidden="true" />
            <div><small>After 12 months</small><em>{y.end.rank} · Level {y.end.level}</em></div>
            <div><small>earned in the year</small><b>₹{inr(y.year)}</b></div>
          </div>
          <p className="sc-fine">An example on delivered orders at a steady monthly figure. Not a promise of income.</p>
        </section>

        <section className="sc-ranks" aria-label="Ranks and rates">
          <p className="sc-eyebrow"><span />Seven ranks · fourteen levels</p>
          <h2 className="sc-h2">Your rate rises <em>with you</em></h2>
          <p className="sc-lede">Levels count your delivered sales, all time. Members and non-members climb the same ladder.</p>
          <div className="sc-ranks__list" role="table" aria-label="Creator levels">
            <div className="sc-ranks__head" role="row"><span role="columnheader">Level</span><span role="columnheader">Sales from</span><span role="columnheader">You earn</span><span role="columnheader">Reward</span></div>
            {ranks.map((r) => (
              <div key={r.rank} className="sc-ranks__group" role="rowgroup">
                <div className="sc-ranks__rank" role="row"><span role="rowheader"><Render3D name={`rank-${r.rank.toLowerCase()}`} size={48} /><span><b>{r.rank}</b><small>Levels {r.from}–{r.to} · {r.rate === r.rateTo ? `${r.rate}%` : `${r.rate}–${r.rateTo}%`}</small></span></span></div>
                {r.levels.map((l) => (
                  <div key={l.level} className="sc-ranks__row" role="row">
                    <span role="cell" className="sc-ranks__lv">Level {l.level}</span>
                    <span role="cell">₹{inr(l.threshold)}</span>
                    <span role="cell" className="sc-ranks__rate">{l.rate}%</span>
                    <span role="cell"><span className="sc-ranks__reward"><Icon name="gift" size={13} />Reward</span></span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <p className="sc-fine">Every level unlocks a reward; we share what it is when you reach it. Past Crown, a new level every ₹25,000 of sales, at 25%.</p>
        </section>

        <section className="sc-leagues" aria-label="Monthly leagues">
          <p className="sc-eyebrow"><span />Monthly seasons</p>
          <h2 className="sc-h2">Four leagues of <em>metal</em></h2>
          <p className="sc-lede">Each month you compete only with creators at your stage. Every ₹10 of sales is a point.</p>
          <div className="sc-leagues__grid">
            {LEAGUES.map(([name, metal, levels, key], i) => (
              <div key={key} className={`sc-league sc-league--${key}`}>
                <span className="sc-sheen" aria-hidden="true" />
                <Render3D name={`medal-${key}`} size={92} float delay={i * 0.7} />
                <em>{name}</em><small>{metal} · {levels}</small>
              </div>
            ))}
          </div>
        </section>

        <section className="sc-rewards" aria-label="Rewards">
          <p className="sc-eyebrow"><span />More than commission</p>
          <h2 className="sc-h2">Rewards on the way up</h2>
          <ul>
            <li><b>A reward at every level</b><span>From Level 1 to Crown, each new level unlocks a reward. We share what it is when you get there.</span></li>
            <li><b>Your own code</b><span>From Elite, choose a code in your name. Old links keep working.</span></li>
            <li><b>Badges and Bharat Yatra</b><span>First sale, ₹10k Club, Lakhpati, every state your orders reach.</span></li>
          </ul>
        </section>

        <section className="sc-never" aria-label="What SORA never does">
          <h2 className="sc-h3">What SORA never does</h2>
          <ul>{NEVER.map((n) => <li key={n}>{n}</li>)}</ul>
          <p className="sc-fine">Payouts to your bank are opening soon. Until then, everything you earn builds up in your creator dashboard.</p>
        </section>

        <div className="sc-end">
          <Link className="sc-cta" to="/account/creator"><span className="sc-sheen" aria-hidden="true" />Apply free</Link>
          <Link className="sc-ghost" to="/membership">See membership plans</Link>
        </div>
      </div>
    </div>
  );
}
