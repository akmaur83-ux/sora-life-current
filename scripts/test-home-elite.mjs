// The elite homepage (owner, 2026-12-19): seven chapter plates, the membership and creator banners, products popping
// up, the offers showcase and the deal parade.
//   node scripts/test-home-elite.mjs
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { loadModule } from './catalogue-admin-harness.mjs';

let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); failed += 1; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const home = read('src/pages/Home.jsx');
const css = read('src/styles/home-elite.css');

// popProducts.js without its imports: the catalogue and the price rule stand in.
const isPurchasable = (p) => p && p.priceVerified !== false && Number(p.price) > 0;
const cataloguePrice = (row) => { const mrp = Number(row?.mrp) || 0; const sale = row?.sale_price == null ? null : Number(row.sale_price); return sale != null && sale > 0 && sale < mrp ? sale : mrp; };
const pop = loadModule('src/lib/popProducts.js', { supabase: null, products: [], isPurchasable, cataloguePrice, isCatalogHydrated: () => true });

test('seven chapters, each a link to a real page, each with its own theme and its own pool of products', () => {
  const plates = [...home.matchAll(/<HomeChapter n="([IV]+)"[^\n]*?theme="(\w+)" to="([^"]+)"[^\n]*?pops="(\w+)"/g)].map((m) => [m[1], m[2], m[3], m[4]]);
  assert.deepEqual(plates, [
    ['I', 'offers', '/offers', 'offers'], ['II', 'makers', '/brands', 'makers'], ['III', 'wellness', '/category/wellness', 'wellness'],
    ['IV', 'fashion', '/fashion', 'fashion'], ['V', 'jewellery', '/fashion/jewellery', 'jewellery'], ['VI', 'home', '/homeliving', 'home'],
    ['VII', 'gifting', '/gifts', 'gifting'],
  ]);
  for (const [, , , p] of plates) assert.ok(pop.POOLS[p], p);
  for (const t of ['offers', 'makers', 'wellness', 'fashion', 'jewellery', 'home', 'gifting']) assert.match(css, new RegExp(`\\.hc2--t-${t} \\{`));
});

test('pop items: only products with a picture and a payable price; the saving is MRP over today’s price, never typed in', () => {
  const rows = [
    { id: 1, store: 'fashion', name: 'Gold Ring', slug: 'gold-ring', brand: 'Kiara', mrp: 1000, sale_price: 800, images: ['https://cdn.shopify.com/a.jpg?width=1000'] },
    { id: 2, store: 'fashion', name: 'Leather Jacket', slug: 'jacket', brand: 'Taj', mrp: 5000, sale_price: null, images: ['https://x/b.jpg'] },
    { id: 3, store: 'homeliving', name: 'Bedsheet', slug: 'sheet', mrp: 900, sale_price: 700, images: [] },
    { id: 4, store: 'homeliving', name: 'Bed', slug: 'bed', mrp: 0, sale_price: null, images: ['https://x/c.jpg'] },
  ];
  const items = pop.popItems(rows, [{ id: 'b1', slug: 'juice', name: 'Juice', image: '/j.webp', price: 400, mrp: 500 }, { id: 'b2', slug: 'x', name: 'No price', image: '/x.webp', price: 0 }]);
  assert.deepEqual(items.map((i) => i.key), ['w-b1', 'fashion-1', 'fashion-2']);
  assert.equal(items.find((i) => i.key === 'fashion-1').image, 'https://cdn.shopify.com/a.jpg?width=240', 'small pictures for small circles');
  assert.deepEqual(items.map((i) => i.href), ['/product/juice', '/fashion/p/gold-ring', '/fashion/p/jacket']);
  assert.deepEqual(pop.POOLS.offers(items).map((i) => i.key), ['w-b1', 'fashion-1']);
  assert.deepEqual(pop.POOLS.jewellery(items).map((i) => i.key), ['fashion-1']);
  assert.deepEqual(pop.POOLS.fashion(items).map((i) => i.key), ['fashion-2']);
  assert.match(read('src/components/ProductPops.jsx'), /it\.mrp > it\.price \? Math\.round\(\(1 - it\.price \/ it\.mrp\) \* 100\) : 0/);
});

