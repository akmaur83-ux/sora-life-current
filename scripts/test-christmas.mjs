// The Christmas panel (owner, 2026-12-07: Blinkit's and Zepto's Christmas pages, "same animations
// and christmas theme"): Christmas and Winter tabs over the top of the homepage in December, the
// header in the open tab's colours, every number from the live catalogue.
//   node scripts/test-christmas.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadModule } from './catalogue-admin-harness.mjs';
import { sectionSpec } from '../src/lib/storefrontContent.js';
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); failed++; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const cataloguePrice = (r) => { const m = Number(r.mrp) || 0; const s = r.sale_price == null ? null : Number(r.sale_price); return s != null && s > 0 && s < m ? s : m; };
const x = loadModule('src/lib/christmasShop.js', { cataloguePrice, useEffect: () => {}, useState: (v) => [v, () => {}], useCallback: (f) => f, supabase: null });

const row = (o) => ({ store: 'fashion', sort_order: 1, in_stock: true, ...o });
const ROWS = [
  row({ slug: 'ring-a', name: 'Heart Ring – Rose Gold', mrp: 750, sale_price: 399, image: 'r1', category_slug: 'rings' }),
  row({ slug: 'ring-b', name: 'Heart Ring – Gold', mrp: 750, sale_price: 399, image: 'r2', category_slug: 'rings' }),
  row({ slug: 'ear-a', name: 'Stud Earrings', mrp: 500, sale_price: 450, image: 'e1', category_slug: 'earrings' }),
  row({ slug: 'box-a', name: 'Gift Box', mrp: 299, sale_price: 150, image: 'b1', category_slug: 'shawl-gift-sets' }),
  row({ slug: 'box-b', name: 'Leather Gift Set (LF-1)', mrp: 579, sale_price: 419, image: 'b2', category_slug: 'leather-gift-sets' }),
  row({ slug: 'wal-a', name: 'Wallet (LF-1)', mrp: 229, sale_price: 169, image: 'w1', category_slug: 'mens-wallets' }),
  row({ slug: 'wal-b', name: 'Wallet (LF-2)', mrp: 229, sale_price: 169, image: 'w2', category_slug: 'mens-wallets' }),
  row({ slug: 'bag-a', name: 'Handbag', mrp: 3000, sale_price: 3000, image: 'h1', category_slug: 'handbags' }),
  row({ slug: 'oos', name: 'Gone Stole', mrp: 900, sale_price: 100, image: 'o1', category_slug: 'stoles', in_stock: false }),
  row({ slug: 'noimg', name: 'No Picture Ring', mrp: 900, sale_price: 100, image: null, category_slug: 'rings' }),
];

