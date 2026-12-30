// ============================================================
// POST /api/razorpay/create-order
//
// Creates a PENDING order and its matching Razorpay order.
//
// The browser sends only { items: [{id, qty, variant}], delivery, customer }.
// It does NOT send a price or a total — the amount is recalculated here
// from the database rows, so tampering with prices/quantities/amounts in
// DevTools cannot change what is charged.
//
// Returns only what Razorpay Checkout needs on the client: the Razorpay
// order id, the server-computed amount, and the PUBLIC key id. The key
// secret never leaves the server.
// ============================================================
import { validateCartPayload, computeOrderTotal, generateOrderNumber, DELIVERY_FEES, applyPointsToTotals } from '../_lib/pricing.js';
import { getTaxConfig } from '../_lib/tax.js';
import { getRazorpayCredentials, createRazorpayOrder } from '../_lib/razorpay.js';
import {
  getSupabaseConfig, fetchCartRows, insertOrder, getUserIdFromToken,
  fetchCouponRowByCode, recordConversion, callRpc,
  findOrderByIdempotencyKey, consumeCouponForOrder, updateOrderById,
  reserveOrderHolds, releaseOrderHolds, deleteUnplacedOrder,
  quoteOrderPoints, holdOrderPoints,
} from '../_lib/supabaseAdmin.js';
import { enforceRateLimit } from '../_lib/rateLimit.js';
import { computeConversionBase, readVisitorId } from '../_lib/attribution.js';
import { storeTermsForCart, splitStoreLines } from '../_lib/storeCheckout.js';
import { loadBuyerContext, judgeCoupon } from '../_lib/couponQuote.js';
import { COUPON_REASONS, reasonMessage } from '../_lib/coupons.js';
import { HOLD_MINUTES, stockLines, paymentWindowSeconds, stockRefusalMessage } from '../_lib/orderHolds.js';
import { MIN_ORDER, MIN_ORDER_MESSAGE, shortOfMinimum } from '../../src/lib/deliveryRule.js';

/**
 * Warn when the total the browser was last quoted differs from the total
 * being charged.
 *
 * Purely observational — the server figure wins either way. The point is that
 * a drift between quote and charge is invisible in production otherwise: the
 * customer sees it, we do not. Rounded to whole rupees so floating-point
 * noise does not fill the log.
 */
function logQuoteDiscrepancy(body, bd) {
  const quoted = body?.quotedTotals;
  if (!quoted || typeof quoted !== 'object') return;
  const diffs = [];
  for (const [key, actual] of [['grandTotal', bd.grandTotal], ['couponDiscount', bd.couponDiscount]]) {
    const claimed = Number(quoted[key]);
    if (Number.isFinite(claimed) && Math.round(claimed) !== Math.round(actual)) {
      diffs.push(`${key}: quoted ${Math.round(claimed)}, charging ${Math.round(actual)}`);
    }
  }
  if (diffs.length) {
    console.warn('[create-order] quote/charge discrepancy —', diffs.join('; '),
      `| coupon=${bd.coupon?.code ?? 'none'}`);
  }
}

// Record creator-attribution for a just-created order. Best-effort and fully
// isolated: attribution must never break or delay a legitimate order, so any
// failure is swallowed. Amounts come from the SERVER's own totals.
async function attributeOrder(order, totals, body, userId, sb) {
  try {
    if (!order?.id) return;
    // A SORA Store sale (0062): the store owner's conversion, at the rate the server works out from the store lines.
    // One conversion per order, so a store sale takes the order; the link attribution below is for everything else.
    const split = splitStoreLines(totals.lines);
    if (split.store) {
      const { totals: st, items: stItems } = computeConversionBase(split.store.lines, totals.breakdown);
      stItems.forEach((it, k) => { it.order_item_index = split.store.lines[k].__i; });
      await callRpc('shop_sale', {
        p_order_id: order.id, p_order_number: order.order_number ?? null, p_store_id: split.store.storeId,
        p_user_id: userId ?? null, p_totals: st, p_items: stItems, p_rate: split.store.rate,
        // Only a plain true counts as the shopper's yes to sharing their name, phone and email with the store owner.
        p_contact_ok: body?.shareWithStore === true,
      }, sb);
      return;
    }
    const { totals: convTotals, items } = computeConversionBase(totals.lines, totals.breakdown);
    await recordConversion({
      orderId: order.id,
      orderNumber: order.order_number,
      visitorId: readVisitorId(body),
      userId: userId ?? null,
      totals: convTotals,
      items,
    }, sb);
  } catch { /* attribution is non-fatal */ }
}

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

