import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import ShopFront from '../components/shop/ShopFront.jsx';
import { useStore } from '../lib/store.jsx';
import { products } from '../data/products.js';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { loadDeferredStyles } from '../lib/deferredStyles.js';
import { PRESETS, loadShopFont, normalizeDesign, shopVars } from '../lib/shopDesign.js';
import { mediaUrl, myShop, shopDirectory } from '../lib/shopApi.js';
import { shopPath } from '../lib/shopScope.jsx';
import { usePageMeta } from '../lib/pageMeta.js';

// ============================================================
// /stores — the stores people run on SORA, and the way to open one (owner, 2026-12-22: "waha stores dikhne chahiye logo
// ke and whi se store bna bhi sakte hain"; the same evening: "kafi simple sa lag rha hai … more textures more luxury").
// An owner finds their own store first, with Customise and Visit on it. The looks further down are examples and say so;
// no visitor counts or rankings are shown.
// ============================================================
const frontOf = (design, cover) => (design.front === 'name' || (design.front === 'photo' && !cover) ? 'arches' : design.front);
function useLook(s) { const design = useMemo(() => normalizeDesign(s.design, s), [s]); useEffect(() => { loadShopFont(design.font); }, [design.font]); const cover = design.cover ? mediaUrl(s.media?.[design.cover]) : null; return { design: { ...design, front: frontOf(design, cover) }, cover }; }

function StoreCard({ s }) {
  const { design, cover } = useLook(s);
  return (
    <Link to={shopPath(s.slug)} className="stcard" style={shopVars(design)}>
      <ShopFront design={design} title={s.title} goods={s.peek || []} cover={cover} level={s.level} since={s.since} />
      <span className={`stcard__in sh--t-${design.texture}`}><b>{s.title}</b><em>by {s.owner}</em>{s.tagline && <span>{s.tagline}</span>}<i>Step inside <Icon name="arrowRight" size={16} /></i></span>
    </Link>
  );
}

function Mine({ d }) {
  const s = d.store; const live = s.status === 'live' && !s.held; const media = Object.fromEntries((d.media || []).map((m) => [m.id, m.path])); const { design, cover } = useLook({ ...s, media });
  const goods = [...(d.goods || [])].sort((a, b) => Number(b.featured) - Number(a.featured));
  return (
    <section className="stmine" style={shopVars(design)} aria-label="Your store">
      <Link to={live ? shopPath(s.slug) : '/stores/my'} className="stmine__pic" aria-label={live ? 'Visit my store' : 'My store'}><ShopFront design={design} title={s.title} goods={goods} cover={cover} level={s.level} since={s.since} /></Link>
      <div className={`stmine__in sh--t-${design.texture}`}><p>Your store{live ? ' is open' : ' isn’t open yet'}</p><h2>{s.title}</h2>
        <div><Link to="/stores/my/design" className="stb stb--gold"><Icon name="sparkle" size={18} /> Customise</Link>{live ? <Link to={shopPath(s.slug)} className="stb stb--skin"><Icon name="store" size={18} /> Visit store</Link> : <Link to="/stores/my" className="stb stb--skin"><Icon name="store" size={18} /> Finish and go live</Link>}</div>
        <nav aria-label="My store"><Link to="/stores/my/products"><Icon name="grid" size={19} />Products</Link><Link to="/stores/my/orders"><Icon name="package" size={19} />Orders</Link><Link to="/stores/my/share"><Icon name="share" size={19} />Share</Link><Link to="/stores/my"><Icon name="home" size={19} />Desk</Link></nav></div>
    </section>
  );
}

const STAGE = ['club', 'mahal', 'salon'];
/** The hero: three looks taking turns. Under reduced motion the first one stays. */
function Stage({ goods }) {
  const [at, setAt] = useState(0); const [seen, setSeen] = useState(1);
  useEffect(() => { if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined; const warm = window.setTimeout(() => setSeen(STAGE.length), 2500); const t = window.setInterval(() => { if (!document.hidden) setAt((n) => (n + 1) % STAGE.length); }, 6000); return () => { window.clearTimeout(warm); window.clearInterval(t); }; }, []);
  const wide = typeof window !== 'undefined' && window.innerWidth >= 700;
  return <div className="ststage" aria-hidden="true">{STAGE.slice(0, seen).map((id, i) => { const design = normalizeDesign(PRESETS.find((p) => p.id === id).set); return <div key={id} className={at === i ? 'is-on' : ''} style={shopVars(design)}><ShopFront design={design} title="SORA Stores" goods={goods.slice(i)} size={wide ? 'w' : 'm'} /></div>; })}</div>;
}

