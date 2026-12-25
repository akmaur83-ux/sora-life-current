import { CLOTHS, CUES, readLook } from './poolLook.js';
import { H, POCKETS, R, Sim, W, canPlace, kind, placed, sight, targets, tidy } from './pool.js';

// ============================================================
// Draws the pool table and plays the shots on it. The table is our own 3D render (r3d); every ball is a real little sphere,
// turned the way it rolls, so its number and stripe roll with it. Nothing is drawn while nothing moves.
// ============================================================
const EDGE = 11.6;                                             // how much wood the picture shows round the cloth
const COL = { 0: [250, 246, 234], 1: [246, 184, 28], 2: [30, 84, 194], 3: [212, 34, 46], 4: [96, 46, 152], 5: [240, 108, 26], 6: [16, 142, 84], 7: [134, 28, 38], 8: [24, 25, 30] };
export const colourOf = (i) => { const c = COL[i > 8 ? i - 8 : i]; return `rgb(${c.join(',')})`; };
const CREAM = [251, 247, 235];
const SPEED = 1.15;

let digits = null; // each number once, as a 48 by 48 mask
function numbers() {
  if (digits) return digits; const c = document.createElement('canvas'); c.width = 48; c.height = 48; const x = c.getContext('2d', { willReadFrequently: true }); x.textAlign = 'center'; x.textBaseline = 'middle'; digits = [null];
  for (let i = 1; i < 16; i += 1) { x.clearRect(0, 0, 48, 48); x.font = `700 ${i < 10 ? 34 : 27}px Inter, Arial, sans-serif`; x.fillText(String(i), 24, 26); const d = x.getImageData(0, 0, 48, 48).data; digits.push(Uint8Array.from({ length: 2304 }, (_, k) => d[k * 4 + 3])); }
  return digits;
}
/** Paints ball i, turned by m (3 by 3, rows are its own axes in table space), into a square of n pixels. */
function paintBall(ctx, n, i, m, turn) {
  const img = ctx.createImageData(n, n); const d = img.data; const r = n / 2 - 1; const base = COL[i > 8 ? i - 8 : i]; const mask = i ? numbers()[i] : null;
  for (let py = 0; py < n; py += 1) for (let px = 0; px < n; px += 1) {
    const sx = (px + 0.5 - n / 2) / r; const sy = (py + 0.5 - n / 2) / r; const q = sx * sx + sy * sy; if (q > 1.1) continue; const e = Math.sqrt(q); const cover = Math.min(1, Math.max(0, (1 - e) * r + 0.5)); if (!cover) continue; const z = Math.sqrt(Math.max(0, 1 - q));
    const wx = turn ? -sy : sx; const wy = turn ? sx : sy; const lx = m[0] * wx + m[1] * wy + m[2] * z; const ly = m[3] * wx + m[4] * wy + m[5] * z; const lz = m[6] * wx + m[7] * wy + m[8] * z;
    let c = base; let ink = 0;
    if (i > 8 && (ly > 0.56 || ly < -0.56)) c = CREAM;
    if (i && (lz > 0.8 || lz < -0.8)) { const f = Math.sqrt(lx * lx + ly * ly); if (f < 0.53) { c = CREAM; const u = Math.floor(24 + (lz > 0 ? lx : -lx) * 44); const v = Math.floor(24 + ly * 44); if (u >= 0 && u < 48 && v >= 0 && v < 48) ink = mask[v * 48 + u] / 255; } }
    if (!i) { for (const [ax, ay, az] of [[lx, ly, lz], [ly, lz, lx], [lz, lx, ly]]) if (ax * ax + ay * ay < 0.012 && az !== 0) { c = [206, 52, 52]; break; } } // small dots, so the cue ball's spin can be seen
    const light = Math.max(0, -0.42 * sx - 0.5 * sy + 0.76 * z); const s = 0.36 + 0.72 * light - 0.2 * q * q; const hx = sx + 0.36; const hy = sy + 0.42; const spec = Math.max(0, 1 - (hx * hx + hy * hy) * 17); const rim = Math.max(0, sy * 0.7 + sx * 0.4) * q * 0.16; const o = (py * n + px) * 4;
    for (let k = 0; k < 3; k += 1) { let v = c[k] * (1 - ink) + 20 * ink; v = v * s + spec * spec * 235 + [20, 120, 80][k] * rim; d[o + k] = v > 255 ? 255 : v; } d[o + 3] = cover * 255;
  }
  ctx.putImageData(img, 0, 0);
}
/** A resting ball shows its number a little to one side, each its own way. */
function pose(i, seed) { const a = ((i * 73 + seed) % 100) / 100 * 6.283; const t = i === 0 ? 0.4 : 0.35 + ((i * 37 + seed) % 40) / 100; const ca = Math.cos(a); const sa = Math.sin(a); const ct = Math.cos(t); const st = Math.sin(t); return [ca, sa, 0, -sa * ct, ca * ct, st, sa * st, -ca * st, ct]; }
/** m turned about (a, b, c) by the angle the ball rolled in dt. */
function spin(m, a, b, c, dt) {
  const l = Math.sqrt(a * a + b * b + c * c); if (l * dt < 1e-6) return m; const t = (l / R) * dt; const x = a / l; const y = b / l; const z = c / l; const s = Math.sin(t); const k = Math.cos(t); const q = 1 - k;
  const g = [k + x * x * q, x * y * q - z * s, x * z * q + y * s, y * x * q + z * s, k + y * y * q, y * z * q - x * s, z * x * q - y * s, z * y * q + x * s, k + z * z * q]; const o = new Array(9);
  for (let r = 0; r < 3; r += 1) for (let j = 0; j < 3; j += 1) o[r * 3 + j] = m[r * 3] * g[j * 3] + m[r * 3 + 1] * g[j * 3 + 1] + m[r * 3 + 2] * g[j * 3 + 2]; return o;
}

