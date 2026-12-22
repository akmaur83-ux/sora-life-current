// SORA Creator Store (0062) and the membership controls (0061), owner 2026-12-18.
// Pricing parity (browser lib vs server), the server never charging above what the shopper saw, the 20% cap, the MRP
// cap, the earning rate, the cart, the pages, the admin, and the migrations' shape.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { validateCartPayload, computeOrderTotal, storeLinePrice, storeEarnShare, STORE_SHARE_MAX } from '../api/_lib/pricing.js';
import { splitStoreLines, storeTermsForCart } from '../api/_lib/storeCheckout.js';
import * as lib from '../src/lib/creatorStore.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  PASS  ${name}`); } catch (e) { failed += 1; console.log(`  FAIL  ${name}\n        ${e.message}`); }
}
const ROW = { id: 7, biosash_id: 'b7', name: 'Ghee', original_price: 1300, discount_percent: 0, sale_price: 1000, is_active: true, stock: true };
const F = { id: 'aaaaaaaa-0000-0000-0000-000000000001', name: 'Shawl', mrp: 1699, sale_price: 999, is_active: true }; const FV = { id: 'v1', product_id: F.id, size: 'Free', stock: 5, is_active: true };
const H = { id: 'bbbbbbbb-0000-0000-0000-000000000002', name: 'Bedsheet', mrp: 900, sale_price: 800, stock: 4, is_active: true };
const T = (add, margin = 15) => ({ add, margin, storeId: 'S1', creatorId: 'C1' });
const TERMS = new Map([['priya|w:7', T(50)], [`priya|f:${F.id}`, T(200)], [`priya|h:${H.id}`, T(500)]]);
const price = (items, terms = TERMS, opts = {}) => computeOrderTotal(validateCartPayload(items).items, [ROW], 'std', { storeTerms: terms, fashionProductRows: [F], fashionVariantRows: [FV], homeLivingProductRows: [H], homeLivingVariantRows: [], ...opts });

await test('store price: SORA price + the owner’s rupees, never above MRP, never below SORA price; browser and server agree', () => {
  for (const [b, mrp, m] of [[1000, 1300, 50], [1000, 1020, 50], [1000, 1000, 5], [270, 300, 3], [2880, 3200, 500], [999, 0, 5], [500, 600, -3], [0, 100, 5]]) assert.equal(lib.storePrice(b, mrp, m), storeLinePrice(b, mrp, m), `${b}/${mrp}/${m}`);
  assert.equal(storeLinePrice(1000, 1300, 200), 1200); assert.equal(storeLinePrice(1000, 1020, 50), 1020, 'MRP caps it'); assert.equal(storeLinePrice(1000, 1000, 5), 1000, 'at MRP already'); assert.equal(storeLinePrice(500, 600, -3), 500);
});

await test('what the owner earns: the margin on SORA’s price plus everything they added', () => {
  assert.equal(lib.earningPerUnit(1000, 1200, 15), 350);
  assert.ok(Math.abs(storeEarnShare(1000, 1200, 15) - 350 / 1200) < 1e-9);
  assert.ok(storeEarnShare(1, 100000, 20) <= STORE_SHARE_MAX);
});

await test('cart payload: any catalogue keeps its store and the rupees seen; junk is dropped; it never merges with a SORA line', () => {
  const v = validateCartPayload([{ id: 'b7', qty: 2, store: 'priya', storeAdd: 50 }, { id: 'b7', qty: 1 }, { id: 'b7', qty: 1, store: 'BAD SLUG!!' }, { id: F.id, qty: 1, variantId: 'v1', catalogue: 'fashion', store: 'priya', storeAdd: '200' }, { id: 'x', qty: 1, store: 'priya', storeAdd: -4 }]);
  assert.equal(v.items[0].storeAdd, 50); assert.equal(v.items.length, 4); assert.equal(v.items.find((i) => i.catalogue === 'fashion').storeAdd, 200); assert.equal(v.items.find((i) => i.id === 'x').storeAdd, undefined);
});

await test('server pricing: from the live terms in all three catalogues; tampering never raises or lowers SORA’s price', () => {
  const t = price([{ id: 'b7', qty: 2, store: 'priya', storeAdd: 50 }, { id: 'b7', qty: 1 }, { id: F.id, variantId: 'v1', qty: 1, catalogue: 'fashion', store: 'priya', storeAdd: 200 }, { id: H.id, qty: 1, catalogue: 'homeliving', store: 'priya', storeAdd: 500 }]);
  assert.equal(t.ok, true, t.error); assert.deepEqual(t.lines.map((l) => l.unit_price), [1050, 1000, 1199, 900], 'home: stopped at the MRP');
  assert.equal(t.breakdown.grandTotal, 5199); assert.equal(t.lines[2].store_id, 'S1'); assert.equal(t.lines[2].store_base_unit, 999); assert.equal(t.lines[1].store_slug, undefined);
  const one = (x, terms) => price([{ id: 'b7', qty: 1, ...x }], terms).lines[0].unit_price;
  assert.equal(one({ store: 'priya', storeAdd: 9999 }), 1050, 'never above the live price'); assert.equal(one({ store: 'priya', storeAdd: 0 }), 1000, 'never above what the shopper saw'); assert.equal(one({ store: 'priya', storeAdd: -500 }), 1050);
  assert.equal(one({ store: 'priya', storeMarkup: 5 }), 1050, 'a cart saved before 0074'); assert.equal(one({ store: 'priya' }, new Map()), 1000, 'store not live: SORA price'); assert.equal(one({ store: 'other', storeAdd: 50 }), 1000); assert.equal(one({}, undefined), 1000);
});

