// ============================================================
// Chirpy Dash in 3D (owner, 2026-12-24): Chirpy running through his own bazaar, jumping mango crates, sliding under
// hanging cloth and dodging flower carts and autos. The street, the carts and the shops are ours, built here from simple
// shapes; the bird is the same one as in his nest (src/chirpy3d/rig.js). Loaded only when someone opens the game. Draws less by itself on a slow phone.
// ============================================================
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, Fog, Group, HemisphereLight, InstancedMesh, Mesh, MeshLambertMaterial, MeshBasicMaterial, Object3D,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene, SphereGeometry, SRGBColorSpace, TorusGeometry, WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Chirpy, softShadow } from '../chirpy3d/rig.js';
import { Motion, seeded } from '../chirpy3d/motion.js';
import * as sound from '../chirpy3d/sound.js';
import { LANE_W, Track, speedAt, stops } from './track.js';

const { sin, cos, min, max, abs, PI } = Math; const D = PI / 180; const FAR = 92; const SIZE = 0.56; const FEET = 1.87 * SIZE;
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- small builders: every piece is one mesh with its colours in the vertices ----------
const tint = (g, c) => { const k = new Color(c); const n = g.attributes.position.count; const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return g.translate(x, y, z); };
const box = (w, h, d, c, x, y, z, rx, ry, rz) => tint(at(new BoxGeometry(w, h, d), x, y, z, rx, ry, rz), c);
const cyl = (a, b, h, c, x, y, z, rx, ry, rz, s = 12) => tint(at(new CylinderGeometry(a, b, h, s), x, y, z, rx, ry, rz), c);
const ball = (r, c, x, y, z, sx = 1, sy = 1, sz = 1) => tint(new SphereGeometry(r, 10, 8).scale(sx, sy, sz).translate(x, y, z), c);
const one = (list) => mergeGeometries(list);

