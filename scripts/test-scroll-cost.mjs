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
