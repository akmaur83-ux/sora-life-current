// ============================================================
// Store art (0062): the stickers that float round a creator's store header, one set per theme, our own vector
// drawings with no words in them; and the little storefront crest used in the creator's store editor. Only transform
// and opacity animate (circle.css / store.css), and everything is still under reduced motion.
// ============================================================
const SHAPES = {
  leaf: <path d="M6 30C6 14 18 4 34 4c0 16-10 28-26 28M8 30L26 12" />,
  star: <path d="M20 3l4.6 10.6L36 15l-8.6 7.6L30 34l-10-5.8L10 34l2.6-11.4L4 15l11.4-1.4z" />,
  heart: <path d="M20 34S4 24 4 13a8 8 0 0 1 16-2 8 8 0 0 1 16 2c0 11-16 21-16 21z" />,
  wave: <path d="M2 22c6-8 12-8 18 0s12 8 18 0M2 30c6-8 12-8 18 0s12 8 18 0" />,
  sun: <><circle cx="20" cy="20" r="8" /><path d="M20 2v6M20 32v6M2 20h6M32 20h6M7 7l4 4M29 29l4 4M33 7l-4 4M11 29l-4 4" /></>,
  sparkle: <path d="M20 2c1.5 10 8 16.5 18 18-10 1.5-16.5 8-18 18-1.5-10-8-16.5-18-18 10-1.5 16.5-8 18-18z" />,
  snow: <path d="M20 2v36M4.4 11l31.2 18M4.4 29l31.2-18M14 5l6 5 6-5M14 35l6-5 6 5" />,
  bag: <><path d="M8 14h24l-2 22H10z" /><path d="M14 14v-3a6 6 0 0 1 12 0v3" /></>,
};
const SPOTS = [
  { x: '4%', y: '14%', s: 34, r: -14, d: 0 }, { x: '86%', y: '10%', s: 42, r: 12, d: 0.8 }, { x: '90%', y: '64%', s: 26, r: -6, d: 1.6 },
  { x: '2%', y: '62%', s: 22, r: 18, d: 2.2 }, { x: '24%', y: '4%', s: 18, r: 0, d: 1.1 }, { x: '93%', y: '36%', s: 16, r: -20, d: 2.8 },
];

export function StoreStickers({ kind = 'star' }) {
  const alt = kind === 'leaf' ? 'sparkle' : kind === 'snow' ? 'star' : 'bag';
  return (
    <div className="st-stickers" aria-hidden="true">
      {SPOTS.map((p, i) => (
        <svg key={i} className={`st-sticker${i % 2 ? ' st-sticker--alt' : ''}`} viewBox="0 0 40 40"
          style={{ left: p.x, top: p.y, width: p.s, height: p.s, '--r': `${p.r}deg`, animationDelay: `-${p.d}s` }}>
          {SHAPES[i === 4 ? alt : kind] || SHAPES.star}
        </svg>
      ))}
    </div>
  );
}

/** A small shopfront crest: an awning over a window and door, drawn in the theme's colours. */
export function ShopCrest({ size = 88 }) {
  return (
    <svg className="st-crest" viewBox="0 0 120 120" width={size} height={size} aria-hidden="true">
      <circle cx="60" cy="60" r="56" className="st-crest__disc" />
      <rect x="28" y="50" width="64" height="44" rx="4" className="st-crest__wall" />
      <path d="M24 50l6-18h60l6 18z" className="st-crest__awning" />
      <path d="M36 32l-4 18M48 32l-2 18M60 32v18M72 32l2 18M84 32l4 18" className="st-crest__stripe" />
      <path d="M24 50c4 6 9 6 12 0 3 6 9 6 12 0 3 6 9 6 12 0 3 6 9 6 12 0 3 6 9 6 12 0 3 6 8 6 12 0" className="st-crest__scallop" />
      <rect x="36" y="60" width="22" height="16" rx="2" className="st-crest__window" />
      <rect x="64" y="60" width="18" height="34" rx="2" className="st-crest__door" />
      <circle cx="78" cy="78" r="1.6" className="st-crest__knob" />
      <path d="M60 14l2.4 5 5.6.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.6-.8z" className="st-crest__star" />
    </svg>
  );
}
