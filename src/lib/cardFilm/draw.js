// ============================================================
// Draws one frame of the shared card film on a 720 x 1280 canvas (films.js has the times and colours; make.js films it).
//   0 .. hero       the rendered film, with an opening title: "SORA LIFESTYLE presents" and their name
//   write           close on the card: their name is written into the metal by a point of light
//   gather          cut wide: light runs in and writes "Congratulations" and their name high above the card
//   words .. end    who they are and their own link
// Everything is worked out from the time alone (no state between frames), so a frame can be drawn in any order. No points, dates or
// numbers of theirs are drawn: this film goes to other people.
// ============================================================
export const W = 720; export const H = 1280;
const TAU = Math.PI * 2; const STAND = 356; // the line their name is written on, up in the sky above the card (owner: "screen ke uper ki side")
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const out3 = (k) => 1 - (1 - clamp(k)) ** 3;
const mix = (a, b, k) => a + (b - a) * k;
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const SCRIPT = "'Alex Brush', 'Playfair Display', Georgia, serif"; const FINE = "'Cormorant Garamond', 'Playfair Display', Georgia, serif";

/** Letters as they are read, so a Hindi name is never pulled apart. */
const letters = (s) => { try { return [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(s)].map((x) => x.segment); } catch { return [...s]; } };
const latin = (s) => /^[\u0000-\u024F]*$/.test(s);
function widthOf(g, s, gap) { if (!latin(s)) return g.measureText(s).width; const l = letters(s); return l.reduce((w, c) => w + g.measureText(c).width + gap, 0) - gap; }
/** Spaced text; `align` 0 left, .5 centre. Works where canvas has no letterSpacing. */
function type(g, s, x, y, gap = 0, align = 0.5, how = 'fillText') {
  if (!latin(s)) { g[how](s, x - g.measureText(s).width * align, y); return; }
  let at = x - widthOf(g, s, gap) * align; for (const c of letters(s)) { g[how](c, at, y); at += g.measureText(c).width + gap; }
}
export const FONTS = ["500 40px 'Cormorant Garamond'", "600 40px 'Cormorant Garamond'", "italic 500 40px 'Cormorant Garamond'", "400 40px 'Alex Brush'"];
export const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'Member';

