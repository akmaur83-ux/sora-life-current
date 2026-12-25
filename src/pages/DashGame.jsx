import { sfx } from '../games/gameSound.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import GameFrame from '../games/GameFrame.jsx';
import { LEVEL_MAX, goalsFor, scoreOf } from '../games/track.js';
import { useNest } from '../lib/chirpyNest.js';
import { usePageMeta } from '../lib/pageMeta.js';

// ============================================================
// Chirpy Dash (/games/dash): Chirpy running through town, faster and faster, until the first bump. The 3D part
// (src/games/dash3d.js) loads only here. Three small goals at a time; doing all three raises the level, and the level
// multiplies the score. Score, level and goals are for fun, stay on this device and are worth nothing.
// ============================================================
const KEY = 'sora:dash-best'; const LKEY = 'sora:dash-level';
const best0 = () => { try { return Math.max(0, Math.floor(Number(localStorage.getItem(KEY)) || 0)); } catch { return 0; } };
const level0 = () => { try { const d = JSON.parse(localStorage.getItem(LKEY)) || {}; return { level: Math.max(1, Math.min(999, Math.floor(d.level) || 1)), done: Array.isArray(d.done) ? d.done.filter((i) => [0, 1, 2].includes(i)) : [] }; } catch { return { level: 1, done: [] }; } };
const keepLevel = (d) => { try { localStorage.setItem(LKEY, JSON.stringify(d)); } catch { /* private mode */ } };
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const OVER = ['Main theek hoon! Bas thode se star dikh rahe hain.', 'Woh mere raaste mein aaya tha. Main nahi.', 'Autowale bhaiya, indicator toh do!', 'Aaj leg day tha. Isliye.', 'Speed zyada thi, dimaag kam.', 'Yeh sab camera angle ki galti hai.'];
const POWER = { magnet: ['Magnet', '#D8303F'], wings: ['Wings', '#E9A52E'], star: ['2× mangoes', '#E0A100'] };
const n = (v) => Number(v).toLocaleString('en-IN');
const Tick = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>;

function Goals({ level, done, run }) {
  return <ul className="ds-goals">{goalsFor(level).map((g, i) => { const ok = done.includes(i); const have = Math.min(g.need, Math.floor(run?.[g.id] || 0)); return <li key={g.id} className={ok ? 'is-done' : ''}><i>{ok ? <Tick /> : i + 1}</i><span>{g.text}</span>{run && !ok && <small>{n(have)}/{n(g.need)}</small>}</li>; })}</ul>;
}

