import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase.js';
import { productById } from '../../data/products.js';
import { useStore } from '../../lib/store.jsx';
import {
  THEMES, LAYOUTS, STORE_CAP, MAX_ITEMS, STORE_REASON, cleanSlug, storeUnitPrice, earningPerUnit, themeVars,
} from '../../lib/creatorStore.js';
import { StoreStickers } from '../StoreArt.jsx';
import StoreAtelier from './StoreAtelier.jsx';

// ============================================================
// Creator portal → My Store (0062, owner 2026-12-18). Everything a creator needs in one place: the store link, name and
// story; a colour theme and a layout (from what admin allows); the products with a price slider that shows, live,
// what the customer pays and what the creator earns; going live; sales; and proposing a new product for SORA to check.
// The rules sit at the top in plain words. Every write is a database function that checks them again.
// ============================================================
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const reason = (r) => STORE_REASON[r] || 'Couldn’t save that. Try again.';

function Rules() {
  return (
    <section className="cst-card cst-rules" aria-label="How your store works">
      <h3>How your store works</h3>
      <ol>
        <li><b>Pick SORA products</b> for your store. SORA packs, ships and handles returns.</li>
        <li><b>You earn 15%–20%</b> of SORA’s price on every product sold (SORA sets it per product).</li>
        <li><b>Want more?</b> Price above SORA’s price — your total on a product can reach <b>{STORE_CAP}%</b>, and the price is never above the MRP.</li>
        <li><b>Earnings are confirmed</b> after delivery and the return window. Returns and cancellations don’t earn. Your own orders don’t earn.</li>
        <li><b>Say it’s your store</b> when you share it, and tag posts <b>#ad</b>. No health or cure claims.</li>
      </ol>
    </section>
  );
}

function ThemePicker({ value, allowed, onPick }) {
  return (
    <div className="cst-themes" role="radiogroup" aria-label="Colour theme">
      {THEMES.filter((t) => allowed.includes(t.id)).map((t) => (
        <button key={t.id} type="button" role="radio" aria-checked={value === t.id} className={`cst-theme${value === t.id ? ' is-on' : ''}`} onClick={() => onPick(t.id)} style={themeVars(t.id)}>
          <span className="cst-theme__sw"><i /><i /><i /></span><b>{t.name}</b>
        </button>
      ))}
    </div>
  );
}

function LayoutPicker({ value, allowed, onPick }) {
  return (
    <div className="cst-layouts" role="radiogroup" aria-label="Layout">
      {LAYOUTS.filter((l) => allowed.includes(l.id)).map((l) => (
        <button key={l.id} type="button" role="radio" aria-checked={value === l.id} className={`cst-layout${value === l.id ? ' is-on' : ''}`} onClick={() => onPick(l.id)}>
          <span className={`cst-layout__pic cst-layout__pic--${l.id}`} aria-hidden="true"><i /><i /><i /><i /></span>
          <b>{l.name}</b><small>{l.hint}</small>
        </button>
      ))}
    </div>
  );
}

/** One product in the store: price slider, live earnings, note, order, remove. */
function ItemRow({ it, info, first, last, onSave, onRemove, onMove }) {
  const p = productById[it.key];
  const [m, setM] = useState(Number(it.markup_pct) || 0);
  const [note, setNote] = useState(it.note || '');
  const max = Number(info?.max_markup ?? 0); const margin = Number(it.margin_pct) || 15;
  if (!p) return null;
  const base = Number(p.price) || 0; const mrp = Number(p.mrp) || base;
  const price = storeUnitPrice(base, mrp, m); const earn = earningPerUnit(base, price, margin);
  const dirty = m !== (Number(it.markup_pct) || 0) || note !== (it.note || '');
  return (
    <li className={`cst-item${it.enabled === false ? ' is-off' : ''}`}>
      <div className="cst-item__head">
        {p.image ? <img src={p.image} alt="" loading="lazy" /> : <span className="cst-item__ph" />}
        <span className="cst-item__txt"><b>{p.name}</b><small>SORA price {inr(base)}{mrp > base ? ` · MRP ${inr(mrp)}` : ''} · your margin {margin}%</small></span>
        <span className="cst-item__ord">
          <button type="button" disabled={first} onClick={() => onMove(-1)} aria-label="Move up">↑</button>
          <button type="button" disabled={last} onClick={() => onMove(1)} aria-label="Move down">↓</button>
        </span>
      </div>
      {it.enabled === false && <p className="cst-warn">SORA has paused this product for stores. It won’t show until it’s back.</p>}
      <label className="cst-slider">
        <span>Your price: <b>{inr(price)}</b> {m > 0 ? <em>(+{m}% over SORA)</em> : <em>(SORA’s price)</em>}</span>
        <input type="range" min="0" max={Math.max(0, max)} step="0.5" value={Math.min(m, max)} disabled={max <= 0} onChange={(e) => setM(Number(e.target.value))} aria-label={`Markup for ${p.name}`} />
        <span className="cst-earn">You earn <b>{inr(earn)}</b> a piece <small>({base > 0 ? Math.round((earn / base) * 1000) / 10 : 0}% of SORA’s price)</small></span>
        {max <= 0 && <small className="cst-muted">This one sells at SORA’s price{mrp <= base ? ' (it’s already at its MRP)' : ''}; you still earn your {margin}%.</small>}
      </label>
      <input className="cst-input" maxLength={140} placeholder="Why you love it (shows on your store)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Your note" />
      <div className="cst-item__acts">
        <button type="button" className="cst-btn" disabled={!dirty} onClick={() => onSave(m, note)}>Save</button>
        <button type="button" className="cst-btn cst-btn--ghost" onClick={onRemove}>Remove</button>
      </div>
    </li>
  );
}

