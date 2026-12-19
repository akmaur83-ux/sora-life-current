// ============================================================
// Little jokes for every page (owner, 2026-12-19: "site ko funny bnao ... funny sticker funny quotes har jgah
// dikhne chahiye"). Light lines only: no prices, no claims about products, nothing a shopper could take as a
// promise. Each page gets lines that fit where the shopper is.
// ============================================================
export const QUOTES = {
  home: [
    ['Retail therapy, but make it wellness.', 'heart'],
    ['Kal kare so aaj kar, aaj kare so abhi — add to cart.', 'bag'],
    ['Scrolling counts as cardio. We checked. (We did not check.)', 'star'],
    ['Your future self just said “thank you”.', 'gift'],
    ['Ghar ki shopping, bina ghar se nikle.', 'plant'],
  ],
  shop: [
    ['Sab kuch mil jayega. Bas thoda scroll, ya search kar lo.', 'star'],
    ['Just browsing? Same. That’s how it starts.', 'bag'],
    ['Window shopping, but the window is your phone.', 'sprig'],
    ['Pick one. Then pick one more. Balance is important.', 'heart'],
  ],
  product: [
    ['Looks good on the shelf. Looks better in your cart.', 'bag'],
    ['Tap “Add to cart”. It won’t bite. Promise.', 'heart'],
    ['Overthinking it? That’s what the wishlist is for.', 'star'],
    ['Plot twist: you deserve this.', 'gift'],
  ],
  cart: [
    ['Main cart hoon. Mujhe khali mat chhodo.', 'bag'],
    ['Ek aur item? Bas ek. Pakka.', 'heart'],
    ['Your cart is looking very… decided.', 'star'],
    ['Good things come to those who checkout.', 'gift'],
  ],
  checkout: [
    ['Your parcel is already doing its stretches.', 'gift'],
    ['Almost there. Deep breath. Click pay.', 'heart'],
  ],
  account: [
    ['Welcome back, legend.', 'star'],
    ['Your orders missed you. Kind of.', 'bag'],
    ['Self-care is a lifestyle. You’re clearly in.', 'heart'],
  ],
  wallet: [
    ['Points ka matlab: thoda kam pay, zyada smile.', 'gift'],
    ['Your wallet, but shinier.', 'star'],
    ['Saving points like a squirrel saves nuts. Respect.', 'sprig'],
  ],
  creator: [
    ['Share what you love. Get rewarded for good taste.', 'star'],
    ['Influencer? Nah. Inspirer.', 'heart'],
  ],
  lost: [
    ['Ye page chhutti pe hai. Baaki site kaam pe hai.', 'star'],
    ['Oops. Even GPS gets lost sometimes.', 'sprig'],
  ],
};

/** Which set of lines fits this page. */
export function quoteSetFor(pathname = '/') {
  const p = String(pathname);
  if (p === '/') return 'home';
  if (/^\/(?:cart)/.test(p)) return 'cart';
  if (/^\/checkout/.test(p)) return 'checkout';
  if (/^\/(?:product|fashion\/p|homeliving\/p|grocery\/p)\//.test(p)) return 'product';
  if (/^\/(?:wallet|membership)/.test(p)) return 'wallet';
  if (/^\/(?:account|passport|track)/.test(p)) return 'account';
  if (/^\/(?:creator|s\/)/.test(p)) return 'creator';
  return 'shop';
}

/** A line for this page and this visit: random, but the same each time the page re-renders. */
export function pickQuote(set, seed) {
  const list = QUOTES[set] || QUOTES.shop;
  const n = Math.abs(Math.floor(Number(seed) || 0)) % list.length;
  return list[n];
}
