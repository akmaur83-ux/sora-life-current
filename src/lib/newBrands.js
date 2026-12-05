// ============================================================
// New brands on SORA — the homepage band for SkinInspired and Holy Kitchen (owner, 2026-12-05:
// "SkinInspired… YEH add kro", "Holy Kitchen… yeh bhi", then "homepage pe lga do").
//
// Both brands sell in the wellness store (products.content_source 'skininspired' — 23 products —
// and 'holykitchen' — 7), at the brands' own prices, sent to the shopper by the brand. One band,
// two panels side by side: SkinInspired's light and cool, Holy Kitchen's dark and warm, three
// product photographs each, the button opening the rest of the brand through search.
// The words name products and nothing else: no promise of what a product does, no MRP or offer
// (the product pages carry the prices). The photographs are the brands' own pack shots, cropped
// only; their offer badges, seals and claim panels were cropped away, nothing was added.
// Each panel is editable (and hideable) in Storefronts → Wellness.
// ============================================================

export const SKININSPIRED = Object.freeze({ name: 'SkinInspired', href: '/shop?q=skininspired' });
export const HOLY_KITCHEN = Object.freeze({ name: 'Holy Kitchen', href: '/shop?q=holy%20kitchen' });

export const SKININSPIRED_SECTION = Object.freeze({
  hidden: false,
  eyebrow: 'New on SORA · Skin care',
  title: 'SkinInspired',
  text: 'Serums, moisturisers, sunscreens and cleansers from SkinInspired, at their own prices and sent to you by them.',
  cta: 'Shop SkinInspired',
  link: '',
});

export const HOLY_KITCHEN_SECTION = Object.freeze({
  hidden: false,
  eyebrow: 'New on SORA · Hathras hing',
  title: 'Holy Kitchen',
  text: 'Raw hing, gold hing and hing paste, with hing peda, wati and churan, at Holy Kitchen’s own prices and sent to you by them.',
  cta: 'Shop Holy Kitchen',
  link: '',
});

const S = '/img/partners/skininspired';
export const SKININSPIRED_TILES = Object.freeze([
  Object.freeze({ id: 'vitamin-c', label: 'Dive-In C', kind: 'Vitamin C serum', href: '/product/skininspired-vitamin-c-serum', image: `${S}/vitamin-c-serum.webp`, alt: 'A white pump bottle of SkinInspired Dive-In C face serum with a yellow label' }),
  Object.freeze({ id: 'niacinamide', label: 'All Rounder', kind: 'Niacinamide serum', href: '/product/skininspired-niacinamide-serum', image: `${S}/niacinamide-serum.webp`, alt: 'A white pump bottle of SkinInspired All Rounder niacinamide face serum with a mint label' }),
  Object.freeze({ id: 'kidscreen', label: 'Kidscreen', kind: 'Mineral sunscreen', href: '/product/skininspired-kidscreen-sunscreen', image: `${S}/kidscreen-sunscreen.webp`, alt: 'A white tube of SkinInspired Kidscreen mineral sunscreen with a yellow cap band' }),
]);

const H = '/img/partners/holy-kitchen';
export const HOLY_KITCHEN_TILES = Object.freeze([
  Object.freeze({ id: 'gold-hing', label: 'Gold Hing', kind: 'Raw hing', href: '/product/holy-kitchen-gold-hing', image: `${H}/gold-hing.webp`, alt: 'A black-lidded glass jar of Holy Kitchen Gold Hing beside lumps of raw hing' }),
  Object.freeze({ id: 'hing-peda', label: 'Hing Peda', kind: 'Mukhwas', href: '/product/holy-kitchen-hing-peda', image: `${H}/hing-peda.webp`, alt: 'A kraft pouch of Holy Kitchen Hing Peda on a stone stand, with peda and brass bowls around it' }),
  Object.freeze({ id: 'combo', label: 'Hing combo', kind: 'Peda · churan · wati', href: '/product/holy-kitchen-digestive-combo', image: `${H}/digestive-combo.webp`, alt: 'Three Holy Kitchen pouches — hing peda, hing churan and hingwati — with their contents in front' }),
]);
