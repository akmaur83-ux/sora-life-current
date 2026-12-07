import { useEffect, useState } from 'react';
import WinterDeals from './WinterDeals.jsx';
import ChristmasShop from './ChristmasShop.jsx';
import { useStorefrontSection } from '../lib/storefrontSections.js';
import { CHRISTMAS_SECTION, isChristmasSeason, useChristmasShop } from '../lib/christmasShop.js';
import { setSeasonTab } from '../lib/seasonTab.js';

// ============================================================
// The top of the homepage in December (owner, 2026-12-07: Blinkit's "All · Christmas · Winter"
// tabs). Two tabs — Christmas and Winter — over the seasonal panel; Christmas first. The header
// takes the open tab's colours (seasonTab.js → Header.jsx), so the page reads as one piece, and
// the choice is remembered for the visit. Out of December, with the Christmas panel hidden in
// Storefronts, or with too little in stock for it, the winter band shows as before, no tabs.
// ============================================================
const KEY = 'sora:season-tab';
const readTab = () => { try { return sessionStorage.getItem(KEY) === 'winter' ? 'winter' : 'christmas'; } catch { return 'christmas'; } };

function TreeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2.5l1 2 2.2.3-1.6 1.5.4 2.2L12 7.4l-2 1.1.4-2.2-1.6-1.5 2.2-.3z" />
      <path d="M12 9l-4 4.5h2.2L6.5 18h11l-3.7-4.5H16L12 9z" />
      <path d="M12 18v3.5" />
    </svg>
  );
}
function FlakeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M12 2l-2 2.5M12 2l2 2.5M12 22l-2-2.5M12 22l2-2.5M3.3 7l3.1.4M3.3 7l1.2-2.9M20.7 17l-3.1-.4M20.7 17l-1.2 2.9M3.3 17l1.2 2.9M3.3 17l3.1-.4M20.7 7l-1.2-2.9M20.7 7l-3.1.4" />
    </svg>
  );
}

const TABS = Object.freeze([
  { id: 'christmas', label: 'Christmas', Icon: TreeIcon },
  { id: 'winter', label: 'Winter', Icon: FlakeIcon },
]);

export default function SeasonSwitch() {
  const s = useStorefrontSection('wellness', 'christmas', CHRISTMAS_SECTION);
  const shop = useChristmasShop();
  const can = isChristmasSeason() && !s.hidden && shop !== null;
  const [tab, setTab] = useState(readTab);
  const active = can ? tab : 'winter';
  useEffect(() => { setSeasonTab(active); }, [active]);
  useEffect(() => () => setSeasonTab('winter'), []);
  if (!can) return <WinterDeals />;
  const pick = (id) => { setTab(id); try { sessionStorage.setItem(KEY, id); } catch { /* private mode */ } };
  const at = TABS.findIndex((t) => t.id === active);
  return (
    <div className={`sora-season sora-season--${active}`}>
      <div className="sora-season__tabs" role="tablist" aria-label="Seasonal shops" style={{ '--at': at }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          const next = TABS[(at + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length].id;
          pick(next); e.preventDefault();
          requestAnimationFrame(() => document.getElementById(`season-tab-${next}`)?.focus());
        }}>
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} type="button" role="tab" id={`season-tab-${id}`} aria-controls="season-panel" aria-selected={active === id} tabIndex={active === id ? 0 : -1}
            className={`sora-season__tab${active === id ? ' is-on' : ''}`} onClick={() => pick(id)}>
            <Icon />
            <span>{label}</span>
          </button>
        ))}
        <span className="sora-season__bar" aria-hidden="true" />
      </div>
      <div id="season-panel" role="tabpanel" aria-labelledby={`season-tab-${active}`} key={active} className="sora-season__panel">
        {active === 'christmas' ? <ChristmasShop shop={shop} s={s} /> : <WinterDeals />}
      </div>
    </div>
  );
}
