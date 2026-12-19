import { useState } from 'react';
import MomsTrust from './MomsTrust.jsx';
import Luxiyomart from './Luxiyomart.jsx';
import NewBrands from './NewBrands.jsx';

// ============================================================
// Brand spotlight (2026-12-19 rearrangement): the partner bands that ran one under another — Mom's Trust,
// Luxiyomart, SkinInspired + Holy Kitchen — behind three tabs, so the homepage shows one at a time. Tabs, not a
// swipe row: each band already swipes its own products, and a swipe inside a swipe is hard to use on a phone.
// ============================================================
const TABS = [
  { id: 'mt', label: 'Mom’s Trust', el: <MomsTrust /> },
  { id: 'lx', label: 'Luxiyomart', el: <Luxiyomart /> },
  { id: 'nb', label: 'SkinInspired & Holy Kitchen', el: <NewBrands /> },
];

export default function BrandSpotlight() {
  const [on, setOn] = useState('mt');
  const tab = TABS.find((t) => t.id === on) || TABS[0];
  return (
    <div className="hx-spot">
      <div className="hx-wrap">
        <div className="hx-spot__tabs" role="tablist" aria-label="Brand spotlight">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" id={`hx-spot-${t.id}`} aria-selected={on === t.id} aria-controls="hx-spot-panel"
              className={`hx-spot__tab${on === t.id ? ' is-on' : ''}`} onClick={() => setOn(t.id)}>{t.label}</button>
          ))}
        </div>
      </div>
      <div className="hx-spot__panel" id="hx-spot-panel" role="tabpanel" aria-labelledby={`hx-spot-${tab.id}`} key={tab.id}>{tab.el}</div>
    </div>
  );
}
