import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import GameFrame from '../games/GameFrame.jsx';
import { COLOURS, DONE, LANE, SAFE, START, TRACK, choose, moved, movesFor, newGame, placeOf, readGame, rollDice, rolled } from '../games/ludo.js';
import { usePageMeta } from '../lib/pageMeta.js';
import { play, wake } from '../chirpy3d/sound.js';

// ============================================================
// Chirpy Ludo, the table (/games/ludo): against Chirpy and his friends, or two to four people on one phone. The rules are
// in src/games/ludo.js. For fun only: nothing to pay, nothing to win, no SORA Points. A game half played is kept on this
// device so a closed tab loses nothing.
// ============================================================
const KEY = 'sora:ludo'; const BOTS = ['Chirpy', 'Mithu', 'Pinky']; const STEP = 150;
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const LINES = {
  start: ['Chalo, shuru karte hain. Rona mat.', 'Main aaj fair khelunga. Pakka. Almost.'],
  six: ['Chhakka! Ab dekho mera swag.', 'Six! Main keh raha tha na.'], sixYou: ['Six?! Dice ko chai pilayi kya?', 'Chhakka! Kismat waale ho.'],
  took: ['Sorry not sorry. Wapas ghar jao!', 'Tata, bye bye, phir milenge!'], tookYou: ['Arre! Main toh bas ghoom raha tha!', 'Itni bhi kya dushmani, yaar?'],
  home: ['Ghar pahunch gaya. Chai lao!', 'Ek aur ghar mein!'], homeYou: ['Wah, ghar pahunch gaye!', 'Badhiya! Bas thode aur.'],
  three: ['Teen chhakke! Zyada lucky hona bhi galat hai.'], none: ['Kuch nahi chalega. Next!', 'Dice so raha hai kya?'],
  win: ['Main jeet gaya! Party mere ghar pe.', 'Haar jeet chalti hai. Meri jeet zyada chalti hai.'], winYou: ['Aap jeet gaye! Main toh practice kar raha tha.', 'Champion! Ab mujhe bhi sikhao.'],
};
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

function Dice({ value, rolling, ready, onRoll, colour, label }) {
  return (
    <button type="button" className={`ld-dice${rolling ? ' is-rolling' : ''}${ready ? ' is-ready' : ''}`} style={{ '--c': colour.hex, '--d': colour.deep }} onClick={onRoll} disabled={!ready} aria-label={label}>
      <span className="ld-dice__face" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[value || 6].includes(i) ? 'on' : ''} />)}</span>
    </button>
  );
}

