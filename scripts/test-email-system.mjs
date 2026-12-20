// Email system (owner, 2026-12-20: "1 2 3 kro"): branded auth mails, welcome + weekly mail, order mails.
//   node scripts/test-email-system.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
const { authTemplates, welcomeEmail, weeklyEmail, orderEmail, isoWeek, ORDER_KINDS } = await import('../api/_lib/emailTemplates.js');
const { dueOrderKinds, sendOnce, emailRoute } = await import('../api/_lib/emailRoutes.js');
const { unsubscribeToken, checkUnsubscribeToken, unsubscribeUrl, listUnsubscribeHeaders } = await import('../api/_lib/resend.js');
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
let failed = 0;
const test = async (n, fn) => { try { await fn(); console.log(`  PASS  ${n}`); } catch (e) { console.log(`  FAIL  ${n}\n        ${e.message.split('\n')[0]}`); failed++; } };
const now = Date.parse('2026-12-20T06:00:00Z');
const ago = (h) => new Date(now - h * 3600e3).toISOString();

await test('order mails are due only when true and recent', () => {
  assert.deepEqual(dueOrderKinds({ payment_status: 'paid', paid_at: ago(1) }, now), ['confirmed']);
  assert.deepEqual(dueOrderKinds({ payment_status: 'paid', paid_at: ago(24 * 10) }, now), []);
  assert.deepEqual(dueOrderKinds({ payment_status: 'pending', payment_method: 'razorpay', created_at: ago(1) }, now), [], 'unpaid online order: nothing');
  assert.deepEqual(dueOrderKinds({ payment_status: 'pending', payment_method: 'cod', created_at: ago(1) }, now), ['confirmed']);
  assert.deepEqual(dueOrderKinds({ payment_status: 'pending', payment_method: 'cod', status: 'cancelled', created_at: ago(1) }, now), []);
  assert.deepEqual(dueOrderKinds({ payment_status: 'paid', paid_at: ago(100), fulfillment_status: 'shipped', shipped_at: ago(2) }, now), ['shipped']);
  assert.deepEqual(dueOrderKinds({ payment_status: 'paid', paid_at: ago(200), fulfillment_status: 'delivered', delivered_at: ago(2) }, now), ['delivered']);
  assert.deepEqual(dueOrderKinds(null, now), []);
});

await test('each mail is claimed once; a failed send gives the claim back', async () => {
  const claims = new Set(); const calls = [];
  const rpc = async (fn, a) => { calls.push(fn); if (fn === 'email_claim') { const k = `${a.p_kind}|${a.p_ref}`; if (claims.has(k)) return false; claims.add(k); return true; } if (fn === 'email_unclaim') claims.delete(`${a.p_kind}|${a.p_ref}`); return null; };
  const mail = { subject: 's', html: 'h', text: 't' };
  let sends = 0;
  const ok = async () => { sends++; return { ok: true, id: 'x' }; };
  assert.deepEqual(await sendOnce({ kind: 'welcome', ref: 'u1', to: 'a@b.in', mail }, {}, { callRpc: rpc, sendEmail: ok }), { sent: true });
  assert.deepEqual(await sendOnce({ kind: 'welcome', ref: 'u1', to: 'a@b.in', mail }, {}, { callRpc: rpc, sendEmail: ok }), { sent: false, reason: 'already' });
  assert.equal(sends, 1);
  const bad = async () => ({ ok: false, error: 'resend_500' });
  assert.equal((await sendOnce({ kind: 'welcome', ref: 'u2', to: 'a@b.in', mail }, {}, { callRpc: rpc, sendEmail: bad })).sent, false);
  assert.equal(claims.has('welcome|u2'), false, 'claim returned after a failed send');
});

