// SORA Creator Store (0062) and the membership controls (0061), owner 2026-12-18.
// Pricing parity (browser lib vs server), the server never charging above what the shopper saw, the 20% cap, the MRP
// cap, the earning rate, the cart, the pages, the admin, and the migrations' shape.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { validateCartPayload, computeOrderTotal, storeLinePrice, storeEarnShare, STORE_CAP } from '../api/_lib/pricing.js';
import { splitStoreLines, storeTermsForCart } from '../api/_lib/storeCheckout.js';
import * as lib from '../src/lib/creatorStore.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  PASS  ${name}`); } catch (e) { failed += 1; console.log(`  FAIL  ${name}\n        ${e.message}`); }
}
const ROW = { id: 7, biosash_id: 'b7', name: 'Ghee', original_price: 1300, discount_percent: 0, sale_price: 1000, is_active: true, stock: true };
const TERMS = new Map([['priya|7', { markup: 5, margin: 15, storeId: 'S1', creatorId: 'C1' }]]);
const price = (items, terms = TERMS, opts = {}) => computeOrderTotal(validateCartPayload(items).items, [ROW], 'std', { storeTerms: terms, ...opts });

await test('the 20% rule: margin 15–20%, markup room = 20 − margin, never negative', () => {
  assert.equal(STORE_CAP, 20); assert.equal(lib.STORE_CAP, 20);
  assert.equal(lib.maxMarkup(15), 5); assert.equal(lib.maxMarkup(18), 2); assert.equal(lib.maxMarkup(20), 0); assert.equal(lib.maxMarkup(25), 0); assert.equal(lib.maxMarkup(10), 5);
});

await test('store price: SORA price + markup, never above MRP, never below SORA price; browser and server agree', () => {
  for (const [b, mrp, m] of [[1000, 1300, 5], [1000, 1020, 5], [1000, 1000, 5], [270, 300, 3], [2880, 3200, 5], [999, 0, 5], [500, 600, -3]]) {
    assert.equal(lib.storeUnitPrice(b, mrp, m), storeLinePrice(b, mrp, m), `${b}/${mrp}/${m}`);
  }
  assert.equal(storeLinePrice(1000, 1300, 5), 1050);
  assert.equal(storeLinePrice(1000, 1020, 5), 1020, 'MRP caps it');
  assert.equal(storeLinePrice(1000, 1000, 5), 1000, 'at MRP already: SORA price');
  assert.equal(storeLinePrice(500, 600, -3), 500, 'never below SORA price');
});

await test('what the creator earns: margin × SORA price + markup, at most 20% of SORA price', () => {
  assert.equal(lib.earningPerUnit(1000, 1000, 15), 150);
  assert.equal(lib.earningPerUnit(1000, 1050, 15), 200);
  assert.equal(lib.earningPerUnit(1000, 1000, 20), 200);
  assert.ok(Math.abs(storeEarnShare(1000, 1050, 15) - 200 / 1050) < 1e-9);
  assert.ok(storeEarnShare(1000, 5000, 20) <= 0.2, 'capped at 20%');
  assert.equal(lib.effectiveMarkup(9, 15, 1000, 1300), 5); assert.equal(lib.effectiveMarkup(5, 15, 1000, 1020), 2); assert.equal(lib.effectiveMarkup(5, 20, 1000, 1300), 0);
});

await test('cart payload: a store line keeps its store and seen markup; junk is dropped; it never merges with a SORA line', () => {
  const v = validateCartPayload([{ id: 'b7', qty: 2, store: 'priya', storeMarkup: 5 }, { id: 'b7', qty: 1 }, { id: 'b7', qty: 1, store: 'BAD SLUG!!' }, { id: 'f1', qty: 1, catalogue: 'fashion', store: 'priya' }]);
  assert.equal(v.ok, true);
  assert.equal(v.items[0].store, 'priya'); assert.equal(v.items[0].storeMarkup, 5);
  assert.equal(v.items.length, 3, 'the plain line and the bad-slug line merge (both are SORA lines); the store line stays apart');
  assert.equal(v.items.find((i) => i.catalogue === 'fashion').store, undefined, 'stores sell wellness products only');
});

await test('server pricing: store price from the live terms; a tampered higher markup is ignored; a lower one only cuts the creator', () => {
  const t = price([{ id: 'b7', qty: 2, store: 'priya', storeMarkup: 5 }, { id: 'b7', qty: 1 }]);
  assert.equal(t.ok, true);
  assert.deepEqual(t.lines.map((l) => l.unit_price), [1050, 1000]);
  assert.equal(t.breakdown.grandTotal, 3100);
  assert.equal(t.lines[0].store_slug, 'priya'); assert.equal(t.lines[0].store_id, 'S1'); assert.equal(t.lines[0].store_base_unit, 1000); assert.equal(t.lines[0].store_margin_pct, 15);
  assert.equal(t.lines[1].store_slug, undefined);
  assert.equal(price([{ id: 'b7', qty: 1, store: 'priya', storeMarkup: 99 }]).lines[0].unit_price, 1050, 'never above the live markup');
  assert.equal(price([{ id: 'b7', qty: 1, store: 'priya', storeMarkup: 0 }]).lines[0].unit_price, 1000, 'never above what the shopper saw');
  assert.equal(price([{ id: 'b7', qty: 1, store: 'priya' }], new Map()).lines[0].unit_price, 1000, 'store not live: SORA price');
  assert.equal(price([{ id: 'b7', qty: 1, store: 'other', storeMarkup: 5 }]).lines[0].unit_price, 1000, 'another store: SORA price');
  assert.equal(price([{ id: 'b7', qty: 1 }], undefined).lines[0].unit_price, 1000, 'no terms at all: unchanged');
});

