import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COLOURS, DONE, LANE, SAFE, START, TRACK, choose, moved, movesFor, placeOf, rolled } from './ludo.js';
import { play, soundOn, wake } from '../chirpy3d/sound.js';

// The Ludo table every way of playing shares: a plain, clear board (owner, 2026-12-24: "zayada designs vgera htao texturs
// bhi"), the pieces, the dice, and the stage that plays rolls and moves on it one after another.
export const ring = (id) => { if (wake()) play(id, { over: true }); };
export const buzz = (ms) => { try { if (soundOn()) navigator.vibrate?.(ms); } catch { /* not on this phone */ } };

/** Holds the game on screen and animates what happens to it. roll() and move() finish when the eye has seen them. */
export function useStage(fast) {
  const [g, setG] = useState(null); const gr = useRef(null); const [face, setFace] = useState(6); const [spin, setSpin] = useState(0); const [rolling, setRolling] = useState(false); const [walk, setWalk] = useState(null); const [hit, setHit] = useState(null); const [last, setLast] = useState({}); const [busy, setBusy] = useState(false);
  const run = useRef(0); const pace = useRef(1); pace.current = fast ? 0.5 : 1; const waits = useRef(new Set());
  const wait = useCallback((ms) => new Promise((ok) => { const t = window.setTimeout(() => { waits.current.delete(t); ok(); }, ms * pace.current); waits.current.add(t); }), []);
  const stop = useCallback(() => { run.current += 1; waits.current.forEach((t) => window.clearTimeout(t)); waits.current.clear(); setRolling(false); setWalk(null); setHit(null); setBusy(false); }, []);
  useEffect(() => stop, [stop]);
  const set = useCallback((x) => { gr.current = x; setG(x); }, []);
  const roll = useCallback(async (d) => {
    const id = run.current; const was = gr.current; setBusy(true); setRolling(true); ring('tick'); setFace(d); setSpin((v) => v + 1); setLast((l) => ({ ...l, [was.turn]: d })); await wait(560); if (id !== run.current) return null;
    setRolling(false); ring('place'); const r = rolled(was, d); if (r.say) { ring('no'); await wait(560); if (id !== run.current) return null; } set(r.g); setBusy(false); return r;
  }, [set, wait]);
  const move = useCallback(async (i) => {
    const id = run.current; const was = gr.current; const r = moved(was, i); if (!r) return null; setBusy(true); const me = was.players[was.turn]; const from = me.at[i]; const to = from === -1 ? 0 : from + was.dice;
    for (const p of from === -1 ? [0] : Array.from({ length: was.dice }, (_, k) => from + k + 1)) { setWalk({ who: was.turn, i, p }); ring('tick'); await wait(150); if (id !== run.current) return null; }
    setWalk(null); if (r.took.length) { setHit({ who: was.turn, i, to, k: Date.now() }); ring('catch'); window.setTimeout(() => { if (id === run.current) setHit(null); }, 700); } else if (r.won) ring('proud'); else if (to === DONE) ring('right');
    set(r.g); await wait(110); if (id !== run.current) return null; setBusy(false); return { ...r, who: was.turn, i, to };
  }, [set, wait]);
  return { g, now: gr, set, roll, move, stop, wait, face, spin, rolling, walk, hit, last, setLast, busy };
}

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const TURN = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] }; // which way the cube turns to show each number
export function Dice({ value, spin, rolling, ready, asking, onRoll, colour, label }) {
  return (
    <button type="button" className={`ld-dice${rolling ? ' is-rolling' : ''}${ready ? ' is-ready' : ''}${asking ? ' is-asking' : ''}`} style={{ '--c': colour.hex }} onClick={onRoll} disabled={!ready} aria-label={label}>
      <span className="ld-cube" style={{ transform: `rotateX(${TURN[value][0] + spin * 360}deg) rotateY(${TURN[value][1] + spin * 360}deg)` }} aria-hidden="true">{[1, 2, 3, 4, 5, 6].map((f) => <span key={f} className={`ld-face ld-face--${f}`}>{Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[f].includes(i) ? 'on' : ''} />)}</span>)}</span>
    </button>
  );
}

const STAR = 'M0-.3l.088.18.198.029-.143.14.034.197L0 .153l-.177.093.034-.197-.143-.14.198-.029z';
/** The board, plain: colours[k] is the colour of the corner drawn at place k (0 top left, clockwise). */
const Board = ({ colours }) => (
  <g>
    <rect x="-.12" y="-.12" width="15.24" height="15.24" rx=".6" fill="#fff" />
    {[[0, 0], [0, 9], [9, 9], [9, 0]].map(([r, c], k) => (
      <g key={k}><rect x={c + 0.04} y={r + 0.04} width="5.92" height="5.92" rx=".5" fill={colours[k].hex} /><rect x={c + 1} y={r + 1} width="4" height="4" rx=".7" fill="#fff" />
        {[[2.2, 2.2], [2.2, 3.8], [3.8, 2.2], [3.8, 3.8]].map(([a, b], i) => <circle key={i} cx={c + b} cy={r + a} r=".56" fill={colours[k].soft} />)}</g>))}
    {TRACK.map(([r, c], i) => { const s = START.indexOf(i); return <g key={i}><rect x={c + 0.04} y={r + 0.04} width=".92" height=".92" rx=".14" fill={s >= 0 ? colours[s].hex : SAFE.has(i) ? '#E3E8E5' : '#F3F5F4'} />{SAFE.has(i) && <path transform={`translate(${c + 0.5} ${r + 0.5})`} d={STAR} fill={s >= 0 ? '#fff' : '#8C9992'} />}</g>; })}
    {LANE.map((l, k) => l.map(([r, c]) => <rect key={`${k}${r}${c}`} x={c + 0.04} y={r + 0.04} width=".92" height=".92" rx=".14" fill={colours[k].hex} />))}
    {['M6.04 6.1L7.44 7.5L6.04 8.9z', 'M6.1 6.04L7.5 7.44L8.9 6.04z', 'M8.96 6.1L7.56 7.5L8.96 8.9z', 'M6.1 8.96L7.5 7.56L8.9 8.96z'].map((d, k) => <path key={k} d={d} fill={colours[k].hex} stroke={colours[k].hex} strokeWidth=".08" strokeLinejoin="round" />)}
  </g>
);
const Pawn = ({ c }) => <g className="ld-piece__body"><circle cy=".05" r=".4" fill="rgba(10,30,22,.28)" /><circle r=".4" fill="#fff" /><circle r=".335" fill={c.hex} /><circle r=".335" fill="none" stroke={c.deep} strokeWidth=".045" /><circle r=".13" fill="#fff" /></g>;

