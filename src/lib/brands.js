// ============================================================
// Our Brands (2026-11-13: more features) — the partner brands sold on SORA
// Lifestyle, one card each: who they are, what of theirs is here, where to shop it.
// The links are the same listings the homepage sections open (the brand files'
// *_LISTING constants; test-more-features-6 keeps them in step). Pictures are the
// copies already served from this site, or the brand's own product shots.
// Nothing here prices or ranks anything.
// ============================================================
export const BRANDS = Object.freeze([
  Object.freeze({ id: 'biosash', page: '/brands/biosash', story: "Biosash makes Ayurvedic and herbal care built around Himalayan sea buckthorn: juices, oils, supplements, skin and hair care for everyday wellness. Their range is the heart of SORA's wellness store.", name: 'Biosash', store: 'Wellness', href: '/shop', image: null, imageFrom: 'biosash',
    text: 'Ayurvedic and herbal care: oils, powders, juices and supplements for everyday wellness.' }),
  Object.freeze({ id: 'atomy', page: '/brands/atomy', story: "Atomy is a Korean brand known for its skin care, the HemoHIM wellness range, supplements and personal care. On SORA you'll find their range at Atomy's own prices.", name: 'Atomy', store: 'Wellness', href: '/shop?q=atomy', image: 'https://image.atomy.com/IN/goods/D00190/D00190_00.jpg?w=720&h=720',
    text: 'Korean skin care, HemoHIM, supplements, hair and personal care.' }),
  // Modicare (owner, 2026-12-29): a main brand beside Biosash and Atomy, so no tieUp here (modicare.js).
  Object.freeze({ id: 'modicare', page: '/brands/modicare', story: "Modicare is an Indian company behind Well supplements, Hemp Lab, Schloka and Forest Nectar skin care, Salon Professional hair care and Soul Flavours foods. On SORA you'll find their range at Modicare's own MRP.", name: 'Modicare', store: 'Wellness', href: '/shop?q=modicare', image: 'https://media.modicare.com/ProductCategory/thumb/MCHL02_ZoomImage__270920230925191028244015.jpg', whole: true,
    text: 'Well supplements, skin, hair and body care, teas and foods.' }),
  // New tie-ups (owner, 2026-12-19). Their products sit in the wellness store, brand "Fohoway" and "Noorly", at
  // the brands' own prices (supabase/data/partners-fohoway-noorly-2026-12-19.json). tieUp: shown in the homepage's
  // "New tie-ups" band rather than in Shop by brand.
  Object.freeze({ id: 'fohoway', page: '/brands/fohoway', tieUp: true, story: 'Fohoway India makes food supplements, personal care and home health equipment. On SORA you’ll find their range at Fohoway’s own prices.', name: 'Fohoway', store: 'Wellness', href: '/shop?q=fohoway', image: '/img/partners/fohoway/fohoway-all-plant-protein.webp',
    text: 'Supplements, personal care and health equipment.' }),
  Object.freeze({ id: 'noorly', page: '/brands/noorly', tieUp: true, story: 'Noorly makes laundry pods, laundry sheets and washer care for Indian homes. On SORA you’ll find their range at Noorly’s own prices.', name: 'Noorly', store: 'Wellness', href: '/shop?q=noorly', image: '/img/partners/noorly/noorly-teddy-powerpods-5-in-1.webp',
    text: 'Laundry pods, laundry sheets and washer care.' }),
  Object.freeze({ id: 'weavers-villa', page: '/brands/weavers-villa', story: 'Weavers Villa brings handwoven shawls, stoles and dupattas, from Kullu weaves to embroidered and Phulkari pieces, plus gift boxes and table covers for the home.', catalogueBrand: 'Weavers Villa', name: 'Weavers Villa', store: 'Fashion · Home', href: '/fashion/c/shawls-stoles', image: '/video/weavers-villa/0e053f13.webp',
    text: 'Handwoven shawls, stoles, dupattas and Kullu weaves, plus table covers for the home.' }),
  Object.freeze({ id: 'leather-factory', page: '/brands/leather-factory', story: 'Leather Factory makes everyday leather goods: handbags and clutches, wallets and card holders, belts, sling bags, pouches and travel bags.', catalogueBrand: 'Leather Factory', name: 'Leather Factory', store: 'Fashion', href: '/fashion/c/leather-goods', image: '/img/partners/leather-factory/handbags.webp',
    text: 'Leather handbags, wallets, belts, sling bags and travel bags.' }),
  Object.freeze({ id: 'taj-leather', luxe: true, page: '/brands/taj-leather', story: "Taj Leather makes genuine leather jackets and coats for men and women, from classic bikers to long coats, sold here at Taj Leather's own prices.", catalogueBrand: 'Taj Leather', name: 'Taj Leather', store: 'Fashion', href: '/fashion/search?q=taj%20leather', image: 'https://cdn.shopify.com/s/files/1/0780/8437/4633/files/kbxt1xR35kfGamD.jpg?width=800',
    text: 'Genuine leather jackets and coats for men and women.' }),
  Object.freeze({ id: 'diamond-leather', page: '/brands/diamond-leather', story: "Diamond Leather is a Delhi maker of genuine leather jackets for men: bikers, classic collars, quilted and vintage finishes, and a suede shirt jacket, in sizes S to 2XL.", catalogueBrand: 'Diamond Leather', name: 'Diamond Leather', store: 'Fashion', href: '/fashion/search?q=diamond%20leather', image: 'https://m.media-amazon.com/images/X/bxt1/M/Mbxt1hSE$epwfu9._SL800_QL80_FMwebp_.png',
    text: 'Genuine leather jackets for men, from Delhi.' }),
  Object.freeze({ id: 'ansari-fashion', luxe: true, page: '/brands/ansari-fashion', story: "Ansari Fashion is from Banaras: Banarasi silk and cotton suit sets, Jamdani weaves and sarees, sold here at Ansari Fashion's own prices.", catalogueBrand: 'Ansari Fashion', name: 'Ansari Fashion', store: 'Fashion', href: '/fashion/search?q=ansari%20fashion', image: '/img/partners/ansari-fashion/suit-sets.webp',
    text: 'Banarasi silk and cotton suit sets, Jamdani weaves and sarees from Banaras.' }),
  // Jewellery partners (2026-11-25; on the brand row 2026-11-27).
  Object.freeze({ id: 'kiara-jewels', page: '/brands/kiara-jewels', story: "Kiara Jewels makes fashion jewellery: bangles, mangalsutra, necklaces, rings, earrings, bracelets and pendants, sold here at Kiara Jewels' own prices.", catalogueBrand: 'Kiara Jewels', name: 'Kiara Jewels', store: 'Fashion', href: '/fashion/search?q=kiara%20jewels', image: '/img/partners/kiara-jewels/necklaces.webp',
    text: 'Bangles, mangalsutra, necklaces, rings and earrings.' }),
  Object.freeze({ id: 'joiya-jewellery', page: '/brands/joiya-jewellery', story: "Joiya Jewellery makes fashion jewellery: necklaces, pendants and chains, sold here at Joiya's own prices.", catalogueBrand: 'Joiya Jewellery', name: 'Joiya Jewellery', store: 'Fashion', href: '/fashion/search?q=joiya', image: '/img/partners/joiya-jewellery/pendants.webp',
    text: 'Necklaces, pendants and chains.' }),
]);

/** A brand's picture: its own, or for Biosash the first in-stock Biosash product shot. Pure. */
export function brandImage(brand, products = [], isBrand = () => false) {
  if (!brand) return null;
  if (brand.image) return brand.image;
  const hit = (Array.isArray(products) ? products : []).find((p) => p && p.image && Number(p.stock) > 0 && isBrand(p));
  return hit ? hit.image : null;
}

/**
 * How many products each brand has live (2026-11-13: new features): wellness brands
 * counted from the loaded catalogue (`brandOf` names a product's brand), the rest from
 * the catalogue table (`catalogueCounts`, brand → count). null when not known. Pure.
 */
export function brandCounts(products = [], brandOf = () => '', catalogueCounts = {}) {
  const out = {};
  for (const b of BRANDS) {
    if (b.catalogueBrand) { out[b.id] = Number.isFinite(catalogueCounts[b.catalogueBrand]) ? catalogueCounts[b.catalogueBrand] : null; continue; }
    out[b.id] = (Array.isArray(products) ? products : []).filter((p) => p && p.slug && brandOf(p).toLowerCase() === b.name.toLowerCase()).length || null;
  }
  return out;
}
