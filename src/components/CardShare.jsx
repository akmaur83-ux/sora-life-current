import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TIERS } from '../lib/membership.js';
import { cardUrl, cardUrlShown, myCardShare, shareOn } from '../lib/cardShare.js';
import { loadDeferredStyles } from '../lib/deferredStyles.js';
import { lockScroll, unlockScroll } from '../lib/scrollLock.js';

// ============================================================
// Showing off the card (owner, 2026-12-26: "card jaise hi wallet mein aye to ek option dena ki share your card with others ... wallet
// mein download your card animation ... taki vo animation dobara dekh paye ... 5 logo ko card share kroge to 10 sora points ... points
// tabhi milenge agar koi sora lifestyle ka link open krega ... card to video ke sath link bhi jayega").
//   * in the wallet, under the card: share the film, download it, watch it again, and how many people have opened the link;
//   * when a new card lands after the welcome film (MemberWelcome.jsx says so): one small invitation, once.
// The film is made on the member's phone (lib/cardFilm/make.js), only when they ask. The link and the points are the server's (0087).
// ============================================================
const Icon = ({ d }) => <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const SHARE = 'M12 3v12M8 6.5 12 3l4 3.5M6 11H5a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1h-1'; const DOWN = 'M12 4v11M8 11.5l4 3.5 4-3.5M5 20h14'; const PLAY = 'M4 12a8 8 0 1 0 2.6-5.9M4 4v4h4M10.5 9.2v5.6l4.6-2.8z';
const save = (file) => { const url = URL.createObjectURL(file); const a = document.createElement('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); };

/** The studio: shows the film being made, then sends or saves it. */
function Studio({ member, code, made, onMade, onClose }) {
  const t = TIERS[member.tier] || TIERS.silver; const canvas = useRef(null); const box = useRef(null);
  const [out, setOut] = useState(made); const [k, setK] = useState(0); const [err, setErr] = useState(''); const [note, setNote] = useState(''); const [run, setRun] = useState(0);
  const link = cardUrl(code); const text = `I’m a SORA ${t.name} member. See my card: ${link}`;
  useEffect(() => {
    lockScroll(); box.current?.focus(); const key = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); unlockScroll(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (made && !run) { canvas.current.width = made.last.width; canvas.current.height = made.last.height; canvas.current.getContext('2d').drawImage(made.last, 0, 0); return undefined; }
    const stop = new AbortController(); setErr(''); setOut(null); setK(0);
    import('../lib/cardFilm/make.js').then((m) => m.makeCardFilm({ tier: t.id, tierName: t.name, name: member.card_name, seats: member.seats, link: cardUrlShown(code), canvas: canvas.current, onProgress: setK, signal: stop.signal }))
      .then((r) => { if (stop.signal.aborted) return; const last = document.createElement('canvas'); last.width = canvas.current.width; last.height = canvas.current.height; last.getContext('2d').drawImage(canvas.current, 0, 0); const v = { ...r, last }; setOut(v); onMade(v); })
      .catch((e) => { if (e?.name !== 'AbortError') setErr('Your film didn’t come through. Check your internet and try again.'); });
    return () => stop.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);
  const copy = async () => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } };
  const send = async () => {
    const copied = copy(); const file = out.file;
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], text }); setNote((await copied) ? 'Your link is copied too. If the app left it out, just paste it.' : `Make sure your link went along: ${link}`); return; } catch (e) { if (e?.name === 'AbortError') return; }
    }
    save(file); setNote((await copied) ? 'Saved to your downloads, and your link is copied. Post the film and paste the link with it.' : `Saved to your downloads. Post it with your link: ${link}`);
  };
  const keep = () => { save(out.file); setNote(`${out.kind === 'video' ? 'Film' : 'Picture'} saved to your downloads.`); };
  const pct = Math.round(k * 100);
  return createPortal(
    <div className={`cs cs--${t.id}`} role="dialog" aria-modal="true" aria-label="Your card film" ref={box} tabIndex={-1}>
      <button type="button" className="cs__x" onClick={onClose} aria-label="Close"><Icon d="M6 6l12 12M18 6 6 18" /></button>
      <div className="cs__stage"><canvas ref={canvas} className="cs__film" width="720" height="1280" role="img" aria-label={`${member.card_name}’s SORA ${t.name} card`} /></div>
      <div className="cs__foot">
        {err ? <><p className="cs__line" role="alert">{err}</p><button type="button" className="cs__go" onClick={() => setRun((n) => n + 1)}>Try again</button></>
          : !out ? <><p className="cs__line" role="status">Making your film <b>{pct}%</b></p><div className="cs__bar" aria-hidden="true"><i style={{ transform: `scaleX(${k})` }} /></div><p className="cs__fine">Keep this screen open. The saved film has its music.</p></>
            : <>
              <div className="cs__acts"><button type="button" className="cs__go" onClick={send}><Icon d={SHARE} />Share with your link</button><button type="button" className="cs__save" onClick={keep}><Icon d={DOWN} />Download</button></div>
              <p className="cs__fine" role="status">{note || (out.kind === 'image' ? 'This browser can’t make the video, so here is your card as a picture. Chrome on Android or an updated iPhone makes the full film.' : `Your points and dates are not in the film. Your link: ${cardUrlShown(code)}`)}</p>
            </>}
      </div>
    </div>, document.body);
}

