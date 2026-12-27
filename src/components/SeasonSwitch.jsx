import { useEffect } from 'react';
import WinterDeals from './WinterDeals.jsx';
import NewYearDeals from './NewYearDeals.jsx';
import { setSeasonTab } from '../lib/seasonTab.js';
import { seasonBand } from '../lib/newYear.js';

// ============================================================
// The top of the homepage, by date (lib/newYear.js):
//   November to 25 December: the blue winter band with snow and Santa (owner, 2026-12-07).
//   26 December to 7 January: the New Year band, midnight and champagne gold (owner, 2026-12-27:
//   "christmas theme hta ke ab new year theme bnao").
//   After that: nothing, so Christmas does not come back in January.
// ChristmasShop.jsx (the old red-and-green panel) stays in the code for next year.
// ============================================================
export default function SeasonSwitch() {
  const band = seasonBand();
  useEffect(() => { setSeasonTab('winter'); }, []);
  if (band === 'newyear') return <NewYearDeals />;
  if (band === 'christmas') return <WinterDeals />;
  return null;
}
