import { judge, newGame } from './pool.js';

// ============================================================
// Trick shots for Chirpy Pool (owner, 2026-12-25: "is game ko advance level kro"). Pot every solid in the shots given; the 8 and the
// stripes are guards and stay up. Each layout was found by the game's own table and comes with an answer that works, which the
// "Show me" button plays and scripts/test-pool.mjs checks. Stars are kept on this device only.
// ============================================================
export const GUARDS = [8, 9, 10, 11, 12, 13, 14, 15];
export const TRICKS = [
  { name: "Warm-up", hint: "Aim at the side of the ball away from the pocket.", shots: 1, goal: [3], balls: {0: [45.9, 52], 3: [41.6, 26]}, answer: [{a: [-10198, -99479], p: 55, s: [0, 0]}] },
  { name: "A little to the side", hint: "Aim at the side of the ball away from the pocket.", shots: 1, goal: [3], balls: {0: [110.2, 35.7], 3: [132.7, 59.6]}, answer: [{a: [62523, 78044], p: 35, s: [0, 0]}] },
  { name: "Easy does it", hint: "Aim at the side of the ball away from the pocket.", shots: 1, goal: [3], balls: {0: [10.6, 91.7], 3: [14.7, 63.2]}, answer: [{a: [23612, -97172], p: 35, s: [0, 0]}] },
  { name: "Two for two", hint: "Think about where the cue ball stops, not just the pot.", shots: 2, goal: [3, 2], balls: {0: [131.5, 24.9], 2: [147.9, 34.2], 3: [21.9, 71.8]}, answer: [{a: [-92960, 36858], p: 48, s: [-45, 0]}, {a: [96272, -27052], p: 43, s: [0, 0]}] },
  { name: "Thin slice", hint: "Aim at the side of the ball away from the pocket.", shots: 1, goal: [3], balls: {0: [160.8, 91.1], 3: [179.3, 84.6]}, answer: [{a: [80193, -59742], p: 55, s: [0, 0]}] },
  { name: "The long walk", hint: "It’s a long way. A steady line beats a hard hit.", shots: 1, goal: [3], balls: {0: [103.8, 75.4], 3: [145.1, 29.1]}, answer: [{a: [62750, -77862], p: 45, s: [0, 0]}] },
  { name: "Longer still", hint: "It’s a long way. A steady line beats a hard hit.", shots: 1, goal: [3], balls: {0: [112.6, 45.6], 3: [177, 71.1]}, answer: [{a: [94991, 31254], p: 45, s: [0, 0]}] },
  { name: "Three in a row", hint: "Think about where the cue ball stops, not just the pot.", shots: 3, goal: [3, 2, 1], balls: {0: [46.2, 18.2], 1: [32.1, 65.2], 2: [89.3, 66.4], 3: [117.2, 30.5]}, answer: [{a: [-22727, 97383], p: 43, s: [0, 40]}, {a: [83655, 54789], p: 56, s: [-45, 0]}, {a: [-88566, 46433], p: 45, s: [0, 0]}] },
  { name: "Cross-country", hint: "It’s a long way. A steady line beats a hard hit.", shots: 1, goal: [3], balls: {0: [161.1, 90.9], 3: [154.2, 58]}, answer: [{a: [-17247, -98501], p: 65, s: [0, 0]}] },
  { name: "Off the cushion", hint: "The straight way is shut. Send the ball off a cushion.", shots: 1, goal: [3], balls: {0: [179.5, 78.1], 3: [166.4, 9.8], 8: [10.8, 48.9], 15: [181.1, 9.3]}, answer: [{a: [-23894, -97103], p: 85, s: [0, 70]}] },
  { name: "Double trouble", hint: "Both balls, one shot.", shots: 1, goal: [3, 2], balls: {0: [93.6, 30.6], 2: [95.6, 11.6], 3: [13.5, 12.1]}, answer: [{a: [-584, -99998], p: 65, s: [0, 0]}] },
  { name: "Mirror, mirror", hint: "The straight way is shut. Send the ball off a cushion.", shots: 1, goal: [3], balls: {0: [74.2, 67.6], 3: [9, 67.9], 8: [150.9, 17.1], 15: [187.7, 80]}, answer: [{a: [-99986, -1683], p: 45, s: [0, 0]}] },
  { name: "Buy one, get one", hint: "Both balls, one shot.", shots: 1, goal: [3, 2], balls: {0: [62.9, 76.7], 2: [195.7, 96.2], 3: [6.9, 13.5]}, answer: [{a: [-68329, -73015], p: 85, s: [0, 0]}] },
  { name: "Clean plate", hint: "Think about where the cue ball stops, not just the pot.", shots: 3, goal: [3, 2, 1, 6], balls: {0: [95.6, 66.2], 1: [83.5, 44.2], 2: [23.7, 16.6], 3: [15.1, 60.9], 6: [173.2, 18.7]}, answer: [{a: [-82279, -56834], p: 50, s: [0, -45]}, {a: [91542, 40250], p: 41, s: [0, 0]}, {a: [-99999, -344], p: 59, s: [-45, 0]}] },
  { name: "Round the guards", hint: "The guards are in the way. Go round them, cushion first.", shots: 1, goal: [3], balls: {0: [78.8, 23.7], 3: [16.4, 66.3], 8: [53.9, 49.3], 14: [45.9, 37.6], 15: [49.9, 43.5]}, answer: [{a: [-60460, -79653], p: 65, s: [0, 0]}] },
  { name: "Bounce back", hint: "The straight way is shut. Send the ball off a cushion.", shots: 1, goal: [3], balls: {0: [105.3, 52.6], 3: [143.5, 80.1], 8: [83.9, 65.7], 15: [151.9, 88.1]}, answer: [{a: [85392, 52041], p: 65, s: [0, -70]}] },
  { name: "Two birds", hint: "Both balls, one shot.", shots: 1, goal: [3, 2], balls: {0: [19.6, 41.1], 2: [103.3, 4.8], 3: [38.9, 6.2]}, answer: [{a: [40284, -91527], p: 85, s: [0, -70]}] },
  { name: "No straight road", hint: "The guards are in the way. Go round them, cushion first.", shots: 1, goal: [3], balls: {0: [99.3, 57], 3: [29.7, 33.7], 8: [60.8, 51.6], 14: [65.4, 38.2], 15: [63.1, 44.9]}, answer: [{a: [-53583, 84433], p: 85, s: [0, 0]}] },
  { name: "Through the crowd", hint: "Both balls, one shot, and leave the guards where they are.", shots: 1, goal: [3, 2], balls: {0: [108, 56.2], 2: [101, 9.4], 3: [13, 5], 8: [119.9, 38.8], 15: [9.3, 53.6]}, answer: [{a: [-17774, -98408], p: 85, s: [0, 0]}] },
  { name: "Bank holiday", hint: "The straight way is shut. Send the ball off a cushion.", shots: 1, goal: [3], balls: {0: [172.1, 9.3], 3: [56.6, 91], 8: [178.2, 17.1], 15: [96.1, 63]}, answer: [{a: [-82553, 56435], p: 85, s: [0, -70]}] },
  { name: "Split decision", hint: "Both balls, one shot.", shots: 1, goal: [3, 2], balls: {0: [47.2, 59], 2: [191.5, 9.7], 3: [12.3, 75.6]}, answer: [{a: [-94825, 31754], p: 65, s: [0, -70]}] },
  { name: "The back door", hint: "The guards are in the way. Go round them, cushion first.", shots: 1, goal: [3], balls: {0: [176.9, 34.4], 3: [45.5, 9.3], 8: [92.7, 25.5], 14: [95.4, 11.6], 15: [94, 18.6]}, answer: [{a: [-90483, -42578], p: 65, s: [0, 0]}] },
  { name: "Five to go", hint: "Think about where the cue ball stops, not just the pot.", shots: 5, goal: [3, 2, 1, 6, 5], balls: {0: [19.9, 82], 1: [83.6, 21.9], 2: [127.7, 82.6], 3: [43.3, 24.1], 5: [63.3, 62.3], 6: [178.5, 73.2]}, answer: [{a: [99610, -8815], p: 62, s: [0, -45]}, {a: [-33551, 94204], p: 48, s: [-45, 0]}, {a: [-89486, 44634], p: 30, s: [0, 0]}, {a: [-71677, -69730], p: 50, s: [0, -45]}, {a: [91533, 40270], p: 54, s: [-45, 0]}] },
  { name: "Tight squeeze", hint: "Both balls, one shot, and leave the guards where they are.", shots: 1, goal: [3, 2], balls: {0: [136.8, 12.7], 2: [194.2, 89], 3: [188.2, 33.5], 8: [24.8, 53.9], 15: [76.8, 75.5]}, answer: [{a: [89747, 44108], p: 65, s: [0, -70]}] },
  { name: "Sideways thinking", hint: "The guards are in the way. Go round them, cushion first.", shots: 1, goal: [3], balls: {0: [17.6, 9.7], 3: [184.3, 33.3], 8: [100.8, 14.3], 14: [98.8, 28.4], 15: [99.8, 21.3]}, answer: [{a: [73610, 67688], p: 85, s: [0, 0]}] },
  { name: "Hat-trick, minus one", hint: "Think about where the cue ball stops, not just the pot.", shots: 2, goal: [3, 2, 1], balls: {0: [188.2, 25.4], 1: [145.2, 54.1], 2: [122, 76.7], 3: [82.6, 74.1]}, answer: [{a: [-90467, 42611], p: 63, s: [0, -45]}, {a: [-5380, -99855], p: 74, s: [0, -45]}] },
  { name: "Twice as nice", hint: "Both balls, one shot.", shots: 1, goal: [3, 2], balls: {0: [8.1, 52.1], 2: [189.2, 12], 3: [11.3, 88.9]}, answer: [{a: [19510, 98078], p: 85, s: [0, 0]}] },
  { name: "One to spare", hint: "Think about where the cue ball stops, not just the pot.", shots: 4, goal: [3, 2, 1, 6, 5], balls: {0: [22.9, 62.3], 1: [53.2, 20.8], 2: [139.1, 13.1], 3: [126.3, 75.7], 5: [82.7, 65.4], 6: [118.3, 49.1]}, answer: [{a: [91646, -40013], p: 52, s: [45, 0]}, {a: [-98949, 14462], p: 56, s: [45, 0]}, {a: [80333, 59554], p: 46, s: [-45, 0]}, {a: [-66996, 74239], p: 35, s: [0, 0]}] },
  { name: "Mind the guards", hint: "Both balls, one shot, and leave the guards where they are.", shots: 1, goal: [3, 2], balls: {0: [160.9, 54.1], 2: [105.5, 9.7], 3: [22.4, 12.7], 8: [60.6, 36.9], 15: [187.5, 31.6]}, answer: [{a: [-81102, -58502], p: 45, s: [0, 70]}] },
  { name: "Clear the table", hint: "Think about where the cue ball stops, not just the pot.", shots: 6, goal: [3, 2, 1, 6, 5, 4, 7], balls: {0: [180.9, 39.8], 1: [91.6, 20.1], 2: [154.4, 89.7], 3: [18.3, 57.7], 4: [133, 31.8], 5: [20.2, 88.2], 6: [48.1, 51.5], 7: [91.8, 10]}, answer: [{a: [-99635, -8539], p: 52, s: [0, -45]}, {a: [-25060, -96809], p: 37, s: [0, 0]}, {a: [66873, 74350], p: 56, s: [0, -45]}, {a: [-99751, 7064], p: 55, s: [45, 0]}, {a: [94679, 32185], p: 46, s: [45, 0]}, {a: [-93695, 34946], p: 37, s: [0, 0]}] },
];
export const trickGame = (t) => ({ ...newGame({ players: [{ name: 'Trick shots' }, { name: '' }], solo: true, seed: 7 }), guards: GUARDS, broke: true, hand: false, balls: Array.from({ length: 16 }, (_, i) => (t.balls[i] ? [t.balls[i][0], t.balls[i][1], 1] : [0, 0, 0])) });
/** After a shot: 'done', 'on', or why it went wrong. */
export function judgeTrick(t, g, sim, used) {
  const r = judge(g, sim).g; const gone = t.goal.every((i) => !r.balls[i][2]); if (sim.potted.includes(0)) return { g: r, end: 'cue' }; if (sim.potted.some((i) => GUARDS.includes(i))) return { g: r, end: 'guard' }; return { g: r, end: gone ? 'done' : used >= t.shots ? 'short' : 'on' };
}
/** Three stars the first time, two within three tries, one after that or once the answer has been shown. */
export const starsFor = (tries, shown) => (shown || tries > 3 ? 1 : tries === 1 ? 3 : 2);
