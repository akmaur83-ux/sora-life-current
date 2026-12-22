import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../Icon.jsx';
import ChirpyFilm from '../ChirpyFilm.jsx';
import ShopFront from './ShopFront.jsx';
import { loadShopFont, normalizeDesign, shopVars } from '../../lib/shopDesign.js';
import { shopPath } from '../../lib/shopScope.jsx';
import { money, money2 } from '../../lib/format.js';
import { useStore } from '../../lib/store.jsx';
import { mediaUrl, setShopLive, shopCustomers, shopNumbers, shopOrders, shopReason } from '../../lib/shopApi.js';

// The owner's desk: how the store is doing, its orders, its customers, its money. Every figure is the database's.
const day = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const n = (v) => Number(v || 0).toLocaleString('en-IN');

function Bars({ days }) {
  const top = Math.max(1, ...days.map((d) => d.views)); const [at, setAt] = useState(null); const s = at == null ? null : days[at];
  return (
    <figure className="dkbars"><figcaption>Visits, last 30 days<span>{s ? `${day(s.day)}: ${n(s.views)} ${s.views === 1 ? 'visit' : 'visits'}, ${n(s.orders)} ${s.orders === 1 ? 'order' : 'orders'}` : `${n(days.reduce((t, d) => t + d.views, 0))} in all`}</span></figcaption>
      <div role="img" aria-label={`Visits per day; the most was ${top}`} onMouseLeave={() => setAt(null)}>{days.map((d, i) => <i key={d.day} className={d.orders ? 'has-order' : ''} style={{ '--h': `${(100 * d.views) / top}%` }} onMouseEnter={() => setAt(i)} onClick={() => setAt(i)} />)}</div>
      <small>Days with an order are in green</small></figure>
  );
}

const Act = ({ to, icon, title, hint }) => <Link to={to} className="dkact"><i><Icon name={icon} size={22} /></i><span><b>{title}</b>{hint}</span><Icon name="chevronRight" size={17} /></Link>;

