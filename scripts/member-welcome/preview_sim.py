"""Preview of the whole Platinum welcome film as one video, built from the same files and the same timings as the
site (MemberWelcomeFilm.jsx + member-welcome.css): the rendered film to the hero frame, then the member's card in 3D.
It is a reconstruction for review, not a screen recording. Usage: python3 sim.py OUT.mp4"""
import math, sys, subprocess, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops, ImageEnhance
OUT = sys.argv[1]
B = '/home/user/box'
FPS = 24; W, H = 720, 1280; PX = 720 / 390  # one CSS px on a 390px-wide phone
HERO_T = 140 / 24
NAME, SERIAL, SEATS, POINTS, VALID, FIRST = 'Aanya Sharma', 7, 50, 4000, '03/27', 'Aanya'
seq = sorted(os.listdir(f'{B}/seq2'))
plate = Image.open(f'{B}/shots/plate.png').convert('RGB')
art = Image.open(f'{B}/lux-platinum.png').convert('RGBA'); AW, AH = art.size
CORM = '/home/user/fonts/CormorantGaramond[wght].ttf'
def corm(px, wght=500, italic=False):
    f = ImageFont.truetype(CORM, int(px));
    try: f.set_variation_by_axes([wght])
    except Exception: pass
    return f
def inter(px, bold=True): return ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-SemiBold.otf' if bold else '/usr/share/fonts/opentype/inter/Inter-Regular.otf', int(px))

def bez(x1, y1, x2, y2):
    def f(t):
        lo, hi = 0.0, 1.0
        for _ in range(40):
            m = (lo + hi) / 2; bx = 3 * x1 * m * (1 - m) ** 2 + 3 * x2 * m * m * (1 - m) + m ** 3
            if bx < t: lo = m
            else: hi = m
        m = (lo + hi) / 2; return 3 * y1 * m * (1 - m) ** 2 + 3 * y2 * m * m * (1 - m) + m ** 3
    return f
EASE = bez(.25, .1, .25, 1); LIN = lambda t: t; EIO = bez(.42, 0, .58, 1)
def anim(keys, p):
    """keys: [(offset, values tuple, easing-to-next)] ; 'step' easing holds."""
    if p <= keys[0][0]: return keys[0][1]
    for (o0, v0, e), (o1, v1, _) in zip(keys, keys[1:]):
        if o0 <= p <= o1:
            if e == 'step': return v0 if p < o1 else v1
            k = e((p - o0) / (o1 - o0)) if o1 > o0 else 1
            return tuple(a + (b - a) * k for a, b in zip(v0, v1))
    return keys[-1][1]
def clamp(x, a=0., b=1.): return max(a, min(b, x))
def prog(h, start, dur): return clamp((h - start) / dur)

I = (0, 0, 0, 0, 0, 1)  # tx%, ty%, rotY, rotX, rotZ, scale
SHOTS = [(0, I, bez(.55, 0, .25, 1)), (.125, (0, 46, -36, 12, -6, 1.04), bez(.3, 0, .6, 1)), (.427, (3, 42, -22, 7, -3, 1.12), 'step'),
         (.4272, (-5, 56, 24, 30, 5, 1.06), bez(.3, 0, .6, 1)), (.85, (-3, 50, 12, 18, 2, 1.18), bez(.5, 0, .2, 1)), (1, I, None)]
BG0 = (1, 0, 0)
BGCAM = [(0, BG0, bez(.55, 0, .25, 1)), (.125, (1.07, 2, -1), LIN), (.427, (1.1, 3, -1.5), 'step'), (.4272, (1.14, -3.5, 1.5), LIN), (.85, (1.1, -2.5, 1), bez(.5, 0, .2, 1)), (1, (1.03, 0, 0), None)]
DOF = [(0, (0, 1), EASE), (.15, (4, .55), EASE), (.85, (4, .55), EASE), (1, (2, .7), None)]
SWEEP = [(0, (-160, 0), LIN), (.10, (-160, 1), LIN), (.30, (380, 1), 'step'), (.301, (380, 0), LIN), (.46, (380, 0), 'step'), (.461, (380, 1), LIN), (.65, (-160, 1), 'step'),
         (.651, (-160, 0), LIN), (.83, (-160, 0), 'step'), (.831, (-160, 1), LIN), (1, (380, 1), None)]
GLARE = [(0, (0, -60, 0), EASE), (.12, (.9, -10, 5), EASE), (.427, (.9, 140, 20), 'step'), (.4272, (.8, 130, 120), EASE), (.85, (.8, 10, 60), EASE), (1, (0, 50, 50), None)]

