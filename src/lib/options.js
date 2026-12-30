// ============================================================
// Shades, flavours and sizes of one product (owner, 2026-12-30: "modicare ke pure products"): Modicare sells a lipstick in
// fourteen shades, so its choices are product_variants of one product, not fourteen look-alike cards.
// A size is a choice whose label is only an amount ("250 ml"). Anything else (a shade, a flavour, "500 ml - Lime") has to be
// picked by the shopper: a card then opens the product instead of adding a shade nobody chose.
// ============================================================
const AMOUNT = /^\d[\d.,]*\s*[a-z]+$/i;
export const isAmount = (label) => AMOUNT.test(String(label || '').trim());
/** The choices that can be sold: the ones with a price of their own. */
export const pricedOptions = (product) => (product?.variants || []).filter((v) => v && v.price != null && v.price > 0);
/** Whether the shopper must pick before buying. "Pack of 2" kinds stay as they were. */
export function mustChoose(product) {
  const list = pricedOptions(product);
  return list.length > 1 && list.some((v) => !isAmount(v.label) && !/^pack of/i.test(v.label));
}
/** What the choice is called: "shade", "flavour", "size" or "option". */
export function optionWord(product) {
  if (!mustChoose(product)) return 'pack size';
  const labels = pricedOptions(product).map((v) => String(v.label));
  if (labels.some((l) => /\d/.test(l))) return 'option';
  const name = String(product.name || '');
  if (product.category === 'makeup' && /lip|nail lacquer|foundation|compact|cream|creme|powder/i.test(name) && !/kit/i.test(name)) return 'shade';
  if (/hair color/i.test(name)) return 'shade';
  if (/agarbatti|dhoop|talc|deo /i.test(name)) return 'fragrance';
  if (/shake\b|powder|gainer|whey|isotonic|carnitine|candy|pickle/i.test(name)) return 'flavour';
  if (/yellow|grey|green|blue|black|pink/i.test(labels.join(' '))) return 'colour';
  return 'option';
}
/** The choice a quick "add everything" uses when none was picked: the first one in stock at the price shown. */
export function plainChoice(product) {
  if (!mustChoose(product)) return null;
  return pricedOptions(product).find((v) => v.stock !== 0 && v.price === product.price) || null;
}
