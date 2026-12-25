// ============================================================
// Chirpy Pool: the table, the balls and the rules (owner, 2026-12-24: "8 ball pool wali game lgao site pe uske jaisi").
// Everything here is plain arithmetic (+ - * / and square roots, a fixed step), which every phone works out to the same last
// digit: online, a phone sends only how the cue was struck, and both phones play the same shot to the same end.
// The table is 200 by 100; x runs to the right and y down, as on the screen. No money, no prizes, nothing to win.
// ============================================================
export const W = 200; export const H = 100; export const R = 3.1; export const ENGINE = 1;
const DT = 1 / 500; const SLIDE = 150; const ROLL = 13; const TWIST = 60; const TOP = 800;
const CORNER = 8.4; const SIDE = 6.6;
/** Pocket middles and how near a ball's middle must come to fall. */
export const POCKETS = [[-1.3, -1.3, 5.4], [100, -3.6, 5.1], [201.3, -1.3, 5.4], [-1.3, 101.3, 5.4], [100, 103.6, 5.1], [201.3, 101.3, 5.4]];
/** The cushions' edges, jaws and all. */
export const RAILS = [];
{ const add = (x1, y1, x2, y2) => RAILS.push([x1, y1, x2, y2]); const c = CORNER; const s = SIDE;
  for (const [y, o] of [[0, -4.6], [H, 4.6]]) { add(c, y, 100 - s, y); add(100 + s, y, W - c, y); add(c, y, c - 4, y + o); add(W - c, y, W - c + 4, y + o); add(100 - s, y, 100 - s + 1.2, y + o); add(100 + s, y, 100 + s - 1.2, y + o); }
  for (const [x, o] of [[0, -4.6], [W, 4.6]]) { add(x, c, x, H - c); add(x, c, x + o, c - 4); add(x, H - c, x + o, H - c + 4); } }
const EDGES = RAILS.map(([x1, y1, x2, y2]) => { const dx = x2 - x1; const dy = y2 - y1; return { x1, y1, dx, dy, k: 1 / (dx * dx + dy * dy), a: Math.min(x1, x2) - R - 1, b: Math.max(x1, x2) + R + 1, c: Math.min(y1, y2) - R - 1, d: Math.max(y1, y2) + R + 1 }; });

export const kind = (id) => (id === 0 ? 'cue' : id === 8 ? 'eight' : id < 8 ? 'solid' : 'stripe');
const clampInt = (v, lo, hi) => { const n = Math.round(Number(v)); return Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : 0)); };

// ---------- the balls in motion ----------
// A ball is { x, y, vx, vy, a, b, c, on }: a, b, c are its spin times its radius, so they read as speeds.
export function rest(balls) { return balls.map(([x, y, on]) => ({ x, y, vx: 0, vy: 0, a: 0, b: 0, c: 0, on: !!on })); }
export class Sim {
  constructor(balls) { this.b = rest(balls); this.t = 0; this.ev = []; this.first = null; this.potted = []; this.railAfter = false; this.moving = false; }

  /** aim: whole numbers for the direction; p 1 to 100; side and top spin -100 to 100. */
  strike({ a, p, s }) {
    const q = this.b[0]; const n = Math.sqrt(a[0] * a[0] + a[1] * a[1]) || 1; const dx = a[0] / n; const dy = a[1] / n; const f = p / 100; const v = 14 + (TOP - 14) * (0.35 * f + 0.65 * f * f);
    q.vx = dx * v; q.vy = dy * v; const top = (s[1] / 100) * 1.25; q.a = -q.vy * top; q.b = q.vx * top; q.c = -(s[0] / 100) * v * 1.05; this.moving = true; this.ev.push({ k: 'cue', v });
  }

