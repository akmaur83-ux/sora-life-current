import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../Icon.jsx';
import { money } from '../../lib/format.js';
import { useStore } from '../../lib/store.jsx';
import { productById } from '../../data/products.js';
import { NAMED_FRONTS, cardPhoto } from './ShopFront.jsx';
import ShopFront from './ShopFront.jsx';
import ChirpyFilm from '../ChirpyFilm.jsx';
import { loadShopFont, shopVars, palette } from '../../lib/shopDesign.js';
import { shopItemPath } from '../../lib/shopScope.jsx';
import { categoryName, mediaUrl } from '../../lib/shopApi.js';

// ============================================================
// A SORA store's page, drawn from its design: used by the store itself and, word for word, by the owner's live preview.
// The small shopfront, then normal shopping: collections, the owner's picks, the full grid with search and filters.
// ============================================================
const off = (g) => (g.mrp > g.price ? Math.round((1 - g.price / g.mrp) * 100) : 0);

export function GoodCard({ g, store, preview = false, eager = false }) {
  const { addToCart } = useStore(); const [done, setDone] = useState(false);
  const to = preview ? '#' : shopItemPath(store.slug, g.kind, g.slug);
  const p = g.kind === 'w' ? productById[g.key] : null; const packs = (p?.variants || []).filter((v) => v && v.price > 0);
  const quick = p && packs.length < 2 && g.in_stock;
  const add = () => { if (addToCart(p, 1, packs[0] || null, { slug: store.slug, add: g.add, title: store.title }) !== false) { setDone(true); window.setTimeout(() => setDone(false), 1500); } };
  const stop = preview ? { onClick: (e) => e.preventDefault(), tabIndex: -1 } : {};
  return (
    <article className={`shg${g.in_stock ? '' : ' is-out'}`}>
      <Link to={to} className="shg__pic" {...stop} aria-hidden="true" tabIndex={-1}>
        {g.image ? <img src={cardPhoto(g.image)} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" onError={(e) => { if (e.currentTarget.src !== g.image) e.currentTarget.src = g.image; }} /> : <i />}
        {off(g) >= 5 && <em>−{off(g)}%</em>}
        {!g.in_stock && <b>Sold out</b>}
      </Link>
      <div className="shg__in">
        {g.brand && <small>{g.brand}</small>}
        <h3><Link to={to} {...stop}>{g.name}</Link></h3>
        {g.note && g.note.length > 2 && <p className="shg__note">“{g.note}”</p>}
        <p className="shg__price"><b>{money(g.price)}</b>{g.mrp > g.price && <s>{money(g.mrp)}</s>}</p>
        {g.in_stock && (quick && !preview
          ? <button type="button" className={`shb shg__add${done ? ' is-done' : ''}`} onClick={add}>{done ? <><Icon name="check" size={15} /> Added</> : 'Add to cart'}</button>
          : <Link to={to} className="shb shg__add" {...stop}>{g.kind === 'w' && packs.length > 1 ? 'Choose pack' : 'See options'}</Link>)}
      </div>
    </article>
  );
}

const Head = ({ children, sub = null }) => <header className="shs__head"><h2>{children}</h2>{sub && <p>{sub}</p>}</header>;

function Everything({ s, store, browse, categories, shelves, total, filter, setFilter, preview, refAll }) {
  const [d, setD] = useState(null); const [more, setMore] = useState(false); const [q, setQ] = useState(filter.q || ''); const run = useRef(0);
  const key = JSON.stringify(filter);
  useEffect(() => { setQ(filter.q || ''); }, [filter.q]);
  useEffect(() => {
    const n = ++run.current; setD((x) => (x ? { ...x, stale: true } : x));
    browse({ ...filter, page: 0 }).then((r) => { if (n === run.current) setD(r?.ok ? r : { items: [], total: 0, failed: true }); });
  }, [key, browse]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const v = q.trim(); if (v === (filter.q || '')) return undefined; const t = window.setTimeout(() => setFilter({ ...filter, q: v || null }), 450); return () => window.clearTimeout(t); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = async () => { setMore(true); const n = run.current; const r = await browse({ ...filter, page: (d.page || 0) + 1 }); setMore(false); if (r?.ok && n === run.current) setD((x) => ({ ...r, items: [...x.items, ...r.items.filter((g) => !x.items.some((y) => y.ref === g.ref))] })); };
  const on = !!(filter.category || filter.shelf || filter.max || filter.q);
  return (
    <section className="shs shs--all" ref={refAll} id="everything">
      <Head sub={d && !d.failed ? `${(d.total ?? total).toLocaleString('en-IN')} ${(d.total ?? total) === 1 ? 'product' : 'products'}` : null}>{filter.shelf || (filter.category ? categoryName(filter.category) : s.title || 'Everything in store')}</Head>
      <div className="sha">
        <label className="sha__q"><Icon name="search" size={17} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${store.title}`} aria-label={`Search ${store.title}`} /></label>
        <select value={filter.max || ''} onChange={(e) => setFilter({ ...filter, max: Number(e.target.value) || null })} aria-label="Price"><option value="">Any price</option>{[500, 1000, 2500, 5000, 10000].map((n) => <option key={n} value={n}>Under {money(n)}</option>)}</select>
        <select value={filter.sort || 'picks'} onChange={(e) => setFilter({ ...filter, sort: e.target.value })} aria-label="Sort"><option value="picks">Picked first</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="new">Newest</option></select>
      </div>
      {(categories.length > 1 || shelves.length > 0) && (
        <div className="shc" role="group" aria-label="Collections">
          <button type="button" className={on ? '' : 'is-on'} onClick={() => setFilter({ sort: filter.sort })}>All</button>
          {shelves.map((x) => <button key={`s${x}`} type="button" className={filter.shelf === x ? 'is-on' : ''} onClick={() => setFilter({ sort: filter.sort, shelf: x })}>{x}</button>)}
          {categories.map((c) => <button key={c.name} type="button" className={filter.category === c.name ? 'is-on' : ''} onClick={() => setFilter({ sort: filter.sort, category: c.name })}>{categoryName(c.name)}</button>)}
        </div>
      )}
      {!d ? <div className="shgrid" aria-hidden="true">{[1, 2, 3, 4].map((n) => <i key={n} className="shg shg--wait" />)}</div>
        : d.items.length === 0 ? <div className="shs__none"><p>{d.failed ? 'The shelves didn’t load. Check your connection and try again.' : on ? 'Nothing here matches that.' : 'New picks are on the way.'}</p>{on && <button type="button" className="shb" onClick={() => setFilter({})}>Show everything</button>}</div>
          : <div className={`shgrid${d.stale ? ' is-stale' : ''}`}>{d.items.map((g) => <GoodCard key={g.ref} g={g} store={store} preview={preview} />)}</div>}
      {d && d.items.length < d.total && <button type="button" className="shb shs__more" onClick={next} disabled={more}>{more ? 'Loading…' : `Show more (${(d.total - d.items.length).toLocaleString('en-IN')} left)`}</button>}
    </section>
  );
}

function Look({ s, store, picks, photo, preview }) {
  const [on, setOn] = useState(0);
  const goods = s.dots.map((d) => picks.find((g) => g.ref === d.ref)).map((g, i) => (g ? { ...g, dot: s.dots[i] } : null)).filter(Boolean);
  if (!photo || !goods.length) return null; const total = goods.reduce((t, g) => t + g.price, 0);
  return (
    <section className="shs shlook">
      <div className="shlook__pic"><img src={photo} alt={s.title || 'Shop the look'} loading="lazy" decoding="async" />
        {goods.map((g, i) => <button key={g.ref} type="button" className={`shlook__dot${on === i ? ' is-on' : ''}`} style={{ left: `${g.dot.x}%`, top: `${g.dot.y}%` }} onClick={() => setOn(i)} aria-label={`${g.name}, ${money(g.price)}`}><span>{i + 1}</span></button>)}
      </div>
      <div className="shlook__list"><Head sub={goods.length > 1 ? `The look: ${money(total)}` : null}>{s.title || 'Shop the look'}</Head>
        {goods.map((g, i) => (
          <Link key={g.ref} to={preview ? '#' : shopItemPath(store.slug, g.kind, g.slug)} onClick={preview ? (e) => e.preventDefault() : undefined} onMouseEnter={() => setOn(i)} className={on === i ? 'is-on' : ''}><b>{i + 1}</b><img src={cardPhoto(g.image)} alt="" loading="lazy" /><span>{g.name}<strong>{money(g.price)}</strong></span><Icon name="chevronRight" size={16} /></Link>
        ))}
      </div>
    </section>
  );
}

const Ornament = () => <svg className="shorn" viewBox="0 0 120 12" aria-hidden="true"><path d="M0 6h46M74 6h46" stroke="currentColor" strokeWidth="1" /><path d="M60 0l6 6-6 6-6-6z" fill="none" stroke="currentColor" strokeWidth="1" /><circle cx="60" cy="6" r="1.6" fill="currentColor" /></svg>;

/**
 * d: { store, picks, categories, shelves, total } as shop_home gives it, with store.design normalized.
 * browse(filter) → { ok, items, total, page }. preview: the owner's editor (nothing navigates; hidden parts are marked).
 */
export default function ShopView({ d, design, browse, filter = {}, setFilter = () => {}, preview = false, media = null, onChirpy = null }) {
  const { store } = d; const picks = d.picks || []; const all = useRef(null);
  useEffect(() => { loadShopFont(design.font); }, [design.font]);
  const pic = (id) => (id ? mediaUrl((media || store.media || {})[id]) : null);
  const stars = useMemo(() => { const f = picks.filter((g) => g.featured); return f.length ? f : picks.slice(0, 8); }, [picks]);
  const shelves = d.shelves || []; const categories = d.categories || [];
  const go = (f) => { setFilter(f); window.setTimeout(() => all.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); };
  const [wide] = useState(() => !preview && typeof window !== 'undefined' && window.innerWidth >= 700); // the wide drawing, wings and all, only where it shows
  const cover = pic(design.cover); const logo = pic(design.logo);
  const front = design.front === 'photo' && !cover ? 'arches' : design.front; const named = NAMED_FRONTS.includes(front);
  const inFront = stars.length ? [...stars, ...picks.filter((g) => !stars.includes(g))] : picks;
  const p = palette(design);
  return (
    <div className={`sh sh--c-${design.card} sh--b-${design.button} sh--t-${design.texture}${p.dark ? ' sh--dark' : ''}`} style={shopVars(design)}>
      {design.notice && <p className="shnotice">{design.notice}</p>}
      <header className={`shhero shhero--${front}`}>
        <ShopFront design={{ ...design, front }} title={store.title} goods={inFront} cover={cover} level={store.level} since={store.since} size={wide ? 'w' : 'm'} />
        {design.chirpy.on && front !== 'name' && <button type="button" className={`shhero__bird is-${design.chirpy.side}`} onClick={onChirpy || undefined} aria-label="Ask Chirpy to help you choose"><ChirpyFilm feel="hover" /></button>}
        <div className="shhero__in">
          {logo && <img className="shhero__logo" src={logo} alt="" width="84" height="84" />}
          <p className="shhero__by">A SORA store by {store.owner}</p>
          <h1 className={named ? 'sr-only' : ''}>{store.title}</h1>
          {(front === 'name' || !named) && <Ornament />}
          {store.tagline && <p className="shhero__tag">{store.tagline}</p>}
          {design.chirpy.on && design.chirpy.line && <p className="shhero__say"><b>Chirpy</b> {design.chirpy.line}</p>}
          {(design.links.instagram || design.links.youtube) && <p className="shhero__links">{design.links.instagram && <a href={`https://www.instagram.com/${design.links.instagram}/`} target="_blank" rel="noopener noreferrer nofollow">Instagram</a>}{design.links.youtube && <a href={`https://www.youtube.com/@${design.links.youtube}`} target="_blank" rel="noopener noreferrer nofollow">YouTube</a>}</p>}
        </div>
      </header>
      <ul className="shtrust" aria-label="How orders work"><li><Icon name="truck" size={17} /> Packed and shipped by SORA, free</li><li><Icon name="lock" size={17} /> You pay SORA, safely</li><li><Icon name="package" size={17} /> 7-day returns with SORA</li></ul>
      {design.sections.filter((s) => s.on).map((s) => {
        const photo = pic(s.photo);
        if (s.type === 'picks') return stars.length > 0 && <section key={s.id} className="shs shs--picks"><Head>{s.title || 'Hand-picked'}</Head><div className="shrow">{stars.slice(0, 12).map((g, i) => <GoodCard key={g.ref} g={g} store={store} preview={preview} eager={i < 2} />)}</div></section>;
        if (s.type === 'collections') {
          const list = [...shelves.map((x) => ({ label: x, f: { shelf: x }, img: picks.find((g) => g.shelf === x)?.image })), ...categories.slice(0, 12).map((c) => ({ label: categoryName(c.name), f: { category: c.name }, img: picks.find((g) => g.category === c.name)?.image, n: c.n }))].slice(0, 12);
          return list.length > 1 && <section key={s.id} className="shs"><Head>{s.title || 'Collections'}</Head><div className="shcol">{list.map((c) => <button key={c.label} type="button" onClick={() => go(c.f)}>{c.img ? <img src={cardPhoto(c.img, 240)} alt="" loading="lazy" decoding="async" /> : <i>{c.label.slice(0, 1)}</i>}<span>{c.label}</span></button>)}</div></section>;
        }
        if (s.type === 'shelf') { const list = picks.filter((g) => g.shelf === s.shelf); return list.length > 0 && <section key={s.id} className="shs"><Head>{s.title || s.shelf}</Head><div className="shrow">{list.slice(0, 12).map((g) => <GoodCard key={g.ref} g={g} store={store} preview={preview} />)}</div></section>; }
        if (s.type === 'look') return <Look key={s.id} s={s} store={store} picks={picks} photo={photo} preview={preview} />;
        if (s.type === 'story') return (s.text || store.bio) && <section key={s.id} className={`shs shstory${photo ? ' has-pic' : ''}`}>{photo && <img src={photo} alt="" loading="lazy" decoding="async" />}<div><Ornament /><h2>{s.title || `From ${store.owner}`}</h2><p>{s.text || store.bio}</p></div></section>;
        if (s.type === 'banner') return photo && <section key={s.id} className="shs shban"><img src={photo} alt="" loading="lazy" decoding="async" /><div><h2>{s.title}</h2>{s.text && <p>{s.text}</p>}<button type="button" className="shb" onClick={() => go(s.shelf ? { shelf: s.shelf } : {})}>Shop {s.shelf || 'now'}</button></div></section>;
        if (s.type === 'quote') return s.text && <section key={s.id} className="shs shquote"><Ornament /><p>{s.text}</p></section>;
        return <Everything key={s.id} s={s} store={store} browse={browse} categories={categories} shelves={shelves} total={d.total || 0} filter={filter} setFilter={setFilter} preview={preview} refAll={all} />;
      })}
      <footer className="shfoot"><Ornament /><p>{store.owner} chooses what’s here and earns from what you buy in this store. SORA LIFESTYLE sells, packs and ships every order. Prices are never above the MRP.</p></footer>
    </div>
  );
}
