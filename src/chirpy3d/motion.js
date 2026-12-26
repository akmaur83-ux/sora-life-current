// ============================================================
// How Chirpy moves. Every frame: breathing and small bird habits, plus whatever he is doing (eating, bathing,
// dancing, sleeping, being stroked …), are added up into one pose; springs then carry the pose to the bones, so
// the head arrives before the body, and crest, tail and feathers follow late. Nothing is a recorded clip.
// `random` can be seeded, so the same moves can be filmed frame by frame.
// ============================================================
const { sin, cos, PI, max, min, abs, exp } = Math;
const TAU = PI * 2; const D = PI / 180;
const ease = (t) => { const x = min(1, max(0, t)); return x * x * (3 - 2 * x); };
/** 0 → 1 → 0 over [a, b] seconds of length d, with soft ends. */
const env = (t, d, a = 0.3, b = 0.35) => ease(t / a) * ease((d - t) / b);
const bump = (t, at, w) => exp(-(((t - at) / w) ** 2));

export const seeded = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// joint: [stiffness, damping]; lower follows later
const JOINTS = { y: [170, 17], x: [90, 16], z: [90, 16], squash: [260, 15], pitch: [120, 15], roll: [110, 14], yaw: [90, 15], chestP: [130, 15], chestY: [110, 15],
  headP: [230, 21], headY: [260, 22], headR: [220, 20], jaw: [420, 30], lidU: [900, 60], lidL: [500, 40], eyeX: [500, 40], eyeY: [500, 40],
  wR: [190, 16], wL: [190, 16], bR: [150, 15], bL: [150, 15], tail: [90, 9], tailY: [80, 9], stepR: [240, 22], stepL: [240, 22],
  brow: [120, 20], browY: [320, 22], browA: [320, 22], flush: [40, 13], pupil: [260, 20], heart: [140, 24], tear: [24, 10], lidT: [260, 24], cheek: [150, 18], puff: [90, 15] };

const REST_WING = -60;
const zero = () => { const o = {}; for (const k in JOINTS) o[k] = 0; o.squash = 1; o.wR = REST_WING; o.wL = REST_WING; o.bR = 18; o.bL = 18; o.fast = 0; return o; };

