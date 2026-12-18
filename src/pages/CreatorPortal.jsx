import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { BrandMark, HEADER_MARK } from '../components/Logo.jsx';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import {
  claimCreatorAccount, getMyCreator, getMyCampaigns, getMyLinks, buildTrackingUrl,
  getMyCreatorAnalytics,
  getMyCreatorEarnings, getMyKyc, submitKyc, uploadKycDocument, requestPayout, getMyPayouts,
  getMyCreatorStanding, getMyCreatorRewards, claimLevelReward, getCreatorLeaderboard, getMyActivitySeries, getMyRecentClicks, getLevelRewardsCatalog,
  getCreatorTerms, termsArePublished, getMyTermsAcceptance, acceptCreatorTerms,
  getMyCreatorGame, claimVanityCode,
} from '../lib/creatorApi.js';
import CreatorGamePage, { GameTeaser } from '../components/creator/CreatorGamePage.jsx';
import LevelUp from '../components/creator/LevelUp.jsx';
import ChaChing from '../components/creator/ChaChing.jsx';
import CreatorEarningsPage from '../components/creator/CreatorEarningsPage.jsx';
import CreatorLinksPage from '../components/creator/CreatorLinksPage.jsx';
import CreatorCampaignsPage from '../components/creator/CreatorCampaignsPage.jsx';
import CreatorHowItWorks from '../components/creator/CreatorHowItWorks.jsx';
import CreatorDashboard from '../components/creator/CreatorDashboard.jsx';
import CreatorPayouts from '../components/creator/CreatorPayouts.jsx';
import CreatorTierPage from '../components/creator/CreatorTierPage.jsx';
import CreatorProfilePage, { initialsOf } from '../components/creator/CreatorProfilePage.jsx';
import CreatorAnalyticsPage from '../components/creator/CreatorAnalyticsPage.jsx';
import { rankSlot } from '../lib/creatorTiers.js';
import { rangeSeries, DEFAULT_RANGE } from '../lib/creatorSeries.js';
import { buildActivity } from '../lib/creatorActivity.js';
import CreatorStorePage from '../components/creator/CreatorStorePage.jsx';

// ============================================================
// SORA LIFE Creator Program — creator portal (Part 1 foundation)
//
// Uses the EXISTING customer auth session; there is no separate creator login.
// Being signed in is not enough: the account must be linked to a creator
// record, and every query below is RLS-scoped to that creator, so a normal
// customer reaching this URL sees the "not a creator" state and the database
// returns them nothing.
//
// Earnings, withdrawals and payouts are deliberately absent — they belong to
// Parts 2 and 3, and showing a zero here would be inventing data.
// ============================================================

// `soon` marks the item with a badge while withdrawals are closed.
const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: 'home' },
  { id: 'store', label: 'My Store', icon: 'bag' },
  { id: 'game', label: 'Creator Game', icon: 'star' },
  { id: 'campaigns', label: 'Campaigns', icon: 'sparkle' },
  { id: 'links', label: 'Links', icon: 'externalLink' },
  { id: 'analytics', label: 'Analytics', icon: 'award' },
  { id: 'earnings', label: 'Earnings', icon: 'card' },
  { id: 'tier', label: 'My Tier', icon: 'crown' },
  { id: 'payouts', label: 'Payouts', icon: 'package', soon: true },
  { id: 'how-it-works', label: 'How you earn', icon: 'circleAlert' },
  { id: 'profile', label: 'Profile', icon: 'user' },
];

