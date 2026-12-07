import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import {
  FASHION_SORTS, FASHION_PRICE_BANDS, DISCOUNT_STEPS, RATING_STEPS,
  readFashionUrlState, updateFashionUrlState, activeFilterCount, filterOptions, applyListing,
  resolveCategory, breadcrumbFor, categoryScope, categoryHref,
} from '../lib/fashion.js';
import { useFashionWishlist } from '../lib/fashionWishlist.js';
import { useFashionCatalogue } from './FashionCatalogue.jsx';
import { CategoryChips } from './FashionLayout.jsx';
import FashionProductCard from './FashionProductCard.jsx';

/**
 * The category's film or picture behind the whole top of the page (owner, 2026-12-07: "women shawl ke bg
 * mein jo video chl rhi hai … header se leke sort by featured tak background mein chlao and jo bhi text hai
 * iske uper"): html.fs-imm lays the banner's media from the top of the store's header down to the sort row,
 * with the header, chips, title, count and sort drawn over it (sora-ds.css). --imm-h is that height, measured.
 */
function useImmersive(on) {
  useEffect(() => {
    if (!on || typeof document === 'undefined') return undefined;
    const root = document.documentElement;
    root.classList.add('fs-imm');
    const fs = document.querySelector('.fs');
    const measure = () => {
      const bar = document.querySelector('.fs-listing__bar');
      if (!fs || !bar) return;
      // From the top of the store bar (owner, 2026-12-07: "wellness fashion wali line … yahi se start honi chahiye video").
      const sb = document.querySelector('.sora-storebar');
      const fsTop = fs.getBoundingClientRect().top;
      const top = sb ? Math.max(0, Math.round(fsTop - sb.getBoundingClientRect().top)) : 0;
      const h = Math.round(bar.getBoundingClientRect().bottom - fsTop + 14 + top);
      fs.style.setProperty('--imm-top', `${top}px`);
      if (h > 0) fs.style.setProperty('--imm-h', `${h}px`);
    };
    measure();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    if (ro) { if (fs) ro.observe(fs.querySelector('.fs-hdr') || fs); const bar = document.querySelector('.fs-listing__bar'); if (bar) ro.observe(bar); const top = document.querySelector('.fs-listing'); if (top) ro.observe(top); }
    window.addEventListener('resize', measure);
    const t = window.setTimeout(measure, 400);
    return () => { root.classList.remove('fs-imm'); ro?.disconnect(); window.removeEventListener('resize', measure); window.clearTimeout(t); fs?.style.removeProperty('--imm-h'); fs?.style.removeProperty('--imm-top'); };
  }, [on]);
}
/** Rendered inside a banner that has a film or picture (a component, so the hook never moves). */
function Immersive() { useImmersive(true); return null; }
import ShareList from '../components/ShareList.jsx';
import PriceDrops from '../components/PriceDrops.jsx';
import { DidYouMean } from '../components/SearchSuggest.jsx';
import FindForMe from '../components/FindForMe.jsx';
import RequestProduct from '../components/RequestProduct.jsx';
import SkeletonGrid from '../components/Skeleton.jsx';
import { WEAVERS_FILMS } from '../lib/weaversVilla.js';
import { didYouMean } from '../lib/searchMatch.js';
import LoadMore, { useShowMore } from '../components/LoadMore.jsx';

// ============================================================
// The listing — /fashion/c/<slug> at any level, /fashion/search and
// /fashion/wishlist all render this. Every filter, the sort and the view
// live in the URL (readFashionUrlState / updateFashionUrlState), so a
// listing is shareable and the back button restores it.
// ============================================================

