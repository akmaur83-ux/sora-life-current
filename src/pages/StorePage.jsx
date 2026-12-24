import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { BrandMark } from '../components/Logo.jsx';
import Toasts from '../components/Toasts.jsx';
import MobileCartSummary from '../components/MobileCartSummary.jsx';
import ShopView, { GoodCard } from '../components/shop/ShopView.jsx';
import ShopChirpy from '../components/shop/ShopChirpy.jsx';
import { useStore } from '../lib/store.jsx';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { usePageMeta } from '../lib/pageMeta.js';
import { loadDeferredStyles } from '../lib/deferredStyles.js';
import { loadShopFont, normalizeDesign, shopVars } from '../lib/shopDesign.js';
import { myShop, shopHome, shopBrowse, shopItem, countGood, countVisit, mediaUrl } from '../lib/shopApi.js';
import { ShopScope, insideShop, shopPath } from '../lib/shopScope.jsx';
import { FashionCatalogueProvider } from '../fashion/FashionCatalogue.jsx';
import FashionProductPage from '../fashion/FashionProductPage.jsx';
import HomeLivingProductPage from '../homeliving/HomeLivingProductPage.jsx';
import Product from './Product.jsx';

// ============================================================
// /s/:store and /s/:store/p/:kind/:slug — a SORA store (0074, owner 2026-12-22). A shared store link and a shared product
// link both open inside the store and stay there: every SORA product link tapped in here opens in the store. The product
// pages are SORA's own three, told the store and its price (lib/shopScope.jsx). The cart, checkout, delivery and returns
// are SORA's; the server prices a store line again from the live store.
// ============================================================
const cache = new Map(); // store link → shop_home, for this visit
const KINDS = { w: Product, f: FashionProductPage, h: HomeLivingProductPage };