export class PoolView {
  constructor(canvas, { onAim, onPlace, onSound }) {
    this.cv = canvas; this.x = canvas.getContext('2d'); this.on = { onAim, onPlace, onSound }; this.balls = []; this.m = Array.from({ length: 16 }, (_, i) => pose(i, 0)); this.sprite = Array(16).fill(null); this.aim = [1, 0]; this.pull = 0; this.top = [0, 0]; this.mode = 'watch'; this.drops = []; this.g = null; this.dirty = true; this.alive = true; this.bad = false; this.sim = null; this.fade = 0; this.rings = []; this.look = readLook();
    this.pic = new Image(); this.pic.onload = () => { this.ground = null; this.draw(); }; this.pic.src = '/public/img/games/pool-table.webp'; this.size(); document.fonts?.load?.('700 30px Inter').then(() => { digits = null; this.sprite.fill(null); this.draw(); }).catch(() => {});
  }
  /** Another cue, cloth or aiming line. */
  dress(l) { const other = l.cloth !== this.look.cloth; this.look = l; if (other) { this.ground = null; this.dyed = null; } this.draw(); }
  /** The table's picture with its green cloth dyed another colour, shade for shade. */
  dye() {
    const c = CLOTHS.find((x) => x.id === this.look.cloth)?.c; if (!c) return this.pic; if (this.dyed) return this.dyed; const k = document.createElement('canvas'); k.width = this.pic.naturalWidth; k.height = this.pic.naturalHeight; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(this.pic, 0, 0); const img = x.getImageData(0, 0, k.width, k.height); const d = img.data;
    for (let i = 0; i < d.length; i += 4) { const g = d[i + 1]; const o = g - Math.max(d[i], d[i + 2] * 1.02); if (o <= 4) continue; const m = Math.min(1, (o - 4) / 22); const s = g / 138; d[i] += (Math.min(255, c[0] * s) - d[i]) * m; d[i + 1] += (Math.min(255, c[1] * s) - g) * m; d[i + 2] += (Math.min(255, c[2] * s) - d[i + 2]) * m; }
    x.putImageData(img, 0, 0); this.dyed = k; return k;
  }
  destroy() { this.alive = false; cancelAnimationFrame(this.raf); this.skip?.(); }
  size() {
    const b = this.cv.getBoundingClientRect(); if (!b.width || !b.height) return; const d = Math.min(2.5, window.devicePixelRatio || 1); this.d = d; this.w = b.width; this.h = b.height; this.cv.width = Math.round(b.width * d); this.cv.height = Math.round(b.height * d);
    const L = W + 2 * EDGE; const T = H + 2 * EDGE; const up = Math.min(b.width / T, b.height / L); const flat = Math.min(b.width / L, b.height / T); this.tall = up > flat; this.s = this.tall ? up : flat; this.ox = (b.width - (this.tall ? T : L) * this.s) / 2 + EDGE * this.s; this.oy = (b.height - (this.tall ? L : T) * this.s) / 2 + EDGE * this.s; this.ground = null; this.sprite.fill(null); this.draw();
  }
  at(x, y) { return this.tall ? [this.ox + y * this.s, this.oy + (W - x) * this.s] : [this.ox + x * this.s, this.oy + y * this.s]; }
  from(px, py) { return this.tall ? [W - (py - this.oy) / this.s, (px - this.ox) / this.s] : [(px - this.ox) / this.s, (py - this.oy) / this.s]; }
  dir(x, y) { return this.tall ? [y, -x] : [x, y]; }

