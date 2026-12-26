// ============================================================
// SORA notifications (owner, 2026-12-21: "notification ka system bnao taki sab ko har chij ki notification milti
// rhe"). The signed-in person's own notices from 0068: membership, points, orders and the owner's announcements.
//
// One small shared store so every bell on the page (each storefront has its own header) shows the same count
// and asks the server once. The count is polled only while the tab is visible (every 90 s, and when the tab
// comes back), so a page left open in the background costs nothing. Every call is failure-tolerant: a network
// error leaves the bell as it was and never throws into the page.
// ============================================================
import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';

// ------------------------------------------------------------
// Demo mode, for checking the look on a preview link without an account: add ?sora-demo=1 to any page of a
// Vercel preview or localhost. Never on the live domain. Nothing is read or written: sample notices only.
// ------------------------------------------------------------
const LIVE_HOST = /(^|\.)soralifestyle\.in$|(^|\.)soralife\.shop$/;
export function isDemo() {
  if (typeof window === 'undefined' || LIVE_HOST.test(window.location.hostname)) return false;
  try {
    if (/[?&]sora-demo=1(&|$)/.test(window.location.search)) sessionStorage.setItem('sora-demo', '1');
    return sessionStorage.getItem('sora-demo') === '1';
  } catch { return false; }
}
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
const DEMO_ROWS = () => [
  { id: 6, kind: 'member_approved', title: 'Welcome to SORA Platinum, Aanya', body: 'You are Platinum member No. 07. Your card and 3,000 SORA Points are in your wallet.', link: '/wallet', created_at: ago(2), read_at: null },
  { id: 5, kind: 'order_shipped', title: 'Order SL-24817 is on its way', body: 'Shipped with Delhivery, tracking number 1234567890.', link: '/account/orders', created_at: ago(95), read_at: null },
  { id: 4, kind: 'points_added', title: '150 SORA Points added', body: 'Diwali gift from SORA', link: '/wallet', created_at: ago(60 * 26), read_at: null },
  { id: 3, kind: 'announcement', title: 'The Platinum Hour is live', body: 'Our best flash prices, for one hour, members only.', link: '/offers', created_at: ago(60 * 50), read_at: ago(60 * 49) },
  { id: 2, kind: 'order_delivered', title: 'Order SL-24790 is delivered', body: 'We hope you love it. A review helps other shoppers choose.', link: '/account/orders', created_at: ago(60 * 24 * 6), read_at: ago(60 * 24 * 5) },
];
const DEMO_WELCOME = { id: -1, reason: 'approved', tier: 'platinum', seats: 50, card_name: 'Aanya Sharma', expires_at: '2027-03-21T00:00:00Z', tier_points: 3000, points: 3000 };
const DEMO_WELCOME_ROYAL = { ...DEMO_WELCOME, tier: 'royal', seats: 25, tier_points: 7000, points: 7000 }; // ?sora-demo=1&film=royal

const POLL_MS = 90 * 1000;
let state = { unread: 0, uid: null };
const subs = new Set();
let timer = null;
let inFlight = null;

function set(patch) {
  state = { ...state, ...patch };
  subs.forEach((fn) => fn(state));
}

/** Ask the server how many notices are unread. Shared by every bell; one request at a time. */
export function refreshUnread() {
  if (state.uid === 'demo') { set({ unread: DEMO_ROWS().filter((r) => !r.read_at).length }); return Promise.resolve(state.unread); }
  if (!state.uid || !supabase) return Promise.resolve(state.unread);
  if (inFlight) return inFlight;
  inFlight = supabase.rpc('my_notifications_unread')
    .then(({ data, error }) => { if (!error && Number.isFinite(data)) set({ unread: data }); return state.unread; }, () => state.unread)
    .finally(() => { inFlight = null; });
  return inFlight;
}

function onVisible() { if (document.visibilityState === 'visible') refreshUnread(); }

function start(uid) {
  if (state.uid === uid) return;
  stop();
  set({ uid, unread: 0 });
  if (!uid || typeof window === 'undefined') return;
  // After first paint and the catalogue: a notice count is never worth slowing the page down for.
  const kick = () => refreshUnread();
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(kick, { timeout: 4000 }); else setTimeout(kick, 1500);
  timer = setInterval(() => { if (document.visibilityState === 'visible') refreshUnread(); }, POLL_MS);
  document.addEventListener('visibilitychange', onVisible);
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
  if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
  set({ uid: null, unread: 0 });
}

/** The unread count for the signed-in person (0 when signed out). Starts polling while any bell is mounted. */
export function useUnreadNotifications(uid) {
  const [s, setS] = useState(state);
  useEffect(() => {
    subs.add(setS);
    start(uid || null);
    setS(state);
    return () => { subs.delete(setS); if (!subs.size) stop(); };
  }, [uid]);
  return s.uid ? s.unread : 0;
}