// ---- Copy helpers -------------------------------------------------------
// Every sentence that quotes a live figure is a plain function; none of
// these invent a value — each falls back to wording that makes no claim.
export default function CreatorPortal({ initial = null }) {
  const { tab = 'dashboard' } = useParams();
  const navigate = useNavigate();
  const { session, loading: authLoading, signOut } = useCustomerAuth();

  const [state, setState] = useState(initial ? 'ready' : 'loading'); // loading | none | ready
  const [creator, setCreator] = useState(initial?.creator || null);
  const [campaigns, setCampaigns] = useState(initial?.campaigns || []);
  const [links, setLinks] = useState(initial?.links || []);
  const [analytics, setAnalytics] = useState(initial?.analytics || null);
  const [earnings, setEarnings] = useState(initial?.earnings || null);
  const [kyc, setKyc] = useState(initial?.kyc || null);
  const [payouts, setPayouts] = useState(initial?.payouts || []);
  const [standing, setStanding] = useState(initial?.standing || null);
  const [rewards, setRewards] = useState(initial?.rewards || null);
  const [leaderboard, setLeaderboard] = useState(initial?.leaderboard || []);
  // Activity series by range ('7d' drives the dashboard, '90d' the sparklines
  // on the other tabs). Fetched on demand and kept for the session.
  const [seriesByRange, setSeriesByRange] = useState(initial?.seriesByRange || {});
  const [range, setRange] = useState(initial?.range || DEFAULT_RANGE);
  const [seriesLoading, setSeriesLoading] = useState(false);
  const [recentClicks, setRecentClicks] = useState(initial?.recentClicks || []);
  const [catalog, setCatalog] = useState(initial?.catalog || []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [terms, setTerms] = useState(initial?.terms || null);
  const [termsAccepted, setTermsAccepted] = useState(null);   // null = unknown
  const [acceptingTerms, setAcceptingTerms] = useState(false);
  const [game, setGame] = useState(initial?.game || null);
  const navRef = useRef(null);

  // Reload just the money surfaces (earnings buckets, KYC, payout history)
  // after an action, without re-fetching the whole portal.
  const reloadMoney = useCallback(async () => {
    const [en, ky, po, st, rw] = await Promise.all([
      getMyCreatorEarnings(), getMyKyc(), getMyPayouts(), getMyCreatorStanding(), getMyCreatorRewards(),
    ]);
    setEarnings(en && en.ok ? en : null);
    setKyc(ky || null);
    setPayouts(Array.isArray(po) ? po : []);
    setStanding(st && st.ok ? st : null);
    setRewards(rw && rw.ok ? rw : null);
  }, []);

  // Terms load separately from the portal's own data. They are public-read
  // and optional, so a failure — or a database where 0026 has not been applied
  // — must leave the portal working with the terms section simply absent.
  useEffect(() => {
    let live = true;
    getCreatorTerms()
      .then((t) => { if (live) setTerms(t); })
      .catch(() => { if (live) setTerms(null); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!creator?.id || !terms || !termsArePublished(terms)) { setTermsAccepted(null); return; }
    let live = true;
    getMyTermsAcceptance(creator.id, terms.version)
      .then((a) => { if (live) setTermsAccepted(!!a); })
      .catch(() => { if (live) setTermsAccepted(null); });
    return () => { live = false; };
  }, [creator?.id, terms]);

  const onAcceptTerms = useCallback(async () => {
    setAcceptingTerms(true);
    const res = await acceptCreatorTerms();
    if (res?.ok) setTermsAccepted(true);
    setAcceptingTerms(false);
  }, []);

  const loadRange = useCallback(async (r) => {
    setSeriesLoading(true);
    try {
      const sr = await getMyActivitySeries(r);
      setSeriesByRange((cur) => ({ ...cur, [r]: sr && sr.ok ? sr : null }));
    } catch { setSeriesByRange((cur) => ({ ...cur, [r]: null })); }
    finally { setSeriesLoading(false); }
  }, []);
  const onRange = useCallback((r) => {
    setRange(r);
    setSeriesByRange((cur) => { if (!(r in cur)) loadRange(r); return cur; });
  }, [loadRange]);

  const load = useCallback(async () => {
    // Try to link this signed-in account to a creator record (matched on the
    // verified email, server-side). A customer with no creator record simply
    // gets "no_match" and stays a customer.
    await claimCreatorAccount();
    const me = await getMyCreator();
    if (!me) { setState('none'); return; }
    setCreator(me);
    const [cs, ls, an, en, ky, po, st, rw, lb] = await Promise.all([
      getMyCampaigns(me.id), getMyLinks(me.id), getMyCreatorAnalytics(),
      getMyCreatorEarnings(), getMyKyc(), getMyPayouts(),
      getMyCreatorStanding(), getMyCreatorRewards(), getCreatorLeaderboard(),
    ]);
    for (const r of [DEFAULT_RANGE, '90d']) loadRange(r);
    getMyRecentClicks().then((c) => setRecentClicks(Array.isArray(c) ? c : [])).catch(() => setRecentClicks([]));
    getLevelRewardsCatalog().then((c) => setCatalog(Array.isArray(c) ? c : [])).catch(() => setCatalog([]));
    getMyCreatorGame().then((g) => setGame(g)).catch(() => setGame({ ok: false }));
    setCampaigns(cs);
    setLinks(ls);
    setAnalytics(an && an.ok ? an : null);
    setEarnings(en && en.ok ? en : null);
    setKyc(ky || null);
    setPayouts(Array.isArray(po) ? po : []);
    setStanding(st && st.ok ? st : null);
    setRewards(rw && rw.ok ? rw : null);
    setLeaderboard(Array.isArray(lb) ? lb : []);
    setState('ready');
  }, []);

  // Creator Game: re-check every 90 s while the portal is open and visible,
  // so a new sale's cha-ching can arrive live. Paused in a background tab.
  useEffect(() => {
    if (initial || state !== 'ready') return undefined;
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      getMyCreatorGame().then((g) => { if (g && g.ok) setGame(g); }).catch(() => {});
    };
    const id = setInterval(tick, 90000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [initial, state]);

  const onVanity = useCallback(async (code) => {
    const res = await claimVanityCode(code);
    if (res?.ok) {
      const [me, g] = await Promise.all([getMyCreator(), getMyCreatorGame()]);
      if (me) setCreator(me);
      if (g && g.ok) setGame(g);
    }
    return res;
  }, []);

  useEffect(() => {
    if (initial) return;
    if (authLoading) return;
    if (!session) { setState('none'); return; }
    load();
  }, [authLoading, session, load, initial]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const nav = navRef.current;
      const active = nav?.querySelector('.cs-nav__item.is-on');
      if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return;

      const inset = 12;
      const visibleLeft = nav.scrollLeft + inset;
      const visibleRight = nav.scrollLeft + nav.clientWidth - inset;
      const itemLeft = active.offsetLeft;
      const itemRight = itemLeft + active.offsetWidth;

      if (itemLeft < visibleLeft) nav.scrollTo({ left: Math.max(0, itemLeft - inset) });
      else if (itemRight > visibleRight) nav.scrollTo({ left: itemRight - nav.clientWidth + inset });
    });
    return () => cancelAnimationFrame(frame);
  }, [tab, state]);

  if (authLoading || state === 'loading') {
    return <Shell><p className="muted">Loading your creator portal…</p></Shell>;
  }

  if (!session) {
    return (
      <Shell>
        <h1 className="serif crp__empty-h">Creator sign in</h1>
        <p className="muted">Sign in with the email address your SORA LIFESTYLE creator account was set up with.</p>
        <Link to="/account" className="btn" style={{ marginTop: 'var(--sp-5)' }}>Go to sign in</Link>
      </Shell>
    );
  }

  if (state === 'none') {
    return (
      <Shell>
        <h1 className="serif crp__empty-h">Not a creator account</h1>
        <p className="muted">
          This account isn’t part of the SORA LIFESTYLE Creator Program. If you’ve just been onboarded,
          make sure you’re signed in with the email address you gave us.
        </p>
        <Link to="/account" className="btn" style={{ marginTop: 'var(--sp-5)' }}>Back to my account</Link>
      </Shell>
    );
  }

  const isLive = creator.status === 'active';

  const rank = rankSlot(standing?.rank);
  const weekly = rangeSeries(seriesByRange['90d'], '90d');
  const dash = rangeSeries(seriesByRange[range], range);
  const withdrawalsOpen = !!standing?.withdrawals_open;
  const activity = buildActivity({ creator, clicks: recentClicks, payouts, rewards, kyc, now: initial?.now ? new Date(initial.now) : new Date() });
  const initials = initialsOf(creator.display_name);

  return (
    <div className="crp crp--studio" data-rank={rank}>
      <aside className="cs-side">
        <Link to="/" className="cs-brand" aria-label="SORA LIFESTYLE home">
          {/* The site's one logo, the sparrow (owner, 2026-11-16), in cream on the dark sidebar. */}
          {/* Cream on the forest sidebar; the green original where the bar turns cream (≤1019px, creator-dashboard.css). */}
          <span className="cs-brand__mark"><picture><source media="(max-width: 1019px)" srcSet={HEADER_MARK} /><BrandMark light eager={false} /></picture></span>
          <span className="cs-brand__txt"><em>Creator Program</em></span>
        </Link>
        <nav ref={navRef} className="cs-nav" aria-label="Creator portal">
          {NAV.map((n) => (
            <Link key={n.id} to={`/creator/${n.id}`} className={`cs-nav__item${tab === n.id ? ' is-on' : ''}`} aria-current={tab === n.id ? 'page' : undefined}>
              <Icon name={n.icon} size={17} />
              <span>{n.label}</span>
              {n.soon && !withdrawalsOpen && <em className="cs-nav__soon">Soon</em>}
            </Link>
          ))}
        </nav>
        <div className="cs-side__foot">
          <p className="cs-side__eyebrow">SORA LIFESTYLE</p>
          <p className="cs-side__tag serif">Wellness <br />for a Brighter <br />Tomorrow</p>
          <Link to="/creator/tier" className="cs-side__chip"><Icon name="sparkle" size={15} /><span>You’re creating <br />real impact</span><Icon name="chevronRight" size={15} /></Link>
        </div>
      </aside>

      <div className="cs-main">
        <header className="cs-top">
          <PortalSearch campaigns={campaigns} links={links} onGo={(to) => navigate(to)} />
          <div className="cs-top__right">
            <div className="cs-user">
              <span className="cs-user__avatar" aria-hidden="true">{initials}</span>
              <span className="cs-user__txt">
                <strong>{creator.display_name}</strong>
                {standing?.rank ? <em>{standing.rank} · Level {standing.level}</em> : <em>{creator.status}</em>}
              </span>
              <button type="button" className="cs-user__more" aria-expanded={menuOpen} aria-haspopup="menu" aria-label="Account menu" onClick={() => setMenuOpen((v) => !v)}>
                <Icon name="chevronDown" size={16} />
              </button>
              {menuOpen && (
                <div className="cs-user__menu" role="menu">
                  <Link to="/creator/profile" role="menuitem" onClick={() => setMenuOpen(false)}>Profile</Link>
                  <Link to="/creator/tier" role="menuitem" onClick={() => setMenuOpen(false)}>My Tier</Link>
                  <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); signOut(); navigate('/'); }}>Log out</button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="crp__main cs-content">
          {!isLive && (
            <div className="crp__notice">
              Your creator account is <strong>{creator.status}</strong>. Your links won’t attribute
              visits until an admin activates it.
            </div>
          )}

          {tab === 'dashboard' && game?.ok && <GameTeaser game={game} standing={standing} Link={Link} />}
          {tab === 'dashboard' && (
            <CreatorDashboard
              creator={creator}
              analytics={analytics}
              earnings={earnings}
              standing={standing}
              series={dash}
              range={range}
              onRange={onRange}
              seriesLoading={seriesLoading}
              activity={activity}
              hour={initial?.hour}
            />
          )}

          {tab === 'store' && <CreatorStorePage />}
          {tab === 'game' && (
            <CreatorGamePage game={game} creator={creator} standing={standing} catalog={catalog} onVanity={onVanity} nowMs={initial?.now ? new Date(initial.now).getTime() : undefined} />
          )}

          {tab === 'campaigns' && (
            <CreatorCampaignsPage creator={creator} campaigns={campaigns} links={links} buildUrl={buildTrackingUrl} />
          )}

          {tab === 'links' && (
            <CreatorLinksPage creator={creator} links={links} campaigns={campaigns} buildUrl={buildTrackingUrl} />
          )}

          {tab === 'analytics' && (
            <CreatorAnalyticsPage
              creator={creator}
              analytics={analytics}
              series={dash}
              range={range}
              onRange={onRange}
              seriesLoading={seriesLoading}
              links={links}
              campaigns={campaigns}
              buildUrl={buildTrackingUrl}
            />
          )}

          {tab === 'earnings' && (
            <CreatorEarningsPage
              creator={creator}
              earnings={earnings}
              standing={standing}
              weekly={weekly}
              noticeDismissed={!!initial?.noticeDismissed}
            />
          )}

          {tab === 'tier' && (
            <CreatorTierPage
              standing={standing}
              rewards={rewards}
              catalog={catalog}
              leaderboard={leaderboard}
              series={weekly}
              holdDays={Number(earnings?.settlement_hold_days ?? 7)}
              onClaim={claimLevelReward}
              onChanged={reloadMoney}
              noticeDismissed={!!initial?.noticeDismissed}
            />
          )}

          {tab === 'how-it-works' && (
            <CreatorHowItWorks creator={creator} earnings={earnings} standing={standing} />
          )}

          {tab === 'payouts' && (
            <CreatorPayouts
              creator={creator}
              earnings={earnings}
              kyc={kyc}
              payouts={payouts}
              withdrawalsOpen={!!standing?.withdrawals_open}
              onSubmitKyc={submitKyc}
              onUploadKycDocument={({ kind, file }) => uploadKycDocument({ creatorId: creator.id, kind, file })}
              onRequestPayout={requestPayout}
              onChanged={reloadMoney}
            />
          )}

          {tab === 'profile' && (
            <CreatorProfilePage
              creator={creator}
              standing={standing}
              kyc={kyc}
              terms={terms}
              termsAccepted={termsAccepted}
              acceptingTerms={acceptingTerms}
              onAcceptTerms={onAcceptTerms}
              termsPublished={termsArePublished(terms)}
            />
          )}
        </main>
      </div>
      {game?.ok && <LevelUp creatorId={creator.id} level={Number(game.level) || 1} rank={standing?.rank || game.rank} rate={standing?.rate} />}
      {game?.ok && <ChaChing creatorId={creator.id} recent={game.recent} holdDays={Number(earnings?.settlement_hold_days ?? 7)} />}
    </div>
  );
}

