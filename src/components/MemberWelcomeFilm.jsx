import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MemberCard } from './MemberCard.jsx';
import { TIERS, fmt } from '../lib/membership.js';
import { lockScroll, unlockScroll } from '../lib/scrollLock.js';

// ============================================================
// The welcome film, Platinum (owner, 2026-12-21: "box detailed bnao yr real lagna chahiye and andr wine colour ka
// synthetic cloth hona chahiye"; then "card ko uske andr ache se place kro ... jab card uss se nikal ke bahr aye to
// uspe member ka naam laser se likha jaye ... 4000 points count up hoke card pe integrate ho jaye and ek cool
// transition ke sath sidha wallet mein card apni jgah pe fit ho jaye ... wallet wala page hi khul jaye").
//
// A rendered film (Blender, scripts/member-welcome/build_box.py; video/member-welcome-platinum.*): a navy leather
// box with champagne-gold trim on white marble; the lid opens on wine satin where the card lies, and the card rises
// to face the member. Then, in HTML so it is theirs:
//   4.9 s  their card appears exactly over the film's card (same artwork), name blank, points at 0
//   5.0 s  the camera pushes in close on the name line ("zoom in in cinematic", owner)
//   5.65 s a laser writes their name onto the card, left to right, the camera following it
//   6.8 s  the camera glides to the points; 7.35 s they count up, close ("points count ho rhe ho to unpe bhi zoom in")
//   8.5 s  the camera eases back out; 9 s "Welcome to the private circle" and their number
//   11 s   the room fades, /wallet opens behind it, and the card flies into its place on the wallet page
// About eleven seconds. Skip from the first frame (closes it where they are); Esc too. If the film cannot play, its
// last frame is shown as a still and the same steps follow at once. Under reduced motion nothing moves: the last
// frame, the card and the words, then the wallet opens.
// Silver and Gold have no film yet: MemberWelcome only plays the tiers in WELCOME_TIERS (lib/notifications.js).
// ============================================================
const SRC = '/video/member-welcome-platinum';
const START_TIMEOUT_MS = 4500;
// From the moment the film plays (or the still shows): when the points count, and when the card flies.
const TIMES = { playing: { count: 7350, fly: 11000 }, still: { count: 1500, fly: 4200 } };
const COUNT_MS = 1100;
const pad = (n, w) => String(n).padStart(String(w).length, '0');
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Wait for the wallet page's own card to be on screen, or give up. */
function waitForWalletCard(ms) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const look = () => {
      const el = document.querySelector('.wl-view .mc-card');
      if (el && el.getBoundingClientRect().width > 0) return resolve(el);
      if (Date.now() - t0 > ms) return resolve(null);
      requestAnimationFrame(look);
      return undefined;
    };
    look();
  });
}

