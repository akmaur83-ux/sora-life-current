// ============================================================
// The member's own site (owner, 2026-12-21: "premium member ko site sari premium theme mein hi dikhe jo theme
// hai blue wine ... full luxury feel ... ribbons ... effects ya premium stickers"). A signed-in Platinum member
// sees every storefront in midnight blue and wine with gold: <html> gets the class `mt-plat` and the stylesheet
// public/member-theme.css (src/styles/member-theme.css), which nobody else downloads.
//
// Only the look changes. Nothing here touches prices, points, the cart, checkout or payment.
//
// To avoid a flash on every page load, the last answer is remembered on this device and put back before the
// first paint, but only while a Supabase session is stored; MemberTheme.jsx then checks the membership again
// and takes the theme off if it no longer applies (signed out, another tier, membership ended).
// ============================================================

import { demoTier } from './notifications.js';

/** Tiers that get the whole site in their colours. Platinum is the premium tier (navy + wine); Ruby has it too (2026-12-24). */
export const THEME_TIERS = Object.freeze(['platinum', 'royal']);
const CLASS = { platinum: 'mt-plat', royal: 'mt-plat' };
const STORE_KEY = 'sora-member-theme';
// One set of rules, two colourings: Ruby's sheet is Platinum's in emerald and rose gold (build/member-theme-royal.mjs).
const SHEET = { platinum: '/public/member-theme.css', royal: '/public/member-theme-royal.css' };
const LINK_ATTR = 'data-member-theme-css';

/** Pages that keep their own plain look: the admin, printouts and the creator studio. */
export const THEME_OFF = /^\/(admin|invoice|gift-receipt|passport|creator)(\/|$)/;

export const themeFor = (member) => (member?.active && THEME_TIERS.includes(member?.tier) ? member.tier : null);

let observer = null;

/** Keep the member sheet the last stylesheet in <head>, so it wins over app-deferred.css when that arrives later. */
function keepLast(link) {
  if (observer || typeof MutationObserver === 'undefined') return;
  observer = new MutationObserver(() => {
    const head = document.head;
    if (link.isConnected && head.lastElementChild !== link) {
      const later = link.nextElementSibling;
      // Only a stylesheet added after ours needs us to move; scripts and meta tags don't touch the cascade.
      let n = later;
      while (n) { if (n.tagName === 'LINK' || n.tagName === 'STYLE') { head.appendChild(link); break; } n = n.nextElementSibling; }
    }
  });
  observer.observe(document.head, { childList: true });
}

function ensureSheet(tier) {
  let link = document.querySelector(`link[${LINK_ATTR}]`);
  if (!link) {
    link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = SHEET[tier];
    link.setAttribute(LINK_ATTR, '');
    document.head.appendChild(link);
  }
  if (link.getAttribute('href') !== SHEET[tier]) link.href = SHEET[tier];
  keepLast(link);
  return link;
}

/** Put the theme on (tier) or take it off (null). Safe to call repeatedly. */
export function applyMemberTheme(tier) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const cls = tier ? CLASS[tier] : null;
  Object.values(CLASS).forEach((c) => { if (c !== cls) root.classList.remove(c); });
  if (cls) {
    ensureSheet(tier);
    root.classList.add(cls);
    root.dataset.memberTheme = tier;
  } else {
    delete root.dataset.memberTheme;
  }
}

export function rememberMemberTheme(tier) {
  try { if (tier) localStorage.setItem(STORE_KEY, tier); else localStorage.removeItem(STORE_KEY); } catch { /* private mode */ }
}

function hasStoredSession() {
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && /^sb-.*-auth-token$/.test(k)) return true;
    }
  } catch { /* private mode */ }
  return false;
}

/** Local test hook: on localhost only, `sora-member-theme-test` in localStorage shows the theme without signing in. */
export function testTheme() {
  if (typeof window === 'undefined') return null;
  const demo = demoTier(); if (demo) return THEME_TIERS.includes(demo) ? demo : null; // the preview builds' demo mode; never the live domain
  if (!/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) return null;
  try { const t = localStorage.getItem('sora-member-theme-test'); return THEME_TIERS.includes(t) ? t : null; } catch { return null; }
}

