// ============================================================
// Chirpy Dash, the things in it (2026-12-24): every crate, cart, shop, tree and palace arch, built here from simple shapes with
// their colours in the vertices, so each is one light mesh. Everything is our own drawing. Fronts of the street look along +x.
// ============================================================
import { BoxGeometry, BufferAttribute, CanvasTexture, Color, ConeGeometry, CylinderGeometry, OctahedronGeometry, RepeatWrapping, SphereGeometry, SRGBColorSpace, TorusGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../chirpy3d/motion.js';

const { sin, cos, min, max, abs, PI } = Math; const lerp = (a, b, t) => a + (b - a) * t;
// ---------- small builders: every piece is one mesh with its colours in the vertices ----------
const tint = (g, c) => { const k = new Color(c); const n = g.attributes.position.count; const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return g.translate(x, y, z); };
const box = (w, h, d, c, x, y, z, rx, ry, rz) => tint(at(new BoxGeometry(w, h, d), x, y, z, rx, ry, rz), c);
const cyl = (a, b, h, c, x, y, z, rx, ry, rz, s = 12) => tint(at(new CylinderGeometry(a, b, h, s), x, y, z, rx, ry, rz), c);
const ball = (r, c, x, y, z, sx = 1, sy = 1, sz = 1) => tint(new SphereGeometry(r, r < 0.2 ? 7 : 9, r < 0.2 ? 5 : 7).scale(sx, sy, sz).translate(x, y, z), c);
const one = (list) => mergeGeometries(list);

export function crate() {
  const l = []; const wood = '#B9773A'; const dark = '#8A5324'; l.push(box(1.5, 0.52, 0.9, dark, 0, 0.28, 0)); for (const y of [0.10, 0.28, 0.46]) l.push(box(1.58, 0.13, 0.98, wood, 0, y, 0)); for (const x of [-0.72, 0.72]) l.push(box(0.12, 0.60, 1.02, '#CE9150', x, 0.30, 0));
  const r = seeded(5); for (let i = 0; i < 15; i++) l.push(ball(0.17, ['#FFB21E', '#FF9A1A', '#F6C338', '#E9752B'][i % 4], -0.58 + (i % 5) * 0.29 + (r() - 0.5) * 0.06, 0.60 + r() * 0.08, -0.28 + Math.floor(i / 5) * 0.28, 1.05, 0.9, 1.2));
  for (const x of [-0.35, 0.3]) l.push(at(tint(new ConeGeometry(0.09, 0.3, 5), '#2E8B45'), x, 0.82, 0.05, 0.5, 0, x)); return one(l);
}
export function cloth([main, deep, band] = ['#C62F4C', '#8E1F3A', '#F3C04B']) { // block-printed cloth hung across the lane
  const l = []; for (const x of [-0.98, 0.98]) { l.push(cyl(0.06, 0.07, 2.75, '#A9743C', x, 1.37, 0)); l.push(ball(0.11, '#E8B24A', x, 2.8, 0)); } l.push(cyl(0.035, 0.035, 2.0, '#8A5324', 0, 2.62, 0, 0, 0, PI / 2));
  const bands = [[main, 0.36], [band, 0.07], [main, 0.30], [band, 0.07], [deep, 0.34]]; let y = 2.60; for (const [c, h] of bands) { l.push(box(1.84, h, 0.05, c, 0, y - h / 2, 0)); y -= h; }
  for (let i = 0; i < 6; i++) for (const q of [2.42, 2.03]) l.push(at(tint(new BoxGeometry(0.12, 0.12, 0.07), '#FBE3B4'), -0.75 + i * 0.30, q, 0, 0, 0, PI / 4)); for (let i = 0; i < 12; i++) l.push(cyl(0.022, 0.03, 0.16, band, -0.86 + i * 0.156, y - 0.07, 0, 0, 0, 0, 5)); return one(l);
}
export function cart() { // a flower seller's cart
  const l = []; for (const x of [-0.8, 0.8]) for (const z of [-0.55, 0.55]) { l.push(tint(at(new TorusGeometry(0.30, 0.055, 6, 16), x, 0.34, z, 0, PI / 2), '#5B3519')); l.push(cyl(0.07, 0.07, 0.12, '#E8B24A', x, 0.34, z, 0, 0, PI / 2)); }
  l.push(box(1.62, 0.14, 1.7, '#1F7A62', 0, 0.66, 0)); l.push(box(1.7, 0.34, 1.78, '#23917A', 0, 0.86, 0)); for (let i = 0; i < 7; i++) l.push(ball(0.075, '#F3C04B', -0.72 + i * 0.24, 0.88, 0.90)); const r = seeded(9); const c = ['#F28C1B', '#F9B233', '#E2466B', '#FFFFFF', '#D93A3A', '#F28C1B'];
  for (let i = 0; i < 44; i++) l.push(ball(0.15 + r() * 0.05, c[Math.floor((i % 11) / 2)], -0.68 + (i % 11) * 0.136, 1.10 + r() * 0.1, -0.66 + Math.floor(i / 11) * 0.42 + r() * 0.08));
  for (const x of [-0.76, 0.76]) for (const z of [-0.78, 0.78]) l.push(cyl(0.04, 0.04, 1.4, '#A9743C', x, 1.7, z)); for (let i = 0; i < 6; i++) l.push(box(0.31, 0.06, 2.0, i % 2 ? '#FFF3DC' : '#E2466B', -0.775 + i * 0.31, 2.46 - abs(i - 2.5) * 0.045, 0, 0, 0, (2.5 - i) * 0.10)); for (let i = 0; i < 9; i++) l.push(ball(0.085, i % 2 ? '#F9B233' : '#F28C1B', -0.8 + i * 0.2, 2.22 - 0.10 * sin((i / 8) * PI), 0.98)); return one(l);
}
export function auto() { // an auto-rickshaw, green and yellow
  const l = []; const g = '#1C7F4B'; const y = '#F5B921'; l.push(box(1.5, 0.52, 2.1, g, 0, 0.62, -0.1)); l.push(box(1.52, 0.12, 2.14, y, 0, 0.93, -0.1)); l.push(at(tint(new CylinderGeometry(0.62, 0.74, 0.60, 12, 1, false, -PI / 2, PI), g), 0, 0.62, 0.92)); l.push(box(1.42, 0.10, 1.9, y, 0, 2.02, -0.18)); l.push(box(1.24, 0.12, 1.78, y, 0, 2.11, -0.18)); l.push(box(0.92, 0.10, 1.62, y, 0, 2.20, -0.18));
  l.push(box(1.42, 1.0, 0.08, '#17324A', 0, 1.48, -1.1)); l.push(box(1.18, 0.78, 0.05, '#7FA9B8', 0, 1.46, 0.86, -0.2)); for (const x of [-0.66, 0.66]) { l.push(box(0.07, 1.1, 0.07, g, x, 1.48, 0.78, -0.2)); l.push(box(0.07, 1.1, 0.07, g, x, 1.48, -0.95)); l.push(cyl(0.29, 0.29, 0.17, '#1D1D1F', x, 0.29, -0.72, 0, 0, PI / 2)); l.push(cyl(0.13, 0.13, 0.19, '#C9CDD2', x, 0.29, -0.72, 0, 0, PI / 2)); }
  l.push(cyl(0.27, 0.27, 0.16, '#1D1D1F', 0, 0.27, 1.18, 0, 0, PI / 2)); l.push(cyl(0.12, 0.14, 0.12, '#F3DFA6', 0, 0.92, 1.58, PI / 2)); l.push(box(1.0, 0.4, 0.5, '#8E1F3A', 0, 1.15, -0.62)); l.push(ball(0.10, '#FF8C1A', -0.55, 0.86, 1.28)); l.push(ball(0.10, '#FF8C1A', 0.55, 0.86, 1.28)); return one(l);
}
export function shop(k) { // a haveli shopfront; its front looks along +x
  const [wall, trim, a, b] = [['#F0C9A0', '#FFF4E0', '#C62F4C', '#FFF3DC'], ['#E59A86', '#FFEBD8', '#1F7A62', '#FFF3DC'], ['#F2D58A', '#FFF7E2', '#2A62C9', '#FFF3DC'], ['#9CC9BC', '#F4FBF4', '#E08A1E', '#FFF3DC'], ['#E8AEB8', '#FFF1F0', '#6D3A8C', '#FFF3DC']][k]; const l = []; const h = [5.6, 6.6, 5.0, 6.1, 5.3][k]; const w = 7.4; const X = 0;
  l.push(box(3, h, w, wall, -1.5, h / 2, 0)); l.push(box(3.3, 0.26, w + 0.1, trim, -1.45, h, 0)); l.push(box(3.24, 0.16, w + 0.04, trim, -1.47, 3.12, 0)); for (let i = 0; i < 6; i++) l.push(box(0.35, 0.42, 0.62, trim, -0.12, h + 0.30, -w / 2 + 0.62 + i * 1.23));
  for (const z of [-1.85, 1.85]) { l.push(box(0.08, 2.1, 2.5, '#4A2A17', X + 0.02, 1.15, z)); for (let s = 0; s < 3; s++) { l.push(box(0.36, 0.08, 2.4, '#A9743C', X + 0.16, 0.55 + s * 0.62, z)); for (let i = 0; i < 6; i++) l.push(s === 1 ? ball(0.15, ['#F28C1B', '#E2466B', '#F9D15A', '#2E8B45', '#7B4BB0', '#2A9DC9'][(i + k) % 6], X + 0.22, 0.76 + s * 0.62, z - 1.0 + i * 0.4) : cyl(0.11, 0.13, 0.32, ['#C62F4C', '#F3C04B', '#1F7A62', '#F0E4D0', '#D9743A', '#2A62C9'][(i * 2 + k + s) % 6], X + 0.22, 0.75 + s * 0.62, z - 1.0 + i * 0.4, 0, 0, 0, 7)); }
    for (let i = 0; i < 8; i++) l.push(box(1.25, 0.06, 0.345, i % 2 ? b : a, X + 0.55, 2.52, z - 1.21 + i * 0.345, 0, 0, -0.42)); for (let i = 0; i < 8; i++) l.push(tint(at(new CylinderGeometry(0.17, 0.17, 0.05, 8, 1, false, 0, PI), X + 1.12, 2.28, z - 1.21 + i * 0.345, 0, 0, -PI / 2), i % 2 ? b : a)); }
  for (const z of [-2.35, 0, 2.35]) { l.push(box(0.10, 1.35, 1.0, trim, X + 0.03, 4.0, z)); l.push(tint(at(new CylinderGeometry(0.5, 0.5, 0.1, 14, 1, false, 0, PI), X + 0.03, 4.67, z, 0, 0, PI / 2), trim)); l.push(box(0.12, 1.2, 0.74, '#3E5F6B', X + 0.05, 3.98, z)); l.push(box(0.14, 1.2, 0.05, trim, X + 0.06, 3.98, z)); l.push(box(0.5, 0.09, 1.2, trim, X + 0.25, 3.28, z)); for (let i = 0; i < 4; i++) l.push(ball(0.12, ['#E2466B', '#F28C1B', '#3F9C52', '#F9D15A'][(i + k) % 4], X + 0.34, 3.42, z - 0.42 + i * 0.28)); }
  return one(l);
}
export function toran() { // marigolds and lights strung over the street
  const l = []; const n = 46; for (let i = 0; i <= n; i++) { const u = i / n; const x = lerp(-5.2, 5.2, u); const y = 6.3 - 1.15 * sin(u * PI); l.push(ball(0.13, i % 3 ? '#F28C1B' : '#FFD24A', x, y, 0)); if (i % 6 === 3) for (let j = 1; j < 5; j++) l.push(ball(0.10, j % 2 ? '#FFD24A' : '#E2466B', x, y - j * 0.19, 0)); } return one(l);
}
export function lamp() { const l = [cyl(0.07, 0.11, 3.3, '#2B3A35', 0, 1.65, 0), cyl(0.2, 0.24, 0.22, '#2B3A35', 0, 0.11, 0), cyl(0.2, 0.13, 0.46, '#FFE7A6', 0, 3.52, 0, 0, 0, 0, 6), at(tint(new ConeGeometry(0.3, 0.26, 6), '#2B3A35'), 0, 3.88, 0)]; for (let i = 0; i < 9; i++) l.push(ball(0.085, i % 2 ? '#F28C1B' : '#FFD24A', 0.13 * cos(i * 1.4), 1.2 + i * 0.2, 0.13 * sin(i * 1.4))); return one(l); }
export function pot() { const l = [cyl(0.34, 0.24, 0.5, '#B9552B', 0, 0.25, 0), cyl(0.38, 0.38, 0.09, '#CF6B3A', 0, 0.52, 0)]; const r = seeded(3); for (let i = 0; i < 16; i++) l.push(ball(0.17, ['#2E8B45', '#3FA35A', '#E2466B', '#2E8B45'][i % 4], (r() - 0.5) * 0.6, 0.75 + r() * 0.5, (r() - 0.5) * 0.6)); return one(l); }
export function mango() { const g = new SphereGeometry(0.23, 14, 12); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (0.86 + y * 0.5) + (y < 0 ? y * y * 1.5 : 0)); p.setY(i, y * 1.22); } g.computeVertexNormals(); const a = new Float32Array(p.count * 3); const lo = new Color('#FFC52E'); const hi = new Color('#FF7A2B'); const c = new Color(); for (let i = 0; i < p.count; i++) { c.copy(lo).lerp(hi, max(0, min(1, p.getY(i) * 2.4 + p.getX(i)))); a.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new BufferAttribute(a, 3)); g.deleteAttribute('uv'); return one([g.toNonIndexed(), at(tint(new ConeGeometry(0.07, 0.24, 5), '#2E8B45'), 0.09, 0.33, 0, 0, 0, -1)]); }
export function road() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); const r = seeded(21); x.fillStyle = '#D9B083'; x.fillRect(0, 0, 512, 512); // worn sandstone
  for (let j = 0; j < 8; j++) for (let i = 0; i < 9; i++) { const o = j % 2 ? 32 : 0; const v = r(); x.fillStyle = `hsl(${27 + v * 7} ${44 + v * 12}% ${66 + r() * 10}%)`; x.beginPath(); x.roundRect(i * 64 - o + 2, j * 64 + 2, 60, 60, 7); x.fill(); x.fillStyle = 'rgba(255,248,232,.18)'; x.fillRect(i * 64 - o + 5, j * 64 + 5, 54, 4); }
  for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(110,66,30,${r() * 0.10})`; x.fillRect(r() * 512, r() * 512, 2 + r() * 3, 2 + r() * 3); }
  const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---------- more of the street ----------
export function matka() { // clay water pots, stacked
  const l = []; const pot_ = (x, y, z, s, c) => { l.push(ball(0.30 * s, c, x, y + 0.27 * s, z, 1, 0.88, 1), cyl(0.13 * s, 0.17 * s, 0.13 * s, c, x, y + 0.55 * s, z), cyl(0.19 * s, 0.17 * s, 0.05 * s, '#E9A06A', x, y + 0.62 * s, z), cyl(0.285 * s, 0.285 * s, 0.035, '#FFF1DA', x, y + 0.33 * s, z, 0, 0, 0, 14)); for (let i = 0; i < 9; i++) l.push(ball(0.028, '#FFF1DA', x + 0.30 * s * cos(i * 0.7), y + 0.24 * s, z + 0.30 * s * sin(i * 0.7))); };
  pot_(-0.58, 0, 0.05, 1, '#C8623A'); pot_(0, 0, -0.06, 1.06, '#B9552B'); pot_(0.58, 0, 0.05, 1, '#CF6B3A'); l.push(box(1.7, 0.06, 0.52, '#A9743C', 0, 0.03, 0)); return one(l);
}
export function chai() { // a tea stall on wheels, kettle on
  const l = []; for (const x of [-0.72, 0.72]) for (const z of [-0.6, 0.6]) l.push(cyl(0.24, 0.24, 0.12, '#2A2A2C', x, 0.24, z, 0, 0, PI / 2), cyl(0.10, 0.10, 0.14, '#E8B24A', x, 0.24, z, 0, 0, PI / 2));
  l.push(box(1.6, 0.86, 1.6, '#2C5FA8', 0, 0.78, 0), box(1.64, 0.10, 1.64, '#F3C04B', 0, 0.40, 0), box(1.78, 0.10, 1.78, '#F7E7C6', 0, 1.24, 0)); for (let i = 0; i < 5; i++) l.push(tint(at(new OctahedronGeometry(0.13), -0.56 + i * 0.28, 0.80, 0.81), i % 2 ? '#F3C04B' : '#FFFFFF'));
  l.push(cyl(0.20, 0.27, 0.34, '#C9CDD2', -0.38, 1.46, 0.2), cyl(0.05, 0.20, 0.10, '#AEB4BB', -0.38, 1.68, 0.2), ball(0.05, '#2A2A2C', -0.38, 1.76, 0.2), cyl(0.03, 0.06, 0.32, '#C9CDD2', -0.12, 1.52, 0.2, 0, 0, -0.9), tint(at(new TorusGeometry(0.19, 0.025, 5, 12, PI), -0.38, 1.66, 0.2), '#2A2A2C'));
  for (let i = 0; i < 6; i++) l.push(cyl(0.065, 0.05, 0.14, '#D98B3E', 0.12 + (i % 3) * 0.2, 1.36, 0.02 + Math.floor(i / 3) * 0.24, 0, 0, 0, 8), cyl(0.068, 0.068, 0.03, '#FFF7E6', 0.12 + (i % 3) * 0.2, 1.44, 0.02 + Math.floor(i / 3) * 0.24, 0, 0, 0, 8)); for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) l.push(cyl(0.035, 0.035, 1.3, '#F7E7C6', x, 1.9, z));
  for (let i = 0; i < 6; i++) l.push(box(0.32, 0.07, 1.96, i % 2 ? '#FFFFFF' : '#2C5FA8', -0.8 + i * 0.32, 2.55, 0), tint(at(new CylinderGeometry(0.16, 0.16, 0.05, 8, 1, false, 0, PI), -0.8 + i * 0.32, 2.52, 0.98, 0, 0, 0), i % 2 ? '#FFFFFF' : '#2C5FA8')); return one(l);
}
export function charpai() { // a rope bed: jump on it and up you go
  const l = []; for (const x of [-0.82, 0.82]) for (const z of [-0.95, 0.95]) l.push(cyl(0.075, 0.055, 0.5, '#8A5324', x, 0.25, z), ball(0.10, '#E8B24A', x, 0.53, z)); for (const x of [-0.82, 0.82]) l.push(cyl(0.05, 0.05, 1.9, '#A9743C', x, 0.40, 0, PI / 2)); for (const z of [-0.95, 0.95]) l.push(cyl(0.05, 0.05, 1.64, '#A9743C', 0, 0.40, z, 0, 0, PI / 2));
  for (let i = 0; i < 9; i++) l.push(box(0.10, 0.025, 1.84, i % 2 ? '#E2466B' : '#FFE9C4', -0.72 + i * 0.18, 0.42, 0)); for (let i = 0; i < 9; i++) l.push(box(1.58, 0.022, 0.09, i % 2 ? '#1F7A62' : '#FFE9C4', 0, 0.432, -0.84 + i * 0.21)); return one(l);
}
/** The three things to pick up, each its own shape: a magnet, golden wings, a star. */
export function magnet() { const l = [tint(at(new TorusGeometry(0.30, 0.11, 10, 20, PI), 0, 0.06, 0), '#D8303F')]; for (const x of [-0.30, 0.30]) l.push(cyl(0.11, 0.11, 0.22, '#D8303F', x, -0.05, 0), cyl(0.112, 0.112, 0.16, '#F4F6F8', x, -0.24, 0)); return one(l); }
export function wings() { const l = [ball(0.13, '#FFE08A', 0, 0, 0)]; for (const k of [-1, 1]) for (let i = 0; i < 5; i++) l.push(tint(at(new SphereGeometry(0.26, 10, 6).scale(1.25 - i * 0.12, 0.30, 0.16), k * (0.32 + i * 0.02), 0.20 - i * 0.12, 0, 0, 0, k * (0.75 - i * 0.30)), i % 2 ? '#F3B63A' : '#FFD66B')); return one(l); }
export function star() { const g = [ball(0.21, '#FFD452', 0, 0, 0, 1, 1, 0.6)]; for (let i = 0; i < 5; i++) g.push(tint(new ConeGeometry(0.19, 0.42, 4).scale(1, 1, 0.55).translate(0, 0.30, 0).rotateZ((i * 2 * PI) / 5), i % 2 ? '#FFC93C' : '#FFD96B')); return one(g); }

/** A garden: hedge, white fence, two mango trees heavy with fruit, flowers. */
export function garden(k) {
  const l = []; const r = seeded(40 + k); const g = ['#2F8F48', '#3BA257', '#267A3D', '#4BB266']; const w = 7.7;
  l.push(box(2.2, 0.5, w, '#4C9A4A', -1.35, 0.1, 0)); for (let i = 0; i < 16; i++) l.push(ball(0.42, g[i % 4], -0.55 + r() * 0.1, 0.62 + r() * 0.12, -w / 2 + 0.25 + i * 0.48, 0.8, 0.9, 1)); for (let i = 0; i < 15; i++) l.push(box(0.05, 0.78, 0.13, '#FFFDF4', 0.02, 0.42, -w / 2 + 0.28 + i * 0.51), at(tint(new ConeGeometry(0.095, 0.13, 4), '#FFFDF4'), 0.02, 0.87, -w / 2 + 0.28 + i * 0.51)); for (const y of [0.30, 0.62]) l.push(box(0.04, 0.07, w, '#FFFDF4', -0.01, y, 0));
  for (const z of [-2.0 + r() * 0.4, 1.8 + r() * 0.4]) { const h = 2.0 + r() * 0.7; l.push(cyl(0.17, 0.27, h, '#7A4B2A', -1.7, h / 2, z)); for (let i = 0; i < 9; i++) { const a = i * 0.72; const d = i ? 0.95 : 0; l.push(ball(0.92 + r() * 0.25, g[i % 4], -1.7 + d * cos(a), h + 0.6 + (i % 3) * 0.42, z + d * sin(a), 1, 0.86, 1)); } for (let i = 0; i < 10; i++) { const a = r() * 6.28; l.push(ball(0.13, i % 3 ? '#FFB21E' : '#FF8A2B', -1.7 + 1.55 * cos(a), h + 0.25 + r() * 1.1, z + 1.55 * sin(a), 0.9, 1.25, 0.9)); } }
  for (let i = 0; i < 20; i++) { const z = -w / 2 + 0.3 + i * 0.37; const c = ['#E2466B', '#F9B233', '#FFFFFF', '#B65BD1', '#F28C1B'][(i + k) % 5]; l.push(cyl(0.02, 0.02, 0.3, '#2F8F48', 0.32, 0.22, z, 0, 0, 0, 5), ball(0.11, c, 0.32 + (r() - 0.5) * 0.12, 0.42 + r() * 0.08, z)); } if (k % 2) { l.push(cyl(0.05, 0.05, 1.5, '#A9743C', -0.5, 1.5, 0), box(0.5, 0.42, 0.5, '#E2466B', -0.5, 2.4, 0), at(tint(new ConeGeometry(0.48, 0.36, 4), '#1F7A62'), -0.5, 2.78, 0, 0, PI / 4), cyl(0.10, 0.10, 0.06, '#3A2416', -0.24, 2.42, 0, 0, 0, PI / 2)); } return one(l);
}
/** A palace arcade in rose sandstone: columns, cusped arches, a dome. */
export function palace(k) {
  const l = []; const [s, t, d] = [['#D98A6A', '#F9DDC4', '#C46F52'], ['#E2A27E', '#FFEBD4', '#CC7F5B'], ['#CF7F66', '#F7D6BE', '#B9634B']][k % 3]; const w = 7.7; l.push(box(1.6, 0.42, w, t, -0.75, 0.2, 0), box(2.4, 5.0, w, s, -2.2, 2.5, 0), box(1.9, 0.9, w, s, -0.85, 4.75, 0), box(2.2, 0.16, w + 0.02, t, -0.75, 4.34, 0), box(2.3, 0.18, w + 0.02, t, -0.75, 5.24, 0));
  for (let i = 0; i < 4; i++) { const z = -w / 2 + 0.96 + i * 1.925; l.push(cyl(0.15, 0.17, 3.0, t, -0.12, 1.9, z), box(0.46, 0.24, 0.46, t, -0.12, 0.52, z), box(0.50, 0.22, 0.50, t, -0.12, 3.42, z), box(0.10, 2.4, 1.02, d, -0.97, 1.65, z), tint(at(new CylinderGeometry(0.51, 0.51, 0.10, 14, 1, false, 0, PI), -0.97, 2.85, z, 0, 0, PI / 2), d)); for (let q = 0; q < 5; q++) l.push(box(0.14, 0.05, 0.98, t, -0.93, 0.75 + q * 0.5, z), box(0.14, 2.3, 0.05, t, -0.93, 1.62, z - 0.4 + q * 0.2)); }
  for (let i = 0; i < 3; i++) { const z = -w / 2 + 1.92 + i * 1.925; for (const u of [-1, 1]) l.push(box(0.34, 0.20, 0.52, t, -0.12, 3.62, z + u * 0.62), box(0.34, 0.20, 0.44, t, -0.12, 3.82, z + u * 0.40), box(0.34, 0.24, 0.40, t, -0.12, 4.04, z + u * 0.16)); } for (let i = 0; i < 11; i++) l.push(tint(at(new CylinderGeometry(0.26, 0.26, 0.12, 8, 1, false, 0, PI), 0.05, 5.36, -w / 2 + 0.38 + i * 0.7, 0, 0, 0), t));
  if (k % 2 === 0) { for (const a of [0.78, 2.36, 3.93, 5.5]) l.push(cyl(0.09, 0.09, 1.3, t, -0.9 + 0.75 * cos(a), 6.0, 0.75 * sin(a))); l.push(cyl(1.15, 1.15, 0.16, t, -0.9, 6.7, 0, 0, 0, 0, 16), ball(0.95, '#FFF3E2', -0.9, 6.85, 0, 1, 1.05, 1), cyl(0.02, 0.07, 0.6, '#F3C04B', -0.9, 8.05, 0), ball(0.11, '#F3C04B', -0.9, 7.85, 0)); } else for (const z of [-2, 2]) l.push(box(0.05, 2.0, 0.95, '#8E1F3A', 0.14, 3.0, z), box(0.06, 0.08, 0.95, '#F3C04B', 0.15, 2.15, z), tint(at(new ConeGeometry(0.47, 0.42, 3).scale(1, 1, 0.12), 0.15, 1.86, z, 0, PI / 2, 0), '#8E1F3A'), tint(at(new OctahedronGeometry(0.24), 0.18, 3.1, z), '#F3C04B')); return one(l);
}
/** The lights of the night bazaar, drawn unlit so they shine: windows, bulbs on the awnings, paper lanterns, little lamps. */
export function nightLights(k) {
  const l = []; const c = ['#FF8A5C', '#FFD66B', '#FF6F91', '#7FE0C3', '#FFB84D']; for (const z of [-2.35, 0, 2.35]) l.push(box(0.02, 1.16, 0.70, '#FFD98A', 0.13, 3.98, z)); for (let i = 0; i < 22; i++) l.push(ball(0.06, i % 2 ? '#FFF0B8' : '#FFC24D', 1.18, 2.24 - 0.07 * abs(sin(i * 0.9)), -3.3 + i * 0.315));
  for (let i = 0; i < 4; i++) { const z = -2.9 + i * 1.93; const y = 3.35 + ((i + k) % 2) * 0.45; l.push(ball(0.27, c[(i + k) % 5], 1.0, y, z, 1, 1.15, 1), cyl(0.10, 0.10, 0.07, '#FFF0B8', 1.0, y + 0.31, z), cyl(0.05, 0.02, 0.22, '#FFC24D', 1.0, y - 0.40, z)); } for (let i = 0; i < 7; i++) l.push(ball(0.05, '#FFE9A0', 0.95, 0.30, -3.2 + i * 1.06, 0.8, 1.6, 0.8)); return one(l);
}
export function diyas() { const l = []; for (let i = 0; i < 7; i++) l.push(cyl(0.13, 0.07, 0.09, '#B9552B', 0.95, 0.20, -3.2 + i * 1.06, 0, 0, 0, 8)); return one(l); }
/** A gate over the street where one part of town ends and the next begins. */
export function gate([a, b, c]) {
  const l = []; for (const x of [-4.1, 4.1]) { l.push(box(1.5, 6.4, 1.5, a, x, 3.2, 0), box(1.72, 0.26, 1.72, b, x, 0.6, 0), box(1.72, 0.22, 1.72, b, x, 4.2, 0), box(1.80, 0.26, 1.80, b, x, 6.4, 0), ball(0.78, c, x, 6.65, 0, 1, 1.1, 1), cyl(0.02, 0.06, 0.6, '#F3C04B', x, 7.75, 0)); for (const y of [1.7, 3.0, 5.2]) l.push(tint(at(new OctahedronGeometry(0.3).scale(1, 1.3, 0.3), x, y, 0.76), '#F3C04B')); }
  l.push(box(7.2, 1.3, 1.2, a, 0, 6.0, 0), box(7.4, 0.2, 1.4, b, 0, 6.7, 0), box(7.2, 0.14, 1.3, b, 0, 5.36, 0)); for (let i = 0; i < 9; i++) l.push(tint(at(new CylinderGeometry(0.36, 0.36, 1.1, 12, 1, false, 0, PI), -2.96 + i * 0.74, 5.34, 0, 0, PI / 2, PI), b)); for (let i = 0; i < 5; i++) l.push(ball(0.40 + (i === 2 ? 0.18 : 0), c, -2.4 + i * 1.2, 6.85, 0, 1, 1.15, 1), cyl(0.015, 0.045, 0.4, '#F3C04B', -2.4 + i * 1.2, 7.5 + (i === 2 ? 0.25 : 0), 0)); for (let i = 0; i < 25; i++) l.push(ball(0.12, i % 2 ? '#F28C1B' : '#FFD24A', -3.24 + i * 0.27, 5.15 - 0.45 * abs(sin(i * 0.262)), 0.72)); return one(l);
}
/** A little neighbour bird, watching from the shops. */
export function neighbour(c) { return one([ball(0.21, c, 0, 0.22, 0, 1, 1.05, 1), ball(0.13, '#FFF1DA', 0, 0.18, 0.11, 0.9, 1, 0.8), at(tint(new ConeGeometry(0.05, 0.12, 5), '#F28C1B'), 0, 0.28, 0.23, PI / 2), ball(0.035, '#1A1412', -0.08, 0.32, 0.17), ball(0.035, '#1A1412', 0.08, 0.32, 0.17), ball(0.09, c, -0.20, 0.2, 0, 0.4, 1, 0.9), ball(0.09, c, 0.20, 0.2, 0, 0.4, 1, 0.9), at(tint(new ConeGeometry(0.05, 0.14, 4), '#FFD24A'), 0, 0.50, 0)]); }
export function cloud(k) { const r = seeded(70 + k); return one(Array.from({ length: 8 }, (_, i) => ball(1 + r() * 0.9, '#FFFFFF', -3.4 + i * 0.95, 0.7 * sin((i / 7) * PI) + r() * 0.3, r() * 0.8, 1.2, 0.72, 0.8))); }
export function kite([a, b]) { const l = [tint(at(new OctahedronGeometry(0.8).scale(0.85, 1, 0.05), 0, 0, 0), a), tint(at(new OctahedronGeometry(0.44).scale(0.85, 1, 0.13), 0, 0.1, 0), b)]; for (let i = 0; i < 6; i++) l.push(tint(at(new OctahedronGeometry(0.11).scale(1.6, 0.7, 0.2), 0.12 * sin(i * 1.3), -1.0 - i * 0.28, 0), i % 2 ? a : b)); return one(l); }
export function skyline() { // domes and minarets far off, one flat colour that takes the evening's haze
  const l = []; const c = '#FFFFFF'; const r = seeded(12); for (let i = 0; i < 15; i++) { const x = -56 + i * 8; const h = 3.5 + r() * 4; l.push(box(7, h, 0.5, c, x, h / 2, 0)); if (i % 3 === 0) l.push(ball(2.4, c, x, h + 0.4, 0, 1, 1.15, 0.1), cyl(0.06, 0.16, 2, c, x, h + 3.7, 0)); else if (i % 3 === 1) for (const u of [-2.6, 2.6]) l.push(cyl(0.45, 0.55, h + 3.5, c, x + u, (h + 3.5) / 2, 0), ball(0.75, c, x + u, h + 3.7, 0, 1, 1.2, 0.3)); else for (let q = 0; q < 5; q++) l.push(box(0.7, 0.8, 0.5, c, x - 2.8 + q * 1.4, h + 0.4, 0)); } return one(l);
}
export const kerb = () => one([-1, 1].flatMap((k) => Array.from({ length: 34 }, (_, i) => box(0.9, 0.18, 2.96, i % 2 ? '#F7EAD0' : '#B4552F', k * 4.05, 0.05, 6 - i * 3))));
