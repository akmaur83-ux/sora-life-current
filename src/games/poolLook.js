// The player's own cue and cloth, and how much of the aiming line they want. Kept on this device; the better ones open with stars from the trick shots.
const KEY = 'sora:pool-look';
export const CUES = [
  { id: 'ash', name: 'Classic ash', need: 0, wood: ['#F6D9A4', '#DDB274', '#9C6D38'], ring: ['#FFF0BE', '#DDA944', '#8C6118'], grip: ['#2C8A67', '#0C4A36', '#042418'], butt: ['#7E3B24', '#451A0E', '#200A05'] },
  { id: 'rose', name: 'Rosewood', need: 0, wood: ['#D98A5E', '#A9522F', '#5E2412'], ring: ['#FFFFFF', '#D8D8DE', '#83838E'], grip: ['#4B4B55', '#1D1D24', '#08080B'], butt: ['#B0572F', '#702A14', '#351006'] },
  { id: 'sea', name: 'Sea blue', need: 12, wood: ['#FFF3D8', '#EBD3A2', '#A88A55'], ring: ['#FFFFFF', '#CFE4F2', '#6F94AD'], grip: ['#3E9BD6', '#17578F', '#08294A'], butt: ['#2B6FB0', '#123C6E', '#061C38'] },
  { id: 'ruby', name: 'Ruby', need: 28, wood: ['#F4C9A6', '#D6936A', '#8A4E2E'], ring: ['#FFF0BE', '#DDA944', '#8C6118'], grip: ['#E0526B', '#9A1330', '#460514'], butt: ['#C22B48', '#7A0D25', '#36040F'] },
  { id: 'night', name: 'Midnight', need: 48, wood: ['#6B6F86', '#2E3044', '#11121C'], ring: ['#FFF0BE', '#E3B24E', '#8C6118'], grip: ['#35364A', '#14151F', '#050508'], butt: ['#565A78', '#232538', '#0B0C14'] },
  { id: 'gold', name: 'Chirpy’s own', need: 75, wood: ['#FFF6D2', '#F0CB6A', '#A97A1E'], ring: ['#FFFFFF', '#F7E7B8', '#B08E3C'], grip: ['#3FC39A', '#128063', '#063C2D'], butt: ['#FFE9A8', '#D9A336', '#7E5710'] },
];
export const CLOTHS = [{ id: 'green', name: 'Emerald', need: 0, c: null, dot: '#17875B' }, { id: 'blue', name: 'Blue', need: 0, c: [26, 92, 148], dot: '#1A5C94' }, { id: 'wine', name: 'Wine', need: 6, c: [150, 32, 58], dot: '#96203A' }, { id: 'plum', name: 'Plum', need: 20, c: [98, 58, 150], dot: '#623A96' }, { id: 'slate', name: 'Slate', need: 38, c: [78, 92, 108], dot: '#4E5C6C' }];
export const LINES = [['long', 'Full'], ['short', 'Short'], ['none', 'Off']];
export function readLook() { let l = null; try { l = JSON.parse(localStorage.getItem(KEY)); } catch { /* private mode */ } return { cue: CUES.some((c) => c.id === l?.cue) ? l.cue : 'ash', cloth: CLOTHS.some((c) => c.id === l?.cloth) ? l.cloth : 'green', line: LINES.some(([x]) => x === l?.line) ? l.line : 'long' }; }
export const saveLook = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* private mode */ } };
const STARS = 'sora:pool-tricks';
/** { n: stars } for each trick solved. */
export function readStars() { let s = null; try { s = JSON.parse(localStorage.getItem(STARS)); } catch { /* private mode */ } const out = {}; for (const [k, v] of Object.entries(s && typeof s === 'object' ? s : {})) if (/^\d{1,2}$/.test(k) && [1, 2, 3].includes(v)) out[k] = v; return out; }
export const addStars = (n, stars) => { const s = readStars(); if ((s[n] || 0) < stars) { s[n] = stars; try { localStorage.setItem(STARS, JSON.stringify(s)); } catch { /* private mode */ } } return s; };
export const totalStars = (s) => Object.values(s).reduce((a, b) => a + b, 0);