export default function DashGame() {
  usePageMeta({ title: 'Chirpy Dash · free to play', description: 'Run through the bazaar, the mango garden and the palace road with Chirpy. He only gets faster. Free, just for fun.', path: '/games/dash' });
  const canvas = useRef(null); const game = useRef(null); const { look } = useNest(); const worn = useRef(look); worn.current = look;
  const [state, setState] = useState('loading'); const [hud, setHud] = useState({ metres: 0, mangoes: 0, close: 0, speed: 1, powers_: [] }); const [best, setBest] = useState(best0); const [end, setEnd] = useState(null); const [tip, setTip] = useState(false); const [note, setNote] = useState(null); const [lv, setLv] = useState(level0); const now = useRef(lv); now.current = lv; const told = useRef(new Set()); const notes = useRef(0);
  const say = useCallback((text) => { setNote({ text, k: Date.now() }); window.clearTimeout(notes.current); notes.current = window.setTimeout(() => setNote(null), 1500); }, []);
  const hits = (r) => goalsFor(now.current.level).map((g, i) => (Math.floor(r[g.id] || 0) >= g.need ? i : -1)).filter((i) => i >= 0 && !now.current.done.includes(i));
  useEffect(() => {
    let gone = false; let d = null; const fail = () => { if (!gone) setState('no3d'); };
    import('../games/dash3d.js').then(async ({ Dash }) => {
      if (gone) return;
      d = new Dash(canvas.current, { fail, say, state: (s) => setState(s),
        tick: (r) => { setHud(r); for (const i of hits(r)) { const k = `${now.current.level}-${i}`; if (!told.current.has(k)) { told.current.add(k); say('Goal done!'); } } },
        over: (r) => {
          const { level, done } = now.current; const got = [...new Set([...done, ...hits(r)])]; const up = got.length === 3; const next = up ? { level: level + 1, done: [] } : { level, done: got }; keepLevel(next); setLv(next);
          const score = scoreOf(r, level); const was = best0(); if (score > was) { try { localStorage.setItem(KEY, String(score)); } catch { /* private mode */ } setBest(score); } window.setTimeout(() => sfx(up || (score > was && was > 0) ? 'win' : 'lose'), 900); setEnd({ ...r, score, record: score > was && was > 0, line: pick(OVER), was: { level, done: got }, up });
        } }); game.current = d;
      if (/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) window.__dash = d; // checks drive it by hand
      const ok = await d.start(worn.current); if (gone) return; if (ok) setState('wait'); else fail();
    }).catch(fail);
    return () => { gone = true; window.clearTimeout(notes.current); game.current = null; d?.stop(); };
  }, [say]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = useCallback(() => { setEnd(null); setNote(null); told.current.clear(); setTip(best0() === 0); window.setTimeout(() => setTip(false), 5200); game.current?.go(); setState('run'); }, []);
  const live = ['run', 'pause', 'crash'].includes(state); const speed = Math.max(1, hud.speed || 1);
  return (
    <GameFrame title="Chirpy Dash" dark>
      <div className={`ds ds--${state}`}>
        <canvas ref={canvas} role="img" aria-label="Chirpy running through town" />
        {live && <div className="ds-hud">
          <div><b>{n(hud.metres)}<small> m</small></b><span className="ds-mango"><i aria-hidden="true" />{n(hud.mangoes)}</span></div>
          <div className="ds-meter"><span className="ds-speed" role="img" aria-label={`Speed ${speed.toFixed(1)} times`}><em>Speed</em><strong>{speed.toFixed(1)}×</strong><i style={{ transform: `scaleX(${Math.min(1, (speed - 1) / 2)})` }} /></span><span className="ds-lv">Level {lv.level}</span></div>
          {state === 'run' && <button type="button" className="gm-ico" onClick={() => game.current?.pause(true)} aria-label="Pause"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg></button>}
        </div>}
        {state === 'run' && hud.powers_?.length > 0 && <div className="ds-powers">{hud.powers_.map(([id, u]) => <span key={id} style={{ '--c': POWER[id][1] }}>{POWER[id][0]}<i style={{ transform: `scaleX(${u})` }} /></span>)}</div>}
        {note && live && <p className="ds-note" key={note.k} role="status">{note.text}</p>}
        {tip && state === 'run' && <p className="ds-tip"><span className="is-touch">Swipe left or right to change lane, up to jump, down to slide</span><span className="is-keys">Arrow keys: left and right to change lane, up to jump, down to slide</span></p>}
        {state === 'loading' && <div className="ds-load" role="status"><img src="/public/img/games/dash.webp" alt="" /><p>Chirpy is tying his laces…</p></div>}
        {state === 'wait' && <div className="ds-start"><h1>Chirpy Dash</h1><p>He only gets faster. One bump and it’s over.</p>{best > 0 && <p className="ds-best">Your best: {n(best)}</p>}<div className="ds-goalbox"><b>Level {lv.level}</b><Goals level={lv.level} done={lv.done} /></div><button type="button" className="gm-btn" onClick={go}>Run!</button><small>Just for fun: nothing to pay, no prizes and no SORA Points.</small></div>}
        {state === 'pause' && <div className="gm-over"><div className="gm-card"><h2>Paused</h2><p>Chai break. Chirpy is waiting.</p><Goals level={lv.level} done={lv.done} run={hud} /><button type="button" className="gm-btn" onClick={() => game.current?.pause(false)}>Carry on</button></div></div>}
        {state === 'over' && end && <div className="gm-over gm-over--low"><div className="gm-card"><h2>{end.up ? `Level ${end.was.level + 1}!` : end.record ? 'New best!' : 'Bumped!'}</h2><p className="ds-quote">{end.line}</p>
          <p className="ds-score">{n(end.score)}</p><dl className="ds-sum"><div><dt>Distance</dt><dd>{n(end.metres)} m</dd></div><div><dt>Mangoes</dt><dd>{n(end.mangoes)}</dd></div><div><dt>Close calls</dt><dd>{n(end.close)}</dd></div></dl><Goals level={end.was.level} done={end.was.done} run={end} />
          <button type="button" className="gm-btn" onClick={go}>Run again</button><p className="gm-fine">Score is metres, 5 for each mango and 10 for each close call{end.was.level > 1 ? `, times ${Math.min(LEVEL_MAX, end.was.level)} for your level` : ''}. Your best: {n(best)}</p></div></div>}
        {state === 'no3d' && <div className="gm-over"><div className="gm-card"><h2>Chirpy lost his way</h2><p>The 3D picture stopped, or this browser has 3D turned off. Try once more, or play Ludo, which works everywhere.</p><button type="button" className="gm-btn" onClick={() => window.location.reload()}>Try again</button><Link className="gm-btn gm-btn--line" to="/games/ludo">Play Ludo</Link></div></div>}
      </div>
    </GameFrame>
  );
}
