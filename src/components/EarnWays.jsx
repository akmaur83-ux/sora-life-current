import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EARN_WAYS, EARN_RULES, START } from '../lib/earnWays.js';

// ============================================================
// "Ways to earn" on /creators (owner, 2026-12-18). One sticker card per way; tap one to open everything about it: who
// it's for, how you earn, the steps and the conditions. Stickers are our own vector drawings (no words baked in);
// they bob gently and still for reduced motion (circle.css). Content lives in lib/earnWays.js.
// ============================================================
const GLYPH = {
  bag: <><path d="M14 22h36l-3 30H17z" /><path d="M24 22v-4a8 8 0 0 1 16 0v4" /><path d="M24 30a8 8 0 0 0 16 0" /></>,
  store: <><path d="M12 26l4-12h32l4 12" /><path d="M12 26c0 4 3 6 6.5 6S25 30 25 26c0 4 3 6 7 6s7-2 7-6c0 4 3 6 6.5 6S52 30 52 26" /><path d="M16 32v18h32V32" /><path d="M27 50V40h10v10" /></>,
  camera: <><rect x="10" y="20" width="44" height="30" rx="6" /><path d="M24 20l3-6h10l3 6" /><circle cx="32" cy="35" r="9" /><circle cx="46" cy="27" r="1.6" /></>,
  live: <><circle cx="32" cy="32" r="6" /><path d="M21 21a15 15 0 0 0 0 22M43 21a15 15 0 0 1 0 22" /><path d="M14 14a25 25 0 0 0 0 36M50 14a25 25 0 0 1 0 36" /></>,
  building: <><path d="M14 52V16h22v36" /><path d="M36 26h14v26" /><path d="M10 52h44" /><path d="M20 22h4M28 22h2M20 30h4M28 30h2M20 38h4M28 38h2M41 32h4M41 40h4" /></>,
  boxes: <><path d="M10 34l12-6 12 6-12 6z" /><path d="M10 34v12l12 6V40M34 34v12l-12 6" /><path d="M30 18l12-6 12 6-12 6z" /><path d="M30 18v12l12 6V24M54 18v12l-12 6" /></>,
  chart: <><path d="M12 50h40" /><path d="M16 42l10-10 8 6 14-16" /><path d="M40 22h8v8" /><circle cx="26" cy="32" r="2" /><circle cx="34" cy="38" r="2" /></>,
  compass: <><circle cx="32" cy="32" r="20" /><path d="M40 24l-5 11-11 5 5-11z" /><circle cx="32" cy="32" r="1.8" /><path d="M32 8v4M32 52v4M8 32h4M52 32h4" /></>,
};

export function Sticker({ icon, tone = 0 }) {
  return (
    <span className={`ew-sticker ew-sticker--t${tone % 4}`} aria-hidden="true"><svg viewBox="0 0 64 64">
      <circle className="ew-sticker__halo" cx="32" cy="32" r="31" />
      <circle className="ew-sticker__disc" cx="32" cy="32" r="27" />
      <circle className="ew-sticker__rim" cx="32" cy="32" r="24" />
      <g className="ew-sticker__ink" transform="translate(9.6 9.6) scale(0.7)">{GLYPH[icon]}</g>
      <path className="ew-sticker__shine" d="M14 22a20 20 0 0 1 14-12" />
    </svg></span>
  );
}

export default function EarnWays() {
  const [open, setOpen] = useState(null);
  return (
    <section className="ew" aria-labelledby="ew-h" id="ways-to-earn">
      <p className="sc-eyebrow"><span />{EARN_WAYS.length} ways to earn</p>
      <h2 className="sc-h2" id="ew-h">Earn your way, <em>honestly</em></h2>
      <p className="sc-lede">Pick one or do several. Every way pays for real product sales or real, approved work, and joining is always free.</p>
      <div className="ew-grid">
        {EARN_WAYS.map((w, i) => {
          const on = open === w.id;
          return (
            <article key={w.id} className={`ew-card${on ? ' is-open' : ''}`} style={{ '--i': i }}>
              <button type="button" className="ew-card__top" aria-expanded={on} aria-controls={`ew-${w.id}`} onClick={() => setOpen(on ? null : w.id)}>
                <Sticker icon={w.icon} tone={i} />
                <span className="ew-card__txt"><b>{w.name}</b><small>{w.tag}</small></span>
                {w.isNew && <span className="ew-new">New</span>}
                <span className="ew-card__chev" aria-hidden="true" />
              </button>
              {on && (
                <div className="ew-card__body" id={`ew-${w.id}`}>
                  <dl className="ew-dl">
                    <div><dt>For</dt><dd>{w.who}</dd></div>
                    <div><dt>You earn</dt><dd>{w.earn}</dd></div>
                  </dl>
                  <h3 className="ew-h">How it works</h3>
                  <ol className="ew-steps">{w.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                  <h3 className="ew-h">Conditions</h3>
                  <ul className="ew-rules">{w.rules.map((s) => <li key={s}>{s}</li>)}</ul>
                  <Link className="sc-cta ew-go" to={START[w.start].to}><span className="sc-sheen" aria-hidden="true" />{START[w.start].label}</Link>
                </div>
              )}
            </article>
          );
        })}
      </div>
      <div className="ew-always">
        <h3 className="sc-h3">True for every way</h3>
        <ul>{EARN_RULES.map((r) => <li key={r}>{r}</li>)}</ul>
        <p className="sc-fine">More ways are on the way. Examples of earnings are never a promise of income.</p>
      </div>
    </section>
  );
}
