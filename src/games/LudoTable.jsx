import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COLOURS, DONE, LANE, SAFE, START, TRACK, choose, moved, movesFor, placeOf, rolled } from './ludo.js';
import { play, soundOn, wake } from '../chirpy3d/sound.js';
import { sfx } from './gameSound.js';

// The Ludo table every way of playing shares: a plain, clear board (owner, 2026-12-24: "zayada designs vgera htao texturs
// bhi"), the pieces, the dice, and the stage that plays rolls and moves on it one after another.
export const ring = (id) => { if (wake()) play(id, { over: true }); };
export const buzz = (ms) => { try { if (soundOn()) navigator.vibrate?.(ms); } catch { /* not on this phone */ } };

/** The last five seconds of your own turn, heard. */
export function useHurry(clock, mine) { const k = clock?.k; useEffect(() => { if (!mine || !clock) return undefined; const ts = [5, 4, 3, 2, 1].map((s, i) => { const w = (clock.left - s) * 1000; return w > 0 ? window.setTimeout(() => sfx('clock', i), w) : 0; }); return () => ts.forEach((t) => window.clearTimeout(t)); }, [k, mine]); } // eslint-disable-line react-hooks/exhaustive-deps

/** Holds the game on screen and animates what happens to it. roll() and move() finish when the eye has seen them. */
export function useStage(fast) {
  const [g, setG] = useState(null); const gr = useRef(null); const [face, setFace] = useState(6); const [spin, setSpin] = useState(0); const [rolling, setRolling] = useState(false); const [walk, setWalk] = useState(null); const [hit, setHit] = useState(null); const [last, setLast] = useState({}); const [busy, setBusy] = useState(false);
  const run = useRef(0); const pace = useRef(1); pace.current = fast ? 0.5 : 1; const waits = useRef(new Set());
  const wait = useCallback((ms) => new Promise((ok) => { const t = window.setTimeout(() => { waits.current.delete(t); ok(); }, ms * pace.current); waits.current.add(t); }), []);
  const stop = useCallback(() => { run.current += 1; waits.current.forEach((t) => window.clearTimeout(t)); waits.current.clear(); setRolling(false); setWalk(null); setHit(null); setBusy(false); }, []);
  useEffect(() => stop, [stop]);
  const set = useCallback((x) => { gr.current = x; setG(x); }, []);
  const roll = useCallback(async (d) => {
    const id = run.current; const was = gr.current; setBusy(true); setRolling(true); sfx('shake'); setFace(d); setSpin((v) => v + 1); setLast((l) => ({ ...l, [was.turn]: d })); await wait(560); if (id !== run.current) return null;
    setRolling(false); sfx('land'); const r = rolled(was, d); if (!r.say && d === 6) sfx('six'); if (r.say) { sfx(r.say === 'three' ? 'three' : 'dud'); await wait(560); if (id !== run.current) return null; } set(r.g); setBusy(false); return r;
  }, [set, wait]);
  const move = useCallback(async (i) => {
    const id = run.current; const was = gr.current; const r = moved(was, i); if (!r) return null; setBusy(true); const me = was.players[was.turn]; const from = me.at[i]; const to = from === -1 ? 0 : from + was.dice;
    for (const p of from === -1 ? [0] : Array.from({ length: was.dice }, (_, k) => from + k + 1)) { setWalk({ who: was.turn, i, p }); if (from === -1) sfx('out'); else sfx('step', p - from); await wait(150); if (id !== run.current) return null; }
    setWalk(null); if (r.took.length) { setHit({ who: was.turn, i, to, k: Date.now() }); sfx('caught'); window.setTimeout(() => { if (id === run.current) setHit(null); }, 700); } else if (to === DONE) { if (!r.won) sfx('home'); } else if (from !== -1 && to <= 50 && SAFE.has((START[me.seat] + to) % 52)) sfx('safe');
    set(r.g); await wait(110); if (id !== run.current) return null; setBusy(false); return { ...r, who: was.turn, i, to };
  }, [set, wait]);
  return { g, now: gr, set, roll, move, stop, wait, face, spin, rolling, walk, hit, last, setLast, busy };
}

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const TURN = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] }; // which way the cube turns to show each number
export function Dice({ value, spin, rolling, ready, asking, onRoll, colour, label }) {
  return (
    <button type="button" className={`ld-dice${rolling ? ' is-rolling' : ''}${ready ? ' is-ready' : ''}${asking ? ' is-asking' : ''}`} style={{ '--c': colour.hex, '--d': colour.deep, '--l': colour.lite }} onClick={onRoll} disabled={!ready} aria-label={label}>
      <span className="ld-cube" style={{ transform: `rotateX(${TURN[value][0] + spin * 360}deg) rotateY(${TURN[value][1] + spin * 360}deg)` }} aria-hidden="true">{[1, 2, 3, 4, 5, 6].map((f) => <span key={f} className={`ld-face ld-face--${f}`}>{Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[f].includes(i) ? 'on' : ''} />)}</span>)}</span>
    </button>
  );
}

