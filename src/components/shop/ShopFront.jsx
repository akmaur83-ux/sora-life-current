import { useId } from 'react';
import { palette, shopFont, mix } from '../../lib/shopDesign.js';
import StoreFacade from '../StoreFacade.jsx';
import { smallPhoto } from '../../lib/productImageVariants.js';

// ============================================================
// The front of a SORA store: drawn in the store's own colours, with the owner's picks really in the windows. A picture,
// not a place to walk through: shopping starts right under it (owner, 2026-12-22: "aise to shopping krni frustating ho
// jayegi"). Everything is vector except the product photos, so it is sharp at any size.
// ============================================================
/** A photo small enough for a card: SORA's small copy, or a narrower one from the partner's image server. */
export const cardPhoto = (src, w = 480) => { const s = smallPhoto(src); return /^https:\/\/cdn\.shopify\.com\//.test(s || '') ? s.replace(/([?&])width=\d+/, `$1width=${w}`) : s; };

const fit = (title, room, most) => Math.min(most, Math.max(16, room / (Math.max(4, title.length) * 0.58)));

function Piece({ g, x, y, w, h, clip, frame = null, r = 6 }) {
  return (
    <g>
      <clipPath id={clip}><rect x={x} y={y} width={w} height={h} rx={r} /></clipPath>
      <rect x={x} y={y} width={w} height={h} rx={r} fill="#fff" />
      {g?.image && <image href={cardPhoto(g.image, 360)} x={x} y={y} width={w} height={h} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clip})`} />}
      <rect x={x} y={y} width={w} height={h} rx={r} fill="none" stroke={frame || 'rgba(60,40,15,.18)'} strokeWidth={frame ? 2 : 1} />
    </g>
  );
}

function Defs({ id, p }) {
  return (
    <defs>
      <linearGradient id={`${id}wall`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={mix(p.wall, '#FFFFFF', p.dark ? 0.05 : 0.28)} /><stop offset="1" stopColor={mix(p.wall, '#000000', p.dark ? 0.28 : 0.09)} /></linearGradient>
      <linearGradient id={`${id}lit`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFF8E8" /><stop offset=".55" stopColor="#FBEBCB" /><stop offset="1" stopColor="#E9CD9B" /></linearGradient>
      <radialGradient id={`${id}lamp`} cx=".5" cy="0" r=".9"><stop offset="0" stopColor="#FFFDF4" stopOpacity=".95" /><stop offset="1" stopColor="#FFE7B0" stopOpacity="0" /></radialGradient>
      <linearGradient id={`${id}brass`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={mix(p.trim, '#FFFFFF', 0.5)} /><stop offset=".45" stopColor={p.trim} /><stop offset="1" stopColor={mix(p.trim, '#000000', 0.28)} /></linearGradient>
      <linearGradient id={`${id}floor`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={mix(p.wall, '#000000', p.dark ? 0.42 : 0.2)} /><stop offset="1" stopColor={mix(p.wall, '#000000', p.dark ? 0.6 : 0.32)} /></linearGradient>
      <linearGradient id={`${id}shade`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#000" stopOpacity=".26" /><stop offset="1" stopColor="#000" stopOpacity="0" /></linearGradient>
      <filter id={`${id}soft`} x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="5" stdDeviation="5" floodColor="#1A0F02" floodOpacity=".28" /></filter>
      <filter id={`${id}glow`} x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="7" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
    </defs>
  );
}

const Pot = ({ x, p, id }) => (
  <g>
    <ellipse cx={x} cy="376" rx="21" ry="5" fill="#000" opacity=".22" />
    <path d={`M${x - 14} 344h28l-4 32h-20z`} fill={`url(#${id}brass)`} /><rect x={x - 2} y="312" width="4" height="34" fill="#5C4A30" />
    <circle cx={x} cy="300" r="20" fill={p.dark ? '#3F6A4C' : '#567F55'} /><circle cx={x - 6} cy="294" r="11" fill="#fff" opacity=".1" /><circle cx={x} cy="268" r="13" fill={p.dark ? '#477554' : '#5F8A5D'} /><circle cx={x - 4} cy="264" r="6" fill="#fff" opacity=".12" />
  </g>
);

function Boutique({ id, p, f, title, goods }) {
  const sign = p.dark ? mix(p.wall, '#000000', 0.45) : mix(p.ink, p.wall, 0.06); const gold = mix(p.trim, '#FFFFFF', p.dark ? 0.35 : 0.42); const size = fit(title, 600, 40) * (f.big || 1);
  const stripe = 34; const n = 20;
  const Window = ({ x, a, b, k }) => (
    <g>
      <rect x={x - 8} y="146" width="252" height="206" rx="4" fill={`url(#${id}brass)`} /><rect x={x} y="154" width="236" height="190" fill={`url(#${id}lit)`} />
      <rect x={x} y="154" width="118" height="190" fill={`url(#${id}lamp)`} /><rect x={x + 118} y="154" width="118" height="190" fill={`url(#${id}lamp)`} />
      <g filter={`url(#${id}soft)`}><Piece g={a} x={x + 16} y={188} w={96} h={118} clip={`${id}w${k}a`} /><Piece g={b} x={x + 124} y={188} w={96} h={118} clip={`${id}w${k}b`} /></g>
      <path d={`M${x} 314h236v30h-236z`} fill={mix(p.trim, '#FFFFFF', 0.72)} /><path d={`M${x} 314h236v4h-236z`} fill={`url(#${id}brass)`} opacity=".8" />
      <path d={`M${x} 154h60l-60 118z`} fill="#fff" opacity=".2" /><path d={`M${x + 74} 154h22L${x} 344v-42z`} fill="#fff" opacity=".12" />
    </g>
  );
  return (
    <>
      <rect x="-1200" width="3200" height="400" fill={`url(#${id}wall)`} />
      {[20, 760].map((x) => <rect key={x} x={x} y="150" width="20" height="214" fill="none" stroke={p.trim} strokeOpacity=".5" />)}
      <rect x="-1200" width="3200" height="14" fill={mix(p.wall, '#FFFFFF', p.dark ? 0.1 : 0.4)} /><rect x="-1200" y="14" width="3200" height="3" fill={`url(#${id}brass)`} />
      {Array.from({ length: 160 }, (_, i) => <rect key={i} x={-1194 + i * 20} y="17" width="9" height="6" fill={mix(p.wall, '#000000', 0.16)} />)}
      <rect x="46" y="30" width="708" height="62" rx="3" fill={sign} /><rect x="53" y="37" width="694" height="48" rx="2" fill="none" stroke={`url(#${id}brass)`} strokeWidth="1.5" />
      <text x="400" y={61 + size * 0.34} textAnchor="middle" fontSize={size} fill={gold} style={{ fontFamily: f.head, letterSpacing: f.track }}>{title}</text>
      <Window x={66} a={goods[0]} b={goods[1]} k="l" /><Window x={498} a={goods[2]} b={goods[3]} k="r" />
      <path d="M330 376V196q0-46 70-46t70 46v180z" fill={`url(#${id}brass)`} /><path d="M339 376V198q0-39 61-39t61 39v178z" fill={`url(#${id}lit)`} />
      <path d="M400 159v217M339 214h122" stroke={p.trim} strokeWidth="6" /><path d="M339 214q61-60 122 0" fill="none" stroke={p.trim} strokeWidth="3" /><path d="M400 214v-54M370 212l-14-34M430 212l14-34" stroke={p.trim} strokeWidth="2.5" />
      <rect x="386" y="276" width="5" height="40" rx="2.5" fill={mix(p.trim, '#000000', 0.3)} /><rect x="409" y="276" width="5" height="40" rx="2.5" fill={mix(p.trim, '#000000', 0.3)} /><path d="M339 226h26l-26 74z" fill="#fff" opacity=".22" />
      <g>
        {Array.from({ length: n }, (_, i) => { const x = 60 + i * stripe; return <path key={i} d={`M${x + (400 - x) * 0.035} 92h${stripe * 0.965}L${x + stripe} 130a${stripe / 2} 13 0 0 1-${stripe} 0z`} fill={i % 2 ? mix(p.surface, '#FFFFFF', p.dark ? 0.86 : 0.5) : p.dark ? mix(p.accent, p.wall, 0.35) : p.accent} />; })}
        <rect x="60" y="92" width="680" height="24" fill={`url(#${id}shade)`} /><rect x="60" y="143" width="680" height="16" fill={`url(#${id}shade)`} opacity=".8" />
      </g>
      <rect x="-1200" y="376" width="3200" height="24" fill={`url(#${id}floor)`} /><rect x="-1200" y="376" width="3200" height="2" fill="#fff" opacity=".18" /><path d="M322 376h156l14 14H308z" fill={mix(p.trim, '#FFFFFF', 0.2)} opacity=".55" />
      <Pot x={318} p={p} id={id} /><Pot x={482} p={p} id={id} />
    </>
  );
}

function Arches({ id, p, goods }) {
  const Arch = ({ x, w, top, g, k }) => {
    const r = w / 2; const d = `M${x} 372V${top + r}a${r} ${r} 0 0 1 ${w} 0V372z`;
    return (
      <g>
        <clipPath id={`${id}a${k}`}><path d={d} /></clipPath>
        <path d={d} fill={`url(#${id}lit)`} />
        {g?.image && <image href={cardPhoto(g.image, 480)} x={x} y={top} width={w} height={372 - top} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}a${k})`} />}
        <g clipPath={`url(#${id}a${k})`}><rect x={x} y={top} width={w} height="70" fill={`url(#${id}shade)`} opacity=".7" /><path d={`M${x} ${top + 40}h${w * 0.35}L${x} 330z`} fill="#fff" opacity=".12" /></g>
        <path d={`M${x - 5} 374V${top + r}a${r + 5} ${r + 5} 0 0 1 ${w + 10} 0V374`} fill="none" stroke={`url(#${id}brass)`} strokeWidth="5" />
        <path d={`M${x - 15} 374V${top + r}a${r + 15} ${r + 15} 0 0 1 ${w + 30} 0V374`} fill="none" stroke={p.trim} strokeOpacity=".4" strokeWidth="1.5" />
      </g>
    );
  };
  return (
    <>
      <rect x="-1200" width="3200" height="400" fill={`url(#${id}wall)`} />
      <Arch x={62} w={186} top={92} g={goods[1]} k="l" /><Arch x={298} w={204} top={36} g={goods[0]} k="m" /><Arch x={552} w={186} top={92} g={goods[2]} k="r" />
      {[273, 527].map((x) => <g key={x}><rect x={x - 2} y="150" width="4" height="26" fill={`url(#${id}brass)`} /><circle cx={x} cy="188" r="12" fill="#FFF3D2" /><circle cx={x} cy="188" r="34" fill="#FFE9B5" opacity=".2" /></g>)}
      <rect x="-1200" y="374" width="3200" height="26" fill={`url(#${id}floor)`} /><rect x="-1200" y="374" width="3200" height="3" fill={`url(#${id}brass)`} opacity=".7" />
    </>
  );
}

function Gallery({ id, p, f, title, goods }) {
  const size = fit(title, 560, 42) * (f.big || 1); const frames = [[56, 132, 132, 160], [226, 112, 160, 200], [414, 112, 160, 200], [612, 132, 132, 160]];
  return (
    <>
      <rect x="-1200" width="3200" height="400" fill={`url(#${id}wall)`} /><rect x="-1200" y="92" width="3200" height="1.5" fill={p.trim} opacity=".6" />
      <text x="400" y={50 + size * 0.34} textAnchor="middle" fontSize={size} fill={p.ink} style={{ fontFamily: f.head, letterSpacing: f.track }}>{title}</text>
      {frames.map(([x, y, w, h], i) => (
        <g key={x}>
          <path d={`M${x + w / 2 - 10} 92h20L${x + w + 22} ${y + h + 20}H${x - 22}z`} fill="#FFF4D6" opacity={p.dark ? 0.1 : 0.34} /><rect x={x + w / 2 - 9} y="88" width="18" height="9" rx="3" fill={`url(#${id}brass)`} />
          <g filter={`url(#${id}soft)`}><rect x={x - 9} y={y - 9} width={w + 18} height={h + 18} fill={`url(#${id}brass)`} /><rect x={x - 4} y={y - 4} width={w + 8} height={h + 8} fill="#FFFDF8" /></g>
          <Piece g={goods[i]} x={x + 6} y={y + 6} w={w - 12} h={h - 12} clip={`${id}g${i}`} r={0} />
        </g>
      ))}
      <rect x="-1200" y="352" width="3200" height="48" fill={`url(#${id}floor)`} /><rect x="-1200" y="352" width="3200" height="5" fill={mix(p.wall, '#FFFFFF', p.dark ? 0.12 : 0.5)} />
      <ellipse cx="400" cy="386" rx="120" ry="7" fill="#000" opacity=".2" /><rect x="300" y="352" width="200" height="15" rx="6" fill={p.dark ? mix(p.accent, p.wall, 0.45) : p.accent} /><path d="M316 367h6v18h-6zM478 367h6v18h-6z" fill={`url(#${id}brass)`} />
    </>
  );
}

function Night({ id, p, f, title, goods }) {
  const size = fit(title, 600, 56) * (f.big || 1); const light = p.dark ? p.accent : mix(p.accent, '#FFFFFF', 0.55); const wall = p.dark ? mix(p.bg, '#000000', 0.4) : mix(p.ink, '#000000', 0.25);
  return (
    <>
      <rect x="-1200" width="3200" height="400" fill={wall} /><rect x="-1200" width="3200" height="400" fill={`url(#${id}shade)`} />
      <text x="400" y={74 + size * 0.34} textAnchor="middle" fontSize={size} fill={mix(light, '#FFFFFF', 0.55)} stroke={light} strokeWidth=".6" filter={`url(#${id}glow)`} style={{ fontFamily: f.head, letterSpacing: f.track }}>{title}</text>
      <rect x="60" y="136" width="680" height="1.5" fill={light} opacity=".7" />
      {[0, 1, 2, 3].map((i) => { const x = 66 + i * 171; return (
        <g key={i}>
          <rect x={x} y="154" width="155" height="206" fill="#fff" opacity=".045" /><rect x={x} y="154" width="155" height="206" fill="none" stroke={light} strokeOpacity=".45" />
          <path d={`M${x + 68} 154h20l44 190H${x + 22}z`} fill="#FFF0C9" opacity=".13" />
          <Piece g={goods[i]} x={x + 24} y={184} w={107} h={134} clip={`${id}n${i}`} r={3} /><rect x={x + 14} y="324" width="127" height="8" rx="2" fill={`url(#${id}brass)`} />
          <path d={`M${x} 154h54l-54 104z`} fill="#fff" opacity=".07" />
        </g>
      ); })}
      <rect x="-1200" y="366" width="3200" height="34" fill="#000" opacity=".5" /><rect x="-1200" y="366" width="3200" height="1.5" fill={light} opacity=".5" />
      <ellipse cx="400" cy="384" rx="300" ry="9" fill={light} opacity=".16" />
    </>
  );
}

const DRAWN = { boutique: Boutique, arches: Arches, gallery: Gallery, night: Night };
/** Fronts that carry the store's name on them; the others leave it to the page. */
export const NAMED_FRONTS = ['boutique', 'gallery', 'night', 'earned'];

export default function ShopFront({ design, title, goods = [], cover = null, label = null, level = null, since = null }) {
  const raw = useId(); const id = `f${raw.replace(/[^a-zA-Z0-9]/g, '')}`;
  const p = palette(design); const f = shopFont(design.font);
  if (design.front === 'photo' && cover) return <div className="shf shf--photo"><img src={cover} alt="" decoding="async" /></div>;
  if (design.front === 'name') return null;
  if (design.front === 'earned') return <div className="shf shf--earned"><StoreFacade level={level || 'boutique'} title={title} since={since} windowProducts={goods.filter((g) => g?.image).slice(0, 3).map((g) => ({ id: g.ref || g.image, image: g.image, name: g.name || '' }))} /></div>;
  const front = DRAWN[design.front] ? design.front : 'arches'; const Front = DRAWN[front];
  const four = goods.filter((g) => g?.image).slice(0, 4); const show = four.length ? [0, 1, 2, 3].map((i) => four[i % four.length]) : [];
  return (
    <div className={`shf shf--${front}`}>
      <svg viewBox="0 0 800 400" role="img" aria-label={label || `${title}: the shopfront`} preserveAspectRatio="xMidYMid meet"><Defs id={id} p={p} /><Front id={id} p={p} f={f} title={title} goods={show} /></svg>
    </div>
  );
}
