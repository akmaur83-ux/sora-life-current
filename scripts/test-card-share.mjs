// Sharing the member card (0087, owner 2026-12-26): node scripts/test-card-share.mjs. The database's rules: scripts/pg/card-share-test.sql.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { withCardHead, CARD_TIERS } from '../api/_lib/share.js';
import { network, isBot, cardOpen } from '../api/_lib/cardOpen.js';
import { CARD_FILMS, cardFilmFiles } from '../src/lib/cardFilm/films.js';
let passed = 0, failed = 0; const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const test = async (n, fn) => { try { await fn(); console.log(`  PASS  ${n}`); passed++; } catch (e) { console.log(`  FAIL  ${n}\n        ${e.message}`); failed++; } };
const html = read('index.html');
await test('the link preview says who and which card, escaped, out of search; an unknown card leaves the page alone', () => {
  const out = withCardHead(html, { ok: true, tier: 'royal', card_name: '<b>Aanya "A" Sharma' }, 'k7m2x9pa');
  assert.match(out, /<title>&lt;b&gt;Aanya is a SORA Ruby member<\/title>|<title>Aanya is a SORA Ruby member<\/title>/); assert.ok(!out.includes('<b>Aanya')); assert.match(out, /name="robots" content="noindex"/); assert.match(out, /og-royal\.jpg/);
  assert.equal((out.match(/property="og:title"/g) || []).length, 1); assert.equal(withCardHead(html, { ok: false }, 'x'), html); assert.equal(withCardHead(html, { ok: true, tier: 'constructor', card_name: 'x' }, 'x'), html);
});
await test('every tier has its film, sound, card and link picture', () => { for (const t of Object.keys(CARD_TIERS)) { const f = CARD_FILMS[t]; assert.ok(f, t); for (const p of [...Object.values(cardFilmFiles(t)), f.plate, `/public/img/share/og-${t}.jpg`]) assert.ok(existsSync(new URL(`..${p}`, import.meta.url)), p); } });
await test('one home is one network; robots and link previews are not people', () => {
  assert.equal(network('2409:4050:2e0a:1b2c:aaaa::1'), network('2409:4050:2e0a:1b2c:ffff:1:2:3')); assert.notEqual(network('2409:4050:2e0a:1b2c::1'), network('2409:4050:2e0a:1b2d::1')); assert.equal(network('::ffff:1.2.3.4'), '1.2.3.4');
  assert.ok(isBot('WhatsApp/2.23.20.0')); assert.ok(isBot('facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)')); assert.ok(isBot('')); assert.ok(!isBot('Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36'));
});
await test('the server sends hashes, never an address, and says the same thing whatever happened', async () => {
  const calls = []; const real = globalThis.fetch; globalThis.fetch = async (u, o) => { calls.push([String(u), o?.body]); return new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } }); };
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } }; const ua = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/143.0 Mobile';
  const sb = { url: 'https://x.supabase.co', serviceKey: 'svc', configured: true }; const body = { card: 'k7m2x9pa', visitorId: '3f0f2b4e-1111-4222-8333-444455556666' };
  await cardOpen({ headers: { 'user-agent': ua, 'x-forwarded-for': '49.36.1.2' } }, res, body, sb); globalThis.fetch = real;
  const c = calls.find(([u]) => u.includes('card_share_open')); assert.ok(c); assert.ok(!c[1].includes('49.36.1.2') && !c[1].includes(body.visitorId)); assert.deepEqual(res.body, { ok: true });
  await cardOpen({ headers: {} }, res, { card: "x'; drop", visitorId: 'a' }, sb); assert.equal(res.code, 400);
});
await test('the film never carries points or dates; the link opens before the app does', () => {
  const d = read('src/lib/cardFilm/draw.js'); assert.ok(!/expires|points\b(?!,)/.test(d.replace(/^\/\/.*$/gm, ''))); assert.ok(!/points|expires/.test(read('src/lib/cardFilm/make.js').replace(/^\/\/.*$/gm, '')));
  const v = JSON.parse(read('vercel.json')).rewrites.map((r) => r.source); assert.ok(v.indexOf('/card/:code') >= 0 && v.indexOf('/card/:code') < v.indexOf('/((?!api/).*)')); assert.match(read('src/App.jsx'), /path="\/card\/:code"/);
});
console.log(`\n${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
