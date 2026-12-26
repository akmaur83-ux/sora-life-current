// ============================================================
// Chirpy's voice and his music (owner, 2026-12-22: "sound effects har cheez ke"). Everything is made in the browser
// from oscillators and noise, note by note: no sound files, nothing copied, nothing to download.
// Browsers only allow sound after a touch, so nothing plays until someone taps. One button turns it all off, and
// that choice is remembered on the device. There is no background sound at all (owner, 2026-12-22): he makes a sound only
// when someone does something with him.
// ============================================================
const KEY = 'sora:chirpy-sound';
const hz = (n) => 440 * 2 ** ((n - 69) / 12); // midi note → frequency
let ctx = null; let out = null; let air = null; let noiseBuf = null; let bus = null;
let on = (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })();
export const soundOn = () => on;

function build(c) {
  ctx = c; const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; out = ctx.createGain(); out.gain.value = 0.62; out.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // a small room, so he doesn't sound like a machine
  const len = Math.floor(ctx.sampleRate * 0.9); const ir = ctx.createBuffer(2, len, ctx.sampleRate); for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < len; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
  air = ctx.createConvolver(); air.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.16; air.connect(wet); wet.connect(out);
}
/** Call from a tap. Returns false while sound is off or not available. */
export function wake() {
  if (!on) return false;
  if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; try { build(new A()); } catch { return false; } }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return true;
}
export function setSound(v) { on = v; try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch { /* private mode */ } if (!v) { hush(); ctx?.suspend?.().catch(() => {}); } else wake(); }

// ---------- building blocks: t is seconds from now ----------
const at = (t) => ctx.currentTime + 0.02 + t;
function gainTo(g, t, a, d, v) { g.gain.setValueAtTime(0.0001, at(t)); g.gain.linearRampToValueAtTime(v, at(t + a)); g.gain.exponentialRampToValueAtTime(0.0001, at(t + a + d)); }
function send(node, b, wet = true) { node.connect(b); if (wet) node.connect(air); }
/** A tone that slides from f0 to f1. */
function tone(b, t, f0, f1, d, v, type = 'sine', { a = 0.008, vib = 0, vibHz = 0, wet = true, curve } = {}) {
  const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, at(t)); if (curve) curve.forEach(([u, f]) => o.frequency.exponentialRampToValueAtTime(f, at(t + d * u))); else o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at(t + d));
  if (vib) { const l = ctx.createOscillator(); const lg = ctx.createGain(); l.frequency.value = vibHz; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(at(t)); l.stop(at(t + a + d + 0.05)); }
  gainTo(g, t, a, d, v); o.connect(g); send(g, b, wet); o.start(at(t)); o.stop(at(t + a + d + 0.05));
}
function noise(b, t, d, v, { type = 'bandpass', f0 = 1000, f1 = f0, q = 1, a = 0.004, wet = false } = {}) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, at(t)); f.frequency.exponentialRampToValueAtTime(f1, at(t + a + d));
  const g = ctx.createGain(); gainTo(g, t, a, d, v); s.connect(f); f.connect(g); send(g, b, wet); s.start(at(t), Math.random()); s.stop(at(t + a + d + 0.05));
}
// ---------- his voice ----------
const size = { k: 1 }; // small birds squeak higher
export const setVoice = (stage) => { size.k = { egg: 1.5, hatchling: 1.42, chick: 1.26, young: 1.12, grown: 1 }[stage] || 1; };
const cheep = (b, t, f = 2500, v = 0.2, d = 0.10) => { const k = size.k; tone(b, t, f * k * 0.82, 0, d, v, 'sine', { curve: [[0.35, f * k * 1.28], [1, f * k * 0.86]] }); tone(b, t, f * k * 1.64, 0, d * 0.8, v * 0.16, 'sine', { curve: [[0.35, f * k * 2.5], [1, f * k * 1.7]] }); };
const trill = (b, t, n = 6, f = 2700, v = 0.16, gap = 0.062) => { for (let i = 0; i < n; i++) cheep(b, t + i * gap, f * (1 + 0.05 * Math.sin(i * 1.7)), v * (0.7 + 0.3 * Math.sin((Math.PI * (i + 0.5)) / n)), 0.045); };
const coo = (b, t, f = 900, v = 0.13, d = 0.32) => tone(b, t, f * size.k, 0, d, v, 'triangle', { a: 0.05, vib: 16, vibHz: 22, curve: [[0.4, f * size.k * 1.24], [1, f * size.k * 0.92]] });
/**
 * A tiny voice with a mouth (2026-12-26): a hum pushed through three resonances that slide from one vowel to the next, the way a
 * throat does it. f: [[share of the length, Hz]…], from/to: a vowel below.
 */
