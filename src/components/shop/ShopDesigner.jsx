import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icon from '../Icon.jsx';
import ShopView from './ShopView.jsx';
import ShopFront, { cardPhoto } from './ShopFront.jsx';
import { useStore } from '../../lib/store.jsx';
import { storePrice } from '../../lib/creatorStore.js';
import { BUTTONS, CARDS, CORNERS, frontsFor, PRESETS, SECTION_TYPES, SHOP_FONTS, SHOP_THEMES, TEXTURES, loadShopFont, normalizeDesign, palette, shopVars } from '../../lib/shopDesign.js';
import { profileHandle, profileName, profileUrl } from '../../lib/shopGrowth.js';
import { addStorePhoto, mediaUrl, pickGoods, removePhoto, saveShop, shopReason } from '../../lib/shopApi.js';

// The store's designer: every choice beside a live preview that is the store page itself (ShopView). Nothing reaches
// shoppers until Save; photos also wait for SORA's OK.
const PARTS = [['looks', 'Looks'], ['front', 'Shopfront'], ['texture', 'Texture'], ['colour', 'Colour'], ['type', 'Type'], ['cards', 'Layout'], ['sections', 'Sections'], ['words', 'Words'], ['photos', 'Photos'], ['chirpy', 'Chirpy']];
const nameOf = (type) => SECTION_TYPES.find((t) => t.id === type)?.name || type;
const Choices = ({ list, value, onPick, draw = null, cls = '' }) => <div className={`dz__opts ${cls}`}>{list.map((o) => <button key={o.id} type="button" aria-pressed={value === o.id} className={value === o.id ? 'is-on' : ''} onClick={() => onPick(o.id)}>{draw && draw(o)}<b>{o.name}</b>{o.hint && <span>{o.hint}</span>}</button>)}</div>;

function PhotoPick({ media, value, onPick, label }) {
  return <div className="dz__ph"><span>{label}</span><div><button type="button" className={value ? '' : 'is-on'} onClick={() => onPick(null)}>None</button>{media.filter((m) => m.status !== 'rejected').map((m) => <button key={m.id} type="button" className={value === m.id ? 'is-on' : ''} onClick={() => onPick(m.id)} aria-label={`Photo ${m.id}`}><img src={mediaUrl(m.path)} alt="" loading="lazy" />{m.status === 'pending' && <i>Checking</i>}</button>)}</div>{!media.length && <small>Add photos in the Photos tab first.</small>}</div>;
}

function LookEditor({ s, set, media, goods }) {
  const photo = media.find((m) => m.id === s.photo); const [at, setAt] = useState(null); const pic = useRef(null);
  const tap = (e) => { if (s.dots.length >= 6) return; const r = pic.current.getBoundingClientRect(); setAt({ x: Math.round((100 * (e.clientX - r.left)) / r.width), y: Math.round((100 * (e.clientY - r.top)) / r.height) }); };
  if (!photo) return <p className="dkfine">Pick a photo, then tap each product in it.</p>;
  return (
    <div className="dz__look"><div className="shlook__pic" ref={pic} onClick={tap} role="presentation"><img src={mediaUrl(photo.path)} alt="" />{s.dots.map((d, i) => <button key={i} type="button" className="shlook__dot is-on" style={{ left: `${d.x}%`, top: `${d.y}%` }} onClick={(e) => { e.stopPropagation(); set({ dots: s.dots.filter((_, k) => k !== i) }); }} aria-label="Remove this tag"><span>{i + 1}</span></button>)}{at && <span className="shlook__dot" style={{ left: `${at.x}%`, top: `${at.y}%` }}><span>?</span></span>}</div>
      <p className="dkfine">{at ? 'Which product is that?' : s.dots.length ? 'Tap the photo to tag another, or tap a number to remove it.' : 'Tap a product in the photo.'}</p>
      {at && <div className="dz__goods">{goods.map((g) => <button key={g.ref} type="button" onClick={() => { set({ dots: [...s.dots, { ...at, ref: g.ref }] }); setAt(null); }}><img src={cardPhoto(g.image, 160)} alt="" loading="lazy" /><span>{g.name}</span></button>)}</div>}</div>
  );
}

