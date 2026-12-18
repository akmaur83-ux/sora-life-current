// SORA LIFE membership (waitlist) and SORA Creator pages (owner, 2026-12-18).
//   node scripts/test-membership.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { loadModule } from './catalogue-admin-harness.mjs';
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); failed++; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const m = loadModule('src/lib/membership.js', { supabase: null });
const tiers = loadModule('src/lib/creatorTiers.js', {});

test('three tiers, 21 planned benefits; each tier unlocks its own set and names the tier a locked row needs', () => {
  assert.deepEqual(m.TIER_ORDER, ['silver', 'gold', 'platinum']);
  const s = m.tierBenefits('silver'); const g = m.tierBenefits('gold'); const p = m.tierBenefits('platinum');
  assert.equal(g.total, 21); assert.ok(s.on < g.on && g.on < p.on && p.on === 21);
  const locked = s.groups.flatMap((x) => x.rows).filter((r) => !r.on);
  assert.ok(locked.every((r) => r.value === 'Gold' || r.value === 'Platinum'));
  assert.ok(m.BENEFITS.some((g2) => g2.rows.some(([l, v]) => /SORA Creator/.test(l) && v.every((x) => x === '12–40%'))), 'commission is the same in every tier');
});

test('the waitlist takes a 10-digit mobile (with or without +91) or an email, nothing else', () => {
  assert.equal(m.cleanContact('+91 98765 43210'), '9876543210');
  assert.equal(m.cleanContact('9876543210'), '9876543210');
  assert.equal(m.cleanContact(' Asha@Example.com '), 'asha@example.com');
  assert.equal(m.cleanContact('12345'), '');
  assert.equal(m.cleanContact('call me'), '');
});

test('waitlist storage: one function writes, admins read, the contact is kept only for the launch message', () => {
  const sql = read('supabase/migrations/0054_membership_waitlist.sql');
  assert.match(sql, /revoke all on public\.membership_waitlist from anon, authenticated;/);
  assert.match(sql, /grant execute on function public\.join_membership_waitlist\(text, text, text\) to anon, authenticated;/);
  assert.match(sql, /if not public\.is_sora_admin\(\) then raise exception 'admin only'; end if;/);
  assert.match(sql, /constraint membership_waitlist_uk unique \(contact, tier\)/);
  assert.match(read('src/pages/Membership.jsx'), /We use your number or email only to tell you when membership opens\./);
});

test('no payment on the membership page; prices are labelled as planned', () => {
  const page = read('src/pages/Membership.jsx');
  assert.doesNotMatch(page, /razorpay|checkout|payment_/i);
  assert.match(page, /Prices and benefits shown are planned for launch and may change before membership opens\./);
});

test('creator page: ranks and the first-year example come from the live ladder (14 levels, 12% to 40%)', () => {
  const cp = loadModule('src/pages/CreatorProgram.jsx', { useState: (v) => [v, () => {}], Link: () => null, DEFAULT_LADDER: tiers.DEFAULT_LADDER, Coin3D: () => null, Render3D: () => null, Backdrop: () => null, usePageMeta: () => {} });
  assert.equal(tiers.DEFAULT_LADDER.length, 14); assert.equal(tiers.DEFAULT_LADDER[0].rate, 12); assert.equal(tiers.DEFAULT_LADDER[13].rate, 40);
  const rows = cp.rankRows(tiers.DEFAULT_LADDER);
  assert.deepEqual(rows.map((r) => r.rank), ['Rise', 'Premium', 'Elite', 'Royale', 'Prime', 'Supreme', 'Crown']);
  assert.deepEqual([rows[0].rate, rows[6].rateTo], [12, 40]);
  const y = cp.firstYear(20000, tiers.DEFAULT_LADDER);
  assert.equal(y.first.rate, 12); assert.equal(Math.round(y.first.earn), 2400); assert.equal(y.end.rank, 'Prime');
  assert.match(read('src/pages/CreatorProgram.jsx'), /Payouts to your bank are opening soon\./);
  assert.match(read('supabase/migrations/0053_creator_rates_to_40.sql'), /\(14, 40\)\) as v\(level, rate\)/);
  assert.match(read('supabase/migrations/0056_creator_back_to_fourteen_levels.sql'), /\(14,'Crown',500000,40\)/);
});

