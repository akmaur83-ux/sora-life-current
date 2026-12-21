// ============================================================
// SORA PLATINUM — the colour remap (2026-12-21).
//
// The storefront's sheets write SORA's forest greens (and a few reds and oranges) as literal hex in hundreds of
// rules, not only through the tokens. For a Platinum member those should read navy and wine. Rather than copy
// those rules by hand (and miss the next one someone adds), this reads the built storefront sheets, finds every
// declaration whose value holds one of the colours below, and writes the same rule again, prefixed with
// `html.mt-plat` and with the colour swapped. The result goes in front of src/styles/member-theme.css in
// public/member-theme.css, which only Platinum members load.
//
// The prefix adds one class and one element to each selector, so a remapped rule beats its original and keeps
// the original's place relative to its neighbours. The parts that member-theme.css styles itself (headers, store
// bar, strip, tab bars, footer) and the pages with their own look (membership hub, wallet card, admin, creator,
// passport, the welcome film) are left out, so they can't fight it.
// No dependencies: a small parser for flat rules inside @media/@supports, which is all these sheets use.
// ============================================================

export const COLOR_MAP = {
  '#1E3A2F': '#14275C', '#1F3A2E': '#14275C', '#2C5341': '#1E3A7A', '#14261C': '#0A1430', '#16211B': '#131B36',
  '#1A3226': '#0F1D44', '#0F2A1E': '#0A1430', '#3B6E56': '#34539B', '#578D72': '#5A77B8', '#85B49F': '#9DB0DA',
  '#BEDACD': '#C8D3EC', '#E1EEE7': '#E4E9F5', '#F0F6F2': '#F2F4FA', '#F4F8F5': '#F4F2F8',
  '#4E7452': '#7A1736', '#5F8A63': '#7A1736', '#277249': '#7A1736', '#1F7A3A': '#7A1736',
  '#C2500A': '#8C1D3F', '#CC0C39': '#962244', '#007600': '#7A1736', '#B12704': '#962244', '#007185': '#1E3A7A',
  '#C7511F': '#8C1D3F', '#C45500': '#8C1D3F', '#A94F4F': '#7D6B74', '#B44343': '#7D6B74',
};
const RGB_MAP = [
  [/rgba?\(\s*30\s*,\s*58\s*,\s*47\s*([,)])/gi, 'rgba(20, 39, 92$1'],
  [/rgba?\(\s*26\s*,\s*50\s*,\s*38\s*([,)])/gi, 'rgba(15, 29, 68$1'],
  [/rgba?\(\s*20\s*,\s*38\s*,\s*28\s*([,)])/gi, 'rgba(10, 20, 48$1'],
];
const PROPS = /^(color|background|background-color|background-image|border|border-(top|right|bottom|left)(-color)?|border-color|outline|outline-color|fill|stroke|box-shadow|text-decoration-color|caret-color|accent-color|text-shadow|--[a-z0-9-]+)$/i;
// Selectors member-theme.css owns, or pages that keep their own look.
const SKIP = /sora-storebar|v2-ann|v2-hdr|fs-hdr|gs-hdr|ls-hdr|hl-hdr|tabbar|stickycats|\.ftr\b|-nav\b|-nav__|wintertop|xmastop|sora-hub|\.sc-|\.sc\b|\.mc-|\.mw|\.adm|\.ap-|\.psp|\.crp|\.crob|\.ck-|\.cs-|\.cr-|creator|passport|leaderboard|\.sl-dark|\.wl-/i;

function swap(value) {
  let out = value.replace(/#([0-9a-f]{6})\b/gi, (m, h) => COLOR_MAP[`#${h.toUpperCase()}`] || m);
  // 3-digit forms are not used for these colours; rgb() forms are:
  for (const [re, to] of RGB_MAP) out = out.replace(re, to);
  return out;
}
const touches = (value) => /#[0-9a-f]{6}\b/i.test(value) && (value.match(/#([0-9a-f]{6})\b/gi) || []).some((h) => COLOR_MAP[h.toUpperCase()])
  || RGB_MAP.some(([re]) => { re.lastIndex = 0; return re.test(value); });

function prefix(sel) {
  const s = sel.trim();
  if (!s) return null;
  if (/^:root\b/.test(s)) return `html.mt-plat${s.slice(5)}`;
  if (/^html\b/.test(s)) return `html.mt-plat${s.slice(4)}`;
  return `html.mt-plat ${s}`;
}

/** Split a selector list on top-level commas (not inside :is()/:not()). */
function splitSelectors(list) {
  const out = []; let depth = 0; let cur = '';
  for (const ch of list) {
    if (ch === '(') depth += 1; else if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out;
}

/** Split declarations on `;` outside url()/strings. */
function splitDecls(body) {
  const out = []; let depth = 0; let q = null; let cur = '';
  for (const ch of body) {
    if (q) { if (ch === q) q = null; cur += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === '(') depth += 1; else if (ch === ')') depth -= 1;
    if (ch === ';' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

/** Walk a stylesheet: returns the remapped rules as CSS text. */
export function remapCss(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  const out = [];
  function block(wrapper) {
    while (i < src.length) {
      const open = src.indexOf('{', i);
      const close = src.indexOf('}', i);
      if (close !== -1 && (open === -1 || close < open)) { i = close + 1; return; }
      if (open === -1) { i = src.length; return; }
      const head = src.slice(i, open).trim();
      i = open + 1;
      if (/^@(media|supports|container|layer)\b/i.test(head)) {
        const start = out.length;
        block(head);
        if (out.length > start) { out.splice(start, 0, `${head} {`); out.push('}'); }
        continue;
      }
      if (head.startsWith('@')) {
        // @keyframes, @font-face and the like: skip the whole block (nested braces included).
        let depth = 1;
        while (i < src.length && depth > 0) { if (src[i] === '{') depth += 1; else if (src[i] === '}') depth -= 1; i += 1; }
        continue;
      }
      const end = src.indexOf('}', i);
      const body = src.slice(i, end);
      i = end + 1;
      if (SKIP.test(head)) continue;
      const decls = splitDecls(body).map((d) => {
        const c = d.indexOf(':');
        if (c < 0) return null;
        const prop = d.slice(0, c).trim();
        const value = d.slice(c + 1).trim();
        if (!PROPS.test(prop) || !touches(value)) return null;
        return `${prop}: ${swap(value)}`;
      }).filter(Boolean);
      if (!decls.length) continue;
      const sels = splitSelectors(head).map(prefix).filter(Boolean);
      if (!sels.length) continue;
      out.push(`${sels.join(', ')} { ${decls.join('; ')}; }`);
    }
  }
  block(null);
  return out.join('\n');
}