  step() {
    const B = this.b; let any = false; this.t += DT;
    for (let i = 0; i < 16; i += 1) {
      const q = B[i]; if (!q.on) continue;
      if (q.vx === 0 && q.vy === 0 && q.a === 0 && q.b === 0) { if (q.c !== 0) { const d = TWIST * DT; q.c = q.c > d ? q.c - d : q.c < -d ? q.c + d : 0; } continue; }
      any = true;
      // sliding: the cloth drags the ball until it rolls; then it rolls to a stop
      const ux = q.vx - q.b; const uy = q.vy + q.a; const u = Math.sqrt(ux * ux + uy * uy); const g = SLIDE * DT;
      if (u > 3.5 * g) { const fx = (-ux / u) * g; const fy = (-uy / u) * g; q.vx += fx; q.vy += fy; q.a += 2.5 * fy; q.b -= 2.5 * fx; } else {
        q.vx -= ux / 3.5; q.vy -= uy / 3.5; const v = Math.sqrt(q.vx * q.vx + q.vy * q.vy); const d = ROLL * DT;
        if (v <= d + 0.4) { q.vx = 0; q.vy = 0; q.a = 0; q.b = 0; } else { const m = (v - d) / v; q.vx *= m; q.vy *= m; q.a = -q.vy; q.b = q.vx; }
      }
      const d = TWIST * DT; q.c = q.c > d ? q.c - d : q.c < -d ? q.c + d : 0;
      q.x += q.vx * DT; q.y += q.vy * DT;
    }
    if (!any) { this.moving = false; return false; }
    for (let i = 0; i < 16; i += 1) { const p = B[i]; if (!p.on) continue; const pm = p.vx !== 0 || p.vy !== 0;
      for (let j = i + 1; j < 16; j += 1) { const q = B[j]; if (!q.on || (!pm && q.vx === 0 && q.vy === 0)) continue; const dx = q.x - p.x; if (dx > 2 * R || dx < -2 * R) continue; const dy = q.y - p.y; if (dx * dx + dy * dy < 4 * R * R) this.knock(i, j); } }
    for (let i = 0; i < 16; i += 1) { const q = B[i]; if (!q.on || (q.vx === 0 && q.vy === 0)) continue; if (q.x > R && q.x < W - R && q.y > R && q.y < H - R) continue; if (!this.fall(i)) this.rail(i); }
    return true;
  }

  knock(i, j) {
    const p = this.b[i]; const q = this.b[j]; const rx = q.vx - p.vx; const ry = q.vy - p.vy; let dx = q.x - p.x; let dy = q.y - p.y; let back = 0;
    // step back to the moment they touched, so the angle is the true one
    const A = rx * rx + ry * ry; const Bq = dx * rx + dy * ry; const C = dx * dx + dy * dy - 4 * R * R;
    if (A > 0 && Bq < 0) { const D = Bq * Bq - A * C; if (D > 0) { back = (Bq + Math.sqrt(D)) / A; if (back < 0 || back > DT) back = back < 0 ? 0 : DT; } }
    p.x -= p.vx * back; p.y -= p.vy * back; q.x -= q.vx * back; q.y -= q.vy * back; dx = q.x - p.x; dy = q.y - p.y; let d = Math.sqrt(dx * dx + dy * dy); if (d === 0) { dx = 1; dy = 0; d = 1; }
    const nx = dx / d; const ny = dy / d; const vn = rx * nx + ry * ny;
    if (vn < 0) {
      const J = -0.975 * vn; const tx = -ny; const ty = nx; const slip = rx * tx + ry * ty - (p.c + q.c); const m = 0.055 * J; let F = slip / 7; if (F > m) F = m; else if (F < -m) F = -m;
      p.vx += -J * nx + F * tx; p.vy += -J * ny + F * ty; q.vx += J * nx - F * tx; q.vy += J * ny - F * ty; p.c += 2.5 * F; q.c += 2.5 * F;
      if (i === 0 && this.first === null) this.first = j; this.ev.push({ k: 'hit', v: -vn, i, j });
    }
    const over = 2 * R - d; if (over > 0) { const o = over / 2 + 1e-7; p.x -= nx * o; p.y -= ny * o; q.x += nx * o; q.y += ny * o; }
    p.x += p.vx * back; p.y += p.vy * back; q.x += q.vx * back; q.y += q.vy * back;
  }

