// ============================================================
// SORA LIFESTYLE membership (owner, 2026-12-18: limited seats, applications live; payments later) and the shared 3D assets.
// Pure data + one RPC wrapper. Prices and benefits are the planned ones and are labelled so on the page.
// ============================================================
import { supabase } from './supabase.js';

export const IMG3D = '/public/img/3d/';

// 2026-12-18 (owner, final for launch): limited seats — Silver 1,000, Gold 300, Platinum 50 — chosen by the owner from
// free applications; SORA Coins (1 Coin = ₹1 off, up to 30% of any order, valid 12 months, never cash); the benefit
// lists below are the owner's picks, tier by tier. Commission in SORA Creator is the same for every tier: sales set it.
export const COIN_CAP = 30;
export const TIERS = Object.freeze({
  silver: { id: 'silver', i: 0, name: 'Silver', fee: 499, price: '₹499', seats: 1000, coins: 700, h1a: 'Your daily ritual,', h1b: 'refined.', tag: 'The way in',
    intro: 'Pay ₹499, get 700 SORA Coins to shop with, early access to every sale and launch, and a numbered Silver card.' },
  gold: { id: 'gold', i: 1, name: 'Gold', fee: 999, price: '₹999', seats: 300, coins: 2000, h1a: 'Wellness,', h1b: 'elevated.', tag: 'Most loved',
    intro: 'Pay ₹999, get 2,000 SORA Coins, coins back on big orders and every month, Gold-only drops and a priority line to us.' },
  platinum: { id: 'platinum', i: 2, name: 'Platinum', fee: 1999, price: '₹1,999', seats: 50, coins: 4000, h1a: 'The private', h1b: 'circle.', tag: 'Fifty seats only',
    intro: 'Pay ₹1,999, get 4,000 SORA Coins, 10% back in coins on every order, a personal concierge and first pick of everything.' },
});
export const TIER_ORDER = ['silver', 'gold', 'platinum'];
export const fmt = (n) => Number(n).toLocaleString('en-IN');

// Each tier's own list: [group, [[benefit, detail], …]]. The owner's picks (2026-12-18).
export const PERKS = Object.freeze({
  silver: [
    ['SORA Coins', [['700 SORA Coins', 'Pay up to 30% of any order with them'], ['100 coins on your birthday', 'In your birthday month']]],
    ['First in line', [['Sales open 12 hours early', 'Best stock before everyone else'], ['New launches 12 hours early', 'Every new product, before the public'],
      ['A member-only deal every month', 'One special price, members only'], ['Silver Hour, once a week', 'A flash deal for Silver members'],
      ['Festive hampers, pre-booked', 'Book Diwali and Christmas hampers before they sell out'], ['First right to upgrade', 'Offered a Gold or Platinum seat when one opens']]],
    ['Yours alone', [['Numbered Silver card', 'Digital, in your account: “Silver #— of 1,000”'], ['Silver badge', 'On your reviews and profile'],
      ['The site in Silver', 'Signed in, SORA turns silver for you'], ['A welcome letter', 'Animated, with your name and number']]],
  ],
  gold: [
    ['SORA Coins', [['2,000 SORA Coins', 'Pay up to 30% of any order with them'], ['400 coins on your birthday', 'In your birthday month'],
      ['50 coins on your first order each month', 'Every month you shop'], ['150 coins on orders over ₹3,000', 'On every big order'],
      ['Festival coins', '100 at Diwali, 100 at New Year'], ['300 coins when you renew', 'Renew within 30 days of expiry'],
      ['Refunds as coins, at once, plus 5%', 'Or to your bank, as always'], ['Gold Legacy', '1,000 coins and a badge after three years in a row']]],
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
    ['SORA Coins', [['4,000 SORA Coins', 'Pay up to 30% of any order with them'], ['10% back in coins on every order', 'On what you pay in money, for your next order'],
      ['800 coins on your birthday', 'In your birthday month'], ['100 coins on your first order each month', 'Every month you shop'],
      ['300 coins on orders over ₹3,000', 'On every big order'], ['Festival coins', '250 at Diwali, 250 at New Year'],
      ['600 coins when you renew', 'Renew within 30 days of expiry'], ['Refunds as coins, at once, plus 10%', 'Or to your bank, as always'],
      ['Platinum Legacy', '2,500 coins and a badge after three years in a row']]],
    ['First in line', [['Sales open 48 hours early', 'Before anyone'], ['New launches 48 hours early', 'Every new product, first'],
      ['Every member-only deal', 'All of them, every month'], ['Limited drops, first', 'Before Gold'], ['Personal picks', 'Chosen for you from your quiz by our experts'],
      ['Platinum Hour, once a week', 'Our best flash deals'], ['Festive hampers, pre-booked first', 'Before Gold and Silver']]],
    ['Yours alone', [['Numbered Platinum card', 'Digital, in your account: “Platinum #— of 50”'], ['Platinum badge', 'On your reviews and profile'],
      ['The site in Platinum', 'Signed in, SORA turns navy and platinum for you'], ['A welcome letter', 'Animated, with your name and number'],
      ['A thank-you letter after every order', 'With the coins that order earned you'], ['SORA Platinum Wrapped', 'Your year with us']]],
    ['Looked after', [['Personal concierge', 'One named person on WhatsApp, for everything'], ['Bulk and wedding desk, first', 'Special prices, priority handling']]],
  ],
});

