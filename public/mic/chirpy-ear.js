// Chirpy's ear (src/lib/chirpyTalk.js): hands the microphone's samples to the page, 1024 at a time. Nothing is stored or sent anywhere.
class ChirpyEar extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(1024); this.n = 0; }
  process(inputs) {
    const c = inputs[0] && inputs[0][0];
    if (c) for (let i = 0; i < c.length; i += 1) { this.b[this.n] = c[i]; this.n += 1; if (this.n === 1024) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(1024); this.n = 0; } }
    return true;
  }
}
registerProcessor('chirpy-ear', ChirpyEar);
