// Where to go once someone has signed in: set by a page that needed an account, used once by /account within 30 minutes.
// Only a path on this site is ever followed. Google sign-in leaves the site and comes back, so it is kept in this tab's storage.
const KEY = 'sora:after-sign-in';
export const isLocalPath = (p) => /^\/(?![/\\])[A-Za-z0-9/_?=&.-]*$/.test(String(p || ''));
export function afterSignIn(path) { if (!isLocalPath(path)) return; try { sessionStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() })); } catch { /* they'll land on their account */ } }
export function takeAfterSignIn() {
  try { const v = JSON.parse(sessionStorage.getItem(KEY) || 'null'); sessionStorage.removeItem(KEY); return v && isLocalPath(v.path) && Date.now() - v.at < 30 * 60 * 1000 ? v.path : null; } catch { return null; }
}
