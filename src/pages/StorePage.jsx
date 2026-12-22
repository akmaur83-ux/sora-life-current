import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useStore } from '../lib/store.jsx';
import { productById } from '../data/products.js';
import { storeProducts, themeById, themeVars, layoutById } from '../lib/creatorStore.js';
import { usePageMeta } from '../lib/pageMeta.js';
import { StoreStickers } from '../components/StoreArt.jsx';
import StoreFacade from '../components/StoreFacade.jsx';
import { hasShopfront, levelById } from '../lib/storeDecor.js';

// ============================================================
// /s/:slug — a creator's SORA store (0062, owner 2026-12-18). The creator's name, story, colours and layout; SORA's
// products at the creator's prices (never above the MRP). Orders are sold, packed and shipped by SORA LIFESTYLE; the
// page says so, and says the creator earns from sales here. Add to cart carries the store, and checkout prices it
// again from the live store.
// ============================================================
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

function Price({ it }) {
  const off = it.mrp > it.price ? Math.round((1 - it.price / it.mrp) * 100) : 0;
  return (
    <span className="st-price">
      <b>{inr(it.price)}</b>
      {it.mrp > it.price && <s>{inr(it.mrp)}</s>}
      {off >= 5 && <em>{off}% off MRP</em>}
    </span>
  );
}

function AddButton({ it, store, variant, big = false }) {
  const { addToCart } = useStore();
  const [done, setDone] = useState(false);
  const add = () => {
    const ok = addToCart(it.product, 1, variant || null, { slug: store.slug, markup: it.markup, title: store.title });
    if (ok) { setDone(true); window.setTimeout(() => setDone(false), 1600); }
  };
  return (
    <button type="button" className={`st-add${big ? ' st-add--big' : ''}${done ? ' is-done' : ''}`} onClick={add} aria-live="polite">
      {done ? 'Added ✓' : 'Add to cart'}
    </button>
  );
}

