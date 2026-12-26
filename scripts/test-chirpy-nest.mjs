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
await test('every look sold has its picture, and the page and database agree on the list', () => {
  const ids = [...sql.matchAll(/^ {2}\('([a-z]+)',\s+'/gm), ...read('supabase/migrations/0073_chirpy_home.sql').matchAll(/^ {2}\('([a-z]+)',\s+'[^']+',\s+'look'/gm)].map((m) => m[1]);
  assert.deepEqual([...ids].sort(), [...N.LOOKS].sort());
  for (const id of ids) for (const f of [N.lookStill(id)]) assert.ok(existsSync(new URL(`..${f}`, import.meta.url)), f);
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
  for (const f of walk('src').filter((x) => /\.jsx?$/.test(x) && !x.startsWith('src/chirpy3d/') && !/^src\/(games\/|pages\/LudoGame)/.test(x))) assert.doesNotMatch(read(f), /^import [^;]*from ['"](three|[^'"]*chirpy3d)/m, f);
  const st = read('src/components/ChirpyStage.jsx');
  assert.match(st, /import\('\.\.\/chirpy3d\/scene\.js'\)/); assert.match(st, /prefers-reduced-motion/); assert.match(st, /onFail: fail/);
  for (const f of walk('src/chirpy3d')) assert.doesNotMatch(read(f), /WebAssembly\.|from ['"][^'"]*(meshopt_decoder|draco)/, f);
  for (const [f, max] of [['core', 4e5], ['looks', 1.5e6], ['home', 1e6]]) assert.ok(statSync(new URL(`../public/models/chirpy-${f}.glb`, import.meta.url)).size < max, f);
});
await test('every dance, trick and mood on the page can be moved and heard; every piece of his home has a picture', () => {
  const page = read('src/pages/ChirpyNest.jsx'); const more = page.slice(page.indexOf('const MORE'), page.indexOf('const Coin')); const part = (k) => [...more.slice(more.indexOf(`${k}: [`)).split('\n')[0].matchAll(/\['([a-z]+)', '/g)].map((m) => m[1]);
  const motion = read('src/chirpy3d/motion.js'); const cut = motion.indexOf('export const MOODS'); const sound = read('src/chirpy3d/sound.js'); const has = (src, id) => new RegExp(`^  ${id}[(:]`, 'm').test(src);
  assert.equal(part('dances').length, 6); assert.ok(part('moods').length >= 10);
  for (const id of [...part('dances'), ...part('tricks')]) { assert.ok(has(motion.slice(0, cut), id), `move ${id}`); assert.ok(has(sound, id), `sound ${id}`); }
  for (const id of part('moods')) { assert.ok(has(motion.slice(cut), id), `mood ${id}`); assert.ok(has(sound, id), `sound ${id}`); }
  assert.doesNotMatch(sound, /fetch\(|new Audio\(|\.mp3|\.wav/);
  const ids = Object.values(N.HOME).flatMap((h) => h.ids); const sql2 = read('supabase/migrations/0073_chirpy_home.sql');
  const sold = [...sql2.matchAll(/^ {2}\('([a-z]+)',\s+'[^']+',\s+'(place|nest|left|right|hang|rug)'/gm)].map((m) => [m[1], m[2]]);
  assert.deepEqual(sold.map((x) => x[0]).sort(), [...ids].sort()); for (const [id, slot] of sold) assert.ok(N.HOME[slot].ids.includes(id), id);
  for (const id of ids) for (const f of N.HOME.place.ids.includes(id) ? [N.placeSrc(id), N.placeSrc(id, true)] : [N.thingStill(id)]) assert.ok(existsSync(new URL(`..${f}`, import.meta.url)), f);
  assert.deepEqual(N.knownHome({ place: 'palace', nest: 'palace', x: 1 }), { place: 'palace' });
});
await test('his films: every feeling he can have on the site exists, in every outfit, at the right length', async () => {
  const F = await import(`data:text/javascript,${encodeURIComponent(read('src/lib/chirpyFilm.js').replace("import { LOOKS } from './chirpyNest.js';", `const LOOKS = ${JSON.stringify(N.LOOKS)};`))}`);
  for (const id of new Set(Object.values(F.REACTS).flatMap((r) => r[0]))) { assert.ok(F.FILMS[id], id); for (const look of [null, ...N.LOOKS]) assert.ok(existsSync(new URL(`..${F.film(id, look).src.split('?')[0]}`, import.meta.url)), F.film(id, look).src); }
  const size = (f) => { const b = readFileSync(new URL(`..${f}`, import.meta.url)); const i = b.indexOf('VP8X'); return [b.readUIntLE(i + 12, 3) + 1, b.readUIntLE(i + 15, 3) + 1]; };
  for (const id of Object.keys(F.FILMS)) { const f = F.film(id, null); assert.deepEqual(size(f.src.split('?')[0]), [320, 320 * f.frames], id); }
  for (const [k, r] of Object.entries(F.REACTS)) assert.doesNotMatch((r[1] || []).join(' '), /hurry|last chance|khatam hone|sirf aaj|please buy|kharido|bura laga/i, k);
  assert.equal(F.toastReact({ kind: 'cart', message: 'Added to cart' }), 'cart_add'); assert.equal(F.toastReact({ kind: 'wish', message: 'Removed from wishlist' }), 'wish_remove'); assert.equal(F.toastReact({ kind: 'cart', message: 'Please choose a size first.' }), 'choose');
  const L = (...q) => q.map(([key, qty]) => ({ key, qty })); assert.equal(F.cartChange(null, L(['a', 1])), null); assert.equal(F.cartChange(L(['a', 1]), []), 'cart_remove'); assert.equal(F.cartChange(L(['a', 1]), L(['a', 2])), 'cart_more'); assert.equal(F.cartChange(L(['a', 2]), L(['a', 1])), 'cart_less'); assert.equal(F.cartChange(L(['a', 1]), L(['a', 1], ['b', 1])), null);
  for (let i = 0; i < 30; i++) assert.notEqual(F.react('cart_add', 'flip').feel, 'flip'); assert.equal(F.reactFor('/product/x'), 'product'); assert.equal(F.reactFor('/shop'), null);
});
await test('his picks: things that can be bought, at their price, with the checkout’s own points sum', async () => {
  const P = await import(`data:text/javascript,${encodeURIComponent(read('src/lib/chirpyPicks.js').replace(/^import .*products.js';$/m, 'const isPurchasable = (p) => p.price > 0;').replace(/^import .*membership.js';$/m, 'const pointsSplit = (t, b) => { const points = Math.min(Math.floor(t * 30 / 100), b); return { points, cash: t - points }; };'))}`);
  const mk = (id, x = {}) => ({ id, slug: `s${id}`, image: 'i', stock: 5, price: 100, category: `c${id % 5}`, ...x }); const list = [...Array(40)].map((_, i) => mk(i)).concat([mk(90, { stock: 0 }), mk(91, { price: 0 }), mk(92, { priceVerified: false }), mk(93, { variants: [1] }), mk(94, { image: '' })]);
  const a = P.chirpyPicks(list, { seed: 'd1' }); assert.equal(a.length, 6); assert.ok(a.every((p) => p.id < 90)); assert.deepEqual(a, P.chirpyPicks(list, { seed: 'd1' })); assert.notDeepEqual(a, P.chirpyPicks(list, { seed: 'd2' }));
  const by = {}; for (const p of a) by[p.category] = (by[p.category] || 0) + 1; assert.ok(Math.max(...Object.values(by)) <= 2); assert.deepEqual(P.withPoints(1000, 120), { off: 120, pay: 880 }); assert.deepEqual(P.withPoints(1000), { off: 300, pay: 700 });
  assert.doesNotMatch(P.PICK_LINES.join(' '), /cure|heal|weight|skin problem|doctor|guarantee/i);
});
await test('he makes no sound unless someone does something with him, and the little one in the corner is silent', () => {
  const sound = read('src/chirpy3d/sound.js'); assert.doesNotMatch(sound, /setInterval|ambien|startAir/i); const d = read('src/components/ChirpyBuddy.jsx');
  assert.doesNotMatch(d, /sound\.js|sayLine|chirpy3d/); assert.match(d, /<ChirpyFilm/); assert.match(read('src/components/Footer.jsx'), /<ChirpyBuddy \/>/); assert.match(d, /lazy\(\(\) => import\('\.\/ChirpyPop\.jsx'\)\)/); assert.ok(!existsSync(new URL('../src/components/ChirpyDoor.jsx', import.meta.url)), 'the bare tab is gone');
});
await test('points are spent only at the price shown, and only the owner sets prices', () => {
  const sql2 = read('supabase/migrations/0073_chirpy_home.sql'); assert.match(sql2, /p_expect <> price then return/); assert.equal([...sql2.matchAll(/if not public\.is_sora_admin\(\) then raise exception/g)].length, 2);
  assert.match(read('src/lib/chirpyNest.js'), /p_expect: price/); assert.match(read('src/pages/ChirpyNest.jsx'), /can’t be used at checkout or given back/);
});
await test('he is never hungry, ill or cross because someone stayed away', () => {
  assert.doesNotMatch(read('src/pages/ChirpyNest.jsx'), /starv|sick|bimar|you left|missed you|naraz|will die/i);
});
if (process.env.CHIRPY_NEST_PG === '1') {
  await test('database behaviour (local Postgres)', () => {
    const db = 'chirpy_nest_test'; execFileSync('dropdb', ['--if-exists', db]); execFileSync('createdb', [db]);
    try {
      const f = ['scripts/pg/store-decor-stubs.sql', ...['0062_creator_stores', '0063_wallet_records', '0071_store_levels_decor', '0072_chirpy_nest'].map((x) => `supabase/migrations/${x}.sql`), 'scripts/pg/chirpy-nest-test.sql', 'supabase/migrations/0073_chirpy_home.sql', 'scripts/pg/chirpy-home-test.sql', 'supabase/migrations/rollback/0073_chirpy_home_down.sql', 'supabase/migrations/0073_chirpy_home.sql'];
      assert.match(execFileSync('psql', ['-q', '-v', 'ON_ERROR_STOP=1', '-d', db, ...f.flatMap((x) => ['-f', x])], { cwd: new URL('..', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }), /CHIRPY NEST OK[\s\S]*CHIRPY HOME OK/);
    } finally { execFileSync('dropdb', ['--if-exists', db]); }
  });
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exitCode = failed ? 1 : 0;
