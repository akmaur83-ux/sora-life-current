// ============================================================
// Talk to Chirpy and he says it back (owner, 2026-12-26: "talking tom jaisa bna do jo battein repeat kr ... by default hi on ho yeh
// system bs off krne ka option ho"). On from the start; one button turns it off and the device remembers.
//   * On means ready, not listening: the microphone opens only after someone taps him (the browser then asks, once), and it closes by
//     itself after a quiet spell, when the tab is hidden, or when he is sent away. While it is open the page always shows it.
//   * What he hears stays in this phone's memory for as long as it takes to say it back. It is never saved and never sent.
//   * He never listens to himself: while any sound of his is playing his ear is shut.
// The voice is made in chirpy3d/cuteVoice.js; both are fetched only when he is first talked to.
// ============================================================
import { useSyncExternalStore } from 'react';
import { lineSrc } from './chirpyFeelings.js';

const KEY = 'sora:chirpy-talk'; const QUIET_MS = 40000; const LONGEST = 14;
const read = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
export const canTalk = () => typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && !!(window.AudioContext || window.webkitAudioContext);

// mode: off | asking | ready | hearing | thinking | talking. why: 'stale' (being put right) | 'denied' | 'system' | 'nomic' | 'muted' | 'quiet' when it could not start or stopped by itself.
let state = { on: read(), mode: 'off', why: null, own: false }; // own: one of his own lines, not somebody's words
const subs = new Set(); const set = (p) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
export const talkState = () => state;
export const useTalk = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, talkState, talkState);
/** Called up to 60 times a second while he talks: how open his beak is, 0..1; null when he has finished. */
const mouths = new Set(); export const onMouth = (f) => { mouths.add(f); return () => mouths.delete(f); }; const beak = (v) => mouths.forEach((f) => f(v));

let next = 0; let snd = null; let voice = null; let ear = null; let line = null; let raf = 0; let turn = 0;
const load = () => Promise.all([import('../chirpy3d/sound.js'), import('../chirpy3d/cuteVoice.js')]).then(([s, v]) => { snd = s; voice = v; });
/** Fetch the parts early, so the tap that starts it can also start the sound. */
export const warm = () => (snd ? Promise.resolve() : load().catch(() => {}));

export function setTalk(on) { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private mode */ } set({ on, why: null }); if (!on) hangUp(); }
/**
 * The page may carry an old rule that keeps the microphone shut (2026-12-26: "popup nahi aa raha"): one opened before the rule changed, or
 * the app's saved copy of it. The browser then refuses at once and never asks. Fetch the page afresh, once, and carry on.
 */
const FRESH = 'sora:chirpy-fresh';
const barred = () => { const p = document.permissionsPolicy || document.featurePolicy; try { return p?.allowsFeature ? !p.allowsFeature('microphone') : false; } catch { return false; } };
async function renew() {
  try { if (sessionStorage.getItem(FRESH)) return false; sessionStorage.setItem(FRESH, '1'); } catch { return false; }
  set({ mode: 'off', why: 'stale' }); try { for (const n of await window.caches.keys()) { const c = await window.caches.open(n); for (const r of await c.keys()) if (r.mode === 'navigate' || !/\.[a-z0-9]+$/i.test(new URL(r.url).pathname)) await c.delete(r); } } catch { /* no saved copies */ }
  try { await fetch(window.location.href, { cache: 'reload' }); } catch { /* the reload will say */ } window.location.reload(); return true;
}
/** True once, on the page that renew() brought back: open him again where they were. */
export function renewed() { try { const v = sessionStorage.getItem(FRESH) === '1'; if (v) sessionStorage.setItem(FRESH, '2'); return v; } catch { return false; } }
/** Has the person already said yes to the microphone on this device? */
export async function allowed() { try { return (await navigator.permissions.query({ name: 'microphone' })).state === 'granted'; } catch { return false; } }