await test('earning split: store lines make one conversion at a rate ≤ 20% of their net value; other lines are left for link attribution', () => {
  const t = price([{ id: 'b7', qty: 2, store: 'priya', storeMarkup: 5 }, { id: 'b7', qty: 1 }]);
  const s = splitStoreLines(t.lines);
  assert.equal(s.store.storeId, 'S1'); assert.equal(s.store.slug, 'priya'); assert.equal(s.store.lines.length, 1); assert.equal(s.store.lines[0].__i, 0);
  assert.ok(Math.abs(s.store.rate - 19.048) < 0.01, `rate ${s.store.rate}`);
  assert.ok(s.store.rate <= 20);
  assert.equal(splitStoreLines(price([{ id: 'b7', qty: 1 }]).lines).store, null);
});

await test('store terms come from the database RPC, per live store; a failing lookup prices at SORA price', async () => {
  const calls = [];
  const rpc = async (fn, args) => { calls.push([fn, args]); return { ok: true, store_id: 'S1', creator_id: 'C1', items: [{ product_id: 7, markup_pct: 5, margin_pct: 15 }] }; };
  const m = await storeTermsForCart(validateCartPayload([{ id: 'b7', qty: 1, store: 'priya', storeMarkup: 5 }, { id: 'b7', qty: 1 }]).items, [ROW], rpc);
  assert.deepEqual(calls, [['store_checkout_terms', { p_slug: 'priya', p_product_ids: [7] }]]);
  assert.deepEqual(m.get('priya|7'), { markup: 5, margin: 15, storeId: 'S1', creatorId: 'C1' });
  const none = await storeTermsForCart(validateCartPayload([{ id: 'b7', qty: 1, store: 'priya' }]).items, [ROW], async () => { throw new Error('down'); });
  assert.equal(none.size, 0);
});

