import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { money } from '../lib/format.js';
import { shortOfFree, shortOfMinimum, MIN_ORDER } from '../lib/deliveryRule.js';

/** What the cart still needs: first the smallest order, then free delivery. Nothing once delivery is free. */
export default function OrderRuleNote({ items, shopLink = false }) {
  const min = shortOfMinimum(items); const free = shortOfFree(items);
  if (!(items > 0) || !free) return null;
  return (
    <p className={`order-rule${min ? ' order-rule--min' : ''}`} role={min ? 'alert' : 'status'}>
      <Icon name={min ? 'bag' : 'truck'} size={16} />
      <span>
        {min ? <>Add <b>{money(min)}</b> more to order. The minimum order is {money(MIN_ORDER)}.</> : <>Add <b>{money(free)}</b> more for free delivery.</>}
        {shopLink && min > 0 && <> <Link to="/shop">Add items</Link></>}
      </span>
    </p>
  );
}
