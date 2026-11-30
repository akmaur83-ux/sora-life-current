// ============================================================
// Luxiyomart Health Care — the homepage banner for the Ayurvedic partner (owner, 2026-11-30:
// "luxiyomart.in isko bhi lgao", then "iski homepage pe thoda uper bnner lga do or new
// arrivals mein bhi").
//
// Ten products are on sale in the wellness store (products.content_source = 'luxiyomart'),
// at Luxiyomart's own prices, sent to the shopper by Luxiyomart. The banner shows four of
// them — the multivitamin, the joint tablet and oil, and the digestive churna — and opens the
// rest through search. It names products and nothing else: no disease, no promise of what a
// product does, no MRP or offer (the product pages carry the prices).
// The photographs are Luxiyomart's own pack shots, copied here and cropped only; no text added.
// Editable in Storefronts → Wellness → "Luxiyomart banner".
// ============================================================
export const LUXIYOMART = Object.freeze({ name: 'Luxiyomart Health Care', href: '/shop?q=luxiyomart' });

export const LUXIYOMART_SECTION = Object.freeze({
  hidden: false,
  eyebrow: 'New on SORA · Ayurveda',
  title: 'Luxiyomart Health Care',
  text: 'Ayurvedic tablets, capsules, churna and oils from Luxiyomart, at Luxiyomart’s own prices and sent to you by them.',
  cta: 'Shop Luxiyomart',
  link: '',
});

const L = '/img/partners/luxiyomart';
export const LUXIYOMART_TILES = Object.freeze([
  Object.freeze({ id: 'vitronex', label: 'Vitronex Tablet', kind: 'Multivitamin', href: '/product/luxiyomart-vitronex', image: `${L}/vitronex.webp`, alt: 'A jar of Luxiyomart Vitronex tablets on a wooden table with tablets, grapes and an orange' }),
  Object.freeze({ id: 'flexonex', label: 'Flexonex Tablet', kind: 'Tablets', href: '/product/luxiyomart-flexonex', image: `${L}/flexonex.webp`, alt: 'A jar of Luxiyomart Flexonex tablets on a wooden slice with turmeric and herbs' }),
  Object.freeze({ id: 'amlovaan', label: 'Amlovaan Churna', kind: 'Herbal powder', href: '/product/luxiyomart-amlovaan-churna', image: `${L}/amlovaan.webp`, alt: 'A jar of Luxiyomart Amlovaan churna beside a bowl of the powder, ginger and mint' }),
  Object.freeze({ id: 'ortho-relief-tel', label: 'Ortho Relief Tel', kind: 'Oil · in the combo', href: '/product/luxiyomart-joint-care-combo', image: `${L}/ortho-relief-tel.webp`, alt: 'A 30 ml bottle of Luxiyomart Ortho Relief Tel on a round stand beside herbs' }),
]);
