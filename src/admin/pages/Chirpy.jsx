import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { HOME, lookStill, placeSrc, thingStill } from '../../lib/chirpyNest.js';

// ============================================================
// Admin → Chirpy (owner, 2026-12-22: "kitne points honge vo main admin se decide karunga"). The price of every outfit
// and every piece of Chirpy's home, in SORA Points, Seeds, or both, and whether it is on sale. Prices are kept on
// the server (0073) and apply from the next purchase; what people already own never changes.
// ============================================================
const GROUPS = [['look', 'Wardrobe'], ...Object.entries(HOME).map(([k, h]) => [k, `Home: ${h.name.toLowerCase()}`])];
const WHY = { price: 'Give it at least one price: SORA Points, Seeds, or both.', range: 'A price is a whole number from 1 to 1,00,000.', item: 'That piece no longer exists. Reload the page.' };
const pic = (x) => (x.slot === 'look' ? lookStill(x.id) : x.slot === 'place' ? placeSrc(x.id, true) : thingStill(x.id));
const num = (v) => (v === '' || v == null ? null : Number(v));
const same = (a, b) => (a ?? '') === (b ?? '');
const fmt = (n) => Number(n || 0).toLocaleString('en-IN');

export default function AdminChirpy() {
  const [data, setData] = useState(null); // null loading, false failed
  const [edit, setEdit] = useState({});   // id → { seeds, points, active } as typed
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);
  const load = () => supabase.rpc('chirpy_items_admin').then(({ data: d, error }) => setData(error || !d ? false : d), () => setData(false));
  useEffect(() => { load(); }, []);

  const row = (x) => ({ seeds: x.seeds ?? '', points: x.points ?? '', active: x.active, ...(edit[x.id] || {}) });
  const dirty = (x) => { const r = row(x); return !same(r.seeds === '' ? '' : Number(r.seeds), x.seeds) || !same(r.points === '' ? '' : Number(r.points), x.points) || r.active !== x.active; };
  const set = (id, k, v) => { setMsg(null); setEdit((e) => ({ ...e, [id]: { ...(e[id] || {}), [k]: v } })); };

  async function save(list) {
    setBusy('save'); setMsg(null); const done = [];
    for (const x of list) {
      const r = row(x); const s = num(r.seeds); const p = num(r.points);
      if ([s, p].some((v) => v !== null && (!Number.isInteger(v) || v < 1 || v > 100000))) { setMsg(['err', `${x.name}: ${WHY.range}`]); break; }
      if (s === null && p === null) { setMsg(['err', `${x.name}: ${WHY.price}`]); break; }
      const { data: d, error } = await supabase.rpc('chirpy_item_set', { p_id: x.id, p_seeds: s, p_points: p, p_active: r.active });
      if (error || !d?.ok) { setMsg(['err', `${x.name}: ${WHY[d?.reason] || 'Couldn’t save that. Try again.'}`]); break; }
      done.push(x.id);
    }
    if (done.length === list.length) setMsg(['ok', `Saved ${done.length} ${done.length === 1 ? 'price' : 'prices'}. They apply from the next purchase.`]);
    setEdit((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !done.includes(k)))); await load(); setBusy('');
  }

  const items = data ? data.items : []; const changed = items.filter(dirty);
  return (
    <div className="adm-page" style={{ minWidth: 0, maxWidth: 'calc(100vw - 36px)' }}>
      <div className="adm__head">
        <div>
          <h1>Chirpy</h1>
          <p>What each outfit and each piece of Chirpy’s home costs. Fill in SORA Points, Seeds, or both; leave a box empty and it can’t be bought that way.</p>
        </div>
      </div>
      {msg && <div className={`adm-banner ${msg[0]}`} role="status">{msg[1]}</div>}
      {data === null && <p className="muted">Loading…</p>}
      {data === false && <p className="adm-banner err">Couldn’t read the price list. <button type="button" className="btn btn-sm btn-light" onClick={load}>Try again</button></p>}
      {data && (
        <>
          <p className="adm-hint" style={{ margin: '0 0 14px' }}>{fmt(data.nests)} {data.nests === 1 ? 'person has' : 'people have'} a Chirpy, {fmt(data.today)} played today, {fmt(items.reduce((n, x) => n + Number(x.spent), 0))} SORA Points spent on him so far.</p>
          {GROUPS.map(([slot, name]) => (
            <section key={slot} style={{ marginBottom: 22 }}>
              <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>{name}</h2>
              <div className="adm-table-wrap" style={{ overflowX: 'auto' }}>
                <table className="adm-table" style={{ minWidth: 620 }}>
                  <thead><tr><th style={{ width: 64 }}></th><th>Piece</th><th>SORA Points</th><th>Seeds</th><th>On sale</th><th>Owned by</th><th>Points spent</th></tr></thead>
                  <tbody>
                    {items.filter((x) => x.slot === slot).map((x) => {
                      const r = row(x);
                      return (
                        <tr key={x.id} className={r.active ? '' : 'is-muted'} style={dirty(x) ? { boxShadow: 'inset 3px 0 0 #C99A3B' } : undefined}>
                          <td><img src={pic(x)} alt="" width="48" height="48" loading="lazy" style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 10, background: '#F7EFDB' }} /></td>
                          <td><b>{x.name}</b>{x.from && <div className="adm-hint" style={{ margin: 0 }}>Only from {x.from} to {x.to} (month-day)</div>}</td>
                          <td><input className="input" style={{ width: 104 }} type="number" inputMode="numeric" min="1" max="100000" step="1" value={r.points} placeholder="None" onChange={(e) => set(x.id, 'points', e.target.value)} aria-label={`SORA Points for ${x.name}`} /></td>
                          <td><input className="input" style={{ width: 104 }} type="number" inputMode="numeric" min="1" max="100000" step="1" value={r.seeds} placeholder="None" onChange={(e) => set(x.id, 'seeds', e.target.value)} aria-label={`Seeds for ${x.name}`} /></td>
                          <td><input type="checkbox" checked={r.active} onChange={(e) => set(x.id, 'active', e.target.checked)} aria-label={`${x.name} on sale`} style={{ width: 20, height: 20 }} /></td>
                          <td>{fmt(x.owned)}</td><td>{fmt(x.spent)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
          <div style={{ position: 'sticky', bottom: 0, display: 'flex', gap: 10, alignItems: 'center', padding: '12px 0', background: 'linear-gradient(rgba(255,255,255,0), #fff 30%)' }}>
            <button type="button" className="btn" disabled={!changed.length || Boolean(busy)} onClick={() => save(changed)}>{busy ? 'Saving…' : changed.length ? `Save ${changed.length} ${changed.length === 1 ? 'change' : 'changes'}` : 'No changes'}</button>
            {changed.length > 0 && !busy && <button type="button" className="btn btn-light" onClick={() => setEdit({})}>Undo</button>}
          </div>
        </>
      )}
    </div>
  );
}