/** A page of notices, newest first: { rows, more, unread } or null on failure. */
export async function fetchNotifications(before = null) {
  if (state.uid === 'demo') { await new Promise((r) => setTimeout(r, 400)); return before ? { rows: [], more: false, unread: state.unread } : { rows: DEMO_ROWS(), more: false, unread: state.unread }; }
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.rpc('my_notifications', { p_before: before, p_limit: 20 });
    if (error || !data) return null;
    set({ unread: Number(data.unread) || 0 });
    return data;
  } catch { return null; }
}

/** Mark notices read (null = all of them). Updates every bell at once. */
export async function markNotificationsRead(ids = null) {
  if (state.uid === 'demo') { set({ unread: ids === null ? 0 : Math.max(0, state.unread - ids.length) }); return; }
  if (!supabase) return;
  if (ids === null) set({ unread: 0 });
  try {
    const { data, error } = await supabase.rpc('notifications_mark_read', { p_ids: ids });
    if (!error && Number.isFinite(data)) set({ unread: data });
  } catch { /* the count corrects itself on the next refresh */ }
}

/** Which picture a notice gets, by its kind. Pure. */
export function noticeGroup(kind) {
  const k = String(kind || '');
  if (k.startsWith('order_')) return 'order';
  if (k.startsWith('points_')) return 'points';
  if (k.startsWith('member_') || k.startsWith('application_')) return 'member';
  if (k.startsWith('store_')) return 'points';
  return 'news';
}

/** "Just now", "5 min ago", "3 h ago", "Yesterday", "12 Dec". Pure. */
export function noticeTime(iso, now = Date.now()) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 172800) return 'Yesterday';
  return new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** Only our own pages: a notice link must start with one "/". Pure. */
export const safeNoticeLink = (link) => (typeof link === 'string' && /^\/(?![/\\])/.test(link) ? link : null);

// ------------------------------------------------------------
// The welcome film (owner, 2026-12-21: Platinum first; Ruby 2026-12-24; Silver and Gold 2026-12-26).
// ------------------------------------------------------------

/** Tiers that have a film in this build. The server queues films only for these tiers too (0068, 0080, 0086). */
export const WELCOME_TIERS = Object.freeze(['silver', 'gold', 'platinum', 'royal']);

/** Demo mode's tier (?film=silver|gold|platinum|royal), kept for the visit; null outside demo mode. Never on the live domain. */
export function demoTier() {
  if (!isDemo()) return null;
  try {
    const m = window.location.search.match(/[?&]film=(royal|platinum|gold|silver)(&|$)/);
    if (m) sessionStorage.setItem('sora-demo-tier', m[1]);
    const t = sessionStorage.getItem('sora-demo-tier'); return WELCOME_TIERS.includes(t) ? t : 'platinum';
  } catch { return 'platinum'; }
}
const DEMO_WELCOMES = { royal: DEMO_WELCOME_ROYAL, gold: { ...DEMO_WELCOME, tier: 'gold', seats: 300, tier_points: 1600, points: 1600 }, silver: { ...DEMO_WELCOME, tier: 'silver', seats: 1000, tier_points: 700, points: 700 } };
export const demoWelcome = () => DEMO_WELCOMES[demoTier()] || DEMO_WELCOME;

/** The film waiting for the signed-in member, or null. */
export async function fetchMyWelcome() {
  if (isDemo()) return demoWelcome();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.rpc('my_membership_welcome');
    return error || !data || !WELCOME_TIERS.includes(data.tier) ? null : data;
  } catch { return null; }
}

/** Never play this film again. */
export async function markWelcomeSeen(id) {
  if (!supabase || !id || id < 0) return;
  try { await supabase.rpc('membership_welcome_seen', { p_id: id }); } catch { /* replays once at most */ }
}

// ------------------------------------------------------------
// Messages from the admin to one customer (0089, owner 2026-12-26), as a pop-up and in the bell.
// ------------------------------------------------------------

/** Pages a message can open: the path, its name for the admin, and the words on the customer's button. */
export const NOTICE_PAGES = Object.freeze([
  ['/account/profile', 'Their profile (name, mobile)', 'Open my profile'],
  ['/account/addresses', 'Their addresses', 'Open my addresses'],
  ['/account/orders', 'Their orders', 'See my orders'],
  ['/wallet', 'Their wallet', 'Open my wallet'],
  ['/membership', 'Membership', 'See the memberships'],
  ['/offers', 'Offers', 'See the offers'],
  ['/shop', 'The shop', 'Go to the shop'],
  ['/chirpy', 'Chirpy’s Nest', 'Visit Chirpy'],
]);
/** The words on a message's button. Pure. */
export const noticeButton = (link) => (NOTICE_PAGES.find(([p]) => p === String(link || '').split(/[?#]/)[0]) || [])[2] || 'Take a look';

/** The pop-up waiting for the signed-in person, or null. */
export async function fetchPopup() {
  if (!supabase || isDemo()) return null;
  try { const { data, error } = await supabase.rpc('my_popup'); return error || !data?.title ? null : data; } catch { return null; }
}
/** Never pop it up again; `read` also clears it from the bell's count. */
export async function popupSeen(id, read) {
  try { await supabase.rpc('popup_seen', { p_id: id, p_read: Boolean(read) }); } catch { /* it shows once more at most */ }
  refreshUnread();
}
