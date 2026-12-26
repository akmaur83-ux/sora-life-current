// ============================================================
// What someone says, in Chirpy's voice (owner, 2026-12-26: "talking tom jaisa ... jo bhi hum bole usi tone or speed mein ... CUTE VOICE
// MUST"). A sound goes in, the same words come out at exactly the same speed and with the same ups and downs, but from a very small
// throat. Two things make a voice small, and they are moved separately (speeding a recording up moves both and hurries the words):
//   * how fast the voice hums (pitch), moved to a small child's wherever the speaker's own voice sits;
//   * how long the throat is (formants), a third shorter for a man, less for a woman, hardly at all for a child.
// The method is pitch-synchronous overlap-add: the voice is cut into its own little pulses, each is squeezed, and they are laid out
// closer together. Plain arithmetic on this device; nothing is sent anywhere or kept.
// ============================================================
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Lower the rate by averaging, after a gentle low-pass: enough for finding pitch. */
function slower(x, by) {
  const n = Math.floor(x.length / by); const y = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; let w = 0; for (let k = -by; k < by * 2; k++) { const j = i * by + k; if (j < 0 || j >= x.length) continue; const g = 1 - Math.abs(k - (by - 1) / 2) / (by * 1.6); if (g > 0) { s += x[j] * g; w += g; } } y[i] = s / (w || 1); }
  return y;
}

/** The voice's pitch every 8 ms: { hop, f: Hz or 0 where nothing hums }. The path that changes least wins, so it doesn't jump an octave. */
export function pitchOf(x, rate) {
  const by = Math.max(1, Math.round(rate / 8000)); const s = slower(x, by); const r = rate / by; const hop = 0.008; const H = r * hop; const lo = Math.floor(r / 520); const hi = Math.ceil(r / 68); const win = Math.round(r * 0.026);
  const frames = Math.max(1, Math.floor((s.length - win - hi) / H)); let peak = 1e-9; const en = new Float32Array(frames);
  for (let i = 0; i < frames; i++) { const a = Math.floor(i * H); let e = 0; for (let k = 0; k < win; k++) e += s[a + k] * s[a + k]; en[i] = e; if (e > peak) peak = e; }
  const K = 5; const path = []; let prev = null;
  for (let i = 0; i < frames; i++) {
    const a = Math.floor(i * H); const c = [{ p: 0, cost: 0.42, bad: 0 }];
    if (en[i] > peak * 0.0012) {
      const v = new Float32Array(hi + 2);
      for (let l = lo - 1; l <= hi + 1; l++) { let d = 0; let e = 0; for (let k = 0; k < win; k++) { const y = s[a + k + l] || 0; d += s[a + k] * y; e += y * y; } v[l] = d / Math.sqrt(en[i] * e + 1e-12); }
      const top = []; for (let l = lo; l <= hi; l++) if (v[l] > 0.35 && v[l] >= v[l - 1] && v[l] > v[l + 1]) { const q = v[l - 1] - 2 * v[l] + v[l + 1]; const d = q ? (0.5 * (v[l - 1] - v[l + 1])) / q : 0; top.push({ p: l + d, v: Math.min(1, v[l] - 0.25 * (v[l - 1] - v[l + 1]) * d) - 0.055 * Math.log2(l / lo) }); } // the true top lies between samples; a shorter beat is likelier than its double
      top.sort((m, n) => n.v - m.v); for (const t of top.slice(0, K)) c.push({ p: t.p, bad: 1 - t.v });
    }
    for (const n of c) { const own = n.p ? n.bad : 0.42; if (!prev) { n.sum = own; n.from = null; continue; } let best = Infinity; for (const m of prev) { const t = m.p && n.p ? Math.min(1.2, Math.abs(Math.log2(n.p / m.p)) * 1.5) : m.p || n.p ? 0.16 : 0; if (m.sum + t < best) { best = m.sum + t; n.from = m; } } n.sum = best + own; }
    path.push(c); prev = c;
  }
  const f = new Float32Array(frames); let at = prev ? prev.reduce((m, n) => (n.sum < m.sum ? n : m)) : null;
  for (let i = frames - 1; i >= 0 && at; i--) { f[i] = at.p ? r / at.p : 0; at = at.from; }
  for (let i = 0; i < frames;) { if (!f[i]) { i += 1; continue; } let j = i; while (j < frames && f[j]) j += 1; if (j - i < 4) f.fill(0, i, j); i = j; } // a hum shorter than 30 ms is a click
  return { hop, f };
}

/** How far to move a voice whose middle pitch is `mid` Hz: { up, small, mid }. */
export function moveFor(mid) { const m = clamp(mid || 185, 75, 420); const goal = 405 + (m - 120) * 0.35; return { mid: m, up: clamp(goal / m, 1.2, 4.0), small: clamp(1.46 - (m - 110) * 0.0014, 1.12, 1.48) }; }

/** Say it like Chirpy. x: samples -1..1. Returns { y, mouth: how open, 100 a second, mid }. Same length as x. `raw`: { up, small } for the test; { swing } over 1 makes
 * the tune bigger, cross or excited, for his own recorded lines (scripts/chirpy-voice). */
