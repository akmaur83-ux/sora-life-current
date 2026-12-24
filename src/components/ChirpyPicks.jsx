import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { products, getCatalogVersion } from '../data/products.js';
import { chirpyPicks, PICK_LINES, withPoints } from '../lib/chirpyPicks.js';
import { indiaDay } from '../lib/chirpyNest.js';
import { smallPhoto, cardWidth } from '../lib/productImageVariants.js';
import { money } from '../lib/format.js';
import { POINTS_CAP } from '../lib/membership.js';

// ============================================================
// Chirpy's picks on his own page: six real products a day, what each costs, and what it costs with SORA Points. A
// member sees their own balance at work; anyone else sees what a member could save at most, and is told so.
// ============================================================
export default function ChirpyPicks({ member, points, onMore, onLook }) {
  const [round, setRound] = useState(0); const version = getCatalogVersion(); const day = indiaDay();
  const list = useMemo(() => chirpyPicks(products, { seed: `${day}-${round}` }), [version, day, round]);
  if (list.length < 3) return null;
  const mine = member && points > 0;
  return (
    <section className="nest-box nest-picks" aria-labelledby="nest-picks">
      <div className="nest-h"><h2 id="nest-picks">Chirpy’s picks</h2><button type="button" onClick={() => { setRound(round + 1); onMore?.(); }}>Show more</button></div>
      <p className="nest-picks__pts">{mine ? <>You have <b>{points.toLocaleString('en-IN')} SORA Points</b>. Each one takes ₹1 off, up to {POINTS_CAP}% of an order paid online.</> : <>Members use SORA Points like money here: ₹1 off for each, up to {POINTS_CAP}% of an order. <Link to="/membership">See membership</Link></>}</p>
      <ul>
        {list.map((p, i) => {
          const w = withPoints(p.price, mine ? points : null); const was = Number(p.mrp) > Number(p.price) ? p.mrp : 0;
          return (
            <li key={p.id}>
              <Link to={`/product/${p.slug}`} onClick={() => onLook?.()}>
                <span className="nest-picks__img"><img src={smallPhoto(p.image, cardWidth())} alt="" width="220" height="220" loading="lazy" decoding="async" /></span>
                <i>“{PICK_LINES[(i + round) % PICK_LINES.length]}”</i>
                <b>{p.name}</b>
                <span className="nest-picks__price"><strong>{money(p.price)}</strong>{was > 0 && <s aria-label={`MRP ${money(was)}`}>{money(was)}</s>}</span>
                {w.off > 0 && <em>{mine ? <>With your points <strong>{money(w.pay)}</strong></> : <>Members pay from <strong>{money(w.pay)}</strong></>}</em>}
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="nest-fine">Chirpy likes these; he isn’t paid to say so. Points prices are for that item on its own, paid online by an active member. The checkout shows the final figure.</p>
    </section>
  );
}