  /** Puts a game on the table, still. mode: 'aim' (this phone's turn) or 'watch'. */
  show(g, mode) { if (!this.g || this.g.seed !== g.seed) { this.m = this.m.map((_, i) => pose(i, g.seed % 97)); this.sprite.fill(null); } const was = this.mode; this.g = g; this.balls = g.balls.map((b) => b.slice()); this.mode = mode; this.bad = false; this.pull = 0; if (mode === 'aim' && (was !== 'aim' || g.n !== this.seen)) { this.seen = g.n; this.point(); } this.draw(); }
  /** A sensible first direction: at the rack, or at the nearest ball that may be hit. */
  point() { const g = this.g; const [x, y] = this.balls[0]; if (!g.broke) this.aim = [1, 0]; else { let best = null; for (const i of targets(g)) { const dx = this.balls[i][0] - x; const dy = this.balls[i][1] - y; const l = Math.hypot(dx, dy); const s = sight(this.balls, dx, dy); const v = l + (s.hit === i ? 0 : 500); if (!best || v < best.v) best = { v, a: [dx / l, dy / l] }; } if (best) this.aim = best.a; } this.on.onAim?.(); }
  setAim(a, b) { const l = Math.hypot(a, b); if (!l) return; this.aim = [a / l, b / l]; this.draw(); this.on.onAim?.(); }
  turn(rad) { const [a, b] = this.aim; const c = Math.cos(rad); const s = Math.sin(rad); this.setAim(a * c - b * s, a * s + b * c); }
  setPull(p) { this.pull = p; this.draw(); }
  /** What will be struck: whole numbers, ready to keep or send. */
  shot(p) { return tidy({ a: [this.aim[0] * 100000, this.aim[1] * 100000], p, s: this.top, c: this.g.hand ? [this.balls[0][0] * 100, this.balls[0][1] * 100] : null }); }
  /** Moves the cue ball (ball in hand). Off the free cloth it shows red and goes back when let go. */
  carry(x, y) { const X = Math.min(this.g.broke ? W - R : 50, Math.max(R, x)); const Y = Math.min(H - R, Math.max(R, y)); const cx = Math.round(X * 100) / 100; const cy = Math.round(Y * 100) / 100; this.bad = !canPlace(this.g, cx, cy); if (!this.bad) this.good = [cx, cy]; this.balls[0] = [cx, cy, 1]; this.draw(); }
  letGo() { if (this.bad) { const [x, y] = this.good || this.g.balls[0]; this.balls[0] = [x, y, 1]; this.bad = false; } this.good = null; this.draw(); this.on.onPlace?.(this.balls[0]); }

  /** Swings to a shot someone else has chosen, so it can be seen coming. */
  async mime(shot, ms = 900) {
    const g = placed(this.g, shot.c); const start = this.aim.slice(); const n = Math.hypot(...shot.a); const to = [shot.a[0] / n, shot.a[1] / n]; const c0 = this.balls[0].slice(); this.top = shot.s;
    if (shot.c && Math.hypot(g.balls[0][0] - c0[0], g.balls[0][1] - c0[1]) > 0.5) await this.tween(420, (k) => { this.balls[0] = [c0[0] + (g.balls[0][0] - c0[0]) * k, c0[1] + (g.balls[0][1] - c0[1]) * k, 1]; }); this.balls = g.balls.map((b) => b.slice()); this.mode = 'mime';
    let da = Math.atan2(to[1], to[0]) - Math.atan2(start[1], start[0]); da = Math.atan2(Math.sin(da), Math.cos(da)); const a0 = Math.atan2(start[1], start[0]);
    await this.tween(ms * 0.65, (k) => { const a = a0 + da * k + Math.sin(k * 9) * (1 - k) * 0.03; this.aim = [Math.cos(a), Math.sin(a)]; }); this.aim = to; await this.tween(ms * 0.35, (k) => { this.pull = shot.p * k; });
  }
  tween(ms, f) { return new Promise((ok) => { if (document.hidden) { f(1); ok(); return; } let t0 = null; let over = false; const end = () => { if (over) return; over = true; this.skip = null; f(1); ok(); }; this.skip = end; const step = (t) => { if (over || !this.alive) { ok(); return; } if (t0 === null) t0 = t; const k = Math.min(1, (t - t0) / ms); f(k < 1 ? k * k * (3 - 2 * k) : 1); this.paint(); if (k < 1) this.raf = requestAnimationFrame(step); else end(); }; this.raf = requestAnimationFrame(step); }); }