export async function listen() {
  if (!state.on || !canTalk() || state.mode !== 'off') return state.mode !== 'off';
  if (barred() && await renew()) return false;
  const me = ++turn; set({ mode: 'asking', why: null }); snd?.wake();
  try {
    await warm(); if (me !== turn) return false;
    if (!snd.wake()) { set({ mode: 'off', why: 'muted' }); return false; }
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch { /* only on iPhone */ }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    if (me !== turn) { stream.getTracks().forEach((t) => t.stop()); return false; }
    const ctx = snd.context(); if (ctx.state === 'suspended') await ctx.resume().catch(() => {}); const src = ctx.createMediaStreamSource(stream); const mute = ctx.createGain(); mute.gain.value = 0; mute.connect(ctx.destination); let node; const heard = hearing(ctx.sampleRate);
    try { await ctx.audioWorklet.addModule('/public/mic/chirpy-ear.js'); node = new window.AudioWorkletNode(ctx, 'chirpy-ear'); node.port.onmessage = (e) => heard(e.data); } catch { node = ctx.createScriptProcessor(1024, 1, 1); node.onaudioprocess = (e) => heard(new Float32Array(e.inputBuffer.getChannelData(0))); }
    if (me !== turn) { stream.getTracks().forEach((t) => t.stop()); return false; }
    src.connect(node); node.connect(mute); stream.getTracks()[0].onended = () => { if (me === turn) hangUp('nomic'); }; ear = { stream, src, node, mute }; set({ mode: 'ready' }); return true;
  } catch (e) { if (me === turn) { turn += 1; set({ mode: 'off', why: e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? (/system/i.test(e?.message || '') ? 'system' : 'denied') : 'nomic' }); watch(); } session('auto'); return false; }
}
/** Refused, and then allowed after all in the browser's own settings: start by himself. */
let watching = false; async function watch() { if (watching) return; try { const p = await navigator.permissions.query({ name: 'microphone' }); watching = true; p.onchange = () => { if (p.state === 'granted' && state.on && state.mode === 'off' && (state.why === 'denied' || state.why === 'system')) listen(); }; } catch { /* not told */ } }
const session = (t) => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch { /* only on iPhone */ } };
export function hangUp(why = null) {
  turn += 1; if (!state.own) { cancelAnimationFrame(raf); const l = line; line = null; l?.stop(); beak(null); }
  if (ear) { ear.stream.getTracks().forEach((t) => { t.onended = null; t.stop(); }); ear.src.disconnect(); ear.node.disconnect(); ear.mute.disconnect(); if (ear.node.port) ear.node.port.onmessage = null; else ear.node.onaudioprocess = null; ear = null; session('auto'); }
  if (state.mode !== 'off' || why) set({ mode: 'off', why });
}
/** He was smacked, or told to do something else: whatever he was hearing or saying is dropped. */
export function interrupt() { next += 1; if (state.own) set({ own: false }); if (line) { const l = line; line = null; l.stop(); cancelAnimationFrame(raf); beak(null); } drop?.(); }

