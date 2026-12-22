import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import { useSoraWallet } from '../lib/soraWallet.js';
import { applyMemberTheme, rememberMemberTheme, testTheme, themeFor, THEME_OFF } from '../lib/memberTheme.js';

// ============================================================
// The Platinum member's site (owner, 2026-12-21): see lib/memberTheme.js. Mounted once (main.jsx).
// Puts the theme on for a signed-in, active Platinum member and off for everyone else, and draws the one moving
// decoration that needs elements: a few gold sparkles drifting up the page. Everything else (colours, ribbons,
// the bow, the seals) is in src/styles/member-theme.css. The sparkles never take a tap, sit under every dialog,
// skip the cart and checkout, and don't run under reduced motion.
// ============================================================
const QUIET = /^\/(cart|checkout|grocery\/checkout|membership|wallet|account\/?$|login)(\/|$)/;

// Fixed, so the layout is the same on every visit: [left %, size px, delay s, duration s, drift px].
const SPARKS = [
  [4, 7, 0, 16, 18], [11, 5, 6, 19, -12], [19, 9, 11, 22, 10], [27, 5, 3, 17, -16], [36, 6, 9, 21, 14],
  [44, 8, 14, 18, -10], [53, 5, 1, 20, 12], [61, 7, 7, 23, -14], [69, 5, 12, 17, 16], [77, 9, 4, 21, -12],
  [85, 6, 10, 19, 10], [93, 7, 2, 22, -18],
];

function Sparkles() {
  return (
    <div className="mt-dust" aria-hidden="true">
      {SPARKS.map(([x, s, d, t, dx], i) => (
        <i key={i} style={{ '--x': `${x}%`, '--s': `${s}px`, '--d': `${d}s`, '--t': `${t}s`, '--dx': `${dx}px` }} />
      ))}
    </div>
  );
}

export default function MemberTheme() {
  const { loading, user } = useCustomerAuth() || {};
  const wallet = useSoraWallet();
  const { pathname } = useLocation();
  const test = useMemo(() => testTheme(), []);
  const off = THEME_OFF.test(pathname);

  // null = not known yet (auth or membership still loading): leave whatever boot put on.
  const tier = test || (loading || !wallet.ready || wallet.key !== (user?.id || null) || wallet.failed ? undefined : themeFor({ active: wallet.active, tier: wallet.tier }));

  useEffect(() => {
    if (tier === undefined) return;
    if (!test) rememberMemberTheme(tier);
    applyMemberTheme(off ? null : tier);
  }, [tier, off, test]);

  // The drifting sparkles were taken off (owner, 2026-12-22: luxury without the effects); Sparkles stays for reuse.
  void Sparkles; void createPortal; void QUIET; void pathname;
  return null;
}
