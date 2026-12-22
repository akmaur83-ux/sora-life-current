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
  wR: [190, 16], wL: [190, 16], bR: [150, 15], bL: [150, 15], tail: [90, 9], tailY: [80, 9], stepR: [240, 22], stepL: [240, 22] };

const REST_WING = -60;
const zero = () => { const o = {}; for (const k in JOINTS) o[k] = 0; o.squash = 1; o.wR = REST_WING; o.wL = REST_WING; o.bR = 18; o.bL = 18; o.fast = 0; return o; };

/** What he can do: seconds long, and what it adds to the pose. t runs 0..d. */
export const MOVES = {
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
};

export class Motion {
  constructor(bird, { random = Math.random } = {}) {
    this.b = bird; this.rnd = random; this.t = 0; this.pos = {}; this.vel = {}; const z = zero(); for (const k in JOINTS) { this.pos[k] = z[k]; this.vel[k] = 0; }
    this.move = null; this.queue = []; this.asleep = 0; this.wantSleep = false; this.petting = 0; this.petTo = 0; this.look = { x: 0, y: 0, on: 0 }; this.blinkAt = 1.6; this.blinkT = 9; this.head = { y: 0, p: 0, r: 0, at: 0 };
    this.trail = { y: 0, vx: 0, x: 0 }; this.crest = 0; this.crestV = 0; this.wet = 0; this.flap = 0; this.onMove = null; this.nextIdle = 5; this.still = false;
  }
  play(id) { if (!MOVES[id]) return; if (this.wantSleep) this.wantSleep = false; if (this.move && this.move.id === id && this.move.t < 0.4) return; this.move = { id, t: 0 }; this.nextIdle = 6 + this.rnd() * 5; }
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
    if (!this.move && !this.wantSleep && this.petting < 0.2 && !this.still) { this.nextIdle -= dt; if (this.nextIdle < 0) { const l = ['curious', 'preen', 'stretch', 'hop', 'curious', 'sing']; this.play(l[Math.floor(this.rnd() * l.length)]); } }
  }

  step(dt) {
    dt = min(dt, 0.05); this.t += dt; const p = zero(); p.spin = 0; this.#idle(p, dt); this.film?.(p, this.t);
    if (this.move) { this.move.t += dt; const m = MOVES[this.move.id]; if (this.move.t >= m.d) { const id = this.move.id; this.move = null; this.onMove?.(id); } else m.f(p, this.move.t); }
    this.petting += (this.petTo - this.petting) * min(1, dt * 7); const pt = this.petting; if (pt > 0.01) { p.lidL += pt * 0.9; p.headR += pt * (this.look.x * -16 + 5 * sin(this.t * 4)); p.headP -= pt * 4; p.squash -= pt * 0.035; p.wR += pt * 9; p.wL += pt * 9; p.tailY += pt * 14 * sin(this.t * 7); p.jaw += pt * 3 * abs(sin(this.t * 5)); }
    this.asleep += ((this.wantSleep ? 1 : 0) - this.asleep) * min(1, dt * 1.6); const s = this.asleep;
    if (s > 0.01) { const br = sin(this.t * 1.25); for (const k of ['headY', 'headP', 'headR', 'eyeX', 'eyeY', 'chestY']) p[k] *= 1 - s; p.lidU += s * 1.1; p.y -= s * 0.13; p.squash += s * (-0.05 + 0.022 * br); p.headY += s * 30; p.headP += s * (17 + 2 * br); p.headR += s * 13; p.wR += s * (4 + 2 * br); p.wL += s * (4 + 2 * br); p.tail -= s * 12; }
    // springs, in small steps so a slow phone never makes them explode
    const n = max(1, Math.ceil(dt / 0.008)); const h = dt / n; const { pos, vel } = this;
    for (let i = 0; i < n; i++) for (const k in JOINTS) { const [st, da] = JOINTS[k]; vel[k] += ((p[k] - pos[k]) * st - vel[k] * da) * h; pos[k] += vel[k] * h; }
    if (this.still) for (const k in JOINTS) { pos[k] = p[k]; vel[k] = 0; }
    for (let i = 0; i < n; i++) { const f = -vel.y * 26 - vel.headP * 0.10; this.crestV += ((f - this.crest) * 130 - this.crestV * 8) * h; this.crest += this.crestV * h; }
    this.flap += p.fast * dt * (p.flapRate || 62); this.#apply(pos, vel, p);
  }

  #apply(q, v, p) {
    const b = this.b.bones; const R = (n, x, y, z) => b[n].rotation.set(x * D, y * D, z * D); const u = (n) => b[n].userData.rest;
    const size = this.b.size || 1; const yy = q.y; b.root.position.set(u('root').x + q.x, u('root').y, u('root').z + q.z); b.root.rotation.y = (q.yaw + p.spin) * D;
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
    for (const l of this.b.lids) { const u2 = max(up, lo * 0.36); l.up.rotation.x = (-72 + 142 * u2) * D; l.lo.rotation.x = (62 - 86 * lo * (1 - up)) * D; l.up.visible = true; l.lo.visible = lo > 0.06; l.rim2.visible = lo > 0.2; const shut = max(up, lo); l.eye.scale.z = 0.165 - 0.075 * shut; l.eye.position.z = 0.665 + 0.012 * shut; }
    this.b.eyes.look.value.set(max(-1, min(1, q.eyeX)), max(-1, min(1, q.eyeY)), 0);
    const wd = this.b.wind; wd.x += ((-(v.x * 0.10 + v.roll * 0.004 + v.yaw * 0.004)) - wd.x) * 0.25; wd.y += ((-v.y * 0.13 + 0.03 * sin(this.t * 1.9)) - wd.y) * 0.25; wd.z += ((0.05 * sin(this.t * 1.3)) - wd.z) * 0.25; for (const k of ['x', 'y', 'z']) wd[k] = max(-0.7, min(0.7, wd[k]));
    const c = this.b.coat; c.uWet.value += ((this.wet) - c.uWet.value) * 0.05; this.size = size;
  }
}
