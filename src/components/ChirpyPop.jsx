import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import ChirpyStage from './ChirpyStage.jsx';
import { RepeatButton, TalkPill, useChirpyTalk } from './ChirpyTalk.jsx';
import { interrupt } from '../lib/chirpyTalk.js';
import { knownHome, stageOf, useNest } from '../lib/chirpyNest.js';
import { lockScroll, unlockScroll } from '../lib/scrollLock.js';

// ============================================================
// The big Chirpy, over any page (owner, 2026-12-26: "chirpy chota wala hta hi do bs direct bada hi ayega"). Opened by tapping the little one
// in the corner (ChirpyBuddy); he comes as he is in his nest, in his own clothes and place, listening straight away. Loaded only when opened.
// ============================================================
const PLAY = [['bhangra', 'Dance', 'Balle balle! Kandhe upar!'], ['giggle', 'Tickle', 'Hehehe! Bas, bas!'], ['flip', 'Backflip', 'Ye dekha? Ye dekha?!'], ['kiss', 'Kiss', 'Mwah! Sambhal ke rakhna.']];
export default function ChirpyPop({ onClose }) {
  const { nest, look } = useNest(); const bird = useRef(null); const box = useRef(null); const [say, setSay] = useState('Aa gaya main!');
  const [loud, setLoud] = useState(() => { try { return localStorage.getItem('sora:chirpy-sound') !== 'off'; } catch { return true; } });
  const s = nest ? stageOf(nest.earned).id : 'grown'; const stage = s === 'egg' ? 'grown' : s; // his egg is in the nest; the grown one does the talking till it hatches
  const { talk, touched, flip } = useChirpyTalk({ bird, setSay, eager: true });
  const touch = useCallback((k) => { const r = touched(k); if (r !== undefined) return r; if (k === 'tap') setSay(['Oye! Gudgudi hoti hai!', 'Hehehe, ek aur baar?'][Math.floor(Math.random() * 2)]); if (k === 'pout') setSay('Bas! Gudgudi ki bhi limit hoti hai.'); return undefined; }, [touched]);
  useEffect(() => { lockScroll(); const was = document.activeElement; box.current?.focus(); const key = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', key); return () => { window.removeEventListener('keydown', key); unlockScroll(); was?.focus?.(); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const sound = () => { const v = !loud; setLoud(v); if (!v) interrupt(); bird.current?.setSound(v); if (v) bird.current?.ring('right'); };
  return createPortal(
    <div className="cpop" role="dialog" aria-modal="true" aria-label="Chirpy" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cpop__box" ref={box} tabIndex={-1}>
        <ChirpyStage ref={bird} stage={stage} look={look} home={knownHome(nest?.home)} night={false} onTouch={touch} onNight={() => {}}>
          <p className="cpop__say" role="status">{say}</p>
          <TalkPill talk={talk} />
        </ChirpyStage>
        <button type="button" className="cpop__x" onClick={onClose} aria-label="Close"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
        <div className="cpop__foot">
          <button type="button" className="nest-loud" onClick={sound} aria-pressed={loud} aria-label={loud ? 'Turn sound off' : 'Turn sound on'}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" />{loud ? <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11" /> : <path d="M16 9.500l5 5M21 9.500l-5 5" />}</svg></button>
          <RepeatButton talk={talk} onClick={() => flip(loud)} />
          <div className="cpop__play">{PLAY.map(([id, name, line]) => <button key={id} type="button" onClick={() => { interrupt(); bird.current?.act(id); setSay(line); }}>{name}</button>)}</div>
        </div>
        <Link className="cpop__nest" to="/chirpy" onClick={onClose}>Feed him and dress him up in his nest</Link>
      </div>
    </div>, document.body);
}
