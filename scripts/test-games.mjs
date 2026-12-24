// Chirpy's games (owner, 2026-12-24): Ludo's rules, a street that can always be run, and nothing to do with money.
//   node scripts/test-games.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as L from '../src/games/ludo.js';
import { LEVEL_MAX, LOW, TALL, Track, goalsFor, scoreOf, speedAt, stops, zoneAt } from '../src/games/track.js';
import { seeded } from './games-random.mjs';
let failed = 0; const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); failed++; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const two = (a, b, o = {}) => ({ ...L.newGame({ pieces: 2, players: [{ name: 'A' }, { name: 'B' }] }), ...o, players: L.newGame({ pieces: 2, players: [{ name: 'A' }, { name: 'B' }] }).players.map((q, k) => ({ ...q, at: k ? b : a })) });

test('the track is 52 different squares, each start 13 on from the last', () => { assert.equal(new Set(L.TRACK.map(String)).size, 52); L.TRACK.forEach(([r, c], i) => { const [a, b] = L.TRACK[(i + 1) % 52]; assert.ok(Math.max(Math.abs(a - r), Math.abs(b - c)) === 1, `step ${i}`); }); });
test('a six brings a piece out and rolls again; anything else with everyone home passes', () => {
  assert.equal(L.rolled(two([-1, -1], [-1, -1]), 4).say, 'none'); const r = L.rolled(two([-1, -1], [-1, -1]), 6); assert.equal(r.say, null); const m = L.moved(r.g, 0); assert.equal(m.g.players[0].at[0], 0); assert.equal(m.again, true); assert.equal(m.g.turn, 0);
});
test('three sixes in a row lose the turn', () => { let g = two([3, 5], [-1, -1]); for (let i = 0; i < 2; i++) g = L.moved(L.rolled(g, 6).g, 0).g; const r = L.rolled(g, 6); assert.equal(r.say, 'three'); assert.equal(r.g.turn, 1); assert.deepEqual(r.g.players[0].at, g.players[0].at); });
test('landing on someone sends them back and rolls again; never on a safe square', () => {
  const at = (seat, sq) => (sq - L.START[seat] + 52) % 52; const hit = L.moved({ ...two([2, -1], [at(1, (L.START[3] + 5) % 52), -1]), dice: 3 }, 0); assert.deepEqual(hit.took, [[1, 0]]); assert.equal(hit.g.players[1].at[0], -1); assert.equal(hit.again, true);
  const safe = L.moved({ ...two([5, -1], [at(1, (L.START[3] + 8) % 52), -1]), dice: 3 }, 0); assert.deepEqual(safe.took, []);
});
test('home needs the exact count; the last piece home wins', () => { const g = two([56, 54], [3, 4]); assert.equal(L.rolled(g, 3).say, 'none'); const m = L.moved(L.rolled(g, 2).g, 1); assert.equal(m.won, true); assert.equal(m.g.over, true); assert.equal(m.g.players[0].place, 1); });
test('600 whole games end, whoever plays; seats win about equally; the dice is even', () => {
  const rnd = seeded(7); const wins = [0, 0, 0, 0]; for (let k = 0; k < 600; k++) { let g = L.newGame({ pieces: 2, players: Array.from({ length: 4 }, () => ({ name: 'x' })) }); let c = 0; while (!g.over) { assert.ok(++c < 9000); const r = L.rolled(g, 1 + Math.floor(rnd() * 6)); g = r.g; if (!r.say) g = L.moved(g, L.choose(g)).g; } wins[g.players.findIndex((q) => q.place === 1)]++; } assert.ok(Math.min(...wins) > 105 && Math.max(...wins) < 200, wins.join());
  const f = Array(7).fill(0); for (let i = 0; i < 60000; i++) f[L.rollDice()]++; assert.equal(f[0], 0); assert.ok(f.slice(1).every((n) => Math.abs(n - 10000) < 600), f.join());
});
test('a saved game comes back only if it is one', () => { const g = two([4, -1], [9, 56]); assert.deepEqual(L.readGame(JSON.stringify(g)).players[1].at, [9, 56]); for (const bad of ['', '{}', 'null', JSON.stringify({ ...g, turn: 7 }), JSON.stringify({ ...g, players: [{ seat: 3, at: [99, 0] }, { seat: 1, at: [0, 0] }] })]) assert.equal(L.readGame(bad), null); });
test('the street always has a way through, one lane away at most', () => { const t = new Track(seeded(3)); let was = 1; let m = 0; for (let i = 0; i < 20000; i++) { const w = t.next(m); m = (m + w.gap * 0.55) % 5000; assert.ok(Math.abs(t.open - was) <= 1); assert.ok(!TALL.includes(w.lanes[t.open])); was = t.open; assert.ok(w.gap > 10); } assert.ok(stops('crate', 0, true) && !stops('crate', 1, false)); assert.ok(stops('cloth', 0, false) && !stops('cloth', 0, true)); assert.ok(stops('auto', 1.2, true)); });
test('he never stops getting faster, and one bump ends the run (owner, 2026-12-24)', () => {
  for (let m = 0; m < 12000; m += 25) assert.ok(speedAt(m + 25) > speedAt(m), `${m} m`); assert.ok(speedAt(1000) > speedAt(0) * 1.9); const d = read('src/games/dash3d.js'); assert.doesNotMatch(d, /lives/); assert.match(d, /#bump\(q\) \{\n    const k = q\.userData\.is; this\.state = 'over';/); assert.deepEqual([0, 460, 910, 1360, 1810].map(zoneAt), [0, 1, 2, 3, 0]);
});
test('goals and levels: three a level, always something to do, and the score is only a number', () => { for (let l = 1; l < 60; l++) { const g = goalsFor(l); assert.equal(new Set(g.map((x) => x.id)).size, 3); assert.ok(g.every((x) => x.need > 0 && x.text.includes(String(x.need)))); } assert.equal(scoreOf({ metres: 100.9, mangoes: 10, close: 2 }, 1), 170); assert.equal(scoreOf({ metres: 100, mangoes: 0 }, 99), 100 * LEVEL_MAX); assert.ok(LOW.every((k) => stops(k, 0, true))); });
test('for fun only: no points and no money anywhere in the games; only an online Ludo room talks to the server, and only about Ludo', () => {
  for (const f of ['src/games/ludo.js', 'src/games/track.js', 'src/games/dash3d.js', 'src/games/GameFrame.jsx', 'src/games/LudoTable.jsx', 'src/pages/LudoGame.jsx', 'src/pages/DashGame.jsx', 'src/pages/Games.jsx']) assert.doesNotMatch(read(f), /supabase|rpc\(|fetch\(|razorpay|soraWallet|membership/i, f);
  const room = read('src/games/ludoRoom.js'); assert.deepEqual([...room.matchAll(/run\('(\w+)'/g)].map((m) => m[1]).sort(), ['ludo_do', 'ludo_join', 'ludo_match', 'ludo_open']); assert.doesNotMatch(room, /razorpay|soraWallet|membership|\.from\(/i);
  const sql = read('supabase/migrations/0083_ludo_online.sql').replace(/^--.*$/gm, ''); assert.doesNotMatch(sql, /orders|wallet|points|payment|products|auth\.uid|members/i);
  for (const f of ['src/pages/LudoGame.jsx', 'src/pages/DashGame.jsx']) assert.match(read(f), /Just for fun: nothing to pay, no prizes and no SORA Points\./); assert.match(read('src/pages/Games.jsx'), /no entry fee, no prizes, and SORA Points can’t be used or won here/);
});
test('wired in: routes, styles, the 3D only when Dash opens, pictures', () => {
  const app = read('src/App.jsx'); for (const r of ['/games', '/games/ludo', '/games/dash']) assert.ok(app.includes(`path="${r}"`), r); assert.match(read('build/build-css.mjs'), /games\.css/); assert.match(read('src/lib/deferredStyles.js'), /\|games\)/); assert.match(read('src/pages/DashGame.jsx'), /import\('\.\.\/games\/dash3d\.js'\)/);
  assert.doesNotMatch(read('src/pages/LudoGame.jsx'), /from 'three|dash3d/); for (const f of ['dash', 'ludo']) assert.ok(existsSync(new URL(`../public/img/games/${f}.webp`, import.meta.url)));
});
test('house rules: a piece already out, a one that opens; the birds stop when every person is home', () => {
  const g = L.newGame({ pieces: 2, opt: { out: true, easy: true }, players: [{ name: 'A', bot: false }, { name: 'B', bot: true }, { name: 'C', bot: true }] }); assert.deepEqual(g.players.map((q) => q.at), [[0, -1], [0, -1], [0, -1]]); assert.deepEqual(L.movesFor(g, 1), [0, 1]); assert.deepEqual(L.movesFor(L.newGame({ pieces: 2, players: [{ name: 'A' }, { name: 'B' }] }), 1), []);
  const late = { ...g, dice: 1, players: g.players.map((q, k) => (k === 0 ? { ...q, at: [56, 55] } : k === 1 ? { ...q, at: [56, 56], place: 1 } : q)) }; const m = L.moved(late, 1); assert.equal(m.g.players[0].place, 2); assert.equal(m.g.over, true);
  const back = L.readGame(JSON.stringify({ ...g, level: 'easy' })); assert.equal(back.level, 'easy'); assert.deepEqual(back.opt, { out: true, easy: true }); for (let i = 0; i < 50; i++) assert.ok(L.movesFor({ ...g, dice: 6 }).includes(L.choose({ ...g, dice: 6 }, 'easy')));
});
test('a room code and link: easy to read out, nothing else gets through', async () => { const src = read('src/games/ludoRoom.js'); assert.match(src, /A-HJ-NP-Z2-9/); assert.match(read('supabase/migrations/0083_ludo_online.sql'), /ABCDEFGHJKLMNPQRSTUVWXYZ23456789/); });
process.exit(failed ? 1 : 0);
