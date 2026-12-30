// ============================================================
// Payment / order hardening regression tests.
//
// Covers the defects fixed in the security pass:
//   1. Webhook idempotency  — authorized -> captured must both apply, and a
//      redelivery of the same transition must not re-apply.
//   2. /verify              — a valid callback signature is not proof of
//      capture; Razorpay's own payment state decides.
//   3. Inventory / variants — server owns stock, quantity and variant identity.
//   4. Coupons              — COD consumes its coupon like prepaid does.
//   5. COD                  — required delivery fields, duplicate submits.
//   6. Shipping             — flat per-method fee, no basket-value threshold.
//
// NO NETWORK, NO SECRETS, NO REAL PAYMENTS. Supabase REST and the Razorpay
// API are both replaced by an in-memory fake that speaks just enough
// PostgREST to exercise the real handlers unmodified.
//
// Run: node scripts/test-payment-hardening.mjs
// ============================================================
// The fake Supabase/Razorpay world lives in one module so this suite and
// the concurrency stress suite cannot drift apart. Importing it installs
// the fake environment; no real credentials are involved.
import { readFileSync } from 'node:fs';
import {
  makeWorld, mockRes, sign, webhookReq, PENDING_ORDER, KEY_SECRET, WEBHOOK_SECRET,
} from './lib/payment-test-harness.mjs';

const { computeOrderTotal, validateCartPayload, normalizeCartLines } = await import('../api/_lib/pricing.js');
const verifyHandler = (await import('../api/razorpay/verify.js')).default;
const webhookHandler = (await import('../api/razorpay/webhook.js')).default;
const createOrderHandler = (await import('../api/razorpay/create-order.js')).default;
const checkoutSource = readFileSync(new URL('../src/pages/Checkout.jsx', import.meta.url), 'utf8');

let passed = 0, failed = 0;
let currentTest = '(startup)';

// A payment suite must never exit non-zero without saying why. Node kills
// the process on an unhandled rejection, which would otherwise surface as a
// bare exit code with every visible line reading PASS — impossible to
// diagnose after the fact. These handlers attribute it to the test that was
// running and print the stack.
function reportFatal(kind, err) {
  console.error(`\n  FATAL ${kind} during: ${currentTest}`);
  console.error(`  ${err && err.stack ? err.stack : err}`);
  console.error(`\n${passed} passed, ${failed + 1} failed (aborted)\n`);
  process.exit(1);
}
process.on('unhandledRejection', (err) => reportFatal('unhandledRejection', err));
process.on('uncaughtException', (err) => reportFatal('uncaughtException', err));

