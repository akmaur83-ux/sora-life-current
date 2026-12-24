// Pool online (0084): two phones, one room, on a scratch Postgres.   node scripts/test-pool-online.mjs "psql -h /tmp -p 5499 -U postgres"
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import * as G from '../src/games/pool.js';
const P = process.argv[2]; if (!P) { console.log('Usage: node scripts/test-pool-online.mjs "psql -h ... -U postgres"'); process.exit(0); }
const D = 'pool_test'; const q = (sql, db = D) => execSync(`${P} -d ${db} -v ON_ERROR_STOP=1 -qAt`, { input: sql, encoding: 'utf8', maxBuffer: 1e9 }).trim(); const run = (sql) => JSON.parse(q(`select ${sql}`)); let bad = 0;
const test = async (name, fn) => { try { await fn(); console.log(`  PASS  ${name}`); } catch (e) { bad += 1; console.log(`  FAIL  ${name}\n        ${String(e.stderr || e.message).slice(0, 500)}`); } };
q(`drop database if exists ${D}`, 'postgres'); q(`create database ${D}`, 'postgres'); q("do $$ begin create role anon; exception when duplicate_object then null; end $$; do $$ begin create role authenticated; exception when duplicate_object then null; end $$;", 'postgres');
q('\\i supabase/migrations/0083_ludo_online.sql\n\\i supabase/migrations/0084_pool_online.sql\n\\i supabase/migrations/0084_pool_online.sql');
const act = (r, what, x = {}) => run(`public.pool_do('${r.code}', '${r.token}', '${what}', '${JSON.stringify(x)}')`); const E = G.ENGINE; const two = [{ name: 'a' }, { name: 'b' }];
const replay = (r) => { let g = G.newGame({ players: two, seed: r.seed, turn: r.first }); for (const s of r.shots) g = s.t === 'miss' ? G.missed(g) : G.playShot(g, s).g; return g; };
const strike = async (r) => { const g = replay(r); const s = G.tidy(await G.think(g, 'smart')); const o = G.playShot(g, s); return { n: r.shots.length, ...s, next: o.g.turn, over: o.g.over, win: o.g.won ?? 0, ms: Math.round(o.sim.t * 1000) }; };
await test('a whole game: each phone works out the same table from the shots alone, and the room agrees who is on and who won', async () => {
  const a = run(`public.pool_open('  Asha <b> ', ${E})`); assert.match(a.code, /^[A-HJ-NP-Z2-9]{5}$/); assert.equal(a.phase, 'lobby'); assert.equal(a.seats[0].name, 'Asha b'); assert.equal(run(`public.pool_join('${a.code}', 'x', 999)`).reason, 'old');
  const b = run(`public.pool_join('${a.code.toLowerCase()}', '', ${E})`); assert.equal(b.phase, 'play'); assert.equal(b.k, 1); assert.equal(run(`public.pool_join('${a.code}', 'c', ${E})`).reason, 'full'); const seat = [a, b]; let r = act(a, 'see'); assert.ok(!JSON.stringify(r).includes(b.token), 'no token is shown to the other player'); assert.ok(r.seed > 0);
  for (let i = 0; r.phase === 'play' && i < 200; i += 1) { const x = await strike(r); const him = seat[1 - r.turn]; const v = r.v; assert.equal(act(him, 'shot', x).v, v, 'only the player whose turn it is'); const me = seat[r.turn]; const n = act(me, 'shot', x); assert.equal(n.shots.length, r.shots.length + 1); assert.equal(act(me, 'shot', x).shots.length, n.shots.length, 'the same shot sent twice counts once'); r = act(him, 'see'); const g = replay(r); assert.equal(g.turn, g.over ? g.turn : r.turn); assert.equal(g.over, r.phase === 'over'); if (g.over) assert.equal(g.won, r.winner); }
  assert.equal(r.phase, 'over'); assert.equal(r.why, 'play'); assert.equal(act(a, 'see', { v: r.v }).same, true); const n = act(b, 'again'); assert.equal(n.phase, 'play'); assert.equal(n.first, 1 - r.first); assert.deepEqual(n.shots, []);
});
await test('out of time: the table goes over with the cue ball in hand, and twice running loses the game', () => {
  const a = run(`public.pool_open('A', ${E})`); const b = run(`public.pool_join('${a.code}', 'B', ${E})`); const late = () => q(`update public.pool_rooms set turn_at = now() - interval '46 seconds' where code = '${a.code}'`); const f = b.turn; late(); let r = act(a, 'see'); assert.deepEqual(r.shots, [{ t: 'miss' }]); assert.equal(r.turn, 1 - f); assert.ok(replay(r).hand); const lateShot = act([a, b][f], 'shot', { n: 0, a: [1, 0], p: 50, next: f }); assert.equal(lateShot.shots.length, 1, 'a late shot is refused');
  late(); r = act(b, 'see'); late(); r = act(b, 'see'); assert.equal(r.phase, 'over'); assert.equal(r.why, 'away'); assert.equal(r.winner, 1 - f);
});
await test('leaving gives the other player the game; a disagreement calls it off; sayings are few and far between', () => {
  const mk = () => { const a = run(`public.pool_open('A', ${E})`); return [a, run(`public.pool_join('${a.code}', 'B', ${E})`)]; }; let [a, b] = mk(); assert.equal(act(a, 'leave').ok, true); let r = act(b, 'see'); assert.deepEqual([r.phase, r.winner, r.why], ['over', 1, 'left']); assert.equal(act(b, 'again').phase, 'over', 'nobody to play'); act(b, 'leave'); assert.equal(q(`select count(*) from public.pool_rooms where code = '${a.code}'`), '0');
  [a, b] = mk(); assert.equal(act(b, 'void').phase, 'play', 'not before a shot'); act([a, b][b.turn], 'shot', { n: 0, a: [1000, 0], p: 90, next: 1 - b.turn, over: true, win: 0 }); r = act(b, 'void'); assert.deepEqual([r.phase, r.winner, r.why], ['over', null, 'void']);
  [a, b] = mk(); r = act(a, 'say', { x: 3 }); assert.deepEqual(r.says, [{ n: 1, k: 0, x: 3 }]); assert.equal(act(a, 'say', { x: 4 }).says.length, 1); assert.equal(act(b, 'say', { x: 99 }).says.length, 1);
});
await test('only whole numbers are ever kept, whatever is sent', () => {
  const a = run(`public.pool_open('A', ${E})`); const b = run(`public.pool_join('${a.code}', 'B', ${E})`); const me = [a, b][b.turn]; for (const x of [{ n: 0, a: ['1; drop table', 2], p: 50 }, { n: 0, a: [1.5, 2], p: 50 }, { n: 0, a: [1e300, 2], p: 50 }, { n: 0, a: [1, 2], p: 500 }, { n: 5, a: [1, 2], p: 50 }, { n: '0', a: [1, 2], p: 50 }, {}, [], 7]) assert.equal(act(me, 'shot', x).shots.length, 0, JSON.stringify(x));
  assert.deepEqual(act(me, 'shot', { n: 0, a: [1, 2], p: 50, s: ['x', 3], c: [1, null], evil: '<b>', next: 1 }).shots, [{ a: [1, 2], p: 50, s: [0, 3], c: null }]);
});
await test('Play now: two people looking meet, under birds’ names; a third waits; someone who closed the page is not waited for', () => {
  const a = run(`public.pool_match(${E})`); assert.equal(a.phase, 'lobby'); const b = run(`public.pool_match(${E})`); assert.equal(b.code, a.code); assert.equal(b.phase, 'play'); assert.notEqual(b.seats[0].name, b.seats[1].name); assert.match(b.seats[0].name, /^[A-Z][a-z]+ \d\d$/); const c = run(`public.pool_match(${E})`); assert.notEqual(c.code, a.code); assert.equal(c.phase, 'lobby'); assert.equal(run('public.pool_now()'), run('(select count(*) from public.pool_seats z join public.pool_rooms r using (code) where not gone and r.phase <> \'over\')'));
  q(`update public.pool_seats set seen_at = now() - interval '11 seconds' where code = '${c.code}'`); const d = run(`public.pool_match(${E})`); assert.notEqual(d.code, c.code); assert.equal(run(`public.pool_join('${d.code}', 'x', ${E})`).reason, 'none', 'a stranger’s table can’t be joined by its code');
});
await test('a stranger can’t read the rooms or call the inner parts', () => {
  for (const s of ['select * from public.pool_rooms', 'select token from public.pool_seats', 'select public.pool_new(1, false)', "select public.pool_begin(null, false)"]) assert.throws(() => q(`set role anon; ${s}`), /permission denied/); assert.doesNotThrow(() => q('set role anon; select public.pool_now()')); assert.equal(run("public.pool_do('AAAAA', gen_random_uuid(), 'see')").reason, 'none');
});
await test('the way back takes only the pool away', () => { q('\\i supabase/migrations/rollback/0084_pool_online_down.sql'); assert.equal(q("select count(*) from pg_proc where proname like 'pool\\_%'"), '0'); assert.ok(run('public.ludo_now()') >= 0); });
q(`drop database ${D}`, 'postgres'); if (bad) process.exitCode = 1; else console.log('pool online: ok');
