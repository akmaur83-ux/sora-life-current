import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { TIERS } from '../lib/membership.js';
import { CARD_FILMS } from '../lib/cardFilm/films.js';
import { cardSharePage, noteCardOpen } from '../lib/cardShare.js';
import { loadDeferredStyles } from '../lib/deferredStyles.js';
import { usePageMeta } from '../lib/pageMeta.js';

// ============================================================
// /card/:code — what a friend sees when they open a member's shared card (0087, owner 2026-12-26). The member's name and tier, and the
// way into the shop. A visit is counted once it has really been looked at: four seconds on screen.
// ============================================================
export default function CardPage() {
  const { code = '' } = useParams(); const id = code.toLowerCase(); const [d, setD] = useState(undefined);
  const t = d?.ok ? TIERS[d.tier] : null; const name = String(d?.card_name || '').trim(); const first = name.split(/\s+/)[0] || 'A friend';
  usePageMeta({ title: t ? `${first} is a SORA ${t.name} member` : 'A SORA member’s card', description: 'See the card, and what SORA LIFESTYLE members get.', path: `/card/${id}` });
  useEffect(() => { loadDeferredStyles(); let live = true; setD(undefined); cardSharePage(id).then((v) => { if (live) setD(v || { ok: false }); }); return () => { live = false; }; }, [id]);
  useEffect(() => {
    if (!d?.ok) return undefined; let seen = 0; const timer = setInterval(() => { if (document.visibilityState !== 'visible') return; seen += 1; if (seen >= 4) { clearInterval(timer); noteCardOpen(id); } }, 1000); return () => clearInterval(timer);
  }, [d, id]);
  const f = t ? CARD_FILMS[t.id] : null;
  return (
    <div className={`cp${t ? ` cp--${t.id}` : ''}`}>
      {f && <img className="cp__room" src={f.plate} alt="" aria-hidden="true" />}
      <div className="cp__in">
        {d === undefined ? <p className="cp__wait" role="status">Opening the card…</p> : !t ? (
          <><p className="cp__k">SORA LIFESTYLE</p><h1 className="cp__h">This card link isn’t active</h1><p className="cp__p">The rest of the shop is open: fashion, home, wellness and beauty from Indian brands.</p></>
        ) : (
          <>
            <p className="cp__big" aria-hidden="true" style={{ '--n': Math.max(3, first.length) }}>{first}</p>
            <div className="cp__card"><img src={`/public/img/share/card-${t.id}.webp`} alt={`${name}’s SORA ${t.name} card`} width="1180" height={Math.round(1180 * f.ratio)} /><span className={`cp__name cp__name--${t.id}`} aria-hidden="true" style={{ left: `${f.name.x * 100}%`, top: `${f.name.y * 100}%` }}>{name}</span>{f.tier && <span className="cp__tier" aria-hidden="true">{f.tier}</span>}<i aria-hidden="true" /></div>
            <h1 className="cp__h">{first} is a SORA {t.name} member</h1>
            <p className="cp__p">SORA LIFESTYLE is fashion, home, wellness and beauty from Indian brands. Members get their name on a metal card, joining points and member prices.</p>
          </>
        )}
        {d !== undefined && <div className="cp__acts"><Link className="cp__go" to="/">Explore the shop</Link><Link className="cp__b" to="/membership">See the memberships</Link></div>}
      </div>
    </div>
  );
}
