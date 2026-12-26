import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

const when = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
/** What became of a message. Pure. */
export function messageState(m) {
  if (m.answered) return ['Number added', '#1F7A3A'];
  if (m.read_at) return [`Read ${when(m.read_at)}`, '#1F7A3A'];
  if (m.popup_seen_at) return ['Seen, left for later', '#9A6700'];
  return ['Not seen yet', '#59616B'];
}

/** Messages written to customers (or to one: `user`), and whether each was seen. */
export default function SentMessages({ user = null, refresh = 0 }) {
  const [list, setList] = useState(null);
  const load = () => supabase.rpc('admin_user_messages', { p_user: user }).then(({ data, error }) => setList(error ? false : data || []), () => setList(false));
  useEffect(() => { load(); }, [user, refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  const takeBack = async (id) => { await supabase.rpc('admin_message_withdraw', { p_id: id }); load(); };
  if (list === null) return <p className="adm-hint">Loading…</p>;
  if (list === false) return <p className="adm-hint">Couldn’t load the messages. Refresh to try again.</p>;
  if (!list.length) return <p className="adm-hint">Nothing sent yet.</p>;
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="adm-table" style={{ fontSize: 13 }}>
        <thead><tr><th>When</th>{!user && <th>To</th>}<th>Message</th><th>Status</th><th /></tr></thead>
        <tbody>{list.map((m) => { const [text, color] = messageState(m); return (
          <tr key={m.id}><td style={{ whiteSpace: 'nowrap' }}>{when(m.created_at)}</td>
            {!user && <td>{m.name || m.email}{m.name && m.email && <div style={{ color: '#666' }}>{m.email}</div>}</td>}
            <td><b>{m.title}</b>{m.body && <div style={{ color: '#666' }}>{m.body}</div>}<div style={{ color: '#666' }}>{m.popup ? 'Pop-up and bell' : 'Bell only'}</div></td>
            <td style={{ color, fontWeight: 600 }}>{text}</td>
            <td>{!m.read_at && !m.popup_seen_at && !m.answered && <button type="button" className="btn btn-sm btn-ghost" onClick={() => takeBack(m.id)}>Take back</button>}</td></tr>
        ); })}</tbody>
      </table>
    </div>
  );
}
