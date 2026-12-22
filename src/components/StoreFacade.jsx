import { useId } from 'react';
import { cleanDecor, levelById } from '../lib/storeDecor.js';

// ============================================================
// A SORA store's shopfront (0071, owner 2026-12-22), drawn in SVG: the building for the store's level (Studio,
// Boutique, Maison, Flagship) and the pieces its owner has put on show, in SORA's navy, wine, ivory and gold.
// Our own drawing, no words but the store's name. Used on the store page (/s/:slug) and as the live preview in the
// owner's portal. Nothing moves except a slow warm light on first paint, and not at all under reduced motion.
// ============================================================
const GROUND = 272;
const GEO = {
  studio: { B: [110, 92, 180, 180], S: [122, 102, 156, 28], W: [122, 142, 92, 110], D: [226, 150, 52, 122] },
  boutique: { B: [72, 64, 256, 208], S: [92, 82, 216, 32], W: [92, 132, 140, 120], D: [248, 138, 60, 134] },
  maison: { B: [40, 44, 320, 228], S: [84, 64, 232, 34], W: [78, 118, 152, 134], D: [250, 122, 72, 150] },
  flagship: { B: [12, 24, 376, 248], S: [30, 32, 340, 36], W: [30, 80, 340, 192], D: [174, 142, 52, 130] },
};
// Where the window's products stand: [centre x, base y, size].
const SPOTS = {
  studio: [[168, 244, 40], [143, 244, 30], [193, 244, 30]],
  boutique: [[162, 244, 48], [122, 244, 38], [202, 244, 38]],
  maison: [[154, 244, 52], [112, 244, 40], [196, 244, 40]],
  flagship: [[94, 262, 52], [300, 262, 56], [148, 262, 38]],
};
const R = (a) => ({ x: a[0], y: a[1], w: a[2], h: a[3] });

function Sign({ S, kind, title, est, ids }) {
  const name = String(title || '').trim() || 'SORA Store';
  const width = S.w - 18;
  const size = Math.min(S.h * 0.5, 20, (width / Math.max(4, name.length)) * 1.75);
  const tooLong = name.length * size * 0.56 > width;
  const fill = { painted: '#101B35', brass: '#1D1712', gilded: `url(#${ids}gold)`, marble: `url(#${ids}marble)` }[kind];
  const ink = { painted: '#F4EEE2', brass: `url(#${ids}goldtext)`, gilded: '#14213F', marble: '#9A7633' }[kind];
  const sub = { painted: '#C8A45C', brass: '#C8A45C', gilded: '#3A2A12', marble: '#7D6A4A' }[kind];
  return (
    <g className="sf-sign">
      <rect x={S.x} y={S.y} width={S.w} height={S.h} rx="2" fill={fill} stroke="#C8A45C" strokeWidth={kind === 'gilded' ? 2 : 1} />
      {kind === 'gilded' && <rect x={S.x + 3} y={S.y + 3} width={S.w - 6} height={S.h - 6} rx="1" fill="none" stroke="#14213F" strokeWidth="0.6" opacity="0.55" />}
      {kind === 'marble' && (
        <g stroke="#CFC6B6" strokeWidth="0.6" fill="none" opacity="0.8">
          <path d={`M${S.x + 6} ${S.y + S.h - 4} q ${S.w * 0.2} -${S.h * 0.5} ${S.w * 0.38} -${S.h * 0.2} t ${S.w * 0.4} -${S.h * 0.4}`} />
          <path d={`M${S.x + S.w * 0.55} ${S.y + 3} q 10 ${S.h * 0.4} 34 ${S.h * 0.55}`} />
        </g>
      )}
      {kind === 'brass' && [S.x + 5, S.x + S.w - 5].map((cx) => <circle key={cx} cx={cx} cy={S.y + S.h / 2} r="1.4" fill="#C8A45C" />)}
      <text x={S.x + S.w / 2} y={S.y + S.h * (est ? 0.56 : 0.64)} textAnchor="middle" fill={ink} fontFamily="'Playfair Display', Georgia, serif"
        fontWeight="600" fontSize={size.toFixed(1)} {...(tooLong ? { textLength: width, lengthAdjust: 'spacingAndGlyphs' } : {})}>{name}</text>
      {est && (
        <text x={S.x + S.w / 2} y={S.y + S.h - 4} textAnchor="middle" fill={sub} fontFamily="Inter, sans-serif" fontWeight="600"
          fontSize={Math.max(4.2, S.h * 0.15).toFixed(1)} letterSpacing="1.4">{est}</text>
      )}
    </g>
  );
}