  rail(i) {
    const q = this.b[i];
    for (const e of EDGES) {
      if (q.x < e.a || q.x > e.b || q.y < e.c || q.y > e.d) continue; let k = ((q.x - e.x1) * e.dx + (q.y - e.y1) * e.dy) * e.k; k = k < 0 ? 0 : k > 1 ? 1 : k;
      const dx = q.x - (e.x1 + e.dx * k); const dy = q.y - (e.y1 + e.dy * k); const d2 = dx * dx + dy * dy; if (d2 >= R * R || d2 === 0) continue; const d = Math.sqrt(d2); const nx = dx / d; const ny = dy / d; const vn = q.vx * nx + q.vy * ny;
      q.x += nx * (R - d); q.y += ny * (R - d); if (vn >= 0) continue;
      const E = 0.8 - Math.min(0.16, -vn * 0.0003); const J = -(1 + E) * vn; const tx = -ny; const ty = nx; const slip = q.vx * tx + q.vy * ty - q.c; const m = 0.17 * J; let F = -slip / 3.5; if (F > m) F = m; else if (F < -m) F = -m;
      q.vx += J * nx + F * tx; q.vy += J * ny + F * ty; q.c -= 2.5 * F; q.a *= 0.55; q.b *= 0.55;
      if (this.first !== null) this.railAfter = true; if (-vn > 3) this.ev.push({ k: 'rail', v: -vn, i });
    }
  }

  fall(i) {
    const q = this.b[i]; for (let n = 0; n < 6; n += 1) { const [x, y, r] = POCKETS[n]; const dx = q.x - x; const dy = q.y - y;
      if (dx * dx + dy * dy < r * r || (n === 5 && (q.x < -6 || q.x > W + 6 || q.y < -8 || q.y > H + 8))) { this.ev.push({ k: 'pot', i, n, x: q.x, y: q.y, v: Math.sqrt(q.vx * q.vx + q.vy * q.vy) }); q.on = false; q.vx = 0; q.vy = 0; q.a = 0; q.b = 0; q.c = 0; this.potted.push(i); return true; } }
    return false;
  }

  /** Plays on until everything is still (or 40 seconds have gone, which no shot takes). */
  finish() { let n = 0; while (this.moving && n < 20000) { this.step(); n += 1; } this.moving = false; return this; }
  balls() { return this.b.map((q) => [q.x, q.y, q.on ? 1 : 0]); }
}

