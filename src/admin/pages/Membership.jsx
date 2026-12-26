import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { WELCOME_TIERS } from '../../lib/notifications.js';
import Reach from '../components/Reach.jsx';

// ============================================================
// Admin → Membership (owner, 2026-12-18: "admin mein vo system kaha hai jiss se main approve krunga ki kisko member bnana
// hai"). One page for the whole flow: seats per tier; applications waiting (Select or Reject); selected ones waiting for
// the fee (Activate once it's in: card number, name on the card, joining SORA Points, 3 months); members, each with a
// Manage panel (0061: suspend, reactivate, cancel, extend, end date, tier, card name, note, points, history). Every change goes through admin-only functions in the database.
// ============================================================
const box = { border: '1px solid #E4E8E1', background: '#fff', padding: 14 };
const TIER_NAMES = { silver: 'Silver', gold: 'Gold', platinum: 'Platinum', royal: 'Ruby' };

// Membership applications (2026-12-18: limited seats chosen by the owner). Select or reject each one; a full tier takes no
// more selections (the server checks). Contacts are only for telling people about their application.
const EMPTY = { pending: 'No applications waiting.', selected: 'Nobody selected and waiting for the fee.', rejected: 'No rejected applications.' };
const DECIDE_MSG = { full: 'That tier is full.', pending: 'This person already has another application waiting.', missing: 'That application is gone.',
  not_selected: 'Select the application first.', no_account: 'No SORA account with that email or mobile. Ask them to sign up on the site, then enter what they signed up with.',
  already: 'That account is already a member.', member: 'This application is a live member — manage it in the Members tab.', same: 'Nothing to change.', cancelled: 'This membership is cancelled. Reactivate it first.', months: 'Pick 1 to 12 months.', date: 'Pick an end date after they joined.', tier: 'Pick a tier.', name: 'Name on the card: 1 to 26 characters.', amount: 'Enter a number of points.', note: 'Add a short reason.', negative: 'That would take the balance below zero.' };

// Activate (2026-12-18): once the owner has the fee for a SELECTED application, this makes the member — the next serial in
// the tier, the name on the card, and the tier's joining SORA Points.
function Activate({ row, onDone }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(row.contact);
  const [cardName, setCardName] = useState(row.name || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!open) return <button type="button" className="btn btn-sm" onClick={() => setOpen(true)}>Activate…</button>;
  async function go() {
    setBusy(true); setMsg('');
    const { data, error: e } = await supabase.rpc('membership_activate', { p_application_id: row.id, p_email: row.has_account ? null : email.trim() || null, p_card_name: cardName.trim() || null });
    setBusy(false);
    if (e || !data?.ok) { setMsg(DECIDE_MSG[data?.reason] || 'Couldn’t activate. Try again.'); return; }
    setOpen(false); onDone(`Activated: ${row.tier} No. ${data.serial}, ${data.points} SORA Points.`);
  }
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
      {/* Asked only when the site can't tell whose card it is (an old application made without signing in). */}
      {!row.has_account && <input className="input" style={{ width: 210 }} placeholder="Email or mobile they signed up with" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Account email or mobile" />}
      <input className="input" style={{ width: 150 }} placeholder="Name on the card" maxLength={26} value={cardName} onChange={(e) => setCardName(e.target.value)} aria-label="Name on the card" />
      <button type="button" className="btn btn-sm" disabled={busy} onClick={go}>{busy ? 'Activating…' : 'Fee received: activate'}</button>
      <button type="button" className="btn btn-sm btn-light" onClick={() => setOpen(false)}>Cancel</button>
      {msg && <span className="adm-hint" style={{ color: '#B42318' }}>{msg}</span>}
    </span>
  );
}

// Members (2026-12-18, 0061: "sabki membership humare control mein rhe"). Each member opens a panel with every control:
// suspend / reactivate, cancel (optionally clearing their points), extend or set the end date, move tier, rename the card,
// a private note, SORA Points add or take away with a reason, and their points history. "Add a member" makes someone a
// member straight from their account email. Every change runs in an admin-only database function.
const STATUS_STYLE = { active: ['Active', '#1F7A3A', '#E9F6EC'], suspended: ['Suspended', '#9A6700', '#FFF6DA'], cancelled: ['Cancelled', '#B42318', '#FDECEA'] };
const fmtDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const daysLeft = (d) => Math.ceil((new Date(d) - Date.now()) / 86400000);