function Sections({ v, set, media, goods }) {
  const [open, setOpen] = useState(null); const list = v.sections; const shelves = [...new Set(goods.map((g) => g.shelf).filter(Boolean))];
  const change = (id, x) => set({ sections: list.map((s) => (s.id === id ? { ...s, ...x } : s)) });
  const move = (i, by) => { const n = [...list]; const j = i + by; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; set({ sections: n }); };
  const add = (type) => { const id = `s${Date.now().toString(36).slice(-6)}`; const n = [...list]; const at = n.findIndex((s) => s.type === 'all'); n.splice(at < 0 ? n.length : at, 0, { id, type, on: true, title: '', ...(type === 'look' ? { dots: [] } : {}), ...(type === 'shelf' || type === 'banner' ? { shelf: shelves[0] || '' } : {}) }); set({ sections: n }); setOpen(id); };
  return (
    <div className="dz__secs"><ul>{list.map((s, i) => (
      <li key={s.id} className={s.on ? '' : 'is-off'}><div><button type="button" onClick={() => move(i, -1)} disabled={!i} aria-label="Move up"><Icon name="chevronUp" size={16} /></button><button type="button" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Move down"><Icon name="chevronDown" size={16} /></button><b>{s.title || nameOf(s.type)}</b>
        {s.type !== 'all' && <button type="button" className="dz__eye" aria-pressed={s.on} onClick={() => change(s.id, { on: !s.on })}>{s.on ? 'Shown' : 'Hidden'}</button>}<button type="button" className="dz__eye" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>{open === s.id ? 'Done' : 'Edit'}</button></div>
        {open === s.id && <div className="dz__sec"><label>Heading<input className="input" maxLength={60} value={s.title} placeholder={nameOf(s.type)} onChange={(e) => change(s.id, { title: e.target.value })} /></label>
          {['story', 'quote', 'banner'].includes(s.type) && <label>{s.type === 'quote' ? 'Your line' : 'Text'}<textarea className="input" rows={s.type === 'story' ? 5 : 2} maxLength={s.type === 'story' ? 600 : 160} value={s.text || ''} onChange={(e) => change(s.id, { text: e.target.value })} /></label>}
          {['shelf', 'banner'].includes(s.type) && (shelves.length ? <label>Shelf<select className="input" value={s.shelf || ''} onChange={(e) => change(s.id, { shelf: e.target.value })}>{s.type === 'banner' && <option value="">Everything</option>}{shelves.map((x) => <option key={x}>{x}</option>)}</select></label> : <p className="dkfine">Give products a shelf name in Products, and it appears here.</p>)}
          {['story', 'look', 'banner'].includes(s.type) && <PhotoPick label="Photo" media={media} value={s.photo} onPick={(x) => change(s.id, { photo: x })} />}
          {s.type === 'look' && <LookEditor s={s} set={(x) => change(s.id, x)} media={media} goods={goods} />}
          {s.type !== 'all' && <button type="button" className="gd__gone" onClick={() => set({ sections: list.filter((x) => x.id !== s.id) })}>Remove this section</button>}</div>}</li>
    ))}</ul>
      {list.length < 14 && <><h3>Add a section</h3><Choices list={SECTION_TYPES.filter((t) => t.id !== 'all' && !(['picks', 'collections'].includes(t.id) && list.some((s) => s.type === t.id)))} value={null} onPick={add} /></>}</div>
  );
}

