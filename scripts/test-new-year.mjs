// The New Year band (owner, 2026-12-27: "christmas theme hta ke ab new year theme bnao").
//   node scripts/test-new-year.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadModule } from './catalogue-admin-harness.mjs';
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message}`); failed++; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const isWinterSeason = (t) => { const m = Number(new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata', month: 'numeric' })); return [11, 12, 1, 2].includes(m); };
const ny = loadModule('src/lib/newYear.js', { isWinterSeason });
const T = (s) => Date.parse(s);

test('Christmas up to 25 Dec, New Year 26 Dec to 7 Jan, then no band (India time)', () => {
  const cases = [['2026-11-05T12:00:00+05:30', 'christmas'], ['2026-12-25T23:59:00+05:30', 'christmas'], ['2026-12-26T00:01:00+05:30', 'newyear'],
    ['2027-01-07T23:00:00+05:30', 'newyear'], ['2027-01-08T00:01:00+05:30', null], ['2027-02-10T10:00:00+05:30', null], ['2027-03-10T10:00:00+05:30', null]];
  for (const [d, want] of cases) assert.equal(ny.seasonBand(T(d)), want, d);
});
test('the off switch turns the New Year band off and Christmas does not come back', () => {
  const off = { ...ny.NEW_YEAR, on: false };
  assert.equal(ny.isNewYearSeason(T('2026-12-28T10:00:00+05:30'), off), false);
  assert.equal(ny.seasonBand(T('2026-12-28T10:00:00+05:30'), off), null);
});
test('the line counts down to midnight IST, then welcomes the year', () => {
  assert.equal(ny.newYearLine(T('2026-12-27T08:45:00+05:30')).text, '5 days to go');
  assert.equal(ny.newYearLine(T('2026-12-31T20:00:00+05:30')).text, '4 hours to go');
  assert.equal(ny.newYearLine(T('2026-12-31T23:30:00+05:30')).text, 'Under an hour to go');
  assert.equal(ny.newYearLine(T('2027-01-01T09:00:00+05:30')).kind, 'day');
  assert.equal(ny.newYearLine(T('2027-01-03T09:00:00+05:30')).kind, 'after');
});
test('homepage and header both follow seasonBand; the band rests and respects reduced motion', () => {
  assert.match(read('src/components/SeasonSwitch.jsx'), /seasonBand\(\)/);
  assert.match(read('src/components/Header.jsx'), /sora-nytop/);
  const css = read('src/styles/new-year.css');
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /is-asleep/);
  assert.match(read('build/build-css.mjs'), /new-year\.css/);
});
const cataloguePrice = (r) => { const m = Number(r.mrp); const s2 = r.sale_price == null ? null : Number(r.sale_price); return s2 != null && s2 > 0 && s2 < m ? s2 : m; };
const nd = loadModule('src/lib/newYearDeals.js', { useEffect: () => {}, useState: (v) => [v, () => {}], supabase: null, cataloguePrice });
const fr = (slug, cat, mrp, sale) => ({ slug, name: `${slug} - Black`, mrp, sale_price: sale, image: `https://cdn/${slug}.jpg`, category_slug: cat });
const wr = (slug, brand, mrp, sale, extra = {}) => ({ slug, name: slug, brand, category: 'wellness', image_url: `https://cdn/${slug}.jpg`, original_price: mrp, sale_price: sale, ...extra });
const F = [fr('s1', 'suits-dress-materials', 2000, 1000), fr('s2', 'suits-dress-materials', 1500, null), fr('w1', 'womens-shawls', 2000, 1500), fr('m1', 'mens-shawls', 1800, 900),
  fr('j1', 'mens-leather-jackets', 9000, 4500), fr('j2', 'womens-leather-jackets', 8000, 6000), fr('c1', 'mens-leather-coats', 9000, 8000)];
const Wl = [wr('b1', 'Biosash', 300, null), wr('b2', 'Biosash', 500, 450), wr('a1', 'Atomy', 900, null), wr('a2', 'Atomy', 1200, null), wr('t1', '', 300, 250, { name: "Mom's Trust Face Wash" }), wr('t2', '', 400, null, { name: "Mom's Trust Hair Oil" })];
test('category tiles in the owner\'s order: BioSash, Atomy, Suits, Shawls, Leather jackets, Mom\'s Trust', () => {
  const t = nd.buildNYCategories(F, Wl, 7);
  assert.deepEqual(t.map((c) => c.id), ['biosash', 'atomy', 'suits', 'shawls', 'jackets', 'momstrust'], 'a category with fewer than two products is left out (coats has one)');
});
test('shawls hold men\'s and women\'s together; jackets both too; prices are the products\' own', () => {
  const t = nd.buildNYCategories(F, Wl, 7); const sh = t.find((c) => c.id === 'shawls');
  assert.deepEqual(sh.items.map((p) => p.href).sort(), ['/fashion/p/m1', '/fashion/p/w1']);
  assert.equal(sh.upTo, 50);
  const suit = t.find((c) => c.id === 'suits').items.find((p) => p.href.endsWith('s2'));
  assert.equal(suit.price, 1500); assert.equal(suit.off, 0, 'no sale price: no saving shown');
  const b = t.find((c) => c.id === 'biosash').items.find((p) => p.href === '/product/b2');
  assert.equal(b.price, 450); assert.equal(b.off, 10);
});
test('the order inside a tile changes with the visit\'s seed, and turns every 2 s', () => {
  const many = Array.from({ length: 10 }, (_, k) => fr(`x${k}`, 'suits-dress-materials', 1000, 900));
  const a = nd.buildNYCategories(many, [], 1)[0].items.map((p) => p.href).join(); const b = nd.buildNYCategories(many, [], 99)[0].items.map((p) => p.href).join();
  assert.notEqual(a, b); assert.equal(nd.NY_TURN_MS, 2000);
});
test('each fashion tile is read in its own query, so the 1,000-row cap cannot squeeze categories out', () => {
  const src = read('src/lib/newYearDeals.js');
  assert.match(src, /groups\.map\(fashionTile\)/);
  assert.ok(nd.NY_FASHION_PER_QUERY <= 1000 && nd.NY_FASHION_PER_QUERY >= nd.NY_PER_TILE);
  assert.doesNotMatch(src, /limit\(2000\)/);
});
if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
console.log('\nall passed');
