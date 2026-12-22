import { NavLink, useLocation } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useStore } from '../lib/store.jsx';
import { isWinterSeason } from '../lib/winterDeals.js';

// Mobile-only bottom navigation — thumb-reachable core actions.
// 2026-11-13 redesign: the same bar in the Fashion store too (FashionLayout), its
// Home, Saved and categories pointing at that store; Home & Living has its own (.hl-nav).
// 2026-12-18 (owner: "saved ... yaha sora creator ka option chahiye taki easily accessible ho, usi mein
// membership"): the middle tab is SORA Creator, lit on /creators, /membership and the creator portal.
// Saved moved to the header heart (wellness) and stays in the fashion header.
const LINKS = {
  wellness: { home: '/', shop: '/shop', shopLabel: 'Shop' },
  fashion: { home: '/fashion', shop: '/categories?store=fashion', shopLabel: 'Categories' },
};
// 2026-12-22 (owner: "abhi creator ka option hai bottom bar pe usko hta hi do … waha stores dikhne chahiye logo ke"): the
// middle tab is Stores: people's stores, and opening your own. Membership and the wallet stay under Account.
const STORES = '/stores';
export const isStoresPath = (p) => /^\/(stores|s|creators|creator)(\/|$)/.test(String(p || ''));

/**
 * Which tab is lit, 0–4, or -1 when none is (round 32): the winter bar's sliding glow sits
 * under it. Pure: the same matching as the links' own active state.
 */
export function activeTab(pathname, L) {
  const p = String(pathname || '');
  const path = (to) => to.split('?')[0];
  if (p === path(L.home) || p === `${path(L.home)}/`) return 0;
  if (p.startsWith(path(L.shop))) return 1;
  if (isStoresPath(p)) return 2;
  if (p.startsWith('/cart')) return 3;
  if (/^\/(account|membership|wallet)/.test(p)) return 4;
  return -1;
}

// savedCount is still passed by FashionLayout; the wishlist count now shows in the headers.
// eslint-disable-next-line no-unused-vars
export default function MobileTabBar({ store = 'wellness', savedCount = null }) {
  const { cartCount } = useStore();
  const L = LINKS[store] || LINKS.wellness;
  const item = ({ isActive }) => `tabbar__item ${isActive ? 'active' : ''}`;
  // Winter (owner, 2026-11-21: "niche bar ... winter theme pe hi cool animations"): November
  // to February the bar turns night-blue with snow on its edge, a glow sliding to the lit tab,
  // the icon hopping and a snowflake rising when a tab is chosen (sora-ds.css).
  const winter = isWinterSeason();
  const { pathname } = useLocation();
  const on = winter ? activeTab(pathname, L) : -1;
  return (
    <nav className={`tabbar only-mobile tabbar--${store}${winter ? ' tabbar--winter' : ''}`} aria-label="Mobile navigation">
      {winter && <span className="tabbar__glide" aria-hidden="true" style={{ '--i': on, opacity: on < 0 ? 0 : 1 }} />}
      <NavLink to={L.home} className={item} end><Icon name="home" size={22} /><span>Home</span></NavLink>
      <NavLink to={L.shop} className={item}><Icon name="grid" size={22} /><span>{L.shopLabel}</span></NavLink>
      <NavLink to={STORES} className={() => item({ isActive: isStoresPath(pathname) })}>
        <span className="tabbar__ic tabbar__ic--creator"><Icon name="store" size={22} /></span>
        <span>Stores</span>
      </NavLink>
      <NavLink to="/cart" className={item}>
        <span className="tabbar__ic"><Icon name="bag" size={22} />{cartCount > 0 && <i className="tabbar__badge" key={cartCount}>{cartCount}</i>}</span>
        <span>Cart</span>
      </NavLink>
      <NavLink to="/account" className={({ isActive }) => item({ isActive: isActive || /^\/(membership|wallet)/.test(pathname) })}><Icon name="user" size={22} /><span>Account</span></NavLink>
    </nav>
  );
}