const Star = ({ r, c }) => <path className="ld-star" transform={`translate(${c + 0.5} ${r + 0.5}) scale(.34)`} d="M0-1l.26.74L1 0l-.74.26L0 1l-.26-.74L-1 0l.74-.26z" />;
const Board = () => (
  <g>
    <defs>
      {COLOURS.map((k) => <linearGradient key={k.id} id={`ld-${k.id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={k.hex} /><stop offset="1" stopColor={k.deep} /></linearGradient>)}
      <linearGradient id="ld-rose" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FBE6C4" /><stop offset=".5" stopColor="#C9984C" /><stop offset="1" stopColor="#F3DDA8" /></linearGradient>
    </defs>
    <rect x="-.32" y="-.32" width="15.64" height="15.64" rx=".7" fill="url(#ld-rose)" /><rect x="-.12" y="-.12" width="15.24" height="15.24" rx=".5" fill="#0B2A20" /><rect width="15" height="15" rx=".4" fill="#FFFBF2" />
    {[[0, 0], [0, 9], [9, 9], [9, 0]].map(([r, c], k) => (
      <g key={k}><rect x={c} y={r} width="6" height="6" rx=".4" fill={`url(#ld-${COLOURS[k].id})`} /><rect x={c + 0.32} y={r + 0.32} width="5.36" height="5.36" rx=".5" fill="none" stroke="#F3DDA8" strokeWidth=".045" opacity=".7" />
        <rect x={c + 0.95} y={r + 0.95} width="4.1" height="4.1" rx="1.1" fill="#FFFBF2" />
        {[[2.2, 2.2], [2.2, 3.8], [3.8, 2.2], [3.8, 3.8]].map(([a, b], i) => <circle key={i} cx={c + b} cy={r + a} r=".56" fill={COLOURS[k].soft} stroke={COLOURS[k].hex} strokeWidth=".05" />)}
      </g>
    ))}
    {TRACK.map(([r, c], i) => { const s = START.indexOf(i); return <rect key={i} x={c + 0.03} y={r + 0.03} width=".94" height=".94" rx=".14" fill={s >= 0 ? COLOURS[s].hex : '#FFFBF2'} stroke="#D9C9A6" strokeWidth=".035" />; })}
    {LANE.map((l, k) => l.map(([r, c]) => <rect key={`${k}${r}${c}`} x={c + 0.03} y={r + 0.03} width=".94" height=".94" rx=".14" fill={COLOURS[k].hex} />))}
    {[...SAFE].map((i) => <Star key={i} r={TRACK[i][0]} c={TRACK[i][1]} />)}
    {['M6 6L7.5 7.5L6 9z', 'M6 6L7.5 7.5L9 6z', 'M9 6L7.5 7.5L9 9z', 'M6 9L7.5 7.5L9 9z'].map((d, k) => <path key={k} d={d} fill={`url(#ld-${COLOURS[k].id})`} stroke="#F3DDA8" strokeWidth=".04" />)}
    <circle cx="7.5" cy="7.5" r=".5" fill="url(#ld-rose)" /><Star r={7} c={7} />
  </g>
);

const BOARD = <Board />;

function Setup({ onStart, saved, onResume }) {
  const [mode, setMode] = useState('bots'); const [n, setN] = useState(2); const [pieces, setPieces] = useState(2); const [names, setNames] = useState(['', '', '', '']);
  const Pick = ({ value, set, options, label }) => <div className="gm-pick" role="radiogroup" aria-label={label}><span>{label}</span><div>{options.map(([v, t]) => <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? 'is-on' : ''} onClick={() => set(v)}>{t}</button>)}</div></div>;
  return (
    <div className="gm-card gm-setup">
      <img src="/public/img/games/ludo.webp" alt="" width="960" height="1100" />
      <h1>Chirpy Ludo</h1>
      {saved && <button type="button" className="gm-btn" onClick={onResume}>Continue your game</button>}
      {Pick({ value: mode, set: setMode, label: 'Play', options: [['bots', 'With Chirpy'], ['phone', 'On one phone']] })}
      {Pick({ value: n, set: setN, label: 'Players', options: [[2, '2'], [3, '3'], [4, '4']] })}
      {Pick({ value: pieces, set: setPieces, label: 'Pieces', options: [[2, 'Quick (2)'], [4, 'Full (4)']] })}
      {mode === 'phone' && <div className="gm-names">{Array.from({ length: n }, (_, i) => <input key={i} value={names[i]} maxLength={14} placeholder={`Player ${i + 1}`} aria-label={`Name of player ${i + 1}`} onChange={(e) => setNames(names.map((x, k) => (k === i ? e.target.value : x)))} />)}</div>}
      <button type="button" className={`gm-btn${saved ? ' gm-btn--line' : ''}`} onClick={() => onStart({ pieces, players: Array.from({ length: n }, (_, i) => (mode === 'bots' ? { name: i ? BOTS[i - 1] : 'You', bot: i > 0 } : { name: names[i].trim() || `Player ${i + 1}`, bot: false })) })}>{saved ? 'Start a new game' : 'Start playing'}</button>
      <details><summary>How to play</summary><ul><li>Roll a six to bring a piece out. A six gives you another roll; three sixes in a row lose the turn.</li><li>Land on someone else’s piece and it goes back to its base, and you roll again.</li><li>Nobody can be caught on a star or on a coloured start square.</li><li>Bring every piece to the middle, by exact count, to win.</li></ul></details>
      <p className="gm-fine">Every roll is random and the same for everyone, Chirpy too. Just for fun: nothing to pay, no prizes and no SORA Points.</p>
    </div>
  );
}