function StatusChip({ m }) {
  const expired = m.status === 'active' && daysLeft(m.expires_at) <= 0;
  const [label, color, bg] = expired ? ['Expired', '#59616B', '#EEF0F2'] : STATUS_STYLE[m.status] || STATUS_STYLE.active;
  return <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, color, background: bg }}>{label}</span>;
}

function AddMember({ onDone }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ email: '', tier: 'silver', name: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!open) return <button type="button" className="btn btn-sm" onClick={() => setOpen(true)}>+ Add a member</button>;
  async function go() {
    setBusy(true); setMsg('');
    const { data, error: e } = await supabase.rpc('membership_add_member', { p_email: f.email.trim(), p_tier: f.tier, p_card_name: f.name.trim() });
    setBusy(false);
    if (e || !data?.ok) { setMsg(DECIDE_MSG[data?.reason] || 'Couldn’t add. Try again.'); return; }
    setOpen(false); setF({ email: '', tier: 'silver', name: '' });
    onDone(`Added: ${TIER_NAMES[f.tier]} No. ${data.serial}, ${data.points} SORA Points.`);
  }
  return (
    <div style={{ ...box, borderRadius: 10, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      <b style={{ width: '100%' }}>Add a member directly</b>
      <span className="adm-hint" style={{ width: '100%', margin: 0 }}>For someone you’ve already taken the fee from. They need a SORA account; use the email or mobile number they sign in with.</span>
      <input className="input" style={{ width: 220 }} placeholder="Email or mobile they sign in with" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} aria-label="Account email" />
      <select className="input" style={{ width: 130 }} value={f.tier} onChange={(e) => setF({ ...f, tier: e.target.value })} aria-label="Tier">
        {Object.entries(TIER_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <input className="input" style={{ width: 170 }} placeholder="Name on the card" maxLength={26} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Name on the card" />
      <button type="button" className="btn btn-sm" disabled={busy || !f.email.trim() || !f.name.trim()} onClick={go}>{busy ? 'Adding…' : 'Add member'}</button>
      <button type="button" className="btn btn-sm btn-light" onClick={() => setOpen(false)}>Cancel</button>
      {msg && <span className="adm-hint" style={{ color: '#B42318', margin: 0 }}>{msg}</span>}
    </div>
  );
}

function MemberPanel({ m, onChanged }) {
  const [v, setV] = useState({ reason: '', months: '1', date: '', tier: m.tier, name: m.card_name, note: m.admin_note || '', delta: '', pnote: '', clear: false });
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);
  const [hist, setHist] = useState(null);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  useEffect(() => { supabase.rpc('membership_member_history_admin', { p_user: m.user_id }).then(({ data }) => setHist(data || []), () => setHist([])); }, [m.user_id, m.points]);
  async function act(action, value, note, done) {
    setBusy(action); setMsg(null);
    const { data, error: e } = await supabase.rpc('membership_member_manage', { p_user: m.user_id, p_action: action, p_value: value ?? null, p_note: note ?? null });
    setBusy('');
    if (e || !data?.ok) { setMsg(['err', DECIDE_MSG[data?.reason] || 'Couldn’t save that. Try again.']); return; }
    setMsg(['ok', done]); onChanged();
  }
  async function points() {
    const delta = Math.trunc(Number(v.delta || 0));
    setBusy('points'); setMsg(null);
    const { data, error: e } = await supabase.rpc('sora_points_adjust', { p_user: m.user_id, p_delta: delta, p_note: v.pnote });
    setBusy('');
    if (e || !data?.ok) { setMsg(['err', DECIDE_MSG[data?.reason] || 'Couldn’t change the points.']); return; }
    setV({ ...v, delta: '', pnote: '' }); setMsg(['ok', `${data.balance} SORA Points now.`]); onChanged();
  }
  async function replay() {
    setBusy('film'); setMsg(null);
    const { data, error: e } = await supabase.rpc('admin_membership_welcome_replay', { p_user: m.user_id });
    setBusy('');
    if (e || !data?.ok) { setMsg(['err', 'Couldn’t queue the welcome film. Try again.']); return; }
    setMsg(['ok', 'Done: the welcome film plays the next time they open the site.']);
  }
  const live = m.status !== 'cancelled';
  const row = { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '10px 0', borderTop: '1px solid #EEF0EA' };
  const lab = { width: 150, fontWeight: 600, fontSize: 13 };
  return (
    <div style={{ padding: '4px 12px 12px', background: '#FAFBF8' }}>
      {msg && <p className="adm-hint" role="status" style={{ color: msg[0] === 'ok' ? '#1F7A3A' : '#B42318' }}>{msg[1]}</p>}
      {m.status_note && <p className="adm-hint" style={{ margin: '8px 0' }}>Last status change{m.status_changed_at ? ` (${fmtDate(m.status_changed_at)})` : ''}: {m.status_note}</p>}
      {m.status === 'active' && (
        <div style={row}><span style={lab}>Suspend</span>
          <input className="input" style={{ width: 260 }} placeholder="Reason (they won’t see this)" value={v.reason} onChange={set('reason')} aria-label="Reason to suspend" />
          <button type="button" className="btn btn-sm btn-light" disabled={busy === 'suspend'} onClick={() => act('suspend', null, v.reason, 'Suspended. Their card shows as paused until you reactivate it.')}>Suspend</button>
          <span className="adm-hint" style={{ margin: 0 }}>Card and benefits paused; points stay.</span>
        </div>
      )}
      {m.status !== 'active' && (
        <div style={row}><span style={lab}>Reactivate</span>
          <button type="button" className="btn btn-sm" disabled={busy === 'reactivate'} onClick={() => act('reactivate', null, null, 'Active again.')}>Reactivate</button>
          {m.status === 'cancelled' && <span className="adm-hint" style={{ margin: 0 }}>Needs a free seat; keeps their old card number if it’s still free.</span>}
        </div>
      )}
      {live && (
        <>
          <div style={row}><span style={lab}>Extend</span>
            <select className="input" style={{ width: 120 }} value={v.months} onChange={set('months')} aria-label="Months to add">
              {[1, 2, 3, 6, 12].map((n) => <option key={n} value={n}>{n} month{n > 1 ? 's' : ''}</option>)}
            </select>
            <button type="button" className="btn btn-sm" disabled={busy === 'extend'} onClick={() => act('extend', v.months, null, `Extended by ${v.months} month(s).`)}>Add time</button>
            <span style={{ width: 16 }} />
            <input className="input" type="date" style={{ width: 160 }} value={v.date} onChange={set('date')} aria-label="New end date" />
            <button type="button" className="btn btn-sm btn-light" disabled={!v.date || busy === 'expires'} onClick={() => act('expires', v.date, null, 'End date changed.')}>Set end date</button>
          </div>
          <div style={row}><span style={lab}>Move tier</span>
            <select className="input" style={{ width: 130 }} value={v.tier} onChange={set('tier')} aria-label="New tier">
              {Object.entries(TIER_NAMES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
            <button type="button" className="btn btn-sm btn-light" disabled={v.tier === m.tier || busy === 'tier'} onClick={() => act('tier', v.tier, null, `Moved to ${TIER_NAMES[v.tier]}: next free card number given.`)}>Move</button>
            <span className="adm-hint" style={{ margin: 0 }}>Points don’t change on their own; add the difference below if you want.</span>
          </div>
          <div style={row}><span style={lab}>Name on the card</span>
            <input className="input" style={{ width: 200 }} maxLength={26} value={v.name} onChange={set('name')} aria-label="Name on the card" />
            <button type="button" className="btn btn-sm btn-light" disabled={!v.name.trim() || v.name === m.card_name || busy === 'rename'} onClick={() => act('rename', v.name, null, 'Card name saved.')}>Save name</button>
          </div>
          <div style={row}><span style={lab}>SORA Points</span>
            <input className="input" style={{ width: 90 }} inputMode="numeric" placeholder="+400 / -100" value={v.delta} onChange={set('delta')} aria-label="Points to add (negative to take away)" />
            <input className="input" style={{ width: 220 }} placeholder="Reason (birthday, festival, correction…)" value={v.pnote} onChange={set('pnote')} aria-label="Reason for points" />
            <button type="button" className="btn btn-sm" disabled={!v.delta || busy === 'points'} onClick={points}>Save points</button>
          </div>
        </>
      )}
      {m.status === 'active' && WELCOME_TIERS.includes(m.tier) && (
        <div style={row}><span style={lab}>Welcome film</span>
          <span className="adm-hint" style={{ margin: 0 }}>Plays once when they next open the site (also after you approve or move them up).</span>
          <button type="button" className="btn btn-sm btn-light" disabled={busy === 'film'} onClick={replay}>Play it again on their next visit</button>
        </div>
      )}
      <div style={row}><span style={lab}>Private note</span>
        <input className="input" style={{ width: 320 }} maxLength={500} placeholder="Only admins see this" value={v.note} onChange={set('note')} aria-label="Private note" />
        <button type="button" className="btn btn-sm btn-light" disabled={busy === 'note'} onClick={() => act('note', v.note, null, 'Note saved.')}>Save note</button>
      </div>
      {live && (
        <div style={{ ...row, background: '#FFF7F6', margin: '4px -12px 0', padding: '10px 12px' }}><span style={{ ...lab, color: '#B42318' }}>Cancel membership</span>
          <input className="input" style={{ width: 240 }} placeholder="Reason (required)" value={v.reason} onChange={set('reason')} aria-label="Reason to cancel" />
          <label style={{ fontSize: 13, display: 'inline-flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={v.clear} onChange={set('clear')} />Also clear their {m.points} points</label>
          <button type="button" className="btn btn-sm btn-light" style={{ color: '#B42318' }} disabled={busy === 'cancel'}
            onClick={() => { if (window.confirm(`Cancel ${m.card_name}'s ${TIER_NAMES[m.tier]} membership? Their seat and card number become free.`)) act('cancel', v.clear ? 'clear_points' : null, v.reason, 'Cancelled. The seat is free again.'); }}>Cancel membership</button>
        </div>
      )}
      <div style={{ ...row, display: 'block' }}><span style={lab}>Points history</span>
        {hist === null ? <p className="adm-hint">Loading…</p> : hist.length === 0 ? <p className="adm-hint">No points yet.</p> : (
          <table className="adm-table" style={{ fontSize: 12.5, marginTop: 6 }}><tbody>{hist.slice(0, 20).map((h, i) => (
            <tr key={i}><td>{fmtDate(h.created_at)}</td><td style={{ color: h.delta > 0 ? '#1F7A3A' : '#B42318', fontWeight: 700 }}>{h.delta > 0 ? '+' : ''}{h.delta}</td><td>{h.kind}</td><td>{h.note}</td></tr>
          ))}</tbody></table>
        )}
      </div>
    </div>
  );
}

function Members({ refreshKey, onNote }) {
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  const [q, setQ] = useState('');
  const [show, setShow] = useState('live');
  const [note, setNote] = useState('');
  const load = () => supabase.rpc('membership_members_admin').then(({ data, error: e }) => setList(e ? false : (data || [])), () => setList(false));
  useEffect(() => { load(); }, [refreshKey]);
  const shown = (list || []).filter((m) => (show === 'all' || (show === 'live' ? m.status !== 'cancelled' : m.status === show))
    && (!q || `${m.card_name} ${m.email} ${m.phone || ''} ${m.tier} ${m.serial}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 10 }}>
        <AddMember onDone={(t) => { setNote(t); load(); onNote && onNote(); }} />
        <input className="input" style={{ width: 220 }} placeholder="Search name, mobile, email, card no." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search members" />
        <select className="input" style={{ width: 150 }} value={show} onChange={(e) => setShow(e.target.value)} aria-label="Show">
          <option value="live">Active + suspended</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="cancelled">Cancelled</option><option value="all">Everyone</option>
        </select>
      </div>
      {note && <p className="adm-hint" role="status" style={{ color: '#1F7A3A' }}>{note}</p>}
      {list === null ? <p>Loading members…</p> : list === false ? <p className="adm-hint">Couldn’t load members.</p> : shown.length === 0 ? (
        <p className="adm-hint">{list.length === 0 ? 'No members yet. Select an application, collect the fee, then Activate — or Add a member.' : 'Nobody matches.'}</p>
      ) : (
        <table className="adm-table" style={{ fontSize: 13 }}><thead><tr><th>Card</th><th>Name on card</th><th>Mobile</th><th>Account</th><th>Status</th><th>Points</th><th>Valid till</th><th /></tr></thead>
          <tbody>{shown.map((m) => [
            <tr key={m.user_id}>
              <td style={{ textTransform: 'capitalize' }}>{TIER_NAMES[m.tier] || m.tier} No. {m.serial}</td><td>{m.card_name}</td><td><Reach phone={m.phone} /></td><td>{m.email}</td><td><StatusChip m={m} /></td><td><b>{m.points}</b></td>
              <td>{fmtDate(m.expires_at)}{m.status === 'active' && daysLeft(m.expires_at) > 0 && daysLeft(m.expires_at) <= 14 && <span style={{ color: '#9A6700' }}> · {daysLeft(m.expires_at)}d left</span>}</td>
              <td><button type="button" className="btn btn-sm" aria-expanded={open === m.user_id} onClick={() => setOpen(open === m.user_id ? null : m.user_id)}>{open === m.user_id ? 'Close' : 'Manage'}</button></td>
            </tr>,
            open === m.user_id && <tr key={`${m.user_id}-p`}><td colSpan={8} style={{ padding: 0 }}><MemberPanel m={m} onChanged={load} /></td></tr>,
          ])}</tbody></table>
      )}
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
    supabase.rpc('membership_members_admin').then(({ data }) => setMembers(Object.fromEntries((data || []).filter((m) => m.application_id && m.status !== 'cancelled').map((m) => [m.application_id, m]))), () => {});
  };
  useEffect(() => { load(); }, []);
  async function decide(id, status) {
    setBusy(id); setNote('');
    const { data, error: e } = await supabase.rpc('membership_application_decide', { p_id: id, p_status: status });
    setBusy(0);
    if (e || !data?.ok) { setNote(DECIDE_MSG[data?.reason] || 'Couldn’t save that. Try again.'); return; }
    load();
  }
  async function remove(r) {
    if (!window.confirm(`Delete ${r.name}'s ${TIER_NAMES[r.tier]} application? This can’t be undone.`)) return;
    setBusy(r.id); setNote('');
    const { data, error: e } = await supabase.rpc('membership_application_delete', { p_id: r.id });
    setBusy(0);
    if (e || !data?.ok) { setNote(DECIDE_MSG[data?.reason] || 'Couldn’t delete that.'); return; }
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
            <table className="adm-table" style={{ fontSize: 13 }}><thead><tr><th>When</th><th>Tier</th><th>Name</th><th>Mobile</th><th>SORA account</th><th>Status</th><th /></tr></thead>
              <tbody>{rows.slice(0, 200).map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</td>
                  <td style={{ textTransform: 'capitalize' }}>{TIER_NAMES[r.tier] || r.tier}</td><td>{r.name}</td><td><Reach phone={r.phone} />{!r.phone && String(r.contact).includes('@') && r.contact !== r.account ? <div>{r.contact}</div> : null}</td>
                  <td>{r.has_account ? <span style={{ color: '#1F7A3A' }}>✓ {r.account || 'Linked'}</span> : <span style={{ color: '#9A6700' }}>Not found: ask what they signed up with</span>}</td>
                  <td style={{ textTransform: 'capitalize' }}>{r.status}</td>
                  <td style={{ minWidth: 240, lineHeight: 2.6 }}>
                    {members[r.id] ? (
                      <><b style={{ color: '#1F7A3A' }}>Member · {TIER_NAMES[members[r.id].tier]} No. {members[r.id].serial}</b> <span className="adm-hint">Manage in the Members tab</span></>
                    ) : (
                      <>
                        {r.status !== 'selected' && <button type="button" className="btn btn-sm" disabled={busy === r.id} onClick={() => decide(r.id, 'selected')}>Select</button>}{' '}
                        {r.status !== 'rejected' && <button type="button" className="btn btn-sm btn-light" disabled={busy === r.id} onClick={() => decide(r.id, 'rejected')}>Reject</button>}{' '}
                        {r.status !== 'pending' && <button type="button" className="btn btn-sm btn-light" disabled={busy === r.id} onClick={() => decide(r.id, 'pending')}>Back to waiting</button>}{' '}
                        {r.status === 'selected' && <Activate row={r} onDone={(t) => { setNote(t); load(); }} />}{' '}
                        <button type="button" className="btn btn-sm btn-light" style={{ color: '#B42318' }} disabled={busy === r.id} onClick={() => remove(r)}>Delete</button>
                      </>
                    )}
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
  const [tick, setTick] = useState(0);
  const seats = counts?.seats || {};
  const n = { pending: counts?.pending, selected: counts?.selected, rejected: counts?.rejected };
  return (
    <div className="adm-page">
      <h1 style={{ margin: '0 0 4px' }}>Membership</h1>
      <p className="adm-hint" style={{ margin: '0 0 14px' }}>
        How it works: people apply free on /membership. <b>Select</b> the ones you want (or <b>Reject</b>). Collect the fee from a selected person,
        then <b>Activate</b>: they get the next card number, their name on the card and their joining SORA Points, for 3 months.
        A rejected person can apply for another tier, never the same one again. Once someone is a member, everything (suspend, cancel, extend, move tier, rename, points) is in <b>Members → Manage</b>. Use contacts only for their application.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 14 }}>
        {['silver', 'gold', 'platinum', 'royal'].map((t) => (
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
        ? <section style={box}><Members refreshKey={tick} onNote={() => setTick((t) => t + 1)} /></section>
        : <Applications key={tab} filter={tab} onCounts={setCounts} />}
      {tab === 'members' && counts === null && <span hidden><Applications filter="pending" onCounts={setCounts} /></span>}
    </div>
  );
}
