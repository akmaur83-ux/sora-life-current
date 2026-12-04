// Order item photographs in the admin (owner, 2026-12-04: "orders ki pic nhi dikhti, pta ni chlta
// konsa order hai ... system bnao ki pics whi dikh jaye"). Read-only lookups; no order data changes.
//   node scripts/test-order-pictures.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); failed++; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const api = read('src/lib/adminApi.js');
const page = read('src/admin/pages/Orders.jsx');

test('photographs are looked up by product id, read-only: wellness in products, fashion and home living in catalogue_products', () => {
  const fn = api.slice(api.indexOf('export async function adminOrderItemPictures'), api.indexOf('export function orderThumb'));
  assert.match(fn, /supabase\.from\('products'\)\.select\('id, slug, image_url'\)\.in\('id', nums\)/);
  assert.match(fn, /supabase\.from\('catalogue_products'\)\.select\('id, slug, store, images'\)\.in\('id', uuids\)/);
  assert.doesNotMatch(fn, /\.(update|insert|upsert|delete|rpc)\(/, 'nothing is written');
  assert.match(fn, /r\.store === 'fashion' \? `\/fashion\/p\/\$\{r\.slug\}` : r\.store === 'homeliving' \? `\/homeliving\/p\/\$\{r\.slug\}`/);
});

test('the orders list shows each order’s first photographs and its first item; an order’s items show a larger photograph opening the product page; the packing slip carries them', () => {
  assert.match(page, /o\.items\.slice\(0, 2\)\.map\(\(it, i\) => <ItemPic key=\{i\} pic=\{pics\[orderItemKey\(it\)\]\} name=\{it\.name\} size=\{i \? 30 : 48\} \/>\)/);
  assert.match(page, /<span className="adm-order-id__item">\{o\.items\[0\]\.name\}/);
  assert.match(page, /<ItemPic pic=\{pics\[orderItemKey\(it\)\]\} name=\{it\.name\} size=\{72\} \/><\/a>/);
  assert.match(page, /\{slipOrder && <PackingSlip order=\{slipOrder\} pics=\{pics\} \/>\}/);
  assert.match(page, /adminOrderItemPictures\(orders\)\.then\(\(p\) => \{ if \(live\) setPics/);
  assert.match(page, /\.catch\(\(\) => \{ \/\* the orders still show without them \*\/ \}\)/, 'a failed lookup never hides the orders');
});

test('thumbnails: Shopify and Atomy images are asked for small; others as they are', async () => {
  const src = api.slice(api.indexOf('export function orderThumb'));
  const orderThumb = new Function(`${src.slice(0, src.indexOf('\n}\n') + 2).replace('export ', '')}; return orderThumb;`)();
  assert.equal(orderThumb('https://cdn.shopify.com/s/files/a.jpg?width=1000', 160), 'https://cdn.shopify.com/s/files/a.jpg?width=160');
  assert.equal(orderThumb('https://cdn.shopify.com/s/files/a.jpg', 160), 'https://cdn.shopify.com/s/files/a.jpg?width=160');
  assert.equal(orderThumb('https://image.atomy.com/IN/goods/D1/D1_00.jpg?w=1000&h=1000', 160), 'https://image.atomy.com/IN/goods/D1/D1_00.jpg?w=160&h=160');
  assert.equal(orderThumb('/img/opt/x.webp'), '/img/opt/x.webp');
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