function Door({ D, level, ids }) {
  if (level === 'flagship') {
    return (
      <g className="sf-door">
        <rect x={D.x} y={D.y} width={D.w} height={D.h} fill={`url(#${ids}glass)`} stroke="#C8A45C" strokeWidth="1.6" />
        <line x1={D.x + D.w / 2} y1={D.y} x2={D.x + D.w / 2} y2={D.y + D.h} stroke="#C8A45C" strokeWidth="1" />
        <rect x={D.x + D.w / 2 - 6} y={D.y + D.h * 0.45} width="2" height="22" fill="#E6CF94" />
        <rect x={D.x + D.w / 2 + 4} y={D.y + D.h * 0.45} width="2" height="22" fill="#E6CF94" />
      </g>
    );
  }
  const dbl = level === 'maison';
  const arch = level === 'maison' ? D.w / 2 : 0;
  const outline = arch
    ? `M${D.x} ${D.y + D.h} V${D.y + arch} A${D.w / 2} ${arch} 0 0 1 ${D.x + D.w} ${D.y + arch} V${D.y + D.h} Z`
    : `M${D.x} ${D.y + D.h} V${D.y} H${D.x + D.w} V${D.y + D.h} Z`;
  return (
    <g className="sf-door">
      <path d={outline} fill="#5C1A28" stroke="#C8A45C" strokeWidth="1.6" />
      {!arch && <rect x={D.x + 4} y={D.y + 4} width={D.w - 8} height={D.h * 0.2} fill={`url(#${ids}glass)`} stroke="#C8A45C" strokeWidth="0.6" />}
      {dbl ? (
        <>
          <line x1={D.x + D.w / 2} y1={D.y + 4} x2={D.x + D.w / 2} y2={D.y + D.h} stroke="#C8A45C" strokeWidth="1" />
          {[D.x + 6, D.x + D.w / 2 + 6].map((x) => <rect key={x} x={x} y={D.y + arch + 10} width={D.w / 2 - 12} height={D.h - arch - 26} fill="none" stroke="#C8A45C" strokeWidth="0.6" opacity="0.7" />)}
          <circle cx={D.x + D.w / 2 - 5} cy={D.y + D.h * 0.6} r="2" fill="#E6CF94" />
          <circle cx={D.x + D.w / 2 + 5} cy={D.y + D.h * 0.6} r="2" fill="#E6CF94" />
        </>
      ) : (
        <>
          <rect x={D.x + 7} y={D.y + D.h * 0.3} width={D.w - 14} height={D.h * 0.6} fill="none" stroke="#C8A45C" strokeWidth="0.6" opacity="0.7" />
          <circle cx={D.x + D.w - 9} cy={D.y + D.h * 0.6} r="2" fill="#E6CF94" />
        </>
      )}
    </g>
  );
}

function windowPath(W, level) {
  if (level !== 'maison') return `M${W.x} ${W.y} H${W.x + W.w} V${W.y + W.h} H${W.x} Z`;
  const a = 26;
  return `M${W.x} ${W.y + W.h} V${W.y + a} Q${W.x} ${W.y} ${W.x + W.w / 2} ${W.y} Q${W.x + W.w} ${W.y} ${W.x + W.w} ${W.y + a} V${W.y + W.h} Z`;
}

