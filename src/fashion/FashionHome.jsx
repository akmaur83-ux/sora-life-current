import { useEffect, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { categoryHref, sortViews, topBrands } from '../lib/fashion.js';
import { useFashionCatalogue } from './FashionCatalogue.jsx';
import { CategoryChips } from './FashionLayout.jsx';
import FashionProductCard from './FashionProductCard.jsx';
import RecentlyViewedHome from '../components/RecentlyViewedHome.jsx';
import BudgetChips from '../components/BudgetChips.jsx';
import { WeddingStrip } from './WeddingEdit.jsx';
import { EditStrips } from './FashionEdit.jsx';
import ShopByOccasion from '../components/ShopByOccasion.jsx';
import { ShopByColour, ShopByFabric, LastChance } from '../components/ShopExtras.jsx';
import OfferBanner from '../components/OfferBanner.jsx';
import { BagReminder } from '../components/HomeExtras.jsx';
import { TajLeatherPosters, TajLeatherRange } from '../components/TajLeather.jsx';
import { DiamondLeatherRange } from '../components/DiamondLeather.jsx';
import { AnsariPosters, AnsariRange } from '../components/AnsariFashion.jsx';
import { HERO_IMAGE, circleArt, cardArt } from './fashionArt.js';
import { getHomepageSnapshot, subscribeHomepage } from '../lib/settings.js';
import { DEFAULT_FASHION_STOREFRONT, normalizeFashionStorefront } from '../lib/storefrontCustomization.js';
import { useStorefrontSection } from '../lib/storefrontSections.js';
import WinterDeals from '../components/WinterDeals.jsx';
import LoadMore, { useRememberedShowMore } from '../components/LoadMore.jsx';
import SkeletonGrid from '../components/Skeleton.jsx';
import { smallPhoto, cardWidth } from '../lib/productImageVariants.js';

// ============================================================
// /fashion — circular category tiles, the benefits strip, the hero (image
// slot left for the supplied artwork), Shop by Category, Top Brands, and
// the product grid. Every list is the live catalogue; a section with
// nothing to show says so rather than inventing tiles.
// ============================================================

export const HERO = {
  ...DEFAULT_FASHION_STOREFRONT.hero,
  sub: DEFAULT_FASHION_STOREFRONT.hero.subtitle,
  cta: DEFAULT_FASHION_STOREFRONT.hero.ctaLabel,
  href: DEFAULT_FASHION_STOREFRONT.hero.ctaLink,
  image: HERO_IMAGE,
};

function CategoryTiles({ tree }) {
  const clothing = tree.roots.find((r) => r.slug === 'clothing');
  const tiles = [...(clothing ? tree.children(clothing.id) : []), ...tree.roots.filter((r) => r !== clothing)].filter((c) => c.is_active);
  if (tiles.length === 0) return null;
  return (
    <nav className="fs-tiles" aria-label="Shop by">
      {tiles.map((c) => (
        <Link key={c.id} to={['men', 'women'].includes(c.slug) ? `/fashion/${c.slug}` : categoryHref(c)} className="fs-tile">
          <span className="fs-tile__img">{circleArt(c) ? <img src={smallPhoto(circleArt(c), 120)} alt="" loading="lazy" decoding="async" width="200" height="200" /> : <b aria-hidden="true">{c.name.slice(0, 1)}</b>}</span>
          <span className="fs-tile__name">{c.name}</span>
        </Link>
      ))}
    </nav>
  );
}

const BENEFITS = [
  ['truck', 'Free standard', 'delivery*'],
  ['card', 'UPI & cards', 'at checkout'],
  ['package', 'Cash on', 'delivery'],
  ['tag', 'Coupons', '& offers'],
];
/** The benefits strip — the admin's (Storefronts → Fashion → strips); this is its built-in content. */
export const BENEFITS_STRIP = Object.freeze({
  hidden: false, signIn: 'Sign in', signInText: 'for exclusive benefits', account: 'Your account', accountText: 'orders & addresses',
  items: BENEFITS.map(([icon, line1, line2]) => ({ hidden: false, icon, line1, line2 })),
});
function Benefits() {
  const { session } = useCustomerAuth();
  const strip = useStorefrontSection('fashion', 'strips.benefits', BENEFITS_STRIP);
  if (strip.hidden) return null;
  return (
    <section className="fs-benefits" aria-label="Benefits">
      <Link to="/account" className="fs-benefits__signin">
        <Icon name="gift" size={30} />
        <span>{session ? <><strong>{strip.account}</strong> {strip.accountText}</> : <><strong>{strip.signIn}</strong> {strip.signInText}</>}</span>
        <Icon name="chevronRight" size={18} />
      </Link>
      <ul className="fs-benefits__list">
        {strip.items.filter((item) => !item.hidden).map((item) => <li key={item.line1}><Icon name={item.icon} size={26} /><span>{item.line1}<br />{item.line2}</span></li>)}
      </ul>
    </section>
  );
}

function Hero({ config }) {
  const hero = config || HERO;
  return (
    <section className={`fs-hero${hero.image ? ' has-image' : ''}`} aria-labelledby="fs-hero-h">
      <div className="fs-hero__txt">
        <p className="fs-hero__eyebrow">{hero.eyebrow}</p>
        <h1 className="fs-hero__h serif" id="fs-hero-h">{hero.title}</h1>
        <p className="fs-hero__sub">{hero.subtitle || hero.sub}</p>
        <Link to={hero.ctaLink || hero.href} className="fs-hero__cta">{hero.ctaLabel || hero.cta} <Icon name="arrowRight" size={17} /></Link>
        <p className="fs-hero__note serif">{hero.note}</p>
      </div>
      <div className="fs-hero__art" aria-hidden="true">
        {hero.image ? <img src={hero.image} alt="" width="1600" height="900" decoding="async" fetchpriority="high" /> : (
          <div className="fs-hero__slot">
            <p className="serif">Good Style<br />Brighter Days</p>
            <span className="fs-hero__words"><span>Wear</span><span>Live</span><span>Explore</span><span>Belong</span></span>
          </div>
        )}
      </div>
    </section>
  );
}

function ShopByCategory({ tree, copy }) {
  const roots = tree.roots.filter((r) => r.is_active).slice(0, 4);
  if (roots.length === 0) return null;
  return (
    <section className="fs-sec" aria-labelledby="fs-cats-h">
      <header className="fs-sec__head">
        <h2 className="fs-sec__h serif" id="fs-cats-h">{copy.categoriesTitle}</h2>
        {tree.roots[0] && <Link to={categoryHref(tree.roots[0])} className="fs-sec__link">{copy.categoriesCta} <Icon name="chevronRight" size={16} /></Link>}
      </header>
      <div className="fs-catcards">
        {roots.map((c) => (
          <Link key={c.id} to={categoryHref(c)} className="fs-catcard">
            <span className="fs-catcard__img">{cardArt(c) ? <img src={smallPhoto(cardArt(c), cardWidth())} alt="" loading="lazy" decoding="async" width="480" height="360" /> : <b aria-hidden="true">{c.name.slice(0, 1)}</b>}</span>
            <span className="fs-catcard__body">
              <strong>{c.name}</strong>
              {c.tagline && <em>{c.tagline}</em>}
              <i className="fs-catcard__go" aria-hidden="true"><Icon name="chevronRight" size={16} /></i>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function TopBrands({ views, copy }) {
  const brands = topBrands(views, 6);
  if (brands.length === 0) return null;
  return (
    <section className="fs-sec fs-brands" aria-labelledby="fs-brands-h">
      <header className="fs-sec__head">
        <h2 className="fs-sec__h serif" id="fs-brands-h">{copy.brandsTitle}</h2>
        <Link to="/fashion/search" className="fs-sec__link">{copy.brandsCta} <Icon name="chevronRight" size={16} /></Link>
      </header>
      <div className="fs-brands__row">
        {brands.map((b) => (
          <Link key={b.name} to={`/fashion/search?brand=${encodeURIComponent(b.name)}`} className="fs-brandcard">
            <span className="fs-brandcard__logo serif">{b.name}</span>
            <span className="fs-brandcard__meta">{b.products} {b.products === 1 ? 'style' : 'styles'}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export default function FashionHome() {
  const { status, tree, views } = useFashionCatalogue();
  const homepage = useSyncExternalStore(subscribeHomepage, getHomepageSnapshot, getHomepageSnapshot);
  const config = normalizeFashionStorefront(homepage.fashion_storefront);
  const grid = sortViews(views, 'featured');
  // Speed (2026-11-21): the whole catalogue (~2,100 styles, 27,000 elements) was drawn here at once.
  const paging = useRememberedShowMore(grid.length, '/fashion#grid');
  // The winter band from the very top (owner, 2026-12-07: "yeh bhi bilkul uper se kro shuru"): the store bar
  // and the header take the band's blue, so the band reads as starting at the top of the screen (sora-ds.css).
  // November to February in India, as the band itself (winterDeals.js isWinterSeason).
  const winterTop = [11, 12, 1, 2].includes(Number(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata', month: 'numeric' })));
  useEffect(() => {
    if (!winterTop) return undefined;
    document.documentElement.classList.add('fs-wintertop');
    return () => document.documentElement.classList.remove('fs-wintertop');
  }, [winterTop]);
  return (
    <div className="fs-home">
      {/* The page's one main heading, for search engines and screen readers; the winter band is a section. */}
      <h1 className="sr-only">SORA Fashion: leather, shawls, ethnic and everyday wear</h1>
      {/* Winter deals first (owner, 2026-12-07: "winter deals sabse uper dikhni chahiye uske uper jo bhi hai
          usko hta do"): the hero banner is gone from the top, the category chips sit under the band. */}
      <WinterDeals />
      <CategoryChips />
      {/* Taj Leather (partner, 2026-11-11): their campaign posters right under the hero (TajLeather.jsx). */}
      <TajLeatherPosters />
      {/* Ansari Fashion (partner, 2026-11-13): their category posters (AnsariFashion.jsx). */}
      <AnsariPosters />
      <BagReminder wrap="fs-sec" />
      <OfferBanner wrap="fs-sec" />
      {/* This visitor's recently viewed fashion products (2+; this browser only). */}
      <RecentlyViewedHome prefix="fs-" />
      <BudgetChips base="/fashion/search" wrap="fs-sec" />
      {/* The Wedding & Festive edit (WeddingEdit.jsx, 2026-11-13). */}
      <WeddingStrip />
      {/* The Winter and Leather edits (round 12, 2026-11-20). */}
      <EditStrips />
      {/* Shop by occasion (round 14, 2026-11-20). */}
      <ShopByOccasion className="fs-sec" />
      {/* Colour swatches and the pieces almost gone (ShopExtras.jsx, 2026-11-13). */}
      <ShopByColour />
      {/* Shop by fabric & craft (round 16, 2026-11-20): the makers' own words, live counts (ShopExtras.jsx). */}
      <ShopByFabric views={views} />
      <LastChance wrap="fs-sec" />
      <CategoryTiles tree={tree} />
      <TajLeatherRange />
      {/* Diamond Leather (partner, 2026-11-16): their men's jackets (DiamondLeather.jsx). */}
      <DiamondLeatherRange />
      <AnsariRange />
      <Benefits />
      <ShopByCategory tree={tree} copy={config.sections} />
      <TopBrands views={views} copy={config.sections} />
      <section className="fs-sec" aria-labelledby="fs-grid-h">
        <header className="fs-sec__head">
          <h2 className="fs-sec__h serif" id="fs-grid-h">{config.sections.productsTitle}</h2>
          <span className="fs-sec__count">{grid.length} {grid.length === 1 ? 'style' : 'styles'}</span>
        </header>
        {grid.length === 0 && status === 'loading' ? (
          <SkeletonGrid count={6} label="Loading the catalogue…" />
        ) : grid.length === 0 ? (
          <p className="fs-empty">{status === 'loading' ? 'Loading the catalogue…' : status === 'error' ? 'The fashion catalogue could not be loaded. Please try again shortly.' : 'The fashion store is being stocked — styles appear here as they go live.'}</p>
        ) : (
          <>
            <div className="fs-grid">
              {grid.slice(0, paging.shown).map((v, i) => <FashionProductCard key={v.id} view={v} mediaLoading={i < 2 ? 'eager' : 'lazy'} />)}
            </div>
            <LoadMore shown={paging.shown} total={grid.length} onMore={paging.more} />
          </>
        )}
      </section>
    </div>
  );
}
