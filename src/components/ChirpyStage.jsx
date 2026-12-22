import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { stageStill, lookStill } from '../lib/chirpyNest.js';

// ============================================================
// The big Chirpy on /chirpy. The 3D code and his model load only here, after the page is up; until then, and on a
// phone that can't draw 3D or asks for less motion, his picture stands in and everything else on the page still works.
// ============================================================
const canDraw = () => { try { const c = document.createElement('canvas'); const g = c.getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return Boolean(g); } catch { return false; } };

const ChirpyStage = forwardRef(function ChirpyStage({ stage, look, night, onTouch, onNight }, ref) {
  const canvas = useRef(null);
  const home = useRef(null);
  const now = useRef({}); now.current = { stage, look, night, onTouch };
  const [mode, setMode] = useState(() => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !canDraw() ? 'picture' : 'waking'));

  useEffect(() => {
    if (mode === 'picture') return undefined;
    let gone = false; let h = null;
    const fail = () => { if (!gone) setMode('picture'); };
    import('../chirpy3d/scene.js').then(async ({ Home }) => {
      if (gone) return;
      h = new Home(canvas.current, { onFail: fail, onTouch: (k) => now.current.onTouch?.(k) }); home.current = h;
      const begun = { ...now.current };
      if (!await h.start(begun) || gone) return;
      // anything that changed while he was loading
      if (now.current.stage !== begun.stage) h.setStage(now.current.stage);
      if (now.current.look !== begun.look) h.wear(now.current.look).catch(() => {});
      h.setNight(now.current.night); setMode('live');
    }).catch(fail);
    return () => { gone = true; home.current = null; h?.stop(); };
  }, [mode === 'picture']); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (mode === 'live') home.current?.setStage(stage); }, [stage, mode]);
  useEffect(() => { if (mode === 'live') home.current?.wear(look)?.catch(() => {}); }, [look]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (mode === 'live') home.current?.setNight(night); }, [night, mode]);

  useImperativeHandle(ref, () => ({
    live: mode === 'live',
    act(id) { if (night && id !== 'sleep') { home.current?.setNight(false); onNight(false); } home.current?.act(id); },
    picture: () => (mode === 'live' ? home.current?.picture() : null),
  }), [mode, night, onNight]);

  const still = stage === 'grown' && look ? lookStill(look) : stageStill(stage);
  return (
    <div className={`nest-stage${night ? ' is-night' : ''}`}>
      {mode !== 'picture' && <canvas ref={canvas} role="img" aria-label="Chirpy in his nest. Stroke him, tap him, or drag beside him to turn him around." />}
      {mode !== 'live' && <img className={mode === 'waking' ? 'is-waking' : ''} src={still} alt="Chirpy" width="480" height="480" />}
    </div>
  );
});
export default ChirpyStage;
