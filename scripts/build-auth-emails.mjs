// Writes the SORA-styled Supabase Auth email templates to supabase/templates/ (owner, 2026-12-20).
// Paste each into Supabase → Authentication → Emails (subject + body). Re-run after changing the design.
//   node scripts/build-auth-emails.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { authTemplates } from '../api/_lib/emailTemplates.js';
const dir = new URL('../supabase/templates/', import.meta.url);
mkdirSync(dir, { recursive: true });
const t = authTemplates();
const index = [];
for (const [name, { subject, html }] of Object.entries(t)) {
  writeFileSync(new URL(`${name}.html`, dir), html);
  index.push(`${name}: ${subject}`);
}
writeFileSync(new URL('SUBJECTS.txt', dir), `${index.join('\n')}\n`);
console.log(index.join('\n'));
