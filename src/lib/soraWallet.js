import { useEffect, useState } from 'react';
import { fetchMyMembership, POINTS_CAP } from './membership.js';
import { useCustomerAuth } from './customerAuth.jsx';

// ============================================================
// The shopper's SORA Points, for showing what an item costs with them (owner, 2026-12-19: "sora tokens kafi
// jgah dikhao ... pdp mein bhi dikhao ki itne tokens ke sath itne ka pdega"). Read once per signed-in session
// and shared by every price on the page. Display only: the checkout server decides what an order really uses.
// ============================================================
let cache = { key: null, promise: null };

function load(key) {
  if (cache.key !== key || !cache.promise) cache = { key, promise: fetchMyMembership().catch(() => null) };
  return cache.promise;
}

/** Drop the cached wallet (after an order, so the next page reads the new balance). */
export function refreshSoraWallet() { cache = { key: null, promise: null }; }

/** { ready, active, points, tier, key } (key: whose answer it is) for the signed-in shopper; inactive and 0 points for everyone else. */
export function useSoraWallet() {
  const { session } = useCustomerAuth();
  const key = session?.user?.id || null;
  const [w, setW] = useState({ ready: !key, active: false, points: 0, tier: null, key });
  useEffect(() => {
    if (!key) { setW({ ready: true, active: false, points: 0, tier: null, key }); return undefined; }
    let on = true;
    load(key).then((d) => {
      if (!on) return;
      setW({ ready: true, active: Boolean(d?.member?.active), points: Number(d?.points) || 0, tier: d?.member?.tier || null, key, failed: d == null,
        name: d?.member?.card_name || '', expires: d?.member?.expires_at || null });
    });
    return () => { on = false; };
  }, [key]);
  return w;
}

/** Points that may go towards an order of `total` rupees: up to 30% of it, and no more than `points`. */
export function pointsFor(total, points = Infinity) {
  const cap = Math.floor((Math.max(0, Number(total) || 0) * POINTS_CAP) / 100);
  return Math.max(0, Math.min(cap, Math.floor(Number(points) || 0)));
}
