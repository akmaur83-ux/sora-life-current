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

test('seats 1,000 / 300 / 50 / 25, fees ₹499 / ₹999 / ₹1,999 / ₹4,999, SORA Points 700 / 1,600 / 3,000 / 7,000, 15% cap (Ruby: owner, 2026-12-24)', () => {
  assert.deepEqual(m.TIER_ORDER, ['silver', 'gold', 'platinum', 'royal']);
  assert.deepEqual(m.TIER_ORDER.map((t) => [m.TIERS[t].fee, m.TIERS[t].seats, m.TIERS[t].points]), [[499, 1000, 700], [999, 300, 1600], [1999, 50, 3000], [4999, 25, 7000]]);
  assert.equal(m.perkCount('royal'), m.perkCount('platinum'), 'every Platinum benefit, nothing invented');
  assert.ok([...m.COMPARE.flatMap((g) => g.rows), ...m.CREATOR_PERKS].every(([, v]) => v.length === 4), 'a value for each tier');
  const up = read('supabase/migrations/0078_platinum_royal.sql'); assert.match(up, /when 'royal' then 25 else 0/); assert.match(up, /when 'royal' then 10000 else 0/);
  for (const f of ['3d/lux-royal', '3d/metal-royal', '3d/coin-royal', 'wallet/silk-royal', 'wallet/wave-royal']) assert.ok(existsSync(new URL(`../public/img/${f}.webp`, import.meta.url)), f);
  assert.equal(m.POINTS_CAP, 15);
  const s81 = read('supabase/migrations/0081_points_15_percent.sql');
  assert.match(s81, /when 'silver' then 700 when 'gold' then 1600 when 'platinum' then 3000 when 'royal' then 7000 else 0 end;/); assert.match(s81, /cap := floor\(p_total \* 0\.15\)::int;/);
  assert.doesNotMatch(read('src/lib/membership.js').replace(/^\/\/.*$/gm, ''), /30%|4,000 SORA|10,000 SORA/, 'no old figure left in the text');
  assert.deepEqual(m.pointsSplit(2000, 2000), { points: 300, cash: 1700 });
  assert.deepEqual(m.pointsSplit(2000, 100), { points: 100, cash: 1900 }, 'never more points than the balance');
  assert.ok(m.perkCount('silver') < m.perkCount('gold') && m.perkCount('gold') < m.perkCount('platinum'));
  assert.ok(JSON.stringify(m.PERKS.platinum).includes('10% back in points on every order'));
  assert.ok(!/credit|coin|token/i.test(JSON.stringify([m.PERKS, m.COMPARE, m.TIERS])), 'SORA Points: never credits, coins or tokens (owner, 2026-12-18)');
  assert.ok(!/commission|%/.test(JSON.stringify(m.CREATOR_PERKS)), 'creator perks are help and recognition, never a rate');
  assert.match(read('src/pages/Membership.jsx'), /Your tier never changes your commission rate: only your sales do\./);
});
test('0057: one pending application per contact, never the same tier after a rejection, real seats, owner decides', () => {
  const sql = read('supabase/migrations/0057_membership_seats.sql');
  assert.match(sql, /create unique index if not exists membership_waitlist_one_pending on public\.membership_waitlist \(contact\) where status = 'pending';/);
  assert.match(sql, /select case p_tier when 'silver' then 1000 when 'gold' then 300 when 'platinum' then 50 else 0 end;/);
  assert.match(sql, /return jsonb_build_object\('ok', false, 'reason', 'pending', 'tier', r\.tier\);/);
  assert.match(sql, /tier = p_tier and status = 'rejected'\) then\n    return jsonb_build_object\('ok', false, 'reason', 'rejected', 'tier', p_tier\);/);
  assert.match(sql, /return jsonb_build_object\('ok', false, 'reason', 'full'\);/);
  assert.match(sql, /create or replace function public\.membership_application_decide\(p_id bigint, p_status text\)[\s\S]*?if not public\.is_sora_admin\(\) then raise exception 'admin only'; end if;/);
  assert.match(sql, /grant execute on function public\.membership_seats\(\) to anon, authenticated;/);
  assert.ok(existsSync(new URL('../supabase/migrations/rollback/0057_membership_seats_down.sql', import.meta.url)));
  const admin = read('src/admin/pages/Membership.jsx');
  assert.match(admin, /supabase\.rpc\('membership_application_decide', \{ p_id: id, p_status: status \}\)/);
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
  assert.match(read('src/pages/Membership.jsx'), /We use your number only for your application and membership\./);
});

