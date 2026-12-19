// Admin → Customers (0065, owner 2026-12-19: every account's details in admin, for the record).
//   node scripts/test-admin-customers.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from '@babel/core';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`); failed++; } };

const src = read('src/admin/pages/Customers.jsx');
const fnSrc = src.slice(src.indexOf('export function filterCustomers'), src.indexOf('const when ='));
const { code } = transformSync(fnSrc.replace('export ', ''), { configFile: false, babelrc: false });
const filterCustomers = new Function(`${code}; return filterCustomers;`)();
const NOW = Date.parse('2026-12-19T12:00:00Z');
const rows = [
  { id: 'a', email: 'asha@example.com', name: 'Asha K', phone: '9876543210', city: 'Ludhiana', orders: 2, membership: 'gold', created_at: '2026-12-18T10:00:00Z' },
  { id: 'b', email: 'ravi@example.com', name: null, phone: null, city: null, orders: 0, creator_code: 'RAVI10', newsletter: true, created_at: '2026-11-01T10:00:00Z' },
];

test('search by any detail, every word must match', () => {
  assert.deepEqual(filterCustomers(rows, 'ludhiana', 'all', NOW).map((r) => r.id), ['a']);
  assert.deepEqual(filterCustomers(rows, 'ravi10', 'all', NOW).map((r) => r.id), ['b']);
  assert.deepEqual(filterCustomers(rows, 'asha gold', 'all', NOW).map((r) => r.id), ['a']);
  assert.equal(filterCustomers(rows, 'asha ravi', 'all', NOW).length, 0);
});
test('filters: ordered, no orders, members, creators, phone, newsletter, this week', () => {
  const ids = (f) => filterCustomers(rows, '', f, NOW).map((r) => r.id).join();
  assert.equal(ids('orders'), 'a'); assert.equal(ids('none'), 'b'); assert.equal(ids('members'), 'a');
  assert.equal(ids('creators'), 'b'); assert.equal(ids('phone'), 'a'); assert.equal(ids('newsletter'), 'b'); assert.equal(ids('new7'), 'a');
  assert.equal(ids('all'), 'a,b');
});
test('admin only, read only, and in the menu', () => {
  const sql = read('supabase/migrations/0065_admin_customers.sql');
  assert.equal((sql.match(/if not public\.is_sora_admin\(\) then raise exception 'admin only'; end if;/g) || []).length, 2);
  assert.doesNotMatch(sql, /\b(insert|update|delete)\s/i);
  assert.match(sql, /revoke all on function public\.admin_customers\(\) from public, anon;/);
  assert.match(read('src/admin/AdminLayout.jsx'), /\{ to: '\/admin\/customers', label: 'Customers' \},/);
  assert.match(read('src/App.jsx'), /<Route path="customers" element=\{<AdminCustomers \/>\} \/>/);
  assert.match(src, /supabase\.rpc\('admin_customers'\)/);
});
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exitCode = failed ? 1 : 0;
