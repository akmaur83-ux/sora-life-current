// A crash never shows a stack trace, stores are drawn styled, shipped CSS has no comments (2027-01-01).
//   node scripts/test-crash-and-speed.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripCss } from '../build/strip-css.mjs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// ---- stripCss -------------------------------------------------------
assert.equal(stripCss('/* why */\n.a {\n  color: red; /* x */\n  margin: 0 auto;\n}\n'), '.a{color: red;margin: 0 auto;}\n');
assert.equal(stripCss('.a /* x */ .b { }'), '.a .b{}\n', 'a descendant stays a descendant');
assert.equal(stripCss('.a/* x */.b{}'), '.a.b{}\n', 'and two classes on one element stay that');
assert.equal(stripCss('.a::before { content: "/* not a comment */  ; }"; }'), '.a::before{content: "/* not a comment */  ; }";}\n');
assert.equal(stripCss("a{b:'it\\'s  /* y */'}"), "a{b:'it\\'s  /* y */'}\n");
assert.equal(stripCss('a{b:url(data:x;/*,  y)}'), 'a{b:url(data:x;/*,  y)}\n', 'an unquoted url is copied as written');
assert.equal(stripCss('a{width:calc(100% - 2px)}'), 'a{width:calc(100% - 2px)}\n', 'the spaces calc() needs stay');
assert.throws(() => stripCss('a{} /* open'), /never closed/);
assert.throws(() => stripCss('a{margin:1px/**/2px}'), /between two words/);
const build = read('build/build-css.mjs');
assert.match(build, /const out = banner \+ stripCss\(parts\.join/, 'the two sheets every shopper downloads go through it');

// ---- a crash --------------------------------------------------------
const boundary = read('src/components/ErrorBoundary.jsx'); const main = read('src/main.jsx');
assert.doesNotMatch(boundary + main, /err\.stack|<pre/, 'no stack trace on the page');
assert.match(boundary, /Your cart is safe/);
for (const c of ['AppShell', 'MemberWelcome', 'PopupNotice', 'MemberTheme', 'ChirpyMissions', 'SiteAssist', 'StoreBar']) {
  assert.ok(main.includes(`<Quiet><${c} /></Quiet>`), `${c} cannot take the shop down with it`);
}
const js = boundary.slice(boundary.indexOf('const RELOADED_AT'), boundary.indexOf('const S = {')).replace(/export /g, '');
const { isChunkError, reloadOnce } = new Function(`${js}; return { isChunkError, reloadOnce };`)();
for (const m of ['Failed to fetch dynamically imported module: https://x/public/chunks/pages.js', 'Importing a module script failed.', "The requested module '../bundle.js' does not provide an export named 'q'"]) assert.ok(isChunkError(new Error(m)), m);
for (const e of [new Error("Cannot read properties of undefined (reading 'x')"), null, undefined]) assert.equal(isChunkError(e), false);
const kept = {}; let reloads = 0;
const win = { sessionStorage: { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, location: { reload: () => { reloads += 1; } } };
assert.deepEqual([reloadOnce(win, 1e12), reloadOnce(win, 1e12 + 59000), reloadOnce(win, 1e12 + 61000)], [true, false, true]); assert.equal(reloads, 2, 'never a reload loop');
assert.equal(reloadOnce({ get sessionStorage() { throw new Error('blocked'); }, location: { reload() { throw new Error('must not'); } } }), false);

// ---- a store's first draw waits for its stylesheet ------------------
assert.match(main, /const first = beforeFirstPaint\(window\.location\.pathname\);\nif \(first\) first\.then\(draw\); else draw\(\);/);
globalThis.window = { location: { pathname: '/' }, addEventListener() {} }; const links = [];
globalThis.document = { readyState: 'loading', head: { appendChild: (l) => links.push(l) }, createElement: () => ({ setAttribute() {} }) };
const { beforeFirstPaint, loadDeferredStyles } = await import('../src/lib/deferredStyles.js');
for (const p of ['/', '/shop', '/product/x', '/checkout']) assert.equal(beforeFirstPaint(p), null, `${p} is drawn at once`);
let drawn = false; const waiting = beforeFirstPaint('/fashion').then(() => { drawn = true; });
await new Promise((r) => { setTimeout(r, 20); }); assert.equal(drawn, false); links[0].onload(); await waiting; assert.equal(drawn, true);
loadDeferredStyles(); assert.equal(links.length, 1, 'asked for once');

// ---- checkout: a total never outlives the attempt it was for ---------
const co = read('src/pages/Checkout.jsx');
assert.match(co, /const selectPay = \(id\) => \{\n\s+setPay\(id\);\n\s+setServerBreakdown\(null\);/);
assert.match(co, /setDelivery\(d\.id\); setServerBreakdown\(null\);/);
assert.match(co, /type: 'CLEAR_COUPON' \}\);\n\s+setServerBreakdown\(null\);/);
console.log('all passed'); process.exit(0);
