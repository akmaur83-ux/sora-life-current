import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { money } from '../../lib/format.js';
import { toCsv, downloadCsv } from '../lib/csv.js';

// ============================================================
// Admin → Insights (owner, 2026-11-13: feature 36, "kya bik raha hai"). Three lists:
//   * Top searches — what shoppers typed, by store (search_log, 0043);
//   * Searched, nothing found — demand the catalogue does not meet yet: stock it,
//     or add the words to a product's name or description;
//   * Best sellers — paid orders' lines, by units, in the period.
//   * Sales by brand (2026-11-20) — what each partner sold in the period, units and
//     takings at the price charged, to settle with them; downloadable as CSV.
//   * Stock watch (2026-11-20) — live products out of stock or down to 1–3, every store.
//   * Most viewed (round 15, 2026-11-20) — product pages opened most in the period
//     (product_views, 0046: one count per product per browser per day, nothing personal).
// Read-only. The search log holds the text only — no shopper, no address.
// ============================================================
export const RANGES = [[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days']];

/** search_log rows → { top, zero }: each { q, store, n }, most searched first. Pure. */
export function summariseSearches(rows) {
  const top = new Map(); const zero = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    const k = `${r.store}|${r.q}`;
    const into = Number(r.results) > 0 ? top : zero;
    into.set(k, { q: r.q, store: r.store, n: (into.get(k)?.n || 0) + 1 });
  }
  const sort = (m) => [...m.values()].sort((a, b) => b.n - a.n || a.q.localeCompare(b.q));
  // A query that found results at least once is not "nothing found".
  const found = new Set([...top.keys()]);
  return { top: sort(top), zero: sort(zero).filter((z) => !found.has(`${z.store}|${z.q}`)) };
}

/** Paid orders → best sellers by units: { name, units, revenue }. Pure. */
export function bestSellers(orders) {
  const m = new Map();
  for (const o of Array.isArray(orders) ? orders : []) {
    if (o.payment_status !== 'paid') continue;
    for (const l of Array.isArray(o.items) ? o.items : []) {
      const name = String(l?.name || '').trim();
      if (!name) continue;
      const cur = m.get(name) || { name, units: 0, revenue: 0 };
      cur.units += Number(l.qty) || 0;
      cur.revenue += Number(l.line_total) || (Number(l.unit_price) || 0) * (Number(l.qty) || 0);
      m.set(name, cur);
    }
  }
  return [...m.values()].sort((a, b) => b.units - a.units || b.revenue - a.revenue);
}

/**
 * Paid orders → sales by brand: { brand, units, revenue, orders }, biggest takings first.
 * `brandOf(line)` names a line's brand ('' when unknown → "Other"). Pure.
 */
export function salesByBrand(orders, brandOf) {
  const m = new Map();
  for (const o of Array.isArray(orders) ? orders : []) {
    if (o.payment_status !== 'paid') continue;
    const seen = new Set();
    for (const l of Array.isArray(o.items) ? o.items : []) {
      const brand = String(brandOf(l) || '').trim() || 'Other';
      const cur = m.get(brand) || { brand, units: 0, revenue: 0, orders: 0 };
      cur.units += Number(l.qty) || 0;
      cur.revenue += Number(l.line_total) || (Number(l.unit_price) || 0) * (Number(l.qty) || 0);
      if (!seen.has(brand)) { cur.orders += 1; seen.add(brand); }
      m.set(brand, cur);
    }
  }
  return [...m.values()].sort((a, b) => b.revenue - a.revenue || a.brand.localeCompare(b.brand));
}

/** The brand lookup for order lines: catalogue lines by their product, wellness lines by theirs, Biosash lines by their id. Pure. */
export function lineBrand(catalogueBrands, wellnessBrands) {
  return (l) => {
    const id = String(l?.product_id ?? '');
    if (l?.catalogue) return catalogueBrands[id] || '';
    return wellnessBrands[id] || (l?.biosash_id ? 'Biosash' : '');
  };
}

/** Live products out of stock or at 1–`low` left → { out, low }, each { name, store, brand, stock }. Pure. */
export function stockWatch(rows, low = 3) {
  const live = (Array.isArray(rows) ? rows : []).filter((r) => r && r.is_active !== false);
  const pick = (r) => ({ name: r.name, store: r.store || 'wellness', brand: r.brand || '', stock: Number(r.stock) || 0 });
  return {
    out: live.filter((r) => (Number(r.stock) || 0) <= 0).map(pick).sort((a, b) => a.name.localeCompare(b.name)),
    low: live.filter((r) => Number(r.stock) >= 1 && Number(r.stock) <= low).map(pick).sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name)),
  };
}

