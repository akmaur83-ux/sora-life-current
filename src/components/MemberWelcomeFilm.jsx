import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MemberCard } from './MemberCard.jsx';
import { TIERS, fmt } from '../lib/membership.js';
import { lockScroll, unlockScroll } from '../lib/scrollLock.js';

// ============================================================
// The welcome film, Platinum (owner, 2026-12-21; then "card ek luxury box se nikalna chahiye ... box ke andr silk
// cloth mein card hoga waha se niklega", with ribbons). About eight seconds, then it rests on the last frame until
// the member taps. Night navy and platinum, burgundy satin ribbon, pearl silk inside, like the Platinum pages.
//
//   0.0  the room darkens; light rays turn slowly behind; platinum dust rises
//   0.4  a lacquered SORA box rises into the light, tied with a burgundy ribbon and bow
//   1.7  the bow comes undone and the ribbon slips away; the SORA foil on the box shows
//   2.7  the lid lifts off; light pours out of the box
//   3.3  the silk folded over the card parts
//   3.8  their numbered card rises out of the silk and turns to face them; a sheen crosses it
//   5.4  the box sinks away; "Welcome to the private circle", their name and number, their points
//   7.2  the way on: their card and benefits, or back to the shop
//
// The box is drawn flat (front, top and lid as layered shapes, no 3D), so the card can rise from behind the box's
// front exactly as it should, and every moving part animates only transform and opacity: smooth on a mid-range
// Android phone. Skip from the first frame; Esc closes it. Under reduced motion it is the last frame, still.
// Silver and Gold have no film yet: MemberWelcome only plays the tiers in WELCOME_TIERS (lib/notifications.js).
// ============================================================
const FILM_MS = 8000;
const DUST = Array.from({ length: 22 }, (_, i) => ({
  x: (i * 37 + 11) % 100, d: 5 + ((i * 7) % 6), delay: -((i * 13) % 50) / 10, s: 2 + (i % 3), o: 0.35 + ((i * 3) % 5) / 10,
}));
const pad = (n, w) => String(n).padStart(String(w).length, '0');

/** The bow: two satin loops, a knot and two tails. Each part comes undone on its own (member-welcome.css). */
function Bow() {
  return (
    <svg className="mwb__bow" viewBox="0 0 160 80" aria-hidden="true">
      <defs>
        <linearGradient id="mwb-satin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#D46A85" /><stop offset="0.35" stopColor="#9E2643" /><stop offset="0.7" stopColor="#6E1129" /><stop offset="1" stopColor="#B23A55" />
        </linearGradient>
        <linearGradient id="mwb-satin-h" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#6E1129" /><stop offset="0.5" stopColor="#E9A2B3" /><stop offset="1" stopColor="#6E1129" />
        </linearGradient>
      </defs>
      <g className="mwb__tail mwb__tail--l"><path d="M74 44 L52 78 L60 76 L64 80 L80 46 Z" fill="url(#mwb-satin)" /></g>
      <g className="mwb__tail mwb__tail--r"><path d="M86 44 L108 78 L100 76 L96 80 L80 46 Z" fill="url(#mwb-satin)" /></g>
      <g className="mwb__loop mwb__loop--l">
        <path d="M78 40 C58 8 14 6 10 26 C6 46 50 52 78 42 Z" fill="url(#mwb-satin)" />
        <path d="M74 38 C56 18 28 16 22 26" stroke="url(#mwb-satin-h)" strokeWidth="2.4" fill="none" opacity="0.7" />
      </g>
      <g className="mwb__loop mwb__loop--r">
        <path d="M82 40 C102 8 146 6 150 26 C154 46 110 52 82 42 Z" fill="url(#mwb-satin)" />
        <path d="M86 38 C104 18 132 16 138 26" stroke="url(#mwb-satin-h)" strokeWidth="2.4" fill="none" opacity="0.7" />
      </g>
      <g className="mwb__knot"><rect x="70" y="30" width="20" height="20" rx="6" fill="url(#mwb-satin)" /><rect x="74" y="33" width="5" height="14" rx="2.5" fill="#E9A2B3" opacity="0.45" /></g>
    </svg>
  );
}

