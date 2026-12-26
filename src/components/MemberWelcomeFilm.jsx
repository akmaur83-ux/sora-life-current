import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MemberCard } from './MemberCard.jsx';
import { TIERS, fmt } from '../lib/membership.js';
import { runSparks } from './MemberWelcomeSparks.js';
import { isDemo } from '../lib/notifications.js';
import { lockScroll, unlockScroll } from '../lib/scrollLock.js';

// ============================================================
// The welcome film, Platinum (owner, 2026-12-21: "box detailed bnao yr real lagna chahiye and andr wine colour ka
// synthetic cloth hona chahiye"; "jab card uss se nikal ke bahr aye to uspe member ka naam laser se likha jaye ...
// 4000 points count up hoke card pe integrate ho jaye ... sidha wallet mein card apni jgah pe fit ho jaye";
// then "jo name and point ate hain na vo usi card pe aye jo box se nikla hai and cinematic shots dalo card ke with
// sound effect ... uper skip ka option mat do" and "side se card tilt hoke zoom ho usme name integrate ho jaye fir
// card ka next cinematic shot jisme points integrate ho").
//
// A rendered film (Blender, scripts/member-welcome/build_box.py + shots.py; video/member-welcome-platinum.*): a navy
// leather box on white marble; the lid opens on wine satin, the card rises, and the camera swings round and settles
// on it (the hero frame, at HERO_T in the video). From there it is ONE card, theirs, in HTML: at the hero frame it
// takes the rendered card's place exactly (same artwork, same spot, under a flash of light) while the background
// becomes the same room without the card (-plate.jpg), so there are never two cards on screen. Then, from the hero:
//   0.3 s  shot 1: the card turns on its side, a light sweeps the metal, the camera drifts in; a laser writes the name
//   2.55 s cut: shot 2, a low angle from the other side; the points count up on the card and settle with a chime
//   4.6 s  the card settles face on; its number and dates etch in; "Welcome to the private circle"
//   6.2 s  everything is on screen, and stays for 3 s so it can be read (owner: "3 sec tak to rakho")
//   9.25 s the room fades, /wallet opens behind it, and the same card flies into its place on the wallet page
// About fifteen seconds in all. No Skip button (owner); Esc still closes it, for keyboards.
// Sound (SOUND, made by scripts/member-welcome/make_sfx.py) runs on the same clock. A browser
// may refuse sound before the visitor has touched the page: the film then plays silent with a small "Tap for sound"
// at the bottom, and a tap anywhere starts the sound where the film is. A sound that fails to load never stops the
// film. If the film can't play, the room is shown as a still with the card, and the steps follow at once. Under reduced
// motion nothing moves and there is no sound.
// Ruby (tier id 'royal', owner 2026-12-24: "ruby card ka animation bnana hoga jaise platinum ka hai ... usko platinum se
// bhi jayada aci feel aye"): the same clock from the hero on, with its own film before it (three.js, filmed frame by
// frame: scripts/member-welcome/ruby): an emerald-green stone in the dark ("red ki jgah green ruby dikhao") flies into the lock of
// a green marble gate, light runs along the gold, three rings turn, the gate opens, we pass through the stone, glide over
// the card's face and pull back to it in a gold hall: eight shots. From the hero it has its own, longer clock ("more
// cinematic shots bro name laser wala and points count up bhi"), in member-welcome.css under .mw--royal:
//   0.25 s dive to the name; 1.1-2.9 s a laser beam writes it, throwing sparks (MemberWelcomeSparks.js)
//   3.15 s cut: the diamond; 4.15 s cut: the points, 4.5-6 s counting while light pours in, then a flare
//   6.3-7.5 s back to the whole card; 7.1 s the words; 11.6 s (12.9 s with the new finish) into the wallet.
// 2026-12-26 (owner: "ruby ka thoda or luxury enhancemt kro and yeh gold ke jo end mein luxury sa music hai kuch aisa hi ruby mein"):
// the laser writes like a hand, the letters cool behind it; with the words a gold crown draws itself set with emeralds, a deco frame
// runs round the hall and slow rays turn behind the card (Crest below); the track has a tanpura, santoor, strings and a reed.
// The card is laid out 2.5 times larger there and scaled down, so the close-ups stay sharp (lux-royal-xl.webp).
// Everything that differs between the two is in FILMS below and under .mw--royal in member-welcome.css.
// Silver and Gold (owner, 2026-12-26: "silver or gold ke liye welcome animation", then "name bhi likhne ka animation chahiye and
// thoda more details"): one three.js scene, two stories (scripts/member-welcome/silver-gold). Silver, "Moonrise": a drop of liquid
// silver falls into a moonlit pool and the card rises out of it. Gold, "Golden Lotus": a gold lotus opens at sunrise among diyas and
// the card rises from its heart. From the hero they share a clock (.mw--silver, .mw--gold in member-welcome.css):
//   0.25 s dive to the name; 1.0-2.95 s it is written (a bead of silver under a moonbeam; a point of molten gold)
//   3.2 s cut: the points, counting 3.55-4.75 s; 5-6.2 s back to the whole card; 5.9 s the words; 10.2 s into the wallet.
// ============================================================
const SRC = '/video/member-welcome-platinum-v2'; // v2: new file names, so a week-old cached copy of the first film is never paired with these timings
// The sound has its own name: its timing changed after the first v2 went out (the 3 s hold), and a cached copy must not play.
const SOUND = `${SRC}-sound2.mp3`;
const START_TIMEOUT_MS = 4500;
const HERO_FALLBACK_MS = 9000;
// From the hero (or from the still): when the points count, and when the card flies.
// The finished card and the words stay on screen a full 3 s before the flight, so they can be read (owner, 2026-12-21).
const TIMES = { hero: { count: 3050, fly: 9250 }, still: { count: 1500, fly: 4700 } };
const COUNT_MS = 1100;
// Per film: its files, the second of the video at which the hero frame is on screen (the video holds it to its end),
// where the hero sits in the sound track, and the words.
const LUX_TIMES = { hero: { count: 3550, fly: 10200 }, still: TIMES.still };
const FILMS = {
  platinum: { src: SRC, sound: SOUND, hero: 5.84, heroSound: 5.85, title: ['Welcome to', 'the private circle'], times: TIMES, countMs: COUNT_MS },
  royal: { src: '/video/member-welcome-ruby-v4', sound: '/video/member-welcome-ruby-v4-sound.mp3', hero: 11.08, heroSound: 11.1, title: ['The gates open', 'for you'],
    times: { hero: { count: 4500, fly: 11600 }, still: TIMES.still }, countMs: 1500, cut: [1.1, 2.9], art: '/public/img/3d/lux-royal-xl.webp', metal: true, gems: 14 },
  silver: { src: '/video/member-welcome-silver', sound: '/video/member-welcome-silver-sound.mp3', hero: 7.18, heroSound: 7.2, title: ['Rise with', 'the moon'], times: LUX_TIMES, countMs: 1200, cut: [1, 2.95], art: '/public/img/3d/lux-silver-xl.webp', pen: 'moon' },
  gold: { src: '/video/member-welcome-gold', sound: '/video/member-welcome-gold-sound.mp3', hero: 8.38, heroSound: 8.4, title: ['Your golden', 'morning'], times: LUX_TIMES, countMs: 1200, cut: [1, 2.95], art: '/public/img/3d/lux-gold-xl.webp', pen: 'gold', petals: 12 },
};
// Ruby's new finish (the pen, the crown, the deco frame, the new music): in the preview builds only until the owner says yes, then this
// line alone turns it on.
const RUBY_FINE = { sound: '/video/member-welcome-ruby-v5-sound.mp3', times: { hero: { count: 4500, fly: 12900 }, still: TIMES.still }, pen: 'royal', crest: true, fine: true };
const rubyFine = () => isDemo();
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