export default function CardShare({ member }) {
  const t = TIERS[member.tier] || TIERS.silver;
  const [st, setSt] = useState(null); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [invite, setInvite] = useState(false); const [made, setMade] = useState(null); const [copied, setCopied] = useState(false);
  useEffect(() => { loadDeferredStyles(); if (!shareOn()) return undefined; let live = true; myCardShare(false).then((v) => { if (live && v?.ok) setSt(v); }); return () => { live = false; }; }, []);
  useEffect(() => { if (!shareOn()) return undefined; let id; const on = () => { id = setTimeout(() => setInvite(true), 1100); }; window.addEventListener('sora:card-landed', on); return () => { window.removeEventListener('sora:card-landed', on); clearTimeout(id); }; }, []);
  const code = useCallback(async () => { if (st?.code) return st.code; const v = await myCardShare(true); if (v?.ok && v.code) { setSt(v); return v.code; } return null; }, [st]);
  const begin = async () => { if (busy) return; setBusy(true); setErr(''); setInvite(false); const c = await code(); setBusy(false); if (c) setOpen(true); else setErr('We couldn’t get your link just now. Please try again.'); };
  const copy = async () => { const c = await code(); if (!c) { setErr('We couldn’t get your link just now. Please try again.'); return; } try { await navigator.clipboard.writeText(cardUrl(c)); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setErr(`Your link: ${cardUrl(c)}`); } };
  const again = () => window.dispatchEvent(new CustomEvent('sora:watch-card', { detail: { id: 0, replay: true, reason: 'approved', tier: member.tier, seats: member.seats, card_name: member.card_name, expires_at: member.expires_at, points: member.points } }));
  if (!shareOn()) return <section className="csw csw--film" aria-label="Your card’s film"><h3 className="csw__h">Your card’s film</h3><p className="csw__p">The moment your card came to you.</p><div className="csw__acts"><button type="button" className="csw__b" onClick={again}><Icon d={PLAY} />Watch it again</button></div></section>;
  const need = st?.need || 5; const give = st?.points || 10; const cap = st?.month_cap || 50; const toward = Math.min(need, st?.toward || 0); const full = (st?.month || 0) >= cap;
  return (
    <section className="csw" aria-label="Show off your card">
      <h3 className="csw__h">Show off your card</h3>
      <p className="csw__p">Your own film, with your name in lights behind the card.</p>
      <div className="csw__acts">
        <button type="button" className="csw__go" onClick={begin} disabled={busy}><Icon d={SHARE} />{busy ? 'One moment…' : 'Share your card film'}</button>
        <button type="button" className="csw__b" onClick={begin} disabled={busy}><Icon d={DOWN} />Download it</button>
        <button type="button" className="csw__b" onClick={again}><Icon d={PLAY} />Watch it again</button>
      </div>
      <div className="csw__pts">
        <span className="csw__dots" role="img" aria-label={`${toward} of ${need} people`}>{Array.from({ length: need }, (_, i) => <i key={i} className={i < toward ? 'is-on' : ''} />)}</span>
        <p><b>{full ? `You have this month’s ${cap} points.` : `${need} people open your link, you get ${give} SORA Points.`}</b> {full ? 'New visits count again next month.' : `${toward} of ${need} so far. Each person counts once, up to ${cap} points a month.`}</p>
        <button type="button" className="csw__link" onClick={copy}>{copied ? 'Link copied' : 'Copy just the link'}</button>
      </div>
      {err && <p className="csw__err" role="alert">{err}</p>}
      {invite && createPortal(
        <div className={`csi cs--${t.id}`} role="dialog" aria-label="Share your new card">
          <p className="csi__h">It’s yours, {String(member.card_name || '').trim().split(/\s+/)[0]}. <em>Let them see it.</em></p>
          <p className="csi__p">Send friends your card film. When {need} of them open your link, you get {give} SORA Points.</p>
          <div className="csi__acts"><button type="button" className="cs__go" onClick={begin}><Icon d={SHARE} />Share your card</button><button type="button" className="csi__no" onClick={() => setInvite(false)}>Not now</button></div>
        </div>, document.body)}
      {open && st?.code && <Studio member={member} code={st.code} made={made} onMade={setMade} onClose={() => setOpen(false)} />}
    </section>
  );
}