export function ShopHome({ d, load, openIt, opening }) {
  const { toast } = useStore(); const s = d.store; const [x, setX] = useState(null); const [busy, setBusy] = useState(false); const design = useMemo(() => normalizeDesign(s.design, s), [s]);
  useEffect(() => { let on = true; shopNumbers().then((r) => { if (on) setX(r?.ok ? r : false); }); return () => { on = false; }; }, []);
  useEffect(() => { loadShopFont(design.font); }, [design.font]);
  const stocked = s.sell_all || d.goods_n > 0; const designed = Object.keys(s.design || {}).length > 0; const live = s.status === 'live' && !s.held;
  const close = async () => { setBusy(true); const r = await setShopLive(false); setBusy(false); toast(r?.ok ? 'Your store is closed for now' : shopReason(r?.reason)); if (r?.ok) load(); };
  const cover = design.cover ? mediaUrl(d.media.find((m) => m.id === design.cover)?.path) : null; const front = design.front === 'name' || (design.front === 'photo' && !cover) ? 'arches' : design.front; const goods = [...d.goods].sort((a, b) => Number(b.featured) - Number(a.featured));
  const steps = [[designed, 'Give it a look', '/stores/my/design', 'Shopfront, colours, textures'], [stocked, 'Add products', '/stores/my/products', 'Pick them, or sell the whole SORA catalogue'], [!!s.tagline, 'Write one line about it', '/stores/my/design', 'It shows under your store’s name']];
  return (
    <div className="dk">
      <section className="dkfront" style={shopVars(design)}>
        <Link to={live ? shopPath(s.slug) : '/stores/my/design'} aria-label={live ? 'Visit my store' : 'Customise my store'}><ShopFront design={{ ...design, front }} title={s.title} goods={goods} cover={cover} level={s.level} since={s.since} size="w" /></Link>
        <span className="dkfront__bird" aria-hidden="true"><ChirpyFilm feel="hover" /></span>
        <div className="dkfront__in"><div><h1>{s.title}</h1><p>{s.held ? 'On hold by SORA' : live ? 'Open to everyone' : stocked ? 'Ready to open' : 'Not open yet'}</p></div>
          <div className="dkrow"><Link className="stb stb--gold" to="/stores/my/design"><Icon name="sparkle" size={18} /> Customise</Link>{live ? <Link className="stb stb--glass" to={shopPath(s.slug)}><Icon name="store" size={18} /> Visit store</Link> : !s.held && <button type="button" className="stb stb--glass" disabled={opening || !stocked} onClick={openIt}><Icon name="store" size={18} /> {opening ? 'Opening…' : 'Go live'}</button>}</div></div>
      </section>
      {s.held && <section className="dkcard"><h2>Your store is on hold</h2><p>{s.note || 'SORA has paused it. Message support and we’ll sort it out.'}</p><Link className="stb" to="/contact">Message SORA</Link></section>}
      {!live && !s.held && <section className="dkcard"><h2>{stocked ? 'Ready when you are' : 'Get your store ready'}</h2>{s.note && <p className="dknote"><b>SORA asked:</b> {s.note}</p>}<ul className="dksteps">{steps.map(([ok, label, to, hint]) => <li key={label} className={ok ? 'is-done' : ''}><Link to={to}><i>{ok && <Icon name="check" size={15} />}</i><span><b>{label}</b>{hint}</span><Icon name="chevronRight" size={17} /></Link></li>)}</ul><p className="dkfine">{stocked ? 'Tap Go live and it opens straight away.' : 'Add at least one product and you can open it straight away.'}</p></section>}
      <nav className="dkacts" aria-label="Quick actions"><Act to="/stores/my/products" icon="grid" title="Products" hint={s.sell_all ? 'Everything SORA sells' : `${d.goods_n} in your store`} /><Act to="/stores/my/orders" icon="package" title="Orders" hint={x ? `${n(x.orders)} so far` : 'Who bought what'} /><Act to="/stores/my/share" icon="share" title="Share" hint="Link, QR, story picture" /><Act to="/stores/my/wallet" icon="card" title="Wallet" hint={x ? `${money(x.earned)} earned` : 'Your earnings'} /></nav>
      {x === false ? <p className="dkfine">Your numbers didn’t load. Refresh to try again.</p> : !x ? <div className="dkstats" aria-hidden="true">{[1, 2, 3, 4].map((i) => <i key={i} />)}</div> : (
        <>
          <dl className="dkstats"><div><dt>Orders</dt><dd>{n(x.orders)}</dd></div><div><dt>Sales</dt><dd>{money(x.sales)}</dd></div><div><dt>Customers</dt><dd>{n(x.customers)}</dd></div><div><dt>Earned</dt><dd>{money2(x.earned)}</dd><small>{x.coming > 0 ? `${money2(x.coming)} more after returns close` : 'Confirmed after returns close'}</small></div></dl>
          <section className="dkcard"><Bars days={x.days || []} /></section>
        </>
      )}
      {live && <button type="button" className="gd__gone dkclose" disabled={busy} onClick={close}>Close my store for now</button>}
    </div>
  );
}

