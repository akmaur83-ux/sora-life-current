// Smooth scrolling (2027-01-01). On a phone the browser can move a span or a picture by itself, but not an <svg>, part of one,
// or a background: those are painted again on the main thread every frame, and one of them is enough to halve the frame rate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const MOVERS = ['hc2-st hc2-st--spark', 'hc2-st hc2-st--moon', 'hc2-st hc2-st--gem', 'hc2-seal__spin', 'hp-spark', 'os-spark', 'ew-sticker ', 'sc-spark', 'sc-stamp__rim',
  'sora-ny__part sora-ny__sm-body', 'sora-ny__part sora-ny__sm-wave', 'sora-ny__part sora-ny__blink', 'sora-ny__part sora-ny__spark', 'sora-ny__part sora-ny__kid-body', 'sora-ny__part sora-ny__kid-arm', 'sora-ny__part sora-ny__pom', 'sora-ny__part sora-ny__inhand'];
const jsx = ['components/HomeChapter', 'components/HomePromos', 'components/OffersShowcase', 'components/EarnWays', 'components/NewYearDeals', 'pages/Membership'].map((f) => read(`src/${f}.jsx`)).join('\n');

test('what moves for ever is a span, never a drawing or part of one', () => {
  for (const c of MOVERS) {
    assert.ok(new RegExp(`<span className=(?:"|\\{\`)${c}`).test(jsx), `${c} is a span`);
    assert.ok(!new RegExp(`<(?:svg|g|circle|path|text) className=(?:"|\\{\`)${c}`).test(jsx), `${c} is not a drawing`);
  }
});

test('light crossing big letters stops; placeholders and the card glint slide', () => {
  const home = read('src/styles/home-elite.css');
  assert.match(home, /\.hc2 \.hc2__t, \.hp__h em, [^{]+ \{ animation-iteration-count: 1; \}/);
  assert.match(read('src/styles/circle.css'), /animation: sc-shimmer 6s linear 1;/);
  for (const k of ['hp-glint', 'pg-skel']) assert.match(home, new RegExp(`@keyframes ${k} \\{[^}]*transform: translateX`), k);
  assert.match(read('src/styles/sora-ds.css'), /@keyframes sora-sheen \{ to \{ transform: translateX\(100%\); \} \}/);
});

test('ornaments rest off screen wherever they are, and rows that turn by themselves wait while the page is scrolled', () => {
  assert.match(read('src/lib/motion.js'), /export const RESTS = '[^']*, \.fun, /);
  for (const f of ['HomePromos', 'HomeExtras']) assert.match(read(`src/components/${f}.jsx`), /pageMoving\(\)/, f);
});
