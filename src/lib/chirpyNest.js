// ============================================================
// Chirpy's Nest in the browser (owner, 2026-12-22; rules live in migration 0072): today's missions, the streak,
// Seeds, and what Chirpy is wearing. One shared copy for the page (/chirpy), the floating Chirpy and the quiet
// counter that notices missions being done while someone browses.
// Seeds only dress Chirpy. They are never money, points or a discount.
// ============================================================
import { useSyncExternalStore } from 'react';
import { supabase } from './supabase.js';

const LOOK_KEY = 'sora:chirpy-look';
const SEEN_KEY = 'sora:chirpy-seen';
export const LOOKS = ['bowtie', 'santa', 'party', 'flowers', 'shades', 'chef', 'headphones', 'wizard', 'turban', 'crown', 'golden'];
export const lookStill = (id) => `/public/img/mascot/looks/${id}.webp`;
export const lookAnim = (id, move) => `/public/img/mascot/looks/${id}-${move === 'dance' ? 'dance' : 'hover'}.webp`;

/** The day in India, as the server counts it. */
export const indiaDay = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
const dayNumber = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000);

// The store to visit takes turns too.
const STORES = [['/homeliving', 'Home & Living'], ['/fashion', 'Fashion'], ['/lifestyle', 'Lifestyle']];
export const storeOfDay = (day) => STORES[Math.floor(dayNumber(day) / 3) % STORES.length];

export function missionInfo(id, day) {
  const [path, store] = storeOfDay(day);
  return {
    feed: { title: 'Feed Chirpy', note: 'He skipped breakfast to wait for you.', seeds: 5 },
    look3: { title: 'Look at 3 products', note: 'Any store. Just looking is allowed.', seeds: 10, to: '/shop', cta: 'Go look' },
    riddle: { title: 'Answer Chirpy’s riddle', note: 'Right or wrong, you get the Seeds.', seeds: 10 },
    store: { title: `Visit ${store}`, note: 'Pop in and see what’s there.', seeds: 10, to: path, cta: 'Pop in' },
    wish: { title: 'Save something you like', note: 'Tap the heart on any product.', seeds: 10, to: '/shop', cta: 'Find one' },
  }[id] || { title: id, note: '', seeds: 0 };
}

export const RIDDLES = [
  ['I have keys but open no doors. What am I?', ['A piano', 'A jailer', 'A mango'], 0],
  ['The more you take, the more you leave behind. What are they?', ['Selfies', 'Footsteps', 'Discounts'], 1],
  ['What gets wetter the more it dries?', ['A towel', 'A sponge cake', 'A joke'], 0],
  ['What has a neck but no head?', ['A giraffe on Monday', 'A bottle', 'A shoe'], 1],
  ['What goes up but never comes down?', ['Your age', 'A lift', 'Chirpy'], 0],
  ['What can you catch but never throw?', ['A ball', 'A cold', 'A bus'], 1],
  ['I’m full of holes but I still hold water. What am I?', ['A sieve', 'An excuse', 'A sponge'], 2],
  ['What has hands but can’t clap?', ['A clock', 'A shy audience', 'A glove'], 0],
  ['What has one eye but can’t see?', ['A pirate', 'A needle', 'A potato'], 1],
  ['What has to be broken before you can use it?', ['A promise', 'An egg', 'A phone'], 1],
  ['What building has the most stories?', ['A library', 'A mall', 'A palace'], 0],
  ['What has teeth but never bites?', ['A comb', 'A puppy', 'A shark'], 0],
  ['What can fill a room but takes up no space?', ['A cousin', 'Light', 'A sofa'], 1],
  ['What runs all day but never gets tired?', ['A tap', 'A toddler', 'Chirpy'], 0],
  ['What belongs to you, but others use it more?', ['Your charger', 'Your name', 'Your fridge'], 1],
  ['What has a thumb and four fingers but isn’t alive?', ['A glove', 'A statue', 'A ghost'], 0],
  ['What invention lets you look right through a wall?', ['A drill', 'A window', 'Gossip'], 1],
  ['What starts with T, ends with T, and has T in it?', ['A ticket', 'A teapot', 'A toast'], 1],
  ['What kind of band never plays music?', ['A rubber band', 'A shy band', 'A wedding band'], 0],
  ['What gets bigger the more you take away?', ['A hole', 'A bill', 'A nap'], 0],
  ['What can travel the world while staying in a corner?', ['A spider', 'A stamp', 'A suitcase'], 1],
  ['What has words but never speaks?', ['A book', 'A mime', 'A parrot'], 0],
  ['What comes down but never goes up?', ['Rain', 'Prices', 'A kite'], 0],
  ['What has legs but doesn’t walk?', ['A table', 'A lazy cat', 'A crab'], 0],
];
export const riddleOf = (day) => { const [q, options, answer] = RIDDLES[dayNumber(day) % RIDDLES.length]; return { q, options, answer }; };

export function levelOf(earned) {
  const steps = [[0, 'New friend'], [200, 'Good friend'], [600, 'Best friend'], [1500, 'Nest family'], [4000, 'Flock legend']];
  let i = 0; while (i + 1 < steps.length && earned >= steps[i + 1][0]) i += 1;
  return { name: steps[i][1], next: steps[i + 1] ? { name: steps[i + 1][1], at: steps[i + 1][0] } : null };
}

