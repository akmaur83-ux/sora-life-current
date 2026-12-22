import { useState } from 'react';
import Icon from '../Icon.jsx';
import { money } from '../../lib/format.js';
import { vanityProblem, VANITY_REASON } from '../../lib/creatorGame.js';
import { useInView, inViewClass } from './gameMotion.js';

// A creator's own code in place of the generated one. It lived in the Creator Game tab, which the owner removed
// (2026-12-22: "play to grow … hta hi dena"); the code stays, on the profile.
export default function CreatorCode({ game, standing, onVanity }) {
  const [ref, seen, live] = useInView();
  const v = game.vanity || {};
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const ladder = Array.isArray(standing?.ladder) ? standing.ladder : [];
  const eliteAt = Number(ladder.find((l) => Number(l.level) === Number(v.min_level || 5))?.threshold);
  const have = Number(standing?.lifetime_confirmed_sales ?? game.confirmed_sales ?? 0);
  const toGo = Number.isFinite(eliteAt) ? Math.max(0, eliteAt - have) : null;
  const frac = Number.isFinite(eliteAt) && eliteAt > 0 ? Math.min(1, have / eliteAt) : 0;
  const cooling = v.next_change_at && new Date(v.next_change_at) > new Date();

  const submit = async (e) => {
    e.preventDefault();
    const problem = vanityProblem(code);
    if (problem) { setMsg({ tone: 'err', text: problem }); return; }
    setBusy(true); setMsg(null);
    const res = await onVanity(code.trim().toUpperCase());
    if (res?.ok) { setMsg({ tone: 'ok', text: `Done — your code is now ${res.code}. Links with ${res.old_code || 'your old code'} still work.` }); setCode(''); }
    else setMsg({ tone: 'err', text: VANITY_REASON[res?.reason] || 'Couldn’t change it just now. Try again.' });
    setBusy(false);
  };

  return (
    <div ref={ref} className={`cd-panel cg-vanity cg-reveal${v.eligible ? ' is-open' : ' is-locked'}${inViewClass(seen, live)}`} aria-labelledby="cg-vanity-h">
      <div className="cg-vanity__top">
        <span className="cg-vanity__lock" aria-hidden="true"><Icon name={v.eligible ? 'sparkle' : 'lock'} size={18} /></span>
        <div>
          <p className="cg-eyebrow">{v.eligible ? 'Unlocked' : `Unlocks at Elite · Level ${v.min_level || 5}`}</p>
          <h2 className="cg-panel-h serif" id="cg-vanity-h">Your own code</h2>
        </div>
      </div>
      <p className="cg-vanity__now"><span>Now</span><b className="cg-code">{v.code}</b></p>
      {v.eligible ? (
        cooling ? (
          <p className="cg-note">You can change it again on {new Date(v.next_change_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}.</p>
        ) : (
          <form className="cg-vanity__form" onSubmit={submit}>
            <label className="sr-only" htmlFor="cg-vanity-in">New code</label>
            <input id="cg-vanity-in" className="cg-input" value={code} maxLength={16} autoComplete="off" spellCheck="false"
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))} placeholder="e.g. GHEEQUEEN" />
            <button type="submit" className="cg-btn" disabled={busy || !code}>{busy ? 'Saving…' : 'Claim'}</button>
          </form>
        )
      ) : (
        <>
          <p className="cg-note">Swap <b>{v.code}</b> for a code like <b className="cg-code cg-code--ghost">GHEEQUEEN</b>.</p>
          {toGo != null && toGo > 0 && (
            <div className="cg-vanity__prog">
              <span className="cg-vanity__bar"><i style={{ '--f': frac }} /></span>
              <small>{money(toGo)} more in confirmed sales</small>
            </div>
          )}
        </>
      )}
      {msg && <p className={`cg-msg is-${msg.tone}`} role="status">{msg.text}</p>}
    </div>
  );
}
