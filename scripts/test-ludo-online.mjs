// Ludo online (0083): the database's rules against src/games/ludo.js, and a room from open to over, on a scratch Postgres.
//   node scripts/test-ludo-online.mjs "psql -h /tmp -p 5499 -U postgres"
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import * as L from '../src/games/ludo.js';
const P = process.argv[2]; if (!P) { console.log('Usage: node scripts/test-ludo-online.mjs "psql -h ... -U postgres"'); process.exit(0); }
const D = 'ludo_test'; const q = (sql, db = D) => execSync(`${P} -d ${db} -v ON_ERROR_STOP=1 -qAt`, { input: sql, encoding: 'utf8', maxBuffer: 1e9 }).trim();
const run = (sql) => JSON.parse(q(`select ${sql}`)); const lit = (o) => `'${JSON.stringify(o).replace(/'/g, "''")}'`; let bad = 0;
const test = (name, fn) => { try { fn(); console.log(`  PASS  ${name}`); } catch (e) { bad += 1; console.log(`  FAIL  ${name}\n        ${String(e.stderr || e.message).slice(0, 400)}`); } };
q(`drop database if exists ${D}`, 'postgres'); q(`create database ${D}`, 'postgres'); q("do $$ begin create role anon; exception when duplicate_object then null; end $$; do $$ begin create role authenticated; exception when duplicate_object then null; end $$; grant usage on schema public to anon, authenticated; alter default privileges in schema public grant all on functions to anon, authenticated; alter default privileges in schema public grant all on tables to anon, authenticated;");
q('\\i supabase/migrations/0083_ludo_online.sql\n\\i supabase/migrations/0083_ludo_online.sql');
const clean = (g) => ({ pieces: g.pieces, opt: g.opt, turn: g.turn, dice: g.dice ?? null, sixes: g.sixes, over: g.over, players: g.players.map((x) => ({ seat: x.seat, bot: x.bot, at: x.at, place: x.place, caught: x.caught })) });