await test('stop link is signed per address', () => {
  const t = unsubscribeToken('Me@Site.in');
  assert.ok(checkUnsubscribeToken('me@site.in', t));
  assert.ok(!checkUnsubscribeToken('other@site.in', t));
  assert.ok(!checkUnsubscribeToken('me@site.in', 'x'.repeat(32)));
  assert.match(unsubscribeUrl('me@site.in'), /^https:\/\/www\.soralifestyle\.in\/api\/email\/unsubscribe\?e=me%40site\.in&t=/);
  assert.equal(listUnsubscribeHeaders('me@site.in')['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
});

await test('templates: auth links, weekly stop link, honest copy, real routes', () => {
  const a = authTemplates();
  for (const k of ['confirmation', 'recovery', 'magic_link', 'email_change', 'invite']) assert.ok(a[k].html.includes('{{ .ConfirmationURL }}'), k);
  assert.ok(a.reauthentication.html.includes('{{ .Token }}'));
  const w = weeklyEmail({ name: 'Asha', unsubscribeUrl: 'https://www.soralifestyle.in/api/email/unsubscribe?e=a&t=b', date: new Date(now) });
  assert.ok(w.html.includes('Stop these emails') && w.text.includes('Stop these emails'));
  assert.match(w.issue, /^2026-W51$/);
  const order = { order_number: 'SORA-1', amount_paise: 100000, customer: { firstName: '<b>X</b>' }, items: [{ name: 'A & B', qty: 1, line_total: 1000 }] };
  for (const k of ORDER_KINDS) assert.ok(orderEmail(k, order).html.includes('SORA-1'));
  assert.ok(!orderEmail('confirmed', order).html.includes('<b>X</b>'), 'customer text is escaped');
  const all = [welcomeEmail({}).html, w.html, ...ORDER_KINDS.map((k) => orderEmail(k, order).html), ...Object.values(a).map((t) => t.html)].join('\n');
  assert.doesNotMatch(all, /hurry|only \d+ left|last chance|limited time|cure|guaranteed/i);
  const routes = new Set([...read('src/App.jsx').matchAll(/path="(\/[a-z-]*)"/g)].map((m) => m[1]));
  for (const m of all.matchAll(/https:\/\/www\.soralifestyle\.in(\/[a-z-]+)(?=["'?/])/g)) {
    if (m[1] === '/public' || m[1] === '/api') continue;
    assert.ok(routes.has(m[1]), `link to ${m[1]} has a route`);
  }
  assert.equal(isoWeek(new Date('2026-01-01T00:00:00Z')).week, 1);
});

await test('one function serves /api/email/*; weekly cron; function count unchanged', () => {
  const v = JSON.parse(read('vercel.json'));
  assert.ok(v.rewrites.some((r) => r.source === '/api/email/:action' && r.destination === '/api/newsletter/subscribe?email_action=:action'));
  assert.ok(v.crons.some((c) => c.path === '/api/newsletter/subscribe?email_action=weekly'));
  const count = (d) => readdirSync(d).reduce((n, f) => { const p = join(d, f); return n + (statSync(p).isDirectory() ? (f === '_lib' ? 0 : count(p)) : (f.endsWith('.js') ? 1 : 0)); }, 0);
  assert.equal(count(new URL('../api', import.meta.url).pathname), 12);
  assert.match(read('api/newsletter/subscribe.js'), /if \(emailAction\) return emailRoute\(String\(emailAction\), req, res\);/);
});

await test('routes refuse the wrong method and unknown actions without doing work', async () => {
  const mk = () => { const r = { code: 0, body: null, headers: {} }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; r.setHeader = (k, v) => { r.headers[k] = v; }; r.send = (b) => { r.body = b; return r; }; return r; };
  process.env.VITE_SUPABASE_URL = 'https://x.supabase.co';
  const res1 = mk(); await emailRoute('nope', { method: 'POST', headers: {} }, res1); assert.equal(res1.code, 404);
  const res2 = mk(); await emailRoute('order', { method: 'GET', headers: {}, socket: {} }, res2); assert.ok([405, 429].includes(res2.code), String(res2.code));
});

await test('migration: claims unique, consent-only recipients, triggers never block writes', () => {
  const m = read('supabase/migrations/0067_email_system.sql');
  assert.match(m, /unique \(kind, ref\)/);
  assert.match(m, /where l\.granted/);
  assert.match(m, /exception when others then/);
  assert.match(m, /grant execute on function public\.weekly_email_recipients\(\) to service_role;/);
  assert.doesNotMatch(m, /grant execute on function public\.(email_claim|unsubscribe_email|weekly_email_recipients)[^;]*to (anon|authenticated)/);
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exitCode = failed ? 1 : 0;
