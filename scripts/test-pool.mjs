// Chirpy Pool (2026-12-24): the rules, the physics and that a shot always ends the same way.  node scripts/test-pool.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as P from '../src/games/pool.js';
import { GUARDS, TRICKS, judgeTrick, starsFor, trickGame } from '../src/games/poolTricks.js';
import { CLOTHS, CUES } from '../src/games/poolLook.js';
let bad = 0; const test = async (name, fn) => { try { await fn(); console.log(`  PASS  ${name}`); } catch (e) { bad += 1; console.log(`  FAIL  ${name}\n        ${String(e.message).slice(0, 300)}`); } };
const two = [{ name: 'A' }, { name: 'B' }]; const { W, H, R } = P;
/** A game with only these balls on the table. */
const lay = (balls, over = {}) => ({ ...P.newGame({ players: two, seed: 5 }), broke: true, hand: false, balls: Array.from({ length: 16 }, (_, i) => (balls[i] ? [...balls[i], 1] : [0, 0, 0])), ...over });
const to = (g, i, p = 40, s = [0, 0]) => ({ a: [Math.round((g.balls[i][0] - g.balls[0][0]) * 1000), Math.round((g.balls[i][1] - g.balls[0][1]) * 1000)], p, s, c: null });

await test('the rack: 15 balls apart, the 8 in the middle, one of each kind at the back corners, the same for the same number', () => {
  for (let seed = 1; seed < 300; seed += 1) { const b = P.rack(seed); assert.deepEqual(b, P.rack(seed)); for (let i = 1; i < 16; i += 1) for (let j = i + 1; j < 16; j += 1) assert.ok(Math.hypot(b[i][0] - b[j][0], b[i][1] - b[j][1]) >= 2 * R, `${seed}: ${i} ${j}`); const back = b.map((x, i) => [x[0], x[1], i]).slice(1).sort((x, y) => y[0] - x[0]).slice(0, 5).sort((x, y) => x[1] - y[1]); assert.notEqual(P.kind(back[0][2]), P.kind(back[4][2])); assert.ok(Math.abs(b[8][0] - 150 - 2 * R * Math.sqrt(3)) < 0.3 && Math.abs(b[8][1] - 50) < 0.1); }
});
await test('600 shots from random games: every ball ends still, inside the cushions, none overlapping, and a replay is identical to the last digit', () => {
  let n = 0; let seed = 11; while (n < 600) { let g = P.newGame({ players: two, seed: seed += 7 }); for (let k = 0; k < 30 && !g.over && n < 600; k += 1) { const s = P.tidy({ a: [Math.random() - 0.5, Math.random() - 0.5].map((x) => x * 2e5), p: 20 + Math.random() * 80, s: [Math.random() * 200 - 100, Math.random() * 200 - 100], c: null }); const r = P.playShot(g, s); const again = P.playShot(JSON.parse(JSON.stringify(g)), JSON.parse(JSON.stringify(s))); assert.equal(JSON.stringify(r.g), JSON.stringify(again.g)); assert.ok(r.sim.t < 30, `${r.sim.t} s`);
    r.g.balls.forEach((b, i) => { if (!b[2]) return; assert.ok(b[0] > -1 && b[0] < W + 1 && b[1] > -1 && b[1] < H + 1, `ball ${i} at ${b}`); r.g.balls.forEach((c, j) => { if (j > i && c[2]) assert.ok(Math.hypot(b[0] - c[0], b[1] - c[1]) > 2 * R - 0.12, `${i} and ${j} overlap`); }); }); g = r.g; n += 1; } }
});
await test('a stop shot stops, a follow goes on, a draw comes back, side spin turns the ball off a cushion', () => {
  const after = (top) => { const s = new P.Sim(lay({ 0: [60, 30], 3: [90, 30] }).balls); s.strike({ a: [1, 0], p: 55, s: [0, top] }); while (s.moving && s.t < 0.5) s.step(); return s.b[0].x; }; assert.ok(after(-100) < 76 && Math.abs(after(0) - 84) < 6 && after(100) > after(0) + 12 && after(-35) < after(0), `${after(-100)} ${after(-35)} ${after(0)} ${after(100)}`);
  const off = (side) => { const s = new P.Sim(lay({ 0: [60, 70] }).balls); s.strike({ a: [0, -1], p: 45, s: [side, 0] }); while (s.moving && s.t < 1) s.step(); return s.b[0].x - 60; }; assert.ok(off(100) > 2 && off(-100) < -2 && Math.abs(off(0)) < 0.01, `${off(100)} ${off(-100)}`);
});
await test('energy is never made: no ball outruns the cue ball at the break', () => { const s = new P.Sim(P.rack(9)); s.strike({ a: [1, 0], p: 100, s: [0, 0] }); const v0 = s.b[0].vx; while (s.moving) { s.step(); for (const q of s.b) assert.ok(Math.hypot(q.vx, q.vy) <= v0 * 1.02); } });
await test('the first legal pot after the break gives the sets; a pot keeps the table, a miss gives it up', () => {
  let g = lay({ 0: [150, 50], 3: [180, 80], 11: [40, 40], 8: [40, 60] }); g = P.playShot(g, to(g, 3)).g; assert.equal(g.balls[3][2], 0, 'the straight pot goes in'); assert.deepEqual(g.group, ['solid', 'stripe']); assert.equal(g.turn, 0); assert.equal(g.last.took, 'solid');
  let m = lay({ 0: [100, 50], 3: [150, 50], 11: [40, 20], 8: [40, 80] }); m = P.playShot(m, to(m, 3, 60)).g; assert.equal(m.turn, 1); assert.equal(m.last.foul, null); assert.equal(m.hand, false);
});
await test('fouls: nothing hit, the wrong ball first, the cue ball potted, no cushion. Each gives the cue ball in hand', () => {
  const set = { group: ['solid', 'stripe'] }; const foul = (g, s) => { const r = P.playShot(g, s).g; return [r.last.foul, r.turn, r.hand, r.over]; }; const base = { 0: [150, 50], 3: [180, 80], 11: [120, 50], 8: [40, 60] };
  assert.deepEqual(foul(lay(base, set), { a: [0, -1], p: 20, s: [0, 0] }), ['none', 1, true, false]); assert.deepEqual(foul(lay(base, set), to(lay(base), 11)), ['wrong', 1, true, false]); assert.deepEqual(foul(lay({ ...base, 11: [120, 20] }, set), to(lay(base), 3, 62, [0, 100])), ['cue', 1, true, false]); assert.deepEqual(foul(lay({ ...base, 3: [165, 50] }, set), to(lay({ ...base, 3: [165, 50] }), 3, 7)), ['rail', 1, true, false]);
  const r = P.playShot(lay({ ...base, 11: [120, 20] }, set), to(lay(base), 3, 62, [0, 100])).g; assert.equal(r.balls[0][2], 1, 'the cue ball comes back'); assert.ok(P.canPlace(r, 60, 50));
});
await test('the 8: wins when your set is gone, loses early or on a foul, and goes back on its spot from the break', () => {
  const near = { 0: [150, 50], 8: [180, 80] }; let r = P.playShot(lay({ ...near, 11: [40, 40] }, { group: ['solid', 'stripe'] }), to(lay(near), 8, 38)).g; assert.deepEqual([r.over, r.won, r.why], [true, 0, 'eight']);
  r = P.playShot(lay({ ...near, 3: [40, 40] }, { group: ['solid', 'stripe'] }), to(lay(near), 8, 38)).g; assert.deepEqual([r.over, r.won, r.why], [true, 1, 'eight-early']); r = P.playShot(lay({ ...near, 11: [40, 40] }, { group: ['solid', 'stripe'] }), to(lay(near), 8, 62, [0, 100])).g; assert.deepEqual([r.over, r.won, r.why], [true, 1, 'eight-foul']);
  r = P.playShot(lay({ ...near, 3: [150, 50.5], 0: [60, 80] }, { broke: false }), { a: [1, 0], p: 1, s: [0, 0], c: null }).g; assert.equal(r.over, false); const b = P.judge(lay(near, { broke: false }), (() => { const s = new P.Sim(lay(near).balls); s.strike(to(lay(near), 8, 38)); return s.finish(); })()).g; assert.equal(b.over, false); assert.equal(b.balls[8][2], 1); assert.ok(Math.abs(b.balls[8][0] - 150) < 0.01);
});
await test('ball in hand: only on free cloth, only behind the line before the break; a shot is whole numbers within its limits', () => {
  const g = P.newGame({ players: two, seed: 3 }); assert.ok(P.canPlace(g, 30, 50)); assert.ok(!P.canPlace(g, 80, 50)); assert.ok(!P.canPlace(g, 1, 50)); const l = lay({ 0: [20, 20], 3: [100, 50] }, { hand: true }); assert.ok(!P.canPlace(l, 101, 50)); assert.ok(P.canPlace(l, 120, 50)); assert.equal(P.placed(l, [10100, 5000]).balls[0][0], 20, 'a bad place is not used'); assert.equal(P.placed(lay({ 0: [20, 20], 3: [100, 50] }), [12000, 5000]).balls[0][0], 20, 'only when it is in hand');
  assert.deepEqual(P.tidy({ a: [NaN, 'x'], p: 9999, s: [1000, 0], c: [-5, 1e9] }), { a: [1000, 0], p: 100, s: [100, 0], c: [0, 10000] }); assert.equal(P.missed(g).turn, 1);
});
await test('Chirpy finishes his games, plays by the rules, and is stronger the higher he is set', async () => {
  const play = async (A, B, seed) => { let g = P.newGame({ players: two, seed, turn: seed % 2 }); let n = 0; while (!g.over && n < 200) { const s = P.tidy(await P.think(g, g.turn ? B : A)); g = P.playShot(g, s).g; n += 1; } assert.ok(g.over, 'it ends'); return g.won; };
  let w = 0; for (let i = 1; i <= 8; i += 1) w += (await play('pro', 'easy', i * 13)) === 0; assert.ok(w >= 6, `${w} of 8`);
});
await test('nine-ball: 1 in front, 9 in the middle; lowest ball first; the 9 wins on any fair shot and comes back after a foul', () => {
  for (let seed = 1; seed < 200; seed += 1) { const b = P.rackNine(seed); assert.deepEqual(b, P.rackNine(seed)); assert.equal(b.filter((x) => x[2]).length, 10); for (let i = 1; i < 10; i += 1) for (let j = i + 1; j < 10; j += 1) assert.ok(Math.hypot(b[i][0] - b[j][0], b[i][1] - b[j][1]) >= 2 * R); assert.ok(b[1][0] < 150.1 && Math.abs(b[9][0] - 150 - 2 * R * Math.sqrt(3)) < 0.3); }
  const nine = { rules: 'nine' }; assert.deepEqual(P.targets(lay({ 0: [20, 20], 4: [60, 60], 7: [90, 20], 9: [150, 50] }, nine)), [4]);
  const win = { 0: [150, 50], 9: [180, 80] }; let r = P.playShot(lay(win, nine), to(lay(win), 9, 38)).g; assert.deepEqual([r.over, r.won, r.why], [true, 0, 'nine']);
  r = P.playShot(lay({ ...win, 2: [40, 40] }, nine), to(lay(win), 9, 38)).g; assert.deepEqual([r.over, r.last.foul, r.turn, r.hand, r.balls[9][2]], [false, 'low', 1, true, 1]); assert.ok(Math.abs(r.balls[9][0] - 150) < 12);
  r = P.playShot(lay({ 0: [150, 50], 3: [180, 80], 9: [40, 40] }, nine), to(lay({ 0: [150, 50], 3: [180, 80] }), 3, 38)).g; assert.deepEqual([r.over, r.turn, r.last.foul], [false, 0, null]);
});
await test('every trick shot can be done: its own answer solves it, nothing overlaps, and it starts unsolved', () => {
  assert.equal(TRICKS.length, 30); assert.equal(new Set(TRICKS.map((t) => t.name)).size, 30);
  TRICKS.forEach((t, n) => { let g = trickGame(t); assert.ok(t.goal.every((i) => g.balls[i][2] && !GUARDS.includes(i)), t.name); const on = g.balls.filter((b) => b[2]); on.forEach((a, i) => on.forEach((b, j) => { if (j > i) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 2 * R, `${n + 1} overlap`); })); assert.ok(t.answer.length <= t.shots);
    let end = 'on'; t.answer.forEach((s, k) => { if (end !== 'on') return; const sim = new P.Sim(g.balls); sim.strike(P.tidy(s)); sim.finish(); const r = judgeTrick(t, g, sim, k + 1); g = r.g; end = r.end; }); assert.equal(end, 'done', `level ${n + 1} ${t.name}`); });
  assert.deepEqual([starsFor(1, false), starsFor(2, false), starsFor(4, false), starsFor(1, true)], [3, 2, 1, 1]);
});
await test('cues and cloths: something free to start with, and the last opens within the stars there are', () => { for (const L of [CUES, CLOTHS]) { assert.equal(L[0].need, 0); assert.ok(L.every((x) => x.need <= TRICKS.length * 3)); } });
await test('for fun only: no points, wallet, order or prize anywhere in the game or its rooms; not the other game’s name', () => {
  for (const f of ['src/pages/PoolGame.jsx', 'src/games/poolRoom.js', 'src/games/PoolTable.jsx', 'supabase/migrations/0084_pool_online.sql']) { const s = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/no SORA Points|no prizes?|no stake|an order or a wallet/g, ''); assert.doesNotMatch(s, /wallet|SORA Points|prize|stake\b|coins/i, f); assert.doesNotMatch(s.replace(/owner, 2026-12-24[^)]*\)/g, ''), /8 ball pool/i, f); }
  assert.doesNotMatch(readFileSync(new URL('../src/games/pool.js', import.meta.url), 'utf8').split('export async function think')[0].replace(/const rnd = .*/, '').replace(/seed = Math\.floor\(Math\.random\(\) \* \d+\)/, ''), /Math\.(sin|cos|tan|exp|pow|hypot|random)|[\w)] \*\* [^2]/, 'only arithmetic every phone does alike');
});
if (bad) process.exitCode = 1; else console.log('pool: ok');
