import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import GameFrame from '../games/GameFrame.jsx';
import PoolTable, { MiniBall, Plate } from '../games/PoolTable.jsx';
import { judge, missed, newGame, placed, playShot, think, tidy } from '../games/pool.js';
import { buzz, ring, useHurry } from '../games/LudoTable.jsx';
import { sfx } from '../games/gameSound.js';
import { WHY, askRoom, cleanCode, findMatch, forgetRoom, joinRoom, openRoom, playersNow, roomLink, savedName, savedRoom, useRoom } from '../games/poolRoom.js';
import { CLOTHS, CUES, LINES as GUIDES, addStars, readLook, readStars, saveLook, totalStars } from '../games/poolLook.js';
import { TRICKS, judgeTrick, starsFor, trickGame } from '../games/poolTricks.js';
import { usePageMeta } from '../lib/pageMeta.js';

// ============================================================
// Chirpy Pool (/games/pool), owner 2026-12-24: 8-ball against Chirpy, against someone on another phone (0084), two people on one
// phone, or alone to practise. The table and the rules are src/games/pool.js. For fun only: nothing to pay, nothing to win.
// ============================================================
const KEY = 'sora:pool'; const STATS = 'sora:pool-stats'; const LEVEL = 'sora:pool-level';
const pick = (l) => l[Math.floor(Math.random() * l.length)]; const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }; const save = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const wait = (ms) => new Promise((ok) => { window.setTimeout(ok, ms); });
const BIRD = '/public/img/mascot/looks/shades.webp';
const face = (m) => `/public/img/mascot/chirpy-${m}.webp`;
// what Chirpy says: his own shots, and yours
const LINES = {
  start: ['Stick meri, table meri, tension aapki.', 'Main aankh band karke bhi khelta hoon. Isliye haarta hoon.'],
  pot: ['Dekha? Geometry padhi hai maine.', 'Seedha andar. Shaadi ka card bhej do.'], two: ['Ek teer, do nishaane!', 'Do do! Aaj toh main hi main hoon.'], took: ['Yeh wale mere. Haath mat lagana.'], miss: ['Pocket hil gaya tha. Sach mein.', 'Yeh warm-up shot tha.'], break: ['Break aisa ki padosi bhi jaag gaye.'], dry: ['Break toh ho gaya. Balls sharma gayi.'], gift: ['Galti se aapki ball daal di. Rakhi gift samjho.'],
  cue: ['Safed wali bhi andar? Main toh generous hoon.'], wrong: ['Galat ball ko chhoo liya. Woh khud aayi thi.'], none: ['Kisi ko nahi laga. Main shaanti pasand hoon.'], rail: ['Itna halka maara ki cushion ko pata hi nahi chala.'], win: ['Main jeet gaya! Coaching ke liye line mein lagiye.'], lose: ['8 ball jaldi mein chali gayi. Mujhse kya poochte ho?'],
  potYou: ['Wah! Yeh maine sikhaya tha na?', 'Theek hai, theek hai. Lucky.'], twoYou: ['Do ek saath? Mausam kharab hai kya?'], tookYou: ['Yeh wale aapke. Sambhal ke.'], missYou: ['Itne paas se? Main kuch nahi bolunga.', 'Ball ko address galat diya.'], breakYou: ['Oho, break mein hi khaata khul gaya!'], dryYou: ['Tod toh diya. Ab samjho.'], giftYou: ['Meri ball daal di! Thank you ji.'],
  cueYou: ['Safed ball bhi pyaari hai, usko mat daalo.'], wrongYou: ['Woh meri ball thi. Ab table meri.'], noneYou: ['Hawa ko maara. Hawa ko dard hua.'], railYou: ['Cushion tak toh pahunchao, yaar.'], winYou: ['Aap jeet gaye! Main stick badal ke aata hoon.'], loseYou: ['8 ball itni jaldi? Main jeet gaya, sorry not sorry.'],
};
const FACE = { start: 'wave', pot: 'dance', two: 'dance', took: 'wink', miss: 'lost', break: 'dance', dry: 'happy', gift: 'sad', cue: 'lost', wrong: 'lost', none: 'lost', rail: 'lost', win: 'dance', lose: 'sad', potYou: 'happy', twoYou: 'love', tookYou: 'wink', missYou: 'wink', breakYou: 'love', dryYou: 'happy', giftYou: 'love', cueYou: 'happy', wrongYou: 'wink', noneYou: 'lost', railYou: 'wink', winYou: 'love', loseYou: 'dance' };
const SAYS = ['Wah!', 'Kya shot hai!', 'Kismat!', 'Oops!', 'Jaldi khelo', 'Chai lao', 'Badla lunga', 'Good game'];
const FOUL = { none: 'no ball was hit', wrong: 'the wrong ball was hit first', cue: 'the cue ball went in', rail: 'nothing reached a cushion', low: 'the lowest ball wasn’t hit first', time: 'out of time' };
/** The line on the table after a shot. who: the names; you: which one is this phone's (null when the phone is shared). */
function noteFor(before, after, names, you) {
  if (after.over) return null; const l = after.last; const him = you != null && after.turn === you; const next = you == null ? names[after.turn] : names[after.turn];
  if (after.solo) return l.foul ? { bad: true, text: 'The cue ball went in. Put it anywhere.' } : null;
  if (l.foul) return { bad: true, text: `Foul: ${FOUL[l.foul]}. ${him ? 'You have' : `${next} has`} the cue ball in hand.` };
  if (l.took) { const mine = before.turn === you; const n = { solid: 'the solids, 1 to 7', stripe: 'the stripes, 9 to 15' }[l.took]; return { text: `${mine ? 'You have' : `${names[before.turn]} has`} ${n}.` }; }
  if (after.turn !== before.turn) return { text: him ? 'Your turn' : `${next}’s turn` }; return null;
}
/** What the room makes of a shot. */
function hear(was, now, run = 0) {
  const l = now.last; if (l.foul) { sfx(l.foul === 'cue' ? 'oops' : 'foul'); return; } if (now.over) return; const down = l.potted.filter(Boolean).length; if (down) { if (run >= 3) sfx('run', run); else if (down > 1 || !was.broke) sfx('good'); return; }
  const near = now.balls.some(([x, y, on], i) => i > 0 && on && (x !== was.balls[i][0] || y !== was.balls[i][1]) && [[0, 0], [100, 0], [200, 0], [0, 100], [100, 100], [200, 100]].some(([a, b]) => Math.hypot(x - a, y - b) < 11)); if (near) sfx('near');
}
const why = (g, names, you) => { const w = g.won; const l = 1 - w; const n = (k) => (k === you ? 'You' : names[k]); return { nine: `${n(w)} put the 9 away.`, clear: 'The table is clear.', eight: `${n(w)} put the 8 away.`, 'eight-foul': `${n(l)} fouled on the 8.`, 'eight-early': `${n(l)} put the 8 in too soon.` }[g.why] || ''; };
function countGame(won) { const s = load(STATS) || {}; const run = won ? (s.run | 0) + 1 : 0; save(STATS, { n: (s.n | 0) + 1, w: (s.w | 0) + (won ? 1 : 0), run, best: Math.max(s.best | 0, run) }); }
/** A game kept on this device, checked before it is trusted. */
function readGame() { const s = load(KEY); const g = s?.g; const ok = g && Array.isArray(g.balls) && g.balls.length === 16 && g.balls.every((b) => Array.isArray(b) && b.length === 3 && b.every(Number.isFinite)) && [0, 1].includes(g.turn) && Array.isArray(g.group) && Array.isArray(g.players) && !g.over && g.players.every((p) => typeof p?.name === 'string'); return ok && ['bird', 'phone', 'solo'].includes(s.mode) && (!s.score || (Array.isArray(s.score) && s.score.every(Number.isInteger))) ? s : null; }