test('0085: apply only when signed in; the admin sees the account and is asked for an email only when there is none', () => {
  const page = read('src/pages/Membership.jsx'); const admin = read('src/admin/pages/Membership.jsx');
  assert.match(page, /\{!user \? \(\s*<div className="sc-join__gate">/); assert.match(page, /afterSignIn\(`\/membership\?apply=\$\{tier\}`\)/);
  assert.match(admin, /\{!row\.has_account && <input/); assert.match(admin, /<th>SORA account<\/th>/);
  const sql = read('supabase/migrations/0085_card_accounts.sql');
  assert.match(sql, /if me is null then return jsonb_build_object\('ok', false, 'reason', 'signin'\); end if;/);
  assert.match(sql, /revoke all on function public\.account_by_contact\(text\) from public, anon, authenticated;/);
  assert.match(sql, /u\.phone_confirmed_at is not null/);
  assert.ok(existsSync(new URL('../supabase/migrations/rollback/0085_card_accounts_down.sql', import.meta.url)));
});

test('no payment on the membership page; you pay only if selected; benefits labelled as planned', () => {
  const page = read('src/pages/Membership.jsx');
  assert.doesNotMatch(page, /razorpay|checkout|payment_/i);
  assert.match(page, /Benefits are those planned for launch and may change before payments open/);
  assert.match(page, /pay only if selected/);
});

test('creator page: ranks, levels with a reward each and the first-year example come from the live ladder (14 levels, 10% to 25%)', () => {
  const cp = loadModule('src/pages/CreatorProgram.jsx', { useState: (v) => [v, () => {}], Link: () => null, DEFAULT_LADDER: tiers.DEFAULT_LADDER, Coin3D: () => null, Render3D: () => null, Icon: () => null, Backdrop: () => null, usePageMeta: () => {} });
  assert.equal(tiers.DEFAULT_LADDER.length, 14); assert.equal(tiers.DEFAULT_LADDER[0].rate, 10); assert.equal(tiers.DEFAULT_LADDER[13].rate, 25);
  assert.ok(tiers.DEFAULT_LADDER.every((l) => l.rate <= 25), 'nothing above 25%');
  const rows = cp.rankRows(tiers.DEFAULT_LADDER);
  assert.deepEqual(rows.map((r) => r.rank), ['Rise', 'Premium', 'Elite', 'Royale', 'Prime', 'Supreme', 'Crown']);
  assert.deepEqual([rows[0].rate, rows[6].rateTo], [10, 25]);
  assert.deepEqual(rows.flatMap((r) => r.levels.map((l) => l.level)), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  const y = cp.firstYear(20000, tiers.DEFAULT_LADDER);
  assert.equal(y.first.rate, 10); assert.equal(Math.round(y.first.earn), 2000); assert.equal(y.end.rank, 'Prime');
  const page = read('src/pages/CreatorProgram.jsx');
  assert.match(page, /<span className="sc-ranks__reward"><Icon name="gift" size=\{13\} \/>Reward<\/span>/);
  assert.doesNotMatch(page, /40%|12% from|₹500 to ₹5,000/);
  assert.match(page, /up to 25% at Crown/); assert.match(page, /at 25%\.<\/p>/);
  assert.match(read('src/pages/account/CreatorOnboarding.jsx'), /Earn 10% on your first sale, rising to 25%, with a reward at every level\./);
  assert.match(read('supabase/migrations/0060_creator_rates_to_25.sql'), /\(14, 25\)\) as v\(level, rate\)/);
  assert.match(read('supabase/migrations/rollback/0060_creator_rates_to_25_down.sql'), /\(14, 40\)\) as v\(level, rate\)/);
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
  for (const f of ['coin-spin-60', 'metal-silver', 'metal-gold', 'metal-platinum', 'metal-royal', 'rank-rise', 'rank-crown', 'medal-kaansa', 'medal-heera', 'coin']) assert.ok(existsSync(new URL(`../public/img/3d/${f}.webp`, import.meta.url)), f);
  const css = read('src/styles/circle.css');
  for (const f of css.matchAll(/@keyframes [\w-]+ \{([^@]*?)\}\s*\}/g)) for (const p of f[1].matchAll(/([a-z-]+)\s*:/g)) assert.ok(['transform', 'opacity', 'background-position'].includes(p[1]), `animates ${p[1]}`);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\n  \.sc \*, \.sc \*::before, \.sc \*::after \{ animation: none !important; \}/);
  assert.doesNotMatch(css, /backdrop-filter|filter:\s*blur/);
});

