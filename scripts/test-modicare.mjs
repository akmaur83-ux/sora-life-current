// Modicare (owner, 2026-12-29): a main brand beside Biosash and Atomy.  node scripts/test-modicare.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { modicarePicks, MODICARE_LISTING } from '../src/lib/modicare.js';
import { mustChoose, optionWord, plainChoice } from '../src/lib/options.js';
import { BRANDS } from '../src/lib/brands.js';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

const p = (id, category, extra = {}) => ({ id, slug: `m${id}`, brand: 'Modicare', category, price: 100, stock: 1, image: 'x', ...extra });
const list = [p(1, 'personal-care'), p(2, 'supplements'), p(3, 'supplements'), p(4, 'skin-care'), p(5, 'skin-care', { stock: 0 }), p(6, 'skin-care', { brand: 'Atomy' }), p(7, 'skin-care', { image: null })];
assert.deepEqual(modicarePicks(list).map((x) => x.id), [4, 2, 1, 3], 'Modicare only, buyable, the kinds taking turns');
assert.equal(modicarePicks(list, 2).length, 2); assert.deepEqual(modicarePicks(null), []);

const shown = BRANDS.filter((b) => !b.tieUp);
assert.deepEqual(shown.slice(0, 3).map((b) => b.id), ['biosash', 'atomy', 'modicare'], 'a main brand'); assert.equal(shown.length, 10);
assert.equal(shown[2].href, MODICARE_LISTING); assert.equal(shown[2].page, '/brands/modicare');
assert.match(read('src/pages/Home.jsx'), /<BiosashRail \/>\n[^\n]*\n\s+<ModicareRail \/>/);
assert.match(read('api/sitemap.js'), /'\/brands\/modicare'/); assert.match(read('src/lib/storefrontContent.js'), /modicare: group\(/);

const { modicare } = JSON.parse(read('supabase/data/partners-modicare-2026-12-29.json'));
assert.equal(modicare.length, 121); assert.equal(new Set(modicare.map((x) => x.slug)).size, 121);
for (const x of modicare) {
  assert.ok(x.price > 0 && x.name.startsWith('Modicare ') && /^https:\/\/media\.modicare\.com\/ProductCategory\/thumb\/[^\s&]+$/.test(x.image), x.name);
  assert.doesNotMatch(`${x.name} ${x.desc}`, /\b(cure|treat|heal|immunity|weight loss|diabet|cancer|blood pressure|fairness|whiten|anti-?ageing|detox|kills?|germs?)/i, x.name);
}
// The rest of the range (owner, 2026-12-30: "modicare ke pure products nhi lge hain").
const full = JSON.parse(read('supabase/data/partners-modicare-full-2026-12-30.json')); const live = full.modicare.filter((x) => x.active);
assert.equal(new Set([...full.modicare, ...modicare].map((x) => x.slug)).size, full.modicare.length + 121, 'no slug twice');
const pids = full.modicare.flatMap((x) => x.options ? x.options.map((o) => o.pid) : [Number(x.id.slice(9))]); assert.equal(new Set(pids).size, pids.length, 'no Modicare product twice');
for (const x of full.modicare) {
  assert.ok(x.price > 0 && x.name.startsWith('Modicare ') && x.images.length && x.images.every((u) => /^https:\/\/media\.modicare\.com\/ProductCategory\/thumb\/[^\s&]+$/.test(u)), x.name);
  if (x.options) { assert.ok(x.options.length > 1 && new Set(x.options.map((o) => o.label)).size === x.options.length && x.options.every((o) => o.price > 0 && o.image), x.name); assert.equal(x.options[0].price, x.price, `${x.name}: the card's price is the first choice's`); }
}
for (const x of live) assert.doesNotMatch(`${x.name} ${x.desc}`, /\b(cures?|treats?|heals?|immunity|weight loss|diabet\w*|cancer|blood pressure|fairness|whitening|anti-?ageing|detox|kills?|germs?|fat burner)\b/i, x.name);
for (const x of full.fashion) { assert.ok(x.sizes.length && x.images.length && x.price > 0, x.name); if (x.kind !== 'Watch') assert.match(x.desc, /not solid gold/); }
assert.equal(new Set(full.fashion.map((x) => x.slug)).size, full.fashion.length);

// Shades and flavours (src/lib/options.js).
const v = (label, price = 100, stock = 5) => ({ id: label, label, price, stock });
const size = { price: 100, variants: [v('100 g'), v('200 g', 180)] }; const lip = { name: 'Silk Matte Lipstick', category: 'makeup', price: 100, variants: [v('Crimson', 100, 0), v('Rosy')] };
assert.equal(mustChoose(size), false); assert.equal(plainChoice(size), null, 'sizes behave as they did'); assert.equal(optionWord(size), 'pack size');
assert.equal(mustChoose(lip), true); assert.equal(optionWord(lip), 'shade'); assert.equal(plainChoice(lip).label, 'Rosy', 'a quick add names a shade that is in stock');
assert.equal(mustChoose({ variants: [v('Pack of 1 (50 g)'), v('Pack of 2 (100 g)')] }), false); assert.equal(mustChoose({ variants: [v('Rosy')] }), false); assert.equal(mustChoose(null), false);
for (const f of ['src/components/ProductCard.jsx', 'src/components/CompactProductCard.jsx']) assert.match(read(f), /mustChoose\(product\)/, f);
console.log('all passed');