// The delivery details an order genuinely cannot ship without. Matches the
// fields the checkout form already marks required — nothing new is demanded
// of the customer, it is simply now enforced on the server too, where it
// cannot be skipped by posting straight to the API.
const REQUIRED_DELIVERY_FIELDS = [
  ['firstName', 'a first name'],
  ['phone', 'a phone number'],
  ['address', 'a street address'],
  ['city', 'a city'],
  ['state', 'a state'],
  ['pin', 'a PIN code'],
];

/**
 * Reject an order that could never actually be delivered. Previously every
 * one of these could be an empty string and the order was still written.
 */
function validateDeliveryDetails(customer) {
  const missing = REQUIRED_DELIVERY_FIELDS
    .filter(([key]) => !customer?.[key])
    .map(([, label]) => label);
  if (missing.length) {
    return { ok: false, error: `Please add ${missing.join(', ')} before placing your order.` };
  }
  // Indian mobile numbers, tolerant of +91/0 prefixes and spacing.
  const digits = String(customer.phone).replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) {
    return { ok: false, error: 'Please enter a valid phone number.' };
  }
  if (!/^\d{6}$/.test(String(customer.pin).replace(/\s/g, ''))) {
    return { ok: false, error: 'Please enter a valid 6-digit PIN code.' };
  }
  return { ok: true };
}

/**
 * A client-supplied key identifying ONE submit action.
 *
 * Deliberately not derived from cart/name/address: a customer may legitimately
 * place two identical orders minutes apart, and collapsing those would lose a
 * real order. The browser mints a fresh key per checkout attempt, so a
 * double-click, a retried fetch or a back-button resubmit reuses the key while
 * a genuinely new order gets a new one.
 */
function readIdempotencyKey(req, body) {
  return cleanKey(req.headers?.['idempotency-key'] || body?.idempotencyKey);
}

function cleanKey(raw) {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().slice(0, 100);
  return /^[A-Za-z0-9_-]{8,100}$/.test(clean) ? clean : null;
}

/**
 * Hold (online) or take (cash on delivery) what a just-written order needs —
 * migration 0039. Returns { verdict } when the order stands, or { response }
 * to send when it does not:
 *   refused  the stock or the coupon use is not there. The reservation wrote
 *            nothing, and the never-placed row is removed, so the customer's
 *            next attempt starts clean.
 *   unknown  the call failed without an answer. The row stays: a retry of the
 *            same submit replays it and asks again (reserve is idempotent).
 * Before 0039 the verdict is { skipped } and the order stands as it always did.
 */
async function holdForOrder(order, { commit, couponCode, userId, lines }, res, sb) {
  const held = stockLines(lines);
  let verdict;
  try {
    verdict = await reserveOrderHolds({
      orderId: order.id, commit, holdMinutes: HOLD_MINUTES, couponCode, userId, lines: held,
    }, sb);
  } catch (err) {
    console.error('[create-order] reserve failed:', err?.message);
    return { response: fail(res, 503, 'We could not place your order. Please try again.') };
  }
  if (verdict?.skipped || verdict?.ok) return { verdict };

  await deleteUnplacedOrder(order.id, sb).catch((err) => console.error('[create-order] could not remove refused order:', err?.message));
  if (verdict?.reason === 'stock') {
    const line = held.find((l) => l.line === Number(verdict.line));
    return { response: res.status(409).json({ error: stockRefusalMessage(line, Number(verdict.available) || 0), stockRefused: true }) };
  }
  // A coupon refusal reads exactly like create-order's own revalidation, so
  // the checkout drops the code and shows the new total the same way.
  const reason = verdict?.reason === 'user_limit' ? COUPON_REASONS.USER_LIMIT
    : verdict?.reason === 'exhausted' ? COUPON_REASONS.EXHAUSTED : COUPON_REASONS.INACTIVE;
  return { response: res.status(409).json({ error: reasonMessage(reason, null), couponRejected: true, reason }) };
}

/**
 * SORA Points (0064): hold the points an unpaid online order uses, after its stock and coupon holds and
 * before any Razorpay order exists. A refusal (membership no longer active, or the points are already
 * spent or held elsewhere) removes the never-placed order and lets its other holds go, so the checkout
 * re-quotes; no answer at all leaves the row for a retry of the same submit, exactly like holdForOrder.
 */
async function holdPointsForOrder(order, res, sb) {
  const points = Number(order?.billing?.points?.used) || 0;
  if (points <= 0) return null;
  let verdict;
  try {
    verdict = await holdOrderPoints({ orderId: order.id, userId: order.user_id, points, holdMinutes: HOLD_MINUTES }, sb);
  } catch (err) {
    console.error('[create-order] points hold failed:', err?.message);
    return fail(res, 503, 'We could not place your order. Please try again.');
  }
  if (verdict?.ok) return null;
  await releaseOrderHolds(order.id, sb);
  await deleteUnplacedOrder(order.id, sb).catch((err) => console.error('[create-order] could not remove refused order:', err?.message));
  return pointsRefusal(res, verdict?.reason);
}