test('applying (2026-12-26): a mobile number always, here and in the database; the card you tapped is the page you get', () => {
  const mem = read('src/pages/Membership.jsx'); assert.match(mem, /normaliseIndianMobile\(phone\)/); assert.match(mem, /get\('tier'\)/); assert.doesNotMatch(mem, /Mobile number or email/);
  const sql = read('supabase/migrations/0088_profile_and_application_mobile.sql'); assert.match(sql, /'reason', 'phone'/); assert.match(sql, /revoke all on function public\.account_reach_phone\(uuid\) from public, anon, authenticated/);
  const home = read('src/components/HomePromos.jsx'); assert.equal((home.match(/to=\{`\/membership\?tier=\$\{id\}`\}/g) || []).length, 2); assert.match(home, /metal-\$\{k\}\.webp/);
  assert.match(read('src/admin/pages/Membership.jsx'), /<th>Mobile<\/th>/);
});

test('the Creator hub: bar tab, switch, taps reach the tabs, waitlist button scrolls', () => {
  const bar = read('src/components/MobileTabBar.jsx');
  // 2026-12-22 (owner: "creator ka option … hta hi do … waha stores dikhne chahiye"): the tab is Stores.
  assert.match(bar, /<NavLink to=\{STORES\}/);
  assert.match(bar, /<span>Stores<\/span>/); assert.doesNotMatch(bar, /<span>Creator<\/span>/);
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

test('0058: the SORA Points wallet and member cards — closed tables, activation only from a selected application by an admin', () => {
  const sql = read('supabase/migrations/0058_sora_points_members.sql');
  assert.match(sql, /revoke all on public\.membership_members from anon, authenticated;/);
  assert.match(sql, /revoke all on public\.sora_points_ledger from anon, authenticated;/);
  assert.match(sql, /select case p_tier when 'silver' then 700 when 'gold' then 2000 when 'platinum' then 4000 else 0 end;/);
  assert.match(sql, /if a\.status <> 'selected' then return jsonb_build_object\('ok', false, 'reason', 'not_selected'\); end if;/);
  assert.match(sql, /constraint membership_members_serial_uk unique \(tier, serial\)/);
  assert.match(sql, /if public\.sora_points_balance\(p_user\) \+ p_delta < 0 then return jsonb_build_object\('ok', false, 'reason', 'negative'\); end if;/);
  for (const f of ['membership_activate', 'sora_points_adjust', 'membership_members_admin']) assert.match(sql, new RegExp(`function public\\.${f}\\([\\s\\S]*?if not public\\.is_sora_admin\\(\\) then raise exception 'admin only'; end if;`), f);
  assert.match(sql, /grant execute on function public\.my_membership\(\) to authenticated;/);
  assert.doesNotMatch(sql, /grant execute on function public\.my_membership\(\) to anon/);
  assert.ok(existsSync(new URL('../supabase/migrations/rollback/0058_sora_points_members_down.sql', import.meta.url)));
});
test('the member card: our Blender cards, the name, serial, points and validity set over them; Account tab; admin activate', () => {
  for (const t of ['silver', 'gold', 'platinum']) assert.ok(existsSync(new URL(`../public/img/3d/lux-${t}.webp`, import.meta.url)), t);
  const c = read('src/components/MemberCard.jsx');
  for (const k of ['className="mc-name">{name}', 'className="mc-serial"', '<small>SORA Points</small><b>{fmt(points)}</b>', 'className="mc-valid"']) assert.ok(c.includes(k), k);
  assert.match(c, /supabase|fetchMyMembership/);
  const acct = read('src/pages/Account.jsx');
  assert.match(acct, /\{ id: 'membership', label: 'Membership & Wallet', icon: 'crown', to: '\/wallet' \},/);
  assert.match(acct, /\{tab === 'membership' && <Navigate to="\/wallet" replace \/>\}/);
  const admin = read('src/admin/pages/Membership.jsx');
  assert.match(admin, /supabase\.rpc\('membership_activate', \{ p_application_id: row\.id/);
  assert.match(admin, /supabase\.rpc\('sora_points_adjust', \{ p_user: m\.user_id/);
  assert.match(read('src/components/MobileTabBar.jsx'), /const STORES = '\/stores';/); assert.match(read('src/pages/Account.jsx'), /label: 'Membership & Wallet'/, 'membership is one tap away under Account');
  const css = read('src/styles/sora-ds.css');
  assert.match(css, /\.mc-card \{[^}]*container-type: inline-size;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.mc-stage, \.mc-card, \.mc-card__sheen::before \{ animation: none; transition: none; \} \}/);
});

test('2026-12-18: membership runs 3 months; the wallet in full; a public preview with a sample member; Admin → Membership', () => {
  const sql = read('supabase/migrations/0059_membership_three_months.sql');
  assert.match(sql, /now\(\) \+ interval '3 months'/); assert.doesNotMatch(sql, /12 months'/);
  assert.equal(m.TERM_MONTHS, 3);
  assert.ok(m.COMPARE[0].rows.some(([l]) => l === 'Fee for 3 months'));
  assert.match(read('src/pages/Membership.jsx'), /for \{TERM_MONTHS\} months · pay only if selected/);
  const w = read('src/components/MemberCard.jsx');
  for (const k of ['Your SORA Wallet', 'How you earn points', 'How to use them', 'Points history', 'Valid till']) assert.ok(w.includes(k), k);
  assert.ok(!w.includes('Card number'), 'no seat number in the wallet (owner, 2026-12-21: admin only)');
  const pv = read('src/pages/MembershipPreview.jsx');
  assert.match(pv, /<b>Preview<\/b> A sample member, to show how the wallet looks\. Not a real card or balance\./);
  assert.match(pv, /card_name: 'Your Name'/);
  const app = read('src/App.jsx');
  assert.ok(app.indexOf('path="/membership/preview"') < app.indexOf('path="/membership"'), 'the preview route before the page');
  assert.match(app, /<Route path="membership" element=\{<AdminMembership \/>\} \/>/);
  assert.match(read('src/admin/AdminLayout.jsx'), /\{ to: '\/admin\/membership', label: 'Membership' \},/);
  const admin = read('src/admin/pages/Membership.jsx');
  for (const k of ["['pending', 'Waiting']", "['selected', 'Selected: collect the fee']", "['members', 'Members']", "['rejected', 'Rejected']"]) assert.ok(admin.includes(k), k);
  assert.doesNotMatch(read('src/admin/pages/Insights.jsx'), /membership_activate/);
});

test('2026-12-18: Account on a phone — every section as a tile at once (no sliding strip), a compact greeting with an initial', () => {
  const acct = read('src/pages/Account.jsx');
  assert.match(acct, /<span className="acct-avatar" aria-hidden="true">\{firstName\.slice\(0, 1\)\.toUpperCase\(\)\}<\/span>/);
  const css = read('src/styles/sora-ds.css');
  assert.match(css, /\.acct \.acct__nav \{ display: grid; grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);[^}]*overflow: visible;/);
  assert.match(css, /\.acct-head \.crumbs \{ display: none; \}/);
});

test('2026-12-19: the wallet keeps your full points record, read-only', () => {
  const sql = read('supabase/migrations/0063_wallet_records.sql');
  assert.match(sql, /function public\.my_points_ledger\(p_before bigint default null, p_limit int default 40\)/);
  assert.match(sql, /where user_id = uid/); assert.doesNotMatch(sql, /\b(insert|update|delete)\b/i);
  assert.match(sql, /grant execute on function public\.my_points_ledger\(bigint, int\) to authenticated;/);
  const c = read('src/components/MemberCard.jsx');
  for (const k of ['Earned in all', 'Used on orders', 'Download statement', 'Show older entries', 'Card activated', 'Name on card']) assert.ok(c.includes(k), k);
  assert.match(read('src/lib/membership.js'), /supabase\.rpc\('my_points_ledger', \{ p_before: before, p_limit: 40 \}\)/);
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
