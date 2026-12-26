#!/usr/bin/env python3
"""What the shareable card film needs (src/lib/cardFilm): python3 make_assets.py <tier> [frames glob, for silver/gold]
  public/img/share/card-<tier>.webp   the card without words that need a number beside them, corners cut clean
  video/share/<tier>.h264             the film up to its hero frame, one access unit per frame, no B-frames
  video/share/<tier>.aac              the welcome film's own sound to the end of the shared film, ADTS
"""
import subprocess, sys, os
import cv2, numpy as np
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..')
F = {  # source film, fps, hero second, end second (keep in step with films.js), sound, card picture, corner radius, size
  'silver': dict(film=None, fps=24, hero=172 / 24, end=16.7, sound='member-welcome-silver-sound.mp3', art='lux-silver-xl', ratio=864 / 1411),
  'gold': dict(film=None, fps=24, hero=201 / 24, end=17.9, sound='member-welcome-gold-sound.mp3', art='lux-gold-xl', ratio=874 / 1417),
  'platinum': dict(film='member-welcome-platinum-v2.mp4', fps=24, hero=140 / 24, end=14.8, sound='member-welcome-platinum-v2-sound2.mp3', art='lux-platinum', ratio=None),
  'royal': dict(film='member-welcome-ruby-v4.mp4', crf='28', fps=30, hero=332 / 30, end=21.9, sound='member-welcome-ruby-v5-sound.mp3', art='lux-royal-xl', ratio=None),
}
t = sys.argv[1]; f = F[t]
a = cv2.imread(f'{R}/public/img/3d/{f["art"]}.webp', cv2.IMREAD_UNCHANGED)
if a.shape[2] == 3: a = np.dstack([a, np.full(a.shape[:2], 255, np.uint8)])
W = 1180; H = round(W * (f['ratio'] or a.shape[0] / a.shape[1])); a = cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA)
E = {'silver': (.0225, .046, .9775, .950), 'gold': (.0245, .047, .979, .948), 'platinum': (.0235, .045, .981, .958), 'royal': (.004, .006, .996, .994)}[t]  # the card's own edge inside its picture
if t in ('silver', 'gold'):  # "SORA POINTS" needs a number under it; the shared card has none, so the metal closes over it
    u = W / 800; rgb = a[..., :3].copy()
    def heal(img, x0, y0, x1, y1, dx, dy):  # clone clean metal from (dx, dy) away, matched to its new place
        x0, y0, x1, y1, dx, dy = (round(v * u) for v in (x0, y0, x1, y1, dx, dy)); src = img[y0 + dy:y1 + dy, x0 + dx:x1 + dx].copy()
        return cv2.seamlessClone(src, img, np.full(src.shape[:2], 255, np.uint8), ((x0 + x1) // 2, (y0 + y1) // 2), cv2.NORMAL_CLONE)
    top, low = (244, 284) if t == 'silver' else (246, 288)
    rgb = heal(rgb, 668, top, 757, low, 0, low - top + 1); rgb = heal(rgb, 556, top, 676, low, 76, -46); a[..., :3] = rgb
S = 4; k = np.zeros((H * S // 2, W * S // 2), np.uint8); hh, ww = k.shape; r = int(.040 * ww)  # the corners, cut clean
X0, Y0, X1, Y1 = int(E[0] * ww), int(E[1] * hh), int(E[2] * ww), int(E[3] * hh); cv2.rectangle(k, (X0 + r, Y0), (X1 - r, Y1), 255, -1); cv2.rectangle(k, (X0, Y0 + r), (X1, Y1 - r), 255, -1)
for x in (X0 + r, X1 - r):
    for y in (Y0 + r, Y1 - r): cv2.circle(k, (x, y), r, 255, -1)
a[..., 3] = cv2.resize(k, (W, H), interpolation=cv2.INTER_AREA)
out = f'{R}/public/img/share/card-{t}.webp'; cv2.imwrite(out, a, [cv2.IMWRITE_WEBP_QUALITY, 88])
art_only = len(sys.argv) > 2 and sys.argv[2] == 'art'
if art_only: cv2.imwrite(out, a, [cv2.IMWRITE_WEBP_QUALITY, 88]); sys.exit()
src = ['-i', f'{R}/video/{f["film"]}'] if f['film'] else ['-framerate', str(f['fps']), '-pattern_type', 'glob', '-i', sys.argv[2]] if len(sys.argv) > 2 else None
if src:
    n = round(f['hero'] * f['fps']) + 1
    subprocess.run(['ffmpeg', '-y', '-v', 'error', *src, '-frames:v', str(n), '-an', '-vf', 'scale=720:1280:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-profile:v', 'main', '-level', '3.1', '-preset', 'slow', '-crf', f.get('crf', '22'),
      '-x264-params', 'aud=1:bframes=0:repeat-headers=1:keyint=60:scenecut=0', '-f', 'h264', f'{R}/video/share/{t}.h264'], check=True)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', f'{R}/video/{f["sound"]}', '-af', f'apad,afade=t=out:st={f["end"] - 1.4}:d=1.4', '-t', str(f['end']), '-ac', '2', '-ar', '44100', '-c:a', 'aac', '-b:a', '128k', '-f', 'adts', f'{R}/video/share/{t}.aac'], check=True)
for p in (out, f'{R}/video/share/{t}.h264', f'{R}/video/share/{t}.aac'): print(os.path.basename(p), os.path.getsize(p) if os.path.exists(p) else '-')
