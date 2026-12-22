import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { THEMES, LAYOUTS } from '../../lib/creatorStore.js';
import { normalizeDesign, shopVars } from '../../lib/shopDesign.js';
import ShopFront from '../../components/shop/ShopFront.jsx';
import { KIND_NAME, adminDecidePhoto, adminDecideShop, adminMargins, adminWaiting, mediaUrl, shopBrowse, shopReason } from '../../lib/shopApi.js';

// ============================================================
// Admin → Creator Stores (0062, owner 2026-12-18: "iska control humare pass admin mein sab hona chahiye"). Four tabs:
//   Stores    every creator store: open it, see its products and prices, hold (with a note) / release, hide, remove
//             a product, a private note; sales and earnings per store.
//   Margins   the store margin per product, 15%–20% (default 15), and whether stores may sell it — one product, a
//             selection, or a whole brand at once. Lowering a margin's room trims creators' prices to fit.
//   Requests  products creators propose: approve or reject with a note.
//   Settings  stores open for new creators or not; which themes and layouts creators may pick.
// Every change runs in an admin-only database function.
// ============================================================
const box = { border: '1px solid #E4E8E1', background: '#fff', padding: 14, borderRadius: 10 };
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const MSG = { note: 'Add a short note (3+ characters).', margin: 'Margin must be 15% to 20%.', empty: 'Keep at least one theme and one layout.', missing: 'Not found.', status: 'Pick a status.' };

// What a store sells now (0074): its own picks at its own prices, as shoppers see them.
function StoreItems({ store }) {
  const [x, setX] = useState(null);
  useEffect(() => { shopBrowse(store.slug).then((r) => setX(r?.ok ? r : { items: [], total: 0 })); }, [store.slug]);
  if (!x) return <p className="adm-hint">Loading…</p>;
  if (!x.items.length) return <p className="adm-hint">Nothing to show. A store lists products here once it is live.</p>;
  return (
    <><p className="adm-hint">{x.total} products{x.total > x.items.length ? `; the first ${x.items.length}` : ''}</p>
      <table className="adm-table" style={{ fontSize: 12.5 }}><thead><tr><th>Product</th><th>SORA price</th><th>MRP</th><th>Owner adds</th><th>Store price</th></tr></thead>
        <tbody>{x.items.map((g) => <tr key={g.ref}><td>{g.name}{g.note && <div className="adm-hint" style={{ margin: 0 }}>“{g.note}”</div>}</td><td>{inr(g.base)}</td><td>{inr(g.mrp)}</td><td>{g.add ? inr(g.add) : '—'}</td><td><b>{inr(g.price)}</b></td></tr>)}</tbody></table></>
  );
}