CW = .78 * W; CH = CW * AH / AW; CX = W / 2; CY = .136 * H + CH / 2; D = 1.5 * W
def project(params):
    tx, ty, ry, rx, rz, s = params
    ry, rx, rz = map(math.radians, (ry, rx, rz))
    Ry = np.array([[math.cos(ry), 0, math.sin(ry)], [0, 1, 0], [-math.sin(ry), 0, math.cos(ry)]])
    Rx = np.array([[1, 0, 0], [0, math.cos(rx), -math.sin(rx)], [0, math.sin(rx), math.cos(rx)]])
    Rz = np.array([[math.cos(rz), -math.sin(rz), 0], [math.sin(rz), math.cos(rz), 0], [0, 0, 1]])
    M = Ry @ Rx @ Rz
    out = []
    for px, py in ((-CW / 2, -CH / 2), (CW / 2, -CH / 2), (CW / 2, CH / 2), (-CW / 2, CH / 2)):
        v = M @ np.array([px * s, py * s, 0]) + np.array([tx / 100 * CW, ty / 100 * CH, 0])
        k = D / (D - v[2]); out.append((CX + v[0] * k, CY + v[1] * k))
    return out
def coeffs(dst, src):
    A = []; b = []
    for (x, y), (u, v) in zip(dst, src):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]; b += [u, v]
    return np.linalg.solve(np.array(A, float), np.array(b, float)).tolist()

def spaced(draw, xy, text, font, fill, spacing, anchor_right=False, center=False):
    widths = [draw.textlength(c, font=font) for c in text]; tot = sum(widths) + spacing * (len(text) - 1)
    x, y = xy
    if anchor_right: x -= tot
    if center: x -= tot / 2
    for c, w in zip(text, widths): draw.text((x, y), c, font=font, fill=fill); x += w + spacing
    return tot

def lit_art(h):
    if h >= FLY: k = .82 + .18 * prog(h, FLY, .9); c = 1.06 - .06 * prog(h, FLY, .9)
    else:
        e = EASE(prog(h, .35, 1.2)); k = .45 + (.82 - .45) * e; c = 1.12 + (1.06 - 1.12) * e
    a = art.getchannel('A'); im = ImageEnhance.Contrast(ImageEnhance.Brightness(art.convert('RGB')).enhance(k)).enhance(c).convert('RGBA'); im.putalpha(a)
    return im
