import React from 'react';

// ============================================================
// What a customer sees when something breaks (2027-01-01). It used to be the raw error and its stack, in red.
//
//   * A page's code file that would not load: almost always a tab left open across a deploy, or a dropped
//     connection. The page reloads itself, once a minute at most, and comes back on the new version.
//   * Anything else: a short apology with a way on. The details go to the console.
//   * <Quiet>: for the extras mounted beside the app (pop-ups, the welcome film, Chirpy). One of them failing
//     removes only itself; outside any boundary it took the whole site down with it.
// ============================================================
const RELOADED_AT = 'sora.reloadedAt';
const CHUNK = /dynamically imported module|importing a module script failed|does not provide an export|ChunkLoadError/i;

/** Did a page's code file fail to load (rather than the page itself failing)? Pure. */
export const isChunkError = (err) => CHUNK.test(String((err && err.message) || err || ''));

/** Reload for a failed code file, unless that was already tried in the last minute. True when it reloads. */
export function reloadOnce(win = window, now = Date.now()) {
  try {
    if (now - Number(win.sessionStorage.getItem(RELOADED_AT) || 0) < 60000) return false;
    win.sessionStorage.setItem(RELOADED_AT, String(now));
  } catch { return false; } // no storage: no way to know it was tried, so never risk a loop
  win.location.reload();
  return true;
}

const S = {
  wrap: { minHeight: '70vh', display: 'grid', placeItems: 'center', padding: 24, background: '#FBF8F1', color: '#1E3A2F', textAlign: 'center' },
  h: { font: "600 26px/1.25 'Playfair Display', Georgia, serif", margin: '0 0 10px' },
  p: { font: '400 15px/1.55 Inter, system-ui, sans-serif', color: '#55655B', margin: '0 auto 20px', maxWidth: 380 },
  btn: { font: '600 15px/1 Inter, system-ui, sans-serif', padding: '14px 22px', borderRadius: 999, border: '1px solid #1E3A2F', background: '#1E3A2F', color: '#fff', cursor: 'pointer', textDecoration: 'none', display: 'inline-block', margin: 5 },
};

export default class ErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; this.clear = () => { if (this.state.err) this.setState({ err: null }); }; }

  static getDerivedStateFromError(err) { return { err }; }

  componentDidMount() { window.addEventListener('popstate', this.clear); }

  componentWillUnmount() { window.removeEventListener('popstate', this.clear); }

  componentDidCatch(err, info) {
    console.error('BOUNDARY', err && err.message, info && info.componentStack);
    if (isChunkError(err)) reloadOnce();
  }

  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div style={S.wrap} role="alert">
        <div>
          <h1 style={S.h}>Something went wrong</h1>
          <p style={S.p}>Sorry, this page did not open properly. Your cart is safe. Please reload, or go back to the homepage.</p>
          <button type="button" style={S.btn} onClick={() => window.location.reload()}>Reload page</button>
          <a href="/" style={{ ...S.btn, background: 'transparent', color: '#1E3A2F' }}>Go to homepage</a>
        </div>
      </div>
    );
  }
}

/** An extra beside the app: if it fails it disappears, and the shop carries on. */
export class Quiet extends React.Component {
  constructor(p) { super(p); this.state = { failed: false }; }

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(err) { console.error('EXTRA', err && err.message); }

  render() { return this.state.failed ? null : this.props.children; }
}
