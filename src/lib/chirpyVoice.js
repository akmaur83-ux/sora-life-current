// ============================================================
// Talking Chirpy (owner, 2026-12-26: "Chirpy ko Talking Tom jaisa bana sakte hain? Vo bhi bole jo hum bole").
// He listens through the microphone, hears on his own when someone starts and stops speaking, and says it back
// faster and higher, in a little bird voice. Any language works, because only the sound is played back: nothing is
// understood, translated, kept or sent anywhere. The recording lives in this phone's memory for the few seconds it
// takes to say it back, and is dropped straight after. Nothing here talks to a server.
//
// Browsers only let sound out after a touch on the page. Opened without one, the AudioContext waits (suspended) and
// the page wakes it on the first touch. The microphone is asked for once; if it is refused, open() says so and nothing
// else happens.
// ============================================================
const RATE = 1.62; // faster and higher together, like a cartoon bird; 1.5 to 1.7 still sounds like the same person
const CHUNK = 2048;
const MAX_SECS = 8; // longer than this and he starts talking anyway
const QUIET_END = 0.75; // seconds of quiet that mean someone has finished
const PRE_ROLL = 0.35; // keep the start of the first word

export const voiceSupported = () => typeof window !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && Boolean(window.AudioContext || window.webkitAudioContext);

/** Best called straight from a tap, before anything is awaited, so iPhone lets the sound out at once. */
export function makeContext() {
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
  let c = null; try { c = new A({ latencyHint: 'interactive' }); } catch { try { c = new A(); } catch { return null; } }
  c.resume?.().catch(() => {});
  // A silent blip inside the tap wakes the speaker on older iPhones.
  try { const b = c.createBuffer(1, 1, c.sampleRate); const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); } catch { /* fine */ }
  return c;
}

const rms = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length); };

export class Parrot {
  /**
   * @param {AudioContext} ctx made in the tap
   * @param {{ onState?: (s: 'listening'|'hearing'|'speaking'|'stopped') => void, onHeard?: () => void }} cb
   */
  constructor(ctx, { onState, onHeard } = {}) {
    this.ctx = ctx; this.cb = { onState, onHeard }; this.state = 'stopped'; this.inLevel = 0; this.floor = 0.004; this.hushTill = 0; this.lastVoice = 0;
    this.secs = CHUNK / ctx.sampleRate; this.pre = []; this.rec = []; this.loud = 0; this.voiced = 0; this.silent = 0; this.out = null; this.wave = null;
  }

  /** Ask for the microphone. Resolves to 'ok', 'denied', 'nomic', 'busy', 'insecure' or 'error'. */
  async open() {
    if (!window.isSecureContext) return 'insecure';
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    } catch (e) {
      const n = e?.name || '';
      if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') return 'denied';
      if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError') return 'nomic';
      if (n === 'NotReadableError' || n === 'TrackStartError' || n === 'AbortError') return 'busy';
      return 'error';
    }
    if (this.state === 'closed') { this.#release(); return 'error'; }
    const c = this.ctx; c.resume?.().catch(() => {}); // without a tap yet this waits; the page wakes it on the first touch
    this.src = c.createMediaStreamSource(this.stream);
    this.proc = c.createScriptProcessor(CHUNK, 1, 1); // works the same on Chrome, Safari and Firefox, and needs no extra file
    this.mute = c.createGain(); this.mute.gain.value = 0; this.src.connect(this.proc); this.proc.connect(this.mute); this.mute.connect(c.destination);
    this.proc.onaudioprocess = (e) => this.#hear(e.inputBuffer.getChannelData(0));
    this.lastVoice = performance.now(); this.#set('listening');
    return 'ok';
  }

  /** Ignore the microphone for a moment (he is making a sound of his own). */
  hush(ms = 1200) { this.hushTill = Math.max(this.hushTill, performance.now() + ms); }

  /** How loud his voice is right now, 0 to 1, for his beak. */
  outLevel() {
    if (this.state !== 'speaking' || !this.out) return 0;
    const a = this.wave ||= new Float32Array(this.out.fftSize); this.out.getFloatTimeDomainData(a); return Math.min(1, rms(a) * 5.5);
  }

  /** Seconds since anyone last said anything. */
  quietFor() { return (performance.now() - this.lastVoice) / 1000; }

  #set(s) { if (this.state === s) return; this.state = s; this.cb.onState?.(s); }

