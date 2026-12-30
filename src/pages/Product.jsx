import { useState, useEffect, Fragment } from 'react';
import { isAmount, mustChoose, optionWord } from '../lib/options.js';
import FunNote from '../components/FunNote.jsx';
import PointsPrice from '../components/PointsPrice.jsx';
import Discoverer from '../components/Discoverer.jsx';
import { useParams, Link, useNavigate, useLocation, Navigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import ProductImage from '../components/ProductImage.jsx';
import ProductGallery from '../components/ProductGallery.jsx';
import PriceTag from '../components/PriceTag.jsx';
import NotFound from './NotFound.jsx';
import { useStore } from '../lib/store.jsx';
import { products as catalogue, productBySlug, isCatalogHydrated, productRouteState, getRelated, isPurchasable, UNAVAILABLE_LABEL } from '../data/products.js';
import { categoryBySlug, tones } from '../data/categories.js';
import { canonicalProductSlug } from '../data/legacyProductSlugs.js';
import { money } from '../lib/format.js';

import ProductRatingTeaser from '../components/pdp/ProductRatingTeaser.jsx';
import ProductOfferTeaser from '../components/pdp/ProductOfferTeaser.jsx';
import ProductDeliveryInfo from '../components/pdp/ProductDeliveryInfo.jsx';
import PdpDeliveryDate from '../components/pdp/PdpDeliveryDate.jsx';
import { usePageMeta, priceTitle } from '../lib/pageMeta.js';
import ProductBenefits from '../components/pdp/ProductBenefits.jsx';
import ProductIngredients from '../components/pdp/ProductIngredients.jsx';
import ProductHowToUse from '../components/pdp/ProductHowToUse.jsx';
import ProductInfoAccordion from '../components/pdp/ProductInfoAccordion.jsx';
import ProductTrustList from '../components/pdp/ProductTrustList.jsx';
import ProductCatalogueGallery from '../components/pdp/ProductCatalogueGallery.jsx';
import ProductReviewsTeaser from '../components/pdp/ProductReviewsTeaser.jsx';
import ProductRecommendations from '../components/pdp/ProductRecommendations.jsx';
import PdpCouponSlot from '../components/pdp/PdpCouponSlot.jsx';
import PdpStorySlot from '../components/pdp/PdpStorySlot.jsx';
import ProductClaims from '../components/pdp/ProductClaims.jsx';
import ProductSpecifications from '../components/pdp/ProductSpecifications.jsx';
import PromoRail from '../components/promo/PromoRail.jsx';
import { PdpAssuranceStrip, PdpAssurances, PdpSaving, PdpPrice, priceParts, PdpFactTable, PdpAbout, PdpCompare, PdpService, PdpBrandRail, PdpRecent, PdpCheaper, PdpShare, PdpReviews, useRecentlyViewed, useHoverZoom, aboutBullets, titleParts } from '../components/pdp/PdpOwnerKit.jsx';
import { CompareButton } from '../components/Compare.jsx';
import MakerCard from '../components/MakerCard.jsx';
import { specificationsFor } from '../data/pdpContent.js';
import { overviewFor, suitableForList, faqFor, perUnitPrice } from '../data/pdpContent.js';
import { promotionsSource } from '../lib/promotions.js';
import { useShopScope, useShopView } from '../lib/shopScope.jsx';
import { deliveryLine } from '../lib/deliveryRule.js';

// Shown while the Supabase catalogue is still hydrating, so a direct load of a
// live-only product never flashes the 404 page. Display-only; no data/logic.
function ProductLoading() {
  const bar = (w) => ({ height: 12, width: w, borderRadius: 2, background: 'var(--slv2-line, #E5DCCB)', margin: '12px 0' });
  return (
    <div className="v2-wrap v2-pdp-loading" role="status" aria-live="polite" aria-busy="true">
      <div style={{ display: 'grid', gap: 'var(--sp-6, 28px)' }}>
        <div style={{ aspectRatio: '1', maxWidth: 620, borderRadius: 2, background: 'var(--slv2-cream, #F4EEE1)' }} />
        <div>
          <div style={bar('55%')} />
          <div style={bar('35%')} />
          <div style={bar('80%')} />
          <div style={bar('30%')} />
        </div>
      </div>
      <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Loading product…</span>
    </div>
  );
}

export default function Product() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { addToCart, toggleWish, isWished, toast } = useStore();
  // Open inside a SORA store (0074): the same product at the store's price; null everywhere else.
  const shop = useShopScope();
  const product = useShopView('w', productBySlug[slug]);
  const [qty, setQty] = useState(1);
const [leadExpanded, setLeadExpanded] = useState(false);
useEffect(() => {
  setLeadExpanded(false);
}, [slug]);
  // The selected VARIANT OBJECT (not just its label): price, MRP, SKU, stock
  // and image all follow from it, and the cart needs its id so the server can
  // price the exact pack the customer chose.
  // A size is only selectable when it has its own price. Unpriced catalogue
  // labels are ignored so the selector can never promise a choice that does
  // not change the price (the "750 ml still shows Rs.640" bug).
  const pricedVariants = (product?.variants || []).filter((v) => v && v.price != null && v.price > 0);
  const [variant, setVariant] = useState(null);
  const [justAdded, setJustAdded] = useState(false);

  // Variants arrive from Supabase AFTER the first render, so the initial
  // useState value is always empty and cannot be relied on to pick a default.
  // This keeps the selection valid for whatever the product currently offers:
  // it selects the first size once they load, re-selects when the customer
  // navigates to another product, and drops a selection that no longer exists.
  // Without it no chip reads as selected and the page falls back to the base
  // price — which silently looks correct only when the smallest pack happens
  // to cost the same as the base product.
  const samePrice = mustChoose(product) && pricedVariants.every((v) => v.price === pricedVariants[0].price);
  const variantKeys = pricedVariants.map((v) => v.id ?? v.label).join('|');
  useEffect(() => {
    setVariant((current) => {
      if (!pricedVariants.length) return null;
      const stillThere = current && pricedVariants.some((v) => (v.id ?? v.label) === (current.id ?? current.label));
      return stillThere ? current : pricedVariants[0];
    });
    // variantKeys collapses the list to a stable string so this runs when the
    // set of sizes actually changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id, variantKeys]);

  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(false), 1600);
    return () => clearTimeout(t);
  }, [justAdded]);

  // The catalogue hydrates from Supabase AFTER first paint, so a slug that only
  // exists in the live catalogue is briefly "not found" on a direct load/refresh.
  // Show a loading state until the catalogue is hydrated; a safety timeout (a
  // little beyond main.jsx's 4s fetch window) makes sure a failed/slow load can
  // never hang a genuinely-missing slug forever — it falls through to NotFound.
  // Recently viewed and hover zoom (owner, 2026-11-08). Before any early return: hooks.
  const recent = useRecentlyViewed(product && !shop ? { key: `w-${product.id}`, href: `/product/${product.slug}`, name: product.name, image: product.image || null, price: product.price } : null);
  useHoverZoom('.v2-pdp-root .pdp__main', product?.id);
  usePageMeta(product ? {
    title: priceTitle(product.name, product.price),
    description: product.description || `${product.name}${product.brand ? ` by ${product.brand}` : ''}. Delivery in 6–7 business days, cash on delivery available.`,
    image: product.image, path: `/product/${product.slug}`,
    product: { name: product.name, description: product.description, image: product.image, brand: product.brand, price: product.price, inStock: Number(product.stock) > 0 },
  } : {}, [product?.price, product?.stock]);
  const [catalogTimedOut, setCatalogTimedOut] = useState(false);
  useEffect(() => {
    if (isCatalogHydrated()) return;
    const t = setTimeout(() => setCatalogTimedOut(true), 5000);
    return () => clearTimeout(t);
  }, [slug]);

  const view = productRouteState(!!product, isCatalogHydrated() || catalogTimedOut);
  if (view === 'loading') return <ProductLoading />;

  // Six products shipped with malformed slugs (see legacyProductSlugs.js).
  // This runs only once the normal lookup has already failed AND the catalogue
  // has settled, so while production still stores the old slug it resolves
  // directly and nothing redirects. The query string is carried across because
  // product URLs can arrive with creator attribution (?ref=/&trk=) attached.
  const canonical = canonicalProductSlug(slug, productBySlug);
  if (canonical) return <Navigate to={`/product/${canonical}${location.search}${location.hash}`} replace />;

  if (view === 'notfound') return <NotFound />;

  const cat = categoryBySlug[product.category];
  // The media frame's ground, from the product's own category tone — the
  // same idea as the spotlight giving each slide its own colour, sourced
  // from data the catalogue already carries rather than from pixels. The
  // storefront must never analyse image pixels at runtime.
  const tone = tones[cat?.tone] || null;
  const related = shop ? [] : getRelated(product);
  const wished = isWished(product.id);
  const out = product.stock === 0;
  // No usable price for this product (or the chosen pack size) means it
  // cannot be bought. Checkout would refuse the line, so the PDP says so
  // here rather than letting the customer find out at the payment step.
  const buyable = isPurchasable(product, variant);
  const blocked = out || !buyable;
  const lowStock = product.stock > 0 && product.stock <= 5;
  // Net quantity of the pack actually SELECTED, so it cannot keep saying
  // "250 ml" after the customer switches to the 500 ml pack. The stored
  // net_content is the printed quantity for the base pack, so a chosen variant
  // outranks it.
  const netContent = (mustChoose(product) && !isAmount(variant?.label) ? null : variant?.label) || product.netContent || product.form || null;

  const [head, hl, tail] = titleParts(product.name);
  const fbt = [product, ...related.slice(0, 2)];
  const fbtTotal = fbt.reduce((s, p) => s + p.price, 0);

  const buyNow = () => { addToCart(product, qty, variant, shop); navigate('/checkout'); };
  const addNow = () => { addToCart(product, qty, variant, shop); setJustAdded(true); };

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: product.name, url });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        toast('Link copied');
      }
    } catch { /* user dismissed the share sheet — nothing to do */ }
  };

  // ---- Product-information accordion. Only rows backed by real, product-
  // specific data. Overview keeps a neutral name/size/category fallback (the
  // one always-present anchor); every other row is omitted unless the
  // catalogue actually carries that field. Store-wide promises live only in
  // the SORA LIFE Promise section.
  const overview = overviewFor(product);
  const suitable = suitableForList(product);
  const faq = faqFor(product);
  const accordionSections = [
    {
      title: 'Product overview', icon: 'leaf',
      content: <p className="pdp-acc__p">{overview.text}</p>,
    },
    // Ingredients, benefits and usage used to have rows here. They are gone
    // for two reasons.
    //
    // They are now duplicates: each has its own section further up the page,
    // with room for the real content, and repeating them inside an accordion
    // underneath said the same thing twice.
    //
    // And they were about to crash. Both rows mapped their field as an array
    // of STRINGS — `{ig}` straight into JSX. Migration 0025 stores them as
    // objects ({ name, description, image_url } and { title, description }),
    // and rendering an object as a React child throws, so the first ingested
    // product to load this page would have taken the whole PDP down.
    ...(suitable.length ? [{
      title: 'Suitable for', icon: 'users',
      content: (
        <div className="pdp-acc__tags">
          {suitable.map((s) => <span key={s} className="v2-chip">{s}</span>)}
        </div>
      ),
    }] : []),
    {
      title: 'Product details', icon: 'package',
      content: (
        <ul className="ticklist">
          <li><Icon name="check" size={16} /> Category: {cat.name}</li>
          {product.form && <li><Icon name="check" size={16} /> Pack size: {product.form}</li>}
        </ul>
      ),
    },
    ...(faq.length ? [{
      title: 'FAQ', icon: 'chat',
      content: (
        <dl className="pdp-faq">
          {faq.map((f) => (
            <Fragment key={f.q}>
              <dt>{f.q}</dt>
              <dd>{f.a}</dd>
            </Fragment>
          ))}
        </dl>
      ),
    }] : []),
  ];

  return (
    <div className="v2-pdp-root" style={tone ? { '--pdp-ground': tone.tint } : undefined}>
      {/* The owner's product page (2026-11-08): the assurance strip over it. */}
      <div className="v2-wrap pdp-strip"><PdpAssuranceStrip /></div>
      <div className="v2-wrap pdp-top">
        <nav className="v2-crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link><Icon name="chevronRight" size={14} />
          <Link to={`/category/${cat.slug}`}>{cat.name}</Link><Icon name="chevronRight" size={14} />
          <span>{product.name}</span>
        </nav>
        <button type="button" className="pdp-back" onClick={() => navigate(-1)}>
          <Icon name="chevronLeft" size={16} /> Back
        </button>
      </div>

      <section className="pdp v2-wrap">
        {/* Gallery — real multi-image gallery from product_media (0016), with a
            single-primary fallback for products that have no media rows yet.
            Architecture unchanged; only the overlay controls are new. */}
        <ProductGallery product={product} focus={variant?.image || null}>
          <div className="pdp__galactions">
            <button
              type="button"
              className={`v2-iconbtn pdp__galbtn ${wished ? 'is-active' : ''}`}
              onClick={() => toggleWish(product)}
              aria-pressed={wished}
              aria-label={wished ? 'Remove from wishlist' : 'Save to wishlist'}
            >
              <Icon name="heart" size={20} fill={wished ? 'currentColor' : 'none'} />
            </button>
            <button type="button" className="v2-iconbtn pdp__galbtn" onClick={share} aria-label="Share this product">
              <Icon name="externalLink" size={19} />
            </button>
          </div>
        </ProductGallery>

        {/* Buying block. Brand -> name -> net content -> rating -> price.
            Sora Life is a marketplace, so whose product this is comes before
            what it is; everything below that is what a customer checks in the
            order they check it. */}
        <div className="pdp__info">
          {product.brand && (
            <Link
              to={`/shop?q=${encodeURIComponent(product.brand)}`}
              className="pdp__brand"
              aria-label={`See more from ${product.brand}`}
            >
              {product.brand}
              <Icon name="chevronRight" size={13} />
            </Link>
          )}

          <h1 className="pdp__title">
            {head}{hl && <> <span className="pdp__hl">{hl}</span></>}{tail && <> {tail}</>}
            {netContent && <span className="pdp__net"> ({netContent})</span>}
          </h1>

          <ProductRatingTeaser product={product} />
          {/* Creator Game (2026-11-22): the creator who first sold it, once known. */}
          <Discoverer productId={product.id} />

          {/* ONE price line: struck MRP, the price the customer pays, the
              saving, and the tax note. PriceTag already emits them as a row;
              the row just has to stay a row. */}
          <div className="pdp__price">
            <PdpPrice product={product} variant={variant} />
            <PdpSaving product={product} variant={variant} />
            <span className="pdp__tax">Incl. of all taxes</span>
          </div>
          {/* What it costs with SORA Points (2026-12-19). */}
          {product.priceVerified !== false && <PointsPrice total={priceParts(product, variant).price} />}
          <FunNote set="product" className="fun--inline fun--pdp" />

          {/* Offers on this product, directly under the price. Tickets carry
              the terms and the code — never a discounted price, because what a
              coupon is worth depends on the whole basket. Renders nothing when
              no coupon applies, leaving no gap. The variant is passed so the
              offer is judged against the pack the customer actually selected;
              only a priced variant has a server-side row to judge against. */}
          <PdpCouponSlot
            product={product}
            variantId={variant?.price != null ? (variant.id ?? null) : null}
          />

          <PdpAssurances />

          <ProductClaims product={product} />

          <ProductOfferTeaser product={product} />

          {/* A single pack size is not a choice: one card, already selected,
              asks the customer to decide something that has no alternative. */}
          {pricedVariants.length > 1 && (
            <div className="pdp__block">
              <span className="label">Choose {optionWord(product)}</span>
              <div className="variantlist" role="radiogroup" aria-label={`Choose ${optionWord(product)}`}>
                {pricedVariants.map((v) => {
                  const selected = (variant?.id ?? variant?.label) === (v.id ?? v.label);
                  const soldOut = v.stock === 0;
                  const off = v.mrp > v.price ? Math.round(((v.mrp - v.price) / v.mrp) * 100) : 0;
                  const unit = perUnitPrice(v.price, v.label);
                  return (
                    <button
                      key={v.id ?? v.label}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={soldOut}
                      className={`variantchip ${selected ? 'active' : ''} ${soldOut ? 'is-out' : ''}`}
                      onClick={() => setVariant(v)}
                    >
                      <span className="variantchip__tick" aria-hidden="true">
                        {selected && <Icon name="check" size={12} />}
                      </span>
                      <span className="variantchip__label">{v.label}</span>
                      {v.price != null && !samePrice && (
                        <span className="variantchip__price">
                          {money(v.price, product.currency)}
                          {v.mrp > v.price && <s>{money(v.mrp, product.currency)}</s>}
                        </span>
                      )}
                      {off > 0 && <span className="variantchip__off">{off}% off</span>}
                      {unit && <span className="variantchip__unit">{unit}</span>}
                      {soldOut && <span className="variantchip__out">Sold out</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Marketplace detail (owner, 2026-11-08): what the catalogue says, as a table and as bullets. */}
          <PdpFactTable rows={[
            ['Brand', product.brand],
            ['Net quantity', netContent],
            ['Category', cat?.name],
            ['Available sizes', pricedVariants.length > 1 ? pricedVariants.map((v) => v.label).join(', ') : null],
            ['Price per unit', perUnitPrice(variant?.price ?? product.price, netContent)],
            ...specificationsFor(product).rows.filter((r) => !/^pack size$/i.test(r.key)).slice(0, 5).map((r) => [r.key, r.value]),
            ['Delivery', deliveryLine(variant?.price ?? product.price)],
            ['Returns', 'Within 7 days of delivery'],
          ]} />
          <PdpAbout bullets={aboutBullets(product.description)} />
        </div>

        {/* The buy box (owner's reference, 2026-11-08): price, stock, quantity, Add to
            cart and Buy now, delivery, and the facts every order shares. A third column
            on a desktop; under the details on a tablet and a phone. */}
        <aside className="pdp__buybox" aria-label="Buy">
          <div className="pdp__bbprice"><PdpPrice product={{ ...product, discountPct: 0 }} variant={variant ? { ...variant, discountPct: 0 } : null} /></div>
          <PdpDeliveryDate price={variant?.price ?? product.price} out={out} productKey={`wellness:${product.id}`} productName={product.name} choice={variant?.label || variant?.name || ''} />
          <div className="pdp__stock">
            {out ? <span className="v2-badge v2-badge--out">Out of stock</span>
              : lowStock ? <span className="v2-badge"><Icon name="clock" size={13} /> Only {product.stock} left</span>
              : <span className="v2-badge v2-badge--soft"><Icon name="check" size={13} /> In stock</span>}
          </div>

          <div className="pdp__buy">
            <div className="qty">
              {/* The clamp already prevented 0; the button just stayed enabled and
                  did nothing when it was pressed. Native `disabled` says so. */}
              <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease quantity" disabled={out || qty <= 1}><Icon name="minus" size={16} /></button>
              <span aria-live="polite">{qty}</span>
              <button onClick={() => setQty((q) => q + 1)} aria-label="Increase quantity" disabled={out}><Icon name="plus" size={16} /></button>
            </div>
            <button className={`v2-btn v2-btn--block pdp__addbtn ${justAdded ? 'is-added' : ''}`} disabled={blocked} onClick={addNow}>
              {!buyable ? UNAVAILABLE_LABEL : justAdded ? <><Icon name="check" size={18} /> Added to cart</> : <><Icon name="bag" size={18} /> Add to cart</>}
            </button>
          </div>
          <button className="v2-btn v2-btn--ghost v2-btn--block pdp__buynow" disabled={blocked} onClick={buyNow}>Buy it now</button>

          <ProductDeliveryInfo product={product} />
          <button type="button" className={`pdp__bbwish${wished ? ' is-on' : ''}`} onClick={() => toggleWish(product)} aria-pressed={wished}>
            <Icon name="heart" size={16} fill={wished ? 'currentColor' : 'none'} /> {wished ? 'Saved to Wish List' : 'Add to Wish List'}
          </button>
          <p className="pdp__bbsecure"><Icon name="lock" size={14} /> Secure transaction</p>
          <PdpShare name={product.name} />
          <CompareButton item={{ key: `wellness-${product.id}`, store: 'wellness', name: product.name, href: `/product/${product.slug}`, image: product.image || null, price: product.price, mrp: product.mrp > product.price ? product.mrp : 0, brand: product.brand || '', category: product.category || '', sizes: product.netContent || product.form || '' }} />
          <dl className="pdp__bbfacts">
            {product.brand && <div><dt>Brand</dt><dd>{product.brand}</dd></div>}
            <div><dt>Delivery</dt><dd>{deliveryLine(variant?.price ?? product.price)}</dd></div>
            <div><dt>Payment</dt><dd>Secure transaction · COD</dd></div>
            <div><dt>Returns</dt><dd>Within 7 days of delivery</dd></div>
          </dl>
        </aside>
      </section>

      {/* Marketplace detail under the fold (owner, 2026-11-08): compare, then service. */}
      <div className="v2-wrap pdpk-more">
        <PdpCompare items={[product, ...related.slice(0, 3)].map((p, i) => ({
          key: p.id, href: `/product/${p.slug}`, name: p.name, image: p.image || null,
          price: p.price, mrp: p.mrp, pct: p.discountPct || 0, size: p.netContent || p.form || null, brand: p.brand || null, current: i === 0,
        }))} />
        <PdpService />
        {/* About the maker (round 9, 2026-11-16): partner brands only (MakerCard.jsx). */}
        <MakerCard brand={product.brand} />
        <PdpCheaper current={{ key: product.id, price: product.price, group: product.category }}
          items={catalogue.filter((p) => p.slug).map((p) => ({ key: p.id, href: `/product/${p.slug}`, name: p.name, image: p.image || null, price: p.price, group: p.category, inStock: Number(p.stock) > 0 }))} />
        <PdpRecent items={recent} />
        <PdpBrandRail brand={product.brand} items={catalogue
          .filter((p) => p.id !== product.id && p.brand && p.brand === product.brand && p.slug && p.price > 0)
          .slice(0, 8).map((p) => ({ key: p.id, href: `/product/${p.slug}`, name: p.name, image: p.image || null, price: p.price, mrp: p.mrp, pct: p.discountPct || 0 }))} />
      </div>

      {/* Richer scroll: benefits → ingredients → usage → product information → trust */}
      <div className="v2-wrap pdp-flow">
        {/* About <product> — the long description, set for reading rather
            than squeezed into the buying column. Hidden when there is none. */}
        {product.description && (
          <section className="pdp-sec pdp-about" aria-labelledby="pdp-about-h">
            <h2 id="pdp-about-h" className="pdp-sec__title serif">About {product.name}</h2>
            <p className="pdp-about__text">{product.description}</p>
          </section>
        )}

        <ProductBenefits product={product} />
        <ProductIngredients product={product} />
        <ProductHowToUse product={product} />
        <ProductSpecifications product={product} />

        <section className="pdp-sec" aria-labelledby="pdp-info-h">
          <h2 id="pdp-info-h" className="pdp-sec__title serif">Product information</h2>
          <ProductInfoAccordion
  key={product.id ?? product.slug}
  sections={accordionSections}
/>
        </section>

        {/* Run 3 (Admin PDP Experience) mounts story imagery here. */}
        <PdpStorySlot product={product} />

        <ProductTrustList />
      </div>

      <ProductCatalogueGallery product={product} />

      {/* Promotions (pdp placement; renders nothing when there are none).
          Presentation only — no pricing / cart interaction. */}
      {promotionsSource === 'supabase' && (
        <div className="v2-pdp__promos">
          <PromoRail place="pdp" eyebrow="Available offers" title="Offers on your order" maxOffers={2} />
        </div>
      )}

      {/* Frequently bought together — existing real feature, unchanged */}
      {related.length >= 2 && (
        <section className="v2-pdp__fbt-section">
          <div className="v2-wrap">
            <p className="v2-eyebrow">Complete the selection</p>
            <h2 className="v2-h2">Goes well with</h2>
            <div className="fbt">
              <div className="fbt__items">
                {fbt.map((p, i) => (
                  <Fragment key={p.id}>
                    <Link to={`/product/${p.slug}`} className="fbt__item">
                      <ProductImage product={p} frame="v2" variant="card" />
                      <span className="fbt__name">{p.name}</span>
                      <span className="fbt__price">{money(p.price)}</span>
                    </Link>
                    {i < fbt.length - 1 && <span className="fbt__plus"><Icon name="plus" size={18} /></span>}
                  </Fragment>
                ))}
              </div>
              <div className="fbt__buy">
                <span className="fbt__label">Total for {fbt.length} items</span>
                <span className="fbt__total v2-disp">{money(fbtTotal)}</span>
                <button className="v2-btn v2-btn--block" onClick={() => { fbt.forEach((p) => addToCart(p, 1)); }}>Add all to cart</button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Ratings & reviews — lightweight Part 1 teaser; Part 3 fills this in */}
      <div className="v2-wrap pdpk-more"><PdpReviews productKey={`wellness:${product.id}`} productName={product.name} /></div>
      <ProductReviewsTeaser product={product} />

      {/* Related */}
      {!shop && <ProductRecommendations product={product} />}

      {/* Sticky mobile buy bar */}
      <div className="buybar only-mobile" role="region" aria-label="Purchase">
        <div className="buybar__price">
          <PriceTag product={product} showOff={false} variant={variant} v2 />
        </div>
        <button className="v2-btn buybar__add" disabled={blocked} onClick={addNow} aria-label="Add to cart">
          <Icon name="bag" size={17} /> {buyable ? 'Add' : UNAVAILABLE_LABEL}
        </button>
        <button className="v2-btn v2-btn--ghost buybar__buy" disabled={blocked} onClick={buyNow}>Buy now</button>
      </div>
    </div>
  );
}
