import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import GameFrame from '../games/GameFrame.jsx';
import { COLOURS, DONE, choose, movesFor, newGame, readGame, rollDice } from '../games/ludo.js';
import { sfx } from '../games/gameSound.js';
import { Dice, LudoTable, buzz, canPick, ring, suggest, useHurry, useStage } from '../games/LudoTable.jsx';
import { WHY, askRoom, cleanCode, findMatch, forgetRoom, joinRoom, playersNow, openRoom, roomLink, savedName, savedRoom, useRoom } from '../games/ludoRoom.js';
import { usePageMeta } from '../lib/pageMeta.js';

// ============================================================
// Chirpy Ludo (/games/ludo): against Chirpy and his friends, online with whoever is looking ("Play now") or with friends by a room code (0083), or passed
// round on one phone. The rules are in src/games/ludo.js. For fun only: nothing to pay, nothing to win, no SORA Points.
// Coming back always starts afresh (owner, 2026-12-25): leaving a game ends it. Only a page that closed by itself mid-game offers it once, below the start button.
// ============================================================
const KEY = 'sora:ludo'; const STATS = 'sora:ludo-stats'; const FAST = 'sora:ludo-fast'; const BOTS = ['Chirpy', 'Mithu', 'Pinky'];
const pick = (l) => l[Math.floor(Math.random() * l.length)]; const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }; const save = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const LINES = {
  start: ['Chalo, shuru karte hain. Rona mat.', 'Main aaj fair khelunga. Pakka. Almost.'],
  six: ['Chhakka! Ab dekho mera swag.', 'Six! Main keh raha tha na.'], sixYou: ['Six?! Dice ko chai pilayi kya?', 'Chhakka! Kismat waale ho.'],
  took: ['Sorry not sorry. Wapas ghar jao!', 'Tata, bye bye, phir milenge!'], tookYou: ['Arre! Main toh bas ghoom raha tha!', 'Itni bhi kya dushmani, yaar?'],
  home: ['Ghar pahunch gaya. Chai lao!', 'Ek aur ghar mein!'], homeYou: ['Wah, ghar pahunch gaye!', 'Badhiya! Bas thode aur.'],
  three: ['Teen chhakke! Zyada lucky hona bhi galat hai.'], none: ['Kuch nahi chalega. Next!', 'Dice so raha hai kya?'],
  win: ['Main jeet gaya! Party mere ghar pe.', 'Haar jeet chalti hai. Meri jeet zyada chalti hai.'], winYou: ['Aap jeet gaye! Main toh practice kar raha tha.', 'Champion! Ab mujhe bhi sikhao.'],
};
// Chirpy as the commentator when people play each other.
const CALL = { start: () => 'Dosti baad mein, pehle Ludo.', six: (n) => `${n} ka chhakka! Dice bhi fan nikla.`, took: (n) => `${n} ne ghar bhej diya! Ab dosti ka kya hoga?`, home: (n) => `${n} ka ek piece ghar pahunch gaya.`, three: (n) => `${n}, teen chhakke? Itna bhi mat udo.`, none: (n) => `${n} ki dice so rahi hai.`, win: (n) => `${n} jeet gaya! Baaki log chai banao.`, left: (n) => `${n} chala gaya. Uski jagah main khelunga.` };
const FACE = { start: 'wave', win: 'dance', winYou: 'love', took: 'dance', tookYou: 'sad', six: 'wink', sixYou: 'lost', home: 'happy', homeYou: 'happy', three: 'lost', none: 'lost', left: 'sad' };
const AVATAR = { Chirpy: '/public/img/mascot/chirpy-happy.webp', Mithu: '/public/img/mascot/looks/turban.webp', Pinky: '/public/img/mascot/looks/tiara.webp' };
const SAYS = ['Wah!', 'Kismat!', 'Rona mat', 'Chai lao', 'Jaldi khelo', 'Badla lunga', 'Oops!', 'Phir se?'];
const facesOf = (g) => Object.fromEntries((g?.players || []).map((q, k) => [k, q.bot ? AVATAR[q.name] || AVATAR.Chirpy : null]));

