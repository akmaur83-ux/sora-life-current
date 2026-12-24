// ============================================================
// Chirpy Ludo, the rules (owner, 2026-12-24: "mini games lgao filhaal ludo and ..."). Pure: no page, no timers, nothing
// about money. It is a game for fun only: nothing is staked, nothing is won, and SORA Points never come into it.
// A piece's place is one number: -1 at home base, 0 to 50 on the track (counted from its own start), 51 to 55 in its
// own lane, 56 finished. Online (0083) the database plays by these same rules: change one, change the other.
// ============================================================
export const DONE = 56;
export const COLOURS = [
  { id: 'emerald', name: 'Emerald', hex: '#0F7A54', lite: '#35B384', dark: '#0A5A3D', deep: '#064331', soft: '#CFE9DC' },
  { id: 'gold', name: 'Gold', hex: '#D79A26', lite: '#F6C95C', dark: '#AE7414', deep: '#7C5209', soft: '#FAE9C2' },
  { id: 'sapphire', name: 'Sapphire', hex: '#2A62C9', lite: '#6796F2', dark: '#1C4594', deep: '#132F6B', soft: '#D3E0FA' },
  { id: 'ruby', name: 'Ruby', hex: '#C62F4C', lite: '#EE6B82', dark: '#971C36', deep: '#6D1024', soft: '#F9D5DC' },
];
// The 52 squares of the track as [row, column] on a 15 × 15 board, clockwise from seat 0's start (left side).
const run = (r0, c0, dr, dc, n) => Array.from({ length: n }, (_, i) => [r0 + dr * i, c0 + dc * i]);
export const TRACK = [...run(6, 1, 0, 1, 5), ...run(5, 6, -1, 0, 6), [0, 7], ...run(0, 8, 1, 0, 6), ...run(6, 9, 0, 1, 6), [7, 14], ...run(8, 14, 0, -1, 6), ...run(9, 8, 1, 0, 6), [14, 7], ...run(14, 6, -1, 0, 6), ...run(8, 5, 0, -1, 6), [7, 0], [6, 0]];
export const START = [0, 13, 26, 39];
export const LANE = [run(7, 1, 0, 1, 5), run(1, 7, 1, 0, 5), run(7, 13, 0, -1, 5), run(13, 7, -1, 0, 5)];
export const SAFE = new Set(START.flatMap((s) => [s, s + 8]));
const BASE = [[0, 0], [0, 9], [9, 9], [9, 0]];
const SPOT = [[1.7, 1.7], [1.7, 3.3], [3.3, 1.7], [3.3, 3.3]];
const GOAL = [[7, 6.15], [6.15, 7], [7, 7.85], [7.85, 7]];

/** Where a piece is drawn: [row, column] of its middle, in squares. */
export function placeOf(seat, i, p) {
  if (p < 0) return [BASE[seat][0] + SPOT[i][0], BASE[seat][1] + SPOT[i][1]];
  if (p <= 50) return TRACK[(START[seat] + p) % 52];
  if (p < DONE) return LANE[seat][p - 51];
  const [r, c] = GOAL[seat]; const s = (i - 1.5) * 0.42; return seat % 2 ? [r, c + s] : [r + s, c];
}
/** The track square (0 to 51) a piece is on, or -1 when nobody else can meet it. */
export const squareOf = (seat, p) => (p >= 0 && p <= 50 ? (START[seat] + p) % 52 : -1);

/** Seats round the board for this many players. The first is always bottom left, nearest the thumb. */
export const seatsFor = (n) => ({ 2: [3, 1], 3: [3, 0, 1], 4: [3, 0, 1, 2] })[n] || [3, 1];

/** opt.out: everyone starts with one piece already on the track. opt.easy: a one brings a piece out as well as a six. */
export function newGame({ players, pieces = 4, opt = {} }) { // players: [{ name, bot }]
  const seats = seatsFor(players.length);
  return { players: players.map((q, k) => ({ ...q, seat: seats[k], at: Array.from({ length: pieces }, (_, i) => (opt.out && i === 0 ? 0 : -1)), place: 0, caught: 0 })), pieces, opt: { out: Boolean(opt.out), easy: Boolean(opt.easy) }, turn: 0, dice: null, sixes: 0, over: false };
}
export const canMove = (p, d, easy = false) => (p === -1 ? d === 6 || (easy && d === 1) : p < DONE && p + d <= DONE);
export const movesFor = (g, d = g.dice) => g.players[g.turn].at.map((p, i) => (canMove(p, d, g.opt?.easy) ? i : -1)).filter((i) => i >= 0);
const nextTurn = (g) => { let t = g.turn; for (let k = 0; k < g.players.length; k += 1) { t = (t + 1) % g.players.length; if (!g.players[t].place) return t; } return g.turn; };
const pass = (g) => ({ ...g, turn: nextTurn(g), dice: null, sixes: 0 });

