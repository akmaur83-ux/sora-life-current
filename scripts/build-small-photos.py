#!/usr/bin/env python3
"""Small copies of the photos whose servers can't resize them (owner, 2026-12-24: a lighter homepage, the same look).

  python3 scripts/build-small-photos.py <file of photo addresses, one per line or separated by spaces>

Writes img/s/<key>-240.webp and -560.webp and lists the keys in src/data/smallPhotos.js. Originals are never changed; copies
already made are skipped. A photo that can't be read, or is already about as light as its copy, is left out and shown as it is.
"""
import io, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageOps

OUT = 'img/s'
def key(src):  # the same rule as photoKey() in src/lib/photoSize.js
    s = src.replace('https://www.soralifestyle.in/', '/', 1).split('?')[0]; h = 0x811c9dc5
    for ch in s: h = ((h ^ ord(ch)) * 0x01000193) & 0xffffffff
    d = '0123456789abcdefghijklmnopqrstuvwxyz'; o = ''
    while h: h, r = divmod(h, 36); o = d[r] + o
    return o.rjust(7, '0')
def read(src):
    p = src.replace('https://www.soralifestyle.in/', '/', 1)
    if p.startswith('/'): return open(p[1:].split('?')[0], 'rb').read()
    return urllib.request.urlopen(urllib.request.Request(src, headers={'User-Agent': 'Mozilla/5.0'}), timeout=40).read()
def one(src):
    k = key(src)
    if os.path.exists(f'{OUT}/{k}-560.webp'): return k, 0, 0
    try:
        raw = read(src); im = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))); im = im.convert('RGBA' if 'A' in im.getbands() or 'transparency' in im.info else 'RGB'); made = {}
        for w, q in ((560, 85), (240, 86)):
            n = min(w, im.width); b = io.BytesIO(); im.resize((n, round(im.height * n / im.width)), Image.LANCZOS).save(b, 'WEBP', quality=q, method=6); made[w] = b.getvalue()
        if len(made[560]) > len(raw) * 0.85 and len(raw) < 40000: return None, 0, 0
        if len(made[560]) > len(raw): made[560] = raw if raw[8:12] == b'WEBP' else made[560]
        for w, b in made.items(): open(f'{OUT}/{k}-{w}.webp', 'wb').write(b)
        return k, len(raw), len(made[560])
    except Exception as e: print('left out:', src[-80:], str(e)[:80]); return None, 0, 0
def main(path):
    os.makedirs(OUT, exist_ok=True); L = sorted(set(open(path).read().split())); keys = {key(s) for s in L}; assert len(keys) == len({s.replace('https://www.soralifestyle.in/', '/', 1).split('?')[0] for s in L}), 'two photos share a key'
    with ThreadPoolExecutor(8) as t: R = list(t.map(one, L))
    done = sorted({f.split('-')[0] for f in os.listdir(OUT)}); rows = [' '.join(done[i:i + 14]) for i in range(0, len(done), 14)]
    open('src/data/smallPhotos.js', 'w').write("// Photos with small copies in /img/s/ (see src/lib/photoSize.js). Written by scripts/build-small-photos.py; do not edit.\nexport const SMALL_PHOTO_KEYS = new Set((\n" + " ' +\n".join("  '" + r for r in rows) + "'\n).split(' '));\n")
    print(len(L), 'photos,', len(done), 'with copies;', sum(r[1] for r in R) // 1024, 'KB of originals became', sum(r[2] for r in R) // 1024, 'KB at 560')
if __name__ == '__main__': main(sys.argv[1])
