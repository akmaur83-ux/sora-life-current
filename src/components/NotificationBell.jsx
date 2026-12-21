import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useCustomerAuth } from '../lib/customerAuth.jsx';
import {
  useUnreadNotifications, fetchNotifications, isDemo, markNotificationsRead, noticeGroup, noticeTime, safeNoticeLink,
} from '../lib/notifications.js';
import { lockScroll, unlockScroll } from '../lib/scrollLock.js';

// ============================================================
// The bell (owner, 2026-12-21). Signed in only: a signed-out visitor sees nothing new in the header.
// It takes the host header's own action class so it sits in each storefront's header like the heart and the
// bag. Tapping it opens the notices: a panel under the header on a computer, a sheet from the bottom on a
// phone. A notice is marked read when it is opened; "Mark all as read" clears the rest.
// ============================================================
const GROUP_ICON = { order: 'package', points: 'sparkle', member: 'crown', news: 'bell' };

export default function NotificationBell({ className = '', size = 19 }) {
  const { user } = useCustomerAuth() || {};
  const uid = user?.id || (isDemo() ? 'demo' : null);
  const unread = useUnreadNotifications(uid);
  const [open, setOpen] = useState(false);
  const btn = useRef(null);
  if (!uid) return null;
  const label = unread > 0 ? `Notifications, ${unread} unread` : 'Notifications';
  return (
    <>
      <button ref={btn} type="button" className={`${className} sn-bell`} aria-label={label} aria-haspopup="dialog" aria-expanded={open}
        onClick={() => setOpen((o) => !o)}>
        <Icon name="bell" size={size} stroke={1.5} />
        {unread > 0 && <span className="sn-bell__count" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && <NotificationPanel anchor={btn} onClose={() => { setOpen(false); btn.current?.focus(); }} />}
    </>
  );
}

function NotificationPanel({ anchor, onClose }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null); // null = loading, false = failed
  const [more, setMore] = useState(false);
  const panel = useRef(null);
  const [pos, setPos] = useState(null);

  const load = useCallback(async () => {
    const d = await fetchNotifications();
    setData(d ? d.rows || [] : false);
    setMore(Boolean(d?.more));
  }, []);
  useEffect(() => { load(); }, [load]);

  // Where the panel sits on a computer: under the bell, kept inside the window.
  useEffect(() => {
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      setPos({ top: Math.round(r.bottom + 10), right: Math.max(12, Math.round(window.innerWidth - r.right - 12)) });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchor]);

  useEffect(() => {
    const phone = window.matchMedia?.('(max-width: 640px)').matches;
    if (phone) lockScroll?.();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    const onDown = (e) => {
      if (panel.current?.contains(e.target) || anchor.current?.contains(e.target)) return;
      onClose();
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    panel.current?.focus();
    return () => {
      if (phone) unlockScroll?.();
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [onClose, anchor]);

  async function older() {
    const last = data && data[data.length - 1];
    if (!last) return;
    const d = await fetchNotifications(last.id);
    if (d) { setData((cur) => [...(cur || []), ...(d.rows || [])]); setMore(Boolean(d.more)); }
  }

  function openNotice(n) {
    if (!n.read_at) {
      setData((cur) => (cur || []).map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
      markNotificationsRead([n.id]);
    }
    const to = safeNoticeLink(n.link);
    if (to) { onClose(); navigate(to); }
  }

  function readAll() {
    setData((cur) => (cur || []).map((x) => (x.read_at ? x : { ...x, read_at: new Date().toISOString() })));
    markNotificationsRead(null);
  }

  const hasUnread = Array.isArray(data) && data.some((n) => !n.read_at);
  const now = Date.now();
  return createPortal(
    <div className="sn-layer">
      <div className="sn-scrim" aria-hidden="true" />
      <div ref={panel} className="sn-panel" role="dialog" aria-modal="false" aria-label="Notifications" tabIndex={-1}
        style={pos ? { '--sn-top': `${pos.top}px`, '--sn-right': `${pos.right}px` } : undefined}>
        <div className="sn-panel__grip" aria-hidden="true" />
        <header className="sn-panel__head">
          <div>
            <span className="sn-panel__eyebrow">SORA LIFESTYLE</span>
            <h2 className="sn-panel__title">Notifications</h2>
          </div>
          <div className="sn-panel__tools">
            {hasUnread && <button type="button" className="sn-link" onClick={readAll}>Mark all as read</button>}
            <button type="button" className="sn-close" aria-label="Close notifications" onClick={onClose}><Icon name="x" size={18} /></button>
          </div>
        </header>
        <div className="sn-panel__body">
          {data === null && (
            <ul className="sn-list" aria-busy="true">
              {[0, 1, 2].map((i) => <li key={i} className="sn-item sn-item--skel"><span className="sn-ico" /><span className="sn-skel" /></li>)}
            </ul>
          )}
          {data === false && (
            <div className="sn-empty">
              <p>We could not load your notifications just now.</p>
              <button type="button" className="sn-link" onClick={() => { setData(null); load(); }}>Try again</button>
            </div>
          )}
          {Array.isArray(data) && data.length === 0 && (
            <div className="sn-empty">
              <span className="sn-empty__ico" aria-hidden="true"><Icon name="bell" size={22} /></span>
              <p className="sn-empty__h">You are all caught up</p>
              <p>Orders, SORA Points and membership news will appear here.</p>
            </div>
          )}
          {Array.isArray(data) && data.length > 0 && (
            <ul className="sn-list">
              {data.map((n) => {
                const g = noticeGroup(n.kind);
                return (
                  <li key={n.id}>
                    <button type="button" className={`sn-item${n.read_at ? '' : ' is-unread'}`} onClick={() => openNotice(n)}>
                      <span className={`sn-ico sn-ico--${g}`} aria-hidden="true"><Icon name={GROUP_ICON[g]} size={17} /></span>
                      <span className="sn-item__text">
                        <span className="sn-item__title">{n.title}</span>
                        {n.body && <span className="sn-item__body">{n.body}</span>}
                        <span className="sn-item__time">{noticeTime(n.created_at, now)}{!n.read_at && <span className="sn-visually-hidden">, unread</span>}</span>
                      </span>
                      {!n.read_at && <span className="sn-dot" aria-hidden="true" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {more && <div className="sn-more"><button type="button" className="sn-link" onClick={older}>Show older</button></div>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
