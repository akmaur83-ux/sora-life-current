// ============================================================
// Mom's Trust — its own banner high on the wellness homepage (owner, 2026-12-02: "mom trust ka
// banner home page pe chahiye alag se uper side"), straight under the store circles, above
// Luxiyomart's. The brand spotlight further down the page (HomeMarketplace.jsx) stays as it was.
//
// Five products, one photograph each — the brand's own pack shots, resized only; no text added.
// The words name the products and nothing else: no promise of what a product does, no price
// or offer (the product pages carry the prices). Editable in Storefronts → Wellness.
// ============================================================
export const MOMS_TRUST = Object.freeze({ name: 'Mom’s Trust', href: '/category/mom-trust' });

export const MOMS_TRUST_SECTION = Object.freeze({
  hidden: false,
  eyebrow: 'Ayurvedic personal care',
  title: 'Mom’s Trust',
  text: 'Face wash, shampoo, hair oil, hair mask and body lotion.',
  cta: 'Shop Mom’s Trust',
  link: '',
});

const M = '/img/partners/moms-trust';
// The first is the large one on a phone.
export const MOMS_TRUST_TILES = Object.freeze([
  Object.freeze({ id: 'face-wash', label: 'Vitamin C Face Wash', size: '100 ml', href: '/product/moms-trust-rejuvenating-vitamin-c-face-wash', image: `${M}/face-wash.webp`, alt: 'A tube of Mom’s Trust Rejuvenating Vitamin C Face Wash on a stone slab with oranges and lemons' }),
  Object.freeze({ id: 'shampoo', label: 'Herbal Shampoo', size: '200 ml', href: '/product/moms-trust-herbal-shampoo', image: `${M}/shampoo.webp`, alt: 'A bottle of Mom’s Trust Herbal Shampoo with aloe vera, onion, amla and a red hibiscus flower' }),
  Object.freeze({ id: 'hair-oil', label: 'Ayurvedic Hair Oil', size: '100 ml', href: '/product/moms-trust-ayurvedic-hair-oil', image: `${M}/hair-oil.webp`, alt: 'A bottle of Mom’s Trust Ayurvedic Hair Oil on a stone with amla, hibiscus and herbs' }),
  Object.freeze({ id: 'hair-mask', label: 'Herbal Hair Mask', size: '200 ml', href: '/product/moms-trust-herbal-hair-mask', image: `${M}/hair-mask.webp`, alt: 'A tub of Mom’s Trust Herbal Hair Mask on a stone with methi seeds and reetha' }),
  Object.freeze({ id: 'body-lotion', label: 'Body Lotion', size: '200 ml', href: '/product/moms-trust-body-lotion', image: `${M}/body-lotion.webp`, alt: 'A pump bottle of Mom’s Trust Body Lotion with coconut, aloe vera and pomegranate' }),
]);
