// ============================================================
// How a SORA store looks (owner, 2026-12-22: "creator apna store khud decorate kr ske, colour layout theme a to z …
// themes and layout luxury hone chahiye"). Everything here is a choice from a curated set or a colour made safe: the
// ink on a background and the ink on a button are worked out for contrast, so no choice can make a store unreadable.
// The owner's design is stored as JSON (creator_stores.design, 0074); normalizeDesign() is the only way it is read.
// ============================================================
import { profileHandle } from './shopGrowth.js';

const T = (id, name, mood, bg, surface, ink, muted, accent, on, wall, trim) => ({ id, name, mood, bg, surface, ink, muted, accent, on, wall, trim });
export const SHOP_THEMES = Object.freeze([
  T('ivory', 'Ivory Maison', 'Warm stone, aged brass', '#F7F2E9', '#FFFDF9', '#241F18', '#756B5C', '#8F6B2E', '#FFFFFF', '#EADFCB', '#B8935A'),
  T('emerald', 'Emerald Salon', 'Deep green, soft gold', '#0E2A20', '#143629', '#F3EBD8', '#B4C6BA', '#DDBB74', '#1A1407', '#123226', '#C9A35C'),
  T('noir', 'Noir Privé', 'Black lacquer, champagne', '#0C0C0E', '#17171B', '#F4F0E8', '#A9A59D', '#D8B777', '#15110A', '#141417', '#A98A53'),
  T('oxblood', 'Oxblood Club', 'Wine leather, candlelight', '#2B0E14', '#3A161E', '#F8EBDD', '#D3B2A6', '#E3B36B', '#240A0F', '#3A131B', '#B98645'),
  T('sapphire', 'Sapphire Hour', 'Midnight blue, silver', '#0D1A33', '#152647', '#EEF2FA', '#A9B7D2', '#C9D3E6', '#0D1A33', '#142548', '#8FA0C2'),
  T('rosewater', 'Rosewater', 'Powder pink, rose bronze', '#FAF0EE', '#FFFCFB', '#3A2024', '#866367', '#A34E5C', '#FFFFFF', '#F1DAD6', '#C08B7E'),
  T('jade', 'Jade Garden', 'Celadon, pressed leaves', '#EDF2EB', '#FCFEFB', '#1D2E22', '#5D6F61', '#3F6B4C', '#FFFFFF', '#D6E2D3', '#8DA684'),
  T('riviera', 'Riviera', 'Sea glass, white linen', '#EDF4F5', '#FFFFFF', '#12303A', '#567079', '#1F6A7D', '#FFFFFF', '#CFE2E5', '#7FA9B1'),
  T('terracotta', 'Terracotta Court', 'Sunbaked clay, cream', '#FBF1E8', '#FFFCF8', '#38200F', '#82644F', '#A9502A', '#FFFFFF', '#EFD5BF', '#C48A5E'),
  T('amethyst', 'Amethyst', 'Smoky violet, moonlight', '#1D1530', '#2A2042', '#F2ECFB', '#BBADD4', '#CDB4F0', '#1D1530', '#281D42', '#9880C4'),
  T('pearl', 'Pearl Gallery', 'Museum white, graphite', '#F6F6F4', '#FFFFFF', '#1A1B1D', '#66686C', '#2B2D31', '#FFFFFF', '#E9E9E6', '#B4B4AF'),
  T('marigold', 'Marigold Mahal', 'Festive gold, deep plum', '#331126', '#451A35', '#FCEEDB', '#DCB6BE', '#F0B84E', '#2A0B1E', '#471936', '#D29A3C'),
]);
export const shopTheme = (id) => SHOP_THEMES.find((t) => t.id === id) || SHOP_THEMES[0];
// The themes of 0062 stores, on the nearest new one.
const OLD_THEME = { forest: 'emerald', noir: 'noir', blush: 'rosewater', sage: 'jade', ocean: 'riviera', sunset: 'terracotta', lavender: 'amethyst', ivory: 'ivory', festive: 'marigold' };

