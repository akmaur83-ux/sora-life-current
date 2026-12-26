import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Parrot, makeContext, voiceSupported } from '../lib/chirpyVoice.js';

// ============================================================
// Talking Chirpy on /chirpy (owner, 2026-12-26: "Talking Tom jaisa… vo bhi bole jo hum bole"). One tap turns his ears
// on: he waits, hears when someone speaks, and says it back in his own little voice, beak and wings moving with it.
// Tap him and he hops, tickle him and he laughs. The microphone is used only while this is on, the sound never leaves
// the phone, and he goes back to sleep by himself after a quiet minute and a half, or when the tab is left.
// ============================================================
const NAP_AFTER = 90; // seconds of nobody talking
const LINE = {
  asking: 'Mic ki permission do, phir bolo…',
  listening: 'Bolo, main sun raha hoon…',
  hearing: 'Haan haan, sun raha hoon…',
  speaking: 'Ab meri baari!',
};
const TROUBLE = {
  denied: 'The microphone is blocked for this site. Allow it in your browser’s site settings, then try again.',
  nomic: 'No microphone was found on this device.',
  busy: 'Another app is using the microphone. Close it and try again.',
  insecure: 'Talking needs a secure (https) page.',
  unsupported: 'This browser can’t share its microphone with Chirpy. Try Chrome or Safari.',
  error: 'Chirpy couldn’t hear you just now. Try again.',
};
const Mic = () => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M8.500 21h7" /></svg>;

const ChirpyTalk = forwardRef(function ChirpyTalk({ bird, onSay, disabled }, ref) {
  const [state, setState] = useState('off'); // off | asking | listening | hearing | speaking | a key of TROUBLE
  const parrot = useRef(null);
  const meter = useRef(null);
  const raf = useRef(0);
  const sayRef = useRef(onSay); sayRef.current = onSay;
  const on = ['asking', 'listening', 'hearing', 'speaking'].includes(state);

  const stop = (why) => {
    cancelAnimationFrame(raf.current); raf.current = 0;
    const p = parrot.current; parrot.current = null; p?.close();
    bird.current?.voice(0, 0); bird.current?.setTalking(false);
    setState(why && TROUBLE[why] ? why : 'off');
    if (why === 'nap') sayRef.current?.('Zzz… koi baat hi nahi kar raha. Phir bulana!');
    else if (why === 'done') sayRef.current?.('Mazaa aaya! Phir baat karna.');
  };

  const loop = () => {
    const p = parrot.current; if (!p) return;
    if (p.state === 'speaking') bird.current?.voice(p.outLevel(), 0);
    else bird.current?.voice(0, 1);
    meter.current?.style.setProperty('--lvl', (p.state === 'speaking' ? p.outLevel() : p.inLevel).toFixed(3));
    if (p.state === 'listening' && p.quietFor() > NAP_AFTER) { stop('nap'); return; }
    raf.current = requestAnimationFrame(loop);
  };

  const start = () => {
    if (on || disabled) return;
    if (!voiceSupported()) { setState('unsupported'); return; }
    const ctx = makeContext(); // inside the tap, before anything waits, or iPhone keeps him silent
    if (!ctx) { setState('unsupported'); return; }
    bird.current?.wake();
    const p = new Parrot(ctx, { onState: (s) => { if (parrot.current === p && s !== 'stopped') setState(s); } });
    parrot.current = p; setState('asking');
    p.open().then((r) => {
      if (parrot.current !== p) { p.close(); return; }
      if (r !== 'ok') { stop(r); return; }
      bird.current?.setTalking(true); sayRef.current?.('Kuch bhi bolo, main bilkul waisa hi bolunga!');
      cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(loop);
    });
  };

  useImperativeHandle(ref, () => ({ hush: (ms) => parrot.current?.hush(ms), active: () => Boolean(parrot.current) }), []);

  useEffect(() => {
    const away = () => { if (document.hidden && parrot.current) stop(); };
    document.addEventListener('visibilitychange', away);
    return () => { document.removeEventListener('visibilitychange', away); cancelAnimationFrame(raf.current); parrot.current?.close(); parrot.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!on) {
    return (
      <div className="nest-talk">
        <button type="button" className="nest-talk__go" onClick={start} disabled={disabled}>
          <Mic /><span><b>Talk to Chirpy</b><i>He says it back in his own voice</i></span>
        </button>
        {TROUBLE[state] && <p className="nest-talk__err" role="alert">{TROUBLE[state]}</p>}
      </div>
    );
  }
  return (
    <div className={`nest-talk is-on is-${state}`}>
      <div className="nest-talk__live">
        <span className="nest-talk__mic" ref={meter} aria-hidden="true"><Mic /></span>
        <p role="status">{LINE[state]}</p>
        <button type="button" className="nest-talk__stop" onClick={() => stop('done')}>Stop</button>
      </div>
      <p className="nest-talk__fine">Your voice stays on this device. Nothing is saved or sent.</p>
    </div>
  );
});
export default ChirpyTalk;