/** What a roll or a move is called: 'six', 'three', 'none', 'took', 'win', 'home' or null. */
const rollWord = (r, d) => r.say || (d === 6 ? 'six' : null); const moveWord = (r) => (r.took.length ? 'took' : r.won ? 'win' : r.to === DONE ? 'home' : null);
function countGame(won) { const s = load(STATS) || {}; const run = won ? (s.run | 0) + 1 : 0; save(STATS, { n: (s.n | 0) + 1, w: (s.w | 0) + (won ? 1 : 0), run, best: Math.max(s.best | 0, run) }); }

const Pick = ({ value, set, options, label }) => <div className="gm-pick" role="radiogroup" aria-label={label}><span>{label}</span><div>{options.map(([v, t]) => <button key={String(v)} type="button" role="radio" aria-checked={value === v} className={value === v ? 'is-on' : ''} onClick={() => set(v)}>{t}</button>)}</div></div>;
const Tick = ({ on, set, children }) => <label className="ld-tick"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /><span>{children}</span></label>;

function Setup({ saved, room, back, onResume, onStart, onRoom, onBack }) {
  const [mode, setMode] = useState(room ? 'online' : 'bots'); const [n, setN] = useState(2); const [pieces, setPieces] = useState(2); const [names, setNames] = useState(['', '', '', '']); const [level, setLevel] = useState('smart'); const [colour, setColour] = useState(3); const [out, setOut] = useState(false); const [easy, setEasy] = useState(false); const [fast, setFast] = useState(() => load(FAST) === true);
  const [name, setName] = useState(savedName); const [code, setCode] = useState(room); const [busy, setBusy] = useState(false); const [why, setWhy] = useState(''); const [want, setWant] = useState(2); const [now, setNow] = useState(null);
  useEffect(() => { if (mode !== 'online') return undefined; let on = true; const look = () => playersNow().then((x) => { if (on) setNow(x); }); look(); const t = window.setInterval(look, 15000); return () => { on = false; window.clearInterval(t); }; }, [mode]); const st = useMemo(() => load(STATS), []); const opt = { out, easy };
  const online = async (f, free) => { if (busy) return; if (!free && !name.trim()) { setWhy('Add your name first, so your friends know who is winning.'); return; } setBusy(true); setWhy(''); const r = await f(); setBusy(false); if (r.ok) onRoom(r, fast); else setWhy(WHY[r.reason] || WHY.server); };
  const quick = () => online(() => findMatch(want, 2), true); const make = () => online(() => openRoom(name.trim(), pieces, opt)); const join = () => online(() => joinRoom(code, name.trim())); const invited = mode === 'online' && room;
  const start = () => onStart({ pieces, opt, players: Array.from({ length: n }, (_, i) => (mode === 'bots' ? { name: i ? BOTS[i - 1] : 'You', bot: i > 0 } : { name: names[i].trim() || `Player ${i + 1}`, bot: false })) }, { level, shift: mode === 'bots' ? (colour + 1) % 4 : 0, fast });
  const more = <details className="ld-more"><summary>More options</summary>{mode === 'bots' && <><Pick value={level} set={setLevel} label="Chirpy" options={[['easy', 'Goes easy'], ['smart', 'Plays smart']]} /><div className="gm-pick" role="radiogroup" aria-label="Your colour"><span>Colour</span><div className="ld-cols">{COLOURS.map((c, i) => <button key={c.id} type="button" role="radio" aria-checked={colour === i} aria-label={c.name} className={colour === i ? 'is-on' : ''} onClick={() => setColour(i)}><i style={{ background: c.hex }} /></button>)}</div></div></>}
    <Tick on={out} set={setOut}>Start with one piece already out</Tick><Tick on={easy} set={setEasy}>A one brings a piece out too</Tick><Tick on={fast} set={(v) => { setFast(v); save(FAST, v); }}>Faster dice and moves on this phone</Tick></details>;
  return (
    <div className="gm-card gm-setup ld-setup">
      <img src="/public/img/games/ludo-top.webp" alt="" width="960" height="440" />
      <h1>Chirpy Ludo</h1>
      {st?.n > 0 && !invited && <p className="ld-stats"><b>{st.n}</b> played <b>{st.w}</b> won{st.best > 1 && <> <b>{st.best}</b> best streak</>}</p>}
      {invited ? <p>Your friend has saved you a seat in room <b>{room}</b>.</p> : <div className="ld-modes" role="tablist" aria-label="How to play">{[['bots', 'With Chirpy'], ['online', 'Online'], ['phone', 'One phone']].map(([v, t]) => <button key={v} type="button" role="tab" aria-selected={mode === v} onClick={() => { setMode(v); setWhy(''); }}>{t}</button>)}</div>}
      {mode === 'online' ? <>
        {!invited && <section className="ld-quick"><Pick value={want} set={setWant} label="Players" options={[[2, '2'], [4, '4']]} /><button type="button" className="gm-btn" disabled={busy} onClick={quick}>{busy ? 'One moment…' : 'Play now'}</button><p>{now > 0 ? <><i aria-hidden="true" />{now === 1 ? '1 person is playing right now.' : `${now} people are playing right now.`}</> : 'We’ll find someone who’s online. If nobody turns up in 20 seconds, Chirpy plays.'}</p></section>}
        {back && !invited && <button type="button" className="gm-btn gm-btn--line" onClick={onBack}>Back to your last room</button>}
        {!invited && <h2 className="ld-or">Or play with friends</h2>}
        <div className="gm-names ld-name"><input value={name} maxLength={14} placeholder="Your name" aria-label="Your name" autoComplete="nickname" onChange={(e) => setName(e.target.value)} /></div>
        {invited ? <button type="button" className="gm-btn" disabled={busy} onClick={join}>{busy ? 'Joining…' : 'Join the game'}</button> : <>
          <Pick value={pieces} set={setPieces} label="Pieces" options={[[2, 'Quick (2)'], [4, 'Full (4)']]} />{more}
          <button type="button" className="gm-btn gm-btn--line" disabled={busy} onClick={make}>{busy ? 'One moment…' : 'Make a room'}</button>
          <form className="ld-join" onSubmit={(e) => { e.preventDefault(); if (code.length === 5) join(); }}><input value={code} onChange={(e) => setCode(cleanCode(e.target.value))} placeholder="Room code" aria-label="Room code" autoCapitalize="characters" autoComplete="off" spellCheck="false" /><button type="submit" className="gm-btn gm-btn--line" disabled={code.length !== 5 || busy}>Join</button></form></>}
        {why && <p className="ld-why" role="alert">{why}</p>}
      </> : <>
        <Pick value={n} set={setN} label="Players" options={[[2, '2'], [3, '3'], [4, '4']]} /><Pick value={pieces} set={setPieces} label="Pieces" options={[[2, 'Quick (2)'], [4, 'Full (4)']]} />
        {mode === 'phone' && <div className="gm-names">{Array.from({ length: n }, (_, i) => <input key={i} value={names[i]} maxLength={14} placeholder={`Player ${i + 1}`} aria-label={`Name of player ${i + 1}`} onChange={(e) => setNames(names.map((x, k) => (k === i ? e.target.value : x)))} />)}</div>}
        {more}<button type="button" className="gm-btn" onClick={start}>Start playing</button>{saved && <button type="button" className="ld-back" onClick={() => onResume(fast)}>Your page closed mid-game. Go back to it</button>}</>}
      <details><summary>How to play</summary><ul><li>Roll a six to bring a piece out. A six gives you another roll; three sixes in a row lose the turn.</li><li>Land on someone else’s piece and it goes back to its base, and you roll again.</li><li>Nobody can be caught on a star.</li><li>Bring every piece to the middle, by exact count, to win.</li>{mode === 'online' && <li>Play now seats you with anyone who’s looking. You have 30 seconds a turn. If you step away, Chirpy plays for you until you’re back.</li>}</ul></details>
      <p className="gm-fine">Every roll is random and the same for everyone, Chirpy too. Just for fun: nothing to pay, no prizes and no SORA Points.</p>
    </div>
  );
}