const Pick = ({ value, set, options, label }) => <div className="gm-pick" role="radiogroup" aria-label={label}><span>{label}</span><div>{options.map(([v, t]) => <button key={String(v)} type="button" role="radio" aria-checked={value === v} className={value === v ? 'is-on' : ''} onClick={() => set(v)}>{t}</button>)}</div></div>;
/** The start screen's way to pick a cue, a cloth and the aiming line. */
function Look({ stars }) {
  const [look, setLook] = useState(readLook); const have = totalStars(stars); const put = (x) => { const l = { ...look, ...x }; setLook(l); saveLook(l); }; const cue = CUES.find((c) => c.id === look.cue); const row = (list, key, art) => <div className={`pl-look pl-look--${key}`} role="radiogroup" aria-label={key === 'cue' ? 'Cue' : 'Cloth'}>{list.map((o) => { const shut = o.need > have; return <button key={o.id} type="button" role="radio" aria-checked={look[key] === o.id} disabled={shut} className={look[key] === o.id ? 'is-on' : ''} onClick={() => put({ [key]: o.id })}>{art(o)}<span>{o.name}</span>{shut && <small>{o.need} stars</small>}</button>; })}</div>;
  return <section className="pl-mine"><h2>Your cue</h2>{row(CUES, 'cue', (c) => <i style={{ background: `linear-gradient(90deg, #2F78B4 0 2%, #EFE6D0 2% 6%, ${c.wood[1]} 6% 52%, ${c.ring[1]} 52% 55%, ${c.grip[1]} 55% 74%, ${c.ring[1]} 74% 76%, ${c.butt[1]} 76% 97%, ${c.ring[1]} 97%)` }} />)}<h2>Table cloth</h2>{row(CLOTHS, 'cloth', (c) => <i style={{ background: c.dot }} />)}<Pick value={look.line} set={(line) => put({ line })} label="Aiming line" options={GUIDES} /><p className="pl-mine__n">You have {have} of {TRICKS.length * 3} stars. Win more in Trick shots. {cue && cue.need ? 'Nice cue, by the way.' : ''}</p></section>;
}
const Stars = ({ n }) => <span className="pl-stars" role="img" aria-label={`${n} of 3 stars`}>{[1, 2, 3].map((k) => <i key={k} className={k <= n ? 'is-on' : ''} />)}</span>;
/** Levels open three at a time past the last one solved, so nobody is stuck for good. */
const openTo = (stars) => { let done = 0; for (const k of Object.keys(stars)) done = Math.max(done, Number(k)); return Math.min(TRICKS.length, done + 3); };
function Levels({ stars, onPick }) { const to = openTo(stars); return <><p>Pot every solid in the shots you get. Leave the 8 and the stripes alone.</p><ol className="pl-levels">{TRICKS.map((t, i) => <li key={t.name}><button type="button" disabled={i + 1 > to} aria-label={`Level ${i + 1}, ${t.name}${i + 1 > to ? ', locked' : `, ${stars[i + 1] || 0} of 3 stars`}`} className={stars[i + 1] ? 'is-done' : ''} onClick={() => onPick(i + 1)}><b>{i + 1}</b><Stars n={stars[i + 1] || 0} /></button></li>)}</ol></>; }

