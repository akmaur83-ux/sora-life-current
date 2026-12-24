import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import qrcode from 'qrcode-generator';
import Icon from '../Icon.jsx';
import ShopFront, { cardPhoto } from './ShopFront.jsx';
import { useStore } from '../../lib/store.jsx';
import { money } from '../../lib/format.js';
import { loadShopFont, normalizeDesign, palette, shopFont, shopVars } from '../../lib/shopDesign.js';
import { shopItemPath } from '../../lib/shopScope.jsx';
import { TodayCard } from './ShopGrowth.jsx';
import { taggedLink } from '../../lib/shopGrowth.js';
import { noteShared, shopTraffic } from '../../lib/shopApi.js';

// Promoting a store: its link, a QR to print, ready words, and a story-size picture drawn from the store's own design.
const SITE = 'https://www.soralifestyle.in';
function Qr({ url }) {
  const [n, d] = useMemo(() => { const q = qrcode(0, 'M'); q.addData(url); q.make(); const c = q.getModuleCount(); let p = ''; for (let y = 0; y < c; y += 1) for (let x = 0; x < c; x += 1) if (q.isDark(y, x)) p += `M${x + 3} ${y + 3}h1v1h-1z`; return [c + 6, p]; }, [url]);
  return <svg className="shq" viewBox={`0 0 ${n} ${n}`} role="img" aria-label="QR code for your store" shapeRendering="crispEdges"><rect width={n} height={n} fill="#fff" /><path d={d} fill="#14281F" /></svg>;
}
const photo = (src) => new Promise((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { try { const c = document.createElement('canvas'); const k = Math.min(1, 480 / Math.max(i.naturalWidth, i.naturalHeight)); c.width = i.naturalWidth * k; c.height = i.naturalHeight * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', 0.9)); } catch { ok(null); } }; i.onerror = () => ok(null); i.src = src; });
// The front's own layers are see-through, so they stay PNG.
const layer = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); ok(c.toDataURL('image/png')); }; i.onerror = () => ok(null); i.src = src; });
function lines(ctx, text, width, most) { const out = ['']; for (const w of text.split(' ')) { const t = out[out.length - 1] ? `${out[out.length - 1]} ${w}` : w; if (ctx.measureText(t).width > width && out[out.length - 1]) { if (out.length === most) break; out.push(w); } else out[out.length - 1] = t; } return out; }