function Chandelier({ cx, top, ids }) {
  const y = top + 16;
  return (
    <g className="sf-chandelier">
      <circle cx={cx} cy={y + 8} r="30" fill={`url(#${ids}glow)`} className="sf-glow" />
      <line x1={cx} y1={top} x2={cx} y2={y} stroke="#C8A45C" strokeWidth="0.8" />
      <path d={`M${cx - 16} ${y + 6} Q${cx} ${y + 16} ${cx + 16} ${y + 6}`} fill="none" stroke="#C8A45C" strokeWidth="1.2" />
      <path d={`M${cx - 9} ${y + 2} Q${cx} ${y + 9} ${cx + 9} ${y + 2}`} fill="none" stroke="#C8A45C" strokeWidth="1" />
      {[-16, -8, 0, 8, 16].map((dx) => (
        <g key={dx}>
          <line x1={cx + dx} y1={y + 6 + (Math.abs(dx) === 16 ? 0 : 3)} x2={cx + dx} y2={y + 14 + (Math.abs(dx) === 16 ? 0 : 3)} stroke="#E6CF94" strokeWidth="0.5" />
          <path d={`M${cx + dx} ${y + 14 + (Math.abs(dx) === 16 ? 0 : 3)} l-1.6 3 l1.6 3 l1.6 -3 z`} fill="#FFF6DC" stroke="#E6CF94" strokeWidth="0.4" />
        </g>
      ))}
      {[-12, -4, 4, 12].map((dx) => <circle key={dx} cx={cx + dx} cy={y + 3} r="1.6" fill="#FFE9B0" />)}
    </g>
  );
}

function Drapes({ W, kind, ids, level }) {
  const fill = kind === 'drape_velvet' ? `url(#${ids}velvet)` : `url(#${ids}silk)`;
  const top = level === 'maison' ? W.y + 20 : W.y;
  const h = W.y + W.h - top; const dw = Math.min(26, W.w * 0.2);
  const tie = top + h * 0.55;
  const left = `M${W.x} ${top} H${W.x + dw} C${W.x + dw * 0.7} ${tie - h * 0.2} ${W.x + dw * 0.45} ${tie - 4} ${W.x + dw * 0.35} ${tie}
    C${W.x + dw * 0.5} ${tie + h * 0.2} ${W.x + dw * 0.9} ${W.y + W.h - 6} ${W.x + dw * 0.8} ${W.y + W.h} H${W.x} Z`;
  const right = `M${W.x + W.w} ${top} H${W.x + W.w - dw} C${W.x + W.w - dw * 0.7} ${tie - h * 0.2} ${W.x + W.w - dw * 0.45} ${tie - 4} ${W.x + W.w - dw * 0.35} ${tie}
    C${W.x + W.w - dw * 0.5} ${tie + h * 0.2} ${W.x + W.w - dw * 0.9} ${W.y + W.h - 6} ${W.x + W.w - dw * 0.8} ${W.y + W.h} H${W.x + W.w} Z`;
  return (
    <g className="sf-drapes">
      <path d={left} fill={fill} />
      <path d={right} fill={fill} />
      <rect x={W.x} y={top} width={W.w} height="4" fill={kind === 'drape_velvet' ? '#4A1220' : '#D9CFBD'} />
      {[W.x + dw * 0.36, W.x + W.w - dw * 0.36].map((x) => <circle key={x} cx={x} cy={tie} r="2.2" fill="#C8A45C" />)}
    </g>
  );
}

function Awning({ W, D, B, kind, level }) {
  const x1 = level === 'flagship' ? W.x : W.x - 6; const x2 = level === 'flagship' ? W.x + W.w : Math.min(D.x + D.w + 6, B.x + B.w + 4);
  const y = level === 'flagship' ? W.y : W.y - 18; const depth = 16;
  if (kind === 'awning_navy') {
    return (
      <g className="sf-awning">
        <path d={`M${x1 + 4} ${y} H${x2 - 4} L${x2} ${y + depth} H${x1} Z`} fill="#132143" />
        <rect x={x1} y={y + depth} width={x2 - x1} height="2.4" fill="#C8A45C" />
      </g>
    );
  }
  const n = Math.max(6, Math.round((x2 - x1) / 14)); const step = (x2 - x1) / n;
  let hem = `M${x2} ${y + depth}`;
  for (let i = n; i > 0; i -= 1) hem += ` Q${x1 + (i - 0.5) * step} ${y + depth + 8} ${x1 + (i - 1) * step} ${y + depth}`;
  return (
    <g className="sf-awning">
      <path d={`M${x1 + 4} ${y} H${x2 - 4} L${x2} ${y + depth} ${hem.slice(hem.indexOf('Q'))} Z`} fill="#6B1F2E" />
      <path d={hem} fill="none" stroke="#C8A45C" strokeWidth="1.2" />
      <line x1={x1 + 4} y1={y + 0.6} x2={x2 - 4} y2={y + 0.6} stroke="#C8A45C" strokeWidth="1" />
    </g>
  );
}

