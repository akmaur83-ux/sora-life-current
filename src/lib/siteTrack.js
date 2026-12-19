import { supabase } from './supabase.js';
import { analyticsAllowed } from './consent.js';

// ============================================================
// Our own visitor counts (owner, 2026-12-07, "1 kro"; 0052_site_analytics.sql). No cookies, nothing personal:
// the browser keeps a random id it replaces every day and a random id per tab, and the server stores only salted
// hashes of them. Not sent from the admin, from a browser that has opened the admin (the owner and staff), or
// from automated browsers; bots are also dropped on the server by their User-Agent.
// ============================================================
const VID = 'sora:vid';
const SID = 'sora:sid';
const SRC = 'sora:src';
export const STAFF = 'sora:staff';

const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 20);
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

function ids() {
  let vid; let sid;
  try {
    const v = JSON.parse(localStorage.getItem(VID) || 'null');
    vid = v && v.day === today() && /^[a-z0-9]{8,40}$/.test(v.id) ? v.id : null;
    if (!vid) { vid = rand(); localStorage.setItem(VID, JSON.stringify({ day: today(), id: vid })); }
    sid = sessionStorage.getItem(SID);
    if (!/^[a-z0-9]{8,40}$/.test(sid || '')) { sid = rand(); sessionStorage.setItem(SID, sid); }
  } catch { return null; }
  return { vid, sid };
}

/** Where this visit came from: ?utm_source=, else the referring site's host, else 'direct'. Kept for the tab. Pure-ish. */
export function sourceOf(search, referrer, ownHost) {
  try {
    const utm = new URLSearchParams(search).get('utm_source');
    if (utm) return utm.slice(0, 60);
    if (referrer) {
      const h = new URL(referrer).hostname.replace(/^www\./, '');
      if (h && h !== String(ownHost || '').replace(/^www\./, '')) return h;
    }
  } catch { /* bad URL */ }
  return 'direct';
}

export function isStaffBrowser() {
  try { return localStorage.getItem(STAFF) === '1' || navigator.webdriver === true; } catch { return true; }
}
export function markStaffBrowser() { try { localStorage.setItem(STAFF, '1'); } catch { /* private mode */ } }

/** The kinds a path counts as: every page a 'view'; product pages also 'product', /checkout also 'checkout'. Pure. */
export function kindsFor(path) {
  if (/^\/admin(\/|$)|^\/passport|^\/creator/.test(path)) return [];
  const out = ['view'];
  if (/^\/(product|fashion\/p|homeliving\/p|grocery\/p)\//.test(path)) out.push('product');
  if (/^\/checkout\/?$/.test(path)) out.push('checkout');
  return out;
}

let last = { key: '', at: 0 };
export function trackSite(kind, path = (typeof location !== 'undefined' ? location.pathname : '/')) {
  if (!supabase || typeof window === 'undefined' || isStaffBrowser() || !analyticsAllowed()) return;
  const key = `${kind}:${path}`;
  const now = Date.now();
  if (key === last.key && now - last.at < 1500) return;
  last = { key, at: now };
  const id = ids(); if (!id) return;
  let src;
  try {
    src = sessionStorage.getItem(SRC);
    if (!src) { src = sourceOf(location.search, document.referrer, location.hostname); sessionStorage.setItem(SRC, src); }
  } catch { src = 'direct'; }
  supabase.rpc('track_site_event', { p_kind: kind, p_path: path, p_vid: id.vid, p_sid: id.sid, p_source: src }).then(() => {}, () => {});
}
