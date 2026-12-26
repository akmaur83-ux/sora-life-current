// ============================================================
// Chirpy's little films for the corner of every page (owner, 2026-12-22: "emotions … puri site pe"). Each is one tall
// picture of frames, filmed from the 3D Chirpy, that slides past a window: only a transform moves, so it costs a phone
// next to nothing (the animated pictures used before were redrawn all the time). A film is fetched the first time it
// is wanted. Dressed, he has the main feelings; a film he doesn't have in that outfit falls back to its nearest.
//   id: [frames, seconds, loops]
// ============================================================
import { LOOKS } from './chirpyNest.js';

export const FILMS = {
  hover: [12, 0.72, true], dance: [18, 1.2, true], bhangra: [48, 3.84, true], disco: [29, 1.92, true], twist: [24, 1.6, true], robot: [48, 3.6, true], clap: [15, 1.02, true],
  ballet: [48, 4.6, false], moonwalk: [40, 2.7, false], flip: [24, 1.6, false], kiss: [34, 2.3, false], wiggle: [34, 2.3, false], bow: [34, 2.3, false], sneeze: [33, 2.2, false], peek: [48, 3.6, false],
  happy: [42, 2.8, false], excited: [36, 2.4, false], love: [48, 3.2, false], shy: [48, 3.3, false], surprised: [39, 2.6, false], pouty: [45, 3.0, false], teary: [45, 3.0, false],
  talk: [12, 1, true], listen: [20, 1.6, true], ouch: [22, 1.3, false], sad: [22, 2.4, true], // 2026-12-26; talk is not played but followed, frame by frame, with his voice
  proud: [44, 2.9, false], laughing: [39, 2.6, false], sleepy: [45, 3.0, false], scared: [40, 2.7, false],
};
export const DRESSED = ['hover', 'happy', 'love', 'surprised', 'pouty', 'teary', 'excited', 'laughing', 'dance', 'bhangra', 'disco', 'talk', 'listen', 'ouch', 'sad'];
const NEAREST = { twist: 'disco', robot: 'disco', clap: 'happy', ballet: 'dance', moonwalk: 'dance', flip: 'excited', kiss: 'love', wiggle: 'laughing', bow: 'happy', sneeze: 'surprised', peek: 'surprised', shy: 'love', proud: 'happy', sleepy: 'hover', scared: 'surprised' };
export const DANCES = ['dance', 'bhangra', 'disco', 'twist', 'robot', 'ballet', 'moonwalk'];

/** The film to show for a feeling in an outfit: { id, src, frames, secs, loop }. */
export function film(id, look) {
  const dressed = LOOKS.includes(look); let k = FILMS[id] ? id : 'hover'; if (dressed && !DRESSED.includes(k)) k = NEAREST[k];
  const [frames, secs, loop] = FILMS[k]; return { id: k, src: `/public/img/mascot/film/${dressed ? look : 'chirpy'}-${k}.webp?v=2`, frames, secs, loop };
}