export function cute(x, rate, raw = null) {
  const n = x.length; const { hop, f } = pitchOf(x, rate); const hums = [...f].filter(Boolean).sort((a, b) => a - b); const mid = hums.length > 6 ? hums[Math.floor(hums.length / 2)] : 0; const mv = { ...moveFor(mid), ...raw };
  const pitch = (t) => f[clamp(Math.round(t / rate / hop), 0, f.length - 1)] || 0;
  // ---------- where the voice's own pulses are ----------
  const marks = []; const step = Math.round(rate * 0.0055); let i = 0; let last = -1; // last: the pulse before, while the voice hums on
  while (i < n) {
    const hz = pitch(i); if (!hz) { marks.push({ at: i, T: step, hum: false }); i += step; last = -1; continue; }
    const T = rate / hz; let best = i;
    if (last < 0) { let top = -1; for (let k = 0; k < T; k++) { const v = Math.abs(x[i + k] || 0); if (v > top) { top = v; best = i + k; } } } else {
      const from = Math.round(last + T * 0.82); const to = Math.round(last + T * 1.18); const L = Math.round(T * 0.5); const skip = Math.max(1, Math.round(L / 60)); let top = -Infinity; best = Math.round(last + T);
      for (let k = from; k <= to; k++) { let d = 0; let e = 1e-9; for (let q = -L; q < L; q += skip) { const a = x[last + q] || 0; const b = x[k + q] || 0; d += a * b; e += b * b; } const v = d / Math.sqrt(e); if (v > top) { top = v; best = k; } }
    }
    if (best >= n) break; marks.push({ at: best, T, hum: true }); last = best; i = Math.round(best + T * 0.6); if (!pitch(Math.round(best + T))) { i = Math.round(best + T); last = -1; } else i = Math.max(i, best + 1);
    if (last >= 0) i = best + Math.round(T); // the next is looked for around last + T
  }
  if (!marks.length) return { y: new Float32Array(n), mouth: new Float32Array(1), mid };
  // ---------- squeeze each pulse and lay them out again ----------
  const y = new Float32Array(n + 16); const w = new Float32Array(n + 16); let k = 0; let t = marks[0].at; let odd = 7;
  while (t < n) {
    while (k + 1 < marks.length && Math.abs(marks[k + 1].at - t) <= Math.abs(marks[k].at - t)) k += 1;
    const m = marks[k]; let c = m.at; if (!m.hum) { odd = (odd * 16807) % 2147483647; c += Math.round(((odd / 2147483647) - 0.5) * step * 1.6); } // breath and hiss must not start to hum
    const half = (m.hum ? m.T : step * 1.7) / mv.small; const a = Math.ceil(t - half); const b = Math.floor(t + half);
    for (let j = Math.max(0, a); j <= b && j < n; j++) { const u = (j - t) / half; const g = 0.5 + 0.5 * Math.cos(Math.PI * u); const p = c + (j - t) * mv.small; const q = Math.floor(p); if (q < 1 || q + 2 >= n) continue; const z = p - q; const [p0, p1, p2, p3] = [x[q - 1], x[q], x[q + 1], x[q + 2]]; y[j] += g * (p1 + 0.5 * z * (p2 - p0 + z * (2 * p0 - 5 * p1 + 4 * p2 - p3 + z * (3 * (p1 - p2) + p3 - p0)))); w[j] += g; }
    t += m.hum ? m.T / (mv.up * (raw?.swing ? clamp((rate / m.T / (mid || 185)) ** (raw.swing - 1), 0.6, 1.7) : 1)) : step / mv.small;
  }
  const out = new Float32Array(n); for (let j = 0; j < n; j++) out[j] = w[j] > 0.05 ? y[j] / Math.max(0.35, w[j]) : 0;
  // ---------- as loud as he always is, soft at both ends, and how far his beak opens ----------
  const B = Math.round(rate / 100); const mouth = new Float32Array(Math.ceil(n / B)); let loud = 1e-6; for (let q = 0; q < mouth.length; q++) { let e = 0; for (let j = q * B; j < Math.min(n, (q + 1) * B); j++) e += out[j] * out[j]; mouth[q] = Math.sqrt(e / B); } const order = [...mouth].sort((a, b) => a - b); loud = Math.max(1e-5, order[Math.floor(order.length * 0.9)]);
  const gain = Math.min(30, 0.24 / loud); const edge = Math.round(rate * 0.012); for (let j = 0; j < n; j++) out[j] = Math.tanh(out[j] * gain * 1.1) / 1.1 * Math.min(1, j / edge, (n - 1 - j) / edge);
  let v = 0; for (let q = 0; q < mouth.length; q++) { const m = clamp((mouth[q] / loud - 0.10) * 1.25, 0, 1); v += (m - v) * (m > v ? 0.75 : 0.42); mouth[q] = v; }
  return { y: out, mouth, mid };
}

/** Only the talking: quiet cut from the end, a little breath kept at the start. */
export function trim(x, rate, floor) { const B = Math.round(rate / 100); let a = -1; let b = 0; for (let q = 0; q * B < x.length; q++) { let e = 0; const end = Math.min(x.length, (q + 1) * B); for (let j = q * B; j < end; j++) e += x[j] * x[j]; if (Math.sqrt(e / B) > floor) { if (a < 0) a = q; b = q; } } if (a < 0) return x.subarray(0, 0); return x.subarray(Math.max(0, (a - 6) * B), Math.min(x.length, (b + 9) * B)); }
