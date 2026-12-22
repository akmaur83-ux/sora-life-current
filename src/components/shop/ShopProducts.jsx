import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../Icon.jsx';
import { money } from '../../lib/format.js';
import { useStore } from '../../lib/store.jsx';
import { storePrice, earningPerUnit } from '../../lib/creatorStore.js';
import { KIND_NAME, addGoods, addRequestPhoto, categoryName, mediaUrl, myRequests, orderGoods, pickGoods, removeGoods, requestProduct, saveGood, saveShop, shopReason } from '../../lib/shopApi.js';
import { cardPhoto } from './ShopFront.jsx';

// The owner's shelves: what's in the store at what price, adding from everything SORA sells, and asking SORA for a product
// it doesn't have. The owner prices in rupees over SORA's price, up to the MRP; the database refuses anything above it.
const earn = (g, add) => earningPerUnit(g.base, storePrice(g.base, g.mrp, add), g.margin ?? 0);

function Row({ g, shelves, onSaved, onGone, onMove, first, last }) {
  const { toast } = useStore(); const room = Math.max(0, g.mrp - g.base);
  const [v, setV] = useState({ add: String(g.add || 0), note: g.note || '', featured: !!g.featured, shelf: g.shelf || '' }); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false);
  const add = Math.max(0, Math.round(Number(v.add) || 0)); const over = add > room; const price = storePrice(g.base, g.mrp, add);
  const save = async (next = v) => { const a = Math.max(0, Math.round(Number(next.add) || 0)); if (a > room) { toast(`The most you can add here is ${money(room)}`); return false; } setBusy(true); const r = await saveGood(g.ref, { ...next, add: a }); setBusy(false); if (!r?.ok) { toast(shopReason(r?.reason)); return false; } onSaved(g.ref, { add: a, note: next.note.trim() || null, featured: next.featured, shelf: next.shelf.trim() || null, price: storePrice(g.base, g.mrp, a) }); return true; };
  return (
    <li className={`gd${open ? ' is-open' : ''}${g.in_stock ? '' : ' is-out'}`}>
      <div className="gd__row">
        <img src={cardPhoto(g.image, 200)} alt="" width="56" height="56" loading="lazy" />
        <div className="gd__name"><b>{g.name}</b><span>{g.in_stock ? <>{money(g.price)}{g.add > 0 && ` (+${money(g.add)})`} · earns about {money(earn(g, g.add))}</> : 'Out of stock at SORA'}{g.shelf && <em>{g.shelf}</em>}</span></div>
        <button type="button" className={`gd__star${v.featured ? ' is-on' : ''}`} aria-pressed={v.featured} aria-label={v.featured ? 'Remove from my favourites' : 'Add to my favourites'} title="My favourites" onClick={async () => { const next = { ...v, featured: !v.featured }; setV(next); if (!(await save(next))) setV(v); }}><Icon name="star" size={19} fill={v.featured ? 'currentColor' : 'none'} /></button>
        <button type="button" className="gd__edit" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Edit'}</button>
      </div>
      {open && (
        <form className="gd__form" onSubmit={async (e) => { e.preventDefault(); if (await save()) { toast('Saved'); setOpen(false); } }}>
          <div className="gd__price"><p><span>SORA’s price</span><b>{money(g.base)}</b></p><label><span>You add</span><i>₹<input className="input" inputMode="numeric" value={v.add} disabled={!room} onChange={(e) => setV({ ...v, add: e.target.value.replace(/\D/g, '').slice(0, 6) })} aria-invalid={over} /></i></label><p><span>Shoppers pay</span><b>{money(price)}</b></p><p><span>You earn about</span><b className="is-earn">{money(earn(g, add))}</b></p></div>
          {room > 0 ? <div className="gd__quick">{[0, 50, 100, 200, 500].filter((x) => x <= room).map((x) => <button key={x} type="button" className={add === x ? 'is-on' : ''} onClick={() => setV({ ...v, add: String(x) })}>{x ? `+${money(x)}` : 'SORA’s price'}</button>)}<button type="button" className={add === room ? 'is-on' : ''} onClick={() => setV({ ...v, add: String(room) })}>Up to the MRP (+{money(room)})</button></div> : <p className="dkfine">This one already sells at its MRP, so nothing can be added. You still earn SORA’s margin.</p>}
          {over && <p className="ops__err" role="alert">The MRP is {money(g.mrp)}, so the most you can add is {money(room)}.</p>}
          <label>Why you like it<input className="input" value={v.note} maxLength={140} onChange={(e) => setV({ ...v, note: e.target.value })} placeholder="Shown on the product in your store. No health or cure claims." /></label>
          <label>Shelf<input className="input" list="my-shelves" value={v.shelf} maxLength={30} onChange={(e) => setV({ ...v, shelf: e.target.value })} placeholder="For example, Wedding picks" /></label><datalist id="my-shelves">{shelves.map((x) => <option key={x} value={x} />)}</datalist>
          <div className="dkrow"><button className="stb stb--sm" disabled={busy || over}>Save</button><button type="button" className="stb stb--sm stb--line" disabled={first} onClick={() => onMove(g.ref, -1)}>Move up</button><button type="button" className="stb stb--sm stb--line" disabled={last} onClick={() => onMove(g.ref, 1)}>Move down</button><button type="button" className="gd__gone" onClick={() => onGone(g)}>Remove</button></div>
        </form>
      )}
    </li>
  );
}