/** product_views rows → { store, slug, n }, most viewed first. Pure. */
export function topViewed(rows) {
  const m = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r?.slug || !r?.store) continue;
    const k = `${r.store}/${r.slug}`;
    m.set(k, { store: r.store, slug: r.slug, n: (m.get(k)?.n || 0) + 1 });
  }
  return [...m.values()].sort((a, b) => b.n - a.n || a.slug.localeCompare(b.slug));
}
export const productHref = (store, slug) => (store === 'fashion' ? `/fashion/p/${slug}` : store === 'homeliving' ? `/homeliving/p/${slug}` : `/product/${slug}`);

/** Stock watch → CSV: out of stock first, then 1–3 left (round 17, 2026-11-20). Pure. */
export const stockCsv = (w) => toCsv([...(w?.out || []).map((r) => ({ ...r, state: 'Out of stock' })), ...(w?.low || []).map((r) => ({ ...r, state: 'Running low' }))], [
  ['State', (r) => r.state], ['Product', (r) => r.name], ['Store', (r) => r.store], ['Brand', (r) => r.brand], ['Left', (r) => r.stock],
]);

/**
 * Photo check (round 18, 2026-11-20): partners' pictures live on their own servers and
 * can disappear. Loads each live product's main picture the way a shopper's browser
 * would (an <img>, so any site's pictures can be checked) and lists the ones that do
 * not load. `load(url)` resolves true/false; at most `parallel` at a time.
 */
export async function checkPhotos(rows, load, parallel = 12, onProgress = () => {}) {
  const list = (Array.isArray(rows) ? rows : []).filter((r) => Array.isArray(r.images) && r.images[0]);
  const bad = []; let done = 0; const q = [...list];
  await Promise.all(Array.from({ length: parallel }, async () => {
    while (q.length) {
      const r = q.shift();
      if (!(await load(r.images[0]))) bad.push({ name: r.name, store: r.store, brand: r.brand || '', slug: r.slug, url: r.images[0] });
      done += 1; onProgress(done, list.length);
    }
  }));
  return bad.sort((a, b) => a.name.localeCompare(b.name));
}
const loadImage = (url) => new Promise((res) => { const i = new Image(); const t = setTimeout(() => res(false), 15000); i.onload = () => { clearTimeout(t); res(i.naturalWidth > 0); }; i.onerror = () => { clearTimeout(t); res(false); }; i.src = url; });

/**
 * Orders per day (round 22, 2026-11-20): real orders only — paid, or cash on delivery
 * not cancelled — counted on their India date, every day of the period shown (0s too). Pure.
 */
const istDay = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export function ordersPerDay(rows, days, now = Date.now()) {
  const counts = new Map();
  for (const o of rows || []) {
    if (!o?.created_at) continue;
    const real = o.payment_status === 'paid' || (o.payment_method === 'cod' && o.fulfillment_status !== 'cancelled');
    if (real) counts.set(istDay(o.created_at), (counts.get(istDay(o.created_at)) || 0) + 1);
  }
  const out = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const at = now - i * 86400e3;
    const day = istDay(at);
    out.push({ day, label: new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }), n: counts.get(day) || 0 });
  }
  return out;
}

function DayBars({ rows, unit = ['order', 'orders'] }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...rows.map((r) => r.n));
  const total = rows.reduce((t, r) => t + r.n, 0);
  const W = 600; const H = 140; const gap = 2; const bw = (W - gap * (rows.length - 1)) / rows.length;
  const r = Math.min(4, bw / 2);
  const shown = hover != null ? rows[hover] : null;
  return (
    <div className="adm-daybars">
      <p className="adm-daybars__read" aria-live="polite">
        {shown ? <><b>{shown.n}</b> {shown.n === 1 ? unit[0] : unit[1]} on {shown.label}</> : <><b>{total}</b> {unit[1]} in the period</>}
      </p>
      <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={`${unit[1]} per day: ${total} in ${rows.length} days`} onMouseLeave={() => setHover(null)}>
        <line x1="0" x2={W} y1={H} y2={H} stroke="#C9D1C6" strokeWidth="1" />
        {rows.map((d, i) => {
          const x = i * (bw + gap);
          const h = d.n ? Math.max(3, (d.n / max) * (H - 6)) : 0;
          const y = H - h; const rr = Math.min(r, h);
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} aria-label={`${d.label}: ${d.n}`}>
              <rect x={x} y="0" width={bw + gap} height={H} fill="transparent" />
              {h > 0 && <path d={`M${x},${H} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + bw - rr} Q${x + bw},${y} ${x + bw},${y + rr} V${H} Z`} fill={hover === i ? '#1E3B2E' : '#2C5341'} />}
            </g>
          );
        })}
        <text x="0" y={H + 14} fontSize="11" fill="#5F6D64">{rows[0]?.label}</text>
        <text x={W} y={H + 14} fontSize="11" fill="#5F6D64" textAnchor="end">{rows[rows.length - 1]?.label}</text>
      </svg>
      <details className="adm-hint"><summary>See as a table</summary>
        <table className="adm-table" style={{ fontSize: 13 }}><thead><tr><th>Day</th><th style={{ textTransform: 'capitalize' }}>{unit[1]}</th></tr></thead>
          <tbody>{rows.filter((d) => d.n > 0).map((d) => <tr key={d.day}><td>{d.label}</td><td>{d.n}</td></tr>)}</tbody></table>
      </details>
    </div>
  );
}