def card_tex(h, pts, still=False):
    tex = lit_art(h); txt = Image.new('RGBA', tex.size, (0, 0, 0, 0)); d = ImageDraw.Draw(txt)
    q = AW / 100  # 1cqw
    silver = (232, 236, 242, 255)
    # name, engraved left to right by the laser
    fn = corm(3.9 * q, 500); ny = .76 * AH
    nw = spaced(d, (.114 * AW, ny), NAME.upper() if False else NAME, fn, silver, .14 * 3.9 * q)
    name_k = prog(h, .95, 1.2)
    # points
    if h >= 2.55:
        a = int(255 * prog(h, 2.55, .3))
        fs = corm(1.9 * q, 600); spaced(d, (AW * .93, .47 * AH), 'SORA POINTS', fs, (211, 216, 223, a), .24 * 1.9 * q, anchor_right=True)
        pop = 1.0
        if 4.15 <= h <= 4.75: x = (h - 4.15) / .6; pop = 1 + .16 * (x / .4 if x < .4 else (1 - x) / .6)
        fb = corm(7 * q * pop, 500); s = f'{pts:,}'; tw = d.textlength(s, font=fb)
        d.text((AW * .93 - tw, .47 * AH + 1.9 * q + .4 * q - (pop - 1) * 3 * q), s, font=fb, fill=(238, 241, 246, a))
    def etch(start, dur, draw_fn):
        k = prog(h, start, dur)
        if k <= 0: return
        layer = Image.new('RGBA', tex.size, (0, 0, 0, 0)); draw_fn(ImageDraw.Draw(layer))
        bbox = layer.getbbox()
        if bbox:
            cut = bbox[0] + (bbox[2] - bbox[0]) * k
            m = Image.new('L', tex.size, 0); ImageDraw.Draw(m).rectangle([0, 0, cut, AH], fill=255)
            layer.putalpha(ImageChops.multiply(layer.getchannel('A'), m))
        txt.alpha_composite(layer)
    etch(4.85, .55, lambda dd: spaced(dd, (.338 * AW, .314 * AH), 'PLATINUM MEMBER', corm(2.9 * q, 500), (227, 231, 237, 255), .3 * 2.9 * q, center=True))
    def valid(dd):
        w = spaced(dd, (.114 * AW, .63 * AH + .9 * q), 'VALID TILL', corm(1.6 * q * 1.3, 600), (184, 192, 203, 255), .22 * 1.6 * q)
        dd.text((.114 * AW + w + 1.6 * q, .63 * AH), VALID, font=corm(2.9 * q, 600), fill=silver)
    etch(5.0, .55, valid)
    def serial(dd):
        f1 = corm(2.4 * q, 600); f2 = corm(3.6 * q * .75, 600); s1, s2, s3 = 'No.', f'{SERIAL:02d}', f'/{SEATS}'
        x = AW * .93 - (dd.textlength(s1, font=f1) + dd.textlength(s2, font=f2) + dd.textlength(s3, font=f1) + 2 * q)
        y = .86 * AH
        dd.text((x, y + .4 * q), s1, font=f1, fill=silver); x += dd.textlength(s1, font=f1) + q
        dd.text((x, y), s2, font=f2, fill=silver); x += dd.textlength(s2, font=f2) + q
        dd.text((x, y + .4 * q), s3, font=f1, fill=(200, 205, 212, 200))
    etch(5.15, .5, serial)
    # the name's reveal
    if name_k > 0:
        m = Image.new('L', tex.size, 0); ImageDraw.Draw(m).rectangle([0, 0, .114 * AW + nw * name_k, AH], fill=255)
        keep = Image.new('L', tex.size, 255); ImageDraw.Draw(keep).rectangle([0, ny - 2 * q, AW, ny + 6 * q], fill=0)
        a = txt.getchannel('A'); a = ImageChops.add(ImageChops.multiply(a, keep), ImageChops.multiply(ImageChops.multiply(a, ImageChops.invert(keep)), m))
        txt.putalpha(a)
        if h < 3.6:  # warm glow on the fresh engraving
            g = txt.copy(); g = g.filter(ImageFilter.GaussianBlur(q * .8)); glow_a = (1 - prog(h, 2.15, 1.4)) * .9
            gl = Image.new('RGBA', tex.size, (255, 214, 140, 0)); gl.putalpha(ImageEnhance.Brightness(g.getchannel('A')).enhance(glow_a))
            tex.alpha_composite(gl)
    else:
        keep = Image.new('L', tex.size, 255); ImageDraw.Draw(keep).rectangle([0, ny - 2 * q, AW, ny + 6 * q], fill=0)
        txt.putalpha(ImageChops.multiply(txt.getchannel('A'), keep))
    shadow = Image.new('RGBA', tex.size, (0, 0, 0, 0)); shadow.putalpha(txt.getchannel('A').point(lambda v: int(v * .55)))
    sh = Image.new('RGBA', tex.size, (0, 0, 0, 0)); sh.alpha_composite(shadow, (0, int(.15 * q)))
    tex.alpha_composite(sh.filter(ImageFilter.GaussianBlur(.2 * q))); tex.alpha_composite(txt)
    card_a = art.getchannel('A')
    def light(layer, op):
        layer.putalpha(ImageChops.multiply(layer.getchannel('A'), card_a).point(lambda v: int(v * op)))
        tex.alpha_composite(layer)
    if not still:
        # glare
        op, gx, gy = anim(GLARE, prog(h, .25, 4.8))
        if op > .01:
            cxp = (-.4 * gx / 100 + .7) * AW; cyp = (-.4 * gy / 100 + .7) * AH
            yy, xx = np.mgrid[0:AH, 0:AW]; r = ((xx - cxp) / (.42 * 1.4 * AW)) ** 2 + ((yy - cyp) / (.70 * 1.4 * AH)) ** 2
            a = np.clip(1 - np.sqrt(r) / 1.0, 0, 1) * .55 * op
            g = Image.new('RGBA', tex.size, (255, 246, 232, 0)); g.putalpha(Image.fromarray((a * 255).astype('uint8'))); light(g, .8)
        # sweep band
        pos, op = anim(SWEEP, clamp(h / 6))
        if op > .01:
            bw = .4 * AW; x0 = pos / 100 * bw
            yy, xx = np.mgrid[0:AH, 0:AW]; xs = xx - (AH - yy) * math.tan(math.radians(12)) * .0  # skew
            u = (xx + yy * math.tan(math.radians(12)) - x0) / bw
            a = np.clip(1 - np.abs(u - .5) * 2, 0, 1) * .55 * op
            g = Image.new('RGBA', tex.size, (255, 252, 244, 0)); g.putalpha(Image.fromarray((a * 255).astype('uint8'))); light(g, 1)
        # laser
        lk = h - .9
        if 0 <= lk <= 1.3:
            op = min(1, lk / .1, (1.3 - lk) / .1)
            lx = .114 * AW + nw * prog(h, .95, 1.2); ly = ny + 3.9 * q * .5 + .4 * q
            g = Image.new('RGBA', tex.size, (0, 0, 0, 0)); gd = ImageDraw.Draw(g)
            for r, c in ((5 * q, (232, 120, 60, 50)), (2.5 * q, (255, 214, 140, 120)), (1.2 * q, (255, 231, 176, 230)), (.6 * q, (255, 255, 255, 255))):
                gd.ellipse([lx - r, ly - r, lx + r, ly + r], fill=c)
            gd.line([lx - 7 * q, ly, lx, ly], fill=(255, 236, 200, 200), width=int(.3 * q))
            g = g.filter(ImageFilter.GaussianBlur(.5 * q)); g.putalpha(g.getchannel('A').point(lambda v: int(v * op))); tex.alpha_composite(g)
        # hand-off flash
        if h < .55:
            k = h / .55; op = k / .3 if k < .3 else (1 - k) / .7
            cx0 = (-.3 + 1.6 * k) * AW
            yy, xx = np.mgrid[0:AH, 0:AW]; u = (xx + yy * math.tan(math.radians(20)) - cx0) / (.65 * AW)
            a = np.clip(1 - np.abs(u), 0, 1) * .95 * op
            g = Image.new('RGBA', tex.size, (255, 246, 228, 0)); g.putalpha(Image.fromarray((a * 255).astype('uint8'))); light(g, 1)
    return tex

