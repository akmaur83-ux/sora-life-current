// ============================================================
// The storefront's first data, from the site's own CDN (2026-12-22; server side: api/_lib/storefrontSnapshot.js).
// Asked for as soon as the bundle runs, before React mounts. Null when it is missing, slow or malformed:
// the caller then reads the tables directly, exactly as before.
// ============================================================
const LISTS = ['products', 'categories', 'settings', 'variants', 'media', 'promotions'];
const FRESH_MS = 2 * 60 * 1000;

export function validSnapshot(s) {
  return Boolean(s) && LISTS.every((k) => Array.isArray(s[k])) && s.products.length > 0;
}

/** Older than two minutes (or no date): worth reading the live rows in the background. */
export function snapshotIsOld(s, now = Date.now()) {
  const at = Date.parse(s?.at || '');
  return !Number.isFinite(at) || now - at > FRESH_MS;
}

export async function fetchSnapshot({ fetchImpl = fetch, timeoutMs = 2500 } = {}) {
  try {
    const r = await fetchImpl('/api/storefront', { signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return null;
    const s = await r.json();
    return validSnapshot(s) ? s : null;
  } catch {
    return null;
  }
}

/** Admin pages, and an admin's own preview, always read the live rows. */
export function wantsSnapshot(location) {
  return !/^\/admin(\/|$)/.test(location.pathname) && new URLSearchParams(location.search).get('preview') !== 'draft';
}
