// Account sign-in fixes (owner, 2026-12-20): only switched-on methods, existing-email note, resend, phone OTP.
//   node scripts/test-auth-extras.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from '@babel/core';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
let failed = 0;
const test = (n, fn) => { try { fn(); console.log(`  PASS  ${n}`); } catch (e) { console.log(`  FAIL  ${n}\n        ${e.message.split('\n')[0]}`); failed++; } };
const ex = read('src/lib/authExtras.js');
const nm = ex.slice(ex.indexOf('export function normaliseIndianMobile'), ex.indexOf('/** Text a one-time code'));
const normaliseIndianMobile = new Function(`${nm.replace('export ', '')}; return normaliseIndianMobile;`)();
const acc = read('src/pages/Account.jsx');
const pm = acc.slice(acc.indexOf('export function passwordMood'), acc.indexOf('const AUTH_LINES'));
const { code } = transformSync(pm.replace('export ', ''), { configFile: false, babelrc: false });
const passwordMood = new Function(`${code}; return passwordMood;`)();
test('Indian mobile numbers, any common way of typing them', () => {
  for (const s of ['9876543210', '09876543210', '+91 98765 43210', '91-98765-43210']) assert.equal(normaliseIndianMobile(s), '+919876543210', s);
  for (const s of ['12345', '5876543210', '+1 415 555 0100', '']) assert.equal(normaliseIndianMobile(s), null, s);
});
test('password mood', () => {
  assert.equal(passwordMood(''), null); assert.equal(passwordMood('abc').level, 0); assert.equal(passwordMood('abcdefgh').level, 1);
  assert.equal(passwordMood('Abcdefgh12').level, 2); assert.equal(passwordMood('Abcdefgh12!xyz').level, 3);
});
test('buttons only for methods switched on in the project; existing email told; resend offered', () => {
  assert.match(acc, /const socialProviders = buildProviders\.filter\(\(p\) => methods\[p\] === true\);/);
  assert.match(acc, /\{methods\.phone && \(/);
  assert.match(acc, /This email already has an account\./);
  assert.match(read('src/lib/customerAuth.jsx'), /data\.user\.identities\.length === 0/);
  assert.match(ex, /supabase\.auth\.resend\(\{ type: 'signup', email/);
  assert.match(ex, /\/auth\/v1\/settings/);
});
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exitCode = failed ? 1 : 0;
