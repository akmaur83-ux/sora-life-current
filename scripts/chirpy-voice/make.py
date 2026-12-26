#!/usr/bin/env python3
"""Chirpy's own spoken lines: a Hindi voice (Kokoro 82M, Apache 2.0) put through the same small throat that repeats
people (src/chirpy3d/cuteVoice.js), so both are one bird.   python3 make.py MODEL_DIR [id ...]   -> public/voice/chirpy/<id>.mp3
MODEL_DIR: github.com/k2-fsa/sherpa-onnx releases, tts-models/kokoro-multi-lang-v1_0.tar.bz2"""
import os, subprocess, sys
import espeakng_loader, numpy as np, onnxruntime
from phonemizer.backend.espeak.wrapper import EspeakWrapper
EspeakWrapper.set_library(espeakng_loader.get_library_path()); EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
from misaki import espeak
from lines import LINES
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'); D = sys.argv[1]; SID = int(os.environ.get('SID', 31)); T = os.environ.get('KEEP', '/tmp/chirpy-voice'); os.makedirs(T, exist_ok=True)
g2p = espeak.EspeakG2P(language='hi'); net = onnxruntime.InferenceSession(f'{D}/model.onnx'); voices = np.fromfile(f'{D}/voices.bin', 'f4').reshape(-1, 510, 1, 256)
ID = {}
for l in open(f'{D}/tokens.txt', encoding='utf8'):
    l = l.rstrip('\n'); c, n = l.rsplit(' ', 1); ID[c if c else ' '] = int(n)
def say_it(text, pace):
    ph = g2p(text); ph = ph if isinstance(ph, str) else ph[0]; miss = [c for c in ph if c not in ID]; ids = [ID[c] for c in ph if c in ID]; print('  ', ph, 'missing', miss)
    return net.run(None, {'tokens': np.array([[0, *ids, 0]], 'int64'), 'style': voices[SID, len(ids)], 'speed': np.array([pace], 'f4')})[0].reshape(-1), 24000
JS = f"import fs from 'fs'; import {{ cute }} from '{R}/src/chirpy3d/cuteVoice.js'; const [i, o, s] = process.argv.slice(1); const b = fs.readFileSync(i); const r = cute(new Float32Array(b.buffer, b.byteOffset, b.length >> 2), 48000, {{ swing: Number(s) }}); console.log(Math.round(r.mid)); fs.writeFileSync(o, Buffer.from(r.y.buffer));"
for id in sys.argv[2:] or LINES:
    text, say, pace, swing = LINES[id]; x, sr = say_it(say, pace); x.astype('f4').tofile(f'{T}/{id}.raw')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', f'{T}/{id}.raw', '-af', 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse', '-ar', '48000', '-f', 'f32le', f'{T}/{id}.f32'], check=True)
    mid = subprocess.run(['node', '--input-type=module', '-e', JS, f'{T}/{id}.f32', f'{T}/{id}.cute', str(swing)], capture_output=True, text=True); assert not mid.returncode, mid.stderr
    f = f'{R}/public/voice/chirpy/{id}.mp3'; subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', '48000', '-ac', '1', '-i', f'{T}/{id}.cute', '-ar', '32000', '-b:a', '64k', f], check=True)
    print(id, 'from', mid.stdout.strip(), 'Hz', round(os.path.getsize(f'{T}/{id}.cute') / 4 / 48000, 2), 's', os.path.getsize(f), text, flush=True)
