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
const FACE = { 0: 'wave', win: 'dance', lose: 'sad', took: 'dance', tookYou: 'sad', six: 'wink', sixYou: 'lost', home: 'happy', homeYou: 'happy', three: 'lost', none: 'lost', start: 'wave', winYou: 'love' };
const AVATAR = { Chirpy: '/public/img/mascot/chirpy-happy.webp', Mithu: '/public/img/mascot/looks/turban.webp', Pinky: '/public/img/mascot/looks/tiara.webp' };
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

const TURN = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] }; // which way the cube turns to show each number
function Dice({ value, spin, rolling, ready, onRoll, colour, label }) {
  return (
    <button type="button" className={`ld-dice${rolling ? ' is-rolling' : ''}${ready ? ' is-ready' : ''}`} style={{ '--c': colour.hex, '--d': colour.deep }} onClick={onRoll} disabled={!ready} aria-label={label}>
      <span className="ld-cube" style={{ transform: `rotateX(-16deg) rotateY(18deg) rotateX(${TURN[value][0] + spin * 360}deg) rotateY(${TURN[value][1] + spin * 360}deg)` }} aria-hidden="true">{[1, 2, 3, 4, 5, 6].map((f) => <span key={f} className={`ld-face ld-face--${f}`}>{Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[f].includes(i) ? 'on' : ''} />)}</span>)}</span>
    </button>
  );
}