function Mine({ d, load, goAdd }) {
  const { toast } = useStore(); const s = d.store; const [goods, setGoods] = useState(d.goods); const [q, setQ] = useState(''); const [pct, setPct] = useState(String(s.all_add_pct || 0)); const [show, setShow] = useState(40);
  useEffect(() => { setGoods(d.goods); }, [d.goods]);
  const shelves = useMemo(() => [...new Set(goods.map((g) => g.shelf).filter(Boolean))].sort(), [goods]);
  const list = goods.filter((g) => `${g.name} ${g.brand} ${g.shelf || ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  const all = async (p, ok) => { const r = await saveShop(p); toast(r?.ok ? ok : shopReason(r?.reason)); if (r?.ok) load(); };
  const move = async (ref, by) => { const i = goods.findIndex((g) => g.ref === ref); const j = i + by; if (j < 0 || j >= goods.length) return; const next = [...goods]; [next[i], next[j]] = [next[j], next[i]]; setGoods(next); const r = await orderGoods(next.map((g) => g.ref)); if (!r?.ok) { setGoods(goods); toast(shopReason(r?.reason)); } };
  const gone = async (g) => { const was = goods; setGoods(goods.filter((x) => x.ref !== g.ref)); const r = await removeGoods([g.ref]); if (!r?.ok) { setGoods(was); toast(shopReason(r?.reason)); } else load(); };
  return (
    <>
      <section className="dkcard gdall"><label className="gdall__t"><input type="checkbox" role="switch" checked={s.sell_all} onChange={(e) => all({ sell_all: e.target.checked }, e.target.checked ? 'Your store now sells everything SORA has' : 'Your store sells only what you picked')} /><span><b>Sell the whole SORA catalogue</b>Every product SORA has, with your picks shown first. New ones join by themselves.</span></label>
        {s.sell_all && <form onSubmit={(e) => { e.preventDefault(); all({ all_add_pct: Number(pct) || 0 }, 'Saved'); }}><label>Add to the ones you haven’t priced yourself<i><input className="input" inputMode="numeric" value={pct} onChange={(e) => setPct(e.target.value.replace(/\D/g, '').slice(0, 3))} />%</i></label><button className="stb stb--sm">Save</button><p className="dkfine">Never above each product’s MRP. 0% keeps SORA’s price; you still earn SORA’s margin.</p></form>}
      </section>
      {goods.length === 0 ? <div className="dkempty"><h2>{s.sell_all ? 'Pick a few favourites' : 'Your shelves are empty'}</h2><p>{s.sell_all ? 'The ones you pick show first, in your window and at your price.' : 'Choose from wellness, fashion and home. You can price each one yourself.'}</p><button type="button" className="stb" onClick={goAdd}>Choose products</button></div> : (
        <><div className="gdbar"><h2>{goods.length} picked</h2>{goods.length > 8 && <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find in my store" aria-label="Find in my store" />}<button type="button" className="stb stb--sm" onClick={goAdd}><Icon name="plus" size={16} /> Add products</button></div>
          <p className="dkfine">Star the ones you love most: they fill your window. Earnings are before GST and any coupon.</p>
          <ul className="gdlist">{list.slice(0, show).map((g) => <Row key={g.ref} g={g} shelves={shelves} first={goods[0].ref === g.ref} last={goods[goods.length - 1].ref === g.ref} onSaved={(ref, x) => { setGoods((l) => l.map((y) => (y.ref === ref ? { ...y, ...x } : y))); load(); }} onGone={gone} onMove={move} />)}</ul>
          {list.length > show && <button type="button" className="stb stb--line" onClick={() => setShow(show + 40)}>Show more</button>}</>
      )}
    </>
  );
}

function Add({ load, d }) {
  const { toast } = useStore(); const [f, setF] = useState({ kind: null, category: null, q: '' }); const [q, setQ] = useState(''); const [x, setX] = useState(null); const [busy, setBusy] = useState(false); const [mine, setMine] = useState(() => new Set(d.goods.map((g) => g.ref))); const run = useRef(0);
  useEffect(() => { const t = window.setTimeout(() => setF((v) => (v.q === q.trim() ? v : { ...v, q: q.trim() })), 400); return () => window.clearTimeout(t); }, [q]);
  useEffect(() => { const n = ++run.current; setBusy(true); pickGoods({ ...f, page: 0 }).then((r) => { if (n !== run.current) return; setBusy(false); setX(r?.ok ? { ...r, page: 0 } : false); if (r?.ok) setMine((m) => new Set([...m, ...r.items.filter((g) => g.mine).map((g) => g.ref)])); }); }, [f]);
  const more = async () => { const n = run.current; setBusy(true); const r = await pickGoods({ ...f, page: x.page + 1 }); setBusy(false); if (r?.ok && n === run.current) { setX({ ...r, page: x.page + 1, items: [...x.items, ...r.items], categories: x.categories }); setMine((m) => new Set([...m, ...r.items.filter((g) => g.mine).map((g) => g.ref)])); } };
  const flip = async (refs, on) => { const was = mine; const n = new Set(mine); refs.forEach((r) => (on ? n.add(r) : n.delete(r))); setMine(n); const r = await (on ? addGoods(refs) : removeGoods(refs)); if (!r?.ok) { setMine(was); toast(shopReason(r?.reason)); } else { if (refs.length > 1) toast(`${r.added} added to your store`); load(); } };
  const shown = x?.items || []; const left = shown.filter((g) => !mine.has(g.ref));
  return (
    <>
      <div className="gdfind"><label><Icon name="search" size={17} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search everything SORA sells" aria-label="Search everything SORA sells" /></label>
        <div className="shc" role="group" aria-label="Department">{[[null, 'All'], ...Object.entries(KIND_NAME)].map(([k, l]) => <button key={l} type="button" className={f.kind === k ? 'is-on' : ''} onClick={() => setF({ ...f, kind: k, category: null })}>{l}</button>)}</div>
        <select className="input" value={f.category || ''} onChange={(e) => setF({ ...f, category: e.target.value || null })} aria-label="Category"><option value="">Every category</option>{(x?.categories || []).map((c) => <option key={c} value={c}>{categoryName(c)}</option>)}</select></div>
      {x === false ? <p className="dkfine">The catalogue didn’t load. Try again in a moment.</p> : (
        <><div className="gdbar"><h2>{x ? `${x.total.toLocaleString('en-IN')} products` : 'Loading…'}</h2>{left.length > 1 && <button type="button" className="stb stb--sm stb--line" onClick={() => flip(left.map((g) => g.ref), true)}>Add these {left.length}</button>}</div>
          <div className={`gdgrid${busy && x ? ' is-stale' : ''}`}>{shown.map((g) => { const on = mine.has(g.ref); return (
            <button key={g.ref} type="button" className={`gdp${on ? ' is-on' : ''}${g.in_stock ? '' : ' is-out'}`} aria-pressed={on} onClick={() => flip([g.ref], !on)}><span className="gdp__pic"><img src={cardPhoto(g.image, 300)} alt="" loading="lazy" decoding="async" /><i><Icon name={on ? 'check' : 'plus'} size={17} /></i></span><b>{g.name}</b><span>{money(g.base)}{g.mrp > g.base && <em> MRP {money(g.mrp)}</em>}</span><small>{g.in_stock ? `You earn from ${money(earn(g, 0))}${g.mrp > g.base ? ` up to ${money(earn(g, g.mrp - g.base))}` : ''}` : 'Out of stock'}</small></button>
          ); })}</div>
          {x && !shown.length && <p className="dkfine">Nothing by that name. You can ask SORA to add it under “Ask for a product”.</p>}
          {x && shown.length < x.total && <button type="button" className="stb stb--line" disabled={busy} onClick={more}>{busy ? 'Loading…' : 'Show more'}</button>}</>
      )}
    </>
  );
}

const BLANK = { name: '', brand: '', category: '', price: '', mrp: '', description: '', link: '', licences: '' };
function Ask({ user }) {
  const { toast } = useStore(); const [f, setF] = useState(BLANK); const [ph, setPh] = useState([]); const [busy, setBusy] = useState(''); const [err, setErr] = useState(''); const [list, setList] = useState(null);
  const load = () => myRequests().then(setList); useEffect(() => { load(); }, []);
  const up = async (files) => { setErr(''); for (const file of [...files].slice(0, 6 - ph.length)) { setBusy('Uploading…'); const r = await addRequestPhoto(file, user.id); if (r.ok) setPh((p) => [...p, r.path].slice(0, 6)); else setErr(shopReason(r.reason)); } setBusy(''); };
  const send = async (e) => { e.preventDefault(); setErr(''); if (!ph.length) { setErr('Add at least one photo of the product.'); return; } setBusy('Sending…'); const r = await requestProduct(f, ph); setBusy(''); if (!r?.ok) { setErr(shopReason(r?.reason)); return; } setF(BLANK); setPh([]); toast('Sent to SORA'); load(); };
  const F = (k, label, extra = {}) => <label>{label}<input className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...extra} /></label>;
  return (
    <>
      <form className="dkcard askf" onSubmit={send}><h2>Ask SORA to stock a product</h2><p>Tell us everything a shopper would want to know. If SORA approves it, it joins the catalogue and you can sell it.</p>
        <div className="askf__two">{F('name', 'Product name', { maxLength: 120, required: true })}{F('brand', 'Brand or maker', { maxLength: 80 })}{F('category', 'Category', { maxLength: 60, placeholder: 'For example, Shawls' })}{F('price', 'Selling price (₹)', { inputMode: 'numeric', required: true })}{F('mrp', 'MRP printed on it (₹)', { inputMode: 'numeric', required: true })}{F('link', 'Link, if it’s online', { maxLength: 400, type: 'url' })}</div>
        <label>Description<textarea className="input" rows={4} maxLength={1500} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Material or ingredients, sizes, colours, how many you can supply" /></label>
        {F('licences', 'Licences', { maxLength: 300, placeholder: 'FSSAI number for food, cosmetic licence for skin care, GST number' })}
        <div className="askf__ph">{ph.map((p) => <span key={p}><img src={mediaUrl(p)} alt="" /><button type="button" onClick={() => setPh(ph.filter((x) => x !== p))} aria-label="Remove this photo"><Icon name="x" size={14} /></button></span>)}{ph.length < 6 && <label className="askf__add"><Icon name="plus" size={22} />Add photos<input type="file" accept="image/*" multiple onChange={(e) => { up(e.target.files); e.target.value = ''; }} /></label>}</div>
        {err && <p className="ops__err" role="alert">{err}</p>}<button className="stb" disabled={!!busy}>{busy || 'Send to SORA'}</button>
      </form>
      {list?.length > 0 && <section><h2 className="gdh">Your requests</h2><ul className="gdlist">{list.map((r) => <li key={r.id} className="gd"><div className="gd__row">{r.photos?.[0] ? <img src={mediaUrl(r.photos[0])} alt="" width="56" height="56" /> : <span />}<div className="gd__name"><b>{r.name}</b><span>{money(r.price)}{r.note && ` · ${r.note}`}</span></div><em className={`gdst is-${r.status}`}>{r.status === 'pending' ? 'Waiting' : r.status === 'approved' ? 'Approved' : 'Not this time'}</em></div></li>)}</ul></section>}
    </>
  );
}

export default function ShopProducts({ d, load, user, fresh }) {
  const [tab, setTab] = useState(fresh || (!d.goods_n && !d.store.sell_all) ? 'add' : 'mine');
  return (
    <div className="dk"><header className="dkhead"><h1>Products</h1></header>
      <div className="dktabs" role="tablist" aria-label="Products">{[['mine', `In my store${d.goods_n ? ` (${d.goods_n})` : ''}`], ['add', 'Add products'], ['ask', 'Ask for a product']].map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>{l}</button>)}</div>
      {tab === 'mine' && <Mine d={d} load={load} goAdd={() => setTab('add')} />}{tab === 'add' && <Add d={d} load={load} />}{tab === 'ask' && <Ask user={user} />}
    </div>
  );
}