// ---------- the rack and the game ----------
/** The same small shuffle on every phone for the same number. */
function shuffler(seed) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return s; }; }
export function rack(seed) {
  const next = shuffler(seed); const pool = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15]; for (let i = pool.length - 1; i > 0; i -= 1) { const j = next() % (i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  // the 8 in the middle; one of each kind at the back corners
  const seat = Array(15).fill(0); seat[4] = 8; const s = pool.findIndex((x) => x < 8); seat[10] = pool.splice(s, 1)[0]; const t = pool.findIndex((x) => x > 8); seat[14] = pool.splice(t, 1)[0]; if (next() % 2) [seat[10], seat[14]] = [seat[14], seat[10]];
  for (let i = 0; i < 15; i += 1) if (!seat[i]) seat[i] = pool.pop();
  const balls = Array.from({ length: 16 }, () => [0, 0, 1]); balls[0] = [50, 50, 1]; let n = 0;
  for (let row = 0; row < 5; row += 1) for (let k = 0; k <= row; k += 1) { balls[seat[n]] = [150 + row * (R * 1.7320508075688772 + 0.03) + (next() % 100) * 0.0002, 50 + (2 * k - row) * (R + 0.012) + (next() % 100) * 0.0001, 1]; n += 1; }
  return balls;
}
/** Nine-ball: 1 at the front, 9 in the middle, the rest anywhere; 10 to 15 stay in the box. */
export function rackNine(seed) {
  const next = shuffler(seed); const rest_ = [2, 3, 4, 5, 6, 7, 8]; for (let i = 6; i > 0; i -= 1) { const j = next() % (i + 1); [rest_[i], rest_[j]] = [rest_[j], rest_[i]]; }
  const balls = Array.from({ length: 16 }, () => [0, 0, 0]); balls[0] = [50, 50, 1]; const order = [1, rest_[0], rest_[1], rest_[2], 9, rest_[3], rest_[4], rest_[5], rest_[6]]; let n = 0;
  for (const [row, count] of [1, 2, 3, 2, 1].entries()) for (let k = 0; k < count; k += 1) { balls[order[n]] = [150 + row * (R * 1.7320508075688772 + 0.03) + (next() % 100) * 0.0002, 50 + (2 * k - count + 1) * (R + 0.012) + (next() % 100) * 0.0001, 1]; n += 1; }
  return balls;
}
export const newGame = ({ players, seed = Math.floor(Math.random() * 2147483646) + 1, turn = 0, solo = false, rules = 'eight' }) => ({ players, seed, solo, rules, balls: rules === 'nine' ? rackNine(seed) : rack(seed), turn, group: [null, null], broke: false, hand: true, over: false, won: null, why: null, n: 0 });
export const leftOf = (g, k) => { const gr = g.group[k]; if (!gr) return []; const own = []; for (let i = 1; i < 16; i += 1) if (g.balls[i][2] && kind(i) === gr) own.push(i); return own; };
/** What a player may hit first. */
export function targets(g, k = g.turn) {
  if (g.rules === 'nine' && !g.solo) { for (let i = 1; i < 10; i += 1) if (g.balls[i][2]) return [i]; return []; }
  if (g.solo) return g.balls.map((b, i) => (i && b[2] && !g.guards?.includes(i) ? i : 0)).filter(Boolean); if (!g.group[k]) return g.balls.map((b, i) => (i && i !== 8 && b[2] ? i : 0)).filter(Boolean); const own = leftOf(g, k); return own.length ? own : [8];
}
export const canPlace = (g, x, y) => x >= R && y >= R && y <= H - R && x <= (g.broke ? W - R : 50) && !g.balls.some(([bx, by, on], i) => i > 0 && on && (bx - x) * (bx - x) + (by - y) * (by - y) < 4 * R * R + 0.02);
const free = (balls, x, y, me) => !balls.some(([bx, by, on], i) => i !== me && on && (bx - x) * (bx - x) + (by - y) * (by - y) < 4 * R * R + 0.05);
function spot(balls, i, x, y, step) { let p = x; for (let k = 0; k < 400; k += 1) { if (p > W - R || p < R) { step = -step; p = x + step; } if (free(balls, p, y, i)) break; p += step; } balls[i] = [p, y, 1]; }

/** A shot as it is kept and sent: whole numbers only, everything within its limits. */
export function tidy(s) { const a = [clampInt(s?.a?.[0], -100000, 100000), clampInt(s?.a?.[1], -100000, 100000)]; if (!a[0] && !a[1]) a[0] = 1000; const x = [clampInt(s?.s?.[0], -100, 100), clampInt(s?.s?.[1], -100, 100)]; const l = Math.sqrt(x[0] * x[0] + x[1] * x[1]); if (l > 100) { x[0] = Math.trunc(x[0] * 100 / l); x[1] = Math.trunc(x[1] * 100 / l); } return { a, p: clampInt(s?.p, 1, 100), s: x, c: Array.isArray(s?.c) ? [clampInt(s.c[0], 0, 20000), clampInt(s.c[1], 0, 10000)] : null }; }
/** The table with the cue ball where this shot puts it (only when it may be moved). */
export function placed(g, c) { if (!g.hand || !c) return g; const x = c[0] / 100; const y = c[1] / 100; if (!canPlace(g, x, y)) return g; const balls = g.balls.map((b) => b.slice()); balls[0] = [x, y, 1]; return { ...g, balls }; }

/** What the finished shot means. Returns { g, say }: say is what a commentator would call it. */
export function judge(g, sim) {
  const me = g.turn; const him = 1 - me; const balls = sim.balls(); const potted = sim.potted; const cue = potted.includes(0); const eight = potted.includes(8); const objects = potted.filter((i) => i && i !== 8); const next = { ...g, balls, broke: true, hand: false, n: g.n + 1, last: { potted, foul: null } };
  const reset = () => { if (cue) spot(balls, 0, 50, 50, -0.9); };
  if (g.solo) { reset(); next.hand = cue; next.over = !balls.some((b, i) => i && b[2]); if (cue) next.last.foul = 'cue'; if (next.over) { next.won = 0; next.why = 'clear'; } return { g: next, say: next.over ? 'win' : cue ? 'cue' : objects.length || eight ? 'pot' : 'miss' }; }
  if (g.rules === 'nine') return judgeNine(g, sim, next, reset, cue);
  const legal = targets(g, me); let foul = null;
  if (sim.first === null) foul = 'none'; else if (!legal.includes(sim.first)) foul = 'wrong'; else if (cue) foul = 'cue'; else if (!potted.length && !sim.railAfter) foul = 'rail'; if (cue && foul !== 'wrong') foul = 'cue'; next.last.foul = foul;
  if (eight) {
    if (!g.broke) { spot(balls, 8, 150, 50, 0.9); next.last.potted = potted.filter((i) => i !== 8); } else { reset(); const good = !foul && legal[0] === 8; next.over = true; next.won = good ? me : him; next.why = good ? 'eight' : legal[0] === 8 ? 'eight-foul' : 'eight-early'; return { g: next, say: good ? 'win' : 'lose' }; }
  }
  reset();
  if (!foul && g.broke && !g.group[me] && objects.length) { const mine = kind(objects[0]); next.group = [null, null]; next.group[me] = mine; next.group[him] = mine === 'solid' ? 'stripe' : 'solid'; next.last.took = mine; }
  const on = !foul && (g.group[me] ? objects.some((i) => kind(i) === g.group[me]) : objects.length > 0);
  if (foul) { next.turn = him; next.hand = true; } else if (!on) next.turn = him;
  return { g: next, say: foul || (!g.broke ? (objects.length ? 'break' : 'dry') : next.last.took ? 'took' : on ? (objects.length > 1 ? 'two' : 'pot') : objects.length ? 'gift' : 'miss') };
}
/** Nine-ball: hit the lowest number first; the 9 wins whenever it drops on a fair shot. */
function judgeNine(g, sim, next, reset, cue) {
  const me = g.turn; const him = 1 - me; const low = targets(g)[0]; const { balls } = next; const down = sim.potted.filter(Boolean); let foul = null;
  if (cue) foul = 'cue'; else if (sim.first === null) foul = 'none'; else if (sim.first !== low) foul = 'low'; else if (!down.length && !sim.railAfter) foul = 'rail'; next.last.foul = foul; reset();
  if (sim.potted.includes(9)) { if (!foul) { next.over = true; next.won = me; next.why = 'nine'; return { g: next, say: 'win' }; } spot(balls, 9, 150, 50, 0.9); next.last.potted = sim.potted.filter((i) => i !== 9); }
  if (foul) { next.turn = him; next.hand = true; } else if (!down.length) next.turn = him;
  return { g: next, say: foul === 'low' ? 'wrong' : foul || (!g.broke ? (down.length ? 'break' : 'dry') : down.length > 1 ? 'two' : down.length ? 'pot' : 'miss') };
}
/** Ran out of time: the other player gets the table, cue ball in hand. */
export const missed = (g) => ({ ...g, turn: 1 - g.turn, hand: true, n: g.n + 1, last: { potted: [], foul: 'time' } });
/** A whole shot at once, without drawing it. */
export function playShot(g, shot) { const s = tidy(shot); const at = placed(g, s.c); const sim = new Sim(at.balls); sim.strike(s); sim.finish(); return { ...judge(at, sim), sim }; }

// ---------- where a ball will go, for the aiming line ----------
export function sight(balls, ax, ay) {
  const n = Math.sqrt(ax * ax + ay * ay) || 1; const dx = ax / n; const dy = ay / n; const [x, y] = balls[0]; let best = Infinity; let hit = 0;
  for (let i = 1; i < 16; i += 1) { if (!balls[i][2]) continue; const ex = balls[i][0] - x; const ey = balls[i][1] - y; const along = ex * dx + ey * dy; if (along <= 0) continue; const off = ex * ex + ey * ey - along * along; if (off >= 4 * R * R) continue; const t = along - Math.sqrt(4 * R * R - off); if (t < best) { best = t; hit = i; } }
  let wall = Infinity; if (dx > 0) wall = Math.min(wall, (W - R - x) / dx); if (dx < 0) wall = Math.min(wall, (R - x) / dx); if (dy > 0) wall = Math.min(wall, (H - R - y) / dy); if (dy < 0) wall = Math.min(wall, (R - y) / dy); wall = Math.max(0, wall);
  if (best > wall) return { x: x + dx * wall, y: y + dy * wall, hit: 0, dx, dy }; best = Math.max(0, best); const gx = x + dx * best; const gy = y + dy * best; const ox = (balls[hit][0] - gx) / (2 * R); const oy = (balls[hit][1] - gy) / (2 * R); const f = dx * ox + dy * oy;
  return { x: gx, y: gy, hit, dx, dy, ox, oy, full: f, cx: dx - f * ox, cy: dy - f * oy };
}

// ---------- Chirpy at the table ----------
const MOUTH = [[1.6, 1.6], [100, 0.4], [198.4, 1.6], [1.6, 98.4], [100, 99.6], [198.4, 98.4]];
const clear = (balls, x1, y1, x2, y2, skip, room = 2 * R) => { const dx = x2 - x1; const dy = y2 - y1; const l = dx * dx + dy * dy || 1; for (let i = 1; i < 16; i += 1) { if (!balls[i][2] || skip.includes(i)) continue; let k = ((balls[i][0] - x1) * dx + (balls[i][1] - y1) * dy) / l; k = k < 0 ? 0 : k > 1 ? 1 : k; const ex = balls[i][0] - x1 - dx * k; const ey = balls[i][1] - y1 - dy * k; if (ex * ex + ey * ey < room * room - 0.3) return false; } return true; };
/** Every plain pot from where the cue ball lies: which ball, which pocket, how to aim, how hard it is. */
export function pots(g, list = targets(g)) {
  const [x, y] = g.balls[0]; const out = [];
  for (const i of list) { const [bx, by] = g.balls[i]; for (let n = 0; n < 6; n += 1) {
    const [mx, my] = MOUTH[n]; let px = mx - bx; let py = my - by; const pl = Math.sqrt(px * px + py * py); if (pl < 0.5) continue; px /= pl; py /= pl; if (n % 3 === 1 && Math.abs(py) < 0.42) continue; // too thin for a side pocket
    const hx = bx - px * 2 * R; const hy = by - py * 2 * R; if (hx < R - 0.3 || hx > W - R + 0.3 || hy < R - 0.3 || hy > H - R + 0.3) continue; const ax = hx - x; const ay = hy - y; const al = Math.sqrt(ax * ax + ay * ay); if (al < 0.4) continue; const cut = (ax * px + ay * py) / al; if (cut < 0.22) continue;
    if (!clear(g.balls, x, y, hx, hy, [i]) || !clear(g.balls, bx, by, mx, my, [i])) continue;
    out.push({ i, n, ax: ax / al, ay: ay / al, cut, far: al + pl, pl, al, ease: cut * cut / (1 + (al + 1.6 * pl) / 130) });
  } }
  return out.sort((a, b) => b.ease - a.ease);
}
const LEVELS = { easy: { miss: 0.048, look: 5, deep: 1 }, smart: { miss: 0.0085, look: 7, deep: 2 }, pro: { miss: 0.0022, look: 9, deep: 3 }, master: { miss: 0.0007, look: 9, deep: 6 } };
const rnd = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1;
const pause = () => new Promise((ok) => { setTimeout(ok, 0); });
function worth(g, r) { // how good the table is for the player who just shot
  const n = r.g; if (n.over) return n.won === g.turn ? 1000 : -1000; if (n.last.foul) return -120; const own = (r.g.last.potted || []).filter((i) => i && i !== 8).length; if (n.turn === g.turn) { const next = pots(n)[0]; return 100 + own * 6 + (next ? next.ease * 60 : 0); } const his = pots(n)[0]; return -(his ? his.ease * 60 : 0) + 12;
}
/** Chirpy's shot. He tries his ideas in his head on the same table, then his wing shakes a little, more on the easier levels. */
export async function think(g0, level = 'smart', stop = () => false) {
  const L = LEVELS[level] || LEVELS.smart; let g = g0; let best = null; const list = targets(g);
  const tryOut = async (shot) => { const r = playShot(g, shot); const v = worth(g, r); if (!best || v > best.v) best = { v, shot: { ...shot, c: g === g0 ? shot.c : [Math.round(g.balls[0][0] * 100), Math.round(g.balls[0][1] * 100)] } }; await pause(); };
  if (!g.broke && g.rules === 'nine') { const y = 5000 + Math.round(rnd() * 1800); return { a: [Math.round((g.balls[1][0] - 50) * 1000), Math.round((g.balls[1][1] - y / 100) * 1000 + rnd() * (level === 'easy' ? 1800 : 300))], p: level === 'easy' ? 84 : 97, s: [0, 0], c: [5000, y] }; }
  if (!g.broke) return { a: [Math.round(100000), Math.round(rnd() * (level === 'easy' ? 2600 : 900))], p: level === 'easy' ? 82 : 96, s: [0, level === 'easy' ? 0 : -12], c: [Math.round(4700 + rnd() * 250), Math.round(5000 + rnd() * 900)] };
  if (g.hand) { // cue ball in hand: stand it behind the easiest ball
    let spotBest = null; for (const i of list) for (let n = 0; n < 6; n += 1) { const [bx, by] = g.balls[i]; const [mx, my] = MOUTH[n]; const l = Math.sqrt((mx - bx) ** 2 + (my - by) ** 2) || 1; const px = (mx - bx) / l; const py = (my - by) / l; for (const back of [16, 26, 12]) for (const side of [0, 5, -5]) { const x = Math.round((bx - px * (back + 2 * R) - py * side) * 100) / 100; const y = Math.round((by - py * (back + 2 * R) + px * side) * 100) / 100; if (!canPlace(g, x, y)) continue; const t = placed(g, [Math.round(x * 100), Math.round(y * 100)]); const p = pots(t, [i])[0]; if (p && (!spotBest || p.ease > spotBest.e)) spotBest = { e: p.ease, t }; } }
    if (spotBest) g = spotBest.t; await pause();
  }
  const ideas = pots(g).slice(0, L.look); const scale = 100000;
  for (const q of ideas) { if (stop()) return null; const need = Math.min(92, Math.max(16, 15 + Math.sqrt(q.pl / Math.max(0.3, q.cut) + q.al * 0.55) * 2.6)); const ways = [[need, 0], [Math.min(100, need * 1.35), -45], [need * 1.12, 40], [need * 0.86, 0, 0], [need * 1.2, 0, 45], [need * 1.2, 0, -45]].slice(0, L.deep);
    for (const [p, top, side = 0] of ways) { await tryOut({ a: [Math.round(q.ax * scale), Math.round(q.ay * scale)], p: Math.round(Math.min(100, p)), s: [side, top], c: null }); if (stop()) return null; } }
  if (!best || best.v < (level === 'master' ? 60 : 0)) { // nothing plain: look for any honest contact, off a cushion too; the master also leaves nothing behind
    const [x, y] = g.balls[0]; const tries = []; for (const i of list) { const [bx, by] = g.balls[i]; for (const o of [0, 0.5, -0.5]) { const dx = bx - x; const dy = by - y; const l = Math.sqrt(dx * dx + dy * dy) || 1; tries.push([dx - (dy / l) * o * 2 * R, dy + (dx / l) * o * 2 * R]); } tries.push([bx - x, -by + 2 * R - y], [bx - x, 2 * H - 2 * R - by - y], [-bx + 2 * R - x, by - y], [2 * W - 2 * R - bx - x, by - y]); }
    for (const [dx, dy] of tries.slice(0, level === 'easy' ? 10 : 34)) { if (stop()) return null; const l = Math.sqrt(dx * dx + dy * dy) || 1; await tryOut({ a: [Math.round((dx / l) * scale), Math.round((dy / l) * scale)], p: (level === 'master' ? 16 : 34) + Math.round(Math.random() * (level === 'master' ? 40 : 22)), s: [0, 0], c: null }); if (best && best.v > 60) break; }
  }
  const s = best?.shot || { a: [scale, 0], p: 40, s: [0, 0], c: null }; const w = rnd() * L.miss; const [ax, ay] = s.a; // the shake
  return { ...s, a: [Math.round(ax - ay * w), Math.round(ay + ax * w)], p: Math.min(100, Math.max(8, Math.round(s.p * (1 + rnd() * (level === 'easy' ? 0.14 : 0.04))))) };
}
