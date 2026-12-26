import { accountName } from '../lib/accountName.js';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PointsWallet, WalletView } from '../components/MemberCard.jsx';
import { fetchMyMembership } from '../lib/membership.js';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { Backdrop, HubSwitch, useHubChrome } from './Membership.jsx';
import { demoTier, demoWelcome } from '../lib/notifications.js';
import { usePageMeta } from '../lib/pageMeta.js';

// ============================================================
// /wallet — the SORA Points wallet, third in the hub (owner, 2026-12-18: "membership ke right mein jo dashboard ka option
// hai uski jgah sora points ka wallet rakho and wallet normal logo ko bhi dikhe ... ek normal sa card sabko milega").
// Signed out: a sample Points card and a sign-in. Signed in: your own wallet — the numbered metal card for a member,
// the forest-green SORA Points card for everyone else. The creator dashboard stays at /account/creator.
// ============================================================
export default function Wallet() {
  usePageMeta({ title: 'SORA Points wallet', description: 'Your SORA Points: 1 point is ₹1 off, for up to 15% of an order. See your balance, history and card.', path: '/wallet' });
  const auth = useCustomerAuth(); const { user } = auth;
  // Preview builds' demo mode (never the live domain): the sample member's wallet, so the welcome film has a card to land on.
  const demo = demoTier(); const session = demo ? 'demo' : auth.session; const loading = demo ? false : auth.loading;
  const [d, setD] = useState(undefined);
  useEffect(() => {
    if (!session) { setD(null); return undefined; }
    let live = true;
    setD(undefined);
    if (demo) { import('./MembershipPreview.jsx').then((m) => { if (!live) return; const s = m.sampleWallet(demo); const w = demoWelcome(); setD({ ...s, points: w.points, member: { ...s.member, card_name: w.card_name, expires_at: w.expires_at } }); }); return () => { live = false; }; }
    fetchMyMembership().then((v) => { if (live) setD(v || { points: 0, history: [] }); });
    return () => { live = false; };
  }, [session, demo]);
  useHubChrome(d?.member?.tier || 'gold');
  // The member wallet's own chrome (2026-12-19): header and bar take the wallet's silk colour.
  useEffect(() => { if (!d?.member) return undefined; const r = document.documentElement; r.classList.add('sora-wallet'); return () => r.classList.remove('sora-wallet'); }, [d?.member]);
  const name = accountName(user) || user?.email?.split('@')[0] || 'SORA Member';
  return (
    <div className={`sc sc--${d?.member?.tier || 'gold'} sc--wallet${d?.member ? ` wl-page wl-page--${d.member.tier}` : ''}`}>
      {!d?.member && <Backdrop />}
      <div className="sc-wrap">
        {!d?.member && <HubSwitch />}
        {!d?.member && <header className="sw-head">
          <p className="sc-eyebrow"><span />SORA Points</p>
          <h1 className="sc-h1">Your <em className="sc-shimmer">wallet</em></h1>
          <p className="sc-lede">Every SORA LIFESTYLE account has a SORA Points card. One point is ₹1 off; use them for up to 15% of any order.</p>
        </header>}
        {loading || d === undefined ? <p className="sc-fine">Loading your wallet…</p>
          : !session ? (
            <div className="sw-guest">
              <div className="sw-guest__cta">
                <Link className="sc-cta" to="/account"><span className="sc-sheen" aria-hidden="true" />Sign in to see your points</Link>
                <p className="sc-fine">New here? Signing up is free and your SORA Points card comes with it. Below is a sample.</p>
              </div>
              <PointsWallet data={{ points: 0, history: [] }} name="Your Name" sample />
            </div>
          ) : d?.member ? <WalletView data={d} /> : <PointsWallet data={d} name={name} />}
        <p className="sw-creator">Creating with SORA? <Link to="/account/creator">Your creator dashboard →</Link></p>
      </div>
    </div>
  );
}