function crate() {
  const l = []; const wood = '#B9773A'; const dark = '#8A5324'; l.push(box(1.5, 0.52, 0.9, dark, 0, 0.28, 0)); for (const y of [0.10, 0.28, 0.46]) l.push(box(1.58, 0.13, 0.98, wood, 0, y, 0)); for (const x of [-0.72, 0.72]) l.push(box(0.12, 0.60, 1.02, '#CE9150', x, 0.30, 0));
  const r = seeded(5); for (let i = 0; i < 15; i++) l.push(ball(0.17, ['#FFB21E', '#FF9A1A', '#F6C338', '#E9752B'][i % 4], -0.58 + (i % 5) * 0.29 + (r() - 0.5) * 0.06, 0.60 + r() * 0.08, -0.28 + Math.floor(i / 5) * 0.28, 1.05, 0.9, 1.2));
  for (const x of [-0.35, 0.3]) l.push(at(tint(new ConeGeometry(0.09, 0.3, 5), '#2E8B45'), x, 0.82, 0.05, 0.5, 0, x)); return one(l);
}
function cloth() { // block-printed cloth hung across the lane
  const l = []; for (const x of [-0.98, 0.98]) { l.push(cyl(0.06, 0.07, 2.75, '#A9743C', x, 1.37, 0)); l.push(ball(0.11, '#E8B24A', x, 2.8, 0)); } l.push(cyl(0.035, 0.035, 2.0, '#8A5324', 0, 2.62, 0, 0, 0, PI / 2));
  const bands = [['#C62F4C', 0.36], ['#F3C04B', 0.07], ['#C62F4C', 0.30], ['#F3C04B', 0.07], ['#8E1F3A', 0.34]]; let y = 2.60; for (const [c, h] of bands) { l.push(box(1.84, h, 0.05, c, 0, y - h / 2, 0)); y -= h; }
  for (let i = 0; i < 6; i++) for (const q of [2.42, 2.03]) l.push(at(tint(new BoxGeometry(0.12, 0.12, 0.07), '#FBE3B4'), -0.75 + i * 0.30, q, 0, 0, 0, PI / 4)); for (let i = 0; i < 12; i++) l.push(cyl(0.022, 0.03, 0.16, '#F3C04B', -0.86 + i * 0.156, y - 0.07, 0, 0, 0, 0, 5)); return one(l);
}
function cart() { // a flower seller's cart
  const l = []; for (const x of [-0.8, 0.8]) for (const z of [-0.55, 0.55]) { l.push(tint(at(new TorusGeometry(0.30, 0.055, 6, 16), x, 0.34, z, 0, PI / 2), '#5B3519')); l.push(cyl(0.07, 0.07, 0.12, '#E8B24A', x, 0.34, z, 0, 0, PI / 2)); }
  l.push(box(1.62, 0.14, 1.7, '#1F7A62', 0, 0.66, 0)); l.push(box(1.7, 0.34, 1.78, '#23917A', 0, 0.86, 0)); for (let i = 0; i < 7; i++) l.push(ball(0.075, '#F3C04B', -0.72 + i * 0.24, 0.88, 0.90)); const r = seeded(9); const c = ['#F28C1B', '#F9B233', '#E2466B', '#FFFFFF', '#D93A3A', '#F28C1B'];
  for (let i = 0; i < 44; i++) l.push(ball(0.15 + r() * 0.05, c[Math.floor((i % 11) / 2)], -0.68 + (i % 11) * 0.136, 1.10 + r() * 0.1, -0.66 + Math.floor(i / 11) * 0.42 + r() * 0.08));
  for (const x of [-0.76, 0.76]) for (const z of [-0.78, 0.78]) l.push(cyl(0.04, 0.04, 1.4, '#A9743C', x, 1.7, z)); for (let i = 0; i < 6; i++) l.push(box(0.31, 0.06, 2.0, i % 2 ? '#FFF3DC' : '#E2466B', -0.775 + i * 0.31, 2.46 - abs(i - 2.5) * 0.045, 0, 0, 0, (2.5 - i) * 0.10)); for (let i = 0; i < 9; i++) l.push(ball(0.085, i % 2 ? '#F9B233' : '#F28C1B', -0.8 + i * 0.2, 2.22 - 0.10 * sin((i / 8) * PI), 0.98)); return one(l);
}
function auto() { // an auto-rickshaw, green and yellow
  const l = []; const g = '#1C7F4B'; const y = '#F5B921'; l.push(box(1.5, 0.52, 2.1, g, 0, 0.62, -0.1)); l.push(box(1.52, 0.12, 2.14, y, 0, 0.93, -0.1)); l.push(at(tint(new CylinderGeometry(0.62, 0.74, 0.60, 12, 1, false, -PI / 2, PI), g), 0, 0.62, 0.92)); l.push(box(1.42, 0.10, 1.9, y, 0, 2.02, -0.18)); l.push(box(1.24, 0.12, 1.78, y, 0, 2.11, -0.18)); l.push(box(0.92, 0.10, 1.62, y, 0, 2.20, -0.18));
  l.push(box(1.42, 1.0, 0.08, '#17324A', 0, 1.48, -1.1)); l.push(box(1.18, 0.78, 0.05, '#7FA9B8', 0, 1.46, 0.86, -0.2)); for (const x of [-0.66, 0.66]) { l.push(box(0.07, 1.1, 0.07, g, x, 1.48, 0.78, -0.2)); l.push(box(0.07, 1.1, 0.07, g, x, 1.48, -0.95)); l.push(cyl(0.29, 0.29, 0.17, '#1D1D1F', x, 0.29, -0.72, 0, 0, PI / 2)); l.push(cyl(0.13, 0.13, 0.19, '#C9CDD2', x, 0.29, -0.72, 0, 0, PI / 2)); }
  l.push(cyl(0.27, 0.27, 0.16, '#1D1D1F', 0, 0.27, 1.18, 0, 0, PI / 2)); l.push(cyl(0.12, 0.14, 0.12, '#F3DFA6', 0, 0.92, 1.58, PI / 2)); l.push(box(1.0, 0.4, 0.5, '#8E1F3A', 0, 1.15, -0.62)); l.push(ball(0.10, '#FF8C1A', -0.55, 0.86, 1.28)); l.push(ball(0.10, '#FF8C1A', 0.55, 0.86, 1.28)); return one(l);
}
function shop(k) { // a haveli shopfront; its front looks along +x
  const [wall, trim, a, b] = [['#F0C9A0', '#FFF4E0', '#C62F4C', '#FFF3DC'], ['#E59A86', '#FFEBD8', '#1F7A62', '#FFF3DC'], ['#F2D58A', '#FFF7E2', '#2A62C9', '#FFF3DC'], ['#9CC9BC', '#F4FBF4', '#E08A1E', '#FFF3DC'], ['#E8AEB8', '#FFF1F0', '#6D3A8C', '#FFF3DC']][k]; const l = []; const h = [5.6, 6.6, 5.0, 6.1, 5.3][k]; const w = 7.4; const X = 0;
  l.push(box(3, h, w, wall, -1.5, h / 2, 0)); l.push(box(3.3, 0.26, w + 0.1, trim, -1.45, h, 0)); l.push(box(3.24, 0.16, w + 0.04, trim, -1.47, 3.12, 0)); for (let i = 0; i < 6; i++) l.push(box(0.35, 0.42, 0.62, trim, -0.12, h + 0.30, -w / 2 + 0.62 + i * 1.23));
  for (const z of [-1.85, 1.85]) { l.push(box(0.08, 2.1, 2.5, '#4A2A17', X + 0.02, 1.15, z)); for (let s = 0; s < 3; s++) { l.push(box(0.36, 0.08, 2.4, '#A9743C', X + 0.16, 0.55 + s * 0.62, z)); for (let i = 0; i < 6; i++) l.push(s === 1 ? ball(0.15, ['#F28C1B', '#E2466B', '#F9D15A', '#2E8B45', '#7B4BB0', '#2A9DC9'][(i + k) % 6], X + 0.22, 0.76 + s * 0.62, z - 1.0 + i * 0.4) : cyl(0.11, 0.13, 0.32, ['#C62F4C', '#F3C04B', '#1F7A62', '#F0E4D0', '#D9743A', '#2A62C9'][(i * 2 + k + s) % 6], X + 0.22, 0.75 + s * 0.62, z - 1.0 + i * 0.4, 0, 0, 0, 7)); }
    for (let i = 0; i < 8; i++) l.push(box(1.25, 0.06, 0.345, i % 2 ? b : a, X + 0.55, 2.52, z - 1.21 + i * 0.345, 0, 0, -0.42)); for (let i = 0; i < 8; i++) l.push(tint(at(new CylinderGeometry(0.17, 0.17, 0.05, 8, 1, false, 0, PI), X + 1.12, 2.28, z - 1.21 + i * 0.345, 0, 0, -PI / 2), i % 2 ? b : a)); }
  for (const z of [-2.35, 0, 2.35]) { l.push(box(0.10, 1.35, 1.0, trim, X + 0.03, 4.0, z)); l.push(tint(at(new CylinderGeometry(0.5, 0.5, 0.1, 14, 1, false, 0, PI), X + 0.03, 4.67, z, 0, 0, PI / 2), trim)); l.push(box(0.12, 1.2, 0.74, '#3E5F6B', X + 0.05, 3.98, z)); l.push(box(0.14, 1.2, 0.05, trim, X + 0.06, 3.98, z)); l.push(box(0.5, 0.09, 1.2, trim, X + 0.25, 3.28, z)); for (let i = 0; i < 4; i++) l.push(ball(0.12, ['#E2466B', '#F28C1B', '#3F9C52', '#F9D15A'][(i + k) % 4], X + 0.34, 3.42, z - 0.42 + i * 0.28)); }
  return one(l);
}
function toran() { // marigolds and lights strung over the street
  const l = []; const n = 46; for (let i = 0; i <= n; i++) { const u = i / n; const x = lerp(-5.2, 5.2, u); const y = 6.3 - 1.15 * sin(u * PI); l.push(ball(0.13, i % 3 ? '#F28C1B' : '#FFD24A', x, y, 0)); if (i % 6 === 3) for (let j = 1; j < 5; j++) l.push(ball(0.10, j % 2 ? '#FFD24A' : '#E2466B', x, y - j * 0.19, 0)); } return one(l);
}
function lamp() { const l = [cyl(0.07, 0.11, 3.3, '#2B3A35', 0, 1.65, 0), cyl(0.2, 0.24, 0.22, '#2B3A35', 0, 0.11, 0), cyl(0.2, 0.13, 0.46, '#FFE7A6', 0, 3.52, 0, 0, 0, 0, 6), at(tint(new ConeGeometry(0.3, 0.26, 6), '#2B3A35'), 0, 3.88, 0)]; for (let i = 0; i < 9; i++) l.push(ball(0.085, i % 2 ? '#F28C1B' : '#FFD24A', 0.13 * cos(i * 1.4), 1.2 + i * 0.2, 0.13 * sin(i * 1.4))); return one(l); }
function pot() { const l = [cyl(0.34, 0.24, 0.5, '#B9552B', 0, 0.25, 0), cyl(0.38, 0.38, 0.09, '#CF6B3A', 0, 0.52, 0)]; const r = seeded(3); for (let i = 0; i < 16; i++) l.push(ball(0.17, ['#2E8B45', '#3FA35A', '#E2466B', '#2E8B45'][i % 4], (r() - 0.5) * 0.6, 0.75 + r() * 0.5, (r() - 0.5) * 0.6)); return one(l); }
function mango() { const g = new SphereGeometry(0.23, 14, 12); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (0.86 + y * 0.5) + (y < 0 ? y * y * 1.5 : 0)); p.setY(i, y * 1.22); } g.computeVertexNormals(); const a = new Float32Array(p.count * 3); const lo = new Color('#FFC52E'); const hi = new Color('#FF7A2B'); const c = new Color(); for (let i = 0; i < p.count; i++) { c.copy(lo).lerp(hi, max(0, min(1, p.getY(i) * 2.4 + p.getX(i)))); a.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new BufferAttribute(a, 3)); g.deleteAttribute('uv'); return one([g.toNonIndexed(), at(tint(new ConeGeometry(0.07, 0.24, 5), '#2E8B45'), 0.09, 0.33, 0, 0, 0, -1)]); }
function gift() { return one([box(0.62, 0.5, 0.62, '#0F7A54', 0, 0, 0), box(0.68, 0.14, 0.68, '#13936A', 0, 0.27, 0), box(0.14, 0.66, 0.70, '#F3C04B', 0, 0.03, 0), box(0.70, 0.66, 0.14, '#F3C04B', 0, 0.03, 0), tint(at(new TorusGeometry(0.13, 0.045, 6, 12), -0.13, 0.46, 0, 0, 0, 0.5), '#F3C04B'), tint(at(new TorusGeometry(0.13, 0.045, 6, 12), 0.13, 0.46, 0, 0, 0, -0.5), '#F3C04B')]); }
function road() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); const r = seeded(21); x.fillStyle = '#D9B083'; x.fillRect(0, 0, 512, 512); // worn sandstone
  for (let j = 0; j < 8; j++) for (let i = 0; i < 9; i++) { const o = j % 2 ? 32 : 0; const v = r(); x.fillStyle = `hsl(${27 + v * 7} ${44 + v * 12}% ${66 + r() * 10}%)`; x.beginPath(); x.roundRect(i * 64 - o + 2, j * 64 + 2, 60, 60, 7); x.fill(); x.fillStyle = 'rgba(255,248,232,.18)'; x.fillRect(i * 64 - o + 5, j * 64 + 5, 54, 4); }
  for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(110,66,30,${r() * 0.10})`; x.fillRect(r() * 512, r() * 512, 2 + r() * 3, 2 + r() * 3); }
  const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}

// Morning, gold, evening, and round again: [sky top, horizon (and haze), light, how bright, sky light].
const DAY = [['#5DB7DE', '#FBE3BC', '#FFF0D2', 2.25, 1.0], ['#F2A65A', '#FFD9A0', '#FFC98A', 2.3, 0.95], ['#3B2A66', '#E8916F', '#FFB08A', 1.7, 0.95], ['#122049', '#5C4A86', '#B9C4FF', 1.15, 0.9]].map(([a, b, c, k, s]) => ({ a: new Color(a), b: new Color(b), c: new Color(c), k, s }));

export class Dash {
  constructor(canvas, on = {}) { this.canvas = canvas; this.on = on; this.dead = false; this.state = 'wait'; this.last = 0; this.slow = 0; this.bend = { value: 0 }; this.random = on.random || Math.random; }

  /** A plain soft material whose world drops gently away with distance. */
  #mat(o = {}) { const m = new MeshLambertMaterial({ vertexColors: true, ...o }); m.onBeforeCompile = (s) => { s.uniforms.uBend = this.bend; s.vertexShader = `uniform float uBend;\n${s.vertexShader}`.replace('#include <project_vertex>', '#include <project_vertex>\n { float far_ = max(0., -mvPosition.z - 6.); mvPosition.y -= far_ * far_ * .0021; mvPosition.x += far_ * far_ * uBend; gl_Position = projectionMatrix * mvPosition; }'); }; m.customProgramCacheKey = () => 'dash-bend'; return m; }

  async start(look) {
    try { this.r = new WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); } catch { return false; }
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.on.fail?.(); });
    const small = min(window.innerWidth, window.innerHeight) < 600; this.dpr = min(window.devicePixelRatio || 1, small ? 1.6 : 1.5); this.shells = small ? 9 : 14;
    const s = this.scene = new Scene(); this.cam = new PerspectiveCamera(52, 1, 0.1, 140); s.fog = new Fog('#FBE3BC', 34, FAR - 6);
    this.sun = new DirectionalLight('#FFF0D2', 2.4); this.sun.position.set(-4, 8, 5); this.sky = new HemisphereLight('#FFFFFF', '#E3B27C', 1.2); s.add(this.sun, this.sky);
    const pm = new PMREMGenerator(this.r); this.env = pm.fromScene(new RoomEnvironment(), 0.04); s.environment = this.env.texture; s.environmentIntensity = 0.5; pm.dispose();
    this.mat = this.#mat(); this.geo = { crate: crate(), cloth: cloth(), cart: cart(), auto: auto(), toran: toran(), lamp: lamp(), pot: pot(), mango: mango(), gift: gift() }; this.shops = [0, 1, 2, 3, 4].map(shop);
    // the street
    const tex = road(); tex.repeat.set(3.2, 34); this.tex = tex; const g = new PlaneGeometry(9.6, 102, 1, 60); g.rotateX(-PI / 2); g.translate(0, 0, -43); g.setAttribute('color', new BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); s.add(new Mesh(g, this.#mat({ map: tex, vertexColors: false })));
    const kerb = one([-1, 1].flatMap((k) => Array.from({ length: 34 }, (_, i) => box(0.9, 0.18, 2.96, i % 2 ? '#F7EAD0' : '#B4552F', k * 4.05, 0.05, 6 - i * 3)))); this.kerb = new Mesh(kerb, this.mat); s.add(this.kerb);
    const side = new PlaneGeometry(40, 102, 1, 60); side.rotateX(-PI / 2); side.translate(0, -0.05, -43); s.add(new Mesh(side, this.#mat({ vertexColors: false, color: '#E6C79A' })));
    // shopfronts on both sides, passing by for ever
    this.side = []; let k = 0; for (const e of [-1, 1]) for (let i = 0; i < 13; i++) { const m = new Mesh(this.shops[(k += 2) % 5], this.mat); m.position.set(e * 5.6, 0, 8 - i * 7.7); m.rotation.y = e < 0 ? 0 : PI; s.add(m); this.side.push(m); }
    this.decor = []; const put = (geo, x, z, gap) => { const m = new Mesh(geo, this.mat); m.position.set(x, 0, z); m.userData.gap = gap; s.add(m); this.decor.push(m); }; for (let i = 0; i < 4; i++) put(this.geo.toran, 0, -8 - i * 23.1, 92.4); for (let i = 0; i < 6; i++) { put(this.geo.lamp, i % 2 ? 4.35 : -4.35, -3 - i * 15.4, 92.4); put(this.geo.pot, i % 2 ? -4.4 : 4.4, -7 - i * 15.4, 92.4); }
    this.fruit = new InstancedMesh(this.geo.mango, this.mat, 90); this.fruit.frustumCulled = false; this.fruit.count = 0; s.add(this.fruit); this.o = new Object3D(); this.pool = {}; this.rows = []; this.mangoes = []; this.gifts = [];
    this.bubble = new Mesh(new SphereGeometry(1.25, 24, 18), new MeshBasicMaterial({ color: '#BFF1DF', transparent: true, opacity: 0.26, depthWrite: false })); this.bubble.visible = false; s.add(this.bubble);
    this.#sparks();
    const b = this.bird = new Chirpy({ shells: this.shells, shadows: false }); await b.load(); if (this.dead) return false; if (look) await b.wear(look).catch(() => {}); if (this.dead) return false; b.group.scale.setScalar(SIZE); b.group.rotation.y = PI; s.add(b.group);
    this.m = new Motion(b); this.m.film = (p, t) => this.#pose(p, t); this.shade = softShadow(0.62); s.add(this.shade);
    this.#reset(); this.#fit(); this.ro = new ResizeObserver(() => this.#fit()); this.ro.observe(this.canvas.parentElement); this.#controls(); if (this.r.extensions.has('KHR_parallel_shader_compile')) await this.r.compileAsync(s, this.cam).catch(() => {}); if (this.dead) return false; this.#loop(performance.now()); return true;
  }
  #sparks() { const n = 40; const g = new BufferGeometry(); this.sp = Array.from({ length: n }, () => ({ t: 9, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 })); this.spMesh = new InstancedMesh(new SphereGeometry(0.07, 6, 5), new MeshBasicMaterial({ color: '#FFE08A' }), n); this.spMesh.frustumCulled = false; this.scene.add(this.spMesh); g.dispose(); }
  #burst(x, y, z, n, c) { this.spMesh.material.color.set(c); for (const p of this.sp) { if (n <= 0) break; if (p.t < 0.6) continue; n -= 1; Object.assign(p, { t: 0, x, y, z, vx: (Math.random() - 0.5) * 5, vy: 1.5 + Math.random() * 3.5, vz: (Math.random() - 0.5) * 3 }); } }

  #reset() {
    for (const w of this.rows) for (const q of w.things) this.#free(q); for (const q of this.gifts) this.#free(q.m); Object.assign(this, { rows: [], mangoes: [], gifts: [], metres: 0, got: 0, lives: 3, safe: 0, shield: false, lane: 1, x: 0, y: 0, vy: 0, slide: 0, fast: false, legs: 0, gone: 0, v: speedAt(0), hurt: 0, track: new Track(this.random), nextAt: 26, hue: 0 });
    if (this.bubble) this.bubble.visible = false;
  }
  go() { this.#reset(); this.state = 'run'; let z = -30; while (z > -FAR + 8) { this.#row(z); z -= this.nextAt; } this.nextAt = -FAR + 8 - z; // the street is already busy when he sets off
    this.m.feel('excited'); sound.setVoice('grown'); if (sound.wake()) sound.play('excited'); this.#tell(true); }
  pause(v) { if (this.state === 'run' && v) this.state = 'pause'; else if (this.state === 'pause' && !v) { this.state = 'run'; this.last = 0; } this.on.state?.(this.state); }
  stop() { this.dead = true; cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.offs?.forEach((f) => f()); this.env?.dispose(); this.scene?.traverse((o) => { o.geometry?.dispose?.(); const l = Array.isArray(o.material) ? o.material : [o.material]; l.forEach((q) => { q?.map?.dispose?.(); q?.dispose?.(); }); }); this.r?.dispose(); }

  // ---------- what the player asks for ----------
  left() { if (this.state === 'run' && this.lane > 0) { this.lane -= 1; this.#ring('tick'); } }
  right() { if (this.state === 'run' && this.lane < 2) { this.lane += 1; this.#ring('tick'); } }
  jump() { if (this.state !== 'run') return; if (this.y <= 0.02) { this.vy = 8.9; this.slide = 0; this.#ring('hop'); } else this.want = 0.16; }
  duck() { if (this.state !== 'run') return; if (this.y > 0.02) { this.vy = -15; this.fast = true; } this.slide = 0.72; }
  #ring(id) { if (sound.wake()) sound.play(id, { over: true }); }
  #controls() {
    const el = this.canvas.parentElement; let from = null; const off = []; const on = (t, e, f, o) => { t.addEventListener(e, f, o); off.push(() => t.removeEventListener(e, f, o)); };
    on(el, 'pointerdown', (e) => { if (e.target.closest('button, a')) return; from = { x: e.clientX, y: e.clientY }; });
    on(el, 'pointermove', (e) => { if (!from) return; const dx = e.clientX - from.x; const dy = e.clientY - from.y; if (max(abs(dx), abs(dy)) < 26) return; from = null; if (abs(dx) > abs(dy)) { if (dx > 0) this.right(); else this.left(); } else if (dy < 0) this.jump(); else this.duck(); });
    on(window, 'pointerup', () => { from = null; }); on(window, 'pointercancel', () => { from = null; });
    on(window, 'keydown', (e) => { const f = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'jump', w: 'jump', ' ': 'jump', ArrowDown: 'duck', s: 'duck' }[e.key]; if (!f || this.state !== 'run' || e.target.closest?.('button, input')) return; e.preventDefault(); if (!e.repeat) this[f](); });
    on(document, 'visibilitychange', () => { if (document.hidden) this.pause(true); }); this.offs = off;
  }

  // ---------- the street ----------
  #take(kind) { const l = (this.pool[kind] ||= []); const m = l.pop() || new Mesh(this.geo[kind], this.mat); m.userData.kind = kind; m.visible = true; m.rotation.set(0, 0, 0); if (!m.parent) this.scene.add(m); return m; }
  #free(m) { m.visible = false; (this.pool[m.userData.kind] ||= []).push(m); }
  #row(z) {
    const w = this.track.next(this.metres); const things = w.lanes.map((kind, l) => { if (!kind) return null; const m = this.#take(kind); m.position.set((l - 1) * LANE_W, 0, z); m.userData.lane = l; return m; }).filter(Boolean); this.rows.push({ z, things, done: false });
    if (w.mangoes) for (let i = 0; i < 6; i++) { const u = i / 5; this.mangoes.push({ x: (w.mangoes.lane - 1) * LANE_W, y: w.mangoes.arc ? 0.75 + 1.35 * sin(u * PI) : 0.75, z: z + 4.2 - i * 1.7, a: i * 0.5 }); }
    if (w.gift !== null) { const m = this.#take('gift'); m.position.set((w.gift - 1) * LANE_W, 1, z - 5.5); this.gifts.push({ m }); } this.nextAt = w.gap;
  }
  #hit(kind) {
    if (this.safe > 0) return; if (this.shield) { this.shield = false; this.safe = 1.2; this.bubble.visible = false; this.#burst(this.x, 1, 0, 24, '#BFF1DF'); this.#ring('place'); this.#tell(true); return; }
    this.lives -= 1; this.safe = 1.7; this.hurt = 0.6; this.#burst(this.x, 1.1, 0.2, 22, kind === 'crate' ? '#FFB21E' : '#FFFFFF'); this.#ring(this.lives ? 'surprised' : 'wrong'); this.v *= 0.72; this.#tell(true); if (navigator.vibrate) { try { navigator.vibrate(60); } catch { /* not allowed */ } }
    if (this.lives <= 0) { for (const w of this.rows) { w.z -= 3; for (const q of w.things) q.position.z = w.z; } this.state = 'over'; // he bounces back from it
      this.m.feel('pouty'); this.on.state?.('over'); this.on.over?.({ metres: Math.floor(this.metres), mangoes: this.got }); }
  }
  #tell(now) { const t = performance.now(); if (!now && t - (this.toldAt || 0) < 120) return; this.toldAt = t; this.on.tick?.({ metres: Math.floor(this.metres), mangoes: this.got, lives: this.lives, shield: this.shield }); }

  /** Running, jumping, sliding: what his body does. Springs in motion.js carry it. */
  #pose(p) {
    if (this.state === 'over') { p.pitch += 6; p.wR += 6; p.wL += 6; return; } if (this.state === 'wait') { p.squash += 0.012 * sin(this.t * 2.4); p.headY += 10 * sin(this.t * 0.9); return; }
    const a = this.legs; const s = sin(a); const air = this.y > 0.05; const low = this.slide > 0 && !air;
    if (air) { p.fast = 1; p.pitch += this.vy > 0 ? -8 : 10; p.stepR += 0.16; p.stepL += 0.16; p.tail -= 14; p.jaw += 8; } else if (low) { p.pitch += 46; p.squash -= 0.2; p.headP -= 38; p.bR += 26; p.bL += 26; p.tail += 26; p.lidU += 0.18; } else {
      p.pitch += 13; p.y += 0.10 * abs(cos(a)); p.squash += 0.03 * cos(a * 2); p.roll += 5 * s; p.chestY += 7 * s; p.stepR += 0.24 * max(0, s); p.stepL += 0.24 * max(0, -s); p.wR += 34 + 20 * s; p.wL += 34 - 20 * s; p.bR += 14; p.bL += 14; p.headP -= 8; p.tail += 6 + 8 * s; }
    p.roll += (this.x - (this.lane - 1) * LANE_W) * -11; if (this.hurt > 0) { p.headR += 18 * sin(this.t * 30); p.puff += 0.7; }
  }
  #step(dt) {
    const run = this.state === 'run'; this.t = (this.t || 0) + dt; if (this.hurt > 0) this.hurt -= dt;
    if (run) {
      this.v += (speedAt(this.metres) - this.v) * min(1, dt * 1.2); const d = this.v * dt; this.metres += d * 0.55; this.gone = d; this.legs += dt * (9 + this.v * 0.42);
      this.x += ((this.lane - 1) * LANE_W - this.x) * min(1, dt * 13); if (this.y > 0 || this.vy > 0) { this.vy -= 25 * dt; this.y += this.vy * dt; if (this.y <= 0) { this.y = 0; this.vy = 0; if (this.want > 0) this.jump(); } } if (this.want > 0) this.want -= dt; if (this.slide > 0 && this.y < 0.05) this.slide -= dt; if (this.safe > 0) this.safe -= dt;
      this.#world(d); this.nextAt -= d; if (this.nextAt <= 0) this.#row(-FAR + 8); if (this.state === 'run') this.#tell(false);
    } else if (this.state === 'wait') this.#world(dt * 1.2, true);
    const g = this.bird.group; g.position.set(this.x, FEET + this.y, 0); g.visible = !(this.safe > 0 && run && !this.shield && Math.floor(this.safe * 11) % 2 === 0); const want = this.state === 'wait' || this.state === 'over' ? 0.35 : PI; g.rotation.y += (want - g.rotation.y) * min(1, dt * 7);
    this.m.step(dt); if (run && this.y < 0.05 && this.slide <= 0) { const s = sin(this.legs); const c = cos(this.legs); const b = this.bird.bones; b.footR.position.z += 0.40 * c; b.footL.position.z -= 0.40 * c; b.footR.rotation.x += 0.5 * max(0, s); b.footL.rotation.x += 0.5 * max(0, -s); }
    this.shade.position.set(this.x, 0.03, 0); this.shade.scale.setScalar(max(0.35, 1 - this.y * 0.28)); this.shade.visible = g.visible; if (this.shield) { this.bubble.visible = true; this.bubble.position.set(this.x, 1.05 + this.y, 0); this.bubble.scale.setScalar(1 + 0.03 * sin(this.t * 6)); }
    this.#air(dt); this.#look(dt);
  }
  #world(d, idle = false) {
    this.tex.offset.y += (d / 102) * 34; this.kerb.position.z = (this.kerb.position.z + d) % 6; const loop = 13 * 7.7; for (const m of this.side) { m.position.z += d; if (m.position.z > 14) m.position.z -= loop; } for (const m of this.decor) { m.position.z += d; if (m.position.z > 9) m.position.z -= m.userData.gap; } if (idle) { this.fruit.count = 0; return; }
    for (const w of this.rows) { w.z += d; for (const q of w.things) { q.position.z = w.z; const k = q.userData.kind; const deep = k === 'cart' ? 0.95 : k === 'auto' ? 1.3 : 0.45; if (abs(w.z) < deep + 0.28 && abs(q.position.x - this.x) < (k === 'cart' || k === 'auto' ? 1.12 : 1.22) && stops(k, this.y, this.slide > 0)) this.#hit(k); } }
    while (this.rows.length && this.rows[0].z > 9) this.rows.shift().things.forEach((q) => this.#free(q));
    let n = 0; const o = this.o; this.mangoes = this.mangoes.filter((q) => { q.z += d; if (q.z > 7) return false; if (abs(q.z) < 0.75 && abs(q.x - this.x) < 0.95 && abs(q.y - this.y - 0.75) < 1.05) { this.got += 1; this.#burst(q.x, q.y, 0, 5, '#FFD24A'); if (sound.wake()) sound.play('tick', { over: true }); return false; } if (n < 90) { o.position.set(q.x, q.y + 0.07 * sin(this.t * 4 + q.a), q.z); o.rotation.set(0, this.t * 2.6 + q.a, 0.15); o.updateMatrix(); this.fruit.setMatrixAt(n++, o.matrix); } return true; }); this.fruit.count = n; this.fruit.instanceMatrix.needsUpdate = true;
    this.gifts = this.gifts.filter((q) => { q.m.position.z += d; q.m.position.y = 1 + 0.12 * sin(this.t * 3); q.m.rotation.y = this.t * 1.8; if (abs(q.m.position.z) < 0.8 && abs(q.m.position.x - this.x) < 1.05 && this.y < 1.9) { this.shield = true; this.#burst(this.x, 1.2, 0, 20, '#FFE08A'); this.#ring('right'); this.#free(q.m); this.#tell(true); return false; } if (q.m.position.z > 8) { this.#free(q.m); return false; } return true; });
  }
  #air(dt) { const o = this.o; this.sp.forEach((p, i) => { p.t += dt; const u = p.t / 0.6; if (u < 1) { p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; o.position.set(p.x, p.y, p.z); o.scale.setScalar(1 - u); } else o.scale.setScalar(0); o.rotation.set(0, 0, 0); o.updateMatrix(); this.spMesh.setMatrixAt(i, o.matrix); }); o.scale.setScalar(1); this.spMesh.instanceMatrix.needsUpdate = true; }
  #look(dt) {
    const near = this.state === 'wait' || this.state === 'over'; const c = this.cam; const tall = this.tall; const goal = near ? [this.x * 0.7 + 0.1, 1.75, tall ? 4.9 : 4.1, 1.0] : [this.x * 0.62, tall ? 3.75 : 3.3, tall ? 6.7 : 5.7, 1.15]; const k = this.cx ? min(1, dt * 4.5) : 1; this.cx ||= [...goal]; goal.forEach((v, i) => { this.cx[i] += (v - this.cx[i]) * k; });
    c.position.set(this.cx[0], this.cx[1], this.cx[2]); c.lookAt(this.cx[0] * (near ? 1 : 0.9), this.cx[3], near ? 0 : -5.5); if (this.hurt > 0) c.position.x += 0.05 * sin(this.t * 60) * this.hurt; this.bend.value = 0.0009 * sin(this.metres * 0.006);
    // the light goes round slowly: about 700 m from one hour to the next
    const u = (this.metres / 700) % 4; const i = Math.floor(u); const f = max(0, (u - i - 0.6) / 0.4); const A = DAY[i]; const B = DAY[(i + 1) % 4]; this.ca ||= new Color(); this.cb ||= new Color(); this.ca.copy(A.a).lerp(B.a, f); this.cb.copy(A.b).lerp(B.b, f); this.scene.fog.color.copy(this.cb); this.sun.color.copy(A.c).lerp(B.c, f); this.sun.intensity = lerp(A.k, B.k, f); this.sky.intensity = lerp(A.s, B.s, f);
    const css = `${this.ca.getStyle()}|${this.cb.getStyle()}`; if (css !== this.css) { this.css = css; const [t, h] = css.split('|'); this.canvas.style.background = `linear-gradient(180deg, ${t} 0%, ${h} 46%)`; }
  }
  #fit() { const p = this.canvas.parentElement; const w = max(1, p.clientWidth); const h = max(1, p.clientHeight); this.tall = h > w; this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = this.tall ? 60 : 46; this.cam.updateProjectionMatrix(); this.cx = null; }
  #loop(now) {
    if (this.dead) return; this.raf = requestAnimationFrame((t) => this.#loop(t)); if (document.hidden || this.state === 'pause' || this.held) { this.last = now; return; } const dt = min(0.05, (now - (this.last || now)) / 1000); this.last = now; if (dt <= 0) return;
    // struggling: fewer hairs first, then fewer pixels
    this.slow = this.slow * 0.96 + dt * 0.04; this.frames = (this.frames || 0) + 1; if (this.frames > 70 && this.slow > 0.027) { this.frames = 0; if (this.shells > 5) { this.shells = max(5, this.shells - 3); this.bird.setQuality(this.shells); } else if (this.dpr > 0.8) { this.dpr = max(0.8, this.dpr - 0.25); this.#fit(); } }
    this.#step(dt); this.r.render(this.scene, this.cam);
  }
  /** For pictures and checks: move the game on by hand and draw it. */
  frame(seconds, steps = 1, draw = true) { for (let i = 0; i < steps; i++) this.#step(seconds / steps); if (draw) this.r.render(this.scene, this.cam); }
}

