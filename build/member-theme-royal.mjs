// ============================================================
// SORA RUBY: the member's own site in the colours of her card (owner, 2026-12-24: "site ki theme bhi ruby ke hisab se
// kro na"). Ruby's card is emerald marble with rose gold, so this takes the finished Platinum sheet (every rule, every
// header, button, ribbon and seal of it) and turns its three colour families, wherever they are written, including
// inside the inline SVGs: navy -> emerald, wine -> bronze, yellow gold -> rose gold. Lightness is kept, so the contrast
// worked out for Platinum holds. Nothing else changes, and Platinum's own sheet is not touched.
// ============================================================
const toHsl = (r, g, b) => {
  const R = r / 255; const G = g / 255; const B = b / 255; const mx = Math.max(R, G, B); const mn = Math.min(R, G, B); const l = (mx + mn) / 2; const d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === R ? ((G - B) / d + 6) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
};
const toRgb = (h, s, l) => {
  const c = (1 - Math.abs(2 * l - 1)) * s; const x = c * (1 - Math.abs(((h / 60) % 2) - 1)); const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map((v) => Math.round((v + m) * 255));
};
/** One colour, turned. Pure. */
export function rubyColour(r, g, b) {
  const [h, s, l] = toHsl(r, g, b);
  if (s < 0.06) return [r, g, b];
  if (h >= 205 && h <= 262) return toRgb(158, Math.min(0.72, s * (l < 0.35 ? 1.02 : 0.62)), l * (l < 0.35 ? 0.86 : 1)); // navy -> emerald; green looks lighter than blue, so a touch deeper
  if (h >= 325 && h <= 353) return toRgb(20, l > 0.85 ? s * 0.9 : s * 0.62, l > 0.85 ? l : l * 0.96); // wine -> bronze
  if (h >= 34 && h <= 54 && l < 0.93) return toRgb(25, Math.min(0.72, s * 0.98), l); // gold -> rose gold
  return [r, g, b];
}
const hex = (v) => v.map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase();
export function rubyTheme(css) {
  return css
    .replace(/(#|%23)([0-9a-f]{6})\b/gi, (m, p, x) => p + hex(rubyColour(...[0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)))))
    .replace(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/gi, (m, r, g, b) => `${m.slice(0, m.indexOf('('))}(${rubyColour(+r, +g, +b).join(', ')}`)
    .replace(/silk-platinum\.webp/g, 'silk-royal.webp').replace(/wave-platinum\.webp/g, 'wave-royal.webp');
}
