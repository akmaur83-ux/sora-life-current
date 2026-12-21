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

/** Tiers that get the whole site in their colours. Platinum is the premium tier (navy + wine). */
export const THEME_TIERS = Object.freeze(['platinum']);
const CLASS = { platinum: 'mt-plat' };
const STORE_KEY = 'sora-member-theme';
const SHEET = '/public/member-theme.css';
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

function ensureSheet() {
  let link = document.querySelector(`link[${LINK_ATTR}]`);
  if (!link) {
    link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = SHEET;
    link.setAttribute(LINK_ATTR, '');
    document.head.appendChild(link);
  }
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
    ensureSheet();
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
  if (!/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) return null;
  try { const t = localStorage.getItem('sora-member-theme-test'); return THEME_TIERS.includes(t) ? t : null; } catch { return null; }
}

/** Called once from main.jsx, before React renders: the remembered theme, so a member's page never flashes. */
export function bootMemberTheme() {
  if (typeof window === 'undefined') return;
  if (THEME_OFF.test(window.location.pathname)) return;
  const test = testTheme();
  if (test) { applyMemberTheme(test); return; }
  let tier = null;
  try { tier = localStorage.getItem(STORE_KEY); } catch { /* private mode */ }
  if (THEME_TIERS.includes(tier) && hasStoredSession()) applyMemberTheme(tier);
}
