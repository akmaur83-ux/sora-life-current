import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { FEATURED, HOMELIVING_SECTIONS, categoryHref, useHomeLivingCatalogue } from '../data/homelivingHomepage.js';
import { useStorefrontSection, positionAttr } from '../lib/storefrontSections.js';
import HomeLivingProductCard from './HomeLivingProductCard.jsx';
import { BottomNav, DeliveryRow, SearchBar } from './HomeLivingLayout.jsx';
import RecentlyViewedHome from '../components/RecentlyViewedHome.jsx';
import BudgetChips from '../components/BudgetChips.jsx';
import OfferBanner from '../components/OfferBanner.jsx';
import { BagReminder } from '../components/HomeExtras.jsx';
import SkeletonGrid from '../components/Skeleton.jsx';
import { smallPhoto } from '../lib/productImageVariants.js';

// ============================================================
// /homeliving — the hero (to the top of the page, the shell's header floats
// over it), then the nav strip, the delivery row and the search bar the
// shell hands this page, the trust band, the category circles, the
// featured row, and the promo strip, in that order. Every word on the page
// is HTML text; the photographs are backgrounds and product shots only.
// The categories and products are the live catalogue (catalogue_* where
// store = 'homeliving', via useHomeLivingCatalogue); the hero, trust, promo
// and copy come from src/data/homelivingHomepage.js — nothing here is
// hardcoded. A section with nothing to show says so rather than inventing
// tiles.
// ============================================================

export const AUTOPLAY_MS = 6000;

/** Below this the hero shows the 4:5 portrait; from it up, the 3:2 landscape. */
export const HERO_TALL_MEDIA = '(max-width: 767px)';

// Every section is the admin's (Storefronts → Home & Living), read over its built-in content
// (HOMELIVING_SECTIONS); a hidden one is left out.
const visible = (entry) => !entry.hidden;
/** The hero as the carousel's one slide. */
export const heroSlideOf = (h) => ({ id: h.id, image: { wide: h.picture.desktop, tall: h.picture.phone }, eyebrow: h.eyebrow, headline: h.headline, sub: h.sub, cta: h.cta, href: h.link, note: h.note, colour: h.picture.colour, position: h.position });
/** A slide's wash colour (only when the admin set one with its photograph) and its copy position. */
const slideLook = (s) => ({ ...positionAttr(s.position), ...(s.colour ? { 'data-tone': '', style: { '--sf-tone': s.colour } } : {}) });

/**
 * Full-width carousel. Autoplays only when there is more than one slide,
 * pauses on hover and focus, and never moves under prefers-reduced-motion.
 * The track slides on transform only. Each slide is a <picture> the
 * browser resolves — the portrait below 768px, the landscape from it — and
 * the copy sits on the bare wall: left on the landscape, upper-left on the
 * portrait, clear of the furnishings, over a wash light enough that the
 * wall still reads as wall.
 */