/** Names, board and pieces. `mine` is the seat drawn bottom left, `shift` turns the colours round, `can` the pieces that may be tapped. */
export function LudoTable({ stage, can, onPick, mine = 3, shift = 0, faces = {}, says = {}, hint = null, clock = null, away = [] }) {
  const { g, walk, hit, last } = stage; const spot = (seat) => (seat - mine + 7) % 4; const colourOf = (seat) => COLOURS[(seat + shift) % 4];
  const board = useMemo(() => <Board colours={[0, 1, 2, 3].map((k) => COLOURS[(k + mine + 1 + shift) % 4])} />, [mine, shift]);
  const pieces = useMemo(() => {
    const all = g.players.flatMap((q, k) => q.at.map((p, i) => ({ k, i, seat: q.seat, p: walk && walk.who === k && walk.i === i ? walk.p : p })));
    const count = {}; return all.map((x) => { const [r, c] = placeOf(spot(x.seat), x.i, x.p); const id = `${r},${c}`; const n = count[id] || 0; count[id] = n + 1; return { ...x, r, c, id, n }; }).map((x) => ({ ...x, of: count[x.id] })).sort((a, b) => (a.k === g.turn) - (b.k === g.turn));
  }, [g, walk, mine]); // eslint-disable-line react-hooks/exhaustive-deps
  const me = g.players[g.turn]; const col = colourOf(me.seat);
  const ghosts = can.length > 1 ? can.map((i) => { const [r, c] = placeOf(spot(me.seat), i, me.at[i] === -1 ? 0 : me.at[i] + g.dice); return { i, r, c }; }) : [];
  const pow = hit ? placeOf(spot(g.players[hit.who].seat), hit.i, hit.to) : null;
  return (
    <div className="ld-table">
      {g.players.map((q, k) => { const c = colourOf(q.seat); const home = q.at.filter((p) => p === DONE).length; const on = k === g.turn && !g.over; return (
        <div key={k} className={`ld-who${on ? ' is-on' : ''}${away.includes(k) ? ' is-away' : ''}`} style={{ '--c': c.hex, '--d': c.deep, gridArea: ['a', 'b', 'd', 'c'][spot(q.seat)] }}>
          <span className="ld-face0">{faces[k] ? <img src={faces[k]} alt="" width="40" height="40" /> : q.name.slice(0, 1).toUpperCase()}</span>
          <span className="ld-who__t"><b>{q.name}</b><span className="ld-homes" role="img" aria-label={`${home} of ${g.pieces} home`}>{Array.from({ length: g.pieces }, (_, i) => <i key={i} className={i < home ? 'on' : ''} />)}</span></span>
          <small>{q.place ? ['1st', '2nd', '3rd', '4th'][q.place - 1] : last[k] || ''}</small>
          {on && clock && <span key={clock.k} className="ld-clock" aria-hidden="true"><i style={{ animationDuration: `${Math.max(0.1, clock.left)}s`, '--from': Math.min(1, clock.left / 30) }} /></span>}
          {says[k] && <span key={says[k].n} className="ld-bubble" role="status">{says[k].text}</span>}
        </div>); })}
      <svg className="ld-board" viewBox="-.12 -.12 15.24 15.24" role="group" aria-label="Ludo board">
        {board}
        {pieces.map((x) => {
          const on = x.k === g.turn && can.includes(x.i); const goal = x.p === DONE; const crowd = x.of > 1 && x.p >= 0 && !goal; const s = goal ? 0.5 : crowd ? 0.62 : x.p < 0 ? 1.15 : 1; const wide = x.of > 4 ? 3 : 2;
          const dx = crowd ? ((x.n % wide) - (wide - 1) / 2) * (0.92 / wide) : 0; const dy = crowd ? (Math.floor(x.n / wide) - (Math.ceil(x.of / wide) - 1) / 2) * 0.44 : 0; const go = on ? () => onPick(x.i) : undefined; const hop = walk && walk.who === x.k && walk.i === x.i;
          return (
            <g key={`${x.k}-${x.i}`} className={`ld-piece${on ? ' is-on' : ''}${on && hint === x.i ? ' is-hint' : ''}`} style={{ transform: `translate(${x.c + 0.5 + dx}px, ${x.r + 0.5 + dy}px) scale(${s})` }} onClick={go}
              role={on ? 'button' : undefined} tabIndex={on ? 0 : undefined} aria-label={on ? `Move piece ${x.i + 1}` : undefined} onKeyDown={on ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } } : undefined}>
              {on && <><circle r=".8" fill="transparent" /><circle className="ld-piece__ring" r=".46" /></>}<g key={hop ? `w${walk.p}` : 's'} className={hop ? 'ld-hopping' : undefined}><Pawn c={colourOf(x.seat)} /></g>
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
