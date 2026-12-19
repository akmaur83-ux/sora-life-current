import { useSyncExternalStore } from 'react';
import FunNote from '../components/FunNote.jsx';
import { Link, useSearchParams } from 'react-router-dom';
import ProductBrowser from '../components/ProductBrowser.jsx';
import Icon from '../components/Icon.jsx';
import { products, searchProducts, isCatalogHydrated } from '../data/products.js';
import { getHomepageSnapshot, subscribeHomepage } from '../lib/settings.js';
import OtherStoreResults from '../components/OtherStoreResults.jsx';
import { DidYouMean } from '../components/SearchSuggest.jsx';
import RequestProduct from '../components/RequestProduct.jsx';
import { didYouMean } from '../lib/searchMatch.js';

/** A wellness search that finds nothing: the corrected spelling, when it finds products (searchMatch.js). */
export function wellnessFix(q) {
  const t = String(q || '').trim();
  if (t.length < 3 || searchProducts(t).length) return '';
  return didYouMean(products, t, (p) => [p.name, p.brand, ...(p.categories || [p.category])], (s) => searchProducts(s).length > 0);
}
import {
  normalizeDiscovery, findCollectionCard, findConcernCard,
  collectionProducts, concernCardProducts, selectCategoryCards, selectConcernCards,
} from '../lib/homeDiscovery.js';

// SORA LIFE V2 — Shop / Product Listing.
// The page head is deliberately compact: on a phone the job is to get real
// products above the fold, so the breadcrumb and title carry the header and
// the supporting line only appears from 768px up.
//
// Two narrowed modes, both driven by the admin's saved discovery cards:
//
//   ?collection=<id>   a curated "Shop by Category" card
//   ?concern=<id>      a "Shop by Concerns" card
//
// Each resolves through the SAME functions that decide whether the homepage
// card is worth rendering, so a card can never open a page that disagrees with
// it. A value that names nothing — a deleted card, a disabled one, a typo — is
// ignored and the full catalogue is shown, rather than erroring.
export default function Shop() {
  const [params] = useSearchParams();
  // Read through the settings store so an admin's saved cards are picked up on
  // the same render as the rest of the homepage settings.
  const savedHomepage = useSyncExternalStore(subscribeHomepage, getHomepageSnapshot, getHomepageSnapshot);
  const discovery = normalizeDiscovery(savedHomepage?.discovery);

  // A collection wins if both are present: one URL, one meaning.
  const collection = findCollectionCard(params.get('collection'), discovery.categoryCards);
  const concern = collection ? null : findConcernCard(params.get('concern'), discovery.concernCards);

  // The sibling chips ARE the homepage rail, minus the card you are on. Built
  // from the same selector rather than from the raw card list, because not
  // every configured card is worth offering: a built-in concern this catalogue
  // cannot back, or one nobody has curated yet, is hidden on the homepage and
  // must not reappear here as a link to an empty page.
  const siblingsOf = (railCards, currentId) => railCards
    .filter((c) => c.id !== currentId)
    .map((c) => ({ key: c.id, label: c.name || c.label, to: c.to }));

  let view = null;
  if (collection) {
    view = {
      name: collection.name,
      items: collectionProducts(collection, products),
      siblings: siblingsOf(
        selectCategoryCards(undefined, products, undefined, savedHomepage?.discovery?.categoryCards),
        collection.id,
      ),
    };
  } else if (concern) {
    view = {
      name: concern.name,
      items: concernCardProducts(concern, products),
      siblings: siblingsOf(
        selectConcernCards(products, undefined, undefined, undefined, savedHomepage?.discovery?.concernCards),
        concern.id,
      ),
    };
  }

  if (!view) {
    return (
      <div className="v2-shop">
        <div className="v2-wrap v2-shop__head">
          <nav className="v2-crumbs" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <Icon name="chevronRight" size={12} stroke={1.7} />
            <strong>Shop</strong>
          </nav>
          <h1 className="v2-shop__title">All products</h1>
          <p className="v2-shop__lede">
            Browse wellness, nutrition, hair, skin, beauty and everyday-care products available through Sora Lifestyle.
          </p>
          <FunNote set="shop" className="fun--inline" />
        </div>

        {params.get('q') && (() => { const fix = wellnessFix(params.get('q')); return fix ? <div className="v2-wrap"><DidYouMean fix={fix} href={`/shop?q=${encodeURIComponent(fix)}`} className="hx-dym--page" /></div> : null; })()}
        <ProductBrowser baseProducts={products} />
        {/* A search also lists what Fashion and Home & Living have for it (OtherStoreResults.jsx). */}
        {params.get('q') && <OtherStoreResults query={params.get('q')} />}
        {/* Request it (round 11, 2026-11-20): a wellness search that found nothing. */}
        {params.get('q') && isCatalogHydrated() && searchProducts(params.get('q')).length === 0 && <div className="v2-wrap"><RequestProduct q={params.get('q')} store="wellness" /></div>}
      </div>
    );
  }

  return (
    <div className="v2-shop">
      <div className="v2-wrap v2-shop__head">
        <nav className="v2-crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <Icon name="chevronRight" size={12} stroke={1.7} />
          <Link to="/shop">Shop</Link>
          <Icon name="chevronRight" size={12} stroke={1.7} />
          <strong>{view.name}</strong>
        </nav>
        <h1 className="v2-shop__title">{view.name}</h1>
        {/* The plain count, and nothing else. These are shelf labels, not
            claims about what the products do. */}
        <p className="v2-shop__count">{view.items.length} {view.items.length === 1 ? 'product' : 'products'}</p>
      </div>

      {view.siblings.length > 0 && (
        <div className="v2-wrap">
          <div className="v2-rail v2-shop__cats">
            <Link to="/shop" className="v2-chip">
              <Icon name="grid" size={14} stroke={1.5} /> All products
            </Link>
            {view.siblings.map((s) => (
              <Link key={s.key} to={s.to} className="v2-chip">{s.label}</Link>
            ))}
          </div>
        </div>
      )}

      <ProductBrowser baseProducts={view.items} showCategoryFilter={false} />
    </div>
  );
}
