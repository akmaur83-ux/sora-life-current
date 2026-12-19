// Luxiyomart Health Care (owner, 2026-11-30: "luxiyomart.in isko bhi lgao", then "iski homepage pe thoda
// uper bnner lga do or new arrivals mein bhi"): the homepage banner under the store circles.
// The ten products themselves are rows in `products` (content_source 'luxiyomart'); four are flagged new.
//   node scripts/test-luxiyomart.mjs
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { loadModule } from './catalogue-admin-harness.mjs';
import { sectionSpec } from '../src/lib/storefrontContent.js';
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); failed++; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const l = loadModule('src/lib/luxiyomart.js', {});

test('four product photographs, each opening its product page; the button opens every Luxiyomart product', () => {
  assert.deepEqual(l.LUXIYOMART_TILES.map((t) => [t.label, t.href]), [
    ['Vitronex Tablet', '/product/luxiyomart-vitronex'],
    ['Flexonex Tablet', '/product/luxiyomart-flexonex'],
    ['Amlovaan Churna', '/product/luxiyomart-amlovaan-churna'],
    ['Ortho Relief Tel', '/product/luxiyomart-joint-care-combo'],
  ]);
  for (const t of l.LUXIYOMART_TILES) {
    assert.match(t.image, /^\/img\/partners\/luxiyomart\/[a-z-]+\.webp$/);
    assert.ok(statSync(new URL(`..${t.image}`, import.meta.url)).size < 80_000, t.image);
    assert.ok(t.alt.length > 30, 'a real description');
  }
  assert.equal(l.LUXIYOMART.href, '/shop?q=luxiyomart');
  assert.match(read('src/components/Luxiyomart.jsx'), /const to = s\.link \|\| LUXIYOMART\.href;/);
});

test('the words name products only: no disease, no promise of what a product does, no MRP or offer', () => {
  const words = JSON.stringify(l.LUXIYOMART_SECTION) + JSON.stringify(l.LUXIYOMART_TILES.map(({ label, kind, alt }) => ({ label, kind, alt })));
  assert.doesNotMatch(words, /diabet|sugar|blood pressure|\bbp\b|piles|bavaseer|pain|relief from|cure|\bheal(s|ing)?\b|treat|immun|boost|free|mrp|% off|₹|premium|luxury/i);
});

test('high on the wellness homepage, under the store circles (Mom’s Trust between them since 2026-12-02); editable in Storefronts → Wellness', () => {
  const home = read('src/pages/Home.jsx');
  // 2026-12-19 rearrangement (owner-approved): the partner bands sit behind tabs in BrandSpotlight, under the brand carousel,
  // in the same order: Mom’s Trust, Luxiyomart, then SkinInspired & Holy Kitchen.
  assert.match(home, /<BrandCarousel \/>\n(?:[^\n]*\n){1,4}      <BrandSpotlight \/>/); // the new tie-ups band sits between them since 2026-12-19
  { const spot = readFileSync(new URL('../src/components/BrandSpotlight.jsx', import.meta.url), 'utf8'); const i = (x) => spot.indexOf(x); assert.ok(i('<MomsTrust />') > 0 && i('<MomsTrust />') < i('<Luxiyomart />') && i('<Luxiyomart />') < i('<NewBrands />')); }
  assert.ok(home.indexOf('<Luxiyomart />') < home.indexOf('<NewArrivals />'), 'above New Arrivals');
  assert.deepEqual(Object.keys(sectionSpec('wellness', 'luxiyomart').fields), ['hidden', 'eyebrow', 'title', 'text', 'cta', 'link']);
  assert.match(read('src/admin/storefrontSections.js'), /\{ path: 'luxiyomart', defaults: LUXIYOMART_SECTION \}/);
  assert.match(read('src/components/Luxiyomart.jsx'), /useStorefrontSection\('wellness', 'luxiyomart', LUXIYOMART_SECTION\)/);
});

test('the look: a deep herbal-green band, words left and four photographs right, two by two on a phone; square edges; only transform moves, and not for reduced motion', () => {
  const css = read('src/styles/v2-home.css');
  const block = css.slice(css.indexOf('/* ---- Luxiyomart Health Care'), css.indexOf('/* ---- New Arrivals (NewArrivals.jsx)'));
  assert.ok(block.length > 500, 'the block sits just above New Arrivals\' rules');
  assert.match(block, /\.hx\.hx-lx \{[^}]*background: radial-gradient\(120% 140% at 0% 0%, #2B5A41 0%, #173D2C 46%, #0F2C20 100%\)/);
  assert.match(block, /\.hx-lx__grid \{[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(block, /@media \(max-width: 899px\) \{[\s\S]*?\.hx-lx__grid \{ order: 5; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.doesNotMatch(block, /border-radius/);
  for (const [, body] of block.matchAll(/transition: ([^;]+);/g)) for (const part of body.replace(/\([^)]*\)/g, '()').split(',')) assert.match(part.trim(), /^none$|^(transform|background-color) /, part);
  assert.match(block, /@media \(prefers-reduced-motion: reduce\) \{\n  \.hx\.hx-lx \.hx-lx__tile, \.hx-lx__ph img, \.hx-lx__cta svg \{ transition: none; \}/);
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
