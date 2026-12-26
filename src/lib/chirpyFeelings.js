// Smacking Chirpy, and making it up to him (owner, 2026-12-26: "usko maar bhi ske jiss se sad ho jaye"). One smack is an "aai!"; keep
// going and he is properly sad, until someone strokes him, says sorry, feeds him, or half a minute passes: he never holds a grudge,
// and it never touches his Seeds, his streak or anything a person has earned.
export const HEALS_MS = 30000;
/** What he says out loud, by himself: [the recording in public/voice/chirpy, the words in the bubble]. Made by scripts/chirpy-voice. 1: smacked, cross. 3: smacked again and again, hurt. */
export const LINES = {
  1: [
    ['a1', 'Oye! Haath mat lagana mujhe!'],
    ['a2', 'Arre! Maarna hai toh machhar ko maaro na!'],
    ['a3', 'Main panchhi hoon, punching bag nahi!'],
    ['a4', 'Himmat hai toh phir se maar ke dikhao!'],
    ['a5', 'Ruko zara, main mummy ko bulata hoon! Mummy!'],
    ['a6', 'Office ka gussa mujh par kyun nikaal rahe ho?'],
    ['a7', 'Arre yaar! Mere baal kharab kar diye!'],
    ['a8', 'Dobara maara na, toh chonch maar dunga!'],
    ['a9', 'Yeh kya tareeka hai? Main shareef panchhi hoon!'],
    ['a10', 'Itna gussa? Jao, pehle thanda paani piyo!'],
    ['a11', 'Katti! Ab baat nahi karunga tumse!'],
    ['a12', 'Chhota hoon, par darta nahi hoon main!'],
    ['a13', 'Ouch! Yeh kya tha?'],
    ['a16', 'Mango toh diya nahi, upar se maar rahe ho!'],
    ['a18', 'Maine kya bigaada hai tumhara?'],
  ],
  3: [
    ['b1', 'Aah! Itni zor se koi maarta hai kya?'],
    ['b2', 'Dil toot gaya mera… aur thoda sa sir bhi.'],
    ['b3', 'Main ja raha hoon! Nahi… pehle sorry bolo!'],
    ['b4', 'Itna pyaara hoon… phir bhi maarte ho?'],
    ['b5', 'Bas karo na… ab main sach mein ro dunga!'],
    ['b6', 'Mujhe mummy ke paas jaana hai…'],
    ['b7', 'Dekho, aansu aa gaye mere… ab khush?'],
  ],
  sorry: [
    ['s1', 'Theek hai, maaf kiya. Par ek mango lagega!'],
    ['s2', 'Chalo, dost phir se! Pinky promise!'],
    ['s3', 'Hihi! Ab achha lag raha hai!'],
    ['s4', 'Hmm… is baar maaf kiya. Bas is baar!'],
    ['s5', 'Aise hi pyaar se raha karo na!'],
    ['s6', 'Achha baba, maan gaya! Khush?'],
  ],
};
/**
 * One of them at random, and not one he has said lately (owner, 2026-12-26: "ek line dobara repeat na ho ... 6,7 lines ke baad vo line
 * repeat ho"): a line comes back only after at least seven others (five, when he is making up: there are six of those). He remembers across pages and visits, on this device. Once he is
 * hurt he may still be cross; a third or later smack is more often a hurt line.
 */
export const GAP = 7; const SAID = 'sora:chirpy-said'; let memory = null;
const remember = () => { if (!memory) { try { memory = JSON.parse(localStorage.getItem(SAID)) || {}; } catch { memory = {}; } if (typeof memory !== 'object' || Array.isArray(memory)) memory = {}; } return memory; };
export function lineFor(what, rnd = Math.random) {
  const kind = what === 'sorry' ? what : 'smack'; const m = remember(); const lately = Array.isArray(m[kind]) ? m[kind] : [];
  const gap = Math.min(GAP, (kind === 'smack' ? LINES[1].length + LINES[3].length : LINES[kind].length) - 1); const near = lately.slice(-gap); const fresh = (l) => l.filter(([id]) => !near.includes(id)); let left = kind !== 'smack' ? fresh(LINES[kind]) : what === 1 ? fresh(LINES[1]) : what === 3 && rnd() < 0.6 ? fresh(LINES[3]) : fresh([...LINES[1], ...LINES[3]]);
  if (!left.length) left = fresh(kind === 'smack' ? [...LINES[1], ...LINES[3]] : LINES[kind]);
  const [id, text] = left[Math.floor(rnd() * left.length)]; m[kind] = [...lately, id].slice(-GAP); try { localStorage.setItem(SAID, JSON.stringify(m)); } catch { /* private mode: remembered for this page */ }
  return { id, text };
}
export const lineSrc = (id) => `/public/voice/chirpy/${id}.mp3`;
/** Shown when his ear opens; not spoken. */
export const HELLO = ['Bolo bolo, main sun raha hoon!', 'Haan ji! Kuch bolo, main bhi wahi bolunga!', 'Mera kaan aapki taraf hai. Bolo na!', 'Gaana sunao, main bhi gaunga!'];
export const HEAL_LINE = 'Chalo, bhool gaya. Dost?';
export class Feelings {
  constructor(now = () => Date.now()) { this.now = now; this.hits = []; this.sadAt = 0; }
  get sad() { return this.sadAt > 0 && this.now() - this.sadAt < HEALS_MS; }
  /** Smacked. How badly he takes it: 1, 2 or 3. */
  slap() { const t = this.now(); this.hits = this.hits.filter((x) => t - x < 9000); this.hits.push(t); const n = Math.min(3, this.hits.length + (this.sad ? 1 : 0)); if (n > 1) this.sadAt = t; return n; }
  /** Somebody was kind. True if there was something to forgive. */
  kind() { const was = this.sad; this.sadAt = 0; this.hits = []; return was; }
}
