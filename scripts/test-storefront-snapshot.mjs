// The storefront's first data from the CDN, and the admin stock fix (owner, 2026-12-22: "do these all five").
//   node scripts/test-storefront-snapshot.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { storefrontSnapshot, snapshotHandler, SNAPSHOT_READS } from '../api/_lib/storefrontSnapshot.js';
import { validSnapshot, snapshotIsOld, fetchSnapshot, wantsSnapshot } from '../src/lib/storefrontSnapshot.js';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
let failed = 0;
const test = async (n, fn) => { try { await fn(); console.log(`  PASS  ${n}`); } catch (e) { console.log(`  FAIL  ${n}\n        ${e.message.split('\n')[0]}`); failed++; } };
const answer = (rows, ok = true) => async () => ({ ok, status: ok ? 200 : 500, json: async () => rows });
const resMock = () => { const r = { h: {} }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; r.end = () => r; r.setHeader = (k, v) => { r.h[k] = v; }; return r; };

await test('server: public key only, active rows only, public settings only; any failed read fails the whole answer', async () => {
  const seen = [];
  const s = await storefrontSnapshot({ url: 'https://x', key: 'pub', fetchImpl: async (u, o) => { seen.push([u, o.headers.apikey]); return { ok: true, json: async () => [{ id: 1 }] }; } });
  assert.ok(validSnapshot(s)); assert.equal(seen.length, 6); assert.ok(seen.every(([, k]) => k === 'pub'));
  assert.match(SNAPSHOT_READS.products, /is_active=eq\.true/);
  assert.match(SNAPSHOT_READS.settings, /key=in\.\(branding,announcement,contact,homepage,storefront_theme\)/);
  assert.doesNotMatch(read('api/_lib/storefrontSnapshot.js'), /SERVICE_ROLE/);
  await assert.rejects(storefrontSnapshot({ url: 'https://x', key: 'k', fetchImpl: answer([], false) }));
  await assert.rejects(storefrontSnapshot({ url: 'https://x', key: 'k', fetchImpl: answer([]) }), /no products/);
});
await test('server: a failure is a 503 the edge must not keep; writes refused', async () => {
  const saved = { ...process.env }; for (const k of ['VITE_SUPABASE_URL', 'SUPABASE_URL']) delete process.env[k];
  const err = console.error; console.error = () => {};
  const r = resMock(); await snapshotHandler({ method: 'GET' }, r); console.error = err; Object.assign(process.env, saved);
  assert.equal(r.code, 503); assert.equal(r.h['Cache-Control'], 'no-store');
  const p = resMock(); await snapshotHandler({ method: 'POST' }, p); assert.equal(p.code, 405);
});
await test('browser: bad or missing answers become null; old copies are re-read; admin and drafts skip it', async () => {
  assert.equal(await fetchSnapshot({ fetchImpl: answer({}) }), null);
  assert.equal(await fetchSnapshot({ fetchImpl: async () => { throw new Error('x'); } }), null);
  assert.equal(await fetchSnapshot({ fetchImpl: answer(null, false) }), null);
  const now = Date.parse('2026-12-22T10:00:00Z');
  assert.equal(snapshotIsOld({ at: '2026-12-22T09:59:00Z' }, now), false);
  assert.equal(snapshotIsOld({ at: '2026-12-22T09:50:00Z' }, now), true);
  assert.equal(snapshotIsOld({}, now), true);
  assert.equal(wantsSnapshot({ pathname: '/', search: '' }), true);
  assert.equal(wantsSnapshot({ pathname: '/admin/orders', search: '' }), false);
  assert.equal(wantsSnapshot({ pathname: '/', search: '?preview=draft' }), false);
});
await test('wiring: rewrite, preload, direct reads kept as the fallback', () => {
  assert.ok(JSON.parse(read('vercel.json')).rewrites.some((r) => r.source === '/api/storefront' && r.destination === '/api/sitemap?feed=storefront'));
  assert.match(read('index.html'), /rel="preload" as="fetch" href="\/api\/storefront" crossorigin/);
  assert.match(read('src/main.jsx'), /snap \? snapshotToPublicData\(snap\) : await readPublicData\(\)/);
});
await test('admin: wellness stock is yes/no in the database, so it is never compared with a number', () => {
  for (const f of ['Dashboard', 'Insights']) {
    const s = read(`src/admin/pages/${f}.jsx`);
    assert.match(s, /from\('products'\)[^\n]*\.eq\('stock', false\)/, f);
    assert.doesNotMatch(s, /from\('products'\)[^\n]*lte\('stock'/, f);
  }
});
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exitCode = failed ? 1 : 0;
