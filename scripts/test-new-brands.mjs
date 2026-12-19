// New brands band (owner, 2026-12-05: SkinInspired and Holy Kitchen added, then "homepage pe lga do"):
// one band under Luxiyomart's, a panel for each brand. The products themselves are rows in `products`
// (content_source 'skininspired' and 'holykitchen').
//   node scripts/test-new-brands.mjs
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { loadModule } from './catalogue-admin-harness.mjs';
import { sectionSpec } from '../src/lib/storefrontContent.js';
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); failed++; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const b = loadModule('src/lib/newBrands.js', {});

test('three photographs a panel, each opening its product page; the buttons open each brand through search', () => {
  assert.deepEqual(b.SKININSPIRED_TILES.map((t) => t.href), [
    '/product/skininspired-vitamin-c-serum', '/product/skininspired-niacinamide-serum', '/product/skininspired-kidscreen-sunscreen',
  ]);
  assert.deepEqual(b.HOLY_KITCHEN_TILES.map((t) => t.href), [
    '/product/holy-kitchen-gold-hing', '/product/holy-kitchen-hing-peda', '/product/holy-kitchen-digestive-combo',
  ]);
  for (const t of [...b.SKININSPIRED_TILES, ...b.HOLY_KITCHEN_TILES]) {
    assert.match(t.image, /^\/img\/partners\/(skininspired|holy-kitchen)\/[a-z-]+\.webp$/);
    assert.ok(statSync(new URL(`..${t.image}`, import.meta.url)).size < 100_000, t.image);
    assert.ok(t.alt.length > 30, 'a real description');
  }
  assert.equal(b.SKININSPIRED.href, '/shop?q=skininspired');
  assert.equal(b.HOLY_KITCHEN.href, '/shop?q=holy%20kitchen');
  assert.match(read('src/components/NewBrands.jsx'), /const to = s\.link \|\| brand\.href;/);
});

test('the words name products only: no promise of what a product does, no MRP or offer', () => {
  const words = JSON.stringify([b.SKININSPIRED_SECTION, b.HOLY_KITCHEN_SECTION]) + JSON.stringify([...b.SKININSPIRED_TILES, ...b.HOLY_KITCHEN_TILES].map(({ label, kind, alt }) => ({ label, kind, alt })));
  assert.doesNotMatch(words, /digest(ion|ive)|gut|acne|anti-?aging|wrinkle|brighten|glow|pigment|dermatolog|cure|\bheal|treat|immun|boost|free|mrp|% off|₹|premium|luxury|best/i);
});

test('under Luxiyomart’s band, above New Arrivals; each panel editable and hideable in Storefronts → Wellness', () => {
  const home = read('src/pages/Home.jsx');
  // 2026-12-19 rearrangement (owner-approved): the partner bands sit behind tabs in BrandSpotlight, under the brand carousel,
  // in the same order: Mom’s Trust, Luxiyomart, then SkinInspired & Holy Kitchen.
  assert.match(home, /<BrandCarousel \/>\n(?:[^\n]*\n){1,4}      <BrandSpotlight \/>/); // the new tie-ups band sits between them since 2026-12-19
  { const spot = readFileSync(new URL('../src/components/BrandSpotlight.jsx', import.meta.url), 'utf8'); const i = (x) => spot.indexOf(x); assert.ok(i('<MomsTrust />') > 0 && i('<MomsTrust />') < i('<Luxiyomart />') && i('<Luxiyomart />') < i('<NewBrands />')); }
  assert.ok(home.indexOf('<NewBrands />') < home.indexOf('<NewArrivals />'), 'above New Arrivals');
  for (const key of ['skinInspired', 'holyKitchen']) {
    assert.deepEqual(Object.keys(sectionSpec('wellness', key).fields), ['hidden', 'eyebrow', 'title', 'text', 'cta', 'link']);
    assert.match(read('src/admin/storefrontSections.js'), new RegExp(`\\{ path: '${key}', defaults: (SKININSPIRED|HOLY_KITCHEN)_SECTION \\}`));
  }
  const c = read('src/components/NewBrands.jsx');
  assert.match(c, /useStorefrontSection\('wellness', 'skinInspired', SKININSPIRED_SECTION\)/);
  assert.match(c, /useStorefrontSection\('wellness', 'holyKitchen', HOLY_KITCHEN_SECTION\)/);
  assert.match(c, /if \(!showSi && !showHk\) return null;/);
});

test('the look: two panels side by side, one above the other on a phone; square edges; only transform and background-color move, nothing under reduced motion', () => {
  const css = read('src/styles/v2-home.css');
  const block = css.slice(css.indexOf('/* ---- New brands (2026-12-05)'), css.indexOf('/* ---- New Arrivals (NewArrivals.jsx)'));
  assert.ok(block.length > 500, 'the block sits just above New Arrivals\' rules');
  assert.match(block, /\.hx-nb__wrap \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(block, /\.hx-nb__grid \{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(block, /@media \(max-width: 899px\) \{[\s\S]*?\.hx-nb__wrap \{ grid-template-columns: minmax\(0, 1fr\)/);
  assert.doesNotMatch(block, /border-radius|animation/);
  for (const [, body] of block.matchAll(/transition: ([^;]+);/g)) for (const part of body.replace(/\([^)]*\)/g, '()').split(',')) assert.match(part.trim(), /^none$|^(transform|background-color) /, part);
  assert.match(block, /@media \(prefers-reduced-motion: reduce\) \{\n  \.hx\.hx-nb \.hx-nb__tile, \.hx-nb__ph img, \.hx-nb__cta svg \{ transition: none; \}/);
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
