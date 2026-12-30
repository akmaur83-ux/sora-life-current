// The start of a scroll stays cheap (2026-12-30).  node scripts/test-scroll-cost.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
// html gets .is-scrolled as every scroll begins. A selector after it that ends in ::placeholder, * or a bare child tag makes the
// browser restyle the whole page then.
for (const f of readdirSync(new URL('../src/styles/', import.meta.url)).filter((x) => x.endsWith('.css'))) {
  for (const [sel] of read(`src/styles/${f}`).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/[^{},]*is-scrolled[^{},]*(?=[,{])/g)) assert.doesNotMatch(sel, /::placeholder|\*\s*$|>\s*svg/, `${f}: ${sel.trim()}`);
}
assert.match(read('src/lib/systemBarColor.js'), /rest = window\.setTimeout\(schedule, 220\)/, 'the bar colour is read once the scroll rests');
assert.match(read('src/components/ScrollManager.jsx'), /addEventListener\('scroll', rememberSoon/, 'the position is noted ten times a second');
console.log('all passed');
// A product card never draws a full-size photo where a copy exists.
{
  const { modicare } = JSON.parse(read('supabase/data/partners-modicare-2026-12-29.json')); globalThis.window = { devicePixelRatio: 1.25, innerWidth: 1456 };
  const { smallPhoto, productCardImageUrl } = await import('../src/lib/productImageVariants.js');
  const whole = modicare.filter((x) => /_ZoomImage__/.test(x.image) && !/HC2025|PC2002/.test(x.image)).filter((x) => smallPhoto(x.image, 300) === x.image || productCardImageUrl(x.image) === null);
  assert.deepEqual(whole.map((x) => x.slug), []);
  assert.match(productCardImageUrl('/img/opt/98ea6fde3a6b7cf4.webp'), /^\/img\/s\/[0-9a-z]{7}-560\.webp$/); assert.equal(productCardImageUrl('/img/b108.png'), null, 'these have their own srcset');
  console.log('photos: ok');
}