function Foot({ stage, mood, say, label, ready, asking, onRoll, colour, hintable, onHint, children }) {
  return (
    <div className="ld-foot">
      <div className="ld-say"><img key={mood} src={`/public/img/mascot/chirpy-${mood}.webp`} alt="" width="84" height="84" />{say && <p aria-live="polite">{say}</p>}</div>
      <div className="ld-roll"><Dice value={stage.face} spin={stage.spin} rolling={stage.rolling} ready={ready} asking={asking} onRoll={onRoll} colour={colour} label={label} /><span role="status">{label}</span></div>
      {(hintable || children) && <div className="ld-tools">{children}{hintable && <button type="button" className="ld-tool" onClick={onHint}>Hint</button>}</div>}
    </div>
  );
}
function Result({ g, you, shift = 0, again, children }) {
  const list = g.players.map((q, k) => ({ ...q, k })).sort((a, b) => (a.place || 9) - (b.place || 9) || b.at.reduce((t, p) => t + p, 0) - a.at.reduce((t, p) => t + p, 0)); const first = list[0]; const won = you != null && first.k === you;
  return (
    <div className="gm-over">{(won || (you == null && !first.bot)) && <div className="ld-confetti" aria-hidden="true">{Array.from({ length: 46 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, background: ['#E2466B', '#F3C04B', '#12A36F', '#2A62C9', '#FFF4D0'][i % 5], animationDelay: `${(i % 12) * 0.13}s`, animationDuration: `${2.2 + (i % 5) * 0.35}s` }} />)}</div>}
      <div className="gm-card"><img className="ld-cheer" src={`/public/img/mascot/chirpy-${first.bot ? 'dance' : 'love'}.webp`} alt="" width="150" height="150" /><h2>{won ? 'You win!' : `${first.name} wins!`}</h2>
        <ol className="ld-rank">{list.map((q, i) => <li key={q.k}><b>{i + 1}</b><i style={{ background: COLOURS[(q.seat + shift) % 4].hex }} /><span>{q.name}{q.k === you && q.name !== 'You' ? ' (you)' : ''}</span><small>{q.caught ? `${q.caught} caught` : ''}</small></li>)}</ol>
        <button type="button" className="gm-btn" onClick={again}>Play again</button>{children}</div></div>
  );
}

