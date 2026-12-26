import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useStore } from '../lib/store.jsx';
import { products } from '../data/products.js';
import { QUOTES, quoteSetFor, CHIRPY_LINES } from '../lib/funQuotes.js';
import { mascotSrc, MASCOT_NAME } from '../lib/mascot.js';
import { readConsent, CONSENT_EVENT } from '../lib/consent.js';
import { lookStill, SAY_EVENT, useNest } from '../lib/chirpyNest.js';
import { cartChange, film, react, reactFor, toastReact } from '../lib/chirpyFilm.js';
import { chirpyPicks, PICK_LINES, withPoints } from '../lib/chirpyPicks.js';
import { smallPhoto } from '../lib/productImageVariants.js';
import { money } from '../lib/format.js';
import ChirpyFilm from './ChirpyFilm.jsx';
import { renewed } from '../lib/chirpyTalk.js';

// ============================================================
// Chirpy on every page (owner, 2026-12-19; feelings everywhere 2026-12-22: "product pe click kiya to emotion, add to
// cart, remove … har cheez ka different emotion, and dance randomly"). Floats in the bottom-left corner. He feels
// something about what is being done (lib/chirpyFilm.js), dances or fools about every so often, and now and then
// points at a product he likes, at its real price. Out of the way: above the bottom bar and any buy bar, waits while
// the cookie choices are open, can be sent away for the visit, quiet on the checkout, never on the admin. He makes no
// sound here. Under reduced motion he stands still. Gone for a day and back by request (owner, 2026-12-26, the evening: "pehle jaisa kro");
// a tap brings the big one, who talks (ChirpyPop, loaded only then).
// ============================================================
const Pop = lazy(() => import('./ChirpyPop.jsx'));
const HIDE_KEY = 'sora:chirpy-away';
const SKIP = /^\/(?:admin|invoice|login|signin|chirpy|games)/;
const QUIET = /^\/(?:checkout|account|passport|creator)/; // someone is filling something in: feelings only, no chatter or picks
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export default function ChirpyBuddy() {
  const { pathname } = useLocation();
  const { toasts, cart } = useStore();
  const [away, setAway] = useState(() => { try { return sessionStorage.getItem(HIDE_KEY) === '1'; } catch { return false; } });
  const [waiting, setWaiting] = useState(() => !readConsent());
  const [open, setOpen] = useState(false); // the big one
  const [say, setSay] = useState(null);           // { text, product? }
  const [act, setAct] = useState({ feel: 'hover', turn: 0 });
  const { nest, look } = useNest(); // what he's wearing, and today's missions (lib/chirpyNest.js)
  const reduced = useRef(false);
  const seen = useRef(new Set());
  const last = useRef(null);
  const back = useRef(0); const quiet = useRef(0); const busyTill = useRef(0);
  const added = useRef(0);
  const lookNow = useRef(look); lookNow.current = look;

  useEffect(() => { reduced.current = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false; return () => { window.clearTimeout(back.current); window.clearTimeout(quiet.current); }; }, []);
  // Wait until the cookie choices are made, then come in.
  useEffect(() => {
    if (!waiting) return undefined;
    const check = () => { if (readConsent()) setWaiting(false); };
    const t = window.setInterval(check, 1500);
    window.addEventListener(CONSENT_EVENT, check);
    return () => { window.clearInterval(t); window.removeEventListener(CONSENT_EVENT, check); };
  }, [waiting]);

  const speak = (text, ms = 5000, product = null) => { if (!text) return; setSay({ text, product }); window.clearTimeout(quiet.current); quiet.current = window.setTimeout(() => setSay(null), ms); };
  /** Show a feeling for a moment, then go back to hovering. */
  const feel = (id) => {
    last.current = id; if (reduced.current) return; const f = film(id, lookNow.current); const ms = 700 + (f.loop ? Math.max(2, Math.round(3.4 / f.secs)) * f.secs : f.secs + 0.5) * 1000;
    setAct((a) => ({ feel: id, turn: a.turn + 1 })); busyTill.current = Date.now() + ms; window.clearTimeout(back.current); back.current = window.setTimeout(() => setAct((a) => ({ feel: 'hover', turn: a.turn + 1 })), ms);
  };
  const on = (what, { talk = 1, ms } = {}) => { const r = react(what, last.current); feel(r.feel); if (r.line && Math.random() < talk) speak(r.line, ms); return r; };
  const suggest = () => {
    const [p] = chirpyPicks(products, { seed: `${Date.now()}`, count: 1 }); if (!p || pathname.endsWith(`/${p.slug}`)) return false;
    feel(pick(['love', 'excited', 'proud', 'surprised'])); speak(pick(PICK_LINES), 8000, { name: p.name, href: `/product/${p.slug}`, image: p.image, price: p.price, off: withPoints(p.price).off }); return true;
  };
  const off = away || waiting || open || SKIP.test(pathname);
  useEffect(() => { if (SKIP.test(pathname)) setOpen(false); else if (renewed()) setOpen(true); }, [pathname]);

  // A page opened: how he feels about it, or a line for it. Then, while it stays open, something every so often.
  useEffect(() => {
    if (off || reduced.current) return undefined;
    setSay(null); const calm = QUIET.test(pathname); const kind = reactFor(pathname) || (document.querySelector('.fun__chirpy[src*="lost"]') ? 'lost' : null);
    const first = window.setTimeout(() => { if (kind) on(kind, { talk: kind === 'product' ? 0.75 : 1 }); else feel('happy'); if (!calm && (!kind || kind === 'home')) { const page = QUOTES[quoteSetFor(pathname)] || []; speak(Math.random() < 0.5 && page.length ? pick(page)[0] : pick(CHIRPY_LINES)); } }, kind === 'product' ? 900 : 2200);
    let n = 0; let next = 0;
    const later = () => { next = window.setTimeout(() => {
      if (!document.hidden && Date.now() > busyTill.current) { n += 1; if (calm) feel(react('random', last.current).feel); else if (n % 4 === 2 && suggest()) { /* he pointed at something */ } else if (n % 4 === 0) { feel(react('random', last.current).feel); speak(pick(CHIRPY_LINES)); } else feel(react('random', last.current).feel); }
      later(); }, 11000 + Math.random() * 9000); };
    later();
    return () => { window.clearTimeout(first); window.clearTimeout(next); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, off]);

  // Something was added, saved, or couldn't be: the message on the screen says which.
  useEffect(() => {
    for (const t of toasts || []) { if (seen.current.has(t.id)) continue; seen.current.add(t.id); const what = toastReact(t); if (what === 'cart_add') added.current = Date.now(); if (what && !off) on(what, { ms: 3800 }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toasts]);
  // Something left the cart, or there is more or less of it.
  const before = useRef(null); const at = useRef('');
  useEffect(() => {
    const now = (cart || []).map((l) => ({ key: l.key, qty: l.qty })); const what = cartChange(before.current, now); before.current = now;
    if (what && !off && !(what === 'cart_more' && Date.now() - added.current < 800) && !(what === 'cart_remove' && /^\/checkout|^\/order/.test(pathname)) && !(now.length === 0 && at.current !== pathname)) { on(what, { ms: 3800, talk: what === 'cart_remove' ? 1 : 0.6 }); }
    at.current = pathname;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart]);
  // Coming back to the tab, or sitting still for a long while.
  useEffect(() => {
    if (off || reduced.current) return undefined; let left = 0; let idle = 0;
    const seenAgain = () => { if (document.hidden) { left = Date.now(); return; } if (left && Date.now() - left > 20000) on('back'); left = 0; };
    const awake = () => { window.clearTimeout(idle); idle = window.setTimeout(() => { if (!document.hidden) on('idle'); }, 75000); }; awake();
    document.addEventListener('visibilitychange', seenAgain); for (const e of ['pointerdown', 'scroll', 'keydown']) window.addEventListener(e, awake, { passive: true });
    return () => { window.clearTimeout(idle); document.removeEventListener('visibilitychange', seenAgain); for (const e of ['pointerdown', 'scroll', 'keydown']) window.removeEventListener(e, awake); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [off]);
  // A mission was just done: he says so, on any page.
  useEffect(() => {
    const done = (e) => { on('mission'); speak(String(e.detail), 5200); };
    window.addEventListener(SAY_EVENT, done);
    return () => window.removeEventListener(SAY_EVENT, done);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (SKIP.test(pathname) || waiting) return null;
  if (away) {
    return (
      <button type="button" className="chb-tab" onClick={() => { setAway(false); try { sessionStorage.removeItem(HIDE_KEY); } catch { /* ignore */ } }} aria-label={`Bring ${MASCOT_NAME} back`}>
        <img src={mascotSrc('wave')} alt="" width="34" height="34" />
      </button>
    );
  }
  const onTap = () => { setSay(null); setOpen(true); };
  const sendAway = () => { setAway(true); try { sessionStorage.setItem(HIDE_KEY, '1'); } catch { /* ignore */ } };
  const todo = nest ? nest.missions.length - nest.done.length : 0; const it = say?.product;
  return (
    <>
    <div className={`chb${say ? ' has-say' : ''}`} data-feel={act.feel}>
      {say && (
        <div className="chb__say" role="status">
          <b>{MASCOT_NAME}</b> {say.text}
          {it ? (
            <Link to={it.href} className="chb__pick" onClick={() => setSay(null)}><img src={smallPhoto(it.image, 44)} alt="" width="44" height="44" /><span><i>{it.name}</i><strong>{money(it.price)}</strong>{it.off > 0 && <em>Members: up to {money(it.off)} off with SORA Points</em>}</span></Link>
          ) : <Link to="/chirpy" className="chb__nest">{todo > 0 ? `${todo} mission${todo === 1 ? '' : 's'} today` : 'Visit my nest'}</Link>}
          <button type="button" className="chb__x" onClick={sendAway} aria-label={`Hide ${MASCOT_NAME} for this visit`}>×</button>
        </div>
      )}
      <button type="button" className="chb__bird" onClick={onTap} aria-label={`${MASCOT_NAME}, the SORA mascot. Tap him and talk.`}>
        {reduced.current ? <img src={look ? lookStill(look) : mascotSrc('wave')} alt="" width="96" height="96" /> : <ChirpyFilm feel={act.feel} look={look} turn={act.turn} />}
      </button>
    </div>
    {open && <Suspense fallback={null}><Pop onClose={() => setOpen(false)} /></Suspense>}
    </>
  );
}
