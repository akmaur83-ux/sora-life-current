import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import ShopFront from '../components/shop/ShopFront.jsx';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { cleanSlug } from '../lib/creatorStore.js';
import { loadDeferredStyles } from '../lib/deferredStyles.js';
import { PRESETS, loadShopFont, normalizeDesign, shopVars } from '../lib/shopDesign.js';
import { myShop, openShop, pickGoods, saveShop, shopReason } from '../lib/shopApi.js';
import { afterSignIn } from '../lib/afterSignIn.js';
import { usePageMeta } from '../lib/pageMeta.js';

// /stores/open — name, look, agree. The store starts as a draft; SORA checks it before it first goes live.
export default function OpenStore() {
  const { user, loading } = useCustomerAuth(); const nav = useNavigate();
  const [d, setD] = useState(null); const [f, setF] = useState({ name: '', title: '', slug: '', touched: false, look: 'maison', agreed: false }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [demo, setDemo] = useState([]);
  useEffect(() => { loadDeferredStyles(); PRESETS.forEach((p) => loadShopFont(p.set.font)); }, []);
  usePageMeta({ title: 'Open your SORA store', description: 'Open your own store on SORA LIFESTYLE: your look, your prices, SORA’s delivery.', path: '/stores/open' });
  useEffect(() => { if (!user) return undefined; let on = true; myShop().then((x) => { if (!on) return; setD(x); const n = x?.owner || user.user_metadata?.full_name || ''; setF((v) => ({ ...v, name: v.name || n })); }); return () => { on = false; }; }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { let on = true; import('../data/products.js').then(({ products }) => { if (on) setDemo(products.filter((p) => p.image && p.stock > 0).slice(0, 4).map((p) => ({ image: p.image }))); }); return () => { on = false; }; }, []);
  if (loading || (user && !d)) return <div className="shwait" role="status">One moment…</div>;
  if (d?.store) return <Navigate to="/stores/my" replace />;
  const look = PRESETS.find((p) => p.id === f.look); const design = normalizeDesign(look.set); const title = f.title.trim() || 'Your store name';
  const slug = f.touched ? f.slug : cleanSlug(f.title);
  const go = async (e) => {
    e.preventDefault(); setErr('');
    setBusy(true); const r = await openShop({ name: f.name.trim(), slug, title: f.title.trim(), agreed: f.agreed });
    if (!r?.ok) { setBusy(false); setErr(shopReason(r?.reason)); return; }
    await saveShop({ design: look.set }); nav('/stores/my/products?new=1', { replace: true });
  };
  return (
    <div className="ops">
      <header><p className="stp__eye">SORA Stores</p><h1>Open your store</h1><p>Free. You choose the look and the prices; SORA packs, ships and handles returns.</p></header>
      {!user ? (
        <div className="ops__in"><div className="ops__front" style={shopVars(design)}><ShopFront design={design} title={title} goods={demo} /></div><h2>Sign in to begin</h2><p>Your store belongs to your SORA account, so sign in or make one first. You’ll come straight back here.</p><Link to="/account" className="stb" onClick={() => afterSignIn('/stores/open')}>Sign in or sign up</Link></div>
      ) : (
        <form className="ops__form" onSubmit={go} noValidate>
          <div className="ops__front" style={shopVars(design)}><ShopFront design={design} title={title} goods={demo} />{!['boutique', 'gallery', 'night'].includes(design.front) && <b style={{ fontFamily: 'var(--sh-head)' }}>{title}</b>}</div>
          <fieldset><legend>1. Name it</legend>
            <label>Store name<input className="input" value={f.title} maxLength={60} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="For example, Meera’s Edit" /></label>
            <label>Your link<span className="ops__link"><i>soralifestyle.in/s/</i><input className="input" value={slug} maxLength={30} onChange={(e) => setF({ ...f, slug: cleanSlug(e.target.value) || e.target.value.toLowerCase(), touched: true })} placeholder="meeras-edit" autoCapitalize="none" spellCheck={false} /></span></label>
            <label>Your name, as shoppers see it<input className="input" value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></label>
          </fieldset>
          <fieldset><legend>2. Pick a starting look</legend><p>Everything can be changed later: colours, type, shopfront, layout.</p>
            <div className="ops__looks">{PRESETS.map((p) => { const x = normalizeDesign(p.set); return <button key={p.id} type="button" aria-pressed={f.look === p.id} className={f.look === p.id ? 'is-on' : ''} style={shopVars(x)} onClick={() => setF({ ...f, look: p.id })}><ShopFront design={x} title={p.name} goods={demo} /><span>{p.name}</span></button>; })}</div>
          </fieldset>
          <fieldset><legend>3. Agree and open</legend>
            <label className="ops__tick"><input type="checkbox" checked={f.agreed} onChange={(e) => setF({ ...f, agreed: e.target.checked })} /><span>I’ll price fairly and never above the MRP, make no health or cure claims, and use only photos I own. I accept SORA’s <Link to="/creators" target="_blank">creator terms</Link>. SORA sells and ships every order and may pause a store that breaks these.</span></label>
            {err && <p className="ops__err" role="alert">{err}</p>}
            <button className="stb" disabled={busy}>{busy ? 'Opening…' : 'Open my store'}</button><p className="ops__fine">It starts as a private draft. SORA checks it once before it goes live.</p>
          </fieldset>
        </form>
      )}
    </div>
  );
}
