// A member's own card link and how it is doing (0087), and the count of a friend's visit.
import { supabase } from './supabase.js';
import { isDemo } from './notifications.js';

export const SHARE_NEED = 5; export const SHARE_POINTS = 10; export const SHARE_MONTH = 50;
export const cardUrl = (code) => `https://www.soralifestyle.in/card/${code}`;
export const cardUrlShown = (code) => `soralifestyle.in/card/${code}`;
/** Sharing, its film and its points: on since 2026-12-26 (owner: "share system start"). `false` here turns all of it off. */
export const shareOn = () => true;
const MINE = 'sora-card-mine'; // this phone belongs to the member: its own visits are never sent
export const CODE = /^[a-z2-9]{8}$/;

/** { ok, code, need, points, month_cap, opens, toward, month } or null. `make` gives them a link if they have none yet. */
export async function myCardShare(make = false) {
  if (isDemo()) return { ok: true, code: 'k7m2x9pa', need: 5, points: 10, month_cap: 50, opens: 3, toward: 3, month: 0 };
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.rpc('my_card_share', { p_make: make }); if (error) return null;
    if (data?.code) { try { localStorage.setItem(MINE, data.code); } catch { /* private mode */ } }
    return data;
  } catch { return null; }
}
export async function cardSharePage(code) {
  if (isDemo()) return { ok: true, tier: 'gold', card_name: 'Aanya Sharma' };
  if (!supabase || !CODE.test(code)) return { ok: false };
  try { const { data, error } = await supabase.rpc('card_share_page', { p_code: code }); return error ? null : data; } catch { return null; }
}
/** Tell the server a friend is looking. It decides whether that counts; nothing is shown here. */
export async function noteCardOpen(code) {
  if (isDemo() || !CODE.test(code)) return;
  let id = ''; try { if (localStorage.getItem(MINE) === code) return; id = localStorage.getItem('sora-visitor-card') || ''; if (!/^[a-f0-9-]{36}$/.test(id)) { id = crypto.randomUUID(); localStorage.setItem('sora-visitor-card', id); } } catch { return; }
  let token = null; try { token = (await supabase?.auth.getSession())?.data?.session?.access_token || null; } catch { /* signed out */ }
  try { await fetch('/api/creator/track', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ card: code, visitorId: id }), keepalive: true }); } catch { /* never the visitor's problem */ }
}