/** Finds where somebody starts and stops talking. Takes 1024 samples at a time; the rest is a rolling half second and one sentence. */
export function ears({ rate, onStart, onDone, onNothing, now = () => performance.now(), shut = () => false }) {
  let floor = 0.004; let loud = 0; let soft = 0; let before = []; let words = null; let deaf = 0; let last = now(); let px = 0; let py = 0; let peak = 0;
  const BIT = 1024 / rate; const reset = () => { words = null; before = []; loud = 0; soft = 0; peak = 0; };
  const take = (x) => {
    if (shut()) { if (words) onNothing?.(); reset(); deaf = now() + 260; last = now(); return; } if (now() < deaf) return;
    let e = 0; const a = Math.exp((-2 * Math.PI * 130) / rate); for (let i = 0; i < x.length; i += 2) { const y = a * (py + x[i] - px); px = x[i]; py = y; e += y * y; } const v = Math.sqrt((e * 2) / x.length); // rumble and hum don't count
    if (!words) {
      floor += (v - floor) * (v < floor ? 0.25 : 0.012); floor = Math.min(0.03, Math.max(0.0008, floor)); before.push(x); if (before.length * BIT > 0.34) before.shift();
      loud = v > Math.max(0.0065, floor * 3) ? loud + 1 : 0; if (loud * BIT >= 0.055) { words = before; before = []; soft = 0; peak = v; onStart?.(); } else if (now() - last > QUIET_MS) { last = now(); onNothing?.(true); } return;
    }
    words.push(x); peak = Math.max(peak * 0.995, v); soft = v < Math.max(0.0045, floor * 1.9, peak * 0.07) ? soft + 1 : 0; const s = words.length * BIT;
    if (soft * BIT > 0.62 || s > LONGEST) { const all = new Float32Array(words.length * 1024); words.forEach((w, i) => all.set(w, i * 1024)); const line_ = Math.max(0.004, floor * 1.7, peak * 0.05); reset(); last = now(); onDone(all, line_); }
  };
  return { take, reset };
}
let drop = null;
function hearing(rate) {
  const e = ears({ rate, shut: () => !!line || state.mode === 'thinking' || snd.sounding(), onStart: () => set({ mode: 'hearing' }), onNothing: (enough) => { if (enough) hangUp('quiet'); else if (state.mode === 'hearing') set({ mode: 'ready' }); }, onDone: (x, floor) => { const cut = voice.trim(x, rate, floor); reply(cut, rate); } });
  drop = () => { e.reset(); if (state.mode !== 'off') set({ mode: 'ready' }); }; return e.take;
}
/** He answers with the same words. Bangs, coughs and hums from the fridge are left alone: there has to be a voice in it. */
function reply(x, rate) {
  if (x.length < rate * 0.12) { set({ mode: 'ready' }); return; } set({ mode: 'thinking' }); const me = turn;
  setTimeout(() => {
    if (me !== turn || state.mode !== 'thinking') return; const { y, mouth, mid } = voice.cute(x, rate); if (!mid) { set({ mode: 'ready' }); return; }
    set({ mode: 'talking' }); if (!utter(y, rate, mouth, () => { if (me === turn) set({ mode: 'ready' }); })) set({ mode: 'ready' });
  }, 30);
}
/** Out of his beak, with the beak moving. */
function utter(y, rate, mouth, done, how) {
  const mine = snd.speak(y, rate, () => { if (line !== mine) return; line = null; cancelAnimationFrame(raf); beak(null); done?.(); }, how); if (!mine) return false; line = mine;
  const move = () => { if (line !== mine) return; const q = mine.now() * 100; beak(q < 0 ? 0 : mouth[Math.min(mouth.length - 1, Math.floor(q))] || 0); raf = requestAnimationFrame(move); }; move(); return true;
}
// ---------- what he says by himself: recorded in the same voice ----------
const told = new Map();
const fetchLine = (id) => { if (!told.has(id)) told.set(id, fetch(lineSrc(id)).then((r) => { if (!r.ok) throw new Error('line'); return r.arrayBuffer(); }).catch((e) => { told.delete(id); throw e; })); return told.get(id); };
/** Have these ready, so he answers back at once. */
export const learn = (ids) => { ids.forEach((id) => fetchLine(id).catch(() => {})); };
/** Say one of his own lines, `after` ms from now. A new one, a smack or a word from someone cuts it short. `done(true)` if he got to the end. */
export async function sayLine(id, { after = 0, done } = {}) {
  const me = ++next; const t0 = performance.now(); interrupt(); next = me;
  try {
    await warm(); if (!snd.wake()) { done?.(false); return; } const raw = await fetchLine(id); const b = await snd.context().decodeAudioData(raw.slice(0)); if (after) await new Promise((ok) => setTimeout(ok, Math.max(0, after - (performance.now() - t0)))); if (me !== next) { done?.(false); return; }
    const x = b.getChannelData(0); const B = Math.round(b.sampleRate / 100); const mouth = new Float32Array(Math.ceil(x.length / B)); let top = 1e-4; for (let q = 0; q < mouth.length; q++) { let e = 0; const end = Math.min(x.length, (q + 1) * B); for (let j = q * B; j < end; j++) e += x[j] * x[j]; mouth[q] = Math.sqrt(e / B); top = Math.max(top, mouth[q]); } let v = 0; for (let q = 0; q < mouth.length; q++) { const m = Math.min(1, Math.max(0, (mouth[q] / top - 0.08) * 1.7)); v += (m - v) * (m > v ? 0.75 : 0.42); mouth[q] = v; }
    drop?.(); set({ own: true }); if (!utter(x, b.sampleRate, mouth, () => { set({ own: false }); done?.(true); }, { plain: true })) { set({ own: false }); done?.(false); }
  } catch { done?.(false); }
}
if (typeof document !== 'undefined') { document.addEventListener('visibilitychange', () => { if (document.hidden && state.mode !== 'off') hangUp(); }); window.addEventListener('pagehide', () => hangUp()); }
