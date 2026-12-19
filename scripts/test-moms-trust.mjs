// Mom's Trust banner (owner, 2026-12-02: "mom trust ka banner home page pe chahiye alag se uper side"):
// its own band under the store circles, above Luxiyomart's.
//   node scripts/test-moms-trust.mjs
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { loadModule } from './catalogue-admin-harness.mjs';
import { sectionSpec } from '../src/lib/storefrontContent.js';
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); failed++; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const m = loadModule('src/lib/momsTrust.js', {});

test('five product photographs, each opening its product page; the button opens the Mom’s Trust category', () => {
  assert.deepEqual(m.MOMS_TRUST_TILES.map((t) => [t.label, t.href]), [
    ['Vitamin C Face Wash', '/product/moms-trust-rejuvenating-vitamin-c-face-wash'],
    ['Herbal Shampoo', '/product/moms-trust-herbal-shampoo'],
    ['Ayurvedic Hair Oil', '/product/moms-trust-ayurvedic-hair-oil'],
    ['Herbal Hair Mask', '/product/moms-trust-herbal-hair-mask'],
    ['Body Lotion', '/product/moms-trust-body-lotion'],
  ]);
  for (const t of m.MOMS_TRUST_TILES) {
    assert.match(t.image, /^\/img\/partners\/moms-trust\/[a-z-]+\.webp$/);
    assert.ok(statSync(new URL(`..${t.image}`, import.meta.url)).size < 80_000, t.image);
    assert.ok(t.alt.length > 30, 'a real description');
  }
  assert.equal(m.MOMS_TRUST.href, '/category/mom-trust');
  assert.match(read('src/components/MomsTrust.jsx'), /const to = s\.link \|\| MOMS_TRUST\.href;/);
});

test('the words name products only: no promise of what a product does, no price or offer', () => {
  const words = JSON.stringify(m.MOMS_TRUST_SECTION) + JSON.stringify(m.MOMS_TRUST_TILES.map(({ label, size, alt }) => ({ label, size, alt })));
  assert.doesNotMatch(words, /glow|hair ?fall|dandruff|cure|\bheal|treat|repair|whiten|fair|boost|free|mrp|% off|₹|premium|luxury|best/i);
});

test('high on the wellness homepage: under the store circles, above Luxiyomart; editable in Storefronts → Wellness', () => {
  const home = read('src/pages/Home.jsx');
  // 2026-12-19 rearrangement (owner-approved): the partner bands sit behind tabs in BrandSpotlight, under the brand carousel,
  // in the same order: Mom’s Trust, Luxiyomart, then SkinInspired & Holy Kitchen.
  assert.match(home, /<BrandCarousel \/>\n(?:[^\n]*\n){1,4}      <BrandSpotlight \/>/); // the new tie-ups band sits between them since 2026-12-19
  { const spot = readFileSync(new URL('../src/components/BrandSpotlight.jsx', import.meta.url), 'utf8'); const i = (x) => spot.indexOf(x); assert.ok(i('<MomsTrust />') > 0 && i('<MomsTrust />') < i('<Luxiyomart />') && i('<Luxiyomart />') < i('<NewBrands />')); }
  assert.deepEqual(Object.keys(sectionSpec('wellness', 'momsTrust').fields), ['hidden', 'eyebrow', 'title', 'text', 'cta', 'link']);
  assert.match(read('src/admin/storefrontSections.js'), /\{ path: 'momsTrust', defaults: MOMS_TRUST_SECTION \}/);
  assert.match(read('src/components/MomsTrust.jsx'), /useStorefrontSection\('wellness', 'momsTrust', MOMS_TRUST_SECTION\)/);
});

test('the look: a warm sand band, five in a row, on a phone one large and four two by two; square edges; only transform moves, and not for reduced motion', () => {
  const css = read('src/styles/v2-home.css');
  const block = css.slice(css.indexOf("/* ---- Mom's Trust (2026-12-02)"), css.indexOf('/* ---- Luxiyomart Health Care'));
  assert.ok(block.length > 500, 'the block sits just above Luxiyomart\'s rules');
  assert.match(block, /\.hx\.hx-mt \{[^}]*background: linear-gradient\(180deg, #FBF5EC 0%, #F1E3CF 100%\)/);
  assert.match(block, /\.hx-mt__grid \{[^}]*grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
  assert.match(block, /@media \(max-width: 899px\) \{[\s\S]*?\.hx-mt__grid \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);[\s\S]*?\.hx-mt__cell--lead \{ grid-column: 1 \/ -1; \}/);
  assert.doesNotMatch(block, /border-radius/);
  for (const [, body] of block.matchAll(/transition: ([^;]+);/g)) for (const part of body.replace(/\([^)]*\)/g, '()').split(',')) assert.match(part.trim(), /^none$|^(transform|background-color) /, part);
  assert.match(block, /@media \(prefers-reduced-motion: reduce\) \{\n  \.hx\.hx-mt \.hx-mt__tile, \.hx-mt__ph img, \.hx-mt__cta svg \{ transition: none; \}/);
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
