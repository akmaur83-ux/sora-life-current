import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { useStore } from '../lib/store.jsx';
import { doMission, indiaDay, loadNest, noteProduct, paidLine, SAY_EVENT, storeOfDay, useNest } from '../lib/chirpyNest.js';

/** Notices today's missions being done while someone browses, and has Chirpy say so. Draws nothing. Mounted once (main.jsx). */
export default function ChirpyMissions() {
  const { user } = useCustomerAuth();
  const { toasts } = useStore();
  const { pathname } = useLocation();
  const { nest } = useNest();
  const id = user?.id || null;
  const seen = useRef(new Set());
  const admin = /^\/admin(\/|$)/.test(pathname);

  // Read once per sign-in, a little after the page has settled.
  useEffect(() => {
    if (admin) return undefined;
    if (!id) { loadNest(null); return undefined; }
    const t = window.setTimeout(() => loadNest(id), 1800);
    return () => window.clearTimeout(t);
  }, [id, admin]);

  const finish = async (mission) => {
    const line = paidLine(await doMission(mission));
    if (line) window.dispatchEvent(new CustomEvent(SAY_EVENT, { detail: line }));
  };

  useEffect(() => {
    if (admin) return;
    const n = noteProduct(pathname);
    if (!nest) return;
    if (n >= 3) finish('look3');
    if (pathname.startsWith(storeOfDay(indiaDay())[0])) finish('store');
  }, [pathname, nest?.day, admin]);

  useEffect(() => {
    for (const t of toasts || []) {
      if (seen.current.has(t.id)) continue;
      seen.current.add(t.id);
      if (t.kind === 'wish' && t.message === 'Saved to wishlist') finish('wish');
    }
  }, [toasts]);
  return null;
}
