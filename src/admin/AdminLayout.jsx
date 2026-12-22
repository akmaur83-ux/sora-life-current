import { useEffect, useState } from 'react';
import { markStaffBrowser } from '../lib/siteTrack.js';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAdminAuth } from '../lib/adminAuth.jsx';
import { branding } from '../lib/settings.js';

const NAV = [
  { to: '/admin', label: 'Dashboard', end: true },
  { to: '/admin/products', label: 'Products' },
  { to: '/admin/content', label: 'Product Content' },
  { to: '/admin/orders', label: 'Orders' },
  { to: '/admin/customers', label: 'Customers' },
  { to: '/admin/pricing', label: 'Pricing' },
  { to: '/admin/variants', label: 'Variants' },
  { to: '/admin/creators', label: 'Creator Program' },
  { to: '/admin/creator-terms', label: 'Creator Terms' },
  { to: '/admin/attribution', label: 'Attribution' },
  { to: '/admin/kyc', label: 'Creator KYC' },
  { to: '/admin/payouts', label: 'Creator Payouts' },
  { to: '/admin/creator-tiers', label: 'Creator Tiers & Rewards' },
  { to: '/admin/membership', label: 'Membership' },
  { to: '/admin/chirpy', label: 'Chirpy' },
  { to: '/admin/notifications', label: 'Notifications' },
  { to: '/admin/creator-stores', label: 'Creator Stores' },
  { to: '/admin/categories', label: 'Categories' },
  { to: '/admin/promotions', label: 'Promotions' },
  { to: '/admin/coupons', label: 'Coupons' },
  { to: '/admin/homepage', label: 'Homepage' },
  { to: '/admin/reviews', label: 'Reviews' },
  { to: '/admin/insights', label: 'Insights' },
  { to: '/admin/enquiries', label: 'Enquiries' },
  { to: '/admin/storefronts', label: 'Storefronts' },
  { to: '/admin/store-catalogue/fashion', label: 'Fashion Products' },
  { to: '/admin/store-catalogue/homeliving', label: 'Home & Living Products' },
  { to: '/admin/store-catalogue/grocery', label: 'Grocery Products' },
  { to: '/admin/category-experience', label: 'Category Experience' },
  { to: '/admin/branding', label: 'Branding' },
  { to: '/admin/appearance', label: 'Storefront Appearance' },
  { to: '/admin/settings', label: 'Settings' },
  { to: '/admin/legal-pages', label: 'Legal Pages', end: true },
  ...[['privacy', 'Privacy Policy'], ['terms', 'Terms & Conditions'], ['returns', 'Returns & Refunds'], ['contact', 'Contact & help'], ['grievance', 'Grievance Redressal']].map(([id, label]) => ({ to: '/admin/legal-pages/' + id, label })),
];

/** New enquiries waiting (round 12, 2026-11-20): the count beside "Enquiries"; 0 on any failure. Re-read on each admin page change. */
function useNewEnquiries(pathname) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    supabase.from('enquiries').select('id', { count: 'exact', head: true }).eq('status', 'new')
      .then(({ count, error }) => { if (live) setN(error ? 0 : Number(count) || 0); }, () => { if (live) setN(0); });
    return () => { live = false; };
  }, [pathname]);
  return n;
}

/** Membership applications waiting (2026-12-18): the count beside "Membership"; 0 on any failure. */
function usePendingApplications(pathname) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    supabase.rpc('membership_waitlist_admin').then(({ data, error }) => { if (live) setN(error ? 0 : (data?.rows || []).filter((r) => r.status === 'pending').length); }, () => { if (live) setN(0); });
    return () => { live = false; };
  }, [pathname]);
  return n;
}

export default function AdminLayout() {
  // This browser belongs to the owner or staff: its visits to the shop are left out of the counts (siteTrack.js).
  useEffect(() => { markStaffBrowser(); }, []);
  const { signOut, session } = useAdminAuth();
  const { pathname } = useLocation();
  const newEnquiries = useNewEnquiries(pathname);
  const pendingApplications = usePendingApplications(pathname);
  return (
    <div className="adm">
      <aside className="adm__side">
        <div className="adm__brand">
          <span className="adm__brand-mark">SL</span>
          <div>
            <strong>{branding.siteName}</strong>
            <em>Admin</em>
          </div>
        </div>
        <nav className="adm__nav">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `adm__navitem ${isActive ? 'active' : ''}`}>
              {n.label}
              {n.to === '/admin/enquiries' && newEnquiries > 0 && <span className="adm__navcount" aria-label={`${newEnquiries} new`}>{newEnquiries}</span>}
              {n.to === '/admin/membership' && pendingApplications > 0 && <span className="adm__navcount" aria-label={`${pendingApplications} waiting`}>{pendingApplications}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="adm__side-foot">
          <div className="adm__user" title={session?.user?.email}>{session?.user?.email}</div>
          <button className="btn btn-outline btn-sm btn-block" onClick={signOut}>Log out</button>
          <a href="/" className="adm__viewsite">← View storefront</a>
        </div>
      </aside>
      <main className="adm__main">
        <Outlet />
      </main>
    </div>
  );
}
