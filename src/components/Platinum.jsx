import { lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { useSoraWallet } from '../lib/soraWallet.js';
import { demoTier, demoWelcome } from '../lib/notifications.js';
import { testTheme, THEME_OFF, THEME_TIERS } from '../lib/memberTheme.js';

// ============================================================
// The Platinum member's experience (owner, 2026-12-21, round 2: "ita time lga ke bs colur or ribbon lgaya
// tumne?"). More than a recolour: a ribbon bar with their name and points and a small menu under every store
// header, a private collection of picks, and luxe notes on the cart and the
// order-placed page. This file is tiny and in the main bundle; the parts themselves load on demand
// (PlatinumParts.jsx), only for a signed-in, active Platinum member. Everyone else gets null and downloads nothing.
// Look and experience only: no price, offer, points, cart, checkout or payment logic.
// ============================================================
const Parts = lazy(() => import('./PlatinumParts.jsx'));

/** { on, name, points, expires } for a signed-in, active Platinum member; { on: false } for everyone else. */
export function usePlatinum() {
  const { user, loading } = useCustomerAuth() || {};
  const w = useSoraWallet();
  const test = testTheme();
  if (THEME_TIERS.includes(demoTier())) { const d = demoWelcome(); return { on: true, name: d.card_name, points: d.points, expires: d.expires_at, tier: d.tier }; }
  if (test) return { on: true, name: 'Akshay Kumar', points: 3200, expires: '2027-03-21T00:00:00Z', tier: test };
  const on = !loading && w.ready && !w.failed && w.key === (user?.id || null) && w.active && THEME_TIERS.includes(w.tier);
  return on ? { on: true, name: w.name || '', points: w.points, expires: w.expires, tier: w.tier } : { on: false };
}

/** Where a Platinum part goes: <PlatinumSlot part="bar|picks|cart|order" />. Null for everyone else. */
export default function PlatinumSlot({ part, ...rest }) {
  const p = usePlatinum();
  const { pathname } = useLocation();
  if (!p.on || THEME_OFF.test(pathname)) return null;
  return (
    <Suspense fallback={null}>
      <Parts part={part} member={p} {...rest} />
    </Suspense>
  );
}
