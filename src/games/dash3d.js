// ============================================================
// Chirpy Dash in 3D (owner, 2026-12-24; the bigger version the same day: "ache se … details add kro … jaise jaise dorega speed badhti
// jayegi, ek baar bhi thuka to game over … interesting"). Chirpy runs through four parts of town that follow one another: the
// bazaar, a mango garden, a palace road at dusk and the night bazaar. He only ever gets faster, and one bump ends the run.
// What everything looks like is in dashparts.js, what comes down the street in track.js; the bird is the one from his nest
// (src/chirpy3d/rig.js). Loaded only when someone opens the game; draws less by itself on a slow phone.
// ============================================================
import {
  BufferAttribute, CanvasTexture, CircleGeometry, Color, DirectionalLight, Fog, Group, HemisphereLight, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, SphereGeometry, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Chirpy } from '../chirpy3d/rig.js';
import { Motion } from '../chirpy3d/motion.js';
import * as sound from '../chirpy3d/sound.js';
import { sfx } from './gameSound.js';
import * as P from './dashparts.js';
import { LANE_W, LOW, POWER_S, TALL, Track, ZONES, ZONE_M, speedAt, stops, zoneAt } from './track.js';

const { sin, cos, min, max, abs, PI, floor } = Math; const FAR = 92; const SIZE = 0.56; const FEET = 1.87 * SIZE; const M = 0.55; // metres in a street unit
const SEG = 7.7; const N = 13; const LOOP = SEG * N; const lerp = (a, b, t) => a + (b - a) * t; const G = 25;
// The light of each part of town: [sky top, horizon and haze, sun, how bright, sky light, the ground, beside the road, how much the night lights show]
const LIGHT = [['#4FB0DE', '#FCE6C0', '#FFF0D2', 2.2, 1.0, '#FFFFFF', '#E6C79A', 0], ['#3FA9D8', '#DDF3D2', '#FFF6D8', 2.3, 1.08, '#F2E4BE', '#7DBB5E', 0], ['#7C4A8C', '#FFB08A', '#FFC08A', 2.0, 0.95, '#F6CDB4', '#D79A78', 0.25], ['#0E1A42', '#4A3C7C', '#AFC0FF', 1.0, 0.86, '#B9AEDD', '#4C4470', 1]]
  .map(([a, b, c, k, s, g, e, n]) => ({ a: new Color(a), b: new Color(b), c: new Color(c), k, s, g: new Color(g), e: new Color(e), n }));
const BIRDS = ['#2A9DC9', '#E2466B', '#F28C1B', '#7B4BB0', '#3F9C52'];
const POWER_LOOK = { magnet: '#FF8A8A', wings: '#FFE08A', star: '#FFD452' };

export class Dash {
  constructor(canvas, on = {}) { this.canvas = canvas; this.on = on; this.dead = false; this.state = 'wait'; this.last = 0; this.slow = 0; this.bend = { value: 0 }; this.random = on.random || Math.random; this.t = 0; }

  /** The world drops gently away with distance, whatever it is drawn with. */
  #bent(m, key) { m.onBeforeCompile = (s) => { s.uniforms.uBend = this.bend; s.vertexShader = `uniform float uBend;\n${s.vertexShader}`.replace('#include <project_vertex>', '#include <project_vertex>\n { float far_ = max(0., -mvPosition.z - 6.); mvPosition.y -= far_ * far_ * .0021; mvPosition.x += far_ * far_ * uBend; gl_Position = projectionMatrix * mvPosition; }'); }; m.customProgramCacheKey = () => `dash-${key}`; return m; }
  #soft(o = {}) { return this.#bent(new MeshLambertMaterial({ vertexColors: true, ...o }), 'soft'); }
  #flat(o = {}) { return this.#bent(new MeshBasicMaterial({ ...o }), 'flat'); }

