// ============================================================
// Ways to earn with SORA Creator (owner, 2026-12-18: "jo earning ke trike mane tumhe btaye the unsab ko sora creators
// mein add kro unke bare mein sab details add kro taki sabko easily smz aye baki new new trike hum add krte rhenge").
// The owner's six, plus Live Shopping Host and Brand Scout which he kept, plus the SORA Store. Every way pays only for
// real product sales or real, approved work: never for bringing in other people, never a fee to join.
// To add a way later, add one object here; the page lists them in this order.
// ============================================================
export const START = {
  apply: { to: '/account/creator', label: 'Apply free' },
  store: { to: '/stores/my', label: 'Open your store' },
  talk: { to: '/contact', label: 'Talk to us' },
};

export const EARN_WAYS = Object.freeze([
  {
    id: 'sales', icon: 'bag', name: 'Independent Sales Partner', tag: 'Share SORA products, earn on every delivered order.',
    who: 'Anyone with an audience or a circle: Instagram, YouTube, WhatsApp, family and friends.',
    earn: '10% to 25% of each delivered order through your link or code. Your rate rises with your level, from 10% at Level 1 to 25% at Crown.',
    steps: ['Apply free and get your link and code.', 'Share the products you actually like.', 'Every order through them for 30 days is yours; commission is confirmed once the return window closes.'],
    rules: ['Your own orders don’t earn.', 'Cancelled and returned orders don’t earn; their commission is reversed.', 'Posts must say #ad.'],
    start: 'apply',
  },
  {
    id: 'store', icon: 'store', name: 'Personal SORA Store Owner', tag: 'Your own SORA store, your products, your prices.', isNew: true,
    who: 'Creators who want a shop of their own, with their name, photo, colours and layout.',
    earn: '15% to 20% of each product sold in your store (SORA sets it per product). You can price above SORA’s price, up to the MRP, as long as your total stays within 20%.',
    steps: ['Open your store with a Platinum or Platinum Royal membership and pick its look.', 'Add SORA products and set your prices.', 'Share your store link; SORA packs, ships and handles returns.'],
    rules: ['Never above the MRP printed on the pack.', 'What you earn on a product: at most 20%, all in.', 'Earnings are confirmed after delivery and the return window.'],
    start: 'store',
  },
  {
    id: 'ugc', icon: 'camera', name: 'SORA UGC Creator', tag: 'Make product videos, get paid for approved content.',
    who: 'People who shoot good reels, unboxings, tutorials and reviews, at any follower count.',
    earn: 'A fixed fee for each video SORA approves. The fee is on the brief before you start, so you know it upfront.',
    steps: ['Pick an open brief from SORA.', 'Shoot it your way, honestly.', 'Once approved, the fee is yours and SORA may use the video in its posts and ads.'],
    rules: ['No health or cure claims.', 'Your real opinion, always.', 'Posting on your own account? Say #ad.'],
    start: 'apply',
  },
  {
    id: 'live', icon: 'live', name: 'SORA Live Shopping Host', tag: 'Go live, show the products, earn on the session.',
    who: 'Natural talkers who enjoy demos and questions in real time.',
    earn: 'A fixed fee for each scheduled live session, plus your usual 10% to 25% on orders through your code during and after it.',
    steps: ['Book a slot with SORA.', 'Get the products and the talking points.', 'Go live on your channel or SORA’s; orders with your code are yours.'],
    rules: ['Prices and offers exactly as on the site.', 'No health or cure claims.', 'Label the live as #ad.'],
    start: 'apply',
  },
  {
    id: 'corporate', icon: 'building', name: 'SORA Corporate Sales Partner', tag: 'Bring companies for gifting and bulk orders.',
    who: 'People with company contacts: HR, admin, event and gifting teams.',
    earn: 'A commission on each delivered bulk order you bring, agreed in writing for that deal before the order is placed.',
    steps: ['Introduce the company to SORA.', 'SORA prepares the quote, the boxes and the invoice.', 'When the order is delivered and paid, your commission is confirmed.'],
    rules: ['The company pays SORA directly; you never handle their money.', 'SORA sets the prices.', 'One partner per company: whoever introduces it first.'],
    start: 'talk',
  },
  {
    id: 'b2b', icon: 'boxes', name: 'SORA B2B Reseller Partner', tag: 'Find shops and bulk buyers for SORA products.',
    who: 'People who know local stores, salons, gyms, pharmacies and wholesale buyers.',
    earn: 'A commission on the orders of each business you bring, for an agreed period, set in writing before they start.',
    steps: ['Introduce the business to SORA.', 'SORA agrees the wholesale terms with them.', 'Their delivered, paid orders earn you your share.'],
    rules: ['Real businesses only.', 'The business pays SORA directly.', 'SORA sets wholesale prices.'],
    start: 'talk',
  },
  {
    id: 'performance', icon: 'chart', name: 'SORA Performance Marketing Partner', tag: 'Run ads for SORA, earn fees plus performance pay.',
    who: 'Freelancers and agencies who run Meta and Google ads.',
    earn: 'A fee agreed for the campaign, plus an incentive tied to the results you deliver, both in writing before it runs.',
    steps: ['Pitch a plan and budget.', 'Run the ads with SORA-approved creatives and tracking links.', 'Results are read from the tracking; fees and incentives follow.'],
    rules: ['Ads say only what’s true on the site.', 'Spend only what SORA approves.', 'No fake reviews, urgency or medical claims.'],
    start: 'talk',
  },
  {
    id: 'scout', icon: 'compass', name: 'SORA Brand Scout', tag: 'Bring great brands to SORA.',
    who: 'People who know makers and founders: wellness, fashion, home, jewellery.',
    earn: 'A one-time bounty once the brand you introduce goes live and its first orders ship, plus a small share of its SORA sales for its first 3 months. Both are told to you before you introduce.',
    steps: ['Tell SORA about the brand.', 'SORA checks quality, licences and terms.', 'When it goes live and sells, you earn.'],
    rules: ['Genuine brands only, no copies.', 'The brand must agree to SORA’s terms.', 'Whoever introduces a brand first gets it.'],
    start: 'talk',
  },
]);

export const EARN_RULES = Object.freeze([
  'Joining is free, every way. SORA never charges you to earn.',
  'You earn on product sales and approved work only — never on bringing in other people.',
  'Paid membership never raises what you earn.',
  'PAN and bank details are checked once, before your first payout. Tax (TDS) is deducted as the law requires.',
  'Payouts to your bank are opening soon. Until then, everything you earn builds up in your dashboard.',
]);
