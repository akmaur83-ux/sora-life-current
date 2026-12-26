import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';
import { supabase } from '../lib/supabase.js';
import { normaliseIndianMobile } from '../lib/authExtras.js';
import { noticeButton, popupSeen, safeNoticeLink } from '../lib/notifications.js';
import { lockScroll, unlockScroll } from '../lib/scrollLock.js';

// The pop-up itself (PopupNotice.jsx decides when). A message that asks for a mobile number has the box right here, so it takes one
// line and one tap. "Later" keeps the message in the bell.
export default function PopupCard({ msg, onClose }) {
  const navigate = useNavigate();
  const card = useRef(null);
  const [phone, setPhone] = useState('');
  const [state, setState] = useState('idle'); // idle | busy | done
  const [err, setErr] = useState('');
  const asks = msg.ask === 'phone';
  const to = asks ? null : safeNoticeLink(msg.link);
  const close = (read) => { if (state !== 'done') popupSeen(msg.id, read); onClose(); };
  const later = () => close(!asks && !to);
  const latest = useRef(later); latest.current = later;

  useEffect(() => {
    const before = document.activeElement;
    lockScroll(); card.current?.focus();
    const key = (e) => {
      if (e.key === 'Escape') { latest.current(); return; }
      if (e.key !== 'Tab' || !card.current) return;
      const f = [...card.current.querySelectorAll('button, input')].filter((x) => !x.disabled); const a = document.activeElement;
      if (e.shiftKey && (a === f[0] || a === card.current)) { e.preventDefault(); f[f.length - 1]?.focus(); } else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0]?.focus(); }
    };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); unlockScroll(); before?.focus?.({ preventScroll: true }); };
  }, []);

  const save = async (e) => {
    e.preventDefault();
    const n = normaliseIndianMobile(phone);
    if (!n) { setErr('Enter a 10-digit Indian mobile number.'); return; }
    setState('busy'); setErr('');
    try {
      const { error } = await supabase.auth.updateUser({ data: { contact_phone: n.slice(-10) } });
      if (error) throw error;
      setState('done'); popupSeen(msg.id, true);
    } catch { setState('idle'); setErr('Couldn’t save that just now. Please try again.'); }
  };

  return createPortal(
    <div className="pn" onClick={(e) => { if (e.target === e.currentTarget) later(); }}>
      <section ref={card} className="pn__card" role="dialog" aria-modal="true" aria-labelledby="pn-h" aria-describedby={msg.body ? 'pn-b' : undefined} tabIndex={-1}>
        <button type="button" className="pn__x" aria-label="Close" onClick={later}><Icon name="x" size={18} /></button>
        <img className="pn__art" src={`/public/img/mascot/chirpy-${state === 'done' ? 'happy' : 'wave'}.webp`} alt="" width="104" height="104" />
        <p className="pn__eyebrow">A note from SORA LIFESTYLE</p>
        {state === 'done' ? (
          <div role="status">
            <h2 className="pn__h" id="pn-h">Saved. Thank you!</h2>
            <p className="pn__b">You can change it any time in Account, under Profile.</p>
            <button type="button" className="pn__go" onClick={onClose}>Done</button>
          </div>
        ) : (<>
          <h2 className="pn__h" id="pn-h">{msg.title}</h2>
          {msg.body && <p className="pn__b" id="pn-b">{msg.body}</p>}
          {asks ? (
            <form onSubmit={save} noValidate>
              <label className="pn__label" htmlFor="pn-phone">Mobile number</label>
              <div className="pn__phone"><span>+91</span>
                <input id="pn-phone" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="98765 43210" maxLength={16} value={phone} onChange={(e) => { setPhone(e.target.value); setErr(''); }} /></div>
              {err && <p className="pn__err" role="alert">{err}</p>}
              <button type="submit" className="pn__go" disabled={state === 'busy'}>{state === 'busy' ? 'Saving…' : 'Save my number'}</button>
            </form>
          ) : <button type="button" className="pn__go" onClick={() => { close(true); if (to) navigate(to); }}>{to ? noticeButton(to) : 'Got it'}</button>}
          {(asks || to) && <button type="button" className="pn__later" onClick={later}>Later</button>}
        </>)}
      </section>
    </div>,
    document.body,
  );
}