const SHIP = { unfulfilled: 'Being packed', processing: 'Being packed', packed: 'Packed', shipped: 'On its way', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled', returned: 'Returned' };
const EARN = { pending: 'waiting for the return window', eligible: 'confirmed', reversed: 'reversed', rejected: 'not counted', self_referral: 'your own order, not counted' };
export function ShopOrders() {
  const [list, setList] = useState(null); const [total, setTotal] = useState(0); const [page, setPage] = useState(0); const [busy, setBusy] = useState(false);
  const get = async (p) => { setBusy(true); const r = await shopOrders(p); setBusy(false); if (!r?.ok) { if (!p) setList(false); return; } setTotal(r.total); setPage(p); setList((x) => (p ? [...x, ...r.orders] : r.orders)); };
  useEffect(() => { get(0); }, []);
  if (list === null) return <p className="dkfine" role="status">Loading orders…</p>; if (list === false) return <p className="dkfine">Your orders didn’t load. Refresh to try again.</p>;
  return (
    <div className="dk"><header className="dkhead"><h1>Orders</h1><p>SORA takes the payment, packs and delivers. You can watch each one here.</p></header>
      {!list.length ? <Empty title="No orders yet" text="When someone buys in your store, it shows here straight away." to="/stores/my/share" act="Share my store" />
        : <ul className="dkorders">{list.map((o) => (
          <li key={o.no}><div className="dkorders__top"><b>{o.name}</b><span>{[o.city, o.region].filter(Boolean).join(', ')}</span><em className={`is-${o.delivery}`}>{SHIP[o.delivery] || String(o.delivery || '').replace(/_/g, ' ')}</em></div>
            <ul>{o.items.map((i, k) => <li key={k}><span>{i.name}{i.variant ? `, ${i.variant}` : ''} × {i.qty}</span><b>{money(i.total)}</b></li>)}</ul>
            {o.shared && (o.phone || o.email) && <p className="dkorders__c">{o.phone && <a href={`tel:${o.phone}`}>{o.phone}</a>}{o.email && <a href={`mailto:${o.email}`}>{o.email}</a>}</p>}
            <p className="dkorders__end"><span>{o.no}</span><span>{day(o.at)}</span><span>{o.method === 'cod' ? 'Cash on delivery' : o.paid === 'paid' ? 'Paid online' : 'Payment pending'}</span><strong>You earn {money2(o.earn)}<small>{EARN[o.state] || o.state}</small></strong></p></li>
        ))}</ul>}
      {list.length < total && <button type="button" className="stb stb--line" disabled={busy} onClick={() => get(page + 1)}>{busy ? 'Loading…' : 'Show more'}</button>}
    </div>
  );
}

export function ShopCustomers() {
  const [list, setList] = useState(null); const [q, setQ] = useState('');
  useEffect(() => { let on = true; shopCustomers().then((r) => { if (on) setList(r?.ok ? r.customers : false); }); return () => { on = false; }; }, []);
  if (list === null) return <p className="dkfine" role="status">Loading customers…</p>; if (list === false) return <p className="dkfine">Your customers didn’t load. Refresh to try again.</p>;
  const shown = list.filter((c) => `${c.name} ${c.city || ''} ${c.region || ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="dk"><header className="dkhead"><h1>Customers</h1><p>Phone and email show only for people who ticked the box to share them with you at checkout. Addresses stay with SORA.</p></header>
      {!list.length ? <Empty title="Nobody yet" text="Everyone who buys in your store will be listed here, with what they’ve spent and when." to="/stores/my/share" act="Share my store" /> : (
        <>{list.length > 8 && <input className="input dkfind" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find by name or city" aria-label="Find a customer" />}
          <ul className="dkpeople">{shown.map((c, i) => <li key={i}><i aria-hidden="true">{(c.name || '?').slice(0, 1).toUpperCase()}</i><div><b>{c.name}</b><span>{[c.city, c.region].filter(Boolean).join(', ')}</span>{c.shared && <p>{c.phone && <a href={`tel:${c.phone}`}>{c.phone}</a>}{c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}</p>}</div><div className="dkpeople__r"><b>{money(c.spent)}</b><span>{c.orders} {c.orders === 1 ? 'order' : 'orders'}</span><span>Last {day(c.last)}</span></div></li>)}</ul></>
      )}
    </div>
  );
}

export function ShopWallet() {
  const [x, setX] = useState(null);
  useEffect(() => { let on = true; shopNumbers().then((r) => { if (on) setX(r?.ok ? r : false); }); return () => { on = false; }; }, []);
  return (
    <div className="dk"><header className="dkhead"><h1>Wallet</h1><p>What your store has earned. Each sale is confirmed once its return window closes.</p></header>
      {x === false ? <p className="dkfine">Your wallet didn’t load. Refresh to try again.</p> : <section className="dkmoney"><div><span>Confirmed</span><b>{x ? money2(x.earned) : '…'}</b></div><div><span>Waiting for returns to close</span><b>{x ? money2(x.coming) : '…'}</b></div></section>}
      <section className="dkcard"><h2>Take it out</h2><p>Finish KYC once (PAN and your bank or UPI). After that you can ask for a withdrawal on SORA’s payout day, once you’re over the minimum. SORA pays it to your account by hand.</p><div className="dkrow"><Link className="stb" to="/creator/payouts">KYC and withdrawals</Link><Link className="stb stb--line" to="/creator/earnings">See every entry</Link></div></section>
    </div>
  );
}

const Empty = ({ title, text, to, act }) => <div className="dkempty"><span aria-hidden="true"><ChirpyFilm feel="hover" /></span><h2>{title}</h2><p>{text}</p><Link to={to} className="stb">{act}</Link></div>;