export default function Stores() {
  const { user } = useCustomerAuth(); const { cart } = useStore(); const [list, setList] = useState(null); const [mine, setMine] = useState(null); const [q, setQ] = useState('');
  useEffect(() => { loadDeferredStyles(); PRESETS.forEach((p) => loadShopFont(p.set.font)); let on = true; shopDirectory().then((d) => { if (on) setList(d || false); }); return () => { on = false; }; }, []);
  useEffect(() => { if (!user) { setMine(null); return undefined; } let on = true; myShop().then((d) => { if (on) setMine(d?.ok && d.store ? d : null); }); return () => { on = false; }; }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  usePageMeta({ title: 'SORA Stores · shop from people you like', description: 'Stores run by real people on SORA LIFESTYLE. They choose and price; SORA packs, ships and handles returns.', path: '/stores' });
  const goods = useMemo(() => { const peek = (list || []).flatMap((s) => s.peek || []).filter((g) => g.image); const more = products.filter((p) => p.image && p.stock > 0).slice(0, 12).map((p) => ({ image: p.image, name: p.name })); return [...peek, ...more].slice(0, 10); }, [list, cart]); // eslint-disable-line react-hooks/exhaustive-deps
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean); const own = mine?.store?.slug; const shown = (list || []).filter((s) => words.every((w) => `${s.title} ${s.owner} ${s.tagline || ''}`.toLowerCase().includes(w)));
  const start = (id) => (mine ? `/stores/my/design?look=${id}` : `/stores/open?look=${id}`);
  return (
    <div className="stp">
      <header className="stp__hero"><Stage goods={goods} />
        <div className="stp__plaque"><p>SORA Stores</p><h1>A street of beautiful little stores</h1><span>Each one is somebody’s own taste: their picks, their prices, their windows. SORA packs, ships and takes returns.</span>
          <div>{mine ? <Link to="/stores/my" className="stb stb--gold">Go to my store</Link> : <Link to="/stores/open" className="stb stb--gold">Open your store</Link>}<a href="#open-stores" className="stb stb--glass">Browse stores</a></div></div>
      </header>
      {mine && <Mine d={mine} />}
      <section id="open-stores" className="stp__list" aria-label="Stores">
        <div className="stp__bar"><h2>Open now</h2>{(list?.length || 0) > 5 && <label><Icon name="search" size={17} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a store" aria-label="Find a store" /></label>}</div>
        {list === null ? <div className="stp__grid" aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} className="stcard stcard--wait" />)}</div>
          : list === false ? <p className="stp__none">The stores didn’t load. Check your connection and refresh.</p>
            : <div className="stp__grid">{shown.map((s) => <StoreCard key={s.slug} s={s} />)}
              {!own && <Link to="/stores/open" className="stcard stcard--new"><Icon name="plus" size={28} /><b>The next door is yours</b><span>For Platinum and Royal members. It opens straight away.</span></Link>}</div>}
        {list && q && !shown.length && <p className="stp__none">No store by that name yet.</p>}
      </section>
      <section className="stlooks" aria-labelledby="stl"><div className="stlooks__head"><h2 id="stl">{mine ? 'Try another look' : 'Which one is you?'}</h2><p>Ready-made looks in marble, brass and velvet. Pick one, then change anything.</p></div>
        <div className="stlooks__row">{PRESETS.map((p) => { const design = normalizeDesign(p.set); return <Link key={p.id} to={start(p.id)} style={shopVars(design)}><ShopFront design={design} title={p.name} goods={goods} size="s" /><span className={`sh--t-${design.texture}`}><b>{p.name}</b>{mine ? 'Try it on my store' : 'Start with this'}</span></Link>; })}</div>
      </section>
      <section className="stp__how" aria-labelledby="sth"><h2 id="sth">How running a store works</h2>
        <ol>{[['boutique', 'Make it yours', 'Choose the shopfront, textures, colours and type. Add your photos and your story.'], ['st-bag', 'Fill the shelves', 'Pick from everything SORA sells and set your own price, up to the MRP.'], ['st-gift', 'Share one link', 'It opens straight into your store, and so does every product you share.'], ['coin', 'Earn on each sale', 'SORA’s margin plus whatever you added. SORA handles payment, packing and returns.']].map(([img, t, x]) => <li key={t}><img src={`/public/img/3d/${img}.webp`} alt="" width="96" height="96" loading="lazy" decoding="async" /><b>{t}</b><span>{x}</span></li>)}</ol>
        <p className="stp__fine">Opening a store needs an active <Link to="/membership">SORA Platinum</Link> or Platinum Royal membership. Earnings are confirmed after the return window. Withdrawals need KYC and open on SORA’s payout day.</p>
      </section>
    </div>
  );
}