const VOWEL = { a: [1180, 1950, 4000], i: [470, 3900, 4900], u: [500, 1250, 3700], e: [760, 3200, 4500], o: [700, 1350, 3800] };
function vowel(b, t, d, f, from, to, v = 0.5, { vib = 14, vibHz = 7, a = 0.02, air: breath = 0.05 } = {}) {
  const k = size.k ** 0.5; const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f[0][1] * k, at(t)); f.slice(1).forEach(([u, hz1]) => o.frequency.linearRampToValueAtTime(hz1 * k, at(t + d * u)));
  const l = ctx.createOscillator(); const lg = ctx.createGain(); l.frequency.value = vibHz; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, at(t)); g.gain.linearRampToValueAtTime(v, at(t + a)); g.gain.setValueAtTime(v, at(t + d * 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, at(t + d));
  [0, 1, 2].forEach((i) => { const q = ctx.createBiquadFilter(); q.type = 'bandpass'; q.Q.value = [5, 8, 9][i]; q.frequency.setValueAtTime(VOWEL[from][i], at(t)); q.frequency.linearRampToValueAtTime(VOWEL[to][i], at(t + d * 0.7)); const w = ctx.createGain(); w.gain.value = [1, 0.75, 0.3][i]; o.connect(q); q.connect(w); w.connect(g); });
  send(g, b); o.start(at(t)); l.start(at(t)); o.stop(at(t + d + 0.05)); l.stop(at(t + d + 0.05)); if (breath) noise(b, t, d * 0.8, v * breath, { f0: 4200, f1: 3000, q: 0.7, a: 0.03 });
}
const smack = (b, t, v = 0.3) => { noise(b, t, 0.035, v, { f0: 1900, f1: 900, q: 0.8, a: 0.001 }); thud(b, t, v * 0.8, 210); };
// ---------- things ----------
const bell = (b, t, n, v = 0.12, d = 0.7) => { tone(b, t, hz(n), hz(n), d, v); tone(b, t, hz(n) * 2.01, hz(n) * 2.01, d * 0.5, v * 0.35); tone(b, t, hz(n) * 5.4, hz(n) * 5.4, d * 0.12, v * 0.18); };
const sparkle = (b, t, n = 7, v = 0.07) => { const s = [84, 88, 91, 93, 96, 100, 103, 105]; for (let i = 0; i < n; i++) bell(b, t + i * 0.055, s[i % 8], v * (1 - i / (n * 1.6)), 0.5); };
const bubble = (b, t, v = 0.10) => { const f = 380 + Math.random() * 700; tone(b, t, f, f * 2.3, 0.07 + Math.random() * 0.05, v, 'sine', { a: 0.004 }); };
const whoosh = (b, t, d = 0.35, v = 0.12) => noise(b, t, d, v, { f0: 500, f1: 2600, q: 0.9, a: d * 0.45, wet: true });
const thud = (b, t, v = 0.3, f = 150) => tone(b, t, f, 48, 0.12, v, 'sine', { a: 0.002, wet: false });
const boing = (b, t, v = 0.14) => tone(b, t, 230, 0, 0.42, v, 'triangle', { a: 0.004, vib: 26, vibHz: 17, curve: [[0.2, 420], [1, 170]] });
const flap = (b, t, v = 0.07) => noise(b, t, 0.05, v, { type: 'lowpass', f0: 900, f1: 260, q: 0.6, a: 0.012 });
const crunch = (b, t, v = 0.16) => { for (let i = 0; i < 3; i++) noise(b, t + i * 0.035 + Math.random() * 0.01, 0.018, v * (1 - i * 0.22), { f0: 2400 + Math.random() * 1800, q: 1.6, a: 0.001 }); };
const clapS = (b, t, v = 0.22) => { for (const d of [0, 0.011, 0.024]) noise(b, t + d, d === 0.024 ? 0.09 : 0.012, v, { f0: 1500, f1: 1150, q: 1.2, a: 0.001, wet: d === 0.024 }); };