// Everything waiting for a yes or a no (0074): stores asking to go live, their photos.
function Waiting({ onCount }) {
  const [d, setD] = useState(null); const [notes, setNotes] = useState({}); const [msg, setMsg] = useState('');
  const load = () => adminWaiting().then((r) => { const ok = r && Array.isArray(r.stores); setD(ok ? r : false); if (ok) onCount(r.stores.length + r.photos.length + r.requests.length); });
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (call) => { setMsg(''); const r = await call; setMsg(r?.ok ? 'Done.' : shopReason(r?.reason)); if (r?.ok) load(); };
  if (d === null) return <p>Loading…</p>;
  if (d === false) return <p className="adm-hint">Couldn’t load what’s waiting. Refresh to try again.</p>;
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {msg && <p className="adm-hint" role="status" style={{ margin: 0 }}>{msg}</p>}
      <div><h2 style={{ fontSize: 17, margin: '0 0 8px' }}>Stores asking to go live ({d.stores.length})</h2>
        {!d.stores.length && <p className="adm-hint">None right now.</p>}
        <div style={{ display: 'grid', gap: 12 }}>{d.stores.map((s) => { const design = normalizeDesign(s.design, s); return (
          <div key={s.id} style={{ ...box, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: 14 }}>
            <div style={{ ...shopVars(design), borderRadius: 8, overflow: 'hidden' }}><ShopFront design={['photo', 'name'].includes(design.front) ? { ...design, front: 'arches' } : design} title={s.title} /></div>
            <div><b>{s.title}</b> <span className="adm-hint">/s/{s.slug}</span><p style={{ margin: '4px 0', fontSize: 13 }}>{s.owner} · {s.email} · {s.sell_all ? 'the whole catalogue' : `${s.goods} products`} · {fmtDate(s.at)}</p>
              {[s.tagline, s.bio, design.notice, design.chirpy.line, ...design.sections.flatMap((x) => [x.title, x.text])].filter(Boolean).map((t, i) => <p key={i} style={{ margin: '3px 0', fontSize: 13 }}>“{t}”</p>)}
              {(design.links.instagram || design.links.youtube) && <p className="adm-hint">{[design.links.instagram && `Instagram: ${design.links.instagram}`, design.links.youtube && `YouTube: ${design.links.youtube}`].filter(Boolean).join(' · ')}</p>}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}><input className="input" style={{ width: 260 }} placeholder="What to change (needed to send back)" value={notes[s.id] || ''} onChange={(e) => setNotes({ ...notes, [s.id]: e.target.value })} aria-label="Note to the owner" />
                <button type="button" className="btn btn-sm" onClick={() => act(adminDecideShop(s.id, true))}>Approve, go live</button><button type="button" className="btn btn-sm btn-light" onClick={() => act(adminDecideShop(s.id, false, notes[s.id] || ''))}>Send back</button></div></div>
          </div>); })}</div></div>
      <div><h2 style={{ fontSize: 17, margin: '0 0 4px' }}>Photos to check ({d.photos.length})</h2><p className="adm-hint">Allow only their own photos: no other brand’s pictures, no before and after, nothing about curing illness.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>{d.photos.map((p) => <div key={p.id} style={{ width: 180 }}><a href={mediaUrl(p.path)} target="_blank" rel="noopener noreferrer"><img src={mediaUrl(p.path)} alt={`From ${p.store}`} style={{ width: 180, height: 180, objectFit: 'cover', borderRadius: 8 }} loading="lazy" /></a><p style={{ margin: '4px 0 6px', fontSize: 13 }}>{p.store}</p><div style={{ display: 'flex', gap: 6 }}><button type="button" className="btn btn-sm" onClick={() => act(adminDecidePhoto(p.id, true))}>Allow</button><button type="button" className="btn btn-sm btn-light" onClick={() => act(adminDecidePhoto(p.id, false, 'SORA couldn’t allow a photo. Use one you took yourself.'))}>Refuse</button></div></div>)}</div></div>
      <p className="adm-hint" style={{ margin: 0 }}>{d.requests.length} product {d.requests.length === 1 ? 'request is' : 'requests are'} waiting in Product requests.</p>
    </div>
  );
}