function AddProducts({ catalogue, inStore, onAdd, full }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const list = useMemo(() => catalogue.map((c) => ({ ...c, p: productById[c.key] })).filter((c) => c.p && !inStore.has(String(c.product_id))), [catalogue, inStore]);
  const cats = useMemo(() => [...new Set(list.map((c) => c.p.category).filter(Boolean))].sort(), [list]);
  const shown = list.filter((c) => (!cat || c.p.category === cat) && (!q || `${c.p.name} ${c.p.brand || ''}`.toLowerCase().includes(q.toLowerCase()))).slice(0, 40);
  return (
    <section className="cst-card" aria-label="Add products">
      <h3>Add SORA products</h3>
      <div className="cst-row">
        <input className="cst-input" placeholder="Search products or brands" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
        <select className="cst-input" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category"><option value="">All categories</option>{cats.map((c) => <option key={c} value={c}>{c}</option>)}</select>
      </div>
      {full && <p className="cst-warn">Your store is full ({MAX_ITEMS} products). Remove one to add another.</p>}
      <ul className="cst-pick">
        {shown.map((c) => (
          <li key={c.product_id}>
            {c.p.image ? <img src={c.p.image} alt="" loading="lazy" /> : <span className="cst-item__ph" />}
            <span><b>{c.p.name}</b><small>{inr(c.p.price)} · you earn {c.margin_pct}%{c.max_markup > 0 ? `, up to ${STORE_CAP}%` : ''}</small></span>
            <button type="button" className="cst-btn" disabled={full} onClick={() => onAdd(c)}>Add</button>
          </li>
        ))}
        {shown.length === 0 && <li className="cst-muted">Nothing matches.</li>}
      </ul>
    </section>
  );
}

