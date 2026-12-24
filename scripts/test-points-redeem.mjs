// ============================================================
// SORA Points at checkout (0064, owner 2026-12-19: "ab hume redeem system bnana hai").
// Rules: 1 point = ₹1; up to 15% of the whole order (after coupon, delivery and fees); online payment only;
// active members only; points and a coupon together. The server decides the figure, holds the points on
// the unpaid order, takes them on payment, lets them go on failure or a changed checkout, and returns them
// on cancel. This runs the real create-order / webhook handlers against the payment double, with the
// 0064 functions mirrored rule for rule; the SQL is pinned by its text. No network.
//   node scripts/test-points-redeem.mjs
// ============================================================
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeWorld, mockRes, webhookReq } from './lib/payment-test-harness.mjs';
import { applyPointsToTotals, POINTS_SHARE } from '../api/_lib/pricing.js';

const createOrder = (await import('../api/razorpay/create-order.js')).default;
const webhook = (await import('../api/razorpay/webhook.js')).default;

let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); console.log(`  PASS  ${name}`); passed++; }
  catch (e) { console.log(`  FAIL  ${name}\n        ${e.message}`); failed++; }
};
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
console.error = () => {}; console.warn = () => {};

const PRODUCTS = [{ id: 2, biosash_id: 'b2', name: 'Juice', original_price: 1000, discount_percent: 0, sale_price: 1000, is_active: true, stock: true }];
const VARIANTS = () => [{ id: 'v750', product_id: 2, label: '750 ml', mrp: 1000, sale_price: 1000, stock: 5, is_active: true }];
const CUSTOMER = { email: 'asha@example.com', phone: '9876543210', firstName: 'Asha', lastName: 'K', address: '12 MG Road', apartment: '', landmark: '', city: 'Ludhiana', state: 'Punjab', pin: '141001' };

/** The double plus a points ledger, holds and members, mirroring 0064. */
function world({ members = { 'user-m': true, 'user-x': false }, ledger = { 'user-m': 4000, 'user-x': 4000 }, noPoints = false } = {}) {
  const w = makeWorld({ products: PRODUCTS, variants: VARIANTS() });
  w.ledger = Object.entries(ledger).map(([user_id, delta]) => ({ user_id, delta, kind: 'join', order_id: null }));
  w.pointHolds = [];
  const bal = (u) => w.ledger.filter((l) => l.user_id === u).reduce((n, l) => n + l.delta, 0);
  const onHold = (u) => w.pointHolds.filter((h) => h.user_id === u && h.status === 'held' && Date.parse(h.expires_at) > Date.now()).reduce((n, h) => n + h.points, 0);
  const avail = (u) => Math.max(0, bal(u) - onHold(u));
  w.available = avail; w.balance = bal;
  const inner = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const rel = url.pathname.replace('/rest/v1/', '');
    const body = init.body ? JSON.parse(init.body) : null;
    const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
    if (url.pathname === '/auth/v1/user') {
      const m = /^Bearer (user-\w+)$/.exec(init.headers?.Authorization || '');
      if (m) return json({ id: m[1] });
    }
    if (rel === 'orders' && (init.method || 'GET') === 'GET' && url.searchParams.get('user_id')) return json([]);
    if (/^rpc\/points_/.test(rel) && noPoints) return json({ code: 'PGRST202' }, 404);
    if (rel === 'rpc/points_quote') {
      const act = Boolean(members[body.p_user]); const av = avail(body.p_user); const cap = Math.floor((Math.round(body.p_total * 100) * 15) / 10000);
      return json({ active: act, available: av, cap, usable: act ? Math.max(0, Math.min(av, cap)) : 0 });
    }
    if (rel === 'rpc/points_hold_for_order') {
      const o = w.orders.find((x) => x.id === body.p_order_id);
      if (!o || o.user_id !== body.p_user || o.payment_method !== 'razorpay' || o.payment_status === 'paid') return json({ ok: false, reason: 'order' });
      const h = w.pointHolds.find((x) => x.order_id === body.p_order_id);
      if (h && h.status === 'held' && Date.parse(h.expires_at) > Date.now()) return json({ ok: true, status: 'already' });
      if (!members[body.p_user]) return json({ ok: false, reason: 'inactive' });
      if (avail(body.p_user) < body.p_points) return json({ ok: false, reason: 'balance', available: avail(body.p_user) });
      if (h) Object.assign(h, { status: 'held', expires_at: new Date(Date.now() + body.p_hold_minutes * 60000).toISOString() });
      else w.pointHolds.push({ order_id: body.p_order_id, user_id: body.p_user, points: body.p_points, status: 'held', expires_at: new Date(Date.now() + body.p_hold_minutes * 60000).toISOString() });
      return json({ ok: true, status: 'held' });
    }
    if (rel === 'rpc/points_settle_order') {
      const h = w.pointHolds.find((x) => x.order_id === body.p_order_id);
      if (!h) return json({ status: 'none' });
      if (h.status === 'committed' || h.status === 'restored') return json({ status: 'already' });
      if (!w.ledger.some((l) => l.order_id === h.order_id && l.kind === 'redeem')) w.ledger.push({ user_id: h.user_id, delta: -h.points, kind: 'redeem', order_id: h.order_id });
      h.status = 'committed';
      return json({ status: 'committed', points: h.points });
    }
    if (rel === 'rpc/points_release_order') {
      let n = 0; for (const h of w.pointHolds) if (h.order_id === body.p_order_id && h.status === 'held') { h.status = 'released'; n += 1; }
      return json(n);
    }
    return inner(input, init);
  };
  return w;
}

