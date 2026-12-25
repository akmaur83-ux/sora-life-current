import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../Icon.jsx';
import { cardPhoto } from './ShopFront.jsx';
import { productStory } from './shopPicture.js';
import { useStore } from '../../lib/store.jsx';
import { loadShopFont, normalizeDesign } from '../../lib/shopDesign.js';
import { shopItemPath } from '../../lib/shopScope.jsx';
import { SOURCES, captionsFor, indiaDay, storeScore, taggedLink, todaysPick } from '../../lib/shopGrowth.js';
import { asData, noteShared } from '../../lib/shopApi.js';

// What moves a store forward (0082, owner 2026-12-24): how ready it is and the one thing to do next, one product to share
// today with its picture and words, and where visitors come from. Every figure is the database's.
const SITE = 'https://www.soralifestyle.in';

export function ScoreCard({ d, shared }) {
  const [open, setOpen] = useState(false); const r = useMemo(() => storeScore(d, shared), [d, shared]);
  if (r.score === 100) return <section className="dkcard grdone"><i aria-hidden="true"><Icon name="check" size={20} /></i><p><b>Your store is fully set up.</b> From here it’s about sharing it, a little every day.</p></section>;
  const n = r.next; const done = r.steps.length - r.left;
  return (
    <section className="dkcard grscore">
      <div className="grscore__top"><svg viewBox="0 0 100 100" role="img" aria-label={`Store score: ${r.score} out of 100`}><circle cx="50" cy="50" r="43" /><circle cx="50" cy="50" r="43" pathLength="100" strokeDasharray={`${r.score} 100`} transform="rotate(-90 50 50)" /><text x="50" y="51" textAnchor="middle" dominantBaseline="middle">{r.score}</text></svg>
        <div><h2>Your store is {r.score}% ready</h2><p>{done} of {r.steps.length} done. Finish one thing at a time.</p></div></div>
      {n && <div className="grnext"><span>Next{n.left ? `, ${n.left}` : ''}</span><h3>{n.title}</h3><p>{n.why}{n.hint ? ` ${n.hint}` : ''}</p><Link to={n.to} className="stb stb--gold">{n.act} <Icon name="arrowRight" size={17} /></Link></div>}
      <button type="button" className="gd__edit grscore__all" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide the list' : 'See every step'}</button>
      {open && <ul className="dksteps">{r.steps.map((q) => <li key={q.id} className={q.got >= 1 ? 'is-done' : ''}><Link to={q.to}><i>{q.got >= 1 && <Icon name="check" size={15} />}</i><span><b>{q.title}</b>{q.got < 1 && q.left ? q.left : null}</span><Icon name="chevronRight" size={17} /></Link></li>)}</ul>}
    </section>
  );
}

