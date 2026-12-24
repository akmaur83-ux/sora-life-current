// Helping a store sell (0082, owner 2026-12-24): the score, today's share, where visitors come from, the owner's email.
//   node scripts/test-store-growth.mjs      (the database half: scripts/test-store-growth-db.sh)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as G from '../src/lib/shopGrowth.js';
import { storeSaleDue, EMAIL_ACTIONS } from '../api/_lib/emailRoutes.js';
import { storeSaleEmail } from '../api/_lib/emailTemplates.js';
let failed = 0; const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message}`); failed += 1; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const good = (i, x = {}) => ({ ref: `w:${i}`, kind: 'w', slug: `p-${i}`, name: `Product ${i}`, price: 100 + i, mrp: 200, image: '/a.webp', in_stock: true, featured: false, note: null, ...x });
const full = { store: { sell_all: false, tagline: 'Gifts I would keep for myself', design: { theme: 'noir', logo: 1, cover: 2, links: { instagram: 'sora.in' }, sections: [] } }, media: [{ id: 1, status: 'approved' }, { id: 2, status: 'pending' }], goods: Array.from({ length: 8 }, (_, i) => good(i, { featured: i < 5, note: i < 3 ? 'Lovely on winter evenings' : null })), goods_n: 8 };

test('the steps add up to 100; a new store starts near 0; a finished one is 100 and asks for nothing', () => {
  const r = G.storeScore(full, true); assert.equal(r.steps.reduce((t, s) => t + s.w, 0), 100); assert.equal(r.score, 100); assert.equal(r.next, null);
  const n = G.storeScore({ store: { tagline: 'My store' }, goods: [], media: [], goods_n: 0 }); assert.equal(n.score, 0); assert.equal(n.next.id, 'goods'); assert.equal(G.storeScore(null).score, 0);
  assert.equal(G.storeScore(full, false).next.id, 'share'); assert.ok(G.storeScore(full, false).score < 100);
});
test('part of a step counts; a refused photo and a two-letter link do not', () => {
  const half = G.storeScore({ ...full, goods: full.goods.map((g, i) => ({ ...g, featured: i < 2 })) }, true); assert.equal(half.score, 91); assert.equal(half.next.left, '2 of 5');
  assert.equal(G.storeScore({ ...full, media: full.media.map((m) => ({ ...m, status: 'rejected' })) }, true).score, 75);
  assert.equal(G.storeScore({ ...full, store: { ...full.store, design: { ...full.store.design, links: { instagram: 'OP', youtube: 'Jj' } } } }, true).score, 95);
});
test('a pasted profile link becomes its name; what can’t be a profile is not a link', () => {
  assert.equal(G.profileName('https://www.instagram.com/sora.in/?hl=en'), 'sora.in'); assert.equal(G.profileName('https://youtube.com/@Sora-Life'), 'Sora-Life'); assert.equal(G.profileName('@sora'), 'sora'); assert.equal(G.profileName('javascript:alert(1)'), 'javascriptalert1');
  for (const x of ['OP', 'Jj', '', null, 'a..b', '.abc']) assert.equal(G.profileHandle(x), ''); assert.equal(G.profileHandle('sora_in'), 'sora_in');
});
test('where a visitor came from: the link’s own tag, then the site before, never more than a name from the list', () => {
  const v = (search, referrer = '', inside = false) => G.visitSource({ search, referrer, inside });
  assert.equal(v('?from=wa'), 'whatsapp'); assert.equal(v('?from=qr', 'https://l.instagram.com/'), 'qr'); assert.equal(v('', 'https://l.instagram.com/x'), 'instagram'); assert.equal(v('', 'https://www.google.co.in/'), 'search'); assert.equal(v('', '', true), 'sora'); assert.equal(v(''), 'direct');
  assert.equal(v('?from=constructor'), 'direct'); assert.equal(v('', 'https://notinstagram.com/'), 'other'); assert.equal(v('', 'junk'), 'direct');
  const sql = read('supabase/migrations/0082_store_growth.sql'); for (const k of Object.keys(G.SOURCES)) assert.ok(sql.includes(`'${k}'`), k);
  assert.equal(G.taggedLink('https://x.in/s/a', 'wa'), 'https://x.in/s/a?from=wa'); assert.equal(G.taggedLink('https://x.in/s/a?q=1', 'qr'), 'https://x.in/s/a?q=1&from=qr'); assert.equal(G.taggedLink('https://x.in', 'zz'), 'https://x.in');
});
test('today’s pick: in stock with a photo, favourites first, the same all day in India, another on request', () => {
  const goods = [good(1), good(2, { in_stock: false, featured: true }), good(3, { featured: true }), good(4, { image: null })]; assert.equal(G.todaysPick([], 5), null); assert.equal(G.todaysPick([good(1, { in_stock: false })], 5), null);
  const seen = new Set([0, 1, 2, 3].map((k) => G.todaysPick(goods, 10, k).ref)); assert.deepEqual([...seen].sort(), ['w:1', 'w:3']);
  for (let day = 0; day < 9; day += 1) assert.ok(G.todaysPick(full.goods, day).featured); assert.equal(new Set(Array.from({ length: 8 }, (_, k) => G.todaysPick(full.goods, 0, k + 0).ref)).size >= 5, true);
  assert.equal(G.indiaDay(Date.parse('2026-12-24T18:29:00Z')) + 1, G.indiaDay(Date.parse('2026-12-24T18:31:00Z')));
});
test('a pack that makes health claims is never the day’s advertisement', () => {
  const g = [good(1, { name: 'Femsash Tablets', category: 'wellness', featured: true }), good(2, { name: 'Sea Buckthorn Juice', category: 'juices-drinks' }), good(3, { name: 'Shawl', category: 'Shawls' })];
  for (let k = 0; k < 6; k += 1) assert.equal(G.todaysPick(g, 3, k).ref, 'w:3'); assert.equal(G.todaysPick(g.slice(0, 2), 3), null);
});
test('ready words: name, the real price, the link, and that the owner earns; no health words, no hurry', () => {
  for (const c of G.captionsFor(good(1, { note: 'Smells like winter' }), { title: 'OP Store' }, 'https://x.in/p')) { assert.ok(c.text.includes('Product 1') && c.text.includes('₹101') && c.text.includes('https://x.in/p') && c.text.includes('#ad I earn from my store'), c.id); assert.ok(!/cure|treat|immunity|hurry|only \d+ left|last chance|limited/i.test(c.text)); }
  assert.ok(!G.captionsFor(good(1, { mrp: 101 }), { title: 'x' }, 'u')[0].text.includes('MRP'));
});
test('the owner’s email goes only for a real, recent sale', () => {
  const now = Date.now(); const at = new Date(now - 1000).toISOString(); const c = { store_id: 's', status: 'pending' };
  assert.ok(storeSaleDue(c, { payment_method: 'cod', payment_status: 'pending', created_at: at }, now)); assert.ok(storeSaleDue(c, { payment_method: 'razorpay', payment_status: 'paid', paid_at: at }, now));
  assert.ok(!storeSaleDue(c, { payment_method: 'razorpay', payment_status: 'pending', created_at: at }, now)); assert.ok(!storeSaleDue({ ...c, status: 'self_referral' }, { payment_method: 'cod', created_at: at }, now)); assert.ok(!storeSaleDue(c, { payment_method: 'cod', created_at: at, fulfillment_status: 'cancelled' }, now)); assert.ok(!storeSaleDue(c, { payment_method: 'cod', created_at: '2020-01-01' }, now)); assert.ok(!storeSaleDue(null, null));
  assert.ok(EMAIL_ACTIONS.includes('store'));
  const m = storeSaleEmail({ owner: 'Asha <b>', store: 'A & B', orderNumber: 'S1', items: [{ name: '<i>Soap', qty: 2, line_total: 280 }], earn: 110, first: true }); assert.ok(m.subject.includes('₹110.00')); assert.ok(m.html.includes('&lt;i&gt;Soap') && !m.html.includes('<i>Soap') && m.html.includes('A &amp; B') && m.html.includes('Someone just bought'));
});
test('nothing here reads or writes a price, a rate or a payout', () => {
  const sql = read('supabase/migrations/0082_store_growth.sql'); assert.ok(!/update public\.(creator_conversions|orders|creator_commission|creator_payout|products|catalogue)/i.test(sql)); assert.ok(!/function public\.(shop_sale|shop_terms|record_store_conversion|creator_conversion_commission_sync)/i.test(sql));
});
console.log(failed ? `\n${failed} failed` : '\nall passed'); process.exit(failed ? 1 : 0);