async function test(name, fn) {
  currentTest = name;
  try { await fn(); console.log(`  PASS  ${name}`); passed++; }
  catch (e) { console.log(`  FAIL  ${name}\n        ${e.message}`); failed++; }
}
function eq(a, b, msg) {
  if (a !== b) throw new Error(`${msg || 'not equal'}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
}
function ok(v, msg) { if (!v) throw new Error(msg || 'expected truthy'); }

// ============================================================
console.log('\n— Webhook: event-level idempotency —');
// ============================================================

await test('authorized then captured BOTH apply (the capture is not swallowed)', async () => {
  const w = makeWorld({ orders: [PENDING_ORDER] });
  const entity = { id: 'pay_A', order_id: 'order_RZ1', amount: 47200, currency: 'INR' };

  const r1 = mockRes();
  await webhookHandler(webhookReq('payment.authorized', entity), r1);
  eq(r1.statusCode, 200, 'authorized acknowledged');
  eq(w.orders[0].payment_status, 'pending', 'authorized alone must not mark paid');

  const r2 = mockRes();
  await webhookHandler(webhookReq('payment.captured', entity), r2);
  eq(r2.statusCode, 200);
  eq(w.orders[0].payment_status, 'paid', 'capture after authorize MUST mark the order paid');
  eq(w.orders[0].status, 'paid');
  ok(w.orders[0].invoice_number, 'invoice issued on capture');
});

await test('a redelivered payment.captured does not re-apply side effects', async () => {
  const w = makeWorld({
    orders: [{ ...PENDING_ORDER, coupon_code: 'SAVE10' }],
    coupons: [{ id: 'c1', code: 'SAVE10', is_active: true, usage_limit: 5, used_count: 0 }],
  });
  const entity = { id: 'pay_B', order_id: 'order_RZ1', amount: 47200, currency: 'INR' };

  await webhookHandler(webhookReq('payment.captured', entity), mockRes());
  eq(w.coupons[0].used_count, 1, 'coupon consumed once');
  const paidAt = w.orders[0].paid_at;

  const r2 = mockRes();
  await webhookHandler(webhookReq('payment.captured', entity), r2);
  eq(r2.statusCode, 200);
  eq(w.coupons[0].used_count, 1, 'coupon must NOT be consumed twice');
  eq(w.orders[0].paid_at, paidAt, 'paid_at must not be rewritten');
});

await test('duplicate delivery of the exact same event is safe', async () => {
  const w = makeWorld({ orders: [PENDING_ORDER] });
  const entity = { id: 'pay_C', order_id: 'order_RZ1', amount: 47200, currency: 'INR' };
  const req = webhookReq('payment.authorized', entity);
  await webhookHandler(req, mockRes());
  const r2 = mockRes();
  await webhookHandler(req, r2);
  eq(r2.statusCode, 200);
  eq(w.transactions.length, 1, 'ledger deduplicated by payment id');
});

await test('a transient DB failure returns 5xx and the retry still settles the order', async () => {
  const w = makeWorld({ orders: [PENDING_ORDER] });
  const entity = { id: 'pay_D', order_id: 'order_RZ1', amount: 47200, currency: 'INR' };
  const req = webhookReq('payment.captured', entity);

  w.failNextOrderPatch = true;
  const r1 = mockRes();
  await webhookHandler(req, r1);
  eq(r1.statusCode, 500, 'server fault must be 5xx so Razorpay retries');
  eq(w.orders[0].payment_status, 'pending', 'not paid yet');

  // Razorpay redelivers. The ledger row already exists — that must not stop it.
  const r2 = mockRes();
  await webhookHandler(req, r2);
  eq(r2.statusCode, 200);
  eq(w.orders[0].payment_status, 'paid', 'retry after a transient failure MUST still settle');
});

await test('a late payment.failed cannot knock a paid order back to failed', async () => {
  const w = makeWorld({ orders: [PENDING_ORDER] });
  await webhookHandler(webhookReq('payment.captured', {
    id: 'pay_E1', order_id: 'order_RZ1', amount: 47200, currency: 'INR',
  }), mockRes());
  eq(w.orders[0].payment_status, 'paid');

  const r = mockRes();
  await webhookHandler(webhookReq('payment.failed', {
    id: 'pay_E2', order_id: 'order_RZ1', amount: 47200, currency: 'INR',
    error_description: 'stale earlier attempt',
  }), r);
  eq(r.statusCode, 200);
  eq(w.orders[0].payment_status, 'paid', 'payment state must be monotonic');
});

await test('concurrent duplicate captures settle the order exactly once', async () => {
  const w = makeWorld({
    orders: [{ ...PENDING_ORDER, coupon_code: 'SAVE10' }],
    coupons: [{ id: 'c1', code: 'SAVE10', is_active: true, usage_limit: 5, used_count: 0 }],
  });
  const entity = { id: 'pay_F', order_id: 'order_RZ1', amount: 47200, currency: 'INR' };
  const results = await Promise.all([
    (async () => { const r = mockRes(); await webhookHandler(webhookReq('payment.captured', entity), r); return r; })(),
    (async () => { const r = mockRes(); await webhookHandler(webhookReq('payment.captured', entity), r); return r; })(),
  ]);
  ok(results.every((r) => r.statusCode === 200), 'both acknowledged');
  eq(w.orders[0].payment_status, 'paid');
  eq(w.coupons[0].used_count, 1, 'coupon consumed exactly once under concurrency');
});

await test('an amount mismatch is never marked paid', async () => {
  const w = makeWorld({ orders: [PENDING_ORDER] });
  const r = mockRes();
  await webhookHandler(webhookReq('payment.captured', {
    id: 'pay_G', order_id: 'order_RZ1', amount: 100, currency: 'INR',
  }), r);
  eq(r.body.mismatch, true);
  eq(w.orders[0].payment_status, 'failed');
});

await test('a forged webhook signature is rejected and records nothing', async () => {
  const w = makeWorld({ orders: [PENDING_ORDER] });
  const r = mockRes();
  await webhookHandler({
    method: 'POST',
    headers: { 'x-razorpay-signature': 'f'.repeat(64) },
    body: JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'x', order_id: 'order_RZ1', amount: 47200 } } } }),
  }, r);
  eq(r.statusCode, 400);
  eq(w.transactions.length, 0);
  eq(w.orders[0].payment_status, 'pending');
});

// ============================================================
console.log('\n— /verify: capture is proved against Razorpay, not the callback —');
// ============================================================

await test('valid HMAC + CAPTURED payment marks the order paid', async () => {
  const w = makeWorld({
    orders: [PENDING_ORDER],
    payments: { pay_V1: { id: 'pay_V1', order_id: 'order_RZ1', status: 'captured', amount: 47200 } },
  });
  const r = mockRes();
  await verifyHandler({
    method: 'POST', headers: {},
    body: { razorpay_order_id: 'order_RZ1', razorpay_payment_id: 'pay_V1', razorpay_signature: sign('order_RZ1', 'pay_V1') },
  }, r);
  eq(r.statusCode, 200);
  eq(r.body.verified, true);
  eq(w.orders[0].payment_status, 'paid');
  eq(w.calls.paymentLookups, 1, 'Razorpay was actually consulted');
});

await test('valid HMAC + AUTHORIZED-not-captured payment must NOT mark paid', async () => {
  const w = makeWorld({
    orders: [PENDING_ORDER],
    payments: { pay_V2: { id: 'pay_V2', order_id: 'order_RZ1', status: 'authorized', amount: 47200 } },
  });
  const r = mockRes();
  await verifyHandler({
    method: 'POST', headers: {},
    body: { razorpay_order_id: 'order_RZ1', razorpay_payment_id: 'pay_V2', razorpay_signature: sign('order_RZ1', 'pay_V2') },
  }, r);
  eq(r.body.verified, false, 'a held authorization is not a payment');
  eq(r.body.pending, true);
  eq(w.orders[0].payment_status, 'pending', 'order must stay pending, not paid');
});

await test('invalid HMAC is rejected and never consults Razorpay', async () => {
  const w = makeWorld({
    orders: [PENDING_ORDER],
    payments: { pay_V3: { id: 'pay_V3', order_id: 'order_RZ1', status: 'captured', amount: 47200 } },
  });
  const r = mockRes();
  await verifyHandler({
    method: 'POST', headers: {},
    body: { razorpay_order_id: 'order_RZ1', razorpay_payment_id: 'pay_V3', razorpay_signature: 'f'.repeat(64) },
  }, r);
  eq(r.statusCode, 400);
  eq(r.body.verified, false);
  eq(w.orders[0].payment_status, 'failed');
  eq(w.calls.paymentLookups, 0, 'signature gate runs first');
});

await test('an invalid verify AFTER the order is paid cannot mark it failed', async () => {
  const w = makeWorld({
    orders: [{ ...PENDING_ORDER, status: 'paid', payment_status: 'paid' }],
  });
  const r = mockRes();
  await verifyHandler({
    method: 'POST', headers: {},
    body: { razorpay_order_id: 'order_RZ1', razorpay_payment_id: 'pay_X', razorpay_signature: 'f'.repeat(64) },
  }, r);
  eq(w.orders[0].payment_status, 'paid', 'paid must never regress');
});

await test('an invalid verify racing a valid one cannot undo the payment', async () => {
  const w = makeWorld({
    orders: [PENDING_ORDER],
    payments: { pay_V4: { id: 'pay_V4', order_id: 'order_RZ1', status: 'captured', amount: 47200 } },
  });
  // The forged request reads a PENDING order, then the genuine one completes
  // before the forged request gets to write. Its write must find nothing.
  w.beforeOrderPatch = async () => {
    const good = mockRes();
    await verifyHandler({
      method: 'POST', headers: {},
      body: { razorpay_order_id: 'order_RZ1', razorpay_payment_id: 'pay_V4', razorpay_signature: sign('order_RZ1', 'pay_V4') },
    }, good);
    eq(good.body.verified, true, 'genuine verify wins');
  };
  const bad = mockRes();
  await verifyHandler({
    method: 'POST', headers: {},
    body: { razorpay_order_id: 'order_RZ1', razorpay_payment_id: 'pay_BAD', razorpay_signature: 'f'.repeat(64) },
  }, bad);
  eq(w.orders[0].payment_status, 'paid', 'the losing forged write must not apply');
});

await test('repeated valid verify is idempotent and does not double-consume', async () => {
  const w = makeWorld({
    orders: [{ ...PENDING_ORDER, coupon_code: 'SAVE10' }],
    coupons: [{ id: 'c1', code: 'SAVE10', is_active: true, usage_limit: 5, used_count: 0 }],
    payments: { pay_V5: { id: 'pay_V5', order_id: 'order_RZ1', status: 'captured', amount: 47200 } },
  });
  const req = () => ({
    method: 'POST', headers: {},
    body: { razorpay_order_id: 'order_RZ1', razorpay_payment_id: 'pay_V5', razorpay_signature: sign('order_RZ1', 'pay_V5') },
  });
  const r1 = mockRes(); await verifyHandler(req(), r1);
  const r2 = mockRes(); await verifyHandler(req(), r2);
  eq(r1.body.verified, true);
  eq(r2.body.verified, true, 'second call reports the same success');
  eq(r2.body.alreadyProcessed, true);
  eq(w.coupons[0].used_count, 1, 'coupon consumed exactly once');
});

await test('a Razorpay lookup failure leaves the order untouched (unknown != paid)', async () => {
  const w = makeWorld({
    orders: [PENDING_ORDER],
    payments: { pay_V6: { __networkError: true } },
  });
  const r = mockRes();
  await verifyHandler({
    method: 'POST', headers: {},
    body: { razorpay_order_id: 'order_RZ1', razorpay_payment_id: 'pay_V6', razorpay_signature: sign('order_RZ1', 'pay_V6') },
  }, r);
  eq(r.statusCode, 503);
  eq(w.orders[0].payment_status, 'pending', 'neither paid nor failed');
});

await test('a captured payment for a DIFFERENT order is rejected', async () => {
  const w = makeWorld({
    orders: [PENDING_ORDER],
    payments: { pay_V7: { id: 'pay_V7', order_id: 'order_SOMETHING_ELSE', status: 'captured', amount: 47200 } },
  });
  const r = mockRes();
  await verifyHandler({
    method: 'POST', headers: {},
    body: { razorpay_order_id: 'order_RZ1', razorpay_payment_id: 'pay_V7', razorpay_signature: sign('order_RZ1', 'pay_V7') },
  }, r);
  eq(r.statusCode, 400);
  eq(w.orders[0].payment_status, 'pending');
});

await test('no response from /verify leaks a secret or a stack trace', async () => {
  const w = makeWorld({ orders: [PENDING_ORDER], payments: { pay_V8: { __networkError: true } } });
  const bodies = [];
  for (const sig of ['f'.repeat(64), sign('order_RZ1', 'pay_V8')]) {
    const r = mockRes();
    await verifyHandler({
      method: 'POST', headers: {},
      body: { razorpay_order_id: 'order_RZ1', razorpay_payment_id: 'pay_V8', razorpay_signature: sig },
    }, r);
    bodies.push(JSON.stringify(r.body));
  }
  const blob = bodies.join(' ');
  for (const secret of [KEY_SECRET, WEBHOOK_SECRET, process.env.SUPABASE_SERVICE_ROLE_KEY]) {
    ok(!blob.includes(secret), 'a secret leaked into a response body');
  }
  ok(!/\bat \w+ \(/.test(blob), 'a stack trace leaked into a response body');
});

// ============================================================
console.log('\n— Inventory, variants and quantity —');
// ============================================================

const P = {
  id: 101, biosash_id: 'b115', name: 'Diabo Juice',
  original_price: 999, sale_price: 749, discount_percent: 25, is_active: true, stock: true,
};
const P_OUT = { ...P, id: 102, biosash_id: 'b116', name: 'Sold Out Item', stock: false };
const V = [
  { id: 'v250', product_id: 101, label: '250 ml', sku: 'A', mrp: 999, sale_price: 749, stock: 6, is_active: true },
  { id: 'vOut', product_id: 101, label: '1 L', sku: 'B', mrp: 2499, sale_price: 2199, stock: 0, is_active: true },
  { id: 'vOff', product_id: 101, label: '500 ml', sku: 'C', mrp: 1499, sale_price: 1199, stock: 5, is_active: false },
  { id: 'vAlien', product_id: 999, label: '250 ml', sku: 'D', mrp: 100, sale_price: 50, stock: 5, is_active: true },
];
const NO_TAX = { rate: 0, mode: 'inclusive', sellerState: null };
const price = (items, rows = [P, P_OUT]) =>
  computeOrderTotal(items, rows, 'std', { variantRows: V, taxConfig: NO_TAX });

await test('quantity within variant stock is accepted', () => {
  const r = price([{ id: 'b115', qty: 6, variantId: 'v250' }]);
  ok(r.ok, r.error);
  eq(r.lines[0].qty, 6);
});

await test('quantity ABOVE variant stock is rejected', () => {
  const r = price([{ id: 'b115', qty: 7, variantId: 'v250' }]);
  ok(!r.ok, 'must reject 7 when only 6 are in stock');
  ok(/only 6/i.test(r.error), `unexpected message: ${r.error}`);
});

await test('a sold-out variant is rejected', () => {
  ok(!price([{ id: 'b115', qty: 1, variantId: 'vOut' }]).ok);
});

await test('a sold-out BASE product is rejected', () => {
  const r = price([{ id: 'b116', qty: 1 }]);
  ok(!r.ok, 'base product stock was previously not checked at all');
  ok(/out of stock/i.test(r.error), r.error);
});

await test('an inactive (stale) variant is rejected', () => {
  ok(!price([{ id: 'b115', qty: 1, variantId: 'vOff' }]).ok);
});

await test('an unknown variant id is rejected', () => {
  ok(!price([{ id: 'b115', qty: 1, variantId: 'v-does-not-exist' }]).ok);
});

await test("another product's variant is rejected", () => {
  ok(!price([{ id: 'b115', qty: 1, variantId: 'vAlien' }]).ok);
});

await test('duplicate cart lines are aggregated into one line', () => {
  const r = price([
    { id: 'b115', qty: 2, variantId: 'v250' },
    { id: 'b115', qty: 3, variantId: 'v250' },
  ]);
  ok(r.ok, r.error);
  eq(r.lines.length, 1, 'must collapse to a single line');
  eq(r.lines[0].qty, 5);
  eq(r.total, 749 * 5);
});

await test('duplicate cart lines that TOGETHER exceed stock are rejected', () => {
  const r = price([
    { id: 'b115', qty: 4, variantId: 'v250' },
    { id: 'b115', qty: 5, variantId: 'v250' },
  ]);
  ok(!r.ok, '4 + 5 = 9 against 6 in stock must fail — each line used to pass alone');
});

await test('splitting a line cannot walk past the per-line quantity cap', () => {
  const r = validateCartPayload([
    { id: 'b115', qty: 20 }, { id: 'b115', qty: 20 },
  ]);
  ok(!r.ok, 'merged quantity of 40 must fail the cap of 20');
});

await test('the same product with DIFFERENT variants stays two lines', () => {
  const r = normalizeCartLines([
    { id: 'b115', qty: 1, variantId: 'v250', variant: null },
    { id: 'b115', qty: 1, variantId: 'vOther', variant: null },
  ]);
  ok(r.ok);
  eq(r.items.length, 2);
});

await test('a client variant LABEL without a variant id is not persisted', () => {
  const r = price([{ id: 'b115', qty: 1, variant: '5 Litre Drum' }]);
  ok(r.ok, r.error);
  eq(r.lines[0].variant, null, 'untrusted label must not survive onto the order line');
  eq(r.lines[0].unit_price, 749, 'and it must not change the price');
});

await test('client-supplied prices are ignored entirely', () => {
  const { items } = validateCartPayload([{ id: 'b115', qty: 1, price: 1, sale_price: 1, amount: 1 }]);
  eq(price(items).total, 798, '749 + ₹49 delivery');
});

// ============================================================
console.log('\n— Delivery: ₹49, free from ₹999 —');
// ============================================================

for (const [subtotal, unit] of [[100, 100], [699, 699], [700, 700], [5000, 5000]]) {
  await test(`₹${subtotal} basket -> the standard fee, and a withdrawn method cannot be charged`, () => {
    const fee = subtotal >= 999 ? 0 : 49;
    const row = { ...P, sale_price: unit, original_price: unit, discount_percent: 0 };
    const at = (m) => computeOrderTotal([{ id: 'b115', qty: 1 }], [row], m, { taxConfig: NO_TAX });
    eq(at('std').shipping, fee, 'standard');
    // Express and Scheduled were withdrawn. A payload still naming one is
    // priced AND stored as Standard — never charged the retired fee.
    eq(at('exp').shipping, fee, 'express cannot be charged');
    eq(at('sched').shipping, fee, 'scheduled cannot be charged');
    eq(at('exp').deliveryMethod, 'std', 'express is recorded as standard');
    eq(at('sched').deliveryMethod, 'std', 'scheduled is recorded as standard');
    eq(at('exp').total, subtotal + fee);
    eq(at('sched').total, subtotal + fee);
  });
}

// ============================================================
console.log('\n— COD order hardening —');
// ============================================================

const COD_WORLD = () => makeWorld({
  products: [P],
  variants: V,
  coupons: [{ id: 'c1', code: 'SAVE10', is_active: true, type: 'flat', value: 10, usage_limit: 1, used_count: 0, min_order_value: 0 }],
});
const codBody = (over = {}) => ({
  items: [{ id: 'b115', qty: 1 }],
  delivery: 'std',
  paymentMethod: 'cod',
  customer: {
    firstName: 'Asha', lastName: 'K', email: 'a@example.com', phone: '9876543210',
    address: '12 Rose Lane', city: 'Amritsar', state: 'Punjab', pin: '143001',
  },
  ...over,
});

await test('a COD order with complete details is created', async () => {
  const w = COD_WORLD();
  const r = mockRes();
  await createOrderHandler({ method: 'POST', headers: {}, body: codBody() }, r);
  eq(r.statusCode, 200);
  eq(r.body.paymentMethod, 'cod');
  eq(w.orders.length, 1);
});

for (const [field, label] of [['address', 'street address'], ['phone', 'phone'], ['city', 'city'], ['pin', 'PIN code'], ['state', 'state'], ['firstName', 'first name']]) {
  await test(`COD with an empty ${label} is rejected`, async () => {
    const w = COD_WORLD();
    const r = mockRes();
    const c = { ...codBody().customer, [field]: '' };
    await createOrderHandler({ method: 'POST', headers: {}, body: codBody({ customer: c }) }, r);
    eq(r.statusCode, 400, `empty ${field} must be rejected`);
    eq(w.orders.length, 0, 'no undeliverable order may be written');
  });
}

await test('COD with a malformed PIN code is rejected', async () => {
  const w = COD_WORLD();
  const r = mockRes();
  await createOrderHandler({ method: 'POST', headers: {}, body: codBody({ customer: { ...codBody().customer, pin: '12' } }) }, r);
  eq(r.statusCode, 400);
  eq(w.orders.length, 0);
});

await test('COD with an empty cart is rejected', async () => {
  const w = COD_WORLD();
  const r = mockRes();
  await createOrderHandler({ method: 'POST', headers: {}, body: codBody({ items: [] }) }, r);
  eq(r.statusCode, 400);
  eq(w.orders.length, 0);
});

await test('a resubmitted COD order with the same key reuses the original order', async () => {
  const w = COD_WORLD();
  const req = () => ({ method: 'POST', headers: { 'idempotency-key': 'submit-abc-123' }, body: codBody() });
  const r1 = mockRes(); await createOrderHandler(req(), r1);
  const r2 = mockRes(); await createOrderHandler(req(), r2);
  eq(w.orders.length, 1, 'a duplicate submit must not create a second order');
  eq(r2.body.orderNumber, r1.body.orderNumber, 'and must return the original');
  eq(r2.body.duplicate, true);
});

await test('two concurrent COD submits with one key still yield one order', async () => {
  const w = COD_WORLD();
  const req = () => ({ method: 'POST', headers: { 'idempotency-key': 'submit-race-1' }, body: codBody() });
  const [r1, r2] = await Promise.all([
    (async () => { const r = mockRes(); await createOrderHandler(req(), r); return r; })(),
    (async () => { const r = mockRes(); await createOrderHandler(req(), r); return r; })(),
  ]);
  eq(w.orders.length, 1, 'the unique index must decide the winner');
  eq(r1.body.orderNumber, r2.body.orderNumber);
});

await test('a DIFFERENT key still creates a legitimately separate order', async () => {
  const w = COD_WORLD();
  const r1 = mockRes();
  await createOrderHandler({ method: 'POST', headers: { 'idempotency-key': 'submit-one' }, body: codBody() }, r1);
  const r2 = mockRes();
  await createOrderHandler({ method: 'POST', headers: { 'idempotency-key': 'submit-two' }, body: codBody() }, r2);
  eq(w.orders.length, 2, 'a genuine reorder must not be swallowed');
  ok(r1.body.orderNumber !== r2.body.orderNumber);
});

await test('a COD order whose number is already taken is retried once with a fresh number', async () => {
  const w = COD_WORLD();
  w.clashNextOrderNumbers = 1;
  const r = mockRes();
  await createOrderHandler({ method: 'POST', headers: { 'idempotency-key': 'submit-clash-1' }, body: codBody() }, r);
  eq(r.statusCode, 200, 'the customer who drew a taken number still gets their order');
  eq(w.orders.length, 1);
  eq(w.clashedOrderNumbers.length, 1, 'one rejected attempt');
  ok(w.orders[0].order_number !== w.clashedOrderNumbers[0], 'the retry drew a fresh number');
  eq(r.body.orderNumber, w.orders[0].order_number, 'the customer is shown the stored number');
  eq(r.body.duplicate, undefined, 'a number clash is not a duplicate submit');
});

await test('a second order_number clash fails cleanly: one retry, never a loop', async () => {
  const w = COD_WORLD();
  w.clashNextOrderNumbers = 2;
  const r = mockRes();
  await createOrderHandler({ method: 'POST', headers: { 'idempotency-key': 'submit-clash-2' }, body: codBody() }, r);
  eq(r.statusCode, 500);
  eq(w.orders.length, 0);
  eq(w.calls.orderInserts, 2, 'the original insert plus exactly one retry');
});

await test('a same-key race is replayed, never retried with a fresh number', async () => {
  const w = COD_WORLD();
  const req = () => ({ method: 'POST', headers: { 'idempotency-key': 'submit-race-2' }, body: codBody() });
  const [r1, r2] = await Promise.all([
    (async () => { const r = mockRes(); await createOrderHandler(req(), r); return r; })(),
    (async () => { const r = mockRes(); await createOrderHandler(req(), r); return r; })(),
  ]);
  eq(w.orders.length, 1);
  eq(w.calls.orderInserts, 2, 'one insert per submit: the loser hit the KEY index and replayed');
  eq(w.clashedOrderNumbers.length, 0);
  eq(r1.body.orderNumber, r2.body.orderNumber);
});

await test('COD pricing is recomputed server-side, not taken from the client', async () => {
  const w = COD_WORLD();
  const r = mockRes();
  await createOrderHandler({
    method: 'POST', headers: {},
    body: codBody({ items: [{ id: 'b115', qty: 1, price: 1 }], amount: 1, total: 1 }),
  }, r);
  eq(w.orders[0].amount_paise, 79800, 'server price, not the client’s ₹1');
});

await test('COD stock is revalidated server-side', async () => {
  const w = COD_WORLD();
  const r = mockRes();
  await createOrderHandler({ method: 'POST', headers: {}, body: codBody({ items: [{ id: 'b115', qty: 7, variantId: 'v250' }] }) }, r);
  eq(r.statusCode, 400, 'over-stock COD must be rejected');
  eq(w.orders.length, 0);
});

// ============================================================
console.log('\n— Prepaid order idempotency + Checkout contract —');
// ============================================================

const onlineBody = (overrides = {}) => ({
  items: [{ id: 'b115', qty: 1 }],
  delivery: 'std',
  paymentMethod: 'online',
  customer: {
    firstName: 'Asha', lastName: 'K', email: 'a@example.com', phone: '9876543210',
    address: '12 Rose Lane', city: 'Amritsar', state: 'Punjab', pin: '143001',
  },
  ...overrides,
});

const ONLINE_PRODUCT = {
  id: 101, biosash_id: 'b115', name: 'Diabo Juice',
  original_price: 999, sale_price: 749, discount_percent: 25, is_active: true, stock: true,
};

const ageReservation = (order) => {
  const stale = new Date(Date.now() - 20_000).toISOString();
  order.created_at = stale;
  order.updated_at = stale;
};

const reservedPrepaidOrder = (key, ageMs = 0) => {
  const timestamp = new Date(Date.now() - ageMs).toISOString();
  return {
    id: `ord_${key}`,
    order_number: `SORA-${key.toUpperCase()}`,
    status: 'pending', payment_status: 'pending', payment_method: 'razorpay',
    amount_paise: 74900, currency: 'INR', idempotency_key: key,
    items: [{ biosash_id: 'b115', name: 'Diabo Juice', qty: 1, unit_price: 749, line_total: 749 }],
    billing: { subtotal: 749, shipping: 0, itemTotal: 749, couponDiscount: 0 },
    customer: onlineBody().customer, delivery_method: 'std',
    created_at: timestamp, updated_at: timestamp,
  };
};

await test('sequential prepaid submits reuse one DB order and one Razorpay order', async () => {
  const w = makeWorld({ products: [ONLINE_PRODUCT] });
  const req = () => ({ method: 'POST', headers: { 'idempotency-key': 'online-submit-123' }, body: onlineBody() });
  const r1 = mockRes(); await createOrderHandler(req(), r1);
  const r2 = mockRes(); await createOrderHandler(req(), r2);

  eq(r1.statusCode, 200);
  eq(r2.statusCode, 200);
  eq(w.orders.length, 1, 'one local order');
  eq(w.calls.razorpayOrders, 1, 'one external Razorpay order');
  eq(w.orders[0].idempotency_key, 'online-submit-123', 'key persisted on prepaid row');
  eq(r2.body.orderNumber, r1.body.orderNumber, 'replay returns the winner');
  eq(r2.body.razorpayOrderId, r1.body.razorpayOrderId, 'replay returns the same gateway order');
  eq(r2.body.duplicate, true);
});

await test('fresh and replay prepaid payloads both satisfy Checkout Razorpay options', async () => {
  const w = makeWorld({ products: [ONLINE_PRODUCT] });
  const req = () => ({ method: 'POST', headers: { 'idempotency-key': 'online-shape-123' }, body: onlineBody() });
  const fresh = mockRes(); await createOrderHandler(req(), fresh);
  const replay = mockRes(); await createOrderHandler(req(), replay);

  for (const [label, response] of [['fresh', fresh.body], ['replay', replay.body]]) {
    eq(response.keyId, process.env.RAZORPAY_KEY_ID, `${label} uses configured public key id`);
    eq(response.amountPaise, w.orders[0].amount_paise, `${label} uses persisted paise amount`);
    eq(response.currency, w.orders[0].currency, `${label} uses persisted currency`);
    eq(response.razorpayOrderId, w.orders[0].razorpay_order_id, `${label} uses persisted Razorpay order id`);
    ok(Number.isInteger(response.amountPaise) && response.amountPaise > 0, `${label} amount is Checkout-ready`);
    ok(typeof response.keyId === 'string' && typeof response.razorpayOrderId === 'string', `${label} ids are Checkout-ready`);
  }

  for (const contract of [
    /key:\s*created\.keyId/,
    /order_id:\s*created\.razorpayOrderId/,
    /amount:\s*created\.amountPaise/,
    /currency:\s*created\.currency/,
  ]) ok(contract.test(checkoutSource), `Checkout consumer must retain ${contract}`);
});

await test('a prepaid order whose number is taken retries once, and Razorpay gets the stored number', async () => {
  const w = makeWorld({ products: [ONLINE_PRODUCT] });
  w.clashNextOrderNumbers = 1;
  const r = mockRes();
  await createOrderHandler({ method: 'POST', headers: { 'idempotency-key': 'online-clash-1' }, body: onlineBody() }, r);
  eq(r.statusCode, 200);
  eq(w.orders.length, 1);
  eq(w.calls.razorpayOrders, 1, 'one gateway order, created after the row was stored');
  const stored = w.orders[0].order_number;
  ok(stored !== w.clashedOrderNumbers[0], 'the retry drew a fresh number');
  eq(w.razorpayOrders[0].receipt, stored, 'the Razorpay receipt is the stored number');
  eq(r.body.orderNumber, stored, 'the customer is shown the stored number, not the rejected one');
});

await test('a second prepaid order_number clash fails before any Razorpay order exists', async () => {
  const w = makeWorld({ products: [ONLINE_PRODUCT] });
  w.clashNextOrderNumbers = 2;
  const r = mockRes();
  await createOrderHandler({ method: 'POST', headers: { 'idempotency-key': 'online-clash-2' }, body: onlineBody() }, r);
  eq(r.statusCode, 500);
  eq(w.orders.length, 0);
  eq(w.calls.orderInserts, 2, 'the original insert plus exactly one retry');
  eq(w.calls.razorpayOrders, 0, 'no payable gateway order without a stored row');
});

await test('A: failed Razorpay creation leaves one reservation that a stale retry adopts', async () => {
  const w = makeWorld({ products: [ONLINE_PRODUCT] });
  w.failNextRazorpayOrderCreate = true;
  const req = () => ({ method: 'POST', headers: { 'idempotency-key': 'online-create-fail' }, body: onlineBody() });

  const first = mockRes(); await createOrderHandler(req(), first);
  eq(first.statusCode, 500, 'first gateway attempt fails');
  eq(w.orders.length, 1, 'reservation remains the only local row');
  eq(w.razorpayOrders.length, 0, 'failed gateway attempt created no payable order');

  ageReservation(w.orders[0]);
  const retry = mockRes(); await createOrderHandler(req(), retry);
  eq(retry.statusCode, 200, 'stale retry recovers');
  eq(w.orders.length, 1, 'recovery reuses the local row');
  eq(w.razorpayOrders.length, 1, 'one successful gateway order exists');
  eq(retry.body.razorpayOrderId, w.orders[0].razorpay_order_id);
});

await test('A2: stale adoption gateway failure is sanitized and remains recoverable', async () => {
  const key = 'online-stale-create-fail';
  const w = makeWorld({
    products: [ONLINE_PRODUCT],
    orders: [reservedPrepaidOrder(key, 20_000)],
  });
  w.failNextRazorpayOrderCreate = true;
  const req = () => ({ method: 'POST', headers: { 'idempotency-key': key }, body: onlineBody() });

  const failed = mockRes(); await createOrderHandler(req(), failed);
  eq(failed.statusCode, 500, 'adoption failure is handled by the outer handler catch');
  eq(failed.body?.error, 'We could not start your payment. Please try again.');
  const publicFailure = JSON.stringify(failed.body);
  ok(!/simulated|stack|razorpay order failure/i.test(publicFailure), 'response leaks no internal error or stack detail');
  eq(w.orders.length, 1, 'failure leaves the original reservation in place');
  ok(!w.orders[0].razorpay_order_id, 'failed reservation remains unlinked and adoptable');

  const retry = mockRes(); await createOrderHandler(req(), retry);
  eq(retry.statusCode, 200, 'a later same-key retry adopts the unchanged stale reservation');
  eq(w.orders.length, 1, 'recovery creates no second local row');
  eq(retry.body.razorpayOrderId, w.orders[0].razorpay_order_id);
});

await test('B: failed Razorpay id writeback is recovered into the same local row', async () => {
  const w = makeWorld({ products: [ONLINE_PRODUCT] });
  w.failNextOrderPatch = true;
  const req = () => ({ method: 'POST', headers: { 'idempotency-key': 'online-link-fail' }, body: onlineBody() });

  const first = mockRes(); await createOrderHandler(req(), first);
  eq(first.statusCode, 500, 'first writeback fails');
  eq(w.orders.length, 1, 'writeback failure creates no second local row');
  ok(!w.orders[0].razorpay_order_id, 'reservation remains unlinked');

  ageReservation(w.orders[0]);
  const retry = mockRes(); await createOrderHandler(req(), retry);
  eq(retry.statusCode, 200, 'stale retry links a recoverable gateway order');
  eq(w.orders.length, 1, 'same local row retained');
  eq(retry.body.razorpayOrderId, w.orders[0].razorpay_order_id);
});

await test('C: a genuinely fresh prepaid reservation stays in-flight and returns 409', async () => {
  const key = 'online-fresh-reservation';
  const w = makeWorld({ orders: [reservedPrepaidOrder(key)] });
  const res = mockRes();
  await createOrderHandler({ method: 'POST', headers: { 'idempotency-key': key }, body: onlineBody() }, res);
  eq(res.statusCode, 409, 'fresh reservation is not stolen');
  eq(w.calls.razorpayOrders, 0, 'no competing gateway order is created');
  eq(w.orders.length, 1);
});

await test('D: two stale adopters both replay the one Razorpay id that wins the guarded link', async () => {
  const key = 'online-stale-race';
  const w = makeWorld({ orders: [reservedPrepaidOrder(key, 20_000)] });
  const req = () => ({ method: 'POST', headers: { 'idempotency-key': key }, body: onlineBody() });
  const [a, b] = await Promise.all([
    (async () => { const r = mockRes(); await createOrderHandler(req(), r); return r; })(),
    (async () => { const r = mockRes(); await createOrderHandler(req(), r); return r; })(),
  ]);

  eq(a.statusCode, 200);
  eq(b.statusCode, 200);
  eq(w.orders.length, 1, 'stale adoption never inserts another local row');
  eq(a.body.razorpayOrderId, b.body.razorpayOrderId, 'both callers receive the guarded winner');
  eq(a.body.razorpayOrderId, w.orders[0].razorpay_order_id, 'returned id is the persisted winner');
});

await test('D2: a stale adopter that loses the guarded link replays the persisted winner', async () => {
  const key = 'online-stale-cas-loss';
  const winnerId = 'order_persisted_winner';
  const w = makeWorld({ orders: [reservedPrepaidOrder(key, 20_000)] });
  let loserGatewayId = null;
  w.beforeOrderPatch = async () => {
    loserGatewayId = w.razorpayOrders.at(-1)?.id || null;
    w.orders[0].razorpay_order_id = winnerId;
    w.orders[0].updated_at = new Date().toISOString();
  };

  const res = mockRes();
  await createOrderHandler({ method: 'POST', headers: { 'idempotency-key': key }, body: onlineBody() }, res);

  eq(res.statusCode, 200);
  ok(loserGatewayId && loserGatewayId !== winnerId, 'test creates a distinct losing gateway id');
  eq(w.orders[0].razorpay_order_id, winnerId, 'guarded loser does not overwrite the persisted winner');
  eq(res.body.razorpayOrderId, winnerId, 'response replays the winner persisted by the competing adopter');
  ok(res.body.razorpayOrderId !== loserGatewayId, 'loser gateway id is never returned');
});

await test('E: stale recovery uses the reserved price even when the catalogue price changes', async () => {
  const w = makeWorld({ products: [ONLINE_PRODUCT] });
  w.failNextRazorpayOrderCreate = true;
  const req = () => ({ method: 'POST', headers: { 'idempotency-key': 'online-price-change' }, body: onlineBody() });
  const first = mockRes(); await createOrderHandler(req(), first);
  eq(first.statusCode, 500);
  eq(w.orders[0].amount_paise, 79800, 'original authoritative amount is reserved');

  w.products[0].sale_price = 1;
  ageReservation(w.orders[0]);
  const retry = mockRes(); await createOrderHandler(req(), retry);
  eq(retry.statusCode, 200);
  eq(w.razorpayOrders.at(-1).amount, 79800, 'gateway receives persisted amount, not the new ₹1 price');
  eq(retry.body.amountPaise, 79800, 'Checkout receives the same persisted amount');
  eq(w.orders.length, 1);
});

// ============================================================
console.log('\n— M3: prepaid invoice number + date lifecycle —');
// ============================================================
//
// An invoice records that money was taken, so it is issued at the PAID
// transition and nowhere else. Previously create-order stamped an
// invoice_number onto every pending Razorpay order (burning numbers on
// abandoned attempts) while /verify never wrote invoiced_at at all — so
// orders settled through the browser callback showed a number with no date.

const invoiceBody = () => ({
  items: [{ id: 'b115', qty: 1 }],
  delivery: 'std',
  paymentMethod: 'online',
  customer: {
    firstName: 'Asha', lastName: 'K', email: 'a@example.com', phone: '9876543210',
    address: '12 Rose Lane', city: 'Amritsar', state: 'Punjab', pin: '143001',
  },
});
const INVOICE_PRODUCT = {
  id: 101, biosash_id: 'b115', name: 'Diabo Juice',
  original_price: 999, sale_price: 749, discount_percent: 25, is_active: true, stock: true,
};
const capturedEntity = (id) => ({ id, order_id: 'order_RZ1', amount: 47200, currency: 'INR' });
const verifyReq = (payId) => ({
  method: 'POST', headers: {},
  body: { razorpay_order_id: 'order_RZ1', razorpay_payment_id: payId, razorpay_signature: sign('order_RZ1', payId) },
});
const capturedPayment = (payId) => ({ [payId]: { id: payId, order_id: 'order_RZ1', status: 'captured', amount: 47200 } });

await test('M3.1 a fresh prepaid order is created UNINVOICED', async () => {
  const w = makeWorld({ products: [INVOICE_PRODUCT] });
  const r = mockRes();
  await createOrderHandler({ method: 'POST', headers: { 'idempotency-key': 'inv-create-001' }, body: invoiceBody() }, r);
  eq(r.statusCode, 200);
  eq(w.orders.length, 1);
  eq(w.orders[0].payment_status, 'pending');
  eq(w.orders[0].invoice_number, undefined, 'no invoice number while unpaid');
  eq(w.orders[0].invoiced_at, undefined, 'no invoice date while unpaid');
});

await test('M3.2 /verify paid transition assigns BOTH invoice_number and invoiced_at', async () => {
  const w = makeWorld({ orders: [PENDING_ORDER], payments: capturedPayment('pay_V10') });
  const r = mockRes();
  await verifyHandler(verifyReq('pay_V10'), r);
  eq(r.statusCode, 200);
  eq(w.orders[0].payment_status, 'paid');
  ok(w.orders[0].invoice_number, 'verify must issue an invoice number');
  ok(w.orders[0].invoiced_at, 'verify must issue an invoice date');
  ok(/^SL\//.test(w.orders[0].invoice_number), 'uses the shared generator format');
});

await test('M3.3 webhook paid transition produces the SAME contract', async () => {
  const w = makeWorld({ orders: [PENDING_ORDER] });
  await webhookHandler(webhookReq('payment.captured', capturedEntity('pay_W10')), mockRes());
  eq(w.orders[0].payment_status, 'paid');
  ok(w.orders[0].invoice_number, 'webhook must issue an invoice number');
  ok(w.orders[0].invoiced_at, 'webhook must issue an invoice date');
  ok(/^SL\//.test(w.orders[0].invoice_number));
});

await test('M3.4 replayed verify preserves the original invoice metadata', async () => {
  const w = makeWorld({ orders: [PENDING_ORDER], payments: capturedPayment('pay_V11') });
  await verifyHandler(verifyReq('pay_V11'), mockRes());
  const num = w.orders[0].invoice_number;
  const at = w.orders[0].invoiced_at;

  const r2 = mockRes();
  await verifyHandler(verifyReq('pay_V11'), r2);
  eq(r2.statusCode, 200);
  eq(r2.body.alreadyProcessed, true);
  eq(w.orders[0].invoice_number, num, 'invoice number must not be regenerated');
  eq(w.orders[0].invoiced_at, at, 'invoice date must not be rewritten');
});

await test('M3.5 redelivered webhook preserves the original invoice metadata', async () => {
  const w = makeWorld({ orders: [PENDING_ORDER] });
  await webhookHandler(webhookReq('payment.captured', capturedEntity('pay_W11')), mockRes());
  const num = w.orders[0].invoice_number;
  const at = w.orders[0].invoiced_at;

  await webhookHandler(webhookReq('payment.captured', capturedEntity('pay_W11')), mockRes());
  eq(w.orders[0].invoice_number, num, 'invoice number must survive redelivery unchanged');
  eq(w.orders[0].invoiced_at, at, 'invoice date must survive redelivery unchanged');
});

await test('M3.6 verify racing the webhook yields ONE stable invoice number', async () => {
  const w = makeWorld({ orders: [PENDING_ORDER], payments: capturedPayment('pay_R1') });
  const [rv, rw] = await Promise.all([
    (async () => { const r = mockRes(); await verifyHandler(verifyReq('pay_R1'), r); return r; })(),
    (async () => { const r = mockRes(); await webhookHandler(webhookReq('payment.captured', capturedEntity('pay_R1')), r); return r; })(),
  ]);
  eq(rv.statusCode, 200);
  eq(rw.statusCode, 200);
  eq(w.orders.length, 1);
  eq(w.orders[0].payment_status, 'paid');
  ok(w.orders[0].invoice_number, 'exactly one invoice number is persisted');
  ok(w.orders[0].invoiced_at, 'exactly one invoice date is persisted');
  eq(typeof w.orders[0].invoice_number, 'string');
});

await test('M3.7 a failed prepaid payment stays uninvoiced', async () => {
  const w = makeWorld({ orders: [PENDING_ORDER] });
  const entity = capturedEntity('pay_F1');
  entity.error_description = 'declined';
  await webhookHandler(webhookReq('payment.failed', entity), mockRes());
  eq(w.orders[0].payment_status, 'failed');
  eq(w.orders[0].invoice_number, undefined, 'a failed order must never hold an invoice number');
  eq(w.orders[0].invoiced_at, undefined, 'a failed order must never hold an invoice date');
});

await test('M3.7b a late failed event cannot clear invoice metadata on a paid order', async () => {
  const w = makeWorld({ orders: [PENDING_ORDER] });
  await webhookHandler(webhookReq('payment.captured', capturedEntity('pay_W12')), mockRes());
  const num = w.orders[0].invoice_number;
  const at = w.orders[0].invoiced_at;

  const stale = capturedEntity('pay_OLD');
  stale.error_description = 'stale attempt';
  await webhookHandler(webhookReq('payment.failed', stale), mockRes());
  eq(w.orders[0].payment_status, 'paid', 'paid state stays monotonic');
  eq(w.orders[0].invoice_number, num, 'invoice number survives a stale failure');
  eq(w.orders[0].invoiced_at, at, 'invoice date survives a stale failure');
});

await test('M3.8 a legacy row keeps its invoice_number and only gains the missing date', async () => {
  const legacy = { ...PENDING_ORDER, invoice_number: 'SL/2526/LEGACY01' };
  const w = makeWorld({ orders: [legacy], payments: capturedPayment('pay_L1') });
  await verifyHandler(verifyReq('pay_L1'), mockRes());
  eq(w.orders[0].invoice_number, 'SL/2526/LEGACY01', 'historical number is never renumbered');
  ok(w.orders[0].invoiced_at, 'the missing invoice date is filled at the paid transition');
});

await test('M3.9 COD orders are unaffected - still created uninvoiced', async () => {
  const w = makeWorld({ products: [INVOICE_PRODUCT] });
  const r = mockRes();
  const body = invoiceBody();
  body.paymentMethod = 'cod';
  await createOrderHandler({ method: 'POST', headers: { 'idempotency-key': 'inv-cod-001' }, body }, r);
  eq(r.statusCode, 200);
  eq(r.body.paymentMethod, 'cod');
  eq(w.orders[0].payment_status, 'pending');
  eq(w.orders[0].invoice_number, undefined, 'COD is uninvoiced at creation, exactly as before');
  eq(w.orders[0].invoiced_at, undefined);
});

// ============================================================
console.log('\n— Coupons —');
// ============================================================

await test('a COD order CONSUMES its coupon (it previously never did)', async () => {
  const w = COD_WORLD();
  const r = mockRes();
  await createOrderHandler({ method: 'POST', headers: {}, body: codBody({ couponCode: 'SAVE10' }) }, r);
  eq(r.statusCode, 200);
  eq(w.coupons[0].used_count, 1, 'a single-use coupon must be burnt by a COD order');
  eq(w.redemptions.length, 1);
});

await test('a single-use coupon cannot be reused on a second COD order', async () => {
  const w = COD_WORLD();
  const r1 = mockRes();
  await createOrderHandler({ method: 'POST', headers: {}, body: codBody({ couponCode: 'SAVE10' }) }, r1);
  eq(r1.body.breakdown.couponDiscount, 10, 'first order gets the discount');

  const r2 = mockRes();
  await createOrderHandler({ method: 'POST', headers: {}, body: codBody({ couponCode: 'SAVE10' }) }, r2);
  eq(w.coupons[0].used_count, 1, 'usage_limit of 1 must hold');
  eq(r2.body.breakdown.couponDiscount, 0, 'the exhausted coupon grants nothing');
});

await test('a per-user cap is enforced at consumption time', async () => {
  const w = makeWorld({
    orders: [
      { ...PENDING_ORDER, id: 'ord_1', coupon_code: 'ONCE', user_id: 'user-1' },
      { ...PENDING_ORDER, id: 'ord_2', order_number: 'SORA-TEST2', razorpay_order_id: 'order_RZ2', coupon_code: 'ONCE', user_id: 'user-1' },
    ],
    coupons: [{ id: 'c9', code: 'ONCE', is_active: true, usage_limit: 100, used_count: 0, per_user_limit: 1 }],
    payments: {
      pay_U1: { id: 'pay_U1', order_id: 'order_RZ1', status: 'captured', amount: 47200 },
      pay_U2: { id: 'pay_U2', order_id: 'order_RZ2', status: 'captured', amount: 47200 },
    },
  });
  for (const [rz, pid] of [['order_RZ1', 'pay_U1'], ['order_RZ2', 'pay_U2']]) {
    const r = mockRes();
    await verifyHandler({
      method: 'POST', headers: {},
      body: { razorpay_order_id: rz, razorpay_payment_id: pid, razorpay_signature: sign(rz, pid) },
    }, r);
    eq(r.body.verified, true, 'both payments are genuine and must be honoured');
  }
  eq(w.coupons[0].used_count, 1, 'the per-user cap of 1 must hold across two paid orders');
  ok(w.orders.every((o) => o.payment_status === 'paid'), 'a coupon cap must never fail a real payment');
});

console.log(`\n${passed} passed, ${failed} failed\n`);
// process.exitCode, NOT process.exit(). process.exit() terminates the
// process synchronously, before Node gets to report a promise that is
// still unhandled - so a rejection from any handler could be swallowed and
// this suite would report success anyway. Setting the code and letting the
// event loop drain gives the handlers above their chance to fire.
process.exitCode = failed === 0 ? 0 : 1;