/** Ruby's finish: rays behind the card, a deco frame that draws itself, and a crown set with emeralds. Decoration only. */
function Crest() {
  const corner = 'M4 96V22q0-18 18-18H96M12 78V28q0-16 16-16H78M20 60V34q0-14 14-14H60M4 4l24 24M34 20l-14 14';
  return (
    <div className="mwv__crest" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => <svg key={i} className={`mwv__corner mwv__corner--${i}`} viewBox="0 0 100 100"><path d={corner} pathLength="1" /><path className="is-gem" d="M20 13.5l6.5 6.5-6.5 6.5-6.5-6.5z" /></svg>)}
      <i className="mwv__rule mwv__rule--t" /><i className="mwv__rule mwv__rule--b" /><i className="mwv__rule mwv__rule--l" /><i className="mwv__rule mwv__rule--r" />
      <svg className="mwv__crown" viewBox="0 0 240 100">
        <defs>
          <linearGradient id="mw-cg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFF3E0" /><stop offset=".45" stopColor="#EBC29C" /><stop offset=".75" stopColor="#B9835A" /><stop offset="1" stopColor="#FFE6C8" /></linearGradient>
          <radialGradient id="mw-ce" cx=".36" cy=".3" r=".8"><stop offset="0" stopColor="#D8FFEC" /><stop offset=".3" stopColor="#35D08A" /><stop offset=".75" stopColor="#0A7A4A" /><stop offset="1" stopColor="#043A24" /></radialGradient>
        </defs>
        <g className="mwv__line">
          <path pathLength="1" d="M84 70L76 34l20 18L120 20l24 32 20-18-8 36z" /><path pathLength="1" d="M84 76h72M86 82h68" /><path pathLength="1" d="M96 52q12 12 24 12t24-12" />
          <path pathLength="1" d="M72 78C50 80 34 72 22 78S6 92 14 94s14-8 4-12M66 72C50 68 40 60 30 62s-10 12-3 12" /><path pathLength="1" d="M168 78c22 2 38-6 50 0s16 14 8 16-14-8-4-12M174 72c16-4 26-12 36-10s10 12 3 12" />
        </g>
        {[[120, 14, 6], [76, 29, 4.2], [164, 29, 4.2], [120, 48, 7.5], [101, 68, 3.6], [139, 68, 3.6], [120, 71, 3.6]].map(([x, y, r], k) => <g key={k} className="mwv__stone" style={{ '--k': k }}><circle cx={x} cy={y} r={r} fill="url(#mw-ce)" stroke="url(#mw-cg)" strokeWidth="1.3" /></g>)}
      </svg>
    </div>
  );
}

