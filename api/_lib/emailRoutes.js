// ============================================================
// /api/email/<action> — welcome, weekly, order, unsubscribe, test.
//
// Served by the existing /api/newsletter/subscribe function (vercel.json rewrites /api/email/:action to it)
// so the project does not grow another serverless function.
//
// Who can trigger what, and why it is safe:
//   * order / welcome are asked for by database triggers (0067) with just an id. The route re-reads the
//     order or user with the service key and sends ONLY what is true right now and recent (paid within 3
//     days, shipped within 3 days, …). email_claim() makes each mail go out at most once. So calling them
//     by hand can at most deliver a correct mail that was going to be sent anyway — never a false one,
//     never twice.
//   * store (0082) tells a SORA store's owner about a sale. Same rules: only an id comes in, the sale is re-read, it must be
//     real (cash on delivery or paid), recent and not the owner's own, and each order mails its owner at most once.
//   * weekly is run by Vercel Cron. It only mails people whose latest choice is yes, and each address can
//     get at most one mail per ISO week (claim key = week + address), so an extra call sends nothing new.
//   * unsubscribe needs the signed token from the link. GET shows a confirm button (so link scanners in
//     mail apps cannot unsubscribe people); POST — the button, or a mail app's one-click — does it.
//   * test is admin-only, decided by the database as the caller (is_sora_admin()).
// ============================================================
import { getSupabaseConfig, callRpc } from './supabaseAdmin.js';
import { enforceRateLimit } from './rateLimit.js';
import { sendEmail, emailConfigured, unsubscribeUrl, listUnsubscribeHeaders, checkUnsubscribeToken } from './resend.js';
import { welcomeEmail, weeklyEmail, orderEmail, storeSaleEmail, isoWeek } from './emailTemplates.js';
import { SITE, esc } from './emailTheme.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/;
const FRESH_MS = 3 * 24 * 3600 * 1000;
const WEEKLY_CAP = 90; // Resend's free plan allows 100 emails a day; leave room for order + welcome mail.

const json = (res, status, body) => res.status(status).json(body);
const bodyOf = (req) => {
  try { return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}); } catch { return {}; }
};
const recent = (ts, now) => { const t = Date.parse(ts || ''); return Number.isFinite(t) && now - t >= -60000 && now - t <= FRESH_MS; };

/** Send one mail once: claim, send, record — or give the claim back if sending failed. */
export async function sendOnce({ kind, ref, to, mail, headers }, cfg, deps = {}) {
  const claim = deps.callRpc || callRpc;
  const send = deps.sendEmail || sendEmail;
  const got = await claim('email_claim', { p_kind: kind, p_ref: ref, p_email: to }, cfg);
  if (got !== true) return { sent: false, reason: 'already' };
  const r = await send({ to, subject: mail.subject, html: mail.html, text: mail.text, headers });
  if (!r.ok) {
    await claim('email_unclaim', { p_kind: kind, p_ref: ref }, cfg).catch(() => {});
    return { sent: false, reason: r.error };
  }
  await claim('email_mark_sent', { p_kind: kind, p_ref: ref, p_provider_id: r.id }, cfg).catch(() => {});
  return { sent: true };
}

/** Which order mails are due for this order right now (pure, tested). */
export function dueOrderKinds(o, now = Date.now()) {
  if (!o) return [];
  const due = [];
  const cancelled = o.status === 'cancelled' || o.fulfillment_status === 'cancelled';
  const confirmedAt = o.payment_status === 'paid' ? (o.paid_at || o.updated_at) : (o.payment_method === 'cod' ? o.created_at : null);
  if (!cancelled && confirmedAt && recent(confirmedAt, now)) due.push('confirmed');
  if (o.fulfillment_status === 'shipped' && recent(o.shipped_at || o.updated_at, now)) due.push('shipped');
  if (o.fulfillment_status === 'delivered' && recent(o.delivered_at || o.updated_at, now)) due.push('delivered');
  return due;
}

