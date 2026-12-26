import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { mascotSrc } from '../lib/mascot.js';
import { readConsent, CONSENT_EVENT } from '../lib/consent.js';
import { SAY_EVENT } from '../lib/chirpyNest.js';
import { renewed } from '../lib/chirpyTalk.js';

// ============================================================
// The way to Chirpy from every page (owner, 2026-12-26: the little one that used to hop about in the corner is gone; the big one comes at
// once). A small tab at the left edge, still and silent; one tap opens him (ChirpyPop). It says a line only when a mission has just been
// done. Never on the admin, sign-in, invoices, games or the checkout; his own page has him already.
// ============================================================
const Pop = lazy(() => import('./ChirpyPop.jsx'));
const SKIP = /^\/(?:admin|invoice|login|signin|chirpy|games|checkout|grocery\/checkout)(?:\/|$)/;

export default function ChirpyDoor() {
  const { pathname } = useLocation(); const [open, setOpen] = useState(false); const [waiting, setWaiting] = useState(() => !readConsent()); const [say, setSay] = useState(null); const quiet = useRef(0); const skip = SKIP.test(pathname);
  useEffect(() => { // after the cookie choices, so nothing covers them
    if (!waiting) return undefined; const check = () => { if (readConsent()) setWaiting(false); }; const t = window.setInterval(check, 1500); window.addEventListener(CONSENT_EVENT, check); return () => { window.clearInterval(t); window.removeEventListener(CONSENT_EVENT, check); };
  }, [waiting]);
  useEffect(() => { const done = (e) => { setSay(String(e.detail)); window.clearTimeout(quiet.current); quiet.current = window.setTimeout(() => setSay(null), 5200); }; window.addEventListener(SAY_EVENT, done); return () => { window.removeEventListener(SAY_EVENT, done); window.clearTimeout(quiet.current); }; }, []);
  useEffect(() => { if (skip) setOpen(false); else if (renewed()) setOpen(true); }, [skip, pathname]);
  if (skip || waiting) return null;
  return (
    <>
      <button type="button" className="chb-tab" onClick={() => { setSay(null); setOpen(true); }} aria-label="Talk to Chirpy"><img src={mascotSrc('wave')} alt="" width="34" height="34" /></button>
      {say && !open && <p className="chb-word" role="status">{say}</p>}
      {open && <Suspense fallback={null}><Pop onClose={() => setOpen(false)} /></Suspense>}
    </>
  );
}
