import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import ShopFront from '../components/shop/ShopFront.jsx';
import ChirpyFilm from '../components/ChirpyFilm.jsx';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { loadDeferredStyles } from '../lib/deferredStyles.js';
import { loadShopFont, normalizeDesign, shopVars } from '../lib/shopDesign.js';
import { mediaUrl, myShop, shopDirectory } from '../lib/shopApi.js';
import { shopPath } from '../lib/shopScope.jsx';
import { usePageMeta } from '../lib/pageMeta.js';

// ============================================================
// /stores — the stores people run on SORA, and the way to open one (owner, 2026-12-22: "waha stores dikhne chahiye logo
// ke and whi se store bna bhi sakte hain"). The bottom bar's middle tab opens this. No visitor counts or rankings are shown.
// ============================================================
function StoreCard({ s }) {
  const design = useMemo(() => normalizeDesign(s.design, s), [s]);
  useEffect(() => { loadShopFont(design.font); }, [design.font]);
  const cover = design.cover ? mediaUrl(s.media?.[design.cover]) : null; const front = design.front === 'name' || (design.front === 'photo' && !cover) ? 'arches' : design.front;
  return (
    <Link to={shopPath(s.slug)} className="stcard" style={shopVars(design)}>
      <ShopFront design={{ ...design, front }} title={s.title} goods={s.peek || []} cover={cover} level={s.level} since={s.since} />
      <span className="stcard__in"><b>{s.title}</b><em>by {s.owner}</em>{s.tagline && <span>{s.tagline}</span>}<i>Visit store <Icon name="arrowRight" size={15} /></i></span>
    </Link>
  );
}

export default function Stores() {
  const { user } = useCustomerAuth(); const [list, setList] = useState(null); const [mine, setMine] = useState(null); const [q, setQ] = useState('');
  useEffect(() => { loadDeferredStyles(); let on = true; shopDirectory().then((d) => { if (on) setList(d || false); }); return () => { on = false; }; }, []);
  useEffect(() => { if (!user) { setMine(null); return undefined; } let on = true; myShop().then((d) => { if (on) setMine(d?.ok ? d.store : null); }); return () => { on = false; }; }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  usePageMeta({ title: 'SORA Stores · shop from people you like', description: 'Stores run by real people on SORA LIFESTYLE. They choose and price; SORA packs, ships and handles returns.', path: '/stores' });
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean); const shown = (list || []).filter((s) => words.every((w) => `${s.title} ${s.owner} ${s.tagline || ''}`.toLowerCase().includes(w)));
  return (
    <div className="stp">
      <header className="stp__top">
        <div><p className="stp__eye">SORA Stores</p><h1>Shop from people, not just shelves.</h1><p>Each store is somebody’s own taste: their picks, their prices, their windows. SORA packs, ships and takes returns.</p>
          <div className="stp__go">{mine ? <Link to="/stores/my" className="stb">Go to my store</Link> : <Link to="/stores/open" className="stb">Open your store, free</Link>}<a href="#open-stores" className="stb stb--line">Browse stores</a></div></div>
        <span className="stp__bird" aria-hidden="true"><ChirpyFilm feel="hover" /></span>
      </header>
      <section id="open-stores" className="stp__list" aria-label="Stores">
        <div className="stp__bar"><h2>Open now</h2>{(list?.length || 0) > 5 && <label><Icon name="search" size={17} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a store" aria-label="Find a store" /></label>}</div>
        {list === null ? <div className="stp__grid" aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} className="stcard stcard--wait" />)}</div>
          : list === false ? <p className="stp__none">The stores didn’t load. Check your connection and refresh.</p>
            : <div className="stp__grid">{shown.map((s) => <StoreCard key={s.slug} s={s} />)}
              {!mine && <Link to="/stores/open" className="stcard stcard--new"><Icon name="plus" size={28} /><b>Your store here</b><span>Takes about two minutes to start</span></Link>}</div>}
        {list && q && !shown.length && <p className="stp__none">No store by that name yet.</p>}
      </section>
      <section className="stp__how" aria-labelledby="sth"><h2 id="sth">How running a store works</h2>
        <ol><li><b>Make it yours</b><span>Choose the shopfront, colours, type and layout. Add your photos and your story.</span></li><li><b>Fill the shelves</b><span>Wellness, fashion and home: pick from everything SORA sells and set your own price, up to the MRP.</span></li><li><b>Share one link</b><span>It opens straight into your store, and so does every product you share from it.</span></li><li><b>Earn on each sale</b><span>SORA’s margin plus whatever you added. SORA takes the payment, packs, ships and handles returns.</span></li></ol>
        <p className="stp__fine">Earnings are confirmed after the return window. Withdrawals need KYC and open on SORA’s payout day. New stores are checked by SORA before they go live.</p>
      </section>
    </div>
  );
}
