import { useId } from 'react';
import { palette, shopFont, mix } from '../../lib/shopDesign.js';
import StoreFacade from '../StoreFacade.jsx';
import { smallPhoto, cardWidth } from '../../lib/productImageVariants.js';

// ============================================================
// The front of a SORA store: drawn in the store's own colours, with the owner's picks really in the windows. A picture,
// not a place to walk through: shopping starts right under it (owner, 2026-12-22: "aise to shopping krni frustating ho
// jayegi"). The name is live text and the products are real photos set into the rendered frames.
// ============================================================
/** A photo small enough for a card: SORA's small copy, or a narrower one from the partner's image server. */
export const cardPhoto = (src, w = null) => (w || typeof window === 'undefined' ? smallPhoto(src, w || 480, 1) : smallPhoto(src, cardWidth()));

// The fronts are rendered in 3D (r3d/fronts.py, 2026-12-22, owner: "more detailed, more textures, more luxury") without any
// colour: each file is only light, shade, brass, marble and flowers, laid over the store's own colours here. One world
// unit is 100 drawing units; the camera is level, CD away, CZ high, so a picture's place on the drawing follows from its
// place in the scene.
const CD = 26; const CZ = 1.7; const TOP = 4.55;
const at = (x, z, y = 0) => { const k = CD / (CD + y); return [400 + 100 * x * k, 100 * (TOP - (CZ + (z - CZ) * k))]; };
const line = (pts, y) => `M${pts.map(([x, z]) => at(x, z, y).map((n) => n.toFixed(1)).join(' ')).join('L')}z`;
const box = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const arch = (cx, w, z0, top) => { const r = w / 2; const out = [[cx - r, z0], [cx + r, z0]]; for (let i = 0; i <= 28; i += 1) { const a = (Math.PI * i) / 28; out.push([cx + r * Math.cos(a), top - r + r * Math.sin(a)]); } return out; };
/** The cusped arch of the Mahal front, the same curve as in the scene. */
function foil(cx, w, z0, top) {
  const r = w / 2; const h = r * 1.18; const zc = top - h; const P = (t) => [cx + r * Math.cos(t), zc + h * Math.sin(t) + 0.1 * r * Math.max(0, 1 - Math.abs(Math.cos(t)) / 0.28) ** 1.4];
  const out = [[cx - r, z0], [cx + r, z0]];
  for (let k = 0; k < 7; k += 1) { const p = P((Math.PI * k) / 7); const q = P((Math.PI * (k + 1)) / 7); const dx = q[0] - p[0]; const dz = q[1] - p[1]; const L = Math.hypot(dx, dz); for (let i = 0; i < 6; i += 1) { const t = i / 6; const b = Math.sin(Math.PI * t) * L * 0.3; out.push([p[0] + dx * t + (dz / L) * b, p[1] + dz * t - (dx / L) * b]); } }
  out.push(P(Math.PI)); return out;
}
const SCENE = {
  boutique: { y: 0.408, holes: [-2.765, -1.635, 1.635, 2.765].map((x) => box(x - 0.43, x + 0.43, 1.06, 2.2)), sign: [box(-3.5, 3.5, 3.44, 3.98), -0.12], title: [3.71, -0.12, 640, 38], paint: 'accent' },
  mahal: { y: 0, holes: [foil(0, 1.92, 0.4, 3.36), foil(-2.42, 1.62, 0.4, 3.02), foil(2.42, 1.62, 0.4, 3.02)], sign: [box(-3.4, 3.4, 3.72, 4.06), -0.1], title: [3.89, -0.1, 620, 28], paint: 'accent' },
  salon: { y: -0.05, holes: [arch(0, 1.5, 0.98, 3.16), arch(-2.12, 1.22, 1.06, 2.74), arch(2.12, 1.22, 1.06, 2.74)], paint: 'velvet' },
  arches: { y: 0.06, holes: [arch(0, 2.08, 0.36, 3.96), arch(-2.45, 1.82, 0.36, 3.32), arch(2.45, 1.82, 0.36, 3.32)] },
  gallery: { y: -0.072, holes: [[-1.05, 1.24, 1.62], [1.05, 1.24, 1.62], [-3.05, 0.98, 1.26], [3.05, 0.98, 1.26]].map(([x, w, h]) => box(x - w / 2, x + w / 2, 2.02 - h / 2, 2.02 + h / 2)), title: [3.77, 0, 640, 50], paint: 'accent' },
  night: { y: -0.082, holes: [-0.87, 0.87, -2.61, 2.61].map((x) => box(x - 0.47, x + 0.47, 0.98, 2.26)), title: [3.78, 0, 640, 66], paint: 'velvet', neon: true },
};
for (const s of Object.values(SCENE)) s.shapes = s.holes.map((h) => { const pts = h.map(([x, z]) => at(x, z, s.y)); const xs = pts.map((q) => q[0]); const ys = pts.map((q) => q[1]); return { d: line(h, s.y), x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; });
const fit = (title, room, most) => Math.min(most, Math.max(12, room / (Math.max(4, title.length) * 0.56)));
const V = '?v=1';
/** A phone shows the front at 800 real pixels or fewer: the same art at that size, two thirds of the weight (2026-12-24). */
const small = () => typeof window !== 'undefined' && window.innerWidth * Math.min(3, window.devicePixelRatio || 1) <= 860;

function Scene({ id, front, p, f, title, goods, size }) {
  const s = SCENE[front]; const wide = size === 'w'; const end = size === 's' ? '-s' : wide ? '-w' : ''; const place = wide ? { x: -400, width: 1600 } : { x: 0, width: 800 };
  const wall = front === 'night' ? (p.dark ? mix(p.bg, '#000000', 0.25) : mix(p.ink, p.accent, 0.12)) : p.wall;
  const paint = s.paint === 'velvet' ? (p.dark ? mix(p.accent, p.bg, front === 'night' ? 0.55 : 0.4) : front === 'night' ? mix(p.accent, '#000000', 0.25) : p.accent) : p.dark ? mix(p.accent, p.wall, 0.3) : p.accent;
  const sign = p.dark ? mix(p.wall, '#000000', 0.5) : mix(p.ink, p.wall, 0.06); const light = p.dark ? p.accent : mix(p.accent, '#FFFFFF', 0.55);
  const t = s.title; const big = t ? fit(title, t[2], t[3]) * (f.big || 1) : 0; const ty = t ? at(0, t[0], t[1])[1] + big * 0.34 : 0;
  return (
    <>
      <defs>
        {s.shapes.map((h, i) => <clipPath key={i} id={`${id}c${i}`}><path d={h.d} /></clipPath>)}
        <linearGradient id={`${id}sheen`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFF1D2" stopOpacity=".22" /><stop offset=".4" stopColor="#FFF1D2" stopOpacity="0" /><stop offset="1" stopColor="#1A0F02" stopOpacity=".2" /></linearGradient>
        {s.neon && <filter id={`${id}glow`} x="-30%" y="-90%" width="160%" height="280%"><feGaussianBlur stdDeviation="9" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>}
        {s.paint && <mask id={`${id}m`} maskUnits="userSpaceOnUse" x={place.x} y="0" width={place.width} height="500"><image className="shf-l" href={`/public/img/shop/${front}-m${end}.webp${V}`} {...place} y="0" height="500" preserveAspectRatio="none" /></mask>}
      </defs>
      <rect x="-1400" width="3600" height="500" fill={wall} />
      {s.paint && <rect {...place} height="500" fill={paint} mask={`url(#${id}m)`} />}
      {s.sign && <path d={line(...s.sign)} fill={sign} />}
      <image className="shf-l" href={`/public/img/shop/${front}${end || (small() ? '-p' : '')}.webp${V}`} {...place} y="0" height="500" preserveAspectRatio="none" />
      {s.shapes.map((h, i) => { const g = goods[i % Math.max(1, goods.length)]; return g ? <g key={i} clipPath={`url(#${id}c${i})`}><rect x={h.x} y={h.y} width={h.w} height={h.h} fill="#fff" /><image href={cardPhoto(g.image, size === 's' || (size !== 'w' && small()) ? 240 : 480)} x={h.x} y={h.y} width={h.w} height={h.h} preserveAspectRatio="xMidYMid slice" /><rect x={h.x} y={h.y} width={h.w} height={h.h} fill={`url(#${id}sheen)`} /></g> : null; })}
      {t && <text x="400" y={ty} textAnchor="middle" fontSize={big} fill={s.neon ? mix(light, '#FFFFFF', 0.55) : front === 'gallery' ? p.ink : mix(p.trim, '#FFFFFF', p.dark ? 0.4 : 0.45)} filter={s.neon ? `url(#${id}glow)` : undefined} style={{ fontFamily: f.head, letterSpacing: f.track }}>{title}</text>}
    </>
  );
}
/** Fronts that carry the store's name on them; the others leave it to the page. */
export const NAMED_FRONTS = ['boutique', 'mahal', 'gallery', 'night', 'earned'];

export default function ShopFront({ design, title, goods = [], cover = null, label = null, level = null, since = null, size = 'm' }) {
  const raw = useId(); const id = `f${raw.replace(/[^a-zA-Z0-9]/g, '')}`;
  const p = palette(design); const f = shopFont(design.font);
  if (design.front === 'photo' && cover) return <div className="shf shf--photo"><img src={cover} alt="" decoding="async" /></div>;
  if (design.front === 'name') return null;
  if (design.front === 'earned') return <div className="shf shf--earned"><StoreFacade level={level || 'boutique'} title={title} since={since} windowProducts={goods.filter((g) => g?.image).slice(0, 3).map((g) => ({ id: g.ref || g.image, image: g.image, name: g.name || '' }))} /></div>;
  const front = SCENE[design.front] ? design.front : 'arches'; const show = goods.filter((g) => g?.image).slice(0, SCENE[front].holes.length);
  return (
    <div className={`shf shf--${front}`}>
      <svg viewBox="0 0 800 500" role="img" aria-label={label || `${title}: the shopfront`} preserveAspectRatio="xMidYMid meet"><Scene id={id} front={front} p={p} f={f} title={title} goods={show} size={size} /></svg>
    </div>
  );
}
