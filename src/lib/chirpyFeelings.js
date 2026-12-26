// Smacking Chirpy, and making it up to him (owner, 2026-12-26: "usko maar bhi ske jiss se sad ho jaye"). One smack is an "aai!"; keep
// going and he is properly sad, until someone strokes him, says sorry, feeds him, or half a minute passes: he never holds a grudge,
// and it never touches his Seeds, his streak or anything a person has earned.
export const HEALS_MS = 30000;
/** What he says out loud, by himself: [the recording in public/voice/chirpy, the words in the bubble]. Made by scripts/chirpy-voice. 1: smacked, cross. 3: smacked again and again. */
export const LINES = {
  1: [
    ['a1', 'Oye! Haath mat lagana mujhe!'],
    ['a2', 'Maarna hai toh machhar ko maaro na!'],
    ['a3', 'Main panchhi hoon, punching bag nahi!'],
    ['a4', 'Himmat hai toh phir se maar ke dikhao!'],
    ['a5', 'Ruko zara! Main mummy ko bulata hoon!'],
    ['a6', 'Office ka gussa mujh par kyun nikaal rahe ho?'],
    ['a7', 'Mere baal kharab kar diye! Abhi set kiye the!'],
    ['a8', 'Dobara maara na, toh chonch maar dunga!'],
    ['a9', 'Yeh kya tareeka hai? Main shareef panchhi hoon!'],
    ['a10', 'Itna gussa? Jao, pehle thanda paani piyo!'],
    ['a11', 'Hmph! Katti! Ab baat nahi karunga!'],
    ['a12', 'Chhota hoon, par darta nahi hoon main!'],
  ],
  3: [
    ['b1', 'Aaah! Itni zor se koi maarta hai kya?'],
    ['b2', 'Dil toot gaya mera. Aur thoda sa sir bhi.'],
    ['b3', 'Main ja raha hoon! Nahi, pehle sorry bolo!'],
    ['b4', 'Itna pyaara hoon, phir bhi maarte ho?'],
    ['b5', 'Bas karo! Ab main sach mein ro dunga!'],
  ],
  sorry: [
    ['s1', 'Theek hai, maaf kiya. Par ek mango lagega.'],
    ['s2', 'Chalo, dost phir se! Pinky promise!'],
    ['s3', 'Hihi! Ab achha lag raha hai!'],
  ],
  hello: [
    ['h1', 'Bolo bolo, main sun raha hoon!'],
    ['h2', 'Haan ji! Kuch bolo, main waisa hi bolunga!'],
    ['h3', 'Aa gaye aap? Chalo, baatein karte hain!'],
  ],
};
const lastLine = {};
/** One of them at random, never the same twice running. After the second smack he may be cross or hurt. */
export function lineFor(what, rnd = Math.random) { const l = what === 2 ? [...LINES[1], ...LINES[3]] : LINES[what]; const left = l.filter(([id]) => id !== lastLine[what]); const pick = left[Math.floor(rnd() * left.length)]; lastLine[what] = pick[0]; return { id: pick[0], text: pick[1] }; }
export const lineSrc = (id) => `/public/voice/chirpy/${id}.mp3`;
export const HEAL_LINE = 'Chalo, bhool gaya. Dost?';
export class Feelings {
  constructor(now = () => Date.now()) { this.now = now; this.hits = []; this.sadAt = 0; }
  get sad() { return this.sadAt > 0 && this.now() - this.sadAt < HEALS_MS; }
  /** Smacked. How badly he takes it: 1, 2 or 3. */
  slap() { const t = this.now(); this.hits = this.hits.filter((x) => t - x < 9000); this.hits.push(t); const n = Math.min(3, this.hits.length + (this.sad ? 1 : 0)); if (n > 1) this.sadAt = t; return n; }
  /** Somebody was kind. True if there was something to forgive. */
  kind() { const was = this.sad; this.sadAt = 0; this.hits = []; return was; }
}