/** What he can do: seconds long, and what it adds to the pose. t runs 0..d. */
export const MOVES = {
  // somebody smacked him (2026-12-26): p.side is where it came from. The head goes first, then he shakes the stars out.
  ouch: { d: 1.25, f(p, t) { const s = p.side; const hit = bump(t, 0.10, 0.085); const e = env(t, 1.25, 0.05, 0.35); const dizzy = env(t - 0.42, 0.8, 0.12, 0.3); p.headY += s * 50 * hit + 15 * sin(t * 25) * dizzy; p.headR += s * 24 * hit + 5 * sin(t * 12.5) * dizzy; p.roll += s * 13 * bump(t, 0.16, 0.12); p.x += s * 0.13 * bump(t, 0.2, 0.15); p.squash += -0.17 * bump(t, 0.07, 0.05) + 0.06 * bump(t, 0.24, 0.07); p.y += 0.10 * bump(t, 0.24, 0.08);
    p.lidU += 0.95 * env(t, 0.62, 0.05, 0.16); p.lidL += 0.45 * env(t, 0.62, 0.05, 0.16); p.jaw += 30 * env(t - 0.05, 0.55, 0.06, 0.2); p.brow += e; p.browA += 26 * e; p.browY += 0.8 * e; p.lidT += 10 * e; p.puff += 0.8 * hit + 0.2 * e; p.pupil -= 0.22 * dizzy; p.wR += 74 * bump(t, 0.16, 0.12) + 20 * e; p.wL += 74 * bump(t, 0.16, 0.12) + 20 * e; p.tail += 26 * hit; } },
  hop: { d: 1.0, f(p, t) { const h = max(0, sin(PI * ease((t - 0.2) / 0.5))); p.y += h * 0.42; p.squash += -0.16 * bump(t, 0.13, 0.08) + 0.10 * bump(t, 0.33, 0.08) - 0.14 * bump(t, 0.76, 0.07); p.wR += 60 * h; p.wL += 60 * h; p.lidL += 0.12 * env(t, 1); p.tail += 22 * h; } },
  greet: { d: 2.6, f(p, t) { const e = env(t, 2.6); p.wL += e * (112 + 24 * sin(t * 13)); p.bL -= e * 20; p.roll += e * 5; p.headR += e * -10; p.lidL += e * 0.1; p.jaw += 9 * max(0, sin(t * 11)) * env(t, 1.5); p.y += 0.05 * e * abs(sin(t * 6.5)); } },
  eat: { d: 3.9, f(p, t) { const e = env(t, 3.4, 0.45, 0.4); const peck = max(0, sin((t - 0.45) * 8.2)) ** 2 * (t > 0.45 && t < 3 ? 1 : 0); p.pitch += e * 20; p.chestP += e * 10; p.headP += e * (2 + 20 * peck); p.jaw += 20 * peck; p.tail += e * 30; p.eyeY -= e * 0.75; p.headY *= 1 - e; p.eyeX *= 1 - e; p.wR += 7 * e * peck; p.wL += 7 * e * peck;
    const g = env(t - 3.0, 0.9, 0.15, 0.25); if (t > 3) { p.headP -= 14 * g; p.lidL += 0.95 * g; p.jaw += 6 * abs(sin(t * 18)) * g; p.squash += 0.03 * sin(t * 18) * g; } } },
  love: { d: 2.4, f(p, t) { const e = env(t, 2.4, 0.18, 0.5); p.lidL += e * 0.92; p.lidU += e * 0.12; p.headR += e * 12 * sin(t * 3.2); p.headP -= e * 5; p.squash -= e * 0.03; p.wR += e * 10; p.wL += e * 10; p.y += e * 0.02 * abs(sin(t * 8)); p.tailY += e * 12 * sin(t * 9); } },
  dance: { d: 5.4, f(p, t) { const e = env(t, 5.4, 0.3, 0.5); const b = t * TAU * 1.55; const s = sin(b / 2); p.x += e * 0.16 * s; p.roll += e * -13 * s; p.yaw += e * 22 * sin(b / 4); p.y += e * 0.16 * abs(sin(b / 2)); p.squash += e * -0.07 * cos(b); p.headR += e * 15 * s; p.headP += e * 6 * cos(b); p.wR += e * (92 + 38 * sin(b / 2)); p.wL += e * (92 - 38 * sin(b / 2)); p.bR -= e * 14; p.bL -= e * 14; p.lidL += e * (sin(b / 4) > 0 ? 0.95 : 0); p.tail += e * 14; p.tailY += e * 20 * s; p.stepR += e * max(0, s) * 0.13; p.stepL += e * max(0, -s) * 0.13; p.jaw += e * 7 * max(0, sin(b)); } },
  spin: { d: 1.5, f(p, t) { const e = env(t, 1.5, 0.2, 0.25); p.spin = 360 * ease((t - 0.15) / 1.05); p.y += e * 0.24; p.wR += e * 88; p.wL += e * 88; p.bR -= 14 * e; p.bL -= 14 * e; p.lidL += e * 0.9; } },
  fly: { d: 4.6, f(p, t) { const e = env(t, 4.6, 0.7, 0.8); p.fast = max(p.fast, env(t, 4.6, 0.2, 0.5)); p.y += e * (0.62 + 0.07 * sin(t * 3.3)); p.x += e * 0.14 * sin(t * 1.9); p.pitch += e * (-9 + 5 * sin(t * 2.3)); p.roll += e * 6 * sin(t * 1.9 + 0.6); p.tail += e * -16; p.stepR += e * 0.10; p.stepL += e * 0.10; p.squash += e * 0.03; } },
  bath: { d: 5.2, f(p, t) { const e = env(t, 5.2, 0.35, 0.4); const dip = max(0, sin(t * 3.4)) * (t < 3.4 ? 1 : 0); p.pitch += e * 13 * dip; p.headP += e * 13 * dip; p.squash -= e * 0.05 * dip; p.wR += e * (48 + 26 * sin(t * 21)); p.wL += e * (48 - 26 * sin(t * 21)); p.lidL += e * dip * 0.95;
    if (t > 3.4) { const k = env(t - 3.4, 1.5, 0.1, 0.4); p.yaw += k * 17 * sin(t * 34); p.headY += k * 24 * sin(t * 34 + 1); p.tailY += k * 26 * sin(t * 34); p.lidU += k * 0.6; } } },
  sing: { d: 4.2, f(p, t) { const e = env(t, 4.2); const n = max(0, sin(t * 7.4)) * (0.6 + 0.4 * sin(t * 2.9)); p.headP -= e * 13; p.jaw += e * 24 * n; p.squash += e * 0.035 * n; p.chestP -= e * 6; p.lidL += e * 0.95; p.headR += e * 7 * sin(t * 2.2); p.wR += e * 16; p.wL += e * 16; } },
  preen: { d: 3.6, f(p, t) { const e = env(t, 3.6, 0.5, 0.5); p.headY += e * 82; p.headP += e * (22 + 6 * sin(t * 15)); p.headR += e * 14; p.wR += e * 30; p.lidU += e * 0.5; p.chestY += e * 14; p.jaw += e * 6 * max(0, sin(t * 15)); } },
  stretch: { d: 2.8, f(p, t) { const e = env(t, 2.8, 0.7, 0.6); p.wR += e * 104; p.wL += e * 104; p.bR -= e * 26; p.bL -= e * 26; p.squash += e * 0.08; p.headP -= e * 10; p.lidU += e * 0.6; p.jaw += e * 18; p.tail += e * 14; } },
  curious: { d: 2.0, f(p, t) { const e = env(t, 2, 0.16, 0.3); p.headR += e * 24; p.headY += e * -9; p.lidU -= e * 0.05; p.chestP += e * 5; } },
  catch: { d: 1.5, f(p, t) { const h = max(0, sin(PI * ease((t - 0.12) / 0.62))); p.y += h * 0.55; p.headP -= 20 * env(t, 0.9, 0.12, 0.3); p.eyeY += 0.6 * env(t, 0.7, 0.1, 0.2); p.wR += 92 * h; p.wL += 92 * h; p.squash += -0.14 * bump(t, 0.1, 0.06) - 0.14 * bump(t, 0.86, 0.07); p.lidL += 0.8 * env(t - 0.7, 0.8, 0.1, 0.2); } },
  hatch: { d: 2.4, f(p, t) { const e = env(t, 2.4, 0.1, 0.5); p.squash += 0.09 * bump(t, 0.35, 0.16); p.wR += e * 85; p.wL += e * 85; p.headP -= e * 9; p.jaw += e * 14 * max(0, sin(t * 9)); p.yaw += e * 8 * sin(t * 5); } },

  // ---------- dances: B is one beat; sound.js plays the same tempo ----------
  bhangra: { d: 7.68, f(p, t) { const e = env(t, 7.68, 0.25, 0.45); const b = t / 0.48; const s = sin(PI * b); const side = Math.floor(b / 4) % 2 ? -1 : 1; const hop = abs(s);
    p.y += e * 0.20 * hop; p.squash += e * -0.07 * cos(TAU * b); p.wR += e * (142 + 20 * sin(TAU * b)); p.wL += e * (142 - 20 * sin(TAU * b)); p.bR -= e * 22; p.bL -= e * 22; p.roll += e * 9 * side * (0.5 + 0.5 * hop); p.headR += e * -14 * side * cos(PI * b); p.yaw += e * 22 * side; p.stepR += e * 0.16 * max(0, s); p.stepL += e * 0.16 * max(0, -s); p.jaw += e * 10 * hop; p.lidL += e * (Math.floor(b / 8) % 2 ? 0.95 : 0); } },
  disco: { d: 7.68, f(p, t) { const e = env(t, 7.68, 0.25, 0.4); const b = t / 0.48; const k = Math.floor(b / 2) % 2 ? -1 : 1; const g = ease((b % 2) / 0.45); const up = g; // point high, then low across
    p.wR += e * (k > 0 ? 48 + 100 * up : 24); p.wL += e * (k < 0 ? 48 + 100 * up : 24); p.bR -= e * (k > 0 ? 24 : -10); p.bL -= e * (k < 0 ? 24 : -10); p.roll += e * k * (10 * up - 4); p.yaw += e * k * 16; p.headY += e * k * 20 * up; p.headP -= e * 12 * up; p.eyeX += e * k * 0.5; p.eyeY += e * 0.5 * up; p.x += e * k * 0.10; p.y += e * 0.07 * abs(sin(PI * b)); p.squash -= e * 0.05 * cos(TAU * b); p.tailY += e * 22 * sin(PI * b); } },
  ballet: { d: 8.0, f(p, t) { const e = env(t, 8, 0.7, 0.8); const tip = e * (0.10 + 0.02 * sin(t * 3)); p.y += tip; p.squash += e * 0.07; p.headP -= e * 7; const open = 0.5 - 0.5 * cos(t * TAU / 4); p.wR += e * (60 + 88 * open); p.wL += e * (60 + 88 * open); p.bR -= e * 12; p.bL -= e * 12; p.spin += 360 * ease((t - 1.6) / 1.7) + 720 * ease((t - 4.4) / 2.1); p.stepR += e * 0.22 * ease((t - 1.2) / 0.5) * ease((6.8 - t) / 0.5); p.headR += e * 9 * sin(t * TAU / 4); p.lidL += e * 0.9; } },
  moonwalk: { d: 7.2, f(p, t) { const e = env(t, 7.2, 0.4, 0.4); const b = t / 0.45; const leg = t < 3.6 ? 1 : -1; const u = (t % 3.6) / 3.6; p.yaw += e * 62 * leg; p.x += e * -leg * (-0.42 + 0.84 * ease(u)) * 1.0; p.pitch += e * 8; p.headP += e * (-4 + 7 * abs(sin(PI * b))); p.stepR += e * 0.12 * max(0, sin(PI * b)); p.stepL += e * 0.12 * max(0, -sin(PI * b)); p.wR += e * (22 + 22 * sin(PI * b)); p.wL += e * (22 - 22 * sin(PI * b)); p.bR += e * 18 * sin(PI * b); p.bL -= e * 18 * sin(PI * b); p.tail += e * 10; } },
  robot: { d: 7.2, f(p, t) { const e = env(t, 7.2, 0.15, 0.3); const n = Math.floor(t / 0.45) % 8; const P = [[0, 90, 0, 0, 0], [30, 90, 90, 0, 0], [30, 150, 30, 14, 0], [-30, 150, 30, -14, 0], [-30, 90, 90, 0, 14], [0, 30, 150, 0, 14], [0, 30, 150, 16, 0], [0, 90, 90, -16, 0]][n];
    p.yaw += e * P[0]; p.wR += e * P[1]; p.wL += e * P[2]; p.headR += e * P[3]; p.headY += e * -P[0] * 0.7; p.pitch += e * P[4]; p.squash -= e * 0.05 * bump(t % 0.45, 0.05, 0.05); p.bR -= e * 18; p.bL -= e * 18; p.lidU += e * (n % 4 === 3 ? 0.9 : 0.12); } },
  twist: { d: 7.2, f(p, t) { const e = env(t, 7.2, 0.25, 0.4); const b = t / 0.40; const s = sin(PI * b); const low = 0.5 - 0.5 * cos(t * TAU / 3.6); p.yaw += e * 30 * s; p.chestY -= e * 36 * s; p.headY -= e * 10 * s; p.y -= e * 0.13 * low; p.squash -= e * (0.10 * low); p.wR += e * (74 + 34 * s); p.wL += e * (74 - 34 * s); p.bR -= e * 16; p.bL -= e * 16; p.roll += e * 5 * s; p.lidL += e * 0.9 * (low > 0.5 ? 1 : 0); p.tailY += e * 30 * s; } },

  // ---------- little tricks ----------
  clap: { d: 2.8, f(p, t) { const e = env(t, 2.8, 0.2, 0.3); const c = 0.5 + 0.5 * cos(t * TAU / 0.34); p.wR += e * 82; p.wL += e * 82; p.bR += e * (20 + 42 * c); p.bL += e * (20 + 42 * c); p.lidL += e * 0.95; p.y += e * 0.06 * c; p.headP -= e * 6; p.jaw += e * 8; p.headR += e * 6 * sin(t * 5); } },
  kiss: { d: 2.6, f(p, t) { const a = env(t, 1.15, 0.3, 0.2); const o = env(t - 1.05, 1.4, 0.16, 0.5); p.wR += a * 104 + o * 112; p.bR += a * 74 - o * 26; p.headP += a * 7 - o * 5; p.headR += a * 9 - o * 12; p.lidL += a * 0.95; p.lidU += 0; p.jaw += o * 7; p.pitch += o * 5; p.eyeX += o * 0.2; } },
  peek: { d: 4.2, f(p, t) { const h = ease(t / 0.35) * ease((2.3 - t) / 0.16); const o = env(t - 2.2, 1.9, 0.12, 0.5); p.wR += h * 108 + o * 132; p.wL += h * 108 + o * 132; p.bR += h * 78 - o * 20; p.bL += h * 78 - o * 20; p.headP += h * 16 - o * 8; p.squash += -0.07 * h + 0.07 * o; p.lidU += h * 0.9; p.jaw += o * 20; p.y += o * 0.12 * abs(sin(t * 9)); p.headR += h * 4 * sin(t * 9); } },
  giggle: { d: 2.4, f(p, t) { const e = env(t, 2.4, 0.15, 0.4); const q = sin(t * 27); p.squash += e * 0.035 * q; p.headP += e * (6 + 3 * q); p.headR += e * 9 * sin(t * 4); p.wR += e * 62; p.wL += e * 62; p.bR += e * 58; p.bL += e * 58; p.lidL += e * 0.98; p.jaw += e * (8 + 5 * q); p.y += e * 0.015 * q; } },
  bow: { d: 2.4, f(p, t) { const e = env(t, 2.4, 0.6, 0.6); p.pitch += e * 26; p.chestP += e * 8; p.headP += e * 10; p.wR += e * 88; p.bR -= e * 36; p.wL += e * 40; p.bL += e * 66; p.lidU += e * 0.95; p.tail += e * 20; } },
  flip: { d: 1.7, f(p, t) { const u = ease((t - 0.36) / 0.78); const h = max(0, sin(PI * min(1, max(0, (t - 0.32) / 0.86)))); p.y += 0.62 * h; p.flip = 360 * u; p.squash += -0.20 * bump(t, 0.22, 0.10) - 0.18 * bump(t, 1.26, 0.08); p.wR += 40 * h; p.wL += 40 * h; p.lidL += 0.9 * env(t - 1.15, 0.55, 0.1, 0.2); p.stepR += 0.12 * h; p.stepL += 0.12 * h; } },
  sneeze: { d: 2.4, f(p, t) { const a = ease(t / 1.05) * ease((1.22 - t) / 0.10); const o = bump(t, 1.34, 0.12); p.headP += -20 * a + 34 * o; p.lidU += 0.75 * a + 0.9 * o; p.jaw += 15 * a + 12 * o; p.squash += 0.07 * a - 0.10 * o; p.pitch += 14 * o; p.wR += 60 * o; p.wL += 60 * o; p.headR += 10 * env(t - 1.6, 0.8, 0.2, 0.2) * sin(t * 26); } },
  yawn: { d: 3.0, f(p, t) { const e = env(t, 3, 0.9, 0.7); p.jaw += e * 30; p.lidU += e * 0.95; p.headP -= e * 15; p.squash += e * 0.05; p.wR += e * 66; p.bR += e * 64; p.headR += e * 7; } },
  wiggle: { d: 2.6, f(p, t) { const e = env(t, 2.6, 0.2, 0.3); const s = sin(t * 19); p.yaw += e * 150 * ease(t / 0.45) * ease((2.6 - t) / 0.45); p.headY += e * -62 * ease(t / 0.6) * ease((2.4 - t) / 0.4); p.roll += e * 9 * s; p.tailY += e * 34 * s; p.tail += e * 16; p.squash -= e * 0.05; p.wR += e * 26; p.wL += e * 26; p.lidL += e * 0.6; } },
};

