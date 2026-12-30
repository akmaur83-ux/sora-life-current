// "Shop with Points" on the member wallet (owner, 2026-12-21): every tile's figure must be what checkout charges.
//   node scripts/test-wallet-points-shop.mjs
import * as deliveryRule from '../src/lib/deliveryRule.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadModule } from './catalogue-admin-harness.mjs';
import { computeOrderTotal, applyPointsToTotals } from '../api/_lib/pricing.js';

let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); failed++; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const m = loadModule('src/lib/membership.js', { supabase: null, useEffect: () => {}, useState: (v) => [v, () => {}] });
const isPurchasable = (p) => p && p.priceVerified !== false && Number(p.price) > 0;
const shop = loadModule('src/components/WalletPointsShop.jsx', {
  ...deliveryRule, pointsSplit: m.pointsSplit, fmt: m.fmt, POINTS_CAP: m.POINTS_CAP, isPurchasable,
  products: [], getCatalogVersion: () => 0, useMemo: (f) => f(), useRef: () => ({ current: null }), useEffect: () => {}, Link: () => null,
});

// points_quote (0081) in exact integer arithmetic, as Postgres numeric does it: least(available, floor(total * 0.15)).
const dbUsable = (total, available) => Math.max(0, Math.min(available, Number((BigInt(Math.round(total * 100)) * 15n) / 10000n)));

// What create-order charges for an order of one unit of `row` with the member's points on, no coupon.
function checkoutCharge(row, available) {
  const totals = computeOrderTotal([{ id: String(row.biosash_id), qty: 1 }], [row], 'std', { taxConfig: { mode: 'inclusive', rate: 0 } });
  assert.ok(totals.ok, totals.error);
  const used = dbUsable(totals.total, available);
  const after = applyPointsToTotals(totals, used);
  return { total: totals.total, used: after.breakdown.points ? after.breakdown.points.used : 0, due: after.breakdown.amountDue ?? totals.total };
}

const product = (over) => ({ id: 'b1', slug: 'honey', name: 'Sea Buckthorn Honey', image: '/img/h.webp', stock: 5, priceVerified: true, price: 1299, variants: null, ...over });

test('a tile shows exactly the points and the amount checkout takes, for every price and balance', () => {
  for (const balance of [1, 299, 4000, 25000]) {
    for (let price = 4; price <= 60000; price += (price < 2000 ? 1 : 7)) {
      const [tile] = shop.walletShopItems([product({ price })], balance);
      const row = { id: 1, biosash_id: 'b1', name: 'x', original_price: price, discount_percent: 0, sale_price: null, stock: 5 };
      const c = checkoutCharge(row, balance);
      if (price < deliveryRule.FREE_DELIVERY_FROM) { assert.equal(tile, undefined, `₹${price} would add delivery, so no tile`); continue; }
      if (c.used <= 0) { assert.equal(tile, undefined, `₹${price} with ${balance}`); continue; }
      assert.equal(tile.points, c.used, `points for ₹${price} with ${balance}`);
      assert.equal(tile.pay, c.due, `pay for ₹${price} with ${balance}`);
      assert.equal(tile.price, c.total);
    }
  }
});
test('the tile price is the price checkout charges for a sale price or a percentage off', () => {
  const sale = { id: 1, biosash_id: 'b1', name: 'x', original_price: 1500, discount_percent: 0, sale_price: 1199, stock: 5 };
  const pct = { id: 1, biosash_id: 'b1', name: 'x', original_price: 1599, discount_percent: 18, sale_price: null, stock: 5 };
  // src/data/products.js price rule, as the storefront builds product.price
  const shown = (r) => (r.sale_price != null ? Math.round(r.sale_price) : Math.round(r.original_price * (1 - r.discount_percent / 100)));
  for (const r of [sale, pct]) {
    const [tile] = shop.walletShopItems([product({ price: shown(r) })], 4000);
    const c = checkoutCharge(r, 4000);
    assert.equal(tile.price, c.total); assert.equal(tile.points, c.used); assert.equal(tile.pay, c.due);
  }
});
test('the balance caps the points: 4,000 points on a ₹40,000 item', () => {
  const [t] = shop.walletShopItems([product({ price: 40000 })], 4000);
  assert.deepEqual([t.points, t.pay], [4000, 36000]);
  const [u] = shop.walletShopItems([product({ price: 1299 })], 4000);
  assert.deepEqual([u.points, u.pay], [194, 1105]);
});
test('left out: sizes, out of stock, no price, no picture, no page, nothing to take off', () => {
  const list = [
    product({ id: 'a', variants: [{ id: 1, price: 500 }] }), product({ id: 'b', stock: 0 }), product({ id: 'c', priceVerified: false }),
    product({ id: 'd', image: null }), product({ id: 'e', slug: null }), product({ id: 'f', price: 3 }), product({ id: 'g' }),
  ];
  assert.deepEqual(shop.walletShopItems(list, 4000).map((t) => t.key), ['g']);
  assert.equal(shop.walletShopItems([product()], 0).length, 0);
});
test('sixteen tiles at most', () => {
  const list = Array.from({ length: 30 }, (_, i) => product({ id: `p${i}`, slug: `p${i}` }));
  assert.equal(shop.walletShopItems(list, 4000).length, 16);
});
test('the shuffle keeps every product, is fixed for one page load, and changes between loads', () => {
  const list = Array.from({ length: 60 }, (_, i) => ({ id: `p${i}` }));
  const a = shop.shuffled(list, 42).map((p) => p.id);
  assert.deepEqual([...a].sort(), list.map((p) => p.id).sort());
  assert.deepEqual(shop.shuffled([...list].reverse(), 42).map((p) => p.id), a, 'same seed, same order, whatever order the catalogue arrives in');
  assert.notDeepEqual(shop.shuffled(list, 43).map((p) => p.id), a);
});
test('it slides every 1.5 s and stands still for touch, hover, focus, off screen and reduced motion', () => {
  assert.equal(shop.WALLET_SHOP_SLIDE_MS, 1500);
  const src = read('src/components/WalletPointsShop.jsx');
  for (const s of ['prefers-reduced-motion: reduce', "'touchstart', hold", "'pointerdown', hold", "'focusin', hold", 'IntersectionObserver', 'document.hidden', 'shuffled(products)'])
    assert.ok(src.includes(s), s);
});
test('only an active member with points sees the row, and never on the sample preview', () => {
  const src = read('src/components/MemberCard.jsx');
  assert.match(src, /\{!preview && m\.active && points > 0 && <WalletPointsShop balance=\{points\} tier=\{t\.id\} \/>\}/);
  assert.ok(src.indexOf('<WalletPointsShop') > src.indexOf('Redeem<br />Points'), 'under Redeem Points');
  assert.ok(src.indexOf('<WalletPointsShop') < src.indexOf('wl-rewards'), 'above Exclusive Rewards');
});
test('the cap the tile uses is the checkout cap', () => {
  assert.equal(m.POINTS_CAP, 15);
  assert.match(read('supabase/migrations/0081_points_15_percent.sql'), /cap := floor\(p_total \* 0\.15\)::int;/);
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
