// Smacking Chirpy, and making it up to him (owner, 2026-12-26: "usko maar bhi ske jiss se sad ho jaye"). One smack is an "aai!"; keep
// going and he is properly sad, until someone strokes him, says sorry, feeds him, or half a minute passes: he never holds a grudge,
// and it never touches his Seeds, his streak or anything a person has earned.
export const HEALS_MS = 30000;
export const SLAP_LINES = {
  1: ['Aai! Kyun maara?', 'Oye! Lagti hai na!', 'Arre! Main chhota sa toh hoon.', 'Haww! Aapne mujhe maara?'],
  2: ['Aaaii! Main mummy ko bataunga!', 'Bas karo na… dard ho raha hai.', 'Ab main sach mein sad hoon.'],
  3: ['Uhu… uhu… ab sehlao mujhe.', 'Waaah! Koi sorry bolega ya nahi?', 'Itna pyaara hoon, phir bhi maarte ho…'],
};
export const SORRY_LINES = ['Theek hai, maaf kiya. Par ek mango lagega.', 'Hihi… ab achha lag raha hai.', 'Chalo dost phir se. Pinky promise.'];
export const HEAL_LINE = 'Chalo, bhool gaya. Dost?';
export const HEAR_LINES = ['Bolo bolo, main sun raha hoon!', 'Kuch bolo, main waisa hi bolunga.', 'Mera kaan aapki taraf hai.'];
export class Feelings {
  constructor(now = () => Date.now()) { this.now = now; this.hits = []; this.sadAt = 0; }
  get sad() { return this.sadAt > 0 && this.now() - this.sadAt < HEALS_MS; }
  /** Smacked. How badly he takes it: 1, 2 or 3. */
  slap() { const t = this.now(); this.hits = this.hits.filter((x) => t - x < 9000); this.hits.push(t); const n = Math.min(3, this.hits.length + (this.sad ? 1 : 0)); if (n > 1) this.sadAt = t; return n; }
  /** Somebody was kind. True if there was something to forgive. */
  kind() { const was = this.sad; this.sadAt = 0; this.hits = []; return was; }
}