// Margins for the partner catalogues (0074): one figure for a whole department.
function PartnerMargins() {
  const [k, setK] = useState(null); const [v, setV] = useState({}); const [msg, setMsg] = useState('');
  useEffect(() => { adminMargins().then((r) => setK(r?.ok ? r.kinds : false)); }, []);
  const save = async (kind, margin, enabled) => { setMsg(''); const r = await adminMargins(kind, margin, enabled); if (r?.ok) { setK(r.kinds); setMsg('Saved for every product in it.'); } else setMsg(shopReason(r?.reason)); };
  if (!k) return k === false ? <p className="adm-hint">Couldn’t load the department margins.</p> : <p>Loading…</p>;
  return (
    <div style={{ marginBottom: 18 }}><h2 style={{ fontSize: 17, margin: '0 0 4px' }}>Fashion and Home</h2><p className="adm-hint">What a store owner earns from SORA’s price, before anything they add. Keep it below what SORA itself makes on partner products, or each sale loses money.</p>
      {k.filter((x) => x.kind !== 'w').map((x) => <div key={x.kind} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', margin: '8px 0' }}><b style={{ width: 110 }}>{KIND_NAME[x.kind]}</b><span className="adm-hint" style={{ margin: 0 }}>{x.on} of {x.n} on · now {Number(x.low) === Number(x.high) ? `${Number(x.low)}%` : `${Number(x.low)}% to ${Number(x.high)}%`}</span><input className="input" style={{ width: 80 }} inputMode="decimal" value={v[x.kind] ?? ''} placeholder="%" onChange={(e) => setV({ ...v, [x.kind]: e.target.value.replace(/[^0-9.]/g, '').slice(0, 5) })} aria-label={`Margin for ${KIND_NAME[x.kind]}`} /><button type="button" className="btn btn-sm" disabled={!v[x.kind]} onClick={() => save(x.kind, Number(v[x.kind]))}>Set for all</button><button type="button" className="btn btn-sm btn-light" onClick={() => save(x.kind, null, x.on === 0)}>{x.on === 0 ? 'Let stores sell it' : 'Take it out of stores'}</button></div>)}
      {msg && <p className="adm-hint" role="status">{msg}</p>}<h2 style={{ fontSize: 17, margin: '16px 0 4px' }}>Wellness</h2></div>
  );
}

function Stores() {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  const [notes, setNotes] = useState({});
  const [msg, setMsg] = useState('');
  const load = () => supabase.rpc('admin_stores').then(({ data, error }) => setD(error ? false : data), () => setD(false));
  useEffect(() => { load(); }, []);
  async function act(s, action, value) {
    setMsg('');
    const { data, error } = await supabase.rpc('admin_store_manage', { p_store_id: s.id, p_action: action, p_value: value ?? null });
    if (error || !data?.ok) { setMsg(MSG[data?.reason] || 'Couldn’t save that.'); return; }
    setMsg('Saved.'); load();
  }
  if (d === null) return <p>Loading stores…</p>;
  if (d === false) return <p className="adm-hint">Couldn’t load stores. (Has migration 0062 been applied?)</p>;
  const stores = d.stores || [];
  if (!stores.length) return <p className="adm-hint">No creator stores yet. Creators open theirs from Creator portal → My Store.</p>;
  return (
    <>
      {msg && <p className="adm-hint" role="status">{msg}</p>}
      <table className="adm-table" style={{ fontSize: 13 }}><thead><tr><th>Store</th><th>Creator</th><th>Status</th><th>Look</th><th>Products</th><th>Orders</th><th>Sales</th><th>Creator earned</th><th /></tr></thead>
        <tbody>{stores.map((s) => [
          <tr key={s.id}>
            <td><b>{s.title}</b><div><a href={`/s/${s.slug}`} target="_blank" rel="noreferrer">/s/{s.slug}</a></div></td>
            <td>{s.creator}<div className="adm-hint" style={{ margin: 0 }}>{s.email}{s.creator_status !== 'active' ? ` · ${s.creator_status}` : ''}</div></td>
            <td>{s.admin_hold ? <b style={{ color: '#B42318' }}>On hold</b> : s.status === 'live' ? <b style={{ color: '#1F7A3A' }}>Live</b> : 'Draft'}</td>
            <td>{THEMES.find((t) => t.id === s.theme)?.name || s.theme} · {LAYOUTS.find((l) => l.id === s.layout)?.name || s.layout}</td>
            <td>{s.items}</td><td>{s.orders}</td><td>{inr(s.sales)}</td><td>{inr(s.earned)}</td>
            <td><button type="button" className="btn btn-sm" onClick={() => setOpen(open === s.id ? null : s.id)}>{open === s.id ? 'Close' : 'Manage'}</button></td>
          </tr>,
          open === s.id && (
            <tr key={`${s.id}-m`}><td colSpan={9} style={{ background: '#FAFBF8' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: '6px 0 10px' }}>
                <input className="input" style={{ width: 300 }} placeholder={s.admin_hold ? 'Note (shown to the creator)' : 'Reason for hold (shown to the creator)'} value={notes[s.id] ?? s.admin_note ?? ''} onChange={(e) => setNotes({ ...notes, [s.id]: e.target.value })} aria-label="Note" />
                {s.admin_hold
                  ? <button type="button" className="btn btn-sm" onClick={() => act(s, 'release')}>Release hold</button>
                  : <button type="button" className="btn btn-sm btn-light" style={{ color: '#B42318' }} onClick={() => act(s, 'hold', notes[s.id] ?? '')}>Put on hold</button>}
                <button type="button" className="btn btn-sm btn-light" onClick={() => act(s, 'note', notes[s.id] ?? '')}>Save note</button>
                {s.status === 'live' && <button type="button" className="btn btn-sm btn-light" onClick={() => act(s, 'unpublish')}>Hide (back to draft)</button>}
                <span className="adm-hint" style={{ margin: 0 }}>Created {fmtDate(s.created_at)}{s.published_at ? ` · first live ${fmtDate(s.published_at)}` : ''}</span>
              </div>
              <StoreItems store={s} onChanged={load} />
            </td></tr>
          ),
        ])}</tbody></table>
    </>
  );
}

function Margins() {
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [brand, setBrand] = useState('');
  const [sel, setSel] = useState(new Set());
  const [margin, setMargin] = useState('15');
  const [msg, setMsg] = useState('');
  const load = () => supabase.rpc('admin_store_terms').then(({ data, error }) => setRows(error ? false : (data || [])), () => setRows(false));
  useEffect(() => { load(); }, []);
  const brands = useMemo(() => [...new Set((rows || []).map((r) => r.brand).filter(Boolean))].sort(), [rows]);
  const shown = (rows || []).filter((r) => (!brand || r.brand === brand) && (!q || `${r.name} ${r.brand}`.toLowerCase().includes(q.toLowerCase())));
  async function apply(ids, m, enabled) {
    setMsg('');
    const { data, error } = await supabase.rpc('admin_store_terms_set', { p_product_ids: ids, p_margin: m == null ? null : Number(m), p_enabled: enabled ?? null });
    if (error || !data?.ok) { setMsg(MSG[data?.reason] || 'Couldn’t save.'); return; }
    setMsg(`Updated ${data.updated} product(s).`); setSel(new Set()); load();
  }
  if (rows === null) return <p>Loading products…</p>;
  if (rows === false) return <p className="adm-hint">Couldn’t load. (Has migration 0062 been applied?)</p>;
  const ids = [...sel];
  const toggle = (id) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <>
      <p className="adm-hint">The store margin is what a creator earns on a product sold in their store: 15% to 20% of SORA’s price. They can price above SORA’s price, up to the MRP, and keep all of what they add.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: '8px 0' }}>
        <input className="input" style={{ width: 220 }} placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        <select className="input" style={{ width: 180 }} value={brand} onChange={(e) => setBrand(e.target.value)} aria-label="Brand"><option value="">All brands</option>{brands.map((b) => <option key={b} value={b}>{b}</option>)}</select>
        <select className="input" style={{ width: 110 }} value={margin} onChange={(e) => setMargin(e.target.value)} aria-label="Margin">{[15, 16, 17, 18, 19, 20].map((m) => <option key={m} value={m}>{m}%</option>)}</select>
        <button type="button" className="btn btn-sm" disabled={!ids.length} onClick={() => apply(ids, margin)}>Set {margin}% on {ids.length} selected</button>
        <button type="button" className="btn btn-sm btn-light" disabled={!shown.length} onClick={() => apply(shown.map((r) => r.product_id), margin)}>Set {margin}% on all shown ({shown.length})</button>
        <button type="button" className="btn btn-sm btn-light" disabled={!ids.length} onClick={() => apply(ids, null, false)}>Switch off selected</button>
        <button type="button" className="btn btn-sm btn-light" disabled={!ids.length} onClick={() => apply(ids, null, true)}>Switch on selected</button>
      </div>
      {msg && <p className="adm-hint" role="status" style={{ color: '#1F7A3A' }}>{msg}</p>}
      <table className="adm-table" style={{ fontSize: 12.5 }}><thead><tr><th><input type="checkbox" aria-label="Select all shown" checked={shown.length > 0 && shown.every((r) => sel.has(r.product_id))} onChange={(e) => setSel(e.target.checked ? new Set(shown.map((r) => r.product_id)) : new Set())} /></th><th>Product</th><th>Brand</th><th>SORA price</th><th>MRP</th><th>Margin</th><th>Room to price up</th><th>In stores</th><th>Stores may sell</th></tr></thead>
        <tbody>{shown.map((r) => (
          <tr key={r.product_id} style={{ opacity: r.active ? 1 : 0.5 }}>
            <td><input type="checkbox" checked={sel.has(r.product_id)} onChange={() => toggle(r.product_id)} aria-label={`Select ${r.name}`} /></td>
            <td>{r.name}{!r.active && <span className="adm-hint"> (inactive)</span>}</td><td>{r.brand || '—'}</td><td>{inr(r.base)}</td><td>{r.mrp ? inr(r.mrp) : '—'}</td>
            <td><select className="input" style={{ width: 80 }} value={Number(r.margin_pct)} onChange={(e) => apply([r.product_id], e.target.value)} aria-label={`Margin for ${r.name}`}>{[15, 16, 17, 18, 19, 20].map((m) => <option key={m} value={m}>{m}%</option>)}</select></td>
            <td>{r.mrp > r.base ? `up to +${inr(r.mrp - r.base)}` : 'none'}</td><td>{r.in_stores}</td>
            <td><label style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={r.enabled} onChange={(e) => apply([r.product_id], null, e.target.checked)} />{r.enabled ? 'Yes' : 'No'}</label></td>
          </tr>
        ))}</tbody></table>
    </>
  );
}

