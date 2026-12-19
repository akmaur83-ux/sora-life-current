import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { QUOTES, quoteSetFor, pickQuote } from '../lib/funQuotes.js';

// ============================================================
// A sticker with a little joke (owner, 2026-12-19: "funny sticker funny quotes har jgah"). Decoration with words:
// the line is read out once, the sticker is hidden from screen readers, and nothing here is a link or a promise.
//   <FunNote set="cart" />           a line for that kind of page
//   <FunNote />                      the line follows the page
//   <FunNote band />                 the full-width band above the footer
// ============================================================
const visit = Math.floor(Math.random() * 1000);

export default function FunNote({ set, band = false, seed = 0, className = '' }) {
  const { pathname } = useLocation();
  const which = set || quoteSetFor(pathname);
  const [line, sticker] = useMemo(() => pickQuote(which, visit + pathname.length + (band ? 1 : 0) + seed * 3), [which, pathname, band, seed]);
  if (!QUOTES[which]) return null;
  return (
    <aside className={`fun${band ? ' fun--band' : ''} ${className}`.trim()} aria-label="A little note">
      <img className="fun__st" src={`/public/img/3d/st-${sticker}.webp`} alt="" aria-hidden="true" width="64" height="64" loading="lazy" decoding="async" />
      <p className="fun__q"><span aria-hidden="true" className="fun__mark">“</span>{line}</p>
      {band && (
        <span className="fun__more" aria-hidden="true">
          <img src="/public/img/3d/st-star.webp" alt="" width="26" height="26" loading="lazy" />
          <img src="/public/img/3d/st-heart.webp" alt="" width="30" height="30" loading="lazy" />
        </span>
      )}
    </aside>
  );
}
