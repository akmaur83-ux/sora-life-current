// ============================================================
// Comments and indentation out of the shipped stylesheets (2027-01-01).
//
// The sources carry their reasons beside the rules, and all of it was being sent to every phone: 190 KB of
// app.css, which is render-blocking. Only comments, line breaks and indentation go. No selector, value, order
// or rule is touched, and strings and url(...) are copied exactly as written (a data: URI may contain anything).
// ============================================================
// In order: a comment, a string, an unquoted url(), a run of white space, a run of anything else, one character.
const TOKEN = /\/\*[\s\S]*?\*\/|"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*'|url\(\s*(?!["'\s])[^)]*\)|\s+|[\w-]+|[\s\S]/gi;

/** Pure: the same stylesheet without comments, line breaks or indentation. */
export function stripCss(css) {
  const out = [];
  let last = '{'; // the last character written: after one of { } ; , (or at the start) white space says nothing
  let space = false; let comment = false;
  for (const [t] of css.matchAll(TOKEN)) {
    if (/^\s/.test(t)) { space = true; continue; }
    if (t.startsWith('/*')) { comment = true; continue; }
    // A lone quote, or "/" then "*" as two pieces, is a string or a comment nothing closes.
    if (t === '"' || t === "'" || (t === '*' && last === '/' && !space)) throw new Error('stripCss: a string or a comment is never closed');
    // a/**/b is two words to a browser; joining them would make one.
    if (comment && !space && /[\w-]/.test(last) && /^[\w-]/.test(t)) throw new Error('stripCss: a comment is the only thing between two words');
    if (space && !/[{};,]/.test(last) && t !== '{' && t !== '}') out.push(' ');
    out.push(t);
    last = t[t.length - 1]; space = false; comment = false;
  }
  return `${out.join('')}\n`;
}