test('5,000 steps of random games: the database and the page agree on every roll, move, catch, win and suggestion', () => {
  const steps = []; while (steps.length < 5000) {
    const n = 2 + (steps.length % 3); let g = L.newGame({ pieces: steps.length % 2 ? 4 : 2, opt: { out: Math.random() < 0.5, easy: Math.random() < 0.5 }, players: Array.from({ length: n }, (_, i) => ({ name: `p${i}`, bot: i > 0 && Math.random() < 0.5 })) });
    while (!g.over && steps.length < 5000) { const d = L.rollDice(); const r = L.rolled(g, d); steps.push(['r', g, d, r.g]); g = r.g; if (!r.say) { const best = L.choose(g); const list = L.movesFor(g); const i = Math.random() < 0.5 ? best : list[Math.floor(Math.random() * list.length)]; const m = L.moved(g, i); steps.push(['m', g, i, m.g, best]); g = m.g; } }
  }
  const out = q(`create temp table t (o serial, k text, g jsonb, x int);\ncopy t (k, g, x) from stdin;\n${steps.map(([k, g, x]) => `${k}\t${JSON.stringify(g)}\t${x}`).join('\n')}\n\\.\nselect case when k = 'r' then public.ludo_rolled(g, x) else public.ludo_moved(g, x) || jsonb_build_object('best', public.ludo_best(g)) end from t order by o;`).split('\n').map((x) => JSON.parse(x));
  assert.equal(out.length, steps.length); let near = 0; steps.forEach(([k, g, x, want, best], i) => { assert.deepEqual(clean(out[i]), clean(want), `step ${i} ${k} ${x}`); if (k === 'm') near += out[i].best === best; }); assert.ok(near / steps.filter((s) => s[0] === 'm').length > 0.995, 'the same suggestion');
});
test('the dice is even and only 1 to 6', () => { const c = q('select string_agg(n::text, \',\') from (select d, count(*) n from (select public.ludo_dice() d from generate_series(1, 60000)) x group by d order by d) y').split(',').map(Number); assert.equal(c.length, 6); assert.ok(c.every((n) => Math.abs(n - 10000) < 600), c.join()); });
const act = (r, what, x = null) => run(`public.ludo_do('${r.code}', '${r.token}', '${what}', ${x ?? 'null'})`);
test('a room: join by code, only the host starts, only the player whose turn it is may act, a wrong token gets nothing', () => {
  const a = run("public.ludo_open('  Asha <b> ', 2, '{\"out\":true}')"); assert.match(a.code, /^[A-HJ-NP-Z2-9]{5}$/); assert.equal(a.seats[0].name, 'Asha b'); assert.equal(a.phase, 'lobby');
  const b = run(`public.ludo_join('${a.code.toLowerCase()}', '')`); assert.equal(b.k, 1); assert.equal(b.seats[1].name, 'Player'); assert.ok(!JSON.stringify(act(a, 'see')).includes(b.token), 'no token is ever shown to another player');
  assert.equal(act(b, 'start').phase, 'lobby'); let r = act(a, 'start', 1); assert.equal(r.phase, 'play'); assert.deepEqual(r.g.players.map((x) => x.bot), [false, false, true]); assert.deepEqual(r.g.players[0].at, [0, -1]); assert.equal(run(`public.ludo_join('${a.code}', 'Late')`).reason, 'started');
  const seat = [a, b]; q(`update public.ludo_rooms set g = g || '{"turn":0}' where code = '${a.code}'`); const v = act(a, 'see').v; assert.equal(act(b, 'roll').v, v, 'not his turn'); assert.equal(act({ ...a, token: '00000000-0000-4000-8000-000000000000' }, 'roll').ok, false); assert.equal(act(a, 'move', 0).v, v, 'no move before a roll');
  r = act(a, 'roll'); assert.ok(r.v > v && r.ev.some((e) => e.t === 'roll' && e.k === 0)); assert.equal(act(a, 'see', r.v).same, true);
  // to the end, everyone acting when allowed, the clock moved on for the birds
  for (let c = 0; c < 3000 && r.phase === 'play'; c += 1) { const t = r.g.turn; if (t < 2) r = r.g.dice ? act(seat[t], 'move', L.choose(r.g)) : act(seat[t], 'roll'); else { q(`update public.ludo_rooms set turn_at = now() - interval '2 seconds' where code = '${a.code}'`); r = act(a, 'see'); } if (c > 60) q(`update public.ludo_rooms set g = jsonb_set(g, '{players,0,at}', '[56,55]') where code = '${a.code}' and (g->'players'->0->>'place') = '0'; update public.ludo_rooms set g = jsonb_set(g, '{players,1,at}', '[56,55]') where code = '${a.code}' and (g->'players'->0->>'place') <> '0' and (g->'players'->1->>'place') = '0'`); r = act(a, 'see'); }
  assert.equal(r.phase, 'over'); r = act(b, 'again'); assert.equal(r.phase, 'lobby'); assert.equal(r.g, null); assert.equal(act(a, 'start', 0).phase, 'play');
});
test('someone who walks off is played for, quickly after two missed turns, and is back the moment they act', () => {
  const a = run("public.ludo_open('A', 4)"); const b = run(`public.ludo_join('${a.code}', 'B')`); act(a, 'start', 0); q(`update public.ludo_rooms set g = g || '{"turn":1}', turn_at = now() where code = '${a.code}'`);
  let r = act(a, 'see'); assert.ok(r.left > 25 && r.left <= 30); const v = r.v; q(`update public.ludo_rooms set turn_at = now() - interval '29 seconds' where code = '${a.code}'`); assert.equal(act(a, 'see').v, v); q(`update public.ludo_rooms set turn_at = now() - interval '31 seconds' where code = '${a.code}'`); assert.ok(act(a, 'see').v > v);
  q(`update public.ludo_seats set misses = 2 where code = '${a.code}' and k = 1; update public.ludo_rooms set g = g || '{"turn":1,"dice":null}', turn_at = now() where code = '${a.code}'`); assert.ok(act(a, 'see').left <= 3); act(b, 'roll'); assert.equal(q(`select misses from public.ludo_seats where code = '${a.code}' and k = 1`), '0');
  assert.equal(act(b, 'leave').ok, true); assert.equal(act(b, 'see').ok, false); r = act(a, 'see'); assert.equal(r.g.players[1].bot, true); assert.ok(r.ev.some((e) => e.t === 'left')); act(a, 'leave'); assert.equal(q(`select count(*) from public.ludo_rooms where code = '${a.code}'`), '0');
});
test('four at most; the host leaving hands over; a saying at most every two seconds; old rooms go', () => {
  const a = run("public.ludo_open('A', 2)"); const o = ['B', 'C', 'D'].map((n) => run(`public.ludo_join('${a.code}', '${n}')`)); assert.equal(run(`public.ludo_join('${a.code}', 'E')`).reason, 'full'); act(a, 'leave'); assert.equal(act(o[0], 'see').host, 1); let r = act(o[0], 'start', 3); assert.equal(r.phase, 'play'); assert.equal(r.g.players.length, 4); assert.deepEqual(r.g.players.map((x) => x.name), ['B', 'C', 'D', 'Chirpy']); assert.equal(r.k, 0);
  r = act(o[1], 'say', 3); assert.ok(r.ev.some((e) => e.t === 'say' && e.k === 1 && e.x === 3)); assert.equal(act(o[1], 'say', 4).v, r.v); assert.equal(act(o[2], 'say', 99).v, r.v); q(`update public.ludo_rooms set updated_at = now() - interval '13 hours'`); run("public.ludo_open('Z', 2)"); assert.equal(q('select count(*) from public.ludo_rooms'), '1'); assert.equal(run("public.ludo_join('NOPE!', 'x')").reason, 'none');
});
test('only the three doors are open to a phone, and no table is', () => {
  const open = q("select string_agg(proname, ',' order by proname) from pg_proc where proname like 'ludo\\_%' and has_function_privilege('anon', oid, 'execute')"); assert.equal(open, 'ludo_do,ludo_join,ludo_open'); assert.equal(q("select has_table_privilege('anon', 'ludo_seats', 'select') or has_table_privilege('authenticated', 'ludo_rooms', 'select') or has_table_privilege('anon', 'ludo_rooms', 'update')"), 'f');
  assert.equal(q('set role anon; select (public.ludo_open(\'x\', 2))->>\'ok\''), 'true'); q('\\i supabase/migrations/rollback/0083_ludo_online_down.sql'); assert.equal(q("select count(*) from pg_proc where proname like 'ludo\\_%'"), '0');
});
q(`drop database ${D}`, 'postgres'); process.exit(bad ? 1 : 0);