export function HeroCarousel({ slides: given, autoplayMs = AUTOPLAY_MS }) {
  const hero = useStorefrontSection('homeliving', 'hero', HOMELIVING_SECTIONS.hero);
  const slides = given || (hero.hidden ? [] : [heroSlideOf(hero)]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useRef(false);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { reduced.current = mq.matches; };
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);
  useEffect(() => {
    if (slides.length < 2 || paused) return undefined;
    const t = setInterval(() => { if (!reduced.current) setIndex((i) => (i + 1) % slides.length); }, autoplayMs);
    return () => clearInterval(t);
  }, [slides.length, paused, autoplayMs]);
  if (slides.length === 0) return null;
  return (
    <section className="hl-hero" aria-roledescription="carousel" aria-label="Featured"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="hl-hero__track" style={{ transform: `translateX(-${index * 100}%)` }}>
        {slides.map((s, i) => (
          <article key={s.id} className={`hl-hero__slide${i === index ? ' is-on' : ''}`} {...slideLook(s)} aria-hidden={i !== index} aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}`}>
            <picture>
              <source media={HERO_TALL_MEDIA} srcSet={s.image.tall} />
              <img className="hl-hero__img" src={s.image.wide} alt="" width="1536" height="1024" decoding="async" fetchpriority={i === 0 ? 'high' : 'auto'} loading={i === 0 ? 'eager' : 'lazy'} />
            </picture>
            <div className="hl-wrap hl-hero__inner">
              <div className="hl-hero__txt">
                {s.eyebrow && <p className="hl-hero__eyebrow">{s.eyebrow}</p>}
                <h1 className="hl-hero__h serif">{s.headline}</h1>
                <p className="hl-hero__sub">{s.sub}</p>
                <Link to={s.href} className="hl-cta" tabIndex={i === index ? 0 : -1}>{s.cta} <Icon name="arrowRight" size={17} /></Link>
                {s.note && <p className="hl-hero__note serif" aria-hidden="true">{s.note}</p>}
              </div>
            </div>
          </article>
        ))}
      </div>
      {slides.length > 1 && (
        <div className="hl-hero__dots" role="tablist" aria-label="Choose slide">
          {slides.map((s, i) => (
            <button key={s.id} type="button" role="tab" aria-selected={i === index} aria-label={`Slide ${i + 1}`} className={`hl-hero__dot${i === index ? ' is-on' : ''}`} onClick={() => setIndex(i)} />
          ))}
        </div>
      )}
    </section>
  );
}

/** One quiet row under the hero: a small icon, the label, the sub-label; it scrolls sideways on a phone if it will not fit. */
function TrustStrip() {
  const trust = useStorefrontSection('homeliving', 'trust', HOMELIVING_SECTIONS.trust);
  if (trust.hidden) return null;
  return (
    <div className="hl-wrap">
      <ul className="hl-trust" aria-label="Why shop with us">
        {trust.items.filter(visible).map((t) => (
          <li key={t.title}>
            <span className="hl-trust__icon"><Icon name={t.icon} size={18} /></span>
            <span className="hl-trust__txt"><strong>{t.title}</strong><em>{t.sub}</em></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Six circles in a row; a scroller on a phone. The scroller tells you it
 * scrolls: tiles snap so a swipe leaves whole circles, the right edge fades
 * into the page instead of cutting a label mid-word, and a round chevron
 * over the fade scrolls a page at a time — both gone once the end is in
 * view. The measurement runs on scroll and resize; the server renders the
 * row as not-at-end, the way a phone first sees it.
 */
function CategoryCircles({ categories }) {
  const section = useStorefrontSection('homeliving', 'categories', HOMELIVING_SECTIONS.categories);
  const track = useRef(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const start = el.scrollLeft <= 1;
    const end = el.scrollWidth - el.clientWidth - el.scrollLeft <= 1;
    setEdge((e) => (e.start === start && e.end === end ? e : { start, end }));
  }, []);
  useEffect(() => {
    measure();
    if (typeof window === 'undefined') return undefined;
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure, categories.length]);
  const more = () => {
    const el = track.current;
    if (!el) return;
    const reduced = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: Math.round(el.clientWidth * 0.8), behavior: reduced ? 'auto' : 'smooth' });
  };
  if (categories.length === 0 || section.hidden) return null;
  return (
    <section className="hl-wrap hl-sec hl-cats" aria-labelledby="hl-cats-h">
      <header className="hl-sec__head hl-cats__head">
        <div>
          <p className="hl-eyebrow">{section.eyebrow}</p>
          <h2 className="hl-sec__h hl-sec__h--rule serif" id="hl-cats-h">{section.title}</h2>
        </div>
        <Link to={section.link} className="hl-sec__link">{section.more} <Icon name="arrowRight" size={16} /></Link>
      </header>
      <div className={`hl-circles__scroller${edge.start ? ' is-start' : ''}${edge.end ? ' is-end' : ''}`}>
        <nav className="hl-circles" aria-label="Shop by category" ref={track} onScroll={measure}>
          {categories.map((c) => (
            <Link key={c.id} to={categoryHref(c)} className="hl-circle">
              <span className="hl-circle__img">{c.image_url ? <img src={smallPhoto(c.image_url, 120)} alt="" loading="lazy" decoding="async" width="200" height="200" /> : <b aria-hidden="true">{c.name.slice(0, 1)}</b>}</span>
              <span className="hl-circle__name">{c.name}</span>
            </Link>
          ))}
        </nav>
        <button type="button" className="hl-circles__more" aria-label="Scroll to more categories" tabIndex={edge.end ? -1 : 0} aria-hidden={edge.end} onClick={more}><Icon name="chevronRight" size={20} /></button>
      </div>
    </section>
  );
}

function FeaturedRow({ products, status }) {
  const { hidden, title, sub, more, link } = useStorefrontSection('homeliving', 'featured', HOMELIVING_SECTIONS.featured);
  const row = products.slice(0, FEATURED.limit);
  if (hidden) return null;
  return (
    <section className="hl-wrap hl-sec" aria-labelledby="hl-featured-h">
      <header className="hl-sec__head">
        <div><h2 className="hl-sec__h serif" id="hl-featured-h">{title}</h2>{sub && <p className="hl-sec__sub">{sub}</p>}</div>
        <Link to={link} className="hl-sec__link">{more} <Icon name="arrowRight" size={16} /></Link>
      </header>
      {row.length === 0 && status === 'loading' ? (
        <SkeletonGrid count={4} label="Loading the catalogue…" className="hl-skel-row" />
      ) : row.length === 0 ? (
        <p className="hl-empty">{status === 'loading' ? 'Loading the catalogue…' : status === 'error' ? 'The Home & Living catalogue could not be loaded. Please try again shortly.' : 'The Home & Living store is being stocked — products appear here as they go live.'}</p>
      ) : (
        <div className="hl-row">
          {row.map((p, i) => <HomeLivingProductCard key={p.id} product={p} mediaLoading={i < 2 ? 'eager' : 'lazy'} />)}
        </div>
      )}
    </section>
  );
}

function PromoStrip() {
  const promo = useStorefrontSection('homeliving', 'promo', HOMELIVING_SECTIONS.promo);
  if (promo.hidden) return null;
  const { colour, phone, desktop } = promo.picture;
  const img = <img src={desktop} alt="" loading="lazy" decoding="async" width="1200" height="400" />;
  return (
    <section className="hl-promo" {...(colour ? { 'data-tone': '', style: { '--sf-tone': colour } } : {})} aria-labelledby="hl-promo-h">
      <div className="hl-promo__art" aria-hidden="true">{phone !== desktop ? <picture><source media={HERO_TALL_MEDIA} srcSet={phone} />{img}</picture> : img}</div>
      <div className="hl-wrap hl-promo__inner">
        <div className="hl-promo__txt">
          <p className="hl-eyebrow">{promo.eyebrow}</p>
          <h2 className="hl-promo__h serif" id="hl-promo-h">{promo.headline}</h2>
          <p className="hl-promo__sub">{promo.sub}</p>
          <Link to={promo.link} className="hl-cta">{promo.cta} <Icon name="arrowRight" size={16} /></Link>
        </div>
        <ul className="hl-promo__badges" aria-label="Why it matters">
          {promo.badges.filter(visible).map((b) => <li key={b.title}><span className="hl-trust__icon"><Icon name={b.icon} size={22} /></span><span>{b.title}</span></li>)}
        </ul>
      </div>
    </section>
  );
}

export default function HomeLivingHome() {
  const { status, categories, products } = useHomeLivingCatalogue();
  return (
    <div className="hl-home">
      <HeroCarousel />
      {/* The shell's nav strip, delivery row and search bar — under the photograph, not above it. */}
      <BottomNav />
      <div className="hl-tools"><DeliveryRow /><SearchBar /></div>
      <TrustStrip />
      <BagReminder wrap="hl-wrap" />
      <OfferBanner wrap="hl-wrap" />
      <CategoryCircles categories={categories} />
      <FeaturedRow products={products} status={status} />
      {/* The Bedroom edit (round 17, 2026-11-20). */}
      <div className="hl-wrap"><Link to="/homeliving/bedroom" className="hx-wedstrip sora-bedstrip">
        <span><em>Home &amp; Living</em><b>The Bedroom edit</b><i>Beds, bedding and rugs, in one place</i></span>
        <span className="hx-wedstrip__go">Explore <Icon name="arrowRight" size={16} /></span>
      </Link></div>
      <RecentlyViewedHome prefix="hl-" />
      <BudgetChips base="/homeliving/search" wrap="hl-wrap" />
      <PromoStrip />
    </div>
  );
}
