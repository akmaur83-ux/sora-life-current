import { shopItemPath } from '../lib/shopScope.jsx';
import { Link } from 'react-router-dom';
import FunNote from '../components/FunNote.jsx';
import PointsPrice from '../components/PointsPrice.jsx';
import FlowStickers from '../components/FlowStickers.jsx';
import Icon from '../components/Icon.jsx';
import PlatinumSlot from '../components/Platinum.jsx';
import ProductImage from '../components/ProductImage.jsx';
import ProductRail from '../components/ProductRail.jsx';
import { useStore } from '../lib/store.jsx';
import PriceSummary from '../components/PriceSummary.jsx';
import CartCoupons from '../components/CartCoupons.jsx';
import CouponCelebration from '../components/CouponCelebration.jsx';
import { useCartQuote } from '../lib/cartQuote.js';
import { shouldCelebrate } from '../lib/couponState.js';
import { useEffect, useState } from 'react';
import PromoRail from '../components/promo/PromoRail.jsx';
import { money } from '../lib/format.js';
import { getBestsellers } from '../data/products.js';
import { promotionsSource } from '../lib/promotions.js';
import { CartSavings, BeforeCheckout } from '../components/CartExtras.jsx';
import { leave } from '../lib/motion.js';
import EmptyArt from '../components/EmptyArt.jsx';
import OrderRuleNote from '../components/OrderRuleNote.jsx';
import { deliveryFeeFor, shortOfMinimum, FREE_FROM_TEXT } from '../lib/deliveryRule.js';

// ============================================================
// THE COUPON FIELD, AND WHY IT IS BACK
//
// There used to be one backed by a hard-coded map:
//   const COUPONS = { SORA10: 0.1, WELCOME: 0.15 }
// Neither code existed in the coupons table, the API, or any migration. The
// cart subtracted the percentage locally, so a ₹51,429 basket displayed
// ₹43,715 with WELCOME and then charged ₹51,429 at checkout — the discount
// was never real and was never sent anywhere. It was removed, and this note
// recorded exactly what would have to exist before it could return:
//
//   "What is missing is a way to VALIDATE a code before the customer
//    commits ... There is no quote step to show a validated total in."
//
// POST /api/coupons/quote is that step. It prices the cart server-side with
// api/_lib/pricing.js — the same function create-order uses — and returns a
// breakdown. The field below sends a code and renders the answer; it does not
// contain a single arithmetic operation, and migration 0006's "no public
// read" rule is untouched, because the browser still cannot read the coupons
// table. It asks the server about one basket and gets one answer.
// ============================================================

// A line bought in a SORA store opens in that store.
const lineHref = (l) => (l.store ? shopItemPath(l.store, l.catalogue === 'fashion' ? 'f' : l.catalogue === 'homeliving' ? 'h' : 'w', l.product.slug || String(l.product.href || '').split('/').pop()) : l.product.href || `/product/${l.product.slug}`);

