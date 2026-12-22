import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { readConsent, writeConsent, CONSENT_EVENT, saveMyMarketing, emailPending, markEmailPending } from '../lib/consent.js';

// ============================================================
// The choices pop-up (owner, 2026-12-19: permission first, "funny trike se"). Asked once per browser, reopened
// from the footer. Essentials always on; visit counts and emails from SORA LIFESTYLE are the visitor's call, and
// neither is pre-ticked when they open "Let me choose". A yes to emails is saved to the account when signed in;
// a guest is asked again, with the same words, when they create an account. Never on the admin.
// ============================================================
export default function ConsentBanner() {
  const { pathname } = useLocation();
  const { session } = useCustomerAuth();
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    if (/^\/admin/.test(pathname)) return undefined;
    const c = readConsent();
    if (!c) { const t = window.setTimeout(() => setOpen(true), 1200); return () => window.clearTimeout(t); }
    return undefined;
  }, [pathname]);
  useEffect(() => {
    const reopen = () => { const c = readConsent(); setAnalytics(c ? c.analytics : false); setMarketing(c ? c.marketing : false); setMore(true); setOpen(true); };
    window.addEventListener(CONSENT_EVENT, reopen);
    return () => window.removeEventListener(CONSENT_EVENT, reopen);
  }, []);
  // A yes given at sign-up (before the account existed) is saved the first time the person is signed in.
  useEffect(() => {
    if (session && emailPending()) saveMyMarketing('email', true, 'signup').then((r) => { if (r) markEmailPending(false); });
  }, [session]);

  if (!open) return null;
  const finish = (a, m) => {
    writeConsent({ analytics: a, marketing: m });
    if (session) saveMyMarketing('email', m, 'banner');
    setOpen(false); setMore(false);
  };
  return (
    <div className="cnst" role="dialog" aria-modal="false" aria-labelledby="cnst-h">
      <img className="cnst__st" src="/public/img/mascot/chirpy-wave.webp" alt="" aria-hidden="true" width="64" height="64" />
      <div className="cnst__body">
        <h2 id="cnst-h" className="cnst__h">Cookies? Only the good kind. 🍪</h2>
        <p className="cnst__p">
          Essentials keep your cart and login working. Accept to also allow visit counts and the odd funny email from us.
        </p>
        {more && (
          <div className="cnst__opts">
            <label className="cnst__opt is-fixed"><input type="checkbox" checked disabled /> <span><b>Essentials</b><small>Cart, sign-in, wishlist. The site can’t work without these.</small></span></label>
            <label className="cnst__opt"><input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} /> <span><b>Visit counts</b><small>We count how many people drop by, with no cookies and no names. Just to know how the site is doing.</small></span></label>
            <label className="cnst__opt"><input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} /> <span><b>Emails from SORA LIFESTYLE</b><small>Offers, points reminders and a little fun. A few a week, never spam. Stop any time with one tap in any email.{!session && ' Saved to your email when you create an account.'}</small></span></label>
          </div>
        )}
        <div className="cnst__btns">
          {more
            ? <button type="button" className="cnst__btn cnst__btn--main" onClick={() => finish(analytics, marketing)}>Save my choices</button>
            : <button type="button" className="cnst__btn cnst__btn--main" onClick={() => finish(true, true)}>Accept</button>}
          <button type="button" className="cnst__btn" onClick={() => finish(false, false)}>Decline</button>
          {!more && <button type="button" className="cnst__link" onClick={() => { setAnalytics(false); setMarketing(false); setMore(true); }}>Choose</button>}
        </div>
        {more && <p className="cnst__fine"><Link to="/privacy">Privacy policy</Link> · change any time from the footer.</p>}
      </div>
    </div>
  );
}