// ---------- a little band for the dances ----------
const kick = (b, t, v = 0.42) => { tone(b, t, 160, 44, 0.16, v, 'sine', { a: 0.001, wet: false }); noise(b, t, 0.008, v * 0.25, { f0: 3000, q: 0.5, a: 0.0005 }); };
const hat = (b, t, v = 0.05, d = 0.03) => noise(b, t, d, v, { type: 'highpass', f0: 7600, q: 0.7, a: 0.001 });
const dhol = (b, t, hi, v = 0.34) => { if (hi) { tone(b, t, 330, 250, 0.09, v * 0.55, 'triangle', { a: 0.001 }); noise(b, t, 0.03, v * 0.40, { f0: 2100, q: 1.1, a: 0.001 }); } else { tone(b, t, 118, 66, 0.24, v, 'sine', { a: 0.002 }); noise(b, t, 0.02, v * 0.2, { f0: 500, q: 0.8, a: 0.001 }); } };
const pluck = (b, t, n, v = 0.10, d = 0.22, type = 'triangle') => { tone(b, t, hz(n), hz(n), d, v, type); tone(b, t, hz(n + 12), hz(n + 12), d * 0.45, v * 0.3); };
const bass = (b, t, n, v = 0.17, d = 0.20) => { tone(b, t, hz(n), hz(n), d, v, 'triangle', { wet: false }); tone(b, t, hz(n) * 2, hz(n) * 2, d * 0.5, v * 0.22, 'square', { wet: false }); };
const BAND = {
  bhangra(b) { const B = 0.48; const mel = [74, 74, 76, 77, 76, 74, 72, 74, 74, 77, 79, 77, 76, 74, 72, 69]; for (let i = 0; i < 16; i++) { const t = i * B; dhol(b, t, false); dhol(b, t + B * 0.33, true, 0.20); dhol(b, t + B * 0.67, true, 0.30); if (i % 2) clapS(b, t, 0.10); hat(b, t + B * 0.67); if (i < 15) { pluck(b, t, mel[i], 0.13, 0.20, 'sawtooth'); pluck(b, t + B * 0.67, mel[i] + (i % 4 === 3 ? 2 : 0), 0.08, 0.10, 'sawtooth'); } if (i % 8 === 7) { cheep(b, t, 2700, 0.18); cheep(b, t + 0.16, 3100, 0.18); } } },
  disco(b) { const B = 0.48; const bs = [45, 45, 41, 43]; const ch = [[69, 72, 76], [69, 72, 76], [65, 69, 72], [67, 71, 74]]; for (let i = 0; i < 16; i++) { const t = i * B; const k = Math.floor(i / 4); kick(b, t); if (i % 2) clapS(b, t, 0.14); hat(b, t + B / 2, 0.075, 0.07); hat(b, t + B / 4, 0.03); hat(b, t + (3 * B) / 4, 0.03); bass(b, t, bs[k]); bass(b, t + B / 2, bs[k] + 12, 0.13, 0.13); if (i % 2 === 0 && i < 15) ch[k].forEach((n) => pluck(b, t + B * 0.75, n, 0.05, 0.16, 'sawtooth')); if (i % 4 === 3) trill(b, t + 0.1, 3, 2900, 0.12, 0.08); } },
  ballet(b) { const B = 0.40; const w = [[60, 76, 79], [59, 74, 79], [57, 72, 76], [55, 71, 74], [53, 69, 72], [52, 67, 72], [55, 71, 77]]; const m = [84, 0, 83, 84, 0, 86, 88, 0, 86, 84, 83, 81, 79, 0, 81, 83, 0, 84, 84]; for (let i = 0; i < 19; i++) { const t = 0.2 + i * B; const c = w[Math.floor(i / 3) % 7]; if (i % 3 === 0) bell(b, t, c[0], 0.10, 1.1); else { bell(b, t, c[1], 0.035, 0.4); bell(b, t, c[2], 0.035, 0.4); } if (m[i]) bell(b, t, m[i], 0.085, 0.8); } },
  moonwalk(b) { const B = 0.45; const bs = [42, 49, 52, 49, 54, 52, 49, 47]; for (let i = 0; i < 16; i++) { const t = i * B; if (i % 2 === 0) kick(b, t, 0.38); else clapS(b, t, 0.17); hat(b, t, 0.05); hat(b, t + B / 2, 0.05); bass(b, t, bs[i % 8], 0.18, 0.15); bass(b, t + B / 2, bs[(i + 3) % 8], 0.11, 0.10); if (i % 4 === 0) [66, 69, 73].forEach((n) => pluck(b, t + B * 0.5, n, 0.05, 0.34, 'sawtooth')); noise(b, t + 0.02, 0.10, 0.03, { f0: 3400, f1: 2100, q: 2.4, a: 0.03 }); if (i % 8 === 7) cheep(b, t, 3300, 0.17, 0.14); } },
  robot(b) { const B = 0.45; const n = [57, 69, 64, 72, 60, 69, 55, 67]; for (let i = 0; i < 16; i++) { const t = i * B; kick(b, t, 0.26); tone(b, t, hz(n[i % 8]) * 0.99, hz(n[i % 8]), 0.10, 0.075, 'square', { a: 0.002 }); tone(b, t + B / 2, hz(n[(i + 2) % 8] + 12), hz(n[(i + 2) % 8] + 12), 0.05, 0.05, 'square', { a: 0.002 }); noise(b, t, 0.07, 0.05, { f0: 700, f1: 2600, q: 7, a: 0.02 }); hat(b, t + B / 4, 0.03); hat(b, t + (3 * B) / 4, 0.03); if (i % 4 === 3) { tone(b, t + 0.2, 1300 * size.k, 1300 * size.k, 0.05, 0.09, 'square'); tone(b, t + 0.28, 1900 * size.k, 1900 * size.k, 0.05, 0.09, 'square'); } } },
  twist(b) { const B = 0.40; const r = [48, 48, 48, 48, 53, 53, 48, 48, 55, 53, 48, 48]; for (let i = 0; i < 18; i++) { const t = i * B; const n = r[Math.floor((i * 12) / 18)]; if (i % 2 === 0) kick(b, t, 0.36); else { clapS(b, t, 0.15); clapS(b, t + B / 2, 0.07); } hat(b, t, 0.05); hat(b, t + B * 0.66, 0.04); bass(b, t, n - 12 + [0, 4, 7, 9][i % 4], 0.19, 0.17); [0, 4, 7].forEach((x) => pluck(b, t + B * 0.5, n + 12 + x + (i % 4 === 3 ? 2 : 0), 0.045, 0.10, 'sawtooth')); if (i % 6 === 5) trill(b, t, 3, 2800, 0.12, 0.09); } },
};
export const DANCES = Object.keys(BAND);

