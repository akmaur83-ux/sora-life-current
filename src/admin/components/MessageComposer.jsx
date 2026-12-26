import { useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { NOTICE_PAGES, noticeButton } from '../../lib/notifications.js';

// ============================================================
// Write to one customer, or to the ones picked, from Admin → Customers (owner, 2026-12-26). It lands in their bell and, if ticked,
// pops up once on their next visit. "Ask for their mobile number" puts the box for it inside the pop-up.
// ============================================================
export const TEMPLATES = [
  { id: 'own', label: 'My own message', title: '', body: '', link: '', ask: null },
  { id: 'phone', label: 'Ask for their mobile number', title: 'Hi {name}, please add your mobile number', body: 'We’ll use it only to reach you about your orders and your membership.', link: '/account/profile', ask: 'phone' },
  { id: 'address', label: 'Ask for their delivery address', title: 'Hi {name}, add your delivery address', body: 'Save it once and checkout is quicker next time.', link: '/account/addresses', ask: null },
  { id: 'points', label: 'Remind them of their SORA Points', title: 'Hi {name}, your SORA Points are waiting', body: 'One point takes ₹1 off when you pay online. See what you have in your wallet.', link: '/wallet', ask: null },
];
const REASONS = { title: 'Add a title (up to 100 characters).', body: 'Keep the message under 360 characters.', link: 'The page must be on this site, starting with “/”.', who: 'Pick at least one customer.' };
const people = (n) => `${n} ${n === 1 ? 'customer' : 'customers'}`;

/** Who a template should go to: nobody is asked for a number we have, or told of points they don't have. Pure. */
export const suits = (id, row) => (id === 'phone' ? !row.phone : id === 'points' ? Number(row.points) > 0 : true);

export default function MessageComposer({ rows, onClose, onSent }) {
  const [t, setT] = useState(() => (rows.every((r) => !r.phone) ? TEMPLATES[1] : TEMPLATES[0]));
  const [f, setF] = useState({ title: t.title, body: t.body, link: t.link });
  const [popup, setPopup] = useState(true);
  const [other, setOther] = useState(false);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const pick = (e) => { const n = TEMPLATES.find((x) => x.id === e.target.value); setT(n); setF({ title: n.title, body: n.body, link: n.link }); setOther(false); setSure(false); setMsg(null); };
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setSure(false); setMsg(null); };
  const to = rows.filter((r) => suits(t.id, r));
  const first = (String(to[0]?.name || '').trim().split(/\s+/)[0] || 'there').slice(0, 20);
  const said = (s) => s.trim().replaceAll('{name}', first);
  const linkOk = !f.link.trim() || /^\/(?![/\\])/.test(f.link.trim());

  async function send() {
    if (to.length > 1 && !sure) { setSure(true); return; }
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.rpc('admin_notify_users', { p_users: to.map((r) => r.id), p_title: f.title, p_body: f.body, p_link: f.link, p_popup: popup, p_ask: t.ask });
    setBusy(false); setSure(false);
    if (error || !data?.ok) { setMsg(['err', REASONS[data?.reason] || 'Couldn’t send that. Try again.']); return; }
    setMsg(['ok', [`Sent to ${people(data.sent)}.`, data.has_number ? `${data.has_number} already gave a number.` : '', data.waiting ? `${data.waiting} already asked and yet to see it.` : ''].filter(Boolean).join(' ')]);
    onSent?.();
  }

  const plain = { fontWeight: 400 };
  const lab = { display: 'grid', gap: 4, fontSize: 13, fontWeight: 600 };
  return (
    <section aria-label="Write to customers" style={{ border: '1px solid #D9C48F', background: '#FFFDF8', borderRadius: 12, padding: 16, margin: '10px 0', display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'start' }}>
        <div><b>Message to {rows.length === 1 ? rows[0].name || rows[0].email : people(rows.length)}</b>
          {to.length < rows.length && <div className="adm-hint" style={{ margin: 0 }}>{to.length ? `Goes to ${people(to.length)}. ` : ''}{t.id === 'phone' ? `${rows.length - to.length} already have a number.` : `${rows.length - to.length} have no points.`}</div>}</div>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>Close</button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18 }}>
        <div style={{ flex: '1 1 320px', display: 'grid', gap: 10, alignContent: 'start' }}>
          <label style={lab}>Start from<select className="input" style={plain} value={t.id} onChange={pick}>{TEMPLATES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
          <label style={lab}>Title<input className="input" style={plain} maxLength={100} value={f.title} onChange={set('title')} placeholder="Hi {name}, your order is packed" /></label>
          <label style={lab}>Message (optional)<textarea className="input" style={plain} rows={3} maxLength={360} value={f.body} onChange={set('body')} /></label>
          <p className="adm-hint" style={{ margin: 0 }}>{'{name}'} becomes each person’s first name.</p>
          {!t.ask && (
            <label style={lab}>Button opens
              <select className="input" style={plain} value={other ? 'other' : f.link} onChange={(e) => { const v = e.target.value; setOther(v === 'other'); setF({ ...f, link: v === 'other' ? '/' : v }); setSure(false); }}>
                <option value="">Nothing, just a message</option>
                {NOTICE_PAGES.map(([p, name]) => <option key={p} value={p}>{name}</option>)}
                <option value="other">Another page on the site…</option>
              </select>
              {other && <input className="input" style={plain} maxLength={300} value={f.link} onChange={set('link')} aria-label="Page on this site" placeholder="/product/…" aria-invalid={!linkOk || undefined} />}
              {!linkOk && <span style={{ color: '#B42318', fontWeight: 400 }}>{REASONS.link}</span>}
            </label>
          )}
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}><input type="checkbox" checked={popup || Boolean(t.ask)} disabled={Boolean(t.ask)} onChange={(e) => setPopup(e.target.checked)} /> Pop up on their screen, once. It’s always in their bell too.</label>
        </div>
        <div style={{ flex: '0 1 290px' }}>
          <div className="adm-hint" style={{ margin: '0 0 6px' }}>What {to.length ? first === 'there' ? 'they' : first : 'they'} will see</div>
          <div style={{ border: '1px solid #E3C890', borderRadius: 18, padding: '18px 16px', textAlign: 'center', background: '#fff' }}>
            <div style={{ font: "600 19px/1.25 'Playfair Display', Georgia, serif", overflowWrap: 'anywhere' }}>{said(f.title) || 'Your title'}</div>
            {f.body.trim() && <p style={{ margin: '8px 0 0', fontSize: 13.5, color: '#42524A', overflowWrap: 'anywhere' }}>{said(f.body)}</p>}
            {t.ask && <div style={{ marginTop: 12, padding: 10, border: '1px solid #CDBD96', borderRadius: 10, textAlign: 'left', color: '#8A8A80', fontSize: 14 }}>+91 &nbsp;Mobile number</div>}
            <div style={{ marginTop: 12, padding: 10, borderRadius: 999, background: '#1E3A2F', color: '#FBF3DF', fontWeight: 600, fontSize: 14 }}>{t.ask ? 'Save my number' : f.link.trim() ? noticeButton(f.link.trim()) : 'Got it'}</div>
          </div>
        </div>
      </div>
      {msg && <p className="adm-hint" role="status" style={{ margin: 0, color: msg[0] === 'ok' ? '#1F7A3A' : '#B42318' }}>{msg[1]}</p>}
      <div><button type="button" className="btn" disabled={busy || !to.length || !f.title.trim() || !linkOk || msg?.[0] === 'ok'} onClick={send}>
        {busy ? 'Sending…' : msg?.[0] === 'ok' ? 'Sent' : sure ? `Yes, send to ${people(to.length)}` : to.length === 1 ? 'Send message' : `Send to ${people(to.length)}`}</button></div>
    </section>
  );
}
