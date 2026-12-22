// Chirpy's Nest: daily missions, Seeds, the streak and the wardrobe (owner, 2026-12-22).
//   node scripts/test-chirpy-nest.mjs              CHIRPY_NEST_PG=1 also runs the database walk-through
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
let failed = 0;
const test = async (n, fn) => { try { await fn(); console.log(`  PASS  ${n}`); } catch (e) { console.log(`  FAIL  ${n}\n        ${e.message.split('\n')[0]}`); failed++; } };
const src = read('src/lib/chirpyNest.js').replace("import { useSyncExternalStore } from 'react';", '').replace("import { supabase } from './supabase.js';", 'const supabase = null; const useSyncExternalStore = () => null;');
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const N = await import(`data:text/javascript,${encodeURIComponent(src)}`);
const sql = read('supabase/migrations/0072_chirpy_nest.sql');

await test('"look at 3" counts different product pages, once each, for one day', () => {
  const m = new Map(); const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.equal(N.noteProduct('/shop', st, 'd1'), 0);
  assert.equal(N.noteProduct('/product/a', st, 'd1'), 1);
  assert.equal(N.noteProduct('/product/a/', st, 'd1'), 1);
  assert.equal(N.noteProduct('/fashion/p/a', st, 'd1'), 2);
  assert.equal(N.noteProduct('/homeliving/p/b', st, 'd1'), 3);
  assert.equal(N.noteProduct('/cart', st, 'd2'), 0);
});
await test('the day is India’s', () => {
  assert.equal(N.indiaDay(new Date('2026-12-22T18:29:00Z')), '2026-12-22');
  assert.equal(N.indiaDay(new Date('2026-12-22T18:31:00Z')), '2026-12-23');
});
await test('riddles: three options, a real answer; every page mission links to a real route', () => {
  for (const [q, o, a] of N.RIDDLES) { assert.ok(q && o.length === 3 && new Set(o).size === 3 && a >= 0 && a < 3, q); }
  const app = read('src/App.jsx');
  for (let i = 0; i < 9; i++) assert.ok(app.includes(`path="${N.storeOfDay(`2026-12-${21 + i}`)[0]}"`));
});
await test('every look sold has its three pictures, and the page and database agree on the list', () => {
  const ids = [...sql.matchAll(/^ {2}\('([a-z]+)',\s+'/gm)].map((m) => m[1]);
  assert.deepEqual([...ids].sort(), [...N.LOOKS].sort());
  for (const id of ids) for (const f of [N.lookStill(id), N.lookAnim(id, 'hover'), N.lookAnim(id, 'dance')]) assert.ok(existsSync(new URL(`..${f}`, import.meta.url)), f);
});
await test('honest by design: no paid reviews, no buying to earn, points only from a member’s full week', () => {
  assert.equal([...sql.matchAll(/insert into public\.sora_points_ledger/g)].length, 2);
  assert.match(sql, /if public\.sora_points_member_active\(uid\) then\s+pts := 10;/);
  assert.match(sql, /not public\.sora_points_member_active\(uid\) then return jsonb_build_object\('ok', false, 'reason', 'inactive'\)/);
  for (const m of ['feed', 'look3', 'riddle', 'store', 'wish']) assert.doesNotMatch(Object.values(N.missionInfo(m, '2026-12-22')).join(' '), /review|buy|order|hurry|last chance|lose/i);
  const page = read('src/pages/ChirpyNest.jsx');
  assert.match(page, /aren’t SORA Points or money/); assert.match(page, /can’t be used at checkout or given back/);
});
await test('locked down: tables closed, functions signed-in only', () => {
  assert.match(sql, /revoke all on public\.chirpy_looks, public\.chirpy_nests, public\.chirpy_days, public\.chirpy_owned from anon, authenticated/);
  assert.doesNotMatch(sql, /my_chirpy[^;]*to anon/);
});
await test('what he says after a mission', () => {
  const r = { ok: true, paid: 10, missions: ['a', 'b', 'c'], done: ['a'] };
  assert.equal(N.paidLine(r), '+10 Seeds! 2 more to go today.');
  assert.equal(N.paidLine({ ...r, paid: 0 }), null);
  assert.match(N.paidLine({ ...r, paid: 65, full: true, week: true, points_paid: 10 }), /\+65 Seeds and \+10 SORA Points/);
});
await test('growing up follows Seeds collected, never Seeds left; every stage has its picture', () => {
  const at = (n) => N.stageOf(n).id;
  assert.deepEqual([0, 1, 99, 100, 349, 350, 899, 900, 9999].map(at), ['egg', 'hatchling', 'hatchling', 'chick', 'chick', 'young', 'young', 'grown', 'grown']);
  assert.equal(N.stageOf(225).progress, 0.5); assert.equal(N.stageOf(900).next, null);
  for (const x of N.STAGES) assert.ok(existsSync(new URL(`..${N.stageStill(x.id)}`, import.meta.url)), x.id);
  assert.match(read('src/pages/ChirpyNest.jsx'), /stageOf\(guest \? 900 : nest\.earned\)/);
});
await test('the 3D loads only with his page, needs no WebAssembly, and his picture stands in without it', () => {
  const walk = (d) => readdirSync(new URL(`../${d}`, import.meta.url), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
  for (const f of walk('src').filter((x) => /\.jsx?$/.test(x) && !x.startsWith('src/chirpy3d/'))) assert.doesNotMatch(read(f), /^import [^;]*from ['"](three|[^'"]*chirpy3d)/m, f);
  const st = read('src/components/ChirpyStage.jsx');
  assert.match(st, /import\('\.\.\/chirpy3d\/scene\.js'\)/); assert.match(st, /prefers-reduced-motion/); assert.match(st, /onFail: fail/);
  for (const f of walk('src/chirpy3d')) assert.doesNotMatch(read(f), /WebAssembly\.|from ['"][^'"]*(meshopt_decoder|draco)/, f);
  for (const f of ['core', 'looks']) assert.ok(statSync(new URL(`../public/models/chirpy-${f}.glb`, import.meta.url)).size < 600_000);
});
await test('he is never hungry, ill or cross because someone stayed away', () => {
  assert.doesNotMatch(read('src/pages/ChirpyNest.jsx'), /starv|sick|bimar|you left|missed you|naraz|will die/i);
});
if (process.env.CHIRPY_NEST_PG === '1') {
  await test('database behaviour (local Postgres)', () => {
    const db = 'chirpy_nest_test'; execFileSync('dropdb', ['--if-exists', db]); execFileSync('createdb', [db]);
    try {
      const f = ['scripts/pg/store-decor-stubs.sql', ...['0062_creator_stores', '0063_wallet_records', '0071_store_levels_decor', '0072_chirpy_nest'].map((x) => `supabase/migrations/${x}.sql`), 'scripts/pg/chirpy-nest-test.sql'];
      assert.match(execFileSync('psql', ['-q', '-v', 'ON_ERROR_STOP=1', '-d', db, ...f.flatMap((x) => ['-f', x])], { cwd: new URL('..', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }), /CHIRPY NEST OK/);
    } finally { execFileSync('dropdb', ['--if-exists', db]); }
  });
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exitCode = failed ? 1 : 0;