function Lanterns({ D }) {
  const y = D.y + 18;
  return (
    <g className="sf-lanterns">
      {[D.x - 9, D.x + D.w + 9].map((cx, i) => (
        <g key={cx}>
          <path d={`M${i ? D.x + D.w : D.x} ${y - 6} H${cx}`} stroke="#C8A45C" strokeWidth="1" />
          <circle cx={cx} cy={y + 6} r="9" fill="#FFE2A0" opacity="0.18" className="sf-glow" />
          <path d={`M${cx - 4} ${y} h8 l-1 12 h-6 z`} fill="#FFE9B6" stroke="#C8A45C" strokeWidth="1" />
          <path d={`M${cx - 5} ${y} l5 -5 l5 5 z`} fill="#C8A45C" />
          <rect x={cx - 3.5} y={y + 12} width="7" height="1.6" fill="#C8A45C" />
        </g>
      ))}
    </g>
  );
}

function Planters({ D }) {
  return (
    <g className="sf-planters">
      {[D.x - 13, D.x + D.w + 13].map((cx) => (
        <g key={cx}>
          <line x1={cx} y1={GROUND - 14} x2={cx} y2={GROUND - 26} stroke="#6E5532" strokeWidth="1.4" />
          <circle cx={cx} cy={GROUND - 36} r="10" fill="#2E4637" />
          <circle cx={cx} cy={GROUND - 50} r="7" fill="#35503F" />
          <circle cx={cx - 3} cy={GROUND - 39} r="3" fill="#3E5B48" opacity="0.8" />
          <path d={`M${cx - 9} ${GROUND - 14} h18 l-3 14 h-12 z`} fill="#E7E0D2" stroke="#C8A45C" strokeWidth="0.8" />
        </g>
      ))}
    </g>
  );
}

function Carpet({ D }) {
  const l = D.x + 4; const r = D.x + D.w - 4;
  return (
    <g className="sf-carpet">
      <path d={`M${l} ${GROUND} H${r} L${r + 16} 300 H${l - 16} Z`} fill="#6B1F2E" />
      <path d={`M${l} ${GROUND} L${l - 16} 300 M${r} ${GROUND} L${r + 16} 300`} stroke="#C8A45C" strokeWidth="1" />
      {[[l - 14, 282], [l - 24, 298], [r + 14, 282], [r + 24, 298]].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect x={x - 1.4} y={y - 18} width="2.8" height="18" fill="#C8A45C" />
          <circle cx={x} cy={y - 19} r="2.4" fill="#E6CF94" />
        </g>
      ))}
      <path d={`M${l - 14} ${264} Q${l - 19} ${276} ${l - 24} ${280} M${r + 14} ${264} Q${r + 19} ${276} ${r + 24} ${280}`} fill="none" stroke="#7A2333" strokeWidth="2" />
    </g>
  );
}

