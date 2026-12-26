import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase.js';
import SentMessages from '../components/SentMessages.jsx';

// ============================================================
// Admin → Notifications (owner, 2026-12-21: "sab ko har chij ki notification milti rhe"). Orders, SORA Points and
// membership changes notify people by themselves (0069). This page is for everything else: an announcement into
// the bell of everyone signed up, every active member, or one tier. Links stay on our own site (start with "/").
// Sent announcements cannot be edited or taken back, so the form shows exactly what people will see first.
// ============================================================
const AUDIENCES = [
  ['everyone', 'Everyone with an account'],
  ['members', 'All active members'],
  ['platinum', 'Platinum members'],
  ['royal', 'Ruby members'],
  ['gold', 'Gold members'],
  ['silver', 'Silver members'],
];
const AUD = Object.fromEntries(AUDIENCES);
const REASONS = { title: 'Add a title (up to 120 characters).', body: 'Keep the message under 400 characters.', link: 'The link must be a page on this site, starting with “/”, like /offers.', audience: 'Pick who gets it.' };
const box = { background: '#fff', border: '1px solid #E5E8E0', borderRadius: 12, padding: 16 };
const fmtDate = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function AdminNotifications() {
  const [f, setF] = useState({ title: '', body: '', link: '', audience: 'everyone' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [list, setList] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const load = () => supabase.rpc('admin_notification_broadcasts').then(({ data, error }) => setList(error ? false : (data || [])), () => setList(false));
  useEffect(() => { load(); }, []);

  async function send() {
    if (!window.confirm(`Send “${f.title.trim()}” to ${AUD[f.audience].toLowerCase()}? It can't be taken back.`)) return;
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.rpc('admin_notification_broadcast', { p_title: f.title, p_body: f.body, p_link: f.link, p_audience: f.audience });
    setBusy(false);
    if (error || !data?.ok) { setMsg(['err', REASONS[data?.reason] || 'Couldn’t send that. Try again.']); return; }
    setMsg(['ok', `Sent to ${data.recipients} ${data.recipients === 1 ? 'person' : 'people'}.`]);
    setF({ title: '', body: '', link: '', audience: f.audience });
    load();
  }

  const linkOk = !f.link.trim() || /^\/(?![/\\])/.test(f.link.trim());
  return (
    <div className="adm-page">
      <h1 style={{ margin: '0 0 4px' }}>Notifications</h1>
      <p className="adm-hint" style={{ margin: '0 0 14px' }}>
        People get a notice in the bell at the top of the site by themselves when an order is confirmed, packed, shipped, delivered or cancelled,
        when SORA Points are added, used, returned or expire, and when their membership is approved, moved, paused, extended or ends.
        Use this page for announcements: a new launch, a sale, a members-only drop. To write to one person, or to a few, with a pop-up,
        go to <Link to="/admin/customers">Customers</Link>, tick them and press Message.
      </p>
      <section style={{ ...box, display: 'grid', gap: 10, maxWidth: 640 }}>
        <label style={{ display: 'grid', gap: 4 }}><b style={{ fontSize: 13 }}>Title</b>
          <input className="input" maxLength={120} value={f.title} onChange={set('title')} placeholder="The Platinum Hour is live" />
        </label>
        <label style={{ display: 'grid', gap: 4 }}><b style={{ fontSize: 13 }}>Message <span style={{ fontWeight: 400, color: '#777' }}>(optional)</span></b>
          <textarea className="input" rows={3} maxLength={400} value={f.body} onChange={set('body')} placeholder="Our best flash prices, for one hour, members only." />
        </label>
        <label style={{ display: 'grid', gap: 4 }}><b style={{ fontSize: 13 }}>Opens <span style={{ fontWeight: 400, color: '#777' }}>(optional page on this site)</span></b>
          <input className="input" maxLength={300} value={f.link} onChange={set('link')} placeholder="/offers" aria-invalid={!linkOk || undefined} />
          {!linkOk && <span className="adm-hint" style={{ color: '#B42318', margin: 0 }}>{REASONS.link}</span>}
        </label>
        <label style={{ display: 'grid', gap: 4 }}><b style={{ fontSize: 13 }}>Who gets it</b>
          <select className="input" value={f.audience} onChange={set('audience')}>
            {AUDIENCES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        {f.title.trim() && (
          <div aria-label="Preview" style={{ background: '#FBF8F1', border: '1px solid rgba(208,142,44,.28)', borderRadius: 12, padding: '12px 14px' }}>
            <div style={{ fontSize: 11, letterSpacing: '.2em', color: '#B4761F', fontWeight: 600, marginBottom: 6 }}>PREVIEW</div>
            <div style={{ fontWeight: 700, fontSize: 14, color: '#14261C' }}>{f.title.trim()}</div>
            {f.body.trim() && <div style={{ fontSize: 13, color: '#4A5A51', marginTop: 3 }}>{f.body.trim()}</div>}
          </div>
        )}
        {msg && <p className="adm-hint" role="status" style={{ margin: 0, color: msg[0] === 'ok' ? '#1F7A3A' : '#B42318' }}>{msg[1]}</p>}
        <div><button type="button" className="btn" disabled={busy || !f.title.trim() || !linkOk} onClick={send}>{busy ? 'Sending…' : 'Send announcement'}</button></div>
      </section>

      <h2 style={{ fontSize: 17, margin: '22px 0 8px' }}>Announcements sent</h2>
      <section style={box}>
        {list === null ? <p className="adm-hint">Loading…</p> : list === false ? <p className="adm-hint">Couldn’t load the list. Refresh to try again.</p>
          : list.length === 0 ? <p className="adm-hint">Nothing sent yet.</p> : (
            <table className="adm-table" style={{ fontSize: 13 }}>
              <thead><tr><th>When</th><th>Title</th><th>To</th><th>Read</th></tr></thead>
              <tbody>{list.map((b) => (
                <tr key={b.id}><td>{fmtDate(b.created_at)}</td><td><b>{b.title}</b>{b.body && <div style={{ color: '#666' }}>{b.body}</div>}{b.link && <div style={{ color: '#666' }}>Opens {b.link}</div>}</td>
                  <td>{AUD[b.audience]}</td><td>{b.read} of {b.recipients}</td></tr>
              ))}</tbody>
            </table>
          )}
      </section>

      <h2 style={{ fontSize: 17, margin: '22px 0 8px' }}>Messages to customers</h2>
      <section style={box}><SentMessages /></section>
    </div>
  );
}
