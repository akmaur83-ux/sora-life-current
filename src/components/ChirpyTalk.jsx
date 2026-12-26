import { useCallback, useEffect, useRef } from 'react';
import { allowed, canTalk, hangUp, interrupt, learn, listen, onMouth, renewed, sayLine, setTalk, talkState, useTalk, warm } from '../lib/chirpyTalk.js';
import { HEAL_LINE, LINES, lineFor } from '../lib/chirpyFeelings.js';

// ============================================================
// Everything about talking with the big Chirpy that his nest (/chirpy) and the window on every other page (ChirpyPop) share: he repeats
// people, tells them off out loud when he is smacked, forgives them out loud, and says what is wrong with the microphone.
// ============================================================
const pick = (l) => l[Math.floor(Math.random() * l.length)];

/** `bird`: a ref to ChirpyStage. `setSay`: his speech bubble. `quiet`: a ref, true while he can't talk (an egg). `eager`: open his ear at once. */
export function useChirpyTalk({ bird, setSay, quiet, eager = false }) {
  const talk = useTalk(); const chatting = talk.mode !== 'off'; const greeted = useRef(false);
  const tell = useCallback((what, { after = 0, cross = false, then } = {}) => {
    const l = lineFor(what); setSay(l.text); if (cross) window.setTimeout(() => bird.current?.cross(true), Math.max(0, after - 80));
    sayLine(l.id, { after, done: (whole) => { if (cross && (whole || !talkState().own)) window.setTimeout(() => { if (!talkState().own) { bird.current?.cross(false); if (whole) then?.(); } }, whole ? 260 : 2200); } });
  }, [bird, setSay]);

  useEffect(() => {
    warm(); const mouth = onMouth((v) => bird.current?.say(v)); let gone = false; let once = null; const back = renewed();
    const ids = window.setTimeout(() => learn([...LINES[1], ...LINES[3], ...LINES.sorry, ...LINES.hello].map(([id]) => id)), eager ? 900 : 4000);
    if (eager) { if (talkState().on && canTalk() && !quiet?.current) listen(); } else allowed().then((yes) => {
      if (gone || !yes || !talkState().on) return; const go = () => { if (!quiet?.current && talkState().on && talkState().mode === 'off') listen(); };
      if (navigator.userActivation?.hasBeenActive) go(); else { once = go; window.addEventListener('pointerup', once, { once: true }); }
    });
    if (back && !eager) setSay('Ho gaya! Ab mujhe tap karo aur bolo.');
    return () => { gone = true; mouth(); window.clearTimeout(ids); if (once) window.removeEventListener('pointerup', once); hangUp(); interrupt(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // his wing goes to his ear while it is open
  useEffect(() => { bird.current?.listen((talk.mode === 'ready' || talk.mode === 'hearing' || talk.mode === 'thinking') && !talk.own); }, [talk.mode, talk.own, bird]);
  const ready = chatting && talk.mode !== 'asking';
  useEffect(() => { if (ready && !greeted.current) { greeted.current = true; tell('hello'); } }, [ready, tell]);
  useEffect(() => {
    const line = { quiet: 'Thodi der chup baithte hain. Baat karni ho toh mujhe tap karna.', denied: 'Mic band hai mera. Allow kar do na, phir baatein karenge.', system: 'Phone ne hi mic band kar rakha hai. Settings mein on karo na.', nomic: 'Mic nahi mil raha mujhe. Zara check karoge?', muted: 'Meri awaaz band hai. Pehle sound on karo.', stale: 'Ek second… mic taiyaar kar raha hoon.' }[talk.why]; if (line) setSay(line);
  }, [talk.why, setSay]);

  /** Touches on him. Returns true when a tap was used to open his ear, undefined when it is not about talking. */
  const touched = useCallback((k) => {
    if (k === 'first') { const s = talkState(); if (!s.on || s.mode !== 'off' || s.why === 'denied' || s.why === 'system' || s.why === 'nomic' || s.own || !canTalk()) return false; listen(); return true; }
    if (k.startsWith('slap')) { const n = Number(k.slice(4)); interrupt(); tell(n, { after: n > 1 ? 560 : 430, cross: true, then: () => { if (n > 2) bird.current?.weep(); } }); return true; }
    if (k === 'sorry') { bird.current?.cross(false); tell('sorry'); return true; } if (k === 'heal') { setSay(HEAL_LINE); return true; }
    if (k === 'pet') { if (talkState().own) return true; setSay(pick(['Haaye… thoda left… bas wahin.', 'Mmm. Continue, please.', 'Isko kehte hain 5-star service.'])); return true; }
    return undefined;
  }, [bird, setSay, tell]);
  const flip = (loud) => { const v = !talk.on; setTalk(v); if (v) { setSay('Haan ji! Ab jo bologe, wahi bolunga.'); if (loud && !quiet?.current) listen(); } else setSay('Theek hai, ab main repeat nahi karunga.'); };
  return { talk, chatting, touched, flip };
}

const Mic = ({ off }) => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />{off && <path d="M4 4l16 16" />}</svg>;
export const RepeatButton = ({ talk, onClick }) => (canTalk() ? <button type="button" className={`nest-loud nest-rep${talk.on ? ' is-on' : ''}`} onClick={onClick} aria-pressed={talk.on} aria-label={talk.on ? 'He repeats what you say. Turn it off' : 'Let him repeat what you say'}><Mic off={!talk.on} /></button> : null);

/** What his ear is doing, and the button for it. When the browser said no, how to change that. */
export function TalkPill({ talk }) {
  if (!canTalk() || !talk.on) return null; const chatting = talk.mode !== 'off'; const no = !chatting && (talk.why === 'denied' || talk.why === 'system');
  const text = talk.own ? 'Chirpy says…' : { off: no ? 'Try the microphone again' : talk.why === 'nomic' ? 'No microphone found' : talk.why === 'muted' ? 'Turn his sound on first' : talk.why === 'stale' ? 'One moment…' : 'Tap to talk', asking: 'Say yes to the microphone', ready: 'Say something', hearing: 'He’s listening…', thinking: 'Hmm…', talking: 'Chirpy says…' }[talk.mode];
  return (
    <div className="nest-ear">
      {no && <p className="nest-help" role="status">{talk.why === 'system' ? <>This device is keeping the microphone from your browser. Open the phone’s <b>Settings, Apps, your browser, Permissions, Microphone</b> and allow it.</> : <>Your browser has the microphone blocked for this site. Tap the <b>icon beside the web address</b>, then <b>Permissions</b>, and allow the <b>Microphone</b>.</>}</p>}
      <button type="button" className={`nest-talk is-${talk.own ? 'talking' : talk.mode}`} onClick={() => (chatting ? hangUp() : listen())} aria-label={chatting ? 'Microphone is on. Stop talking to Chirpy' : 'Talk to Chirpy'}>
        <i aria-hidden="true"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg></i><span role="status">{text}</span>
      </button>
    </div>
  );
}
