// ============================================================
// Client-side payment helpers.
//
// This file never sees a secret. It sends cart identifiers + quantities to
// the server, which recalculates the amount and creates the Razorpay
// order; and it forwards Razorpay's callback to the server for signature
// verification. The browser is never the authority on price or on whether
// a payment succeeded.
// ============================================================

import { storePayload } from './creatorStore.js';
import { supabase } from './supabase.js';
import { getVisitorId } from './creatorAttribution.js';

const RAZORPAY_SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';
let scriptPromise = null;

/**
 * If a customer is signed in, return their Supabase access token as an
 * Authorization header so the server can link the new order to their
 * account. Guests (no session) send nothing and check out exactly as
 * before. This header carries only the user's own short-lived JWT — never
 * a secret, and never a client-chosen user id.
 */
async function customerAuthHeader() {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

/** Load Razorpay Checkout once; resolves true when window.Razorpay exists. */
export function loadRazorpayScript() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const el = document.createElement('script');
    el.src = RAZORPAY_SCRIPT;
    el.async = true;
    el.onload = () => resolve(Boolean(window.Razorpay));
    el.onerror = () => { scriptPromise = null; resolve(false); };
    document.body.appendChild(el);
  });
  return scriptPromise;
}

async function postJson(url, payload, extraHeaders = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
    body: JSON.stringify(payload),
  });

  let data = null;
  try { data = await res.json(); } catch { /* non-JSON error page */ }

  if (!res.ok) {
    const err = new Error(data?.error || 'Something went wrong. Please try again.');
    err.status = res.status;
    // The whole body, so a caller can act on a structured refusal rather than
    // pattern-matching the message. create-order's 409 for a coupon that
    // stopped applying between quote and submit is the case that needs this.
    err.data = data || null;
    throw err;
  }
  return data;
}

/**
 * A fresh key per checkout attempt. Retries of the SAME attempt reuse it, so
 * the server collapses them into one order; a later, genuinely separate order
 * gets a new key and is created normally.
 */
export function newIdempotencyKey() {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch { /* fall through to the non-crypto path */ }
  return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * The key for THIS submission: the one already held while nothing the order
 * is made of has changed, a fresh one the moment anything has.
 *
 * A key identifies one submission, not one visit to the checkout. Holding a
 * single key for the whole visit meant that after a closed payment window the
 * next Pay replayed the FIRST order — an address corrected in the meantime
 * was dropped, and choosing Cash on delivery reopened Razorpay. `submission`
 * is the order request itself (items, delivery, customer, payment method,
 * coupon), so a retry of the same request still collapses into one order.
 *
 * `held` is { key, submission } or null; so is the result.
 */
export function keyForSubmission(held, submission) {
  return held && held.submission === submission ? held : { key: newIdempotencyKey(), submission };
}

/**
 * Finish with the held key: the next submission gets a new one, whatever it
 * contains, and names this one as the checkout it replaces — so the server
 * lets go of the stock and coupon use that order was holding.
 */
export function retireKey(held) {
  return held ? { key: held.key, submission: null } : null;
}

/**
 * Ask the server to price the cart and open a payable order.
 * Only ids + quantities are sent — never prices or totals.
 */
export async function createPaymentOrder({
  items, delivery, customer, paymentMethod, idempotencyKey, supersedesKey, couponCode, quotedTotals, usePoints, shareWithStore,
}) {
  const authHeaders = await customerAuthHeader();
  return postJson('/api/razorpay/create-order', {
    // Identifiers and quantities only. No price is sent: the server looks up
    // the variant's price and recomputes the total (api/_lib/pricing.js).
    items: items.map((l) => ({
      id: l.id,
      qty: l.qty,
      variantId: l.variantId || null,
      variant: l.variant || null,
      // A wellness line carries nothing, so its payload is byte-for-byte what it
      // always was; a grocery line is blocked before checkout and never arrives.
      ...(l.catalogue === 'fashion' || l.catalogue === 'homeliving' ? { catalogue: l.catalogue } : {}),
      ...storePayload(l),
    })),
    delivery,
    customer,
    paymentMethod,
    // A code, never a discount. The server resolves it, revalidates it against
    // this buyer and this basket, and computes the rupee figure itself — a
    // discount sent from here would be ignored, so none is sent.
    couponCode: couponCode || null,
    // The totals the cart last QUOTED, for comparison only. The server prices
    // the order regardless and charges its own figure; this exists so a drift
    // between what the customer was shown and what they are charged appears in
    // the logs instead of only in their bank statement.
    quotedTotals: quotedTotals || null,
    // The key of the checkout this one replaces (a changed address, basket,
    // payment method or coupon). Its order lets go of what it was holding
    // now, instead of when its hold lapses. Absent on a first attempt, so
    // that body is byte-for-byte what it always was.
    ...(supersedesKey ? { supersedesKey } : {}),
    // SORA Points (0064): a wish, never a figure. The server decides how many points this order may use.
    ...(usePoints ? { usePoints: true } : {}),
    // SORA Stores (0074): the shopper's own tick, so the store they bought in may see their phone and email.
    ...(shareWithStore === true ? { shareWithStore: true } : {}),
    // Opaque, self-assigned browser id used ONLY to resolve creator attribution
    // server-side. Carries no internal creator/campaign/link id and no PII.
    visitorId: getVisitorId(),
  }, {
    ...authHeaders,
    // Sent as a header (the conventional place) so a retry of this exact
    // submit resolves to the order already created rather than a second one.
    ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
  });
}

/** Hand Razorpay's callback to the server, which alone decides if it's genuine. */
export function verifyPayment(response) {
  return postJson('/api/razorpay/verify', {
    razorpay_order_id: response.razorpay_order_id,
    razorpay_payment_id: response.razorpay_payment_id,
    razorpay_signature: response.razorpay_signature,
  });
}
