import { createContext, startTransition, useContext, useEffect, useState } from 'react';

// ============================================================
// The homepage draws what is on the screen first, and the rest a part at a time while the phone is free (owner, 2026-12-24:
// "kro", the homepage took 5 to 6 seconds on a slow phone). Everything comes within a couple of seconds, or straight away, one part
// after another, on the first touch, scroll or key, and nothing waits when a shopper comes back to the page. The parts keep their order; until
// they are in, a blank stretch holds the page long enough to scroll.
// ============================================================
const PARTS = 5;
let whole = typeof window === 'undefined';   // already drawn once in this visit: the page comes back whole, at the same scroll
let quick = false;   // the shopper has touched the page: draw the rest without waiting
const Drawn = createContext(PARTS);

export function LaterPage({ children }) {
  const [drawn, setDrawn] = useState(() => (whole || window.scrollY > 0 || window.location.hash ? PARTS : 0));
  useEffect(() => {
    if (drawn >= PARTS) { whole = true; return undefined; }
    let idle = 0; const free = window.requestIdleCallback;
    const next = () => startTransition(() => setDrawn((n) => n + 1));
    // A touch or a scroll doesn't wait for the phone to be free, but the parts still come one to a turn (2026-12-30): all at once
    // was one long freeze right as the page began to move. The blank stretch below keeps the length until they are in.
    let hurried = false;
    const hurry = () => { if (hurried) return; hurried = true; quick = true; window.clearTimeout(timer); if (idle) (free ? window.cancelIdleCallback : window.clearTimeout)(idle); idle = 0; timer = window.setTimeout(next, 0); };
    let timer = window.setTimeout(quick ? next : () => { idle = free ? free(next, { timeout: 350 }) : window.setTimeout(next, 60); }, quick ? 0 : drawn === 0 ? 700 : 40);
    const on = ['scroll', 'touchstart', 'wheel', 'keydown', 'pointerdown']; on.forEach((e) => window.addEventListener(e, hurry, { passive: true, once: true }));
    return () => { window.clearTimeout(timer); if (idle) (free ? window.cancelIdleCallback : window.clearTimeout)(idle); on.forEach((e) => window.removeEventListener(e, hurry)); };
  }, [drawn]);
  return <Drawn.Provider value={drawn}>{children}{drawn < PARTS && <div aria-hidden="true" style={{ height: `${(PARTS - drawn) * 160}vh` }} />}</Drawn.Provider>;
}
/** Part `n` (1 to 5) of the page below the first screen. */
export const Later = ({ n, children }) => (useContext(Drawn) >= n ? children : null);