/**
 * What he feels. Each is a little performance with a beginning, a middle and an end, not a face held still: something
 * lands on him, his eyes react first, then the brows and lids, then the body follows. t is seconds since it began.
 * browA and lidT: > 0 worried, < 0 cross. puff: hair on end (> 0) or flat (< 0). cheek: how far a smile lifts them.
 */
const on = (t, a, b = 0.3) => ease((t - a) / b); // 0 before a, 1 after
const held = (t, a, b, i = 0.25, o = 0.3) => ease((t - a) / i) * ease((b - t) / o);
const shake = (t, hz, seed = 0) => sin(t * hz) * 0.6 + sin(t * hz * 1.73 + seed) * 0.4; // never quite regular
export const MOODS = {
  happy: { d: 6.4, f(p, t) { const smile = on(t, 0.15, 0.4); const eyes = max(held(t, 0.5, 2.5), held(t, 3.6, 5.5)); const hop = held(t, 0.5, 1.7, 0.1, 0.2) + held(t, 3.6, 4.6, 0.1, 0.2);
    p.cheek += smile; p.lidL += 0.22 * smile + 0.74 * eyes; p.brow += 0.9 * smile; p.browY += 0.6 + 0.6 * eyes; p.jaw += 7 * smile + 4 * eyes * abs(sin(t * 7)); p.headR += 8 * sin(t * 1.9) * smile; p.headP -= 5 * eyes; p.flush += 0.35 * smile; p.pupil += 0.14; p.tailY += 13 * sin(t * 9) * eyes; p.y += 0.07 * abs(sin(t * 8)) * hop; p.squash += 0.03 * sin(t * 16) * hop; p.wR += 22 * hop; p.wL += 22 * hop; p.chestP += 1.2 * sin(t * 3); } },
  excited: { d: 6, f(p, t) { const gasp = held(t, 0, 0.55, 0.12, 0.2); const go = on(t, 0.5, 0.2); const b = abs(sin(t * 8.6));
    p.pupil += 0.30; p.lidU -= 0.08; p.brow += 1; p.browY += 1.3 + 0.7 * gasp; p.jaw += 26 * gasp + go * (17 + 6 * sin(t * 13)); p.cheek += 0.8 * go; p.y += go * 0.15 * b; p.squash += 0.08 * gasp + go * 0.05 * cos(t * 17.2); p.wR += 30 * gasp + go * (54 + 34 * sin(t * 26)); p.wL += 30 * gasp + go * (54 + 34 * sin(t * 26 + 0.4)); p.bR -= 10 * go; p.bL -= 10 * go; p.headR += go * 8 * sin(t * 4.3); p.headY += go * 9 * sin(t * 3.1); p.tailY += go * 26 * sin(t * 17); p.flush += 0.4 * go; p.puff += 0.25 * go; p.stepR += go * 0.07 * max(0, sin(t * 17)); p.stepL += go * 0.07 * max(0, -sin(t * 17)); } },
  love: { d: 7, f(p, t) { const see = held(t, 0, 0.9, 0.2, 0.3); const melt = on(t, 0.8, 0.7); const beat = max(0, sin(t * 7.2)) ** 3; const sigh = held(t, 3.4, 5.4, 0.9, 0.9);
    p.pupil += 0.30 * see + 0.10 * melt + 0.07 * beat * melt; p.heart += on(t, 0.75, 0.3) * ease((6.6 - t) / 0.4); p.lidU += 0.05 * melt; p.lidL += 0.16 * melt; p.cheek += 0.9 * melt; p.flush += 0.95 * melt; p.brow += 1; p.browY += 1.1 * see + 0.8 * melt; p.browA += 13 * melt; p.lidT += 6 * melt; p.headR += melt * 13 * sin(t * 1.5); p.headP -= 6 * melt + 5 * sigh; p.jaw += 9 * see + 5 * melt + 8 * sigh; p.wR += 60 * melt; p.wL += 60 * melt; p.bR += 62 * melt; p.bL += 62 * melt; p.squash += 0.035 * beat * melt + 0.05 * sigh; p.chestP -= 4 * sigh; p.roll += 6 * melt * sin(t * 1.5); p.y += 0.02 * beat * melt; } },
  shy: { d: 6.8, f(p, t) { const dart = held(t, 0, 0.5, 0.08, 0.15); const hide = on(t, 0.4, 0.5); const peek = held(t, 2.4, 3.5, 0.3, 0.12) + held(t, 5.0, 6.4, 0.35, 0.3); const c = hide * (1 - 0.65 * peek);
    p.eyeX += 0.5 * dart + c * 0.85 - 0.75 * peek; p.eyeY += -0.55 * c + 0.45 * peek; p.pupil += 0.10 + 0.14 * peek; p.flush += on(t, 0.3, 1.1); p.headP += 19 * c + 6 * peek; p.headY += -26 * c + 4 * peek; p.headR += 11 * c + 12 * peek; p.lidU += 0.30 * c; p.lidL += 0.12 * hide; p.brow += hide; p.browA += 19 * hide; p.lidT += 10 * hide; p.browY += 0.3 + 0.8 * peek; p.cheek += 0.55 * hide; p.jaw += 4 * peek; p.wR += 84 * c + 40 * peek; p.wL += 84 * c + 40 * peek; p.bR += 74 * hide; p.bL += 74 * hide; p.roll += hide * 4 * sin(t * 2.4); p.stepR += 0.05 * hide * max(0, sin(t * 5.5)); p.squash -= 0.03 * c; p.tailY += 10 * hide * sin(t * 5.5); } },
  surprised: { d: 4.4, f(p, t) { const hit = exp(-t * 3.2) * on(t, 0, 0.05); const wide = held(t, 0, 2.6, 0.06, 0.6); const relax = held(t, 2.5, 4.4, 0.5, 0.4);
    p.pupil -= 0.52 * wide - 0.16 * relax; p.lidU -= 0.14 * wide; p.lidL -= 0.12 * wide; p.brow += 1; p.browY += 2.3 * wide + 0.6 * relax; p.jaw += 36 * wide * (0.8 + 0.2 * exp(-t)) + 5 * relax; p.y += 0.36 * max(0, sin(min(PI, t * 7.5))); p.squash += 0.15 * hit + 0.05 * wide; p.headP -= 14 * wide; p.pitch -= 7 * hit; p.wR += 66 * wide; p.wL += 66 * wide; p.bR -= 14 * wide; p.bL -= 14 * wide; p.puff += 0.75 * wide; p.x += 0.006 * shake(t, 48) * wide; p.headR += 13 * relax; p.lidL += 0.2 * relax; p.cheek += 0.5 * relax; } },
  pouty: { d: 7.6, f(p, t) { const glare = held(t, 0.1, 1.5, 0.25, 0.25); const turn = on(t, 1.35, 0.4) * ease((7.2 - t) / 0.5); const peek = held(t, 3.5, 4.3, 0.12, 0.10) + held(t, 5.6, 6.3, 0.12, 0.1); const huff = held(t, 1.0, 1.7, 0.4, 0.12) + held(t, 4.6, 5.3, 0.4, 0.12); const stamp = held(t, 2.1, 3.0, 0.05, 0.1);
    p.brow += 1; p.browA -= 26 * glare + 22 * turn; p.lidT -= 15 * glare + 11 * turn; p.browY -= 1.1; p.lidU += 0.26 * glare + 0.20 * turn; p.pupil -= 0.10 * glare; p.headY += 48 * turn * (1 - 0.18 * peek); p.headP += 5 * glare - 9 * turn; p.headR -= 4 * turn; p.eyeX += -0.95 * peek + 0.35 * turn * (1 - peek); p.chestY += 13 * turn; p.squash += 0.075 * huff + 0.02; p.puff += 0.45 * huff + 0.15; p.cheek += 1.1 * huff; p.flush += 0.55; p.jaw += 4 * (huff > 0.8 ? 1 : 0); p.wR += 46 * turn; p.wL += 46 * turn; p.bR += 72 * turn; p.bL += 72 * turn; p.stepL += stamp * 0.16 * max(0, sin(t * 14)); p.y += stamp * 0.02 * abs(sin(t * 14)); p.tail += 10 * turn; } },
  teary: { d: 8.6, f(p, t) { const well = on(t, 0.5, 1.6) * ease((8.3 - t) / 0.8); const hold = held(t, 0.9, 2.7, 0.5, 0.3); const cry = held(t, 2.5, 7.4, 0.5, 0.8); const sob = cry * (held(t % 1.5, 0, 0.5, 0.06, 0.32) * 1); const sniff = held(t, 7.3, 8.3, 0.2, 0.3);
    p.tear += well; p.pupil += 0.24 * well; p.brow += on(t, 0.2, 0.5); p.browA += 31 * on(t, 0.3, 0.7) * ease((8.4 - t) / 0.5); p.lidT += 15 * on(t, 0.3, 0.7); p.browY += 0.8 + 0.5 * sob; p.lidU += 0.10 + 0.10 * cry + 0.34 * sob * (t % 3 < 1.5 ? 1 : 0.3); p.lidL += 0.10 * well + 0.05 * shake(t, 21) * well; p.jaw += (hold * 2.4 + cry * 5) * (0.5 + 0.5 * shake(t, 26, 1)) + 13 * sob; p.headP += 4 * hold + 7 * cry - 11 * sob - 8 * sniff; p.headR += 7 * cry * sin(t * 0.9); p.headY += 3 * shake(t, 9) * cry; p.squash -= 0.055 * on(t, 0.4, 1) - 0.055 * sob; p.chestP += 7 * cry - 7 * sob; p.wR += -3 + 9 * sob; p.wL += -3 + 9 * sob; p.puff -= 0.35 * well; p.flush += 0.42 * cry; p.eyeY += 0.35 * hold - 0.4 * cry; p.tail -= 14 * well; } },
  proud: { d: 6, f(p, t) { const fill = on(t, 0.1, 0.9) * ease((5.8 - t) / 0.6); const side = held(t, 1.6, 2.9, 0.3, 0.3); const other = held(t, 3.3, 4.6, 0.3, 0.3);
    p.chestP -= 13 * fill; p.squash += 0.095 * fill + 0.01 * sin(t * 2.4); p.puff += 0.30 * fill; p.headP -= 11 * fill; p.lidU += 0.30 * fill; p.lidL += 0.30 * fill + 0.5 * held(t, 4.7, 5.6, 0.2, 0.2); p.cheek += 0.7 * fill; p.brow += 1; p.browY += 1.0 * fill + 0.8 * side; p.browA -= 5 * fill; p.wR += 58 * fill; p.wL += 58 * fill; p.bR -= 40 * fill; p.bL -= 40 * fill; p.headY += 27 * side - 27 * other; p.headR += 5 * side - 5 * other; p.eyeX += -0.5 * side + 0.5 * other; p.tail += 20 * fill; p.tailY += 8 * sin(t * 5) * fill; p.flush += 0.3 * fill; } },
  laughing: { d: 5.6, f(p, t) { const try_ = held(t, 0, 0.7, 0.15, 0.1); const e = on(t, 0.6, 0.12) * ease((5.3 - t) / 0.7); const breath = held(t, 2.6, 3.1, 0.1, 0.15); const k = e * (1 - breath); const q = sin(t * 27);
    p.cheek += 1.1 * try_ + 1.2 * k + 0.5 * breath; p.lidL += 0.4 * try_ + 1.0 * k; p.squash += 0.03 * try_ * sin(t * 40) + 0.045 * q * k + 0.06 * breath; p.jaw += 30 * k * (0.7 + 0.3 * q) + 20 * breath; p.headP += 7 * try_ + k * (-13 * cos(t * 2.1) + 5 * q) - 8 * breath; p.headR += 6 * k * sin(t * 3.4); p.pitch += 9 * k * sin(t * 2.1); p.brow += 1; p.browY += 1.3 * k + 0.4; p.browA += 9 * k; p.wR += k * 74 + try_ * 88; p.wL += k * 74 + try_ * 88; p.bR += k * 66 + try_ * 70; p.bL += k * 66 + try_ * 70; p.flush += 0.35 + 0.45 * k; p.roll += 6 * k * sin(t * 3.4); p.tear += 0.55 * held(t, 3.2, 5.2, 0.8, 0.3); p.y += 0.02 * k * abs(q); } },
  sleepy: { d: 8, f(p, t) { const drift = ease((t % 4) / 3.1) * (t % 4 < 3.35 ? 1 : 0); const jerk = held(t % 4, 3.35, 3.9, 0.06, 0.3) * on(t, 0.5); const rub = held(t, 0.4, 0.1);
    p.lidU += 0.46 + 0.46 * drift - 0.48 * jerk + 0.05 * sin(t * 1.3); p.lidL += 0.10; p.headP += 25 * drift - 7 * jerk; p.headR += 11 * drift; p.brow += 0.6 + 0.4 * jerk; p.browA += 10; p.browY += -0.4 * drift + 1.6 * jerk; p.lidT += 5; p.squash += -0.035 + 0.02 * sin(t * 1.5); p.roll += 3.5 * drift; p.pupil -= 0.08 - 0.2 * jerk; p.wR -= 4; p.wL -= 4; p.jaw += 5 * drift + 0 * rub; p.eyeY -= 0.35 * drift; p.puff += 0.12; } },
  scared: { d: 5.6, f(p, t) { const jolt = exp(-t * 4) * on(t, 0, 0.04); const f = on(t, 0.1, 0.3) * ease((5.2 - t) / 0.7); const look = t < 1.6 ? 0 : t < 2.7 ? 1 : t < 3.8 ? -1 : 0; const gulp = held(t, 4.0, 4.5, 0.12, 0.2);
    p.puff += 1.0 * f + 0.5 * jolt; p.pupil -= 0.46 * f; p.lidU -= 0.10 * f; p.lidL -= 0.05 * f; p.brow += 1; p.browA += 28 * f; p.browY += 1.8 * f; p.lidT += 9 * f; p.squash += 0.12 * jolt - 0.12 * f; p.y += 0.22 * jolt; p.x += f * 0.012 * shake(t, 66); p.headR += f * 1.4 * shake(t, 58, 2); p.headP += 11 * f + 6 * gulp; p.eyeX += 0.85 * look * f; p.headY += 21 * look * f; p.jaw += f * (4 + 3.5 * shake(t, 60, 3)) + 5 * gulp; p.wR += 100 * f; p.wL += 100 * f; p.bR += 78 * f; p.bL += 78 * f; p.chestP += f * 1.6 * sin(t * 15); p.tail -= 18 * f; p.flush -= 0.2 * f; } },
};

