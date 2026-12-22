import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, useParams, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { BrandMark } from '../components/Logo.jsx';
import Toasts from '../components/Toasts.jsx';
import MobileTabBar from '../components/MobileTabBar.jsx';
import ShopDesigner from '../components/shop/ShopDesigner.jsx';
import ShopProducts from '../components/shop/ShopProducts.jsx';
import { ShopHome, ShopOrders, ShopCustomers, ShopWallet } from '../components/shop/ShopDesk.jsx';
import ShopShare from '../components/shop/ShopShare.jsx';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { loadDeferredStyles } from '../lib/deferredStyles.js';
import { myShop } from '../lib/shopApi.js';
import { shopPath } from '../lib/shopScope.jsx';
import { afterSignIn } from '../lib/afterSignIn.js';
import { usePageMeta } from '../lib/pageMeta.js';

// /stores/my — the owner's side of a SORA store (0074): design, products and prices, orders, customers, sharing, wallet.
const TABS = [['', 'Home', 'home'], ['design', 'Design', 'sparkle'], ['products', 'Products', 'grid'], ['orders', 'Orders', 'package'], ['customers', 'Customers', 'users'], ['share', 'Share', 'share'], ['wallet', 'Wallet', 'card']];
export const STATUS = { draft: ['Draft', 'Only you can see it'], review: ['With SORA', 'Being checked'], live: ['Live', 'Open to everyone'] };

export default function MyStore() {
  const { tab = '' } = useParams(); const { user, loading } = useCustomerAuth(); const [d, setD] = useState(null); const [params] = useSearchParams();
  useEffect(() => { loadDeferredStyles(); }, []);
  usePageMeta({ title: 'My SORA store', path: '/stores/my' });
  const load = useCallback(() => myShop().then((r) => { setD(r); return r; }), []);
  useEffect(() => { if (user) load(); }, [user?.id, load]); // eslint-disable-line react-hooks/exhaustive-deps
  if (loading || (user && !d)) return <div className="shwait shwait--full" role="status">Opening your store…</div>;
  if (!user) { afterSignIn('/stores/my'); return <Navigate to="/account" replace />; }
  if (d && !d.ok) return <div className="shmiss shmiss--full"><BrandMark /><h1>Your store didn’t load</h1><p>Check your connection and try again.</p><button type="button" className="stb" onClick={load}>Try again</button></div>;
  if (!d.store) return <Navigate to="/stores/open" replace />;
  const s = d.store; const [name, hint] = s.held ? ['On hold', 'Paused by SORA'] : STATUS[s.status] || STATUS.draft; const at = TABS.some(([id]) => id === tab) ? tab : '';
  const props = { d, load, user };
  return (
    <div className="my">
      <header className="my__top"><Link to="/" aria-label="SORA LIFESTYLE home" className="my__mark"><BrandMark /></Link><div><b>{s.title}</b><span className={`my__st is-${s.held ? 'held' : s.status}`} title={hint}>{name}</span></div>
        {s.status === 'live' && !s.held ? <Link to={shopPath(s.slug)} className="stb stb--sm stb--line">Visit <Icon name="arrowRight" size={15} /></Link> : <Link to="/stores" className="my__all">All stores</Link>}</header>
      <nav className="my__nav" aria-label="My store">{TABS.map(([id, label, icon]) => <NavLink key={id} to={`/stores/my${id ? `/${id}` : ''}`} end className={() => (at === id ? 'is-on' : '')} aria-current={at === id ? 'page' : undefined}><Icon name={icon} size={17} /><span>{label}</span></NavLink>)}</nav>
      <main className={`my__main my__main--${at || 'home'}`}>
        {at === '' && <ShopHome {...props} />}
        {at === 'design' && <ShopDesigner {...props} />}
        {at === 'products' && <ShopProducts {...props} fresh={params.get('new') === '1'} />}
        {at === 'orders' && <ShopOrders {...props} />}
        {at === 'customers' && <ShopCustomers {...props} />}
        {at === 'share' && <ShopShare {...props} />}
        {at === 'wallet' && <ShopWallet {...props} />}
      </main>
      <MobileTabBar /><Toasts />
    </div>
  );
}
