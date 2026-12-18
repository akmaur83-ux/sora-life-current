import { Link } from 'react-router-dom';

// ============================================================
// Explore our categories (owner, 2026-12-18: "jo homepage pe categories hai na jo 3,3 krke show hoti hain unko
// remove krke yeh design lga do ... side mein jo leaves vgera hai vo bhi lgane hain ... categories ka name apni wali
// se exchange kr dena ... apni site ke products ko hi crop krke lgao"). Takes the place of the three-up hero carousel
// under the Christmas band: eight categories as arch-topped cards, four to a row on every
// screen, each with a photograph of one of our own products from that category (BioSash, Mom's Trust, Luxiyomart),
// cropped square; botanical sprigs at the heading are our own render. No words in any picture.
// ============================================================
const IMG = '/public/img/home-cats';
// 2026-12-18 (owner): "wellness mein sea buckthorn biosash juice ki pic, clothing ki category bhi rakho, hair care skin
// care yeh sab ko merge krke ek category personal care ke name se". Personal Care opens the shop filtered to skin care,
// hair care, bath & body and personal care together; Clothing, Leather Jackets, Home & Living and Jewellery open their fashion and home pages.
const PERSONAL_CARE = '/shop?category=personal-care,skin-care,hair-care,bath-body';
export const HOME_CATEGORIES = Object.freeze([
  { slug: 'wellness', name: 'Wellness', alt: 'A tin of BioSash Sea Buckthorn Diabo Juice with sea buckthorn berries and cucumber' },
  { slug: 'personal-care', name: 'Personal Care', href: PERSONAL_CARE, alt: 'Mom’s Trust Vitamin C Face Wash on a stone with oranges and lemons' },
  { slug: 'clothing', name: 'Clothing', href: '/fashion', alt: 'A woman wrapped in a handwoven Kullu wool shawl' },
  { slug: 'supplements', name: 'Supplements', alt: 'A bottle of Luxiyomart Vitronex multivitamin tablets on a wooden table' },
  { slug: 'juices-drinks', name: 'Juices & Drinks', alt: 'A bottle of BioSash BioSip sea buckthorn drink with fresh berries' },
  // Men's Care and Groceries gave way to Leather Jackets and Jewellery (owner, 2026-12-18).
  { slug: 'leather-jackets', name: 'Leather Jackets', href: '/fashion/c/mens-leather-jackets', alt: 'A smiling man in a black leather jacket' },
  { slug: 'home-living', name: 'Home & Living', href: '/homeliving', alt: 'Cushions in sage, cream and navy with a knitted throw' },
  { slug: 'jewellery', name: 'Jewellery', href: '/fashion/jewellery', alt: 'A diamond pendant and drop earrings on satin, a ring on the wearer’s hand' },
].map((c) => Object.freeze({ ...c, href: c.href || `/category/${c.slug}`, image: `${IMG}/${c.slug}.webp` })));

const Arrow = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);

export default function HomeCategories({ items = HOME_CATEGORIES }) {
  return (
    <section className="hc" aria-labelledby="hc-title">
      <img className="hc-leaf hc-leaf--l" src={`${IMG}/leaves.webp`} alt="" width="220" height="407" decoding="async" />
      <img className="hc-leaf hc-leaf--r" src={`${IMG}/leaves.webp`} alt="" width="220" height="407" decoding="async" />
      <div className="hc-head">
        <p className="hc-eyebrow"><span aria-hidden="true" />Shop by category<span aria-hidden="true" /></p>
        <h2 id="hc-title" className="hc-title">Explore our <em>categories</em></h2>
        <p className="hc-sub">Wellness, care, clothing and home, from BioSash, Mom’s Trust, Luxiyomart and more</p>
      </div>
      <ul className="hc-grid">
        {items.map((c, k) => (
          <li key={c.slug}>
            <Link to={c.href} className="hc-card">
              <span className="hc-arch"><img src={c.image} alt={c.alt} width="480" height="480" loading={k < 4 ? 'eager' : 'lazy'} decoding="async" /></span>
              <span className="hc-name">{c.name}</span>
              <span className="hc-go" aria-hidden="true"><Arrow /></span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="hc-foot">
        <Link to="/categories" className="hc-all">View all categories <Arrow /></Link>
      </div>
    </section>
  );
}
