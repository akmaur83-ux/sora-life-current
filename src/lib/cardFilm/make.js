// ============================================================
// Films the shared card film on the member's own phone and hands back an .mp4 (H.264 + AAC, what WhatsApp and Instagram take), so
// their name never leaves their device to make it. The rendered part arrives as raw H.264 (one access unit per frame), is decoded,
// drawn over and encoded again with everything after it; the sound is ready-made AAC and is only copied in. A phone that can't
// encode H.264 gets the last shot as a picture instead. Loaded only when somebody asks for the film.
// ============================================================
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { CARD_FILMS, cardFilmFiles } from './films.js';
import { setScene, FONTS, W, H } from './draw.js';

const { VideoEncoder, VideoDecoder, VideoFrame, EncodedVideoChunk } = globalThis; // WebCodecs, where the browser has them
const stop = () => Object.assign(new Error('stopped'), { name: 'AbortError' });
const picture = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('picture')); i.src = src; });
const bytes = async (src, signal) => { const r = await fetch(src, { signal }); if (!r.ok) throw new Error(`file ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
const breathe = () => new Promise((ok) => setTimeout(ok, 0));

/** Raw H.264 cut into frames at each access unit delimiter (NAL type 9). */
export function splitFrames(b) {
  const cuts = []; for (let i = 0; i + 4 < b.length; i++) if (b[i] === 0 && b[i + 1] === 0 && b[i + 2] === 0 && b[i + 3] === 1 && (b[i + 4] & 31) === 9) cuts.push(i);
  return cuts.map((at, k) => { const data = b.subarray(at, cuts[k + 1] ?? b.length); let key = false; for (let i = 0; i + 3 < Math.min(data.length, 4000); i++) if (data[i] === 0 && data[i + 1] === 0 && data[i + 2] === 1 && (data[i + 3] & 31) === 5) { key = true; break; } return { data, key }; });
}
/** ADTS AAC cut into packets, with what a player has to know about them. */
export function splitAac(b) {
  const out = []; let i = 0; let head = null;
  while (i + 7 <= b.length && b[i] === 0xff && (b[i + 1] & 0xf6) === 0xf0) {
    const size = ((b[i + 3] & 3) << 11) | (b[i + 4] << 3) | (b[i + 5] >> 5); const skip = b[i + 1] & 1 ? 7 : 9; if (size <= skip) break;
    if (!head) { const type = (b[i + 2] >> 6) + 1; const rate = (b[i + 2] >> 2) & 15; const ch = ((b[i + 2] & 1) << 2) | (b[i + 3] >> 6); head = { rate: [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050][rate], ch, config: new Uint8Array([(type << 3) | (rate >> 1), ((rate & 1) << 7) | (ch << 3)]) }; }
    out.push(b.subarray(i + skip, i + size)); i += size;
  }
  return { packets: out, head };
}
async function encoderFor(fps) {
  if (!VideoEncoder || !VideoDecoder || !VideoFrame || !EncodedVideoChunk) return null;
  for (const codec of ['avc1.64001F', 'avc1.4D001F', 'avc1.42E01F', 'avc1.640028', 'avc1.42E028']) {
    const c = { codec, width: W, height: H, bitrate: 4200000, framerate: fps, avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(c)).supported && (await VideoDecoder.isConfigSupported({ codec: 'avc1.4D001F' })).supported) return c; } catch { /* next */ }
  }
  return null;
}
const still = (canvas) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('picture'))), 'image/jpeg', 0.92));

/** @returns {Promise<{file: File, kind: 'video'|'image'}>} `canvas` shows the film as it is made; `onProgress` 0..1. */
export async function makeCardFilm({ tier, tierName, name, seats, link, canvas, onProgress, signal }) {
  const f = CARD_FILMS[tier]; if (!f) throw new Error('tier'); const files = cardFilmFiles(tier);
  canvas.width = W; canvas.height = H; const g = canvas.getContext('2d');
  await Promise.race([Promise.all(FONTS.map((x) => document.fonts?.load?.(x, name || 'A').catch(() => {}))), new Promise((ok) => setTimeout(ok, 4000))]);
  const [art, plate, config] = await Promise.all([picture(files.art), picture(f.plate), encoderFor(f.fps)]); if (signal?.aborted) throw stop();
  const draw = setScene({ film: f, tierName, name, seats, link, art, plate }); const base = `sora-${tierName.toLowerCase()}-card`;
  const asPicture = async () => { draw(g, f.end - 0.4, null); return { file: new File([await still(canvas)], `${base}.jpg`, { type: 'image/jpeg' }), kind: 'image' }; };
  if (!config) return asPicture();

  const [raw, sound] = await Promise.all([bytes(files.film, signal), bytes(files.sound, signal).catch(() => null)]);
  const aac = sound ? splitAac(sound) : { packets: [], head: null }; const shots = splitFrames(raw); const total = Math.round(f.end * f.fps); const filmed = Math.min(shots.length, Math.round(f.hero * f.fps));
  const muxer = new Muxer({ target: new ArrayBufferTarget(), fastStart: 'in-memory', video: { codec: 'avc', width: W, height: H, frameRate: f.fps }, ...(aac.head ? { audio: { codec: 'aac', numberOfChannels: aac.head.ch, sampleRate: aac.head.rate } } : {}) });
  let broke = null; const ready = []; const tick = 1e6 / f.fps;
  const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { broke = e; } }); const dec = new VideoDecoder({ output: (fr) => ready.push(fr), error: (e) => { broke = e; } });
  const until = async (ok) => { const t0 = performance.now(); while (!ok()) { if (broke) throw broke; if (signal?.aborted) throw stop(); if (performance.now() - t0 > 15000) throw new Error('stuck'); await breathe(); } };
  try {
    enc.configure(config); dec.configure({ codec: 'avc1.4D001F', codedWidth: W, codedHeight: H });
    let fed = 0; let shown = performance.now();
    for (let n = 0; n < total; n++) {
      let frame = null;
      if (n < filmed) {
        while (fed < shots.length && fed < n + 8) { const s = shots[fed]; dec.decode(new EncodedVideoChunk({ type: s.key ? 'key' : 'delta', timestamp: Math.round(fed * tick), data: s.data })); fed += 1; if (fed === shots.length) dec.flush().catch(() => {}); }
        await until(() => ready.length > 0); frame = ready.shift();
      } else if (ready.length) while (ready.length) ready.shift().close();
      draw(g, n / f.fps, frame); frame?.close();
      const vf = new VideoFrame(canvas, { timestamp: Math.round(n * tick), duration: Math.round(tick) }); enc.encode(vf, { keyFrame: n % (f.fps * 2) === 0 }); vf.close();
      await until(() => enc.encodeQueueSize < 4);
      if (performance.now() - shown > 40) { onProgress?.(n / total); await new Promise((ok) => { requestAnimationFrame(ok); setTimeout(ok, 60); }); shown = performance.now(); } // let the screen show it
    }
    await enc.flush(); if (broke) throw broke;
    if (aac.head) { const us = 1024e6 / aac.head.rate; const last = f.end * 1e6; aac.packets.forEach((p, i) => { if (i * us < last) muxer.addAudioChunkRaw(p, 'key', Math.round(i * us), Math.round(us), i ? undefined : { decoderConfig: { codec: 'mp4a.40.2', numberOfChannels: aac.head.ch, sampleRate: aac.head.rate, description: aac.head.config } }); }); }
    muxer.finalize(); onProgress?.(1);
    return { file: new File([muxer.target.buffer], `${base}.mp4`, { type: 'video/mp4' }), kind: 'video' };
  } catch (e) {
    if (e?.name === 'AbortError' || signal?.aborted) throw stop();
    return asPicture(); // a phone whose encoder gives up still has something to send
  } finally { ready.forEach((x) => x.close()); for (const c of [enc, dec]) { try { if (c.state !== 'closed') c.close(); } catch { /* closed */ } } }
}
