// SORA notifications and the member welcome film (owner, 2026-12-21).
//   node scripts/test-notifications.mjs
import { rubyTheme, rubyColour } from '../build/member-theme-royal.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { loadModule } from './catalogue-admin-harness.mjs';
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); failed++; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const n = loadModule('src/lib/notifications.js', { supabase: null, useEffect: () => {}, useState: (v) => [v, () => {}] });

test('kinds map to the four pictures', () => {
  assert.equal(n.noticeGroup('order_shipped'), 'order');
  assert.equal(n.noticeGroup('points_added'), 'points');
  assert.equal(n.noticeGroup('member_approved'), 'member');
  assert.equal(n.noticeGroup('application_selected'), 'member');
  assert.equal(n.noticeGroup('announcement'), 'news');
});
test('times read like a person would say them', () => {
  const now = Date.parse('2026-12-21T12:00:00Z');
  assert.equal(n.noticeTime('2026-12-21T11:59:40Z', now), 'Just now');
  assert.equal(n.noticeTime('2026-12-21T11:55:00Z', now), '5 min ago');
  assert.equal(n.noticeTime('2026-12-21T09:00:00Z', now), '3 h ago');
  assert.equal(n.noticeTime('2026-12-20T09:00:00Z', now), 'Yesterday');
  assert.equal(n.noticeTime('nope', now), '');
});
test('a notice can only open a page on our own site', () => {
  assert.equal(n.safeNoticeLink('/wallet'), '/wallet');
  assert.equal(n.safeNoticeLink('/'), '/');
  for (const bad of ['//evil.com', 'https://evil.com', '/\\evil.com', 'javascript:alert(1)', null, 42]) assert.equal(n.safeNoticeLink(bad), null, String(bad));
  const sql = read('supabase/migrations/0068_notifications.sql');
  assert.equal((sql.match(/link ~ '\^\/\(\[\^\/\\\\\]\.\*\)\?\$'/g) || []).length, 2, 'both tables check links on the server too');
});
test('every card has its welcome film, in the app and on the server', () => {
  assert.deepEqual([...n.WELCOME_TIERS], ['silver', 'gold', 'platinum', 'royal']);
  assert.match(read('supabase/migrations/0086_silver_gold_welcome_films.sql'), /select array\['silver','gold','platinum','royal'\]::text\[\]/);
  const film = read('src/components/MemberWelcomeFilm.jsx');
  for (const [, src] of film.matchAll(/src: '(\/video\/[^']+)'/g)) for (const e of ['.mp4', '.webm', '-start.jpg', '-plate.jpg']) assert.ok(existsSync(new URL(`..${src}${e}`, import.meta.url)), src + e);
  for (const [, f] of film.matchAll(/(?:sound|art): '(?:\/public)?(\/[^']+)'/g)) assert.ok(existsSync(new URL(`..${f.startsWith('/img') ? `/public${f}` : f}`, import.meta.url)), f);
  assert.match(read('supabase/migrations/0080_ruby_welcome_film.sql'), /select array\['platinum','royal'\]::text\[\]/);
  assert.match(read('supabase/migrations/0068_notifications.sql'), /returns text\[\] language sql immutable as \$\$ select array\['platinum'\]::text\[\] \$\$;/);
});
test('notices are private: own rows only, no writes from the browser', () => {
  const sql = read('supabase/migrations/0068_notifications.sql');
  assert.match(sql, /create policy "own notifications" on public\.user_notifications for select to authenticated using \(user_id = auth\.uid\(\)\);/);
  assert.match(sql, /revoke all on public\.user_notifications from anon, authenticated;\ngrant select on public\.user_notifications to authenticated;/);
  assert.match(sql, /revoke all on function public\.notify_user\(uuid, text, text, text, text, text, bigint\) from public, anon, authenticated;/);
});
test('0069 triggers never stop an order, a membership or a points line', () => {
  const sql = read('supabase/migrations/0069_notification_triggers.sql');
  const bodies = sql.split('create or replace function').slice(1);
  assert.equal(bodies.length, 4);
  for (const b of bodies) {
    assert.match(b, /exception when others then null;/, b.slice(0, 60));
    assert.match(b, /returns trigger/);
    assert.ok(!/update public\.(orders|membership_members|sora_points_ledger)|delete from public\.(orders|membership_members|sora_points_ledger)/.test(b), 'adds notices only');
  }
  assert.match(sql, /create trigger notify_order_change after insert or update of payment_status, fulfillment_status on public\.orders/);
});
test('messages to one customer (0089): admin sends, only they see it, no nagging; customers get no admin link', () => {
  const sql = read('supabase/migrations/0089_personal_messages.sql');
  assert.equal((sql.match(/if not public\.is_sora_admin\(\) then raise exception 'admin only'; end if;/g) || []).length, 3);
  for (const f of ['admin_notify_users(uuid[], text, text, text, boolean, text)', 'my_popup()', 'popup_seen(bigint, boolean)', 'admin_user_messages(uuid)', 'admin_message_withdraw(bigint)']) assert.ok(sql.includes(`revoke all on function public.${f} from public, anon;`), f);
  assert.match(sql, /n\.user_id = auth\.uid\(\) and n\.popup/); assert.match(sql, /where id = p_id and user_id = auth\.uid\(\)/);
  assert.equal(n.noticeButton('/wallet'), 'Open my wallet'); assert.equal(n.noticeButton('/account/profile?x=1'), 'Open my profile'); assert.equal(n.noticeButton('/product/x'), 'Take a look');
  const gate = read('src/components/PopupNotice.jsx'); assert.match(gate, /admin\|cart\|checkout/); assert.match(gate, /aria-modal="true"/);
  assert.match(read('src/main.jsx'), /<PopupNotice \/>/);
  assert.match(read('src/components/Footer.jsx'), /\{isAdmin && <Link to="\/admin"/); assert.doesNotMatch(read('src/components/Footer.jsx'), /admin\/login/);
  assert.match(read('src/admin/pages/Customers.jsx'), /\['nophone', 'No mobile number'\]/);
});
test('the bell sits in every storefront header and the film is mounted once', () => {
  for (const f of ['src/components/Header.jsx', 'src/fashion/FashionLayout.jsx', 'src/homeliving/HomeLivingLayout.jsx', 'src/grocery/GroceryLayout.jsx', 'src/lifestyle/LifestyleLayout.jsx']) {
    assert.match(read(f), /<NotificationBell /, f);
  }
  assert.equal((read('src/main.jsx').match(/<MemberWelcome \/>/g) || []).length, 1);
  assert.match(read('src/components/MemberWelcome.jsx'), /lazy\(\(\) => import\('\.\/MemberWelcomeFilm\.jsx'\)\)/, 'the film is its own chunk');
  assert.match(read('src/styles/member-welcome.css'), /@media \(prefers-reduced-motion: reduce\)/);
});

test('demo mode never runs on the live domain', () => {
  const src = read('src/lib/notifications.js');
  assert.match(src, /const LIVE_HOST = \/\(\^\|\\\.\)soralifestyle\\\.in\$\|\(\^\|\\\.\)soralife\\\.shop\$\/;/);
  const L = /(^|\.)soralifestyle\.in$|(^|\.)soralife\.shop$/;
  for (const h of ['www.soralifestyle.in', 'soralifestyle.in', 'soralife.shop']) assert.ok(L.test(h), h);
  for (const h of ['sora-life-current-git-x.vercel.app', 'localhost']) assert.ok(!L.test(h), h);
});

test('the Platinum film: one card, no Skip, sound that can never stop it', () => {
  const src = read('src/components/MemberWelcomeFilm.jsx');
  const css = read('src/styles/member-welcome.css');
  assert.doesNotMatch(src, />\s*Skip\s*</, 'no Skip button (owner)');
  assert.doesNotMatch(css, /\.mw__skip/);
  const base = src.match(/const SRC = '\/video\/([^']+)'/)[1];
  for (const ext of ['.mp4', '.webm', '-sound2.mp3', '-start.jpg', '-plate.jpg']) assert.ok(existsSync(new URL(`../video/${base}${ext}`, import.meta.url)), `video/${base}${ext}`);
  const ruby = src.match(/src: '\/video\/(member-welcome-ruby-[^']+)'/)[1];
  for (const ext of ['.mp4', '.webm', '-sound.mp3', '-start.jpg', '-plate.jpg']) assert.ok(existsSync(new URL(`../video/${ruby}${ext}`, import.meta.url)), `video/${ruby}${ext}`);
  assert.match(css, /\.mw--royal \{/);
  for (const f of ['lux-royal-xl', 'lux-royal-metal']) assert.ok(existsSync(new URL(`../public/img/3d/${f}.webp`, import.meta.url)), f);
  assert.match(css, /@keyframes mw-shots-ruby/, 'Ruby has its own close-ups: the name, the diamond, the points');
  assert.match(read('src/components/MemberWelcomeSparks.js'), /return \(\) => \{ cancelAnimationFrame\(raf\)/, 'the sparks stop when the film does');
  assert.match(src, /const SOUND = `\$\{SRC\}-sound2\.mp3`;/); assert.match(src, /<audio ref=\{audioRef\} src=\{film\.sound\}/);
  assert.match(src, /p\.then\(\(\) => setMuted\(false\), \(\) => setMuted\(true\)\)/, 'refused sound only shows Tap for sound');
  assert.match(src, /className="mwv__plate"/, 'the room without the card sits behind their card');
  assert.equal((src.match(/<MemberCard /g) || []).length, 1, 'exactly one card');
  assert.match(css, /\.mw\.is-hero \.mwv__rig \{ animation: mw-shots/, 'the card moves in its shots');
  assert.match(css, /\.mw__sound[\s\S]*display: none !important/, 'no sound prompt under reduced motion');
});

test('a member never sees their seat number; only the admin does', () => {
  const sql = read('supabase/migrations/0070_hide_member_seat.sql');
  const body = (fn) => sql.split(`create or replace function public.${fn}(`)[1].split('$$;')[0];
  for (const fn of ['my_membership', 'my_membership_welcome']) assert.doesNotMatch(body(fn), /serial/, `${fn} returns no serial`);
  assert.doesNotMatch(body('notify_on_membership_change'), /new\.serial/, 'notices never mention it');
  for (const f of ['src/components/MemberWelcomeFilm.jsx', 'src/pages/MembershipPreview.jsx', 'src/pages/Wallet.jsx', 'src/lib/notifications.js', 'src/components/HomePromos.jsx'])
    assert.doesNotMatch(read(f), /serial|No\. —/, f);
  const card = read('src/components/MemberCard.jsx');
  assert.doesNotMatch(card, /serial=\{m\.serial\}/, 'the wallet passes no seat number');
  assert.doesNotMatch(card, /Card number/, 'no Card number row');
  assert.match(card, /\{serial != null && <span className="mc-serial">/, 'the card shows a number only when given one');
  assert.match(read('src/admin/pages/Membership.jsx'), /No\. \{m\.serial\}/, 'the admin still sees it');
});

test('Ruby has its own site theme: the Platinum sheet in emerald and rose gold', () => {
  const [r, g, b] = rubyColour(15, 29, 68); assert.ok(g > r && g > b, 'navy turns green');
  assert.deepEqual(rubyColour(255, 255, 255), [255, 255, 255]); assert.deepEqual(rubyColour(204, 0, 0), [204, 0, 0], 'a true red (errors) is left alone');
  const plat = read('public/member-theme.css'); const ruby = read('public/member-theme-royal.css');
  // 2026-12-27: Ruby's own touches (src/styles/member-ruby.css) follow the turned sheet, unturned.
  const own = read('src/styles/member-ruby.css').trim(); const turned = ruby.slice(0, ruby.indexOf('/* ═══ src/styles/member-ruby.css'));
  assert.equal(turned.trimEnd(), rubyTheme(plat).trimEnd(), 'built from the same rules'); assert.ok(ruby.includes(own), 'then Ruby\'s own touches, as written');
  assert.equal((turned.match(/\{/g) || []).length, (plat.match(/\{/g) || []).length);
  assert.doesNotMatch(ruby, /#0F1D44|#7A1736|silk-platinum/i); assert.match(plat, /#0F1D44/i, 'Platinum stays navy');
  assert.match(read('src/lib/memberTheme.js'), /royal: '\/public\/member-theme-royal\.css'/);
});

console.log(failed ? `\n${failed} failed` : '\nAll notification tests passed.');
process.exit(failed ? 1 : 0);
