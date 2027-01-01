// ============================================================
// SORA LIFE — stylesheet bundler
//
//   node build/build-css.mjs        (rollup.config.mjs also calls buildCss())
//
// The storefront used to link 30 separate stylesheets from index.html. Every
// one of them is render-blocking, so on a mid-range Android over Slow 4G the
// browser opened 30 requests and could not paint until the last of them
// landed — and, because the assets are unhashed and served
// `max-age=0, must-revalidate`, a repeat visit re-validated all 30 again.
//
// It lives in build/ rather than scripts/ because .vercelignore excludes
// scripts/ from the deployment — a build step in there is not uploaded, and
// `npm run build` fails on Vercel while succeeding locally.
//
// This concatenates them, IN THE EXACT ORDER index.html declared them, into
// two files:
//
//   public/app.css           the storefront — one render-blocking request
//   public/app-deferred.css  admin / passport / creator, injected by
//                            src/main.jsx after first paint
//
// Order is the whole ballgame here: the architecture is cascade-ordered
// (v2-* deliberately loads last so it wins on equal specificity without
// !important), so STOREFRONT below must stay in its current sequence, and a
// new stylesheet must be appended in the position it would have occupied in
// index.html.
//
// Splitting the deferred four out moves them from the middle of the cascade
// to the end. That was verified safe rather than assumed: they share ZERO
// selectors with any storefront sheet that now loads before them, and they
// declare no bare element/:root rules, so nothing in the storefront can
// change. They are namespaced .adm / .ap-* / .psp / .ck-* / .crp / .crob.
//
// Every url() in these files is absolute (/public/...) or a data: URI, so
// concatenation cannot break a relative reference.
// ============================================================
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { remapCss } from './member-theme-remap.mjs';
import { rubyTheme } from './member-theme-royal.mjs';
import { stripCss } from './strip-css.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Storefront, in cascade order. This is the order index.html used.
const STOREFRONT = [
  'src/styles/tokens.css',
  'src/styles/base.css',
  'src/styles/components.css',
  'src/styles/layout.css',
  'src/styles/pages.css',
  'src/styles/pdp.css',
  'src/styles/home.css',
  'src/styles/promotions.css',
  'src/styles/v2-foundation.css',
  'src/styles/v2-header.css',
  'src/styles/v2-card.css',
  'src/styles/v2-home.css',
  // The elite homepage: chapter plates, banners, pop-ups (2026-12-19). Straight after v2-home on purpose.
  'src/styles/home-elite.css',
  'src/styles/v2-shop.css',
  'src/styles/v2-pdp.css',
  'src/styles/v2-cart-checkout.css',
  'src/styles/v2-mobile-cart.css',
  // After both v2-pdp and the cart sheets, because the ticket cards and the
  // offers panel live inside surfaces those two style.
  'src/styles/coupons.css',
  'src/styles/info.css',
  'src/styles/homepage-appearance.css',
  'src/styles/v2-home-marketplace.css',
  'src/styles/v2-home-discovery.css',
  // The dark leaderboard block and the .sl-dark tokens the portal reuses.
  'src/styles/leaderboard.css',
  'src/styles/category-spotlight.css',
  'src/styles/storefront-motion.css',
  'src/styles/storefront-background.css',
  'src/styles/storefront-refinements.css',
  // The fashion doorway on the wellness homepage. Nothing else of the
  // fashion store is on the critical path — its sheet is deferred below.
  'src/styles/fashion-banner.css',
  'src/styles/fashion-choice.css',
  // The SORA design system (2026-11-13 redesign): headings, breadcrumbs, skeletons, the reveal.
  'src/styles/sora-ds.css',
  // The New Year band and its header (2026-12-27), namespaced .sora-ny / html.sora-nytop.
  'src/styles/new-year.css',
  // The notification bell and its panel in every storefront header (2026-12-21), namespaced .sn-*.
  'src/styles/notifications.css',
  // Last: what an admin sets on an editable section (text position, a photograph's colour).
  // It matches only those settings' attributes, so with nothing published it changes nothing.
  'src/styles/storefront-sections.css',
];

