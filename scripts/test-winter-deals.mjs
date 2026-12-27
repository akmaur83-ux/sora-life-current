// Winter deals band (owner, 2026-11-20: "winter theme ... animation ke sath").
//   node scripts/test-winter-deals.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadModule } from './catalogue-admin-harness.mjs';
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message}`); failed++; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const w = loadModule('src/lib/winterDeals.js', { useEffect: () => {}, useState: (v) => [v, () => {}], supabase: null, cataloguePrice: (r) => { const m = Number(r.mrp); const s = r.sale_price == null ? null : Number(r.sale_price); return s != null && s > 0 && s < m ? s : m; } });
const row = (slug, cat, mrp, sale, extra = {}) => ({ slug, name: `${slug} - Black`, mrp, sale_price: sale, images: [`https://cdn/${slug}.jpg`], stock: 5, category: { slug: cat }, ...extra });
const rows = [
  row('j1', 'mens-leather-jackets', 10000, 4300), row('j2', 'womens-leather-jackets', 9000, 6000), row('j3', 'mens-leather-jackets', 8000, 8000),
  row('s1', 'womens-shawls', 2000, 840), row('s2', 'stoles', 1000, 700),
  row('c1', 'mens-leather-coats', 20000, 10000), row('c2', 'womens-leather-coats', 22000, 15000),
  row('m1', 'mufflers-caps', 599, 299), row('m2', 'mufflers-caps', 999, 499, { stock: 0, variants: [{ stock: 0, is_active: true }] }),
  row('m3', 'mufflers-caps', 499, 499), row('demo', 'mens-leather-jackets', 10000, 100, { is_demo: true }),
];
test('every number is the catalogue\'s: biggest in-stock discount per tile, rounded down', () => {
  const d = w.winterDeals(rows);
  // 2026-12-18: jackets and caps gave way to BioSash and Mom's Trust; the fashion side is shawls and coats.
  assert.deepEqual(d.tiles.map((t) => [t.id, t.upTo]), [['shawls', 58], ['coats', 50]]);
  assert.equal(w.offPct({ mrp: 300, sale_price: 270 }), 10, '270 of 300 is 10%, not 9% from float error');
  assert.equal(w.offPct({ mrp: 300, sale_price: 199 }), 33);
});
test('out of stock, demo and undiscounted items never count; a tile needs 2 discounted pieces', () => {
  const d = w.winterDeals(rows);
  assert.ok(!d.tiles.some((t) => t.id === 'caps'), 'one discounted cap in stock is not a tile');
  assert.ok(!JSON.stringify(d).includes('demo'));
});
test('the hero: the cheapest discounted everyday piece, with its own prices and link', () => {
  const { hero } = w.winterDeals(rows);
  assert.deepEqual([hero.href, hero.mrp, hero.price, hero.off], ['/fashion/p/m1', 599, 299, 50]);
});
test('too little and the band does not show; outside Nov–Feb it does not show', () => {
  assert.equal(w.combineDeals(w.winterDeals(rows.filter((r) => !r.category.slug.includes('coats'))), w.brandDeals([])), null);
  assert.equal(w.combineDeals(w.winterDeals(null), w.brandDeals(null)), null);
  assert.equal(w.isWinterSeason(Date.parse('2026-11-20T12:00:00Z')), true);
  assert.equal(w.isWinterSeason(Date.parse('2027-02-28T12:00:00Z')), true);
  assert.equal(w.isWinterSeason(Date.parse('2027-02-28T19:00:00Z')), false, '1 March in India');
  assert.equal(w.isWinterSeason(Date.parse('2026-07-01T12:00:00Z')), false);
});
test('links open the winter and leather edit sections that exist', () => {
  const edit = read('src/fashion/FashionEdit.jsx');
  assert.match(edit, /id=\{`\$\{id\}-\$\{s\.id\}`\}/);
  const hrefs = w.WINTER_TILES.map((t) => t.href);
  assert.deepEqual(hrefs, ['/fashion/c/womens-shawls', '/fashion/c/mens-leather-coats'], 'each tile opens its category page (2026-12-07)');
  assert.deepEqual(w.BRAND_TILES.map((t) => t.href), ['/brands/biosash', '/category/mom-trust']);
});
test('on the homepage straight under the header; motion stops for reduced-motion; no words in pictures', () => {
  // Since 2026-12-07 through SeasonSwitch, which shows the winter band itself outside December.
  assert.match(read('src/pages/Home.jsx'), /<SeasonSwitch \/>\n      <HomeCategories \/>/);
  assert.match(read('src/components/SeasonSwitch.jsx'), /return <WinterDeals \/>;/);
  const css = read('src/styles/sora-ds.css');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\n  \.sora-winter__snow \{ display: none; \}/);
  const c = read('src/components/WinterDeals.jsx');
  assert.ok(!/Math\.random/.test(c.replace(/\/\/.*$/gm, '')));
  assert.match(c, /aria-label="Christmas deals"/);
});
test('round 25: on the Fashion home under the category chips; ornaments, twinkles, near snow and a pom-pom hem', () => {
  assert.match(read('src/fashion/FashionHome.jsx'), /<WinterDeals \/>\n      <CategoryChips \/>/);
  const c = read('src/components/WinterDeals.jsx');
  // The pom-pom hem gave way to the snowbank in round 74 (its CSS stays, unused).
  for (const k of ['sora-winter__orn', 'sora-winter__twinkle', 'sora-winter__snow--near', '<Ground />']) assert.ok(c.includes(k), k);
  const css = read('src/styles/sora-ds.css');
  assert.match(css, /@keyframes sw-swing/);
  assert.match(css, /\.fs \.sora-winter__snow i, \.fs \.sora-winter__hem i \{ border-radius: 50% !important; \}/);
  assert.match(css, /\.fs a\.sora-winter__all \{ color: var\(--w-ink\); \}/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.sora-winter__deco, \.sora-winter__hem i \{ animation: none !important; \}/);
});
test('round 26: the homepage top turns winter-blue into the band; the light sparrow there', () => {
  const h = read('src/components/Header.jsx');
  // 2026-12-27: the blue top goes with the Christmas-dressed band only (lib/newYear.js seasonBand).
  assert.match(h, /const band = location\.pathname === '\/' && isWinterSeason\(\) \? seasonBand\(\) : null;/);
  assert.match(h, /const winterTop = band === 'christmas';/);
  assert.match(h, /root\.classList\.toggle\('sora-wintertop', winterTop\)/);
  assert.match(h, /<BrandMark light className="logo__img" \/>/);
  const css = read('src/styles/sora-ds.css');
  for (const sel of ['html.sora-wintertop .sora-storebar {', 'html.sora-wintertop .v2-ann {', 'html.sora-wintertop .v2-hdr {', 'html.sora-wintertop .sora-stickycats {']) assert.ok(css.includes(sel), sel);
  assert.ok(!css.includes('sw-gleam'), 'the boxy gleam is gone');
});
test('product pictures on phones start at the top of the gallery (no sticky offset)', () => {
  assert.match(read('src/styles/fashion.css'), /@media \(max-width: 767px\) \{ \.fs \.fs-gallery \{ top: auto; \} \}/);
});
test('back returns to what was on screen: the element is noted on leaving and followed', () => {
  const m = read('src/components/ScrollManager.jsx');
  assert.match(m, /export function noteAnchor\(\)/);
  assert.match(m, /if \(decision\.kind === 'restore' && anchor\) return followAnchor\(decision\.y, anchor\);/);
  assert.match(m, /all\.length >= \(a\.of \|\| 0\)/);
  assert.match(m, /const ANCHOR_KEY = 'sora-scroll-anchors';/);
});
test('round 27: the hero turns through cheapest-first deals, one picture each, every 1.5 s', () => {
  const d = w.winterDeals([...rows, row('m4', 'mufflers-caps', 799, 399), row('m5', 'stoles', 900, 450, { images: ['https://cdn/m1.jpg'] })]);
  assert.deepEqual(d.heroes.map((h) => h.href), ['/fashion/p/m1', '/fashion/p/m4', '/fashion/p/s2', '/fashion/p/s1']);
  assert.equal(d.hero.href, '/fashion/p/m1');
  assert.equal(w.HERO_EVERY_MS, 1500);
  const c = read('src/components/WinterDeals.jsx');
  assert.match(c, /window\.setInterval\(\(\) => \{ if \(!document\.hidden\) setI\(\(v\) => \(v \+ 1\) % n\); \}, HERO_EVERY_MS\)/);
  assert.match(c, /if \(n < 2 \|\| paused \|\| reducedMotion\(\)\) return undefined;/);
});
test('round 28: big readable lettering with a dark rim; a muffler threading over and under it, sliding in and out; wind; three snow layers', () => {
  const c = read('src/components/WinterDeals.jsx');
  // The knit gave way to smooth metallic gold (owner, 2026-12-18: "koi texture na ho ... full yellow ... metalic shine").
  for (const k of ['sw-gold', 'sw-gloss', 'sora-winter__halo', 'sora-winter__puff', 'sora-muffler--under', 'sora-muffler--over', 'sora-winter__wind', 'sora-winter__snow--far', 'sora-winter__snow--near']) assert.ok(c.includes(k), k);
  assert.ok(c.indexOf('sora-muffler--under') < c.indexOf('sora-winter__words') && c.indexOf('sora-winter__words') < c.indexOf('sora-muffler--over'), 'under, letters, over');
  assert.match(read('index.html'), /&family=Pacifico&display=swap/, 'in the one font request; the file loads only where the heading uses it');
  const css = read('src/styles/sora-ds.css');
  for (const k of ['@keyframes sw-slide2', '@keyframes sw-gust2', '@keyframes sw-fall-sway']) assert.ok(css.includes(k), k);
  assert.match(css, /\.sora-winter__halo \{ fill: #0B1D40; stroke: #0B1D40; stroke-width: 11;/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.sora-muffler__slide, \.sora-winter__wind span \{ animation: none !important; transform: none; \}/);
});
test('round 27: no COD strip on the homepage; on a product page the delivery line and categories sit under the product', () => {
  assert.match(read('src/components/Header.jsx'), /\{!\/\^\\\/\(\$\|shop[^}]*<AnnouncementBar \/>\}/);
  const pdp = read('src/fashion/FashionProductPage.jsx');
  assert.match(pdp, /<div className="fs-pdp fs-pdp--mk" data-product=\{view\.slug\}>\n(?:.*\n){3}      <Breadcrumb/);
  assert.match(pdp, /<div className="fs-pdp__more">\n        <DeliveryStrip \/>\n        <CategoryChips \/>/);
  assert.match(read('src/fashion/FashionLayout.jsx'), /\{!\/\^\\\/fashion\\\/\(p\\\/\|c\\\/[^}]*<DeliveryStrip strip=\{strip\} \/>\}/);
});
test('round 29: less air above the heading; "Up to" on one line', () => {
  assert.match(read('src/components/WinterDeals.jsx'), /<svg viewBox="0 26 400 106"/);
  const css = read('src/styles/sora-ds.css');
  assert.match(css, /\.sora-winter__in \{ padding-top: 10px; \}/);
  assert.match(css, /\.sora-winter__badge > span \{ white-space: nowrap; \}/);
});
test('round 30: the winter header stays sticky; edit banners carry their own categories\' pictures', () => {
  const css = read('src/styles/sora-ds.css');
  assert.ok(!/html\.sora-wintertop \.v2-hdr \{ position: relative;/.test(css), 'never unstuck');
  assert.match(css, /html\.sora-wintertop \.v2-hdr \{ position: sticky; \}/);
  const a = loadModule('src/components/StripArt.jsx', { useEffect: () => {}, useState: (v) => [v, () => {}], supabase: null, fetchCategoryCovers: async () => ({}) });
  assert.deepEqual(a.stripPictures({ 'mens-leather-jackets': 'j', 'mufflers-caps': 'm' }, 'winter'), ['j', 'm']);
  assert.deepEqual(a.stripPictures({}, 'leather'), []);
  assert.deepEqual(a.stripPictures(null, 'nope'), []);
  const edit = read('src/fashion/FashionEdit.jsx');
  assert.match(edit, /<StripArt id="winter" \/>/); assert.match(edit, /<StripArt id="leather" \/>/);
  assert.match(read('src/fashion/WeddingEdit.jsx'), /<StripArt id="wedding" \/>/);
});
test('round 31: ethnic textures on every edit banner — mandala, paisley, jaali — with a dupatta-edge border; words clear of the pictures', () => {
  const css = read('src/styles/sora-ds.css');
  assert.match(css, /\.hx-wedstrip::before \{\n  content: ''; position: absolute; inset: 0; z-index: -1;/);
  assert.ok(!css.includes('%2523'), 'colours encoded once');
  assert.match(css, /\.sora-editstrips \.hx-wedstrip:first-child::before \{/);
  assert.match(css, /\.sora-editstrips \.hx-wedstrip:last-child::before \{/);
  assert.match(css, /\.fs \.hx-wedstrip\.hx-wedstrip--art \{ padding-right: calc\(38% \+ 12px\); \}/);
  assert.ok(!read('src/components/StripArt.jsx').includes("'clutches'"), 'no picture with a seller\'s lettering');
});
test('round 32: the winter bottom bar — sliding glow under the lit tab, hop and snowflake, snow edge — Nov to Feb only', () => {
  const t = loadModule('src/components/MobileTabBar.jsx', { NavLink: () => null, useLocation: () => ({ pathname: '/' }), Icon: () => null, useStore: () => ({}), isWinterSeason: () => true });
  // 2026-12-22: the middle tab is Stores (people's stores, and the creator pages); membership and the wallet are under Account.
  const W = { home: '/', shop: '/shop' }, F = { home: '/fashion', shop: '/categories?store=fashion' };
  assert.deepEqual(['/', '/shop', '/stores', '/s/meeras-edit', '/creators', '/membership', '/cart', '/account/orders', '/wishlist', '/product/x'].map((p) => t.activeTab(p, W)), [0, 1, 2, 2, 2, 4, 3, 4, -1, -1]);
  assert.deepEqual(['/fashion', '/categories', '/creators', '/fashion/wishlist', '/fashion/p/x'].map((p) => t.activeTab(p, F)), [0, 1, 2, -1, -1]);
  const c = read('src/components/MobileTabBar.jsx');
  assert.match(c, /const winter = isWinterSeason\(\);/);
  assert.match(c, /\$\{winter \? ' tabbar--winter' : ''\}/);
  const css = read('src/styles/sora-ds.css');
  for (const k of ['@keyframes tw-hop', '@keyframes tw-flake', '@keyframes tw-snow', '@keyframes tw-pulse', '.tabbar__glide {']) assert.ok(css.includes(k), k);
  assert.match(css, /\.tabbar--winter \.tabbar__item\.active::after \{ display: none; \}/, 'reduced motion: no rising flake');
});
test('speed (2026-11-21): only transform/opacity animate in the band; it sleeps off screen; fewer flakes; no blur, mask or animated backgrounds', () => {
  const c = read('src/components/WinterDeals.jsx');
  assert.match(c, /className=\{`sora-winter sora-winter--snowy\$\{awake \? '' : ' is-asleep'\}`\}/); // --snowy since round 74
  assert.match(c, /new IntersectionObserver/);
  const w = loadModule('src/components/WinterDeals.jsx', { useEffect: () => {}, useRef: () => ({}), useState: (v) => [v, () => {}], Link: () => null, useWinterDeals: () => null, HERO_EVERY_MS: 1500 });
  // Doubled from 30 to 60 at the owner's ask (2026-12-07: "animations and effects double krdo"); still transform/opacity only and asleep off screen.
  assert.ok(w.FAR_FLAKES.length + w.FLAKES.length + w.NEAR_FLAKES.length <= 60, 'at most 60 flakes');
  const css = read('src/styles/sora-ds.css');
  assert.match(css, /\.sora-winter\.is-asleep \*, \.sora-winter\.is-asleep \*::before, \.sora-winter\.is-asleep \*::after \{ animation-play-state: paused !important; \}/);
  assert.match(css, /\.sora-winter__hero, \.sora-winter__tile \{ -webkit-backdrop-filter: none; backdrop-filter: none;/);
  assert.match(css, /\.sora-winter__wind path \{ animation: none !important;/);
  assert.match(css, /\.tabbar\.tabbar--winter \{ animation: none; -webkit-backdrop-filter: none; backdrop-filter: none; \}/);
  assert.match(css, /\.v2-home \.nl__card::before, \.v2-home \.nl__deco \{ animation: none !important; \}/);
  assert.ok(!/\.sora-winter \{[^}]*mask:/.test(css), 'no mask over the whole band');
});
test('speed: the shop grid pages 24 at a time and remembers how many were shown for back', () => {
  const b = read('src/components/ProductBrowser.jsx');
  assert.match(b, /\{filtered\.slice\(0, shown\)\.map/);
  assert.match(b, /<LoadMore shown=\{Math\.min\(shown, filtered\.length\)\} total=\{filtered\.length\} onMore=\{showMore\} \/>/);
  assert.match(b, /useRememberedShowMore\(filtered\.length, `\$\{location\.pathname\}\$\{location\.search\}`\)/);
  const h = read('src/fashion/FashionHome.jsx');
  assert.match(h, /const paging = useRememberedShowMore\(grid\.length, '\/fashion#grid'\);/);
  assert.match(h, /\{grid\.slice\(0, paging\.shown\)\.map/);
  assert.match(read('src/components/LoadMore.jsx'), /window\.sessionStorage\.setItem\(`sora\.shown:\$\{key\}`, String\(next\)\)/);
});
test('bug audit 2026-11-21: grocery category links open a page (no 404); demo items never listed', () => {
  assert.match(read('src/App.jsx'), /<Route path="category\/:slug" element=\{<GroceryCategory \/>\} \/>/);
  const g = loadModule('src/grocery/GroceryCategory.jsx', { Link: () => null, useParams: () => ({}), Icon: () => null, RequestProduct: () => null, useGroceryCatalogue: () => ({}), usePageMeta: () => {}, GroceryProductCard: () => null });
  const cats = [{ id: 1, slug: 'atta-rice', name: 'Atta & Rice' }, { id: 2, slug: 'basmati', parent_id: 1 }, { id: 3, slug: 'oils' }];
  const prods = [{ id: 'a', category_id: 1 }, { id: 'b', category_id: 2 }, { id: 'c', category_id: 1, is_demo: true }, { id: 'd', category_id: 3 }];
  assert.deepEqual(g.groceryCategoryView(cats, prods, 'atta-rice').items.map((p) => p.id), ['a', 'b']);
  assert.equal(g.groceryCategoryView(cats, prods, 'nope').cat, null);
});
test('bug audit 2026-11-21: dark-green link buttons keep light text', () => {
  const css = read('src/styles/sora-ds.css');
  assert.match(css, /\.state a\.btn, \.state a\.btn:hover, \.state a\.btn:focus-visible \{ color: var\(--btn-fg, #fff\); \}/);
  assert.match(css, /\.hl a\.hl-btn, \.hl a\.hl-btn:hover \{ color: var\(--slv2-ivory, #FBF8F1\); \}/);
});
test('speed: the band reads the small deal view, draws before its data, and fetches once per visit', () => {
  const r = w.dealRowToRow({ slug: 's', name: 'N', mrp: 100, sale_price: 50, sort_order: 3, image: 'https://i', category_slug: 'stoles' });
  assert.deepEqual(r, { slug: 's', name: 'N', mrp: 100, sale_price: 50, sort_order: 3, images: ['https://i'], stock: 1, is_demo: false, category: { slug: 'stoles' } });
  assert.equal(w.combineDeals(w.winterDeals([r, { ...r, slug: 't' }, { ...r, slug: 'u', category: { slug: 'mufflers-caps' } }]), w.brandDeals([])), null, 'still needs three tiles');
  const lib = read('src/lib/winterDeals.js');
  assert.match(lib, /client\.from\('catalogue_deal_rows'\)/);
  assert.match(lib, /const DEALS_TTL_MS = 5 \* 60 \* 1000;/);
  const c = read('src/components/WinterDeals.jsx');
  assert.match(c, /if \(deals === null\) return null;/);
  assert.match(c, /sora-winter__ghost/);
  assert.match(read('supabase/migrations/0049_catalogue_deal_rows.sql'), /with \(security_invoker = true\)/);
  assert.doesNotMatch(read('supabase/migrations/0049_catalogue_deal_rows.sql'), /security definer/i);
});
test('round 36: the winter top runs light to dark — sky blue header, night navy at the band\'s foot; white text at 5:1+', () => {
  const css = read('src/styles/sora-ds.css');
  assert.match(css, /html\.sora-wintertop \.v2-hdr \{ background: linear-gradient\(180deg, #3B70B8 0%, #3769B2 100%\);/);
  assert.match(css, /linear-gradient\(180deg, #3567AE 0%, #2A579C 22%, #1F4787 48%, #163670 72%, #0E2247 100%\)/);
});
test('round 74: settled snow (eave with icicles, drifts on tiles and the edit link, a snowbank) and Christmas things', () => {
  const c = read('src/components/WinterDeals.jsx');
  for (const k of ['sora-winter--snowy', '<span className="sora-winter__eave" aria-hidden="true" />', '<Ground />', 'sora-winter__tree3d', 'function Gifts(', 'function Snowman(', 'function CandyCane(']) assert.ok(c.includes(k), k);
  assert.ok(!c.includes('className="sora-winter__hem"'), 'the pom-pom hem is gone');
  const w = loadModule('src/components/WinterDeals.jsx', { useEffect: () => {}, useRef: () => ({}), useState: (v) => [v, () => {}], Link: () => null, useWinterDeals: () => null, HERO_EVERY_MS: 1500 });
  assert.ok(!c.includes('<Lights />') && w.BULBS === undefined, 'the fairy lights were taken out (owner, 2026-12-08: "colourful lights htao")');
  assert.equal(w.GLINTS.length, 6);
  const css = read('src/styles/sora-ds.css');
  const block = css.slice(css.indexOf('Round 74 (owner, 2026-12-08'));
  for (const f of block.matchAll(/@keyframes [\w-]+ \{([^@]*?)\}\s*\}/g)) for (const p of f[1].matchAll(/([a-z-]+)\s*:/g)) assert.ok(['transform', 'opacity'].includes(p[1]), `animates ${p[1]}`);
  assert.doesNotMatch(block, /backdrop-filter|filter:\s*blur/);
  assert.match(block, /\.sora-winter--snowy::after \{ display: none; \}/);
  assert.match(css, /\.sora-winter\.is-asleep \*, \.sora-winter\.is-asleep \*::before, \.sora-winter\.is-asleep \*::after \{ animation-play-state: paused !important; \}/);
});

test('2026-12-18: Christmas deals — BioSash and Mom’s Trust tiles from the products table, honest numbers, brands in turn in the hero', () => {
  const P = (slug, name, brand, mrp, price, extra = {}) => ({ slug, name, brand, category: 'x', image: `/i/${slug}.webp`, price, mrp, stock: 1, priceVerified: true, ...extra });
  const list = [
    P('b1', 'Biosash Soap', 'Biosash', 100, 80), P('b2', 'Neem Bar', 'Biosash', 100, 90), P('b3', 'Juice', 'Biosash', 300, 300),
    P('m1', 'Mom’s Trust Shampoo', null, 210, 210), P('m2', 'MOM’S TRUST BODY LOTION', null, 300, 270), P('m3', 'Mom’s Trust Hair Oil', null, 237, 237),
    P('s1', 'Serum', 'SkinInspired', 1000, 520), P('l1', 'Vitronex', 'Luxiyomart', 800, 699), P('x', 'Other', 'Atomy', 100, 10),
    P('gone', 'Biosash Gone', 'Biosash', 100, 10, { stock: 0 }),
  ];
  const b = w.brandDeals(list);
  assert.deepEqual(b.tiles.map((t) => [t.id, t.upTo, t.images.length]), [['biosash', 20, 3], ['momstrust', 10, 3]]);
  assert.ok(!JSON.stringify(b).includes('gone') && !JSON.stringify(b).includes('/i/x.webp'), 'out of stock and other brands never count');
  assert.deepEqual(b.heroes.map((h) => h.href), ['/product/b1', '/product/m2', '/product/s1', '/product/l1', '/product/b2'], 'each brand in turn, biggest discount first');
  const none = w.brandDeals([P('m1', 'Mom’s Trust Shampoo', null, 210, 210), P('m3', 'Mom’s Trust Hair Oil', null, 237, 237)]);
  assert.equal(none.tiles[0].upTo, 0, 'nothing discounted: a gift pick, never an invented number');
  const d = w.combineDeals(w.winterDeals(rows), b);
  assert.deepEqual(d.tiles.map((t) => t.id), ['shawls', 'biosash', 'coats', 'momstrust']);
  assert.equal(d.hero.href, '/product/b1', 'brand deals lead the hero');
  const c = read('src/components/WinterDeals.jsx');
  assert.match(c, /\{t\.upTo > 0\n\s*\? <span className="sora-winter__badge">/);
  assert.match(c, /sora-winter__badge--pick"><b>Gift pick<\/b>/);
  assert.match(c, />christmas deals<\/text>/);
  assert.match(c, /<span className="sora-winter__string" aria-hidden="true">\{\[0, 1, 2, 3\]\.map/);
  const lib = read('src/lib/winterDeals.js');
  assert.match(lib, /client\.from\('products'\)/);
  assert.match(lib, /Promise\.all\(\[fetchWinterRows\(\), fetchBrandRows\(\)\]\)/);
  const css = read('src/styles/sora-ds.css');
  const block = css.slice(css.indexOf('Merry deals (owner, 2026-12-18)'));
  for (const f of block.matchAll(/@keyframes [\w-]+ \{([^@]*?)\}\s*\}/g)) for (const q of f[1].matchAll(/([a-z-]+)\s*:/g)) assert.ok(['transform', 'opacity'].includes(q[1]), `animates ${q[1]}`);
});

test('2026-12-18: christmas deals in smooth metallic gold, no knit; a gloss that glints by opacity', () => {
  const c = read('src/components/WinterDeals.jsx');
  assert.ok(!c.includes('sw-knit'), 'no texture on the letters');
  assert.match(c, /className="sora-winter__puff sora-winter__t15 sora-winter__gold" fill="url\(#sw-gold\)">christmas deals<\/text>/);
  const css = read('src/styles/sora-ds.css');
  assert.match(css, /@keyframes sw-gloss \{ 0%, 70%, 100% \{ opacity: 0; \} 82% \{ opacity: \.9; \} \}/);
});

test('2026-12-18: the heading lower, two of our 3D Santas on it — one standing, one waving from a 16-frame strip', () => {
  const c = read('src/components/WinterDeals.jsx');
  const head = c.slice(c.indexOf('<div className="sora-winter__head">'), c.indexOf('<div className="sora-winter__gridwrap">'));
  assert.match(head, /<img className="sora-winter__santa sora-winter__santa--3d" src="\/public\/img\/3d\/xmas-santa\.webp"/);
  assert.match(head, /<span className="sora-winter__waver" aria-hidden="true"><img src="\/public\/img\/3d\/xmas-santa-wave\.webp"/);
  const css = read('src/styles/sora-ds.css');
  assert.match(css, /\.sora-winter__waver img \{[^}]*animation: sw-wave 1\.6s steps\(16\) infinite;/);
  assert.match(css, /@keyframes sw-wave \{ from \{ transform: translateX\(0\); \} to \{ transform: translateX\(-100%\); \} \}/);
  assert.match(css, /\.sora-winter \.sora-winter__head \{ position: relative; margin-top: 38px; \}/);
  assert.match(css, /\.sora-winter__santa--3d \{ width: 48px; top: auto; bottom: -60px;/, 'seated under the heading, not on it');
});

if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
console.log('\nall passed');