const STAR = 'M0-.34l.1.2.222.033-.16.158.038.221L0 .17l-.2.105.039-.221-.16-.158.22-.033z';
/** The board: clean shapes with light and depth, no patterns (owner, 2026-12-24: first "zayada designs htao", then "itna bhi simple
 *  nahi"). colours[k] is the colour of the corner drawn at place k (0 top left, clockwise). */
const Board = ({ colours }) => (
  <g>
    <defs>
      {COLOURS.map((c) => <linearGradient key={c.id} id={`ld-${c.id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c.lite} /><stop offset=".5" stopColor={c.hex} /><stop offset="1" stopColor={c.dark} /></linearGradient>)}
      {COLOURS.map((c) => <radialGradient key={c.id} id={`ldb-${c.id}`} cx=".36" cy=".28" r=".8"><stop offset="0" stopColor="#fff" /><stop offset=".16" stopColor={c.lite} /><stop offset=".6" stopColor={c.hex} /><stop offset="1" stopColor={c.deep} /></radialGradient>)}
      {COLOURS.map((c) => <linearGradient key={c.id} id={`ldc-${c.id}`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={c.hex} /><stop offset=".32" stopColor={c.lite} /><stop offset=".6" stopColor={c.hex} /><stop offset="1" stopColor={c.deep} /></linearGradient>)}
      <linearGradient id="ld-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFE9B0" /><stop offset=".35" stopColor="#D7A447" /><stop offset=".6" stopColor="#FFF0C4" /><stop offset="1" stopColor="#B07C2A" /></linearGradient>
      <linearGradient id="ld-sq" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#F1EBDD" /></linearGradient>
      <linearGradient id="ld-in" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#EFE7D6" /><stop offset=".16" stopColor="#FFFDF7" /><stop offset="1" stopColor="#fff" /></linearGradient>
      <linearGradient id="ld-shine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".34" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      <radialGradient id="ld-shade" cx=".5" cy=".5" r=".5"><stop offset=".2" stopColor="#0A1E16" stopOpacity=".5" /><stop offset="1" stopColor="#0A1E16" stopOpacity="0" /></radialGradient>
    </defs>
    <rect x="-.5" y="-.5" width="16" height="16" rx=".95" fill="url(#ld-gold)" /><rect x="-.34" y="-.34" width="15.68" height="15.68" rx=".82" fill="#0A2C21" /><rect x="-.16" y="-.16" width="15.32" height="15.32" rx=".68" fill="#E2D6BC" />
    {[[0, 0], [0, 9], [9, 9], [9, 0]].map(([r, c], k) => (
      <g key={k}><rect x={c + 0.04} y={r + 0.04} width="5.92" height="5.92" rx=".58" fill={`url(#ld-${colours[k].id})`} /><rect x={c + 0.14} y={r + 0.14} width="5.72" height="2.1" rx=".5" fill="url(#ld-shine)" />
        <rect x={c + 0.86} y={r + 0.92} width="4.28" height="4.28" rx=".95" fill={colours[k].deep} opacity=".45" /><rect x={c + 0.86} y={r + 0.86} width="4.28" height="4.28" rx=".95" fill="url(#ld-gold)" /><rect x={c + 0.94} y={r + 0.94} width="4.12" height="4.12" rx=".88" fill="url(#ld-in)" />
        {[[2.2, 2.2], [2.2, 3.8], [3.8, 2.2], [3.8, 3.8]].map(([a, b], i) => <g key={i}><circle cx={c + b} cy={r + a} r=".64" fill={`url(#ld-${colours[k].id})`} /><circle cx={c + b} cy={r + a + 0.03} r=".53" fill={colours[k].soft} /><path d={`M${c + b - 0.5} ${r + a - 0.1}a.52 .52 0 0 1 1 0a.62 .5 0 0 0-1 0z`} fill={colours[k].deep} opacity=".28" /></g>)}</g>))}
    {TRACK.map(([r, c], i) => { const s = START.indexOf(i); return <g key={i}><rect x={c + 0.035} y={r + 0.035} width=".93" height=".93" rx=".17" fill={s >= 0 ? `url(#ld-${colours[s].id})` : 'url(#ld-sq)'} />{SAFE.has(i) && <path transform={`translate(${c + 0.5} ${r + 0.52})`} d={STAR} fill={s >= 0 ? '#fff' : 'url(#ld-gold)'} stroke={s >= 0 ? 'none' : '#A97622'} strokeWidth=".025" strokeLinejoin="round" />}</g>; })}
    {LANE.map((l, k) => l.map(([r, c], i) => <g key={`${k}${r}${c}`}><rect x={c + 0.035} y={r + 0.035} width=".93" height=".93" rx=".17" fill={`url(#ld-${colours[k].id})`} /><path transform={`translate(${c + 0.5} ${r + 0.5}) rotate(${k * 90})`} d="M-.09-.17L.09 0l-.18.17" fill="none" stroke="#fff" strokeWidth=".085" strokeLinecap="round" strokeLinejoin="round" opacity={0.35 + i * 0.13} /></g>))}
    <rect x="5.97" y="5.97" width="3.06" height="3.06" rx=".2" fill="url(#ld-gold)" />
    {['M6.08 6.2L7.4 7.5L6.08 8.8z', 'M6.2 6.08L7.5 7.4L8.8 6.08z', 'M8.92 6.2L7.6 7.5L8.92 8.8z', 'M6.2 8.92L7.5 7.6L8.8 8.92z'].map((d, k) => <path key={k} d={d} fill={`url(#ld-${colours[k].id})`} stroke={colours[k].hex} strokeWidth=".06" strokeLinejoin="round" />)}
    <circle cx="7.5" cy="7.5" r=".47" fill="url(#ld-gold)" /><circle cx="7.5" cy="7.5" r=".38" fill="#FFFBF0" /><path transform="translate(7.5 7.53) scale(.84)" d={STAR} fill="url(#ld-gold)" stroke="#A97622" strokeWidth=".025" />
  </g>
);
/** A turned, polished pawn: foot, waist, collar and a round head with a light on it. Its foot stands in the square. */
const Pawn = ({ c }) => (
  <g className="ld-piece__body"><ellipse cx=".04" cy=".33" rx=".46" ry=".16" fill="url(#ld-shade)" />
    <path d="M-.33.24c0-.1.14-.15.33-.15s.33.05.33.15v.05c0 .1-.15.15-.33.15s-.33-.05-.33-.15z" fill={`url(#ldc-${c.id})`} stroke={c.deep} strokeWidth=".022" /><path d="M-.25.21C-.2.06-.1-.06-.09-.22h.18c.01.16.11.28.16.43 0 .1-.5.1-.5 0z" fill={`url(#ldc-${c.id})`} stroke={c.deep} strokeWidth=".022" />
    <ellipse cy="-.2" rx=".18" ry=".055" fill="url(#ld-gold)" stroke={c.deep} strokeWidth=".016" /><circle cy="-.42" r=".235" fill={`url(#ldb-${c.id})`} stroke={c.deep} strokeWidth=".022" /><ellipse cx="-.075" cy="-.52" rx=".075" ry=".05" fill="#fff" opacity=".85" transform="rotate(-28 -.075 -.52)" /></g>
);

/** Names, board and pieces. `mine` is the seat drawn bottom left, `shift` turns the colours round, `can` the pieces that may be tapped. */
export function LudoTable({ stage, can, onPick, mine = 3, shift = 0, faces = {}, says = {}, hint = null, clock = null, away = [] }) {
  const { g, walk, hit, last } = stage; const spot = (seat) => (seat - mine + 7) % 4; const colourOf = (seat) => COLOURS[(seat + shift) % 4];
  const board = useMemo(() => <Board colours={[0, 1, 2, 3].map((k) => COLOURS[(k + mine + 1 + shift) % 4])} />, [mine, shift]);
  const pieces = useMemo(() => {
    const all = g.players.flatMap((q, k) => q.at.map((p, i) => ({ k, i, seat: q.seat, p: walk && walk.who === k && walk.i === i ? walk.p : p })));
    const count = {}; return all.map((x) => { const [r, c] = placeOf(spot(x.seat), x.i, x.p); const id = `${r},${c}`; const n = count[id] || 0; count[id] = n + 1; return { ...x, r, c, id, n }; }).map((x) => ({ ...x, of: count[x.id] })).sort((a, b) => a.r - b.r || (a.k === g.turn) - (b.k === g.turn));   // nearer pieces stand in front
  }, [g, walk, mine]); // eslint-disable-line react-hooks/exhaustive-deps
  const me = g.players[g.turn]; const col = colourOf(me.seat);
  const ghosts = can.length > 1 ? can.map((i) => { const [r, c] = placeOf(spot(me.seat), i, me.at[i] === -1 ? 0 : me.at[i] + g.dice); return { i, r, c }; }) : [];
  const pow = hit ? placeOf(spot(g.players[hit.who].seat), hit.i, hit.to) : null;
  return (
    <div className="ld-table">
      {g.players.map((q, k) => { const c = colourOf(q.seat); const home = q.at.filter((p) => p === DONE).length; const on = k === g.turn && !g.over; return (
        <div key={k} className={`ld-who${on ? ' is-on' : ''}${away.includes(k) ? ' is-away' : ''}`} style={{ '--c': c.hex, '--d': c.deep, '--l': c.lite, gridArea: ['a', 'b', 'd', 'c'][spot(q.seat)] }}>
          <span className="ld-face0">{faces[k] ? <img src={faces[k]} alt="" width="40" height="40" /> : q.name.slice(0, 1).toUpperCase()}</span>
          <span className="ld-who__t"><b>{q.name}</b><span className="ld-homes" role="img" aria-label={`${home} of ${g.pieces} home`}>{Array.from({ length: g.pieces }, (_, i) => <i key={i} className={i < home ? 'on' : ''} />)}</span></span>
          <small>{q.place ? ['1st', '2nd', '3rd', '4th'][q.place - 1] : last[k] || ''}</small>
          {on && clock && <span key={clock.k} className="ld-clock" aria-hidden="true"><i style={{ animationDuration: `${Math.max(0.1, clock.left)}s`, '--from': Math.min(1, clock.left / 30) }} /></span>}
          {says[k] && <span key={says[k].n} className="ld-bubble" role="status">{says[k].text}</span>}
        </div>); })}
      <svg className="ld-board" viewBox="-.52 -.52 16.04 16.04" role="group" aria-label="Ludo board">
        {board}
        {pieces.map((x) => {
          const on = x.k === g.turn && can.includes(x.i); const goal = x.p === DONE; const crowd = x.of > 1 && x.p >= 0 && !goal; const s = goal ? 0.62 : crowd ? 0.72 : x.p < 0 ? 1.22 : 1.06; const wide = x.of > 4 ? 3 : 2;
          const dx = crowd ? ((x.n % wide) - (wide - 1) / 2) * (0.92 / wide) : 0; const dy = crowd ? (Math.floor(x.n / wide) - (Math.ceil(x.of / wide) - 1) / 2) * 0.44 : 0; const go = on ? () => onPick(x.i) : undefined; const hop = walk && walk.who === x.k && walk.i === x.i;
          return (
            <g key={`${x.k}-${x.i}`} className={`ld-piece${on ? ' is-on' : ''}${on && hint === x.i ? ' is-hint' : ''}`} style={{ transform: `translate(${x.c + 0.5 + dx}px, ${x.r + 0.56 + dy}px) scale(${s})` }} onClick={go}
              role={on ? 'button' : undefined} tabIndex={on ? 0 : undefined} aria-label={on ? `Move piece ${x.i + 1}` : undefined} onKeyDown={on ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } } : undefined}>
              {on && <><circle cy="-.1" r=".82" fill="transparent" /><ellipse className="ld-piece__ring" cy=".27" rx=".5" ry=".25" /></>}<g key={hop ? `w${walk.p}` : 's'} className={hop ? 'ld-hopping' : undefined}><Pawn c={colourOf(x.seat)} /></g>
            </g>);
        })}
        {ghosts.map((q) => <g key={q.i} className={`ld-ghost${hint === q.i ? ' is-hint' : ''}`} transform={`translate(${q.c + 0.5} ${q.r + 0.5})`} style={{ color: col.deep }} onClick={() => onPick(q.i)}><circle r=".5" className="ld-ghost__hit" /><circle r=".36" /></g>)}
        {pow && <circle key={hit.k} className="ld-pow" cx={pow[1] + 0.5} cy={pow[0] + 0.5} r=".5" />}
      </svg>
    </div>
  );
}
export const canPick = (g) => (g?.dice ? movesFor(g) : []);
export const suggest = (g) => choose(g, 'smart');
