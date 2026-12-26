import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import MessageComposer from '../components/MessageComposer.jsx';
import SentMessages from '../components/SentMessages.jsx';
import PasswordHelp from '../components/PasswordHelp.jsx';
import { toCsv, downloadCsv } from '../lib/csv.js';

// ============================================================
// Admin → Customers (owner, 2026-12-19: "admin mein yeh system bnao ki jo bhi account ho unsab ki details sab waha
// show ho taki record rhe"). Every account on the site, newest first: who, how to reach them, where, when they
// joined and last signed in, orders and money paid, membership, SORA Points, creator code, wishlist, newsletter.
// Search, filters, a CSV download, and one customer in full (addresses, orders, points history).
// Read-only: 0065's admin_customers / admin_customer_detail, which answer only an admin. Two things act from here: a message
// to one customer or the ticked ones (MessageComposer.jsx, 0089), and a button that emails the customer their own
// password reset link (2026-12-26); passwords themselves are stored scrambled one-way, so nobody can show them, here or anywhere.
// ============================================================
export const FILTERS = [
  ['all', 'All'], ['orders', 'Ordered'], ['none', 'No orders yet'], ['members', 'Members'],
  ['creators', 'Creators'], ['phone', 'Has phone'], ['nophone', 'No mobile number'], ['emailok', 'Said yes to emails'], ['newsletter', 'Newsletter'], ['new7', 'Joined this week'],
];

/** Rows that match the search words and the filter. Pure. */
export function filterCustomers(rows, q = '', filter = 'all', now = Date.now()) {
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
  return (Array.isArray(rows) ? rows : []).filter((r) => {
    const hay = [r.email, r.name, r.phone, r.city, r.state, r.pin, r.creator_code, r.membership].filter(Boolean).join(' ').toLowerCase();
    if (words.some((w) => !hay.includes(w))) return false;
    switch (filter) {
      case 'orders': return Number(r.orders) > 0;
      case 'none': return !Number(r.orders);
      case 'members': return Boolean(r.membership);
      case 'creators': return Boolean(r.creator_code);
      case 'phone': return Boolean(r.phone);
      case 'nophone': return !r.phone;
      case 'newsletter': return Boolean(r.newsletter);
      case 'emailok': return r.email_ok === true;
      case 'new7': return now - Date.parse(r.created_at) < 7 * 86400000;
      default: return true;
    }
  });
}

const when = (iso, time = false) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', ...(time ? { hour: 'numeric', minute: '2-digit' } : {}) }) : '—');
const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const waHref = (p) => { const d = String(p || '').replace(/\D/g, ''); return d ? `https://wa.me/${d.length === 10 ? `91${d}` : d}` : null; };
const box = { border: '1px solid #E4E8E1', background: '#fff', padding: 14 };
const KIND = { join: 'Joined', bonus: 'Bonus', adjust: 'Adjusted', redeem: 'Used on an order', refund: 'Returned', expire: 'Expired', decor: 'Spent on their SORA store', mission: 'A week with Chirpy', chirpy: 'Spent on Chirpy' };

function Detail({ row, refresh }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    supabase.rpc('admin_customer_detail', { p_user: row.id }).then(({ data, error }) => {
      if (!live) return; if (error) setErr(error.message); else setD(data || {});
    });
    return () => { live = false; };
  }, [row.id]);
  if (err) return <div className="adm-banner error">{err}</div>;
  if (!d) return <p className="adm-hint">Loading…</p>;
  const addresses = d.addresses || []; const orders = d.orders || []; const points = d.points || [];
  return (
    <div style={{ display: 'grid', gap: 12, marginTop: 10 }}>
      <section>
        <h3 style={{ margin: '0 0 6px', fontSize: 14 }}>Addresses ({addresses.length})</h3>
        {addresses.length === 0 ? <p className="adm-hint">None saved.</p> : addresses.map((a) => (
          <p key={a.id} style={{ margin: '0 0 6px' }}>
            {a.is_default && <span className="badge badge-soft">Default</span>} <b>{[a.first_name, a.last_name].filter(Boolean).join(' ')}</b>{a.phone ? ` · ${a.phone}` : ''}<br />
            <span style={{ color: '#5F6D64' }}>{[a.address, a.apartment, a.landmark, a.city, a.state, a.pin].filter(Boolean).join(', ')}</span>
          </p>
        ))}
      </section>
      <section>
        <h3 style={{ margin: '0 0 6px', fontSize: 14 }}>Orders ({orders.length})</h3>
        {orders.length === 0 ? <p className="adm-hint">No orders yet.</p> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="adm-table"><thead><tr><th>Order</th><th>Date</th><th>Amount</th><th>Payment</th><th>Status</th><th>Items</th><th>Points</th></tr></thead>
              <tbody>{orders.map((o) => (
                <tr key={o.order_number}><td>{o.order_number}</td><td>{when(o.created_at, true)}</td><td>{rupees(o.amount)}</td>
                  <td>{o.payment_method === 'cod' ? 'COD' : 'Online'} · {o.payment_status}</td><td>{o.fulfillment_status || '—'}</td><td>{o.items}</td><td>{o.points || '—'}</td></tr>
              ))}</tbody></table>
          </div>
        )}
      </section>
      <section>
        <h3 style={{ margin: '0 0 6px', fontSize: 14 }}>Messages to them</h3>
        <SentMessages user={row.id} refresh={refresh} />
      </section>
      <section>
        <h3 style={{ margin: '0 0 6px', fontSize: 14 }}>SORA Points history ({points.length})</h3>
        {points.length === 0 ? <p className="adm-hint">No points yet.</p> : points.map((p, i) => (
          <p key={i} style={{ margin: '0 0 4px' }}><b style={{ color: p.delta > 0 ? '#1F7A3A' : '#9A3412' }}>{p.delta > 0 ? '+' : '−'}{Math.abs(p.delta).toLocaleString('en-IN')}</b> {KIND[p.kind] || p.kind}{p.note ? ` · ${p.note}` : ''} <span className="adm-hint">{when(p.created_at)}</span></p>
        ))}
      </section>
    </div>
  );
}