let ip = 0, keyN = 0;
const newKey = () => `key-points-${String(++keyN).padStart(4, '0')}`;
async function submit(body, { key = newKey(), user } = {}) {
  const res = mockRes();
  const headers = { 'idempotency-key': key, 'x-forwarded-for': `10.9.0.${(ip++ % 250) + 1}` };
  if (user) headers.authorization = `Bearer ${user}`;
  await createOrder({ method: 'POST', headers, body }, res);
  return res;
}
const request = (over = {}) => ({ items: [{ id: 'b2', qty: 1, variantId: 'v750' }], delivery: 'std', customer: CUSTOMER, paymentMethod: 'online', couponCode: null, usePoints: true, ...over });
const orderOf = (w, res) => w.orders.find((o) => o.order_number === res.body.orderNumber);
const capture = async (order) => { const r = mockRes(); await webhook(webhookReq('payment.captured', { id: `pay_${order.order_number}`, order_id: order.razorpay_order_id, amount: order.amount_paise, currency: 'INR' }), r); return r; };
const failPayment = async (order) => { const r = mockRes(); await webhook(webhookReq('payment.failed', { id: `payf_${order.order_number}`, order_id: order.razorpay_order_id, amount: order.amount_paise, error_description: 'declined' }), r); return r; };

console.log('\n— Pricing —');
await test('P1 points pay at most 15% of the whole order, in whole points; invoice figures are untouched', () => {
  assert.equal(POINTS_SHARE, 0.15);
  const t = { total: 1000, amountPaise: 100000, breakdown: { grandTotal: 1000, couponDiscount: 0, totalSavings: 0 } };
  const u = applyPointsToTotals(t, 150);
  assert.equal(u.amountPaise, 85000); assert.equal(u.breakdown.amountDue, 850); assert.deepEqual(u.breakdown.points, { used: 150, value: 150 });
  assert.equal(u.breakdown.grandTotal, 1000, 'grand total stays the invoice total');
  assert.equal(applyPointsToTotals(t, 151), t, 'over 15% is not applied');
  // The database's exact floor(total * 0.15) is always accepted here, and one point more never is.
  for (let paise = 700; paise <= 6000000; paise += 137) {
    const total = paise / 100; const cap = Number((BigInt(paise) * 15n) / 10000n); const o = { total, breakdown: {} };
    if (cap > 0) assert.equal(applyPointsToTotals(o, cap).breakdown.points?.used, cap, `₹${total}`);
    assert.equal(applyPointsToTotals(o, cap + 1), o, `₹${total} + 1`);
  }
  assert.equal(applyPointsToTotals(t, 0), t);
  assert.equal(applyPointsToTotals(t, 120.9).breakdown.points.used, 120, 'whole points only');
});

console.log('\n— Checkout —');
await test('C1 an active member paying online: ₹1,000 order, 150 points held, ₹850 charged on Razorpay', async () => {
  const w = world();
  const r = await submit(request(), { user: 'user-m' });
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  const o = orderOf(w, r);
  assert.equal(o.amount_paise, 85000);
  assert.equal(o.billing.points.used, 150); assert.equal(o.billing.grandTotal, 1000); assert.equal(o.billing.amountDue, 850);
  assert.equal(w.razorpayOrders.at(-1).amount, 85000, 'Razorpay asked for the amount due');
  assert.equal(r.body.amount, 850);
  assert.equal(w.available('user-m'), 3850, 'held points are not spendable elsewhere');
  assert.equal(w.balance('user-m'), 4000, 'nothing taken before payment');
});

await test('C2 payment captured: the points are taken once (webhook twice still once)', async () => {
  const w = world();
  const o = orderOf(w, await submit(request(), { user: 'user-m' }));
  await capture(o); await capture(o);
  assert.equal(w.ledger.filter((l) => l.kind === 'redeem').length, 1);
  assert.equal(w.balance('user-m'), 3850);
});

