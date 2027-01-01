import { useEffect, useRef, useState } from 'react';
import FunNote from '../components/FunNote.jsx';
import PointsPrice from '../components/PointsPrice.jsx';
import Discoverer from '../components/Discoverer.jsx';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { money } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { deliveryEstimate, deliveryOptions } from '../data/pdpContent.js';
import { breadcrumbFor, productView } from '../lib/fashion.js';
import { getFashionProduct } from '../lib/fashionApi.js';
import { readSelection, writeSelection, selectionState, relatedFor, realColour } from '../lib/fashionPdp.js';
import { useFashionWishlist } from '../lib/fashionWishlist.js';
import { useFashionCatalogue } from './FashionCatalogue.jsx';
import { CategoryChips, DeliveryStrip } from './FashionLayout.jsx';
import { Breadcrumb } from './FashionListing.jsx';
import FashionProductCard, { Stars } from './FashionProductCard.jsx';
import { VariantPicker } from './FashionVariantPicker.jsx';
import ProductInformation from '../components/ProductInformation.jsx';
import { GalleryZoom } from '../homeliving/HomeLivingProductPage.jsx';
import { PdpPrice, PdpSaving, PdpAssurances, PdpFactTable, PdpAbout, aboutBullets, PdpCompare, PdpService, PdpBrandRail, PdpRecent, PdpCheaper, PdpLook, PdpShare, PdpReviews, useRecentlyViewed, useHoverZoom } from '../components/pdp/PdpOwnerKit.jsx';
import { lookPicks } from '../lib/completeLook.js';
import { CompareButton } from '../components/Compare.jsx';
import PriceHistory from '../components/PriceHistory.jsx';
import MakerCard from '../components/MakerCard.jsx';
import { slugWords, similarByWords, searchFor } from '../lib/notFoundHelp.js';
import ProductOrigin from '../components/ProductOrigin.jsx';
import { StylingTips } from '../components/ShopExtras.jsx';
import { useFashionDetails, countryName } from '../lib/fashionPdpDetails.js';
import PdpDeliveryDate from '../components/pdp/PdpDeliveryDate.jsx';
import ProductDeliveryInfo from '../components/pdp/ProductDeliveryInfo.jsx';
import SizeGuide from './SizeGuide.jsx';
import LeatherAssure from './LeatherAssure.jsx';
import { usePageMeta, priceTitle } from '../lib/pageMeta.js';
import { SkeletonPdp } from '../components/Skeleton.jsx';
import { useShopScope, useShopView } from '../lib/shopScope.jsx';
import { deliveryFeeFor, deliveryLine, DELIVERY_TEXT } from '../lib/deliveryRule.js';

// ============================================================
// /fashion/p/<slug> — the product page.
//
// Gallery (swipeable on a phone, thumbnails on desktop), brand, name,
// rating, the price row, colour and size selectors with per-combination
// stock, Add to Cart / Buy Now (both wait for a size AND a colour), the real
// delivery rules, the description, and related styles. The chosen size and
// colour live in the URL, so a link to a variant opens on that variant.
// Every price shown is the row's own figure; the order is priced server-side.
// ============================================================

