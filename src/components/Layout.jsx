import { useLocation, Outlet } from 'react-router-dom';
import Header from './Header.jsx';
import Footer from './Footer.jsx';
import MobileCartSummary from './MobileCartSummary.jsx';
import Toasts from './Toasts.jsx';
import StorefrontMotion from './StorefrontMotion.jsx';
import StorefrontBackground from './StorefrontBackground.jsx';
import { useBootstrapReady } from '../lib/bootstrapReady.js';
import StickyCats from './StickyCats.jsx';
import PlatinumSlot from './Platinum.jsx';
import { categories } from '../data/categories.js';

export default function Layout() {
  const { pathname } = useLocation();
  const bootstrapReady = useBootstrapReady();
  const dataShapedRoute = pathname === '/'
    || pathname === '/shop'
    || /^\/category\/[^/]+\/?$/.test(pathname)
    || /^\/product\/[^/]+\/?$/.test(pathname);
  const settling = dataShapedRoute && !bootstrapReady;
  return (
    <>
      {/* Scroll on navigation is ScrollManager's (main.jsx), for every storefront. */}
      <StorefrontMotion />
      <StorefrontBackground />
      <Header />
      {/* A Platinum member's ribbon bar: name, points, a small menu (Platinum.jsx, 2026-12-21). Null for everyone else. */}
      <PlatinumSlot part="bar" />
      {/* The phone's sticky category strip (StickyCats.jsx, 2026-11-13). */}
      <StickyCats store="wellness" items={categories.map((c) => ({ name: c.name, href: `/category/${c.slug}` }))} />
      <main
        key={pathname}
        className={`page-main${settling ? ' page-main--settling' : ''}`}
        aria-busy={settling || undefined}
      >
        <Outlet />
      </main>
      {settling && (
        <div className="pg-skel" role="status" aria-live="polite">
          <span className="sr-only">Loading the shop</span>
          <i className="pg-skel__hero" aria-hidden="true" />
          <div className="pg-skel__grid" aria-hidden="true">{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <i key={n}><b /><b /><b /></i>)}</div>
        </div>
      )}
      <Footer />
      <MobileCartSummary />
      <Toasts />
    </>
  );
}