// SORA Creator perks by tier: help and recognition only. The commission rate is the same for every tier.
export const CREATOR_PERKS = Object.freeze([
  ['Your own code (like AKSHAY10)', [null, '✓', '✓']],
  ['A crest on your creator profile', [null, 'Gold', 'Platinum']],
  ['A product to create content with', [null, 'Every quarter', 'Every month']],
  ['Creator application reviewed', ['As usual', 'Within 24 hours', 'Same day']],
  ['Content on new launches, first', [null, '✓', 'Before Gold']],
  ['Featured in the SORA spotlight', [null, null, '✓']],
  ['Your own creator manager', [null, null, '✓']],
]);

// The three tiers side by side (the owner's comparison, 2026-12-18). null = not in that tier.
export const COMPARE = Object.freeze([
  { title: 'The basics', rows: [
    ['Fee for 12 months', ['₹499', '₹999', '₹1,999']], ['Seats', ['1,000', '300', '50']], ['SORA Coins', ['700', '2,000', '4,000']],
    ['Pay with coins', ['Up to 30%', 'Up to 30%', 'Up to 30%']]] },
  { title: 'Coins back', rows: [
    ['Birthday', ['100', '400', '800']], ['Festivals (Diwali, New Year)', [null, '100 + 100', '250 + 250']], ['First order each month', [null, '50', '100']],
    ['Orders over ₹3,000', [null, '150', '300']], ['Every order', [null, null, '10%']], ['When you renew', [null, '300', '600']],
    ['Legacy, three years in a row', [null, '1,000', '2,500']], ['Refunds as coins, instantly', [null, '+5%', '+10%']]] },
  { title: 'First in line', rows: [
    ['Sales open early', ['12 hours', '24 hours', '48 hours']], ['New launches early', ['12 hours', '24 hours', '48 hours']],
    ['Member-only deals', ['1 a month', '3 a month', 'All']], ['Limited drops', [null, 'Gold-only', 'First']], ['Curated picks', [null, 'Monthly', 'Personal']],
    ['Flash hour, weekly', ['Silver Hour', 'Gold Hour', 'Platinum Hour']], ['Festive hampers, pre-booked', ['✓', 'Before Silver', 'First']],
    ['First right to upgrade', ['Gold, Platinum', 'Platinum', null]]] },
  { title: 'Yours alone', rows: [
    ['Numbered card', ['# of 1,000', '# of 300', '# of 50']], ['Badge and site theme', ['Silver', 'Gold', 'Platinum']], ['Welcome letter', ['✓', '✓', '✓']],
    ['Thank-you letter after every order', [null, null, '✓']], ['Your year, Wrapped', [null, '✓', '✓']]] },
  { title: 'Looked after', rows: [
    ['WhatsApp', ['Standard', 'Priority line', 'Personal concierge']], ['Bulk and wedding desk', [null, '✓', 'First']]] },
]);

/** How many benefits a tier carries (its own list). Pure. */
export const perkCount = (tierId) => (PERKS[tierId] || []).reduce((n, [, rows]) => n + rows.length, 0);

/** What paying with coins looks like on an order of `total` rupees, given a coin balance. Pure. */
export function coinSplit(total, balance) {
  const t = Math.max(0, Math.round(Number(total) || 0));
  const coins = Math.min(Math.floor((t * COIN_CAP) / 100), Math.max(0, Math.floor(Number(balance) || 0)));
  return { coins, cash: t - coins };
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