export function TodayCard({ d, traffic, onShared }) {
  const { toast } = useStore(); const s = d.store; const design = useMemo(() => normalizeDesign(s.design, s), [s]); const [skip, setSkip] = useState(0); const [day] = useState(() => indiaDay());
  const g = useMemo(() => todaysPick(d.goods, day, skip), [d.goods, day, skip]); const [pic, setPic] = useState(null); const [say, setSay] = useState('plain'); const live = s.status === 'live' && !s.held;
  useEffect(() => { loadShopFont(design.font); }, [design.font]);
  useEffect(() => {
    if (!g || !live) return undefined; let on = true; setPic(null);
    // Shown as data, not a blob address: the site's own safety rule allows only pictures from the web or from data, so the blob one
    // stayed blank on the live site (2026-12-25).
    productStory(g, design, s).then(async (b) => { if (!on) return; if (!b) { setPic(false); return; } const url = await asData(b); if (on) setPic({ url, file: new File([b], `${s.slug}-${g.slug}`.slice(0, 80) + '.jpg', { type: 'image/jpeg' }) }); }).catch(() => { if (on) setPic(false); });
    return () => { on = false; };
  }, [g?.ref, g?.price, g?.note, design, live]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!live || !g) return null;
  const link = `${SITE}${shopItemPath(s.slug, g.kind, g.slug)}`; const text = (from) => captionsFor(g, s, taggedLink(link, from)).find((c) => c.id === say).text; const done = (via) => { noteShared(via); onShared?.(); };
  const copy = async (t, what) => { try { await navigator.clipboard.writeText(t); toast(what); return true; } catch { toast('Couldn’t copy. Press and hold the words instead.'); return false; } };
  const canSend = pic && !!navigator.canShare?.({ files: [pic.file] }) && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  const picture = async () => {
    if (canSend) { try { await navigator.share({ files: [pic.file], text: text('ig') }); done('picture'); } catch (e) { if (e?.name !== 'AbortError') toast('That didn’t open. Try again.'); } return; }
    const a = document.createElement('a'); a.href = pic.url; a.download = pic.file.name; a.click(); done('picture');
  };
  return (
    <section className="dkcard grday">
      <div className="grday__pic">{pic ? <img src={pic.url} alt={`Story picture of ${g.name}`} width="1080" height="1920" /> : <div className="grday__wait">{g.image && <img src={cardPhoto(g.image, 480)} alt="" />}{pic !== false && <span role="status">Making your picture…</span>}</div>}</div>
      <div className="grday__in">
        <header><h2>Share this today</h2>{traffic && <p>{traffic.shared_today ? <><Icon name="check" size={15} /> Shared today. </> : null}{traffic.share_days > 0 ? `You’ve shared on ${traffic.share_days} of the last 7 days.` : 'One share a day beats ten in one day.'}</p>}</header>
        <p className="grday__name"><b>{g.name}</b></p>
        <div className="grday__say" role="group" aria-label="Words">{captionsFor(g, s, link).map((c) => <button key={c.id} type="button" aria-pressed={say === c.id} className={say === c.id ? 'is-on' : ''} onClick={() => setSay(c.id)}>{c.name}</button>)}</div>
        <p className="grday__text">{text('link')}</p>
        <div className="grday__go"><a className="stb stb--gold" href={`https://wa.me/?text=${encodeURIComponent(text('wa'))}`} target="_blank" rel="noopener noreferrer" onClick={() => done('whatsapp')}>WhatsApp</a><button type="button" className="stb" disabled={!pic} onClick={picture}>{canSend ? 'Share picture' : 'Save picture'}</button></div>
        <div className="grday__more"><button type="button" onClick={async () => { if (await copy(text('link'), 'Words copied')) done('link'); }}>Copy the words</button><button type="button" onClick={async () => { if (await copy(taggedLink(link, 'ig'), 'Link copied. Add it with Instagram’s Link sticker.')) done('instagram'); }}>Copy link for Instagram</button>{d.goods.length > 1 && <button type="button" onClick={() => setSkip(skip + 1)}>Show another</button>}</div>
        {pic === false && <p className="dkfine">This product’s photo can’t be put in a picture, but the words and the link work. Or try another one.</p>}
      </div>
    </section>
  );
}

const n = (v) => Number(v || 0).toLocaleString('en-IN');
export function Traffic({ t }) {
  if (!t) return null; const all = t.sources.reduce((a, x) => a + Number(x.n), 0); const top = Math.max(1, ...t.sources.map((x) => Number(x.n)));
  if (!all && !Number(t.views)) return <section className="dkcard grtraf"><h2>Where your visitors come from</h2><p>Nothing to show yet. Share your store, and you’ll see here whether WhatsApp, Instagram or your QR code brought people in.</p></section>;
  const steps = [['Visits', all], ['Products opened', t.views], ['Put in a cart', t.carts], ['Orders', t.orders]];
  return (
    <section className="dkcard grtraf"><h2>What’s working, last 30 days</h2><p>Your own visits aren’t counted. This count began on 24 December 2026.</p>
      <ol className="grsteps">{steps.map(([l, v]) => <li key={l}><b>{n(v)}</b><span>{l}</span></li>)}</ol>
      {all > 0 && <><h3>Where they came from</h3><ul className="grsrc">{t.sources.map((x) => <li key={x.key}><span>{SOURCES[x.key] || SOURCES.other}</span><i aria-hidden="true"><em style={{ width: `${(100 * x.n) / top}%` }} /></i><b>{n(x.n)}</b></li>)}</ul></>}
      {t.products.length > 0 && <><h3>What they looked at</h3><ul className="grgoods">{t.products.map((x) => <li key={x.ref}><img src={cardPhoto(x.image, 160)} alt="" width="48" height="48" loading="lazy" /><span>{x.name}</span><p><b>{n(x.views)}</b> opened{Number(x.carts) > 0 && <>, <b>{n(x.carts)}</b> in a cart</>}</p></li>)}</ul></>}
    </section>
  );
}
