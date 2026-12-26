import { useEffect, useRef } from 'react';
import { film } from '../lib/chirpyFilm.js';
import { onMouth } from '../lib/chirpyTalk.js';

/** Chirpy in the corner, talking: not a film that plays but twelve pictures of his beak, and his own voice picks which. */
export default function ChirpyTalkFilm({ look, className = '' }) {
  const img = useRef(null); const f = film('talk', look);
  useEffect(() => onMouth((v) => { if (img.current) img.current.style.transform = `translateY(${-((Math.round((v || 0) * (f.frames - 1)) * 100) / f.frames).toFixed(4)}%)`; }), [f.frames, f.src]);
  return <span className={`chf ${look === 'peacock' ? 'chf--wide ' : ''}${className}`}><img ref={img} src={f.src} alt="" width="320" height={320 * f.frames} /></span>;
}
