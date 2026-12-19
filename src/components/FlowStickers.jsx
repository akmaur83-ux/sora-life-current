// ============================================================
// Stickers for the buying pages (owner, 2026-12-19: "add to cart or checkout ke sare pages pe har bhar ke stickers
// lgao"). Our own sticker art (public/img/3d/st-*.webp), floating in the free side of a page head. Pictures only:
// hidden from screen readers, never in the way of a tap, and still for anyone who prefers less motion.
// ============================================================
const SETS = {
  cart: [['bag', 'a'], ['gift', 'b'], ['heart', 'c'], ['star', 'd'], ['sprig', 'e']],
  checkout: [['gift', 'a'], ['star', 'b'], ['bag', 'c'], ['heart', 'd'], ['sprig', 'e']],
  confirm: [['gift', 'a'], ['heart', 'b'], ['star', 'c'], ['baubles', 'd'], ['sprig', 'e']],
  pdp: [['star', 'a'], ['gift', 'b']],
};

export default function FlowStickers({ set = 'cart', className = '' }) {
  const list = SETS[set] || SETS.cart;
  return (
    <span className={`fxs fxs--${set} ${className}`.trim()} aria-hidden="true">
      {list.map(([name, slot]) => (
        <img key={slot} className={`fxs__s fxs__s--${slot}`} src={`/public/img/3d/st-${name}.webp`} alt="" loading="lazy" decoding="async" />
      ))}
    </span>
  );
}