export default function MemberWelcomeFilm({ data, onSeen, onClose }) {
  const navigate = useNavigate();
  const [ended, setEnded] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const skipRef = useRef(null);
  const seen = useRef(false);
  const t = TIERS[data.tier] || TIERS.platinum;
  const first = String(data.card_name || '').trim().split(/\s+/)[0] || 'Member';
  const markSeen = () => { if (!seen.current) { seen.current = true; onSeen?.(); } };

  useEffect(() => {
    lockScroll();
    skipRef.current?.focus();
    const end = setTimeout(() => { setEnded(true); markSeen(); }, FILM_MS);
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(end); window.removeEventListener('keydown', onKey); unlockScroll(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function close(to) {
    if (leaving) return;
    markSeen();
    setLeaving(true);
    setTimeout(() => { onClose?.(); if (to) navigate(to); }, 420);
  }

  return (
    <div className={`mw mw--${t.id}${ended ? ' is-ended' : ''}${leaving ? ' is-leaving' : ''}`} role="dialog" aria-modal="true" aria-labelledby="mw-title" aria-describedby="mw-line">
      <div className="mw__bg" aria-hidden="true">
        <span className="mw__glow" />
        <span className="mw__rays" />
        <span className="mw__dust">
          {DUST.map((p, i) => (
            <i key={i} style={{ left: `${p.x}%`, width: p.s, height: p.s, opacity: p.o, animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
          ))}
        </span>
      </div>

      <button ref={skipRef} type="button" className="mw__skip" onClick={() => close()}>{ended ? 'Close' : 'Skip'}</button>

      <div className="mw__stage">
        <img className="mw__bird" src="/assets/sora-lifestyle-bird-light.webp" alt="" aria-hidden="true" width="494" height="156" decoding="async" />

        <div className="mwb">
          {/* Back to front: light, the silk inside, the card, the silk over it, the box, the ribbon, the lid. */}
          <span className="mwb__beam" aria-hidden="true" />
          <span className="mwb__inside mwb__x" aria-hidden="true" />
          <span className="mwb__burst" aria-hidden="true" />
          <div className="mwb__card">
            <MemberCard tier={t.id} name={data.card_name} serial={data.serial} seats={data.seats} points={data.points} expiresAt={data.expires_at} />
            <span className="mw__sheen" aria-hidden="true" />
          </div>
          <span className="mwb__silk mwb__silk--l mwb__x" aria-hidden="true" />
          <span className="mwb__silk mwb__silk--r mwb__x" aria-hidden="true" />
          <div className="mwb__front mwb__x" aria-hidden="true">
            <span className="mwb__mark">SORA</span>
            <span className="mwb__sub">LIFESTYLE &nbsp;·&nbsp; {t.name.toUpperCase()}</span>
          </div>
          <span className="mwb__band mwb__band--l" aria-hidden="true" />
          <span className="mwb__band mwb__band--r" aria-hidden="true" />
          <span className="mwb__vband" aria-hidden="true" />
          <div className="mwb__lid" aria-hidden="true">
            <span className="mwb__lidtop" />
            <span className="mwb__lidskirt" />
            <span className="mwb__lidband" />
            <Bow />
          </div>

          <div className="mw__words">
            <p className="mw__kicker">{data.reason === 'upgraded' ? `Now ${t.name}` : `${t.name} member`}</p>
            <h2 id="mw-title" className="mw__title">Welcome to <em>the private circle</em></h2>
            <p id="mw-line" className="mw__line">{first}, you are {t.name} member <b>No. {pad(data.serial, data.seats)}</b> of {fmt(data.seats)}.</p>
            {data.points > 0 && <p className="mw__points"><span>{fmt(data.points)}</span> SORA Points are waiting in your wallet</p>}
            <div className="mw__acts">
              <button type="button" className="mw__btn mw__btn--main" onClick={() => close('/wallet')}>See my card</button>
              <button type="button" className="mw__btn" onClick={() => close()}>Start shopping</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