/** Admin → Customers → "Send test emails": every customer email design, sent to the signed-in admin only. */
function TestEmails() {
  const [state, setState] = useState('');
  const run = async () => {
    setState('Sending…');
    try {
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) { setState('Sign in again first.'); return; }
      const r = await fetch('/api/email/test', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}' });
      const j = await r.json().catch(() => ({}));
      setState(r.ok && j.ok ? `Sent ${j.sent} test emails to ${j.to}. Check your inbox.` : (j.error || 'Could not send right now.'));
    } catch { setState('Could not send right now.'); }
  };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <button type="button" className="btn btn-sm btn-ghost" onClick={run} disabled={state === 'Sending…'}>Send test emails to me</button>
      {state && <span className="adm-hint" role="status">{state}</span>}
    </span>
  );
}

export default function Customers() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(null);
  const [picked, setPicked] = useState([]);   // ticked customers
  const [writing, setWriting] = useState(null); // whose card the message box is on: an id, or 'many'
  const [sent, setSent] = useState(0);
  const tick = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  useEffect(() => {
    let live = true;
    supabase.rpc('admin_customers').then(({ data, error: e }) => {
      if (!live) return; if (e) { setError(e.message); setRows([]); } else setRows(Array.isArray(data) ? data : []);
    });
    return () => { live = false; };
  }, []);
  const shown = useMemo(() => filterCustomers(rows, q, filter), [rows, q, filter]);
  const all = rows || [];
  const chosen = all.filter((r) => picked.includes(r.id));
  const tiles = [
    ['Accounts', all.length], ['Ordered', all.filter((r) => Number(r.orders) > 0).length],
    ['Paid online', rupees(all.reduce((n, r) => n + (Number(r.paid_rupees) || 0), 0))], ['Members', all.filter((r) => r.membership).length],
    ['Creators', all.filter((r) => r.creator_code).length], ['Said yes to emails', all.filter((r) => r.email_ok === true).length], ['Joined this week', filterCustomers(all, '', 'new7').length],
  ];
  const save = () => downloadCsv('sora-customers.csv', toCsv(shown, [
    ['Email', (r) => r.email], ['Name', (r) => r.name], ['Phone', (r) => r.phone], ['City', (r) => r.city], ['State', (r) => r.state], ['PIN', (r) => r.pin],
    ['Signed up with', (r) => r.provider], ['Joined', (r) => String(r.created_at || '').slice(0, 10)], ['Last sign-in', (r) => String(r.last_sign_in_at || '').slice(0, 10)],
    ['Email confirmed', (r) => (r.email_confirmed ? 'Yes' : 'No')], ['Orders', (r) => Number(r.orders) || 0], ['Placed (paid or COD)', (r) => Number(r.placed) || 0],
    ['Paid online (₹)', (r) => Number(r.paid_rupees) || 0], ['Last order', (r) => String(r.last_order || '').slice(0, 10)],
    ['Membership', (r) => r.membership], ['Membership status', (r) => r.membership_status], ['Membership ends', (r) => String(r.membership_ends || '').slice(0, 10)],
    ['SORA Points', (r) => Number(r.points) || 0], ['Creator code', (r) => r.creator_code], ['Creator status', (r) => r.creator_status],
    ['Wishlist items', (r) => Number(r.wishlist) || 0], ['Emails OK', (r) => (r.email_ok === true ? 'Yes' : r.email_ok === false ? 'No' : 'Not asked')], ['Newsletter', (r) => (r.newsletter ? 'Yes' : 'No')],
  ]));
  return (
    <div>
      <div className="adm__head">
        <div><h1>Customers</h1><p>{rows === null ? 'Loading…' : `${all.length} accounts · every account on the site, newest first`}</p></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <TestEmails />
          {shown.length > 0 && <button type="button" className="btn btn-sm btn-ghost" onClick={save}>Download CSV</button>}
        </div>
      </div>
      {error && <div className="adm-banner error">{error}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 10, margin: '12px 0' }}>
        {tiles.map(([label, n]) => <div key={label} style={box}><div className="adm-hint">{label}</div><b style={{ fontSize: 22 }}>{n}</b></div>)}
      </div>
      <div className="adm-checkrow" style={{ gap: 8, margin: '12px 0', flexWrap: 'wrap' }}>
        <input className="input" style={{ maxWidth: 320 }} type="search" placeholder="Search email, name, phone, city, code…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search customers" />
        {FILTERS.map(([k, label]) => (
          <button key={k} type="button" className={`btn btn-sm${filter === k ? '' : ' btn-ghost'}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
        ))}
      </div>
      <p className="adm-hint" style={{ margin: '0 0 10px' }}>Forgot a password? Press “Send reset link” on their card: they get an email and choose a new one. Passwords are stored scrambled, so nobody can read them. Private customer data. Phone and city come from the customer’s saved address when the account has none. Message only people who agreed to hear from you.</p>
      {shown.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '0 0 10px' }}>
          <button type="button" className="btn btn-sm" aria-expanded={writing === 'many'} onClick={() => setWriting(writing === 'many' ? null : 'many')}>{chosen.length ? `Message the ${chosen.length} ticked` : `Message all ${shown.length} shown`}</button>
          {chosen.length > 0 && <button type="button" className="btn btn-sm btn-ghost" onClick={() => setPicked([])}>Untick all</button>}
        </div>
      )}
      {writing === 'many' && shown.length > 0 && <MessageComposer key={(chosen.length ? chosen : shown).map((r) => r.id).join()} rows={chosen.length ? chosen : shown} onClose={() => setWriting(null)} onSent={() => setSent((n) => n + 1)} />}
      {rows === null ? <p>Loading…</p> : shown.length === 0 ? <div className="adm-empty">No account matches.</div> : (
        <div style={{ display: 'grid', gap: 10 }}>
          {shown.map((r) => (
            <article key={r.id} style={box}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <input type="checkbox" checked={picked.includes(r.id)} onChange={() => tick(r.id)} aria-label={`Tick ${r.name || r.email}`} style={{ marginRight: 8, width: 17, height: 17, verticalAlign: '-3px' }} />
                  <b>{r.name || r.email}</b>{r.name ? <span style={{ color: '#5F6D64' }}> · {r.email}</span> : null}
                  {r.membership && <> <span className="badge badge-soft">{r.membership}{r.membership_status && r.membership_status !== 'active' ? ` · ${r.membership_status}` : ''}</span></>}
                  {r.creator_code && <> <span className="badge badge-soft">Creator {r.creator_code}</span></>}
                  {r.email_ok === true && <> <span className="badge badge-soft">Emails: yes</span></>}
                  {r.email_ok === false && <> <span className="badge badge-soft">Emails: no</span></>}
                  {r.newsletter && <> <span className="badge badge-soft">Newsletter</span></>}
                  {!r.email_confirmed && <> <span className="badge badge-soft">Email not confirmed</span></>}
                </div>
                <span className="adm-hint">Joined {when(r.created_at, true)}</span>
              </div>
              <p style={{ margin: '6px 0', color: '#3A4540' }}>
                {[r.phone, [r.city, r.state, r.pin].filter(Boolean).join(', ')].filter(Boolean).join(' · ') || 'No phone or address yet'}
                {' · '}Signed up with {r.provider}{' · '}Last sign-in {when(r.last_sign_in_at, true)}
              </p>
              <p style={{ margin: '0 0 8px' }}>
                <b>{Number(r.orders) || 0}</b> orders{Number(r.orders) ? ` (${Number(r.placed) || 0} placed, ${rupees(r.paid_rupees)} paid online, last ${when(r.last_order)})` : ''}
                {' · '}<b>{(Number(r.points) || 0).toLocaleString('en-IN')}</b> SORA Points{' · '}<b>{Number(r.wishlist) || 0}</b> in wishlist
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                {r.phone && <a className="btn btn-sm btn-ghost" href={`tel:${r.phone}`}>Call</a>}
                {waHref(r.phone) && <a className="btn btn-sm btn-ghost" href={waHref(r.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
                {r.email && <a className="btn btn-sm btn-ghost" href={`mailto:${r.email}`}>Email</a>}
                <button type="button" className="btn btn-sm btn-ghost" aria-expanded={writing === r.id} onClick={() => setWriting(writing === r.id ? null : r.id)}>Message on site</button>
                {r.email && <PasswordHelp row={r} />}
                <span style={{ flex: 1 }} />
                <button type="button" className="btn btn-sm" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? 'Hide details' : 'Full details'}</button>
              </div>
              {writing === r.id && <MessageComposer rows={[r]} onClose={() => setWriting(null)} onSent={() => setSent((n) => n + 1)} />}
              {open === r.id && <Detail row={r} refresh={sent} />}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
