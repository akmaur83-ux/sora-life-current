// The homepage in parts (2026-12-24): the first screen first, nothing missing where there is no browser, and the cheap helpers stay cheap.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { money } from '../src/lib/format.js';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const home = read('src/pages/Home.jsx'); const later = read('src/components/Later.jsx');
assert.deepEqual([...home.matchAll(/<Later n=\{(\d)\}>/g)].map((m) => +m[1]), [1, 2, 3, 4, 5]); assert.equal((home.match(/<\/Later>/g) || []).length, 5);
assert.ok(home.indexOf('<TopDeals />') < home.indexOf('<Later n={1}>'), 'the first screen never waits');
assert.match(later, /const PARTS = 5;/); assert.match(later, /let whole = typeof window === 'undefined'/, 'outside a browser the page is whole');
assert.doesNotMatch(read('src/components/SiteAssist.jsx'), /querySelectorAll\('body \*'\)/, 'never the whole page');
assert.equal(money(1968), '₹1,968'); assert.equal(money(558.4), '₹558.40'); assert.equal(money('x'), '₹0'); assert.match(read('src/lib/winterDeals.js'), /Math\.abs\(t - monthNow\.at\) > 60000/);
console.log('home in parts: ok');