export function Breadcrumb({ trail }) {
  return (
    <nav className="fs-crumb" aria-label="Breadcrumb">
      <ol>
        {trail.map((c, i) => (
          <li key={c.href || c.name}>
            {i < trail.length - 1 && c.href ? <Link to={c.href}>{c.name}</Link> : <span aria-current="page">{c.name}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Check({ checked, onChange, children, swatch = null }) {
  return (
    <label className={`fs-filter__opt${checked ? ' is-on' : ''}`}>
      <input type="checkbox" checked={checked} onChange={onChange} />
      {swatch && <span className="fs-filter__swatch" style={{ background: swatch }} aria-hidden="true" />}
      <span>{children}</span>
    </label>
  );
}

export function FilterPanel({ state, options, onPatch, onClear, onClose = null, id = 'fs-filters' }) {
  const toggle = (key, value) => onPatch({ [key]: state[key].includes(value) ? state[key].filter((v) => v !== value) : [...state[key], value] });
  const count = activeFilterCount(state);
  return (
    <aside className="fs-filters" id={id} aria-label="Filters">
      <header className="fs-filters__head">
        <strong>Filters{count ? ` (${count})` : ''}</strong>
        {count > 0 && <button type="button" className="fs-filters__clear" onClick={onClear}>Clear all</button>}
        {onClose && <button type="button" className="fs-filters__x" aria-label="Close filters" onClick={onClose}><Icon name="x" size={18} /></button>}
      </header>
      <fieldset className="fs-filter"><legend>Price</legend>
        {FASHION_PRICE_BANDS.map((b) => (
          <label key={b.id} className={`fs-filter__opt${state.price === b.id ? ' is-on' : ''}`}>
            <input type="radio" name="price" checked={state.price === b.id} onChange={() => onPatch({ price: state.price === b.id ? null : b.id })} onClick={() => { if (state.price === b.id) onPatch({ price: null }); }} />
            <span>{b.label}</span>
          </label>
        ))}
      </fieldset>
      {options.sizes.length > 0 && (
        <fieldset className="fs-filter"><legend>Size</legend>
          <div className="fs-filter__sizes">
            {options.sizes.map((s) => <Check key={s} checked={state.sizes.includes(s)} onChange={() => toggle('sizes', s)}>{s}</Check>)}
          </div>
        </fieldset>
      )}
      {options.colours.length > 0 && (
        <fieldset className="fs-filter"><legend>Colour</legend>
          {options.colours.map((c) => <Check key={c.colour} checked={state.colours.includes(c.colour)} onChange={() => toggle('colours', c.colour)} swatch={c.hex || '#D9CBB0'}>{c.colour}</Check>)}
        </fieldset>
      )}
      {options.brands.length > 0 && (
        <fieldset className="fs-filter"><legend>Brand</legend>
          {options.brands.map((b) => <Check key={b} checked={state.brands.includes(b)} onChange={() => toggle('brands', b)}>{b}</Check>)}
        </fieldset>
      )}
      <fieldset className="fs-filter"><legend>Discount</legend>
        {DISCOUNT_STEPS.map((d) => (
          <label key={d} className={`fs-filter__opt${state.discount === d ? ' is-on' : ''}`}>
            <input type="radio" name="discount" checked={state.discount === d} onChange={() => onPatch({ discount: d })} onClick={() => { if (state.discount === d) onPatch({ discount: null }); }} />
            <span>{d}% or more</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="fs-filter"><legend>Rating</legend>
        {RATING_STEPS.map((r) => (
          <label key={r} className={`fs-filter__opt${state.rating === r ? ' is-on' : ''}`}>
            <input type="radio" name="rating" checked={state.rating === r} onChange={() => onPatch({ rating: r })} onClick={() => { if (state.rating === r) onPatch({ rating: null }); }} />
            <span><Icon name="star" size={13} fill="currentColor" /> {r}★ &amp; above</span>
          </label>
        ))}
      </fieldset>
    </aside>
  );
}

export function Listing({ title, trail, scope = null, only = null, intro = null, emptyCopy, emptyExtra = null, banner = null }) {
  const { status, tree, views } = useFashionCatalogue();
  const [params, setParams] = useSearchParams();
  const state = useMemo(() => readFashionUrlState(params), [params]);
  const paging = useShowMore(Number.MAX_SAFE_INTEGER, `${params.toString()}|${title}`);
  const [panel, setPanel] = useState(false);
  useEffect(() => { if (!panel) return undefined; const onKey = (e) => { if (e.key === 'Escape') setPanel(false); }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [panel]);

  const pool = only ? views.filter(only) : views;
  const inScope = scope ? pool.filter((v) => v.category_id && scope.has(v.category_id)) : pool;
  const options = useMemo(() => filterOptions(inScope), [inScope]);
  const results = applyListing(pool, state, scope);
  const patch = (p) => setParams(updateFashionUrlState(params, p));
  const clear = () => setParams(updateFashionUrlState(params, { price: null, sizes: [], colours: [], brands: [], discount: null, rating: null }));
  const count = activeFilterCount(state);

  return (
    <div className="fs-listing">
      <CategoryChips onFilters={() => setPanel((v) => !v)} filterCount={count} />
      <Breadcrumb trail={trail} />
      {banner}
      {intro}
      <div className="fs-listing__bar">
        {banner ? null : <h1 className="fs-listing__h serif">{title}</h1>}
        <p className="fs-listing__count" role="status">{status === 'loading' ? 'Loading…' : `${results.length} ${results.length === 1 ? 'product' : 'products'}`}</p>
        <div className="fs-listing__tools">
          <label className="fs-sort">
            <span>Sort by:</span>
            <select value={state.sort} onChange={(e) => patch({ sort: e.target.value })} aria-label="Sort">
              {FASHION_SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
            <Icon name="chevronDown" size={15} />
          </label>
          <div className="fs-view" role="group" aria-label="Layout">
            <button type="button" className={state.view === 'grid' ? 'is-on' : ''} aria-pressed={state.view === 'grid'} aria-label="Grid view" onClick={() => patch({ view: 'grid' })}><Icon name="grid" size={18} /></button>
            <button type="button" className={state.view === 'list' ? 'is-on' : ''} aria-pressed={state.view === 'list'} aria-label="List view" onClick={() => patch({ view: 'list' })}><Icon name="menu" size={18} /></button>
          </div>
        </div>
      </div>
      <div className={`fs-listing__body${panel ? ' has-panel' : ''}`}>
        {panel && <button type="button" className="fs-filters__scrim" aria-label="Close filters" onClick={() => setPanel(false)} />}
        <FilterPanel state={state} options={options} onPatch={patch} onClear={clear} onClose={() => setPanel(false)} />
        <div className="fs-listing__results">
          {results.length === 0 ? (
            status === 'loading' ? <SkeletonGrid count={8} label="Loading the catalogue…" /> : <div className="fs-empty">
              <p>{count > 0 ? 'Nothing matches these filters.' : emptyCopy}</p>
              {count > 0 && <button type="button" className="fs-btn" onClick={clear}>Clear filters</button>}
              {status !== 'loading' && count === 0 && emptyExtra}
            </div>
          ) : (
            <>
            <div className={`fs-grid${state.view === 'list' ? ' fs-grid--list' : ''}`}>
              {results.slice(0, paging.shown).map((v, i) => <FashionProductCard key={v.id} view={v} layout={state.view} mediaLoading={i < 2 ? 'eager' : 'lazy'} />)}
            </div>
            <LoadMore shown={Math.min(paging.shown, results.length)} total={results.length} onMore={paging.more} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ---- /fashion/c/<slug> --------------------------------------------------------
export default function FashionCategory() {
  const { slug } = useParams();
  const { status, tree, views } = useFashionCatalogue();
  const node = resolveCategory(tree, slug);
  if (!node) {
    return (
      <div className="fs-listing">
        <CategoryChips />
        <Breadcrumb trail={[{ name: 'Fashion', href: '/fashion' }, { name: 'Not found' }]} />
        <div className="fs-empty">
          <p>{status === 'loading' ? 'Loading the catalogue…' : `There is no “${slug}” category in the fashion store.`}</p>
          <Link to="/fashion" className="fs-btn">Back to fashion</Link>
        </div>
      </div>
    );
  }
  const children = tree.children(node.id).filter((c) => c.is_active);
  const intro = children.length > 0 ? (
    <nav className="fs-subcats" aria-label={`Shop ${node.name}`}>
      {children.map((c) => <Link key={c.id} to={categoryHref(c)} className="fs-subcat">{c.name}</Link>)}
    </nav>
  ) : null;
  // The category's banner (2026-11-13 redesign): its own picture, else its first product's.
  const scope = categoryScope(tree, node);
  const inScope = views.filter((v) => v.category_id && scope.has(v.category_id));
  const bannerImage = node.image_url || inScope.find((v) => v.image)?.image || null;
  const parent = tree.ancestors(node.id).slice(-2, -1)[0];
  // A category with its own film (Weavers Villa's, 2026-11-13: "product videos") plays it in the banner, muted.
  const film = WEAVERS_FILMS.find((f) => f.href === `/fashion/c/${node.slug}`) || null;
  const stillOnly = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const banner = (
    <header className={`fs-catbanner${bannerImage ? '' : ' fs-catbanner--plain'}`}>
      {film ? <video className="fs-catbanner__img" src={film.video} poster={film.poster} autoPlay={!stillOnly} muted loop playsInline preload="metadata" aria-hidden="true" />
        : bannerImage && <img className="fs-catbanner__img" src={bannerImage} alt="" width="1200" height="500" decoding="async" />}
      {(film || bannerImage) && <Immersive />}
      <div className="fs-catbanner__copy">
        <p className="fs-catbanner__eyebrow">{parent ? parent.name : 'Fashion'}</p>
        <h1 className="fs-listing__h serif fs-catbanner__h">{node.name}</h1>
        {node.tagline ? <p className="fs-catbanner__tag">{node.tagline}</p> : null}
        {inScope.length > 0 && <p className="fs-catbanner__count">{inScope.length} {inScope.length === 1 ? 'style' : 'styles'}</p>}
      </div>
    </header>
  );
  return (
    <Listing
      title={node.name}
      trail={breadcrumbFor(tree, node)}
      scope={scope}
      banner={banner}
      intro={intro}
      emptyCopy={`No styles in ${node.name} yet — they appear here as they go live.`}
    />
  );
}

// ---- /fashion/search ----------------------------------------------------------
export function FashionSearch() {
  const [params] = useSearchParams();
  const q = (params.get('q') || '').trim();
  const { views, tree } = useFashionCatalogue();
  // Nothing found: offer the corrected spelling, when it finds styles by the page's own rule (matchesFilters).
  const fix = useMemo(() => {
    if (q.length < 3 || !views.length) return '';
    const hits = (s) => { const t = s.toLowerCase(); return views.some((v) => `${v.name} ${v.brand} ${v.description}`.toLowerCase().includes(t)); };
    return didYouMean(views, q, (v) => [v.name, v.brand, tree.byId.get(v.category_id)?.name], hits);
  }, [q, views, tree]);
  return (
    <Listing
      intro={fix ? <DidYouMean fix={fix} href={`/fashion/search?q=${encodeURIComponent(fix)}`} className="hx-dym--page" /> : null}
      title={q ? `Results for “${q}”` : 'All fashion'}
      trail={[{ name: 'Fashion', href: '/fashion' }, { name: q ? 'Search' : 'All styles' }]}
      emptyCopy={q ? `Nothing found for “${q}”. Try another word, or browse a category.` : 'The fashion store is being stocked — styles appear here as they go live.'}
      emptyExtra={q ? <><FindForMe q={q} /><RequestProduct q={q} store="fashion" /></> : null}
    />
  );
}

// ---- /fashion/wishlist --------------------------------------------------------
export function FashionWishlistPage() {
  const wish = useFashionWishlist();
  const set = new Set(wish.ids);
  const { views } = useFashionCatalogue();
  const saved = views.filter((v) => set.has(v.id)).map((v) => ({ key: `fs-${v.id}`, name: v.name, price: v.price, href: `/fashion/p/${v.slug}`, image: v.image }));
  return (
    <Listing
      title="Your fashion wishlist"
      trail={[{ name: 'Fashion', href: '/fashion' }, { name: 'Wishlist' }]}
      only={(v) => set.has(v.id)}
      intro={saved.length ? <><PriceDrops items={saved} /><ShareList items={saved} heading="My Fashion wishlist on SORA LIFESTYLE" /></> : null}
      emptyCopy="Nothing saved yet — tap the heart on any style to keep it here."
    />
  );
}
