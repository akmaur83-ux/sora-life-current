// ============================================================
// Chirpy Dash, what comes down the street (pure, seedable). Three lanes; each row says what is in each lane:
//   null  nothing          'crate' jump over it       'cloth' slide under it       'cart' or 'auto' go round it
// There is always a way through, and never one that needs two things at once from the row before.
// ============================================================
export const LANE_W = 2.1;
export const speedAt = (metres) => Math.min(21, 9.5 + metres * 0.0085);
const TALL = ['cart', 'auto'];

export class Track {
  constructor(random = Math.random) { this.rnd = random; this.open = 1; this.n = 0; }
  #pick(l) { return l[Math.floor(this.rnd() * l.length)]; }
  /** The next row at this distance: { lanes: [3], mangoes: { lane, arc } | null, gift: lane | null, gap: metres to the one after }. */
  next(metres) {
    this.n += 1; const hard = Math.min(1, metres / 1400); const lanes = [null, null, null]; const r = this.rnd;
    // the way through moves at most one lane from the last one, so it can always be reached
    const way = Math.max(0, Math.min(2, this.open + this.#pick([-1, 0, 1]))); const others = [0, 1, 2].filter((l) => l !== way);
    const fill = this.n < 4 ? 1 : r() < 0.35 + hard * 0.5 ? 2 : 1; const list = r() < 0.5 ? others : [...others].reverse();
    list.slice(0, fill).forEach((l) => { lanes[l] = r() < 0.45 + hard * 0.2 ? this.#pick(TALL) : this.#pick(['crate', 'cloth']); });
    if (this.n > 5 && r() < 0.16 + hard * 0.34) lanes[way] = this.#pick(['crate', 'cloth']); // sometimes the way through is up or under
    this.open = way;
    const fruit = this.n < 2 || r() < 0.72; const gift = this.n % 9 === 0 ? way : null;
    return { lanes, mangoes: fruit ? { lane: way, arc: lanes[way] === 'crate' } : null, gift, gap: speedAt(metres) * (1.28 - hard * 0.34) + 3 };
  }
}
/** Does whatever is in this lane stop someone at height y, sliding or not? */
export const stops = (kind, y, sliding) => (kind === 'crate' ? y < 0.72 : kind === 'cloth' ? !sliding && y < 2.3 : TALL.includes(kind) ? y < 2.2 : false);
