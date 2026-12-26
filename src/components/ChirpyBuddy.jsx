import { useEffect, useRef, useState } from 'react';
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
import ChirpyTalkFilm from './ChirpyTalkFilm.jsx';
import { allowed, canTalk, hangUp, interrupt, listen, setTalk, talkState, useTalk, warm } from '../lib/chirpyTalk.js';
import { Feelings, HEALS_MS, HEAL_LINE, HEAR_LINES, SLAP_LINES, SORRY_LINES } from '../lib/chirpyFeelings.js';

// ============================================================
// Chirpy on every page (owner, 2026-12-19; feelings everywhere 2026-12-22: "product pe click kiya to emotion, add to
// cart, remove … har cheez ka different emotion, and dance randomly"). Floats in the bottom-left corner. He feels
// something about what is being done (lib/chirpyFilm.js), dances or fools about every so often, and now and then
// points at a product he likes, at its real price. Out of the way: above the bottom bar and any buy bar, waits while
// the cookie choices are open, can be sent away for the visit, quiet on the checkout, never on the admin. He makes no
// sound outside his own page unless he is touched. Under reduced motion he stands still and only speaks when tapped.
// Talking (2026-12-26, lib/chirpyTalk.js): tap him and he listens and says it back in his own small voice, until it goes quiet. While he
// is listening a tap is a smack: "aai!", and more of them make him sad until someone says sorry or strokes him.
// ============================================================
const HIDE_KEY = 'sora:chirpy-away';
const SKIP = /^\/(?:admin|invoice|login|signin|chirpy|games)/;
const QUIET = /^\/(?:checkout|account|passport|creator)/; // someone is filling something in: feelings only, no chatter or picks
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export default function ChirpyBuddy() {
  const { pathname } = useLocation();
  const { toasts, cart } = useStore();
  const [away, setAway] = useState(() => { try { return sessionStorage.getItem(HIDE_KEY) === '1'; } catch { return false; } });
  const [waiting, setWaiting] = useState(() => !readConsent());
  const [say, setSay] = useState(null);           // { text, product? }
  const [act, setAct] = useState({ feel: 'hover', turn: 0 });
  const { nest, look } = useNest(); // what he's wearing, and today's missions (lib/chirpyNest.js)
  const reduced = useRef(false);
  const seen = useRef(new Set());
  const last = useRef(null);
  const back = useRef(0); const quiet = useRef(0); const busyTill = useRef(0);
  const added = useRef(0);
  const lookNow = useRef(look); lookNow.current = look;
  const talk = useTalk(); const chatting = talk.mode !== 'off'; const heart = useRef(null); heart.current ||= new Feelings(); const [sad, setSad] = useState(false); const heal = useRef(0); const lastTap = useRef(0); const rub = useRef(null);

  useEffect(() => { reduced.current = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false; return () => { window.clearTimeout(back.current); window.clearTimeout(quiet.current); window.clearTimeout(heal.current); }; }, []);
  // Wait until the cookie choices are made, then come in.
  useEffect(() => {
    if (!waiting) return undefined;
    const check = () => { if (readConsent()) setWaiting(false); };
    const t = window.setInterval(check, 1500);
    window.addEventListener(CONSENT_EVENT, check);
    return () => { window.clearInterval(t); window.removeEventListener(CONSENT_EVENT, check); };
  }, [waiting]);

  const speak = (text, ms = 5000, product = null, more = null) => { if (!text) return; setSay({ text, product, more }); window.clearTimeout(quiet.current); quiet.current = window.setTimeout(() => setSay(null), ms); };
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
  const off = away || waiting || SKIP.test(pathname);
  // ---------- talking to him ----------
  useEffect(() => { if (off && talkState().mode !== 'off') hangUp(); }, [off]);
  useEffect(() => () => { if (talkState().mode !== 'off') hangUp(); }, []);
  const wasOn = useRef(false);
  useEffect(() => {
    if (chatting && !wasOn.current && talk.mode !== 'asking') { wasOn.current = true; for (const k of ['talk', 'listen', 'ouch', 'sad']) { const i = new Image(); i.src = film(k, lookNow.current).src; } speak(pick(HEAR_LINES), 7000, null, 'chat'); }
    if (!chatting && (wasOn.current || talk.why)) { wasOn.current = false; const why = { denied: 'Mic band hai. Browser mein is site ka microphone allow kar do, phir baat karte hain.', nomic: 'Mic nahi mil raha mujhe. Zara check karoge?', muted: 'Meri awaaz band hai. Mere nest mein sound on kar do.', quiet: 'Main thodi der aaram kar leta hoon. Baat karni ho toh tap karna.' }[talk.why]; if (why) speak(why, 6500); else setSay(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [talk.mode, talk.why]);
  const chirp = (id) => import('../chirpy3d/sound.js').then((s) => { if (s.wake()) s.play(id, { over: false }); }, () => {});
  const start = () => { setSay(null); listen(); };
  const forgive = (line) => { window.clearTimeout(heal.current); setSad(false); feel('love'); chirp('better'); speak(line, 4200); };
  const kind = () => { if (heart.current.kind()) { interrupt(); forgive(pick(SORRY_LINES)); return true; } return false; };
  const slap = () => {
    interrupt(); const n = heart.current.slap(); feel('ouch'); chirp(['ouch', 'ouch2', 'cry'][n - 1]); speak(pick(SLAP_LINES[n]), n > 1 ? 9000 : 3600, null, n > 1 ? 'sorry' : null);
    if (n > 1) { setSad(true); window.clearTimeout(heal.current); heal.current = window.setTimeout(() => { heart.current.kind(); setSad(false); speak(HEAL_LINE, 3600); }, HEALS_MS); }
  };

  // A page opened: how he feels about it, or a line for it. Then, while it stays open, something every so often.
  useEffect(() => {
    if (off || reduced.current) return undefined;
    setSay(null); const calm = QUIET.test(pathname); const kind = reactFor(pathname) || (document.querySelector('.fun__chirpy[src*="lost"]') ? 'lost' : null);
    const first = window.setTimeout(() => { if (kind) on(kind, { talk: kind === 'product' ? 0.75 : 1 }); else feel('happy'); if (!calm && (!kind || kind === 'home')) { const page = QUOTES[quoteSetFor(pathname)] || []; speak(Math.random() < 0.5 && page.length ? pick(page)[0] : pick(CHIRPY_LINES)); } }, kind === 'product' ? 900 : 2200);
    let n = 0; let next = 0;
    const later = () => { next = window.setTimeout(() => {
      if (!document.hidden && Date.now() > busyTill.current && talkState().mode === 'off' && !heart.current.sad) { n += 1; if (calm) feel(react('random', last.current).feel); else if (n % 4 === 2 && suggest()) { /* he pointed at something */ } else if (n % 4 === 0) { feel(react('random', last.current).feel); speak(pick(CHIRPY_LINES)); } else feel(react('random', last.current).feel); }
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
    const awake = () => { window.clearTimeout(idle); idle = window.setTimeout(() => { if (!document.hidden && talkState().mode === 'off') on('idle'); }, 75000); }; awake();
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
  const onTap = async () => {
    if (rub.current?.done) { rub.current = null; return; } // that was a stroke
    const again = Date.now() - lastTap.current < 2600; lastTap.current = Date.now(); const ready = talk.on && canTalk() && talk.why !== 'denied';
    if (chatting) { if (talk.mode !== 'asking') slap(); return; } if (sad || (again && !ready)) { slap(); return; }
    if (!ready) { on('tap'); speak(pick(CHIRPY_LINES), 4600); return; }
    warm(); if (say?.more === 'ask' || await allowed()) { start(); return; } // someone new is told what he does before the browser asks for the microphone
    feel('listen'); speak('Jo aap bologe, main wahi bolunga, meri wali awaaz mein. Try karein?', 9000, null, 'ask');
  };
  const stroke = { onPointerDown: (e) => { if (talk.on) warm(); rub.current = { x: e.clientX, y: e.clientY, way: 0 }; }, onPointerMove: (e) => { const r = rub.current; if (!r || r.done || (e.pointerType === 'mouse' && !e.buttons)) return; r.way += Math.hypot(e.clientX - r.x, e.clientY - r.y); r.x = e.clientX; r.y = e.clientY; if (r.way > 46) { r.done = true; if (!kind()) feel('shy'); } } };
  const sendAway = () => { if (chatting) hangUp(); setAway(true); try { sessionStorage.setItem(HIDE_KEY, '1'); } catch { /* ignore */ } };
  const todo = nest ? nest.missions.length - nest.done.length : 0; const it = say?.product;
  return (
    <div className={`chb${say ? ' has-say' : ''}`} data-feel={act.feel}>
      {say && (
        <div className="chb__say" role="status">
          <b>{MASCOT_NAME}</b> {say.text}
          {it ? (
            <Link to={it.href} className="chb__pick" onClick={() => setSay(null)}><img src={smallPhoto(it.image, 44)} alt="" width="44" height="44" /><span><i>{it.name}</i><strong>{money(it.price)}</strong>{it.off > 0 && <em>Members: up to {money(it.off)} off with SORA Points</em>}</span></Link>
          ) : say.more === 'ask' ? <button type="button" className="chb__do" onClick={start}>Talk to {MASCOT_NAME}</button>
            : say.more === 'sorry' && sad ? <button type="button" className="chb__do" onClick={kind}>Say sorry</button>
              : say.more === 'chat' ? <button type="button" className="chb__nest" onClick={() => { setTalk(false); speak('Theek hai, ab main repeat nahi karunga. Mere nest mein wapas on kar sakte ho.', 5200); }}>Turn this off</button> : <Link to="/chirpy" className="chb__nest">{todo > 0 ? `${todo} mission${todo === 1 ? '' : 's'} today` : 'Visit my nest'}</Link>}
          <button type="button" className="chb__x" onClick={sendAway} aria-label={`Hide ${MASCOT_NAME} for this visit`}>×</button>
        </div>
      )}
      {chatting && talk.mode !== 'asking' && <button type="button" className={`chb__mic is-${talk.mode}`} onClick={() => hangUp()} aria-label="Microphone is on. Stop talking to him"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg></button>}
      <button type="button" className="chb__bird" onClick={onTap} {...stroke} aria-label={chatting ? `${MASCOT_NAME} is listening. Say something and he says it back. Tap to smack him, stroke him to say sorry.` : `${MASCOT_NAME}, the SORA mascot. Tap him and talk.`}>
        {reduced.current ? <img src={look ? lookStill(look) : mascotSrc('wave')} alt="" width="96" height="96" /> : talk.mode === 'talking' && act.feel === 'hover' ? <ChirpyTalkFilm look={look} /> : <ChirpyFilm feel={act.feel !== 'hover' ? act.feel : sad ? 'sad' : chatting && talk.mode !== 'asking' ? 'listen' : 'hover'} look={look} turn={act.turn} />}
      </button>
    </div>
  );
}
