import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import FunNote from '../components/FunNote.jsx';
import { useParams, useNavigate, Link, Navigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import ProductImage from '../components/ProductImage.jsx';
import { useStore } from '../lib/store.jsx';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { useIsAdmin } from '../lib/adminAuth.jsx';
import { readConsent, markEmailPending, fetchMyMarketing, saveMyMarketing, openConsent } from '../lib/consent.js';
import { useAuthMethods, resendConfirmation, normaliseIndianMobile, sendPhoneCode, verifyPhoneCode, phoneProblem, addMobile, confirmMobile, showMobile } from '../lib/authExtras.js';
import { supabase } from '../lib/supabase.js';
import { listAddresses, createAddress, updateAddress, deleteAddress, setDefaultAddress } from '../lib/customerData.js';
import { enabledOAuthProviders, signInWithProvider, PROVIDER_LABELS } from '../lib/oauth.js';
import { takeAfterSignIn } from '../lib/afterSignIn.js';
import { MIN_PASSWORD_LENGTH, validateNewPassword, linkExpired } from '../lib/authRecovery.js';
import { accountName, accountPhone, profileData } from '../lib/accountName.js';
import { products, productById } from '../data/products.js';
import { money } from '../lib/format.js';
import { fulfillmentStatusLabel, safeTrackingUrl } from '../lib/orderFulfillment.js';
import { useConsumerCare } from '../lib/consumerCare.js';
import { waNumber } from '../components/SiteAssist.jsx';
import InstallApp from '../components/InstallApp.jsx';

// The Creator Program tab is its own chunk (2026-11-22): most account visits never open it.
const CreatorOnboardingChunk = lazy(() => import('./account/CreatorOnboarding.jsx'));
function CreatorOnboarding() {
  return <Suspense fallback={<p className="muted" role="status" style={{ padding: 'var(--sp-6) 0' }}>Loading…</p>}><CreatorOnboardingChunk /></Suspense>;
}

// Format an ISO timestamp the same way the rest of the app does (en-IN).
function fmtOrderDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
}

// A human payment/order status label derived only from real order columns.
function orderStatusLabel(o) {
  if (o.status === 'cancelled') return 'Cancelled';
  if (o.payment_status === 'failed') return 'Payment failed';
  if (o.payment_status === 'paid') return 'Paid';
  if (o.payment_method === 'cod') return 'Order placed · COD';
  return 'Pending payment';
}

// The order line stores biosash_id (catalogue key) or product_id (numeric
// DB id); the storefront catalogue is keyed by biosash_id || id.
function productForLine(line) {
  const key = line?.biosash_id ?? line?.product_id;
  return key != null ? productById[key] : undefined;
}

/**
 * "Buy it again" (2026-11-13: more features): the order's wellness lines that are
 * still on sale and in stock, with the quantities bought. Fashion and Home & Living
 * lines need a size or colour chosen again, so they open from their product page.
 */
/** Help with an order on WhatsApp (2026-11-13): the order number already in the message; '' without a number. */
export function orderHelpLink(phone, orderNumber) {
  const n = waNumber(phone);
  if (!n || !orderNumber) return '';
  return `https://wa.me/${n}?text=${encodeURIComponent(`Hi SORA Lifestyle, I need help with my order ${orderNumber}.`)}`;
}

/**
 * "Rate your purchase" (2026-11-13, owner feature 34): once an order is delivered, the
 * reviews of its first product still on sale. '' otherwise. Pure.
 */
export function rateLink(order, catalogueSlugs = {}) {
  if (!order || order.fulfillment_status !== 'delivered') return '';
  const lines = Array.isArray(order.items) ? order.items : [];
  const p = lines.filter((l) => !l?.catalogue).map(productForLine).find((x) => x && x.slug);
  if (p) return `/product/${p.slug}#reviews`;
  // Fashion and Home & Living lines (round 21, 2026-11-20): their product's own page, by its slug.
  const c = lines.find((l) => l?.catalogue && catalogueSlugs[l.product_id]);
  if (!c) return '';
  return `${c.catalogue === 'homeliving' ? '/homeliving/p/' : '/fashion/p/'}${catalogueSlugs[c.product_id]}#reviews`;
}

export function buyAgainLines(items) {
  return (Array.isArray(items) ? items : [])
    .map((l) => ({ product: productForLine(l), qty: Math.max(1, Math.min(10, Number(l?.qty) || 1)) }))
    .filter(({ product }) => product && Number(product.stock) > 0 && Number(product.price) > 0);
}