// ============================================================
// Visitors (owner, 2026-12-07: our own Vercel-style analytics, 0052_site_analytics.sql / lib/siteTrack.js).
// Visitors are counted once a day; the owner's and staff browsers, and bots, are left out. The funnel follows
// visits (tabs) from a page to a product, the cart and checkout; orders are the period's orders themselves.
// ============================================================
const SOURCE = { direct: 'Direct / typed', instagram: 'Instagram', facebook: 'Facebook', whatsapp: 'WhatsApp', google: 'Google', youtube: 'YouTube', 'other search': 'Other search', other: 'Other' };
const DEVICE = { mobile: 'Mobile', tablet: 'Tablet', desktop: 'Desktop' };
const pct = (a, b) => (b > 0 ? Math.round((100 * a) / b) : 0);

/** site_analytics() → visitors per day as DayBars rows. Pure. */
export function visitorDays(byDay) {
  return (Array.isArray(byDay) ? byDay : []).map((d) => ({ day: d.day, n: Number(d.visitors) || 0,
    label: new Date(`${d.day}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }) }));
}

function Share({ rows, label, total }) {
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 7 }}>
      {rows.map((r) => (
        <li key={r.k} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 4, fontSize: 13.5 }}>
          <span>{label(r.k)}</span><b>{r.n}</b>
          <span style={{ gridColumn: '1 / -1', height: 6, background: '#EEF1EC', borderRadius: 3, overflow: 'hidden' }}>
            <span style={{ display: 'block', height: '100%', width: `${pct(r.n, total)}%`, background: '#2C5341', borderRadius: 3 }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function SiteVisitors({ days }) {
  const [a, setA] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    setA(null); setErr('');
    supabase.rpc('site_analytics', { days }).then(({ data, error: e }) => {
      if (!live) return;
      if (e) { setErr(e.message); setA(false); } else setA(data);
    }, () => { if (live) { setErr('Could not load visitors.'); setA(false); } });
    return () => { live = false; };
  }, [days]);
  if (a === null) return <section style={{ ...box, gridColumn: '1 / -1' }}><h2 style={{ margin: 0, fontSize: 16 }}>Visitors</h2><p>Loading…</p></section>;
  if (a === false) return <section style={{ ...box, gridColumn: '1 / -1' }}><h2 style={{ margin: 0, fontSize: 16 }}>Visitors</h2><p className="adm-hint">{err}</p></section>;
  const f = a.funnel || {};
  const steps = [['Visited the site', f.visited], ['Opened a product', f.product], ['Added to cart', f.cart], ['Reached checkout', f.checkout], ['Placed an order', f.orders]];
  const kpi = (label, value, note) => (
    <div style={{ border: '1px solid #E4E8E1', padding: '10px 12px', background: '#FAFBF9' }}>
      <div style={{ fontSize: 12.5, color: '#5F6D64' }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.2 }}>{value}</div>
      {note && <div className="adm-hint" style={{ fontSize: 12 }}>{note}</div>}
    </div>
  );
  return (
    <>
      <section style={{ ...box, gridColumn: '1 / -1' }}>
        <h2 style={{ margin: '0 0 4px', fontSize: 16 }}>Visitors</h2>
        <p className="adm-hint" style={{ margin: '0 0 10px' }}>People on the shop, counted once a day, without cookies. Your own and your staff's browsers (any browser that has opened this admin) and bots are left out. Counting began on the day this was switched on.</p>
        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', marginBottom: 12 }}>
          {kpi('Visitors', a.visitors)}
          {kpi('Page views', a.views, a.visitors ? `${(a.views / a.visitors).toFixed(1)} a visitor` : null)}
          {kpi('Bounce rate', `${a.bounce}%`, 'Visits that saw one page only')}
          {kpi('Orders', f.orders ?? 0, f.visited ? `${pct(f.orders, f.visited)}% of visits` : null)}
        </div>
        <DayBars rows={visitorDays(a.by_day)} unit={['visitor', 'visitors']} />
      </section>
      <section style={box}>
        <h2 style={{ margin: '0 0 4px', fontSize: 16 }}>From visit to order</h2>
        <p className="adm-hint" style={{ margin: '0 0 10px' }}>Where shoppers stop. Each step counts visits that got that far.</p>
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
          {steps.map(([label, n], i) => (
            <li key={label} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 4, fontSize: 13.5 }}>
              <span>{label}</span><b>{n ?? 0}{i > 0 && <span style={{ fontWeight: 400, color: '#5F6D64' }}> · {pct(n, steps[i - 1][1])}%</span>}</b>
              <span style={{ gridColumn: '1 / -1', height: 8, background: '#EEF1EC', borderRadius: 4, overflow: 'hidden' }}>
                <span style={{ display: 'block', height: '100%', width: `${pct(n, f.visited)}%`, background: i === 4 ? '#B9772F' : '#2C5341', borderRadius: 4 }} />
              </span>
            </li>
          ))}
        </ol>
      </section>
      <section style={box}>
        <h2 style={{ margin: '0 0 4px', fontSize: 16 }}>Where visitors came from</h2>
        <p className="adm-hint" style={{ margin: '0 0 10px' }}>The site that sent them, or the utm_source on your link. "Direct" is typed, saved, or opened from an app that hides it.</p>
        {(a.sources || []).length === 0 ? <p className="adm-hint">No visits yet.</p> : <Share rows={a.sources.map((r) => ({ k: r.source, n: r.visitors }))} total={a.visitors} label={(k) => SOURCE[k] || k} />}
      </section>
      <section style={box}>
        <h2 style={{ margin: '0 0 4px', fontSize: 16 }}>Devices and countries</h2>
        <p className="adm-hint" style={{ margin: '0 0 10px' }}>Visitors by device, then by country where the network tells us.</p>
        {(a.devices || []).length === 0 ? <p className="adm-hint">No visits yet.</p> : <Share rows={a.devices.map((r) => ({ k: r.device, n: r.visitors }))} total={a.visitors} label={(k) => DEVICE[k] || k} />}
        {(a.countries || []).some((c) => c.country !== '?') && <div style={{ marginTop: 12 }}><Share rows={a.countries.map((r) => ({ k: r.country, n: r.visitors }))} total={a.visitors} label={(k) => (k === '?' ? 'Not known' : k)} /></div>}
      </section>
      <List title="Most viewed pages" hint="Pages shown, most first." rows={a.pages || []} empty="No visits yet."
        render={(r) => <li key={r.path}><b style={{ wordBreak: 'break-all' }}>{r.path}</b> <span style={{ color: '#5F6D64' }}>· {r.views} views · {r.visitors} visitors</span></li>} />
    </>
  );
}

// Membership waitlist (owner, 2026-12-18; 0054). Who asked to hear when paid membership opens.
// Membership applications (2026-12-18: limited seats chosen by the owner). Select or reject each one; a full tier takes no
// more selections (the server checks). Contacts are only for telling people about their application.
const DECIDE_MSG = { full: 'That tier is full.', pending: 'This person already has another application waiting.', missing: 'That application is gone.',
  not_selected: 'Select the application first.', no_account: 'No SORA account with that email. Ask them to sign up, then enter the email they used.',
  already: 'That account is already a member.', amount: 'Enter a number of points.', note: 'Add a short reason.', negative: 'That would take the balance below zero.' };

// Activate (2026-12-18): once the owner has the fee for a SELECTED application, this makes the member — the next serial in
// the tier, the name on the card, and the tier's joining SORA Points.
function Activate({ row, onDone }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(row.contact.includes('@') ? row.contact : '');
  const [cardName, setCardName] = useState(row.name || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!open) return <button type="button" className="btn btn-sm" onClick={() => setOpen(true)}>Activate…</button>;
  async function go() {
    setBusy(true); setMsg('');
    const { data, error: e } = await supabase.rpc('membership_activate', { p_application_id: row.id, p_email: email.trim() || null, p_card_name: cardName.trim() || null });
    setBusy(false);
    if (e || !data?.ok) { setMsg(DECIDE_MSG[data?.reason] || 'Couldn’t activate. Try again.'); return; }
    setOpen(false); onDone(`Activated: ${row.tier} No. ${data.serial}, ${data.points} SORA Points.`);
  }
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
      <input className="input" style={{ width: 190 }} placeholder="Their SORA account email" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Account email" />
      <input className="input" style={{ width: 150 }} placeholder="Name on the card" maxLength={26} value={cardName} onChange={(e) => setCardName(e.target.value)} aria-label="Name on the card" />
      <button type="button" className="btn btn-sm" disabled={busy} onClick={go}>{busy ? 'Activating…' : 'Fee received: activate'}</button>
      <button type="button" className="btn btn-sm btn-light" onClick={() => setOpen(false)}>Cancel</button>
      {msg && <span className="adm-hint" style={{ color: '#B42318' }}>{msg}</span>}
    </span>
  );
}

// Members and their SORA Points, with a hand adjustment (birthday, festival, a correction) that always needs a reason.
function Members({ refreshKey }) {
  const [list, setList] = useState(null);
  const [edit, setEdit] = useState({});
  const [note, setNote] = useState('');
  const load = () => supabase.rpc('membership_members_admin').then(({ data, error: e }) => setList(e ? false : (data || [])), () => setList(false));
  useEffect(() => { load(); }, [refreshKey]);
  async function adjust(m) {
    const delta = Math.trunc(Number(edit[m.user_id]?.delta || 0));
    const { data, error: e } = await supabase.rpc('sora_points_adjust', { p_user: m.user_id, p_delta: delta, p_note: edit[m.user_id]?.note || '' });
    if (e || !data?.ok) { setNote(DECIDE_MSG[data?.reason] || 'Couldn’t change the points.'); return; }
    setNote(`${m.card_name}: ${data.balance} SORA Points now.`); setEdit((x) => ({ ...x, [m.user_id]: {} })); load();
  }
  if (list === null) return <p>Loading members…</p>;
  if (list === false) return <p className="adm-hint">Couldn’t load members.</p>;
  if (list.length === 0) return <p className="adm-hint">No members yet. Select an application, collect the fee, then Activate.</p>;
  return (
    <>
      {note && <p className="adm-hint" role="status">{note}</p>}
      <table className="adm-table" style={{ fontSize: 13 }}><thead><tr><th>Card</th><th>Name on card</th><th>Account</th><th>Points</th><th>Valid till</th><th>Add / take away points</th></tr></thead>
        <tbody>{list.map((m) => (
          <tr key={m.user_id}>
            <td style={{ textTransform: 'capitalize' }}>{m.tier} No. {m.serial}</td><td>{m.card_name}</td><td>{m.email}</td><td><b>{m.points}</b></td>
            <td>{new Date(m.expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
            <td style={{ whiteSpace: 'nowrap' }}>
              <input className="input" style={{ width: 80 }} inputMode="numeric" placeholder="+400" value={edit[m.user_id]?.delta || ''} onChange={(e) => setEdit((x) => ({ ...x, [m.user_id]: { ...x[m.user_id], delta: e.target.value } }))} aria-label="Points to add (negative to take away)" />{' '}
              <input className="input" style={{ width: 150 }} placeholder="Reason" value={edit[m.user_id]?.note || ''} onChange={(e) => setEdit((x) => ({ ...x, [m.user_id]: { ...x[m.user_id], note: e.target.value } }))} aria-label="Reason" />{' '}
              <button type="button" className="btn btn-sm" onClick={() => adjust(m)}>Save</button>
            </td>
          </tr>
        ))}</tbody></table>
    </>
  );
}
function MembershipWaitlist() {
  const [w, setW] = useState(null);
  const [busy, setBusy] = useState(0);
  const [note, setNote] = useState('');
  const [tick, setTick] = useState(0);
  const load = () => supabase.rpc('membership_waitlist_admin').then(({ data, error: e }) => setW(e ? false : data), () => setW(false));
  useEffect(() => { load(); }, []);
  async function decide(id, status) {
    setBusy(id); setNote('');
    const { data, error: e } = await supabase.rpc('membership_application_decide', { p_id: id, p_status: status });
    setBusy(0);
    if (e || !data?.ok) { setNote(DECIDE_MSG[data?.reason] || 'Couldn’t save that. Try again.'); return; }
    load();
  }
  const c = (w && w.counts) || {};
  const seats = (w && w.seats) || {};
  const rows = (w && w.rows) || [];
  const pending = rows.filter((r) => r.status === 'pending').length;
  return (
    <section style={{ ...box, gridColumn: '1 / -1' }}>
      <h2 style={{ margin: '0 0 4px', fontSize: 16 }}>Membership applications</h2>
      <p className="adm-hint" style={{ margin: '0 0 10px' }}>Applications from /membership. Select or reject each one; selected people pay when payments open. Use these contacts only for their application.</p>
      {w === null ? <p>Loading…</p> : w === false ? <p className="adm-hint">Couldn’t load the applications.</p> : (
        <>
          <p style={{ margin: '0 0 10px', fontSize: 14 }}><b>{pending}</b> waiting · {['silver', 'gold', 'platinum'].map((t) => `${t[0].toUpperCase()}${t.slice(1)} ${c[t] || 0} applied, ${seats[t] ? seats[t].left : '–'} of ${seats[t] ? seats[t].seats : '–'} seats left`).join(' · ')}</p>
          {note && <p className="adm-hint" role="alert" style={{ color: '#B42318' }}>{note}</p>}
          {rows.length > 0 && (
            <table className="adm-table" style={{ fontSize: 13 }}><thead><tr><th>When</th><th>Tier</th><th>Name</th><th>Contact</th><th>Status</th><th /></tr></thead>
              <tbody>{rows.slice(0, 200).map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</td>
                  <td style={{ textTransform: 'capitalize' }}>{r.tier}</td><td>{r.name}</td><td>{r.contact}</td>
                  <td style={{ textTransform: 'capitalize' }}>{r.status}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {r.status !== 'selected' && <button type="button" className="btn btn-sm" disabled={busy === r.id} onClick={() => decide(r.id, 'selected')}>Select</button>}{' '}
                    {r.status !== 'rejected' && <button type="button" className="btn btn-sm btn-light" disabled={busy === r.id} onClick={() => decide(r.id, 'rejected')}>Reject</button>}{' '}
                    {r.status !== 'pending' && <button type="button" className="btn btn-sm btn-light" disabled={busy === r.id} onClick={() => decide(r.id, 'pending')}>Undo</button>}{' '}
                    {r.status === 'selected' && <Activate row={r} onDone={(t) => { setNote(t); setTick((k) => k + 1); load(); }} />}
                  </td>
                </tr>
              ))}</tbody></table>
          )}
          <h3 style={{ margin: '18px 0 6px', fontSize: 15 }}>Members and SORA Points</h3>
          <Members refreshKey={tick} />
        </>
      )}
    </section>
  );
}

const STORE = { wellness: 'Wellness', fashion: 'Fashion', homeliving: 'Home & Living', grocery: 'Grocery' };
const box = { border: '1px solid #E4E8E1', background: '#fff', padding: 14 };

function List({ title, hint, rows, render, empty }) {
  return (
    <section style={box}>
      <h2 style={{ margin: '0 0 4px', fontSize: 16 }}>{title}</h2>
      <p className="adm-hint" style={{ margin: '0 0 10px' }}>{hint}</p>
      {rows === null ? <p>Loading…</p> : rows.length === 0 ? <p className="adm-hint">{empty}</p> : (
        <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }}>{rows.slice(0, 25).map(render)}</ol>
      )}
    </section>
  );
}

export default function Insights() {
  const [days, setDays] = useState(7);
  const [searches, setSearches] = useState(null);
  const [sellers, setSellers] = useState(null);
  const [brands, setBrands] = useState(null);
  const [stock, setStock] = useState(null);
  const [viewed, setViewed] = useState(null);
  const [perDay, setPerDay] = useState(null);
  const [photos, setPhotos] = useState({ state: 'idle', done: 0, total: 0, bad: [] });
  const runPhotoCheck = async () => {
    setPhotos({ state: 'running', done: 0, total: 0, bad: [] });
    const { data } = await supabase.from('catalogue_products').select('name, store, brand, slug, images').eq('is_active', true).limit(5000);
    const bad = await checkPhotos(data || [], loadImage, 12, (done, total) => setPhotos((p) => ({ ...p, done, total })));
    setPhotos({ state: 'done', done: (data || []).length, total: (data || []).length, bad });
  };
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setSearches(null); setSellers(null); setBrands(null); setViewed(null); setError('');
    const since = new Date(Date.now() - days * 86400e3).toISOString();
    supabase.from('product_views').select('store, slug').gte('created_at', since).limit(20000)
      .then(async ({ data, error: e }) => {
        if (!live) return;
        if (e) { setViewed([]); return; }
        const top = topViewed(data).slice(0, 25);
        const cat = top.filter((t) => t.store !== 'wellness').map((t) => t.slug);
        const well = top.filter((t) => t.store === 'wellness').map((t) => t.slug);
        const [c, w] = await Promise.all([
          cat.length ? supabase.from('catalogue_products').select('slug, store, name').in('slug', cat) : { data: [] },
          well.length ? supabase.from('products').select('slug, name').in('slug', well) : { data: [] },
        ]);
        if (!live) return;
        const names = new Map([...(c.data || []).map((r) => [`${r.store}/${r.slug}`, r.name]), ...(w.data || []).map((r) => [`wellness/${r.slug}`, r.name])]);
        setViewed(top.map((t) => ({ ...t, name: names.get(`${t.store}/${t.slug}`) || t.slug })));
      }, () => { if (live) setViewed([]); });
    setPerDay(null);
    supabase.from('orders').select('created_at, payment_status, payment_method, fulfillment_status').gte('created_at', since).limit(5000)
      .then(({ data, error: e }) => { if (live) setPerDay(e ? [] : ordersPerDay(data, days)); }, () => { if (live) setPerDay([]); });
    supabase.from('search_log').select('q, store, results').gte('created_at', since).order('created_at', { ascending: false }).limit(5000)
      .then(({ data, error: e }) => { if (!live) return; if (e) { setError(e.message); setSearches({ top: [], zero: [] }); } else setSearches(summariseSearches(data)); });
    supabase.from('orders').select('items, payment_status, created_at').eq('payment_status', 'paid').gte('created_at', since).limit(2000)
      .then(async ({ data, error: e }) => {
        if (!live) return;
        if (e) { setError(e.message); setSellers([]); setBrands([]); return; }
        setSellers(bestSellers(data));
        // Each line's brand, from the product it was (catalogue or wellness).
        const lines = (data || []).flatMap((o) => (Array.isArray(o.items) ? o.items : []));
        const cat = [...new Set(lines.filter((l) => l.catalogue && l.product_id).map((l) => String(l.product_id)))];
        const well = [...new Set(lines.filter((l) => !l.catalogue && l.product_id).map((l) => String(l.product_id)))];
        const [c, w] = await Promise.all([
          cat.length ? supabase.from('catalogue_products').select('id, brand').in('id', cat) : { data: [] },
          well.length ? supabase.from('products').select('id, brand').in('id', well) : { data: [] },
        ]);
        if (!live) return;
        const map = (r) => Object.fromEntries((r?.data || []).map((x) => [String(x.id), x.brand || '']));
        setBrands(salesByBrand(data, lineBrand(map(c), map(w))));
      });
    return () => { live = false; };
  }, [days]);

  // Stock watch: every store, live products only; the same whatever the period.
  useEffect(() => {
    let live = true;
    Promise.all([
      supabase.from('catalogue_products').select('name, store, brand, stock, is_active').eq('is_active', true).lte('stock', 3).limit(1000),
      supabase.from('products').select('name, brand, stock, is_active').lte('stock', 3).limit(1000),
    ]).then(([c, w]) => {
      if (!live) return;
      const rows = [...(c.data || []), ...(w.data || []).map((r) => ({ ...r, store: 'wellness' }))];
      setStock(stockWatch(rows));
    }, () => { if (live) setStock({ out: [], low: [] }); });
    return () => { live = false; };
  }, []);

  const saveBrands = () => downloadCsv(`sora-sales-by-brand-${days}-days.csv`, toCsv(brands || [], [
    ['Brand', (r) => r.brand], ['Orders', (r) => r.orders], ['Units', (r) => r.units], ['Takings (INR)', (r) => Math.round(r.revenue * 100) / 100],
  ]));
  return (
    <div>
      <div className="adm__head"><h1>Insights</h1></div>
      <div className="adm-checkrow" role="tablist" style={{ gap: 8, margin: '12px 0' }}>
        {RANGES.map(([d, label]) => <button key={d} type="button" role="tab" aria-selected={days === d} className={`btn btn-sm${days === d ? '' : ' btn-ghost'}`} onClick={() => setDays(d)}>{label}</button>)}
      </div>
      {error && <div className="adm-banner error">{error}</div>}
      <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        <SiteVisitors days={days} />
        <MembershipWaitlist />
        <section style={{ ...box, gridColumn: '1 / -1' }}>
          <h2 style={{ margin: '0 0 4px', fontSize: 16 }}>Orders per day</h2>
          <p className="adm-hint" style={{ margin: '0 0 6px' }}>Paid orders and cash-on-delivery orders not cancelled, by the day they were placed (India time).</p>
          {perDay === null ? <p>Loading…</p> : perDay.length === 0 ? <p className="adm-hint">Could not load orders.</p> : <DayBars rows={perDay} />}
        </section>
        <List title="Top searches" hint="What shoppers typed, and found something." rows={searches?.top ?? null} empty="No searches yet in this period."
          render={(r) => <li key={`${r.store}|${r.q}`}><b>{r.q}</b> <span style={{ color: '#5F6D64' }}>· {STORE[r.store]} · {r.n}×</span></li>} />
        <List title="Searched, nothing found" hint="Demand you are not meeting yet: stock it, or add these words to the right products." rows={searches?.zero ?? null} empty="Nothing went unfound in this period."
          render={(r) => <li key={`${r.store}|${r.q}`}><b>{r.q}</b> <span style={{ color: '#5F6D64' }}>· {STORE[r.store]} · {r.n}×</span></li>} />
        <List title="Best sellers" hint="Units sold in paid orders." rows={sellers} empty="No paid orders in this period."
          render={(r) => <li key={r.name}><b>{r.name}</b> <span style={{ color: '#5F6D64' }}>· {r.units} sold · {money(r.revenue)}</span></li>} />
        <section style={box}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <h2 style={{ margin: '0 0 4px', fontSize: 16 }}>Sales by brand</h2>
            {brands?.length > 0 && <button type="button" className="btn btn-sm btn-ghost" onClick={saveBrands}>Download CSV</button>}
          </div>
          <p className="adm-hint" style={{ margin: '0 0 10px' }}>Paid orders in the period, by the brand of each item: for settling with partners. Takings at the price charged, after discounts.</p>
          {brands === null ? <p>Loading…</p> : brands.length === 0 ? <p className="adm-hint">No paid orders in this period.</p> : (
            <table className="adm-table" style={{ fontSize: 14 }}>
              <thead><tr><th>Brand</th><th>Orders</th><th>Units</th><th>Takings</th></tr></thead>
              <tbody>{brands.map((r) => <tr key={r.brand}><td><b>{r.brand}</b></td><td>{r.orders}</td><td>{r.units}</td><td>{money(r.revenue)}</td></tr>)}</tbody>
            </table>
          )}
        </section>
        <List title="Most viewed" hint="Product pages opened most in the period: once per product, per browser, per day." rows={viewed} empty="No product views recorded in this period yet."
          render={(r) => <li key={`${r.store}/${r.slug}`}><a href={productHref(r.store, r.slug)} target="_blank" rel="noopener noreferrer"><b>{r.name}</b></a> <span style={{ color: '#5F6D64' }}>· {STORE[r.store] || r.store} · {r.n} views</span></li>} />
        {stock && (stock.out.length + stock.low.length) > 0 && (
          <section style={{ ...box, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span className="adm-hint">Out of stock and running low, every store, as a spreadsheet (round 17).</span>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => downloadCsv('sora-stock-watch.csv', stockCsv(stock))}>Download stock CSV</button>
          </section>
        )}
        <section style={box}>
          <h2 style={{ margin: '0 0 4px', fontSize: 16 }}>Photo check</h2>
          <p className="adm-hint" style={{ margin: '0 0 10px' }}>Partners’ pictures live on their own servers and can disappear. This loads every live product’s main picture and lists any that do not open.</p>
          {photos.state === 'idle' && <button type="button" className="btn btn-sm" onClick={runPhotoCheck}>Check product photos</button>}
          {photos.state === 'running' && <p>Checking… {photos.done} of {photos.total || '…'}</p>}
          {photos.state === 'done' && (photos.bad.length === 0 ? <p>All {photos.total} main pictures open. <button type="button" className="btn btn-sm btn-ghost" onClick={runPhotoCheck}>Check again</button></p> : (
            <>
              <p><b>{photos.bad.length}</b> of {photos.total} do not open — replace their pictures in the store catalogue:</p>
              <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }}>{photos.bad.slice(0, 50).map((r) => <li key={`${r.store}/${r.slug}`}><a href={productHref(r.store, r.slug)} target="_blank" rel="noopener noreferrer"><b>{r.name}</b></a> <span style={{ color: '#5F6D64' }}>· {STORE[r.store] || r.store}{r.brand ? ` · ${r.brand}` : ''}</span></li>)}</ol>
            </>
          ))}
        </section>
        <List title={`Out of stock${stock ? ` (${stock.out.length})` : ''}`} hint="Live products with none left: restock them, or hide them from the shop." rows={stock?.out ?? null} empty="Nothing is out of stock."
          render={(r, i) => <li key={`${r.store}|${r.name}|${i}`}><b>{r.name}</b> <span style={{ color: '#5F6D64' }}>· {STORE[r.store] || r.store}{r.brand ? ` · ${r.brand}` : ''}</span></li>} />
        <List title={`Running low${stock ? ` (${stock.low.length})` : ''}`} hint="Live products with 1–3 left, fewest first." rows={stock?.low ?? null} empty="Nothing is running low."
          render={(r, i) => <li key={`${r.store}|${r.name}|${i}`}><b>{r.name}</b> <span style={{ color: '#5F6D64' }}>· {r.stock} left · {STORE[r.store] || r.store}{r.brand ? ` · ${r.brand}` : ''}</span></li>} />
      </div>
    </div>
  );
}
