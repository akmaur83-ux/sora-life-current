// ============================================================
// New in Jewellery — the homepage section for the two jewellery partners
// (owner, 2026-11-25: Kiara Jewels "tie up ho chuka hai", Joiya Jewellery "yeh bhi kro",
// then "apne hisab se kro sab visually acha dikhna chahiye or homepage pe bhi").
//
// One section instead of two stacked poster blocks: the homepage already had Taj Leather's
// and Ansari Fashion's in the same layout, and four in a row read as one long repeat (and the
// two jewellery blocks repeated Mangalsutra and Necklaces). So: a bento of five photographs —
// one large, four small — each naming its category and its brand, on a champagne ground.
//
// The photographs are the brands' own (copies served from this site under /img/partners/,
// cropped and resized only; no text added). Both brands sell at their own prices on SORA
// and ship their own orders. Nothing here repeats their offers or MRPs.
// TEOT joined (owner, 2026-12-01: "teot.com another one", then "homepage"): its photograph of
// a pendant, studs, a ring and a tennis bracelet worn together is the large tile, opening every
// TEOT piece; Joiya's second tile ("Chains & more") gave way so the bento stays one large and four.
// JewelHira joined (owner, 2026-12-06: "jewelhira.com yeh bhi", then "homepage pe kahi jgah dedo"):
// a third row of four small tiles — rings, pendant sets, bracelets, necklaces — each opening that
// category filtered to JewelHira (?brand=JewelHira); on a phone they continue the two-by-two.
// Editable in Storefronts → Wellness → "New in Jewellery".
// ============================================================
export const KIARA = Object.freeze({ name: 'Kiara Jewels', href: '/fashion/search?q=kiara%20jewels' });
export const JOIYA = Object.freeze({ name: 'Joiya Jewellery', href: '/fashion/search?q=joiya' });
export const TEOT = Object.freeze({ name: 'TEOT', href: '/fashion/search?q=teot' });
export const JEWELHIRA = Object.freeze({ name: 'JewelHira', href: '/fashion/search?q=jewelhira' });

export const NEW_JEWELLERY_SECTION = Object.freeze({
  hidden: false,
  eyebrow: 'New on SORA Lifestyle',
  title: 'New in Jewellery',
  text: 'Rings, bracelets, bangles, mangalsutras, necklaces and pendants from TEOT, Kiara Jewels, Joiya Jewellery and JewelHira, at their own prices.',
  cta: 'Shop all jewellery',
  link: '/fashion/jewellery',
});

const K = '/img/partners/kiara-jewels';
const J = '/img/partners/joiya-jewellery';
const T = '/img/partners/teot';
const H = '/img/partners/jewelhira';
const hira = (slug) => `/fashion/c/${slug}?brand=${encodeURIComponent(JEWELHIRA.name)}`;
// The first tile is the large one. `pos` anchors a crop (CSS object-position) where a tile's
// shape cuts its photograph: TEOT's keeps the pendant, ring and bracelet, not just the face.
export const NEW_JEWELLERY_TILES = Object.freeze([
  Object.freeze({ id: 'teot', label: 'Bracelets & sets', brand: TEOT.name, href: TEOT.href, image: `${T}/sets.webp`, pos: '50% 100%', alt: 'A woman wearing a gold-toned solitaire pendant, stud earrings, a ring and a stone-set tennis bracelet' }),
  Object.freeze({ id: 'bangles', label: 'Bangles', brand: KIARA.name, href: '/fashion/c/bangles', image: `${K}/bangles.webp`, alt: 'A stack of gold-toned bangles set with small coloured stones, worn on a wrist' }),
  Object.freeze({ id: 'mangalsutra', label: 'Mangalsutra', brand: KIARA.name, href: '/fashion/c/mangalsutra', image: `${K}/mangalsutra.webp`, alt: 'A black-bead hand mangalsutra worn with a pink and gold silk saree, beside a lit diya' }),
  Object.freeze({ id: 'pendants', label: 'Pendants', brand: JOIYA.name, href: '/fashion/c/pendants', image: `${J}/pendants.webp`, alt: 'A fine gold-tone chain with an open-heart pendant, worn' }),
  Object.freeze({ id: 'necklaces', label: 'Necklaces', brand: KIARA.name, href: '/fashion/c/necklaces', image: `${K}/necklaces.webp`, alt: 'A gold-toned necklace with clear stones and matching blue-stone drop earrings, worn' }),
  Object.freeze({ id: 'jh-rings', label: 'Rings', brand: JEWELHIRA.name, href: hira('rings'), image: `${H}/rings.webp`, alt: 'Six rose-gold-toned rings, each set with a heart-shaped stone in purple, green, pink, light green, clear or red' }),
  Object.freeze({ id: 'jh-pendant-sets', label: 'Pendant sets', brand: JEWELHIRA.name, href: hira('pendants'), image: `${H}/pendant-sets.webp`, alt: 'A gold-toned flower pendant on a chain with matching flower drop earrings, on cream silk' }),
  Object.freeze({ id: 'jh-bracelets', label: 'Bracelets', brand: JEWELHIRA.name, href: hira('bracelets'), image: `${H}/bracelets.webp`, alt: 'A wide gold-toned cuff of open hearts, some set with small clear stones, worn on a wrist' }),
  Object.freeze({ id: 'jh-necklaces', label: 'Necklaces', brand: JEWELHIRA.name, href: hira('necklaces'), image: `${H}/necklaces.webp`, alt: 'A fine gold-toned necklace set with small green drop stones, worn with a black top' }),
]);
