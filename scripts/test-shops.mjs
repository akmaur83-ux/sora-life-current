// SORA Stores (0074, owner 2026-12-22): the design engine, products opened inside a store, consent, and the wiring.
//   node scripts/test-shops.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from '@babel/core';
import * as D from '../src/lib/shopDesign.js';
import { storePrice } from '../src/lib/creatorStore.js';
import { isLocalPath } from '../src/lib/afterSignIn.js';
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message}`); failed += 1; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const js = transformSync(read('src/lib/shopScope.jsx').replace(/^import[^\n]*\n/gm, '').replace(/export const/g, 'const').replace(/export function/g, 'function'), { configFile: false, babelrc: false, presets: [['@babel/preset-react', { runtime: 'classic' }]] }).code;
const S = new Function('createContext', 'useContext', 'useMemo', 'storePrice', `${js}; return { shopView, insideShop, shopItemPath };`)(() => ({}), () => null, (f) => f(), storePrice);

test('every theme can be read: text, small text and buttons on their own grounds', () => {
  for (const t of D.SHOP_THEMES) {
    const p = D.palette(D.normalizeDesign({ theme: t.id }));
    for (const [a, b, n, w] of [[p.ink, p.bg, 7, 'ink'], [p.ink, p.surface, 7, 'ink on a card'], [p.muted, p.bg, 4.5, 'small text'], [p.muted, p.surface, 4.5, 'small text on a card'], [p.on, p.accent, 4.5, 'button'], [p.accent, p.bg, 3, 'accent']]) assert.ok(D.contrast(a, b) >= n, `${t.name}: ${w} is ${D.contrast(a, b).toFixed(2)}, wants ${n}`);
  }
});
test('any colours an owner picks still give a readable store', () => {
  const steps = ['00', '40', '80', 'C0', 'FF']; let n = 0;
  for (const r of steps) for (const g of steps) for (const b of steps) for (const accent of ['#FFFF00', '#000000', '#FFFFFF', '#3355CC', null]) {
    const p = D.palette(D.normalizeDesign({ bg: `#${r}${g}${b}`, accent })); n += 1;
    assert.ok(D.contrast(p.ink, p.bg) >= 4.4, `ink on ${p.bg}`); assert.ok(D.contrast(p.on, p.accent) >= 4.4, `button ${p.accent}`); assert.ok(D.contrast(p.muted, p.bg) >= 3.9, `muted on ${p.bg}: ${D.contrast(p.muted, p.bg)}`);
  }
  assert.equal(n, 625);
});
test('a stored design is only ever read through normalizeDesign: junk becomes defaults, lengths and lists are bounded', () => {
  const d = D.normalizeDesign({ theme: 'evil', bg: 'red;background:url(x)', accent: '#12', font: {}, front: '<script>', cover: 'x', notice: 'a'.repeat(500), links: { instagram: 'javascript:alert(1)', youtube: '@ok_name' }, chirpy: { line: 7, side: 'top' }, sections: [{ type: 'nope' }, { type: 'look', dots: [{ x: 999, y: -4, ref: 'f:abc' }, { x: 1, y: 1, ref: 'drop table' }] }, { type: 'quote', text: 'b'.repeat(999) }, { type: 'all', on: false }, ...Array(40).fill({ type: 'story' })] });
  assert.equal(d.theme, 'ivory'); assert.equal(d.bg, null); assert.equal(d.accent, null); assert.equal(d.front, 'boutique'); assert.equal(d.cover, null); assert.equal(d.notice.length, 90);
  assert.deepEqual(d.links, { instagram: '', youtube: 'ok_name' }); assert.equal(d.chirpy.side, 'left');
  const look = d.sections.find((s) => s.type === 'look'); assert.deepEqual(look.dots, [{ x: 96, y: 4, ref: 'f:abc' }]);
  assert.equal(d.sections.find((s) => s.type === 'quote').text.length, 160); assert.ok(d.sections.length <= 14); assert.equal(d.sections.find((s) => s.type === 'all').on, true, 'the full store can never be hidden');
  assert.equal(new Set(d.sections.map((s) => s.id)).size, d.sections.length, 'ids are unique');
  for (const x of [null, undefined, 'x', [], 5]) assert.equal(D.normalizeDesign(x).sections.at(-1).type, 'all');
  assert.deepEqual(D.normalizeDesign(d), d, 'saving what was read changes nothing');
});
test('ready-made looks are real choices; every section can be drawn; the largest design fits the database', () => {
  for (const p of D.PRESETS) { const d = D.normalizeDesign(p.set); for (const [k, v] of Object.entries(p.set)) assert.equal(d[k], v, `${p.name} ${k}`); }
  const view = read('src/components/shop/ShopView.jsx'); for (const t of D.SECTION_TYPES) if (t.id !== 'all') assert.ok(view.includes(`s.type === '${t.id}'`), t.id);
  const big = D.normalizeDesign({ sections: Array(14).fill(0).map((_, i) => ({ id: `s${i}`, type: 'story', title: 'x'.repeat(60), text: 'y'.repeat(600), photo: 123456 })) }); assert.ok(JSON.stringify(big).length < 16000);
});
test('a house bought with points stays the front of that store, and is offered to nobody else', () => {
  assert.equal(D.normalizeDesign({}, { level: 'maison' }).front, 'earned'); assert.equal(D.normalizeDesign({ front: 'earned' }, { level: 'studio' }).front, 'boutique'); assert.ok(!D.frontsFor({ level: 'studio' }).some((f) => f.id === 'earned'));
});
test('a product opened in a store carries the store’s price on every pack and size, never above its MRP, and the original is untouched', () => {
  const w = { price: 900, mrp: 1000, variants: [{ id: 1, price: 500, mrp: 540 }, { id: 2, price: null }] }; const a = S.shopView('w', w, 200);
  assert.equal(a.price, 1000); assert.equal(a.variants[0].price, 540); assert.equal(a.variants[1].price, null); assert.equal(a.discountPct, 0); assert.equal(w.price, 900); assert.equal(w.variants[0].price, 500);
  const f = S.shopView('f', { price: 1879, mrp: 2629, variants: [{ price_override: null }, { price_override: 2600 }] }, 100); assert.equal(f.price, 1979); assert.equal(f.variants[1].price_override, 2629); assert.equal(f.discountPct, 25); assert.equal(f.hasDiscount, true);
  const h = S.shopView('h', { price: 1499, mrp: 1899, sale_price: 1499, variants: [] }, 100); assert.equal(h.price, 1599); assert.equal(h.sale_price, 1599); assert.equal(h.discount_percent, 16);
  for (const k of ['w', 'f', 'h']) assert.equal(S.shopView(k, { price: 100, mrp: 100, variants: [] }, 999).price, 100);
});
test('SORA links tapped in a store stay in the store; the cart, checkout, account and policies do not', () => {
  assert.equal(S.insideShop('m', '/product/x-1?v=2'), '/s/m/p/w/x-1'); assert.equal(S.insideShop('m', '/fashion/p/a'), '/s/m/p/f/a'); assert.equal(S.insideShop('m', '/homeliving/p/b'), '/s/m/p/h/b');
  assert.equal(S.insideShop('m', '/shop?q=Biosash%20oil'), '/s/m?q=Biosash%20oil'); assert.equal(S.insideShop('m', '/category/skin-care'), '/s/m');
  for (const p of ['/cart', '/checkout', '/account/orders', '/s/other', '/returns', 'https://wa.me/1', '#x']) assert.equal(S.insideShop('m', p), null, p);
});
test('the shopper’s contact is shared only by their own tick, off until they choose', () => {
  const c = read('src/pages/Checkout.jsx'); assert.match(c, /\[shareWithStore, setShareWithStore\] = useState\(false\)/); assert.match(read('src/lib/payments.js'), /shareWithStore === true \? \{ shareWithStore: true \} : \{\}/);
  const sql = read('supabase/migrations/0074_shops.sql'); assert.match(sql, /'phone', case when c\.contact_ok then/); assert.doesNotMatch(sql, /'address'|'pincode'|customer->>'address/, 'an address never leaves SORA');
});
test('every hook on the checkout runs before its first early return (a late one took the page down in testing)', () => {
  const c = read('src/pages/Checkout.jsx'); const body = c.slice(c.indexOf('export default function Checkout')); const out = body.search(/\n  if \([^\n]*\) (?:return|\{\n\s+return)/); assert.ok(out > 0);
  assert.doesNotMatch(body.slice(out), /\n  (?:const [^\n]*= )?use(?:State|Effect|Memo|Ref|Callback|Store)\(/);
});
test('photos: only the owner’s folder, re-encoded in the browser, shown to shoppers after SORA’s OK', () => {
  const api = read('src/lib/shopApi.js'); assert.match(api, /`\$\{userId\}\/\$\{crypto\.randomUUID\(\)\}/); assert.match(read('supabase/migrations/0074_shops.sql'), /m\.store_id = s\.id and m\.status = 'approved'/);
});
test('after signing in, only a path on this site is followed', () => { for (const p of ['/stores/open', '/stores/my/products?new=1']) assert.ok(isLocalPath(p)); for (const p of ['//evil.com', 'https://evil.com', '/\\evil.com', 'javascript:1', '']) assert.ok(!isLocalPath(p), p); });
test('the store pages are their own chunks, their styles are not render-blocking, and the product rails that lead out are off', () => {
  const app = read('src/App.jsx'); for (const p of ['StorePage', 'Stores', 'OpenStore', 'MyStore']) assert.match(app, new RegExp(`lazy\\(\\(\\) => import\\('\\./pages/${p}\\.jsx'\\)\\)`));
  assert.ok(read('build/build-css.mjs').split('const DEFERRED')[1].includes("'src/styles/shops.css'")); const kit = read('src/components/pdp/PdpOwnerKit.jsx'); assert.equal((kit.match(/if \(inShop \|\|/g) || []).length, 4);
});
const share = await import('../api/_lib/share.js');
test('a store link shared on WhatsApp shows the store; a product shared from it shows the store’s price; names can’t break the page', () => {
  const html = read('index.html'); const store = { slug: 'm', title: 'Meera’s <b>"Edit"</b> $&', owner: 'Meera', tagline: 'Quiet luxury', design: { cover: 7 }, media: { 7: 'u/x.webp' } };
  const a = share.withStoreHead(html, { ok: true, store, picks: [{ image: '/img/a.webp' }] }, 'https://x.supabase.co');
  assert.ok(a.includes('og:image" content="https://x.supabase.co/storage/v1/object/public/store-media/u/x.webp"')); assert.ok(a.includes('Meera’s &lt;b&gt;&quot;Edit&quot;&lt;/b&gt; $&amp;')); assert.ok(!a.includes('<b>"Edit"')); assert.equal((a.match(/og:title/g) || []).length, 1);
  assert.equal(share.withStoreHead(html, { ok: false }), html); assert.equal(share.withStoreHead(html, null), html);
  const b = share.withProductHead(html, share.storeItemFacts(store, { kind: 'f', slug: 'bag', name: 'Bag', price: 1979, mrp: 2629, image: '/i.webp', in_stock: true }));
  assert.ok(b.includes('₹1,979')); assert.ok(b.includes('og:url" content="https://www.soralifestyle.in/s/m/p/f/bag"')); assert.ok(b.includes('rel="canonical" href="https://www.soralifestyle.in/fashion/p/bag"'));
  const v = JSON.parse(read('vercel.json')).rewrites.map((r) => r.source); assert.ok(v.indexOf('/s/:store') >= 0 && v.indexOf('/s/:store') < v.indexOf('/((?!api/).*)'));
});
console.log(failed ? `\n${failed} failed` : '\nall passed'); process.exit(failed ? 1 : 0);