// The top-bar search: a quick jump. Enter goes to the best match among the
// portal's sections, campaigns and links. It searches nothing it cannot open.
function PortalSearch({ campaigns = [], links = [], onGo }) {
  const [q, setQ] = useState('');
  const targets = [
    ...NAV.map((n) => ({ label: n.label, to: `/creator/${n.id}` })),
    ...campaigns.map((c) => ({ label: c.name, to: '/creator/campaigns' })),
    ...links.map((l) => ({ label: l.label || l.public_code, to: '/creator/links' })),
  ];
  const needle = q.trim().toLowerCase();
  const hits = needle ? targets.filter((t) => String(t.label || '').toLowerCase().includes(needle)).slice(0, 5) : [];
  const go = (e) => { e.preventDefault(); if (hits[0]) { onGo(hits[0].to); setQ(''); } };
  return (
    <form className="cs-search" role="search" onSubmit={go}>
      <Icon name="search" size={16} />
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search campaigns, links, resources…" aria-label="Search the portal" />
      {hits.length > 0 && (
        <ul className="cs-search__hits" role="listbox">
          {hits.map((h, i) => <li key={i}><Link to={h.to} onClick={() => setQ('')}>{h.label}</Link></li>)}
        </ul>
      )}
    </form>
  );
}

function Shell({ children }) {
  return (
    <div className="crp crp--plain crp--studio" data-rank="neutral">
      <div className="container" style={{ padding: 'var(--sp-10) 0', maxWidth: 560 }}>{children}</div>
    </div>
  );
}
