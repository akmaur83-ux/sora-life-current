import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Parrot, makeContext, voiceSupported } from '../lib/chirpyVoice.js';

// ============================================================
// Talking Chirpy on /chirpy (owner, 2026-12-26: "Talking Tom jaisa… vo bhi bole jo hum bole"; then "by default talk
// karega, bas talk off ka option hona chahiye"). His ears are on as soon as his page opens: the browser asks for the
// microphone once, then he waits, hears when someone speaks, and says it back in his own little voice, beak and wings
// moving with it. Tap him and he hops, tickle him and he laughs. One button turns talking off, and the device
// remembers that choice. The microphone is used only while his page is open and on screen, and the sound never leaves
// the device.
// ============================================================
const PREF = 'sora:chirpy-talk';
const wantsTalk = () => { try { return localStorage.getItem(PREF) !== 'off'; } catch { return true; } };
const remember = (on) => { try { localStorage.setItem(PREF, on ? 'on' : 'off'); } catch { /* private mode */ } };
const LINE = {
  asking: 'Mic allow karo, phir mujhse baat karo…',
  tap: 'Ek baar mujhe tap karo, phir bolo!',
  listening: 'Bolo, main sun raha hoon…',
  hearing: 'Haan haan, sun raha hoon…',
  speaking: 'Ab meri baari!',
};
const TROUBLE = {
  denied: 'Chirpy can’t hear you: the microphone is blocked. Allow it for this site in your browser’s settings, then try again. If this page opened inside another app, open it in Chrome or Safari.',
  nomic: 'No microphone was found on this device.',
  busy: 'Another app is using the microphone. Close it and try again.',
  insecure: 'Talking needs a secure (https) page.',
  unsupported: 'This browser can’t share its microphone with Chirpy. Try Chrome or Safari.',
  error: 'Chirpy couldn’t hear you just now. Try again.',
};
const Mic = ({ off }) => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M8.500 21h7" />{off && <path d="M4 4l16 16" />}</svg>;

const ChirpyTalk = forwardRef(function ChirpyTalk({ bird, onSay, disabled }, ref) {
  const [want, setWant] = useState(wantsTalk);
  const [state, setState] = useState('idle'); // idle | asking | listening | hearing | speaking | a key of TROUBLE
  const [asleep, setAsleep] = useState(false); // the sound is waiting for a first touch on the page
  const parrot = useRef(null);
  const meter = useRef(null);
  const raf = useRef(0);
  const sayRef = useRef(onSay); sayRef.current = onSay;
  const on = ['asking', 'listening', 'hearing', 'speaking'].includes(state);

  const stop = (next = 'idle') => {
    cancelAnimationFrame(raf.current); raf.current = 0;
    const p = parrot.current; parrot.current = null; p?.close();
    bird.current?.voice(0, 0); bird.current?.setTalking(false); setAsleep(false);
    setState(next);
  };

  const loop = () => {
    const p = parrot.current; if (!p) return;
    const sleeping = p.ctx.state !== 'running'; setAsleep((a) => (a === sleeping ? a : sleeping));
    if (p.state === 'speaking') bird.current?.voice(p.outLevel(), 0);
    else bird.current?.voice(0, p.state === 'hearing' ? 1 : 0.7); // leans right in once someone is speaking
    meter.current?.style.setProperty('--lvl', (p.state === 'speaking' ? p.outLevel() : p.inLevel).toFixed(3));
    raf.current = requestAnimationFrame(loop);
  };

  const start = () => {
    if (parrot.current || disabled) return;
    if (!voiceSupported()) { setState('unsupported'); return; }
    const ctx = makeContext(); if (!ctx) { setState('unsupported'); return; }
    let was = '';
    const p = new Parrot(ctx, { onState: (s) => {
      if (parrot.current !== p || s === 'stopped') return; setState(s);
      // after saying it back, now and then a little feeling of his own: startled by a shout, pleased otherwise (no sound, so the microphone stays clear)
      if (was === 'speaking' && s === 'listening') { if (p.lastLoud > 0.85) bird.current?.feel('surprised', true); else if (Math.random() < 0.35) bird.current?.feel(Math.random() < 0.5 ? 'happy' : 'proud', true); }
      was = s;
    } });
    parrot.current = p; setState('asking');
    p.open().then((r) => {
      if (parrot.current !== p) { p.close(); return; }
      if (r !== 'ok') { stop(r); return; }
      bird.current?.setTalking(true); sayRef.current?.('Kuch bhi bolo, main bilkul waisa hi bolunga!');
      cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(loop);
    });
  };

  // On by default: his ears open with the page (and again when the page comes back on screen), unless talking was turned off.
  useEffect(() => {
    if (!want || disabled) return undefined;
    if (!document.hidden) start();
    const seen = () => { if (document.hidden) { if (parrot.current) stop(); } else if (!parrot.current) start(); };
    document.addEventListener('visibilitychange', seen);
    return () => { document.removeEventListener('visibilitychange', seen); stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, disabled]);

  // Opened straight from a link, the browser keeps sound shut until the page is touched once: the first touch wakes it.
  useEffect(() => {
    const wake = () => { parrot.current?.ctx.resume?.().catch(() => {}); bird.current?.wake(); };
    const evs = ['pointerdown', 'touchend', 'keydown'];
    evs.forEach((e) => document.addEventListener(e, wake, { passive: true, capture: true }));
    return () => evs.forEach((e) => document.removeEventListener(e, wake, { capture: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useImperativeHandle(ref, () => ({ hush: (ms) => parrot.current?.hush(ms), active: () => Boolean(parrot.current) }), []);

  const turnOff = () => { remember(false); setWant(false); sayRef.current?.('Theek hai, chup ho gaya. Jab mann ho, Talk on dabana.'); };
  const turnOn = () => { remember(true); if (want) start(); else setWant(true); };

  if (!want || (!on && state !== 'idle')) {
    return (
      <div className="nest-talk">
        <button type="button" className="nest-talk__go" onClick={turnOn} disabled={disabled}>
          <Mic /><span><b>{want ? 'Try again' : 'Talk on'}</b><i>Chirpy says back whatever you say</i></span>
        </button>
        {want && TROUBLE[state] && <p className="nest-talk__err" role="alert">{TROUBLE[state]}</p>}
      </div>
    );
  }
  if (!on) return null; // starting up, or still an egg
  return (
    <div className={`nest-talk is-on is-${asleep ? 'asking' : state}`}>
      <div className="nest-talk__live">
        <span className="nest-talk__mic" ref={meter} aria-hidden="true"><Mic /></span>
        <p role="status">{LINE[asleep && state === 'listening' ? 'tap' : state]}</p>
        <button type="button" className="nest-talk__stop" onClick={turnOff}><Mic off />Talk off</button>
      </div>
      <p className="nest-talk__fine">Your voice stays on this device. Nothing is saved or sent.</p>
    </div>
  );
});
export default ChirpyTalk;