test('membership banner: figures from the membership page’s own data, a new tier in front every 1.5 s, benefits only on a click, no products', () => {
  const src = read('src/components/HomePromos.jsx');
  const member = src.slice(src.indexOf('export function MemberPromo'), src.indexOf('export function CreatorPromo'));
  assert.match(src, /import \{ TIERS, TIER_ORDER, PERKS, TERM_MONTHS, fmt, fetchSeats \} from '\.\.\/lib\/membership\.js';/);
  assert.match(src, /const ROTATE_MS = 1500;/);
  assert.match(member, /if \(!onScreen \|\| held \|\| chosen \|\| reduced \|\| open\) return undefined;/, 'stops off screen, on hover or focus, once chosen, for reduced motion, while benefits are open');
  assert.match(member, /aria-expanded=\{open\}/);
  assert.match(member, /\{open && \(\n\s*<ul className="hp__perks"/);
  assert.doesNotMatch(member, /ProductPops/, 'no products in the membership banner');
  assert.match(member, /once, for \{TERM_MONTHS\} months/);
  assert.match(member, /can’t be withdrawn, transferred or exchanged for cash/);
  for (const t of ['silver', 'gold', 'platinum']) {
    assert.match(css, new RegExp(`\\.hp__bg--${t} \\{`));
    assert.ok(statSync(new URL(`../public/img/3d/lux-${t}.webp`, import.meta.url)).size < 200_000);
  }
});

test('creator banner: the ladder’s own range, the store margins and the ways to earn; free to join, never paid for recruiting', () => {
  const src = read('src/components/HomePromos.jsx');
  assert.match(src, /const LOW = DEFAULT_LADDER\[0\]\.rate;\nconst HIGH = DEFAULT_LADDER\[DEFAULT_LADDER\.length - 1\]\.rate;/);
  assert.match(src, /\{MARGIN_MIN\}%\+ margin on store sales, up to \{STORE_CAP\}%/);
  assert.match(src, /\{EARN_WAYS\.length\} ways/);
  assert.match(src, /Joining is free\. You earn on product sales and approved work, never on bringing in other people\./);
});

test('wellness figures only from the real catalogue, never the bundled seed', () => {
  const src = read('src/lib/popProducts.js');
  assert.match(src, /popItems\(rows, real \? wellnessProducts : \[\]\)/);
  assert.equal((src.match(/catalogueReady\(\)\]/g) || []).length, 2, 'both hooks wait for it');
});

test('offers showcase: built from real prices only; nothing on sale, no section', () => {
  const src = read('src/components/OffersShowcase.jsx');
  assert.match(src, /const onSale = useMemo\(\(\) => \(all \|\| \[\]\)\.filter\(\(it\) => it\.href && it\.mrp > it\.price && it\.price > 0\), \[all\]\);/);
  assert.match(src, /\{top && \(/);
  assert.doesNotMatch(src, /biggest|best price|lowest price/i, 'no superlative it cannot prove from a partial read');
  assert.match(home, /<OffersShowcase \/><HomeOffers appearance=\{visuals\.offers\} \/>/, 'the admin’s own offers still show, under it');
});

test('motion: every animation stops for prefers-reduced-motion; the pop-ups stand still instead', () => {
  const reducedBlocks = [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]).join('\n');
  for (const sel of ['.hc2__prop', '.hc2-ribbon__track', '.hp__mcard', '.hp__glint', '.dp__track', '.os__rays', '.hc2__cta::after']) assert.ok(reducedBlocks.includes(sel), sel);
  assert.match(read('src/components/ProductPops.jsx'), /const still = reduced && items\?\.length/);
});

test('round 93: the spotlight changes deal every 2 s, held on hover and off screen, never for reduced motion', () => {
  const src = read('src/components/OffersShowcase.jsx');
  assert.match(src, /const SPOT_MS = 2000;/);
  assert.match(src, /if \(onSale\.length < 2 \|\| reduced \|\| held \|\| !onScreen\) return undefined;/);
  assert.match(src, /const deal = \(pick && onSale\.find\(\(it\) => it\.key === pick\)\) \|\| top;/);
  assert.doesNotMatch(src, /\{top\.(name|price|image)\}/, 'the poster shows the deal in the spotlight');
});

test('round 93: Biosash only, as top-deal cards under the membership banner, a card along every second', () => {
  assert.match(home, /<MemberPromo \/>\n[^\n]*\n      <BiosashRail \/>/);
  const ex = loadModule('src/components/HomeExtras.jsx', { Link: () => null, Icon: () => null, money: String, useStore: () => ({}), products: [], productById: {}, useStorefrontSection: (a, b, d) => d });
  const p = (id, brand, stock = 3) => ({ id, slug: `s${id}`, price: 100, mrp: 120, stock, brand });
  assert.deepEqual(ex.biosashPicks([p(1, 'Biosash'), p(2, 'Atomy'), p(3, 'Biosash', 0), p(4, 'Biosash')]).map((x) => x.id), [1, 4]);
  const jsx = read('src/components/HomeExtras.jsx');
  assert.match(jsx, /autoMs=\{1000\}/);
  assert.match(jsx, /prefers-reduced-motion: reduce\)'\)\.matches\) return undefined;/);
  assert.match(jsx, /if \(!onScreen \|\| held\) return;/);
});

test('round 93: Atomy in top deals without a made-up saving; the jewellery plate in golden pink', () => {
  const ex = loadModule('src/components/HomeExtras.jsx', { Link: () => null, Icon: () => null, money: String, useStore: () => ({}), products: [], productById: {}, useStorefrontSection: (a, b, d) => d });
  const deal = (id, pct) => ({ id, slug: `d${id}`, price: 100 - pct, mrp: 100, discountPct: pct, stock: 5, brand: 'Biosash' });
  const atomy = (id) => ({ id, slug: `a${id}`, price: 300, mrp: 300, discountPct: 0, stock: true, brand: 'Atomy' });
  assert.deepEqual(ex.dealsWithAtomy([atomy(10), deal(1, 20), atomy(11), deal(2, 40), { ...atomy(12), stock: 0 }]).map((p) => p.id), [2, 10, 1, 11]);
  assert.equal(ex.TOP_DEALS_SECTION.title, 'Top deals & Atomy picks');
  const jsx = read('src/components/HomeExtras.jsx');
  assert.match(jsx, /p\.discountPct > 0 && p\.mrp > p\.price\n\s*\? <b className="hx-deals__pct">/, 'a saving only where MRP is above the price');
  assert.match(home, /<HomeChapter n="V" title="Jewellery"[^\n]*props=\{\['earrings', 'star'\]\} theme="jewellery"/, 'light-toned now');
  assert.match(css, /\.hc2--t-jewellery \{ background: [^}]*#FBE7E3/);
});

test('new tie-ups: Fohoway and Noorly, own prices, no discount, no health claims, pictures served from this site', () => {
  const spec = JSON.parse(read('supabase/data/partners-fohoway-noorly-2026-12-19.json'));
  const all = [...spec.fohoway, ...spec.noorly];
  assert.equal(spec.fohoway.length, 19); assert.equal(spec.noorly.length, 15);
  assert.equal(new Set(all.map((p) => p.slug)).size, all.length, 'slugs unique');
  for (const p of all) {
    assert.ok(Number.isInteger(p.price) && p.price > 0, p.slug);
    assert.ok(statSync(new URL(`..${p.image}`, import.meta.url)).size < 120_000, p.image);
    assert.match(p.slug, /^(fohoway|noorly)-[a-z0-9-]+$/);
    if (p.net) assert.ok(!p.name.includes(`(${p.net}`) && !/\(\d+ pods\)|g tub\)/.test(p.name), `${p.slug}: the page adds the pack size to the name`);
    assert.doesNotMatch(p.desc, /\bcures?\b|treat|prevent|\bheal(s|ing)?\b|disease|diabet|immun|circulat|boost(?!er beads)|guarantee|% off|(?<!-)\bfree\b|best|no\. ?1/i, `${p.slug}: facts only`);
    assert.match(p.desc, /at (Fohoway|Noorly)’?'?s own price\.$/);
  }
  assert.equal(spec.fohoway.find((p) => p.slug === 'fohoway-diabeat-easy').active, false, 'held back until the owner decides');
  const brands = read('src/lib/brands.js');
  for (const id of ['fohoway', 'noorly']) assert.match(brands, new RegExp(`id: '${id}', page: '/brands/${id}', tieUp: true`));
  assert.match(read('src/components/BrandCarousel.jsx'), /BRANDS\.filter\(\(b\) => !b\.tieUp\)\.map/, 'the carousel stays at nine');
  assert.match(home, /<NewTieUps \/>\n[^\n]*\n      <BrandSpotlight \/>/);
  const tu = loadModule('src/components/NewTieUps.jsx', { Link: () => null, products: [], BRANDS: [], money: String });
  const p = (id, cat, brand = 'Noorly', stock = true) => ({ id, slug: `s${id}`, image: '/x.webp', price: 100, stock, brand, category: cat });
  assert.deepEqual(tu.tieUpPicks([p(1, 'a'), p(2, 'a'), p(3, 'b'), p(4, 'a', 'Atomy'), p(5, 'c', 'Noorly', false), p(6, 'b')], 'Noorly').map((x) => x.id), [1, 3, 2, 6]);
});

test('its own sheet, straight after v2-home.css; v2-home.css is left as it was', () => {
  const build = read('build/build-css.mjs');
  assert.match(build, /'src\/styles\/v2-home\.css',\n  \/\/ [^\n]*\n  'src\/styles\/home-elite\.css',/);
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
