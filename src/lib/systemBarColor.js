// ============================================================
// Phone status bar follows the page (owner, 2026-12-21).
//
// The installed app (and Chrome on Android) paints the strip at the very top of the
// phone in the page's <meta name="theme-color">. It used to be a fixed forest green
// on every page, which clashed with the cream storefront, the winter-blue home and the
// black / navy membership hub. This reads the colour that is actually painted at the
// top edge of the page and puts it in theme-color, so the strip blends into the page:
// cream on the shop, blue on the winter home, black on the Gold hub, navy on Platinum.
//
// It reads the page, not a route table, because the top colour also changes inside a
// page (a tier switch on the hub, the storefront theme from the admin, a season).
//
// A page can force a colour by putting data-bar-color="#RRGGBB" on its top element.
// The strip at the bottom of the phone is the system navigation bar: an installed web
// app takes that from the manifest's theme_color, which a page cannot change.
// ============================================================

const COLOR_RE = /rgba?\([^)]*\)|#[0-9a-f]{3,8}\b/gi;

function parseColor(str) {
  if (!str) return null;
  const s = str.trim();
  if (s[0] === '#') {
    let h = s.slice(1);
    if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = (i) => parseInt(h.slice(i, i + 2), 16);
    return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 };
  }
  const m = s.match(/rgba?\(([^)]*)\)/i);
  if (!m) return null;
  const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
  if (parts.length < 3 || parts.slice(0, 3).some(Number.isNaN)) return null;
  const a = parts.length > 3 && !Number.isNaN(parts[3]) ? parts[3] : 1;
  return { r: parts[0], g: parts[1], b: parts[2], a };
}

/** The colour this element paints at the given edge, or null if it paints nothing we can read. */
function paintedColor(el, edge) {
  let cs;
  try { cs = getComputedStyle(el); } catch { return null; }
  if (cs.visibility === 'hidden' || cs.display === 'none') return null;
  const opacity = parseFloat(cs.opacity);
  if (opacity === 0) return null;
  const k = Number.isNaN(opacity) ? 1 : opacity;
  // A vertical gradient: its first stop is what shows at the top, its last at the bottom.
  const img = cs.backgroundImage;
  if (img && img !== 'none' && /gradient\(/i.test(img) && !/url\(/i.test(img)) {
    const stops = (img.match(COLOR_RE) || []).map(parseColor).filter(Boolean);
    if (stops.length) {
      const c = edge === 'top' ? stops[0] : stops[stops.length - 1];
      return { ...c, a: c.a * k };
    }
  }
  const bg = parseColor(cs.backgroundColor);
  if (bg && bg.a > 0) return { ...bg, a: bg.a * k };
  return null;
}

const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();

/** The colour painted at one point of the viewport, as #RRGGBB. */
function pointColor(x, y, edge) {
  const stack = document.elementsFromPoint(x, y);
  for (const el of stack) {
    const forced = el.getAttribute && el.getAttribute('data-bar-color');
    if (forced && parseColor(forced)) return hex(parseColor(forced));
  }
  // Front to back, until the colours stack up to fully opaque.
  let r = 0; let g = 0; let b = 0; let a = 0;
  const seen = new Set(stack);
  const layers = [...stack];
  if (!seen.has(document.body)) layers.push(document.body);
  if (!seen.has(document.documentElement)) layers.push(document.documentElement);
  for (const el of layers) {
    const c = paintedColor(el, edge);
    if (!c) continue;
    const f = (1 - a) * c.a;
    r += c.r * f; g += c.g * f; b += c.b * f; a += f;
    if (a > 0.995) break;
  }
  if (a < 0.995) { const f = 1 - a; r += 255 * f; g += 255 * f; b += 255 * f; } // the canvas behind everything
  return hex({ r, g, b });
}

/**
 * The colour painted along the very top (or bottom) edge of the viewport, as #RRGGBB.
 * Five points across the width; the colour most of them show wins, so one selected chip
 * or a logo under one point does not tint the whole bar.
 */
export function edgeColor(edge = 'top') {
  if (typeof document === 'undefined' || !document.elementsFromPoint) return null;
  const w = window.innerWidth || document.documentElement.clientWidth;
  const h = window.innerHeight || document.documentElement.clientHeight;
  if (!w || !h) return null;
  const y = edge === 'top' ? 1 : h - 2;
  const counts = new Map();
  let best = null;
  for (const f of [0.5, 0.05, 0.95, 0.25, 0.75]) {
    const c = pointColor(Math.round(w * f), y, edge);
    const n = (counts.get(c) || 0) + 1;
    counts.set(c, n);
    if (!best || n > counts.get(best)) best = c;
  }
  return best;
}

function setThemeColor(color) {
  let metas = document.querySelectorAll('meta[name="theme-color"]');
  if (!metas.length) {
    const m = document.createElement('meta');
    m.setAttribute('name', 'theme-color');
    document.head.appendChild(m);
    metas = [m];
  }
  metas.forEach((m) => { if (m.getAttribute('content') !== color) m.setAttribute('content', color); });
}

let started = false;

/** Keep <meta name="theme-color"> matched to the top of the page. Safe to call once at startup. */
export function startSystemBarColor() {
  if (started || typeof window === 'undefined' || typeof document === 'undefined') return;
  started = true;

  let last = 0;
  let timer = 0;
  const run = () => {
    timer = 0;
    last = Date.now();
    const c = edgeColor('top');
    if (c) setThemeColor(c);
  };
  // The page changing by itself (a slide, a photo arriving) is read at most once a second and when the phone is free: each
  // read makes the browser finish its layout first, and on the homepage that was a second of work while it opened (2026-12-24).
  let calm = 0;
  const idle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 1200 }) : window.setTimeout(fn, 200));
  const scheduleCalm = () => {
    if (calm) return;
    calm = window.setTimeout(() => idle(() => { calm = 0; run(); }), Math.max(520, 1000 - (Date.now() - last)));
  };
  // At most four reads a second; the last change always gets read.
  const schedule = () => {
    if (timer) return;
    const wait = Math.max(0, 250 - (Date.now() - last));
    timer = window.setTimeout(() => window.requestAnimationFrame(run), wait);
  };
  // Colours that fade in (the hub's tier switch takes 0.45 s) settle after the change.
  const scheduleSettled = () => { schedule(); window.setTimeout(schedule, 520); };

  scheduleCalm();
  window.addEventListener('load', scheduleCalm);
  // While the page is moving the colour is left alone: a read in the middle of a scroll made the browser finish its layout there
  // and then, a dropped frame each time. It is read once the scroll rests (2026-12-30).
  let rest = 0;
  window.addEventListener('scroll', () => { window.clearTimeout(rest); rest = window.setTimeout(schedule, 220); }, { passive: true });
  window.addEventListener('resize', schedule);
  window.addEventListener('popstate', scheduleSettled);
  window.addEventListener('pageshow', scheduleSettled);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
  // A wide browser window has no strip to colour: there the page changing by itself is not followed (2026-12-30, speed).
  const wide = window.matchMedia?.('(min-width: 900px) and (display-mode: browser)').matches;
  if (wide) return;
  document.addEventListener('transitionend', scheduleCalm, true);
  document.addEventListener('animationend', scheduleCalm, true);
  if (typeof MutationObserver === 'function') {
    new MutationObserver(scheduleCalm).observe(document.documentElement, {
      subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'data-hub', 'data-bar-color'],
    });
  }
}
