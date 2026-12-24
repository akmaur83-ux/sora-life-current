import { useEffect, useState } from 'react';
import FunNote from '../components/FunNote.jsx';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { products } from '../data/products.js';
import { money } from '../lib/format.js';
import { usePageMeta } from '../lib/pageMeta.js';
import { slugWords, similarByWords, searchFor } from '../lib/notFoundHelp.js';
import { smallPhoto, cardWidth } from '../lib/productImageVariants.js';

// ============================================================
// Not found (round 17, 2026-11-20: not a dead end). A search box and the main ways
// in; and for an old wellness product link (/product/<slug>), live products named
// like it and a search for its words (notFoundHelp.js).
// ============================================================
// Addresses people type or guess, and where that page really is (2026-12-24).
export const ALSO = Object.freeze({ '/faq': '/help', '/faqs': '/help', '/support': '/help', '/login': '/account', '/signin': '/account', '/signup': '/account', '/register': '/account', '/profile': '/account',
  '/orders': '/account/orders', '/my-orders': '/account/orders', '/track': '/passport', '/track-order': '/passport', '/refund': '/refund-policy', '/refunds': '/refund-policy', '/return': '/returns',
  '/play': '/games', '/ludo': '/games/ludo', '/jewellery': '/fashion/jewellery', '/jewelry': '/fashion/jewellery', '/men': '/fashion/men', '/women': '/fashion/women', '/beauty': '/category/skin-care',
  '/home-living': '/homeliving', '/home': '/', '/bag': '/cart', '/deals': '/offers', '/sale': '/offers', '/privacy-policy': '/privacy', '/terms-and-conditions': '/terms', '/about-us': '/about', '/contact-us': '/contact' });

export default function NotFound() {
  const { pathname } = useLocation();
  const to = Object.prototype.hasOwnProperty.call(ALSO, pathname.replace(/\/+$/, '').toLowerCase()) ? ALSO[pathname.replace(/\/+$/, '').toLowerCase()] : null;
  return to ? <Navigate to={to} replace /> : <Missing />;
}

function Missing() {
  const { pathname } = useLocation();
  usePageMeta({ title: 'Page not found', path: pathname });
  // The server answers every address with the app, so this is what tells search engines there is no page here.
  useEffect(() => { const el = document.createElement('meta'); el.name = 'robots'; el.content = 'noindex'; document.head.appendChild(el); return () => el.remove(); }, []);
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const m = /^\/product\/([^/?#]+)/.exec(pathname || '');
  const words = m ? slugWords(m[1]) : [];
  const like = m ? similarByWords((products || []).filter((p) => Number(p.stock) > 0 && p.image), words, (p) => `${p.name} ${p.brand || ''}`, 4) : [];
  const go = (e) => { e.preventDefault(); const t = q.trim(); if (t) navigate(`/shop?q=${encodeURIComponent(t)}`); };
  return (
    <div className="container section">
      <div className="state">
        <span className="state-ic"><Icon name="leaf" size={32} /></span>
        <h1 style={{ fontSize: 'var(--text-4xl)' }}>{m ? 'No longer here' : '404'}</h1>
        <FunNote set="lost" className="fun--inline" />
        <p>{m ? 'This product is no longer in the shop — it may have sold out or been replaced.' : "We couldn't find that page. It may have moved, or the link is out of date."}</p>
        <form className="sora-nf__search" role="search" onSubmit={go}>
          <label className="sr-only" htmlFor="sora-nf-q">Search the shop</label>
          <input id="sora-nf-q" className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={words.length ? words.join(' ') : 'Search the shop'} />
          <button type="submit" className="btn">Search</button>
        </form>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          {words.length > 0 && <Link to={searchFor('wellness', words)} className="btn">Search for “{words.join(' ')}”</Link>}
          <Link to="/" className="btn btn-outline">Back home</Link>
          <Link to="/categories" className="btn btn-outline">All categories</Link>
        </div>
      </div>
      {like.length > 0 && (
        <section className="sora-nf__like" aria-labelledby="sora-nf-like-h">
          <h2 className="serif" id="sora-nf-like-h">You might be looking for</h2>
          <ul className="hx-offers__grid">
            {like.map((p) => (
              <li key={p.id}><Link to={`/product/${p.slug}`} className="hx-deals__card">
                <span className="hx-deals__img"><img src={smallPhoto(p.image, cardWidth())} alt="" width="300" height="300" loading="lazy" decoding="async" /></span>
                <span className="hx-deals__name">{p.name}</span>
                <span className="hx-deals__price"><b>{money(p.price)}</b></span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