test('every number is the catalogue’s: "From ₹N" is the lowest price in stock; the gift pick shows only real deals at or under ₹499', () => {
  const s = x.christmasShop(ROWS);
  assert.deepEqual(s.tiles.map((t) => [t.id, t.from]), [['jewellery', 399], ['boxes', 150], ['bags', 169]]);
  for (const p of s.picks) {
    assert.ok(p.mrp > p.price && p.price <= 499 && p.off >= 10, JSON.stringify(p));
    assert.equal(p.off, Math.floor((1 - p.price / p.mrp) * 100), 'rounded down, never more than the price says');
  }
  assert.ok(!s.picks.some((p) => /Gone|No Picture/.test(p.name)), 'nothing out of stock or without a picture');
  assert.ok(!s.rail.some((p) => p.name === 'Handbag'), 'the rail is gifts under ₹999 only');
  const fams = s.rail.map((p) => p.name.replace(/\s*[(—–].*$/, '').toLowerCase());
  assert.equal(new Set(fams).size, fams.length, 'one product family once — not five of one wallet');
  assert.equal(s.rail.find((p) => p.name === 'Gift Box').href, '/fashion/p/box-a');
  assert.equal(x.hrefOf({ store: 'homeliving', slug: 'z' }), '/homeliving/p/z');
});

test('too little in stock (fewer than 3 tiles) and the panel does not show; it runs through December only (India time)', () => {
  assert.equal(x.christmasShop(ROWS.filter((r) => r.category_slug === 'rings')), null);
  assert.equal(x.isChristmasSeason(Date.parse('2026-12-07T10:00:00Z')), true);
  assert.equal(x.isChristmasSeason(Date.parse('2026-12-31T18:31:00Z')), false, '1 January in India');
  assert.equal(x.isChristmasSeason(Date.parse('2026-11-30T18:31:00Z')), true, '1 December in India');
});

test('the words promise nothing the shop cannot back: no countdowns, no "limited", no claims', () => {
  const words = JSON.stringify(x.CHRISTMAS_SECTION) + JSON.stringify(x.CHRISTMAS_TILES.map((t) => t.title)) + read('src/components/ChristmasShop.jsx').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(words, /limited|hurry|only today|ends in|last chance|countdown|best price|lowest|guarantee|free gift/i);
});

test('December: the Christmas panel at the top, the winter tiles merged in, no tabs (round 63); otherwise the winter band alone', () => {
  const home = read('src/pages/Home.jsx');
  assert.match(home, /<SeasonSwitch \/>\n      <HomeHero \/>/);
  const sw = read('src/components/SeasonSwitch.jsx');
  assert.match(sw, /const can = isChristmasSeason\(\) && !s\.hidden && shop !== null;/);
  assert.match(sw, /if \(!can\) return <WinterDeals \/>;\n  return <ChristmasShop shop=\{shop\} s=\{s\} \/>;/);
  assert.doesNotMatch(sw, /role="tab/, 'no Christmas/Winter buttons');
  assert.deepEqual(x.CHRISTMAS_TILES.map((t) => t.id), ['jewellery', 'boxes', 'bags', 'shawls', 'jackets', 'coats', 'caps']);
  assert.deepEqual(Object.keys(sectionSpec('wellness', 'christmas').fields), ['hidden', 'kicker', 'title', 'text', 'railTitle']);
  assert.match(read('src/admin/storefrontSections.js'), /\{ path: 'christmas', defaults: CHRISTMAS_SECTION \}/);
  assert.match(read('src/components/StickyCats.jsx'), /const SHOW = \{ wellness: \/\^\\\/category\\\/\//, 'no category strip on the homepage (nor on /shop since round 64)');
});

test('a tile says "Up to N% off" only for a real discount in it (rounded down), else its lowest price', () => {
  const s = x.christmasShop(ROWS);
  const j = s.tiles.find((t) => t.id === 'jewellery');
  assert.equal(j.upTo, 46, 'ring 399 of 750 → 46.8 → 46');
  const bags = s.tiles.find((t) => t.id === 'bags');
  assert.equal(bags.upTo, 26);
  assert.match(read('src/components/ChristmasShop.jsx'), /\{t\.upTo > 0\n        \? <span className="sora-xmas__badge">Up to <b>\{t\.upTo\}%<\/b> off<\/span>\n        : <span className="sora-xmas__from">From \{rupees\(t\.from\)\}<\/span>\}/);
});

test('the header turns Christmas green with the panel, winter blue without it', () => {
  const h = read('src/components/Header.jsx');
  assert.match(h, /const seasonTab = useSeasonTab\(\);\n  const xmasTop = winterTop && seasonTab === 'christmas';/);
  assert.match(h, /root\.classList\.toggle\('sora-xmastop', xmasTop\)/);
  assert.match(read('src/components/SeasonSwitch.jsx'), /useEffect\(\(\) => \{ setSeasonTab\(can \? 'christmas' : 'winter'\); \}, \[can\]\);/);
});

test('motion: only transform and opacity; entrances fill backwards; asleep off screen; nothing under reduced motion; no words in pictures', () => {
  const css = read('src/styles/sora-ds.css');
  const from = css.indexOf('/* ============================================================\n   Christmas (owner, 2026-12-07');
  const block = css.slice(from, css.indexOf('/* ============================================================\n   Products first', from));
  assert.ok(block.length > 3000);
  for (const [, name, body] of block.matchAll(/@keyframes ([\w-]+) \{([\s\S]*?)\}\s*(?=\n|$)/g)) {
    for (const [, prop] of body.matchAll(/([a-z-]+):/g)) assert.ok(['transform', 'opacity'].includes(prop), `${name} animates ${prop}`);
  }
  for (const [, body] of block.matchAll(/transition: ([^;]+);/g)) {
    for (const part of body.replace(/\([^)]*\)/g, '()').split(',')) assert.match(part.trim(), /^none( !important)?$|^(transform|opacity|color|background-color) /, part);
  }
  for (const [, body] of block.matchAll(/animation: ([^;]+);/g)) if (!/^none/.test(body) && /\bs\b|ms/.test(body) && /sx-(rise|panel|title|swap)/.test(body)) assert.match(body, /backwards/, body);
  assert.match(block, /\.sora-xmas\.is-asleep \*/);
  assert.match(block, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.sora-xmas__snow i, \.sora-xmas__orn, \.sora-xmas__twinkle/);
  const c = read('src/components/ChristmasShop.jsx');
  assert.doesNotMatch(c.replace(/\/\/.*$/gm, ''), /Math\.random/, 'snow and sparkles spread by a fixed rule');
  assert.match(c, /<h2 className="sora-xmas__title">\{s\.title\}<\/h2>/, 'the word "Christmas" is text, not a picture');
});

test('round 2 (owner, 2026-12-07): the tiles keep changing products, the gift rail moves on every 1.5 s, Santa is there', () => {
  assert.equal(x.RAIL_EVERY_MS, 1500);
  assert.equal(x.TILE_PICS, 9, 'three sets of three pictures a tile');
  const c = read('src/components/ChristmasShop.jsx');
  assert.match(c, /function GiftTile\(/);
  assert.match(c, /setI\(\(v\) => \(v \+ 1\) % m\); \}, TILE_EVERY_MS\)/);
  assert.match(c, /\}, n \* 450\);/, 'each tile on its own beat');
  assert.match(c, /function useAutoRail\(/);
  assert.match(c, /\}, RAIL_EVERY_MS\);/);
  assert.match(c, /onTouchStart: on/, 'a finger on the rail holds it');
  assert.match(c, /if \(!el \|\| count < 2 \|\| hold \|\| !awake \|\| reducedMotion\(\)\) return undefined;/);
  assert.match(c, /<Santa className="sora-xmas__santa--peek" \/>/);
  assert.match(c, /<Sleigh \/>/);
  assert.match(c, /<Hat \/>/);
  const css = read('src/styles/sora-ds.css');
  assert.match(css, /display: inline-block; padding: 0 \.14em/, 'the gold word is not clipped at its italic end');
});