function ProposeProduct() {
  const [list, setList] = useState([]);
  const [f, setF] = useState({ name: '', brand: '', category: '', price: '', mrp: '', link: '', image_url: '', licences: '', description: '' });
  const [msg, setMsg] = useState(null);
  const load = () => supabase.rpc('my_product_requests').then(({ data }) => setList(Array.isArray(data) ? data : []), () => {});
  useEffect(() => { load(); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function send() {
    setMsg(null);
    const { data, error } = await supabase.rpc('my_product_request', { p: f });
    if (error || !data?.ok) { setMsg(['err', reason(data?.reason)]); return; }
    setMsg(['ok', 'Sent. SORA checks quality, licences and terms, then lists it or tells you why not.']);
    setF({ name: '', brand: '', category: '', price: '', mrp: '', link: '', image_url: '', licences: '', description: '' }); load();
  }
  return (
    <section className="cst-card" aria-label="Propose a new product">
      <h3>Propose a new product</h3>
      <p className="cst-muted">Know a product your audience would love that SORA doesn’t sell yet? Send it in. If SORA approves it, it’s listed on SORA and you can add it to your store.</p>
      <div className="cst-grid2">
        <input className="cst-input" placeholder="Product name *" value={f.name} onChange={set('name')} aria-label="Product name" />
        <input className="cst-input" placeholder="Brand" value={f.brand} onChange={set('brand')} aria-label="Brand" />
        <input className="cst-input" placeholder="Category" value={f.category} onChange={set('category')} aria-label="Category" />
        <input className="cst-input" placeholder="Link to the product" value={f.link} onChange={set('link')} aria-label="Link" />
        <input className="cst-input" inputMode="decimal" placeholder="Selling price ₹ *" value={f.price} onChange={set('price')} aria-label="Selling price" />
        <input className="cst-input" inputMode="decimal" placeholder="MRP ₹ *" value={f.mrp} onChange={set('mrp')} aria-label="MRP" />
        <input className="cst-input" placeholder="Picture link" value={f.image_url} onChange={set('image_url')} aria-label="Picture link" />
        <input className="cst-input" placeholder="Licences (FSSAI, etc.)" value={f.licences} onChange={set('licences')} aria-label="Licences" />
      </div>
      <textarea className="cst-input" rows={3} maxLength={1500} placeholder="What is it, who makes it, why it’s good" value={f.description} onChange={set('description')} aria-label="Description" />
      <button type="button" className="cst-btn" onClick={send}>Send for approval</button>
      {msg && <p className={msg[0] === 'ok' ? 'cst-ok' : 'cst-warn'} role="status">{msg[1]}</p>}
      {list.length > 0 && (
        <ul className="cst-reqs">{list.map((r) => (
          <li key={r.id}><b>{r.name}</b><span className={`cst-chip cst-chip--${r.status}`}>{r.status === 'pending' ? 'Waiting' : r.status === 'approved' ? 'Approved' : 'Not approved'}</span>{r.admin_note && <small>{r.admin_note}</small>}</li>
        ))}</ul>
      )}
    </section>
  );
}

export default function CreatorStorePage() {
  useStore(); // re-render when the catalogue arrives
  const [d, setD] = useState(null);
  const [cat, setCat] = useState([]);
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = () => supabase.rpc('my_store').then(({ data, error }) => {
    if (error || !data) { setD(false); return; }
    setD(data);
    const s = data.store;
    setForm((f) => f || { slug: s?.slug || cleanSlug(data.creator?.code || data.creator?.name || ''), title: s?.title || (data.creator?.name ? `${data.creator.name}’s picks` : ''), tagline: s?.tagline || '', bio: s?.bio || '', theme: s?.theme || 'forest', layout: s?.layout || 'grid' });
  }, () => setD(false));
  useEffect(() => { load(); supabase.rpc('store_pickable_products').then(({ data }) => setCat(data?.ok ? data.items : []), () => {}); }, []);
  const info = useMemo(() => Object.fromEntries(cat.map((c) => [String(c.product_id), c])), [cat]);
  if (d === null || !form) return <div className="cst"><p className="cst-muted">Loading your store…</p></div>;
  if (d === false || d.ok === false) return <div className="cst"><p className="cst-warn">{reason(d?.reason || 'not_a_creator')}</p></div>;
  const store = d.store; const items = d.items || []; const cfg = d.config || {};
  const themes = cfg.themes || ['forest']; const layouts = cfg.layouts || ['grid'];
  const url = store ? `${window.location.origin}/s/${store.slug}` : null;
  const flash = (t, ok = true) => setMsg([ok ? 'ok' : 'err', t]);

  async function save() {
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.rpc('my_store_save', { p_slug: cleanSlug(form.slug), p_title: form.title, p_tagline: form.tagline, p_bio: form.bio, p_theme: form.theme, p_layout: form.layout });
    setBusy(false);
    if (error || !data?.ok) { flash(reason(data?.reason), false); return; }
    flash('Store saved.'); load();
  }
  async function status(next) {
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.rpc('my_store_set_status', { p_status: next });
    setBusy(false);
    if (error || !data?.ok) { flash(reason(data?.reason), false); return; }
    flash(next === 'live' ? 'Your store is live. Share the link!' : 'Your store is hidden (draft).'); load();
  }
  async function put(productId, markup, note, position) {
    const { data, error } = await supabase.rpc('my_store_item_put', { p_product_id: productId, p_markup: markup, p_note: note, p_position: position ?? null });
    if (error || !data?.ok) { flash(reason(data?.reason), false); return false; }
    load(); return true;
  }
  async function remove(productId) {
    const { data, error } = await supabase.rpc('my_store_item_remove', { p_product_id: productId });
    if (error || !data?.ok) { flash(reason(data?.reason), false); return; }
    load();
  }
  async function move(i, dir) {
    const ids = items.map((x) => x.product_id); const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await supabase.rpc('my_store_order', { p_ids: ids }); load();
  }
  async function copy() { try { await navigator.clipboard.writeText(url); flash('Link copied.'); } catch { flash(url); } }
  const sales = d.sales || {};
  const state = !store ? 'new' : store.held ? 'held' : store.status;
  return (
    <div className="cst">
      <section className="cst-hero" style={themeVars(form.theme)}>
        <StoreStickers kind={THEMES.find((t) => t.id === form.theme)?.sticker || 'star'} />
        <img className="cst-hero__art" src="/public/img/3d/boutique.webp" alt="" width="720" height="720" decoding="async" />
        <div className="cst-hero__txt">
          <p className="cst-eyebrow">SORA Store</p>
          <h2>{store ? store.title : 'Open your SORA store'}</h2>
          <p>{store ? (state === 'live' ? 'Live. Every sale here earns you 15%–20%, and up to 20% with your prices.' : state === 'held' ? 'On hold by SORA.' : 'Draft: only you can see it here.') : 'Your own shop on SORA LIFESTYLE, with your name, your colours and your picks. Free.'}</p>
          {store && <div className="cst-row"><span className={`cst-chip cst-chip--${state}`}>{state === 'live' ? 'Live' : state === 'held' ? 'On hold' : 'Draft'}</span>
            {state === 'live' && <><a className="cst-link" href={url} target="_blank" rel="noreferrer">{url.replace(/^https?:\/\//, '')}</a><button type="button" className="cst-btn cst-btn--ghost" onClick={copy}>Copy link</button></>}</div>}
          {store?.held && store.hold_note && <p className="cst-warn">SORA’s note: {store.hold_note}</p>}
        </div>
      </section>
      {msg && <p className={msg[0] === 'ok' ? 'cst-ok' : 'cst-warn'} role="status">{msg[1]}</p>}
      {store && <StoreAtelier title={store.title} storeItems={items} />}
      <Rules />

      {store && (
        <section className="cst-card cst-stats" aria-label="Store sales">
          <div><small>Orders</small><b>{sales.orders || 0}</b></div>
          <div><small>Waiting to confirm</small><b>{sales.pending || 0}</b></div>
          <div><small>Confirmed</small><b>{sales.confirmed || 0}</b></div>
          <div><small>Earned</small><b>{inr(sales.earned)}</b></div>
          <p className="cst-muted">Store earnings appear with your other earnings in <Link to="/creator/earnings">Earnings</Link>.</p>
        </section>
      )}

      <section className="cst-card" aria-label="Store details">
        <h3>{store ? 'Your store' : 'Step 1 · Your store'}</h3>
        <label className="cst-field"><span>Store link</span>
          <span className="cst-slug"><i>soralifestyle.in/s/</i><input className="cst-input" maxLength={30} value={form.slug} onChange={(e) => setForm({ ...form, slug: cleanSlug(e.target.value) })} aria-label="Store link" /></span>
        </label>
        <label className="cst-field"><span>Store name</span><input className="cst-input" maxLength={60} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
        <label className="cst-field"><span>One line about it</span><input className="cst-input" maxLength={140} placeholder="My everyday wellness picks" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} /></label>
        <label className="cst-field"><span>About you</span><textarea className="cst-input" rows={3} maxLength={600} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></label>
        <h4>Colour theme</h4>
        <ThemePicker value={form.theme} allowed={themes} onPick={(t) => setForm({ ...form, theme: t })} />
        <h4>Layout</h4>
        <LayoutPicker value={form.layout} allowed={layouts} onPick={(l) => setForm({ ...form, layout: l })} />
        <div className="cst-row">
          <button type="button" className="cst-btn" disabled={busy} onClick={save}>{store ? 'Save changes' : 'Create my store'}</button>
          {store && state !== 'held' && (state === 'live'
            ? <button type="button" className="cst-btn cst-btn--ghost" disabled={busy} onClick={() => status('draft')}>Hide store</button>
            : <button type="button" className="cst-btn cst-btn--gold" disabled={busy} onClick={() => status('live')}>Go live</button>)}
          {store && state === 'live' && <a className="cst-btn cst-btn--ghost" href={url} target="_blank" rel="noreferrer">View store</a>}
        </div>
      </section>

      {store && (
        <>
          <section className="cst-card" aria-label="Your products">
            <h3>Your products ({items.length}/{MAX_ITEMS})</h3>
            {items.length === 0 ? <p className="cst-muted">No products yet. Add a few below, then go live.</p> : (
              <ul className="cst-items">
                {items.map((it, i) => (
                  <ItemRow key={it.product_id} it={it} info={info[String(it.product_id)]} first={i === 0} last={i === items.length - 1}
                    onSave={(m, note) => put(it.product_id, m, note, it.position).then((ok) => ok && flash('Saved.'))} onRemove={() => remove(it.product_id)} onMove={(dir) => move(i, dir)} />
                ))}
              </ul>
            )}
          </section>
          <AddProducts catalogue={cat} inStore={new Set(items.map((x) => String(x.product_id)))} full={items.length >= MAX_ITEMS}
            onAdd={(c) => put(c.product_id, 0, '', null).then((ok) => ok && flash('Added. Set your price below.'))} />
          <ProposeProduct />
        </>
      )}
    </div>
  );
}