const MODES = [['bird', 'Play Chirpy'], ['online', 'Online'], ['tricks', 'Trick shots'], ['phone', 'One phone'], ['solo', 'Practice'], ['look', 'My cue']];
function Setup({ saved, room, back, first, onResume, onStart, onTrick, onRoom, onBack }) {
  const [mode, setMode] = useState(room ? 'online' : first || 'bird'); const [level, setLevel] = useState(() => (['easy', 'smart', 'pro', 'master'].includes(load(LEVEL)) ? load(LEVEL) : 'easy')); const [rules, setRules] = useState('eight'); const [frames, setFrames] = useState(1); const [names, setNames] = useState(['', '']); const [name, setName] = useState(savedName); const [code, setCode] = useState(room); const [busy, setBusy] = useState(false); const [bad, setBad] = useState(''); const [now, setNow] = useState(null); const [net, setNet] = useState(Boolean(room || back)); const st = useMemo(() => load(STATS), []); const stars = useMemo(readStars, []);
  // Online shows only where the rooms answer (0084), so it never leads to a dead end.
  useEffect(() => { let on = true; playersNow().then((x) => { if (on && x != null) { setNet(true); setNow(x); } }); return () => { on = false; }; }, []);
  useEffect(() => { if (mode !== 'online') return undefined; let on = true; const look = () => playersNow().then((x) => { if (on) setNow(x); }); look(); const t = window.setInterval(look, 15000); return () => { on = false; window.clearInterval(t); }; }, [mode]);
  const go = async (f, noName) => { if (busy) return; if (!noName && !name.trim()) { setBad('Add your name first, so your friend knows who is winning.'); return; } setBusy(true); setBad(''); const r = await f(); setBusy(false); if (r.ok) onRoom(r); else setBad(WHY[r.reason] || WHY.server); }; const join = () => go(() => joinRoom(code, name.trim())); const invited = mode === 'online' && room;
  const start = () => { if (mode === 'bird') save(LEVEL, level); const solo = mode === 'solo'; onStart({ mode, level, frames: solo ? 1 : frames, score: [0, 0], g: newGame({ solo, rules: solo ? 'eight' : rules, players: mode === 'bird' ? [{ name: 'You' }, { name: 'Chirpy', bot: true }] : solo ? [{ name: 'Practice' }, { name: '' }] : names.map((n, i) => ({ name: n.trim() || `Player ${i + 1}` })) }) }); };
  return (
    <div className="gm-card gm-setup ld-setup pl-setup">
      <img src="/public/img/games/pool-top.webp" alt="" width="960" height="440" /><h1>Chirpy Pool</h1>
      {st?.n > 0 && !invited && <p className="ld-stats"><b>{st.n}</b> played <b>{st.w}</b> won{st.best > 1 && <> <b>{st.best}</b> best streak</>}</p>}
      {invited ? <p>Your friend is waiting at table <b>{room}</b>.</p> : <div className="pl-tiles" role="tablist" aria-label="How to play">{MODES.filter(([v]) => v !== 'online' || net).map(([v, t]) => <button key={v} type="button" role="tab" aria-selected={mode === v} onClick={() => { setMode(v); setBad(''); }}>{t}</button>)}</div>}
      {mode === 'online' ? <>
        {!invited && <section className="ld-quick"><button type="button" className="gm-btn" disabled={busy} onClick={() => go(findMatch, true)}>{busy ? 'One moment…' : 'Play now'}</button><p>{now > 0 ? <><i aria-hidden="true" />{now === 1 ? '1 person is playing right now.' : `${now} people are playing right now.`}</> : 'We’ll find someone who’s online. If nobody turns up in 20 seconds, Chirpy plays.'}</p></section>}
        {back && !invited && <button type="button" className="gm-btn gm-btn--line" onClick={onBack}>Back to your last table</button>}
        {!invited && <h2 className="ld-or">Or play a friend</h2>}
        <div className="gm-names ld-name"><input value={name} maxLength={14} placeholder="Your name" aria-label="Your name" autoComplete="nickname" onChange={(e) => setName(e.target.value)} /></div>
        {invited ? <button type="button" className="gm-btn" disabled={busy} onClick={join}>{busy ? 'Joining…' : 'Join the game'}</button> : <><button type="button" className="gm-btn gm-btn--line" disabled={busy} onClick={() => go(() => openRoom(name.trim()))}>{busy ? 'One moment…' : 'Make a table'}</button>
          <form className="ld-join" onSubmit={(e) => { e.preventDefault(); if (code.length === 5) join(); }}><input value={code} onChange={(e) => setCode(cleanCode(e.target.value))} placeholder="Table code" aria-label="Table code" autoCapitalize="characters" autoComplete="off" spellCheck="false" /><button type="submit" className="gm-btn gm-btn--line" disabled={code.length !== 5 || busy}>Join</button></form></>}
        {bad && <p className="ld-why" role="alert">{bad}</p>}
      </> : mode === 'look' ? <Look stars={stars} /> : mode === 'tricks' ? <Levels stars={stars} onPick={onTrick} /> : <>
        {mode === 'bird' && <Pick value={level} set={setLevel} label="Chirpy" options={[['easy', 'Easy'], ['smart', 'Good'], ['pro', 'Pro'], ['master', 'Master']]} />}
        {mode === 'phone' && <div className="gm-names">{names.map((v, i) => <input key={i} value={v} maxLength={14} placeholder={`Player ${i + 1}`} aria-label={`Name of player ${i + 1}`} onChange={(e) => setNames(names.map((x, k) => (k === i ? e.target.value : x)))} />)}</div>}
        {mode === 'solo' ? <p>The whole table to yourself. Pot the balls in any order.</p> : <><Pick value={rules} set={setRules} label="Game" options={[['eight', '8-ball'], ['nine', '9-ball']]} /><Pick value={frames} set={setFrames} label="Match" options={[[1, 'One game'], [3, 'Best of 3'], [5, 'Best of 5']]} /></>}
        <button type="button" className="gm-btn" onClick={start}>Start playing</button>{saved && <button type="button" className="ld-back" onClick={onResume}>Your page closed mid-game. Go back to it</button>}</>}
      <details><summary>How to play</summary><ul><li>Drag on the table to turn the cue, or tap where you want to aim. Pull the power bar down and let go to shoot. The white ball at the bottom sets the spin.</li><li><b>8-ball:</b> the first ball you pot after the break decides your set, solids (1 to 7) or stripes (9 to 15). Pot all of yours, then the 8. The 8 before that loses the game.</li><li><b>9-ball:</b> always hit the lowest number first. Any ball may drop, and whoever pots the 9 wins.</li><li>A foul is potting the cue ball, hitting the wrong ball first or nothing at all, or nothing reaching a cushion. The other player then puts the cue ball anywhere.</li>{mode === 'online' && <li>Online is 8-ball, with 45 seconds a turn. Missing two turns running loses the game.</li>}</ul></details>
      <p className="gm-fine">Just for fun: nothing to pay, no prizes and no SORA Points.</p>
    </div>
  );
}

