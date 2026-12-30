import { useEffect, useState } from 'react';
import Icon from '../Icon.jsx';
import { deliveryWindow } from '../../lib/deliveryEstimate.js';
import { PdpNotifyMe } from './PdpEngage.jsx';
import { useStorefrontSection } from '../../lib/storefrontSections.js';
import { OFFER_COUNTDOWN, parseIndiaTime, timeLeft } from '../../lib/offerCountdown.js';
import { useConsumerCare } from '../../lib/consumerCare.js';
import { waLink, waNumber } from '../SiteAssist.jsx';
import { deliveryFeeFor, DELIVERY_TEXT } from '../../lib/deliveryRule.js';

/** "Questions? Ask us on WhatsApp" with this product named (SiteAssist.waLink); nothing without a number. */
/** The WhatsApp message for a bulk enquiry: the product, its link, and room for the count. Pure. */
export function bulkText(name, href) {
  return `Hi SORA Lifestyle, I'd like to buy ${String(name || 'this product').trim()} in bulk (quantity: __). Could you share a bulk price and delivery time? ${href}`;
}

function AskWhatsApp({ productName, askChoice = '', price = 0 }) {
  const care = useConsumerCare();
  const [href, setHref] = useState('');
  const [bulk, setBulk] = useState('');
  useEffect(() => {
    const page = window.location.href.split('#')[0];
    // The size and colour chosen go with the question (round 16, 2026-11-20): "will M fit…?"
    // (waLink keeps a title up to its first " - ", so the choice follows the name as waLink would cut it.)
    const base = String(productName || '').split(/\s[|–—-]\s/)[0].trim();
    setHref(waLink(care?.phone, window.location.pathname, askChoice && base ? `${base} (${askChoice})` : productName, page));
    // Bulk orders (2026-11-13: more features): weddings, gifting, shops — the same number, its own message.
    const n = waNumber(care?.phone);
    setBulk(n ? `https://wa.me/${n}?text=${encodeURIComponent(bulkText(productName, page))}` : '');
  }, [care?.phone, productName, askChoice]);
  if (!href) return null;
  return (
    <>
      <a className="pdpk-ask" href={href} target="_blank" rel="noopener noreferrer">
        <Icon name="chat" size={16} /> Questions about this product? <b>Ask us on WhatsApp</b>
      </a>
      {bulk && (
        <a className="pdpk-ask pdpk-ask--bulk" href={bulk} target="_blank" rel="noopener noreferrer">
          <Icon name="package" size={16} /> Buying 5 or more for a wedding, gifting or your shop? <b>Ask for a bulk price</b>
        </a>
      )}
    </>
  );
}

/** The admin's offer line with the time left (offerCountdown.js); nothing once it ends. */
function OfferCountdown() {
  const o = useStorefrontSection('wellness', 'offerCountdown', OFFER_COUNTDOWN);
  const [now, setNow] = useState(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const end = parseIndiaTime(o.endsAt);
  const left = now == null ? '' : timeLeft(end - now);
  if (o.hidden || !left) return null;
  const copy = async () => { try { await navigator.clipboard.writeText(o.code); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard off */ } };
  return (
    <p className="pdpk-offer" role="note">
      <Icon name="tag" size={16} />
      <span>{o.title} {o.code && <button type="button" className="pdpk-offer__code" onClick={copy} aria-label={`Copy code ${o.code}`}>{copied ? 'Copied' : o.code}</button>}<em>Ends in <b>{left}</b></em></span>
    </p>
  );
}

// The buy box's delivery line (deliveryEstimate.js has the rule): the estimated
// arrival dates while the item can be bought; "Notify me when it is back" while it
// is out of stock (PdpEngage.jsx). Rendered after mount, so a server render or a
// page left open past midnight never shows a stale date.
export default function PdpDeliveryDate({ className = '', out = false, productKey = '', productName = '', choice = '', askChoice = '', price = 0 }) {
  const [win, setWin] = useState(null);
  useEffect(() => { setWin(deliveryWindow(new Date())); }, []);
  // "Free Size · As shown" says nothing to a customer: only a real size or colour is named.
  const named = String(choice || '').split('·').map((x) => x.trim()).filter((x) => x && !/^(free size|one size|as shown)$/i.test(x)).join(' · ');
  if (out) return <><PdpNotifyMe productKey={productKey} productName={productName} choice={named} /><AskWhatsApp productName={productName} askChoice={askChoice} /></>;
  if (!win) return null;
  const free = deliveryFeeFor(price) === 0;
  return (
    <>
    <OfferCountdown />
    <p className={`pdpk-eta ${className}`.trim()}>
      <Icon name="truck" size={16} />
      <span>{free ? 'FREE delivery' : 'Delivery'} <b>{win.label}</b><em>{free ? 'Estimated delivery date' : `Estimated date · ${DELIVERY_TEXT}`}</em></span>
    </p>
    <AskWhatsApp productName={productName} askChoice={askChoice} />
    </>
  );
}
