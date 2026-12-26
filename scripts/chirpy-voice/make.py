#!/usr/bin/env python3
"""Chirpy's own spoken lines (lines.py), acted by VoxCPM2 (openbmb, Apache 2.0) as one small child: 'child.wav' beside this file is the voice,
itself designed by the model from words ("a four year old boy, adorable cute little voice"), nobody's real voice. No pitch is moved afterwards:
that is what made the first set sound false (owner, 2026-12-26: "awaz real kro").
  pip install voxcpm faster-whisper;  python3 make.py say MODEL_DIR OUT [id ...]    about a minute a line on a small computer; 6 GB of memory
  python3 make.py check OUT WHISPER_DIR        what a Hindi listener (Whisper) hears in each, and its pitch
  python3 make.py pack OUT                     -> public/voice/chirpy/<id>.mp3, trimmed and all as loud as each other
"""
import os, re, subprocess, sys
from lines import LINES
HERE = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(HERE, '../..'); do, *rest = sys.argv[1:]

def say(model, out, *ids):
    import soundfile as sf, torch
    from voxcpm import VoxCPM
    os.makedirs(out, exist_ok=True); m = VoxCPM.from_pretrained(model, load_denoiser=False, optimize=False)
    for k in ids or LINES:
        _, text, mood = LINES[k]; torch.manual_seed(int(os.environ.get('SEED', 11)))
        w = m.generate(text=f'({mood}){text}', reference_wav_path=f'{HERE}/child.wav', cfg_value=2.0, inference_timesteps=10, max_len=60); sf.write(f'{out}/{k}.wav', w, m.tts_model.sample_rate); print(k, round(len(w) / m.tts_model.sample_rate, 2), 's', flush=True)

def check(out, whisper):
    import difflib, librosa, numpy as np, parselmouth, soundfile as sf
    from faster_whisper import WhisperModel
    w = WhisperModel(whisper, compute_type='int8', cpu_threads=2); bare = lambda t: re.sub(r'[^\u0900-\u097f]', '', t).replace('\u093c', '').replace('ँ', 'ं')
    for k in LINES:
        f = f'{out}/{k}.wav'
        if not os.path.exists(f): continue
        x, sr = sf.read(f); s = parselmouth.Sound(x.astype(float), sr); p = s.to_pitch_ac(0.01, 120, pitch_ceiling=900).selected_array['frequency']; v = p[p > 0]
        seg, _ = w.transcribe(librosa.resample(x.astype('f4'), orig_sr=sr, target_sr=16000), language='hi', beam_size=3); t = ' '.join(a.text for a in seg)
        print(k, round(difflib.SequenceMatcher(None, bare(LINES[k][1]), bare(t)).ratio(), 2), round(len(x) / sr, 2), 's', np.percentile(v, [5, 50, 95]).round(), t, '   <=', LINES[k][1], flush=True)

def pack(out):
    os.makedirs(f'{R}/public/voice/chirpy', exist_ok=True); cut = 'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.03'
    for k in LINES:
        f = f'{R}/public/voice/chirpy/{k}.mp3'; subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', f'{out}/{k}.wav', '-af', f'{cut},areverse,{cut.replace("0.03", "0.12")},areverse,highpass=f=90,loudnorm=I=-16:TP=-1.5:LRA=11', '-ac', '1', '-ar', '44100', '-b:a', '80k', f], check=True)
    keep = {f'{k}.mp3' for k in LINES}
    for f in os.listdir(f'{R}/public/voice/chirpy'):
        if f not in keep: os.remove(f'{R}/public/voice/chirpy/{f}')
    print(len(keep), 'lines,', sum(os.path.getsize(f'{R}/public/voice/chirpy/{f}') for f in keep) >> 10, 'KB')
{'say': say, 'check': check, 'pack': pack}[do](*rest)