function Garland({ S }) {
  const y = S.y + S.h + 1; const n = 3; const step = S.w / n;
  let d = `M${S.x} ${y}`;
  for (let i = 0; i < n; i += 1) d += ` Q${S.x + (i + 0.5) * step} ${y + 9} ${S.x + (i + 1) * step} ${y}`;
  return (
    <g className="sf-garland">
      <path d={d} fill="none" stroke="#2C4434" strokeWidth="4.5" strokeLinecap="round" />
      <path d={d} fill="none" stroke="#C8A45C" strokeWidth="0.8" strokeDasharray="2 5" />
      {Array.from({ length: n + 1 }, (_, i) => S.x + i * step).map((x) => (
        <g key={x}>
          <path d={`M${x} ${y} l-4 -3 v6 z M${x} ${y} l4 -3 v6 z`} fill="#C8A45C" />
          <path d={`M${x} ${y} l-2 8 M${x} ${y} l2 8`} stroke="#C8A45C" strokeWidth="1" />
        </g>
      ))}
    </g>
  );
}

function Clock({ B }) {
  const x = Math.min(B.x + B.w, 386); const cx = Math.min(x + 12, 388); const cy = B.y + 34;
  return (
    <g className="sf-clock">
      <path d={`M${x} ${cy - 6} H${cx - 4}`} stroke="#C8A45C" strokeWidth="1.6" />
      <circle cx={cx} cy={cy} r="9" fill="#F7F1E4" stroke="#C8A45C" strokeWidth="2" />
      <path d={`M${cx} ${cy} V${cy - 5.5} M${cx} ${cy} L${cx + 3.5} ${cy + 1.5}`} stroke="#14213F" strokeWidth="1" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="0.9" fill="#14213F" />
    </g>
  );
}

function Urns({ B }) {
  return (
    <g className="sf-urns">
      {[B.x + 10, B.x + B.w - 10].map((cx) => (
        <g key={cx}>
          {[-5, 0, 5].map((dx, i) => <path key={dx} d={`M${cx + dx} ${GROUND - 22} v-${10 + (i === 1 ? 6 : 0)}`} stroke="#3E5B48" strokeWidth="1" />)}
          {[-5, 0, 5].map((dx, i) => <path key={`f${dx}`} d={`M${cx + dx} ${GROUND - 32 - (i === 1 ? 6 : 0)} l-3 -4 l3 1.5 l3 -1.5 z`} fill="#FBF8F1" stroke="#D8CDB6" strokeWidth="0.4" />)}
          <path d={`M${cx - 8} ${GROUND - 22} h16 c0 8 -4 10 -5 12 h-6 c-1 -2 -5 -4 -5 -12 z`} fill="#E9E2D3" stroke="#C8A45C" strokeWidth="0.8" />
          <rect x={cx - 5} y={GROUND - 4} width="10" height="4" fill="#E9E2D3" stroke="#C8A45C" strokeWidth="0.6" />
        </g>
      ))}
    </g>
  );
}

function Crest({ S, initial }) {
  const cx = S.x + S.w / 2; const top = S.y - 18;
  return (
    <g className="sf-crest">
      <path d={`M${cx - 10} ${top} h20 v9 c0 7 -6 10 -10 12 c-4 -2 -10 -5 -10 -12 z`} fill="#C8A45C" stroke="#8E6E2E" strokeWidth="0.8" />
      <text x={cx} y={top + 12} textAnchor="middle" fill="#14213F" fontFamily="'Playfair Display', Georgia, serif" fontWeight="700" fontSize="10">{initial}</text>
    </g>
  );
}