function Requests() {
  const [rows, setRows] = useState(null);
  const [notes, setNotes] = useState({});
  const [msg, setMsg] = useState('');
  // The photos come with what's waiting (0074); the older list doesn't carry them.
  const load = () => Promise.all([supabase.rpc('admin_product_requests'), adminWaiting()]).then(([{ data, error }, w]) => { const ph = Object.fromEntries((w?.requests || []).map((r) => [r.id, r.photos])); setRows(error ? false : (data || []).map((r) => ({ ...r, photos: ph[r.id] || [] }))); }, () => setRows(false));
  useEffect(() => { load(); }, []);
  async function decide(r, status) {
    setMsg('');
    const { data, error } = await supabase.rpc('admin_product_request_decide', { p_id: r.id, p_status: status, p_note: notes[r.id] ?? '' });
    if (error || !data?.ok) { setMsg(MSG[data?.reason] || 'Couldn’t save.'); return; }
    setMsg(status === 'approved' ? 'Approved. Add it to the catalogue (Products), then creators can put it in their stores.' : 'Saved.'); load();
  }
  if (rows === null) return <p>Loading…</p>;
  if (rows === false) return <p className="adm-hint">Couldn’t load. (Has migration 0062 been applied?)</p>;
  if (!rows.length) return <p className="adm-hint">No product proposals yet.</p>;
  return (
    <>
      <p className="adm-hint">Check the product, the brand’s licences (FSSAI for food and supplements, cosmetics rules for skin care) and that there are no cure claims before approving. Approving doesn’t list it by itself: add it in Products.</p>
      {msg && <p className="adm-hint" role="status">{msg}</p>}
      <div style={{ display: 'grid', gap: 10 }}>{rows.map((r) => (
        <div key={r.id} style={box}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' }}>
            <div><b>{r.name}</b>{r.brand ? ` · ${r.brand}` : ''}{r.category ? ` · ${r.category}` : ''}<div className="adm-hint" style={{ margin: 0 }}>From {r.creator} ({r.email}) · {fmtDate(r.created_at)}</div></div>
            <span style={{ fontWeight: 700, color: r.status === 'approved' ? '#1F7A3A' : r.status === 'rejected' ? '#B42318' : '#8A5A00', textTransform: 'capitalize' }}>{r.status}</span>
          </div>
          <p style={{ margin: '8px 0', fontSize: 13 }}>Price {inr(r.price)} · MRP {inr(r.mrp)}{r.licences ? ` · Licences: ${r.licences}` : ''}</p>
          {r.photos?.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>{r.photos.map((x) => <a key={x} href={mediaUrl(x)} target="_blank" rel="noopener noreferrer"><img src={mediaUrl(x)} alt="" style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 8 }} loading="lazy" /></a>)}</div>}
          {r.description && <p style={{ margin: '0 0 8px', fontSize: 13 }}>{r.description}</p>}
          <p style={{ margin: '0 0 8px', fontSize: 13 }}>{r.link && <a href={r.link} target="_blank" rel="noreferrer noopener">Product link</a>}{r.link && r.image_url ? ' · ' : ''}{r.image_url && <a href={r.image_url} target="_blank" rel="noreferrer noopener">Picture</a>}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <input className="input" style={{ width: 300 }} placeholder="Note to the creator (needed to reject)" value={notes[r.id] ?? r.admin_note ?? ''} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} aria-label="Note" />
            {r.status !== 'approved' && <button type="button" className="btn btn-sm" onClick={() => decide(r, 'approved')}>Approve</button>}
            {r.status !== 'rejected' && <button type="button" className="btn btn-sm btn-light" onClick={() => decide(r, 'rejected')}>Reject</button>}
            {r.status !== 'pending' && <button type="button" className="btn btn-sm btn-light" onClick={() => decide(r, 'pending')}>Back to waiting</button>}
          </div>
        </div>
      ))}</div>
    </>
  );
}