export default function MemberWelcomeFilm({ data, onSeen, onClose }) {
  const navigate = useNavigate();
  const still = reducedMotion();
  const [phase, setPhase] = useState(still ? 'still' : 'waiting'); // waiting → playing → hero | still
  const [points, setPoints] = useState(still ? Number(data.points) || 0 : 0);
  const [flying, setFlying] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [muted, setMuted] = useState(false); // the browser refused sound until a tap
  const rootRef = useRef(null);
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const cardRef = useRef(null);
  const sparksRef = useRef(null);
  const done = useRef(false);
  const clock = useRef({ t0: 0, hero: 0, started: false });
  const t = TIERS[data.tier] || TIERS.platinum;
  const film = t.id === 'royal' && rubyFine() ? { ...FILMS.royal, ...RUBY_FINE } : FILMS[t.id] || FILMS.platinum;
  const total = Math.max(0, Number(data.points) || 0);
  const first = String(data.card_name || '').trim().split(/\s+/)[0] || 'Member';

  function finish() {
    if (done.current) return false;
    done.current = true;
    onSeen?.();
    return true;
  }

  function stopSound(fade = 0) {
    const a = audioRef.current; if (!a) return;
    if (!fade || a.paused) { a.pause(); return; }
    const v0 = a.volume; const s = performance.now();
    const step = (now) => { const k = Math.min(1, (now - s) / fade); a.volume = Math.max(0, v0 * (1 - k)); if (k < 1) requestAnimationFrame(step); else a.pause(); };
    requestAnimationFrame(step);
  }

  function close() {
    if (!finish()) return;
    setLeaving(true);
    videoRef.current?.pause?.();
    stopSound(300);
    setTimeout(() => onClose?.(), 420);
  }

  /** Where the sound should be now, in seconds of the track. */
  function soundNow() {
    const c = clock.current;
    if (c.hero) return film.heroSound + (performance.now() - c.hero) / 1000;
    const v = videoRef.current;
    return v ? v.currentTime : (performance.now() - c.t0) / 1000;
  }
  function startSound() {
    const a = audioRef.current; if (!a || still || done.current) return;
    try { a.currentTime = soundNow(); } catch { /* not loaded yet: it starts from 0 */ }
    const p = a.play?.();
    if (p && typeof p.then === 'function') p.then(() => setMuted(false), () => setMuted(true));
  }
  function tapForSound() {
    if (!muted || done.current) return;
    setMuted(false);
    startSound();
  }

  async function flyToWallet() {
    if (!finish()) return;
    const card = cardRef.current;
    const from = card?.getBoundingClientRect();
    setFlying(true);
    navigate('/wallet');
    const target = await waitForWalletCard(4500);
    if (!card || !from || !target || still || !card.animate) { setLeaving(true); stopSound(400); setTimeout(() => onClose?.(), 500); return; }
    const to = target.getBoundingClientRect();
    // Transparent, not hidden: its picture stays painted, so there is no empty card for a moment when it appears.
    target.style.transition = 'none'; target.style.opacity = '0';
    target.querySelector('img')?.decode?.().catch(() => {});
    if (rootRef.current) rootRef.current.dataset.flying = '1';
    // A transform moves it in screen pixels whatever it sits in, so the deltas are simply target minus start.
    card.style.transformOrigin = '0 0';
    const s = to.width / from.width;
    const anim = card.animate([
      { transform: 'none' },
      { transform: `translate(${(to.left - from.left) * 0.5}px, ${(to.top - from.top) * 0.5 - 30}px) scale(${(1 + s) / 2}) rotate(-2deg)`, offset: 0.5 },
      { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${s})` },
    ], { duration: film.cut ? 1200 : 950, easing: 'cubic-bezier(0.45, 0, 0.2, 1)', fill: 'forwards' });
    try { await anim.finished; } catch { /* closed mid-flight */ }
    target.style.opacity = '';
    await new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); setTimeout(ok, 120); }); // it is on screen before ours goes
    target.style.transition = '';
    target.classList.add('mw-landed');
    setTimeout(() => target.classList.remove('mw-landed'), 1200);
    stopSound(900);
    if (film.cut && rootRef.current) { // Ruby lands in a flare: our card is gone, theirs is in its place, the sparks finish
      const r = target.getBoundingClientRect(); card.style.visibility = 'hidden';
      rootRef.current.dataset.landed = `${r.left + r.width / 2},${r.top + r.height / 2}`;
      await new Promise((ok) => setTimeout(ok, 1100));
    }
    onClose?.();
  }

  useEffect(() => {
    lockScroll();
    rootRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    const a = audioRef.current;
    return () => { window.removeEventListener('keydown', onKey); unlockScroll(); a?.pause?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Start the clock when the film really plays; if it won't, show the still.
  useEffect(() => {
    if (phase !== 'waiting') return undefined;
    const v = videoRef.current;
    const toStill = () => setPhase((p) => (p === 'waiting' ? 'still' : p));
    const timer = setTimeout(toStill, START_TIMEOUT_MS);
    const onPlaying = () => {
      clearTimeout(timer);
      if (clock.current.started) return;
      clock.current.started = true;
      clock.current.t0 = performance.now();
      startSound();
      setPhase((p) => (p === 'waiting' ? 'playing' : p));
    };
    v?.addEventListener('playing', onPlaying);
    v?.addEventListener('error', toStill);
    // iOS only autoplays a video it can see is muted: set it as an attribute too (React sets only the property).
    if (v) { v.muted = true; v.defaultMuted = true; v.setAttribute('muted', ''); }
    const p = v?.play?.();
    if (p && typeof p.catch === 'function') p.catch(toStill);
    return () => { clearTimeout(timer); v?.removeEventListener('playing', onPlaying); v?.removeEventListener('error', toStill); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // The hand-off: when the video reaches the hero frame, the HTML card takes over. Read from the video's own clock,
  // so a film that paused to load is never overtaken by the card.
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const v = videoRef.current;
    let raf = 0;
    const toHero = () => {
      if (clock.current.hero) return;
      clock.current.hero = performance.now();
      const a = audioRef.current;
      if (a && !a.paused && Math.abs(a.currentTime - film.heroSound) > 0.12) { try { a.currentTime = film.heroSound; } catch { /* ignore */ } }
      setPhase('hero');
    };
    const look = () => { if (!v || v.ended || v.currentTime >= film.hero) toHero(); else raf = requestAnimationFrame(look); };
    raf = requestAnimationFrame(look);
    const guard = setTimeout(toHero, HERO_FALLBACK_MS + film.hero * 1000 - 5840);
    return () => { cancelAnimationFrame(raf); clearTimeout(guard); };
  }, [phase]);

  // The laser needs the name's width, to know where to stop.
  function measure() {
    const el = cardRef.current; const nameEl = el?.querySelector('.mc-name');
    if (nameEl) el.style.setProperty('--mw-name-w', `${nameEl.offsetWidth}px`);
  }
  useEffect(() => { measure(); const m = setTimeout(measure, 1500); return () => clearTimeout(m); }, []);

  // The points count up, then the card flies to the wallet.
  useEffect(() => {
    if (phase !== 'hero' && phase !== 'still') return undefined;
    measure();
    const at = film.times[phase];
    let raf = 0;
    const count = setTimeout(() => {
      if (still) { setPoints(total); return; }
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / film.countMs);
        setPoints(Math.round(total * (1 - (1 - k) ** 3)));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, at.count);
    const fly = setTimeout(flyToWallet, at.fly);
    return () => { clearTimeout(count); clearTimeout(fly); cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Ruby: the beam, its sparks, and the light around the points.
  useEffect(() => {
    if (phase !== 'hero' || !film.cut || still || !sparksRef.current) return undefined;
    const c = film.times.hero.count / 1000;
    return runSparks(sparksRef.current, rootRef.current, () => (performance.now() - clock.current.hero) / 1000, { cut: film.cut, pen: film.pen, count: [c, c + film.countMs / 1000] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  return (
    <div ref={rootRef} tabIndex={-1} onClick={tapForSound}
      className={`mw mw--${t.id}${film.fine ? ' mw--fine' : ''} is-${phase}${flying ? ' is-flying' : ''}${leaving ? ' is-leaving' : ''}`}
      role="dialog" aria-modal="true" aria-labelledby="mw-title" aria-describedby="mw-line">
      {!still && <audio ref={audioRef} src={film.sound} preload="auto" aria-hidden="true" />}

      <div className="mwv">
        <div className="mwv__bg">
          {phase !== 'still' && (
            <video ref={videoRef} className="mwv__video" muted playsInline autoPlay preload="auto" disablePictureInPicture
              poster={`${film.src}-start.jpg`} aria-hidden="true" tabIndex={-1}>
              <source src={`${film.src}.webm`} type="video/webm" />
              <source src={`${film.src}.mp4`} type="video/mp4" />
            </video>
          )}
          {/* The same room without the card: behind their card from the hand-off on, so there is only ever one card. */}
          <img className="mwv__plate" src={`${film.src}-plate.jpg`} alt="" aria-hidden="true" decoding="async" />
        </div>

        {film.crest && !still && <span className="mwv__rays" aria-hidden="true" />}
        {/* Exactly over the film's card at the hero frame (scripts/member-welcome/card_rect.json). */}
        <div ref={cardRef} className="mwv__card">
          <div className="mwv__rig">
            <MemberCard tier={t.id} name={data.card_name} seats={data.seats} points={points} expiresAt={data.expires_at} art={film.art} />
            {film.metal && <span className="mwv__metal" aria-hidden="true" />}
            <span className="mwv__glare" aria-hidden="true" />
            <span className="mwv__sheen" aria-hidden="true" />
            <span className="mwv__laser" aria-hidden="true"><i /></span>
            <span className="mwv__flash" aria-hidden="true" />
            {film.gems && <span className="mwv__twinkle" aria-hidden="true" />}
          </div>
        </div>
        {!film.cut && <span className="mwv__whip" aria-hidden="true" />}
        <span className="mwv__scrim" aria-hidden="true" />
        {film.crest && !still && <Crest />}

        {film.gems && !still && (
          <div className="mwv__gems" aria-hidden="true">
            {Array.from({ length: film.gems }, (_, i) => <i key={i} style={{ '--g': i % 3, '--x': `${i % 2 ? 80 + ((i * 7) % 15) : (i * 5) % 15}%`, '--s': `${5 + ((i * 5) % 7)}cqw`, '--d': `${(((i * 5) % 14) * 0.3).toFixed(2)}s`, '--r': `${(i % 2 ? 1 : -1) * (200 + i * 23)}deg`, '--b': `${i % 4 === 0 ? 1.6 : 0}px` }} />)}
          </div>
        )}

        {film.petals && !still && (
          <div className="mwv__petals" aria-hidden="true">
            {Array.from({ length: film.petals }, (_, i) => <i key={i} style={{ '--g': i % 3, '--x': `${(i * 37) % 96}%`, '--s': `${7 + ((i * 5) % 6)}cqw`, '--d': `${(((i * 5) % 12) * 0.32).toFixed(2)}s`, '--r': `${(i % 2 ? 1 : -1) * (160 + i * 19)}deg`, '--w': `${(i % 2 ? 1 : -1) * (6 + (i % 4) * 3)}cqw` }} />)}
          </div>
        )}

        <div className="mw__words">
          <p className="mw__kicker">{data.reason === 'upgraded' ? `Now ${t.name}` : `${t.name} member`}</p>
          <h2 id="mw-title" className="mw__title">{film.title[0]} <em>{film.title[1]}</em></h2>
          <p id="mw-line" className="mw__line">{first}, you are one of only <b>{fmt(data.seats)}</b> {t.name} members.</p>
          {total > 0 && <p className="mw__points" aria-label={`${fmt(total)} SORA Points`}><span>{fmt(points)}</span> SORA Points</p>}
          <p className="mw__next">Opening your wallet…</p>
        </div>
      </div>

      {film.cut && !still && <canvas ref={sparksRef} className="mwv__sparks" aria-hidden="true" />}

      {muted && !flying && (
        <button type="button" className="mw__sound" onClick={(e) => { e.stopPropagation(); tapForSound(); }}>
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          Tap for sound
        </button>
      )}
    </div>
  );
}