/** level, decor ({ slot: itemId }), window products ([{ id, image, name }]), store title and year it opened. */
export default function StoreFacade({ level = 'studio', decor, windowProducts = [], title, since, className = '' }) {
  const ids = `sf${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const lv = levelById(level).id;
  const g = GEO[lv]; const B = R(g.B); const S = R(g.S); const W = R(g.W); const D = R(g.D);
  const d = cleanDecor(decor);
  const signKind = { sign_brass: 'brass', sign_gilded: 'gilded', sign_marble: 'marble' }[d.sign] || 'painted';
  const year = since ? new Date(since).getFullYear() : null;
  const est = year && year > 2000 ? `SORA · EST. ${year}` : 'SORA';
  const shown = (Array.isArray(windowProducts) ? windowProducts : []).slice(0, 3);
  const lit = d.light === 'light_chandelier';
  const facadeFill = lv === 'maison' ? `url(#${ids}stone)` : lv === 'flagship' ? '#0C1428' : '#16233F';
  const initial = (String(title || 'S').trim()[0] || 'S').toUpperCase();
  return (
    <svg className={`sf sf--${lv}${className ? ` ${className}` : ''}`} viewBox="0 0 400 300" role="img"
      aria-label={`The shopfront of ${title || 'this store'}, a SORA ${levelById(lv).name}`}>
      <defs>
        <linearGradient id={`${ids}gold`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#EAD59E" /><stop offset="0.5" stopColor="#C8A45C" /><stop offset="1" stopColor="#A8843E" /></linearGradient>
        <linearGradient id={`${ids}goldtext`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F1DEA6" /><stop offset="1" stopColor="#B8934A" /></linearGradient>
        <linearGradient id={`${ids}marble`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FBF9F5" /><stop offset="1" stopColor="#ECE7DE" /></linearGradient>
        <linearGradient id={`${ids}stone`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F1EBDF" /><stop offset="1" stopColor="#E2D9C8" /></linearGradient>
        <linearGradient id={`${ids}inside`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={lit ? '#2A2A3A' : '#16213A'} /><stop offset="1" stopColor="#0B1222" /></linearGradient>
        <linearGradient id={`${ids}glass`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2B3D63" /><stop offset="1" stopColor="#14203B" /></linearGradient>
        <linearGradient id={`${ids}velvet`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#4E1422" /><stop offset="0.5" stopColor="#7A2536" /><stop offset="1" stopColor="#521525" /></linearGradient>
        <linearGradient id={`${ids}silk`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#E6DCC8" /><stop offset="0.5" stopColor="#FAF5EA" /><stop offset="1" stopColor="#DDD2BD" /></linearGradient>
        <radialGradient id={`${ids}glow`}><stop offset="0" stopColor="#FFE7AE" stopOpacity="0.55" /><stop offset="1" stopColor="#FFE7AE" stopOpacity="0" /></radialGradient>
        <clipPath id={`${ids}win`}><path d={windowPath(W, lv)} /></clipPath>
      </defs>

      <ellipse cx="200" cy={GROUND + 2} rx={B.w / 2 + 24} ry="6" fill="#000" opacity="0.18" />
      {/* the building */}
      {lv === 'maison' && <path d={`M150 ${B.y} L200 ${B.y - 20} L250 ${B.y} Z`} fill={`url(#${ids}stone)`} stroke="#C8A45C" strokeWidth="1" />}
      <rect x={B.x} y={B.y} width={B.w} height={B.h} fill={facadeFill} stroke="#C8A45C" strokeWidth={lv === 'studio' ? 1 : 1.2} />
      {lv !== 'studio' && <rect x={B.x - 6} y={B.y - 4} width={B.w + 12} height="9" fill={lv === 'maison' ? '#E9E1D1' : '#0E1830'} stroke="#C8A45C" strokeWidth="1" />}
      {lv === 'maison' && (
        <g className="sf-pilasters">
          {[B.x, B.x + B.w - 16].map((x) => (
            <g key={x}>
              <rect x={x} y={B.y + 6} width="16" height={B.h - 6} fill="#E8E0CF" stroke="#C8A45C" strokeWidth="0.8" />
              <rect x={x - 2} y={B.y + 6} width="20" height="6" fill="#DCD2BE" stroke="#C8A45C" strokeWidth="0.6" />
              {[4, 8, 12].map((dx) => <line key={dx} x1={x + dx} y1={B.y + 16} x2={x + dx} y2={B.y + B.h - 8} stroke="#CFC4AE" strokeWidth="0.6" />)}
            </g>
          ))}
          {[0.33, 0.66].map((f) => <line key={f} x1={B.x + 16} y1={B.y + B.h * f + 40} x2={B.x + B.w - 16} y2={B.y + B.h * f + 40} stroke="#D6CCB8" strokeWidth="0.5" opacity="0.6" />)}
        </g>
      )}
      {lv === 'flagship' && <rect x={B.x + 4} y={B.y + 4} width={B.w - 8} height={B.h - 4} fill="none" stroke="#C8A45C" strokeWidth="0.5" opacity="0.6" />}

      {/* the window */}
      <path d={windowPath(W, lv)} fill={`url(#${ids}inside)`} stroke="#C8A45C" strokeWidth={lv === 'flagship' ? 1.6 : 2} />
      <g clipPath={`url(#${ids}win)`}>
        {lit && <rect x={W.x} y={W.y} width={W.w} height={W.h} fill={`url(#${ids}glow)`} className="sf-glow" />}
        <rect x={W.x} y={W.y + W.h - 10} width={W.w} height="10" fill="#0A0F1C" opacity="0.6" />
        {lv === 'flagship' && [100, 170, 240, 310].map((x) => <line key={x} x1={x} y1={W.y} x2={x} y2={W.y + W.h} stroke="#C8A45C" strokeWidth="0.9" opacity="0.85" />)}
        {shown.map((p, i) => {
          const [cx, base, s] = SPOTS[lv][i];
          return (
            <g key={p.id ?? i} className="sf-item">
              <rect x={cx - s / 2 - 4} y={base - 6} width={s + 8} height="6" fill="#C8A45C" />
              <rect x={cx - s / 2} y={base - 6 - s} width={s} height={s} rx="2" fill="#FBF8F1" stroke="#C8A45C" strokeWidth="0.8" />
              {p.image && <image href={p.image} x={cx - s / 2 + 3} y={base - 3 - s} width={s - 6} height={s - 6} preserveAspectRatio="xMidYMid meet" />}
            </g>
          );
        })}
        <path d={`M${W.x + W.w * 0.18} ${W.y} l-${W.h * 0.35} ${W.h} M${W.x + W.w * 0.32} ${W.y} l-${W.h * 0.2} ${W.h}`} stroke="#fff" strokeWidth="5" opacity="0.05" />
        {d.light === 'light_chandelier' && <Chandelier cx={lv === 'flagship' ? 200 : W.x + W.w / 2} top={lv === 'maison' ? W.y + 6 : W.y} ids={ids} />}
        {lv === 'flagship' && d.light === 'light_chandelier' && <Chandelier cx={100} top={W.y} ids={`${ids}`} />}
        {lv === 'flagship' && d.light === 'light_chandelier' && <Chandelier cx={300} top={W.y} ids={`${ids}`} />}
      </g>
      {lv !== 'flagship' && lv !== 'maison' && <line x1={W.x} y1={W.y + W.h - 0.5} x2={W.x + W.w} y2={W.y + W.h - 0.5} stroke="#C8A45C" strokeWidth="3" />}
      {d.drape && <Drapes W={lv === 'flagship' ? { ...W, w: W.w } : W} kind={d.drape} ids={ids} level={lv} />}

      <Door D={D} level={lv} ids={ids} />
      {lv === 'maison' && (
        <g className="sf-steps">
          <rect x={D.x - 10} y={GROUND} width={D.w + 20} height="6" fill="#E4DCCB" stroke="#C8A45C" strokeWidth="0.6" />
          <rect x={D.x - 18} y={GROUND + 6} width={D.w + 36} height="6" fill="#DDD3C0" stroke="#C8A45C" strokeWidth="0.6" />
        </g>
      )}
      {d.awning && <Awning W={W} D={D} B={B} kind={d.awning} level={lv} />}
      <Sign S={S} kind={signKind} title={title} est={est} ids={ids} />
      {d.light === 'light_lanterns' && <Lanterns D={D} />}
      {d.entrance === 'entrance_planters' && <Planters D={D} />}
      {d.entrance === 'entrance_carpet' && <Carpet D={D} />}
      {d.rare === 'rare_garland' && <Garland S={S} />}
      {d.rare === 'rare_clock' && <Clock B={B} />}
      {d.rare === 'rare_urns' && <Urns B={B} />}
      {d.rare === 'rare_crest' && <Crest S={S} initial={initial} />}
      <line x1="0" y1={GROUND} x2="400" y2={GROUND} stroke="#C8A45C" strokeWidth="0.6" opacity="0.5" />
    </svg>
  );
}
