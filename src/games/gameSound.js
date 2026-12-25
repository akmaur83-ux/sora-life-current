import { soundOn } from '../chirpy3d/sound.js';

// ============================================================
// The games' own sounds (owner, 2026-12-25: "sound effect or dalo intersting se games mein"): dice, steps, catches, balls, cheers.
// All made in the browser note by note: no files, nothing copied, nothing to download. They play only while someone is playing,
// and the speaker button in a game (the same switch as Chirpy's Nest) turns every one of them off. No background music.
// ============================================================
let c = null; let out = null; let air = null; let hiss = null;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
function build(x) {
  c = x; const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 6; out = c.createGain(); out.gain.value = 1.45; out.connect(comp); comp.connect(c.destination);
  hiss = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  const n = Math.floor(c.sampleRate * 0.7); const ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k += 1) { const a = ir.getChannelData(k); for (let i = 0; i < n; i += 1) a[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; } air = c.createConvolver(); air.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.14; air.connect(wet); wet.connect(out);
}
/** Call from a tap: browsers allow sound only after one. */
export function wakeGame() { if (!soundOn()) return false; if (!c) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; try { build(new A()); } catch { return false; } } if (c.state === 'suspended') c.resume().catch(() => {}); return true; }

// ---------- the parts: t is seconds from now ----------
const at = (t) => c.currentTime + 0.01 + t;
const shape = (t, a, d, v) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, at(t)); g.gain.linearRampToValueAtTime(v, at(t + a)); g.gain.exponentialRampToValueAtTime(0.0001, at(t + a + d)); g.connect(out); return g; };
function tone(t, f, d, v, { to = f, type = 'sine', a = 0.004, wet = false, path, vib = 0, vibHz = 6 } = {}) {
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, at(t)); if (path) path.forEach(([k, x]) => o.frequency.exponentialRampToValueAtTime(x, at(t + d * k))); else if (to !== f) o.frequency.exponentialRampToValueAtTime(to, at(t + d)); if (vib) { const l = c.createOscillator(); const g = c.createGain(); l.frequency.value = vibHz; g.gain.value = vib; l.connect(g); g.connect(o.frequency); l.start(at(t)); l.stop(at(t + d + 0.1)); }
  const g = shape(t, a, d, v); if (wet) g.connect(air); o.connect(g); o.start(at(t)); o.stop(at(t + a + d + 0.05));
}
function air_(t, d, v, { f = 1000, to = f, q = 1, type = 'bandpass', a = 0.003, wet = false } = {}) { const s = c.createBufferSource(); s.buffer = hiss; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, at(t)); if (to !== f) b.frequency.exponentialRampToValueAtTime(to, at(t + a + d)); const g = shape(t, a, d, v); if (wet) g.connect(air); s.connect(b); b.connect(g); s.start(at(t), Math.random()); s.stop(at(t + a + d + 0.05)); }
const wood = (t, n, v = 0.3) => { tone(t, hz(n), 0.13, v, { wet: true }); tone(t, hz(n) * 3.93, 0.035, v * 0.4); air_(t, 0.008, v * 0.5, { f: 2600, q: 0.8 }); };               // a marimba bar
const bell = (t, n, v = 0.16, d = 0.7) => { tone(t, hz(n), d, v, { wet: true }); tone(t, hz(n) * 2.76, d * 0.4, v * 0.35); tone(t, hz(n) * 5.4, d * 0.12, v * 0.22); };
const brass = (t, n, d, v = 0.12) => { for (const x of [1, 1.004]) tone(t, hz(n) * x, d, v, { type: 'sawtooth', a: 0.02, wet: true }); tone(t, hz(n) / 2, d, v * 0.6, { type: 'triangle', a: 0.02 }); };
const clack = (t, v = 0.3, f = 1900) => { tone(t, f * (0.9 + Math.random() * 0.2), 0.022, v, { to: f * 0.6, type: 'triangle', a: 0.001 }); air_(t, 0.012, v * 0.7, { f: f * 1.7, q: 1.4, a: 0.001 }); tone(t, 260, 0.03, v * 0.5, { to: 160, a: 0.001 }); }; // hard plastic on wood
const thump = (t, v = 0.5, f = 130) => tone(t, f, 0.13, v, { to: 46, a: 0.002 });
/** A small crowd: "ooh" (they saw that) and hands clapping. */
const ooh = (t, d = 0.9, v = 0.05, up = 1.16) => { for (let i = 0; i < 7; i += 1) { const f = 150 + i * 23 + Math.random() * 14; const o = c.createOscillator(); o.type = 'sawtooth'; const s = t + Math.random() * 0.08; o.frequency.setValueAtTime(f, at(s)); o.frequency.linearRampToValueAtTime(f * up, at(s + d * 0.3)); o.frequency.linearRampToValueAtTime(f * 0.9, at(s + d)); const g = shape(s, d * 0.28, d * 0.7, v); g.connect(air); for (const [q, k] of [[360, 1], [760, 0.5]]) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = q; b.Q.value = 5; const kg = c.createGain(); kg.gain.value = k * 3; o.connect(b); b.connect(kg); kg.connect(g); } o.start(at(s)); o.stop(at(s + d * 1.1)); } };
const claps = (t, d = 1.6, v = 0.13, n = 70) => { for (let i = 0; i < n; i += 1) { const u = Math.random(); const s = t + u * d; air_(s, 0.014 + Math.random() * 0.012, 3.2 * v * (0.35 + Math.random() * 0.65) * Math.min(1, u * 6) * (1 - u * 0.75), { f: 950 + Math.random() * 1500, q: 1.1, a: 0.001, wet: i % 4 === 0 }); } };
const SCALE = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88]; const note = (k) => SCALE[Math.min(SCALE.length - 1, Math.max(0, k))];

