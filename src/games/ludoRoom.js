import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';

// Ludo with friends on their own phones (0083). The database throws the dice and checks each move; this asks it what has
// happened, about once a second while a game is on. No account: a room is known by its code and a player by a secret this
// phone keeps. Nothing about money.
const KEY = 'sora:ludo-room'; const NAME = 'sora:ludo-name'; const SITE = 'https://www.soralifestyle.in';
const run = async (fn, args) => { try { const { data, error } = await supabase.rpc(fn, args); return error || !data ? { ok: false, reason: 'server' } : data; } catch { return { ok: false, reason: 'server' }; } };
export const WHY = { none: 'No room has that code. Check it with your friend.', started: 'That game has already started. Ask for a new room.', full: 'That room already has four players.', busy: 'Too many rooms are open just now. Try again in a minute.', server: 'Couldn’t reach SORA. Check your connection and try again.' };
export const cleanCode = (t) => String(t || '').toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 5);
export const roomLink = (code) => `${SITE}/games/ludo?room=${code}`;
export const savedName = () => { try { return (localStorage.getItem(NAME) || '').slice(0, 14); } catch { return ''; } };
const keepName = (n) => { try { localStorage.setItem(NAME, n); } catch { /* private mode */ } };
export const savedRoom = () => { try { const r = JSON.parse(localStorage.getItem(KEY)); return r && cleanCode(r.code) === r.code && r.code.length === 5 && /^[0-9a-f-]{36}$/.test(r.token) ? r : null; } catch { return null; } };
const keepRoom = (r) => { try { if (r) localStorage.setItem(KEY, JSON.stringify({ code: r.code, token: r.token })); else localStorage.removeItem(KEY); } catch { /* private mode */ } };
export const forgetRoom = () => keepRoom(null);
const enter = (r, name) => { if (r.ok) { keepRoom(r); keepName(name); } return r; };
export const openRoom = async (name, pieces, opt) => enter(await run('ludo_open', { p_name: name, p_pieces: pieces, p_opt: opt }), name);
export const joinRoom = async (code, name) => enter(await run('ludo_join', { p_code: cleanCode(code), p_name: name }), name);
/** "Play now": a table with whoever else is looking, for `want` players. The database picks the names. */
export const findMatch = async (want, pieces) => { const r = await run('ludo_match', { p_want: want, p_pieces: pieces }); if (r.ok) keepRoom(r); return r; };
/** How many people are playing or looking right now; null when it can't be told. */
export const playersNow = async () => { try { const { data, error } = await supabase.rpc('ludo_now'); return error || !Number.isInteger(data) ? null : data; } catch { return null; } };
export const askRoom = (s, what, x = null) => run('ludo_do', { p_code: s.code, p_token: s.token, p_do: what, p_x: x });

/** Watches a room. onView gets each new state in order; `lost` is true while the phone can't reach it. */
export function useRoom(session, first, onView) {
  const [lost, setLost] = useState(false); const v = useRef(-1); const at = useRef(first); const see = useRef(onView); see.current = onView; const miss = useRef(0);
  const take = useCallback((r) => { if (!r?.ok || r.same || r.v == null || r.v < v.current) return; if (r.v === v.current && r.phase !== 'lobby') return; v.current = r.v; at.current = r; see.current(r); }, []);
  useEffect(() => {
    if (!session) return undefined; let on = true; let t; v.current = -1; if (first) take(first);
    const tick = async () => {
      const r = await askRoom(session, 'see', v.current); if (!on) return;
      if (r.ok) { miss.current = 0; setLost(false); take(r); } else if (r.reason === 'none') { see.current({ ok: false, reason: 'none' }); return; } else { miss.current += 1; if (miss.current > 1) setLost(true); }
      const phase = at.current?.phase; t = window.setTimeout(tick, document.hidden ? 6000 : miss.current ? 2500 : phase === 'play' || (phase === 'lobby' && at.current.want) ? 1000 : 2000);
    };
    t = window.setTimeout(tick, first ? 1000 : 0); const back = () => { if (!document.hidden) { window.clearTimeout(t); tick(); } }; document.addEventListener('visibilitychange', back);
    return () => { on = false; window.clearTimeout(t); document.removeEventListener('visibilitychange', back); };
  }, [session?.code, session?.token]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = useCallback(async (what, x) => { const r = await askRoom(session, what, x); if (r.ok) take(r); return r; }, [session, take]);
  return { act, lost };
}
