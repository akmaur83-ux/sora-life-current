import { useEffect, useState } from 'react';
import { film } from '../lib/chirpyFilm.js';

/** One of Chirpy's films. The new one is fetched and unpacked before it replaces the old, so he never blinks out. */
export default function ChirpyFilm({ feel, look, turn = 0, className = '' }) {
  const want = film(feel, look); const [now, setNow] = useState(null);
  useEffect(() => {
    let on = true; const img = new Image(); img.src = want.src; const show = () => { if (on) setNow({ ...want, turn }); };
    (img.decode ? img.decode() : Promise.resolve()).then(show, () => { if (on && img.complete && img.naturalWidth) show(); }); return () => { on = false; };
  }, [want.src, turn]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span className={`chf ${look === 'peacock' ? 'chf--wide ' : ''}${className}`}>
      {now && <img key={`${now.src}-${now.turn}`} src={now.src} alt="" width="320" height={320 * now.frames} style={{ animation: `chf ${now.secs}s steps(${now.loop ? now.frames : now.frames - 1}) ${now.loop ? 'infinite' : '1 forwards'}`, '--to': `${-(now.loop ? 100 : (100 * (now.frames - 1)) / now.frames).toFixed(4)}%` }} />}
    </span>
  );
}