test('wired in: routes, deferred styles, footer, 3D assets exist, motion is transform/opacity and still for reduced motion', () => {
  const app = read('src/App.jsx');
  assert.match(app, /<Route path="\/membership" element=\{<Suspense fallback=\{null\}><MembershipChunk \/><\/Suspense>\} \/>/);
  assert.match(app, /<Route path="\/creators" element=\{<Suspense fallback=\{null\}><CreatorProgramChunk \/><\/Suspense>\} \/>/);
  assert.match(read('build/build-css.mjs'), /'src\/styles\/circle\.css',/);
  assert.match(read('src/lib/deferredStyles.js'), /creators\|membership/);
  assert.match(read('src/components/Footer.jsx'), /<Link to="\/membership">SORA Membership<\/Link>/);
  for (const f of ['coin-spin-60', 'card-gold', 'card-silver', 'card-platinum', 'rank-rise', 'rank-crown', 'medal-kaansa', 'medal-heera', 'coin']) assert.ok(existsSync(new URL(`../public/img/3d/${f}.webp`, import.meta.url)), f);
  const css = read('src/styles/circle.css');
  for (const f of css.matchAll(/@keyframes [\w-]+ \{([^@]*?)\}\s*\}/g)) for (const p of f[1].matchAll(/([a-z-]+)\s*:/g)) assert.ok(['transform', 'opacity', 'background-position'].includes(p[1]), `animates ${p[1]}`);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\n  \.sc \*, \.sc \*::before, \.sc \*::after \{ animation: none !important; \}/);
  assert.doesNotMatch(css, /backdrop-filter|filter:\s*blur/);
});

test('the Creator hub: bar tab, switch, taps reach the tabs, waitlist button scrolls', () => {
  const bar = read('src/components/MobileTabBar.jsx');
  assert.match(bar, /<NavLink to=\{CREATOR\}/);
  assert.match(bar, /<span>Creator<\/span>/);
  assert.doesNotMatch(bar, /<span>Saved<\/span>/, 'Saved moved to the header heart');
  assert.match(read('src/components/Header.jsx'), /<Link to="\/wishlist" className="v2-hdr__act" aria-label/, 'the wishlist heart shows on a phone');
  const app = read('src/App.jsx');
  assert.ok(app.indexOf('<MembershipChunk />') > app.indexOf('<Route element={<Layout />}>'), 'inside the store Layout (header and bottom bar)');
  for (const f of ['src/pages/Membership.jsx', 'src/pages/CreatorProgram.jsx']) assert.match(read(f), /<HubSwitch \/>/, f);
  const css = read('src/styles/circle.css');
  assert.match(css, /\.sc-stage \{[^}]*pointer-events: none;/, 'decoration never takes a tap');
  assert.match(css, /\.sc-stage \* \{ pointer-events: none; \}/);
  const mem = read('src/pages/Membership.jsx');
  assert.doesNotMatch(mem, /href="#join"/);
  assert.match(mem, /onClick=\{goJoin\}/);
});

test('hub chrome: no announcement bar, header in the page colour, logo gold / black / burgundy, all undone on leaving', () => {
  const mem = read('src/pages/Membership.jsx');
  assert.match(mem, /useHubChrome\(tier\)/);
  assert.match(read('src/pages/CreatorProgram.jsx'), /useHubChrome\('gold'\)/);
  assert.match(mem, /return \(\) => \{ root\.classList\.remove\('sora-hub'\); delete root\.dataset\.hub; root\.style\.removeProperty\('--hub-logo'\); \}/);
  const css = read('src/styles/circle.css');
  assert.match(css, /html\.sora-hub \.v2-ann \{ display: none; \}/);
  assert.match(css, /html\.sora-hub\[data-hub="silver"\] \{[^}]*--hub-ink: linear-gradient\(120deg, #000/);
  assert.match(css, /html\.sora-hub\[data-hub="platinum"\] \{[^}]*#8E1F3A/);
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
