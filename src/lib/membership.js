// ============================================================
// SORA LIFESTYLE membership (owner, 2026-12-18: limited seats, applications live; payments later) and the shared 3D assets.
// Pure data + one RPC wrapper. Prices and benefits are the planned ones and are labelled so on the page.
// ============================================================
import { supabase } from './supabase.js';

export const IMG3D = '/public/img/3d/';

// 2026-12-18 (owner, final for launch): limited seats — Silver 1,000, Gold 300, Platinum 50 — chosen by the owner from
// free applications (2026-12-24, the owner: Ruby, id 'royal', above them, ₹4,999, 7,000 points, 25 seats, every Platinum benefit); SORA Points (1 Point = ₹1 off, up to 15% of any order, valid while the membership is, never cash; renamed from "coins" by the owner, 2026-12-18); the benefit
// lists below are the owner's picks, tier by tier. Commission in SORA Creator is the same for every tier: sales set it.
// 15% of an order, and 700 / 1,600 / 3,000 / 7,000 joining points (owner, 2026-12-24; before that 30% and 700 / 2,000 / 4,000 / 10,000).
// The server decides: points_quote and membership_tier_points in the database (0081) and POINTS_SHARE in api/_lib/pricing.js.
export const POINTS_CAP = 15;
// Membership runs three months (owner, 2026-12-18: "3 mhine ki hogi 12 month ki nhi"); points last as long as it does.
export const TERM_MONTHS = 3;
export const TIERS = Object.freeze({
  silver: { id: 'silver', i: 0, name: 'Silver', fee: 499, price: '₹499', seats: 1000, points: 700, h1a: 'Your daily ritual,', h1b: 'refined.', tag: 'The way in',
    intro: 'Pay ₹499, get 700 SORA Points to shop with, early access to every sale and launch, and your own Silver card.' },
  gold: { id: 'gold', i: 1, name: 'Gold', fee: 999, price: '₹999', seats: 300, points: 1600, h1a: 'Wellness,', h1b: 'elevated.', tag: 'Most loved',
    intro: 'Pay ₹999, get 1,600 SORA Points, points back on big orders and every month, Gold-only drops and a priority line to us.' },
  platinum: { id: 'platinum', i: 2, name: 'Platinum', fee: 1999, price: '₹1,999', seats: 50, points: 3000, h1a: 'The private', h1b: 'circle.', tag: 'Fifty seats only',
    intro: 'Pay ₹1,999, get 3,000 SORA Points, 10% back in points on every order, a personal concierge and first pick of everything.' },
  royal: { id: 'royal', i: 3, name: 'Ruby', fee: 4999, price: '₹4,999', seats: 25, points: 7000, h1a: 'The Ruby', h1b: 'card.', tag: 'Our highest card',
    intro: 'Pay ₹4,999, get 7,000 SORA Points and every Platinum benefit, with your name on the Ruby card.' },
});
export const TIER_ORDER = ['silver', 'gold', 'platinum', 'royal'];
export const fmt = (n) => Number(n).toLocaleString('en-IN');