export class Motion {
  constructor(bird, { random = Math.random } = {}) {
    this.b = bird; this.rnd = random; this.t = 0; this.pos = {}; this.vel = {}; const z = zero(); for (const k in JOINTS) { this.pos[k] = z[k]; this.vel[k] = 0; }
    this.move = null; this.queue = []; this.asleep = 0; this.wantSleep = false; this.petting = 0; this.petTo = 0; this.look = { x: 0, y: 0, on: 0 }; this.blinkAt = 1.6; this.blinkT = 9; this.head = { y: 0, p: 0, r: 0, at: 0 };
    this.trail = { y: 0, vx: 0, x: 0 }; this.crest = 0; this.crestV = 0; this.wet = 0; this.flap = 0; this.onMove = null; this.nextIdle = 5; this.still = false; this.mood = null; this.moodT = 0; this.moodV = 0; this.onMood = null;
    this.side = 1; this.hear = 0; this.hearV = 0; this.saying = 0; this.sayTo = 0; this.sayV = 0; this.blue = 0; this.blueV = 0; this.cross = 0; this.crossV = 0; // listening, talking, hurt feelings
  }
  play(id) { if (!MOVES[id]) return; if (this.wantSleep) this.wantSleep = false; if (this.move && this.move.id === id && this.move.t < 0.4) return; this.move = { id, t: 0 }; this.nextIdle = 6 + this.rnd() * 5; }
  /** Feel something for a while, then get over it. */
  feel(id) { if (id && !MOODS[id]) return; this.mood = id || null; this.moodT = 0; this.onMood?.(this.mood); }
  /** Somebody is talking to him: he leans in with a wing behind his ear. */
  listen(on) { this.hear = on ? 1 : 0; }
  /** He is talking: `level` 0..1 is how far the beak is open this moment, null when he has finished. */
  say(level) { this.sayTo = level === null ? 0 : 1; this.saying = level || 0; }
  /** Smacked from the left (-1) or the right (1). */
  hit(side) { this.side = side; if (this.move?.id === 'ouch') this.move = null; this.play('ouch'); }
  /** Telling somebody off. */
  angry(on) { this.cross = on ? 1 : 0; }
  /** How hurt his feelings are, 0..1. It stays until someone is kind. */
  sad(v) { this.blue = v; }
  sleep(on) { this.wantSleep = on; if (on) this.move = null; }
  pet(on) { this.petTo = on ? 1 : 0; }
  lookAt(x, y, on = 1) { this.look.x = x; this.look.y = y; this.look.on = on; }

