// Modicare (owner, 2026-12-29): a main brand beside Biosash and Atomy.  node scripts/test-modicare.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { modicarePicks, MODICARE_LISTING } from '../src/lib/modicare.js';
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
console.log('all passed');