// ---------- what each thing sounds like ----------
const FX = {
  ...BAND, dance: BAND.disco,
  tap: (b) => { cheep(b, 0, 2500 + Math.random() * 500, 0.2); cheep(b, 0.12, 2900, 0.15); },
  hop: (b) => { thud(b, 0.12, 0.10, 210); cheep(b, 0.24, 2700, 0.2, 0.13); thud(b, 0.76, 0.22); },
  greet: (b) => { cheep(b, 0.15, 2300, 0.2); cheep(b, 0.32, 2900, 0.22, 0.16); trill(b, 0.9, 5, 2700, 0.13); },
  love: (b) => { coo(b, 0.1); coo(b, 0.55, 1050); sparkle(b, 0.25, 6, 0.05); },
  curious: (b) => tone(b, 0.15, 1700 * size.k, 2900 * size.k, 0.22, 0.14),
  spin: (b) => { whoosh(b, 0.1, 0.8, 0.13); trill(b, 0.35, 8, 2800, 0.12, 0.07); },
  fly: (b) => { for (let i = 0; i < 40; i++) flap(b, 0.15 + i * 0.101, 0.10); trill(b, 1.2, 7, 2900, 0.11); cheep(b, 2.8, 3100, 0.15); },
  eat: (b) => { for (let i = 0; i < 6; i++) { thud(b, 0.50 + i * 0.42, 0.07, 320); crunch(b, 0.56 + i * 0.42); } tone(b, 3.05, 420, 190, 0.13, 0.12); coo(b, 3.3, 1150, 0.13, 0.4); },
  bath: (b) => { for (let i = 0; i < 4; i++) noise(b, 0.25 + i * 0.92, 0.42, 0.13, { f0: 900, f1: 2600, q: 0.7, a: 0.05, wet: true }); for (let i = 0; i < 46; i++) bubble(b, 0.2 + Math.random() * 3.8, 0.06 + Math.random() * 0.05); trill(b, 1.2, 5, 2900, 0.11); for (let i = 0; i < 16; i++) flap(b, 3.5 + i * 0.075, 0.13); cheep(b, 4.8, 2900, 0.2, 0.14); },
  sing: (b) => { const m = [79, 83, 86, 91, 88, 86, 83, 86, 91, 95, 93, 91, 88, 91]; m.forEach((n, i) => { cheep(b, 0.3 + i * 0.255, hz(n) * 1.55, 0.19, 0.16); if (i % 5 === 4) trill(b, 0.42 + i * 0.255, 3, hz(n) * 1.6, 0.09, 0.045); }); [55, 59, 62, 59].forEach((n, i) => bell(b, 0.3 + i * 0.9, n, 0.05, 1.1)); },
  preen: (b) => { for (let i = 0; i < 9; i++) noise(b, 0.7 + i * 0.23, 0.06, 0.05, { f0: 3800, f1: 2500, q: 1.4, a: 0.02 }); },
  stretch: (b) => tone(b, 0.5, 900 * size.k, 0, 1.3, 0.10, 'triangle', { a: 0.2, vib: 14, vibHz: 7, curve: [[0.5, 1500 * size.k], [1, 700 * size.k]] }),
  catch: (b) => { whoosh(b, 0.05, 0.35, 0.09); boing(b, 0.60, 0.2); cheep(b, 0.72, 3000, 0.22, 0.14); thud(b, 0.9, 0.18); thud(b, 1.5, 0.13, 210); },
  hatch: (b) => { cheep(b, 0.35, 3000, 0.22, 0.12); cheep(b, 0.62, 3400, 0.22, 0.14); trill(b, 1.0, 6, 3000, 0.13); [72, 76, 79, 84].forEach((n, i) => bell(b, 0.2 + i * 0.11, n, 0.11, 0.9)); },
  crack: (b) => { for (const t of [0, 0.32, 0.58, 0.86, 1.08, 1.20]) { crunch(b, t, 0.3); thud(b, t, 0.10, 420); } },
  knock: (b) => { thud(b, 0, 0.18, 520); thud(b, 0.13, 0.15, 560); cheep(b, 0.42, 3300, 0.07); },
  clap: (b) => { for (let i = 0; i < 7; i++) clapS(b, 0.20 + i * 0.34, 0.16); trill(b, 0.9, 4, 2800, 0.12); },
  kiss: (b) => { tone(b, 1.02, 900, 2600, 0.07, 0.2); noise(b, 1.05, 0.03, 0.2, { f0: 3400, q: 2, a: 0.001 }); sparkle(b, 1.14, 6, 0.06); },
  peek: (b) => { coo(b, 0.4, 800, 0.06, 0.3); coo(b, 1.2, 860, 0.06, 0.3); boing(b, 2.2, 0.12); cheep(b, 2.28, 2900, 0.24, 0.16); trill(b, 2.6, 7, 3000, 0.14); },
  giggle: (b) => { for (let i = 0; i < 11; i++) cheep(b, 0.15 + i * 0.165 + (i % 4 === 3 ? 0.05 : 0), 2700 + 380 * Math.sin(i * 1.3), 0.15, 0.06); },
  bow: (b) => { [67, 71, 74, 79].forEach((n, i) => bell(b, 0.2 + i * 0.13, n, 0.10, 1)); cheep(b, 1.5, 2300, 0.13, 0.18); },
  flip: (b) => { whoosh(b, 0.32, 0.6, 0.17); tone(b, 0.36, 700, 2100, 0.6, 0.06); thud(b, 1.24, 0.3); cheep(b, 1.34, 3100, 0.22, 0.14); clapS(b, 1.4, 0.05); },
  sneeze: (b) => { tone(b, 0.35, 1500 * size.k, 2700 * size.k, 0.8, 0.10, 'triangle', { a: 0.3 }); noise(b, 1.28, 0.16, 0.30, { f0: 4200, f1: 1500, q: 0.8, a: 0.004, wet: true }); cheep(b, 1.28, 2300, 0.24, 0.10); trill(b, 1.75, 3, 2400, 0.07, 0.1); },
  yawn: (b) => tone(b, 0.4, 700 * size.k, 0, 1.9, 0.13, 'triangle', { a: 0.35, vib: 10, vibHz: 5, curve: [[0.4, 1250 * size.k], [1, 480 * size.k]] }),
  wiggle: (b) => { for (let i = 0; i < 12; i++) tone(b, 0.35 + i * 0.165, i % 2 ? 620 : 520, i % 2 ? 760 : 640, 0.07, 0.10, 'triangle'); },
  sleep: (b) => { [76, 74, 72, 67, 72, 74, 72, 67, 64].forEach((n, i) => bell(b, 0.1 + i * 0.42, n, 0.06, 1.2)); for (let i = 0; i < 1; i++) { noise(b, 2.6 + i * 2.6, 0.9, 0.022, { type: 'lowpass', f0: 380, f1: 620, a: 0.5 }); tone(b, 3.7 + i * 2.6, 1500, 1100, 0.45, 0.022, 'sine', { a: 0.15 }); } },
  wake: (b) => { cheep(b, 0.1, 2300, 0.13); trill(b, 0.45, 6, 2800, 0.14); [72, 76, 79].forEach((n, i) => bell(b, i * 0.1, n, 0.07)); },
  dress: (b) => { whoosh(b, 0, 0.3, 0.15); sparkle(b, 0.18, 8, 0.075); },
  place: (b) => { thud(b, 0, 0.16, 240); sparkle(b, 0.08, 6, 0.065); },
  coins: (b) => { for (let i = 0; i < 6; i++) { bell(b, i * 0.07, 88 + (i % 3) * 3, 0.09, 0.25); } [72, 76, 79, 84, 88].forEach((n, i) => bell(b, 0.42 + i * 0.08, n, 0.10, 0.9)); },
  seeds: (b) => { for (let i = 0; i < 7; i++) crunch(b, i * 0.05, 0.07); [76, 79, 84].forEach((n, i) => bell(b, 0.2 + i * 0.09, n, 0.10, 0.7)); },
  grow: (b) => { [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => bell(b, i * 0.09, n, 0.12, 1.2)); sparkle(b, 0.7, 8, 0.08); trill(b, 0.9, 6, 2700, 0.14); },
  // ---- feelings ----
  happy: (b) => { trill(b, 0.05, 5, 2700, 0.15, 0.075); coo(b, 0.6, 1150, 0.12, 0.35); },
  excited: (b) => { for (let i = 0; i < 9; i++) cheep(b, 0.05 + i * 0.12, 2700 + i * 90, 0.18, 0.08); for (let i = 0; i < 14; i++) flap(b, i * 0.09, 0.08); },
  shy: (b) => { coo(b, 0.15, 1300, 0.09, 0.3); tone(b, 0.75, 1900 * size.k, 2300 * size.k, 0.28, 0.06, 'sine', { a: 0.06 }); },
  surprised: (b) => { tone(b, 0, 1100 * size.k, 3000 * size.k, 0.14, 0.17); cheep(b, 0.24, 3100, 0.2, 0.16); },
  pouty: (b) => { tone(b, 0.1, 620 * size.k, 0, 0.30, 0.16, 'triangle', { a: 0.02, curve: [[0.3, 760 * size.k], [1, 430 * size.k]] }); noise(b, 0.12, 0.2, 0.05, { f0: 900, f1: 500, q: 1 }); for (const t of [0.55, 0.74, 2.85, 3.05]) thud(b, t, 0.11, 230); tone(b, 3.4, 560 * size.k, 420 * size.k, 0.22, 0.12, 'triangle'); },
  teary: (b) => { for (const [t, f] of [[0.1, 1500], [0.75, 1350], [1.5, 1420], [2.4, 1200]]) tone(b, t, f * size.k, f * 0.72 * size.k, 0.42, 0.085, 'triangle', { a: 0.04, vib: 34, vibHz: 9 }); noise(b, 3.3, 0.09, 0.05, { f0: 1800, f1: 3000, q: 1.2, a: 0.03 }); },
  proud: (b) => { [67, 72, 76, 79].forEach((n, i) => pluck(b, i * 0.13, n, 0.13, i === 3 ? 0.6 : 0.14, 'sawtooth')); cheep(b, 0.8, 2100, 0.16, 0.2); },
  laughing: (b) => { for (let i = 0; i < 16; i++) cheep(b, 0.05 + i * 0.145 + Math.floor(i / 5) * 0.16, 2500 + 500 * (1 - (i % 5) / 5), 0.17, 0.06); },
  sleepy: (b) => tone(b, 0.2, 760 * size.k, 0, 1.5, 0.11, 'triangle', { a: 0.3, vib: 9, vibHz: 5, curve: [[0.4, 1150 * size.k], [1, 520 * size.k]] }),
  scared: (b) => { for (let i = 0; i < 12; i++) tone(b, 0.05 + i * 0.075, (1700 + (i % 2) * 260) * size.k, (1600 + (i % 2) * 260) * size.k, 0.05, 0.085, 'triangle'); cheep(b, 1.1, 3000, 0.16, 0.2); },
  // smacked: 'aai!', then 'aaaii!', then he cries properly
  ouch: (b) => { smack(b, 0); vowel(b, 0.07, 0.34, [[0, 620], [0.25, 930], [1, 560]], 'a', 'i', 0.5); },
  ouch2: (b) => { smack(b, 0, 0.34); vowel(b, 0.06, 0.52, [[0, 700], [0.2, 1060], [0.6, 900], [1, 520]], 'a', 'i', 0.55, { vib: 26, vibHz: 9 }); noise(b, 0.72, 0.12, 0.05, { f0: 1800, f1: 3400, q: 1.1, a: 0.05 }); vowel(b, 0.9, 0.3, [[0, 560], [0.4, 640], [1, 430]], 'u', 'o', 0.26, { vib: 20, vibHz: 10 }); },
  cry: (b) => { smack(b, 0, 0.34); vowel(b, 0.06, 0.5, [[0, 720], [0.2, 1120], [1, 560]], 'a', 'i', 0.55, { vib: 30, vibHz: 9 });
    let t = 0.85; [[0.62, 900], [0.34, 760], [0.30, 720], [0.72, 860], [0.32, 700], [0.28, 640]].forEach(([d, f], i) => { noise(b, t - 0.10, 0.07, 0.045, { f0: 1500, f1: 3300, q: 1, a: 0.03 }); vowel(b, t, d, [[0, f * 0.8], [0.25, f], [1, f * 0.62]], i % 3 ? 'u' : 'a', 'a', 0.42 - i * 0.035, { vib: 34, vibHz: 8.5 }); t += d + 0.13; }); noise(b, t + 0.1, 0.10, 0.06, { f0: 1700, f1: 3200, q: 1.2, a: 0.03 }); vowel(b, t + 0.35, 0.36, [[0, 520], [0.4, 560], [1, 400]], 'u', 'u', 0.2, { vib: 18 }); },
  hmm: (b) => vowel(b, 0, 0.26, [[0, 520], [1, 760]], 'u', 'i', 0.2, { vib: 6, air: 0 }),
  better: (b) => { noise(b, 0, 0.09, 0.05, { f0: 1700, f1: 3200, q: 1.2, a: 0.03 }); vowel(b, 0.25, 0.42, [[0, 520], [0.5, 760], [1, 640]], 'o', 'e', 0.34); trill(b, 0.8, 4, 2800, 0.09); sparkle(b, 0.75, 6, 0.045); },
  right: (b) => [79, 84, 88].forEach((n, i) => bell(b, i * 0.08, n, 0.11)), wrong: (b) => { boing(b, 0, 0.10); cheep(b, 0.35, 2000, 0.10, 0.16); },
  no: (b) => { tone(b, 0, 420, 330, 0.10, 0.08, 'triangle'); tone(b, 0.12, 330, 260, 0.14, 0.08, 'triangle'); }, tick: (b) => tone(b, 0, 1200, 900, 0.03, 0.06),
};
export const SOUNDS = Object.keys(FX);
const LOUD = (id) => (BAND[id] || id === 'dance' ? 0.85 : 1.9); // a chirp is a much smaller sound than a band
/** Stop what is playing now, softly. */
export function hush() { if (bus && ctx) { const g = bus; g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03); window.setTimeout(() => g.disconnect(), 300); } bus = null; }
/** Play one of FX. A new move cuts the last one short; `over` lets a small sound ring on top of it. */
export function play(id, { over = false } = {}) { if (!on || !ctx || !FX[id] || document.hidden) return; if (over) { const g = ctx.createGain(); g.gain.value = LOUD(id); g.connect(out); FX[id](g); window.setTimeout(() => g.disconnect(), 4000); return; } hush(); bus = ctx.createGain(); bus.gain.value = LOUD(id); bus.connect(out); FX[id](bus); }