async function shareLink(title, url, toast) {
  try { if (navigator.share) { await navigator.share({ title, url }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { /* nothing to copy to */ }
}

function Bar({ store, inside }) {
  const { cartCount, toast } = useStore(); const nav = useNavigate(); const [q, setQ] = useState(null);
  const find = (e) => { e.preventDefault(); const t = String(q || '').trim(); setQ(null); nav(`${shopPath(store.slug)}${t ? `?q=${encodeURIComponent(t)}` : ''}#everything`); };
  return (
    <div className="shbar">
      <div className="shbar__in">
        {inside ? <Link to={shopPath(store.slug)} className="shbar__ic" aria-label={`Back to ${store.title}`}><Icon name="chevronLeft" size={21} /></Link> : <Link to="/" className="shbar__mark" aria-label="SORA LIFESTYLE home"><BrandMark /></Link>}
        {q == null ? <Link to={shopPath(store.slug)} className="shbar__name">{store.title}</Link>
          : <form className="shbar__q" onSubmit={find}><input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => { if (!q) setQ(null); }} placeholder="Search this store" aria-label="Search this store" /></form>}
        <button type="button" className="shbar__ic" aria-label="Search this store" onClick={(e) => (q == null ? setQ('') : find(e))}><Icon name="search" size={20} /></button>
        <button type="button" className="shbar__ic" aria-label="Share" onClick={() => shareLink(store.title, window.location.href.split('#')[0], toast)}><Icon name="share" size={20} /></button>
        <Link to="/cart" className="shbar__ic" aria-label={`Cart${cartCount ? `, ${cartCount} items` : ''}`}><Icon name="bag" size={21} />{cartCount > 0 && <i>{cartCount}</i>}</Link>
      </div>
    </div>
  );
}

/** Shown only to the store's owner, on their own store: the way back to changing it. */
function OwnerStrip({ slug }) {
  const { user } = useCustomerAuth(); const [mine, setMine] = useState(false);
  useEffect(() => { setMine(false); if (!user) return undefined; let on = true; myShop().then((r) => { if (on) setMine(r?.store?.slug === slug); }); return () => { on = false; }; }, [user?.id, slug]); // eslint-disable-line react-hooks/exhaustive-deps
  return mine ? <nav className="shown" aria-label="Your store"><b>Your store</b><Link to="/stores/my/design"><Icon name="sparkle" size={16} /> Customise</Link><Link to="/stores/my/products"><Icon name="plus" size={16} /> Products</Link><Link to="/stores/my"><Icon name="home" size={16} /> Desk</Link></nav> : null;
}

function Item({ d, kind }) {
  const { slug } = useParams(); const { store } = d; const [it, setIt] = useState(undefined); const [more, setMore] = useState([]);
  useEffect(() => { let on = true; setIt(undefined); setMore([]); shopItem(store.slug, kind, slug).then((r) => { if (!on) return; setIt(r?.ok ? r.item : null); if (r?.ok) countGood(store.slug, 'view', kind, slug); shopBrowse(store.slug, r?.ok ? { category: r.item.category } : {}).then((b) => { if (on && b?.ok) setMore(b.items.filter((g) => g.slug !== slug && g.in_stock).slice(0, 8)); }); }); return () => { on = false; }; }, [store.slug, kind, slug]);
  const scope = useMemo(() => (it ? { slug: store.slug, title: store.title, owner: store.owner, add: Number(it.add) || 0 } : null), [it, store]);
  const Page = KINDS[kind];
  if (it === undefined) return <div className="shwait" role="status">Opening…</div>;
  if (!it || !Page) return <div className="shmiss"><h1>That isn’t in this store any more</h1><p>It may have sold out, or {store.owner} has moved it.</p><Link className="shb" to={shopPath(store.slug)}>See what’s in store</Link></div>;
  const page = kind === 'f' ? <div className="fs"><main className="fs-main"><FashionCatalogueProvider><Page key={slug} /></FashionCatalogueProvider></main></div> : kind === 'h' ? <div className="hl"><main className="hl-main"><Page key={slug} /></main></div> : <main className="page-main"><Page key={slug} /></main>;
  return (
    <>
      <p className="shin"><b>{store.title}</b> SORA sells, packs and ships this. {store.owner} earns from it.</p>
      {it.note && it.note.length > 2 && <p className="shin shin--note">“{it.note}” <span>{store.owner}</span></p>}
      <ShopScope value={scope}><div className={`shpdp shpdp--${kind}`}>{page}</div></ShopScope>
      {more.length > 0 && <div className="sh sh--more"><section className="shs"><header className="shs__head"><h2>More from {store.title}</h2></header><div className="shrow">{more.map((g) => <GoodCard key={g.ref} g={g} store={store} />)}</div></section></div>}
    </>
  );
}

export default function StorePage() {
  const { store: link = '', kind = null } = useParams(); const slug = link.toLowerCase();
  const [d, setD] = useState(() => cache.get(slug)); const [params, setParams] = useSearchParams(); const nav = useNavigate(); const { hash, key: step } = useLocation();
  useStore(); // drawn again when the catalogue arrives, so “Add to cart” appears on the cards
  useEffect(() => { loadDeferredStyles(); }, []);
  useEffect(() => { let on = true; setD(cache.get(slug)); shopHome(slug).then((r) => { if (!on) return; if (r?.ok) { cache.set(slug, r); countVisit(slug, step !== 'default'); setD(r); } else if (!cache.get(slug)) setD(r?.reason === 'server' ? { failed: true } : null); }); return () => { on = false; }; }, [slug]);
  const store = d?.store; const design = useMemo(() => normalizeDesign(store?.design, store), [store]);
  useEffect(() => { if (store) loadShopFont(design.font); }, [store, design.font]);
  usePageMeta(!kind ? { title: store ? `${store.title} · a SORA store by ${store.owner}` : 'SORA store', description: store?.tagline || 'A store on SORA LIFESTYLE.', path: `/s/${slug}`, image: store && design.cover ? mediaUrl(store.media?.[design.cover]) : undefined } : {}, [store?.title, kind]);
  const browse = useCallback((f) => shopBrowse(slug, f), [slug]);
  const filter = useMemo(() => ({ q: params.get('q') || null, category: params.get('c') || null, shelf: params.get('shelf') || null, max: Number(params.get('max')) || null, sort: params.get('sort') || 'picks' }), [params]);
  const setFilter = (f) => { const n = new URLSearchParams(); if (f.q) n.set('q', f.q); if (f.category) n.set('c', f.category); if (f.shelf) n.set('shelf', f.shelf); if (f.max) n.set('max', f.max); if (f.sort && f.sort !== 'picks') n.set('sort', f.sort); setParams(n, { replace: true, preventScrollReset: true }); };
  const landed = useRef(false); const [call, setCall] = useState(0);
  useEffect(() => { if (kind || !store || (landed.current && !hash) || !(hash === '#everything' || filter.q || filter.category || filter.shelf)) return; landed.current = true; window.setTimeout(() => document.getElementById('everything')?.scrollIntoView({ block: 'start' }), 120); }, [store, hash, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  // A SORA link tapped inside the store opens inside the store.
  const stay = (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; const a = e.target.closest?.('a[href]'); if (!a || a.target === '_blank' || a.closest('[data-leave]')) return;
    const to = insideShop(slug, a.getAttribute('href')); if (to) { e.preventDefault(); e.stopPropagation(); nav(to); }
  };
  if (d === undefined) return <div className="shwait shwait--full" role="status">Opening the store…</div>;
  if (!store) {
    return (
      <div className="shmiss shmiss--full"><BrandMark /><h1>{d?.failed ? 'The store didn’t load' : 'This store isn’t open'}</h1><p>{d?.failed ? 'Check your connection and try again.' : 'The link may be wrong, or the store is closed for now.'}</p>
        {d?.failed ? <button type="button" className="shb" onClick={() => window.location.reload()}>Try again</button> : <Link className="shb" to="/stores">See the stores that are open</Link>}<Link to="/">SORA LIFESTYLE home</Link></div>
    );
  }
  return (
    <div className="shop" style={shopVars(design)}>
      <Bar store={store} inside={!!kind} />
      <OwnerStrip slug={store.slug} />
      {kind ? <div onClickCapture={stay}><Item d={d} kind={kind} /></div> : <main><ShopView d={d} design={design} browse={browse} filter={filter} setFilter={setFilter} onChirpy={() => setCall((n) => n + 1)} /></main>}
      <div className="shend" data-leave>
        <Link to="/" aria-label="SORA LIFESTYLE home"><BrandMark /></Link>
        <nav aria-label="SORA"><Link to="/stores">All stores</Link><Link to="/stores/open">Open your own</Link><Link to="/shipping">Delivery</Link><Link to="/returns">Returns</Link><Link to="/help">Help</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link></nav>
      </div>
      <ShopChirpy d={d} design={design} browse={browse} call={call} page={kind || 'home'} />
      {!(kind === 'f' || kind === 'h') && <MobileCartSummary />}
      <Toasts />
    </div>
  );
}
