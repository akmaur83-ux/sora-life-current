// Consent first (0066, owner 2026-12-19): the choices pop-up, the sign-up opt-in, real settings, the record.
//   node scripts/test-consent.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); failed++; } };
test('the record: append-only, own choice only, admin reads', () => {
  const sql = read('supabase/migrations/0066_marketing_consent.sql');
  assert.match(sql, /revoke all on public\.marketing_consents from anon, authenticated;/);
  assert.match(sql, /select email into em from auth\.users where id = uid;/, 'the address is the account’s, never the browser’s');
  assert.doesNotMatch(sql, /update public\.marketing_consents|delete from public\.marketing_consents/);
  assert.match(sql, /if not public\.is_sora_admin\(\) then raise exception 'admin only'; end if;/);
});
test('the pop-up: once per browser, nothing pre-ticked when choosing, never on admin, footer reopens it', () => {
  const b = read('src/components/ConsentBanner.jsx');
  assert.match(b, /if \(\/\^\\\/admin\/\.test\(pathname\)\) return undefined;/);
  assert.match(b, /setAnalytics\(false\); setMarketing\(false\); setMore\(true\);/);
  assert.match(b, /finish\(false, false\)/);
  assert.match(read('src/components/Footer.jsx'), /onClick=\{openConsent\}>Cookie &amp; message choices<\/button>/);
  assert.match(read('src/lib/siteTrack.js'), /!analyticsAllowed\(\)\) return;/);
});
test('sign-up asks, unticked by default; settings are real switches saved with a source', () => {
  const a = read('src/pages/Account.jsx');
  assert.match(a, /useState\(\(\) => readConsent\(\)\?\.marketing === true\)/);
  assert.match(a, /saveMyMarketing\(channel, next, 'account'\)/);
  assert.doesNotMatch(a, /\['Order updates', 'Delivery and shipping notifications', true\]/, 'no switch that only looks like a setting');
});
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exitCode = failed ? 1 : 0;
