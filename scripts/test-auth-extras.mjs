// Account sign-in fixes (owner, 2026-12-20): only switched-on methods, existing-email note, resend, phone OTP.
//   node scripts/test-auth-extras.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from '@babel/core';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
let failed = 0;
const test = async (n, fn) => { try { await fn(); console.log(`  PASS  ${n}`); } catch (e) { console.log(`  FAIL  ${n}\n        ${e.message.split('\n')[0]}`); failed++; } };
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
  assert.match(acc, /\{methods\.phone && mode !== 'forgot' && \(/);
  assert.match(acc, /if \(!methods\.phone \|\| !user\) return null;/, 'the mobile login setting waits for the project too');
  assert.match(acc, /This email already has an account\./);
  assert.match(read('src/lib/customerAuth.jsx'), /data\.user\.identities\.length === 0/);
  assert.match(ex, /supabase\.auth\.resend\(\{ type: 'signup', email/);
  assert.match(ex, /\/auth\/v1\/settings/);
});
test('mobile login (2026-12-25): Log in never opens a second account; problems in plain words; add a number to the account you have', () => {
  const grab = (n, end) => { const i = ex.indexOf(`export function ${n}`); return new Function(`${ex.slice(i, ex.indexOf(end, i)).replace('export ', '')}; return ${n};`)(); };
  const pp = grab('phoneProblem', '/** Add a mobile'); const show = new Function(`${ex.slice(ex.indexOf('export function showMobile'), ex.indexOf('/** Check the code')).replace('export ', '')}; return showMobile;`)();
  assert.equal(pp({ code: 'otp_disabled', message: 'Signups not allowed for otp' }), 'no-account');
  assert.match(pp({ code: 'phone_exists', message: 'x' }), /another account/); assert.match(pp({ message: 'For security purposes, you can only request this after 40 seconds.' }), /Wait a minute/);
  assert.match(pp({ code: 'otp_expired', message: 'Token has expired or is invalid' }, true), /didn’t match or has run out/);
  assert.match(pp({ message: 'boom' }), /use your email/); assert.match(pp({ message: 'boom' }, true), /check that code/);
  assert.equal(show('919876543210'), '+91 98765 43210'); assert.equal(show(''), '');
  assert.match(ex, /shouldCreateUser: create/); assert.match(acc, /sendPhoneCode\(to, \{ fullName: fullName\.trim\(\), create: joining \}\)/);
  assert.match(ex, /type: 'phone_change'/);
});
await test('profile and forgotten passwords (2026-12-26): the real person, saved; a dead link says so; reset offered where the password failed', async () => {
  const an = await import('../src/lib/accountName.js');
  assert.equal(an.accountName({ user_metadata: { full_name: 'Google Name', sora_name: 'Asha' } }), 'Asha', 'the chosen name survives Google'); assert.equal(an.accountName({ user_metadata: { name: 'G' } }), 'G'); assert.equal(an.accountName(null), '');
  assert.equal(an.accountPhone({ phone: '919876543210' }), '9876543210'); assert.equal(an.accountPhone({ phone: '919876543210', user_metadata: { contact_phone: '9811100000' } }), '9811100000'); assert.equal(an.accountPhone({ phone: '' }), '');
  assert.deepEqual(an.profileData('  Asha   Rao ', '9876543210'), { full_name: 'Asha Rao', sora_name: 'Asha Rao', contact_phone: '9876543210' });
  assert.doesNotMatch(acc, /Aditi|aditi@|defaultValue=/); assert.match(acc, /updateUser\(\{ data: profileData\(/);
  const { readOAuthError, linkExpired } = await import('../src/lib/authRecovery.js');
  const dead = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid';
  assert.ok(linkExpired('', dead)); assert.match(readOAuthError('', dead), /run out or was already used/); assert.match(readOAuthError('?error=access_denied', ''), /cancelled/); assert.ok(!linkExpired('?error=access_denied', ''));
  assert.match(acc, /Email me a reset link/); assert.match(acc, /older links stop working/);
  const help = read('src/admin/components/PasswordHelp.jsx'); assert.match(help, /resetPasswordForEmail\(row\.email/); assert.doesNotMatch(help, /service_role|generateLink|encrypted_password/);
});
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exitCode = failed ? 1 : 0;