  #hear(ch) {
    const st = this.state; if (st !== 'listening' && st !== 'hearing') { this.inLevel = 0; return; }
    const level = rms(ch); this.inLevel = Math.min(1, level * 9);
    const thr = Math.min(0.15, Math.max(0.012, this.floor * 3.2));
    if (st === 'listening') {
      if (performance.now() < this.hushTill) { this.loud = 0; this.pre = []; return; }
      this.pre.push(new Float32Array(ch)); if (this.pre.length > Math.ceil(PRE_ROLL / this.secs)) this.pre.shift();
      if (level > thr) this.loud += 1; else { this.loud = 0; this.floor += (level - this.floor) * (level < this.floor ? 0.2 : 0.015); }
      if (this.loud >= 2) { this.rec = this.pre; this.pre = []; this.voiced = this.loud; this.silent = 0; this.lastVoice = performance.now(); this.#set('hearing'); this.cb.onHeard?.(); }
      return;
    }
    this.rec.push(new Float32Array(ch));
    if (level > thr * 0.55) { this.silent = 0; this.voiced += 1; this.lastVoice = performance.now(); } else this.silent += 1;
    if (this.silent * this.secs >= QUIET_END || this.rec.length * this.secs >= MAX_SECS) this.#sayBack();
  }

  #sayBack() {
    const parts = this.rec; this.rec = [];
    if (this.voiced * this.secs < 0.25) { this.loud = 0; this.#set('listening'); return; } // a cough or a door, not words
    const keep = Math.max(1, parts.length - Math.max(0, this.silent - Math.ceil(0.15 / this.secs))); // drop most of the quiet at the end
    const n = keep * CHUNK; const c = this.ctx; const buf = c.createBuffer(1, n, c.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < keep; i++) d.set(parts[i], i * CHUNK);
    let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
    const fi = Math.min(n, Math.round(c.sampleRate * 0.01)); const fo = Math.min(n, Math.round(c.sampleRate * 0.04)); for (let i = 0; i < fi; i++) d[i] *= i / fi; for (let i = 0; i < fo; i++) d[n - 1 - i] *= i / fo;
    this.#play(buf, Math.min(5, 0.9 / Math.max(peak, 0.02)));
  }

  #play(buf, boost) {
    const c = this.ctx; this.#set('speaking'); this.stream?.getAudioTracks().forEach((t) => { t.enabled = false; }); // he doesn't hear himself
    const s = c.createBufferSource(); s.buffer = buf; s.playbackRate.value = RATE;
    // a tiny warble makes it a bird and not a sped-up tape
    const lfo = c.createOscillator(); lfo.frequency.value = 7.5; const lg = c.createGain(); lg.gain.value = 0.028; lfo.connect(lg); lg.connect(s.playbackRate);
    const low = c.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 170; // rumble sounds ugly sped up
    const shine = c.createBiquadFilter(); shine.type = 'highshelf'; shine.frequency.value = 2600; shine.gain.value = 3;
    const g = c.createGain(); g.gain.value = boost; const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4;
    const out = c.createAnalyser(); out.fftSize = 512; this.out = out;
    s.connect(low); low.connect(shine); shine.connect(g); g.connect(comp); comp.connect(out); out.connect(c.destination);
    this.playing = { s, lfo };
    s.onended = () => {
      try { lfo.stop(); } catch { /* fine */ } [s, lfo, lg, low, shine, g, comp, out].forEach((x) => x.disconnect());
      this.playing = null; this.out = null; if (this.state !== 'speaking') return;
      this.stream?.getAudioTracks().forEach((t) => { t.enabled = true; });
      this.hush(350); this.loud = 0; this.pre = []; this.lastVoice = performance.now(); this.#set('listening');
    };
    lfo.start(); s.start();
  }

  #release() { this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; }

  /** Stop listening, let go of the microphone, and forget everything heard. */
  close() {
    this.state = 'closed';
    if (this.playing) { try { this.playing.s.onended = null; this.playing.s.stop(); this.playing.lfo.stop(); } catch { /* fine */ } this.playing = null; }
    if (this.proc) this.proc.onaudioprocess = null;
    [this.src, this.proc, this.mute].forEach((x) => { try { x?.disconnect(); } catch { /* fine */ } });
    this.#release(); this.rec = []; this.pre = []; this.out = null;
    this.ctx.close?.().catch(() => {}); this.cb.onState?.('stopped');
  }
}
