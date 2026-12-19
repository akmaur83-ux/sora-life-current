import { supabase } from './supabase.js';

// ============================================================
// The visitor's choices (owner, 2026-12-19: "pehle permission liya kro jo bhi site pe aata hai ... cookies vgera ka
// pop up"). Kept in this browser: { v, analytics, marketing, at }. Essentials (cart, sign-in, wishlist) always work;
// "analytics" is our own cookieless visit count; "marketing" is a yes to emails from SORA LIFESTYLE, which is
// saved to the account (0066) the moment the person is signed in, and only then can anything be sent.
// ============================================================
const KEY = 'sora:consent';
const PENDING = 'sora:consent-email-pending';
export const CONSENT_EVENT = 'sora:consent-open';

export function readConsent() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && v.v === 1 ? v : null; } catch { return null; }
}
export function writeConsent({ analytics, marketing }) {
  const v = { v: 1, analytics: Boolean(analytics), marketing: Boolean(marketing), at: new Date().toISOString() };
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode: asked again next visit */ }
  return v;
}
/** Visit counting is off only when the visitor said no. */
export function analyticsAllowed() { return readConsent()?.analytics !== false; }
/** Open the choices again (the footer link). */
export function openConsent() { try { window.dispatchEvent(new Event(CONSENT_EVENT)); } catch { /* no window */ } }

/** Remember a yes given before the account existed (sign-up), to save once the person is signed in. */
export function markEmailPending(on) { try { if (on) localStorage.setItem(PENDING, '1'); else localStorage.removeItem(PENDING); } catch { /* ignore */ } }
export function emailPending() { try { return localStorage.getItem(PENDING) === '1'; } catch { return false; } }

/** The signed-in person's saved choices: { email, sms, push } (true / false / null), or null. */
export async function fetchMyMarketing() {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('my_marketing');
  return error ? null : data;
}
/** Save the signed-in person's choice for a channel. Returns the new choices, or null. */
export async function saveMyMarketing(channel, granted, source) {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('set_my_marketing', { p_channel: channel, p_granted: Boolean(granted), p_source: source });
  return error ? null : data;
}