// ---------- being stroked: a soft purr that lasts as long as the hand does ----------
let purr = null;
export function setPurr(v) {
  if (v && on && ctx && !purr) { const o = ctx.createOscillator(); const g = ctx.createGain(); const l = ctx.createOscillator(); const lg = ctx.createGain(); const f = ctx.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = 330 * size.k; l.frequency.value = 23; lg.gain.value = 0.05; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0.0001; g.gain.setTargetAtTime(0.06, ctx.currentTime, 0.12); l.connect(lg); lg.connect(g.gain); o.connect(f); f.connect(g); g.connect(out); o.start(); l.start(); purr = { o, l, g }; } else if (!v && purr) { const p = purr; purr = null; p.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08); p.o.stop(ctx.currentTime + 0.5); p.l.stop(ctx.currentTime + 0.5); }
}

// ---------- saying something back (chirpyTalk.js) ----------
export const context = () => ctx;
/** Is anything coming out of him right now? His own ear must not take it for someone else. */
let meter = null; const peep = new Float32Array(512);
export function sounding() { if (!ctx || !out) return false; if (!meter || meter.context !== ctx) { meter = ctx.createAnalyser(); meter.fftSize = 512; out.connect(meter); } meter.getFloatTimeDomainData(peep); let e = 0; for (const v of peep) e += v * v; return e / peep.length > 1e-6; }
/** Play samples in his voice's own little room. Returns { stop, at: when it began, s }. */
export function speak(samples, rate, done) {
  if (!on || !ctx) return null; hush(); const buf = ctx.createBuffer(1, samples.length, rate); buf.copyToChannel(samples, 0); const s = ctx.createBufferSource(); s.buffer = buf;
  const low = ctx.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 210; const clear = ctx.createBiquadFilter(); clear.type = 'peaking'; clear.frequency.value = 3300; clear.Q.value = 0.8; clear.gain.value = 3.5; const soft = ctx.createBiquadFilter(); soft.type = 'highshelf'; soft.frequency.value = 9000; soft.gain.value = -5; const g = ctx.createGain(); g.gain.value = 1.6; const room = ctx.createGain(); room.gain.value = 0.35;
  s.connect(low); low.connect(clear); clear.connect(soft); soft.connect(g); g.connect(out); g.connect(room); room.connect(air); const began = ctx.currentTime + 0.03; let over = false; const end = () => { if (over) return; over = true; g.disconnect(); done?.(); }; s.onended = end; s.start(began);
  return { at: began, s: buf.duration, now: () => ctx.currentTime - began - (ctx.outputLatency || ctx.baseLatency || 0), stop: () => { try { s.stop(); } catch { /* over */ } end(); } };
}

/** Leaving the page: everything quiet. */
export function quiet() { hush(); setPurr(false); }

/** For the test: play one into any context. */
export function renderInto(c, id) { const keep = [ctx, out, air, noiseBuf]; build(c); const b = ctx.createGain(); b.connect(out); FX[id](b); [ctx, out, air, noiseBuf] = keep; }
