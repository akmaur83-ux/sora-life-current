// ============================================================
// Chirpy Dash, what comes down the street and what he's asked to do (pure, seedable). Three lanes; each row says what is in each:
//   null nothing    'crate' 'matka' jump over    'cloth' slide under    'cart' 'chai' 'auto' go round    'bed' a rope bed that throws him up
// There is always a way through, one lane away at most. One bump ends the run, so nothing here is ever unfair.
// He starts at an easy trot and never stops getting faster (owner, 2026-12-24).
// ============================================================
export const LANE_W = 2.1;
/** Street units a second at this many metres: quick to pick up at first, always still rising. */
export const speedAt = (metres) => 10 + 19 * (1 - Math.exp(-metres / 1300)) + metres * 0.0008;
export const TALL = ['cart', 'chai', 'auto']; export const LOW = ['crate', 'matka'];
/** The parts of town, in order, round and round. */
export const ZONES = [{ id: 'bazaar', name: 'The Bazaar' }, { id: 'garden', name: 'Mango Garden' }, { id: 'palace', name: 'Palace Road' }, { id: 'night', name: 'Night Bazaar' }];
export const ZONE_M = 450; export const zoneAt = (metres) => Math.floor(Math.max(0, metres) / ZONE_M) % ZONES.length;
export const POWERS = ['magnet', 'wings', 'star']; export const POWER_S = { magnet: 9, wings: 6, star: 10 };

export class Track {
  constructor(random = Math.random) { this.rnd = random; this.open = 1; this.n = 0; this.power = 0; }
  #pick(l) { return l[Math.floor(this.rnd() * l.length)]; }
  /** The next row at this distance: { lanes: [3], mangoes: { lane, arc: null | 'jump' | 'high' } | null, power: { id, lane } | null, gap: street units to the one after }. */
  next(metres) {
    this.n += 1; const hard = Math.min(1, metres / 1600); const lanes = [null, null, null]; const r = this.rnd;
    const way = Math.max(0, Math.min(2, this.open + this.#pick([-1, 0, 1]))); const others = [0, 1, 2].filter((l) => l !== way);
    const fill = this.n < 4 ? 1 : r() < 0.4 + hard * 0.5 ? 2 : 1; const list = r() < 0.5 ? others : [...others].reverse();
    list.slice(0, fill).forEach((l) => { lanes[l] = r() < 0.45 + hard * 0.2 ? this.#pick(TALL) : this.#pick([...LOW, 'cloth']); });
    if (this.n > 5 && r() < 0.18 + hard * 0.34) lanes[way] = this.#pick([...LOW, 'cloth']); else if (this.n > 7 && r() < 0.09) lanes[way] = 'bed';
    this.open = way; const over = LOW.includes(lanes[way]) ? 'jump' : lanes[way] === 'bed' ? 'high' : null; const fruit = this.n < 2 || over === 'high' || r() < 0.72;
    let power = null; if (this.n % 11 === 7) { power = { id: POWERS[this.power % 3], lane: way }; this.power += 1; }
    return { lanes, mangoes: fruit ? { lane: way, arc: over } : null, power, gap: speedAt(metres) * (1.20 - hard * 0.30) + 4 };
  }
}
/** Does whatever is in this lane stop someone at height y, sliding or not? */
export const stops = (kind, y, sliding) => (LOW.includes(kind) ? y < 0.66 : kind === 'cloth' ? !sliding && y < 2.3 : TALL.includes(kind) ? y < 2.25 : false);

// ---------- three small things to do at each level; do all three and the next run starts one level up ----------
const GOALS = [['mangoes', (k) => 20 + k * 15, (n) => `Collect ${n} mangoes in one run`], ['metres', (k) => 150 + k * 125, (n) => `Run ${n} m in one run`], ['slides', (k) => 3 + k * 2, (n) => `Slide under ${n} cloths in one run`], ['jumps', (k) => 6 + k * 3, (n) => `Jump over ${n} crates or pots in one run`],
  ['close', (k) => 1 + Math.floor(k * 0.8), (n) => `Have ${n} close call${n === 1 ? '' : 's'} in one run`], ['powers', (k) => 1 + Math.floor(k / 3), (n) => `Pick up ${n} magic thing${n === 1 ? '' : 's'} in one run`], ['bounces', (k) => 1 + Math.floor(k / 4), (n) => `Bounce on ${n} rope bed${n === 1 ? '' : 's'} in one run`]];
export const LEVEL_MAX = 10;
export function goalsFor(level) { const k = Math.max(1, level); const at = [[0, 1, 3], [0, 2, 5], [1, 4, 3], [0, 6, 2], [1, 5, 4]][(k - 1) % 5]; return at.map((i) => { const [id, n, text] = GOALS[i]; const need = Math.round(n(k)); return { id, need, text: text(need) }; }); }
/** metres, mangoes and close calls, times the level. */
export const scoreOf = (s, level) => (Math.floor(s.metres) + s.mangoes * 5 + (s.close || 0) * 10) * Math.min(LEVEL_MAX, Math.max(1, level));
