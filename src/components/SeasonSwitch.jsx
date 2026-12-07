import { useEffect } from 'react';
import WinterDeals from './WinterDeals.jsx';
import { setSeasonTab } from '../lib/seasonTab.js';

// ============================================================
// The top of the homepage: the blue winter band (owner, 2026-12-07: "red green wali theme achi nhi lag rhi,
// blue wali hi theek thi … usme snow and santa clause add krdo"). The red-and-green Christmas panel is off;
// its parts (Santa, the sleigh, the hat) now live in the winter band. ChristmasShop.jsx stays for next year.
// ============================================================
export default function SeasonSwitch() {
  useEffect(() => { setSeasonTab('winter'); }, []);
  return <WinterDeals />;
}
