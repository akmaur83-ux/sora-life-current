// Delivery ₹49, free from ₹999; smallest order ₹500 (owner, 2026-12-30).  node scripts/test-delivery-rule.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as r from '../src/lib/deliveryRule.js';
import { computeOrderTotal } from '../api/_lib/pricing.js';
import { execFileSync } from 'node:child_process';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
assert.deepEqual([499, 500, 998, 999, 5000].map((n) => [r.deliveryFeeFor(n), r.shortOfMinimum(n), r.shortOfFree(n)]), [[49, 1, 500], [49, 0, 499], [49, 0, 1], [0, 0, 0], [0, 0, 0]]);
assert.deepEqual([r.deliveryFeeFor(undefined), r.shortOfMinimum(NaN), r.shortOfMinimum(-5)], [49, 500, 500], 'nonsense never makes delivery free');
for (const n of [500, 750, 998, 999, 1500]) {
  const t = computeOrderTotal([{ id: 'x', qty: 1 }], [{ id: 1, biosash_id: 'x', name: 'x', original_price: n, sale_price: n, discount_percent: 0, stock: true, is_active: true }], 'std', { taxConfig: { mode: 'inclusive', rate: 0 } });
  assert.equal(t.shipping, r.deliveryFeeFor(n)); assert.equal(t.total, n + r.deliveryFeeFor(n)); assert.equal(t.breakdown.totalSavings, 0, 'free delivery is not dressed up as a saving');
}
// The server refuses a small order before anything is written or charged.
const co = read('api/razorpay/create-order.js'); const at = co.indexOf('shortOfMinimum(bd.itemTotal) > 0');
assert.ok(at > co.indexOf('let totals = computeOrderTotal') && at < co.indexOf('const orderNumber = generateOrderNumber()'), 'checked on the server, before the order');
for (const f of ['src/pages/Cart.jsx', 'src/pages/Checkout.jsx']) assert.match(read(f), /shortOfMinimum\(subtotal\) > 0/, f);
// No page still promises free delivery on everything.
const src = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'src', 'api'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }).split('\n').filter((f) => /\.jsx?$/.test(f));
for (const f of src) for (const line of read(f).split('\n')) {
  if (/^\s*(\/\/|\*|\{?\/\*)/.test(line)) continue;
  assert.doesNotMatch(line, /free standard (delivery|shipping)|free (delivery|shipping)[^₹]{0,14}(every|all) order|free on (every|eligible)|Free delivery in 6/i, f);
}
console.log('all passed');