// Routes outside the shop: /admin, /passport, /creator. No customer browsing
// the storefront ever needs these bytes on the critical path.
const DEFERRED = [
  'src/admin/admin.css',
  'src/styles/passport.css',
  'src/styles/creator.css',
  'src/styles/creator-expressive.css',
  'src/styles/creator-tier.css',
  // The studio shell + dashboard: re-points the tokens above to the light palette. Last on purpose.
  'src/styles/creator-dashboard.css',
  // Creator Game v1 (2026-11-22): badges, Bharat Yatra, league, Wrapped, cha-ching.
  'src/styles/creator-game.css',
  // SORA Stores (0074, 2026-12-22): the stores, their product pages and the owner's desk.
  'src/styles/shops.css',
  // The fashion store (/fashion): its own shell and pages, namespaced .fs-*.
  'src/styles/fashion.css',
  'src/styles/fashion-departments.css',
  // The grocery store (/grocery): its own shell and homepage, namespaced .gs-*.
  'src/styles/grocery.css',
  // The Home & Living store (/homeliving): its own shell and homepage, namespaced .hl-*.
  'src/styles/homeliving.css',
  // The lifestyle storefront (/lifestyle): its own shell and homepage, namespaced .ls-*.
  'src/styles/lifestyle.css',
  // SORA LIFE membership (/membership) and SORA Creator (/creators), 2026-12-18: namespaced .sc-*.
  'src/styles/circle.css',
  // Chirpy's games (/games), 2026-12-24: namespaced .gm*, .ld*, .ds*.
  'src/styles/games.css',
  // The member's welcome film (2026-12-21), namespaced .mw*: loaded before it plays (MemberWelcome.jsx).
  'src/styles/member-welcome.css',
  // Sharing the member card (2026-12-26): the wallet's section, the film studio and /card/:code; .csw, .cs, .csi, .cp.
  'src/styles/card-share.css',
];

// A signed-in Platinum member's site (2026-12-21): navy, wine and gold over every store. Loaded only for
// them, by src/lib/memberTheme.js, so nobody else downloads a byte of it.
const MEMBER_THEME = [
  'src/styles/member-theme.css',
];
// Ruby members only, after the colour turn (2026-12-27: the New Year band's Ruby touches).
const RUBY_ONLY = [
  'src/styles/member-ruby.css',
];

function bundle(files, outFile, label) {
  const parts = files.map((rel) => {
    const css = readFileSync(resolve(ROOT, rel), 'utf8');
    return `/* ═══ ${rel} ═══ */\n${css.trim()}\n`;
  });
  const banner = `/* GENERATED by scripts/build-css.mjs — do not edit.\n`
    + `   Edit the sources listed below, then run: npm run build\n`
    + `   ${label}: ${files.length} stylesheets, in cascade order. */\n`;
  const out = banner + stripCss(parts.join('\n'));
  mkdirSync(resolve(ROOT, 'public'), { recursive: true });
  writeFileSync(resolve(ROOT, outFile), out);
  return out.length;
}

// The storefront sheets whose literal greens are re-coloured for a Platinum member (member-theme-remap.mjs).
const REMAP_FROM = [...STOREFRONT, 'src/styles/fashion.css', 'src/styles/fashion-departments.css', 'src/styles/grocery.css',
  'src/styles/homeliving.css', 'src/styles/lifestyle.css'];

function buildMemberTheme() {
  const remap = remapCss(REMAP_FROM.map((rel) => readFileSync(resolve(ROOT, rel), 'utf8')).join('\n'));
  const own = MEMBER_THEME.map((rel) => `/* ═══ ${rel} ═══ */\n${readFileSync(resolve(ROOT, rel), 'utf8').trim()}\n`).join('\n');
  const out = `/* GENERATED by build/build-css.mjs — do not edit.\n`
    + `   Platinum member theme: the storefront's own greens re-coloured (build/member-theme-remap.mjs), then\n`
    + `   src/styles/member-theme.css, which wins where both speak. */\n`
    + `/* ═══ remapped colours ═══ */\n${remap}\n\n${own}`;
  writeFileSync(resolve(ROOT, 'public/member-theme.css'), stripCss(out));
  // Ruby: the same sheet in emerald and rose gold, then Ruby's own touches (member-ruby.css), which keep their colours as written.
  const rubyOwn = RUBY_ONLY.map((rel) => `/* ═══ ${rel} ═══ */\n${readFileSync(resolve(ROOT, rel), 'utf8').trim()}\n`).join('\n');
  writeFileSync(resolve(ROOT, 'public/member-theme-royal.css'), stripCss(`${rubyTheme(out)}\n\n${rubyOwn}`));
  return out.length;
}

export function buildCss() {
  const a = bundle(STOREFRONT, 'public/app.css', 'storefront');
  const b = bundle(DEFERRED, 'public/app-deferred.css', 'admin / passport / creator');
  const c = buildMemberTheme();
  console.log(`  css: public/app.css          ${STOREFRONT.length} sheets, ${(a / 1024).toFixed(0)} KB raw`);
  console.log(`  css: public/app-deferred.css ${DEFERRED.length} sheets, ${(b / 1024).toFixed(0)} KB raw (not render-blocking)`);
  console.log(`  css: public/member-theme.css ${MEMBER_THEME.length} sheet, ${(c / 1024).toFixed(0)} KB raw (Platinum members only)`);
  return { storefront: a, deferred: b, member: c };
}

// Runnable on its own for a CSS-only rebuild during design work.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) buildCss();
