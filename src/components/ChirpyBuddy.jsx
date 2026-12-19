import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useStore } from '../lib/store.jsx';
import { QUOTES, quoteSetFor, CHIRPY_LINES, CHIRPY_CART } from '../lib/funQuotes.js';
import { animSrc, mascotSrc, MASCOT_NAME } from '../lib/mascot.js';
import { readConsent, CONSENT_EVENT } from '../lib/consent.js';

// ============================================================
// Chirpy on every page (owner, 2026-12-19: "yeh muje har page pe har jgah nazar a jani chahiye apni cute cute lines
// ke sath ... movement do dher sari and dance bhi"). Floats in the bottom-left corner, wings fluttering; every
// little while says a line for the page; dances when tapped and when something lands in the cart. Out of the way:
// above the bottom bar and any buy bar, waits while the cookie choices are open, can be sent away for the visit,
// never on the admin. Under reduced motion it stands still and only speaks when tapped.
// ============================================================
const HIDE_KEY = 'sora:chirpy-away';
const SKIP = /^\/(?:admin|invoice|login|signin)/;
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export default function ChirpyBuddy() {
  const { pathname } = useLocation();
  const { toasts } = useStore();
  const [away, setAway] = useState(() => { try { return sessionStorage.getItem(HIDE_KEY) === '1'; } catch { return false; } });
  const [waiting, setWaiting] = useState(() => !readConsent());
  const [say, setSay] = useState(null);
  const [move, setMove] = useState('hover');
  const reduced = useRef(false);
  const seen = useRef(new Set());
  const timers = useRef([]);
  const later = (fn, ms) => { const t = window.setTimeout(fn, ms); timers.current.push(t); return t; };

  useEffect(() => { reduced.current = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false; }, []);
  // Wait until the cookie choices are made, then come in.
  useEffect(() => {
    if (!waiting) return undefined;
    const check = () => { if (readConsent()) setWaiting(false); };
    const t = window.setInterval(check, 1500);
    window.addEventListener(CONSENT_EVENT, check);
    return () => { window.clearInterval(t); window.removeEventListener(CONSENT_EVENT, check); };
  }, [waiting]);

  const lineFor = () => {
    const page = QUOTES[quoteSetFor(pathname)] || [];
    return Math.random() < 0.5 && page.length ? pick(page)[0] : pick(CHIRPY_LINES);
  };
  const speak = (text, ms = 5200) => { setSay(text); later(() => setSay((s) => (s === text ? null : s)), ms); };
  const dance = (ms = 3200) => { if (reduced.current) return; setMove('dance'); later(() => setMove('hover'), ms); };

  // A line soon after each page opens, then every so often while the page stays open.
  useEffect(() => {
    if (away || waiting || SKIP.test(pathname) || reduced.current) return undefined;
    setSay(null); setMove('wave');
    later(() => setMove('hover'), 2600);
    const first = later(() => speak(lineFor()), 3500);
    const every = window.setInterval(() => { speak(lineFor()); if (Math.random() < 0.35) dance(2400); }, 26000);
    return () => { window.clearTimeout(first); window.clearInterval(every); timers.current.forEach(window.clearTimeout); timers.current = []; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, away, waiting]);

  // Something landed in the cart: a little dance.
  useEffect(() => {
    for (const t of toasts || []) {
      if (seen.current.has(t.id)) continue;
      seen.current.add(t.id);
      if (t.kind === 'cart' && /^Added to cart/.test(String(t.message))) { dance(3000); speak(pick(CHIRPY_CART), 3200); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toasts]);

  if (SKIP.test(pathname) || waiting) return null;
  if (away) {
    return (
      <button type="button" className="chb-tab" onClick={() => { setAway(false); try { sessionStorage.removeItem(HIDE_KEY); } catch { /* ignore */ } }} aria-label={`Bring ${MASCOT_NAME} back`}>
        <img src={mascotSrc('wave')} alt="" width="34" height="25" />
      </button>
    );
  }
  const onTap = () => { dance(); speak(pick(CHIRPY_LINES), 4600); };
  const sendAway = () => { setAway(true); try { sessionStorage.setItem(HIDE_KEY, '1'); } catch { /* ignore */ } };
  const src = reduced.current ? mascotSrc(move === 'dance' ? 'happy' : 'wave') : animSrc(move);
  return (
    <div className={`chb${say ? ' has-say' : ''}${move === 'dance' ? ' is-dancing' : ''}`}>
      {say && (
        <p className="chb__say" role="status">
          <b>{MASCOT_NAME}</b> {say}
          <button type="button" className="chb__x" onClick={sendAway} aria-label={`Hide ${MASCOT_NAME} for this visit`}>×</button>
        </p>
      )}
      <button type="button" className="chb__bird" onClick={onTap} aria-label={`${MASCOT_NAME}, the SORA mascot. Tap to make him dance.`}>
        <img src={src} alt="" width="86" height="64" />
      </button>
    </div>
  );
}