function pointsRefusal(res, reason) {
  const error = reason === 'inactive' ? 'SORA Points can be used while your membership is active.'
    : reason === 'online' ? 'SORA Points can be used with online payment only.'
    : reason === 'signin' ? 'Please sign in to use your SORA Points.'
    : 'Your SORA Points balance changed. Your total has been updated — please review it and try again.';
  return res.status(409).json({ error, pointsRejected: true, reason: reason || 'balance' });
}

/** A replayed online order whose hold has (nearly) lapsed: it is placed afresh, at today's price. */
function refuseLapsedReplay(res) {
  return res.status(409).json({
    error: 'This checkout was held for 30 minutes and has expired. Please press Pay again to place it afresh.',
    reservationExpired: true,
  });
}

/**
 * Only the customer/shipping fields an order needs, length-capped. Stored in
 * the orders.customer jsonb column, so adding fields here needs no schema
 * migration. `apartment` (address line 2) and `landmark` were previously
 * dropped and are now persisted for delivery.
 */
function safeCustomerFrom(customer) {
  return {
    email: str(customer?.email, 200),
    phone: str(customer?.phone, 40),
    firstName: str(customer?.firstName, 80),
    lastName: str(customer?.lastName, 80),
    address: str(customer?.address, 300),
    apartment: str(customer?.apartment, 300),
    landmark: str(customer?.landmark, 200),
    city: str(customer?.city, 120),
    state: str(customer?.state, 120),
    pin: str(customer?.pin, 20),
  };
}

/**
 * Is this request the submission the stored order was created from?
 *
 * A key identifies ONE submission. Replaying it for a different one handed
 * back the first order unchanged: a corrected address was silently dropped
 * and shipped to the old one, and a switch to Cash on delivery reopened
 * Razorpay. So a replay must carry the same basket, delivery, customer,
 * payment method and coupon; anything else is refused, never merged.
 *
 * Compared from the stored row alone, in the form create-order wrote it, so
 * no lookup is needed and a genuine retry of the same request always matches.
 */
function replayMatches(order, body) {
  const parsed = validateCartPayload(body?.items);
  if (!parsed.ok) return false;

  const method = body?.paymentMethod === 'cod' ? 'cod' : 'razorpay';
  if ((order?.payment_method === 'cod' ? 'cod' : 'razorpay') !== method) return false;

  const delivery = Object.prototype.hasOwnProperty.call(DELIVERY_FEES, body?.delivery) ? body.delivery : 'std';
  if ((order?.delivery_method || 'std') !== delivery) return false;

  // Absent (rather than null) only on a deployment without 0006's columns,
  // where there is nothing stored to compare against.
  if (order?.coupon_code !== undefined) {
    const code = typeof body?.couponCode === 'string' ? body.couponCode.trim().toUpperCase().slice(0, 40) : '';
    if (String(order.coupon_code || '').toUpperCase() !== code) return false;
  }

  // Paying part with SORA Points is part of what was submitted.
  if ((Number(order?.billing?.points?.used) > 0) !== (body?.usePoints === true)) return false;

  const stored = order?.customer || {};
  const given = safeCustomerFrom(body?.customer);
  if (Object.keys(given).some((k) => (stored[k] ?? '') !== given[k])) return false;

  const lines = Array.isArray(order?.items) ? order.items : [];
  if (lines.length !== parsed.items.length) return false;
  return parsed.items.every((item) => lines.some((l) => (l.catalogue || null) === (item.catalogue || null)
    && (String(l.product_id) === item.id || (l.biosash_id != null && String(l.biosash_id) === item.id))
    && (l.variant_id == null ? null : String(l.variant_id)) === (item.variantId || null)
    && Number(l.qty) === item.qty));
}

/** The refusal for a key replayed with a different order. Nothing is created or changed. */
function refuseChangedReplay(res) {
  return res.status(409).json({
    error: 'Your order details changed since you last pressed Pay. Please refresh the page and place your order again.',
    idempotencyConflict: true,
  });
}

const PREPAID_RESERVATION_STALE_MS = 15_000;
const PREPAID_REPLAY_DELAYS_MS = [0, 10, 25, 50, 100, 200];

function isStalePrepaidReservation(order, now = Date.now()) {
  const timestamp = Date.parse(order?.updated_at || order?.created_at || '');
  return Number.isFinite(timestamp) && now - timestamp >= PREPAID_RESERVATION_STALE_MS;
}