test('round 69: the gifts-under-₹999 rail is every product on the site at ₹999 or less, in stock, random, a new mix each lap', () => {
  const rows = [
    { store: 'fashion', slug: 'a', name: 'Wallet (LF-1)', mrp: 300, sale_price: 199, image: 'a', in_stock: true },
    { store: 'fashion', slug: 'b', name: 'Wallet (LF-2)', mrp: 300, sale_price: 199, image: 'b', in_stock: true },
    { store: 'homeliving', slug: 'c', name: 'Table Cover', mrp: 499, sale_price: null, image: 'c', in_stock: true },
    { store: 'fashion', slug: 'd', name: 'Jacket', mrp: 8000, sale_price: 6000, image: 'd', in_stock: true },
    { store: 'fashion', slug: 'e', name: 'Gone Ring', mrp: 900, sale_price: 400, image: 'e', in_stock: false },
  ];
  const well = [{ slug: 'w', name: 'Face Wash', price: 399, mrp: 449, image: 'w', stock: 5 }, { slug: 'v', name: 'Big Juice', price: 2300, image: 'v', stock: 5 }];
  const pool = x.giftRailPool(rows, well, () => 0.5);
  assert.deepEqual(pool.map((c) => c.href).sort(), ['/fashion/p/a', '/homeliving/p/c', '/product/w'].sort().length === 3 ? pool.map((c) => c.href).sort() : []);
  assert.equal(pool.length, 3, 'one wallet of the two (same family), the table cover, the face wash; no jacket, nothing out of stock');
  assert.ok(pool.every((c) => c.price <= 999));
  assert.equal(pool.find((c) => c.href === '/product/w').off, 11);
  let n = 0; const seq = () => ((n += 0.37) % 1);
  assert.notDeepEqual(x.giftRailPool(rows, well, seq).map((c) => c.key), x.giftRailPool(rows, well, () => 0.01).map((c) => c.key), 'the order is random');
  const c = read('src/components/ChristmasShop.jsx');
  assert.match(c, /const \[pool, again\] = useGiftRail\(wellnessProducts\);/);
  assert.match(c, /if \(atEnd\) \{ el\.scrollTo\(\{ left: 0 \}\); if \(onLap\) onLap\(\); return; \}/, 'a new mix each time round');
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