export default function LudoGame() {
  usePageMeta({ title: 'Chirpy Ludo · free to play', description: 'Play Ludo with Chirpy or with two to four people on one phone. Free, just for fun.', path: '/games/ludo' });
  const [saved, setSaved] = useState(() => { try { return readGame(localStorage.getItem(KEY)); } catch { return null; } });
  const [g, setG] = useState(null); const [face, setFace] = useState(6); const [rolling, setRolling] = useState(false); const [walk, setWalk] = useState(null); const [say, setSay] = useState('');
  const timers = useRef(new Set()); const busy = useRef(false);
  const later = useCallback((f, ms) => { const t = window.setTimeout(() => { timers.current.delete(t); f(); }, ms); timers.current.add(t); }, []);
  const clear = () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current.clear(); busy.current = false; };
  useEffect(() => clear, []);
  const ring = (id) => { if (wake()) play(id, { over: true }); };
  const keep = (x) => { setG(x); try { if (x && !x.over) localStorage.setItem(KEY, JSON.stringify({ ...x, dice: null })); else localStorage.removeItem(KEY); } catch { /* private mode */ } };
  const begin = (x) => { clear(); setWalk(null); setRolling(false); keep(x); setSay(pick(LINES.start)); ring('greet'); };
  const me = g?.players[g.turn]; const you = Boolean(me && !me.bot); const vsBots = Boolean(g?.players.some((q) => q.bot));
  const talk = (id) => { if (vsBots || id === 'start') setSay(pick(LINES[id] && you && LINES[`${id}You`] ? LINES[`${id}You`] : LINES[id])); else setSay(''); };

  const roll = () => {
    if (!g || g.over || g.dice || busy.current) return; busy.current = true; setRolling(true); ring('tick'); const d = rollDice(); let k = 0;
    const spin = () => { if (k < 6) { k += 1; setFace(1 + ((d + k * 2) % 6)); later(spin, 70); return; }
      setFace(d); setRolling(false); const r = rolled(g, d); if (d === 6 && r.say !== 'three') talk('six');
      if (r.say) { talk(r.say); ring('no'); later(() => { busy.current = false; keep(r.g); }, 700); } else { busy.current = false; setG(r.g); } };
    spin();
  };
  const go = (i) => {
    if (!g?.dice || busy.current || !movesFor(g).includes(i)) return; busy.current = true; const from = me.at[i]; const r = moved(g, i); const to = from === -1 ? 0 : from + g.dice; const who = g.turn;
    const path = from === -1 ? [0] : Array.from({ length: g.dice }, (_, k) => from + k + 1);
    path.forEach((p, k) => later(() => { setWalk({ who, i, p }); ring('tick'); }, k * STEP));
    later(() => { setWalk(null); busy.current = false; if (r.took.length) { talk('took'); ring('catch'); } else if (r.won) { talk('win'); ring('proud'); } else if (to === DONE) { talk('home'); ring('right'); } keep(r.g); }, path.length * STEP + 120);
  };
  // The computer's turns, and a person's only possible move.
  useEffect(() => {
    if (!g || g.over || rolling || walk) return undefined;
    if (me.bot && !g.dice) { const t = window.setTimeout(roll, 600); return () => window.clearTimeout(t); }
    if (g.dice) { const list = movesFor(g); if (me.bot || list.length === 1) { const t = window.setTimeout(() => go(me.bot ? choose(g) : list[0]), me.bot ? 520 : 380); return () => window.clearTimeout(t); } }
    return undefined;
  }, [g, rolling, walk]); // eslint-disable-line react-hooks/exhaustive-deps

  const can = g?.dice && you && !walk && !rolling ? movesFor(g) : [];
  const pieces = useMemo(() => {
    if (!g) return []; const all = g.players.flatMap((q, k) => q.at.map((p, i) => ({ k, i, seat: q.seat, p: walk && walk.who === k && walk.i === i ? walk.p : p })));
    const count = {}; return all.map((x) => { const [r, c] = placeOf(x.seat, x.i, x.p); const id = `${r},${c}`; const n = count[id] || 0; count[id] = n + 1; return { ...x, r, c, id, n }; }).map((x) => ({ ...x, of: count[x.id] }));
  }, [g, walk]);
  const col = me ? COLOURS[me.seat] : COLOURS[3];
  if (!g) return <GameFrame title="Chirpy Ludo"><Setup saved={saved} onResume={() => begin(saved)} onStart={(o) => begin(newGame(o))} /></GameFrame>;
  const first = g.players.find((q) => q.place === 1);
  const label = g.over ? 'Game over' : you ? (g.dice ? 'Choose a piece to move' : 'Roll the dice') : `${me.name} is playing`;
  const chip = (q, k) => <div key={k} className={`ld-who${k === g.turn && !g.over ? ' is-on' : ''}`} style={{ '--c': COLOURS[q.seat].hex, gridArea: ['a', 'b', 'd', 'c'][q.seat] }}><i /><b>{q.name}</b><small>{q.place ? `${['1st', '2nd', '3rd', '4th'][q.place - 1]}` : `${q.at.filter((p) => p === DONE).length}/${g.pieces} home`}</small></div>;
  return (
    <GameFrame title="Chirpy Ludo" onRestart={() => { clear(); setSaved(g.over ? null : { ...g, dice: null, sixes: 0 }); setG(null); setWalk(null); setRolling(false); }}>
      <div className="ld">
        <div className="ld-table">
          {g.players.map(chip)}
          <svg className="ld-board" viewBox="-.4 -.4 15.8 15.8" role="group" aria-label="Ludo board">
            {BOARD}
            {pieces.map((x) => {
              const on = x.k === g.turn && can.includes(x.i); const s = x.of > 1 && x.p !== DONE && x.p >= 0 ? 0.72 : x.p === DONE ? 0.6 : 1; const dx = x.of > 1 && x.p >= 0 && x.p !== DONE ? (x.n - (x.of - 1) / 2) * (0.62 / x.of) : 0; const k = COLOURS[x.seat];
              return (
                <g key={`${x.k}-${x.i}`} className={`ld-piece${on ? ' is-on' : ''}`} style={{ transform: `translate(${x.c + 0.5 + dx}px, ${x.r + 0.5}px) scale(${s})` }} onClick={on ? () => go(x.i) : undefined}
                  role={on ? 'button' : undefined} tabIndex={on ? 0 : undefined} aria-label={on ? `Move piece ${x.i + 1}` : undefined} onKeyDown={on ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(x.i); } } : undefined}>
                  {on && <circle className="ld-piece__ring" r=".62" />}<circle r=".85" fill="transparent" />
                  <g className="ld-piece__body"><ellipse cy=".3" rx=".34" ry=".13" fill="rgba(20,20,10,.28)" /><path d="M-.32.27C-.32.02-.13.02-.13-.2h.26c0 .22.19.22.19.47 0 .12-.64.12-.64 0z" fill={`url(#ld-${k.id})`} stroke="#FFF4D8" strokeWidth=".035" /><ellipse cy="-.17" rx=".2" ry=".06" fill="#F3DDA8" /><circle cy="-.38" r=".21" fill={`url(#ld-${k.id})`} stroke="#FFF4D8" strokeWidth=".035" /><circle cx="-.07" cy="-.45" r=".055" fill="#fff" opacity=".85" /></g>
                </g>
              );
            })}
          </svg>
        </div>
        <div className="ld-foot">
          <div className="ld-say" aria-live="polite"><img src="/public/img/mascot/chirpy-wave.webp" alt="" width="64" height="64" />{say && <p>{say}</p>}</div>
          <div className="ld-roll"><Dice value={face} rolling={rolling} ready={you && !g.dice && !rolling && !walk && !g.over} onRoll={roll} colour={col} label={label} /><span role="status">{label}</span></div>
        </div>
      </div>
      {g.over && <div className="gm-over"><div className="gm-card"><h2>{first.bot || first.name !== 'You' ? `${first.name} wins!` : 'You win!'}</h2><p>{first.bot ? 'Ek aur baar? Is baar main aankh band karke khelunga.' : 'Shabaash! Ek aur ho jaaye?'}</p>
        <button type="button" className="gm-btn" onClick={() => begin(newGame({ pieces: g.pieces, players: g.players.map(({ name, bot }) => ({ name, bot })) }))}>Play again</button>
        <button type="button" className="gm-btn gm-btn--line" onClick={() => { setSaved(null); setG(null); }}>Change players</button></div></div>}
    </GameFrame>
  );
}
