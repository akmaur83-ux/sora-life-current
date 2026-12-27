// The New Year band (owner, 2026-12-27: "christmas theme hta ke ab new year theme bnao").
//   node scripts/test-new-year.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadModule } from './catalogue-admin-harness.mjs';
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message}`); failed++; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const isWinterSeason = (t) => { const m = Number(new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata', month: 'numeric' })); return [11, 12, 1, 2].includes(m); };
const ny = loadModule('src/lib/newYear.js', { isWinterSeason });
const T = (s) => Date.parse(s);

test('Christmas up to 25 Dec, New Year 26 Dec to 7 Jan, then no band (India time)', () => {
  const cases = [['2026-11-05T12:00:00+05:30', 'christmas'], ['2026-12-25T23:59:00+05:30', 'christmas'], ['2026-12-26T00:01:00+05:30', 'newyear'],
    ['2027-01-07T23:00:00+05:30', 'newyear'], ['2027-01-08T00:01:00+05:30', null], ['2027-02-10T10:00:00+05:30', null], ['2027-03-10T10:00:00+05:30', null]];
  for (const [d, want] of cases) assert.equal(ny.seasonBand(T(d)), want, d);
});
test('the off switch turns the New Year band off and Christmas does not come back', () => {
  const off = { ...ny.NEW_YEAR, on: false };
  assert.equal(ny.isNewYearSeason(T('2026-12-28T10:00:00+05:30'), off), false);
  assert.equal(ny.seasonBand(T('2026-12-28T10:00:00+05:30'), off), null);
});
test('the line counts down to midnight IST, then welcomes the year', () => {
  assert.equal(ny.newYearLine(T('2026-12-27T08:45:00+05:30')).text, '5 days to go');
  assert.equal(ny.newYearLine(T('2026-12-31T20:00:00+05:30')).text, '4 hours to go');
  assert.equal(ny.newYearLine(T('2026-12-31T23:30:00+05:30')).text, 'Under an hour to go');
  assert.equal(ny.newYearLine(T('2027-01-01T09:00:00+05:30')).kind, 'day');
  assert.equal(ny.newYearLine(T('2027-01-03T09:00:00+05:30')).kind, 'after');
});
test('homepage and header both follow seasonBand; the band rests and respects reduced motion', () => {
  assert.match(read('src/components/SeasonSwitch.jsx'), /seasonBand\(\)/);
  assert.match(read('src/components/Header.jsx'), /sora-nytop/);
  const css = read('src/styles/new-year.css');
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /is-asleep/);
  assert.match(read('build/build-css.mjs'), /new-year\.css/);
});
if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
console.log('\nall passed');
