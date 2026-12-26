import { useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { ten } from './Reach.jsx';

// "Customer ka call aya vo password bhool gya tha" (owner, 2026-12-26). The same reset email the customer can ask for on the log-in
// page, sent from their card while you are on the phone with them. It goes only to their own address; the admin never sees the link
// or a password. After it goes, a WhatsApp message with the steps is ready to send.
export default function PasswordHelp({ row }) {
  const [state, setState] = useState('idle'); // idle | busy | sent | wait | error
  const send = async () => {
    setState('busy');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(row.email, { redirectTo: `${window.location.origin}/account` });
      setState(!error ? 'sent' : error.status === 429 || /rate|seconds|too many/i.test(error.message || '') ? 'wait' : 'error');
    } catch { setState('error'); }
  };
  const n = ten(row.phone);
  const text = `Hi${row.name ? ` ${String(row.name).trim().split(/\s+/)[0]}` : ''}, this is SORA LIFESTYLE. We’ve emailed a password reset link to ${row.email}. Please check Inbox, Spam and Promotions, open the newest email, tap the link and choose a new password.`;
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      <button type="button" className="btn btn-sm btn-ghost" disabled={state === 'busy' || state === 'sent'} onClick={send}>{state === 'busy' ? 'Sending…' : state === 'sent' ? 'Reset link sent' : 'Send reset link'}</button>
      {state === 'sent' && n && <a className="btn btn-sm btn-ghost" href={`https://wa.me/91${n}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">Tell them on WhatsApp</a>}
      {state === 'sent' && <span className="adm-hint" role="status">Emailed to {row.email}.</span>}
      {state === 'wait' && <span className="adm-hint" role="alert">One was sent a moment ago. Wait a minute, then try again.</span>}
      {state === 'error' && <span className="adm-hint" role="alert">Couldn’t send it. Try again.</span>}
    </span>
  );
}
