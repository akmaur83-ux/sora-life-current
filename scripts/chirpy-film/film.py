#!/usr/bin/env python3
"""Films of the 3D Chirpy for the corner of every page (src/lib/chirpyFilm.js): one tall WebP of frames each, 320 px, drawn by the site's own rig.
  npx esbuild scripts/chirpy-film/stage.js --bundle --format=iife --outfile=/tmp/chirpy-stage.js   (then python3 server.py)
  python3 scripts/chirpy-film/film.py [look ...]      'chirpy' is him undressed; no names: everybody
talk: frame i is his beak i/11 open, so the page can follow a voice. listen: a loop. ouch: once. sad: a loop.
"""
import base64, io, os, re, sys
from playwright.sync_api import sync_playwright
from PIL import Image
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'); PX = 320; SS = 2
LOOKS = ['chirpy'] + re.findall(r"'(\w+)'", re.search(r"LOOKS = \[(.*?)\]", open(f'{R}/src/lib/chirpyNest.js').read()).group(1))
CAM = dict(fov=24, y=0.40, ty=-0.15, z=8.95, shells=20)
JOB = """([kind, i, n, secs]) => { fresh(); const TAU = Math.PI * 2; m.still = false; m.film = () => {};
  if (kind === 'talk') { const l = i / (n - 1); m.film = (p) => { p.headR += -3 + 6 * l; p.headY += 4 - 8 * l; }; m.t = 3; m.say(l); run(1.4, () => { m.t = 3; }); }
  if (kind === 'listen') { const u = i / n * TAU; m.film = (p) => { p.headR += 3 * Math.sin(u); p.squash += 0.012 * Math.sin(u); p.wR += 6 * Math.sin(u * 2); p.tailY += 8 * Math.sin(u); p.eyeY += 0.05 * Math.sin(u); if (i === n - 4) p.lidU += 1; if (i === n - 5 || i === n - 3) p.lidU += 0.55; }; m.t = 0; m.listen(true); run(1.6, () => { m.t = 0; }); }
  if (kind === 'sad') { const u = i / n; const sob = (a) => Math.max(0, Math.sin((u - a) / 0.16 * Math.PI)) * (u > a && u < a + 0.16 ? 1 : 0); const q = sob(0.08) + 0.7 * sob(0.30); m.film = (p) => { p.jaw += 12 * q; p.squash += 0.05 * q; p.headP -= 7 * q; p.wR += 9 * q; p.wL += 9 * q; p.headR += 4 * Math.sin(u * TAU); p.lidU += u > 0.72 && u < 0.86 ? 0.75 : 0.12; p.tear += 0.3; p.flush += 0.35; }; m.sad(1); m.b.coat.uTrail.value = 0.8; run(2.5); }
  if (kind === 'ouch') { run(0.6); m.hit(1); run(0.02 + secs * i / (n - 1)); } }"""
def match(g, look):
    """The camera that shows him in this outfit as big, and standing where, his older films do."""
    a = Image.open(f'{R}/public/img/mascot/film/{look}-happy.webp').convert('RGBA'); s = a.width; r = a.crop((0, 0, s, s)).resize((PX, PX)).split()[3].point(lambda v: 255 * (v > 128)).getbbox(); cam = dict(CAM)
    for _ in range(4):
        g.evaluate('(c) => { aim(c); fresh(); m.film = () => {}; run(1); }', cam); m = Image.open(io.BytesIO(base64.b64decode(g.evaluate('() => window.shot()').split(',')[1]))).convert('RGBA').resize((PX, PX)).split()[3].point(lambda v: 255 * (v > 128)).getbbox()
        k = (r[3] - r[1]) / (m[3] - m[1]); unit = 2 * cam['z'] / k * 0.21256 / PX; foot = cam['ty'] + (PX / 2 - m[3]) * 2 * cam['z'] * 0.21256 / PX; cam['z'] /= k; cam['ty'] = foot - (PX / 2 - r[3]) * unit; cam['y'] = cam['ty'] + 0.55 * cam['z'] / CAM['z']
    print(look, 'camera', {q: round(v, 2) for q, v in cam.items()}, r, m, flush=True); return cam
KINDS = {'sad': (22, 2.4), 'talk': (12, 1), 'listen': (20, 1.6), 'ouch': (22, 1.3)}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); g = b.new_page(); g.set_default_timeout(600000); g.on('pageerror', lambda e: print('ERR', e))
    g.route('**/stage.html', lambda r: r.fulfill(content_type='text/html', body='<body></body>')); g.goto('http://localhost:4173/stage.html'); g.add_script_tag(path='/tmp/chirpy-stage.js'); g.evaluate('([a, c]) => window.init(a, c)', [PX * SS, CAM])
    for look in sys.argv[1:] or LOOKS:
        g.evaluate('(l) => window.wear(l)', None if look == 'chirpy' else look); g.evaluate('(c) => { aim(c); }', match(g, look))
        for kind, (n, secs) in KINDS.items():
            o = Image.new('RGBA', (PX, PX * n))
            for i in range(n):
                g.evaluate(JOB, [kind, i, n, secs]); f = Image.open(io.BytesIO(base64.b64decode(g.evaluate('() => window.shot()').split(',')[1]))).convert('RGBA'); a = f.convert('RGBa').resize((PX, PX), Image.LANCZOS).convert('RGBA'); o.paste(a, (0, PX * i))
            f = f'{R}/public/img/mascot/film/{look}-{kind}.webp'; o.save(f, quality=82, method=5); print(os.path.basename(f), os.path.getsize(f), flush=True)
    b.close()
