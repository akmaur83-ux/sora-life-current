import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { isLeather } from '../components/ProductOrigin.jsx';
import { useConsumerCare } from '../lib/consumerCare.js';
import { waNumber } from '../components/SiteAssist.jsx';
import { hasLetterSizes, brandChart } from './SizeGuide.jsx';

// ============================================================
// "Before you buy" on a leather jacket or coat (owner, 2027-01-01): shoppers sent by ChatGPT read one page and left. The four
// things they would ask in a shop, answered beside the size: the leather, the fit, paying, and sending it back. Every line is
// from the product's own record or from the store's published policy; nothing is promised that the policy does not say.
// ============================================================
/** The WhatsApp question about size, with room for the two measurements that settle it. Pure. */
export const sizeQuestion = (name, href) => `Hi SORA Lifestyle, please help me with the size of ${String(name || 'this jacket').trim()}. My chest is __ inches and my height is __. ${href}`;

export default function LeatherAssure({ view, material }) {
  const care = useConsumerCare();
  const [ask, setAsk] = useState('');
  const n = waNumber(care?.phone);
  useEffect(() => { setAsk(n ? `https://wa.me/${n}?text=${encodeURIComponent(sizeQuestion(view.name, window.location.href.split(/[?#]/)[0]))}` : ''); }, [n, view.name]);
  if (!isLeather(material, view.name) || !hasLetterSizes(view.sizes)) return null;
  const rows = [
    ['shield', material || 'Leather', <>That is how {view.brand || 'the maker'} lists it. <Link to="/guides/leather-care">How to look after it</Link></>],
    ['sliders', 'Getting the size right', <>Leather fits closer than knitwear. Between two sizes, take the larger.{brandChart(view.brand) ? '' : ' Our size guide is a general one,'} {ask ? <>{brandChart(view.brand) ? 'Not sure? ' : 'so if you are not sure, '}<a href={ask} target="_blank" rel="noopener noreferrer">send us your chest and height on WhatsApp</a>.</> : (brandChart(view.brand) ? '' : 'so ask us if you are not sure.')}</>],
    ['card', 'Pay when it arrives', 'Cash on delivery is available. You can cancel any time before it is handed to the courier.'],
    ['return', 'If something is wrong', <>Wrong, damaged or defective? Tell us within 7 days of delivery and we arrange the pickup. An unopened piece can come back too. <Link to="/returns">Full policy</Link></>],
  ];
  return (
    <section className="fs-assure" aria-labelledby="fs-assure-h">
      <h2 id="fs-assure-h">Before you buy</h2>
      <ul>{rows.map(([icon, title, body]) => <li key={title}><Icon name={icon} size={18} /><p><b>{title}</b>{body}</p></li>)}</ul>
    </section>
  );
}