await test('wired into checkout: create-order and the coupon quote price store lines the same way, and record the store conversion', () => {
  const co = read('api/razorpay/create-order.js');
  assert.match(co, /const storeTerms = await storeTermsForCart\(parsed\.items, products, \(fn, args\) => callRpc\(fn, args, sb\)\);/);
  assert.equal((co.match(/storeTerms,/g) || []).length, 2, 'dry run and real total');
  assert.match(co, /await callRpc\('record_store_conversion', \{/);
  const q = read('api/_lib/couponQuote.js');
  assert.match(q, /storeTerms: priced\.storeTerms,/); assert.match(q, /const storeTerms = await storeTermsForCart\(/);
});

await test('browser cart: a store line is its own line, shown at the store price; the cart says which store', async () => {
  const s = read('src/lib/store.jsx');
  assert.match(s, /case 'ADD_STORE': \{/);
  assert.match(s, /const key = `store:\$\{store\.slug\}:` \+ id/);
  assert.match(s, /store: store\.slug, storeMarkup: store\.markup, storeTitle: store\.title/);
  const { hydrateCartLine } = await import('../src/lib/cartLine.js');
  const p = { id: 'b7', price: 1000, mrp: 1300, isActive: true, stock: 40 };
  assert.equal(hydrateCartLine({ key: 'k', id: 'b7', qty: 2, store: 'priya', storeMarkup: 5 }, p).lineTotal, 2100);
  assert.equal(hydrateCartLine({ key: 'k', id: 'b7', qty: 1 }, p).lineTotal, 1000);
  assert.match(read('src/pages/Cart.jsx'), /\{l\.storeTitle && <span className="cartrow__store">From \{l\.storeTitle\}<\/span>\}/);
});

await test('pages: /s/:slug, Creator portal → My Store, Admin → Creator Stores; the store page discloses earnings and SORA shipping', () => {
  const app = read('src/App.jsx');
  assert.match(app, /<Route path="\/s\/:slug" element=\{<Suspense fallback=\{null\}><StorePageChunk \/><\/Suspense>\} \/>/);
  assert.match(app, /<Route path="creator-stores" element=\{<AdminCreatorStores \/>\} \/>/);
  assert.match(read('src/admin/AdminLayout.jsx'), /\{ to: '\/admin\/creator-stores', label: 'Creator Stores' \}/);
  assert.match(read('src/pages/CreatorPortal.jsx'), /\{ id: 'store', label: 'My Store', icon: 'bag' \}/);
  const page = read('src/pages/StorePage.jsx');
  assert.match(page, /earns from sales in this store\. Orders are sold, packed and shipped by SORA LIFESTYLE; prices are never above the MRP\./);
  assert.match(page, /addToCart\(it\.product, 1, variant \|\| null, \{ slug: store\.slug, markup: it\.markup, title: store\.title \}\)/);
  assert.match(read('src/lib/deferredStyles.js'), /\|wallet\|s\)\(\\\/\|\$\)\//);
  assert.equal(lib.THEMES.length, 9); assert.equal(lib.LAYOUTS.length, 4);
});

await test('migration 0062: tables closed to the browser, checks on slug / markup / margin, service-role-only checkout functions, trigger rate override', () => {
  const sql = read('supabase/migrations/0062_creator_stores.sql');
  for (const t of ['creator_stores', 'creator_store_items', 'product_store_terms', 'creator_product_requests']) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security;\\nrevoke all on public\\.${t} from anon, authenticated;`));
  }
  assert.match(sql, /markup_pct  numeric\(5,2\) not null default 0 check \(markup_pct >= 0 and markup_pct <= 5\)/);
  assert.match(sql, /margin_pct  numeric\(5,2\) not null default 15 check \(margin_pct between 15 and 20\)/);
  assert.match(sql, /grant execute on function public\.store_checkout_terms\(text, bigint\[\]\) to service_role;/);
  assert.match(sql, /grant execute on function public\.record_store_conversion\(uuid, text, uuid, uuid, jsonb, jsonb, numeric\) to service_role;/);
  assert.match(sql, /if new\.rate_override is not null then\n        v_rate := least\(greatest\(new\.rate_override, 0\), 20\);/);
  assert.match(sql, /v_self := c\.user_id is not null and p_user_id is not null and c\.user_id = p_user_id;/);
  assert.ok(existsSync(new URL('../supabase/migrations/rollback/0062_creator_stores_down.sql', import.meta.url)));
});

await test('migration 0061: member status, every control the owner asked for, seats freed on cancel; admin page has them all', () => {
  const sql = read('supabase/migrations/0061_membership_controls.sql');
  assert.match(sql, /check \(status in \('active', 'suspended', 'cancelled'\)\)/);
  for (const a of ['suspend', 'reactivate', 'cancel', 'extend', 'expires', 'tier', 'rename', 'note']) assert.match(sql, new RegExp(`p_action = '${a}'`));
  assert.match(sql, /return jsonb_build_object\('ok', false, 'reason', 'member'\);/, 'a live member’s application can’t be rejected');
  assert.match(sql, /create unique index if not exists membership_members_serial_live on public\.membership_members \(tier, serial\) where status <> 'cancelled';/);
  assert.ok(existsSync(new URL('../supabase/migrations/rollback/0061_membership_controls_down.sql', import.meta.url)));
  const adm = read('src/admin/pages/Membership.jsx');
  for (const s of ['membership_member_manage', 'membership_add_member', 'membership_application_delete', 'membership_member_history_admin']) assert.ok(adm.includes(`'${s}'`), s);
  for (const label of ['Suspend', 'Reactivate', 'Cancel membership', 'Add time', 'Set end date', 'Move', 'Save name', 'Save points', 'Save note', '+ Add a member', 'Delete']) assert.ok(adm.includes(`>${label}<`) || adm.includes(`'${label}'`), label);
});

await test('wallet for everyone: the hub’s third tab is the SORA Points wallet; a forest-green card for non-members; suspended members are told', () => {
  assert.match(read('src/pages/Membership.jsx'), /<NavLink to="\/wallet" className=\{cls\}><b>Wallet<\/b><span>SORA Points<\/span><\/NavLink>/);
  const mc = read('src/components/MemberCard.jsx');
  assert.match(mc, /export function PointsCard\(/); assert.match(mc, /export function PointsWallet\(/);
  assert.match(mc, /\{m\.suspended && <p className="mc-note mc-note--warn">Your membership is paused for now\./);
  assert.ok(existsSync(new URL('../public/img/3d/lux-classic.webp', import.meta.url)));
  assert.ok(existsSync(new URL('../public/img/3d/boutique.webp', import.meta.url)), 'the Blender boutique');
  assert.match(read('src/App.jsx'), /<Route path="\/wallet" element=\{<Suspense fallback=\{null\}><WalletChunk \/><\/Suspense>\} \/>/);
});

await test('ways to earn: the owner’s six, Live Host, Brand Scout and the store; none pays for recruiting; all free to join', () => {
  const src = read('src/lib/earnWays.js');
  for (const n of ['Independent Sales Partner', 'Personal SORA Store Owner', 'SORA UGC Creator', 'SORA Live Shopping Host', 'SORA Corporate Sales Partner', 'SORA B2B Reseller Partner', 'SORA Performance Marketing Partner', 'SORA Brand Scout']) assert.ok(src.includes(`name: '${n}'`), n);
  assert.match(src, /'You earn on product sales and approved work only — never on bringing in other people\.'/);
  assert.match(read('src/pages/CreatorProgram.jsx'), /<EarnWays \/>/);
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exitCode = failed ? 1 : 0;
