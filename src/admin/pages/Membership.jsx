import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

// ============================================================
// Admin → Membership (owner, 2026-12-18: "admin mein vo system kaha hai jiss se main approve krunga ki kisko member bnana
// hai"). One page for the whole flow: seats per tier; applications waiting (Select or Reject); selected ones waiting for
// the fee (Activate once it's in: card number, name on the card, joining SORA Points, 3 months); members and their
// points (add or take away, with a reason). Every change goes through admin-only functions in the database.
// ============================================================
const box = { border: '1px solid #E4E8E1', background: '#fff', padding: 14 };
const TIER_NAMES = { silver: 'Silver', gold: 'Gold', platinum: 'Platinum' };

// Membership applications (2026-12-18: limited seats chosen by the owner). Select or reject each one; a full tier takes no
// more selections (the server checks). Contacts are only for telling people about their application.
const EMPTY = { pending: 'No applications waiting.', selected: 'Nobody selected and waiting for the fee.', rejected: 'No rejected applications.' };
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
function Applications({ filter, onCounts }) {
  const [w, setW] = useState(null);
  const [busy, setBusy] = useState(0);
  const [note, setNote] = useState('');
  const [members, setMembers] = useState({});
  const load = () => {
    supabase.rpc('membership_waitlist_admin').then(({ data, error: e }) => setW(e ? false : data), () => setW(false));
    // Which applications are members already (so Activate isn't offered twice).
    supabase.rpc('membership_members_admin').then(({ data }) => setMembers(Object.fromEntries((data || []).filter((m) => m.application_id).map((m) => [m.application_id, m]))), () => {});
  };
  useEffect(() => { load(); }, []);
  async function decide(id, status) {
    setBusy(id); setNote('');
    const { data, error: e } = await supabase.rpc('membership_application_decide', { p_id: id, p_status: status });
    setBusy(0);
    if (e || !data?.ok) { setNote(DECIDE_MSG[data?.reason] || 'Couldn’t save that. Try again.'); return; }
    load();
  }
  const seats = (w && w.seats) || {};
  const all = (w && w.rows) || [];
  useEffect(() => { if (w) onCounts({ seats, pending: all.filter((r) => r.status === 'pending').length, selected: all.filter((r) => r.status === 'selected').length, rejected: all.filter((r) => r.status === 'rejected').length }); }, [w]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = all.filter((r) => r.status === filter);
  return (
    <section style={box}>
      {w === null ? <p>Loading…</p> : w === false ? <p className="adm-hint">Couldn’t load the applications.</p> : (
        <>
          {note && <p className="adm-hint" role="alert" style={{ color: note.startsWith('Activated') ? '#1F7A3A' : '#B42318' }}>{note}</p>}
          {rows.length === 0 && <p className="adm-hint">{EMPTY[filter]}</p>}
          {rows.length > 0 && (
            <table className="adm-table" style={{ fontSize: 13 }}><thead><tr><th>When</th><th>Tier</th><th>Name</th><th>Contact</th><th>Status</th><th /></tr></thead>
              <tbody>{rows.slice(0, 200).map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</td>
                  <td style={{ textTransform: 'capitalize' }}>{r.tier}</td><td>{r.name}</td><td>{r.contact}</td>
                  <td style={{ textTransform: 'capitalize' }}>{r.status}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {r.status !== 'selected' && !members[r.id] && <button type="button" className="btn btn-sm" disabled={busy === r.id} onClick={() => decide(r.id, 'selected')}>Select</button>}{' '}
                    {r.status !== 'rejected' && <button type="button" className="btn btn-sm btn-light" disabled={busy === r.id} onClick={() => decide(r.id, 'rejected')}>Reject</button>}{' '}
                    {r.status !== 'pending' && <button type="button" className="btn btn-sm btn-light" disabled={busy === r.id} onClick={() => decide(r.id, 'pending')}>Undo</button>}{' '}
                    {r.status === 'selected' && (members[r.id] ? <b style={{ color: '#1F7A3A' }}>Member · No. {members[r.id].serial}</b> : <Activate row={r} onDone={(t) => { setNote(t); load(); }} />)}
                  </td>
                </tr>
              ))}</tbody></table>
          )}
        </>
      )}
    </section>
  );
}


const TABS = [['pending', 'Waiting'], ['selected', 'Selected: collect the fee'], ['members', 'Members'], ['rejected', 'Rejected']];

export default function AdminMembership() {
  const [tab, setTab] = useState('pending');
  const [counts, setCounts] = useState(null);
  const [tick] = useState(0);
  const seats = counts?.seats || {};
  const n = { pending: counts?.pending, selected: counts?.selected, rejected: counts?.rejected };
  return (
    <div className="adm-page">
      <h1 style={{ margin: '0 0 4px' }}>Membership</h1>
      <p className="adm-hint" style={{ margin: '0 0 14px' }}>
        How it works: people apply free on /membership. <b>Select</b> the ones you want (or <b>Reject</b>). Collect the fee from a selected person,
        then <b>Activate</b>: they get the next card number, their name on the card and their joining SORA Points, for 3 months.
        A rejected person can apply for another tier, never the same one again. Use contacts only for their application.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 14 }}>
        {['silver', 'gold', 'platinum'].map((t) => (
          <div key={t} style={{ ...box, borderRadius: 10 }}>
            <div style={{ fontSize: 12, letterSpacing: '.12em', textTransform: 'uppercase', color: '#777' }}>{TIER_NAMES[t]}</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{seats[t] ? seats[t].left : '–'} <span style={{ fontSize: 13, fontWeight: 500, color: '#777' }}>of {seats[t] ? seats[t].seats : '–'} seats left</span></div>
          </div>
        ))}
      </div>
      <div role="tablist" aria-label="Membership" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={`btn btn-sm${tab === id ? '' : ' btn-light'}`} onClick={() => setTab(id)}>
            {label}{n[id] != null ? ` (${n[id]})` : ''}
          </button>
        ))}
      </div>
      {tab === 'members'
        ? <section style={box}><Members refreshKey={tick} /></section>
        : <Applications key={tab} filter={tab} onCounts={setCounts} />}
      {tab === 'members' && counts === null && <span hidden><Applications filter="pending" onCounts={setCounts} /></span>}
    </div>
  );
}
