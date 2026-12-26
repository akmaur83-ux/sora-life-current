import { lazy, Suspense, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { fetchMyWelcome, markWelcomeSeen, isDemo } from '../lib/notifications.js';
import { loadDeferredStyles } from '../lib/deferredStyles.js';

// ============================================================
// The member's welcome film (owner, 2026-12-21: "jinki membership ko main approve kru vo jaise hi site khole unke
// pass ek luxury video type animation chle screen pe 7,8 second ka taki ek achievements wali feeling aye member ko";
// then "Pehle sirf platinum ka bnao"). The server queues one film per approval (0068/0069); this asks for it once
// per signed-in visit, after the page has settled, and plays it over whatever page they opened.
// The film itself and its styles are fetched only when there is one to play, so nobody else downloads a byte.
// Mounted once (main.jsx). Not over the admin, checkout, invoices or other print pages.
// ============================================================
const Film = lazy(() => import('./MemberWelcomeFilm.jsx'));
const NOT_HERE = /^\/(admin|checkout|invoice|gift-receipt|passport|creator|login)(\/|$)|^\/grocery\/checkout(\/|$)/;

/** Resolve once app-deferred.css (where the film's styles live) has loaded, or after 4 s whatever happens. */
function deferredStylesReady() {
  loadDeferredStyles();
  const link = document.querySelector('link[data-deferred-styles]');
  if (!link || link.sheet) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => resolve();
    link.addEventListener('load', done, { once: true });
    link.addEventListener('error', done, { once: true });
    setTimeout(done, 4000);
  });
}

export default function MemberWelcome() {
  const { user } = useCustomerAuth() || {};
  const { pathname } = useLocation();
  const [film, setFilm] = useState(null);
  const blocked = NOT_HERE.test(pathname);
  const uid = user?.id || (isDemo() ? 'demo' : null);

  useEffect(() => {
    if (!uid || blocked || film !== null) return undefined;
    let live = true;
    const ask = async () => {
      const w = await fetchMyWelcome();
      if (!live || !w) return;
      const key = `sora-welcome-${w.id}`;
      if (w.id > 0) { try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { /* private mode: play it */ } }
      await deferredStylesReady();
      if (live) setFilm(w);
    };
    // After the page and its catalogue have arrived: the film should never compete with the first paint.
    const t = setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(ask, { timeout: 3000 }); else ask();
    }, 1200);
    return () => { live = false; clearTimeout(t); };
  }, [uid, blocked, film]);

  // The wallet's "Watch it again" (CardShare.jsx): the same film, theirs, as often as they like.
  useEffect(() => {
    const on = async (e) => { if (!e.detail?.tier) return; await deferredStylesReady(); setFilm(e.detail); };
    window.addEventListener('sora:watch-card', on); return () => window.removeEventListener('sora:watch-card', on);
  }, []);

  if (!film) return null;
  return (
    <Suspense fallback={null}>
      <Film data={film} key={film.replay ? 'again' : 'first'} onSeen={() => { if (!film.replay) markWelcomeSeen(film.id); }}
        onClose={() => { if (!film.replay && window.location.pathname === '/wallet') window.dispatchEvent(new Event('sora:card-landed')); setFilm(false); }} />
    </Suspense>
  );
}
