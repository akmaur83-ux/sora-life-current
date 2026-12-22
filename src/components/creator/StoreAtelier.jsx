import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase.js';
import { productById } from '../../data/products.js';
import StoreFacade from '../StoreFacade.jsx';
import {
  LEVELS, SLOTS, ITEM_NOTE, MAX_WINDOW, levelRank, levelById, cleanDecor, fmtPts, rareLastDay, decorReason,
} from '../../lib/storeDecor.js';

// ============================================================
// Creator portal → My Store → "Your shopfront" (0071, owner 2026-12-22). The owner's store as visitors see it, its
// level, and the pieces that dress it, bought with SORA Points. Every purchase asks once, in words, before it spends,
// and says that points spent here don't come back. The database prices and checks everything (my_store_buy,
// my_store_dress); this page shows what it says.
// ============================================================

function Ladder({ level, catalog, owned, busy, onBuy, status, count }) {
  const rank = levelRank(level);
  // Show the same steps the database asks for, so the button is only live when the upgrade can go through.
  const met = { boutique: status === 'live', maison: count >= 8, flagship: count >= 15 };
  return (
    <ol className="sat-ladder" aria-label="Store levels">
      {LEVELS.map((l, i) => {
        const item = catalog.find((c) => c.id === `level_${l.id}`);
        const done = i <= rank; const next = i === rank + 1;
        return (
          <li key={l.id} className={`sat-step${done ? ' is-done' : ''}${i === rank ? ' is-now' : ''}${next ? ' is-next' : ''}`}>
            <span className="sat-step__num" aria-hidden="true">{['I', 'II', 'III', 'IV'][i]}</span>
            <b>{l.name}</b>
            <small>{l.blurb}</small>
            {i === rank && <em className="sat-step__tag">Your store</em>}
            {i > rank && item && (
              <span className="sat-step__buy">
                <span className="sat-cost">{fmtPts(item.cost)} points</span>
                {l.needs && <small className="sat-need">{met[l.id] ? '✓ ' : 'Needs: '}{l.needs}</small>}
                {next && <button type="button" className="sat-btn sat-btn--gold" disabled={busy || owned.has(item.id) || !met[l.id]} onClick={() => onBuy(item)}>Upgrade to {l.name}</button>}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Piece({ item, owned, onShow, level, points, active, busy, onBuy, onToggle, rareUntil }) {
  const need = levelRank(item.min_level) > levelRank(level);
  const short = active && points < item.cost;
  return (
    <li className={`sat-piece${onShow ? ' is-on' : ''}${item.rare ? ' sat-piece--rare' : ''}`}>
      <div className="sat-piece__txt">
        {item.rare && !owned && <span className="sat-rare">This week only · until {rareLastDay(rareUntil)}</span>}
        <b>{item.name}</b>
        <small>{ITEM_NOTE[item.id] || ''}</small>
      </div>
      <div className="sat-piece__act">
        {owned ? (
          item.slot === 'window'
            ? <span className="sat-owned">Yours</span>
            : <button type="button" className={`sat-btn${onShow ? ' sat-btn--on' : ''}`} disabled={busy} aria-pressed={onShow} onClick={onToggle}>{onShow ? 'On show' : 'Put on show'}</button>
        ) : need ? (
          <span className="sat-lock">Needs {levelById(item.min_level).name}</span>
        ) : (
          <>
            <span className="sat-cost">{fmtPts(item.cost)} points</span>
            <button type="button" className="sat-btn" disabled={busy || !active || short} onClick={() => onBuy(item)}>{short ? 'Not enough points' : 'Buy'}</button>
          </>
        )}
      </div>
    </li>
  );
}

function WindowPicker({ items, value, busy, onSave }) {
  const [pick, setPick] = useState(value);
  useEffect(() => { setPick(value); }, [value.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (id) => setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_WINDOW ? p : [...p, id]));
  const dirty = pick.join(',') !== value.join(',');
  return (
    <div className="sat-window">
      <h4>In your front window</h4>
      <p className="sat-muted">Pick up to {MAX_WINDOW} of your products. They stand in the window, in the order you pick them.</p>
      <ul className="sat-window__list">
        {items.map((it) => {
          const p = productById[it.key]; if (!p) return null;
          const n = pick.indexOf(it.product_id);
          return (
            <li key={it.product_id}>
              <button type="button" className={`sat-wpick${n >= 0 ? ' is-on' : ''}`} aria-pressed={n >= 0} disabled={busy || (n < 0 && pick.length >= MAX_WINDOW)} onClick={() => toggle(it.product_id)}>
                {p.image ? <img src={p.image} alt="" loading="lazy" /> : <span className="cst-item__ph" />}
                <span>{p.name}</span>
                {n >= 0 && <i aria-hidden="true">{n + 1}</i>}
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="sat-btn sat-btn--gold" disabled={busy || !dirty} onClick={() => onSave(pick)}>Save window</button>
    </div>
  );
}

export default function StoreAtelier({ title, storeItems = [], onChanged }) {
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(null);
  const [msg, setMsg] = useState(null);
  const load = () => supabase.rpc('my_store_decor').then(({ data, error }) => setD(error || !data ? false : data), () => setD(false));
  useEffect(() => { load(); }, []);
  const owned = useMemo(() => new Set(Array.isArray(d?.owned) ? d.owned : []), [d]);
  if (d === null) return <section className="cst-card sat"><p className="cst-muted">Opening your shopfront…</p></section>;
  if (d === false || d.ok === false) return null;

  const catalog = Array.isArray(d.catalog) ? d.catalog : [];
  const decor = cleanDecor(d.decor);
  const win = (Array.isArray(d.window) ? d.window : []).map(Number);
  const points = Number(d.points) || 0; const active = !!d.member_active;
  const byKey = new Map(storeItems.map((it) => [Number(it.product_id), it]));
  const windowProducts = owned.has('window_display') ? win.map((id) => byKey.get(id)).filter(Boolean)
    .map((it) => ({ id: it.product_id, image: productById[it.key]?.image, name: productById[it.key]?.name })) : [];
  const lvl = levelById(d.level);

  const after = (data, error, okText) => {
    setBusy(false); setAsk(null);
    if (error || !data?.ok) { setMsg(['err', decorReason(data?.reason, data || {})]); return false; }
    setD(data); if (okText) setMsg(['ok', okText]); if (onChanged) onChanged(); return true;
  };
  async function buy(item) {
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.rpc('my_store_buy', { p_item: item.id });
    after(data, error, item.slot === 'level' ? `Your store is now a ${item.name}.` : `${item.name} is yours and on show.`);
  }
  async function dress(nextDecor, nextWindow, okText) {
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.rpc('my_store_dress', { p_decor: nextDecor, p_window: nextWindow });
    after(data, error, okText);
  }
  const toggle = (item) => {
    const next = { ...decor };
    if (next[item.slot] === item.id) delete next[item.slot]; else next[item.slot] = item.id;
    dress(next, win, next[item.slot] === item.id ? `${item.name} is on show.` : `${item.name} is put away. You still own it.`);
  };

  return (
    <section className="cst-card sat" aria-label="Your shopfront">
      <div className="sat-head">
        <div>
          <p className="sat-eyebrow">Your shopfront</p>
          <h3>{title} <span className="sat-level">{lvl.name}</span></h3>
          <p className="sat-muted">This is the front of your store as visitors see it. Grow it from a Studio to a Flagship and dress it with pieces bought with your SORA Points.</p>
        </div>
        <div className="sat-purse" aria-live="polite">
          <small>Your SORA Points</small>
          <b>{active ? fmtPts(points) : '—'}</b>
          {Number(d.spent) > 0 && <small>{fmtPts(d.spent)} spent on your store</small>}
        </div>
      </div>

      <div className="sat-stage"><StoreFacade level={d.level} decor={decor} windowProducts={windowProducts} title={title} since={d.since} /></div>

      {!active && (
        <p className="sat-note">Pieces are bought with SORA Points, which come with a SORA membership and can be spent while it’s active. <Link to="/membership">See membership</Link></p>
      )}
      {msg && <p className={msg[0] === 'ok' ? 'cst-ok' : 'cst-warn'} role="status">{msg[1]}</p>}
      {ask && (
        <div className="sat-ask" role="alertdialog" aria-label="Confirm purchase">
          <p><b>Spend {fmtPts(ask.cost)} of your {fmtPts(points)} points on {ask.slot === 'level' ? `the ${ask.name} level` : ask.name}?</b></p>
          <p className="sat-muted">Points spent on your store can’t be used at checkout or given back.</p>
          <div className="cst-row">
            <button type="button" className="sat-btn sat-btn--gold" disabled={busy} onClick={() => buy(ask)}>Spend {fmtPts(ask.cost)} points</button>
            <button type="button" className="sat-btn sat-btn--ghost" disabled={busy} onClick={() => setAsk(null)}>Cancel</button>
          </div>
        </div>
      )}

      <h4>Store level</h4>
      <Ladder level={d.level} catalog={catalog} owned={owned} busy={busy || !active} onBuy={setAsk} status={d.status} count={Number(d.items) || 0} />

      <h4>Decorations</h4>
      {SLOTS.map((slot) => {
        const list = catalog.filter((c) => c.slot === slot.id);
        // A rare piece you bought in an earlier week stays yours, even though it's no longer on sale.
        const keep = slot.id === 'rare' ? [...owned].filter((id) => id.startsWith('rare_') && !list.some((c) => c.id === id)) : [];
        if (list.length === 0 && keep.length === 0) return null;
        return (
          <div key={slot.id} className="sat-slot">
            <h5>{slot.id === 'rare' ? 'Rare pieces' : slot.name}</h5>
            {slot.id === 'rare' && <p className="sat-muted">One rare piece a week, sold only that week. Once it’s yours, it stays yours.</p>}
            <ul className="sat-pieces">
              {keep.map((id) => {
                const item = { id, slot: 'rare', name: d.names?.[id] || 'Rare piece', cost: 0, min_level: 'studio' };
                return <Piece key={id} item={item} owned onShow={decor.rare === id} level={d.level} points={points} active={active} busy={busy} onToggle={() => toggle(item)} />;
              })}
              {list.map((item) => (
                <Piece key={item.id} item={item} owned={owned.has(item.id)} onShow={decor[item.slot] === item.id} level={d.level} points={points}
                  active={active} busy={busy} onBuy={setAsk} onToggle={() => toggle(item)} rareUntil={d.rare_until} />
              ))}
            </ul>
            {slot.id === 'window' && owned.has('window_display') && (
              storeItems.length === 0 ? <p className="sat-muted">Add products to your store to show them in the window.</p>
                : <WindowPicker items={storeItems} value={win} busy={busy} onSave={(ids) => dress(decor, ids, 'Window saved.')} />
            )}
          </div>
        );
      })}
    </section>
  );
}
