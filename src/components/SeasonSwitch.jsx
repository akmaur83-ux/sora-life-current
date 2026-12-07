import { useEffect } from 'react';
import WinterDeals from './WinterDeals.jsx';
import ChristmasShop from './ChristmasShop.jsx';
import { useStorefrontSection } from '../lib/storefrontSections.js';
import { CHRISTMAS_SECTION, isChristmasSeason, useChristmasShop } from '../lib/christmasShop.js';
import { setSeasonTab } from '../lib/seasonTab.js';

// ============================================================
// The top of the homepage. December: the Christmas panel, with the winter band's tiles merged into
// it — no tabs (owner, 2026-12-07: "christmas or winter wala button … remove kro and jo winter wala
// section hai usko christmas mein merge kro"); the header turns Christmas green to meet it
// (seasonTab.js → Header.jsx). The rest of the season — or with the Christmas panel hidden in
// Storefronts, or too little in stock for it — the winter band, as before.
// ============================================================
export default function SeasonSwitch() {
  const s = useStorefrontSection('wellness', 'christmas', CHRISTMAS_SECTION);
  const shop = useChristmasShop();
  const can = isChristmasSeason() && !s.hidden && shop !== null;
  useEffect(() => { setSeasonTab(can ? 'christmas' : 'winter'); }, [can]);
  useEffect(() => () => setSeasonTab('winter'), []);
  if (!can) return <WinterDeals />;
  return <ChristmasShop shop={shop} s={s} />;
}
