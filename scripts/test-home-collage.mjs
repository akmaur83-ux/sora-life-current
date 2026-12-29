// The homepage arranged (owner, 2026-11-27: "site ko thodi arrange kro … symmetrical … hero image pe 3 shop ke
// button … 3 collage"): the collage hero the admin can edit, the store tiles retired in its favour, the brands
// opened by their own band, and the brands set evenly on a phone.
//   node scripts/test-home-collage.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateStorefrontContent, sectionSpec } from '../src/lib/storefrontContent.js';
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); failed++; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the admin edits the hero as three slides of three photographs: name, small line, button, link, the phone and desktop photographs, their description and the phone crop', () => {
  const spec = sectionSpec('wellness', 'hero');
  assert.equal(spec.fields.slides.length, 3);
  const panel = spec.fields.slides.fields.panels;
  assert.equal(panel.type, 'list'); assert.equal(panel.length, 3);
  assert.deepEqual(Object.keys(panel.fields), ['hidden', 'title', 'note', 'cta', 'link', 'picture', 'alt', 'focus']);
  assert.deepEqual(panel.fields.focus.options, ['left', 'center', 'right']);
  const ok = validateStorefrontContent('wellness', { hero: { slides: [{ title: ['New', 'season'], panels: [{ title: 'Bangles', link: '/fashion/c/bangles', focus: 'right', picture: { phone: '/img/home-hero/u-leather-600.webp', desktop: '/img/home-hero/u-leather.webp' } }] }] } });
  assert.deepEqual(ok.errors, {});
  const bad = validateStorefrontContent('wellness', { hero: { slides: [{ panels: [{ link: 'https://elsewhere.example', focus: 'top', picture: { phone: '/img/a.webp' } }] }] } });
  assert.deepEqual(Object.keys(bad.errors).sort(), ['hero.slides.0.panels.0.focus', 'hero.slides.0.panels.0.link', 'hero.slides.0.panels.0.picture']);
  assert.doesNotMatch(read('src/admin/storefrontSections.js'), /path: 'tiles'/, 'the retired tiles are not offered for editing');
});

test('the page: the collage hero, the trust strip, the store circles — no store tiles; the brands open with their own band', () => {
  const home = read('src/pages/Home.jsx');
  assert.doesNotMatch(home, /<HomeTiles \/>|HomeTiles,/);
  // 2026-12-19 rearrangement (owner-approved): the brands open with chapter II, "The Makers", in place of the group heading.
  // 2026-12-19 (owner): a shorter homepage — four chapter plates, the creator promo and the extra gifting rows are off it.
  assert.match(home, /<ModicareRail \/>\n      <BrandCarousel \/>/);
  assert.match(home, /<SeasonSwitch \/>\n      <HomeCategories \/>\n[^\n]*\n      <HomeSeals \/>/, 'the seasonal panel (winter band; Christmas tabs in December) stays on top (owner, 2026-11-20, 2026-12-07)');
});

test('ten brands (Modicare, 2026-12-29): one row of ten on a wide screen; on a tablet and a phone the first four two by two, the rest three to a row; the jewellery brands have their own pages', () => {
  const css = read('src/styles/sora-ds.css');
  assert.match(css, /\.sora-bc__row \{[^}]*grid-template-columns: repeat\(10, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(max-width: 1100px\) and \(min-width: 601px\) \{ \.sora-bc__row \{ grid-template-columns: repeat\(6, minmax\(0, 1fr\)\); \}/);
  assert.match(css, /@media \(max-width: 600px\) \{[\s\S]*?\.sora-bc__row \{ display: grid; grid-template-columns: repeat\(6, minmax\(0, 1fr\)\);/);
  const brands = read('src/lib/brands.js');
  for (const [id, name] of [['kiara-jewels', 'Kiara Jewels'], ['joiya-jewellery', 'Joiya Jewellery']]) {
    assert.match(brands, new RegExp(`id: '${id}', page: '/brands/${id}'[^\\n]*catalogueBrand: '${name}'`));
  }
  assert.doesNotMatch(brands.slice(brands.indexOf("id: 'kiara-jewels'")), /premium|luxury|real gold|gold plated|% off|\bfree\b/i, 'facts only');
});

test('motion: only transform and opacity, entrances fill backwards, nothing under reduced motion', () => {
  const css = read('src/styles/sora-ds.css');
  assert.match(css, /@keyframes hx-settle \{ from \{ transform: scale\(1\.08\); \} to \{ transform: none; \} \}/);
  assert.match(css, /@keyframes hx-rise \{ from \{ opacity: 0; transform: translate3d\(0, 14px, 0\); \} to \{ opacity: 1; transform: none; \} \}/);
  assert.match(css, /\.hx-hero__slide\.is-on \.hx-hero__ph \{ animation: hx-settle [^}]* backwards; \}/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{[\s\S]*?\.hx-hero__ph, \.hx-hero__ph picture, \.hx-hero__card, \.hx-hero__head > \*, \.hx-hero__title > span, \.hx-hero__txt > \*, \.hx-hero__shop::after, \.hx-hero::before, \.hx-hero::after, \.hx-hero__fill,[^{]*\{ animation: none !important; \}/);
  // The loops run only while the hero is on screen (.is-seen); the slide's bar stops while it is paused.
  for (const loop of ['hx-drift', 'hx-shine', 'hx-glow']) for (const [, sel] of css.matchAll(new RegExp(`\\n([^\\n{]+)\\{ animation: ${loop} [^}]*infinite`, 'g'))) assert.match(sel, /^\.hx-hero\.is-seen/, `${loop} only on screen: ${sel}`);
  assert.match(css, /\.hx-hero\.is-seen:not\(\.is-paused\) \.hx-hero__fill \{ animation: hx-fill var\(--hero-ms, 6s\) linear backwards; \}/);
  for (const [, body] of css.matchAll(/@keyframes hx-[a-z-]+ \{([^\n]*)\}\n/g)) assert.doesNotMatch(body.replace(/transform:[^;]*;|opacity:[^;]*;/g, ''), /[a-z-]+\s*:/, `only transform and opacity: ${body}`);
});

test('the tilt: a wide screen with a mouse only, never under reduced motion; CSS variables on the card, no re-render', () => {
  const c = read('src/components/HomeStorefront.jsx');
  assert.match(c, /matchMedia\('\(hover: hover\) and \(pointer: fine\)'\)\.matches && !window\.matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches/);
  assert.match(c, /onPointerMove=\{tiltTo\} onPointerLeave=\{tiltOff\}/);
  assert.match(c, /el\.style\.setProperty\('--ry'/);
  assert.match(read('src/styles/v2-home.css'), /\.hx-hero__card \{[^}]*transform: perspective\(1100px\) rotateX\(var\(--rx, 0deg\)\) rotateY\(var\(--ry, 0deg\)\);/);
  assert.match(read('src/styles/v2-home.css'), /prefers-reduced-motion: reduce\) \{\n  \.hx-hero__track, \.hx-hero__img, \.hx-hero__shop, \.hx-hero__shop svg,/);
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
