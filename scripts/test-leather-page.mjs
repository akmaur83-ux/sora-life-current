// The leather jacket page (owner, 2027-01-01): live buttons, no meaningless colour, "Before you buy".  node scripts/test-leather-page.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { realColour, selectionState } from '../src/lib/fashionPdp.js';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
assert.deepEqual(['As shown', 'as shown ', 'Black', '', null, undefined].map(realColour), [null, null, 'Black', null, null, null]);
const view = { price: 6599, sizes: ['M', 'L'], swatches: [{ colour: 'As shown' }], variants: [{ size: 'M', colour: 'As shown', stock: 3 }, { size: 'L', colour: 'As shown', stock: 3 }] };
assert.equal(selectionState(view, { size: 'M', colour: 'As shown' }).label, 'M');
assert.equal(selectionState({ ...view, swatches: [{ colour: 'Black' }], variants: [{ size: 'M', colour: 'Black', stock: 3 }] }, { size: 'M', colour: 'Black' }).label, 'M · Black');
const page = read('src/fashion/FashionProductPage.jsx');
assert.equal((page.match(/disabled=\{!st\.canAdd && !toChoose\}/g) || []).length, 4, 'all four buy buttons lead to the sizes until one is chosen');
assert.match(page, /const toChoose = st\.status === 'choose' && anyLive;/, 'a sold-out piece keeps its buttons off');
const a = read('src/fashion/LeatherAssure.jsx').replace(/^\/\/.*$/gm, '');
assert.doesNotMatch(a, /no questions|any reason|free exchange|size exchange|guarantee|100%|best|premium/i, 'nothing the returns policy does not say');
assert.match(a, /An unopened piece can come back too/); assert.match(a, /to="\/returns"/);
console.log('all passed');