/**
 * A prepaid request reserves its idempotency key in the local order row
 * before calling Razorpay. A concurrent caller can therefore observe the
 * row while the winning request is still attaching its Razorpay order id.
 * Wait briefly for that write instead of creating a second gateway order.
 */
async function waitForPrepaidOrder(existing, idempotencyKey, sb) {
  let current = existing;
  for (const delayMs of PREPAID_REPLAY_DELAYS_MS) {
    if (current?.payment_method === 'cod' || current?.razorpay_order_id) return current;
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
    else await Promise.resolve();
    current = await findOrderByIdempotencyKey(idempotencyKey, sb) || current;
  }
  return current;
}

async function createRazorpayOrderFromPersisted(order, rz) {
  const amountPaise = Number(order?.amount_paise);
  const orderNumber = typeof order?.order_number === 'string' ? order.order_number : '';
  const currency = (typeof order?.currency === 'string' && order.currency.trim()) || 'INR';
  if (!Number.isInteger(amountPaise) || amountPaise <= 0 || !orderNumber) {
    throw new Error('Persisted prepaid order is not payable.');
  }
  return createRazorpayOrder({
    amountPaise,
    currency,
    receipt: orderNumber,
    notes: { order_number: orderNumber },
    keyId: rz.keyId,
    keySecret: rz.keySecret,
  });
}

/**
 * Attach one gateway order with a compare-and-set update. If another stale
 * adopter linked first, its id is authoritative and this caller replays it;
 * the losing gateway order is never returned to a customer.
 */
async function linkRazorpayOrder(order, razorpayOrderId, idempotencyKey, sb) {
  try {
    const linked = await updateOrderById(
      order.id,
      { razorpay_order_id: razorpayOrderId },
      sb,
      { ifRazorpayOrderMissing: true },
    );
    if (linked?.razorpay_order_id) return linked;
  } catch (err) {
    // A response can be lost after Postgres committed. Re-read before
    // treating the writeback as failed, so an already-linked winner survives.
    const winner = await findOrderByIdempotencyKey(idempotencyKey, sb);
    if (winner?.razorpay_order_id) return winner;
    throw err;
  }

  const winner = await findOrderByIdempotencyKey(idempotencyKey, sb);
  if (winner?.razorpay_order_id) return winner;
  throw new Error('Razorpay order could not be linked to the local order.');
}

async function adoptStalePrepaidOrder(order, idempotencyKey, sb, rz) {
  const gatewayOrder = await createRazorpayOrderFromPersisted(order, rz);
  return linkRazorpayOrder(order, gatewayOrder.id, idempotencyKey, sb);
}

function replayPayload(order, rz) {
  const paymentMethod = order.payment_method === 'cod' ? 'cod' : 'razorpay';
  const payload = {
    paymentMethod,
    orderNumber: order.order_number,
    amount: Number(order.amount_paise) / 100,
    subtotal: order.billing?.subtotal ?? null,
    shipping: order.billing?.shipping ?? null,
    breakdown: order.billing ?? null,
    duplicate: true,
  };

  if (paymentMethod === 'razorpay') {
    payload.keyId = rz.keyId;
    payload.amountPaise = Number(order.amount_paise);
    payload.currency = order.currency || 'INR';
    payload.razorpayOrderId = order.razorpay_order_id;
    payload.checkoutTimeout = paymentWindowSeconds(order.reserved_until);
  }
  return payload;
}

async function returnExistingOrder(existing, idempotencyKey, sb, rz, res, body) {
  if (!replayMatches(existing, body)) return refuseChangedReplay(res);
  // Already paid (a retry after the money moved but before the browser heard
  // so, or a second tab): say so, and hand back nothing payable. Replaying the
  // gateway order reopened Razorpay for an order that had been paid.
  if (existing.payment_status === 'paid') {
    return res.status(200).json({
      alreadyPaid: true,
      paymentMethod: existing.payment_method === 'cod' ? 'cod' : 'razorpay',
      orderNumber: existing.order_number,
      amount: Number(existing.amount_paise) / 100,
      breakdown: existing.billing ?? null,
      duplicate: true,
    });
  }
  let ready = existing;
  // An unpaid order must hold what it needs before it is handed back: its
  // first attempt may have ended before the reservation answered. Asking
  // again is safe — reserve_order_holds is idempotent per order.
  if (ready.payment_status !== 'paid') {
    const isCod = ready.payment_method === 'cod';
    const held = await holdForOrder(ready, {
      commit: isCod, couponCode: ready.coupon_code, userId: ready.user_id, lines: ready.items,
    }, res, sb);
    if (held.response) return held.response;
    if (held.verdict && 'reserved_until' in held.verdict) ready = { ...ready, reserved_until: held.verdict.reserved_until };
    if (!isCod && paymentWindowSeconds(ready.reserved_until) === 0) return refuseLapsedReplay(res);
    if (!isCod) {
      const pointsRefused = await holdPointsForOrder(ready, res, sb);
      if (pointsRefused) return pointsRefused;
    }
  }
  let adopted = false;
  if (ready?.payment_method !== 'cod') {
    if (!rz.configured) {
      return fail(res, 503, 'Online payment is not available right now. Please try again later.');
    }

    if (!ready?.razorpay_order_id && isStalePrepaidReservation(ready)) {
      ready = await adoptStalePrepaidOrder(ready, idempotencyKey, sb, rz);
      adopted = true;
    } else if (!ready?.razorpay_order_id) {
      ready = await waitForPrepaidOrder(ready, idempotencyKey, sb);
      if (!ready?.razorpay_order_id && isStalePrepaidReservation(ready)) {
        ready = await adoptStalePrepaidOrder(ready, idempotencyKey, sb, rz);
        adopted = true;
      }
    }

    if (!ready?.razorpay_order_id) {
      return fail(res, 409, 'Your payment is still being prepared. Please try again.');
    }
  }

  if (adopted) {
    await attributeOrder(
      ready,
      { lines: ready.items || [], breakdown: ready.billing || {} },
      body,
      ready.user_id ?? null,
      sb,
    );
  }
  return res.status(200).json(replayPayload(ready, rz));
}