// Growing up (2026-12-22): Seeds collected over a lifetime, so dressing him never makes him smaller. About a day to
// the first wobble on two feet, half a week to a chick, a week and a half to a fledgling, a month to grown.
export const STAGES = [
  { id: 'egg', name: 'Egg', at: 0 }, { id: 'hatchling', name: 'Hatchling', at: 1 }, { id: 'chick', name: 'Chick', at: 100 }, { id: 'young', name: 'Fledgling', at: 350 }, { id: 'grown', name: 'Grown up', at: 900 },
];
export const stageStill = (id) => `/public/img/mascot/stages/${id}.webp`;
export function stageOf(earned) {
  let i = 0; while (i + 1 < STAGES.length && earned >= STAGES[i + 1].at) i += 1;
  const next = STAGES[i + 1] || null; const from = STAGES[i].at;
  return { ...STAGES[i], index: i, next, progress: next ? Math.min(1, Math.max(0, (earned - from) / (next.at - from))) : 1 };
}

export const NEST_REASON = {
  signed_out: 'Sign in first.', not_today: 'That one isn’t on today’s list.', item: 'That piece isn’t available right now.', owned: 'It’s already in the wardrobe.',
  inactive: 'This piece is bought with SORA Points, which need an active membership.', not_owned: 'Get this piece first.',
};
export function nestReason(r) {
  if (r?.reason === 'seeds' || r?.reason === 'points') return `${(r.need - r.have).toLocaleString('en-IN')} more ${r.reason === 'seeds' ? 'Seeds' : 'SORA Points'} to go.`;
  return NEST_REASON[r?.reason] || 'Couldn’t do that. Try again.';
}

// ---------- the shared copy ----------
const readLook = () => { try { const v = localStorage.getItem(LOOK_KEY); return LOOKS.includes(v) ? v : null; } catch { return null; } };
let state = { user: null, nest: null, look: readLook(), failed: false };
const listeners = new Set();
function set(next) {
  state = { ...state, ...next };
  if (next.nest !== undefined) {
    const look = next.nest && LOOKS.includes(next.nest.look) ? next.nest.look : null;
    state.look = look;
    try { if (look) localStorage.setItem(LOOK_KEY, look); else localStorage.removeItem(LOOK_KEY); } catch { /* private mode */ }
  }
  for (const l of listeners) l();
}
export const nestState = () => state;
export const useNest = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, nestState, nestState);

async function call(fn, args) {
  const forUser = state.user;
  const { data, error } = await supabase.rpc(fn, args);
  if (forUser !== state.user) return { ok: false, reason: 'signed_out' }; // someone else signed in meanwhile
  if (error || !data) return { ok: false, reason: 'error' };
  if (data.ok) set({ nest: data, failed: false });
  return data;
}
export async function loadNest(userId) {
  if (!userId) { if (state.user) set({ user: null, nest: null, failed: false }); return null; }
  if (state.user !== userId) set({ user: userId, nest: null, failed: false });
  const r = await call('my_chirpy');
  if (!r.ok && state.user === userId) set({ failed: true });
  return r;
}
const busy = new Set();
/** Report a mission done. Null when it isn't open today, is already done, or nobody is signed in. */
export async function doMission(id) {
  const n = state.nest;
  if (!n || !n.missions.includes(id) || (n.day === indiaDay() && n.done.includes(id)) || busy.has(id)) return null;
  busy.add(id);
  try { return await call('my_chirpy_do', { p_mission: id }); } finally { busy.delete(id); }
}
export const buyLook = (id) => call('my_chirpy_buy', { p_look: id });
export const wearLook = (id) => call('my_chirpy_wear', { p_look: id });

// ---------- noticing "look at 3 products" ----------
export const productKey = (pathname) => /^\/(?:product|fashion\/p|homeliving\/p)\/([^/]+)\/?$/.test(pathname) ? pathname.replace(/\/$/, '') : null;
/** Note a product page; returns how many different ones have been opened today (this browser). */
export function noteProduct(pathname, storage = window.localStorage, day = indiaDay()) {
  const key = productKey(pathname);
  let seen = { day, list: [] };
  try { const v = JSON.parse(storage.getItem(SEEN_KEY) || 'null'); if (v?.day === day && Array.isArray(v.list)) seen = v; } catch { /* start again */ }
  if (key && !seen.list.includes(key)) { seen.list = [...seen.list, key].slice(-3); try { storage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* full */ } }
  return seen.list.length;
}

export const SAY_EVENT = 'sora:chirpy-say';
export function paidLine(r) {
  if (!r?.ok || !r.paid) return null;
  if (r.week) return `Seven days! +${r.paid} Seeds${r.points_paid ? ` and +${r.points_paid} SORA Points` : ''}. Party time!`;
  if (r.full) return `All three done! +${r.paid} Seeds. See you tomorrow!`;
  return `+${r.paid} Seeds! ${r.missions.length - r.done.length} more to go today.`;
}