def draw_words(fr, h):
    if h < 4.6: return fr
    over = Image.new('RGBA', fr.size, (0, 0, 0, 0))
    # scrim
    a = prog(h, 4.6, .9); top = int(.44 * H)
    ys = np.linspace(0, 1, H - top)
    alpha = np.interp(ys, [0, .34, 1], [0, .82, .96]) * a
    sc = np.zeros((H - top, W, 4), 'uint8'); sc[..., :3] = (5, 7, 13); sc[..., 3] = (alpha[:, None] * 255).astype('uint8')
    over.alpha_composite(Image.fromarray(sc), (0, top))
    d = ImageDraw.Draw(over)
    y = .58 * H; gap = 8 * PX
    def up(start, dur):
        k = EASE(prog(h, start, dur)); return k, (1 - k) * 14 * PX
    k, dy = up(4.9, .8)
    if k > 0: spaced(d, (W / 2, y + dy), 'PLATINUM MEMBER', inter(11 * PX), (232, 176, 75, int(255 * k)), .3 * 11 * PX, center=True)
    y += 11 * PX + gap
    k, dy = up(5.05, 1.0); ft = corm(34 * PX, 500); fe = corm(34 * PX, 600)
    if k > 0:
        for i, (s, f, c) in enumerate((('Welcome to', ft, (242, 244, 248)), ('the private circle', fe, (233, 162, 179)))):
            tw = d.textlength(s, font=f); d.text((W / 2 - tw / 2, y + dy + i * 34 * PX * 1.05), s, font=f, fill=c + (int(255 * k),))
    y += 2 * 34 * PX * 1.05 + gap + 2 * PX
    k, dy = up(5.4, .9); fl = inter(15 * PX, False)
    if k > 0:
        s = f'{FIRST}, you are Platinum member No. {SERIAL:02d} of {SEATS}.'; tw = d.textlength(s, font=fl)
        d.text((W / 2 - tw / 2, y + dy), s, font=fl, fill=(182, 191, 205, int(255 * k)))
    y += 15 * PX * 1.5 + gap + 4 * PX
    k = prog(h, 5.6, .6)
    if k > 0:
        s1, s2 = f'{POINTS:,}', ' SORA Points'; f1 = corm(20 * PX, 600); f2 = inter(13 * PX, False)
        tw = d.textlength(s1, font=f1) + d.textlength(s2, font=f2); pw, ph = tw + 32 * PX, 38 * PX
        x0 = W / 2 - pw / 2
        d.rounded_rectangle([x0, y, x0 + pw, y + ph], radius=ph / 2, fill=(14, 18, 30, int(184 * k)), outline=(232, 176, 75, int(77 * k)), width=2)
        d.text((x0 + 16 * PX, y + 7 * PX), s1, font=f1, fill=(232, 176, 75, int(255 * k)))
        d.text((x0 + 16 * PX + d.textlength(s1, font=f1), y + 12 * PX), s2, font=f2, fill=(182, 191, 205, int(255 * k)))
    y += 38 * PX + gap + 10 * PX
    k = prog(h, 8.4, .6)
    if k > 0: spaced(d, (W / 2, y), 'OPENING YOUR WALLET…', inter(12 * PX), (232, 176, 75, int(204 * k)), .22 * 12 * PX, center=True)
    fr = fr.convert('RGBA'); fr.alpha_composite(over); return fr.convert('RGB')