async function story(svg, design, store, owner, more) {
  // A partner's photo that can't be copied into a picture gives its window to the next product that can.
  const s = svg.cloneNode(true); for (const im of s.querySelectorAll('image.shf-l')) { const u = await layer(im.getAttribute('href')); if (u) im.setAttribute('href', u); }
  const holes = [...s.querySelectorAll('image:not(.shf-l)')]; const list = [...new Set([...holes.map((im) => im.getAttribute('href')), ...more])]; const got = [];
  for (let i = 0; i < Math.min(list.length, 24) && got.length < holes.length; i += 4) got.push(...(await Promise.all(list.slice(i, i + 4).map(photo))).filter(Boolean));
  holes.forEach((im, i) => { if (got.length) im.setAttribute('href', got[i % got.length]); else im.remove(); });
  s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.setAttribute('width', '1920'); s.setAttribute('height', '1200');
  const pic = new Image(); await new Promise((ok, no) => { pic.onload = ok; pic.onerror = no; pic.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(s))}`; });
  const p = palette(design); const f = shopFont(design.font); await document.fonts?.load(`64px ${f.head}`).catch(() => {});
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const x = c.getContext('2d'); x.fillStyle = p.bg; x.fillRect(0, 0, 1080, 1920);
  x.drawImage(pic, 60, 270, 960, 600); x.strokeStyle = p.trim; x.lineWidth = 2; x.strokeRect(48, 48, 984, 1824);
  x.textAlign = 'center'; x.fillStyle = p.muted; x.font = `500 30px ${f.body}`; x.fillText('A SORA STORE', 540, 190); x.fillStyle = p.ink;
  let size = 104 * (f.big || 1); let t; do { x.font = `500 ${size}px ${f.head}`; t = lines(x, store.title, 880, 3); size -= 6; } while (size > 54 && (t.length > 2 || t.some((l) => x.measureText(l).width > 900)));
  let y = 1060; for (const l of t) { x.fillText(l, 540, y); y += size * 1.15; }
  x.fillStyle = p.muted; x.font = `400 38px ${f.body}`; for (const l of lines(x, store.tagline || `Picked by ${owner}`, 820, 2)) { x.fillText(l, 540, y + 24); y += 54; }
  x.fillStyle = p.accent; const url = `soralifestyle.in/s/${store.slug}`; x.font = `600 38px ${f.body}`; const w = Math.max(520, x.measureText(url).width + 110); x.beginPath(); x.roundRect(540 - w / 2, 1640, w, 104, 52); x.fill(); x.fillStyle = p.on; x.fillText(url, 540, 1705);
  return new Promise((ok) => { c.toBlob(ok, 'image/jpeg', 0.93); });
}

export default function ShopShare({ d }) {
  const { toast } = useStore(); const s = d.store; const design = useMemo(() => normalizeDesign(s.design, s), [s]); const url = `${SITE}/s/${s.slug}`; const live = s.status === 'live' && !s.held;
  const [busy, setBusy] = useState(false); const box = useRef(null); const [q, setQ] = useState('');
  useEffect(() => { loadShopFont(design.font); }, [design.font]);
  const [t, setT] = useState(null); useEffect(() => { let on = true; shopTraffic().then((r) => { if (on && r?.ok) setT(r); }); return () => { on = false; }; }, []);
  const copy = async (t, what = 'Link copied') => { try { await navigator.clipboard.writeText(t); toast(what); } catch { toast('Couldn’t copy. Press and hold the link instead.'); } };
  const send = async (title, u) => { try { if (navigator.share) { await navigator.share({ title, url: u }); noteShared('link'); return; } } catch (e) { if (e?.name === 'AbortError') return; } copy(u); noteShared('link'); };
  const make = async () => { setBusy(true); try { const b = await story(box.current.querySelector('svg'), design, s, d.owner, d.goods.map((g) => cardPhoto(g.image, 360)).filter(Boolean)); const file = new File([b], `${s.slug}-story.jpg`, { type: 'image/jpeg' }); if (navigator.canShare?.({ files: [file] }) && /Mobi|Android/i.test(navigator.userAgent)) { try { await navigator.share({ files: [file] }); } catch { /* closed */ } } else { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = file.name; a.click(); window.setTimeout(() => URL.revokeObjectURL(a.href), 5000); } } catch { toast('The picture couldn’t be made. Try again.'); } setBusy(false); };
  const words = [`My store is open: ${s.title}. Everything in it is something I’d pick myself. ${taggedLink(url, 'link')}`, `${s.tagline || `My favourites, all in one place`}. Free delivery by SORA LIFESTYLE. ${taggedLink(url, 'link')}`];
  const front = ['photo', 'name'].includes(design.front) ? 'arches' : design.front; const goods = d.goods.filter((g) => `${g.name} ${g.brand}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 12);
  return (
    <div className="dk"><header className="dkhead"><h1>Share your store</h1><p>Every link opens inside your store, and whatever they buy there is counted to you.</p></header>
      {!live && <p className="dknote">These links start working once your store is live.</p>}
      <TodayCard d={d} traffic={t} onShared={() => setT((o) => (o && !o.shared_today ? { ...o, shared_today: true, share_days: Math.min(7, o.share_days + 1) } : o))} />
      <section className="dkcard ssh"><div className="ssh__front" ref={box} style={shopVars(design)}><ShopFront design={{ ...design, front }} title={s.title} goods={d.goods} level={s.level} since={s.since} /></div>
        <div><p className="ssh__url">{url.replace('https://www.', '')}</p><div className="dkrow"><button type="button" className="stb" onClick={() => send(s.title, taggedLink(url, 'link'))}><Icon name="share" size={17} /> Share</button><button type="button" className="stb stb--line" onClick={() => { copy(taggedLink(url, 'link')); noteShared('link'); }}>Copy link</button><a className="stb stb--line" href={`https://wa.me/?text=${encodeURIComponent(words[0].replace('from=link', 'from=wa'))}`} target="_blank" rel="noopener noreferrer" onClick={() => noteShared('whatsapp')}>WhatsApp</a></div></div></section>
      <div className="ssh__two"><section className="dkcard"><h2>For your story</h2><p>A 1080 × 1920 picture of your store with its link, ready for Instagram or WhatsApp status.</p><button type="button" className="stb" disabled={busy} onClick={make}>{busy ? 'Making it…' : 'Make the picture'}</button></section>
        <section className="dkcard ssh__qr"><Qr url={taggedLink(url, 'qr')} /><div><h2>To print</h2><p>Put this on your counter, a parcel or a visiting card. Scanning it opens your store.</p></div></section></div>
      <section className="dkcard"><h2>Words to go with it</h2><ul className="ssh__words">{words.map((t) => <li key={t}><p>{t}</p><button type="button" className="stb stb--sm stb--line" onClick={() => copy(t, 'Copied')}>Copy</button></li>)}</ul><p className="dkfine">When you post about your store, say that you earn from it. #ad or “I earn from this” is enough.</p></section>
      {d.goods.length > 0 && <section className="dkcard"><h2>Share one product</h2>{d.goods.length > 8 && <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a product" aria-label="Find a product" />}<ul className="gdlist">{goods.map((g) => <li key={g.ref} className="gd"><div className="gd__row"><img src={cardPhoto(g.image, 200)} alt="" width="56" height="56" loading="lazy" /><div className="gd__name"><b>{g.name}</b><span>{money(g.price)}</span></div><button type="button" className="gd__edit" onClick={() => send(g.name, taggedLink(`${SITE}${shopItemPath(s.slug, g.kind, g.slug)}`, 'link'))}>Share</button></div></li>)}</ul></section>}
      {!live && <p><Link to="/stores/my" className="stb stb--line">Back to my store</Link></p>}
    </div>
  );
}
