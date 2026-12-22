import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ChirpyFilm from '../ChirpyFilm.jsx';
import Icon from '../Icon.jsx';
import { useStore } from '../../lib/store.jsx';
import { react, toastReact, film } from '../../lib/chirpyFilm.js';
import { mascotSrc } from '../../lib/mascot.js';
import { money } from '../../lib/format.js';
import { shopItemPath } from '../../lib/shopScope.jsx';
import { categoryName } from '../../lib/shopApi.js';
import { cardPhoto } from './ShopFront.jsx';

// ============================================================
// Chirpy, working in a SORA store (owner, 2026-12-22: "store pe chirpi ka bhi acha khasa role"). He stands by quietly and
// feels what the shopper does; tapped, he asks what they're after and brings three things from this store at the
// store's prices. He never opens on his own and makes no sound.
// ============================================================
const take = (list, n) => { const a = [...list]; const out = []; while (a.length && out.length < n) out.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]); return out; };

/** `call` goes up by one when he's tapped at the shopfront; while he is in view there, he isn't also in the corner. */
export default function ShopChirpy({ d, design, browse, call = 0, page = '' }) {
  const { toasts } = useStore(); const { store } = d;
  const [open, setOpen] = useState(false); const [ask, setAsk] = useState(null); const [found, setFound] = useState(null); const [say, setSay] = useState('');
  const [act, setAct] = useState({ feel: 'hover', turn: 0 }); const last = useRef(null); const back = useRef(0); const hush = useRef(0); const seen = useRef(new Set((toasts || []).map((t) => t.id))); const run = useRef(0);
  const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => () => { window.clearTimeout(back.current); window.clearTimeout(hush.current); }, []);
  const feel = (id) => { last.current = id; if (still) return; const f = film(id); setAct((a) => ({ feel: id, turn: a.turn + 1 })); window.clearTimeout(back.current); back.current = window.setTimeout(() => setAct((a) => ({ feel: 'hover', turn: a.turn + 1 })), 700 + (f.loop ? 3 * f.secs : f.secs) * 1000); };
  useEffect(() => { for (const t of toasts || []) { if (seen.current.has(t.id)) continue; seen.current.add(t.id); const w = toastReact(t); if (!w) continue; const r = react(w, last.current); feel(r.feel); if (r.line) { setSay(r.line); window.clearTimeout(hush.current); hush.current = window.setTimeout(() => setSay(''), 3600); } } }, [toasts]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!open) return undefined; const k = (e) => { if (e.key === 'Escape') setOpen(false); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open]);
  useEffect(() => { if (call) { setSay(''); setOpen(true); feel('happy'); } }, [call]); // eslint-disable-line react-hooks/exhaustive-deps
  const [away, setAway] = useState(false);
  useEffect(() => { const el = document.querySelector('.shop .shhero__bird'); if (!el || typeof IntersectionObserver === 'undefined') { setAway(false); return undefined; } const o = new IntersectionObserver(([x]) => setAway(x.isIntersecting), { rootMargin: '-56px 0px 0px' }); o.observe(el); return () => o.disconnect(); }, [page, design.chirpy.on]);
  if (!design.chirpy.on) return null;
  const picks = (d.picks || []).filter((g) => g.in_stock); const cats = (d.categories || []).slice(0, 5);
  const wants = [
    ...(picks.length > 2 ? [{ id: 'fav', label: `${store.owner}’s favourites`, get: async () => take(picks.filter((g) => g.featured).length > 2 ? picks.filter((g) => g.featured) : picks, 3), line: 'Yeh toh malik ki pasand hai!' }] : []),
    ...[500, 1000, 2500].map((n) => ({ id: `u${n}`, label: `Under ${money(n)}`, f: { max: n }, line: 'Budget mein bhi nawabi.' })),
    ...cats.map((c) => ({ id: c.name, label: categoryName(c.name), f: { category: c.name }, line: 'Teen best cheezein, bina line lagaye.' })),
    { id: 'any', label: 'Surprise me', f: {}, any: true, line: 'Aankhein band… kholo!' },
  ];
  const pick = async (w) => {
    const n = ++run.current; setAsk(w); setFound(null); feel('peek');
    let list; if (w.get) list = await w.get(); else { const pages = w.any ? Math.min(200, Math.floor(((d.total || 1) - 1) / 24)) : 0; const r = await browse({ ...w.f, page: w.any ? Math.floor(Math.random() * (pages + 1)) : 0 }); list = r?.ok ? take(r.items.filter((g) => g.in_stock).slice(0, 12), 3) : []; }
    if (n !== run.current) return; setFound(list); feel(list.length ? 'excited' : 'shy');
  };
  const tap = () => { setSay(''); setOpen((v) => !v); if (!open) feel('happy'); };
  return (
    <div className={`shbird is-${design.chirpy.side}${open ? ' is-open' : ''}${away && !open ? ' is-away' : ''}`}>
      {open && (
        <div className="shbird__box" role="dialog" aria-label="Ask Chirpy">
          <header><p><b>Chirpy</b> {ask ? (found && !found.length ? 'Nothing in stock for that right now. Try another?' : ask.line) : design.chirpy.line || 'What are you looking for today?'}</p><button type="button" onClick={() => setOpen(false)} aria-label="Close"><Icon name="x" size={18} /></button></header>
          {ask && !found && <div className="shbird__got" aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} />)}</div>}
          {found?.length > 0 && <div className="shbird__got">{found.map((g) => <Link key={g.ref} to={shopItemPath(store.slug, g.kind, g.slug)} onClick={() => setOpen(false)}><img src={cardPhoto(g.image, 300)} alt="" /><span>{g.name}</span><b>{money(g.price)}</b></Link>)}</div>}
          <div className="shbird__ask">{wants.map((w) => <button key={w.id} type="button" className={ask?.id === w.id ? 'is-on' : ''} onClick={() => pick(w)}>{w.label}</button>)}</div>
        </div>
      )}
      {!open && say && <p className="shbird__say" role="status">{say}</p>}
      <button type="button" className="shbird__me" onClick={tap} aria-expanded={open} aria-label="Ask Chirpy to help you choose">{still ? <img src={mascotSrc('wave')} alt="" width="84" height="84" /> : <ChirpyFilm feel={act.feel} turn={act.turn} />}<span>Ask me</span></button>
    </div>
  );
}
