// ============================================================
// Sending through Resend (https://resend.com/docs/api-reference/emails/send-email).
// The key lives only in the server environment (RESEND_API_KEY, added by Resend's Vercel integration);
// it is never logged and never reaches the browser.
// ============================================================
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { SITE } from './emailTheme.js';

export const FROM = process.env.EMAIL_FROM || 'SORA LIFESTYLE <noreply@soralifestyle.in>';

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY);
}

/** Send one email. Returns { ok, id } or { ok:false, error } — never throws. */
export async function sendEmail({ to, subject, html, text, headers }, { fetchImpl = fetch } = {}) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: 'not_configured' };
  try {
    const r = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [to], subject, html, text, headers }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, error: `resend_${r.status}`, detail: typeof data?.name === 'string' ? data.name : '' };
    return { ok: true, id: typeof data?.id === 'string' ? data.id : 'sent' };
  } catch (e) {
    return { ok: false, error: e?.name === 'TimeoutError' ? 'timeout' : 'network' };
  }
}

// ---------- the stop link ----------
// A signed link per address, so nobody can unsubscribe someone else by guessing. The signing key is
// derived from the server's own Supabase service key (already a server-only secret), so no new secret
// is needed; it never leaves the server.
function unsubKey() {
  const base = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return createHash('sha256').update(`sora-unsubscribe|${base}`).digest();
}

export function unsubscribeToken(email, key = unsubKey()) {
  return createHmac('sha256', key).update(String(email).trim().toLowerCase()).digest('base64url').slice(0, 32);
}

export function checkUnsubscribeToken(email, token, key = unsubKey()) {
  const want = Buffer.from(unsubscribeToken(email, key));
  const got = Buffer.from(String(token || ''));
  return want.length === got.length && timingSafeEqual(want, got);
}

export function unsubscribeUrl(email, key) {
  const e = String(email).trim().toLowerCase();
  return `${SITE}/api/email/unsubscribe?e=${encodeURIComponent(e)}&t=${unsubscribeToken(e, key)}`;
}

/** Headers mail apps use to show their own "Unsubscribe" button (RFC 8058 one-click). */
export function listUnsubscribeHeaders(email, key) {
  return {
    'List-Unsubscribe': `<${unsubscribeUrl(email, key)}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}