const Confetti = () => <div className="ld-confetti" aria-hidden="true">{Array.from({ length: 46 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, background: ['#E2466B', '#F3C04B', '#12A36F', '#2A62C9', '#FFF4D0'][i % 5], animationDelay: `${(i % 12) * 0.13}s`, animationDuration: `${2.2 + (i % 5) * 0.35}s` }} />)}</div>;
const Over = ({ title, text, mood, party, children }) => <div className="gm-over">{party && <Confetti />}<div className="gm-card"><img className="ld-cheer" src={face(mood)} alt="" width="150" height="150" /><h2>{title}</h2><p>{text}</p>{children}</div></div>;

// ---------- Chirpy, one phone passed round, or practice ----------
const Tally = ({ names, t }) => <table className="pl-tally"><thead><tr><th scope="col"><span className="pl-sr">Player</span></th><th scope="col">Shots</th><th scope="col">Potted</th><th scope="col">Best run</th></tr></thead><tbody>{t.map((x, k) => <tr key={k}><th scope="row">{names[k]}</th><td>{x.s}</td><td>{x.s ? Math.round((x.hit / x.s) * 100) : 0}%</td><td>{x.best}</td></tr>)}</tbody></table>;
const blank = () => [0, 1].map(() => ({ s: 0, hit: 0, run: 0, best: 0 }));
function Local({ start, onLeave }) {
  const { mode, level, frames = 1 } = start; const table = useRef(null); const [g, setG] = useState(start.g); const gr = useRef(start.g); const [busy, setBusy] = useState(false); const [note, setNote] = useState(null); const [say, setSay] = useState(''); const [mood, setMood] = useState('wave'); const alive = useRef(true); const quiet = useRef(0); const [ended, setEnded] = useState(false); const [score, setScore] = useState(start.score || [0, 0]); const tally = useRef(blank()); const lastShot = useRef(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const names = g.players.map((p) => p.name); const you = mode === 'phone' ? null : 0; const bot = mode === 'bird' && g.turn === 1; const need = Math.ceil(frames / 2); const champion = score[0] >= need ? 0 : score[1] >= need ? 1 : null;
  const talk = (id) => { if (mode !== 'bird' || !LINES[id]) return; setMood(FACE[id] || 'happy'); setSay(pick(LINES[id])); window.clearTimeout(quiet.current); quiet.current = window.setTimeout(() => { if (alive.current) setSay(''); }, 4200); };
  const tell = (n) => { if (!n) { setNote(null); return; } const k = Date.now(); setNote({ ...n, k }); window.setTimeout(() => { if (alive.current) setNote((x) => (x?.k === k ? null : x)); }, n.bad ? 4200 : 2600); };
  const put = (x) => { gr.current = x; setG(x); }; const keep = (x, sc) => save(KEY, x ? { mode, level, frames, score: sc, g: x } : null);
  const begin = (x) => { put(x); setEnded(false); setBusy(false); setNote(null); tally.current = blank(); talk('start'); ring('greet'); sfx('start'); tell(x.solo || x.broke ? null : { text: mode === 'bird' ? (x.turn ? 'Chirpy breaks' : 'You break. Pull the bar down and let go.') : `${x.players[x.turn].name} breaks` }); };
  useEffect(() => { begin(start.g); return () => save(KEY, null); }, []); // leaving a game ends it // eslint-disable-line react-hooks/exhaustive-deps
  const shoot = useCallback(async (shot) => {
    const was = gr.current; lastShot.current = { g: was, shot }; setBusy(true); setNote(null); const sim = await table.current.play(shot); if (!alive.current) return; const r = judge(placed(was, shot.c), sim); put(r.g); const mine = was.turn === 0; talk(mode === 'bird' ? (mine ? `${r.say}You` : r.say) : null);
    const t = tally.current[was.turn]; const down = r.g.last.foul ? 0 : r.g.last.potted.filter(Boolean).length; t.s += 1; if (down && (r.g.solo || r.g.over || r.g.turn === was.turn)) { t.hit += 1; t.run += down; t.best = Math.max(t.best, t.run); } else t.run = 0;
    const n = noteFor(was, r.g, r.g.players.map((p) => p.name), mode === 'phone' ? null : 0); tell(n || (t.run >= 3 && down && !r.g.over ? { text: `${t.run} in a row!` } : null)); if (r.g.last.foul && mine && mode !== 'phone') buzz(60); hear(was, r.g, t.run);
    if (r.g.over) { const won = mode !== 'bird' || r.g.won === 0; sfx(won ? 'win' : 'lose'); if (mode === 'bird') countGame(won); const sc = [...scoreR.current]; if (!r.g.solo) sc[r.g.won] += 1; scoreR.current = sc; setScore(sc); const more = !r.g.solo && Math.max(...sc) < need; keep(more ? nextRack(r.g) : null, sc); await wait(700); if (alive.current) setEnded(true); } else keep(r.g, scoreR.current); setBusy(false);
  }, [mode, level]); // eslint-disable-line react-hooks/exhaustive-deps
  const scoreR = useRef(score); const nextRack = (x) => newGame({ players: x.players, solo: x.solo, rules: x.rules, turn: x.solo ? 0 : 1 - x.won });
  useEffect(() => { table.current?.show(g, !busy && !g.over && !bot ? 'aim' : 'watch'); }, [g, busy, bot]);
  useEffect(() => { // Chirpy's turn
    if (!bot || g.over || busy) return undefined; let on = true;
    (async () => { await wait(650); const s = on && (await think(gr.current, level, () => !on)); if (!s || !on || !alive.current) return; const shot = tidy(s); await table.current.mime(shot, 1300); if (!on || !alive.current) return; shoot(shot); })(); return () => { on = false; };
  }, [bot, g.n, g.over, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  const can = !busy && !g.over && !bot;
  useEffect(() => { if (can && g.n > 0 && mode === 'bird') sfx('chalk'); }, [can]); // eslint-disable-line react-hooks/exhaustive-deps
  const again = () => { if (champion != null || g.solo) { scoreR.current = [0, 0]; setScore([0, 0]); } begin(nextRack(gr.current)); };
  const replay = async () => { const l = lastShot.current; if (!l) return; setEnded(false); setBusy(true); table.current.show(l.g, 'watch'); setNote({ k: 'slow', text: 'Slow motion' }); await wait(500); setNote(null); await table.current.play(l.shot, 0.4); if (!alive.current) return; table.current.show(gr.current, 'watch'); await wait(300); if (alive.current) { setBusy(false); setEnded(true); } };
  const who = g.won === you ? 'You' : names[g.won]; const wins = g.won === you ? 'win' : 'wins';
  return (
    <><PoolTable ref={table} can={can} hand={g.hand} onShot={shoot} note={note}>
      <div className={`pl-top${g.solo ? ' pl-top--solo' : ''}`}><Plate g={g} k={0} name={names[0]} on={g.turn === 0 && !g.over} score={frames > 1 ? score[0] : null} />{!g.solo && <Plate g={g} k={1} name={names[1]} face={mode === 'bird' ? (mood === 'wave' ? BIRD : face(mood)) : null} on={g.turn === 1 && !g.over} bubble={say} score={frames > 1 ? score[1] : null} right />}</div>
    </PoolTable>
    {ended && <Over title={g.solo ? 'Table cleared!' : frames > 1 && champion != null ? `${who} ${wins} the match!` : `${who} ${wins}!`} text={g.solo ? `It took you ${g.n} shots.` : `${why(g, names, you)}${frames > 1 ? ` ${names[0]} ${score[0]}, ${names[1]} ${score[1]}.` : ''}`} mood={g.solo || g.won === 0 || mode === 'phone' ? 'love' : 'dance'} party={mode !== 'bird' || g.won === 0}><Tally names={names} t={g.solo ? tally.current.slice(0, 1) : tally.current} /><button type="button" className="gm-btn" onClick={again}>{frames > 1 && champion == null ? 'Next game' : 'Play again'}</button><button type="button" className="gm-btn gm-btn--line" onClick={replay}>Watch that last shot</button><button type="button" className="gm-btn gm-btn--line" onClick={onLeave}>Change the game</button></Over>}</>
  );
}

// ---------- thirty trick shots ----------
const WENT = { cue: 'The cue ball went in. Try again.', guard: 'That one was a guard. Try again.', short: 'Not quite. Try again.' };
function Tricks({ level, onLevel, onLeave }) {
  const t = TRICKS[level - 1]; const table = useRef(null); const [g, setG] = useState(() => trickGame(t)); const gr = useRef(g); const [busy, setBusy] = useState(false); const [used, setUsed] = useState(0); const [tries, setTries] = useState(1); const [shown, setShown] = useState(false); const [won, setWon] = useState(0); const [note, setNote] = useState({ k: 'hint', text: t.hint }); const alive = useRef(true);
  useEffect(() => { alive.current = true; const x = window.setTimeout(() => setNote((n) => (n?.k === 'hint' ? null : n)), 4200); return () => { alive.current = false; window.clearTimeout(x); }; }, []);
  const put = (x) => { gr.current = x; setG(x); }; const reset = () => { put(trickGame(t)); setUsed(0); };
  useEffect(() => { table.current?.show(g, !busy && !won ? 'aim' : 'watch'); }, [g, busy, won]);
  const shoot = useCallback(async (shot) => {
    setBusy(true); setNote(null); const n = used + 1; const sim = await table.current.play(shot); if (!alive.current) return; const r = judgeTrick(t, gr.current, sim, n); put(r.g); setUsed(n);
    if (r.end === 'done') { const s = starsFor(tries, shown); addStars(level, s); sfx('star', s); if (s === 3) sfx('good'); buzz(40); await wait(500); if (alive.current) setWon(s); } else if (r.end !== 'on') { sfx(r.end === 'cue' ? 'oops' : r.end === 'guard' ? 'foul' : 'dud'); setNote({ k: `n${tries}`, bad: true, text: WENT[r.end] }); await wait(1300); if (!alive.current) return; setNote(null); setTries(tries + 1); reset(); } if (alive.current) setBusy(false);
  }, [t, used, tries, shown, level]); // eslint-disable-line react-hooks/exhaustive-deps
  const demo = async () => { setBusy(true); setShown(true); reset(); await wait(300); for (const s of t.answer) { if (!alive.current) return; const shot = tidy(s); table.current.show(gr.current, 'watch'); await table.current.mime(shot, 1500); await wait(350); if (!alive.current) return; const sim = await table.current.play(shot, 0.8); if (!alive.current) return; put(judgeTrick(t, gr.current, sim, 0).g); await wait(400); } await wait(700); if (!alive.current) return; reset(); setBusy(false); setNote({ k: 'you', text: 'Your turn now' }); window.setTimeout(() => { if (alive.current) setNote((n) => (n?.k === 'you' ? null : n)); }, 2200); };
  const left = t.goal.filter((i) => g.balls[i][2]);
  return (
    <><PoolTable ref={table} can={!busy && !won} hand={false} onShot={shoot} note={note} tools={(tries > 2 || shown) && <button type="button" className="pl-say pl-say--wide" disabled={busy} onClick={demo}>Show me</button>}>
      <div className="pl-top pl-top--trick"><div className="pl-plate"><span className="pl-face">{level}</span><span className="pl-plate__t"><b>{t.name}</b><span className="pl-balls">{left.length ? left.map((i) => <MiniBall key={i} i={i} />) : <small>All potted</small>}</span></span><span className="pl-left"><b>{Math.max(0, t.shots - used)}</b><small>{t.shots - used === 1 ? 'shot left' : 'shots left'}</small></span></div></div>
    </PoolTable>
    {won > 0 && <Over title={won === 3 ? 'First time!' : 'Got it!'} text={level < TRICKS.length ? `Level ${level} done.` : 'That was the last one. The table is yours.'} mood={won === 3 ? 'love' : 'happy'} party={won === 3}><Stars n={won} />{level < TRICKS.length && <button type="button" className="gm-btn" onClick={() => onLevel(level + 1)}>Next level</button>}{won < 3 && <button type="button" className="gm-btn gm-btn--line" onClick={() => { setWon(0); setTries(1); setShown(false); reset(); }}>Try for three stars</button>}<button type="button" className="gm-btn gm-btn--line" onClick={onLeave}>All levels</button></Over>}</>
  );
}

// ---------- someone on another phone ----------
function Online({ session, first, asking, onStay, onGone, onNext, onBird }) {
  const table = useRef(null); const [room, setRoom] = useState(first); const [g, setG] = useState(null); const gr = useRef(null); const [busy, setBusy] = useState(false); const [note, setNote] = useState(null); const [clock, setClock] = useState(null); const [says, setSays] = useState({}); const [chat, setChat] = useState(false); const [done, setDone] = useState(null); const [msg, setMsg] = useState(''); const [secs, setSecs] = useState(20);
  const alive = useRef(true); const latest = useRef(first); const working = useRef(false); const count = useRef(0); const seed = useRef(null); const heard = useRef(null); const counted = useRef(null); const me = room.k;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const names = [0, 1].map((k) => room.seats.find((s) => s.k === k)?.name || 'Player'); const tell = (n) => { if (!n) { setNote(null); return; } const k = Date.now(); setNote({ ...n, k }); window.setTimeout(() => { if (alive.current) setNote((x) => (x?.k === k ? null : x)); }, n.bad ? 4600 : 2800); };
  const put = (x) => { gr.current = x; setG(x); }; const actR = useRef(null);
  /** Plays whatever the room has that this table hasn't seen yet. */
  const work = async () => {
    if (working.current) return; working.current = true; setBusy(true);
    while (alive.current) {
      const r = latest.current; if (r.phase === 'lobby') break; if (!table.current) { await wait(40); continue; } const ns = [0, 1].map((k) => r.seats.find((s) => s.k === k)?.name || 'Player');
      if (seed.current !== r.seed || count.current > r.shots.length) { // a new rack, or coming back to one: straight to where it stands
        let x = newGame({ players: ns.map((name) => ({ name })), seed: r.seed, turn: r.first }); const old = r.shots.slice(0, -1); for (const s of old) x = s.t === 'miss' ? missed(x) : playShot(x, s).g; const fresh = seed.current !== null && !r.shots.length; seed.current = r.seed; count.current = old.length; put(x); setDone(null); setNote(null); table.current?.show(x, 'watch'); if (!r.shots.length) { ring('greet'); sfx('start'); tell({ text: r.first === r.k ? 'You break. Pull the bar down and let go.' : `${ns[r.first]} breaks` }); if (fresh) setSays({}); } continue;
      }
      if (count.current < r.shots.length) {
        const s = r.shots[count.current]; const was = gr.current; count.current += 1;
        if (s.t === 'miss') { const x = missed(was); put(x); tell(noteFor(was, x, ns, r.k)); } else { table.current.show(was, 'watch'); if (was.turn !== r.k) await table.current.mime(tidy(s), 700); if (!alive.current) return; const sim = await table.current.play(tidy(s)); if (!alive.current) return; const j = judge(placed(was, tidy(s).c), sim); put(j.g); table.current.show(j.g, 'watch'); tell(noteFor(was, j.g, ns, r.k)); hear(was, j.g); if (j.g.last.foul && was.turn === r.k) buzz(60); }
        continue;
      }
      const x = gr.current; if (r.why !== 'void' && r.shots.length && r.why !== 'left' && r.why !== 'away' && (x.turn !== r.turn && !x.over || x.over !== (r.phase === 'over') || (x.over && x.won !== r.winner))) { actR.current?.('void'); } // the two phones don't agree
      if (r.phase === 'over') { if (counted.current !== r.seed && r.winner != null) { counted.current = r.seed; countGame(r.winner === r.k); sfx(r.winner === r.k ? 'win' : 'lose'); } await wait(500); if (alive.current && latest.current.phase === 'over') setDone({ winner: r.winner, why: r.why }); }
      setClock(r.phase === 'play' ? { k: r.v, left: Math.max(0, Math.min(45, r.left - (Date.now() - r.at) / 1000)) } : null); if (latest.current === r) break;
    }
    working.current = false; if (alive.current) setBusy(false);
  };
  const onView = useCallback((r) => {
    if (!r.ok) { forgetRoom(); onGone(WHY.none); return; } r.at = Date.now(); latest.current = r; setRoom(r); setMsg('');
    if (heard.current === null) heard.current = r.n; for (const s of r.says || []) if (s.n > heard.current) { heard.current = s.n; setSays((o) => ({ ...o, [s.k]: { n: s.n, text: SAYS[s.x] } })); if (s.k !== r.k) ring('tick'); window.setTimeout(() => { if (alive.current) setSays((o) => (o[s.k]?.n === s.n ? { ...o, [s.k]: null } : o)); }, 3400); } work();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const { act, lost } = useRoom(session, first, onView); actR.current = act;
  const mine = Boolean(g && room.phase === 'play' && room.turn === me && g.turn === me && !g.over && !done); const can = mine && !busy && count.current === room.shots.length;
  useEffect(() => { if (g) table.current?.show(g, can ? 'aim' : 'watch'); }, [g, can]); useEffect(() => { if (can) { buzz(30); sfx('turn'); } }, [can]); useHurry(clock, can);
  const shoot = async (shot) => { // sent at once; both tables then play it
    const was = gr.current; const n = count.current; const r = playShot(was, shot); const x = { n, ...shot, next: r.g.turn, over: r.g.over, win: r.g.won ?? 0, ms: Math.round((r.sim.t / 1.15) * 1000) + 600 }; setBusy(true); setClock(null);
    for (let i = 0; i < 6; i += 1) { const a = await act('shot', x); if (!alive.current) return; if (a.ok) { if (a.shots && a.shots.length <= n) { setBusy(false); setMsg('That shot came too late.'); } return; } setMsg('Sending your shot again…'); await wait(1200); } setBusy(false); setMsg(WHY.server);
  };
  const looking = room.phase === 'lobby' && room.quick; useEffect(() => { if (!looking) return undefined; const t0 = Date.now(); const t = window.setInterval(() => { const s = Math.max(0, 20 - Math.floor((Date.now() - t0) / 1000)); setSecs(s); if (!s && latest.current.phase === 'lobby') { window.clearInterval(t); askRoom(session, 'leave'); forgetRoom(); onBird(); } }, 500); return () => window.clearInterval(t); }, [looking]); // eslint-disable-line react-hooks/exhaustive-deps
  const leave = async () => { await askRoom(session, 'leave'); forgetRoom(); onGone(''); }; const other = room.seats.find((s) => s.k !== me);
  const ask = asking && <div className="gm-over"><div className="gm-card"><h2>Leave this table?</h2><p>{room.phase === 'play' ? 'The other player wins if you leave now.' : 'You can always make a new one.'}</p><button type="button" className="gm-btn" onClick={onStay}>Stay</button><button type="button" className="gm-btn gm-btn--line" onClick={leave}>Leave the table</button></div></div>;
  if (looking) return <><div className="gm-card gm-setup ld-find"><img src="/public/img/mascot/chirpy-shop.webp" alt="" width="150" height="150" /><h1>Looking for a player…</h1><p role="status">Nobody else yet. If nobody turns up in {secs} seconds, Chirpy plays.</p>{lost && <p className="ld-why" role="status">Reconnecting…</p>}<button type="button" className="gm-btn gm-btn--line" onClick={leave}>Cancel</button><p className="gm-fine">Everyone gets a bird’s name here, so nobody sees yours.</p></div>{ask}</>;
  if (room.phase === 'lobby') {
    const link = roomLink(room.code); const words = `Pool khelte hain! Table ${room.code} pe aa jao: ${link}`; const share = async () => { try { if (navigator.share) { await navigator.share({ title: 'Chirpy Pool', text: `Pool khelte hain! Table ${room.code}`, url: link }); return; } } catch (e) { if (e?.name === 'AbortError') return; } try { await navigator.clipboard.writeText(link); setMsg('Link copied'); } catch { setMsg(link); } };
    return <><div className="gm-card gm-setup ld-setup"><p className="ld-code"><span>Table code</span><b>{room.code}</b></p><div className="ld-invite"><a className="gm-btn" href={`https://wa.me/?text=${encodeURIComponent(words)}`} target="_blank" rel="noopener noreferrer">Invite on WhatsApp</a><button type="button" className="gm-btn gm-btn--line" onClick={share}>Share link</button></div><p className="ld-wait" style={{ marginTop: 16 }}>The game starts when your friend joins.</p>{(msg || lost) && <p className="ld-why" role="status">{lost ? 'Reconnecting…' : msg}</p>}<button type="button" className="gm-btn gm-btn--line" onClick={leave}>Close this table</button></div>{ask}</>;
  }
  const text = done && (done.why === 'void' ? 'The two phones didn’t agree on a shot, so this one doesn’t count.' : done.why === 'left' ? `${names[1 - done.winner]} left the table.` : done.why === 'away' ? `${done.winner === me ? names[1 - me] : 'You'} missed two turns.` : g ? why(g, names, me) : '');
  return (
    <><PoolTable ref={table} can={can} hand={Boolean(g?.hand)} onShot={shoot} note={lost ? { k: 'lost', bad: true, text: 'Reconnecting…' } : msg ? { k: msg, text: msg } : note} tools={<button type="button" className="pl-say" aria-expanded={chat} onClick={() => setChat(!chat)}>Say</button>}>
      <div className="pl-top">{[me, 1 - me].map((k, i) => <Plate key={k} g={g} k={k} name={k === me ? `${names[k]} (you)` : names[k]} on={room.phase === 'play' && g?.turn === k && !busy} clock={clock} bubble={says[k]?.text} away={k !== me && other && !other.here} right={i === 1} />)}</div>
      {chat && <div className="ld-chat pl-chat">{SAYS.map((t, i) => <button key={t} type="button" onClick={() => { setChat(false); act('say', { x: i }); }}>{t}</button>)}</div>}
    </PoolTable>
    {done && !asking && <Over title={done.winner == null ? 'Called off' : done.winner === me ? 'You win!' : `${names[done.winner]} wins!`} text={text} mood={done.winner === me ? 'love' : 'happy'} party={done.winner === me}>{room.quick ? <button type="button" className="gm-btn" onClick={onNext}>Find another player</button> : other?.here && done.why !== 'left' && <button type="button" className="gm-btn" onClick={() => act('again')}>Play again</button>}<button type="button" className="gm-btn gm-btn--line" onClick={leave}>Leave the table</button></Over>}{ask}</>
  );
}

export default function PoolGame() {
  usePageMeta({ title: 'Chirpy Pool: 8-ball and 9-ball', description: 'Play 8-ball and 9-ball pool free in your browser: against Chirpy the bird, someone online, a friend on one phone, or through 30 trick shots. No sign-up, nothing to pay.', path: '/games/pool' });
  const [q, setQ] = useSearchParams(); const [invite, setInvite] = useState(() => cleanCode(q.get('room'))); const [game, setGame] = useState(null); const [live, setLive] = useState(null); const [back, setBack] = useState(savedRoom); const [asking, setAsking] = useState(false); const [msg, setMsg] = useState(''); const [saved, setSaved] = useState(readGame); const [trick, setTrick] = useState(0); const [first, setFirst] = useState('');
  useEffect(() => { if (q.get('room')) setQ({}, { replace: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const enter = (r) => { setMsg(''); setAsking(false); setLive({ session: { code: r.code, token: r.token }, first: r }); }; const leave = () => { save(KEY, null); setGame(null); setFirst(''); setSaved(null); setMsg(''); };
  useEffect(() => { if (!msg) return undefined; const t = window.setTimeout(() => setMsg(''), 5000); return () => window.clearTimeout(t); }, [msg]);
  const bird = (text) => { setMsg(text); setLive(null); setBack(null); const level = load(LEVEL) || 'smart'; setGame({ key: Date.now(), start: { mode: 'bird', level, g: newGame({ players: [{ name: 'You' }, { name: 'Chirpy', bot: true }] }) } }); };
  return (
    <GameFrame title="Chirpy Pool" plain onRestart={live ? () => setAsking(true) : game ? leave : trick ? () => { setTrick(0); setFirst('tricks'); } : undefined}>
      {live ? <Online key={live.session.token} session={live.session} first={live.first} asking={asking} onStay={() => setAsking(false)} onBird={() => bird('Nobody was around, so this one is against Chirpy.')} onNext={async () => { const old = live.session; const r = await findMatch(); askRoom(old, 'leave'); if (r.ok) enter(r); else setMsg(WHY[r.reason] || WHY.server); }} onGone={(t) => { setLive(null); setAsking(false); setBack(null); setInvite(''); setMsg(t); }} />
        : game ? <Local key={game.key} start={game.start} onLeave={leave} />
          : trick ? <Tricks key={trick} level={trick} onLevel={setTrick} onLeave={() => { setTrick(0); setFirst('tricks'); }} />
          : <Setup key={invite} first={first} onTrick={setTrick} saved={saved} room={invite} back={back} onResume={() => setGame({ key: Date.now(), start: saved })} onStart={(s) => { save(KEY, null); setGame({ key: Date.now(), start: s }); }} onRoom={enter} onBack={async () => { const r = await askRoom(back, 'see'); if (r.ok) enter({ ...r, token: back.token }); else { if (r.reason === 'none') { forgetRoom(); setBack(null); } setMsg(WHY[r.reason] || WHY.server); } }} />}
      {msg && <p className="ld-toast" role="alert">{msg}</p>}
    </GameFrame>
  );
}
