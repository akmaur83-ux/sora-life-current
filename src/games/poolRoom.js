import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { ENGINE } from './pool.js';
import { cleanCode, savedName } from './ludoRoom.js';

// Pool with someone on another phone (0084). Only the strike is sent; both phones play it through the same arithmetic. No
// account: a room is known by its code and a player by a secret this phone keeps. Nothing about money.
const KEY = 'sora:pool-room'; const SITE = 'https://www.soralifestyle.in';
const run = async (fn, args) => { try { const { data, error } = await supabase.rpc(fn, args); return error || !data ? { ok: false, reason: 'server' } : data; } catch { return { ok: false, reason: 'server' }; } };
export const WHY = { none: 'No table has that code. Check it with your friend.', full: 'That table already has two players.', busy: 'Too many tables are open just now. Try again in a minute.', old: 'One of you has an older version of the game. Close the page, open it again, and make a new table.', server: 'Couldn’t reach SORA. Check your connection and try again.' };
export const roomLink = (code) => `${SITE}/games/pool?room=${code}`;
const keepName = (n) => { try { localStorage.setItem('sora:ludo-name', n); } catch { /* private mode */ } };
export const savedRoom = () => { try { const r = JSON.parse(localStorage.getItem(KEY)); return r && cleanCode(r.code) === r.code && r.code.length === 5 && /^[0-9a-f-]{36}$/.test(r.token) ? r : null; } catch { return null; } };
const keepRoom = (r) => { try { if (r) localStorage.setItem(KEY, JSON.stringify({ code: r.code, token: r.token })); else localStorage.removeItem(KEY); } catch { /* private mode */ } };
export const forgetRoom = () => keepRoom(null);
export { cleanCode, savedName };
const enter = (r, name) => { if (r.ok) { keepRoom(r); if (name) keepName(name); } return r; };
export const openRoom = async (name) => enter(await run('pool_open', { p_name: name, p_ver: ENGINE }), name);
export const joinRoom = async (code, name) => enter(await run('pool_join', { p_code: cleanCode(code), p_name: name, p_ver: ENGINE }), name);
export const findMatch = async () => enter(await run('pool_match', { p_ver: ENGINE }));
/** How many people are playing or looking right now; null when it can't be told. */
export const playersNow = async () => { try { const { data, error } = await supabase.rpc('pool_now'); return error || !Number.isInteger(data) ? null : data; } catch { return null; } };
export const askRoom = (s, what, x = {}) => run('pool_do', { p_code: s.code, p_token: s.token, p_do: what, p_x: x });

/** Watches a room: about once a second while a game is on. onView gets each new state in order. */
export function useRoom(session, first, onView) {
  const [lost, setLost] = useState(false); const v = useRef(-1); const at = useRef(first); const see = useRef(onView); see.current = onView; const miss = useRef(0);
  const take = useCallback((r) => { if (!r?.ok || r.same || r.v == null || r.v <= v.current) return; v.current = r.v; at.current = r; see.current(r); }, []);
  useEffect(() => {
    if (!session) return undefined; let on = true; let t; v.current = -1; if (first) take(first);
    const tick = async () => {
      const r = await askRoom(session, 'see', { v: v.current }); if (!on) return;
      if (r.ok) { miss.current = 0; setLost(false); take(r); } else if (r.reason === 'none') { see.current({ ok: false, reason: 'none' }); return; } else { miss.current += 1; if (miss.current > 1) setLost(true); }
      t = window.setTimeout(tick, document.hidden ? 6000 : miss.current ? 2500 : at.current?.phase === 'over' ? 2500 : 1000);
    };
    t = window.setTimeout(tick, first ? 1000 : 0); const back = () => { if (!document.hidden) { window.clearTimeout(t); tick(); } }; document.addEventListener('visibilitychange', back);
    return () => { on = false; window.clearTimeout(t); document.removeEventListener('visibilitychange', back); };
  }, [session?.code, session?.token]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = useCallback(async (what, x) => { const r = await askRoom(session, what, x); if (r.ok) take(r); return r; }, [session, take]);
  return { act, lost };
}