/** One product, priced for this store; a pack-size picker when the product has priced variants. */
function Item({ it, store, kind, inWindow = false }) {
  const vs = (it.product.variants || []).filter((v) => v && v.price != null);
  const [vid, setVid] = useState(vs[0]?.id ?? null);
  const v = vs.find((x) => x.id === vid) || null;
  const priced = v ? { ...it, ...storePriceFor(it, v) } : it;
  const href = it.product.slug ? `/product/${it.product.slug}` : null;
  return (
    <article className={`st-item st-item--${kind}`}>
      <div className="st-item__media">
        {it.product.image ? <img src={it.product.image} alt="" loading="lazy" decoding="async" /> : <span className="st-item__ph" aria-hidden="true" />}
        {inWindow && <span className="st-item__window">In the window</span>}
        {it.note && kind !== 'list' && <span className="st-item__quote">“{it.note}”</span>}
      </div>
      <div className="st-item__body">
        {it.product.brand && <small className="st-item__brand">{it.product.brand}</small>}
        <h3 className="st-item__name">{href ? <Link to={href}>{it.product.name}</Link> : it.product.name}</h3>
        {it.note && kind === 'list' && <p className="st-item__note">“{it.note}”</p>}
        {vs.length > 1 && (
          <select className="st-item__pack" value={vid ?? ''} onChange={(e) => setVid(vs.find((x) => String(x.id) === e.target.value)?.id ?? null)} aria-label={`Pack size for ${it.product.name}`}>
            {vs.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        )}
        <Price it={priced} />
        <AddButton it={priced} store={store} variant={v} big={kind === 'editorial' || kind === 'hero'} />
      </div>
    </article>
  );
}

// A variant's store price: the same markup over that pack's SORA price, within that pack's MRP.
function storePriceFor(it, v) {
  const base = Number(v.price) || it.base; const mrp = Number(v.mrp) || base;
  const p = Math.max(base, Math.min(Math.max(base, Math.round(mrp)), Math.round(base * (1 + it.markup / 100))));
  return { base, mrp, price: p };
}

export default function StorePage() {
  const { slug = '' } = useParams();
  useStore(); // re-render when the catalogue arrives
  const [d, setD] = useState(undefined);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let live = true;
    supabase.rpc('store_public', { p_slug: slug }).then(({ data, error }) => { if (live) setD(error || !data?.ok ? null : data); }, () => { if (live) setD(null); });
    return () => { live = false; };
  }, [slug]);
  const store = d?.store;
  usePageMeta({ title: store ? `${store.title} · a SORA store by ${store.creator}` : 'SORA store', description: store?.tagline || 'A creator’s store on SORA LIFESTYLE.', path: `/s/${slug}` });
  const items = useMemo(() => storeProducts(d?.items, (k) => productById[k]), [d, productById]); // eslint-disable-line react-hooks/exhaustive-deps
  if (d === undefined) return <div className="st st--loading"><p>Opening the store…</p></div>;
  if (!store) {
    return (
      <div className="st st--missing">
        <h1>This store isn’t open</h1>
        <p>The link may be wrong, or the store is closed for now.</p>
        <Link className="st-add st-add--big" to="/shop">Shop SORA LIFESTYLE</Link>
      </div>
    );
  }
  const theme = themeById(store.theme); const layout = layoutById(store.layout).id;
  const share = async () => {
    const url = `${window.location.origin}/s/${store.slug}`;
    try { if (navigator.share) { await navigator.share({ title: store.title, url }); return; } } catch { /* fall back to copy */ }
    try { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { /* nothing to do */ }
  };
  const [first, ...rest] = items;
  // The shopfront (0071): the store's level and the pieces its owner put on show. A plain Studio keeps the classic header.
  const front = hasShopfront(store);
  const level = levelById(store.level);
  const windowIds = new Set((Array.isArray(store.window) ? store.window : []).map(Number));
  const windowProducts = (Array.isArray(store.window) ? store.window : []).map((id) => items.find((x) => Number(x.product_id) === Number(id)))
    .filter(Boolean).map((x) => ({ id: x.product_id, image: x.product.image, name: x.product.name }));
  const tagged = (it) => windowIds.has(Number(it.product_id));
  return (
    <div className={`st st--${theme.id} st--${layout}${front ? ` st--front st--lv-${level.id}` : ''}`} style={themeVars(theme.id)}>
      <header className={`st-hero${front ? ' st-hero--front' : ''}`}>
        {front ? (
          <div className="st-front"><StoreFacade level={store.level} decor={store.decor} windowProducts={windowProducts} title={store.title} since={store.since} /></div>
        ) : (
          <>
            <StoreStickers kind={theme.sticker} />
            <span className="st-avatar" aria-hidden="true">{(store.creator || store.title).slice(0, 1).toUpperCase()}</span>
          </>
        )}
        <p className="st-eyebrow">{front ? <><span className="st-level">{level.name}</span> A SORA store by {store.creator}</> : <>A SORA store by {store.creator}</>}</p>
        <h1 className="st-title">{store.title}</h1>
        {store.tagline && <p className="st-tagline">{store.tagline}</p>}
        {store.bio && <p className="st-bio">{store.bio}</p>}
        <div className="st-hero__row">
          <button type="button" className="st-share" onClick={share}>{copied ? 'Link copied' : 'Share this store'}</button>
          <span className="st-count">{items.length} {items.length === 1 ? 'pick' : 'picks'}</span>
        </div>
      </header>
      <ul className="st-trust" aria-label="How orders work">
        <li><b>Shipped by SORA</b><span>Packed and delivered by SORA LIFESTYLE</span></li>
        <li><b>Easy returns</b><span>SORA’s return policy applies</span></li>
        <li><b>Never above MRP</b><span>Prices set by {store.creator}</span></li>
      </ul>
      {items.length === 0 ? <p className="st-empty">New picks are on the way.</p> : (
        <section className={`st-items st-items--${layout}`} aria-label="Products">
          {layout === 'spotlight' && first ? (
            <>
              <Item it={first} store={store} kind="hero" inWindow={tagged(first)} />
              <div className="st-items__grid">{rest.map((it) => <Item key={it.product_id} it={it} store={store} kind="grid" inWindow={tagged(it)} />)}</div>
            </>
          ) : items.map((it) => <Item key={it.product_id} it={it} store={store} kind={layout === 'spotlight' ? 'grid' : layout} inWindow={tagged(it)} />)}
        </section>
      )}
      <footer className="st-foot">
        <p>{store.creator} picks these and earns from sales in this store. Orders are sold, packed and shipped by SORA LIFESTYLE; prices are never above the MRP.</p>
        <p><Link to="/creators">Open your own SORA store →</Link></p>
      </footer>
    </div>
  );
}
