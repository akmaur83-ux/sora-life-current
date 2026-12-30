// ============================================================
// Delivery charge and smallest order (owner, 2026-12-30: "site se free delivery hatao and minimum order 500 karo", then
// "₹49, par ₹999 se upar free"). The one place these figures live: the server prices orders with them (api/_lib/pricing.js,
// api/razorpay/create-order.js) and every page that mentions delivery reads them from here.
// Both are judged on the items' own total, before a coupon or SORA Points, so using a coupon never adds a charge.
// ============================================================
export const DELIVERY_FEE = 49;
export const FREE_DELIVERY_FROM = 999;
export const MIN_ORDER = 500;

const amount = (n) => (Number.isFinite(Number(n)) ? Math.max(0, Number(n)) : 0);
/** What delivery costs for items worth `items` rupees. */
export const deliveryFeeFor = (items) => (amount(items) >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE);
/** Rupees still missing before the order can be placed; 0 once it can. */
export const shortOfMinimum = (items) => Math.ceil(Math.max(0, MIN_ORDER - amount(items)));
/** Rupees still missing before delivery is free; 0 once it is. */
export const shortOfFree = (items) => Math.ceil(Math.max(0, FREE_DELIVERY_FROM - amount(items)));

export const FREE_FROM_TEXT = `Free delivery on ₹${FREE_DELIVERY_FROM}+`;
export const DELIVERY_TEXT = `₹${DELIVERY_FEE}, free on orders of ₹${FREE_DELIVERY_FROM} or more`;
/** The delivery line for one item at `price`: free only when that item alone reaches the figure. */
export const deliveryLine = (price) => (deliveryFeeFor(price) === 0 ? 'Standard, free' : `Standard, ${DELIVERY_TEXT}`);
export const MIN_ORDER_MESSAGE = `The smallest order we can take is ₹${MIN_ORDER}. Please add a little more to your cart.`;
