// ============================================================
// SORA LIFESTYLE membership (owner, 2026-12-18: live with a waitlist; payments later) and the shared 3D assets.
// Pure data + one RPC wrapper. Prices and benefits are the planned ones and are labelled so on the page.
// ============================================================
import { supabase } from './supabase.js';

export const IMG3D = '/public/img/3d/';

export const TIERS = Object.freeze({
  silver: { id: 'silver', i: 0, name: 'Silver', price: '₹500', credits: '550', bonus: '10%', discount: '5%', h1a: 'Your daily ritual,', h1b: 'refined.', tag: 'Begin your ritual',
    intro: 'Your fee comes back as shopping credits with a bonus, plus member prices and a welcome kit. The easiest way into SORA.' },
  gold: { id: 'gold', i: 1, name: 'Gold', price: '₹1,000', credits: '1,150', bonus: '15%', discount: '10%', h1a: 'Wellness,', h1b: 'elevated.', tag: 'Most loved',
    intro: 'More credits, bigger savings, gifts all year and a session with our experts. Our most loved membership.' },
  platinum: { id: 'platinum', i: 2, name: 'Platinum', price: '₹1,500', credits: '1,800', bonus: '20%', discount: '15%', h1a: 'The private', h1b: 'circle.', tag: 'The full experience',
    intro: 'A personal concierge, surprise boxes, a family add-on and first pick of everything we launch.' },
});
export const TIER_ORDER = ['silver', 'gold', 'platinum'];

// [label, [silver, gold, platinum]]; null = not in that tier.
export const BENEFITS = Object.freeze([
  { title: 'Savings', rows: [
    ['Fee back as shopping credits', ['550', '1,150', '1,800']],
    ['Member price on every order', ['5% off', '10% off', '15% off']],
    ['Free shipping', ['Above ₹799', 'All orders', 'Express, all']],
    ['Extra off in festive sales', ['+5%', '+10%', '+15%']],
    ['Price-drop protection', [null, '7 days', '30 days']],
    ['Double-credit days', [null, 'Twice a year', 'Every month']]] },
  { title: 'Gifts & surprises', rows: [
    ['Welcome gift', ['Sample kit', 'Gift box', 'Luxury hamper']],
    ['Free samples in each order', ['1', '2', '3']],
    ['Birthday treat', ['100 credits', '200 credits', 'Birthday hamper']],
    ['Free gift wrapping', [null, 'Included', 'Included']],
    ['Quarterly surprise box', [null, null, '4 a year']]] },
  { title: 'Care & expertise', rows: [
    ['Easy returns window', ['7 days', '15 days', '30 days']],
    ['Expert consult (nutrition / skin)', [null, '1 session', '4 a year']],
    ['Personalised wellness plan', [null, 'Starter', 'Full plan']],
    ['WhatsApp support', ['Standard', 'Priority', 'Personal concierge']]] },
  { title: 'Exclusive access', rows: [
    ['Early access to launches', [null, '24h early', '48h early']],
    ['Members-only limited editions', [null, 'Included', 'First pick']],
    ['Add a family member', [null, null, '1 free']],
    ['SORA events & masterclasses', [null, 'Online', 'Online + live']]] },
  { title: 'Share & earn', rows: [
    ['Your friend’s first-order discount', ['5%', '10%', '15%']],
    ['SORA Creator: commission on your sales', ['12–40%', '12–40%', '12–40%']]] },
]);

/** The benefits of one tier: rows with on/off, the value, and which tier unlocks a locked row. Pure. */
export function tierBenefits(tierId) {
  const t = TIERS[tierId] || TIERS.gold;
  let on = 0; let total = 0;
  const groups = BENEFITS.map((g) => ({ title: g.title, rows: g.rows.map(([label, vals]) => {
    const v = vals[t.i]; total += 1; if (v !== null) on += 1;
    return { label, on: v !== null, value: v !== null ? v : (vals[1] !== null ? 'Gold' : 'Platinum') };
  }) }));
  return { groups, on, total };
}

/** Phone (10 digits, optional +91) or email. Returns the cleaned contact or ''. Pure; the server checks again. */
export function cleanContact(raw) {
  const c = String(raw || '').trim().toLowerCase();
  if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(c) && c.length <= 120) return c;
  const d = c.replace(/[^0-9]/g, '');
  if (!/[a-z]/.test(c) && d.length >= 10 && d.length <= 13) return d.slice(-10);
  return '';
}

export async function joinWaitlist(tier, name, contact) {
  if (!supabase) return { ok: false, reason: 'offline' };
  const { data, error } = await supabase.rpc('join_membership_waitlist', { p_tier: tier, p_name: name, p_contact: contact });
  if (error) return { ok: false, reason: 'error' };
  return data || { ok: false, reason: 'error' };
}
