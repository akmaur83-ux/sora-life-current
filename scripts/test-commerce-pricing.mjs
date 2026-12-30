// ============================================================
// Commerce pricing tests — variants, quantity, discounts, coupons,
// GST breakdown, shipping and price-tampering resistance.
//
// Covers the critical cases: a larger pack must cost more, quantity must
// multiply the *variant* price, a tampered/foreign/inactive variant must be
// rejected rather than silently billed at the cheaper base price, and the
// GST split must be internally consistent with the grand total.
//
// Run: node scripts/test-commerce-pricing.mjs
// ============================================================
import {
  validateCartPayload,
  computeOrderTotal,
  trustedVariantPrice,
  computeCouponDiscount,
  generateInvoiceNumber,
  generateOrderNumber,
} from '../api/_lib/pricing.js';
import { computeTax, resolveTaxKind, splitInclusive, getTaxConfig } from '../api/_lib/tax.js';

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); console.log(`  PASS  ${name}`); passed++; }
  catch (e) { console.log(`  FAIL  ${name}\n        ${e.message}`); failed++; }
}
function eq(a, b, msg) {
  if (a !== b) throw new Error(`${msg || 'not equal'}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
}
function ok(v, msg) { if (!v) throw new Error(msg || 'expected truthy'); }
function close(a, b, msg, tol = 0.02) {
  if (Math.abs(a - b) > tol) throw new Error(`${msg || 'not close'}: got ${a}, want ~${b}`);
}

// ---- Fixtures -------------------------------------------------------
const PRODUCT = {
  id: 101, biosash_id: 'b115', name: 'Sea Buckthorn Diabo Juice',
  original_price: 999, sale_price: 749, discount_percent: 25, is_active: true,
};
const VARIANTS = [
  { id: 'v250', product_id: 101, label: '250 ml', sku: 'SL-DIABO-250', mrp: 999,  sale_price: 749,  stock: 10, is_active: true },
  { id: 'v750', product_id: 101, label: '750 ml', sku: 'SL-DIABO-750', mrp: 1999, sale_price: 1599, stock: 5,  is_active: true },
  { id: 'vOff', product_id: 101, label: '500 ml', sku: 'SL-DIABO-500', mrp: 1499, sale_price: 1199, stock: 5,  is_active: false },
  { id: 'vOut', product_id: 101, label: '1 L',    sku: 'SL-DIABO-1L',  mrp: 2499, sale_price: 2199, stock: 0,  is_active: true },
  { id: 'vAlien', product_id: 999, label: '250 ml', sku: 'OTHER', mrp: 100, sale_price: 50, stock: 5, is_active: true },
];
const NO_TAX = { rate: 0, mode: 'inclusive', sellerState: null };
const GST18_INC = { rate: 18, mode: 'inclusive', sellerState: 'Punjab' };
const GST18_EXC = { rate: 18, mode: 'exclusive', sellerState: 'Punjab' };

const base = (items, opts = {}) =>
  computeOrderTotal(items, [PRODUCT], 'std', { variantRows: VARIANTS, taxConfig: NO_TAX, ...opts });

console.log('\n— Variant pricing —');

test('250 ml variant is priced from its own row', () => {
  const r = base([{ id: 'b115', qty: 1, variantId: 'v250' }]);
  ok(r.ok, r.error);
  eq(r.lines[0].unit_price, 749, '250ml unit price');
  eq(r.lines[0].variant, '250 ml');
  eq(r.lines[0].sku, 'SL-DIABO-250');
});

test('750 ml variant costs more than 250 ml (not the base price)', () => {
  const small = base([{ id: 'b115', qty: 1, variantId: 'v250' }]);
  const large = base([{ id: 'b115', qty: 1, variantId: 'v750' }]);
  eq(large.lines[0].unit_price, 1599, '750ml unit price');
  ok(large.total > small.total, '750ml must total more than 250ml');
});

test('quantity multiplies the VARIANT price, not the base price', () => {
  const r = base([{ id: 'b115', qty: 2, variantId: 'v750' }]);
  eq(r.lines[0].qty, 2);
  eq(r.lines[0].line_total, 3198, '1599 x 2');
  eq(r.breakdown.itemTotal, 3198);
});

test('250 ml x 2 subtotals correctly', () => {
  const r = base([{ id: 'b115', qty: 2, variantId: 'v250' }]);
  eq(r.lines[0].line_total, 1498, '749 x 2');
});

test('no variantId falls back to base product price (backwards compatible)', () => {
  const r = base([{ id: 'b115', qty: 1 }]);
  eq(r.lines[0].unit_price, 749);
  eq(r.lines[0].variant_id, null);
});

console.log('\n— Variant tampering resistance —');

test('unknown variant id is rejected (never billed at base price)', () => {
  const r = base([{ id: 'b115', qty: 1, variantId: 'does-not-exist' }]);
  eq(r.ok, false, 'must reject');
});

test('variant belonging to another product is rejected', () => {
  const r = base([{ id: 'b115', qty: 1, variantId: 'vAlien' }]);
  eq(r.ok, false, 'cross-product variant must be rejected');
});

test('inactive variant is rejected', () => {
  const r = base([{ id: 'b115', qty: 1, variantId: 'vOff' }]);
  eq(r.ok, false, 'inactive variant must be rejected');
});

test('out-of-stock variant is rejected', () => {
  const r = base([{ id: 'b115', qty: 1, variantId: 'vOut' }]);
  eq(r.ok, false, 'zero-stock variant must be rejected');
});

test('a price sent by the browser is ignored entirely', () => {
  const parsed = validateCartPayload([
    { id: 'b115', qty: 1, variantId: 'v750', price: 1, sale_price: 1, unit_price: 1, mrp: 1 },
  ]);
  ok(parsed.ok, parsed.error);
  ok(!('price' in parsed.items[0]), 'client price must not survive validation');
  const r = base(parsed.items);
  eq(r.lines[0].unit_price, 1599, 'server price wins over client-sent price');
});

test('fractional / negative quantity rejected for variants too', () => {
  eq(validateCartPayload([{ id: 'b115', qty: 1.5, variantId: 'v250' }]).ok, false);
  eq(validateCartPayload([{ id: 'b115', qty: -3, variantId: 'v250' }]).ok, false);
});

console.log('\n— Discounts and MRP —');

test('MRP total, product discount and savings are computed from trusted rows', () => {
  const r = base([{ id: 'b115', qty: 1, variantId: 'v750' }]);
  eq(r.breakdown.mrpTotal, 1999);
  eq(r.breakdown.itemTotal, 1599);
  eq(r.breakdown.productDiscount, 400);
  eq(r.lines[0].line_discount, 400);
});

test('MRP is never allowed to be below the selling price', () => {
  const weird = { ...PRODUCT, original_price: 100, sale_price: 500 };
  const r = computeOrderTotal([{ id: 'b115', qty: 1 }], [weird], 'std', { taxConfig: NO_TAX });
  ok(r.lines[0].unit_mrp >= r.lines[0].unit_price, 'mrp >= price');
  eq(r.breakdown.productDiscount, 0, 'no negative discount');
});

console.log('\n— Coupons —');

test('percent coupon applies with cap', () => {
  eq(computeCouponDiscount({ type: 'percent', value: 10, max_discount: 100 }, 1599), 100);
  eq(computeCouponDiscount({ type: 'percent', value: 10, max_discount: 0 }, 1000), 100);
});

test('coupon below minimum order value does not apply', () => {
  eq(computeCouponDiscount({ type: 'flat', value: 50, min_order_value: 2000 }, 1599), 0);
});

test('a coupon discount is always a whole rupee, like every other payable figure', () => {
  // 15% of 3723 is 558.45; of 3722 it is 558.3; of 1347 it is 202.05. Every
  // unit price in this cart is Math.round-ed, so the discount that sits next
  // to them must be too — otherwise the summary shows "−₹558.4" beside
  // "₹3,723" and Razorpay's window shows paise for a whole-rupee cart.
  for (const [amount, want] of [[3723, 558], [3722, 558], [1347, 202], [40500, 6075]]) {
    const got = computeCouponDiscount({ type: 'percent', value: 15 }, amount);
    eq(got, want, `15% of ${amount} → ${want}`);
    eq(Number.isInteger(got), true, `${got} is a whole rupee`);
  }
  // The cap is applied BEFORE rounding, so a fractional cap still rounds.
  eq(computeCouponDiscount({ type: 'percent', value: 50, max_discount: 99.5 }, 1000), 100);
});

test('coupon can never exceed the order or go negative', () => {
  eq(computeCouponDiscount({ type: 'flat', value: 99999 }, 500), 500);
  eq(computeCouponDiscount({ type: 'flat', value: -50 }, 500), 0);
});

test('product discount + coupon produce the correct final price', () => {
  const r = base([{ id: 'b115', qty: 1, variantId: 'v750' }], {
    coupon: { code: 'SAVE50', type: 'flat', value: 50 },
  });
  eq(r.breakdown.itemTotal, 1599);
  eq(r.breakdown.couponDiscount, 50);
  eq(r.breakdown.subtotal, 1549);
  eq(r.total, 1549, 'standard shipping costs nothing');
});

console.log('\n— Shipping —');

test('standard is free once the items come to ₹999', () => {
  const r = base([{ id: 'b115', qty: 1, variantId: 'v750' }], {}); // 1599
  eq(r.shipping, 0);
  eq(r.breakdown.shippingLabel, 'FREE');
  eq(r.breakdown.shippingWaived, true);
  const at = (n) => computeOrderTotal([{ id: 'b115', qty: 1 }], [{ ...PRODUCT, sale_price: n, original_price: n, discount_percent: 0 }], 'std', { taxConfig: NO_TAX });
  eq(at(998).shipping, 49); eq(at(998).total, 1047); eq(at(999).shipping, 0); eq(at(999).total, 999);
});

test('a withdrawn method is charged as standard on a small basket', () => {
  const cheap = { ...PRODUCT, sale_price: 200, original_price: 200, discount_percent: 0 };
  const r = computeOrderTotal([{ id: 'b115', qty: 1 }], [cheap], 'exp', { taxConfig: NO_TAX });
  eq(r.shipping, 49);
  eq(r.total, 249);
  eq(r.deliveryMethod, 'std', 'and is recorded as standard');
});

test('a withdrawn method adds nothing on a large basket either', () => {
  const r = computeOrderTotal([{ id: 'b115', qty: 1, variantId: 'v750' }], [PRODUCT], 'exp', {
    variantRows: VARIANTS, taxConfig: NO_TAX,
  }); // 1599
  eq(r.shipping, 0, 'express cannot be charged at 1599');
  eq(r.total, 1599);
});

test('a coupon cannot change the shipping fee in either direction', () => {
  const p = { ...PRODUCT, sale_price: 700, original_price: 700, discount_percent: 0 };
  const r = computeOrderTotal([{ id: 'b115', qty: 1 }], [p], 'std', {
    taxConfig: NO_TAX, coupon: { type: 'flat', value: 100 },
  });
  eq(r.shipping, 49); eq(r.total, 649, '700 - 100 + 49');
  const big = { ...p, sale_price: 1050, original_price: 1050 };
  eq(computeOrderTotal([{ id: 'b115', qty: 1 }], [big], 'std', { taxConfig: NO_TAX, coupon: { type: 'flat', value: 100 } }).total, 950, 'judged before the coupon: still free');
});

console.log('\n— GST / tax —');

test('no configured rate omits the tax block entirely (no invented tax)', () => {
  const r = base([{ id: 'b115', qty: 1, variantId: 'v750' }]);
  eq(r.breakdown.tax, null, 'tax must be null when unconfigured');
  eq(r.total, 1599, 'total unchanged without tax');
});

test('inclusive mode extracts GST without changing the payable amount', () => {
  const r = base([{ id: 'b115', qty: 1, variantId: 'v750' }], { taxConfig: GST18_INC, buyerState: 'Punjab' });
  eq(r.total, 1599, 'inclusive tax must not raise the total');
  ok(r.breakdown.tax, 'tax block present');
  close(r.breakdown.tax.taxableAmount + r.breakdown.tax.totalTax, 1599, 'taxable + tax = gross');
});

test('exclusive mode adds GST on top', () => {
  const r = base([{ id: 'b115', qty: 1, variantId: 'v750' }], { taxConfig: GST18_EXC, buyerState: 'Punjab' });
  close(r.total, 1599 * 1.18, 'exclusive tax added');
  close(r.breakdown.tax.totalTax, 1599 * 0.18, 'tax amount');
});

test('intra-state splits CGST + SGST, and they sum to total tax', () => {
  const r = base([{ id: 'b115', qty: 1, variantId: 'v750' }], { taxConfig: GST18_INC, buyerState: 'Punjab' });
  const t = r.breakdown.tax;
  eq(t.kind, 'cgst_sgst');
  eq(t.igst, null);
  close(t.cgst + t.sgst, t.totalTax, 'cgst + sgst = total tax');
});

test('inter-state uses IGST only', () => {
  const r = base([{ id: 'b115', qty: 1, variantId: 'v750' }], { taxConfig: GST18_INC, buyerState: 'Kerala' });
  const t = r.breakdown.tax;
  eq(t.kind, 'igst');
  eq(t.cgst, null);
  close(t.igst, t.totalTax, 'igst = total tax');
});

test('unknown seller state reports undivided GST', () => {
  eq(resolveTaxKind(null, 'Kerala'), 'gst');
});

test('per-variant GST rate overrides the default rate', () => {
  const v = [{ ...VARIANTS[1], gst_rate: 5 }];
  const r = computeOrderTotal([{ id: 'b115', qty: 1, variantId: 'v750' }], [PRODUCT], 'std', {
    variantRows: v, taxConfig: GST18_INC, buyerState: 'Punjab',
  });
  const { net, tax } = splitInclusive(1599, 5);
  close(r.breakdown.tax.totalTax, tax, 'uses 5% not 18%');
  close(r.breakdown.tax.taxableAmount, net, 'taxable at 5%');
});

test('mixed GST slabs are reported separately on the invoice', () => {
  const v = [
    { ...VARIANTS[0], gst_rate: 5 },
    { ...VARIANTS[1], gst_rate: 18 },
  ];
  const r = computeOrderTotal(
    [{ id: 'b115', qty: 1, variantId: 'v250' }, { id: 'b115', qty: 1, variantId: 'v750' }],
    [PRODUCT], 'std', { variantRows: v, taxConfig: GST18_INC, buyerState: 'Punjab' },
  );
  const rates = r.breakdown.tax.slabs.map((s) => s.rate).sort((a, b) => a - b);
  ok(rates.includes(5) && rates.includes(18), `expected 5 and 18 slabs, got ${rates}`);
});

console.log('\n— Breakdown integrity —');

test('breakdown arithmetic is internally consistent (inclusive)', () => {
  const r = base([{ id: 'b115', qty: 2, variantId: 'v750' }], {
    taxConfig: GST18_INC, buyerState: 'Punjab', coupon: { code: 'X', type: 'flat', value: 100 },
    fees: { platform: 10, packaging: 5 },
  });
  const b = r.breakdown;
  close(b.mrpTotal - b.productDiscount, b.itemTotal, 'mrp - discount = itemTotal');
  close(b.itemTotal - b.couponDiscount, b.subtotal, 'itemTotal - coupon = subtotal');
  close(b.subtotal + b.shipping + b.feeTotal, b.grandTotal, 'inclusive grand total');
  eq(b.grandTotal, r.total, 'breakdown matches charged total');
  eq(Math.round(r.total * 100), r.amountPaise, 'paise matches rupees');
});

test('breakdown arithmetic is internally consistent (exclusive)', () => {
  const r = base([{ id: 'b115', qty: 1, variantId: 'v250' }], {
    taxConfig: GST18_EXC, buyerState: 'Punjab', fees: { platform: 10 },
  });
  const b = r.breakdown;
  close(b.subtotal + b.shipping + b.feeTotal + b.tax.totalTax, b.grandTotal, 'exclusive grand total');
  eq(Math.round(r.total * 100), r.amountPaise, 'paise matches rupees');
});

test('line-level taxable + tax reconcile to the order tax', () => {
  const r = base([
    { id: 'b115', qty: 1, variantId: 'v250' },
    { id: 'b115', qty: 2, variantId: 'v750' },
  ], { taxConfig: GST18_INC, buyerState: 'Punjab' });
  const lineTax = r.lines.reduce((s, l) => s + (l.tax_amount || 0), 0);
  // Order tax also covers shipping/fees; with free shipping and no fees the
  // line tax should account for all of it.
  close(lineTax, r.breakdown.tax.totalTax, 'sum(line tax) = order tax', 0.05);
});

test('amountPaise is an integer (Razorpay requirement)', () => {
  const r = base([{ id: 'b115', qty: 3, variantId: 'v250' }], { taxConfig: GST18_EXC, buyerState: 'Kerala' });
  ok(Number.isInteger(r.amountPaise), `amountPaise must be integer, got ${r.amountPaise}`);
});

console.log('\n— Invoice numbering —');

test('invoice numbers are unique across rapid generation', () => {
  const set = new Set();
  for (let i = 0; i < 500; i++) set.add(generateInvoiceNumber());
  ok(set.size > 495, `expected near-unique, got ${set.size}/500`);
});

console.log('\n— Order numbering —');

test('order numbers drawn in the SAME millisecond never collide', () => {
  // Checkouts that land in one millisecond share the timestamp part, so only
  // the random suffix keeps them apart, and orders.order_number is unique:
  // a repeat fails the second customer's insert. The old 3-digit Math.random
  // suffix had 900 values, so 300 same-millisecond draws always collided.
  const realNow = Date.now;
  Date.now = () => 1_790_000_000_000;
  try {
    const set = new Set();
    for (let i = 0; i < 300; i++) set.add(generateOrderNumber());
    eq(set.size, 300, 'distinct order numbers within one millisecond');
  } finally {
    Date.now = realNow;
  }
});

test('order numbers keep the SORA- prefix and a customer-friendly length', () => {
  const n = generateOrderNumber();
  ok(/^SORA-[0-9A-Z]+$/.test(n), `unexpected order number shape: ${n}`);
  ok(n.length <= 20, `order number too long to read out: ${n} (${n.length})`);
});

test('getTaxConfig defaults to inclusive with no invented rate', () => {
  const c = getTaxConfig({});
  eq(c.rate, 0, 'no rate invented');
  eq(c.mode, 'inclusive', 'safe default mode');
});

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
