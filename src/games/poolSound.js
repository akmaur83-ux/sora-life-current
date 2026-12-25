import { soundOn } from '../chirpy3d/sound.js';
import { sfx } from './gameSound.js';
// The table's own sounds, made in the browser: balls meeting, the cushion, a ball dropping, the cue. The game's sound switch covers them.
let c = null; let last = 0;
function ctx() { if (!soundOn()) return null; if (!c) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; try { c = new A(); } catch { return null; } } if (c.state === 'suspended') c.resume().catch(() => {}); return c; }
export const wakeTable = () => { ctx(); };
function tap(f, f2, d, v, type = 'sine', late = 0) { const t = c.currentTime + late; const o = c.createOscillator(); const g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.0015); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.02); }
export function tableSound(e) {
  if (!ctx()) return; const now = performance.now(); if (e.k === 'hit') { const v = Math.min(1, e.v / 260); if (v < 0.012 || (now - last < 14 && v < 0.25)) return; last = now; const g = 0.05 + 0.34 * v; tap(2350 + Math.random() * 260, 1500, 0.034, g); tap(4700, 3000, 0.014, g * 0.35, 'triangle'); tap(720, 380, 0.03, g * 0.35); }
  else if (e.k === 'rail') { const v = Math.min(1, e.v / 300); if (v > 0.03) tap(190, 82, 0.1, 0.05 + 0.22 * v); }
  else if (e.k === 'pot') { tap(210, 70, 0.16, 0.3); tap(520, 260, 0.05, 0.14, 'triangle', 0.07); tap(430, 210, 0.05, 0.1, 'triangle', 0.15); }
  else if (e.k === 'cue') { if (e.v > 560) sfx('breakUp'); const v = Math.min(1, e.v / 600); tap(980, 420, 0.045, 0.1 + 0.25 * v, 'triangle'); tap(240, 110, 0.05, 0.08 + 0.12 * v); }
}