// The opening mark (round 2, 2026-12-21): the first page of each visit opens on the Platinum crest drawing itself in
// gold over midnight blue, then the page shows through. Under 1.7 s, never takes a tap, not under reduced motion.
// Plain DOM with its own inline styles: it runs before React and before member-theme.css has arrived.
const SPLASH_CSS = `
.mt-splash{position:fixed;inset:0;z-index:2147483000;pointer-events:none;display:grid;place-items:center;
background:radial-gradient(70% 55% at 50% 42%,#1E3A7A 0%,#0F1D44 45%,#050B1C 100%);animation:mts-out .55s ease 1.15s forwards}
.mt-splash__in{position:relative;z-index:1;display:grid;justify-items:center;gap:14px;animation:mts-fade .5s ease .9s forwards}
.mt-splash svg{width:88px;height:88px;filter:drop-shadow(0 6px 18px rgba(232,207,142,.35))}
.mt-splash .r{stroke-dasharray:100;stroke-dashoffset:100;animation:mts-draw .8s cubic-bezier(.6,0,.2,1) .1s forwards}
.mt-splash .c{opacity:0;transform:translateY(-8px);transform-origin:center;animation:mts-crown .45s ease .55s forwards}
.mt-splash b{font:600 12px/1 Inter,system-ui,sans-serif;letter-spacing:.5em;color:#E8CF8E;padding-left:.5em;opacity:0;animation:mts-up .45s ease .5s forwards}
.mt-splash i{display:block;height:1px;width:0;background:linear-gradient(90deg,transparent,#E8CF8E,transparent);animation:mts-line .6s ease .55s forwards}
@keyframes mts-draw{to{stroke-dashoffset:0}}@keyframes mts-crown{to{opacity:1;transform:none}}
@keyframes mts-up{to{opacity:1}}@keyframes mts-line{to{width:150px}}
@keyframes mts-fade{to{opacity:0;transform:scale(1.06)}}@keyframes mts-out{to{opacity:0;visibility:hidden}}
@media (prefers-reduced-motion:reduce){.mt-splash{display:none}}`;
const SPLASH_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="mtsg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6E6B4"/><stop offset=".45" stop-color="#B8913E"/><stop offset=".7" stop-color="#F3DE9C"/><stop offset="1" stop-color="#A98030"/></linearGradient></defs>'
  + '<circle cx="32" cy="32" r="29" fill="#0A1430"/><circle class="r" cx="32" cy="32" r="29.5" fill="none" stroke="url(#mtsg)" stroke-width="2.6" pathLength="100" transform="rotate(-90 32 32)"/>'
  + '<g class="c"><path d="M19 41 17 23l8.5 7L32 18l6.5 12 8.5-7-2 18Z" fill="url(#mtsg)"/><rect x="19" y="43" width="26" height="3.6" rx="1.6" fill="url(#mtsg)"/></g></svg>';

/** The same crest in Ruby's colours. */
const inRuby = (s) => [['#1E3A7A', '#1D6B4C'], ['#0F1D44', '#0B3325'], ['#050B1C', '#03110B'], ['#0A1430', '#06231A'], ['#E8CF8E', '#EBC29C'], ['#F6E6B4', '#FFE9D2'], ['#B8913E', '#B98560'], ['#F3DE9C', '#F2D2B4'], ['#A98030', '#A9744E'], ['232,207,142', '235,194,156'], ['SORA PLATINUM', 'SORA RUBY']].reduce((a, [x, y]) => a.split(x).join(y), s);

function playSplash(tier) {
  const dress = tier === 'royal' ? inRuby : (s) => s;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (sessionStorage.getItem('sora-pt-splash')) return;
    sessionStorage.setItem('sora-pt-splash', '1');
  } catch { return; }
  const style = document.createElement('style');
  style.textContent = dress(SPLASH_CSS);
  const el = document.createElement('div');
  el.className = 'mt-splash';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = dress(`<div class="mt-splash__in">${SPLASH_SVG}<b>SORA PLATINUM</b><i></i></div>`);
  const show = () => {
    document.head.appendChild(style);
    document.body.appendChild(el);
    setTimeout(() => { el.remove(); style.remove(); }, 1900);
  };
  if (document.body) show(); else document.addEventListener('DOMContentLoaded', show, { once: true });
}

/** Called once from main.jsx, before React renders: the remembered theme, so a member's page never flashes. */
export function bootMemberTheme() {
  if (typeof window === 'undefined') return;
  if (THEME_OFF.test(window.location.pathname)) return;
  const test = testTheme();
  let splashTest = false;
  try { splashTest = Boolean(test) && localStorage.getItem('sora-member-splash-test') === '1'; } catch { /* private mode */ }
  if (test) { applyMemberTheme(test); if (splashTest) playSplash(test); return; }
  let tier = null;
  try { tier = localStorage.getItem(STORE_KEY); } catch { /* private mode */ }
  if (THEME_TIERS.includes(tier) && hasStoredSession()) { applyMemberTheme(tier); playSplash(tier); }
}
