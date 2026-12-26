import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { fetchPopup, useUnreadNotifications } from '../lib/notifications.js';

// ============================================================
// A message from the shop to this one customer, as a pop-up (0089; owner, 2026-12-26: "pop up notification specific ek ek ke account
// mein bej ske"). Asked for once the page has settled, and again when the bell's count changes, so a message sent while they are here
// arrives too. One at a time, never over checkout, a game, the admin or another pop-up, and at least a minute between two.
// ============================================================
const Card = lazy(() => import('./PopupCard.jsx'));
const NOT_HERE = /^\/(admin|cart|checkout|invoice|gift-receipt|passport|creator|login)(\/|$)|^\/(grocery|fashion|homeliving)\/(cart|checkout)(\/|$)|^\/games\/./;
const busy = () => [...document.querySelectorAll('[aria-modal="true"]:not([aria-hidden="true"])')].some((e) => e.getClientRects().length > 0)
  || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');

export default function PopupNotice() {
  const { user, recovery } = useCustomerAuth() || {};
  const { pathname } = useLocation();
  const uid = recovery ? null : user?.id || null;
  const unread = useUnreadNotifications(uid);
  const [msg, setMsg] = useState(null);
  const closedAt = useRef(0);
  const off = !uid || msg !== null || NOT_HERE.test(pathname);

  useEffect(() => {
    if (off) return undefined;
    let live = true; let t = 0;
    const show = (m) => { if (!live) return; if (busy()) t = window.setTimeout(() => show(m), 2000); else setMsg(m); };
    t = window.setTimeout(async () => {
      const m = await fetchPopup();
      if (m && !(m.ask === 'phone' && window.location.pathname === '/account/profile')) show(m);
    }, closedAt.current ? Math.max(3500, closedAt.current + 60000 - Date.now()) : 3500);
    return () => { live = false; window.clearTimeout(t); };
  }, [off, uid, unread, pathname]);
  useEffect(() => { setMsg(null); }, [uid]);

  if (!msg || !uid) return null;
  return <Suspense fallback={null}><Card msg={msg} onClose={() => { closedAt.current = Date.now(); setMsg(null); }} /></Suspense>;
}