// Each tier's own list: [group, [[benefit, detail], …]]. The owner's picks (2026-12-18).
const LISTS = {
  silver: [
    ['SORA Points', [['700 SORA Points', 'Pay up to 15% of any order with them'], ['100 points on your birthday', 'In your birthday month']]],
    ['First in line', [['Sales open 12 hours early', 'Best stock before everyone else'], ['New launches 12 hours early', 'Every new product, before the public'],
      ['A member-only deal every month', 'One special price, members only'], ['Silver Hour, once a week', 'A flash deal for Silver members'],
      ['Festive hampers, pre-booked', 'Book Diwali and Christmas hampers before they sell out'], ['First right to upgrade', 'Offered a Gold or Platinum seat when one opens']]],
    ['Yours alone', [['Numbered Silver card', 'Digital, in your account: “Silver #— of 1,000”'], ['Silver badge', 'On your reviews and profile'],
      ['The site in Silver', 'Signed in, SORA turns silver for you'], ['A welcome letter', 'Animated, with your name and number']]],
  ],
  gold: [
    ['SORA Points', [['1,600 SORA Points', 'Pay up to 15% of any order with them'], ['400 points on your birthday', 'In your birthday month'],
      ['50 points on your first order each month', 'Every month you shop'], ['150 points on orders over ₹3,000', 'On every big order'],
      ['Festival points', '100 at Diwali, 100 at New Year'], ['300 points when you renew', 'Renew within 30 days of expiry'],
      ['Refunds as points, at once, plus 5%', 'Or to your bank, as always'], ['Gold Legacy', '1,000 points and a badge after three years in a row']]],
    ['First in line', [['Sales open 24 hours early', 'Before Silver and everyone else'], ['New launches 24 hours early', 'Every new product'],
      ['Three member-only deals a month', 'Special prices, members only'], ['Gold-only limited drops', 'Some products only Gold can buy'],
      ['Monthly curated picks', 'Five products chosen for you by our experts'], ['Gold Hour, once a week', 'Better flash deals than Silver'],
      ['Festive hampers, pre-booked', 'Before Silver'], ['First right to Platinum', 'Offered a Platinum seat when one opens']]],
    ['Yours alone', [['Numbered golden card', 'Digital, in your account: “Gold #— of 300”'], ['Gold badge', 'On your reviews and profile'],
      ['The site in Gold', 'Signed in, SORA turns gold for you'], ['A Gold welcome letter', 'Animated, with your name and number'],
      ['SORA Gold Wrapped', 'Your year with us: saved, earned, loved']]],
    ['Looked after', [['Priority WhatsApp line', 'Answered first, sorted within 24 hours'], ['Bulk and wedding desk', 'Special prices and one contact for big orders']]],
  ],
  platinum: [
    ['SORA Points', [['3,000 SORA Points', 'Pay up to 15% of any order with them'], ['10% back in points on every order', 'On what you pay in money, for your next order'],
      ['800 points on your birthday', 'In your birthday month'], ['100 points on your first order each month', 'Every month you shop'],
      ['300 points on orders over ₹3,000', 'On every big order'], ['Festival points', '250 at Diwali, 250 at New Year'],
      ['600 points when you renew', 'Renew within 30 days of expiry'], ['Refunds as points, at once, plus 10%', 'Or to your bank, as always'],
      ['Platinum Legacy', '2,500 points and a badge after three years in a row']]],
    ['First in line', [['Sales open 48 hours early', 'Before anyone'], ['New launches 48 hours early', 'Every new product, first'],
      ['Every member-only deal', 'All of them, every month'], ['Limited drops, first', 'Before Gold'], ['Personal picks', 'Chosen for you from your quiz by our experts'],
      ['Platinum Hour, once a week', 'Our best flash deals'], ['Festive hampers, pre-booked first', 'Before Gold and Silver']]],
    ['Yours alone', [['Your own SORA store', 'Only Platinum and Ruby members can open one: your look, your prices'], ['Numbered Platinum card', 'Digital, in your account: “Platinum #— of 50”'], ['Platinum badge', 'On your reviews and profile'],
      ['The site in Platinum', 'Signed in, SORA turns navy and platinum for you'], ['A welcome letter', 'Animated, with your name and number'],
      ['A thank-you letter after every order', 'With the points that order earned you'], ['SORA Platinum Wrapped', 'Your year with us']]],
    ['Looked after', [['Personal concierge', 'One named person on WhatsApp, for everything'], ['Bulk and wedding desk, first', 'Special prices, priority handling']]],
  ],
};
// Ruby carries Platinum's whole list; these lines read differently.
const ROYAL = {
  '3,000 SORA Points': ['7,000 SORA Points', 'Pay up to 15% of any order with them'],
  'Your own SORA store': ['Your own SORA store', 'Your look, your prices'],
  'Numbered Platinum card': ['Numbered Ruby card', 'Digital, in your account: “Ruby #— of 25”'],
  'Platinum badge': ['Ruby badge', 'On your reviews and profile'],
};
export const PERKS = Object.freeze({ ...LISTS, royal: LISTS.platinum.map(([g, rows]) => [g, rows.map((r) => ROYAL[r[0]] || r)]) });

// SORA Creator perks by tier: help and recognition only. The commission rate is the same for every tier.
export const CREATOR_PERKS = Object.freeze([
  ['Your own code (like AKSHAY10)', [null, '✓', '✓', '✓']],
  ['A crest on your creator profile', [null, 'Gold', 'Platinum', 'Ruby']],
  ['A product to create content with', [null, 'Every quarter', 'Every month', 'Every month']],
  ['Creator application reviewed', ['As usual', 'Within 24 hours', 'Same day', 'Same day']],
  ['Content on new launches, first', [null, '✓', 'Before Gold', 'Before Gold']],
  ['Featured in the SORA spotlight', [null, null, '✓', '✓']],
  ['Your own creator manager', [null, null, '✓', '✓']],
]);

