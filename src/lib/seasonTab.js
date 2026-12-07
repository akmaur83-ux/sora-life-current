import { useSyncExternalStore } from 'react';

// ============================================================
// Which seasonal panel the top of the homepage shows (owner, 2026-12-07: Blinkit/Zepto's
// "All · Christmas · Winter" tabs). SeasonSwitch.jsx sets it; Header.jsx reads it to dress
// the header in the panel's colours (Christmas green, winter blue) so the two run together.
// 'winter' unless the Christmas panel is showing.
// ============================================================
let tab = 'winter';
const subs = new Set();

export const getSeasonTab = () => tab;
export function setSeasonTab(next) {
  const v = next === 'christmas' ? 'christmas' : 'winter';
  if (v === tab) return;
  tab = v;
  subs.forEach((f) => f());
}
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const useSeasonTab = () => useSyncExternalStore(subscribe, getSeasonTab, getSeasonTab);
