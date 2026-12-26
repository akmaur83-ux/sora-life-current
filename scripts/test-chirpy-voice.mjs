// Talking Chirpy (2026-12-26): his ears and copycat voice, driven by a fake audio graph so it runs without a browser.
// Run: node scripts/test-chirpy-voice.mjs
// Fake audio graph: enough to drive Parrot's ears and voice without a browser.
const node = () => ({ connect() {}, disconnect() {}, gain: { value: 1 }, frequency: { value: 0 }, Q: { value: 0 }, threshold: { value: 0 }, ratio: { value: 0 }, type: '' });
let played = null;
class Ctx {
  constructor() { this.sampleRate = 48000; this.state = 'running'; this.destination = node(); }
  resume() { return Promise.resolve(); } close() { this.state = 'closed'; return Promise.resolve(); }
  createGain() { return node(); } createBiquadFilter() { return node(); } createDynamicsCompressor() { return node(); }
  createOscillator() { return { ...node(), start() {}, stop() {} }; }
  createAnalyser() { return { ...node(), fftSize: 512, getFloatTimeDomainData(a) { a.fill(0.1); } }; }
  createMediaStreamSource() { return node(); }
  createScriptProcessor() { const p = node(); this.proc = p; return p; }
  createBuffer(ch, n, sr) { const d = new Float32Array(n); return { length: n, duration: n / sr, getChannelData: () => d }; }
  createBufferSource() { const s = { ...node(), playbackRate: { value: 1 }, buffer: null, start() { played = s; }, stop() {} }; return s; }
}
const tracks = [{ enabled: true, stop() { this.stopped = true; } }];
globalThis.window = { isSecureContext: true, AudioContext: Ctx };
Object.defineProperty(globalThis, "navigator", { configurable: true, value: { mediaDevices: { getUserMedia: async () => ({ getAudioTracks: () => tracks, getTracks: () => tracks }) } } });
let now = 0; Object.defineProperty(globalThis, "performance", { configurable: true, value: { now: () => now } });
const { Parrot } = await import(new URL("../src/lib/chirpyVoice.js", import.meta.url));
const ctx = new Ctx(); const states = []; const p = new Parrot(ctx, { onState: (s) => states.push(s) });
const ok = await p.open(); if (ok !== 'ok') throw new Error('open ' + ok);
const CH = 2048; const dt = (CH / 48000) * 1000;
const feed = (secs, amp) => { const n = Math.round(secs * 48000 / CH); for (let i = 0; i < n; i++) { const c = new Float32Array(CH); for (let j = 0; j < CH; j++) c[j] = amp * Math.sin((i * CH + j) * 0.06) + (Math.random() - 0.5) * 0.004; now += dt; ctx.proc.onaudioprocess({ inputBuffer: { getChannelData: () => c } }); } };
const check = (c, m) => { if (!c) { console.error('FAIL', m, states); process.exit(1); } console.log('ok -', m); };
feed(1, 0); check(p.state === 'listening', 'stays listening in quiet');
feed(0.1, 0.3); feed(1, 0); check(p.state === 'listening' && !played, 'a short click is ignored');
feed(1.2, 0.25); check(p.state === 'hearing', 'hears speech');
feed(1, 0); check(p.state === 'speaking' && played, 'says it back after a pause');
check(Math.abs(played.playbackRate.value - 1.5) < 0.01, 'plays higher');
const secs = played.buffer.duration / played.playbackRate.value; check(secs > 1.3 && secs < 1.9, `same speed as spoken, drops most of the quiet (${secs.toFixed(2)} s heard)`);
check(tracks[0].enabled === false, 'does not hear himself while talking');
check(p.outLevel() > 0, 'beak level while talking');
feed(1.5, 0.3); check(p.state === 'speaking', 'ignores the mic while talking');
played.onended(); check(p.state === 'listening' && tracks[0].enabled, 'listens again after talking');
feed(0.2, 0.3); check(p.state === 'listening', 'brief hush right after talking');
feed(0.6, 0); feed(9, 0.25); check(p.state === 'speaking', 'long speech is cut at 8 seconds');
check(played.buffer.duration / played.playbackRate.value <= 8.5, 'at most 8 s kept');
played.onended(); p.hush(1000); feed(0.5, 0.3); check(p.state === 'listening', 'hush keeps him from copying his own sounds');
{ const { stretch } = await import(new URL('../src/lib/chirpyVoice.js', import.meta.url)); const x = new Float32Array(48000).map((_, i) => Math.sin(i * 2 * Math.PI * 200 / 48000)); const y = stretch(x, 1.5, 48000); check(Math.abs(y.length / x.length - 1.5) < 0.05, 'stretch makes it 1.5x longer'); let z = 0; for (let i = 4800; i < 4800 + 24000; i++) if (y[i - 1] < 0 && y[i] >= 0) z += 1; check(Math.abs(z / 0.5 - 200) < 6, `stretch keeps the pitch (${z * 2} Hz)`); }
p.close(); check(tracks[0].stopped && ctx.state === 'closed', 'stop lets go of the microphone');