/** Get everything ready once. `art`, `plate`: images. Returns draw(g, t, frame). */
export function setScene({ film: f, tierName, name, seats, link, art, plate }) {
  const full = String(name || '').trim().toUpperCase(); 
  const R = rng(11);

  // ----- the card with their name -----
  const CW = 1180; const CH = Math.round(CW * f.ratio); const card = canvasOf(CW, CH); const cg = card.getContext('2d');
  const ink = canvasOf(CW, CH); const ig = ink.getContext('2d'); ig.textBaseline = 'alphabetic';
  let px = f.name.size * CW; const setInk = () => { ig.font = `${f.name.weight} ${px}px ${FINE}`; }; setInk();
  let nameW = widthOf(ig, full, px * f.name.space); const maxW = f.name.max * CW; if (nameW > maxW) { px *= maxW / nameW; setInk(); nameW = widthOf(ig, full, px * f.name.space); }
  const nx = f.name.x * CW; const ny = f.name.y * CH + f.name.size * CW * 1.02;
  const dark = f.name.ink[0] === f.name.ink[1];
  if (dark) { ig.fillStyle = 'rgba(255,255,255,0.65)'; type(ig, full, nx, ny + 1.6, px * f.name.space, 0); }
  const q = ig.createLinearGradient(0, ny - px * 0.7, 0, ny); q.addColorStop(0, f.name.ink[0]); q.addColorStop(1, f.name.ink[1]); ig.fillStyle = q; type(ig, full, nx, ny, px * f.name.space, 0);
  const hotInk = canvasOf(CW, CH); const hg = hotInk.getContext('2d'); hg.shadowColor = f.name.hot; hg.shadowBlur = 16; hg.font = ig.font; hg.fillStyle = '#FFFFFF'; type(hg, full, nx, ny, px * f.name.space, 0); type(hg, full, nx, ny, px * f.name.space, 0);
  const tipAt = (h) => { const k = clamp((h - f.write[0]) / (f.write[1] - f.write[0])); const n = Math.max(4, full.length); return { k, x: nx + nameW * k + px * 0.07 * Math.cos(k * n * TAU), y: ny - px * 0.32 + px * (0.24 * Math.sin(k * n * TAU) + 0.1 * Math.sin(k * n * 2.3 * TAU + 1)) }; };

  // ----- their name, over the card -----
  const BW = 720; const BH = 460; const big = canvasOf(BW, BH); const bg = big.getContext('2d'); const lit = canvasOf(BW, BH); const lg = lit.getContext('2d'); const fill = canvasOf(BW, BH); const fg = fill.getContext('2d');
  // In the hand of the wordmark on the cards, and no wider than two thirds of the card (owner: "chota kro ... premium look").
  const own = firstName(name); const hand = own === own.toUpperCase() || own === own.toLowerCase() ? own.charAt(0).toUpperCase() + own.slice(1).toLowerCase() : own;
  bg.font = `400 100px ${SCRIPT}`; const bp = Math.min(190, 47000 / Math.max(1, bg.measureText(hand).width)); const LINE = BH - 150; // where it stands
  const drawBig = (g) => { g.save(); g.translate(BW / 2, LINE); g.font = `400 ${bp}px ${SCRIPT}`; g.textAlign = 'center'; g.fillText(hand, 0, 0); g.lineWidth = bp * 0.008; g.strokeStyle = g.fillStyle; g.strokeText(hand, 0, 0); g.restore(); };
  fg.fillStyle = '#FFF'; drawBig(fg); fg.globalCompositeOperation = 'source-atop';
  const bq = fg.createLinearGradient(BW / 2 - 200, LINE - bp * 0.8, BW / 2 + 200, LINE + bp * 0.25); [0, 1, 4, 3, 1, 0].forEach((n, i) => bq.addColorStop(i / 5, f.big[n])); fg.fillStyle = bq; fg.fillRect(0, 0, BW, BH);
  for (const [blur, a] of [[34, 0.55], [9, 0.35]]) { bg.save(); bg.shadowColor = `rgba(${f.glow},${a})`; bg.shadowBlur = blur; bg.drawImage(fill, 0, 0); bg.restore(); }
  // where the light has to go to build it
  const S = 3; const tiny = canvasOf(BW / S, BH / S); const tg = tiny.getContext('2d', { willReadFrequently: true }); tg.drawImage(fill, 0, 0, tiny.width, tiny.height); let spots = [];
  try { const d = tg.getImageData(0, 0, tiny.width, tiny.height).data; for (let y = 0; y < tiny.height; y++) for (let x = 0; x < tiny.width; x++) if (d[(y * tiny.width + x) * 4 + 3] > 110) spots.push([x * S, y * S]); } catch { spots = []; }
  const N = Math.min(620, spots.length); const motes = Array.from({ length: N }, () => { const [x, y] = spots[Math.floor(R() * spots.length)]; const a = R() * TAU; const d = 420 + R() * 460; return { x: x + R() * S, y: y + R() * S, sx: W / 2 + Math.cos(a) * d, sy: 700 + Math.sin(a) * d * 1.1, d: R() * 0.45, b: (R() - 0.5) * 320, r: 1 + R() * 1.9, c: R() < 0.62 ? 0 : 1 }; });
  const bits = Array.from({ length: 420 }, () => ({ at: R(), a: -Math.PI * (0.05 + R() * 0.95), v: 90 + R() * 520, life: 0.3 + R() * 0.85, r: 0.8 + R() * 1.8, c: R() < 0.62 ? 0 : 1 }));
  const air = Array.from({ length: 46 }, () => ({ x: R() * W, y: R() * H, v: 8 + R() * 26, r: 0.8 + R() * 2.2, p: R() * TAU, w: 0.6 + R() * 1.6 }));

  // ----- the room without the card, its soft copy, and the card's shadow -----
  const softA = canvasOf(60, 107); softA.getContext('2d').drawImage(plate, 0, 0, 60, 107); const soft = canvasOf(180, 320); const sg = soft.getContext('2d'); sg.imageSmoothingQuality = 'high'; sg.drawImage(softA, 0, 0, 180, 320);
  const shade = canvasOf(360, 260); const hg2 = shade.getContext('2d'); hg2.shadowColor = 'rgba(0,0,0,0.9)'; hg2.shadowBlur = 38; hg2.shadowOffsetX = 1000; hg2.fillStyle = '#000'; hg2.fillRect(-1000 + 50, 50, 260, 160);

  const room = (g, h) => {
    const wide = smooth(f.cut - 0.02, f.cut + 0.02, h); const z = wide ? 1.05 + (h - f.cut) * 0.011 : 1.0 + smooth(0.2, 1.1, h) * 0.22; const w = W * z; const hh = H * z; const oy = wide ? 0.36 : 0.30;
    g.drawImage(plate, (W - w) / 2, (H - hh) * oy, w, hh);
    const near = wide ? 0 : smooth(0.2, 0.95, h); if (near > 0) { g.globalAlpha = near; g.drawImage(soft, (W - w) / 2, (H - hh) * oy, w, hh); g.globalAlpha = 1; }
    if (wide && f.quiet) { g.globalAlpha = f.quiet * smooth(f.cut, f.cut + 0.6, h); g.drawImage(soft, (W - w) / 2, (H - hh) * oy, w, hh); g.globalAlpha = 1; }
    const d = wide ? smooth(f.cut, f.cut + 0.9, h) : near * 0.75; if (d > 0) { g.globalCompositeOperation = 'multiply'; g.globalAlpha = d; g.fillStyle = f.dim; g.fillRect(0, 0, W, H); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  };
  /** The card's face at this moment, on its own canvas. */
  const face = (h, turn) => {
    cg.globalCompositeOperation = 'source-over'; cg.globalAlpha = 1; cg.clearRect(0, 0, CW, CH); cg.drawImage(art, 0, 0, CW, CH);
    if (f.tier) { cg.font = `500 ${CW * 0.029}px ${FINE}`; cg.fillStyle = '#E3E7ED'; cg.textBaseline = 'middle'; type(cg, f.tier.toUpperCase(), CW * 0.338, CH * 0.345, CW * 0.0075); cg.textBaseline = 'alphabetic'; }
    const w = tipAt(h);
    if (w.k > 0) {
      cg.save(); cg.beginPath(); cg.rect(0, ny - px * 1.5, w.k >= 1 ? CW : w.x, px * 2.4); cg.clip(); cg.drawImage(ink, 0, 0);
      const cool = 1 - smooth(f.write[1], f.write[1] + 0.9, h); // fresh letters still glow behind the point
      if (cool > 0) { const x0 = Math.max(0, w.x - 210); cg.beginPath(); cg.rect(x0, ny - px * 1.5, 260, px * 2.4); cg.clip(); cg.globalAlpha = cool; cg.drawImage(hotInk, 0, 0); }
      cg.restore();
    }
    cg.globalCompositeOperation = 'source-atop';
    const sx = CW * (1.3 + turn * 2.4); const s = cg.createLinearGradient(sx - 330, 0, sx + 330, 150); s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(0.46, 'rgba(255,255,255,0.10)'); s.addColorStop(0.5, 'rgba(255,255,255,0.46)'); s.addColorStop(0.54, 'rgba(255,255,255,0.10)'); s.addColorStop(1, 'rgba(255,255,255,0)'); cg.fillStyle = s; cg.fillRect(0, 0, CW, CH);
    cg.fillStyle = turn < 0 ? `rgba(0,0,0,${Math.min(0.3, -turn * 0.7)})` : `rgba(0,0,0,${Math.min(0.2, turn * 0.4)})`; cg.fillRect(0, 0, CW, CH);
  };
  /** The card in space: upright slices, each at its own distance. Returns where a point of the card is on screen. */
  const place = (g, p, alpha = 1) => {
    const F = 1500; const c = Math.cos(p.turn); const s = Math.sin(p.turn); const ch = p.w * f.ratio;
    const at = (u) => { const z = F / (F + u * p.w * s); return { x: u * p.w * c * z, z }; };
    g.save(); g.globalAlpha = alpha; g.translate(p.x, p.y); g.rotate(p.roll);
    const n = Math.abs(p.turn) < 0.002 ? 1 : Math.ceil(p.w / 7);
    for (let i = 0; i < n; i++) { const u0 = i / n - 0.5; const u1 = (i + 1) / n - 0.5; const a = at(u0); const b = at(u1); const z = (a.z + b.z) / 2; const over = i < n - 1 ? 0.7 : 0; g.drawImage(card, (u0 + 0.5) * CW, 0, CW / n, CH, a.x, -ch * z / 2, b.x - a.x + over, ch * z); }
    g.restore();
    return (cx, cy) => { const m = at(cx / CW - 0.5); const y = (cy / CH - 0.5) * ch * m.z; const cr = Math.cos(p.roll); const sr = Math.sin(p.roll); return { x: p.x + m.x * cr - y * sr, y: p.y + m.x * sr + y * cr }; };
  };
  const hero = { x: W / 2, y: H * 0.136 + (W * 0.78 * f.ratio) / 2, w: W * 0.78, turn: 0, roll: 0 };
  const pose = (h) => {
    if (h < f.cut) { // the dive to the name, then along it
      const k = smooth(0.15, 1.0, h); const m = smooth(f.write[0], f.write[1], h); const w = mix(1130, 1200, smooth(0.9, f.cut, h)); const run = nx + nameW * mix(0.18, 0.62, m);
      const near = { x: Math.min(W * 0.47 + (0.5 - run / CW) * w, w / 2 + 34), y: 640 + (0.5 - (ny - px * 0.3) / CH) * w * f.ratio, w, turn: mix(0.20, -0.10, m), roll: mix(-0.05, 0.015, m) };
      return Object.fromEntries(Object.keys(hero).map((q2) => [q2, mix(hero[q2], near[q2], k)]));
    }
    const a = h - f.cut; const set = smooth(0, f.words - f.cut, a);
    return { x: W / 2 + Math.sin(a * 0.7) * 5, y: 716 + Math.sin(a * 1.1) * 5, w: mix(520, 566, set), turn: mix(-0.62, 0, out3(a / (f.words - f.cut))) + Math.sin(a * 0.9) * 0.05 * set, roll: mix(0.05, -0.02, set) };
  };
  const glow = (g, x, y, r, c) => { const k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, c); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); };
  const title = (g, t) => { // over the film: who it is about
    const a = smooth(0.45, 1.15, t) * (1 - smooth(2.7, 3.3, t)); if (a <= 0) return;
    const sh = g.createLinearGradient(0, H * 0.70, 0, H); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(0.55, 'rgba(0,0,0,0.62)'); sh.addColorStop(1, 'rgba(0,0,0,0.75)'); g.globalAlpha = a; g.fillStyle = sh; g.fillRect(0, H * 0.70, W, H * 0.30);
    g.fillStyle = f.soft; g.font = `600 21px ${FINE}`; type(g, 'SORA LIFESTYLE PRESENTS', W / 2, 1066, 7);
    let s = 62; const gap = () => s * mix(0.10, 0.22, out3((t - 0.45) / 2.8)); const words = latin(full) ? full : name; g.font = `500 ${s}px ${FINE}`; const ww = widthOf(g, words, s * 0.22); if (ww > 620) { s *= 620 / ww; g.font = `500 ${s}px ${FINE}`; }
    const n = letters(words); let x = W / 2 - widthOf(g, words, gap()) / 2; g.fillStyle = f.text; g.shadowColor = `rgba(${f.glow},0.9)`; g.shadowBlur = 18;
    if (latin(words)) n.forEach((c, i) => { g.globalAlpha = a * smooth(0.6 + i * 0.05, 1.2 + i * 0.05, t); g.fillText(c, x, 1140); x += g.measureText(c).width + gap(); }); else g.fillText(words, W / 2 - g.measureText(words).width / 2, 1140);
    g.shadowBlur = 0; g.globalAlpha = a; g.fillStyle = f.soft; const rw = 150 * out3((t - 0.9) / 1.4); g.fillRect(W / 2 - rw, 1172, rw * 2, 1); g.globalAlpha = 1;
  };
  const group = (g, h, p) => { // the name behind, the card in front
    const b = smooth(f.gather[0] + 0.5, f.gather[1] + 0.1, h);
    if (b > 0) { const slide = (h - f.cut) * -2.2; const z = 1 + (h - f.cut) * 0.004; const bw = BW * z; const x = (W - bw) / 2 + slide * 0.4; const y = STAND - LINE * z; g.globalAlpha = b; g.drawImage(big, x, y, bw, BH * z);
      const w = (h - f.gather[1] - 0.1) / 1.5; if (w > 0 && w < 1) { lg.globalCompositeOperation = 'source-over'; lg.clearRect(0, 0, BW, BH); lg.drawImage(fill, 0, 0); lg.globalCompositeOperation = 'source-in'; const c = -120 + w * 960; const k = lg.createLinearGradient(c - 110, 0, c + 110, 60); k.addColorStop(0, 'rgba(255,255,255,0)'); k.addColorStop(0.5, 'rgba(255,255,255,0.95)'); k.addColorStop(1, 'rgba(255,255,255,0)'); lg.fillStyle = k; lg.fillRect(0, 0, BW, BH); g.globalCompositeOperation = 'lighter'; g.drawImage(lit, x, y, bw, BH * z); g.globalCompositeOperation = 'source-over'; }
      g.globalAlpha = 1; }
    const c = smooth(f.gather[0] + 0.1, f.gather[0] + 0.9, h); // the word over it
    if (c > 0) { g.globalAlpha = c; g.fillStyle = f.soft; g.font = `600 27px ${FINE}`; const y = STAND - 176; type(g, 'CONGRATULATIONS', W / 2, y + (1 - c) * 14, mix(4, 9, c)); const ww = widthOf(g, 'CONGRATULATIONS', 9) / 2 + 22; const l = 64 * c; g.fillRect(W / 2 - ww - l, y - 9, l, 1.2); g.fillRect(W / 2 + ww, y - 9, l, 1.2); g.globalAlpha = 1; }
    g.globalAlpha = 0.85; g.drawImage(shade, p.x - p.w * 0.70, p.y - p.w * 0.44, p.w * 1.40, p.w * 0.98); g.globalAlpha = 1;
    return place(g, p);
  };
  const mirror = canvasOf(W / 2, 200); const mg = mirror.getContext('2d');
  const words = (g, h) => {
    const a = h - f.words; if (a <= 0) return; const up = (d) => { const k = out3((a - d) / 0.8); g.globalAlpha = k; return (1 - k) * 22; };
    let y = up(0); g.fillStyle = f.soft; g.font = `600 22px ${FINE}`; type(g, `SORA ${tierName.toUpperCase()} MEMBER`, W / 2, 978 + y, 8);
    y = up(0.18); g.fillStyle = f.text; g.shadowColor = `rgba(${f.glow},0.55)`; g.shadowBlur = 20; g.font = `500 56px ${FINE}`; const [l1, l2] = f.line; const w1 = g.measureText(`${l1} `).width; g.font = `italic 500 56px ${FINE}`; const w2 = g.measureText(l2).width; const k = Math.min(1, 640 / (w1 + w2)); g.save(); g.translate(W / 2, 1040 + y); g.scale(k, k); g.fillText(l2, -(w1 + w2) / 2 + w1, 0); g.font = `500 56px ${FINE}`; g.fillText(l1, -(w1 + w2) / 2, 0); g.restore(); g.shadowBlur = 0;
    if (seats > 0) { y = up(0.36); g.fillStyle = f.text; g.font = `500 27px ${FINE}`; type(g, `One of only ${Number(seats).toLocaleString('en-IN')} ${tierName} members`, W / 2, 1086 + y, 0.6); }
    y = up(0.7); g.font = `600 27px ${FINE}`; const lw = widthOf(g, link, 1.2); const pw = lw + 84; const py = 1128 + y; g.beginPath(); if (g.roundRect) g.roundRect(W / 2 - pw / 2, py, pw, 62, 31); else g.rect(W / 2 - pw / 2, py, pw, 62); g.fillStyle = 'rgba(0,0,0,0.42)'; g.fill(); g.strokeStyle = f.soft; g.lineWidth = 1.4; g.stroke(); g.fillStyle = f.text; type(g, link, W / 2, py + 40, 1.2);
    y = up(0.9); g.fillStyle = f.soft; g.font = `600 17px ${FINE}`; type(g, 'SORA LIFESTYLE', W / 2, 1230 + y, 9); g.globalAlpha = 1;
  };

  return function draw(g, t, frame) {
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.shadowBlur = 0; g.textBaseline = 'alphabetic'; g.imageSmoothingQuality = 'high';
    const h = t - f.hero;
    if (h < 0) { if (frame) g.drawImage(frame, 0, 0, W, H); else { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); } title(g, t); return; }
    room(g, h); const p = pose(h); face(h, p.turn);
    let on;
    if (h >= f.cut) {
      on = group(g, h, p);
      // the floor gives it all back, broken up by the water
      const m = smooth(f.cut, f.cut + 0.7, h) * 0.34; const floor = 902; mg.globalCompositeOperation = 'source-over'; mg.clearRect(0, 0, W / 2, 200); mg.drawImage(g.canvas, 0, floor - 400, W, 400, 0, 0, W / 2, 200); mg.globalCompositeOperation = 'destination-in'; const fade = mg.createLinearGradient(0, 0, 0, 200); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, '#000'); mg.fillStyle = fade; mg.fillRect(0, 0, W / 2, 200);
      const rows = 50; for (let i = 0; i < rows; i++) { const y = i / rows; const dx = f.water ? Math.sin(i * 0.9 + h * 3.1) * (1 + y * 9) : 0; g.globalAlpha = m; g.drawImage(mirror, 0, 200 - (i + 1) * 4, W / 2, 4, dx, floor + i * 7.6, W, 7.8); } g.globalAlpha = 1;
      const low = g.createLinearGradient(0, 900, 0, H); low.addColorStop(0, 'rgba(0,0,0,0)'); low.addColorStop(1, 'rgba(0,0,0,0.62)'); g.globalAlpha = smooth(f.words - 0.5, f.words + 0.4, h); g.fillStyle = low; g.fillRect(0, 900, W, H - 900); g.globalAlpha = 1;
    } else on = place(g, p);

    g.globalCompositeOperation = 'lighter'; const dot = (x, y, r, c, a) => { g.fillStyle = `rgba(${f.dust[c]},${a})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
    for (const d of air) { const y = ((d.y - h * d.v) % H + H) % H; dot(d.x + Math.sin(h * d.w + d.p) * 14, y, d.r, 0, 0.18 + 0.32 * Math.abs(Math.sin(h * d.w * 1.4 + d.p))); }
    // the point that writes, and what flies off it
    const [w0, w1] = f.write;
    if (h > w0 - 0.1 && h < Math.min(f.cut, w1 + 1.2)) {
      if (h <= w1 + 0.06) { const w = tipAt(h); const c = on(w.x, w.y); glow(g, c.x, c.y, 190, `rgba(${f.glow},0.5)`); glow(g, c.x, c.y, 62, `rgba(${f.dust[0]},0.85)`); glow(g, c.x, c.y, 22, 'rgba(255,255,255,1)'); g.strokeStyle = `rgba(${f.dust[0]},0.5)`; g.lineCap = 'round'; for (let i = 1; i < 9; i++) { const a = tipAt(h - i * 0.016); const b = tipAt(h - (i - 1) * 0.016); const A = on(a.x, a.y); const B = on(b.x, b.y); g.lineWidth = 11 * (1 - i / 9); g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke(); } }
      for (const b of bits) { const born = w0 + b.at * (w1 - w0); const age = h - born; if (age <= 0 || age >= b.life) continue; const w = tipAt(born); const c = on(w.x, w.y); const e = (1 - Math.exp(-1.6 * age)) / 1.6; const k = 1 - age / b.life; dot(c.x + Math.cos(b.a) * b.v * e, c.y + Math.sin(b.a) * b.v * e + 330 * age * age, b.r * (0.5 + k), b.c, Math.min(1, k * 1.5)); }
    }
    // the light that builds the name
    const [g0, g1] = f.gather; const y0 = STAND - LINE;
    if (h > g0 - 0.2 && h < g1 + 0.7) for (const m of motes) { const k = clamp((h - g0 + 0.2 - m.d) / (g1 - g0 - 0.35)); if (k <= 0) continue; const e = 1 - (1 - k) ** 2.4; const s = Math.sin(e * Math.PI) * m.b; const x = mix(m.sx, m.x, e) + s; const y = mix(m.sy, m.y + y0, e) - s * 0.5; if (y > p.y - p.w * f.ratio / 2 - 6 && k > 0.85) continue; dot(x, y, m.r * (1 + (1 - e)), m.c, (0.25 + 0.75 * e) * (1 - smooth(g1 + 0.1, g1 + 0.7, h))); }
    const flare = Math.exp(-(((h - g1) / 0.22) ** 2)); if (flare > 0.02) glow(g, W / 2, 310, 460, `rgba(${f.glow},${0.38 * flare})`);
    const flash = h < 0.5 ? 1 - h / 0.5 : 0; if (flash > 0) { g.fillStyle = `rgba(255,248,232,${0.5 * flash * flash})`; g.fillRect(0, 0, W, H); }
    const snap = 1 - clamp(Math.abs(h - f.cut) / 0.14); if (snap > 0) { g.fillStyle = `rgba(${f.dust[0]},${0.6 * snap})`; g.fillRect(0, 0, W, H); }
    g.globalCompositeOperation = 'source-over'; words(g, h);
  };
}