  /** Plays a shot and finishes when the last ball is still. Gives back the finished Sim. */
  async play(shot, slow = 1) {
    const g = placed(this.g, shot.c); this.balls = g.balls.map((b) => b.slice()); const n = Math.hypot(...shot.a); this.aim = [shot.a[0] / n, shot.a[1] / n]; this.mode = 'mime'; const from = Math.max(this.pull, 8); await this.tween(70, (k) => { this.pull = from * (1 - k) - 6 * k; });
    const sim = new Sim(g.balls); sim.strike(shot); this.sim = sim; this.mode = 'roll'; this.pull = 0; this.top = [0, 0]; let heard = 0; this.fade = 1;
    await new Promise((ok) => {
      let last = null; let owe = 0; const done = () => { sim.finish(); ok(); }; this.skip = done; const hide = () => { if (document.hidden) done(); }; document.addEventListener('visibilitychange', hide); this.unhide = () => document.removeEventListener('visibilitychange', hide); if (document.hidden) { done(); return; }
      const frame = (t) => {
        if (!this.alive || !sim.moving) { ok(); return; } if (last === null) last = t; owe += Math.min(0.05, (t - last) / 1000) * SPEED * slow; last = t; let k = Math.floor(owe * 500); owe -= k / 500; const dt = k / 500; for (; k > 0 && sim.moving; k -= 1) sim.step();
        for (let i = 0; i < 16; i += 1) { const q = sim.b[i]; if (!q.on) continue; if (q.vx || q.vy || q.c) { this.m[i] = spin(this.m[i], q.a, q.b, q.c, dt); this.sprite[i] = null; } this.balls[i][0] = q.x; this.balls[i][1] = q.y; }
        for (; heard < sim.ev.length; heard += 1) { const e = sim.ev[heard]; this.on.onSound?.(e); if (e.k === 'pot') { this.balls[e.i][2] = 0; this.drops.push({ i: e.i, x: e.x, y: e.y, to: POCKETS[e.n], t: t }); if (e.i) this.rings.push({ at: POCKETS[e.n], t }); } }
        this.fade = Math.max(0, this.fade - 0.06); this.paint(t); this.raf = requestAnimationFrame(frame);
      }; this.raf = requestAnimationFrame(frame);
    });
    this.unhide?.(); this.skip = null; this.sim = null; if (this.drops.length && this.alive) await this.tween(240, () => {}); if (this.rings.length && this.alive) await this.tween(260, () => {}); this.rings = []; this.drops = []; this.balls = sim.balls(); return sim;
  }

