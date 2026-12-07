// Our own visitor counts (owner, 2026-12-07: "1 kro"): 0052_site_analytics.sql, lib/siteTrack.js, admin Insights.
//   node scripts/test-site-analytics.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadModule } from './catalogue-admin-harness.mjs';
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); failed++; } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const t = loadModule('src/lib/siteTrack.js', { supabase: null });

test('what a page counts as: every page a view; product pages a product; /checkout a checkout; the admin nothing', () => {
  assert.deepEqual(t.kindsFor('/'), ['view']);
  assert.deepEqual(t.kindsFor('/product/skininspired-nail-serum'), ['view', 'product']);
  assert.deepEqual(t.kindsFor('/fashion/p/teot-rope-chain'), ['view', 'product']);
  assert.deepEqual(t.kindsFor('/homeliving/p/x'), ['view', 'product']);
  assert.deepEqual(t.kindsFor('/checkout'), ['view', 'checkout']);
  assert.deepEqual(t.kindsFor('/admin/orders'), []);
});

test('where a visit came from: utm_source first, then the referring site, else direct; our own site is not a source', () => {
  assert.equal(t.sourceOf('?utm_source=instagram', 'https://google.com/', 'www.soralifestyle.in'), 'instagram');
  assert.equal(t.sourceOf('', 'https://l.instagram.com/?u=x', 'www.soralifestyle.in'), 'l.instagram.com');
  assert.equal(t.sourceOf('', 'https://www.soralifestyle.in/shop', 'www.soralifestyle.in'), 'direct');
  assert.equal(t.sourceOf('', '', 'www.soralifestyle.in'), 'direct');
});

test('nothing personal is stored, bots and admins are left out, and only admins read the numbers', () => {
  const sql = read('supabase/migrations/0052_site_analytics.sql');
  assert.match(sql, /v := md5\(s \|\| ':' \|\| p_vid\);/, 'only a salted hash of the daily id');
  assert.match(sql, /insert into public\.site_salts \(day\) values \(today\)/, 'a new salt every day');
  assert.doesNotMatch(sql, /x-forwarded-for|x-real-ip|remote_addr/i, 'no IP read or stored');
  assert.match(sql, /headless\|lighthouse/);
  assert.match(sql, /if auth\.uid\(\) is not null and public\.is_sora_admin\(\) then return; end if;/);
  assert.match(sql, />= 400 then return;/, 'a cap per visitor per day');
  assert.match(sql, /revoke all on public\.site_events from anon, authenticated;/);
  assert.match(sql, /if not public\.is_sora_admin\(\) then raise exception 'admin only'; end if;/);
  assert.match(sql, /day < \(now\(\) at time zone 'Asia\/Kolkata'\)::date - 120/, 'kept 120 days');
  assert.match(read('src/admin/AdminLayout.jsx'), /useEffect\(\(\) => \{ markStaffBrowser\(\); \}, \[\]\);/, 'a browser that opened the admin is not counted');
  const src = read('src/lib/siteTrack.js');
  assert.match(src, /localStorage\.getItem\(STAFF\) === '1' \|\| navigator\.webdriver === true/);
  assert.doesNotMatch(src, /document\.cookie/);
});

test('wired in: every page through App, add to cart through the toast, and the Visitors section in Insights', () => {
  assert.match(read('src/App.jsx'), /useEffect\(\(\) => \{ kindsFor\(pathname\)\.forEach\(\(k\) => trackSite\(k, pathname\)\); \}, \[pathname\]\);/);
  assert.match(read('src/lib/store.jsx'), /if \(message === 'Added to cart'\) trackSite\('cart'\);/);
  assert.doesNotMatch(read('src/pages/Checkout.jsx'), /trackSite/, 'checkout and payment code untouched');
  const ins = read('src/admin/pages/Insights.jsx');
  assert.match(ins, /supabase\.rpc\('site_analytics', \{ days \}\)/);
  assert.match(ins, /<SiteVisitors days=\{days\} \/>/);
  assert.match(ins, /\['Placed an order', f\.orders\]/);
});

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