const Star = ({ r, c }) => <g transform={`translate(${c + 0.5} ${r + 0.5}) scale(.36)`}><path className="ld-star" d="M0-1l.26.74L1 0l-.74.26L0 1l-.26-.74L-1 0l.74-.26z" /><circle r=".16" fill="#B98A35" /></g>;
const petals = (n, r, len, w) => Array.from({ length: n }, (_, i) => <path key={i} transform={`rotate(${(i * 360) / n}) translate(0 ${-r})`} d={`M0 0C${w} ${-len * 0.35} ${w} ${-len * 0.75} 0 ${-len}C${-w} ${-len * 0.75} ${-w} ${-len * 0.35} 0 0z`} />);
const Mandala = ({ x, y, c }) => ( // the carved flower in the middle of each home
  <g transform={`translate(${x} ${y})`}><g fill={c.soft} stroke={c.hex} strokeWidth=".022">{petals(12, 0.5, 0.78, 0.24)}</g><g fill="#FFF8E8" stroke="#C9984C" strokeWidth=".026">{petals(12, 0.34, 0.5, 0.16)}</g><circle r=".36" fill={c.hex} stroke="#F3DDA8" strokeWidth=".05" /><g fill="#F3DDA8">{petals(8, 0.06, 0.22, 0.07)}</g></g>
);
const Corner = ({ x, y, r }) => <g transform={`translate(${x} ${y}) rotate(${r})`} fill="none" stroke="#F3DDA8" strokeWidth=".045" strokeLinecap="round" opacity=".9"><path d="M0 .95C0 .4.4 0 .95 0M.16 .72C.2.42.42.2.72.16" /><path d="M.32.32c.22-.1.42.02.4.2-.02.16-.24.2-.28.06M.32.32c-.1.22.02.42.2.4" /><circle cx=".2" cy=".2" r=".05" fill="#F3DDA8" /></g>;
const Board = () => (
  <g>
    <defs>
      {COLOURS.map((k) => <linearGradient key={k.id} id={`ld-${k.id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={k.hex} /><stop offset="1" stopColor={k.deep} /></linearGradient>)}
      {COLOURS.map((k) => <radialGradient key={k.id} id={`ldg-${k.id}`} cx=".36" cy=".28" r=".85"><stop offset="0" stopColor="#fff" stopOpacity=".95" /><stop offset=".22" stopColor={k.hex} /><stop offset="1" stopColor={k.deep} /></radialGradient>)}
      <linearGradient id="ld-rose" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FBE6C4" /><stop offset=".3" stopColor="#C9984C" /><stop offset=".55" stopColor="#FFF1CC" /><stop offset=".8" stopColor="#B07F35" /><stop offset="1" stopColor="#F3DDA8" /></linearGradient>
      <linearGradient id="ld-cell" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFFEFA" /><stop offset="1" stopColor="#F4EAD3" /></linearGradient>
      <pattern id="ld-jaali" width=".6" height=".6" patternUnits="userSpaceOnUse"><path d="M.3 0L.6.3.3.6 0 .3z" fill="none" stroke="#F3DDA8" strokeWidth=".022" opacity=".34" /><circle cx=".3" cy=".3" r=".035" fill="#F3DDA8" opacity=".4" /></pattern>
    </defs>
    <rect x="-.62" y="-.62" width="16.24" height="16.24" rx=".95" fill="#3A1F10" /><rect x="-.56" y="-.56" width="16.12" height="16.12" rx=".9" fill="url(#ld-rose)" /><rect x="-.4" y="-.4" width="15.8" height="15.8" rx=".75" fill="#0B2A20" />
    {Array.from({ length: 31 }, (_, i) => [[i / 2, -0.26], [i / 2, 15.26], [-0.26, i / 2], [15.26, i / 2]].map(([x, y], q) => <circle key={`${i}${q}`} cx={x} cy={y} r={i % 2 ? 0.045 : 0.075} fill="#E9C983" />))}
    <rect x="-.1" y="-.1" width="15.2" height="15.2" rx=".45" fill="url(#ld-rose)" /><rect width="15" height="15" rx=".38" fill="#EADBB9" />
    {[[0, 0], [0, 9], [9, 9], [9, 0]].map(([r, c], k) => (
      <g key={k}><rect x={c} y={r} width="6" height="6" rx=".38" fill={`url(#ld-${COLOURS[k].id})`} /><rect x={c} y={r} width="6" height="6" rx=".38" fill="url(#ld-jaali)" /><rect x={c + 0.16} y={r + 0.16} width="5.68" height="5.68" rx=".3" fill="none" stroke="#F3DDA8" strokeWidth=".05" opacity=".85" />
        <Corner x={c + 0.3} y={r + 0.3} r={0} /><Corner x={c + 5.7} y={r + 0.3} r={90} /><Corner x={c + 5.7} y={r + 5.7} r={180} /><Corner x={c + 0.3} y={r + 5.7} r={270} />
        <circle cx={c + 3} cy={r + 3} r="2.34" fill="url(#ld-rose)" /><circle cx={c + 3} cy={r + 3} r="2.24" fill="#FFFBF2" /><circle cx={c + 3} cy={r + 3} r="2.1" fill="none" stroke={COLOURS[k].hex} strokeWidth=".03" strokeDasharray=".1 .09" /><Mandala x={c + 3} y={r + 3} c={COLOURS[k]} />
        {[[2.2, 2.2], [2.2, 3.8], [3.8, 2.2], [3.8, 3.8]].map(([a, b], i) => <g key={i}><circle cx={c + b} cy={r + a} r=".6" fill="url(#ld-rose)" /><circle cx={c + b} cy={r + a} r=".53" fill={COLOURS[k].deep} /><circle cx={c + b} cy={r + a + 0.04} r=".47" fill={COLOURS[k].soft} /></g>)}
      </g>
    ))}
    {TRACK.map(([r, c], i) => { const s = START.indexOf(i); return <g key={i}><rect x={c + 0.03} y={r + 0.03} width=".94" height=".94" rx=".15" fill={s >= 0 ? `url(#ld-${COLOURS[s].id})` : 'url(#ld-cell)'} stroke="#CDB887" strokeWidth=".03" /><rect x={c + 0.11} y={r + 0.11} width=".78" height=".78" rx=".1" fill="none" stroke={s >= 0 ? '#F3DDA8' : '#E6D8B6'} strokeWidth=".022" /></g>; })}
    {LANE.map((l, k) => l.map(([r, c], i) => <g key={`${k}${r}${c}`}><rect x={c + 0.03} y={r + 0.03} width=".94" height=".94" rx=".15" fill={`url(#ld-${COLOURS[k].id})`} stroke="#F3DDA8" strokeWidth=".025" /><path transform={`translate(${c + 0.5} ${r + 0.5}) rotate(${k * 90})`} d="M-.14-.2L.12 0l-.26.2" fill="none" stroke="#F3DDA8" strokeWidth=".07" strokeLinecap="round" strokeLinejoin="round" opacity={0.45 + i * 0.12} /></g>))}
    {[[7, 0, 0], [0, 7, 1], [7, 14, 2], [14, 7, 3]].map(([r, c, k]) => <path key={k} transform={`translate(${c + 0.5} ${r + 0.5}) rotate(${k * 90})`} d="M-.24-.02H.18M.02-.2l.2.18-.2.2" fill="none" stroke={COLOURS[k].hex} strokeWidth=".09" strokeLinecap="round" strokeLinejoin="round" />)}
    {[...SAFE].map((i) => <Star key={i} r={TRACK[i][0]} c={TRACK[i][1]} />)}
    <rect x="5.94" y="5.94" width="3.12" height="3.12" rx=".1" fill="url(#ld-rose)" />{['M6 6L7.5 7.5L6 9z', 'M6 6L7.5 7.5L9 6z', 'M9 6L7.5 7.5L9 9z', 'M6 9L7.5 7.5L9 9z'].map((d, k) => <path key={k} d={d} fill={`url(#ld-${COLOURS[k].id})`} stroke="#F3DDA8" strokeWidth=".05" strokeLinejoin="round" />)}
    <g transform="translate(7.5 7.5)"><g fill="url(#ld-rose)" stroke="#8C6222" strokeWidth=".018">{petals(8, 0.2, 0.46, 0.17)}</g><circle r=".3" fill="#FFF8E8" stroke="#B98A35" strokeWidth=".04" /><path d="M-.17-.05L-.08-.15h.16l.09.1L0 .17z" fill="#D7F1F5" stroke="#6FA7B5" strokeWidth=".02" strokeLinejoin="round" /><path d="M-.17-.05h.34M-.06-.05L0 .17l.06-.22M-.08-.15l.02.1M.08-.15l-.02.1" fill="none" stroke="#6FA7B5" strokeWidth=".014" /></g>
  </g>
);
const Pawn = ({ c, mood }) => ( // a small turned bird: base, collar, body, a beak and a crest
  <g className="ld-piece__body"><ellipse cy=".36" rx=".37" ry=".12" fill="rgba(20,16,8,.34)" /><path d="M-.35.29c0-.12.1-.18.35-.18s.35.06.35.18c0 .13-.7.13-.7 0z" fill={c.deep} stroke="#F3DDA8" strokeWidth=".03" /><path d="M-.25.2C-.27-.02-.16-.12-.13-.2h.26c.03.08.14.18.12.4 0 .1-.5.1-.5 0z" fill={`url(#ld-${c.id})`} stroke="#F3DDA8" strokeWidth=".026" /><ellipse cy="-.17" rx=".2" ry=".055" fill="#F3DDA8" stroke="#A97B2E" strokeWidth=".014" />
    <path d="M-.06-.68L0-.86l.06.18M-.13-.64l-.03-.13.1.08M.13-.64l.03-.13-.1.08" fill="#F3C04B" stroke="#A97B2E" strokeWidth=".014" strokeLinejoin="round" /><circle cy="-.43" r=".245" fill={`url(#ldg-${c.id})`} stroke={c.deep} strokeWidth=".02" /><circle cx="-.085" cy="-.44" r=".048" fill="#1A1412" /><circle cx=".085" cy="-.44" r=".048" fill="#1A1412" /><circle cx="-.07" cy="-.457" r=".016" fill="#fff" /><circle cx=".1" cy="-.457" r=".016" fill="#fff" /><path d={mood ? 'M-.05-.385h.1L0-.29z' : 'M-.045-.385h.09L0-.315z'} fill="#F28C1B" /></g>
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
  const [g, setG] = useState(null); const [face, setFace] = useState(6); const [rolling, setRolling] = useState(false); const [walk, setWalk] = useState(null); const [say, setSay] = useState(''); const [mood, setMood] = useState('wave'); const [spin, setSpin] = useState(0); const [hit, setHit] = useState(null); const [last, setLast] = useState({});
  const timers = useRef(new Set()); const busy = useRef(false);
  const later = useCallback((f, ms) => { const t = window.setTimeout(() => { timers.current.delete(t); f(); }, ms); timers.current.add(t); }, []);
  const clear = () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current.clear(); busy.current = false; };
  useEffect(() => clear, []);
  const ring = (id) => { if (wake()) play(id, { over: true }); };
  const keep = (x) => { setG(x); try { if (x && !x.over) localStorage.setItem(KEY, JSON.stringify({ ...x, dice: null })); else localStorage.removeItem(KEY); } catch { /* private mode */ } };
  const begin = (x) => { clear(); setWalk(null); setRolling(false); keep(x); setLast({}); setMood('wave'); setSay(pick(LINES.start)); ring('greet'); };
  const me = g?.players[g.turn]; const you = Boolean(me && !me.bot); const vsBots = Boolean(g?.players.some((q) => q.bot));
  const talk = (id) => { setMood(FACE[(id === 'win' || id === 'took' || id === 'six' || id === 'home') && you ? `${id}You` : id] || 'wave'); if (vsBots || id === 'start') setSay(pick(LINES[id] && you && LINES[`${id}You`] ? LINES[`${id}You`] : LINES[id])); else setSay(''); };

  const roll = () => {
    if (!g || g.over || g.dice || busy.current) return; busy.current = true; setRolling(true); ring('tick'); const d = rollDice(); setFace(d); setSpin((v) => v + 2); setLast((l) => ({ ...l, [g.turn]: d }));
    later(() => {
      setRolling(false); ring('place'); const r = rolled(g, d); if (d === 6 && r.say !== 'three') talk('six');
      if (r.say) { talk(r.say); ring('no'); later(() => { busy.current = false; keep(r.g); }, 700); } else { busy.current = false; setG(r.g); }
    }, 720);
  };
  const go = (i) => {
    if (!g?.dice || busy.current || !movesFor(g).includes(i)) return; busy.current = true; const from = me.at[i]; const r = moved(g, i); const to = from === -1 ? 0 : from + g.dice; const who = g.turn;
    const path = from === -1 ? [0] : Array.from({ length: g.dice }, (_, k) => from + k + 1);
    path.forEach((p, k) => later(() => { setWalk({ who, i, p }); ring('tick'); }, k * STEP));
    later(() => { setWalk(null); busy.current = false; if (r.took.length) { const [r0, c0] = placeOf(me.seat, i, to); setHit({ r: r0, c: c0, k: Date.now() }); later(() => setHit(null), 800); talk('took'); ring('catch'); } else if (r.won) { talk('win'); ring('proud'); } else if (to === DONE) { talk('home'); ring('right'); } keep(r.g); }, path.length * STEP + 120);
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
  const ghosts = can.length > 1 ? can.map((i) => { const p = me.at[i] === -1 ? 0 : me.at[i] + g.dice; const [r, c] = placeOf(me.seat, i, p); return { i, r, c }; }) : [];
  if (!g) return <GameFrame title="Chirpy Ludo"><Setup saved={saved} onResume={() => begin(saved)} onStart={(o) => begin(newGame(o))} /></GameFrame>;
  const first = g.players.find((q) => q.place === 1);
  const label = g.over ? 'Game over' : you ? (g.dice ? 'Choose a piece to move' : 'Roll the dice') : `${me.name} is playing`;
  const chip = (q, k) => { const c = COLOURS[q.seat]; const src = AVATAR[q.name] && q.bot ? AVATAR[q.name] : null; const home = q.at.filter((p) => p === DONE).length; return (
    <div key={k} className={`ld-who${k === g.turn && !g.over ? ' is-on' : ''}`} style={{ '--c': c.hex, '--d': c.deep, gridArea: ['a', 'b', 'd', 'c'][q.seat] }}><span className="ld-face0">{src ? <img src={src} alt="" width="44" height="44" /> : q.name.slice(0, 1).toUpperCase()}</span><span className="ld-who__t"><b>{q.name}</b><span className="ld-homes" role="img" aria-label={`${home} of ${g.pieces} home`}>{Array.from({ length: g.pieces }, (_, i) => <i key={i} className={i < home ? 'on' : ''} />)}</span></span><small>{q.place ? ['1st', '2nd', '3rd', '4th'][q.place - 1] : last[k] || ''}</small></div>); };
  return (
    <GameFrame title="Chirpy Ludo" onRestart={() => { clear(); setSaved(g.over ? null : { ...g, dice: null, sixes: 0 }); setG(null); setWalk(null); setRolling(false); }}>
      <div className="ld">
        <div className="ld-table">
          {g.players.map(chip)}
          <svg className="ld-board" viewBox="-.7 -.7 16.4 16.4" role="group" aria-label="Ludo board">
            {BOARD}
            {ghosts.map((q) => <g key={q.i} className="ld-ghost" transform={`translate(${q.c + 0.5} ${q.r + 0.5})`} style={{ color: col.hex }}><circle r=".4" /><circle r=".12" /></g>)}
            {pieces.map((x) => {
              const on = x.k === g.turn && can.includes(x.i); const s = x.of > 1 && x.p !== DONE && x.p >= 0 ? 0.72 : x.p === DONE ? 0.6 : 1; const dx = x.of > 1 && x.p >= 0 && x.p !== DONE ? (x.n - (x.of - 1) / 2) * (0.62 / x.of) : 0; const k = COLOURS[x.seat];
              return (
                <g key={`${x.k}-${x.i}`} className={`ld-piece${on ? ' is-on' : ''}`} style={{ transform: `translate(${x.c + 0.5 + dx}px, ${x.r + 0.5}px) scale(${s})` }} onClick={on ? () => go(x.i) : undefined}
                  role={on ? 'button' : undefined} tabIndex={on ? 0 : undefined} aria-label={on ? `Move piece ${x.i + 1}` : undefined} onKeyDown={on ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(x.i); } } : undefined}>
                  {on && <circle className="ld-piece__ring" cy=".2" r=".56" />}<circle r=".85" fill="transparent" /><g key={walk && walk.who === x.k && walk.i === x.i ? `w${walk.p}` : 's'} className={walk && walk.who === x.k && walk.i === x.i ? 'ld-hopping' : undefined}><Pawn c={k} mood={on} /></g>
                </g>
              );
            })}
            {hit && <g key={hit.k} className="ld-pow" transform={`translate(${hit.c + 0.5} ${hit.r + 0.3})`}><g>{Array.from({ length: 10 }, (_, i) => <path key={i} transform={`rotate(${i * 36})`} d="M-.09-.55L0-1.25l.09.7z" fill={i % 2 ? '#F3C04B' : '#E2466B'} />)}<circle r=".5" fill="#FFF4D0" /></g></g>}
          </svg>
        </div>
        <div className="ld-foot">
          <div className="ld-say" aria-live="polite"><img key={mood} src={`/public/img/mascot/chirpy-${mood}.webp`} alt="" width="84" height="84" />{say && <p>{say}</p>}</div>
          <div className="ld-roll"><Dice value={face} spin={spin} rolling={rolling} ready={you && !g.dice && !rolling && !walk && !g.over} onRoll={roll} colour={col} label={label} /><span role="status">{label}</span></div>
        </div>
      </div>
      {g.over && <div className="gm-over">{!first.bot && <div className="ld-confetti" aria-hidden="true">{Array.from({ length: 46 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, background: ['#E2466B', '#F3C04B', '#12A36F', '#2A62C9', '#FFF4D0'][i % 5], animationDelay: `${(i % 12) * 0.13}s`, animationDuration: `${2.2 + (i % 5) * 0.35}s` }} />)}</div>}<div className="gm-card"><img className="ld-cheer" src={`/public/img/mascot/chirpy-${first.bot ? 'dance' : 'love'}.webp`} alt="" width="150" height="150" /><h2>{first.bot || first.name !== 'You' ? `${first.name} wins!` : 'You win!'}</h2><p>{first.bot ? 'Ek aur baar? Is baar main aankh band karke khelunga.' : 'Shabaash! Ek aur ho jaaye?'}</p>
        <button type="button" className="gm-btn" onClick={() => begin(newGame({ pieces: g.pieces, players: g.players.map(({ name, bot }) => ({ name, bot })) }))}>Play again</button>
        <button type="button" className="gm-btn gm-btn--line" onClick={() => { setSaved(null); setG(null); }}>Change players</button></div></div>}
    </GameFrame>
  );
}
