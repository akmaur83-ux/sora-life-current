// ============================================================
// SORA LIFESTYLE email look (owner, 2026-12-20: "1 2 3 kro" — branded auth mails, welcome + weekly funny mail,
// order mails). One layout for every email we send, built for mail apps: tables, inline styles, no web fonts
// that must load, images only as decoration (every mail still reads fine with images blocked).
// Pure functions — no network, no secrets — so the same code renders the Supabase auth templates
// (scripts/build-auth-emails.mjs), the API's mails and the tests.
// ============================================================

export const SITE = 'https://www.soralifestyle.in';
const IMG = `${SITE}/public/img/email`;

const C = {
  page: '#F4EFE4',
  card: '#FFFDF8',
  forest: '#1E3A2F',
  forestDeep: '#14281F',
  honey: '#C99A3B',
  honeySoft: '#F3E3BF',
  ink: '#22302A',
  muted: '#6B746F',
  line: '#E7DFCF',
};

const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** Escape text for HTML. Go-template placeholders ({{ .X }}) pass through untouched. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const CHIRPY = ['wave', 'happy', 'dance', 'shop', 'love', 'wink'];
export const chirpySrc = (pose) => `${IMG}/chirpy-${CHIRPY.includes(pose) ? pose : 'wave'}.png`;

export function button(href, label) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px auto 8px"><tr><td align="center" bgcolor="${C.forest}" style="border-radius:999px">
<a href="${href}" target="_blank" style="display:inline-block;padding:15px 34px;font-family:${SANS};font-size:15px;font-weight:700;letter-spacing:.3px;color:#FFFDF8;text-decoration:none;border-radius:999px;border:1px solid ${C.honey}">${esc(label)}</a>
</td></tr></table>`;
}

/** A small cream speech bubble with Chirpy beside it: the funny line of the mail. */
export function chirpySays(line, pose = 'wave') {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 4px"><tr>
<td width="84" valign="middle" style="padding-right:10px"><img src="${chirpySrc(pose)}" width="80" alt="" style="display:block;width:80px;height:auto;border:0"></td>
<td valign="middle"><div style="background:${C.honeySoft};border-radius:16px 16px 16px 4px;padding:12px 16px;font-family:${SERIF};font-style:italic;font-size:16px;line-height:1.45;color:${C.forestDeep}">${esc(line)}</div></td>
</tr></table>`;
}

export function para(html, extra = '') {
  return `<p style="margin:0 0 14px;font-family:${SANS};font-size:15px;line-height:1.65;color:${C.ink};${extra}">${html}</p>`;
}

export function small(html) {
  return `<p style="margin:14px 0 0;font-family:${SANS};font-size:12.5px;line-height:1.6;color:${C.muted}">${html}</p>`;
}

export function heading(text) {
  return `<h1 style="margin:4px 0 14px;font-family:${SERIF};font-weight:normal;font-size:27px;line-height:1.25;color:${C.forestDeep}">${esc(text)}</h1>`;
}

/**
 * The whole mail. `preheader` is the grey line inbox lists show after the subject.
 * `footerNote` is HTML (e.g. the unsubscribe link for marketing mail); transactional mail passes the reason
 * the person got it instead.
 */
export function layout({ preheader = '', body, footerNote = '' }) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>SORA LIFESTYLE</title></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page}">${esc(preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background:${C.page}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
<tr><td align="center" bgcolor="${C.forest}" style="background:${C.forest};border-radius:22px 22px 0 0;padding:26px 24px 20px;border-bottom:3px solid ${C.honey}">
<a href="${SITE}" target="_blank" style="text-decoration:none"><img src="${IMG}/logo-light.png" width="180" alt="SORA LIFESTYLE" style="display:block;margin:0 auto;width:180px;height:auto;border:0;font-family:${SERIF};font-size:22px;letter-spacing:2px;color:#FBF8F1"></a>
</td></tr>
<tr><td bgcolor="${C.card}" style="background:${C.card};padding:30px 30px 26px;border-left:1px solid ${C.line};border-right:1px solid ${C.line}">
${body}
</td></tr>
<tr><td bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.line};border-top:0;border-radius:0 0 22px 22px;padding:0 30px 26px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:1px solid ${C.line};padding-top:16px;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.muted};text-align:center">
<a href="${SITE}" style="color:${C.forest};font-weight:700;text-decoration:none">soralifestyle.in</a> &nbsp;·&nbsp; Wellness · Fashion · Home &amp; Living
${footerNote ? `<br>${footerNote}` : ''}
</td></tr></table>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

export function textVersion(lines) {
  return lines.filter(Boolean).join('\n\n');
}