// ---------- against the birds, or one phone passed round ----------
function Local({ start, extra, onLeave }) {
  const stage = useStage(extra.fast); const { g, busy } = stage; const [say, setSay] = useState(''); const [mood, setMood] = useState('wave'); const [hint, setHint] = useState(null); const { level, shift } = extra; const birds = start.players.some((q) => q.bot); const counted = useRef(false);
  const begin = (x) => { stage.stop(); stage.set(x); stage.setLast({}); counted.current = false; setHint(null); setMood('wave'); setSay(birds ? pick(LINES.start) : CALL.start()); ring('greet'); sfx('start'); };
  useEffect(() => { begin(start); return () => save(KEY, null); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const talk = (id, k) => { if (!id) return; const q = stage.now.current.players[k] || start.players[k]; if (!birds) { setMood(FACE[id]); setSay(CALL[id](q.name)); return; } const mine = !q.bot && LINES[`${id}You`] ? `${id}You` : id; setMood(FACE[mine]); setSay(pick(LINES[mine])); };
  const keep = (x) => save(KEY, x && !x.over ? { ...x, dice: null, level, shift } : null);
  const roll = async () => { const k = stage.now.current.turn; const d = rollDice(); const r = await stage.roll(d); if (!r) return; talk(rollWord(r, d), k); keep(r.g); };
  const go = async (i) => { const k = stage.now.current.turn; setHint(null); const r = await stage.move(i); if (!r) return; const w = moveWord(r); talk(w, k); if (w === 'took' && birds && r.took.some(([q]) => !r.g.players[q].bot)) buzz(60); keep(r.g); if (r.g.over && birds && !counted.current) { counted.current = true; countGame(r.g.players[0].place === 1); sfx(r.g.players[0].place === 1 ? 'win' : 'lose'); } else if (r.g.over && !birds) sfx('win'); };
  const me = g?.players[g.turn]; const you = Boolean(me && !me.bot);
  useEffect(() => { // the birds' turns, and a person's only possible move
    if (!g || g.over || busy) return undefined; const list = canPick(g); const pace = extra.fast ? 0.5 : 1; let t;
    if (me.bot && !g.dice) t = window.setTimeout(roll, 520 * pace); else if (g.dice && (me.bot || list.length === 1)) t = window.setTimeout(() => go(me.bot ? choose(g, level) : list[0]), (me.bot ? 420 : 300) * pace);
    return () => window.clearTimeout(t);
  }, [g, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!g) return null; const can = you && !busy ? canPick(g) : []; const ready = you && !g.dice && !busy && !g.over;
  const label = g.over ? 'Game over' : you ? (g.dice ? 'Choose a piece to move' : birds ? 'Roll the dice' : `${me.name}, roll the dice`) : `${me.name} is playing`;
  return (
    <><div className="ld"><LudoTable stage={stage} can={can.length > 1 ? can : []} onPick={go} shift={shift} faces={facesOf(g)} hint={hint} />
      <Foot stage={stage} mood={mood} say={say} label={label} ready={ready} onRoll={roll} colour={COLOURS[(me.seat + shift) % 4]} hintable={can.length > 1} onHint={() => setHint(suggest(g))} /></div>
    {g.over && <Result g={g} you={birds ? 0 : null} shift={shift} again={() => begin(newGame({ pieces: g.pieces, opt: g.opt, players: g.players.map(({ name, bot }) => ({ name, bot })) }))}><button type="button" className="gm-btn gm-btn--line" onClick={onLeave}>Change the game</button></Result>}</>
  );
}

// ---------- friends on their own phones ----------
const sig = (g) => (g ? JSON.stringify([g.turn, g.dice ?? null, g.over, g.players.map((q) => [q.at, q.place, q.bot])]) : '');
function Online({ session, first, fast, asking: leaving, onStay, onGone, onNext }) {
  const stage = useStage(fast); const { g, busy } = stage; const [room, setRoom] = useState(first); const [say, setSay] = useState(''); const [mood, setMood] = useState('wave'); const [says, setSays] = useState({}); const [hint, setHint] = useState(null); const [sent, setSent] = useState(false); const [clock, setClock] = useState(null); const [birds, setBirds] = useState(0); const [note, setNote] = useState(''); const [chat, setChat] = useState(false);
  const seen = useRef(null); const queue = useRef([]); const working = useRef(false); const counted = useRef(false); const alive = useRef(true); useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const talk = (id, k) => { if (!id) return; setMood(FACE[id]); setSay(CALL[id](stage.now.current?.players[k]?.name || 'Someone')); };
  const show = (x) => { stage.stop(); stage.set(x); };
  const work = async () => {
    if (working.current) return; working.current = true;
    while (queue.current.length && alive.current) {
      const e = queue.current.shift(); const now = stage.now.current;
      if (e.t === 'end') { if (sig(now) !== sig(e.g)) show(e.g); else stage.set(e.g); if (e.g.over && !counted.current) { counted.current = true; countGame(e.g.players[e.k].place === 1); sfx(e.g.players[e.k].place === 1 ? 'win' : 'lose'); } setClock(e.phase === 'play' ? { k: e.v, left: Math.max(0, e.left - (Date.now() - e.at) / 1000) } : null); setSent(false); }
      else if (e.t === 'say') { setSays((s) => ({ ...s, [e.k]: { n: e.n, text: SAYS[e.x] } })); window.setTimeout(() => { if (alive.current) setSays((s) => (s[e.k]?.n === e.n ? { ...s, [e.k]: null } : s)); }, 3200); if (e.k !== e.me) ring('tick'); }
      else if (e.t === 'left') talk('left', e.k);
      else if (e.t === 'roll' && now && now.turn === e.k && !now.dice) { const r = await stage.roll(e.d); if (r) talk(rollWord(r, e.d), e.k); }
      else if (e.t === 'move' && now && now.turn === e.k && canPick(now).includes(e.i)) { const r = await stage.move(e.i); if (r) { talk(moveWord(r), e.k); if (r.took.some(([q]) => q === e.me)) buzz(60); } }
    }
    working.current = false;
  };
  const onView = useCallback((r) => {
    if (!r.ok) { forgetRoom(); onGone(WHY.none); return; } setRoom(r); setNote('');
    if (!r.g) { queue.current = []; seen.current = null; counted.current = false; show(null); setSay(''); setSays({}); setClock(null); return; }
    const fresh = seen.current == null ? null : r.ev.filter((e) => e.n > seen.current); const gap = !fresh || fresh.some((e) => e.t === 'start') || (fresh.length && fresh[0].n !== seen.current + 1) || fresh.length + queue.current.length > 14; const was = seen.current; seen.current = r.n;
    const end = { t: 'end', g: r.g, v: r.v, left: r.left ?? 0, at: Date.now(), phase: r.phase, k: r.k };
    if (gap) { queue.current = [end]; show(r.g); if (was == null || fresh?.some((e) => e.t === 'start')) { counted.current = r.phase === 'over'; stage.setLast({}); setMood('wave'); setSay(CALL.start()); ring('greet'); sfx('start'); } } else queue.current.push(...fresh.map((e) => ({ ...e, me: r.k })), end);
    work();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const { act, lost } = useRoom(session, first, onView);
  const send = async (what, x) => { if (sent) return; setSent(true); setHint(null); const r = await act(what, x); if (!r.ok) { setSent(false); setNote(WHY.server); } };
  const mine = Boolean(g && room.phase === 'play' && g.turn === room.k && !g.over); const ready = mine && !g.dice && !busy && !sent; const can = mine && !busy && !sent ? canPick(g) : [];
  useEffect(() => { if (ready) { buzz(30); sfx('turn'); } }, [ready]); useHurry(clock, ready || Boolean(can?.length));
  const leave = async () => { await askRoom(session, 'leave'); forgetRoom(); onGone(''); };
  const ask = leaving && <div className="gm-over"><div className="gm-card"><h2>Leave this room?</h2><p>{room.phase === 'play' ? 'Chirpy will finish the game in your place.' : 'Your friends can still play without you.'}</p><button type="button" className="gm-btn" onClick={onStay}>Stay</button><button type="button" className="gm-btn gm-btn--line" onClick={leave}>Leave the room</button></div></div>;
  if ((!room.g || !g) && room.want) return <><div className="gm-card gm-setup ld-find"><img src="/public/img/mascot/chirpy-shop.webp" alt="" width="150" height="150" /><h1>Looking for players…</h1><p role="status">{room.seats.length > 1 ? `${room.seats.length} of ${room.want} are here.` : 'Nobody else yet.'} Starting in {room.starts ?? 20} seconds{room.seats.length < room.want ? ', with Chirpy in any empty seat' : ''}.</p>
    <ul className="ld-seats">{Array.from({ length: room.want }, (_, i) => room.seats[i]).map((q, i) => <li key={q ? `s${q.k}` : `f${i}`} className={q ? '' : 'is-free'}><i>{q ? q.name.slice(0, 1) : ''}</i><span>{q ? `${q.name}${q.k === room.k ? ' (you)' : ''}` : 'Looking…'}</span></li>)}</ul>
    {lost && <p className="ld-why" role="status">Reconnecting…</p>}<button type="button" className="gm-btn gm-btn--line" onClick={leave}>Cancel</button><p className="gm-fine">Everyone gets a bird’s name here, so nobody sees yours. Two pieces each, one already out.</p></div>{ask}</>;
  if (!room.g || !g) {
    const host = room.host === room.k; const link = roomLink(room.code); const free = 4 - room.seats.length; const need = room.seats.length < 2 ? Math.max(1, birds) : Math.min(birds, free); const words = `Ludo khelte hain! Room ${room.code} mein aa jao: ${link}`;
    const share = async () => { try { if (navigator.share) { await navigator.share({ title: 'Chirpy Ludo', text: `Ludo khelte hain! Room ${room.code}`, url: link }); return; } } catch (e) { if (e?.name === 'AbortError') return; } try { await navigator.clipboard.writeText(link); setNote('Link copied'); } catch { setNote(link); } };
    return <><div className="gm-card gm-setup ld-setup"><p className="ld-code"><span>Room code</span><b>{room.code}</b></p>
      <div className="ld-invite"><a className="gm-btn" href={`https://wa.me/?text=${encodeURIComponent(words)}`} target="_blank" rel="noopener noreferrer">Invite on WhatsApp</a><button type="button" className="gm-btn gm-btn--line" onClick={share}>Share link</button></div>
      <ul className="ld-seats">{room.seats.map((q) => <li key={q.k} className={q.here ? '' : 'is-away'}><i>{q.name.slice(0, 1).toUpperCase()}</i><span>{q.name}{q.k === room.k ? ' (you)' : ''}</span><small>{q.k === room.host ? 'Host' : q.here ? 'Here' : 'Away'}</small></li>)}{Array.from({ length: free }, (_, i) => <li key={`f${i}`} className={i < need && host ? 'is-bird' : 'is-free'}><i>{i < need && host ? <img src={AVATAR[BOTS[i]]} alt="" width="34" height="34" /> : ''}</i><span>{i < need && host ? BOTS[i] : 'Empty seat'}</span></li>)}</ul>
      {host ? <>{free > 0 && <Pick value={need} set={setBirds} label="Birds" options={Array.from({ length: free + 1 }, (_, i) => [i, String(i)]).filter(([i]) => room.seats.length + i >= 2)} />}<button type="button" className="gm-btn" disabled={sent} onClick={() => { setSent(true); act('start', need).then((r) => { if (!r.ok) { setSent(false); setNote(WHY.server); } }); }}>Start with {room.seats.length + need} players</button></> : <p className="ld-wait" role="status">Waiting for {room.seats.find((q) => q.k === room.host)?.name || 'the host'} to start…</p>}
      {(note || lost) && <p className="ld-why" role="status">{lost ? 'Reconnecting…' : note}</p>}<p className="gm-fine">{room.pieces} pieces each{room.opt.out ? ', one already out' : ''}{room.opt.easy ? ', a one brings a piece out too' : ''}. Friends join with the code or the link. No sign-in needed.</p></div>{ask}</>;
  }
  const me = g.players[g.turn]; const label = lost ? 'Reconnecting…' : note || (g.over ? 'Game over' : mine ? (g.dice ? 'Choose a piece to move' : 'Your turn. Roll the dice') : `${me.name} is playing`);
  const away = g.players.map((q, k) => (!q.bot && !room.seats.some((s) => s.k === k && s.here) ? k : -1)).filter((k) => k >= 0);
  return (
    <><div className="ld"><LudoTable stage={stage} can={can.length > 1 ? can : []} onPick={(i) => send('move', i)} mine={g.players[room.k].seat} faces={facesOf(g)} says={says} hint={hint} clock={clock} away={away} />
      <Foot stage={stage} mood={mood} say={say} label={label} ready={ready} asking={sent && mine && !g.dice && !stage.rolling} onRoll={() => send('roll')} colour={COLOURS[me.seat]} hintable={can.length > 1} onHint={() => setHint(suggest(g))}>
        <button type="button" className="ld-tool" aria-expanded={chat} onClick={() => setChat(!chat)}>Say something</button></Foot>
      {chat && <div className="ld-chat" role="group" aria-label="Say something">{SAYS.map((t, i) => <button key={t} type="button" onClick={() => { setChat(false); act('say', i); }}>{t}</button>)}</div>}</div>
    {g.over && !busy && <Result g={g} you={room.k} again={() => (room.want ? onNext(room.want) : act('again'))}><button type="button" className="gm-btn gm-btn--line" onClick={leave}>Leave the room</button></Result>}{ask}</>
  );
}

export default function LudoGame() {
  usePageMeta({ title: 'Chirpy Ludo · free to play', description: 'Play Ludo online with whoever is around or with friends on their own phones, with Chirpy, or on one phone. Free, just for fun.', path: '/games/ludo' });
  const [params, setParams] = useSearchParams(); const [asked] = useState(() => { const c = cleanCode(params.get('room')); return c.length === 5 ? c : ''; });
  const [saved, setSaved] = useState(() => readGame(JSON.stringify(load(KEY)))); const [back, setBack] = useState(savedRoom); const [game, setGame] = useState(null); const [live, setLive] = useState(null); const [ending, setEnding] = useState(false); const [msg, setMsg] = useState(''); const [invite, setInvite] = useState(asked);
  useEffect(() => { // a room this phone is already in: go straight back if its link was opened, else offer it
    if (!back) return; let on = true; askRoom(back, 'see').then((r) => { if (!on) return; if (r.ok) { if (asked === back.code) enter({ ...r, token: back.token }); } else if (r.reason === 'none') { forgetRoom(); setBack(null); } }); return () => { on = false; }; // eslint-disable-line consistent-return
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const enter = (r, fast = load(FAST) === true) => { setMsg(''); setLive({ session: { code: r.code, token: r.token }, first: r.phase ? r : null, fast }); if (params.has('room')) setParams({}, { replace: true }); };
  const raw = load(KEY); const leave = () => { save(KEY, null); setGame(null); setSaved(null); };
  return (
    <GameFrame title="Chirpy Ludo" plain onRestart={live ? () => setEnding(true) : game ? leave : undefined}>
      {live ? <Online key={live.session.token} session={live.session} first={live.first} fast={live.fast} asking={ending} onStay={() => setEnding(false)} onNext={async (want) => { const old = live.session; const r = await findMatch(want, 2); askRoom(old, 'leave'); if (r.ok) enter(r, live.fast); else setMsg(WHY[r.reason] || WHY.server); }} onGone={(why) => { setLive(null); setEnding(false); setBack(null); setInvite(''); setMsg(why); }} />
        : game ? <Local key={game.key} start={game.start} extra={game.extra} onLeave={leave} />
          : <><Setup key={invite} saved={saved} room={invite} back={back} onResume={(fast) => setGame({ key: Date.now(), start: saved, extra: { level: saved.level, shift: Number.isInteger(raw?.shift) ? raw.shift & 3 : 0, fast } })} onStart={(o, extra) => setGame({ key: Date.now(), start: newGame(o), extra })} onRoom={enter}
            onBack={async () => { const r = await askRoom(back, 'see'); if (r.ok) enter({ ...r, token: back.token }); else { if (r.reason === 'none') { forgetRoom(); setBack(null); } setMsg(WHY[r.reason] || WHY.server); } }} />{msg && <p className="ld-toast" role="alert">{msg}</p>}</>}
    </GameFrame>
  );
}