async function restGet(path, cfg) {
  const r = await fetch(`${cfg.url}/rest/v1/${path}`, {
    headers: { apikey: cfg.serviceKey, Authorization: `Bearer ${cfg.serviceKey}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`rest ${r.status}`);
  return r.json();
}

async function handleOrder(req, res, cfg) {
  const id = String(bodyOf(req).order_id || '');
  if (!UUID_RE.test(id)) return json(res, 400, { ok: false });
  const rows = await restGet(`orders?id=eq.${id}&select=id,order_number,status,payment_status,payment_method,fulfillment_status,paid_at,created_at,updated_at,shipped_at,delivered_at,tracking_number,tracking_url,amount_paise,items,customer&limit=1`, cfg);
  const order = rows?.[0];
  const to = String(order?.customer?.email || '').trim().toLowerCase();
  if (!order || !EMAIL_RE.test(to)) return json(res, 200, { ok: true, sent: [] });
  const sent = [];
  for (const kind of dueOrderKinds(order)) {
    const r = await sendOnce({ kind: `order_${kind}`, ref: order.id, to, mail: orderEmail(kind, order) }, cfg);
    if (r.sent) sent.push(kind);
  }
  return json(res, 200, { ok: true, sent });
}

/** Is this a sale its store's owner should hear about now? (pure, tested) */
export function storeSaleDue(c, o, now = Date.now()) {
  if (!c?.store_id || !o || !['pending', 'eligible'].includes(c.status) || o.status === 'cancelled' || o.fulfillment_status === 'cancelled') return false;
  return o.payment_status === 'paid' ? recent(o.paid_at || o.updated_at, now) : o.payment_method === 'cod' && recent(o.created_at, now);
}

async function handleStore(req, res, cfg) {
  const id = String(bodyOf(req).order_id || '');
  if (!UUID_RE.test(id)) return json(res, 400, { ok: false });
  const no = () => json(res, 200, { ok: true, sent: false });
  const [c] = await restGet(`creator_conversions?order_id=eq.${id}&store_id=not.is.null&select=id,store_id,creator_id,order_number,status,eligible_sales,rate_override,contact_ok&limit=1`, cfg);
  if (!c) return no();
  const [o] = await restGet(`orders?id=eq.${id}&select=status,payment_status,payment_method,fulfillment_status,paid_at,created_at,updated_at,customer&limit=1`, cfg);
  if (!storeSaleDue(c, o)) return no();
  const [[store], [owner], items, before] = await Promise.all([
    restGet(`creator_stores?id=eq.${c.store_id}&select=title&limit=1`, cfg), restGet(`creator_partners?id=eq.${c.creator_id}&select=user_id,display_name&limit=1`, cfg),
    restGet(`creator_conversion_items?conversion_id=eq.${c.id}&select=product_name_snapshot,variant_label_snapshot,quantity,line_amount&order=order_item_index`, cfg),
    restGet(`creator_conversions?store_id=eq.${c.store_id}&id=neq.${c.id}&status=in.(pending,eligible)&select=id&limit=1`, cfg),
  ]);
  if (!UUID_RE.test(String(owner?.user_id || ''))) return no();
  const r = await fetch(`${cfg.url}/auth/v1/admin/users/${owner.user_id}`, { headers: { apikey: cfg.serviceKey, Authorization: `Bearer ${cfg.serviceKey}` }, signal: AbortSignal.timeout(10000) });
  const to = String((r.ok ? await r.json().catch(() => null) : null)?.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(to)) return no();
  const mail = storeSaleEmail({
    owner: owner.display_name, store: store?.title || 'your store', orderNumber: c.order_number, first: !before.length,
    items: items.map((i) => ({ name: i.product_name_snapshot, variant: i.variant_label_snapshot, qty: i.quantity, line_total: i.line_amount })),
    earn: Math.round((Number(c.eligible_sales) || 0) * (Number(c.rate_override) || 0)) / 100,
    buyer: c.contact_ok === true ? String(o.customer?.firstName || '').trim().slice(0, 30) : '',
  });
  const out = await sendOnce({ kind: 'store_sale', ref: id, to, mail }, cfg);
  return json(res, 200, { ok: true, sent: out.sent });
}

async function handleWelcome(req, res, cfg) {
  const id = String(bodyOf(req).user_id || '');
  if (!UUID_RE.test(id)) return json(res, 400, { ok: false });
  const r = await fetch(`${cfg.url}/auth/v1/admin/users/${id}`, {
    headers: { apikey: cfg.serviceKey, Authorization: `Bearer ${cfg.serviceKey}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) return json(res, 200, { ok: true, sent: false });
  const u = await r.json().catch(() => null);
  const to = String(u?.email || '').trim().toLowerCase();
  const now = Date.now();
  if (!u?.email_confirmed_at || !EMAIL_RE.test(to) || !recent(u.created_at, now)) return json(res, 200, { ok: true, sent: false });
  const name = u.user_metadata?.sora_name || u.user_metadata?.full_name || u.user_metadata?.name || '';
  const out = await sendOnce({ kind: 'welcome', ref: u.id, to, mail: welcomeEmail({ name }) }, cfg);
  return json(res, 200, { ok: true, sent: out.sent });
}

async function handleWeekly(req, res, cfg) {
  // Run by Vercel Cron (user agent "vercel-cron/1.0"). Not a secret — the once-a-week-per-address claim is
  // what makes extra calls harmless — but it keeps casual visits from starting the run early.
  if (!/vercel-cron/i.test(String(req.headers?.['user-agent'] || ''))) return json(res, 403, { ok: false });
  const { year, week } = isoWeek(new Date());
  const issue = `${year}-W${String(week).padStart(2, '0')}`;
  const list = (await callRpc('weekly_email_recipients', {}, cfg)) || [];
  let sent = 0; let skipped = 0;
  for (const row of list) {
    if (sent >= WEEKLY_CAP) break;
    const to = String(row?.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(to)) continue;
    const mail = weeklyEmail({ name: row?.name || '', unsubscribeUrl: unsubscribeUrl(to) });
    const r = await sendOnce({ kind: 'weekly', ref: `${issue}:${to}`, to, mail, headers: listUnsubscribeHeaders(to) }, cfg);
    if (r.sent) sent += 1; else skipped += 1;
  }
  return json(res, 200, { ok: true, issue, sent, skipped, total: list.length });
}

function page(title, inner) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} · SORA LIFESTYLE</title></head>
<body style="margin:0;background:#F4EFE4;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#22302A">
<div style="max-width:460px;margin:60px auto;padding:32px 28px;background:#FFFDF8;border:1px solid #E7DFCF;border-radius:22px;text-align:center">
<img src="${SITE}/public/img/email/chirpy-wave.png" width="110" alt="" style="display:block;margin:0 auto 10px">
${inner}
<p style="margin-top:22px;font-size:13px"><a href="${SITE}" style="color:#1E3A2F">Back to soralifestyle.in</a></p></div></body></html>`;
}

async function handleUnsubscribe(req, res, cfg) {
  const q = req.query || {};
  const email = String(q.e || '').trim().toLowerCase();
  const token = String(q.t || '');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (!EMAIL_RE.test(email) || !checkUnsubscribeToken(email, token)) {
    return res.status(400).send(page('Link not valid', '<h1 style="font-family:Georgia,serif;font-weight:normal">This link is not valid</h1><p>You can always change your email choice from your account settings on the site.</p>'));
  }
  if (req.method === 'POST') {
    await callRpc('unsubscribe_email', { p_email: email }, cfg);
    return res.status(200).send(page('Unsubscribed', `<h1 style="font-family:Georgia,serif;font-weight:normal">Done — no more weekly emails</h1><p><strong>${esc(email)}</strong> will not get our weekly email any more. Order and account emails still arrive when you need them.</p><p style="font-style:italic;color:#6B746F">“Theek hai, Chirpy samajh gaya. Miss karenge! 🥲”</p>`));
  }
  return res.status(200).send(page('Stop weekly emails', `<h1 style="font-family:Georgia,serif;font-weight:normal">Stop the weekly email?</h1><p>We will stop sending our weekly email to <strong>${esc(email)}</strong>.</p>
<form method="post" action="/api/email/unsubscribe?e=${encodeURIComponent(email)}&t=${encodeURIComponent(token)}"><button type="submit" style="margin-top:10px;padding:13px 28px;border-radius:999px;border:1px solid #C99A3B;background:#1E3A2F;color:#FFFDF8;font-size:15px;font-weight:700;cursor:pointer">Yes, stop these emails</button></form>`));
}

async function callerIsAdmin(authorization, cfg) {
  const apikey = cfg.anonKey || cfg.serviceKey;
  const r = await fetch(`${cfg.url}/rest/v1/rpc/is_sora_admin`, {
    method: 'POST',
    headers: { apikey, Authorization: authorization, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: '{}', signal: AbortSignal.timeout(10000),
  });
  return r.ok && (await r.json().catch(() => false)) === true;
}

async function handleTest(req, res, cfg) {
  const authorization = String(req.headers?.authorization || '');
  if (!/^Bearer [A-Za-z0-9._-]{20,}$/.test(authorization)) return json(res, 401, { ok: false, error: 'Admin sign-in required.' });
  const u = await fetch(`${cfg.url}/auth/v1/user`, { headers: { apikey: cfg.anonKey || cfg.serviceKey, Authorization: authorization }, signal: AbortSignal.timeout(10000) })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!u?.email || !(await callerIsAdmin(authorization, cfg))) return json(res, 403, { ok: false, error: 'Admin sign-in required.' });
  const to = String(u.email).toLowerCase();
  const sample = {
    id: 'test', order_number: 'SORA-TEST-0001', payment_method: 'razorpay', amount_paise: 149900,
    customer: { firstName: 'Test', city: 'Your city' }, items: [{ name: 'Sample product', qty: 1, line_total: 1499 }],
  };
  const mails = [
    welcomeEmail({ name: u.user_metadata?.sora_name || u.user_metadata?.full_name || '' }),
    weeklyEmail({ name: u.user_metadata?.sora_name || u.user_metadata?.full_name || '', unsubscribeUrl: unsubscribeUrl(to) }),
    orderEmail('confirmed', sample), orderEmail('shipped', sample), orderEmail('delivered', sample),
  ];
  let sent = 0;
  for (const m of mails) {
    const r = await sendEmail({ to, subject: `[Test] ${m.subject}`, html: m.html, text: m.text });
    if (r.ok) sent += 1;
  }
  return json(res, 200, { ok: sent > 0, sent, to });
}

export const EMAIL_ACTIONS = ['order', 'store', 'welcome', 'weekly', 'unsubscribe', 'test'];

export async function emailRoute(action, req, res) {
  const cfg = getSupabaseConfig();
  if (!EMAIL_ACTIONS.includes(action)) return json(res, 404, { ok: false });
  if (!(await enforceRateLimit(req, res, { name: `email-${action}`, limit: ['order', 'store', 'welcome'].includes(action) ? 240 : 20, windowSeconds: 60 }, cfg))) return;
  if (!cfg.configured) return json(res, 503, { ok: false });
  const methodOk = action === 'weekly' ? req.method === 'GET' : action === 'unsubscribe' ? ['GET', 'POST'].includes(req.method) : req.method === 'POST';
  if (!methodOk) return json(res, 405, { ok: false });
  if (action !== 'unsubscribe' && !emailConfigured()) return json(res, 503, { ok: false, error: 'Email sending is not set up yet.' });
  try {
    if (action === 'order') return await handleOrder(req, res, cfg);
    if (action === 'store') return await handleStore(req, res, cfg);
    if (action === 'welcome') return await handleWelcome(req, res, cfg);
    if (action === 'weekly') return await handleWeekly(req, res, cfg);
    if (action === 'unsubscribe') return await handleUnsubscribe(req, res, cfg);
    return await handleTest(req, res, cfg);
  } catch (e) {
    console.error(`[email:${action}] failed:`, e?.message);
    return json(res, 500, { ok: false });
  }
}
