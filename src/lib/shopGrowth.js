// ============================================================
// Helping a store sell (0082, owner 2026-12-24): how ready it is, what to share today, and where its visitors come from.
// Everything here is pure; the calls are in shopApi.js. Nothing invents a number, a deadline or a claim about a product.
// ============================================================

// ---------- how ready the store is ----------
const words = (t) => String(t || '').trim();
/** A line that says something: "My store" is what a new store starts with. */
const saysSomething = (t) => words(t).length >= 12 && !/^my (sora )?store$/i.test(words(t));
export const FAVOURITES = 5; export const NOTES = 3; export const STOCKED = 8;

/** The steps of a ready store, in the order that helps most, and the score out of 100. `d` is my_shop(); `shared` is my_shop_traffic().shared_ever. */
export function storeScore(d, shared = false) {
  const s = d?.store || {}; const goods = d?.goods || []; const x = s.design && typeof s.design === 'object' ? s.design : {}; const media = d?.media || [];
  const usable = (id) => id != null && media.some((m) => m.id === id && m.status !== 'rejected');
  const stars = goods.filter((g) => g.featured).length; const notes = goods.filter((g) => words(g.note).length > 2).length;
  const own = usable(x.cover) || (Array.isArray(x.sections) ? x.sections : []).some((q) => q?.on !== false && usable(q?.photo)); const l = x.links || {};
  const part = (n, of) => Math.min(1, n / of); const design = (p) => `/stores/my/design?part=${p}`;
  const steps = [
    { id: 'goods', w: 15, got: s.sell_all ? 1 : part(d?.goods_n || goods.length, STOCKED), title: `Put ${STOCKED} products in your store`, why: 'A shelf with a few things on it gives people something to compare.', act: 'Add products', to: '/stores/my/products?new=1', left: `${goods.length} of ${STOCKED}` },
    { id: 'look', w: 5, got: Object.keys(x).length ? 1 : 0, title: 'Choose a look', why: 'One tap sets the colours, the type and the shopfront.', act: 'See the looks', to: design('looks') },
    { id: 'line', w: 10, got: saysSomething(s.tagline) ? 1 : 0, title: 'Say what your store is about', why: 'One line under your name. “Gifts I’d keep for myself” beats “My store”.', act: 'Write the line', to: design('words') },
    { id: 'stars', w: 15, got: part(stars, FAVOURITES), title: `Star your ${FAVOURITES} favourites`, why: 'They fill your shop window and show first.', act: 'Pick favourites', to: '/stores/my/products', left: `${stars} of ${FAVOURITES}` },
    { id: 'notes', w: 15, got: part(notes, NOTES), title: `Say why you like ${NOTES} of them`, why: 'People buy because you like it. Tap Edit on a product and write it the way you’d tell a friend.', act: 'Write a note', to: '/stores/my/products', left: `${notes} of ${NOTES}` },
    { id: 'photo', w: 15, got: own ? 1 : 0, title: 'Add a photo of your own', why: 'You, your home, your picks on your table. It turns a page into a person.', act: 'Add a photo', to: design('photos'), hint: 'Upload it in Photos, then use it as your cover or in a story.' },
    { id: 'logo', w: 10, got: usable(x.logo) ? 1 : 0, title: 'Add your logo', why: 'A simple mark or your initials is enough.', act: 'Add a logo', to: design('photos'), hint: 'Upload it in Photos, then choose it under Shopfront.' },
    { id: 'share', w: 10, got: shared ? 1 : 0, title: 'Share your store once', why: 'Nobody walks past a store they haven’t heard of.', act: 'Share it', to: '/stores/my/share' },
    { id: 'links', w: 5, got: profileHandle(l.instagram) || profileHandle(l.youtube) ? 1 : 0, title: 'Link your Instagram or YouTube', why: 'It lets shoppers see who is behind the store.', act: 'Add a link', to: design('words') },
  ];
  const score = Math.round(steps.reduce((t, q) => t + q.w * q.got, 0));
  // Next is the step that gives the most; sharing waits until there is something on the shelf to see.
  const todo = steps.filter((q) => q.got < 1); const stocked = s.sell_all || goods.length > 0; const next = (stocked ? todo : todo.filter((q) => q.id === 'goods'))[0] || null;
  return { score: todo.length ? Math.min(99, score) : 100, steps, next, left: todo.length };
}