def bg_at(h):
    hero = Image.open(f'{B}/seq2/{seq[-1]}').convert('RGB')
    k = prog(h, .12, .2); base = Image.blend(hero, plate, k) if k < 1 else plate
    p = prog(h, .25, 4.8)
    s, tx, ty = anim(BGCAM, p) if h >= .25 else BG0
    blur, br = anim(DOF, p) if h >= .25 else (0, 1)
    ox, oy = W / 2, .4 * H
    # inverse affine: out(x) = o + s*(in - o) + t
    a = 1 / s; img = base.transform((W, H), Image.AFFINE, (a, 0, ox - a * (ox + tx / 100 * W), 0, a, oy - a * (oy + ty / 100 * H)), Image.BICUBIC)
    if blur > .05: img = img.filter(ImageFilter.GaussianBlur(blur * PX))
    if br < .999: img = ImageEnhance.Brightness(img).enhance(br)
    return img

FLY = 9.25; END = FLY + 2.2
frames = int((HERO_T + END) * FPS)
ONLY = [float(x) for x in os.environ.get('TIMES', '').split(',') if x]
os.makedirs('/home/user/box/preview/fr', exist_ok=True)
for i in (range(frames) if not ONLY else range(len(ONLY))):
    t = i / FPS if not ONLY else ONLY[i]
    if t < HERO_T:
        fr = Image.open(f'{B}/seq2/{seq[min(i, len(seq) - 1)]}').convert('RGB')
    else:
        h = t - HERO_T
        hc = min(h, FLY)
        fr = bg_at(hc)
        params = anim(SHOTS, prog(hc, .25, 4.8))
        tex = card_tex(h if h > FLY else hc, int(round(POINTS * (1 - (1 - prog(hc, 3.05, 1.1)) ** 3))) if hc >= 3.05 else 0)
        quad = project(params)
        # whip blur
        fr = fr.convert('RGBA')
        card_op = prog(h, 0, .12)
        warped = tex.transform((W, H), Image.PERSPECTIVE, coeffs(quad, [(0, 0), (AW, 0), (AW, AH), (0, AH)]), Image.BICUBIC)
        warped.putalpha(warped.getchannel('A').point(lambda v: int(v * card_op)))
        if h > FLY:  # into the wallet: the room fades, the card moves to where the wallet card sits
            k = prog(h, FLY, .45); room = Image.new('RGBA', (W, H), (11, 15, 26, 255))
            fr = Image.blend(fr, room, k)
            fk = bez(.45, 0, .2, 1)(prog(h, FLY + .3, .95))
            tgt_w = .9 * W; s = (1 - fk) + fk * tgt_w / CW
            dx = fk * 0; dy = fk * (.30 * H - .136 * H) - math.sin(math.pi * fk) * 30
            wq = [(CX + (x - CX) * s + dx, .136 * H + CH / 2 + (y - CY) * s + dy) for x, y in quad]
            warped = tex.transform((W, H), Image.PERSPECTIVE, coeffs(wq, [(0, 0), (AW, 0), (AW, AH), (0, AH)]), Image.BICUBIC)
        fr.alpha_composite(warped)
        if 2.43 <= h <= 2.69:
            k = (h - 2.43) / .26; op = k / .45 if k < .45 else (1 - k) / .55
            bl = fr.filter(ImageFilter.GaussianBlur(10 * PX * op)); fr = bl
            band = Image.new('RGBA', (W, H), (255, 236, 205, 0)); xx = np.tile(np.arange(W), (H, 1)) / W
            a = np.clip(1 - np.abs(xx - .48) / .35, 0, 1) * .32 * op; band.putalpha(Image.fromarray((a * 255).astype('uint8'))); fr.alpha_composite(band)
        fr = fr.convert('RGB')
        if h <= FLY + .1: fr = draw_words(fr, hc)
    fr.save(f'/home/user/box/preview/fr/p{i:04d}.png' if not ONLY else f'/tmp/sim_{t:.2f}.png')
if ONLY: sys.exit(0)
print('frames', frames)
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', '/home/user/box/preview/fr/p%04d.png', '-i', f'{B}/sfx/welcome.wav',
                '-c:v', 'libx264', '-crf', '22', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-af', 'apad', '-shortest', '-movflags', '+faststart', OUT], check=True)
print('wrote', OUT)