// ---------- what he feels about what someone does ----------
// Playful, never a guilt trip: taking something out is always fine by him, and he says so.
export const REACTS = {
  home: [['happy', 'kiss', 'bow', 'wiggle']],
  product: [['surprised', 'love', 'excited', 'peek', 'happy', 'shy'], ['Ooh! Achhi nazar hai aapki.', 'Haww, ye toh mujhe bhi pasand hai!', 'Zoom karke dekho, main ruka hoon.', 'Isko dekh ke mera dil “chirp” ho gaya.', 'Sharma raha hoon, itni pyaari cheez hai.', 'Details padh lo, main bhi padh raha hoon.']],
  cart_add: [['excited', 'bhangra', 'flip', 'clap', 'disco', 'kiss'], ['Yesss! Cart mein gaya!', 'Balle balle! Kya choice hai!', 'Iss khushi mein ek backflip!', 'Taaliyan! Taaliyan!', 'Party shuru! DJ, gaana bajao!', 'Mwah! Taste ho toh aisa.']],
  cart_remove: [['surprised', 'teary', 'pouty', 'shy'], ['Haww, nikal diya? Koi baat nahi, choice aapki.', 'Bye bye, dost… film jaisa scene ho gaya.', 'Hmph. Chalo, isse bhi achha dhoondte hain.', 'Theek hai theek hai, main samajhta hoon.']],
  cart_more: [['happy', 'laughing', 'clap'], ['Ek se bhale do!', 'Aur ek? Main gin raha hoon.', 'Ghar walon ke liye bhi? Sweet!']],
  cart_less: [['happy', 'proud'], ['Hisaab kitaab bhi zaroori hai.', 'Smart shopping. Respect.']],
  wish_add: [['love', 'kiss', 'shy'], ['Dil de diya? Sambhal ke rakhunga.', 'Aww. Pehli nazar ka pyaar.', 'Wishlist mein safe hai, promise.']],
  wish_remove: [['surprised', 'pouty'], ['Itni jaldi breakup?', 'Koi nahi, dil bada hai aapka.']],
  sorry: [['teary', 'scared'], ['Ye wala khatam ho gaya. Main bhi dukhi hoon.', 'Uff. Koi aur dekhte hain saath mein?']],
  choose: [['shy', 'peek'], ['Size toh bata do… sharmao mat.', 'Pehle size chuno, phir main naachunga.']],
  cart: [['excited', 'happy', 'proud'], ['Cart dekh ke dil khush ho gaya.', 'Sab theek hai? Aaram se dekho.']],
  wishlist: [['love', 'shy'], ['Ye sab aapki pasand? Mast hai.']],
  offers: [['excited', 'surprised', 'disco'], ['Offers! Mera favourite page!']],
  lost: [['scared', 'teary', 'peek'], ['Hum kahan aa gaye? Haath pakdo mera.', 'Ye page toh hai hi nahi. Chalo ghar.']],
  back: [['excited', 'love', 'happy'], ['Aa gaye wapas! Yahin tha main.', 'Welcome back! Kuch miss nahi kiya.']],
  idle: [['sleepy'], ['Zzz… nahi nahi, jaag raha hoon.', 'Paanch minute ki jhapki…']],
  mission: [['clap', 'flip', 'bhangra']],
  tap: [['laughing', 'wiggle', 'flip', 'kiss', 'sneeze', 'pouty', 'peek', 'bow', 'shy', 'bhangra', 'robot', 'moonwalk', 'ballet', 'twist']],
  random: [['bhangra', 'disco', 'twist', 'robot', 'ballet', 'moonwalk', 'dance', 'happy', 'wiggle', 'peek', 'sneeze', 'laughing', 'flip', 'kiss', 'proud', 'shy', 'clap']],
};
/** Pick a feeling and a line for something that happened; never the same feeling twice in a row. Pure but for `rnd`. */
export function react(what, last = null, rnd = Math.random) {
  const [feels, lines] = REACTS[what] || REACTS.random; const pool = feels.length > 1 ? feels.filter((f) => f !== last) : feels; const f = pool[Math.floor(rnd() * pool.length)];
  return { feel: f, line: lines ? lines[feels.length === lines.length ? feels.indexOf(f) : Math.floor(rnd() * lines.length)] : null };
}
/** What a page makes him feel. Null: nothing special. */
export function reactFor(pathname) {
  if (pathname === '/') return 'home'; if (/^\/(?:product|fashion\/p|homeliving\/p|grocery\/p)\//.test(pathname)) return 'product';
  if (/^\/cart/.test(pathname)) return 'cart'; if (/^\/wishlist/.test(pathname)) return 'wishlist'; if (/^\/offers/.test(pathname)) return 'offers'; return null;
}
/** What changed in the cart: 'cart_remove', 'cart_more', 'cart_less' or null (adding has its own toast). lines: [{ key, qty }]. */
export function cartChange(before, now) {
  if (!before) return null; const n = new Map(now.map((l) => [l.key, l.qty])); let less = false; let more = false;
  for (const l of before) { if (!n.has(l.key)) return 'cart_remove'; if (n.get(l.key) < l.qty) less = true; if (n.get(l.key) > l.qty) more = true; }
  return more ? 'cart_more' : less ? 'cart_less' : null;
}
/** What a message at the foot of the screen means to him. */
export function toastReact(t) {
  const m = String(t?.message || '');
  if (t?.kind === 'cart') { if (/^Added to cart/.test(m)) return 'cart_add'; if (/out of stock|available to buy/i.test(m)) return 'sorry'; if (/choose a/i.test(m)) return 'choose'; }
  if (t?.kind === 'wish') { if (/^Saved to/.test(m)) return 'wish_add'; if (/^Removed from/.test(m)) return 'wish_remove'; } return null;
}