// Heading + body. `load` is what Google Fonts is asked for, only when a store uses it (Playfair and Inter are on every page).
export const SHOP_FONTS = Object.freeze([
  { id: 'maison', name: 'Maison', head: '"Playfair Display", Georgia, serif', body: 'Inter, system-ui, sans-serif', load: '', track: '-.01em' },
  { id: 'couture', name: 'Couture', head: '"Cormorant Garamond", Georgia, serif', body: 'Jost, Inter, sans-serif', load: 'Cormorant+Garamond:wght@500;600&family=Jost:wght@400;500;600', track: '-.01em', big: 1.14 },
  { id: 'deco', name: 'Deco', head: 'Cinzel, Georgia, serif', body: 'Jost, Inter, sans-serif', load: 'Cinzel:wght@500;600&family=Jost:wght@400;500;600', track: '.02em', big: 0.88 },
  { id: 'milano', name: 'Milano', head: 'Italiana, Georgia, serif', body: 'Inter, system-ui, sans-serif', load: 'Italiana', track: '.01em', big: 1.08 },
  { id: 'classic', name: 'Classic', head: 'Marcellus, Georgia, serif', body: 'Inter, system-ui, sans-serif', load: 'Marcellus', track: '0' },
  { id: 'modern', name: 'Modern', head: 'Jost, Inter, sans-serif', body: 'Jost, Inter, sans-serif', load: 'Jost:wght@400;500;600', track: '-.02em' },
  { id: 'signature', name: 'Signature', head: '"Great Vibes", "Playfair Display", serif', body: 'Inter, system-ui, sans-serif', load: 'Great+Vibes', track: '0', big: 1.26 },
]);
export const shopFont = (id) => SHOP_FONTS.find((f) => f.id === id) || SHOP_FONTS[0];
/** Ask for a store's fonts, once each. */
export function loadShopFont(id) {
  const f = shopFont(id); if (!f.load || typeof document === 'undefined' || document.querySelector(`link[data-shop-font="${f.id}"]`)) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${f.load}&display=swap`; l.setAttribute('data-shop-font', f.id); document.head.appendChild(l);
}

const opt = (id, name, hint) => ({ id, name, hint });
export const FRONTS = Object.freeze([
  opt('boutique', 'Boutique', 'Striped awning, brass windows, marble base'), opt('mahal', 'Mahal', 'Cusped arches, jaali screens, marigolds'),
  opt('salon', 'Salon', 'Velvet drapes, chandelier, gilt arches'), opt('arches', 'Marble arches', 'Three lit arches in a fluted wall'),
  opt('gallery', 'Gallery', 'Gilded frames under picture lights'), opt('night', 'After dark', 'Black marble, velvet windows, your name in lights'),
  opt('photo', 'Your photo', 'A cover photo you upload'), opt('name', 'Name only', 'Just your name, beautifully set'),
  // The house bought with SORA Points before 2026-12-22 (0071): offered only to a store that has one, and it's their front until they choose another.
  opt('earned', 'Your points house', 'The one you bought with SORA Points'),
]);
export const hasEarnedFront = (store) => ['boutique', 'maison', 'flagship'].includes(store?.level);
export const frontsFor = (store) => FRONTS.filter((f) => f.id !== 'earned' || hasEarnedFront(store));
export const CARDS = Object.freeze([
  opt('classic', 'Classic', 'Clean card, two in a row'), opt('framed', 'Framed', 'A fine border, like a print'), opt('tall', 'Tall', 'Long portraits, fashion first'),
  opt('editorial', 'Editorial', 'One large picture at a time'), opt('list', 'List', 'Compact rows, quick to scan'),
]);
export const CORNERS = Object.freeze([opt('sharp', 'Sharp', ''), opt('soft', 'Soft', ''), opt('round', 'Round', '')]);
export const BUTTONS = Object.freeze([opt('solid', 'Solid', ''), opt('outline', 'Outline', ''), opt('text', 'Quiet', '')]);
export const TEXTURES = Object.freeze([opt('none', 'Plain', ''), opt('silk', 'Silk', ''), opt('velvet', 'Velvet', ''), opt('marble', 'Marble', ''), opt('damask', 'Brocade', ''), opt('jaali', 'Jaali', ''), opt('quilted', 'Quilted', ''), opt('linen', 'Linen', ''), opt('dust', 'Gold leaf', '')]);
export const SECTION_TYPES = Object.freeze([
  opt('picks', 'My favourites', 'The products you star, first'), opt('collections', 'Collections', 'Buttons for your shelves and SORA’s categories'),
  opt('look', 'Shop the look', 'Your photo with the products in it'), opt('shelf', 'A shelf', 'One of your own shelves, in a row'),
  opt('story', 'My story', 'A few words from you, with a photo'), opt('banner', 'Banner', 'A photo and a line, opening a shelf'),
  opt('quote', 'A line', 'One sentence, large'), opt('all', 'Everything', 'The full store, with search and filters'),
]);

const SIDES = ['left', 'right'];
const has = (list, id, d) => (list.some((x) => x.id === id) ? id : d);
const text = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const hex = (v) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toUpperCase() : null);
const media = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);
const ref = (v) => (/^[wfh]:[A-Za-z0-9-]{1,60}$/.test(String(v || '')) ? String(v) : null);
const handle = profileHandle;   // a name too short to be a profile is not shown as a link (shopGrowth.js)

export const DEFAULT_SECTIONS = Object.freeze([{ id: 's1', type: 'picks', on: true, title: '' }, { id: 's2', type: 'collections', on: true, title: '' }, { id: 's3', type: 'all', on: true, title: '' }]);

function section(raw, i) {
  if (!raw || typeof raw !== 'object' || !SECTION_TYPES.some((t) => t.id === raw.type)) return null;
  const s = { id: text(raw.id, 12) || `s${i + 1}`, type: raw.type, on: raw.type === 'all' || raw.on !== false, title: text(raw.title, 60) };
  if (['story', 'quote', 'banner'].includes(s.type)) s.text = text(raw.text, s.type === 'story' ? 600 : 160);
  if (['story', 'look', 'banner'].includes(s.type)) s.photo = media(raw.photo);
  if (['shelf', 'banner'].includes(s.type)) s.shelf = text(raw.shelf, 30);
  if (s.type === 'look') {
    s.dots = (Array.isArray(raw.dots) ? raw.dots : []).slice(0, 6).map((d) => ({ x: Math.min(96, Math.max(4, Math.round(Number(d?.x) || 50))), y: Math.min(96, Math.max(4, Math.round(Number(d?.y) || 50))), ref: ref(d?.ref) })).filter((d) => d.ref);
  }
  return s;
}

/** A store's design, always complete and always safe to draw, from whatever is stored. */
export function normalizeDesign(raw, store = {}) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const list = (Array.isArray(d.sections) ? d.sections : []).slice(0, 14).map(section).filter(Boolean);
  const seen = new Set(); for (const s of list) { while (seen.has(s.id)) s.id += 'x'; seen.add(s.id); }
  if (!list.some((s) => s.type === 'all')) list.push(...(list.length ? [{ id: 'all', type: 'all', on: true, title: '' }] : DEFAULT_SECTIONS.map((s) => ({ ...s }))));
  const c = d.chirpy && typeof d.chirpy === 'object' ? d.chirpy : {}; const l = d.links && typeof d.links === 'object' ? d.links : {};
  return {
    theme: SHOP_THEMES.some((t) => t.id === d.theme) ? d.theme : OLD_THEME[store.theme] || 'ivory',
    bg: hex(d.bg), accent: hex(d.accent),
    font: has(SHOP_FONTS, d.font, 'maison'), front: has(frontsFor(store), d.front, hasEarnedFront(store) ? 'earned' : 'boutique'), card: has(CARDS, d.card, 'classic'),
    corner: has(CORNERS, d.corner, 'soft'), button: has(BUTTONS, d.button, 'solid'), texture: has(TEXTURES, d.texture, 'none'),
    cover: media(d.cover), logo: media(d.logo), notice: text(d.notice, 90),
    chirpy: { on: c.on !== false, line: text(c.line, 90), side: SIDES.includes(c.side) ? c.side : 'left' },
    links: { instagram: handle(l.instagram), youtube: handle(l.youtube) },
    sections: list,
  };
}

// ---------- colour ----------
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) => `#${a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
export const mix = (a, b, k) => { const x = rgb(a); const y = rgb(b); return toHex(x.map((v, i) => v + (y[i] - v) * k)); };
const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const DARK = '#1B1713'; const LIGHT = '#FBF6EC';
const readable = (on) => (contrast(on, DARK) >= contrast(on, LIGHT) ? DARK : LIGHT);
/** Move a colour towards the ink until it can be read on a background. */
function until(colour, on, want) { let c = colour; const to = readable(on); for (let i = 0; i < 12 && contrast(c, on) < want; i += 1) c = mix(c, to, 0.14); return c; }

/** A mid-tone that nothing reads well on is eased lighter or darker until text does. */
function ground(c) { const to = readable(c) === LIGHT ? '#000000' : '#FFFFFF'; let g = c; for (let i = 0; i < 14 && contrast(readable(g), g) < 7; i += 1) g = mix(g, to, 0.08); return g; }
/** The store's full palette: the theme, or the owner's own background and accent made safe. */
export function palette(design) {
  const t = shopTheme(design.theme); let p = { ...t };
  if (design.bg) {
    const own = ground(design.bg); const ink = readable(own); const dark = ink === LIGHT;
    p = { ...p, bg: own, ink, muted: until(mix(ink, own, 0.4), own, 4.5), surface: mix(own, '#FFFFFF', dark ? 0.06 : 0.72), wall: mix(own, dark ? '#FFFFFF' : '#5A4630', dark ? 0.05 : 0.1), trim: mix(own, t.trim, 0.75) };
  }
  if (design.accent) p.accent = design.accent;
  if (design.accent || design.bg) { p.accent = until(p.accent, p.bg, 3.2); p.accent = ground(p.accent) === p.accent || contrast(readable(p.accent), p.accent) >= 4.6 ? p.accent : until(p.accent, p.bg, 4.6); p.on = readable(p.accent); }
  return { ...p, dark: lum(p.bg) < 0.2 };
}
const RADIUS = { sharp: ['0px', '0px'], soft: ['12px', '10px'], round: ['24px', '999px'] };
/** The palette, fonts and shapes as CSS custom properties. */
export function shopVars(design) {
  const p = palette(design); const f = shopFont(design.font); const [r, rb] = RADIUS[design.corner];
  return {
    '--sh-bg': p.bg, '--sh-surface': p.surface, '--sh-ink': p.ink, '--sh-muted': p.muted, '--sh-accent': p.accent, '--sh-on': p.on, '--sh-wall': p.wall, '--sh-trim': p.trim,
    '--sh-line': mix(p.bg, p.ink, 0.16), '--sh-head': f.head, '--sh-body': f.body, '--sh-track': f.track, '--sh-big': f.big || 1, '--sh-r': r, '--sh-rb': rb,
  };
}

/** Ready-made looks: one tap sets the theme, type, front, cards and shapes together. Everything can still be changed after. */
export const PRESETS = Object.freeze([
  { id: 'maison', name: 'Maison', set: { theme: 'ivory', font: 'maison', front: 'boutique', card: 'classic', corner: 'soft', button: 'solid', texture: 'marble' } },
  { id: 'mahal', name: 'Mahal', set: { theme: 'marigold', font: 'deco', front: 'mahal', card: 'framed', corner: 'soft', button: 'solid', texture: 'damask' } },
  { id: 'club', name: 'Velvet Salon', set: { theme: 'oxblood', font: 'maison', front: 'salon', card: 'framed', corner: 'soft', button: 'solid', texture: 'velvet' } },
  { id: 'salon', name: 'Green Salon', set: { theme: 'emerald', font: 'couture', front: 'arches', card: 'tall', corner: 'sharp', button: 'solid', texture: 'dust' } },
  { id: 'midnight', name: 'After Dark', set: { theme: 'noir', font: 'milano', front: 'night', card: 'framed', corner: 'sharp', button: 'outline', texture: 'quilted' } },
  { id: 'rose', name: 'Rose Room', set: { theme: 'rosewater', font: 'couture', front: 'salon', card: 'classic', corner: 'round', button: 'solid', texture: 'silk' } },
  { id: 'museum', name: 'Museum', set: { theme: 'pearl', font: 'classic', front: 'gallery', card: 'tall', corner: 'sharp', button: 'outline', texture: 'marble' } },
  { id: 'coast', name: 'Coast', set: { theme: 'riviera', font: 'classic', front: 'boutique', card: 'classic', corner: 'round', button: 'solid', texture: 'linen' } },
  { id: 'jade', name: 'Jade Court', set: { theme: 'jade', font: 'couture', front: 'mahal', card: 'tall', corner: 'soft', button: 'solid', texture: 'jaali' } },
  { id: 'sapphire', name: 'Sapphire', set: { theme: 'sapphire', font: 'milano', front: 'arches', card: 'framed', corner: 'soft', button: 'solid', texture: 'velvet' } },
]);