export default function Cart() {
  const {
    cartDetailed, savedDetailed, dispatch, subtotal, mrpTotal, cartCount,
    blockedCartLines, couponCode, celebratePending, savings,
  } = useStore();

  // Cart has no delivery-method selector; its estimate is the server's own
  // rule (deliveryRule.js) for the default Standard option.
  const shipping = deliveryFeeFor(subtotal);
  const tooSmall = shortOfMinimum(subtotal) > 0;

  // Re-quoted on every cart mutation and every code change, with the previous
  // request aborted — see the note in lib/cartQuote.js. A discount must never
  // survive a change to the basket it was calculated against.
  const quote = useCartQuote(cartDetailed, couponCode, 'std');

  // ---- Celebration ---------------------------------------------------
  //
  // Fires on exactly one event: the server confirming a coupon the customer
  // JUST applied. Three things therefore cannot trigger it —
  //   * a refused code, because the quote never reaches status 'ok'
  //   * a code restored from storage on reload, because restoring is not an
  //     apply and sets no celebratePending
  //   * the same code applied a second time this session, because
  //     APPLY_COUPON checks celebratedCodes before setting the intent
  // The snapshot holds the quote at the moment of confirmation, so the modal
  // keeps showing the figures it opened with even if the cart changes under
  // it during the three seconds it is up.
  const [celebration, setCelebration] = useState(null);
  useEffect(() => {
    if (!shouldCelebrate({ celebratePending }, quote)) return;
    setCelebration({ coupon: quote.coupon, breakdown: quote.breakdown });
    dispatch({ type: 'COUPON_CELEBRATED', code: quote.coupon.code });
  }, [celebratePending, quote, dispatch]);

  if (!cartDetailed.length) {
    return (
      <div className="v2-cart-root">
        <div className="v2-wrap v2-cart-empty">
        <div className="state">
          {/* 19 · an empty bag swinging in the snow (EmptyArt.jsx, 2026-11-21). */}
          <EmptyArt kind="bag" />
          {/* The page still needs its one heading when the cart is empty. It
              was an <h3>, so /cart had no h1 at all in this state. Same words,
              same size — the class keeps the visual weight the state design
              was built around. */}
          <h1 className="state__h">Your cart is empty</h1>
          <p>Looks like you haven't added anything yet. Let's fix that.</p>
          <FunNote set="cart" pose="sad" className="fun--inline" />
          <PlatinumSlot part="cart" />
          <Link to="/shop" className="btn">Start shopping <Icon name="arrowRight" size={18} /></Link>
        </div>
        {savedDetailed.length > 0 && <SavedList saved={savedDetailed} dispatch={dispatch} />}
        </div>
      </div>
    );
  }

  return (
    <div className="v2-cart-root">
      <div className="pagehead v2-cart-head fx-head"><FlowStickers set="cart" /><div className="v2-wrap">
        <nav className="crumbs v2-crumbs"><Link to="/">Home</Link><Icon name="chevronRight" size={14} /><span>Cart</span></nav>
        <h1 className="serif">Your cart</h1>
        {/* Both numbers, named. This line used to say "3 items" while the
            header badge said 8 — it was counting distinct products and the
            badge was counting units. Neither was wrong; calling them both
            "items" was. The badge semantics are unchanged. */}
        <p className="muted">
          {cartDetailed.length} {cartDetailed.length === 1 ? 'product' : 'products'}
          {cartCount !== cartDetailed.length && <> · {cartCount} {cartCount === 1 ? 'item' : 'items'}</>}
          {' '}in your cart.
        </p>
      </div></div>

      <div className="v2-wrap section-sm v2-cart-body">
        <div className="cartlayout">
          <div className="cartlayout__main">
            {/* What this order saves, first thing on a phone (round 35, 2026-11-21). */}
            <CartSavings breakdown={quote.breakdown} fallback={savings} />
            <FunNote set="cart" className="fun--inline" />
            <div className="cartlist">
              {cartDetailed.map((l) => {
                // Four "Remove" buttons in a row tell a screen-reader user
                // nothing. Naming the product — and the pack size when two
                // lines are the same product — makes each control unique.
                const who = l.variantLabel ? `${l.product.name}, ${l.variantLabel}` : l.product.name;
                return (
                <div key={l.key} className={`cartrow ${l.purchasable ? '' : 'cartrow--blocked'}`}>
                  <Link to={lineHref(l)} className="cartrow__media v2-cartrow__media"><ProductImage product={l.product} frame="v2" variant="card" /></Link>
                  <div className="cartrow__info">
                    <div className="cartrow__top">
                      <div>
                        <Link to={lineHref(l)} className="cartrow__name serif">{l.product.name}</Link>
                        {/* Pack size is the variant; quantity is how many of
                            that pack. They are shown separately so "750 ml x 2"
                            can never be misread as "2 units of the base size". */}
                        {l.storeTitle && <span className="cartrow__store">From {l.storeTitle}</span>}
                        {(l.variantLabel || l.product.form) && (
                          <span className="cartrow__variant">{l.variantLabel || l.product.form}</span>
                        )}
                        {/* The amount stays in price-green and the word "each"
                            stays muted, so the per-pack price reads as money
                            rather than as supporting caption text. A retired
                            pack size has no price we can honestly state, so it
                            says so instead of showing the base pack's price. */}
                        <span className="cartrow__unit">
                          {l.unitPrice == null ? (
                            <span className="muted">Price unavailable</span>
                          ) : (
                            <>
                              <span className="cartrow__unitprice">{money(l.unitPrice)}</span>
                              <span className="muted"> each</span>
                              {l.unitMrp > l.unitPrice && <s>{money(l.unitMrp)}</s>}
                            </>
                          )}
                        </span>
                      </div>
                      {l.unitPrice != null && (
                        <div className="cartrow__price">{money(l.lineTotal)}
                          {l.unitMrp > l.unitPrice && <s>{money(l.unitMrp * l.qty)}</s>}
                        </div>
                      )}
                    </div>
                    {/* Named on the row itself, so the customer knows WHICH
                        item to fix without matching it against a summary
                        message further down the page. */}
                    {l.unavailableReason && (
                      <p className="cartrow__unavailable">
                        <Icon name="circleAlert" size={14} /> {l.unavailableReason}
                      </p>
                    )}
                    <div className="cartrow__actions">
                      <div className="qty qty--sm">
                        {/* The clamp already prevented 0; the button just sat
                            there doing nothing when pressed. Same fix the PDP
                            got, so the two controls now behave alike. */}
                        <button
                          onClick={() => dispatch({ type: 'SET_QTY', key: l.key, qty: l.qty - 1 })}
                          aria-label={`Decrease quantity for ${who}`}
                          disabled={l.qty <= 1}
                        ><Icon name="minus" size={15} /></button>
                        <span aria-live="polite">{l.qty}</span>
                        <button
                          onClick={() => dispatch({ type: 'SET_QTY', key: l.key, qty: l.qty + 1 })}
                          aria-label={`Increase quantity for ${who}`}
                        ><Icon name="plus" size={15} /></button>
                      </div>
                      <button className="linkbtn" aria-label={`Save ${who} for later`} onClick={() => dispatch({ type: 'SAVE_LATER', key: l.key })}><Icon name="heart" size={15} /> Save for later</button>
                      <button className="linkbtn linkbtn--danger" aria-label={`Remove ${who} from cart`} onClick={(e) => leave(e.currentTarget.closest('.cartrow'), () => dispatch({ type: 'REMOVE', key: l.key }))}><Icon name="trash" size={15} /> Remove</button>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>

            {/* Small add-ons, one tap each (round 35, 2026-11-21). */}
            <BeforeCheckout />
            {savedDetailed.length > 0 && <SavedList saved={savedDetailed} dispatch={dispatch} inline />}
          </div>

          {/* Summary */}
          <aside className="cartlayout__aside">
            <div className="summary v2-summary">
              <h3>Order summary</h3>

              {/* Informational only — separate from the estimate below and from
                  checkout pricing. Nothing here auto-applies. */}
              {promotionsSource === 'supabase' && <PromoRail place="cart" variant="compact" />}

              <CartCoupons
                items={cartDetailed}
                code={couponCode}
                quote={quote}
                onApply={(code) => dispatch({ type: 'APPLY_COUPON', code })}
                onRemove={() => dispatch({ type: 'CLEAR_COUPON' })}
              />

              {/* The server's breakdown once /api/coupons/quote has answered,
                  with the local estimate as the fallback until it does (and if
                  it cannot be reached, so a network failure leaves a working
                  cart rather than a blank one). The cart now shows the same
                  taxes and fees checkout does, instead of a rougher figure
                  that checkout then corrected. */}
              <div className={quote.stale ? 'is-requoting' : undefined}>
                <PriceSummary
                  breakdown={quote.breakdown}
                  fallback={{ itemTotal: subtotal, mrpTotal, shipping }}
                />
              </div>
              <OrderRuleNote items={subtotal} />
              {blockedCartLines.length > 0 ? (
                  /* A retired pack size, a deactivated or sold-out product, or
                     a line stored before purchase gating existed. Each row
                     already states its own reason; this repeats the count and
                     holds the checkout shut. */
                  <>
                    <p className="summary__blocked" role="alert">
                      {blockedCartLines.length === 1
                        ? `“${blockedCartLines[0].product.name}” cannot be ordered right now.`
                        : `${blockedCartLines.length} items in your cart cannot be ordered right now.`}
                      {' '}See the note on {blockedCartLines.length === 1 ? 'that item' : 'those items'} above to continue.
                    </p>
                    <button type="button" className="btn btn-lg btn-block" disabled aria-disabled="true">
                      Checkout
                    </button>
                  </>
                ) : (
                  <>
                    <PointsPrice total={quote.breakdown && !quote.stale ? quote.breakdown.grandTotal : subtotal + shipping} variant="cart" />
                    {tooSmall
                      ? <button type="button" className="btn btn-lg btn-block" disabled aria-disabled="true">Checkout</button>
                      : <Link to="/checkout" className="btn btn-lg btn-block">Checkout <Icon name="arrowRight" size={18} /></Link>}
                  </>
                )}
              <Link to="/shop" className="summary__continue">or continue shopping</Link>
              <div className="summary__badges">
                <span><Icon name="lock" size={14} /> Secure checkout</span>
                <span><Icon name="truck" size={14} /> {FREE_FROM_TEXT}</span>
                <span><Icon name="truck" size={14} /> Delivery options at checkout</span>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <ProductRail eyebrow="Add a little extra" title="Recommended for you" products={getBestsellers()} link="/shop" />

      {/* On a phone the way to checkout stays in reach (owner, 2026-12-19: "kafi scroll krna padta hai"). */}
      {!blockedCartLines.length && (
        <div className="cart-go" role="region" aria-label="Checkout">
          <span className="cart-go__sum">
            <small>Total</small>
            <b>{money(quote.breakdown && !quote.stale ? quote.breakdown.grandTotal : subtotal + shipping)}</b>
          </span>
          {tooSmall
            ? <Link to="/shop" className="cart-go__btn">Add {money(shortOfMinimum(subtotal))} more</Link>
            : <Link to="/checkout" className="cart-go__btn">Checkout <Icon name="arrowRight" size={16} /></Link>}
        </div>
      )}

      {celebration && (
        <CouponCelebration
          coupon={celebration.coupon}
          breakdown={celebration.breakdown}
          onClose={() => setCelebration(null)}
        />
      )}
    </div>
  );
}

function SavedList({ saved, dispatch, inline }) {
  return (
    <div className={`savedlist ${inline ? 'savedlist--inline' : ''}`}>
      <h3 className="serif" style={{ fontSize: 'var(--text-xl)', margin: 'var(--sp-8) 0 var(--sp-4)' }}>Saved for later ({saved.length})</h3>
      <div className="savedlist__grid">
        {saved.map((l) => {
          const who = l.variantLabel ? `${l.product.name}, ${l.variantLabel}` : l.product.name;
          return (
          <div key={l.key} className="savedcard">
            <Link to={l.product.href || `/product/${l.product.slug}`} className="savedcard__media"><ProductImage product={l.product} frame="v2" variant="card" /></Link>
            <div className="savedcard__body">
              <Link to={l.product.href || `/product/${l.product.slug}`} className="savedcard__name">{l.product.name}</Link>
              {/* The pack size, and the price OF that pack. This read
                  l.product.price, so saving a 750 ml line for later showed the
                  250 ml price (₹4,038 became ₹1,347) and dropped the label
                  entirely — the same line then returned to the cart at ₹4,038.
                  The stored line was always right; only this card lied. */}
              {l.variantLabel && <span className="savedcard__variant">{l.variantLabel}</span>}
              <span className="price">
                {l.unitPrice == null
                  ? <span className="muted">Price unavailable</span>
                  : <span className="now" style={{ fontSize: 'var(--text-md)' }}>{money(l.unitPrice)}</span>}
              </span>
              <div className="savedcard__actions">
                <button className="btn btn-sm btn-light" aria-label={`Move ${who} to cart`} onClick={() => dispatch({ type: 'MOVE_TO_CART', key: l.key })}>Move to cart</button>
                <button className="linkbtn linkbtn--danger" onClick={() => dispatch({ type: 'REMOVE_SAVED', key: l.key })} aria-label={`Remove ${who} from saved items`}><Icon name="trash" size={15} /></button>
              </div>
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
}