function Settings() {
  const [c, setC] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { supabase.rpc('admin_stores').then(({ data }) => setC(data?.config || { open: true, themes: THEMES.map((t) => t.id), layouts: LAYOUTS.map((l) => l.id) }), () => setC(false)); }, []);
  if (c === null) return <p>Loading…</p>;
  if (c === false) return <p className="adm-hint">Couldn’t load. (Has migration 0062 been applied?)</p>;
  const flip = (k, id) => setC({ ...c, [k]: c[k].includes(id) ? c[k].filter((x) => x !== id) : [...c[k], id] });
  async function save() {
    setMsg('');
    const { data, error } = await supabase.rpc('admin_store_config_set', { p_open: !!c.open, p_themes: c.themes, p_layouts: c.layouts });
    setMsg(error || !data?.ok ? (MSG[data?.reason] || 'Couldn’t save.') : 'Saved.');
  }
  return (
    <div style={{ ...box, display: 'grid', gap: 12 }}>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={!!c.open} onChange={(e) => setC({ ...c, open: e.target.checked })} /><b>New creators can open a store</b><span className="adm-hint" style={{ margin: 0 }}>Existing stores keep working either way.</span></label>
      <div><button type="button" className="btn" onClick={save}>Save settings</button> {msg && <span className="adm-hint">{msg}</span>}</div>
    </div>
  );
}

