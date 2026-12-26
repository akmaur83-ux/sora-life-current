import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { lookStill, placeSrc, stageStill } from '../lib/chirpyNest.js';

// ============================================================
// The big Chirpy on /chirpy, in his home. The place behind him is a picture painted through the same camera; he and
// the pieces of his home are 3D on top. The 3D code, his sounds and his model load only here, after the page is up;
// until then, and on a phone that can't draw 3D or asks for less motion, his picture stands in and everything else
// on the page still works.
// ============================================================
const canDraw = () => { try { const c = document.createElement('canvas'); const g = c.getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return Boolean(g); } catch { return false; } };
const homeKey = (h) => JSON.stringify(h || {});

const ChirpyStage = forwardRef(function ChirpyStage({ stage, look, home, night, onTouch, onNight, children }, ref) {
  const canvas = useRef(null);
  const place = useRef(null);
  const bird = useRef(null);
  const snd = useRef(null);
  const box = useRef(null);
  const talking = useRef(false);
  const now = useRef({}); now.current = { stage, look, home, night, onTouch };
  const [mode, setMode] = useState(() => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !canDraw() ? 'picture' : 'waking'));

  useEffect(() => {
    if (mode === 'picture') return undefined;
    let gone = false; let h = null;
    const fail = () => { if (!gone) setMode('picture'); };
    import('../chirpy3d/scene.js').then(async ({ Home, sound }) => {
      if (gone) return;
      snd.current = sound;
      h = new Home(canvas.current, { onFail: fail, onTouch: (k) => now.current.onTouch?.(k) }); bird.current = h;
      const begun = { ...now.current };
      if (!await h.start(begun) || gone) return;
      // anything that changed while he was loading
      if (now.current.stage !== begun.stage) h.setStage(now.current.stage);
      if (now.current.look !== begun.look) h.wear(now.current.look).catch(() => {});
      if (homeKey(now.current.home) !== homeKey(begun.home)) { h.setPlace(now.current.home?.place); h.furnish(now.current.home || {}, true).catch(() => {}); }
      h.setNight(now.current.night, false); if (talking.current) h.setTalking(true); setMode('live');
    }).catch(fail);
    return () => { gone = true; bird.current = null; h?.stop(); };
  }, [mode === 'picture']); // eslint-disable-line react-hooks/exhaustive-deps

  const live = mode === 'live'; const key = homeKey(home);
  useEffect(() => { if (live) bird.current?.setStage(stage); }, [stage, live]);
  useEffect(() => { if (live) bird.current?.wear(look)?.catch(() => {}); }, [look]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (live) { bird.current?.setPlace(home?.place); bird.current?.furnish(home || {})?.catch(() => {}); } }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (live) bird.current?.setNight(night); }, [night, live]);

  useImperativeHandle(ref, () => ({
    live,
    act(id) { if (night && id !== 'sleep') onNight(false); bird.current?.act(id); },
    feel(id, quiet = false) { if (night) onNight(false); if (!quiet) snd.current?.wake(); bird.current?.feel(id, { quiet }); },
    /** A small sound for something on the page: coins, seeds, right, wrong, no, tick. */
    ring(id) { const s = snd.current; if (s?.wake()) s.play(id, { over: true }); },
    wake: () => snd.current?.wake(),
    /** Talking Chirpy: his beak and pose follow the voice (talk 0-1) or he listens. Without 3D, his picture bobs instead. */
    voice(talk, listen) { if (live) bird.current?.voice(talk, listen); else box.current?.style.setProperty('--talk', talk.toFixed(3)); },
    setTalking(on) { talking.current = on; bird.current?.setTalking(on); if (box.current) { if (on) box.current.dataset.talking = '1'; else delete box.current.dataset.talking; } if (!on) box.current?.style.removeProperty('--talk'); },
    setSound: (on) => snd.current?.setSound(on),
    /** Him in his home, as it looks this moment. */
    picture() {
      if (!live) return null; const c = bird.current.picture(); const im = place.current; const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const x = o.getContext('2d');
      if (im?.naturalWidth) { const near = Number(c.parentElement.style.getPropertyValue('--near')) || 1; const s = Math.max(o.width / im.naturalWidth, o.height / im.naturalHeight) * near; const w = im.naturalWidth * s; const h = im.naturalHeight * s; const top = (o.height - h / near) / 2; if (night) x.filter = 'brightness(.5)'; x.drawImage(im, (o.width - w) / 2, top - (0.88 * o.height - top) * (near - 1), w, h); x.filter = 'none'; }
      x.drawImage(c, 0, 0); return o;
    },
  }), [live, night, onNight]);

  const still = stage === 'grown' && look ? lookStill(look) : stageStill(stage); const p = home?.place;
  return (
    <div ref={box} className={`nest-stage nest-stage--${p || 'garden'}${night ? ' is-night' : ''}`}>
      <picture key={p || 'garden'}>
        <source media="(max-width: 859px)" srcSet={placeSrc(p, true)} />
        <img ref={place} className="nest-stage__place" src={placeSrc(p)} alt="" width="1680" height="877" decoding="async" />
      </picture>
      {mode !== 'picture' && <canvas ref={canvas} role="img" aria-label="Chirpy at home. Stroke him, tap him, or drag beside him to turn him around." />}
      {!live && <img className={`nest-stage__still${mode === 'waking' ? ' is-waking' : ''}`} src={still} alt="Chirpy" width="480" height="480" />}
      {children}
    </div>
  );
});
export default ChirpyStage;