const NAV = [
  { id: 'orders', label: 'My orders', icon: 'package' },
  { id: 'wishlist', label: 'Wishlist', icon: 'heart' },
  { id: 'addresses', label: 'Addresses', icon: 'mapPin' },
  { id: 'profile', label: 'Profile', icon: 'user' },
  // Opens the full wallet page, not a panel here (owner, 2026-12-19: "waha membership wallet name kro and usko click krte hi pura wallet open hona chahiye").
  { id: 'membership', label: 'Membership & Wallet', icon: 'crown', to: '/wallet' },
  { id: 'chirpy', label: 'Chirpy’s Nest', icon: 'sparkle', to: '/chirpy' },
  { id: 'games', label: 'Games with Chirpy', icon: 'star', to: '/games' },
  { id: 'creator', label: 'Creator Program', icon: 'award' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

export default function Account() {
  const { tab = 'orders' } = useParams();
  const navigate = useNavigate();
  const { session, user, loading, signOut, recovery } = useCustomerAuth();
  const { wishlist } = useStore();
  const isAdmin = useIsAdmin();
  // Signed in from a page that needed an account (opening a SORA store): straight back to it (lib/afterSignIn.js).
  useEffect(() => { if (!session || recovery) return; const back = takeAfterSignIn(); if (back) navigate(back, { replace: true }); }, [session, recovery]); // eslint-disable-line react-hooks/exhaustive-deps

  // While the persisted session is being resolved, avoid flashing the
  // sign-in screen before the panel (or vice-versa).
  if (loading) {
    return (
      <div className="container section-sm" style={{ minHeight: '50vh', display: 'grid', placeItems: 'center' }}>
        <p className="muted">Loading your account…</p>
      </div>
    );
  }

  // A password-recovery landing takes priority over everything else. The
  // recovery link produces an ordinary signed-in session, so without this the
  // customer would land on their account with no way to actually set a new
  // password — which is exactly what the reset email invited them to do.
  if (recovery) return <SetNewPasswordView />;

  // Self-gated inline: no real session → show the sign-in / sign-up card.
  if (!session) return <AuthView />;

  const firstName =
    accountName(user).split(/\s+/)[0] ||
    user?.email?.split('@')[0] ||
    'there';

  return (
    <>
      {/* 2026-12-18 (owner: "isko improve kro, slide krke dekhna padta hai baki options vo annoying hai, spacing, premium"): a
          compact greeting with your initial, and on a phone every section as a tile at once (no sideways scrolling). */}
      <div className="pagehead acct-head"><div className="container">
        <nav className="crumbs"><Link to="/">Home</Link><Icon name="chevronRight" size={14} /><span>Account</span></nav>
        <div className="acct-hello">
          <span className="acct-avatar" aria-hidden="true">{firstName.slice(0, 1).toUpperCase()}</span>
          <div>
            <h1 className="serif">Hi, {firstName} 👋</h1>
            <p className="muted">Welcome back to your Sora Lifestyle account.</p>
          </div>
        </div>
        <FunNote set="account" className="fun--inline" />
      </div></div>

      <div className="container section-sm" style={{ paddingTop: 'var(--sp-8)' }}>
        <div className="acct">
          <aside className="acct__nav">
            {NAV.map((n) => (
              <button key={n.id} className={`acct__navitem ${tab === n.id ? 'active' : ''}`} onClick={() => navigate(n.to || `/account/${n.id}`)}>
                <Icon name={n.icon} size={19} /> {n.label}
                {n.id === 'wishlist' && wishlist.length > 0 && <span className="acct__badge">{wishlist.length}</span>}
              </button>
            ))}
            {isAdmin && <button className="acct__navitem" onClick={() => navigate('/admin')}><Icon name="lock" size={19} /> Admin</button>}
            <button className="acct__navitem acct__logout" onClick={() => signOut()}><Icon name="logout" size={19} /> Log out</button>
            {/* The SORA app, where this browser can install it (InstallApp.jsx); nothing otherwise. */}
            <InstallApp className="acct__navitem acct__app" label="Get the SORA app" />
          </aside>

          <div className="acct__panel">
            {tab === 'orders' && <Orders />}
            {tab === 'wishlist' && <WishTab wishlist={wishlist} />}
            {tab === 'addresses' && <Addresses />}
            {tab === 'profile' && <Profile />}
            {tab === 'membership' && <Navigate to="/wallet" replace />}
            {tab === 'creator' && <CreatorOnboarding />}
            {tab === 'settings' && <Settings />}
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * The landing a customer reaches from the "reset your password" email.
 *
 * Shown INSTEAD of the account panel while a recovery is in progress, so the
 * only available action is choosing a new password. On success the recovery
 * gate clears and <Account/> re-renders straight into the normal signed-in
 * account — no second login required, because the recovery session is real.
 */
function SetNewPasswordView() {
  const { updatePassword, clearRecovery, signOut } = useCustomerAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const invalid = validateNewPassword(password, confirm);
    if (invalid) { setError(invalid); return; }

    setBusy(true); setError('');
    try {
      const { error: err } = await updatePassword(password);
      if (err) {
        setError(/different from the old/i.test(err.message || '') ? 'That is already your password. Choose a new one, or go back and log in with it.' : (err.message || 'We could not update your password. Please request a new reset link.'));
        return;
      }
      setDone(true);
      // The recovery fragment has served its purpose; leaving it in the URL
      // means a refresh re-enters this screen.
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState(null, '', window.location.pathname);
      }
    } catch (ex) {
      setError(ex.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth__art">
        <div className="auth__art-in">
          <span className="eyebrow" style={{ color: 'var(--honey-300)' }}>Sora Lifestyle members</span>
          <h2 className="serif" style={{ color: '#FBF8F1', fontSize: 'var(--text-3xl)', margin: '12px 0' }}>Choose a new password.</h2>
          <p style={{ color: 'rgba(251,248,241,0.82)' }}>Pick something you don’t use anywhere else. You’ll stay signed in on this device.</p>
        </div>
      </div>

      <div className="auth__form">
        <div className="auth__card">
          <h3 className="serif" style={{ fontSize: 'var(--text-xl)', marginBottom: 'var(--sp-4)' }}>Set a new password</h3>

          {done ? (
            <>
              <p role="status" style={{ marginBottom: 'var(--sp-4)', fontSize: 'var(--text-sm)', color: 'var(--color-success)', background: 'var(--forest-50)', padding: '10px 12px', borderRadius: 'var(--r-md)' }}>
                Your password has been updated.
              </p>
              <button className="btn btn-lg btn-block" type="button" onClick={clearRecovery}>Go to my account</button>
            </>
          ) : (
            <form onSubmit={submit} noValidate>
              <div className="field"><label className="label" htmlFor="new-password">New password</label>
                <div className="auth__pw">
                  <input id="new-password" className="input" type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="••••••••"
                    value={password} onChange={(e) => setPassword(e.target.value)} required minLength={MIN_PASSWORD_LENGTH} />
                  <button type="button" className="auth__eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? '🙈' : '👀'}</button>
                </div></div>
              <div className="field"><label className="label" htmlFor="new-password-again">Confirm new password</label>
                <input id="new-password-again" className="input" type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="••••••••"
                  value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={MIN_PASSWORD_LENGTH} /></div>
              <p className="hint" style={{ marginBottom: 'var(--sp-3)' }}>At least {MIN_PASSWORD_LENGTH} characters.</p>
              {error && <p className="error-text" role="alert" style={{ marginBottom: 'var(--sp-3)' }}>{error}</p>}
              <button className="btn btn-lg btn-block" type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Update password'}
              </button>
            </form>
          )}

          {!done && (
            <p className="auth__guest">
              <button type="button" onClick={async () => { await signOut(); clearRecovery(); }}
                style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--color-primary)', fontWeight: 600 }}>
                ← Cancel and log in instead
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Provider glyph for a social sign-in button.
 *
 * Google's brand guidelines require their own mark on a "Continue with
 * Google" button, so the four-colour G is drawn inline rather than pulled
 * from a CDN (the CSP blocks third-party images, and an <img> would flash).
 */
function ProviderMark({ provider }) {
  if (provider === 'google') {
    return (
      <svg className="btn-social__mark" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" focusable="false">
        <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" />
        <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z" />
        <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z" />
        <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.46 3.44 1.35l2.58-2.58C13.46.9 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z" />
      </svg>
    );
  }
  if (provider === 'apple') {
    return (
      <svg className="btn-social__mark" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" focusable="false">
        <path fill="currentColor" d="M12.4 9.6c0-1.9 1.5-2.8 1.6-2.9-.9-1.3-2.2-1.4-2.7-1.5-1.2-.1-2.3.7-2.9.7-.6 0-1.5-.7-2.5-.7-1.3 0-2.5.7-3.1 1.9-1.3 2.3-.3 5.8.9 7.6.6.9 1.4 1.9 2.4 1.9.9 0 1.3-.6 2.4-.6s1.4.6 2.4.6c1 0 1.7-.9 2.3-1.8.7-1 1-2 1-2.1 0 0-1.9-.7-1.8-3.1ZM10.7 3.6c.5-.6.9-1.5.8-2.4-.8 0-1.7.5-2.2 1.2-.5.6-.9 1.5-.8 2.4.9.1 1.7-.5 2.2-1.2Z" />
      </svg>
    );
  }
  return null;
}

// A password's strength, in Chirpy's words (2026-12-20). Pure.
export function passwordMood(pw = '') {
  const p = String(pw);
  if (!p) return null;
  let n = 0;
  if (p.length >= 8) n += 1;
  if (p.length >= 12) n += 1;
  if (/\d/.test(p)) n += 1;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) n += 1;
  if (/[^A-Za-z0-9]/.test(p)) n += 1;
  if (p.length < 6) return { level: 0, text: 'Too short. Your password is shy, give it at least 6 characters.' };
  if (n <= 1) return { level: 1, text: 'Okay-ish. A number or a capital letter would make it braver.' };
  if (n <= 3) return { level: 2, text: 'Nice! Getting strong.' };
  return { level: 3, text: 'Super strong. Even Chirpy can’t guess it. 💪' };
}

const AUTH_LINES = {
  login: ['Welcome back! Chirpy missed you. 🐦', 'Wapas aa gaye? Cart wait kar raha tha.', 'Login karo, deals tumhara intezaar kar rahi hain.'],
  signup: ['Join the flock! 🐣', 'Account banao, Chirpy khud dance karega.', 'Ek account, saari wishlist, saare orders. Simple.'],
  phone: ['Number do, code lo, andar aao. Bas itna.', 'OTP aayega, jaldi aayega. Promise.'],
  forgot: ['Password bhool gaye? Hota hai. Hum bhi bhool jaate hain.', 'Chill, ek link bhejte hain.'],
};

function AuthView() {
  const { signIn, signUp, resetPassword, oauthError, clearOauthError } = useCustomerAuth();
  // 'login' | 'signup' | 'forgot' | 'phone'. Tabs cover login/signup; links open forgot and phone.
  const [lateLink] = useState(() => typeof window !== 'undefined' && linkExpired(window.location.search, window.location.hash));
  const [mode, setMode] = useState(lateLink ? 'forgot' : 'login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [existing, setExisting] = useState(false);
  const [wrong, setWrong] = useState(false);   // the password didn't match: offer the reset link right there
  const [resetTo, setResetTo] = useState(''); // where the last reset link went
  const [sentTo, setSentTo] = useState('');
  const [cool, setCool] = useState(0);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSentTo, setCodeSentTo] = useState('');
  // Mobile or email, for both tabs (owner, 2026-12-25: "mobile number se account bne ... login mobile se ho jaye"). `joining` is
  // which tab the phone form is under: Log in never opens a second, empty account; Create account does open one.
  const [joining, setJoining] = useState(false);
  const [touched, setTouched] = useState(false);

  // Emails from SORA LIFESTYLE: unticked unless this browser already said yes in the choices pop-up.
  const [wantsEmail, setWantsEmail] = useState(() => readConsent()?.marketing === true);
  // Buttons only for sign-in methods this build opted into AND the project has switched on (2026-12-20: Google was
  // in the build but off in Supabase, so the button ended on "provider is not enabled").
  const methods = useAuthMethods();
  const [buildProviders] = useState(() => enabledOAuthProviders());
  const socialProviders = buildProviders.filter((p) => methods[p] === true);
  const line = AUTH_LINES[mode][(new Date().getMinutes()) % AUTH_LINES[mode].length];
  const mood = mode === 'signup' ? passwordMood(password) : null;

  useEffect(() => { if (cool <= 0) return undefined; const t = window.setTimeout(() => setCool((c) => c - 1), 1000); return () => window.clearTimeout(t); }, [cool]);

  const switchMode = (m) => { setTouched(true); setMode(m); setError(''); setInfo(''); setExisting(false); setWrong(false); setResetTo(''); clearOauthError(); };
  const pickTab = (join) => { setJoining(join); setCodeSentTo(''); setCode(''); switchMode(mode === 'phone' ? 'phone' : join ? 'signup' : 'login'); };
  const pickWay = (way) => switchMode(way === 'phone' ? 'phone' : joining ? 'signup' : 'login');
  // Mobile first, once the project has it switched on, unless they have already started with something else.
  useEffect(() => { if (methods.phone && !touched && !email && !password) setMode((m) => (m === 'login' || m === 'signup' ? 'phone' : m)); }, [methods.phone]); // eslint-disable-line react-hooks/exhaustive-deps

  const startOAuth = async (provider) => {
    if (busy) return;
    setBusy(true); setError(''); clearOauthError();
    // On success the browser navigates away to the provider, so `busy` is
    // only reset when the flow could not start at all.
    const { error: err } = await signInWithProvider(provider);
    if (err) { setError(err.message || 'Could not start that sign-in. Please try again.'); setBusy(false); }
  };

  const resend = async () => {
    if (!sentTo || cool > 0) return;
    setCool(60);
    const { error: err } = await resendConfirmation(sentTo);
    if (err) setError(/rate|too many|seconds/i.test(err.message || '') ? 'Too many emails in a row. Wait a minute, then try again.' : (err.message || 'Could not send it again.'));
    else setInfo(`Sent again to ${sentTo}. Check Inbox, Spam and Promotions.`);
  };

  // The SAME answer either way. Surfacing Supabase's error here would turn this form into an account-enumeration oracle: "user
  // not found" versus a silent success tells an attacker which addresses are registered. Real faults are logged, never shown.
  const sendReset = async (to) => {
    const { error: err } = await resetPassword(to);
    if (err) console.warn('[auth] reset request failed:', err.message);
    clearOauthError(); setWrong(false); setExisting(false); setResetTo(to); setCool(60);
    setInfo(`If ${to} has an account, a reset link is on its way. It can take a minute. Check Spam and Promotions too, and open the newest email: older links stop working.`);
  };
  const resetNow = async () => { if (busy || !email) return; setBusy(true); try { setMode('forgot'); await sendReset(email); } finally { setBusy(false); } };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setInfo(''); setExisting(false); setWrong(false); clearOauthError();
    try {
      if (mode === 'login') {
        const { error: err } = await signIn({ email, password });
        // On success the provider's session updates and <Account/>
        // re-renders straight to the panel — nothing more to do here.
        if (err && (err.code === 'invalid_credentials' || /invalid login/i.test(err.message || ''))) setWrong(true);
        else if (err) setError(/not confirmed/i.test(err.message || '') ? 'Your email is not confirmed yet. Tap the link we emailed you, or send it again below.' : (err.message || 'Could not log in. Check your details and try again.'));
        if (err && /not confirmed/i.test(err.message || '')) setSentTo(email);
      } else if (mode === 'signup') {
        const r = await signUp({ email, password, fullName, marketing: wantsEmail });
        const { error: err, needsConfirmation } = r;
        // A yes to emails is saved to the account the first time it is signed in (consent.js, 0066).
        if (!err) markEmailPending(wantsEmail);
        if (err) setError(err.message || 'Could not create your account. Please try again.');
        else if (r.existing) setExisting(true);
        else if (needsConfirmation) { setSentTo(email); setCool(60); setInfo(`Almost there! We emailed a link to ${email}. Tap it to confirm, then log in. Can’t see it? Check Spam and Promotions.`); }
      } else if (mode === 'phone') {
        const to = normaliseIndianMobile(phone);
        if (!to) { setError('Enter a 10-digit Indian mobile number.'); return; }
        if (!codeSentTo) {
          const { error: err } = await sendPhoneCode(to, { fullName: fullName.trim(), create: joining });
          const why = err ? phoneProblem(err) : '';
          if (why === 'no-account') setError('No account uses this number yet. Tap Create account. If you joined with an email, log in with it and add your number in Settings.');
          else if (err) setError(why);
          else { setCodeSentTo(to); setCool(60); setInfo(`Code sent to ${to.replace('+91', '+91 ')}. It may take a few seconds.`); }
        } else {
          const { error: err } = await verifyPhoneCode(codeSentTo, code);
          if (err) setError(phoneProblem(err, true));
        }
      } else {
        await sendReset(email);
      }
    } catch (ex) {
      setError(ex.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const heading = mode === 'forgot' ? 'Reset your password' : mode === 'signup' || (mode === 'phone' && joining) ? 'Create your account' : 'Log in';
  const pose = mode === 'signup' ? 'dance' : mode === 'forgot' ? 'lost' : 'wave';

  return (
    <div className="auth auth--fun">
      <div className="auth__art">
        <div className="auth__art-in">
          <img className="auth__chirpy" src={pose === 'lost' ? '/public/img/mascot/chirpy-lost.webp' : `/public/img/mascot/chirpy-${pose}.webp`} alt="" aria-hidden="true" width="200" height="200" />
          <p className="auth__bubble">{line}</p>
          <h2 className="serif auth__art-h">{mode === 'signup' ? 'Your rituals, remembered.' : 'Good to see you again.'}</h2>
          {/* Every line here is a feature that exists. */}
          <ul className="auth__perks">
            <li><Icon name="check" size={17} /> Saved delivery addresses at checkout</li>
            <li><Icon name="check" size={17} /> Order history &amp; tracking</li>
            <li><Icon name="check" size={17} /> Your wishlist, synced to your account</li>
            <li><Icon name="check" size={17} /> Your SORA Points wallet, if you’re a member</li>
          </ul>
        </div>
      </div>

      <div className="auth__form">
        <div className="auth__card">
          <h1 className="auth__h1">{heading}</h1>
          {mode !== 'forgot' ? (
            <div className="auth__tabs">
              <button type="button" className={!joining ? 'active' : ''} aria-pressed={!joining} onClick={() => pickTab(false)}>Log in</button>
              <button type="button" className={joining ? 'active' : ''} aria-pressed={joining} onClick={() => pickTab(true)}>Create account</button>
            </div>
          ) : null}
          {methods.phone && mode !== 'forgot' && (
            <div className="auth__ways" role="group" aria-label="Use your mobile number or email">
              <button type="button" aria-pressed={mode === 'phone'} onClick={() => pickWay('phone')}><Icon name="phone" size={15} /> Mobile number</button>
              <button type="button" aria-pressed={mode !== 'phone'} onClick={() => pickWay('email')}><Icon name="mail" size={15} /> Email</button>
            </div>
          )}

          <form onSubmit={submit}>
            {(mode === 'signup' || (mode === 'phone' && joining && !codeSentTo)) && (
              <div className="field"><label className="label" htmlFor="account-full-name">Full name</label>
                <input id="account-full-name" className="input" placeholder="What should Chirpy call you?" autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} required /></div>
            )}
            {mode === 'phone' ? (
              <>
                <div className="field"><label className="label" htmlFor="account-phone">Mobile number</label>
                  <div className="auth__phone"><span>+91</span>
                    <input id="account-phone" className="input" type="tel" inputMode="numeric" placeholder="98765 43210" autoComplete="tel-national" value={phone} onChange={(e) => { setPhone(e.target.value); setCodeSentTo(''); setCode(''); }} required /></div></div>
                {codeSentTo && (
                  <div className="field"><label className="label" htmlFor="account-otp">6-digit code</label>
                    <input id="account-otp" className="input auth__otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required /></div>
                )}
              </>
            ) : (
              <div className="field"><label className="label" htmlFor="account-email">Email</label>
                <input id="account-email" className="input" type="email" placeholder="you@email.com" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
            )}
            {(mode === 'login' || mode === 'signup') && (
              <div className="field"><label className="label" htmlFor="account-password">Password</label>
                <div className="auth__pw">
                  <input id="account-password" className="input" type={showPw ? 'text' : 'password'} placeholder="••••••••" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
                  <button type="button" className="auth__eye" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'}>{showPw ? '🙈' : '👀'}</button>
                </div>
                {mood && <p className={`auth__mood auth__mood--${mood.level}`}><i style={{ width: `${(mood.level + 1) * 25}%` }} />{mood.text}</p>}
              </div>
            )}
            {mode === 'signup' && (
              <label className="auth__optin">
                <input type="checkbox" checked={wantsEmail} onChange={(e) => setWantsEmail(e.target.checked)} />
                <span>Yes, send me emails from SORA LIFESTYLE: offers, points reminders and a little fun. <em>You can stop any time.</em></span>
              </label>
            )}
            {mode === 'login' && (
              <button type="button" className="auth__forgot" style={{ background: 'none', border: 0, cursor: 'pointer', padding: 0 }} onClick={() => switchMode('forgot')}>Forgot password?</button>
            )}
            {mode === 'forgot' && (
              <p className="hint" style={{ marginBottom: 'var(--sp-3)' }}>Enter your email and we'll send you a link to reset your password.</p>
            )}
            {oauthError && !error && (
              <p className="error-text" role="alert" style={{ marginBottom: 'var(--sp-3)' }}>{oauthError}</p>
            )}
            {existing && (
              <div className="auth__note" role="alert">
                <b>This email already has an account.</b> Log in instead, or reset the password if you’ve forgotten it.
                <span className="auth__note-btns">
                  <button type="button" onClick={() => pickTab(false)}>Log in</button>
                  <button type="button" onClick={() => switchMode('forgot')}>Reset password</button>
                </span>
              </div>
            )}
            {wrong && (
              <div className="auth__note" role="alert">
                <b>That email and password don’t match.</b> Check for a small typing slip with the 👀 button{socialProviders.includes('google') ? ', or use “Continue with Google” if that’s how you joined' : ''}. Forgotten it? We’ll email you a link.
                <span className="auth__note-btns"><button type="button" onClick={resetNow} disabled={busy}>Email me a reset link</button></span>
              </div>
            )}
            {error && <p className="error-text" role="alert" style={{ marginBottom: 'var(--sp-3)' }}>{error}</p>}
            {info && <p role="status" className="auth__info">{info}</p>}
            {sentTo && (mode === 'signup' || mode === 'login') && (
              <button type="button" className="auth__resend" onClick={resend} disabled={cool > 0}>
                {cool > 0 ? `Send the email again in ${cool}s` : 'Send the confirmation email again'}
              </button>
            )}
            <button className="btn btn-lg btn-block" type="submit" disabled={busy || (mode === 'forgot' && resetTo === email && cool > 0)}>
              {busy ? 'Please wait…' : mode === 'forgot' && resetTo && resetTo === email ? (cool > 0 ? `Sent. Send again in ${cool}s` : 'Send a new link') : (mode === 'login' ? 'Log in' : mode === 'signup' ? 'Create account' : mode === 'phone' ? (codeSentTo ? 'Verify and continue' : 'Send code') : 'Send reset link')}
            </button>
            {mode === 'phone' && codeSentTo && (
              <button type="button" className="auth__resend" disabled={cool > 0 || busy} onClick={async () => { setCool(60); setError(''); const { error: err } = await sendPhoneCode(codeSentTo, { create: joining }); if (err) setError(phoneProblem(err)); else setInfo('New code sent.'); }}>
                {cool > 0 ? `Send a new code in ${cool}s` : 'Send a new code'}
              </button>
            )}
          </form>

          {mode === 'forgot' ? (
            <p className="auth__guest">
              <button type="button" onClick={() => pickTab(false)} style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--color-primary)', fontWeight: 600 }}>← Back to log in</button>
            </p>
          ) : (
            <>
              {/* Only methods that are switched on in the project and in this build. */}
              {socialProviders.length > 0 && (
                <>
                  <div className="auth__or"><span>or</span></div>
                  <div className="auth__social">
                    {socialProviders.map((provider) => (
                      <button key={provider} type="button" className="btn btn-social btn-block"
                        disabled={busy} onClick={() => startOAuth(provider)}>
                        <ProviderMark provider={provider} />
                        <span>{PROVIDER_LABELS[provider]}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
              <p className="auth__guest"><Link to="/shop">Continue as guest →</Link></p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Orders() {
  const { user } = useCustomerAuth();
  const userId = user?.id || null;
  const { addToCart } = useStore();
  const navigate = useNavigate();
  const care = useConsumerCare();
  const [orders, setOrders] = useState(null); // null = loading, [] = none
  const [catSlugs, setCatSlugs] = useState({}); // Fashion / Home & Living slugs for "Rate your purchase" (round 21)
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // RLS ("orders customer read") already limits a customer to their own
      // rows, but the "orders admin read" policy lets an admin read every
      // order. So My Orders also filters by the signed-in user's id: an
      // admin's own My Orders must show only the orders they placed, not
      // the whole store. Only the columns My Orders renders are selected.
      if (!userId) { setOrders([]); return; }
      const { data, error: err } = await supabase
        .from('orders')
        .select('order_number, created_at, status, payment_status, payment_method, amount_paise, items, fulfillment_status, carrier_name, tracking_number, tracking_url, shipped_at, delivered_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(50);
      if (cancelled) return;
      if (err) { setError('We could not load your orders right now.'); setOrders([]); return; }
      setOrders(Array.isArray(data) ? data : []);
      // Slugs for delivered Fashion / Home & Living lines, so "Rate your purchase" can open them.
      const ids = [...new Set((data || []).filter((o) => o.fulfillment_status === 'delivered').flatMap((o) => (Array.isArray(o.items) ? o.items : [])).filter((l) => l?.catalogue && l.product_id).map((l) => l.product_id))];
      if (ids.length) {
        const { data: rows } = await supabase.from('catalogue_products').select('id, slug').in('id', ids);
        if (!cancelled) setCatSlugs(Object.fromEntries((rows || []).map((r) => [r.id, r.slug])));
      }
    })();
    return () => { cancelled = true; };
  }, [userId]);

  if (orders === null) {
    return (
      <div>
        <h2 className="serif acct__h">My orders</h2>
        <p className="muted" style={{ padding: 'var(--sp-6) 0' }}>Loading your orders…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <h2 className="serif acct__h">My orders</h2>
        <p className="error-text" role="alert" style={{ padding: 'var(--sp-4) 0' }}>{error}</p>
      </div>
    );
  }

  if (orders.length === 0) {
    return <EmptyPanel icon="package" title="No orders yet" text="When you place an order, its verified status will appear here." cta="/shop" ctaLabel="Start shopping" />;
  }

  return (
    <div>
      <h2 className="serif acct__h">My orders</h2>
      <div className="orderlist">
        {orders.map((o) => {
          const items = Array.isArray(o.items) ? o.items : [];
          const count = items.reduce((n, l) => n + (Number(l?.qty) || 0), 0) || items.length;
          const isPaid = o.payment_status === 'paid';
          const fulfillmentLabel = fulfillmentStatusLabel(o.fulfillment_status);
          const trackingUrl = safeTrackingUrl(o.tracking_url);
          return (
            <div key={o.order_number} className="ordercard">
              <div className="ordercard__head">
                <div><strong>{o.order_number}</strong><span className="muted"> · {fmtOrderDate(o.created_at)}</span></div>
                <span className={`badge ${isPaid ? 'badge-best' : ''}`}>{orderStatusLabel(o)}</span>
              </div>
              <div className="ordercard__body">
                <div className="ordercard__thumbs">
                  {items.slice(0, 4).map((l, i) => (
                    <span key={`${o.order_number}-${i}`} className="ordercard__thumb"><ProductImage product={productForLine(l)} variant="card" /></span>
                  ))}
                </div>
                <div className="ordercard__meta">
                  <span className="muted">{count} item{count === 1 ? '' : 's'}</span>
                  <strong>{money((Number(o.amount_paise) || 0) / 100)}</strong>
                  {fulfillmentLabel && <span className="muted">{fulfillmentLabel}</span>}
                </div>
                <div className="ordercard__actions">
                  {/* Real order number → both views resolve it for the
                      authenticated owner via RLS. Never a mock id. */}
                  <Link to={`/invoice/${o.order_number}`} className="btn btn-sm">
                    <Icon name="card" size={15} /> View Invoice
                  </Link>
                  <Link to={`/passport/${o.order_number}`} className="btn btn-sm btn-light btn-goldhover">View Passport</Link>
                  {/* Gift receipt (round 9, 2026-11-16): the parcel's list without prices. */}
                  <Link to={`/gift-receipt/${o.order_number}`} className="btn btn-sm btn-light"><Icon name="gift" size={15} /> Gift receipt</Link>
                  {(() => {
                    const again = buyAgainLines(items);
                    if (!again.length) return null;
                    const buy = () => { let added = 0; again.forEach(({ product, qty }) => { if (addToCart(product, qty) !== false) added += 1; }); if (added) navigate('/cart'); };
                    return (
                      <button type="button" className="btn btn-sm btn-primary" onClick={buy}>
                        <Icon name="bag" size={15} /> Buy it again{again.length < items.length ? ` (${again.length} of ${items.length})` : ''}
                      </button>
                    );
                  })()}
                  {rateLink(o, catSlugs) && (
                    <Link to={rateLink(o, catSlugs)} className="btn btn-sm btn-light"><Icon name="star" size={15} /> Rate your purchase</Link>
                  )}
                  {trackingUrl && (
                    <a href={trackingUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-light">
                      Track shipment <Icon name="externalLink" size={14} />
                    </a>
                  )}
                  {orderHelpLink(care?.phone, o.order_number) && (
                    <a href={orderHelpLink(care?.phone, o.order_number)} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-light">
                      <Icon name="chat" size={15} /> Help with this order
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WishTab({ wishlist }) {
  const items = wishlist.map((id) => productById[id]).filter(Boolean);
  if (!items.length) return <EmptyPanel icon="heart" title="No saved items yet" text="Tap the heart on any product to save it here." cta="/shop" ctaLabel="Explore products" />;
  return (
    <div>
      <h2 className="serif acct__h">Wishlist ({items.length})</h2>
      <div className="acct__wishgrid">
        {items.map((p) => (
          <Link key={p.id} to={`/product/${p.slug}`} className="acct__wishcard">
            <ProductImage product={p} variant="card" />
            <span className="acct__wishname">{p.name}</span>
            <span className="price"><span className="now" style={{ fontSize: 'var(--text-md)' }}>{money(p.price)}</span></span>
          </Link>
        ))}
      </div>
    </div>
  );
}

const EMPTY_ADDR = {
  label: '', firstName: '', lastName: '', phone: '',
  address: '', apartment: '', landmark: '', city: '', state: '', pin: '', isDefault: false,
};

// Map a customerData error to a message the customer can act on.
function friendlyAddrError(err) {
  if (err?.code === 'AUTH_REQUIRED') return 'Please sign in again to manage addresses.';
  if (err?.code === 'NOT_FOUND') return 'That address no longer exists.';
  if (err?.code === 'BAD_REQUEST') return err.message;
  return 'Something went wrong. Please try again.';
}

function addressLines(a) {
  const cityLine = [a.city, a.state].filter(Boolean).join(', ');
  const cityPin = [cityLine, a.pin].filter(Boolean).join(' - ');
  return [a.address, a.apartment, a.landmark, cityPin].filter(Boolean);
}

function Addresses() {
  const { toast } = useStore();
  const [list, setList] = useState(null);       // null = loading, [] = none
  const [loadError, setLoadError] = useState('');
  const [mode, setMode] = useState(null);        // null | 'add' | <addressId> (editing)
  const [form, setForm] = useState(EMPTY_ADDR);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);       // disables buttons during any write
  const [confirmDelete, setConfirmDelete] = useState(null); // address id pending delete
  const submitting = useRef(false);              // synchronous double-submit guard

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setList(await listAddresses());
    } catch {
      setLoadError('We could not load your addresses. Please try again.');
      setList([]);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openAdd = () => { setForm(EMPTY_ADDR); setFormError(''); setConfirmDelete(null); setMode('add'); };
  const openEdit = (a) => {
    setForm({
      label: a.label || '', firstName: a.first_name || '', lastName: a.last_name || '',
      phone: a.phone || '', address: a.address || '', apartment: a.apartment || '',
      landmark: a.landmark || '', city: a.city || '', state: a.state || '', pin: a.pin || '',
      isDefault: !!a.is_default,
    });
    setFormError(''); setConfirmDelete(null); setMode(a.id);
  };
  const closeForm = () => { setMode(null); setFormError(''); };
  const setField = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (submitting.current) return;
    if (!form.firstName.trim() || !form.address.trim() || !form.city.trim() || !form.state.trim()) {
      setFormError('Please fill in name, address, city and state.'); return;
    }
    if (!/^\d{6}$/.test(form.pin.trim())) { setFormError('Enter a valid 6-digit PIN code.'); return; }
    submitting.current = true; setBusy(true); setFormError('');
    try {
      if (mode === 'add') {
        await createAddress(form);            // handles isDefault internally
        toast('Address added');
      } else {
        await updateAddress(mode, form);
        if (form.isDefault) await setDefaultAddress(mode); // updateAddress ignores is_default
        toast('Address updated');
      }
      await load();
      setMode(null);
    } catch (err) {
      setFormError(friendlyAddrError(err));
    } finally {
      submitting.current = false; setBusy(false);
    }
  };

  const makeDefault = async (id) => {
    if (busy) return;
    setBusy(true);
    try { await setDefaultAddress(id); await load(); toast('Default address updated'); }
    catch (err) { toast(friendlyAddrError(err)); }
    finally { setBusy(false); }
  };

  const doDelete = async (id) => {
    if (busy) return;
    setBusy(true);
    try { await deleteAddress(id); await load(); toast('Address removed'); }
    catch (err) { toast(friendlyAddrError(err)); }
    finally { setBusy(false); setConfirmDelete(null); }
  };

  const formOpen = mode !== null;

  return (
    <div>
      <div className="acct__panelhead">
        <h2 className="serif acct__h">Saved addresses</h2>
        {!formOpen && (
          <button className="btn btn-sm" onClick={openAdd}><Icon name="plus" size={16} /> Add new</button>
        )}
      </div>

      {formOpen && (
        <form className="surface pad-lg" onSubmit={submit} style={{ marginBottom: 'var(--sp-5)' }}>
          <h3 style={{ fontSize: 'var(--text-md)', marginBottom: 'var(--sp-4)' }}>{mode === 'add' ? 'Add a new address' : 'Edit address'}</h3>
          <div className="field"><label className="label">Label (optional)</label>
            <input className="input" placeholder="Home / Work / Other" value={form.label} onChange={setField('label')} /></div>
          <div className="grid2">
            <div className="field"><label className="label">First name</label>
              <input className="input" placeholder="First name" value={form.firstName} onChange={setField('firstName')} /></div>
            <div className="field"><label className="label">Last name</label>
              <input className="input" placeholder="Last name" value={form.lastName} onChange={setField('lastName')} /></div>
          </div>
          <div className="field"><label className="label">Phone</label>
            <input className="input" type="tel" placeholder="+91 98765 43210" value={form.phone} onChange={setField('phone')} /></div>
          <div className="field"><label className="label">Address</label>
            <input className="input" placeholder="House no, street, area" value={form.address} onChange={setField('address')} /></div>
          <div className="field"><label className="label">Apartment, suite, etc. (optional)</label>
            <input className="input" placeholder="Apartment, floor, unit" value={form.apartment} onChange={setField('apartment')} /></div>
          <div className="field"><label className="label">Landmark (optional)</label>
            <input className="input" placeholder="Nearby landmark" value={form.landmark} onChange={setField('landmark')} /></div>
          <div className="grid3">
            <div className="field"><label className="label">City</label>
              <input className="input" placeholder="City" value={form.city} onChange={setField('city')} /></div>
            <div className="field"><label className="label">State</label>
              <input className="input" placeholder="State" value={form.state} onChange={setField('state')} /></div>
            <div className="field"><label className="label">PIN code</label>
              <input className="input" inputMode="numeric" placeholder="560001" value={form.pin} onChange={setField('pin')} /></div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0 14px' }}>
            <input type="checkbox" checked={form.isDefault} onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))} />
            <span>Set as default address</span>
          </label>
          {formError && <p className="error-text" role="alert" style={{ marginBottom: 'var(--sp-3)' }}>{formError}</p>}
          <div style={{ display: 'flex', gap: 'var(--sp-3)' }}>
            <button className="btn" type="submit" disabled={busy}>{busy ? 'Saving…' : (mode === 'add' ? 'Save address' : 'Save changes')}</button>
            <button className="btn btn-ghost" type="button" onClick={closeForm} disabled={busy}>Cancel</button>
          </div>
        </form>
      )}

      {list === null ? (
        <p className="muted" style={{ padding: 'var(--sp-4) 0' }}>Loading your addresses…</p>
      ) : loadError ? (
        <p className="error-text" role="alert" style={{ padding: 'var(--sp-4) 0' }}>{loadError}</p>
      ) : list.length === 0 && !formOpen ? (
        <div className="state" style={{ padding: 'var(--sp-12) var(--sp-4)' }}>
          <span className="state-ic"><Icon name="mapPin" size={30} /></span>
          <h3>No saved addresses yet</h3><p>Add an address to check out faster next time.</p>
          <button className="btn" onClick={openAdd}><Icon name="plus" size={16} /> Add address</button>
        </div>
      ) : (
        <div className="addrgrid">
          {list.map((a) => {
            const name = `${a.first_name || ''} ${a.last_name || ''}`.trim() || 'Address';
            const pendingDelete = confirmDelete === a.id;
            return (
              <div key={a.id} className={`addrcard ${a.is_default ? 'default' : ''}`}>
                {a.is_default && <span className="badge badge-best">Default</span>}
                {a.label && <span className="hint" style={{ display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>{a.label}</span>}
                <strong>{name}</strong>
                <p className="muted">
                  {addressLines(a).map((ln, i) => <span key={i}>{ln}<br /></span>)}
                  {a.phone && <span>{a.phone}</span>}
                </p>
                {pendingDelete ? (
                  <div className="addrcard__actions">
                    <span className="hint" style={{ marginRight: 'auto' }}>Delete this address?</span>
                    <button className="linkbtn linkbtn--danger" onClick={() => doDelete(a.id)} disabled={busy}>Yes, delete</button>
                    <button className="linkbtn" onClick={() => setConfirmDelete(null)} disabled={busy}>Cancel</button>
                  </div>
                ) : (
                  <div className="addrcard__actions">
                    <button className="linkbtn" onClick={() => openEdit(a)} disabled={busy}>Edit</button>
                    {!a.is_default && <button className="linkbtn" onClick={() => makeDefault(a.id)} disabled={busy}>Set as default</button>}
                    <button className="linkbtn linkbtn--danger" onClick={() => setConfirmDelete(a.id)} disabled={busy}>Delete</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Your own name and number (owner, 2026-12-26: "profile update nhi ho rhi waha aditi wali hi a rhi hai"): this was a drawing of a form.
function Profile() {
  const { user } = useCustomerAuth();
  const [name, setName] = useState(() => accountName(user));
  const [phone, setPhone] = useState(() => accountPhone(user));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const edit = (set) => (e) => { set(e.target.value); setMsg(null); };
  const save = async (e) => {
    e.preventDefault();
    if (busy) return;
    const to = phone.trim() ? normaliseIndianMobile(phone) : '';
    if (!name.trim()) { setMsg({ bad: true, text: 'Please add your name.' }); return; }
    if (to === null) { setMsg({ bad: true, text: 'Enter a 10-digit Indian mobile number.' }); return; }
    setBusy(true); setMsg(null);
    try {
      const { error } = await supabase.auth.updateUser({ data: profileData(name, to.slice(-10)) });
      setMsg(error ? { bad: true, text: 'Couldn’t save that just now. Please try again.' } : { text: 'Saved.' });
      if (!error) setPhone(to.slice(-10));
    } catch { setMsg({ bad: true, text: 'Couldn’t save that just now. Please try again.' }); } finally { setBusy(false); }
  };
  return (
    <div>
      <h2 className="serif acct__h">Profile</h2>
      <form className="surface pad-lg" style={{ maxWidth: 560, display: 'grid', gap: 16, justifyItems: 'stretch' }} onSubmit={save} noValidate>
        <div className="field"><label className="label" htmlFor="profile-name">Full name</label>
          <input id="profile-name" className="input" autoComplete="name" maxLength={80} value={name} onChange={edit(setName)} required /></div>
        <div className="field"><label className="label" htmlFor="profile-phone">Mobile number</label>
          <div className="auth__phone"><span>+91</span>
            <input id="profile-phone" className="input" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="98765 43210" value={phone} onChange={edit(setPhone)} /></div>
          <span className="hint">So we can reach you about an order or your membership.</span></div>
        {user?.email && <div className="field"><label className="label" htmlFor="profile-email">Email</label>
          <input id="profile-email" className="input" type="email" value={user.email} readOnly aria-describedby="profile-email-hint" />
          <span className="hint" id="profile-email-hint">You log in with this email, so it stays as it is.</span></div>}
        {msg && <p role={msg.bad ? 'alert' : 'status'} className={msg.bad ? 'error-text' : 'auth__info'} style={{ margin: '4px 0 10px' }}>{msg.text}</p>}
        <button className="btn" type="submit" disabled={busy} style={{ justifySelf: 'start' }}>{busy ? 'Saving…' : 'Save changes'}</button>
      </form>
    </div>
  );
}

// Log in with a mobile number as well as an email (2026-12-25): add it to THIS account, confirmed by a code, so points, orders and
// the card stay in one place. Shown only when the project can send codes.
function MobileLogin() {
  const { user } = useCustomerAuth();
  const methods = useAuthMethods();
  const [num, setNum] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [saved, setSaved] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!methods.phone || !user) return null;
  const now = showMobile(saved || (user.phone_confirmed_at ? user.phone : ''));
  const go = async (e) => {
    e.preventDefault();
    const to = normaliseIndianMobile(num);
    if (!to) { setMsg('Enter a 10-digit Indian mobile number.'); return; }
    setBusy(true); setMsg('');
    const { error } = sentTo ? await confirmMobile(sentTo, code) : await addMobile(to);
    setBusy(false);
    if (error) { setMsg(phoneProblem(error, Boolean(sentTo))); return; }
    if (!sentTo) { setSentTo(to); return; }
    setSaved(sentTo); setSentTo(''); setCode(''); setNum(''); setOpen(false);
  };
  return (
    <div className="mobl">
      <h3 style={{ fontSize: 'var(--text-md)', marginBottom: 6 }}>Log in with your mobile</h3>
      {now && !open ? (
        <p className="mobl__on"><Icon name="check" size={16} /> {now} <button type="button" className="linkbtn" onClick={() => setOpen(true)}>Change</button></p>
      ) : (
        <form onSubmit={go}>
          <p className="muted" style={{ fontSize: 'var(--text-sm)', margin: '0 0 10px' }}>Add your number to this account. Next time, log in with a code: no password.</p>
          <label className="label" htmlFor="mobl-num">Mobile number</label>
          <div className="auth__phone"><span>+91</span>
            <input id="mobl-num" className="input" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="98765 43210" value={num} onChange={(e) => { setNum(e.target.value); setSentTo(''); setCode(''); setMsg(''); }} required /></div>
          {sentTo && (<><label className="label" htmlFor="mobl-code" style={{ marginTop: 10 }}>6-digit code</label>
            <input id="mobl-code" className="input auth__otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required /></>)}
          {msg && <p className="error-text" role="alert" style={{ margin: '8px 0 0' }}>{msg}</p>}
          <button className="btn btn-sm" type="submit" disabled={busy} style={{ marginTop: 12 }}>{busy ? 'Please wait…' : sentTo ? 'Confirm number' : 'Send code'}</button>
        </form>
      )}
      <hr className="hr" style={{ margin: '20px 0' }} />
    </div>
  );
}

function Settings() {
  // Real choices now (2026-12-19, 0066): the switches that only looked like settings are gone. Each change is
  // saved to the account with the time, so there is always a record of what the person agreed to.
  const [prefs, setPrefs] = useState(null);
  const [saving, setSaving] = useState('');
  useEffect(() => { let on = true; fetchMyMarketing().then((p) => { if (on) setPrefs(p || {}); }); return () => { on = false; }; }, []);
  const flip = async (channel) => {
    const next = !(prefs?.[channel] === true);
    setSaving(channel);
    const r = await saveMyMarketing(channel, next, 'account');
    if (r) setPrefs(r);
    setSaving('');
  };
  const emailOn = prefs?.email === true;
  return (
    <div>
      <h2 className="serif acct__h">Settings</h2>
      <div className="surface pad-lg" style={{ maxWidth: 620 }}>
        <MobileLogin />
        <h3 style={{ fontSize: 'var(--text-md)', marginBottom: 12 }}>Messages from SORA LIFESTYLE</h3>
        <button type="button" className="toggle-row" role="switch" aria-checked={emailOn} disabled={!prefs || saving === 'email'} onClick={() => flip('email')} style={{ width: '100%', background: 'none', border: 0, textAlign: 'left', cursor: 'pointer' }}>
          <span><strong>Emails</strong><em>Offers, points reminders and a little fun. A few a week, never spam.</em></span>
          <span className={`switch ${emailOn ? 'on' : ''}`}><i /></span>
        </button>
        <div className="toggle-row" aria-disabled="true">
          <span><strong>SMS</strong><em>Not started yet. We will ask you here before the first one.</em></span>
          <span className="switch"><i /></span>
        </div>
        <p className="muted" style={{ fontSize: 'var(--text-sm)', margin: '10px 0 0' }}>
          Cookies on this browser: <button type="button" className="linkbtn" onClick={openConsent}>change your choices</button>
        </p>
        <hr className="hr" style={{ margin: '20px 0' }} />
        {/* A button that did nothing; now the deletion request page (DeleteAccount.jsx), which Google Play requires. */}
        <Link to="/delete-account" className="linkbtn linkbtn--danger"><Icon name="trash" size={15} /> Delete account</Link>
      </div>
    </div>
  );
}

function EmptyPanel({ icon, title, text, cta, ctaLabel }) {
  return (
    <div className="state" style={{ padding: 'var(--sp-12) var(--sp-4)' }}>
      <span className="state-ic"><Icon name={icon} size={30} /></span>
      <h3>{title}</h3><p>{text}</p>
      <Link to={cta} className="btn">{ctaLabel}</Link>
    </div>
  );
}