  async start(look) {
    try { this.r = new WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); } catch { return false; }
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.on.fail?.(); });
    const small = min(window.innerWidth, window.innerHeight) < 600; this.dpr = min(window.devicePixelRatio || 1, small ? 1.6 : 1.4); this.shells = small ? 8 : 11;
    const s = this.scene = new Scene(); this.cam = new PerspectiveCamera(52, 1, 0.1, 240); s.fog = new Fog('#FCE6C0', 34, FAR - 6);
    this.sun = new DirectionalLight('#FFF0D2', 2.2); this.sun.position.set(-4, 8, 5); this.sky = new HemisphereLight('#FFFFFF', '#E3B27C', 1); s.add(this.sun, this.sky);
    const pm = new PMREMGenerator(this.r); this.env = pm.fromScene(new RoomEnvironment(), 0.04); s.environment = this.env.texture; s.environmentIntensity = 0.5; pm.dispose(); this.o = new Object3D(); this.c = new Color();
    this.mat = this.#soft(); this.lit = this.#flat({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false });
    this.geo = { crate: P.crate(), matka: P.matka(), cloth: P.cloth(), cloth2: P.cloth(['#1F6E8C', '#14455C', '#F7E7C6']), cart: P.cart(), chai: P.chai(), auto: P.auto(), bed: P.charpai(), magnet: P.magnet(), wings: P.wings(), star: P.star(), mango: P.mango(), toran: P.toran(), lamp: P.lamp(), pot: P.pot() };
    this.#town(); this.#heavens(); this.#many();
    const b = this.bird = new Chirpy({ shells: this.shells, shadows: false }); await b.load(); if (this.dead) return false; if (look) await b.wear(look).catch(() => {}); if (this.dead) return false; b.group.scale.setScalar(SIZE); b.group.rotation.y = PI; s.add(b.group);
    this.m = new Motion(b); this.m.film = (p) => this.#pose(p); this.pool = {}; this.rows = []; this.gifts = []; this.#reset(); this.#fit(); this.ro = new ResizeObserver(() => this.#fit()); this.ro.observe(this.canvas.parentElement); this.#controls();
    if (this.r.extensions.has('KHR_parallel_shader_compile')) await this.r.compileAsync(s, this.cam).catch(() => {}); if (this.dead) return false; this.#loop(performance.now()); return true;
  }

  // ---------- the town ----------
  #town() {
    const s = this.scene; const tex = P.road(); tex.repeat.set(3.2, 34); this.tex = tex; const flat = (w, y, map) => { const g = new PlaneGeometry(w, 102, 1, 60); g.rotateX(-PI / 2); g.translate(0, y, -43); g.setAttribute('color', new BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); const m = this.#soft(map ? { map } : {}); s.add(new Mesh(g, m)); return m; }; this.roadMat = flat(9.6, 0, tex); this.sideMat = flat(60, -0.05);
    this.kerb = new Mesh(P.kerb(), this.mat); s.add(this.kerb);
    const shops = [0, 1, 2, 3, 4].map(P.shop); const garden = [0, 1, 2, 3].map(P.garden); const palace = [0, 1, 2].map(P.palace); const night = [0, 1, 2, 3, 4].map(P.nightLights); const lamps = P.diyas();
    this.fronts = [(k) => [shops[k % 5], night[k % 5]], (k) => [garden[k % 4], null], (k) => [palace[k % 3], lamps], (k) => [shops[(k * 2 + 1) % 5], night[k % 5]]];
    this.side = []; for (const e of [-1, 1]) for (let i = 0; i < N; i++) { const g = new Group(); const front = new Mesh(shops[0], this.mat); const glow = new Mesh(night[0], this.lit); g.add(front, glow); g.position.set(e * 5.6, 0, 8 - i * SEG); g.rotation.y = e < 0 ? 0 : PI; g.userData = { front, glow, k: i * 2 + (e > 0 ? 3 : 0) }; s.add(g); this.side.push(g); }
    this.decor = []; const put = (geo, x, z) => { const m = new Mesh(geo, this.mat); m.position.set(x, 0, z); s.add(m); this.decor.push(m); }; for (let i = 0; i < 4; i++) put(this.geo.toran, 0, -8 - i * 23.1); for (let i = 0; i < 6; i++) { put(this.geo.lamp, i % 2 ? 4.35 : -4.35, -3 - i * 15.4); put(this.geo.pot, i % 2 ? -4.4 : 4.4, -7 - i * 15.4); }
    const gates = [['#E59A86', '#FFEBD8', '#1F7A62'], ['#4C9A4A', '#FFF7DC', '#F28C1B'], ['#C46F52', '#FFEBD4', '#FFF3E2'], ['#3E3A7A', '#F3C04B', '#E2466B']].map(P.gate); this.gates = gates.map((g) => { const m = new Mesh(g, this.mat); m.visible = false; s.add(m); return m; });
  }
  #dress(g, zone) { const [a, b] = this.fronts[zone](g.userData.k); g.userData.front.geometry = a; g.userData.glow.visible = Boolean(b); if (b) g.userData.glow.geometry = b; g.userData.zone = zone; }
  #heavens() {
    const s = this.scene; const sky = (c, o = 1) => new MeshBasicMaterial({ color: c, fog: false, transparent: o < 1, opacity: o, depthWrite: false }); this.far = sky('#F1C9A0'); const line = new Mesh(P.skyline(), this.far); line.position.set(0, -13, -128); line.renderOrder = -3; s.add(line); this.sunDisc = new Mesh(new CircleGeometry(5.5, 40), sky('#FFF6DC', 0.95)); this.sunDisc.renderOrder = -5; s.add(this.sunDisc);
    this.cloudMat = sky('#FFFFFF'); this.clouds = [0, 1, 2, 3, 4, 5].map((i) => { const m = new Mesh(P.cloud(i % 3), this.cloudMat); m.position.set(-52 + i * 21, 16 + ((i * 7) % 5) * 3.2, -112 + (i % 3) * 4); m.scale.setScalar(1.5 + (i % 3) * 0.45); m.renderOrder = -4; s.add(m); return m; });
    this.kites = [['#E2466B', '#FFD24A'], ['#2A62C9', '#FFFFFF'], ['#1F7A62', '#F28C1B']].map((c, i) => { const m = new Mesh(P.kite(c), new MeshBasicMaterial({ vertexColors: true, fog: false })); m.userData = { x: [-15, 11, 2][i], y: [15, 18, 22][i], a: i * 2 }; m.scale.setScalar(1.5); s.add(m); return m; });
  }
  /** Everything there is a lot of: mangoes, shadows on the ground, sparks, wind, neighbours. */
  #many() {
    const s = this.scene; const inst = (g, m, n) => { const q = new InstancedMesh(g, m, n); q.frustumCulled = false; q.count = 0; s.add(q); return q; }; this.fruit = inst(this.geo.mango, this.mat, 140);
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 4, 32, 32, 31); g.addColorStop(0, 'rgba(60,30,10,.62)'); g.addColorStop(0.6, 'rgba(60,30,10,.30)'); g.addColorStop(1, 'rgba(60,30,10,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); this.shadeTex = new CanvasTexture(c); const disc = new PlaneGeometry(2, 2); disc.rotateX(-PI / 2); this.shades = inst(disc, this.#flat({ map: this.shadeTex, transparent: true, depthWrite: false }), 60); this.shades.renderOrder = 1;
    this.sparks = inst(new SphereGeometry(0.08, 6, 5), new MeshBasicMaterial({ color: '#FFFFFF' }), 70); this.sp = Array.from({ length: 70 }, () => ({ t: 9, life: 1, size: 1, c: new Color() })); for (let i = 0; i < 70; i++) this.sparks.setColorAt(i, this.c.set('#fff'));
    this.windMat = new MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0, depthWrite: false, fog: false }); this.wind = inst(new PlaneGeometry(0.035, 3.6).rotateX(-PI / 2), this.windMat, 26); this.gusts = Array.from({ length: 26 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (2.6 + ((i * 37) % 20) / 9), y: 0.6 + ((i * 53) % 34) / 10, z: -((i * 61) % 60) }));
    this.neigh = BIRDS.map((b) => inst(P.neighbour(b), this.mat, 8)); this.stars = Array.from({ length: 5 }, () => { const m = new Mesh(this.geo.star, new MeshBasicMaterial({ vertexColors: true })); m.scale.setScalar(0.34); m.visible = false; s.add(m); return m; });
  }

  #reset() {
    for (const w of this.rows) for (const q of w.things) this.#free(q); for (const q of this.gifts) this.#free(q.m);
    Object.assign(this, { rows: [], mangoes: [], gifts: [], metres: 0, x: 0, y: 0, vy: 0, lane: 1, slide: 0, legs: 0, v: speedAt(0), track: new Track(this.random), nextAt: 0, on_: {}, run: { mangoes: 0, slides: 0, jumps: 0, close: 0, powers: 0, bounces: 0 }, chain: 0, chainT: 0, movedT: 9, back: 0, crash: 0, safe: 0, zone: 0, gateAt: ZONE_M, nextGear: 200, want: 0, fly: 0, squash: 0 });
    this.side.forEach((g) => this.#dress(g, 0)); this.gates.forEach((g) => { g.visible = false; }); this.stars.forEach((q) => { q.visible = false; });
  }
  go() { this.#reset(); this.state = 'run'; let z = -30; while (z > -FAR + 8) { this.#row(z); z -= this.nextAt; } this.nextAt = -FAR + 8 - z; this.m.feel('excited'); sound.setVoice('grown'); this.#ring('excited'); sfx('start'); this.#tell(true); }
  pause(v) { if (this.state === 'run' && v) this.state = 'pause'; else if (this.state === 'pause' && !v) { this.state = 'run'; this.last = 0; } this.on.state?.(this.state); }
  stop() { this.dead = true; cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.offs?.forEach((f) => f()); this.env?.dispose(); this.shadeTex?.dispose(); this.scene?.traverse((o) => { o.geometry?.dispose?.(); const l = Array.isArray(o.material) ? o.material : [o.material]; l.forEach((q) => { q?.map?.dispose?.(); q?.dispose?.(); }); }); this.r?.dispose(); }

  // ---------- what the player asks for ----------
  #side(k) { if (this.state !== 'run' || this.lane + k < 0 || this.lane + k > 2) return; this.lane += k; this.movedT = 0; sfx('swish'); }
  left() { this.#side(-1); }
  right() { this.#side(1); }
  get quick() { return 1 + max(0, this.v - 10) * 0.028; } // everything he does keeps up with how fast he is going
  jump() { if (this.state !== 'run' || this.fly > 0) return; if (this.y <= 0.02) { this.vy = 8.7 * this.quick; this.slide = 0; sfx('hop'); this.#dust(6); } else this.want = 0.16; }
  duck() { if (this.state !== 'run' || this.fly > 0) return; if (this.y > 0.02) this.vy = -17 * this.quick; this.slide = 0.72 / Math.sqrt(this.quick); sfx('slide'); this.#dust(5); }
  #ring(id) { if (sound.wake()) sound.play(id, { over: true }); }
  #controls() {
    const el = this.canvas.parentElement; let from = null; const off = []; const on = (t, e, f, o) => { t.addEventListener(e, f, o); off.push(() => t.removeEventListener(e, f, o)); };
    on(el, 'pointerdown', (e) => { if (e.target.closest('button, a')) return; from = { x: e.clientX, y: e.clientY }; });
    on(el, 'pointermove', (e) => { if (!from) return; const dx = e.clientX - from.x; const dy = e.clientY - from.y; if (max(abs(dx), abs(dy)) < 24) return; from = null; if (abs(dx) > abs(dy)) this.#side(dx > 0 ? 1 : -1); else if (dy < 0) this.jump(); else this.duck(); });
    on(window, 'pointerup', () => { from = null; }); on(window, 'pointercancel', () => { from = null; });
    on(window, 'keydown', (e) => { const f = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'jump', w: 'jump', ' ': 'jump', ArrowDown: 'duck', s: 'duck' }[e.key]; if (!f || this.state !== 'run' || e.target.closest?.('button, input')) return; e.preventDefault(); if (!e.repeat) this[f](); });
    on(document, 'visibilitychange', () => { if (document.hidden) this.pause(true); }); this.offs = off;
  }

  // ---------- the street ----------
  #take(kind) { const l = (this.pool[kind] ||= []); const m = l.pop() || new Mesh(this.geo[kind], this.mat); m.userData = { kind }; m.visible = true; m.rotation.set(0, 0, 0); m.scale.setScalar(1); if (!m.parent) this.scene.add(m); return m; }
  #free(m) { m.visible = false; (this.pool[m.userData.kind] ||= []).push(m); }
  #row(z) {
    const w = this.track.next(this.metres - z * M); const x = (l) => (l - 1) * LANE_W; const things = w.lanes.map((kind, l) => { if (!kind) return null; const m = this.#take(kind === 'cloth' && this.random() < 0.45 ? 'cloth2' : kind); const u = m.userData; u.is = kind; u.lane = l; u.off = 0; u.pace = 0; if (kind === 'auto' && this.metres > 250) { u.pace = 0.16; u.off = z * 0.16; } m.position.set(x(l), 0, z + u.off); return m; }).filter(Boolean); this.rows.push({ z, things, done: false });
    if (w.mangoes) { const { lane, arc } = w.mangoes; const n = arc === 'high' ? 9 : 6; for (let i = 0; i < n; i++) { const u = i / (n - 1); this.mangoes.push({ x: x(lane), y: arc === 'high' ? 1.6 + 3.1 * sin(u * PI) : arc ? 0.75 + 1.35 * sin(u * PI) : 0.75, z: arc === 'high' ? z - 1 - i * 1.75 : z + 4.2 - i * 1.7, a: i * 0.5 }); } }
    if (w.power) { const m = this.#take(w.power.id); m.position.set(x(w.power.lane), 1.1, z - 6); m.scale.setScalar(1.25); this.gifts.push({ m, id: w.power.id }); } this.nextAt = w.gap;
  }
  #gain(n, x, y, z) { this.run.mangoes += n; this.chain = this.chainT > 0 ? this.chain + 1 : 1; this.chainT = 0.9; this.#burst(x, y, z, 4, '#FFD24A', 0.45); sfx('mango', this.chain); if (this.chain % 25 === 0) this.#say(`${this.chain} mangoes in a row!`, 'right'); }
  #say(text, ring) { this.on.say?.(text); if (ring) this.#ring(ring); }
  #power(id) {
    this.run.powers += 1; this.on_[id] = POWER_S[id]; this.#burst(this.x, 1.3 + this.y, 0, 26, POWER_LOOK[id], 0.8); this.#say({ magnet: 'Mango magnet!', wings: 'Wings! Up we go!', star: 'Double mangoes!' }[id], id === 'wings' ? 'fly' : 'right');
    if (id === 'wings') { this.fly = POWER_S.wings; this.slide = 0; const span = this.v * POWER_S.wings; let l = this.lane; for (let z = -16; z > -span + 6; z -= 2.1) { if (floor(-z / 2.1) % 7 === 0) l = max(0, min(2, l + [-1, 0, 1][floor(this.random() * 3)])); this.mangoes.push({ x: (l - 1) * LANE_W, y: 5.15, z, a: z, sky: true }); } } this.#tell(true);
  }
  #bump(q) {
    const k = q.userData.is; this.state = 'over'; this.crash = 0.0001; this.back = 7; this.vy = 4.2; this.fly = 0; this.m.feel(null); const mid = 1.2 + this.y; this.#burst(this.x, mid, 0.3, 26, k === 'crate' ? '#FFB21E' : k === 'matka' ? '#C8623A' : '#FFFFFF', 0.9); this.#burst(this.x, mid, 0.2, 12, '#12A36F', 1.1);
    if (LOW.includes(k)) q.userData.toss = true; sfx('crash'); this.#ring('surprised'); window.setTimeout(() => { if (!this.dead && this.state === 'over') this.#ring('wrong'); }, 520); try { navigator.vibrate?.(90); } catch { /* not allowed */ } this.#tell(true); this.on.state?.('crash');
  }
  #tell(now) { const t = performance.now(); if (!now && t - (this.toldAt || 0) < 90) return; this.toldAt = t; this.on.tick?.({ metres: floor(this.metres), ...this.run, speed: this.v / speedAt(0), powers_: Object.entries(this.on_).filter(([, s]) => s > 0).map(([id, s]) => [id, s / POWER_S[id]]), zone: this.zone }); }

  /** Running, jumping, sliding, flying: what his body does. Springs in motion.js carry it. */
  #pose(p) {
    const t = this.t; if (this.state === 'over') { const d = min(1, this.crash * 3); p.pitch -= 16 * d; p.headR += 13 * sin(t * 5); p.headY += 10 * cos(t * 5); p.lidU += 0.42 * d; p.wR += 18 * d; p.wL += 18 * d; p.jaw += 9 * d; p.eyeX += 0.5 * sin(t * 6); p.eyeY += 0.5 * cos(t * 6); p.squash -= 0.05 * d; return; } if (this.state === 'wait') { p.squash += 0.012 * sin(t * 2.4); p.headY += 10 * sin(t * 0.9); p.y += 0.03 * abs(sin(t * 3)); return; }
    const a = this.legs; const s = sin(a); const air = this.y > 0.05; const low = this.slide > 0 && !air; const hot = min(1, (this.v - 10) / 18);
    if (this.fly > 0) { p.fast = 1; p.pitch += 30; p.headP -= 22; p.tail -= 10; p.stepR += 0.1; p.stepL += 0.1; p.roll += 5 * sin(t * 3); } else if (air) { p.fast = 1; p.pitch += this.vy > 0 ? -8 : 12; p.stepR += 0.16; p.stepL += 0.16; p.tail -= 14; p.jaw += 8; } else if (low) { p.pitch += 46; p.squash -= 0.2; p.headP -= 38; p.bR += 26; p.bL += 26; p.tail += 26; p.lidU += 0.18; } else {
      p.pitch += 12 + 13 * hot; p.y += 0.10 * abs(cos(a)); p.squash += 0.03 * cos(a * 2); p.roll += 5 * s; p.chestY += 7 * s; p.stepR += 0.24 * max(0, s); p.stepL += 0.24 * max(0, -s); p.wR += 34 + 20 * s - 26 * hot; p.wL += 34 - 20 * s - 26 * hot; p.bR += 14 + 22 * hot; p.bL += 14 + 22 * hot; p.headP -= 8 + 11 * hot; p.tail += 6 + 8 * s; }
    p.roll += (this.x - (this.lane - 1) * LANE_W) * -12;
  }
  #step(real) {
    const run = this.state === 'run'; const over = this.state === 'over'; if (over) this.crash += real; const dt = over && this.crash < 0.55 ? real * 0.3 : real; this.t += dt; // the bump itself is seen slowly
    if (run) {
      this.v += (speedAt(this.metres) * (this.fly > 0 ? 1.12 : 1) - this.v) * min(1, dt * 1.4); const d = this.v * dt; this.metres += d * M; this.legs += dt * (9.5 + this.v * 0.46); this.movedT += dt; if (this.chainT > 0) this.chainT -= dt; for (const k in this.on_) if (this.on_[k] > 0) this.on_[k] -= dt;
      this.x += ((this.lane - 1) * LANE_W - this.x) * min(1, dt * (12.5 + this.v * 0.16)); const q = this.quick;
      if (this.fly > 0) { this.fly -= dt; this.vy = 0; this.y += ((this.fly > 0.45 ? 4.35 + 0.12 * sin(this.t * 4) : 2.6) - this.y) * min(1, dt * 4.5); if (this.fly <= 0) { this.safe = 1.3; this.#say('Landing!'); } }
      else if (this.y > 0 || this.vy > 0) { this.vy -= G * q * q * dt; this.y += this.vy * dt; if (this.y <= 0) { this.y = 0; this.vy = 0; sfx('down'); this.#dust(5); if (this.want > 0) this.jump(); } }
      if (this.want > 0) this.want -= dt; if (this.slide > 0 && this.y < 0.05) this.slide -= dt; if (this.safe > 0) this.safe -= dt;
      this.#world(d); this.nextAt -= d; if (this.nextAt <= 0) this.#row(-FAR + 8); if (this.metres >= this.nextGear) { this.nextGear += 250; if (this.state === 'run') this.#say('Faster!', 'spin'); } if (this.y < 0.02 && this.slide <= 0 && floor(this.legs / PI) !== this.foot) { this.foot = floor(this.legs / PI); this.#dust(1); } if (this.state === 'run') this.#tell(false);
    } else if (this.state === 'wait') this.#world(dt * 1.2, true);
    else if (over) { this.back *= max(0, 1 - dt * 3.2); this.#world(-this.back * dt, false, true); this.vy -= G * dt; this.y = max(0, this.y + this.vy * dt); if (!this.told && this.crash > 1.25) { this.told = true; this.on.over?.({ metres: floor(this.metres), ...this.run }); this.on.state?.('over'); } }
    if (!over) this.told = false; const g = this.bird.group; g.position.set(this.x, FEET + this.y, 0); g.visible = !(run && this.safe > 0 && floor(this.safe * 10) % 2 === 0); const want = this.state === 'wait' || (over && this.crash > 0.5) ? 0.3 : PI; g.rotation.y += (want - g.rotation.y) * min(1, real * 6);
    this.m.step(dt); if (run && this.y < 0.05 && this.slide <= 0) { const s = sin(this.legs); const c = cos(this.legs); const b = this.bird.bones; b.footR.position.z += 0.42 * c; b.footL.position.z -= 0.42 * c; b.footR.rotation.x += 0.5 * max(0, s); b.footL.rotation.x += 0.5 * max(0, -s); }
    this.stars.forEach((m, i) => { m.visible = over && this.crash > 0.35; if (m.visible) { const a = this.t * 3.4 + (i * 2 * PI) / 5; m.position.set(this.x + 0.72 * cos(a), 2.05 + this.y + 0.08 * sin(a * 2), 0.72 * sin(a)); m.rotation.y = -a; } });
    this.#air(dt); this.#look(real);
  }
  #world(d, idle = false, still = false) {
    this.tex.offset.y += (d / 102) * 34; this.kerb.position.z = (((this.kerb.position.z + d) % 6) + 6) % 6; const ahead = zoneAt(this.metres + (LOOP - 14) * M);
    for (const m of this.side) { m.position.z += d; if (m.position.z > 14) { m.position.z -= LOOP; if (!idle) this.#dress(m, ahead); } } for (const m of this.decor) { m.position.z += d; if (m.position.z > 9) m.position.z -= 92.4; }
    if (!idle && !still && (this.gateAt - this.metres) / M < LOOP - 14 && !this.gateUp) { const g = this.gates[zoneAt(this.gateAt)]; g.visible = true; g.position.z = -(this.gateAt - this.metres) / M; this.gateUp = g; } if (this.gateUp) { this.gateUp.position.z += d; if (this.gateUp.position.z > 0 && this.zone !== zoneAt(this.metres)) { this.zone = zoneAt(this.metres); this.#say(ZONES[this.zone].name); } if (this.gateUp.position.z > 10) { this.gateUp.visible = false; this.gateUp = null; this.gateAt += ZONE_M; } }
    let sh = 0; const o = this.o; const shade = (x, z, w, l) => { if (sh >= 58) return; o.position.set(x, 0.025, z); o.rotation.set(0, 0, 0); o.scale.set(w, 1, l); o.updateMatrix(); this.shades.setMatrixAt(sh++, o.matrix); }; const high = 1 / (1 + this.y * 0.35); shade(this.x, 0, 0.72 * high, 0.62 * high);
    if (idle) { this.fruit.count = 0; this.shades.count = sh; this.shades.instanceMatrix.needsUpdate = true; this.#neighbours(); return; }
    for (const w of this.rows) {
      w.z += d; for (const q of w.things) { const u = q.userData; u.off -= d * (u.off < -0.01 ? -u.pace : 0); if (u.off > 0) u.off = 0; q.position.z = w.z + u.off; const k = u.is; const tall = TALL.includes(k); shade(q.position.x, q.position.z, k === 'cloth' ? 1.15 : 1.12, k === 'cloth' ? 0.3 : k === 'auto' ? 1.75 : tall ? 1.3 : 0.85); if (u.toss) { q.position.y += 0.02; q.rotation.x -= 0.02; } if (k === 'auto') q.position.y = 0.02 * abs(sin(this.t * 18)); if (still) continue;
        const deep = k === 'cart' || k === 'chai' ? 0.92 : k === 'auto' ? 1.28 : 0.42; const near = abs(q.position.x - this.x) < (tall ? 1.10 : 1.18);
        if (abs(q.position.z) < deep + 0.26 && near) { if (k === 'bed') { if (this.y < 0.5 && this.vy <= 0.1 && !u.used) { u.used = true; this.vy = 13.2 * Math.sqrt(this.quick); this.y = max(this.y, 0.06); this.slide = 0; this.run.bounces += 1; this.#say('Boing!', 'catch'); this.#dust(10); } } else if (this.safe <= 0 && stops(k, this.y, this.slide > 0)) { this.#bump(q); return; } } }
      if (!w.done && w.z > 1.7 && !still) { w.done = true; const mine = w.things.find((q) => q.userData.lane === this.lane); const k = mine?.userData.is; if (this.fly <= 0) { if (LOW.includes(k)) this.run.jumps += 1; if (k === 'cloth') this.run.slides += 1; if (this.movedT < 0.42 && w.things.some((q) => TALL.includes(q.userData.is) && abs(q.userData.lane - this.lane) === 1)) { this.run.close += 1; this.#say('Close one! +10', 'curious'); } } }
    }
    while (this.rows.length && this.rows[0].z > 9) this.rows.shift().things.forEach((q) => this.#free(q));
    let n = 0; const pull = this.on_.magnet > 0; const twice = this.on_.star > 0 ? 2 : 1; const cy = this.y + 0.75;
    this.mangoes = this.mangoes.filter((q) => {
      q.z += d; if (!still) { if (pull && q.z > -15 && q.z < 3 && !(q.sky && this.y < 2)) { q.pull = min(1, (q.pull || 0) + 0.04); q.x += (this.x - q.x) * 0.16 * q.pull * 2; q.y += (cy - q.y) * 0.16 * q.pull * 2; } if (q.z > 7) return false; if (abs(q.z) < 0.85 && abs(q.x - this.x) < 0.98 && abs(q.y - cy) < 1.1) { this.#gain(twice, q.x, q.y, 0); return false; } } if (n < 140 && q.z > -FAR) { o.position.set(q.x, q.y + 0.07 * sin(this.t * 4 + q.a), q.z); o.rotation.set(0, this.t * 2.6 + q.a, 0.15); o.scale.setScalar(twice > 1 ? 1.25 : 1); o.updateMatrix(); this.fruit.setMatrixAt(n++, o.matrix); if (q.y < 1.2 && q.z > -45) shade(q.x, q.z, 0.26, 0.24); } return true; }); this.fruit.count = n; this.fruit.instanceMatrix.needsUpdate = true;
    this.gifts = this.gifts.filter((q) => { q.m.position.z += d; q.m.position.y = 1.15 + 0.14 * sin(this.t * 3); q.m.rotation.y = this.t * 2.2; shade(q.m.position.x, q.m.position.z, 0.5, 0.45); if (!still && abs(q.m.position.z) < 0.95 && abs(q.m.position.x - this.x) < 1.05 && this.y < 2.1) { this.#free(q.m); this.#power(q.id); return false; } if (q.m.position.z > 8) { this.#free(q.m); return false; } return true; });
    this.shades.count = sh; this.shades.instanceMatrix.needsUpdate = true; this.#neighbours();
  }
  /** Small birds hop on the window ledges and garden fences as he passes. */
  #neighbours() { const o = this.o; const c = [0, 0, 0, 0, 0]; const spot = [[-0.02, 5.15, 1.1], [0.02, 0.92, 1.6], [0.1, 5.32, -1.2], [-0.02, 5.15, -1.4]]; const tops = [5.75, 6.75, 5.15, 6.25, 5.45]; this.side.forEach((g, i) => { if (i % 2 && g.userData.zone !== 1) return; const z = g.userData.zone ?? 0; const s = spot[z]; const shop = z === 0 ? g.userData.k % 5 : (g.userData.k * 2 + 1) % 5; const y = z === 0 || z === 3 ? tops[shop] - 0.03 : s[1]; const k = i % 5; if (c[k] >= 8) return; const hop = abs(sin(this.t * (5 + (i % 3)) + i)) * (g.position.z > -34 ? 0.24 : 0.06); const e = g.rotation.y ? -1 : 1; o.position.set(g.position.x + e * (s[0] + 0.02), y + hop, g.position.z + s[2] * e); o.rotation.set(0, e * 0.9, 0.1 * sin(this.t * 6 + i)); o.scale.setScalar(1.15); o.updateMatrix(); this.neigh[k].setMatrixAt(c[k]++, o.matrix); }); this.neigh.forEach((m, k) => { m.count = c[k]; m.instanceMatrix.needsUpdate = true; }); }
  #burst(x, y, z, n, c, life = 0.6, up = 1) { for (const p of this.sp) { if (n <= 0) break; if (p.t < p.life) continue; n -= 1; Object.assign(p, { t: 0, life, x, y, z, vx: (Math.random() - 0.5) * 5.5, vy: (1.5 + Math.random() * 3.5) * up, vz: (Math.random() - 0.5) * 3, size: 0.7 + Math.random() * 0.8 }); p.c.set(c); } }
  #dust(n) { for (const p of this.sp) { if (n <= 0) break; if (p.t < p.life) continue; n -= 1; Object.assign(p, { t: 0, life: 0.42, x: this.x + (Math.random() - 0.5) * 0.7, y: 0.08, z: 0.25, vx: (Math.random() - 0.5) * 1.6, vy: 1 + Math.random(), vz: 3 + Math.random() * 3, size: 1 + Math.random() }); p.c.set('#F3DDB8'); } }
  #air(dt) {
    const o = this.o; let n = 0; for (const p of this.sp) { p.t += dt; const u = p.t / p.life; if (u >= 1) continue; p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; o.position.set(p.x, max(0.05, p.y), p.z); o.rotation.set(0, 0, 0); o.scale.setScalar((1 - u) * p.size); o.updateMatrix(); this.sparks.setMatrixAt(n, o.matrix); this.sparks.setColorAt(n, p.c); n += 1; } this.sparks.count = n; this.sparks.instanceMatrix.needsUpdate = true; this.sparks.instanceColor.needsUpdate = true;
    const blow = this.state === 'run' ? max(0, min(1, (this.v - 13) / 12)) : 0; this.windMat.opacity = 0.34 * blow; this.wind.visible = blow > 0.02; if (this.wind.visible) { this.gusts.forEach((q, i) => { q.z += this.v * 2.1 * dt; if (q.z > 6) q.z -= 62; o.position.set(q.x + this.x * 0.4, q.y + this.y * 0.8, q.z); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 0.6 + blow); o.updateMatrix(); this.wind.setMatrixAt(i, o.matrix); }); this.wind.count = 26; this.wind.instanceMatrix.needsUpdate = true; }
    this.kites.forEach((m) => { const u = m.userData; m.position.set(u.x + 3 * sin(this.t * 0.35 + u.a), u.y + 1.2 * sin(this.t * 0.8 + u.a), -58); m.rotation.set(0, 0.4 * sin(this.t * 0.9 + u.a), 0.35 * sin(this.t * 0.6 + u.a)); }); this.clouds.forEach((m, i) => { m.position.x += dt * (0.25 + (i % 3) * 0.12); if (m.position.x > 66) m.position.x = -66; });
  }
  #look(dt) {
    const near = this.state === 'wait' || this.state === 'over'; const c = this.cam; const tall = this.tall; const goal = near ? [this.x * 0.9 + (this.state === 'over' ? 0 : 0.1), 1.8, tall ? 5.3 : 4.3, tall ? (this.state === 'over' ? -0.75 : 0.1) : 1.05] : [this.x * 0.62, (tall ? 3.75 : 3.3) + this.y * 0.62, tall ? 6.7 : 5.7, 1.15 + this.y * 0.55]; const k = this.cx ? min(1, dt * (this.state === 'over' ? 2.6 : 5)) : 1; this.cx ||= [...goal]; goal.forEach((v, i) => { this.cx[i] += (v - this.cx[i]) * k; });
    c.position.set(this.cx[0], this.cx[1], this.cx[2]); c.lookAt(this.cx[0] * (near ? 1 : 0.9), this.cx[3], near ? 0 : -5.5); if (this.state === 'over' && this.crash < 0.4) { const j = (0.4 - this.crash) * 0.5; c.position.x += j * sin(this.crash * 90); c.position.y += j * cos(this.crash * 70); } const fov = (tall ? 60 : 46) + (this.state === 'run' ? min(13, max(0, this.v - 10) * 0.62) : 0); if (abs(fov - c.fov) > 0.05) { c.fov += (fov - c.fov) * min(1, dt * 3); c.updateProjectionMatrix(); } this.bend.value = 0.0010 * sin(this.metres * 0.006);
    // each part of town has its own light; the change comes in over the last stretch before the gate
    const u = this.metres / ZONE_M; const i = floor(u) % 4; const f = max(0, min(1, (u - floor(u) - 0.80) / 0.20)); const A = LIGHT[i]; const B = LIGHT[(i + 1) % 4]; const mix = (to, a, b) => to.copy(a).lerp(b, f); this.ca ||= new Color(); this.cb ||= new Color(); mix(this.ca, A.a, B.a); mix(this.cb, A.b, B.b); this.scene.fog.color.copy(this.cb); mix(this.sun.color, A.c, B.c); this.sun.intensity = lerp(A.k, B.k, f); this.sky.intensity = lerp(A.s, B.s, f); mix(this.roadMat.color, A.g, B.g); mix(this.sideMat.color, A.e, B.e); this.lit.opacity = lerp(A.n, B.n, f); this.lit.visible = this.lit.opacity > 0.01;
    this.far.color.copy(this.cb).lerp(this.ca, 0.34); this.cloudMat.color.copy(this.cb).lerp(this.c.set('#FFFFFF'), 0.62 - 0.42 * this.lit.opacity); const nightish = lerp(A.n, B.n, f); this.sunDisc.material.color.copy(this.c.set('#FFF3D0')).lerp(this.cb, 0.06); this.sunDisc.position.set(-20, 26 - 15 * min(1, max(0, lerp([0, 0.1, 1, 0.15][i], [0, 0.1, 1, 0.15][(i + 1) % 4], f))), -135); this.sunDisc.scale.setScalar(nightish > 0.6 ? 0.8 : 1.1);
    const css = `${this.ca.getStyle()}|${this.cb.getStyle()}`; if (css !== this.css) { this.css = css; const [t, h] = css.split('|'); this.canvas.style.background = `linear-gradient(180deg, ${t} 0%, ${h} 46%)`; }
  }
  #fit() { const p = this.canvas.parentElement; const w = max(1, p.clientWidth); const h = max(1, p.clientHeight); this.tall = h > w; this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = this.tall ? 60 : 46; this.cam.updateProjectionMatrix(); this.cx = null; }
  #loop(now) {
    if (this.dead) return; this.raf = requestAnimationFrame((t) => this.#loop(t)); if (document.hidden || this.state === 'pause' || this.held) { this.last = now; return; } const dt = min(0.05, (now - (this.last || now)) / 1000); this.last = now; if (dt <= 0) return;
    // struggling: fewer hairs first, then fewer pixels
    this.slow = this.slow * 0.96 + dt * 0.04; this.frames = (this.frames || 0) + 1; if (this.frames > 60 && this.slow > 0.0245) { this.frames = 0; if (this.shells > 5) { this.shells = max(5, this.shells - 3); this.bird.setQuality(this.shells); } else if (this.dpr > 0.8) { this.dpr = max(0.8, this.dpr - 0.25); this.#fit(); } }
    this.#step(dt); this.r.render(this.scene, this.cam);
  }
  /** For pictures and checks: move the game on by hand and draw it. */
  frame(seconds, steps = 1, draw = true) { for (let i = 0; i < steps; i++) this.#step(seconds / steps); if (draw) this.r.render(this.scene, this.cam); }
}