/** The dice has landed on d. Returns { g, say }: say is 'three' (three sixes, turn lost), 'none' (nothing can move) or null. */
export function rolled(g, d) {
  const sixes = d === 6 ? g.sixes + 1 : 0;
  if (sixes === 3) return { g: pass(g), say: 'three' };
  const next = { ...g, dice: d, sixes };
  if (!movesFor(next).length) return { g: pass(g), say: 'none' };
  return { g: next, say: null };
}
/** Move piece i of whoever's turn it is. Returns { g, took: [[player, piece]], home, again, won }. */
export function moved(g, i) {
  const d = g.dice; const me = g.players[g.turn]; if (!d || !canMove(me.at[i], d, g.opt?.easy)) return null;
  const to = me.at[i] === -1 ? 0 : me.at[i] + d; const took = [];
  let players = g.players.map((q, k) => (k === g.turn ? { ...q, at: q.at.map((p, j) => (j === i ? to : p)) } : q));
  const sq = squareOf(me.seat, to);
  if (sq >= 0 && !SAFE.has(sq)) players = players.map((q, k) => (k === g.turn ? q : { ...q, at: q.at.map((p, j) => { if (squareOf(q.seat, p) === sq) { took.push([k, j]); return -1; } return p; }) }));
  if (took.length) players = players.map((q, k) => (k === g.turn ? { ...q, caught: (q.caught || 0) + took.length } : q));
  const home = to === DONE; let won = false;
  if (players[g.turn].at.every((p) => p === DONE)) { won = true; const place = 1 + players.filter((q) => q.place).length; players = players.map((q, k) => (k === g.turn ? { ...q, place } : q)); }
  const left = players.filter((q) => !q.place); const over = left.length <= 1 || (won && left.every((q) => q.bot));   // nobody has to watch the birds finish
  const again = !over && !won && (d === 6 || took.length > 0 || home);
  const after = { ...g, players, over };
  if (over) return { g: { ...after, dice: null }, took, home, again: false, won };
  return { g: again ? { ...after, dice: null, sixes: d === 6 ? g.sixes : 0 } : pass(after), took, home, again, won };
}
/** The computer's choice. It sees the same board as everyone and never the next roll. 'easy' often plays anything; 'smart' looks about.
 *  There is no harder one on purpose: weighing every risk won no more games in testing (Ludo is mostly luck), so it isn't offered. */
export function choose(g, level = 'smart', rnd = Math.random) {
  const list = movesFor(g); if (list.length < 2) return list[0]; const me = g.players[g.turn]; const d = g.dice;
  if (level === 'easy' && rnd() < 0.6) return list[Math.floor(rnd() * list.length)];
  const danger = (sq) => (sq < 0 || SAFE.has(sq) ? 0 : g.players.reduce((n, q, k) => (k === g.turn ? n : n + q.at.filter((p) => { const s = squareOf(q.seat, p); if (s < 0) return false; const gap = (sq - s + 52) % 52; return gap > 0 && gap <= 6; }).length), 0));
  const worth = (i) => {
    const p = me.at[i]; const to = p === -1 ? 0 : p + d; const sq = squareOf(me.seat, to); let v = to * 0.12;
    if (to === DONE) v += 60; if (p === -1) v += 34; if (p <= 50 && to > 50) v += 24;
    if (sq >= 0 && !SAFE.has(sq)) g.players.forEach((q, k) => { if (k !== g.turn) q.at.forEach((o) => { if (squareOf(q.seat, o) === sq) v += 50 + o * 0.5; }); });
    if (sq >= 0 && SAFE.has(sq)) v += 12; v += danger(squareOf(me.seat, p)) * (8 + p * 0.3) - danger(sq) * (8 + to * 0.3); return v;
  };
  return list.reduce((a, b) => (worth(b) > worth(a) ? b : a));
}
/** A fair dice: every face as likely as the next, from the browser's own secure random numbers. */
export function rollDice() {
  const c = globalThis.crypto; if (!c?.getRandomValues) return 1 + Math.floor(Math.random() * 6);
  const b = new Uint8Array(1); do c.getRandomValues(b); while (b[0] >= 252); return 1 + (b[0] % 6);
}
/** A saved game read back, or null if it isn't one. */
export function readGame(raw) {
  try {
    const g = JSON.parse(raw); const n = g.players.length; if (n < 2 || n > 4 || ![2, 4].includes(g.pieces) || g.over || !(g.turn >= 0 && g.turn < n)) return null;
    const seats = seatsFor(n); if (!g.players.every((q, k) => q.seat === seats[k] && q.at.length === g.pieces && q.at.every((p) => Number.isInteger(p) && p >= -1 && p <= DONE))) return null;
    return { ...g, opt: { out: Boolean(g.opt?.out), easy: Boolean(g.opt?.easy) }, level: g.level === 'easy' ? 'easy' : 'smart', players: g.players.map((q) => ({ caught: q.caught | 0, name: String(q.name).slice(0, 14), bot: Boolean(q.bot), seat: q.seat, at: q.at, place: q.place | 0 })), dice: null, sixes: 0, over: false };
  } catch { return null; }
}