// ---------- links to a profile ----------
/** What an owner pastes or types ("https://instagram.com/sora.in/?hl=en", "@sora.in") as a plain name, or as typed. */
export function profileName(v) {
  const t = words(v); const m = t.match(/(?:instagram\.com|youtube\.com)\/(?:@|c\/|user\/)?([A-Za-z0-9._-]+)/i);
  return (m ? m[1] : t).replace(/^@+/, '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 40);
}
/** The name if it can be a real profile (3 characters or more), else ''. */
export const profileHandle = (v) => { const t = words(v).replace(/^@/, ''); return /^[A-Za-z0-9](?:[A-Za-z0-9._-]{1,38})[A-Za-z0-9_]$/.test(t) && !/\.\./.test(t) ? t : ''; };
export const profileUrl = (site, name) => (site === 'youtube' ? `https://www.youtube.com/@${name}` : `https://www.instagram.com/${name}/`);

// ---------- where a visitor came from ----------
export const SOURCES = { whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook', youtube: 'YouTube', qr: 'Your QR code', link: 'A link you shared', search: 'Google and other search', sora: 'SORA itself', direct: 'Typed or unknown', other: 'Other sites' };
const FROM = { wa: 'whatsapp', ig: 'instagram', fb: 'facebook', yt: 'youtube', qr: 'qr', link: 'link' };
/** A store link that remembers where it was put. */
export const taggedLink = (url, from) => (FROM[from] ? `${url}${url.includes('?') ? '&' : '?'}from=${from}` : url);
/** `inside`: the visitor was already on SORA when they opened the store. */
export function visitSource({ search = '', referrer = '', inside = false } = {}) {
  let from = null; try { from = new URLSearchParams(search).get('from'); } catch { /* no tag */ }
  if (from && Object.prototype.hasOwnProperty.call(FROM, from)) return FROM[from];
  if (inside) return 'sora';
  let host = ''; try { host = referrer ? new URL(referrer).hostname.toLowerCase() : ''; } catch { host = ''; }
  if (!host) return 'direct';
  const is = (...list) => list.some((x) => host === x || host.endsWith(`.${x}`));
  if (is('soralifestyle.in')) return 'sora'; if (is('instagram.com')) return 'instagram'; if (is('facebook.com', 'fb.com', 'fb.me')) return 'facebook';
  if (is('whatsapp.com', 'wa.me')) return 'whatsapp'; if (is('youtube.com', 'youtu.be')) return 'youtube';
  if (/(^|\.)(google|bing|duckduckgo|yahoo|ecosia)\.[a-z.]+$/.test(host)) return 'search'; return 'other';
}

// ---------- what to share today ----------
/** Days since 1970 in India, so the pick changes at midnight there. */
export const indiaDay = (now = Date.now()) => Math.floor((now + 19800000) / 86400000);
/** Supplements, juices and the like carry health claims on their packs, and a story picture is an advertisement, so they are never the day's pick. */
export const adSafe = (g) => !['supplements', 'juices-drinks', 'body-building'].includes(g?.category) && !/tablet|capsule|juice|\bdrops?\b|tonic|prash\b|sash\b|\bpain\b|sanitary|intimate|bracelet|diabet|medic/i.test(g?.name || '');
/** One product a day: the starred ones first, then the rest, in stock and with a photo. `skip` steps to the next one. */
export function todaysPick(goods, day, skip = 0) {
  const ok = (goods || []).filter((g) => g && g.in_stock && g.image && g.price > 0 && adSafe(g)); if (!ok.length) return null;
  const stars = ok.filter((g) => g.featured); const list = [...(stars.length >= 3 ? stars : [...stars, ...ok.filter((g) => !g.featured)])];
  if (stars.length >= 3 && skip >= list.length) list.push(...ok.filter((g) => !g.featured));
  return list[(day + skip) % list.length];
}
const rs = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
/** Ready words for one product. Each says the owner earns from it, which the advertising rules ask for. Facts only: name, price, the owner's own note. */
export function captionsFor(g, store, url) {
  const off = g.mrp > g.price ? ` (MRP ${rs(g.mrp)})` : ''; const end = `\n${url}\n\n#ad I earn from my store.`; const note = words(g.note).replace(/\s+/g, ' ');
  return [
    { id: 'plain', name: 'Simple', text: `${note ? `“${note}”\n\n` : ''}${g.name}, ${rs(g.price)}${off}. In my store, ${store.title}.${end}` },
    { id: 'chirpy', name: 'Funny', text: `Dil ne kaha le lo, budget ne kaha dekh lo. Dekh lo phir: ${g.name}, sirf dekhne ke paise nahi lagte.\n\n${rs(g.price)}${off}${end}` },
    { id: 'ask', name: 'Ask them', text: `Would you use this or gift it? ${g.name}, ${rs(g.price)}${off}. Tell me, and it’s in my store if you want it.${end}` },
  ];
}
