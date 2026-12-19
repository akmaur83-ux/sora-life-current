import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { QUOTES, quoteSetFor } from '../lib/funQuotes.js';
import { mascotSrc } from '../lib/mascot.js';

// ============================================================
// A sticker that peeks in from the side once a page has been scrolled a while, says one line, and goes
// (owner, 2026-12-19: "site bilkul bhi boring na ho"). Once per page, never on checkout or admin, out of the
// way of the buttons (left side, above the bottom bar), gone on a tap. Still for anyone who prefers less motion.
// ============================================================
const SKIP = /^\/(?:checkout|admin|login|signin|invoice)/;

export default function FunPeek() {
  const { pathname } = useLocation();
  const [say, setSay] = useState(null);
  useEffect(() => {
    setSay(null);
    if (SKIP.test(pathname) || typeof window === 'undefined') return undefined;
    const list = QUOTES[quoteSetFor(pathname)] || QUOTES.shop;
    let done = false; let hide = 0;
    const onScroll = () => {
      if (done) return;
      const h = document.documentElement.scrollHeight - window.innerHeight;
      if (h > 400 && window.scrollY / h > 0.45) {
        done = true;
        setSay(list[Math.floor(Math.random() * list.length)]);
        hide = window.setTimeout(() => setSay(null), 5200);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); window.clearTimeout(hide); };
  }, [pathname]);
  if (!say) return null;
  return (
    <button type="button" className="fpk" onClick={() => setSay(null)} aria-label={`${say[0]} (close)`}>
      <img className="fpk__st" src={mascotSrc('wave')} alt="" aria-hidden="true" width="72" height="52" />
      <span className="fpk__bubble" aria-hidden="true">{say[0]}</span>
    </button>
  );
}