export function Gallery({ view }) {
  const images = view.images.length ? view.images : (view.image ? [view.image] : []);
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState(null);   // the picture open full screen (Home & Living's viewer: pinch, swipe, Escape)
  const track = useRef(null);
  /**
   * Show image i: the track scrolls sideways to it and nothing else moves — not the
   * window, not the URL, not history. (The thumbnails were #fs-slide-N links, and the
   * browser's fragment jump scrolled the whole page and added a history entry per click.)
   */
  const show = (i) => {
    setActive(i);
    const el = track.current, slide = el?.children[i];
    if (!slide) return;
    const reduced = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: slide.offsetLeft - el.firstElementChild.offsetLeft, behavior: reduced ? 'auto' : 'smooth' });
  };
  // ← → move between pictures on a computer (not while typing, nor with the full-screen viewer open).
  useEffect(() => {
    if (images.length < 2 || zoom != null || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined;
    const onKey = (e) => {
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === 'ArrowRight') show(Math.min(images.length - 1, active + 1));
      else if (e.key === 'ArrowLeft') show(Math.max(0, active - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  // A swipe on a phone moves the counter too (the thumbnails set it on a click).
  const onSwipe = (e) => { const el = e.currentTarget; const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth)); if (i !== active && i >= 0 && i < images.length) setActive(i); };
  if (images.length === 0) return <div className="fs-pdp__media fs-pdp__media--none" aria-hidden="true"><b>{view.name.slice(0, 1)}</b></div>;
  return (
    <div className="fs-gallery">
      <div className="fs-gallery__track" role="group" aria-label={`${view.name} images`} ref={track} onScroll={onSwipe}>
        {images.map((src, i) => (
          <figure key={src + i} className={`fs-gallery__slide${i === active ? ' is-on' : ''}`} id={`fs-slide-${i}`} onClick={() => setZoom(i)}>
            <img src={src} alt={i === 0 ? view.name : `${view.name} — view ${i + 1}`} width="900" height="900" decoding="async" loading={i === 0 ? 'eager' : 'lazy'} fetchpriority={i === 0 ? 'high' : undefined} />
          </figure>
        ))}
      </div>
      {images.length > 1 && (
        <div className="fs-gallery__thumbs" role="tablist" aria-label="Choose image">
          {images.map((src, i) => (
            <button key={src + i} type="button" role="tab" aria-selected={i === active} aria-controls={`fs-slide-${i}`} aria-label={`Show image ${i + 1} of ${images.length}`} className={`fs-gallery__thumb${i === active ? ' is-on' : ''}`} onClick={() => show(i)}>
              <img src={src} alt="" width="120" height="120" loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      )}
      {images.length > 1 && <span className="fs-gallery__count" aria-hidden="true">{active + 1} / {images.length}</span>}
      {zoom != null && <GalleryZoom images={images.map((url, i) => ({ url, alt: i === 0 ? view.name : `${view.name} — view ${i + 1}` }))} start={zoom} name={view.name} onClose={() => setZoom(null)} />}
    </div>
  );
}

function DeliveryBlock() {
  const est = deliveryEstimate();
  const options = deliveryOptions();
  return (
    <section className="fs-pdp__delivery" aria-labelledby="fs-deliv-h">
      <h2 className="fs-pdp__h2" id="fs-deliv-h"><Icon name="truck" size={18} /> Delivery</h2>
      <ul className="fs-pdp__ship">
        {options.map((o) => (
          <li key={o.id}><span>{o.label}<em>{o.eta}</em></span><b>{money(o.price)}, free on {money(o.freeFrom)}+</b></li>
        ))}
      </ul>
      <p className="fs-pdp__fine">{est.range} — {est.days.toLowerCase()}. Delivery is chosen at checkout.</p>
    </section>
  );
}

/**
 * One-size pieces (shawls, stoles, caps) open ready to buy, as a marketplace page does: the only
 * size, and the first colour in stock (or the only one). A garment with several sizes waits for
 * the customer to choose the size (a single colour is chosen for them); whatever the URL names always wins.
 */
export function defaultSelection(view, sel) {
  // Bug 2026-11-21: a jacket made in one colour only (Black) still asked "Choose a colour" after
  // the size — a tap on the only swatch the shopper could make. The only colour is chosen for them.
  if (view.sizes.length !== 1) return !sel.colour && view.swatches.length === 1 ? { ...sel, colour: view.swatches[0].colour } : sel;
  const size = sel.size ?? view.sizes[0];
  let colour = sel.colour;
  if (!colour) {
    const live = view.swatches.find((sw) => view.variants.some((v) => v.size === size && v.colour === sw.colour && v.stock > 0));
    colour = live ? live.colour : (view.swatches.length === 1 ? view.swatches[0].colour : null);
  }
  return { size, colour };
}

/**
 * The whole product (every photo, SKUs), read by its own address. The store-wide list holds two photos a piece, and this
 * arrives well before it, so a shopper coming from Google sees the page without waiting for the list (2026-12-24).
 */
function useWholeProduct(slug) {
  const [got, setGot] = useState(null);
  useEffect(() => {
    if (!slug) return undefined; let on = true;
    getFashionProduct(slug).then((row) => { if (on) setGot({ slug, view: row && row.is_active !== false ? productView(row, row.fashion_variants) : null }); }, () => {});
    return () => { on = false; };
  }, [slug]);
  return got?.slug === slug ? got.view : null;
}

export default function FashionProductPage() {
  const { slug } = useParams();
  const { status, tree, views, bySlug } = useFashionCatalogue();
  const { addFashionToCart } = useStore();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const wish = useFashionWishlist();
  // Open inside a SORA store (0074): the same piece at the store's price; null everywhere else.
  const shop = useShopScope();
  const whole = useWholeProduct(String(slug || ''));
  const view = useShopView('f', whole || bySlug.get(String(slug || '')));
  const facts = useFashionDetails(view?.id);
  const recent = useRecentlyViewed(view && !shop ? { key: `fs-${view.id}`, href: `/fashion/p/${view.slug}`, name: view.name, image: view.image, price: view.price } : null);
  useHoverZoom('.fs-pdp .fs-gallery__slide', view?.id);
  const liveStock = !!view?.variants?.some((v) => v.stock > 0);
  usePageMeta(view ? {
    title: priceTitle(`${view.name}${view.brand ? ` by ${view.brand}` : ''}`, view.price),
    description: view.description || `${view.name} from ${view.brand || 'SORA Lifestyle'}. Delivery in 6–7 business days, cash on delivery available.`,
    image: view.image, path: `/fashion/p/${view.slug}`,
    product: { name: view.name, description: view.description, images: view.images, brand: view.brand, sku: facts?.sku, price: view.price, inStock: liveStock,
      crumbs: [...breadcrumbFor(tree, view.category_id ? tree.byId.get(view.category_id) : null), { name: view.name }] },
  } : {}, [view?.price, liveStock, facts?.sku]);

  // Still arriving (round 35, 2026-11-21): the page's shape, not a line of text.
  if (!view && status === 'loading') return <div className="fs-listing"><SkeletonPdp /></div>;
  if (!view) {
    return (
      <div className="fs-listing">
        <CategoryChips />
        <div className="fs-empty">
          <p>{status === 'loading' ? 'Loading the catalogue…' : 'This piece is no longer in the fashion store — it may have sold out or been replaced.'}</p>
          {status !== 'loading' && slugWords(slug).length > 0 && <Link to={searchFor('fashion', slugWords(slug))} className="fs-btn">Search for “{slugWords(slug).join(' ')}”</Link>}
          <Link to="/fashion" className="fs-btn">Back to fashion</Link>
        </div>
        {/* Not a dead end (round 17, 2026-11-20): live pieces named like the old link (notFoundHelp.js). */}
        {status !== 'loading' && (() => {
          const like = similarByWords(views.filter((v) => v.inStock), slugWords(slug), (v) => `${v.name} ${v.brand}`);
          return like.length > 0 && (
            <section className="fs-sec" aria-labelledby="fs-like-h">
              <header className="fs-sec__head"><h2 className="fs-sec__h serif" id="fs-like-h">You might be looking for</h2></header>
              <div className="fs-grid">{like.map((v) => <FashionProductCard key={v.id} view={v} />)}</div>
            </section>
          );
        })()}
      </div>
    );
  }

  const node = view.category_id ? tree.byId.get(view.category_id) : null;
  const trail = [...breadcrumbFor(tree, node), { name: view.name }];
  const sel = defaultSelection(view, readSelection(params, view));
  const st = selectionState(view, sel);
  const setSel = (next) => setParams(writeSelection(params, next), { replace: true });
  const wished = wish.has(view.id);
  const related = shop ? [] : relatedFor(view, views, 8);
  const priced = { ...view, price: st.price };
  const bullets = aboutBullets(view.description);
  const anyLive = view.variants.some((v) => v.stock > 0);
  const stockText = st.status === 'in' ? 'In stock' : st.status === 'low' ? st.stockNote : st.status === 'choose' ? (anyLive ? 'In stock' : 'Out of stock') : st.stockNote;
  const stockClass = st.status === 'choose' ? (anyLive ? 'in' : 'out') : st.status;
  const factRows = [
    ['Brand', view.brand],
    ['Material', facts?.material],
    ['Colour', realColour(st.colour) || view.swatches.map((x) => realColour(x.colour)).filter(Boolean).join(', ') || null],
    ['Size', st.size || (view.sizes.length ? view.sizes.join(', ') : null)],
    ['Net quantity', facts?.net_content],
    ['Product type', facts?.generic_name],
    ['Category', node ? tree.ancestors(node.id).map((a) => a.name).join(' › ') : null],
    ['Care', facts?.care],
    ['SKU', st.variant?.sku || facts?.sku],
    ['Country of origin', facts?.country_of_origin ? countryName(facts.country_of_origin) : null],
    ['Delivery', `6–7 business days. ${deliveryLine(st.price ?? view.price)}`],
    ['Returns', 'Within 7 days of delivery'],
  ];

  // No size chosen yet: the buttons take the shopper to the sizes instead of sitting there dead (owner, 2027-01-01).
  const toChoose = st.status === 'choose' && anyLive;
  const choose = () => {
    const box = document.querySelector('.fs-pdp__body .fs-pick'); if (!box) return;
    box.scrollIntoView({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    box.classList.remove('is-asked'); void box.offsetWidth; box.classList.add('is-asked');
    (box.querySelector('.fs-pick__size:not(.is-on):not(:disabled)') || box.querySelector('button'))?.focus({ preventScroll: true });
  };
  const add = () => (toChoose ? choose() : addFashionToCart(view, st.variant, 1, shop));
  const buyNow = () => { if (toChoose) choose(); else if (addFashionToCart(view, st.variant, 1, shop)) navigate('/checkout'); };
  const addLabel = st.canAdd ? 'Add to cart' : st.status === 'out' ? 'Out of stock' : st.status === 'missing' ? 'Not available' : st.missing;

  return (
    <div className="fs-pdp fs-pdp--mk" data-product={view.slug}>
      {/* The category row and the delivery line sit under the product now (owner, 2026-11-20:
          "beauty clothing wali category wali line ... aur delivery wali bhi niche"), so the
          picture is the first thing on a phone. */}
      <Breadcrumb trail={trail} />
      <div className="fs-pdp__grid">
        <Gallery view={view} />
        <div className="fs-pdp__body">
          {view.brand && <p className="fs-pdp__brand">Brand: <Link to={`/fashion/search?q=${encodeURIComponent(view.brand)}`}>{view.brand}</Link></p>}
          <h1 className="fs-pdp__h serif">{view.name}</h1>
          {/* Made in India / leather care (round 11, 2026-11-20): from the product's own record (ProductOrigin.jsx). */}
          <ProductOrigin origin={facts?.country_of_origin} material={facts?.material} name={view.name} />
          <Discoverer productId={view.id} />
          {/* No reviews yet: no rating row, rather than "0.0 ☆☆☆☆☆ (0 reviews)" (as on the card). */}
          {view.reviewCount > 0 && <p className="fs-rating"><b>{view.rating.toFixed(1)}</b><Stars value={view.rating} size={15} /><span className="fs-rating__count">({view.reviewCount.toLocaleString('en-IN')} {view.reviewCount === 1 ? 'review' : 'reviews'})</span></p>}
          {facts?.net_content && <p className="fs-pdp__net">{facts.net_content}</p>}

          <div className="fs-pdp__pricewrap" data-price={st.price}>
            <PdpPrice product={priced} />
            <p className="fs-pdp__tax">Inclusive of all taxes</p>
            <PdpSaving product={priced} />
          </div>
          <PointsPrice total={st.price} />
          <FunNote set="product" className="fun--inline fun--pdp" />
          <PdpAssurances />

          <VariantPicker view={view} size={st.size} colour={st.colour} onChange={setSel} />
          <SizeGuide sizes={view.sizes} department={node && tree.ancestors(node.id).some((a) => /^men/i.test(a.slug)) ? 'men' : 'women'} brand={view.brand} />
          <LeatherAssure view={view} material={facts?.material} />

          <PdpFactTable rows={factRows} />
          <PdpAbout bullets={bullets} />
          {view.description && bullets.length < 2 && (
            <section className="fs-pdp__section" aria-labelledby="fs-desc-h">
              <h2 className="fs-pdp__h2" id="fs-desc-h">About this item</h2>
              <p className="fs-pdp__desc">{view.description}</p>
            </section>
          )}
          <ProductInformation store="fashion" productId={view.id} variant={st.variant} prefix="fs" />
        </div>

        <aside className="fs-buybox" aria-label="Buy">
          <p className="fs-buybox__price"><span className="fs-price__cur">₹</span>{money(st.price).replace(/^₹\s?/, '')}</p>
          <PdpDeliveryDate price={st.price} out={st.status === 'out' || !anyLive} productKey={`fashion:${view.id}`} productName={view.name} choice={st.status === 'out' ? (st.label || '') : ''} askChoice={st.label || ''} />
          <p className="fs-buybox__deliv">{deliveryFeeFor(st.price) === 0 && <b>FREE </b>}Standard Delivery: 6–7 business days</p>
          <p className="fs-buybox__note">{deliveryFeeFor(st.price) === 0 ? 'Free on this order' : `Delivery ${DELIVERY_TEXT}`} · Cash on Delivery available</p>
          <p className={`fs-buybox__stock is-${stockClass}`}>{stockText}</p>
          {st.label && <p className="fs-buybox__sel">{st.label}</p>}
          <div className="fs-pdp__actions">
            <button type="button" className="fs-btn fs-btn--add" disabled={!st.canAdd && !toChoose} onClick={add} data-can-add={st.canAdd ? 'yes' : 'no'}>
              <Icon name="bag" size={18} /> {addLabel}
            </button>
            <button type="button" className="fs-btn fs-btn--buy" disabled={!st.canAdd && !toChoose} onClick={buyNow}>Buy now</button>
            <button type="button" className={`fs-heart fs-heart--inline${wished ? ' is-on' : ''}`} aria-pressed={wished} aria-label={wished ? 'Remove from wishlist' : 'Save to wishlist'} onClick={() => wish.toggle(view.id)}>
              <Icon name="heart" size={20} fill={wished ? 'currentColor' : 'none'} /> <span>{wished ? 'Saved to wishlist' : 'Add to wishlist'}</span>
            </button>
          </div>
          <p className="fs-buybox__secure"><Icon name="lock" size={14} /> Secure transaction</p>
          <PdpShare name={view.name} />
          <CompareButton item={{ key: `fashion-${view.id}`, store: 'fashion', name: view.name, href: `/fashion/p/${view.slug}`, image: view.image, price: view.price, mrp: view.hasDiscount ? view.mrp : 0, brand: view.brand, category: node?.name || '', sizes: view.sizes.join(', '), colours: (view.swatches || []).map((s) => s.colour).filter((c) => c && c !== 'As shown').join(', ') }} />
          <dl className="fs-buybox__facts">
            {view.brand && <div><dt>Brand</dt><dd>{view.brand}</dd></div>}
            <div><dt>Delivery</dt><dd>{deliveryLine(st.price)}</dd></div>
            <div><dt>Payment</dt><dd>Secure transaction · COD</dd></div>
            <div><dt>Returns</dt><dd>Within 7 days of delivery</dd></div>
          </dl>
          <DeliveryBlock />
          <ProductDeliveryInfo />
        </aside>
      </div>

      <div className="fs-pdp__more">
        <PdpCompare items={[view, ...related.slice(0, 3)].map((p, i) => ({
          key: p.id, href: `/fashion/p/${p.slug}`, name: p.name, image: p.image, price: p.price,
          mrp: p.hasDiscount ? p.mrp : 0, pct: p.discountPct, size: p.sizes.join(', '), brand: p.brand, current: i === 0,
        }))} />
        <PriceHistory productId={view.id} />
        <PdpService />
        {/* About the maker (round 9, 2026-11-16): partner brands only (MakerCard.jsx). */}
        <MakerCard brand={view.brand} />
        <PdpReviews productKey={`fashion:${view.id}`} productName={view.name} />
        <StylingTips slug={node?.slug} />
        <PdpLook items={lookPicks(views.map((p) => ({ key: p.id, href: `/fashion/p/${p.slug}`, name: p.name, image: p.image, price: p.price, inStock: p.inStock, slug: p.category_id ? tree.byId.get(p.category_id)?.slug : '' })),
          { key: view.id, slug: node?.slug })} />
        <PdpCheaper current={{ key: view.id, price: view.price, group: view.category_id }}
          items={views.map((p) => ({ key: p.id, href: `/fashion/p/${p.slug}`, name: p.name, image: p.image, price: p.price, group: p.category_id, inStock: p.inStock }))} />
        <PdpRecent items={recent} />
        <PdpBrandRail brand={view.brand} items={views.filter((p) => p.id !== view.id && p.brand && p.brand === view.brand && !related.slice(0, 4).some((r) => r.id === p.id)).slice(0, 12)
          .map((p) => ({ key: p.id, href: `/fashion/p/${p.slug}`, name: p.name, image: p.image, price: p.price }))} />
      </div>

      {related.length > 0 && (
        <section className="fs-sec" aria-labelledby="fs-related-h">
          <header className="fs-sec__head"><h2 className="fs-sec__h serif" id="fs-related-h">You may also like</h2></header>
          <div className="fs-grid fs-grid--related">
            {related.slice(0, 4).map((v) => <FashionProductCard key={v.id} view={v} />)}
          </div>
        </section>
      )}

      <div className="fs-pdp__more">
        <DeliveryStrip />
        <CategoryChips />
      </div>

      {/* Phone: the price and the buy button stay in reach. */}
      <div className="fs-pdp__bar" role="region" aria-label="Buy">
        <span className="fs-pdp__bar-price"><b><span className="fs-price__cur">₹</span>{money(st.price).replace(/^₹\s?/, '')}</b>{st.label && <em>{st.label}</em>}</span>
        <button type="button" className="fs-btn fs-btn--add" disabled={!st.canAdd && !toChoose} onClick={add}><Icon name="bag" size={18} /> {st.canAdd ? 'Add to cart' : st.missing || addLabel}</button>
        <button type="button" className="fs-btn fs-btn--buy" disabled={!st.canAdd && !toChoose} onClick={buyNow}>Buy now</button>
      </div>
    </div>
  );
}