  draw() { if (this.waiting || !this.alive) return; this.waiting = true; requestAnimationFrame(() => { this.waiting = false; if (this.alive) this.paint(); }); }
  back() { // the still part, drawn once at each size
    const c = document.createElement('canvas'); c.width = this.cv.width; c.height = this.cv.height; const x = c.getContext('2d'); x.scale(this.d, this.d); const L = (W + 2 * EDGE) * this.s; const T = (H + 2 * EDGE) * this.s; x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 26; x.shadowOffsetY = 12 * this.d;
    if (this.tall) { x.translate(this.ox - EDGE * this.s, this.oy + (W + EDGE) * this.s); x.rotate(-Math.PI / 2); } else x.translate(this.ox - EDGE * this.s, this.oy - EDGE * this.s); x.imageSmoothingQuality = 'high'; if (this.pic.complete && this.pic.naturalWidth) x.drawImage(this.dye(), 0, 0, L, T); else { x.fillStyle = '#5A2412'; x.fillRect(0, 0, L, T); x.fillStyle = '#0E6B49'; x.fillRect(EDGE * this.s, EDGE * this.s, W * this.s, H * this.s); } x.restore(); this.ground = c;
  }
  ball(i, px, py, k = 1, dark = 0) {
    const n = Math.max(8, Math.round(R * 2 * this.s * this.d) + 2); let s = this.sprite[i]; if (!s || s.n !== n) { const c = this.sprite[i]?.c || this.spare?.[i] || document.createElement('canvas'); (this.spare ||= [])[i] = c; if (c.width !== n) { c.width = n; c.height = n; } paintBall(c.getContext('2d'), n, i, this.m[i], this.tall); s = { c, n }; this.sprite[i] = s; }
    const w = (n / this.d) * k; this.x.globalAlpha = 1 - dark; this.x.drawImage(s.c, px - w / 2, py - w / 2, w, w); this.x.globalAlpha = 1;
  }
  paint(now = performance.now()) {
    if (!this.w || !this.g) return; const x = this.x; if (!this.ground) this.back(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.cv.width, this.cv.height); x.drawImage(this.ground, 0, 0); x.setTransform(this.d, 0, 0, this.d, 0, 0); const r = R * this.s; const aiming = this.mode === 'aim' || this.mode === 'mime';
    for (const q of this.drops) { const k = Math.min(1, (now - q.t) / 230); const [a, b] = this.at(q.x + (q.to[0] - q.x) * Math.min(1, k * 1.6), q.y + (q.to[1] - q.y) * Math.min(1, k * 1.6)); if (k < 1) this.ball(q.i, a, b, 1 - 0.32 * k, k * 0.9); }
    for (const q of this.rings) { const k = Math.min(1, (now - q.t) / 480); if (k >= 1) continue; const [a, b] = this.at(q.at[0], q.at[1]); x.strokeStyle = `rgba(255,214,110,${(1 - k) * 0.95})`; x.lineWidth = 3.2 * (1 - k) + 0.6; x.beginPath(); x.arc(a, b, (6 + 7 * k) * this.s, 0, 7); x.stroke(); }
    x.fillStyle = 'rgba(0,18,10,.34)'; for (let i = 0; i < 16; i += 1) if (this.balls[i][2]) { const [a, b] = this.at(this.balls[i][0], this.balls[i][1]); x.beginPath(); x.ellipse(a + r * 0.24, b + r * 0.34, r * 1.06, r * 1.02, 0, 0, 7); x.fill(); }
    if (aiming && this.mode === 'aim' && !this.bad && this.look.line !== 'none') this.line(x, r);
    if (this.mode === 'aim' && this.g.hand) { const [a, b] = this.at(this.balls[0][0], this.balls[0][1]); x.strokeStyle = this.bad ? '#FF6B5E' : 'rgba(255,236,178,.95)'; x.lineWidth = 2; x.setLineDash([5, 4]); x.beginPath(); x.arc(a, b, r * 1.75, 0, 7); x.stroke(); x.setLineDash([]); }
    for (let i = 15; i >= 0; i -= 1) if (this.balls[i][2]) { const [a, b] = this.at(this.balls[i][0], this.balls[i][1]); this.ball(i, a, b); }
    if (this.bad) { const [a, b] = this.at(this.balls[0][0], this.balls[0][1]); x.fillStyle = 'rgba(214,40,40,.5)'; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }
    if ((aiming && !this.bad && !this.held) || (this.mode === 'roll' && this.fade > 0)) this.stick(x, r);
  }
  line(x, r) {
    const s = sight(this.balls, this.aim[0], this.aim[1]); const [ax, ay] = this.at(this.balls[0][0], this.balls[0][1]); const [gx, gy] = this.at(s.x, s.y); const [dx, dy] = this.dir(s.dx, s.dy); const own = !s.hit || targets(this.g).includes(s.hit); x.lineCap = 'round'; x.lineWidth = Math.max(1.4, r * 0.16); x.strokeStyle = 'rgba(255,255,255,.85)';
    if (Math.hypot(gx - ax, gy - ay) > r) { x.beginPath(); x.moveTo(ax + dx * r, ay + dy * r); x.lineTo(gx - (s.hit ? dx * r : 0), gy - (s.hit ? dy * r : 0)); x.stroke(); } x.beginPath(); x.arc(gx, gy, r, 0, 7); x.stroke();
    if (!s.hit) { // off the cushion: about where it goes next
      if (this.look.line !== 'long') return; const side = s.x <= R + 0.01 || s.x >= W - R - 0.01; const mx = side ? -s.dx * 0.8 : s.dx; const my = side ? s.dy : -s.dy * 0.8; const t = sight([[s.x, s.y, 1], ...this.balls.slice(1)], mx, my); const [ex, ey] = this.at(t.x, t.y); const n = Math.min(1, (46 * this.s) / (Math.hypot(ex - gx, ey - gy) || 1)); x.strokeStyle = 'rgba(255,255,255,.42)'; x.setLineDash([4, 6]); x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx + (ex - gx) * n, gy + (ey - gy) * n); x.stroke(); x.setLineDash([]); return;
    }
    if (!own) { x.strokeStyle = '#FF6B5E'; x.lineWidth *= 1.5; x.beginPath(); x.moveTo(gx - r * 0.55, gy - r * 0.55); x.lineTo(gx + r * 0.55, gy + r * 0.55); x.moveTo(gx + r * 0.55, gy - r * 0.55); x.lineTo(gx - r * 0.55, gy + r * 0.55); x.stroke(); return; }
    const [ox, oy] = this.dir(s.ox, s.oy); const [cx, cy] = this.dir(s.cx, s.cy); const [bx, by] = this.at(this.balls[s.hit][0], this.balls[s.hit][1]); if (this.look.line === 'short') return; const len = 14 * this.s; x.beginPath(); x.moveTo(bx + ox * r, by + oy * r); x.lineTo(bx + ox * (r + len * (0.35 + s.full)), by + oy * (r + len * (0.35 + s.full))); x.stroke(); const cl = Math.hypot(cx, cy); if (cl > 0.05) { x.strokeStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.moveTo(gx + (cx / cl) * r, gy + (cy / cl) * r); x.lineTo(gx + (cx / cl) * r + cx * len, gy + (cy / cl) * r + cy * len); x.stroke(); }
  }
  stick(x, r) {
    const [a, b] = this.at(this.mode === 'roll' ? this.was[0] : this.balls[0][0], this.mode === 'roll' ? this.was[1] : this.balls[0][1]); if (this.mode !== 'roll') this.was = [this.balls[0][0], this.balls[0][1]]; const [dx, dy] = this.dir(this.aim[0], this.aim[1]); const u = this.s; x.save(); if (this.mode === 'roll') x.globalAlpha = this.fade; x.translate(a, b); x.rotate(Math.atan2(dy, dx)); x.translate(-(r + (1.6 + this.pull * 0.26) * u), 0);
    const seg = (p, q, w0, w1, fill) => { x.fillStyle = fill; x.beginPath(); x.moveTo(-p * u, -w0 * u); x.lineTo(-q * u, -w1 * u); x.lineTo(-q * u, w1 * u); x.lineTo(-p * u, w0 * u); x.closePath(); x.fill(); }; const shade = (c0, c1, c2, w) => { const g = x.createLinearGradient(0, -w * u, 0, w * u); g.addColorStop(0, c1); g.addColorStop(0.32, c0); g.addColorStop(1, c2); return g; };
    x.save(); x.translate(2.2 * u * 0.6, 3 * u * 0.6); seg(0, 146, 0.62, 1.75, 'rgba(0,14,8,.26)'); x.restore();
    const q = CUES.find((c) => c.id === this.look.cue) || CUES[0]; seg(0, 0.9, 0.6, 0.62, '#2F78B4'); seg(0.9, 3.2, 0.64, 0.66, shade('#FFFDF5', '#EFE6D0', '#BDB297', 0.66)); seg(3.2, 74, 0.66, 1.18, shade(...q.wood, 1.1)); seg(74, 77, 1.2, 1.22, shade(...q.ring, 1.2)); seg(77, 104, 1.22, 1.45, shade(...q.grip, 1.45)); seg(104, 106, 1.46, 1.47, shade(...q.ring, 1.47)); seg(106, 140, 1.47, 1.72, shade(...q.butt, 1.72)); seg(140, 146, 1.74, 1.78, shade(...q.ring, 1.78)); x.restore();
  }
}
export { kind };
