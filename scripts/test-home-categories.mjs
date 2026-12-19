// Explore our categories (owner, 2026-12-18): arch-topped cards under the Christmas band.
//   node scripts/test-home-categories.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { loadModule } from './catalogue-admin-harness.mjs';
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); failed++; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const m = loadModule('src/components/HomeCategories.jsx', { Link: () => null });

test('eight cards: wellness, one merged personal care, clothing, and the rest; each opens a real page', () => {
  assert.deepEqual(m.HOME_CATEGORIES.map((c) => c.name), ['Wellness', 'Personal Care', 'Clothing', 'Supplements', 'Juices & Drinks', 'Leather Jackets', 'Home & Living', 'Jewellery']);
  const by = Object.fromEntries(m.HOME_CATEGORIES.map((c) => [c.slug, c.href]));
  assert.equal(by['personal-care'], '/shop?category=personal-care,skin-care,hair-care,bath-body', 'skin, hair, bath & body and personal care together');
  assert.equal(by.clothing, '/fashion');
  assert.equal(by.wellness, '/category/wellness');
  assert.equal(by['leather-jackets'], '/fashion/c/mens-leather-jackets');
  assert.equal(by.jewellery, '/fashion/jewellery');
  const app = read('src/App.jsx');
  for (const r of ['/shop', '/fashion', '/homeliving', '/category/:slug', '/categories']) assert.ok(app.includes(`path="${r}"`) || app.includes(`path="${r.slice(1)}"`), r);
  assert.match(read('src/lib/shopFilters.js'), /categories: validValues\(params\.get\('category'\), allowedCategories\)/, 'the shop reads a comma list of categories');
});
test('our own pictures, no words in them, every one described; the sprigs are decoration', () => {
  for (const c of m.HOME_CATEGORIES) {
    assert.ok(existsSync(new URL(`../public/img/home-cats/${c.slug}.webp`, import.meta.url)), c.slug);
    assert.ok(c.alt.length > 20, `${c.slug} has a description`);
  }
  assert.ok(existsSync(new URL('../public/img/home-cats/leaves.webp', import.meta.url)));
  const c = read('src/components/HomeCategories.jsx');
  assert.match(c, /className="hc-leaf hc-leaf--l" src=\{`\$\{IMG\}\/leaves\.webp`\} alt=""/);
});
test('on the homepage straight under the Christmas band, in place of the hero carousel', () => {
  const home = read('src/pages/Home.jsx');
  // 2026-12-19 rearrangement (owner-approved): the trust strip became the seals (HomeSeals) under the categories.
  assert.match(home, /<SeasonSwitch \/>\n      <HomeCategories \/>\n[^\n]*\n      <HomeSeals \/>/);
  assert.doesNotMatch(home, /<HomeHero \/>/);
});
test('dome tops that stay round (percent across, never 999px), four to a row, the phone page zoomed out', () => {
  const css = read('src/styles/sora-ds.css');
  assert.match(css, /\.hc-card \{[^}]*border-radius: 50% 50% 16px 16px \/ 50px 50px 16px 16px;/);
  assert.match(css, /\.hc-arch \{[^}]*border-radius: 50% 50% 10px 10px \/ 50% 50% 10px 10px;/);
  assert.match(css, /\.hc-grid \{[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/);
  assert.match(css, /@media \(max-width: 599px\) \{ \.v2-home \{ zoom: 0\.9; \} \}/);
  assert.doesNotMatch(css.slice(css.indexOf('Explore our categories (owner')), /border-radius: 999px 999px/);
});

test('2026-12-18: colourful bulbs, the subtitle gone, the heading lower; the product page opens on its picture', () => {
  const css = read('src/styles/sora-ds.css');
  for (const c of ['rgba(255, 70, 80, .85)', 'rgba(70, 235, 130, .8)', 'rgba(255, 215, 60, .85)', 'rgba(80, 180, 255, .85)']) assert.ok(css.includes(c), c);
  assert.doesNotMatch(read('src/components/WinterDeals.jsx'), /sora-winter__sub/);
  assert.match(css, /\.sora-winter \.sora-winter__head \{ position: relative; margin-top: 38px; \}/);
  assert.match(read('src/components/Header.jsx'), /gifts\\\/\?\$\|product\\\/\)\/\.test\(location\.pathname\) && <AnnouncementBar \/>/);
  assert.match(css, /\.v2-pdp-root \.pdp-strip \{ display: none; \}/);
  assert.match(css, /@media \(max-width: 899px\) \{\n  \.v2-pdp-root \.pdp-top \{ display: none; \}/);
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
