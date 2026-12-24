import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import GameFrame from '../games/GameFrame.jsx';
import { useNest } from '../lib/chirpyNest.js';
import { usePageMeta } from '../lib/pageMeta.js';

// ============================================================
// Chirpy Dash (/games/dash): Chirpy running through his bazaar. The 3D part (src/games/dash3d.js) loads only here. Mangoes and
// metres are a score and nothing else; the best score stays on this device. Nothing to pay, nothing to win.
// ============================================================
const KEY = 'sora:dash-best';
const best0 = () => { try { return Math.max(0, Math.floor(Number(localStorage.getItem(KEY)) || 0)); } catch { return 0; } };
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const OVER = ['Main theek hoon! Bas thoda sa star dikh raha hai.', 'Woh crate mere raaste mein aaya tha. Main nahi.', 'Autowale bhaiya, indicator toh do!', 'Aaj leg day tha. Isliye.'];
const n = (v) => Number(v).toLocaleString('en-IN');

export default function DashGame() {
  usePageMeta({ title: 'Chirpy Dash · free to play', description: 'Run through the bazaar with Chirpy: jump, slide, dodge and collect mangoes. Free, just for fun.', path: '/games/dash' });
  const canvas = useRef(null); const game = useRef(null); const { look } = useNest(); const worn = useRef(look); worn.current = look;
  const [state, setState] = useState('loading'); const [hud, setHud] = useState({ metres: 0, mangoes: 0, lives: 3, shield: false }); const [best, setBest] = useState(best0); const [end, setEnd] = useState(null); const [tip, setTip] = useState(false);
  useEffect(() => {
    let gone = false; let d = null; const fail = () => { if (!gone) setState('no3d'); };
    import('../games/dash3d.js').then(async ({ Dash }) => {
      if (gone) return; d = new Dash(canvas.current, { fail, tick: setHud, state: (s) => setState(s), over: (r) => { const score = r.metres + r.mangoes * 5; const was = best0(); if (score > was) { try { localStorage.setItem(KEY, String(score)); } catch { /* private mode */ } setBest(score); } setEnd({ ...r, score, record: score > was && was > 0, line: pick(OVER) }); } }); game.current = d;
      if (/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) window.__dash = d; // checks drive it by hand
      const ok = await d.start(worn.current); if (gone) return; if (ok) setState('wait'); else fail();
    }).catch(fail);
    return () => { gone = true; game.current = null; d?.stop(); };
  }, []);
  const go = useCallback(() => { setEnd(null); setTip(true); window.setTimeout(() => setTip(false), 4200); game.current?.go(); setState('run'); }, []);
  return (
    <GameFrame title="Chirpy Dash" dark>
      <div className={`ds ds--${state}`}>
        <canvas ref={canvas} role="img" aria-label="Chirpy running through the bazaar" />
        {(state === 'run' || state === 'pause' || state === 'over') && <div className="ds-hud">
          <div><b>{n(hud.metres)}<small> m</small></b><span className="ds-mango"><i aria-hidden="true" />{n(hud.mangoes)}</span></div>
          <div className="ds-lives" role="img" aria-label={`${hud.lives} feathers left`}>{[0, 1, 2].map((i) => <svg key={i} className={i < hud.lives ? 'on' : ''} viewBox="0 0 20 24" width="20" height="24" aria-hidden="true"><path d="M17 1C8 2 3 8 4 17l-2 5 1.400.600L5.200 18C13 18 18 11 17 1zM6 15.500C8 11 11 7.500 14 5" /></svg>)}{hud.shield && <em>Shield</em>}</div>
          {state === 'run' && <button type="button" className="gm-ico" onClick={() => game.current?.pause(true)} aria-label="Pause"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg></button>}
        </div>}
        {tip && state === 'run' && <p className="ds-tip"><span className="is-touch">Swipe left or right to change lane, up to jump, down to slide</span><span className="is-keys">Arrow keys: left and right to change lane, up to jump, down to slide</span></p>}
        {state === 'loading' && <div className="ds-load" role="status"><img src="/public/img/games/dash.webp" alt="" /><p>Chirpy is tying his laces…</p></div>}
        {state === 'wait' && <div className="ds-start"><h1>Chirpy Dash</h1><p>Jump the mango crates, slide under the cloth, dodge the autos.</p>{best > 0 && <p className="ds-best">Your best: {n(best)}</p>}<button type="button" className="gm-btn" onClick={go}>Run!</button><small>Just for fun: nothing to pay, no prizes and no SORA Points.</small></div>}
        {state === 'pause' && <div className="gm-over"><div className="gm-card"><h2>Paused</h2><p>Chai break. Chirpy is waiting.</p><button type="button" className="gm-btn" onClick={() => game.current?.pause(false)}>Carry on</button></div></div>}
        {state === 'over' && end && <div className="gm-over gm-over--low"><div className="gm-card"><h2>{end.record ? 'New best!' : 'Good run!'}</h2><p className="ds-quote">{end.line}</p>
          <dl className="ds-sum"><div><dt>Distance</dt><dd>{n(end.metres)} m</dd></div><div><dt>Mangoes</dt><dd>{n(end.mangoes)}</dd></div><div><dt>Score</dt><dd>{n(end.score)}</dd></div></dl><p className="gm-fine">Score is metres plus 5 for each mango. Your best: {n(best)}</p><button type="button" className="gm-btn" onClick={go}>Run again</button></div></div>}
        {state === 'no3d' && <div className="gm-over"><div className="gm-card"><h2>Chirpy lost his way</h2><p>The 3D picture stopped, or this browser has 3D turned off. Try once more, or play Ludo, which works everywhere.</p><button type="button" className="gm-btn" onClick={() => window.location.reload()}>Try again</button><Link className="gm-btn gm-btn--line" to="/games/ludo">Play Ludo</Link></div></div>}
      </div>
    </GameFrame>
  );
}
