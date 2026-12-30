import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { categories } from '../data/categories.js';
import { branding } from '../lib/settings.js';
import { hasContactChannel, socialLinks, telHref } from '../lib/company.js';
import { useConsumerCare } from '../lib/consumerCare.js';
import InstallApp from './InstallApp.jsx';
import { BRANDS } from '../lib/brands.js';
import FunNote from './FunNote.jsx';
import ChirpyBuddy from './ChirpyBuddy.jsx';
import ConsentBanner from './ConsentBanner.jsx';
import { openConsent } from '../lib/consent.js';
import { useIsAdmin } from '../lib/adminAuth.jsx';
import { FREE_FROM_TEXT } from '../lib/deliveryRule.js';

// ============================================================
// Footer.
//
// RULE FOR THIS FILE: every link goes somewhere real, and every line is
// something the business has actually configured. No placeholders.
//
// The information architecture below intentionally contains only real routes.
// Optional contact/social details are sanitized and render only when an admin
// has configured them. The trust row states operational facts implemented by
// server pricing, checkout and customer order history — not marketing claims.
//
// Consumer care is on every page, every store: the business name, address,
// phone, email and hours the Contact & help page publishes (consumerCare.js),
// each shown only when the admin has set it.
// ============================================================
export default function Footer() {
  const isAdmin = useIsAdmin(); // customers never see a way into the admin (owner, 2026-12-26); an admin signed in does
  const info = useConsumerCare();
  const socials = socialLinks(info);
  const name = branding?.siteName || 'SORA LIFESTYLE';

  return (
    <>
    {/* A sticker and a little joke on every page, and one that peeks in while scrolling (2026-12-19). */}
    <FunNote band />
    <ChirpyBuddy />
    <ConsentBanner />
    <footer className="ftr">
      <div className="container">
        <div className="ftr__top">
          <div className="ftr__brand">
            {/* The site's one logo, the sparrow (owner, 2026-11-16), its lettering in cream for the dark footer. */}
            <Link to="/" className="ftr__logo" aria-label={`${branding.siteName} home`}>
              <img src="/assets/sora-lifestyle-bird-light.webp" alt="" width="494" height="156" loading="lazy" decoding="async" />
            </Link>
            <p>A marketplace for wellness, personal care and everyday essentials.</p>
            {hasContactChannel(info) && (
              <section className="ftr__care" id="consumer-care" aria-labelledby="ftr-care-h">
                <h4 id="ftr-care-h">Consumer care</h4>
                {info.legalName && <p className="ftr__care-name">{info.legalName}</p>}
                {info.address && <address className="ftr__care-address">{info.address}</address>}
                {(info.email || info.phone) && (
                  <div className="ftr__contact" aria-label="Store contact details">
                    {info.phone && <a href={telHref(info.phone)}>{info.phone}</a>}
                    {info.email && <a href={`mailto:${info.email}`}>{info.email}</a>}
                  </div>
                )}
                {info.hours && <p className="ftr__care-hours">{info.hours}</p>}
              </section>
            )}
            {socials.length > 0 && (
              <div className="ftr__social" aria-label="Official social profiles">
                {socials.map((social) => (
                  <a key={social.key} href={social.url} target="_blank" rel="noopener noreferrer nofollow"
                    aria-label={social.label} className="ftr__social-link">
                    <Icon name={social.icon} size={17} stroke={1.6} />
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="ftr__col">
            <h4>Shop</h4>
            <Link to="/shop">All products</Link>
            <Link to="/offers">Offers &amp; deals</Link>
            <Link to="/brands">Our brands</Link>
            <Link to="/new">New arrivals</Link>
            <Link to="/fashion/wedding">Wedding edit</Link>
            <Link to="/categories">All categories</Link>
            <Link to="/hamper">Build a hamper</Link>
            <Link to="/gifts">Gift finder</Link>
            <Link to="/sell">Sell on SORA</Link>
            <Link to="/sell#bulk">Bulk &amp; corporate gifts</Link>
            <Link to="/guides">Care guides</Link>
            <Link to="/fashion/winter">The Winter edit</Link>
            <Link to="/fashion/leather">Everything leather</Link>
            {categories.slice(0, 3).map((c) => (
              <Link key={c.slug} to={`/category/${c.slug}`}>{c.name}</Link>
            ))}
          </div>

          <div className="ftr__col">
            <h4>Account</h4>
            <Link to="/account">My account</Link>
            <Link to="/account/orders">Orders</Link>
            <Link to="/passport">Track your order</Link>
            <Link to="/wishlist">Wishlist</Link>
            <Link to="/chirpy">Chirpy’s Nest</Link>
            <Link to="/games">Games with Chirpy</Link>
            {/* Shown only when the browser offers to install the site (InstallApp.jsx). */}
            <InstallApp />
          </div>

          <div className="ftr__col">
            <h4>Company</h4>
            <Link to="/about">About {name}</Link>
            <Link to="/contact">Contact &amp; help</Link>
            <Link to="/help">Help &amp; FAQ</Link>
            <Link to="/account/creator">Creator Program</Link>
            <Link to="/creators">Creator ranks &amp; rates</Link>
            <Link to="/membership">SORA Membership</Link>
          </div>

          <div className="ftr__col">
            <h4>Legal</h4>
            <Link to="/privacy">Privacy</Link>
            <Link to="/terms">Terms</Link>
            <Link to="/shipping">Shipping</Link>
            <Link to="/returns">Returns &amp; refunds</Link>
            <Link to="/grievance">Grievance Redressal</Link>
          </div>
        </div>

        {/* 2026-11-13 redesign: the brands row, how to pay, and the app — one band above the trust line. */}
        <div className="ftr__brands" aria-label="Our brands">
          <h4>Our brands</h4>
          <div className="ftr__brandlist">
            {BRANDS.map((b) => <Link key={b.id} to={b.page}>{b.name}</Link>)}
          </div>
        </div>
        <div className="ftr__pay">
          <div>
            <h4>Pay your way</h4>
            <p className="ftr__paylist"><span>UPI</span><span>Credit &amp; debit cards</span><span>Net banking</span><span>Cash on Delivery</span></p>
            <p className="ftr__paynote">Payments are processed securely at checkout; the options for your order are shown there.</p>
          </div>
          <div className="ftr__app">
            <h4>The SORA app</h4>
            <p>Install it from this site: one tap from your home screen, and what you’ve browsed opens offline.</p>
            <InstallApp label="Get the SORA app" />
            <Link to="/app">iPhone and Android: how to add it</Link>
          </div>
        </div>

        <div className="ftr__trust">
          <span><Icon name="lock" size={17} /> Secure checkout</span>
          <span><Icon name="truck" size={17} /> {FREE_FROM_TEXT}</span>
          <span><Icon name="shield" size={17} /> Genuine products</span>
          <span><Icon name="package" size={17} /> Order tracking in your account</span>
        </div>

        <div className="ftr__bottom">
          <p>© {new Date().getFullYear()} {info.legalName || name}.</p>
          <div className="ftr__legal">
            <button type="button" className="ftr__admin-link ftr__choices" onClick={openConsent}>Cookie &amp; message choices</button>
            {isAdmin && <Link to="/admin" className="ftr__admin-link">Admin</Link>}
          </div>
        </div>
      </div>
    </footer>
    </>
  );
}
