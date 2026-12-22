// SORA Store levels and decorations (0071, owner 2026-12-22): the names, the shopfront rules, the migration's shape and
// its rollback. With STORE_DECOR_PG=1 and a local Postgres you can reach as `psql`, it also runs the database test
// (scripts/pg/store-decor-test.sql) on a scratch database built from scripts/pg/store-decor-stubs.sql + 0062 + 0063 + 0071.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as d from '../src/lib/storeDecor.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  PASS  ${name}`); } catch (e) { failed += 1; console.log(`  FAIL  ${name}\n        ${e.message}`); }
}

const sql = read('supabase/migrations/0071_store_levels_decor.sql');
const down = read('supabase/migrations/rollback/0071_store_levels_decor_down.sql');

await test('four levels in English, in order', () => {
  assert.deepEqual(d.LEVELS.map((l) => l.name), ['Studio', 'Boutique', 'Maison', 'Flagship']);
  assert.equal(d.levelRank('maison'), 2); assert.equal(d.levelRank('nope'), 0); assert.equal(d.levelById('x').id, 'studio');
});

await test('every item in the migration has words in the browser, and every slot is known', () => {
  const ids = [...sql.matchAll(/\('([a-z]+_[a-z_]+)', '(level|sign|awning|drape|light|window|entrance|rare)'/g)].map((m) => m[1]);
  assert.ok(ids.length >= 15, `found ${ids.length}`);
  for (const id of ids) assert.ok(d.ITEM_NOTE[id], `no note for ${id}`);
});

await test('no Hindi names on the page', () => {
  const words = JSON.stringify([d.LEVELS, d.SLOTS, d.ITEM_NOTE, d.DECOR_REASON]).toLowerCase();
  for (const w of ['thela', 'dukaan', 'dukan', 'haveli', 'mahal']) assert.ok(!words.includes(w), w);
});

await test('shopfront shows only for stores past a plain Studio', () => {
  assert.equal(d.hasShopfront({ level: 'studio', decor: {} }), false);
  assert.equal(d.hasShopfront({ level: 'studio', decor: {}, window: [] }), false);
  assert.equal(d.hasShopfront({ level: 'boutique', decor: {} }), true);
  assert.equal(d.hasShopfront({ level: 'studio', decor: { sign: 'sign_brass' } }), true);
  assert.equal(d.hasShopfront(null), false);
  assert.deepEqual(d.cleanDecor({ sign: 'sign_brass', level: 'level_maison', drape: 5, x: 'y' }), { sign: 'sign_brass' });
});

await test('reasons read as plain sentences', () => {
  assert.match(d.decorReason('needs_items', { need: 8, have: 3 }), /Add 8 products.*you have 3/);
  assert.match(d.decorReason('level', { need: 'maison' }), /Maison/);
  assert.match(d.decorReason('balance'), /enough SORA Points/);
  assert.match(d.decorReason('weird'), /Try again/);
  assert.match(d.rareLastDay('2026-12-28'), /Sunday.*27.*December/);
});

await test('the migration adds a spend kind and leaves earning, checkout and prices alone', () => {
  assert.match(sql, /'join', 'bonus', 'adjust', 'redeem', 'refund', 'expire', 'decor'/);
  for (const f of ['points_quote', 'points_hold_for_order', 'points_settle_order', 'points_on_order_change', 'store_checkout_terms',
    'record_store_conversion', 'store_effective_markup', 'membership_activate', 'sora_points_adjust']) {
    assert.ok(!new RegExp(`function public\\.${f}\\b`).test(sql), `0071 must not redefine ${f}`);
  }
  assert.match(sql, /pg_advisory_xact_lock\(hashtext\('sora_points:' \|\| uid::text\)\)/, 'same lock as an order hold');
  assert.match(sql, /sora_points_member_active\(uid\)/, 'needs an active membership');
  assert.match(sql, /revoke all on public\.store_decor_items from anon, authenticated/);
  assert.match(sql, /revoke all on public\.creator_store_decor_owned from anon, authenticated/);
  assert.match(sql, /grant execute on function public\.store_public\(text\) to anon, authenticated/);
});

await test('rollback keeps balances: decor lines become adjust, then the check goes back', () => {
  assert.ok(down.indexOf("set kind = 'adjust' where kind = 'decor'") < down.indexOf('drop constraint if exists sora_points_ledger_kind_check'));
  for (const t of ['creator_store_decor_owned', 'store_decor_items']) assert.match(down, new RegExp(`drop table if exists public\\.${t}`));
  assert.match(down, /create or replace function public\.store_public/);
});

await test('pages: store page draws the shopfront; portal has the shopfront panel; wallet names the spend', () => {
  const page = read('src/pages/StorePage.jsx');
  assert.match(page, /hasShopfront\(store\)/); assert.match(page, /<StoreFacade /); assert.match(page, /In the window/);
  const portal = read('src/components/creator/CreatorStorePage.jsx');
  assert.match(portal, /<StoreAtelier /);
  const at = read('src/components/creator/StoreAtelier.jsx');
  assert.match(at, /can’t be used at checkout or given back/, 'asks before spending and says points do not come back');
  assert.match(read('src/components/MemberCard.jsx'), /decor: 'Spent on your SORA store'/);
  assert.match(read('src/admin/pages/Customers.jsx'), /decor: 'Spent on their SORA store'/);
});

if (process.env.STORE_DECOR_PG === '1') {
  await test('database behaviour (local Postgres)', () => {
    const db = 'store_decor_test';
    execFileSync('dropdb', ['--if-exists', db]); execFileSync('createdb', [db]);
    try {
      const out = execFileSync('psql', ['-q', '-v', 'ON_ERROR_STOP=1', '-d', db,
        '-f', 'scripts/pg/store-decor-stubs.sql', '-f', 'supabase/migrations/0062_creator_stores.sql', '-f', 'supabase/migrations/0063_wallet_records.sql',
        '-f', 'supabase/migrations/0071_store_levels_decor.sql', '-f', 'scripts/pg/store-decor-test.sql'], { cwd: new URL('..', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      assert.match(out, /ALL PASS/);
    } finally { execFileSync('dropdb', ['--if-exists', db]); }
  });
}

if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
console.log('\nall passed');