export default function ShopDesigner({ d, load, user }) {
  const { toast } = useStore(); const s = d.store; const [raw, setV] = useState(() => normalizeDesign(s.design, s)); const v = useMemo(() => ({ ...normalizeDesign(raw, s), notice: raw.notice, sections: raw.sections, links: raw.links, chirpy: raw.chirpy }), [raw]); // eslint-disable-line react-hooks/exhaustive-deps
  // `v` is what the fields show, as typed; `safe` is what the page draws and what is saved.
  const safe = useMemo(() => normalizeDesign(raw, s), [raw]); // eslint-disable-line react-hooks/exhaustive-deps
  const [w, setW] = useState({ title: s.title, tagline: s.tagline || '', slug: s.slug }); const [part, setPart] = useState('looks'); const [media, setMedia] = useState(d.media); const [busy, setBusy] = useState(''); const [wide, setWide] = useState(false); const [dirty, setDirty] = useState(false); const [filter, setFilter] = useState({}); const [demo, setDemo] = useState([]);
  // Arrived from a look on the Stores page: it's tried on here; nothing is saved until Save.
  const [params] = useSearchParams(); useEffect(() => { if (PARTS.some(([id]) => id === params.get('part'))) setPart(params.get('part')); const look = PRESETS.find((p) => p.id === params.get('look')); if (look) { setV((o) => ({ ...o, ...look.set, bg: null, accent: null })); setDirty(true); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setMedia(d.media); }, [d.media]);
  useEffect(() => { SHOP_FONTS.forEach((f) => loadShopFont(f.id)); }, []);
  useEffect(() => { if (!dirty) return undefined; const stop = (e) => { e.preventDefault(); e.returnValue = ''; }; window.addEventListener('beforeunload', stop); return () => window.removeEventListener('beforeunload', stop); }, [dirty]);
  // An empty store is previewed with SORA products, marked as an example.
  const empty = !d.goods.length; useEffect(() => { if (empty) pickGoods({}).then((r) => { if (r?.ok) setDemo(r.items.map((g) => ({ ...g, price: g.base, add: 0 }))); }); }, [empty]);
  const goods = empty ? demo : d.goods;
  const set = (x) => { setDirty(true); setV((o) => ({ ...o, ...x })); }; const word = (x) => { setDirty(true); setW((o) => ({ ...o, ...x })); };
  const paths = useMemo(() => Object.fromEntries(media.filter((m) => m.status !== 'rejected').map((m) => [m.id, m.path])), [media]);
  const store = { ...s, title: w.title || s.title, tagline: w.tagline, owner: d.owner };
  const pd = useMemo(() => { const cats = {}; goods.forEach((g) => { if (g.category) cats[g.category] = (cats[g.category] || 0) + 1; }); return { store, picks: goods, categories: Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })), shelves: [...new Set(goods.map((g) => g.shelf).filter(Boolean))], total: goods.length }; }, [goods, w.title, w.tagline]); // eslint-disable-line react-hooks/exhaustive-deps
  const browse = useCallback(async (f) => {
    if (s.sell_all) { const r = await pickGoods({ q: f.q, category: f.category, page: f.page || 0 }); if (!r?.ok) return r; return { ok: true, total: r.total, page: f.page || 0, items: r.items.map((g) => { const m = goods.find((x) => x.ref === g.ref); return m || { ...g, price: storePrice(g.base, g.mrp, Math.round((g.base * s.all_add_pct) / 100)) }; }) }; }
    let l = goods.filter((g) => (!f.category || g.category === f.category) && (!f.shelf || g.shelf === f.shelf) && (!f.max || g.price <= f.max) && (!f.q || `${g.name} ${g.brand}`.toLowerCase().includes(f.q.toLowerCase())));
    if (f.sort === 'low') l = [...l].sort((a, b) => a.price - b.price); if (f.sort === 'high') l = [...l].sort((a, b) => b.price - a.price); const p = f.page || 0; return { ok: true, total: l.length, page: p, items: l.slice(p * 24, p * 24 + 24) };
  }, [goods, s.sell_all, s.all_add_pct]);
  const save = async () => { setBusy('Saving…'); const r = await saveShop({ design: safe, title: w.title, tagline: w.tagline, slug: w.slug }); setBusy(''); if (!r?.ok) { toast(shopReason(r?.reason)); return; } setDirty(false); toast('Saved'); load(); };
  const up = async (files) => { for (const file of [...files].slice(0, 8)) { setBusy('Uploading…'); const r = await addStorePhoto(file, user.id); if (!r?.ok) toast(shopReason(r?.reason)); else setMedia((m) => [{ id: r.id, path: r.path, status: 'pending' }, ...m]); } setBusy(''); load(); };
  const drop = async (m) => { const r = await removePhoto(m.id); if (r?.ok) { setMedia((l) => l.filter((x) => x.id !== m.id)); load(); } else toast(shopReason(r?.reason)); };
  const p = palette(v); const mini = goods.filter((g) => g.image).slice(0, 4);
  return (
    <div className="dz">
      <div className={`dz__see${wide ? ' is-wide' : ''}`}><div className="dz__bar"><span>{empty ? 'Preview, with example products' : 'Live preview'}</span><div role="group" aria-label="Preview size"><button type="button" aria-pressed={!wide} className={wide ? '' : 'is-on'} onClick={() => setWide(false)}>Phone</button><button type="button" aria-pressed={wide} className={wide ? 'is-on' : ''} onClick={() => setWide(true)}>Computer</button></div></div>
        <div className="dz__screen" inert=""><ShopView d={pd} design={safe} browse={browse} filter={filter} setFilter={setFilter} preview media={paths} /></div></div>
      <div className="dz__side">
        <nav className="dz__tabs" role="tablist" aria-label="Design">{PARTS.map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={part === id} className={part === id ? 'is-on' : ''} onClick={() => setPart(id)}>{l}</button>)}</nav>
        <div className="dz__part">
          {part === 'looks' && <><h2>Start from a look</h2><p className="dkfine">Each sets the colours, type, shopfront and layout together. Change anything after.</p><div className="ops__looks">{PRESETS.map((x) => { const n = normalizeDesign(x.set); const on = Object.entries(x.set).every(([k, y]) => v[k] === y) && !v.bg && !v.accent; return <button key={x.id} type="button" aria-pressed={on} className={on ? 'is-on' : ''} style={shopVars(n)} onClick={() => set({ ...x.set, bg: null, accent: null })}><ShopFront design={n} title={x.name} goods={mini} size="s" /><span>{x.name}</span></button>; })}</div></>}
          {part === 'colour' && <><h2>Colour</h2><div className="dz__themes">{SHOP_THEMES.map((t) => <button key={t.id} type="button" aria-pressed={v.theme === t.id && !v.bg && !v.accent} className={v.theme === t.id && !v.bg && !v.accent ? 'is-on' : ''} onClick={() => set({ theme: t.id, bg: null, accent: null })}><i style={{ background: `linear-gradient(135deg, ${t.bg} 0 50%, ${t.accent} 50% 72%, ${t.ink} 72%)` }} /><b>{t.name}</b><span>{t.mood}</span></button>)}</div>
            <h3>Your own colours</h3><div className="dz__own"><label><input type="color" value={v.bg || p.bg} onChange={(e) => set({ bg: e.target.value })} /><span>Background</span></label><label><input type="color" value={v.accent || p.accent} onChange={(e) => set({ accent: e.target.value })} /><span>Accent</span></label>{(v.bg || v.accent) && <button type="button" className="gd__gone" onClick={() => set({ bg: null, accent: null })}>Back to {SHOP_THEMES.find((t) => t.id === v.theme).name}</button>}</div><p className="dkfine">Text and buttons adjust themselves so everything stays easy to read.</p>
            </>}
          {part === 'texture' && <><h2>Texture</h2><p className="dkfine">What your store’s walls are made of. It takes on your own colours.</p><div className="dz__tex" style={shopVars(safe)}>{TEXTURES.map((t) => <button key={t.id} type="button" aria-pressed={v.texture === t.id} className={v.texture === t.id ? 'is-on' : ''} onClick={() => set({ texture: t.id })}><i className={`sh--t-${t.id}`} /><b>{t.name}</b></button>)}</div></>}
          {part === 'type' && <><h2>Type</h2><Choices list={SHOP_FONTS} value={v.font} onPick={(x) => set({ font: x })} draw={(f) => <i className="dz__aa" style={{ fontFamily: f.head }}>{(w.title || 'Aa').slice(0, 18)}</i>} /></>}
          {part === 'front' && <><h2>Shopfront</h2><div className="ops__looks">{frontsFor(s).map((f) => <button key={f.id} type="button" aria-pressed={v.front === f.id} className={v.front === f.id ? 'is-on' : ''} style={shopVars(v)} onClick={() => set({ front: f.id })}>{f.id === 'name' ? <span className="dz__name" style={{ fontFamily: 'var(--sh-head)' }}>{w.title}</span> : f.id === 'photo' && !v.cover ? <span className="dz__name"><Icon name="plus" size={20} /></span> : <ShopFront design={{ ...v, front: f.id }} title={w.title} goods={mini} cover={paths[v.cover] ? mediaUrl(paths[v.cover]) : null} level={s.level} since={s.since} size="s" />}<span>{f.name}</span></button>)}</div>
            {v.front === 'photo' && <PhotoPick label="Cover photo" media={media} value={v.cover} onPick={(x) => set({ cover: x })} />}<PhotoPick label="Logo" media={media} value={v.logo} onPick={(x) => set({ logo: x })} /></>}
          {part === 'cards' && <><h2>How products look</h2><Choices list={CARDS} value={v.card} onPick={(x) => set({ card: x })} /><h3>Corners</h3><Choices list={CORNERS} value={v.corner} onPick={(x) => set({ corner: x })} cls="dz__opts--row" /><h3>Buttons</h3><Choices list={BUTTONS} value={v.button} onPick={(x) => set({ button: x })} cls="dz__opts--row" /></>}
          {part === 'sections' && <><h2>What’s on the page</h2><Sections v={v} set={set} media={media} goods={d.goods} /></>}
          {part === 'words' && <><h2>Words</h2><label>Store name<input className="input" maxLength={60} value={w.title} onChange={(e) => word({ title: e.target.value })} /></label><label>One line about it<input className="input" maxLength={140} value={w.tagline} onChange={(e) => word({ tagline: e.target.value })} placeholder="For example, Quiet luxury for busy mornings" /></label><label>Notice at the top<input className="input" maxLength={90} value={v.notice} onChange={(e) => set({ notice: e.target.value })} placeholder="For example, New shawls are in" /></label><label>Your link<span className="ops__link"><i>soralifestyle.in/s/</i><input className="input" maxLength={30} value={w.slug} onChange={(e) => word({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} /></span></label>{w.slug !== s.slug && s.approved && <p className="ops__err">Links you’ve already shared will stop working.</p>}{[['instagram', 'Instagram', 'yourname'], ['youtube', 'YouTube', 'yourchannel']].map(([k, l, ph]) => <label key={k}>{l}<input className="input" maxLength={120} value={v.links[k]} onChange={(e) => set({ links: { ...v.links, [k]: profileName(e.target.value) } })} placeholder={ph} aria-invalid={!!v.links[k] && !profileHandle(v.links[k])} />{v.links[k] && (profileHandle(v.links[k]) ? <a className="dz__check" href={profileUrl(k, profileHandle(v.links[k]))} target="_blank" rel="noopener noreferrer">Open {k === 'youtube' ? '@' : ''}{v.links[k]} to check it’s you</a> : <span className="ops__err">That isn’t a full {l} name yet, so shoppers won’t see it. Type your name or paste your profile link.</span>)}</label>)}</>}
          {part === 'photos' && <><h2>Photos</h2><p className="dkfine">Only photos you took or have the right to use. SORA checks each one before shoppers see it; you see it here straight away.</p><div className="askf__ph"><label className="askf__add"><Icon name="plus" size={22} />{busy || 'Add photos'}<input type="file" accept="image/*" multiple disabled={!!busy} onChange={(e) => { up(e.target.files); e.target.value = ''; }} /></label>{media.map((m) => <span key={m.id} className={`is-${m.status}`}><img src={mediaUrl(m.path)} alt="" loading="lazy" /><i title={m.note || ''}>{m.status === 'approved' ? 'Live' : m.status === 'rejected' ? 'Not allowed' : 'Checking'}</i><button type="button" onClick={() => drop(m)} aria-label="Delete this photo"><Icon name="x" size={14} /></button></span>)}</div>{media.some((m) => m.status === 'rejected' && m.note) && <p className="dknote">{media.filter((m) => m.status === 'rejected' && m.note).map((m) => m.note).join(' ')}</p>}</>}
          {part === 'chirpy' && <><h2>Chirpy in your store</h2><label className="gdall__t"><input type="checkbox" role="switch" checked={v.chirpy.on} onChange={(e) => set({ chirpy: { ...v.chirpy, on: e.target.checked } })} /><span><b>Chirpy helps your shoppers</b>He stands at your shopfront. When someone taps him he asks what they’re after and shows three things from your store.</span></label>{v.chirpy.on && <><label>What he says first<input className="input" maxLength={90} value={v.chirpy.line} onChange={(e) => set({ chirpy: { ...v.chirpy, line: e.target.value } })} placeholder="Shaadi hai ya shopping ka bahana?" /></label><h3>Where he stands</h3><Choices list={[{ id: 'left', name: 'Left' }, { id: 'right', name: 'Right' }]} value={v.chirpy.side} onPick={(x) => set({ chirpy: { ...v.chirpy, side: x } })} cls="dz__opts--row" /></>}</>}
        </div>
        <div className="dz__save">{dirty ? <button type="button" className="gd__gone" onClick={() => { setV(normalizeDesign(s.design, s)); setW({ title: s.title, tagline: s.tagline || '', slug: s.slug }); setDirty(false); }}>Undo changes</button> : <span className="dkfine">Everything is saved</span>}<button type="button" className="stb" disabled={!dirty || !!busy} onClick={save}>{busy || 'Save'}</button></div>
      </div>
    </div>
  );
}
