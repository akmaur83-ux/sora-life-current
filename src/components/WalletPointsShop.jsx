import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { getBestsellers, getCatalogVersion, isPurchasable } from '../data/products.js';
import { POINTS_CAP, fmt, pointsSplit } from '../lib/membership.js';

// ============================================================
// "Shop with your points" (owner, 2026-12-21: "reedem points ke niche products show ho ek horizontal line mein and
// unke niche har product mein sora points dikhe and ... points ke sath extra discount milke discouted price dikhe").
// A sideways row under the Redeem Points bar in the member wallet: each product with the SORA Points it takes and
// what is left to pay.
//
// The figure is the checkout's own, for an order of just that item: points_quote (0064) gives
// min(points available, floor(30% of the order total)), and on the live store an order's total is the item's price
// (shipping ₹0, no platform or packaging fee, tax inside the price). pointsSplit is that same sum in whole-number
// arithmetic, and `balance` is my_membership's points, which is sora_points_available, the figure points_quote reads.
// Only for an active member, who is the only one the checkout lets use points. Products with sizes are left out,
// because the size picked on the product page sets the price. Display only: the checkout server decides.
// ============================================================
export const WALLET_SHOP_LIMIT = 10;

/** The tiles: { key, name, href, image, price, points, pay }, bestsellers first. Pure. */
export function walletShopItems(list, balance, limit = WALLET_SHOP_LIMIT) {
  const out = [];
  for (const p of Array.isArray(list) ? list : []) {
    if (out.length >= limit) break;
    if (!p?.slug || !p.image || !(Number(p.stock) > 0) || p.priceVerified === false || !isPurchasable(p)) continue;
    if (Array.isArray(p.variants) && p.variants.length) continue;
    const price = Math.round(Number(p.price) || 0);
    const sp = pointsSplit(price, balance);
    if (sp.points <= 0) continue;
    out.push({ key: String(p.id), name: String(p.name || '').trim(), href: `/product/${p.slug}`, image: p.image, price, points: sp.points, pay: sp.cash });
  }
  return out;
}

export default function WalletPointsShop({ balance, tier = 'gold' }) {
  const version = getCatalogVersion();
  const items = useMemo(() => walletShopItems(getBestsellers(60), balance), [version, balance]);
  if (!items.length) return null;
  return (
    <section className="wl-shop" aria-label="Shop with your SORA Points">
      <h3 className="wl-rule"><span>Shop with Points</span></h3>
      <ul className="wl-shop__row">
        {items.map((it) => (
          <li key={it.key}>
            <Link className="wl-shop__card" to={it.href}
              aria-label={`${it.name}: ${fmt(it.points)} SORA Points take ₹${fmt(it.points)} off. You pay ₹${fmt(it.pay)} instead of ₹${fmt(it.price)}.`}>
              <span className="wl-shop__img" aria-hidden="true">
                <img src={it.image} alt="" width="300" height="300" loading="lazy" decoding="async" />
                <span className="wl-shop__tag"><small>Save</small>₹{fmt(it.points)}</span>
              </span>
              <span className="wl-shop__name" aria-hidden="true">{it.name}</span>
              <span className={`wl-shop__val${fmt(it.points).length > 3 ? ' is-long' : ''}`} aria-hidden="true">
                <span className="wl-shop__pts">
                  <img src={`/public/img/3d/coin-${tier}.webp`} alt="" width="30" height="29" loading="lazy" />
                  <b>{fmt(it.points)}</b>
                  <small>SORA<br />Points</small>
                </span>
                <span className="wl-shop__pay">
                  <small>You pay</small>
                  <b>₹{fmt(it.pay)}</b>
                  <s>₹{fmt(it.price)}</s>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="wl-fine">Each price is for that item on its own, paid online. Points cover up to {POINTS_CAP}% of an order, from your {fmt(balance)}.</p>
    </section>
  );
}