/**
 * True when a 23505 came from the order_number unique index — two checkouts
 * drew the same generated number — rather than from the idempotency-key
 * index, where a resubmit of ONE checkout lost the race and must replay the
 * winner instead. PostgREST names the column in `details` and the constraint
 * in `message`; an idempotency key cannot contain parentheses, so it cannot
 * spoof the `details` form.
 */
function isOrderNumberClash(err) {
  const pg = err?.details;
  if (pg?.code !== '23505') return false;
  return /^Key \(order_number\)=/.test(pg.details || '')
    || /"orders_order_number_key"/.test(pg.message || '');
}

/**
 * insertOrder, retried ONCE with a freshly generated order number when the
 * first number was already taken. Every other error, including a 23505 on the
 * idempotency key, reaches the caller's own handling unchanged.
 */
async function insertOrderWithFreshNumberOnClash(row, sb) {
  try {
    return await insertOrder(row, sb);
  } catch (err) {
    if (!isOrderNumberClash(err)) throw err;
    console.warn('[create-order] order_number already taken; retrying once with a fresh number');
    return insertOrder({ ...row, order_number: generateOrderNumber() }, sb);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return fail(res, 405, 'Method not allowed.');
  }

  const rz = getRazorpayCredentials();
  const sb = getSupabaseConfig();

  // Rate limit BEFORE any work: this is the unauthenticated write endpoint,
  // and each call would otherwise create a pending order row. Generous enough
  // that a real customer placing an order never trips it. Fails open.
  if (!(await enforceRateLimit(req, res, { name: 'create-order', limit: 12, windowSeconds: 60 }, sb))) return;
  // Supabase is required for BOTH payment methods (every order, COD
  // included, is written to the orders table), so this gate stays here.
  if (!sb.configured) {
    console.error('[create-order] Supabase server env missing (VITE_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).');
    return fail(res, 503, 'We could not start your order. Please try again later.');
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { items: rawItems, delivery, customer, paymentMethod, couponCode } = body;

    // Replay of a submit we already completed -> hand back the original order
    // instead of creating a second one. Checked before any work so a retry
    // never re-prices, re-reserves or re-charges anything.
    const idempotencyKey = readIdempotencyKey(req, body);
    if (idempotencyKey) {
      const existing = await findOrderByIdempotencyKey(idempotencyKey, sb);
      if (existing) {
        return await returnExistingOrder(existing, idempotencyKey, sb, rz, res, body);
      }
    }

    const parsed = validateCartPayload(rawItems);
    if (!parsed.ok) return fail(res, 400, parsed.error);

    // Trusted product + variant data straight from the database, from every
    // catalogue: wellness ids resolve against products / product_variants
    // exactly as before, fashion ids against fashion_products /
    // fashion_variants, Home & Living ids against catalogue_products /
    // catalogue_variants (store 'homeliving'). The browser sent only ids and
    // quantities; every price below is looked up here.
    const { products, variantRows, fashionProductRows, fashionVariantRows, homeLivingProductRows, homeLivingVariantRows } = await fetchCartRows(parsed.items, sb);
    // SORA Store lines (0062): the live store's markup and margin, from the database. Absent → SORA's price.
    const storeTerms = await storeTermsForCart(parsed.items, products, (fn, args) => callRpc(fn, args, sb));

    // Link this order to a signed-in customer, if any. The id is derived
    // server-side from the validated access token in the Authorization
    // header — a client-supplied user_id is never read or trusted. No
    // token / guest / invalid token => null => a guest order, exactly as
    // before. `userId` is only ever attached to the insert when non-null,
    // so guest inserts are byte-for-byte unchanged.
    //
    // Resolved BEFORE the coupon now, because the per-user limit and the
    // first-order-only rule are both questions about this buyer.
    const buyerState = typeof customer?.state === 'string' ? customer.state : null;
    const userId = await getUserIdFromToken(req.headers?.authorization, sb);

    // ------------------------------------------------------------
    // COUPON REVALIDATION
    //
    // A coupon CODE is accepted from the browser; the discount it grants is
    // resolved here and revalidated from scratch. This deliberately does NOT
    // trust the quote the cart was shown: minutes can pass between quoting
    // and submitting, and in that time a coupon can expire, be exhausted, or
    // stop applying because the customer edited the basket.
    //
    // It runs the same validateCoupon() the quote endpoint ran, so the two
    // can never drift apart. It is also where the date window, min_order_value
    // and first_order_only are actually enforced — consume_coupon() checks
    // none of those three (see the note at the end of 0028).
    // ------------------------------------------------------------
    let coupon = null;
    if (couponCode) {
      // Priced with no coupon first: the eligible amount a coupon is judged
      // against is the goods value, and that must not be computed from a
      // total the coupon has already reduced.
      const dryRun = computeOrderTotal(parsed.items, products, delivery, {
        variantRows, fashionProductRows, fashionVariantRows, homeLivingProductRows, homeLivingVariantRows, storeTerms, taxConfig: getTaxConfig(), buyerState,
      });
      if (!dryRun.ok) return fail(res, 400, dryRun.error);

      const buyer = await loadBuyerContext(userId, sb);
      const row = await fetchCouponRowByCode(couponCode, sb);
      const judged = await judgeCoupon(row, dryRun.breakdown.itemTotal, buyer, sb);

      if (!judged.ok) {
        // Refused rather than silently dropped. Dropping the coupon would
        // charge the customer more than the total they just agreed to, on a
        // screen they have already left — so the cart is told to re-quote and
        // show the new figure before anyone pays.
        console.warn('[create-order] coupon rejected at order time:', {
          code: String(couponCode).slice(0, 40), reason: judged.reason,
        });
        return res.status(409).json({
          error: judged.message,
          couponRejected: true,
          reason: judged.reason,
          breakdown: dryRun.breakdown,
        });
      }
      coupon = row;
    }

    let totals = computeOrderTotal(parsed.items, products, delivery, {
      variantRows,
      fashionProductRows,
      fashionVariantRows,
      homeLivingProductRows,
      homeLivingVariantRows,
      storeTerms,
      coupon,
      taxConfig: getTaxConfig(),
      buyerState,
    });
    if (!totals.ok) return fail(res, 400, totals.error);
    let bd = totals.breakdown;
    // The smallest order (owner, 2026-12-30), on the items' total before the coupon. Here because this is where orders are
    // made: the cart's own message is a courtesy, this is the rule.
    if (shortOfMinimum(bd.itemTotal) > 0) return res.status(400).json({ error: MIN_ORDER_MESSAGE, minOrder: MIN_ORDER });

    // The browser may send back the figures it was last quoted. They are
    // never used for anything — the order is priced above regardless — but a
    // mismatch means the customer saw a number we are not about to charge,
    // and that is worth knowing about before it becomes a support ticket.
    logQuoteDiscrepancy(body, bd);

    const method = paymentMethod === 'cod' ? 'cod' : 'razorpay';

    // Razorpay is only required for the online-payment branch below — COD
    // must work independently of whether Razorpay is configured. Checking
    // this unconditionally at the top of the handler (the previous
    // behavior) blocked COD orders too whenever Razorpay env vars were
    // missing, which is never correct: COD never talks to Razorpay.
    if (method !== 'cod' && !rz.configured) {
      console.error('[create-order] Razorpay env vars missing (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).');
      return fail(res, 503, 'Online payment is not available right now. Please try again later.');
    }

    // ------------------------------------------------------------
    // SORA POINTS (0064). The browser only says it wants to use them; how many is decided here, from the
    // database: an active member, online payment, up to 15% of this order's total and no more than the
    // points not already held by another checkout. A request that cannot be honoured is refused rather
    // than silently charged in full, so the customer never pays a figure they were not shown.
    // ------------------------------------------------------------
    if (body?.usePoints === true) {
      if (method === 'cod') return pointsRefusal(res, 'online');
      if (!userId) return pointsRefusal(res, 'signin');
      if (!idempotencyKey) return pointsRefusal(res, 'balance');
      const pq = await quoteOrderPoints(userId, totals.total, sb);
      if (!pq) return fail(res, 503, 'We could not check your SORA Points. Please try again.');
      if (!pq.active) return pointsRefusal(res, 'inactive');
      if (!(Number(pq.usable) > 0)) return pointsRefusal(res, 'balance');
      totals = applyPointsToTotals(totals, Number(pq.usable));
      bd = totals.breakdown;
      if (!bd.points) return pointsRefusal(res, 'balance');
    }

    const orderNumber = generateOrderNumber();

    // Only keep the customer/shipping fields we actually need (safeCustomerFrom).
    const safeCustomer = safeCustomerFrom(customer);

    // Enforced for BOTH payment methods: a prepaid order with no address is
    // just as undeliverable as a COD one, and the browser's own validation is
    // not a control — anyone can POST straight to this endpoint.
    const delivery_ok = validateDeliveryDetails(safeCustomer);
    if (!delivery_ok.ok) return fail(res, 400, delivery_ok.error);

    // Denormalised billing columns + the full breakdown. Every value here is
    // server-computed; none of it came from the browser. Columns added by
    // migration 0006 — if that migration has not been run yet the insert
    // would fail on unknown columns, so they are attached only when the
    // breakdown is present and stripped on a PGRST204 retry below.
    const billingCols = {
      billing: bd,
      mrp_total: bd.mrpTotal,
      item_total: bd.itemTotal,
      product_discount: bd.productDiscount,
      coupon_code: bd.coupon?.code ?? null,
      coupon_discount: bd.couponDiscount,
      shipping_fee: bd.shipping,
      platform_fee: bd.platformFee,
      packaging_fee: bd.packagingFee,
      taxable_amount: bd.tax?.taxableAmount ?? null,
      tax_total: bd.tax?.totalTax ?? null,
      tax_mode: bd.tax?.mode ?? null,
      billing_address: safeCustomer,
    };

    // NO invoice columns are written here, for either payment method. An
    // order is created UNPAID, and an invoice records that money was taken —
    // so invoice_number and invoiced_at are issued together at the paid
    // transition (see invoicePatchForPaidTransition in _lib/pricing.js).
    //
    // The prepaid branch used to stamp an invoice_number at creation, which
    // burned a number on every abandoned or failed payment attempt and left
    // the matching invoiced_at unset.

    // The customer changed their checkout (address, basket, payment method,
    // coupon), so the browser minted a new key and names the old one. The
    // order that key opened is abandoned: it lets go of its stock and coupon
    // use now rather than when its hold lapses — otherwise a one-per-customer
    // code would refuse this very customer's corrected order. Paid and COD
    // orders hold nothing that can be let go, and are left alone.
    const supersededKey = cleanKey(body?.supersedesKey);
    if (supersededKey && supersededKey !== idempotencyKey) {
      const abandoned = await findOrderByIdempotencyKey(supersededKey, sb);
      if (abandoned && abandoned.payment_status !== 'paid' && abandoned.payment_method !== 'cod') {
        await releaseOrderHolds(abandoned.id, sb);
      }
    }

    // ---- Cash on delivery: no Razorpay involved. Recorded as a pending,
    // unpaid order so it still gets a server-computed, auditable amount.
    if (method === 'cod') {
      let order;
      try {
        order = await insertOrderWithFreshNumberOnClash({
          order_number: orderNumber,
          status: 'pending',
          payment_status: 'pending',
          payment_method: 'cod',
          amount_paise: totals.amountPaise,
          currency: 'INR',
          items: totals.lines,
          customer: safeCustomer,
          delivery_method: totals.deliveryMethod,
          ...billingCols,
          ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
          ...(userId ? { user_id: userId } : {}),
        }, sb);
      } catch (err) {
        // Two submits raced past the lookup above and both tried to insert.
        // The unique index decided the winner; return that order rather than
        // failing a customer whose order was in fact placed.
        if (err?.details?.code === '23505' && idempotencyKey) {
          const winner = await findOrderByIdempotencyKey(idempotencyKey, sb);
          if (winner) {
            if (!replayMatches(winner, body)) return refuseChangedReplay(res);
            return res.status(200).json({
              paymentMethod: 'cod',
              orderNumber: winner.order_number,
              amount: Number(winner.amount_paise) / 100,
              subtotal: winner.billing?.subtotal ?? null,
              shipping: winner.billing?.shipping ?? null,
              breakdown: winner.billing ?? null,
              duplicate: true,
            });
          }
        }
        throw err;
      }

      // A COD order is a real commitment of its units (the owner's rule): its
      // stock is taken and its coupon use counted now, under the same row
      // locks that hold an online order's — so the last unit, or the last use
      // of a code, cannot go to two orders at once. Cancelling it puts both
      // back (0039's cancel trigger).
      const held = await holdForOrder(order, {
        commit: true, couponCode: bd.coupon?.code ?? null, userId, lines: totals.lines,
      }, res, sb);
      if (held.response) return held.response;
      // Before 0039: count the coupon as COD always has. consume_coupon is
      // atomic and idempotent per order, and non-fatal here.
      if (held.verdict?.skipped) {
        await consumeCouponForOrder({ ...order, coupon_code: bd.coupon?.code ?? null }, sb).catch(() => {});
      }

      // Attribution snapshot (pending until the order qualifies). Non-fatal.
      await attributeOrder(order, totals, body, userId, sb);

      return res.status(200).json({
        paymentMethod: 'cod',
        orderNumber: order.order_number,
        amount: totals.total,
        subtotal: totals.subtotal,
        shipping: totals.shipping,
        breakdown: bd,
      });
    }

    // ---- Online payment via Razorpay
    const prepaidRow = {
      order_number: orderNumber,
      status: 'pending',
      payment_status: 'pending',
      payment_method: 'razorpay',
      amount_paise: totals.amountPaise,
      currency: 'INR',
      items: totals.lines,
      customer: safeCustomer,
      delivery_method: totals.deliveryMethod,
      ...billingCols,
      ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
      ...(userId ? { user_id: userId } : {}),
    };

    let rzOrderRow;
    let rzOrder;
    // What this order holds, and until when (null before 0039).
    let reservedUntil = null;
    const holdOnline = async (row) => {
      const held = await holdForOrder(row, {
        commit: false, couponCode: bd.coupon?.code ?? null, userId, lines: totals.lines,
      }, res, sb);
      if (!held.response) reservedUntil = held.verdict?.reserved_until ?? null;
      return held.response || null;
    };

    if (idempotencyKey) {
      // Claim the unique key in Postgres BEFORE creating an external order.
      // Only the insert winner may call Razorpay; a 23505 loser replays the
      // winner's row, so one submit cannot fan out into two payable orders.
      try {
        rzOrderRow = await insertOrderWithFreshNumberOnClash(prepaidRow, sb);
      } catch (err) {
        if (err?.details?.code === '23505') {
          const winner = await findOrderByIdempotencyKey(idempotencyKey, sb);
          if (winner) return await returnExistingOrder(winner, idempotencyKey, sb, rz, res, body);
        }
        throw err;
      }

      // Held before any Razorpay order exists: an order refused its stock or
      // its coupon use never becomes payable.
      const refused = await holdOnline(rzOrderRow);
      if (refused) return refused;
      // Its SORA Points too (0064), after the stock and coupon.
      const pointsRefused = await holdPointsForOrder(rzOrderRow, res, sb);
      if (pointsRefused) return pointsRefused;

      rzOrder = await createRazorpayOrderFromPersisted(rzOrderRow, rz);
      rzOrderRow = await linkRazorpayOrder(rzOrderRow, rzOrder.id, idempotencyKey, sb);
    } else {
      // Legacy clients without a key retain the existing single-request flow.
      rzOrder = await createRazorpayOrder({
        amountPaise: totals.amountPaise,
        currency: 'INR',
        receipt: orderNumber,
        notes: { order_number: orderNumber },
        keyId: rz.keyId,
        keySecret: rz.keySecret,
      });
      rzOrderRow = await insertOrder({ ...prepaidRow, razorpay_order_id: rzOrder.id }, sb);
      const refused = await holdOnline(rzOrderRow);
      if (refused) return refused;
    }

    // Attribution snapshot (pending; flips to eligible when payment verifies).
    await attributeOrder(rzOrderRow, totals, body, userId, sb);

    return res.status(200).json({
      paymentMethod: 'razorpay',
      razorpayOrderId: rzOrderRow.razorpay_order_id,
      // PUBLIC key id — safe in the browser. The secret is never sent.
      keyId: rz.keyId,
      amountPaise: totals.amountPaise,
      // What is paid online: the total less any SORA Points.
      amount: totals.amountDue ?? totals.total,
      subtotal: totals.subtotal,
      shipping: totals.shipping,
      breakdown: bd,
      currency: 'INR',
      // The stored number: a clash retry above may have replaced orderNumber.
      orderNumber: rzOrderRow.order_number,
      // How long the Razorpay window may stay open, so a payment cannot
      // begin after this order's hold has run out (orderHolds.js).
      checkoutTimeout: paymentWindowSeconds(reservedUntil),
    });
  } catch (err) {
    // Log detail server-side; return a generic message to the browser so no
    // internal/stack/secret information is exposed.
    console.error('[create-order] failed:', err?.message);
    return fail(res, 500, 'We could not start your payment. Please try again.');
  }
}

function str(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}
