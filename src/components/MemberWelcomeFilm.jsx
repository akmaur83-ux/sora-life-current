import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MemberCard } from './MemberCard.jsx';
import { TIERS, fmt } from '../lib/membership.js';
import { lockScroll, unlockScroll } from '../lib/scrollLock.js';

// ============================================================
// The welcome film, Platinum (owner, 2026-12-21). About eight seconds, then it rests on the last frame until the
// member taps. Night navy and platinum, with burgundy only in the type, like the Platinum pages (circle.css).
//
//   0.0  the room darkens; a platinum ring draws itself; light rays turn slowly behind; dust rises
//   0.7  SORA LIFESTYLE, letter by letter, and the bird
//   1.6  their numbered card rises and turns to face them; a burst of light as it lands; a sheen crosses it
//   4.0  "Welcome to the private circle", their name and number, the points in their wallet
//   6.4  the way on: their benefits, or straight back to the shop
//
// All CSS (member-welcome.css, in app-deferred.css), transform and opacity only, so it runs smoothly on a mid-range
// Android phone. Skip from the first frame; Esc closes it. Under reduced motion it is the last frame, still.
// Silver and Gold have no film yet: MemberWelcome only plays the tiers in WELCOME_TIERS (lib/notifications.js).
// ============================================================
const FILM_MS = 8000;
const DUST = Array.from({ length: 22 }, (_, i) => ({
  x: (i * 37 + 11) % 100, d: 5 + ((i * 7) % 6), delay: -((i * 13) % 50) / 10, s: 2 + (i % 3), o: 0.35 + ((i * 3) % 5) / 10,
}));
const pad = (n, w) => String(n).padStart(String(w).length, '0');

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
        <svg className="mw__ring" viewBox="0 0 200 200"><circle cx="100" cy="100" r="92" /><circle className="mw__ring-in" cx="100" cy="100" r="84" /></svg>
        <span className="mw__dust">
          {DUST.map((p, i) => (
            <i key={i} style={{ left: `${p.x}%`, width: p.s, height: p.s, opacity: p.o, animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
          ))}
        </span>
      </div>

      <button ref={skipRef} type="button" className="mw__skip" onClick={() => close()}>{ended ? 'Close' : 'Skip'}</button>

      <div className="mw__stage">
        <div className="mw__brand" aria-hidden="true">
          <img className="mw__bird" src="/assets/sora-lifestyle-bird-light.webp" alt="" width="494" height="156" decoding="async" />
          <span className="mw__eyebrow">{'SORA LIFESTYLE'.split('').map((c, i) => <span key={i} style={{ animationDelay: `${0.7 + i * 0.045}s` }}>{c === ' ' ? '\u00A0' : c}</span>)}</span>
        </div>

        <div className="mw__cardwrap">
          <span className="mw__burst" aria-hidden="true" />
          <div className="mw__card">
            <MemberCard tier={t.id} name={data.card_name} serial={data.serial} seats={data.seats} points={data.points} expiresAt={data.expires_at} />
            <span className="mw__sheen" aria-hidden="true" />
          </div>
        </div>

        <div className="mw__words">
          <p className="mw__kicker">{data.reason === 'upgraded' ? `Now ${t.name}` : `${t.name} member`}</p>
          <h2 id="mw-title" className="mw__title">Welcome to <em>the private circle</em></h2>
          <p id="mw-line" className="mw__line">{first}, you are {t.name} member <b>No. {pad(data.serial, data.seats)}</b> of {fmt(data.seats)}.</p>
          {data.points > 0 && <p className="mw__points"><span>{fmt(data.points)}</span> SORA Points are waiting in your wallet</p>}
          <div className="mw__acts">
            <button type="button" className="mw__btn mw__btn--main" onClick={() => close('/wallet')}>See my card and benefits</button>
            <button type="button" className="mw__btn" onClick={() => close()}>Start shopping</button>
          </div>
        </div>
      </div>
    </div>
  );
}
