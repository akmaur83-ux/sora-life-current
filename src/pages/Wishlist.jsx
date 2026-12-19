import { Link } from 'react-router-dom';
import FunNote from '../components/FunNote.jsx';
import Icon from '../components/Icon.jsx';
import ProductCard from '../components/ProductCard.jsx';
import ProductRail from '../components/ProductRail.jsx';
import { useStore } from '../lib/store.jsx';
import { productById, getBestsellers } from '../data/products.js';
import ShareList from '../components/ShareList.jsx';
import PriceDrops from '../components/PriceDrops.jsx';
import EmptyArt from '../components/EmptyArt.jsx';

export default function Wishlist() {
  const { wishlist, addToCart } = useStore();
  const items = wishlist.map((id) => productById[id]).filter(Boolean);

  if (!items.length) {
    return (
      <>
        {/* The empty state had no page heading at all, so the route began at an
            h3 inside a panel. Same head as the populated view, so the page does
            not change shape when the first item is saved. */}
        <div className="pagehead"><div className="container">
          <nav className="crumbs"><Link to="/">Home</Link><Icon name="chevronRight" size={14} /><span>Wishlist</span></nav>
          <div className="wishhead"><div><h1 className="serif">Your wishlist</h1><p className="muted">Nothing saved yet.</p></div></div>
          <FunNote set="wishlist" className="fun--inline" />
        </div></div>
        <div className="container section-sm">
          <div className="state">
            <EmptyArt kind="heart" />
            <h3>Your wishlist is empty</h3>
            <p>Save the products you love by tapping the heart — they&apos;ll live here for later.</p>
            <Link to="/shop" className="btn">Find something you love <Icon name="arrowRight" size={18} /></Link>
          </div>
        </div>
        <ProductRail eyebrow="Get inspired" title="Popular right now" products={getBestsellers()} link="/shop" />
      </>
    );
  }

  return (
    <>
      <div className="pagehead"><div className="container">
        <nav className="crumbs"><Link to="/">Home</Link><Icon name="chevronRight" size={14} /><span>Wishlist</span></nav>
        <div className="wishhead">
          <div><h1 className="serif">Your wishlist</h1><p className="muted">{items.length} saved {items.length === 1 ? 'item' : 'items'}.</p><FunNote set="wishlist" className="fun--inline" /></div>
          <button className="btn btn-outline" onClick={() => items.forEach((p) => p.stock > 0 && addToCart(p))}><Icon name="bag" size={18} /> Add all to cart</button>
        </div>
      </div></div>
      <div className="container section-sm" style={{ paddingTop: 'var(--sp-8)' }}>
        {/* Saved products now cheaper than when first seen here (PriceDrops.jsx). */}
        <PriceDrops items={items.map((p) => ({ key: `w-${p.id}`, name: p.name, price: p.price, href: `/product/${p.slug}`, image: p.image || null }))} />
        <ShareList items={items.map((p) => ({ name: p.name, price: p.price, href: `/product/${p.slug}` }))} heading="My wishlist on SORA LIFESTYLE" />
        <div className="pgrid">{items.map((p) => <ProductCard key={p.id} product={p} />)}</div>
      </div>
      <ProductRail eyebrow="More to love" title="You might also like" products={getBestsellers()} link="/shop" />
    </>
  );
}