const TABS = [['waiting', 'Waiting for you'], ['stores', 'Stores'], ['margins', 'Margins'], ['requests', 'Product requests'], ['settings', 'Settings']];

export default function AdminCreatorStores() {
  const [tab, setTab] = useState('waiting'); const [count, setCount] = useState(0);
  return (
    <div className="adm-page">
      <h1 style={{ margin: '0 0 4px' }}>Creator Stores</h1>
      <p className="adm-hint" style={{ margin: '0 0 14px' }}>
        Anyone signed in can open a SORA store; you approve it once before it goes live. Owners choose the look, the products and their own
        price up to the MRP. They earn the product’s store margin plus whatever they add. SORA ships every order; earnings follow the usual
        hold, returns and payouts.
      </p>
      <div role="tablist" aria-label="Creator stores" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={`btn btn-sm${tab === id ? '' : ' btn-light'}`} onClick={() => setTab(id)}>{label}{id === 'waiting' && count > 0 ? ` (${count})` : ''}</button>)}
      </div>
      <section style={box}>
        {tab === 'waiting' && <Waiting onCount={setCount} />}
        {tab === 'stores' && <Stores />}
        {tab === 'margins' && <><PartnerMargins /><Margins /></>}
        {tab === 'requests' && <Requests />}
        {tab === 'settings' && <Settings />}
      </section>
    </div>
  );
}