await test('C3 payment failed: the points come straight back', async () => {
  const w = world();
  const o = orderOf(w, await submit(request(), { user: 'user-m' }));
  await failPayment(o);
  assert.equal(w.pointHolds[0].status, 'released');
  assert.equal(w.available('user-m'), 4000);
});

await test('C4 a changed checkout (new key superseding the old) lets the old order\'s points go', async () => {
  const w = world();
  const k1 = newKey();
  await submit(request(), { user: 'user-m', key: k1 });
  const r2 = await submit({ ...request({ customer: { ...CUSTOMER, pin: '141002' } }), supersedesKey: k1 }, { user: 'user-m' });
  assert.equal(r2.statusCode, 200);
  assert.equal(w.pointHolds.filter((h) => h.status === 'held').length, 1);
  assert.equal(w.available('user-m'), 3850);
});

await test('C5 cash on delivery with points is refused (online only); nothing is created', async () => {
  const w = world();
  const r = await submit(request({ paymentMethod: 'cod' }), { user: 'user-m' });
  assert.equal(r.statusCode, 409); assert.equal(r.body.pointsRejected, true); assert.equal(r.body.reason, 'online');
  assert.equal(w.orders.length, 0);
});

await test('C6 a guest, and a member whose membership is not active, cannot use points', async () => {
  const w = world();
  const g = await submit(request());
  assert.equal(g.statusCode, 409); assert.equal(g.body.reason, 'signin');
  const x = await submit(request(), { user: 'user-x' });
  assert.equal(x.statusCode, 409); assert.equal(x.body.reason, 'inactive');
  assert.equal(w.orders.length, 0);
});

await test('C7 the same points cannot pay for two orders: the second checkout gets only what is left', async () => {
  const w = world({ ledger: { 'user-m': 200 } });
  const a = await submit(request(), { user: 'user-m' });
  const b = await submit(request({ customer: { ...CUSTOMER, email: 'b@example.com' } }), { user: 'user-m' });
  assert.equal(orderOf(w, a).billing.points.used, 150);
  assert.equal(orderOf(w, b).billing.points.used, 50, 'the quote counts the first order\'s hold');
  assert.equal(w.available('user-m'), 0);
});

await test('C8 no points left at all: refused with a re-quote, never charged in full silently', async () => {
  const w = world({ ledger: { 'user-m': 0 } });
  const r = await submit(request(), { user: 'user-m' });
  assert.equal(r.statusCode, 409); assert.equal(r.body.reason, 'balance'); assert.equal(w.orders.length, 0);
});

await test('C9 a replay of the same submit returns the same order; switching points on/off under one key is refused', async () => {
  const w = world();
  const k = newKey();
  const a = await submit(request(), { user: 'user-m', key: k });
  const b = await submit(request(), { user: 'user-m', key: k });
  assert.equal(b.body.orderNumber, a.body.orderNumber); assert.equal(w.orders.length, 1);
  assert.equal(w.pointHolds.length, 1);
  const c = await submit(request({ usePoints: false }), { user: 'user-m', key: k });
  assert.equal(c.statusCode, 409); assert.equal(c.body.idempotencyConflict, true);
});

await test('C10 without “Use SORA Points” an order is priced exactly as before', async () => {
  const w = world();
  const r = await submit(request({ usePoints: false }), { user: 'user-m' });
  const o = orderOf(w, r);
  assert.equal(o.amount_paise, 100000); assert.equal(o.billing.points, undefined); assert.equal(w.pointHolds.length, 0);
});

console.log('\n— The SQL (0064) —');
await test('Q1 the database rules: server-only, locked per buyer, once per order, back on cancel', () => {
  const sql = read('supabase/migrations/0064_points_redeem.sql');
  assert.match(read('supabase/migrations/0081_points_15_percent.sql'), /cap := floor\(p_total \* 0\.15\)::int;/);
  assert.match(sql, /where user_id = p_user and status = 'active' and expires_at > now\(\)/);
  assert.match(sql, /pg_advisory_xact_lock\(hashtext\('sora_points:' \|\| p_user::text\)\)/);
  assert.match(sql, /o\.payment_method <> 'razorpay'/);
  assert.match(sql, /create unique index if not exists sora_points_ledger_order_kind_uk on public\.sora_points_ledger \(order_id, kind\) where order_id is not null;/);
  assert.match(sql, /new\.fulfillment_status = 'cancelled'[\s\S]*new\.payment_status = 'refunded'/);
  for (const f of ['points_quote(uuid, numeric)', 'points_hold_for_order(uuid, uuid, int, int)', 'points_settle_order(uuid)', 'points_release_order(uuid)']) {
    assert.ok(sql.includes(`revoke all on function public.${f} from public, anon, authenticated;`), f);
    assert.ok(sql.includes(`grant execute on function public.${f} to service_role;`), f);
  }
  assert.match(sql, /'points', public\.sora_points_available\(uid\)/, 'the wallet shows what can be spent');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