const FX = {
  tap: () => { tone(0, 880, 0.035, 0.07, { to: 640 }); },
  start: () => { [60, 64, 67, 72].forEach((n, i) => { brass(i * 0.1, n, i === 3 ? 0.42 : 0.09, 0.07); }); bell(0.32, 84, 0.1); },
  turn: () => { wood(0, 76, 0.2); wood(0.09, 81, 0.24); },                                                     // your turn
  clock: (k = 0) => { wood(0, k % 2 ? 84 : 88, 0.28); }, hurry: () => { tone(0, 988, 0.07, 0.13, { type: 'triangle' }); tone(0.11, 988, 0.07, 0.13, { type: 'triangle' }); },
  // ---- Ludo ----
  shake: () => { for (let i = 0; i < 11; i += 1) clack(i * 0.043 + Math.random() * 0.012, 0.09 + Math.random() * 0.1, 1500 + Math.random() * 1300); },
  land: () => { clack(0, 0.42, 1500); thump(0, 0.3, 190); clack(0.07, 0.2, 1800); clack(0.115, 0.1, 2000); },
  step: (k = 0) => wood(0, note(k + 3), 0.38),                                                               // each square a note higher
  six: () => { [72, 76, 79, 84, 88].forEach((n, i) => bell(i * 0.055, n, 0.12, 0.5)); air_(0, 0.3, 0.05, { f: 2000, to: 7000, a: 0.2 }); },
  out: () => { tone(0, 260, 0.1, 0.32, { to: 940, a: 0.002 }); air_(0.07, 0.03, 0.18, { f: 1500 }); bell(0.13, 79, 0.12, 0.4); },
  safe: () => { bell(0, 84, 0.11, 0.5); bell(0.07, 91, 0.09, 0.6); },
  caught: () => { clack(0, 0.5, 1200); thump(0, 0.5); tone(0.06, 1500, 0.5, 0.17, { to: 210, vib: 26, vibHz: 13, a: 0.01, wet: true }); tone(0.58, 190, 0.3, 0.2, { type: 'triangle', path: [[0.25, 380], [1, 150]], vib: 24, vibHz: 18 }); ooh(0.1, 0.8, 0.035); },
  home: () => { [67, 72, 76, 79].forEach((n, i) => wood(i * 0.07, n, 0.24)); bell(0.3, 84, 0.17, 0.9); bell(0.3, 88, 0.12, 0.9); claps(0.3, 0.7, 0.07, 20); },
  dud: () => { tone(0, 196, 0.13, 0.13, { type: 'triangle', to: 180 }); tone(0.15, 147, 0.2, 0.14, { type: 'triangle', to: 130 }); },
  three: () => { for (const t of [0, 0.16, 0.32]) tone(t, 110, 0.1, 0.1, { type: 'square', to: 100 }); },
  // ---- pool ----
  chalk: () => { for (const t of [0, 0.11, 0.2]) air_(t, 0.06, 0.06, { f: 3600, to: 5200, q: 2.4, a: 0.02 }); },
  run: (k = 2) => { for (let i = 0; i < Math.min(5, k); i += 1) bell(i * 0.06, note(k + i * 2 + 3), 0.1, 0.4); },
  foul: () => { tone(0, 150, 0.26, 0.2, { type: 'sawtooth', to: 142 }); tone(0, 159, 0.26, 0.2, { type: 'sawtooth', to: 150 }); }, oops: () => { tone(0, 900, 0.42, 0.13, { to: 190, type: 'triangle', wet: true }); ooh(0.12, 0.8, 0.045, 0.8); },
  near: () => ooh(0, 0.75, 0.05), good: () => claps(0, 0.8, 0.09, 26), breakUp: () => { thump(0, 0.45, 110); air_(0, 0.18, 0.1, { f: 900, to: 300, q: 0.7 }); }, star: (k = 1) => { for (let i = 0; i < k; i += 1) { bell(i * 0.28, 79 + i * 5, 0.17, 0.8); bell(i * 0.28 + 0.05, 86 + i * 5, 0.09, 0.6); } },
  // ---- Dash ----
  mango: (k = 1) => { const n = note(4 + ((k - 1) % 9)); tone(0, hz(n + 12), 0.09, 0.3, { wet: true }); tone(0.035, hz(n + 19), 0.11, 0.2); }, hop: () => { tone(0, 300, 0.15, 0.3, { to: 720, type: 'triangle' }); air_(0, 0.13, 0.05, { f: 700, to: 2200, a: 0.03 }); }, swish: () => air_(0, 0.12, 0.36, { f: 900, to: 2600, q: 1.2, a: 0.03 }), slide: () => air_(0, 0.34, 0.36, { f: 2100, to: 500, q: 0.9, a: 0.03 }), down: () => { thump(0, 0.4, 150); air_(0, 0.05, 0.05, { f: 500, q: 0.6 }); },
  crash: () => { thump(0, 0.7, 120); clack(0, 0.45, 700); for (let i = 0; i < 6; i += 1) clack(0.08 + i * 0.07 + Math.random() * 0.03, 0.2 * (1 - i / 7), 900 + Math.random() * 1500); ooh(0.18, 0.8, 0.035, 0.85); },
  // ---- the end ----
  win: () => { [[0, 67, 0.1], [0.13, 67, 0.08], [0.26, 67, 0.08], [0.39, 72, 0.3], [0.72, 71, 0.12], [0.87, 74, 0.12], [1.02, 79, 0.75]].forEach(([t, n, d]) => { brass(t, n, d, 0.075); brass(t, n - 5, d, 0.035); }); for (let i = 0; i < 6; i += 1) bell(1.05 + i * 0.07, 84 + [0, 4, 7, 12, 16, 19][i], 0.07, 0.6); claps(0.9, 2.2, 0.13, 95); },
  lose: () => { [[0, 62, 0.24], [0.3, 61, 0.24], [0.6, 60, 0.24]].forEach(([t, n, d]) => tone(t, hz(n - 5), d, 0.13, { type: 'sawtooth', a: 0.03, wet: true })); tone(0.9, hz(54), 0.9, 0.14, { type: 'sawtooth', to: hz(52), a: 0.03, vib: 9, vibHz: 6, wet: true }); },
};
export const GAME_SOUNDS = Object.keys(FX);
let last = {};
/** Plays one; k is how far along (a step, a streak, a chain). The same sound twice within 25 ms counts once. */
export function sfx(id, k) { if (!FX[id] || document.hidden || !wakeGame()) return; const now = performance.now(); if (now - (last[id] || -99) < 25) return; last[id] = now; try { FX[id](k); } catch { /* no sound is better than no game */ } }
/** For the test: one sound into any context. */
export function renderGame(x, id, k) { const keep = [c, out, air, hiss]; build(x); FX[id](k); [c, out, air, hiss] = keep; }