// The tiers side by side (the owner's comparison, 2026-12-18). null = not in that tier.
export const COMPARE = Object.freeze([
  { title: 'The basics', rows: [
    ['Fee for 3 months', ['₹499', '₹999', '₹1,999', '₹4,999']], ['Seats', ['1,000', '300', '50', '25']], ['SORA Points', ['700', '1,600', '3,000', '7,000']],
    ['Pay with points', ['Up to 15%', 'Up to 15%', 'Up to 15%', 'Up to 15%']]] },
  { title: 'Points back', rows: [
    ['Birthday', ['100', '400', '800', '800']], ['Festivals (Diwali, New Year)', [null, '100 + 100', '250 + 250', '250 + 250']], ['First order each month', [null, '50', '100', '100']],
    ['Orders over ₹3,000', [null, '150', '300', '300']], ['Every order', [null, null, '10%', '10%']], ['When you renew', [null, '300', '600', '600']],
    ['Legacy, three years in a row', [null, '1,000', '2,500', '2,500']], ['Refunds as points, instantly', [null, '+5%', '+10%', '+10%']]] },
  { title: 'First in line', rows: [
    ['Sales open early', ['12 hours', '24 hours', '48 hours', '48 hours']], ['New launches early', ['12 hours', '24 hours', '48 hours', '48 hours']],
    ['Member-only deals', ['1 a month', '3 a month', 'All', 'All']], ['Limited drops', [null, 'Gold-only', 'First', 'First']], ['Curated picks', [null, 'Monthly', 'Personal', 'Personal']],
    ['Flash hour, weekly', ['Silver Hour', 'Gold Hour', 'Platinum Hour', 'Platinum Hour']], ['Festive hampers, pre-booked', ['✓', 'Before Silver', 'First', 'First']],
    ['First right to upgrade', ['The next tiers', 'Platinum', 'Ruby', null]]] },
  { title: 'Yours alone', rows: [
    ['Numbered card', ['# of 1,000', '# of 300', '# of 50', '# of 25']], ['Badge and site theme', ['Silver', 'Gold', 'Platinum', 'Ruby']], ['Welcome letter', ['✓', '✓', '✓', '✓']],
    ['Thank-you letter after every order', [null, null, '✓', '✓']], ['Your year, Wrapped', [null, '✓', '✓', '✓']]] },
  { title: 'Looked after', rows: [
    ['WhatsApp', ['Standard', 'Priority line', 'Personal concierge', 'Personal concierge']], ['Bulk and wedding desk', [null, '✓', 'First', 'First']]] },
]);

/** How many benefits a tier carries (its own list). Pure. */
export const perkCount = (tierId) => (PERKS[tierId] || []).reduce((n, [, rows]) => n + rows.length, 0);

/** What paying with points looks like on an order of `total` rupees, given a points balance. Pure. */
export function pointsSplit(total, balance) {
  const t = Math.max(0, Math.round(Number(total) || 0));
  const points = Math.min(Math.floor((t * POINTS_CAP) / 100), Math.max(0, Math.floor(Number(balance) || 0)));
  return { points, cash: t - points };
}

/** Phone (10 digits, optional +91) or email. Returns the cleaned contact or ''. Pure; the server checks again. */
export function cleanContact(raw) {
  const c = String(raw || '').trim().toLowerCase();
  if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(c) && c.length <= 120) return c;
  const d = c.replace(/[^0-9]/g, '');
  if (!/[a-z]/.test(c) && d.length >= 10 && d.length <= 13) return d.slice(-10);
  return '';
}

/** Seats per tier, real: { silver: { seats, left }, … }, or null when it can't be read. */
export async function fetchSeats() {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.rpc('membership_seats');
    return error || !data ? null : data;
  } catch { return null; }
}

export async function joinWaitlist(tier, name, contact) {
  if (!supabase) return { ok: false, reason: 'offline' };
  const { data, error } = await supabase.rpc('join_membership_waitlist', { p_tier: tier, p_name: name, p_contact: contact });
  if (error) return { ok: false, reason: 'error' };
  return data || { ok: false, reason: 'error' };
}

/** Your own card, points and history (signed in): { member, points, history } or null. */
/** Your full points record, a page at a time (0063): { rows, more, totals, applied_at }. Read-only. */
export async function fetchPointsLedger(before = null) {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.rpc('my_points_ledger', { p_before: before, p_limit: 40 });
    return error ? null : data;
  } catch { return null; }
}

export async function fetchMyMembership() {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.rpc('my_membership');
    return error ? null : data;
  } catch { return null; }
}
