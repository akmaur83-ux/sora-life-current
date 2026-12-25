import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { setSound, soundOn, wake } from '../chirpy3d/sound.js';
import { sfx, wakeGame } from './gameSound.js';

// The full-screen frame both games sit in: a way out, sound on or off (the same switch as Chirpy's Nest), start again.
export default function GameFrame({ title, onRestart, children, dark = false, plain = false }) {
  const [loud, setLoud] = useState(soundOn);
  useEffect(() => { const b = document.documentElement; b.classList.add('gm-open'); return () => b.classList.remove('gm-open'); }, []);
  const sound = () => { const v = !loud; setSound(v); setLoud(v); if (v) { wake(); wakeGame(); } };
  const tap = (e) => { const b = e.target.closest?.('button, a, summary, label'); if (b && !b.disabled && !b.closest('.ld-dice, .ds')) sfx('tap'); };
  return createPortal(
    <div className={`gm${dark ? ' gm--dark' : ''}${plain ? ' gm--plain' : ''}`} role="region" aria-label={title} onClickCapture={tap}>
      <div className="gm-bar">
        <Link to="/games" className="gm-ico" aria-label="Leave the game"><Icon name="x" size={20} /></Link>
        <b>{title}</b>
        <button type="button" className="gm-ico" onClick={sound} aria-pressed={loud} aria-label={loud ? 'Turn sound off' : 'Turn sound on'}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" />{loud ? <path d="M15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" /> : <path d="M16 9.500l5 5M21 9.500l-5 5" />}</svg>
        </button>
        {onRestart && <button type="button" className="gm-ico" onClick={onRestart} aria-label="Back to the start screen"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.500 12a7.500 7.500 0 1 0 2.400-5.500M4.500 4v4h4" /></svg></button>}
      </div>
      {children}
    </div>, document.body);
}