await test('earning split: the store’s lines make one sale at their own rate; other lines are left for link attribution', () => {
  const s = splitStoreLines(price([{ id: 'b7', qty: 2, store: 'priya', storeAdd: 50 }, { id: 'b7', qty: 1 }]).lines);
  assert.equal(s.store.storeId, 'S1'); assert.equal(s.store.lines.length, 1); assert.equal(s.store.lines[0].__i, 0); assert.ok(Math.abs(s.store.rate - 19.048) < 0.01, `rate ${s.store.rate}`);
  assert.ok(Math.abs(splitStoreLines(price([{ id: F.id, variantId: 'v1', qty: 1, catalogue: 'fashion', store: 'priya', storeAdd: 200 }]).lines).store.rate - (999 * 0.15 + 200) / 1199 * 100) < 0.01, 'above 20%: margin plus all that was added');
  assert.equal(splitStoreLines(price([{ id: 'b7', qty: 1 }]).lines).store, null);
});

await test('store terms come from the database, per live store; a failing lookup prices at SORA price', async () => {
  const calls = []; const rpc = async (fn, args) => { calls.push([fn, args]); return { ok: true, store_id: 'S1', creator_id: 'C1', items: [{ ref: 'w:7', add: 50, margin_pct: 15 }] }; };
  const m = await storeTermsForCart(validateCartPayload([{ id: 'b7', qty: 1, store: 'priya', storeAdd: 50 }, { id: 'b7', qty: 1 }, { id: F.id, variantId: 'v1', qty: 1, catalogue: 'fashion', store: 'priya' }]).items, [ROW], rpc);
  assert.deepEqual(calls, [['shop_terms', { p_slug: 'priya', p_refs: ['w:7', `f:${F.id}`] }]]); assert.deepEqual(m.get('priya|w:7'), T(50));
  assert.equal((await storeTermsForCart(validateCartPayload([{ id: 'b7', qty: 1, store: 'priya' }]).items, [ROW], async () => { throw new Error('down'); })).size, 0);
});

await test('the store really reaches the server: payment and coupon payloads carry it (it never did before 2026-12-22)', async () => {
  assert.deepEqual(lib.storePayload({ store: 'priya', storeAdd: 50 }), { store: 'priya', storeAdd: 50 }); assert.deepEqual(lib.storePayload({ store: 'priya', storeMarkup: 5 }), { store: 'priya', storeMarkup: 5 }); assert.deepEqual(lib.storePayload({ id: 1 }), {});
  for (const f of ['src/lib/payments.js', 'src/lib/couponApi.js']) assert.match(read(f), /\.\.\.storePayload\(l\),/);
});

await test('wired into checkout: create-order and the coupon quote price store lines the same way, and record the store conversion', () => {
  const co = read('api/razorpay/create-order.js');
  assert.match(co, /const storeTerms = await storeTermsForCart\(parsed\.items, products, \(fn, args\) => callRpc\(fn, args, sb\)\);/);
  assert.equal((co.match(/storeTerms,/g) || []).length, 2, 'dry run and real total');
  assert.match(co, /await callRpc\('shop_sale', \{/); assert.match(co, /p_contact_ok: body\?\.shareWithStore === true,/);
  const q = read('api/_lib/couponQuote.js');
  assert.match(q, /storeTerms: priced\.storeTerms,/); assert.match(q, /const storeTerms = await storeTermsForCart\(/);
});

await test('browser cart: a store line is its own line, shown at the store price; the cart says which store', async () => {
  const s = read('src/lib/store.jsx');
  assert.match(s, /case 'ADD_STORE': \{/);
  assert.match(s, /const key = `store:\$\{store\.slug\}:/);
  assert.match(s, /store: store\.slug, storeAdd: store\.add, storeTitle: store\.title/);
  const { hydrateCartLine } = await import('../src/lib/cartLine.js');
  const p = { id: 'b7', price: 1000, mrp: 1300, isActive: true, stock: 40 };
  assert.equal(hydrateCartLine({ key: 'k', id: 'b7', qty: 2, store: 'priya', storeAdd: 50 }, p).lineTotal, 2100);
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