export default function MemberWelcomeFilm({ data, onSeen, onClose }) {
  const navigate = useNavigate();
  const still = reducedMotion();
  const [phase, setPhase] = useState(still ? 'still' : 'waiting'); // waiting → playing | still
  const [points, setPoints] = useState(still ? Number(data.points) || 0 : 0);
  const [flying, setFlying] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const skipRef = useRef(null);
  const videoRef = useRef(null);
  const cardRef = useRef(null);
  const camRef = useRef(null);
  const done = useRef(false);
  const t = TIERS[data.tier] || TIERS.platinum;
  const total = Math.max(0, Number(data.points) || 0);
  const first = String(data.card_name || '').trim().split(/\s+/)[0] || 'Member';

  function finish() {
    if (done.current) return false;
    done.current = true;
    onSeen?.();
    return true;
  }

  function close() {
    if (!finish()) return;
    setLeaving(true);
    videoRef.current?.pause?.();
    setTimeout(() => onClose?.(), 420);
  }

  async function flyToWallet() {
    if (!finish()) return;
    const card = cardRef.current;
    const from = card?.getBoundingClientRect();
    setFlying(true);
    navigate('/wallet');
    const target = await waitForWalletCard(4500);
    if (!card || !from || !target || still || !card.animate) { setLeaving(true); setTimeout(() => onClose?.(), 500); return; }
    const to = target.getBoundingClientRect();
    target.style.visibility = 'hidden';
    // A transform moves it in screen pixels whatever it sits in, so the deltas are simply target minus start.
    card.style.transformOrigin = '0 0';
    const s = to.width / from.width;
    const anim = card.animate([
      { transform: 'none' },
      { transform: `translate(${(to.left - from.left) * 0.5}px, ${(to.top - from.top) * 0.5 - 30}px) scale(${(1 + s) / 2}) rotate(-2deg)`, offset: 0.5 },
      { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${s})` },
    ], { duration: 950, easing: 'cubic-bezier(0.45, 0, 0.2, 1)', fill: 'forwards' });
    try { await anim.finished; } catch { /* closed mid-flight */ }
    target.style.visibility = '';
    target.classList.add('mw-landed');
    setTimeout(() => target.classList.remove('mw-landed'), 1200);
    onClose?.();
  }

  useEffect(() => {
    lockScroll();
    skipRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); unlockScroll(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Start the clock when the film really plays; if it won't, show the still.
  useEffect(() => {
    if (phase !== 'waiting') return undefined;
    const v = videoRef.current;
    const toStill = () => setPhase((p) => (p === 'waiting' ? 'still' : p));
    const timer = setTimeout(toStill, START_TIMEOUT_MS);
    const onPlaying = () => { clearTimeout(timer); setPhase((p) => (p === 'waiting' ? 'playing' : p)); };
    v?.addEventListener('playing', onPlaying);
    v?.addEventListener('error', toStill);
    // iOS only autoplays a video it can see is muted: set it as an attribute too (React sets only the property).
    if (v) { v.muted = true; v.defaultMuted = true; v.setAttribute('muted', ''); }
    const p = v?.play?.();
    if (p && typeof p.catch === 'function') p.catch(toStill);
    return () => { clearTimeout(timer); v?.removeEventListener('playing', onPlaying); v?.removeEventListener('error', toStill); };
  }, [phase]);

  // The laser needs the name's width, to know where to stop; the camera needs where the name starts and ends,
  // as fractions of the frame, to push in on it and follow the laser (member-welcome.css, .mwv__cam).
  function measure() {
    const card = cardRef.current; const cam = camRef.current;
    const nameEl = card?.querySelector('.mc-name');
    if (!card || !cam || !nameEl) return;
    card.style.setProperty('--mw-name-w', `${nameEl.offsetWidth}px`);
    const f = cam.getBoundingClientRect(); const n = nameEl.getBoundingClientRect();
    if (!f.width || !f.height) return;
    const x0 = (n.left - f.left) / f.width; const x1 = (n.right - f.left) / f.width; const y = (n.top + n.height / 2 - f.top) / f.height;
    const S = 2.6;
    const at = (x) => `translate(${(50 - S * x * 100).toFixed(2)}%, ${(44 - S * y * 100).toFixed(2)}%) scale(${S})`;
    cam.style.setProperty('--mw-zoom-a', at(x0 + 0.03));
    cam.style.setProperty('--mw-zoom-b', at(Math.max(x0 + 0.03, x1 - 0.02)));
    // The points: right-aligned on the card, so aim a little left of their right edge, where "4,000" will sit.
    const pEl = card.querySelector('.mc-points');
    if (pEl) {
      const p = pEl.getBoundingClientRect();
      const px = (p.right - f.left) / f.width - 0.07; const py = (p.top + p.height * 0.62 - f.top) / f.height;
      const zoomP = (s) => `translate(${(50 - s * px * 100).toFixed(2)}%, ${(44 - s * py * 100).toFixed(2)}%) scale(${s})`;
      cam.style.setProperty('--mw-zoom-p', zoomP(2.4));
      cam.style.setProperty('--mw-zoom-p2', zoomP(2.6));
    }
  }
  // Measured now, and again just before the camera moves, once the card's fonts have surely loaded.
  useEffect(() => { measure(); }, []);
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const m = setTimeout(measure, 4700);
    return () => clearTimeout(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // The points count up, then the card flies to the wallet.
  useEffect(() => {
    if (phase === 'waiting') return undefined;
    const at = TIMES[phase];
    let raf = 0;
    const count = setTimeout(() => {
      if (still) { setPoints(total); return; }
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / COUNT_MS);
        setPoints(Math.round(total * (1 - (1 - k) ** 3)));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, at.count);
    const fly = setTimeout(flyToWallet, at.fly);
    return () => { clearTimeout(count); clearTimeout(fly); cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  return (
    <div className={`mw mw--${t.id} is-${phase}${flying ? ' is-flying' : ''}${leaving ? ' is-leaving' : ''}`} role="dialog" aria-modal="true" aria-labelledby="mw-title" aria-describedby="mw-line">
      <button ref={skipRef} type="button" className="mw__skip" onClick={close}>Skip</button>

      <div className="mwv">
        <div ref={camRef} className="mwv__cam">
        {phase !== 'still' && (
          <video ref={videoRef} className="mwv__video" muted playsInline autoPlay preload="auto" disablePictureInPicture
            poster={`${SRC}-start.jpg`} aria-hidden="true" tabIndex={-1}>
            <source src={`${SRC}.webm`} type="video/webm" />
            <source src={`${SRC}.mp4`} type="video/mp4" />
          </video>
        )}
        {phase === 'still' && <img className="mwv__video" src={`${SRC}-end.jpg`} alt="" aria-hidden="true" />}

        {/* Exactly over the film's card when it stops (scripts/member-welcome/card_rect.json). */}
        <div ref={cardRef} className="mwv__card">
          <MemberCard tier={t.id} name={data.card_name} serial={data.serial} seats={data.seats} points={points} expiresAt={data.expires_at} />
          <span className="mwv__laser" aria-hidden="true"><i /></span>
          <span className="mwv__sheen" aria-hidden="true" />
        </div>
        </div>
        <span className="mwv__scrim" aria-hidden="true" />

        <div className="mw__words">
          <p className="mw__kicker">{data.reason === 'upgraded' ? `Now ${t.name}` : `${t.name} member`}</p>
          <h2 id="mw-title" className="mw__title">Welcome to <em>the private circle</em></h2>
          <p id="mw-line" className="mw__line">{first}, you are {t.name} member <b>No. {pad(data.serial, data.seats)}</b> of {fmt(data.seats)}.</p>
          {total > 0 && <p className="mw__points" aria-label={`${fmt(total)} SORA Points`}><span>{fmt(points)}</span> SORA Points</p>}
          <p className="mw__next">Opening your wallet…</p>
        </div>
      </div>
    </div>
  );
}
