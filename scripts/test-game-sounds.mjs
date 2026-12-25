// The games' sounds, starting afresh, and pictures the live site may show (2026-12-25).
import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'); const src = read('src/games/gameSound.js');
const have = new Set([...src.split('const FX = {')[1].split('\n};')[0].matchAll(/(?:^|[ ,])([a-zA-Z]+): \([^)]*\) =>/gm)].map((m) => m[1])); assert.ok(have.size >= 30, `${have.size} sounds`);
for (const f of ['src/pages/LudoGame.jsx', 'src/pages/PoolGame.jsx', 'src/pages/DashGame.jsx', ...readdirSync(new URL('../src/games/', import.meta.url)).map((x) => `src/games/${x}`)]) for (const m of read(f).matchAll(/sfx\(([^;]*?)\)(?:;|,| )/g)) for (const q of m[1].split(',')[0].matchAll(/'([a-zA-Z]+)'/g)) if (!['cue', 'guard', 'three'].includes(q[1]) || have.has(q[1])) assert.ok(have.has(q[1]), `${f}: ${q[1]}`);
assert.match(src, /if \(!soundOn\(\)\) return false/, 'the switch turns every one off'); assert.doesNotMatch(src, /setInterval|\.mp3|\.ogg|new Audio\(/, 'no loops, no files');
for (const f of ['src/pages/LudoGame.jsx', 'src/pages/PoolGame.jsx']) { const s = read(f); assert.doesNotMatch(s, />Continue your game</); assert.match(s, /return \(\) => save\(KEY, null\)/, 'leaving a game ends it'); assert.match(s, /useState\(room \? 'online'/, 'opens at the start, not in an old room'); }
// The live site's rule lets pictures come from the web or from data, never from a blob address.
assert.doesNotMatch(read('vercel.json').match(/img-src[^;]*/)[0], /blob:/); for (const f of ['src/components/shop/ShopGrowth.jsx', 'src/lib/shopApi.js']) assert.doesNotMatch(read(f), /createObjectURL/, `${f} would stay blank on the live site`);
console.log('game sounds: ok');