  #idle(p, dt) {
    if (this.film) return; const t = this.t; const br = sin(t * 2.3); p.squash += 0.012 * br; p.chestP += 0.9 * br; p.wR += 1.6 * br; p.wL += 1.6 * br; p.x += 0.012 * sin(t * 0.8); p.roll += 1.2 * sin(t * 0.8); p.tail += 3 * sin(t * 1.3);
    // birds hold the head still, then snap it somewhere new
    if (t > this.head.at) { const r = this.rnd; this.head = { y: (r() - 0.5) * 34, p: (r() - 0.55) * 11, r: (r() - 0.5) * (r() > 0.65 ? 34 : 12), at: t + 0.7 + r() * 2.3 }; }
    const on = this.look.on; const free = 1 - on;
    p.headY += this.head.y * free + this.look.x * 34 * on; p.headP += this.head.p * free - this.look.y * 20 * on; p.headR += this.head.r * (free * 0.9 + 0.12); p.eyeX += this.head.y * 0.010 * free + this.look.x * 0.75 * on; p.eyeY += this.look.y * 0.6 * on; p.chestY += p.headY * 0.16;
    this.blinkT += dt; if (t > this.blinkAt) { this.blinkT = 0; this.blinkAt = t + (this.rnd() < 0.18 ? 0.28 : 1.8 + this.rnd() * 3.2); } p.lidU += bump(this.blinkT, 0.07, 0.05) * 1.05;
    // eyes are never perfectly still: tiny quick jumps, and pupils that breathe
    if (t > (this.sacAt || 0)) { this.sacAt = t + 0.25 + this.rnd() * 1.1; this.sac = { x: (this.rnd() - 0.5) * 0.13, y: (this.rnd() - 0.5) * 0.09 }; } p.eyeX += this.sac.x; p.eyeY += this.sac.y; p.pupil += 0.03 * sin(t * 0.9) + 0.02 * sin(t * 2.3);
    if (!this.move && !this.mood && !this.wantSleep && this.petting < 0.2 && !this.still && !this.hear && !this.sayTo && !this.blue && !this.cross) { this.nextIdle -= dt; if (this.nextIdle < 0) { const l = ['curious', 'preen', 'stretch', 'hop', 'curious', 'sing', 'yawn', 'giggle', 'wiggle', 'sneeze']; this.play(l[Math.floor(this.rnd() * l.length)]); } }
  }

  step(dt) {
    dt = min(dt, 0.05); this.t += dt; const p = zero(); p.spin = 0; p.flip = 0; p.side = this.side; this.#idle(p, dt);
    // the feeling fades in and out by itself; a dance or a nap is stronger than it
    if (this.mood) { this.moodT += dt; if (this.moodT > MOODS[this.mood].d) { this.lastMood = this.mood; this.lastT = this.moodT; this.mood = null; this.onMood?.(null); } }
    const want = (this.mood ? 1 : 0) * (this.move ? 0.35 : 1) * (1 - this.asleep); this.moodV += (want - this.moodV) * min(1, dt * 7); const show = this.mood || this.lastMood;
    if (show && this.moodV > 0.01) { this.lastT = this.mood ? this.moodT : this.lastT + dt; const m = zero(); const o = zero(); MOODS[show].f(m, this.lastT); for (const k in JOINTS) p[k] += (m[k] - o[k]) * this.moodV; if (this.mood) this.lastMood = this.mood; } this.film?.(p, this.t);
    if (this.move) { this.move.t += dt; const m = MOVES[this.move.id]; if (this.move.t >= m.d) { const id = this.move.id; this.move = null; this.onMove?.(id); } else m.f(p, this.move.t); }
    this.petting += (this.petTo - this.petting) * min(1, dt * 7); const pt = this.petting; if (pt > 0.01) { p.lidL += pt * 0.9; p.headR += pt * (this.look.x * -16 + 5 * sin(this.t * 4)); p.headP -= pt * 4; p.squash -= pt * 0.035; p.wR += pt * 9; p.wL += pt * 9; p.tailY += pt * 14 * sin(this.t * 7); p.jaw += pt * 3 * abs(sin(this.t * 5)); }
    // hurt: everything hangs a little, the eyes shine. Listening and talking go on top.
    const near = (k, to, r) => { this[k] += (to - this[k]) * min(1, dt * r); return this[k]; }; const bl = near('blueV', this.blue * (this.mood ? 0.4 : 1) * (1 - pt) * (1 - 0.8 * this.cross), 3); const T = this.t;
    if (bl > 0.01) { p.headP += bl * 15; p.headR += bl * 6 * sin(T * 0.7); p.lidU += bl * 0.20; p.lidT += bl * 13; p.brow += bl; p.browA += bl * 27; p.browY += bl * 0.5; p.tear += bl * 0.62; p.pupil += bl * 0.16; p.squash -= bl * 0.045; p.wR -= bl * 4; p.wL -= bl * 4; p.tail -= bl * 13; p.puff -= bl * 0.25; p.jaw += bl * 3 * max(0, sin(T * 9)) * (sin(T * 1.1) > 0.6 ? 1 : 0); p.eyeY -= bl * 0.25; }
    const hv = near('hearV', this.hear * (this.move ? 0.2 : 1) * (1 - this.sayV) * (1 - 0.85 * this.blue), 9);
    if (hv > 0.01) { const k = 1 - hv * 0.75; p.headY = p.headY * k - hv * 6; p.headR = p.headR * k + hv * (15 + 2.5 * sin(T * 2.1)); p.headP = p.headP * k + hv * 2; p.chestP += hv * 4; p.wR += hv * (138 + 5 * sin(T * 4.2)); p.bR -= hv * 32; p.lidU -= hv * 0.07; p.pupil += hv * 0.17; p.brow += hv; p.browY += hv * (1.2 + 0.4 * sin(T * 2.6)); p.cheek += hv * 0.45; p.tailY += hv * 7 * sin(T * 4); }
    const sv = near('sayV', this.sayTo, 12);
    if (sv > 0.01) { const l = this.saying; const k = 1 - sv * 0.8; p.headY = p.headY * k + sv * 9 * sin(T * 1.9); p.headR = p.headR * k + sv * 7 * sin(T * 2.7 + 1); p.headP = p.headP * k + sv * (3 - 11 * l); p.jaw += sv * 48 * l; p.squash += sv * 0.05 * l; p.y += sv * 0.035 * l; p.lidL += sv * 0.16 * l; p.cheek += sv * 0.6; p.brow += sv; p.browY += sv * (0.5 + 1.3 * l); p.wR += sv * (16 + 34 * l); p.wL += sv * (16 + 34 * l); p.pupil += sv * 0.12; p.tailY += sv * 10 * sin(T * 6); p.flush += sv * 0.25; }
    const cv = near('crossV', this.cross * (1 - pt), 8); // brows down, chest out, a wing jabbing the air, a foot stamping
    if (cv > 0.01) { const jab = max(0, sin(T * 7.4)); p.brow += cv; p.browA -= cv * 34; p.lidT -= cv * 17; p.browY -= cv * 1.7; p.lidU += cv * 0.13; p.lidL -= cv * 0.1; p.pupil -= cv * 0.24; p.puff += cv * 0.55; p.flush += cv * 0.75; p.cheek -= cv * 0.5; p.chestP -= cv * 4; p.pitch += cv * 7; p.headP += cv * (3 + 5 * jab); p.headR += cv * 5 * sin(T * 3.7); p.squash += cv * 0.04; p.wR += cv * (58 + 34 * jab); p.bR += cv * 22; p.wL += cv * 30; p.bL += cv * 46; p.stepL += cv * 0.13 * max(0, sin(T * 7.4 + 1)); p.tail += cv * 14; }
    this.asleep += ((this.wantSleep ? 1 : 0) - this.asleep) * min(1, dt * 1.6); const s = this.asleep;
    if (s > 0.01) { const br = sin(this.t * 1.25); for (const k of ['headY', 'headP', 'headR', 'eyeX', 'eyeY', 'chestY']) p[k] *= 1 - s; p.lidU += s * 1.1; p.y -= s * 0.13; p.squash += s * (-0.05 + 0.022 * br); p.headY += s * 30; p.headP += s * (17 + 2 * br); p.headR += s * 13; p.wR += s * (4 + 2 * br); p.wL += s * (4 + 2 * br); p.tail -= s * 12; }
    // springs, in small steps so a slow phone never makes them explode
    const n = max(1, Math.ceil(dt / 0.008)); const h = dt / n; const { pos, vel } = this;
    for (let i = 0; i < n; i++) for (const k in JOINTS) { const [st, da] = JOINTS[k]; vel[k] += ((p[k] - pos[k]) * st - vel[k] * da) * h; pos[k] += vel[k] * h; }
if (this.still) for (const k in JOINTS) { pos[k] = p[k]; vel[k] = 0; }
    for (let i = 0; i < n; i++) { const f = -vel.y * 26 - vel.headP * 0.10; this.crestV += ((f - this.crest) * 130 - this.crestV * 8) * h; this.crest += this.crestV * h; }
    this.flap += p.fast * dt * (p.flapRate || 62); this.#apply(pos, vel, p);
  }

  /** Tears let go of the lid one at a time, run down the cheek, hang, and fall. */
  #tears(w) {
    const dt = min(0.05, this.t - (this.tearT ?? this.t)); this.tearT = this.t; const b = this.b; b.coat.uTrail.value += ((w > 0.75 ? 1 : 0) - b.coat.uTrail.value) * min(1, dt * (w > 0.75 ? 0.8 : 0.25));
    this.tearNext = w > 0.82 ? (this.tearNext ?? 0.4) - dt : null;
    for (const d of b.drops) {
      if (d.t < 0) { if (this.tearNext !== null && this.tearNext <= 0) { d.t = 0; d.k = 0.75 + this.rnd() * 0.5; this.tearNext = 0.55 + this.rnd() * 0.6; } else { d.m.visible = false; continue; } }
      d.t += dt * d.k; const u = d.t < 0.5 ? 0 : min(1, ((d.t - 0.5) / 1.5) ** 1.6); b.tearAt(d, u); const born = ease(d.t / 0.45); d.m.scale.multiplyScalar(born * (u > 0.93 ? max(0, (1 - u) / 0.07) * 0.5 + 0.5 : 1)); d.m.visible = b.stage !== 'egg'; if (u >= 1) { d.t = -1; d.m.visible = false; this.onDrop?.(d.s); }
    }
  }

  #apply(q, v, p) {
    const b = this.b.bones; const R = (n, x, y, z) => b[n].rotation.set(x * D, y * D, z * D); const u = (n) => b[n].userData.rest;
    const size = this.b.size || 1; const yy = q.y; b.root.position.set(u('root').x + q.x, u('root').y, u('root').z + q.z); b.root.rotation.y = (q.yaw + p.spin) * D; b.root.rotation.x = 0;
    if (p.flip) { const a = p.flip * D; const c = 1.45 * size; b.root.rotation.set(a, 0, 0); b.root.position.y += c * (1 - cos(a)); b.root.position.z -= c * sin(a); }
    const low = min(0, yy); const sq = max(0.75, min(1.25, q.squash));
    b.hips.position.set(u('hips').x, u('hips').y + max(0, yy) + low + (sq - 1) * 0.5, u('hips').z); b.hips.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)); R('hips', q.pitch, 0, q.roll);
    R('chest', q.chestP, q.chestY, -q.roll * 0.3); R('neck', q.headP * 0.35 - q.pitch * 0.25, q.headY * 0.35, q.headR * 0.3); R('head', q.headP * 0.65 - q.pitch * 0.35, q.headY * 0.65, q.headR * 0.7 - q.roll * 0.4);
    R('jaw', max(0, q.jaw), 0, 0);
    for (const [s, k] of [['R', 1], ['L', -1]]) {
      let a = q[`w${s}`]; const back = q[`b${s}`]; const vel = v[`w${s}`]; const lag = max(-26, min(26, -vel * 0.035)); if (p.fast > 0) { const f = sin(this.flap); a = a * (1 - p.fast) + p.fast * (22 + 46 * f); }
      const fold = max(0, min(1, (-a - 20) / 46));
      b[`sh${s}`].position.set(u(`sh${s}`).x + k * (0.07 + 0.05 * fold), u(`sh${s}`).y - 0.03 * fold, u(`sh${s}`).z + 0.16 * fold); b[`sh${s}`].rotation.set(0, k * (back * 0.6 + fold * 4) * D, k * a * D); b[`el${s}`].rotation.set(0, k * fold * 14 * D, k * (lag * 0.7 - fold * 7 + (p.fast ? -14 * cos(this.flap) * p.fast : 0)) * D); b[`wr${s}`].rotation.set(0, k * fold * 12 * D, k * (lag - fold * 6 + (p.fast ? -20 * cos(this.flap - 0.5) * p.fast : 0)) * D);
      const lift = q[`step${s}`] + max(0, yy) * 0.94; b[`foot${s}`].position.set(u(`foot${s}`).x, u(`foot${s}`).y + lift, u(`foot${s}`).z - max(0, yy) * 0.06); b[`foot${s}`].rotation.x = min(46, max(0, yy) * 95) * D;
    }
    R('tail0', -q.tail - 8 - v.y * 6, q.tailY, 0); R('tail1', -q.tail * 0.4 - v.y * 9, q.tailY * 0.6, 0);
    const sw = v.headR * 0.045; for (let i = 0; i < 5; i++) { const o = 1 + i * 0.13; const w = 2.4 * sin(this.t * 1.7 + i * 1.3); b[`crest${i}a`].rotation.set((this.crest * 0.5 * o + w * 0.5) * D, 0, sw * o * D); b[`crest${i}b`].rotation.set((this.crest * 1.0 * o + w) * D, 0, sw * 1.8 * o * D); }
    const cl = (x) => min(1, max(0, x)); const up = cl(q.lidU); const lo = cl(q.lidL);
    for (const l of this.b.lids) { const u2 = max(up, lo * 0.36); l.up.rotation.x = (-72 + 142 * u2) * D; l.lo.rotation.x = (62 - 86 * lo * (1 - up)) * D; l.up.rotation.z = -l.s * q.lidT * D * (1 - 0.6 * lo); l.up.visible = true; l.lo.visible = lo > 0.06; l.rim2.visible = lo > 0.55; const shut = max(up, lo); l.eye.scale.z = 0.165 - 0.075 * shut; l.eye.position.z = 0.665 + 0.012 * shut; }
    const face = this.b; face.eyes.pupil.value = 1 + q.pupil; face.eyes.heart.value = cl(q.heart); face.eyes.shine.value = 1 + 0.2 * cl(q.tear); face.eyes.tear.value = cl(q.tear); face.eyes.t.value = this.t; face.coat.uCheek.value = max(-0.3, min(1.4, q.cheek)); face.coat.uPuff.value = max(-0.5, min(1.4, q.puff));
    this.#tears(cl(q.tear)); face.coat.uFlush.value = max(0, min(1.1, q.flush));
    const bw = cl(q.brow); for (const o of face.brows) { o.g.visible = bw > 0.06 && face.stage !== 'egg'; o.g.scale.set(0.5 + 0.5 * bw, bw, bw); o.g.rotation.z = -o.s * q.browA * D; o.g.position.y = o.y + q.browY * 0.040 + (q.browA < 0 ? 0.0012 * q.browA : 0); }
    this.b.eyes.look.value.set(max(-1, min(1, q.eyeX)), max(-1, min(1, q.eyeY)), 0);
    const wd = this.b.wind; wd.x += ((-(v.x * 0.10 + v.roll * 0.004 + v.yaw * 0.004)) - wd.x) * 0.25; wd.y += ((-v.y * 0.13 + 0.03 * sin(this.t * 1.9)) - wd.y) * 0.25; wd.z += ((0.05 * sin(this.t * 1.3)) - wd.z) * 0.25; for (const k of ['x', 'y', 'z']) wd[k] = max(-0.7, min(0.7, wd[k]));
    const c = this.b.coat; c.uWet.value += ((this.wet) - c.uWet.value) * 0.05; this.size = size;
  }
}
