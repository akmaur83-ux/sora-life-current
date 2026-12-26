"""Sound for the Silver (Moonrise) and Gold (Golden Lotus) welcome films, synthesised, no samples. The instruments are the
Platinum track's helpers (../make_sfx.py) plus a few of its own: water drops, a tanpura, a santoor and a shehnai-like reed.
Usage: python3 make_sfx.py silver|gold OUT.wav"""
import sys, pathlib
KIND, OUT = sys.argv[1:3]
src = (pathlib.Path(__file__).resolve().parent.parent / 'make_sfx.py').read_text()
H0 = 7.2 if KIND == 'silver' else 8.4
head = src[:src.index('# ambience:')].replace('H = 5.85; FLY = 9.25', f'H = {H0}; FLY = 10.2')
exec(compile(head, 'helpers', 'exec'))
def norm(x): return x / max(1e-9, np.abs(x).max())
def pad(freqs, sec, a, d, bright=.10, det=.35):
    tl = t_(int(sec * SR)); s = np.zeros(len(tl))
    for f, g in freqs:
        for q in (-det, 0, det * 1.1):
            ph = 2 * np.pi * f * (1 + q / 100) * tl + .22 * np.sin(2 * np.pi * 4.6 * tl + q * 9); s += g * sum(np.sin(ph * k) / k ** 1.7 for k in range(1, 7))
    return norm(lp(s, bright)) * env(len(s), a, d, 1.4)
def plink(f=900, sec=.5, up=1.9): # a drop of water: the bubble's note slides up
    tl = t_(int(sec * SR)); fr = f * (1 + (up - 1) * (1 - np.exp(-tl * 16))); return np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-tl * 13) * (1 - np.exp(-tl * 1200))
def pluck(f, sec=1.8, dec=2.6): # santoor: two close strings struck together
    tl = t_(int(sec * SR)); s = sum(np.sin(2 * np.pi * f * k * (1 + .0006 * k * k) * dt * tl) * np.exp(-tl * dec * (.7 + .42 * k)) / k ** .9 for k in range(1, 9) for dt in (1, 1.0022)); return s * .3 * (1 - np.exp(-tl * 2500))
def drift(sig, at, p0, p1, g):
    i = int(at * SR); sig = sig[: max(0, N - i)]; pan = np.linspace(p0, p1, len(sig)); L[i:i + len(sig)] += sig * g * np.cos((pan + 1) * np.pi / 4) * 1.414; R[i:i + len(sig)] += sig * g * np.sin((pan + 1) * np.pi / 4) * 1.414
def shimmer(sec, n, lo, hi, dec=5):
    o = np.zeros(int((sec + 1) * SR))
    for _ in range(n):
        s = bell(rng.uniform(lo, hi), .8, dec) * rng.uniform(.25, 1); i = int(rng.uniform(0, sec) * SR); o[i:i + len(s)] += s[: len(o) - i]
    return o
def boomy(f, sec=1.8): # with overtones, so a phone speaker plays it too
    tl = t_(int(sec * SR)); ph = 2 * np.pi * np.cumsum(f * (1 + 1.4 * np.exp(-tl * 9))) / SR
    return .55 * (np.sin(ph) + .55 * np.sin(2 * ph) + .35 * np.sin(4 * ph) * np.exp(-tl * 3)) * np.exp(-tl * 2.6) * (1 - np.exp(-tl * 300))
tt = t_(N); air = norm(lp(noise(DUR + .1), .02))[:N]

if KIND == 'silver':
    SC = [329.6, 392.0, 493.9, 587.3, 659.3, 784.0, 987.8, 1174.7, 1318.5]  # E minor pentatonic with the 7th: night, still, open
    add(air * np.interp(tt, [0, 1, H, DUR - 1.5, DUR], [0, .7, .6, .5, 0]) * .07, 0)
    add(pad(((164.8, .8), (246.9, .6), (329.6, .4), (493.9, .3)), 4.6, 1.4, 1.6, .07) * .30, 0)
    for k, f in enumerate((1318.5, 1975.5, 2349.3)): add(bell(f, 2.4, 1.4) * .045, .25 + k * .3, (-.5, .5, 0)[k])
    n = int(1.2 * SR); fall = np.sin(2 * np.pi * np.cumsum(np.linspace(1500, 520, n)) / SR) * np.linspace(0, 1, n) ** 2; add(fall * env(n, .3, .05) * .05, .35)
    # the drop goes in: a deep round note, the crown, a ring of small bells, the second drop
    add(boomy(62, 2.0) * .85, 1.55); add(plink(340, .8, 2.3) * .55, 1.56); add(whoosh(.5, 900, 5200, .2) * .30, 1.56); add(shimmer(.7, 26, 2400, 6400, 7) * .040, 1.62)
    for k in range(9): add(plink(rng.uniform(900, 2100), .3) * .09, 2.05 + k * .085, rng.uniform(-.8, .8))
    add(plink(520, .7, 2.0) * .28, 2.92, .1)
    # the card out of the pool: a swell, silver pouring off
    add(pad(((82.4, .8), (164.8, .8), (246.9, .6), (370, .45), (493.9, .4)), 4.9, 1.9, 1.7, .11) * .58, 3.05)
    pour = bp(noise(2.9), 700, 5200) * (.55 + .45 * lp(rng.standard_normal(int(2.9 * SR)), .004) / .05).clip(0, 1.3); add(norm(pour) * env(len(pour), .7, 1.4) * .20, 3.25)
    for k, x in enumerate((4.70, 4.90, 5.10, 5.30, 5.50, 5.70, 5.90, 6.10)): add(plink(700 + 130 * ((k * 5) % 7), .45) * .20, x + .55, (-.62, .34, -.12, .7, -.4, .08, .52, -.78)[k])
    add(shimmer(.5, 16, 3600, 7600, 5) * .035, 5.5, -.4)
    for k, f in enumerate((659.3, 784, 987.8, 1318.5)): add(bell(f, 2.6, 1.3) * .08, H - .5 + k * .09, -.3 + .2 * k)
    INK, END = [SC[i] * 2 for i in (0, 2, 1, 3, 2, 4, 3, 5, 4, 6, 5, 8)], (329.6, 493.9, 659.3, 784)
else:
    SA = 146.8; SC = [SA * r for r in (2, 2.25, 2.5, 3, 3.333, 4, 4.5, 5, 6, 6.667, 8)]  # Bhoopali: sa re ga pa dha
    dr = sum(np.sin(2 * np.pi * SA * m * k * tt + .8 * np.sin(2 * np.pi * (.21 + .07 * k) * tt + k)) * (.55 + .45 * np.sin(2 * np.pi * (.33 * k + .1 * m) * tt + 2 * m)) / k ** .85 for m in (.5, 1, 1.5) for k in range(1, 9))
    add(norm(dr) * np.interp(tt, [0, 1.6, 4.4, H, H + 5, H + FLY, DUR], [0, .8, 1, .7, .8, .6, 0]) * .085, 0); add(air * .03, 0)
    add(whoosh(1.3, 200, 900, .8) * .3, .1)
    for k, x in enumerate((.12, .42, .72)): add(plink(1300 + 300 * k, .35) * .10, x, (-.5, .5, .1)[k]) # dew
    for k, x in enumerate((1.18, 1.46, 1.72, 1.96, 2.18, 2.38, 2.56)): add(pluck(SC[(0, 1, 2, 3, 4, 5, 7)[k]]) * .30, x, -.5 + .16 * k); add(bell(SC[(0, 1, 2, 3, 4, 5, 7)[k]] * 4, 1.2, 4) * .025, x)
    add(whoosh(1.4, 250, 1900, .6) * .30, 1.3)
    add(boomy(55, 1.6) * .45, 2.7); add(pad(((146.8, .8), (220, .6), (293.7, .5), (370, .45), (440, .3)), 6.2, 2.2, 1.8, .12) * .52, 2.5)
    for k in range(9): add(pluck(SC[(3, 4, 5, 7, 5, 4, 5, 7, 8)[k]], 1.6) * .22, 2.8 + k * .18, .5 - .12 * k)
    add(shimmer(1.6, 40, 2600, 6200) * .030, 2.9)
    # the card rises, turning
    add(boomy(49, 2.2) * .7, 4.5); add(whoosh(1.5, 300, 3200, .8) * .45, 4.45); 
    for k in range(3): add(whoosh(.55, 500, 2100, .5) * .22, 5.0 + k * .62, (-.6, .6, -.4)[k])
    for k in range(14): add(pluck(SC[min(10, (k * 3) // 4)], 1.4) * (.13 + .008 * k), 5.1 + k * .11, -.6 + .09 * k)
    add(shimmer(2.0, 46, 2600, 6600) * .032, 5.2)
    tb = t_(int(4.5 * SR)); gong = sum(g * np.sin(2 * np.pi * f * tb) * np.exp(-tb * d) for f, g, d in ((293.7, .7, .7), (591, .5, 1.0), (883, .35, 1.4), (1409, .22, 2.0), (1965, .16, 2.8), (2960, .08, 4))) * (1 - np.exp(-tb * 1200)); add(gong * .30, H - .12)
    INK, END = [SC[i] * 2 for i in (0, 1, 2, 3, 2, 3, 4, 5, 4, 5, 7, 5)], (293.7, 370, 440, 587.3)

# ---- the shared clock from the hero
add(bell(1760, 1.8, 2.2) * .10, H); add(whoosh(.75, 350, 2300, .45) * .5, H + .2, -.3); add(boomy(44, 1.8) * .55, H + .9)
# the name: one note for each stroke, moving across, with the pen's own sound under it
a, b = H + 1.0, H + 2.95; n = int((b - a) * SR); tl = t_(n)
for k, f in enumerate(INK):
    x = a + (b - a) * (k + .15) / len(INK); p = -.65 + 1.3 * k / (len(INK) - 1)
    if KIND == 'silver': add(bell(f, 1.3, 3.2) * .085, x, p); add(plink(f, .4, 1.25) * .06, x, p)
    else: add(pluck(f, 1.5, 3) * .17, x, p)
if KIND == 'silver': glass = sum(np.sin(2 * np.pi * f * tl + 2.2 * np.sin(2 * np.pi * 5.1 * tl)) * g for f, g in ((1318.5, .5), (1975.5, .35), (2637, .2))); drift(glass * env(n, .25, .3), a, -.6, .6, .035)
siz = bp(rng.standard_normal(n), 2500 if KIND == 'silver' else 3400, 9000) * (.5 + .5 * np.sin(2 * np.pi * 6.2 * tl) ** 2); siz += bp(rng.standard_normal(n), 3000, 9500) * (rng.random(n) > .985) * (1.2 if KIND == 'silver' else 3.2)
drift(norm(siz) * env(n, .05, .15), a, -.6, .6, .09 if KIND == 'silver' else .15)
add(bell(INK[-1], 2.2, 1.5) * .12, b + .02, .4)
# cut: the points
add(whoosh(.35, 800, 4000, .6) * .5, H + 3.02, .5); add(boomy(55, 1.3) * .6, H + 3.2); add(whoosh(1.35, 300, 4000, .92) * .42, H + 3.45)
c0, cd = H + 3.55, 1.2; k = np.linspace(0, 1, 500); v = 1 - (1 - k) ** 3; last = -1
for kk, vv in zip(k, v):
    s = int(vv * 46)
    if s != last: add(click(.018, 3400) * .30, c0 + kk * cd, rng.uniform(-.25, .25)); last = s
add(boomy(48, 1.8) * .7, c0 + cd)
for j, f in enumerate(END): add(bell(f * 2, 2.8, 1.2) * .11, c0 + cd + .035 * j, -.3 + .2 * j)
add(whoosh(.9, 300, 1700, .5) * .35, H + 5.0, .3)
# the words
add(pad([(f / 2, .6) for f in END] + [(f, .35) for f in END], 6.4, 1.3, 2.6, .11) * .46, H + 5.1)
if KIND == 'gold': # a shehnai-like reed: four slow notes over the drone
    for x, dur, f0, f1 in ((5.95, .85, 440, 493.9), (6.75, .75, 587.3, 587.3), (7.45, .70, 493.9, 440), (8.10, 1.9, 370, 370)):
        tl = t_(int(dur * SR)); fr = f0 + (f1 - f0) * np.clip((tl / dur - .55) / .25, 0, 1); fr = fr * (1 + .011 * np.sin(2 * np.pi * 5.6 * tl) * np.clip(tl / .3, 0, 1)); ph = 2 * np.pi * np.cumsum(fr) / SR
        s = sum(np.sin(ph * m) * g for m, g in ((1, .6), (2, .9), (3, .75), (4, .5), (5, .42), (6, .25), (7, .16), (8, .1))); add(lp(s, .45) * env(len(s), .09, min(.7, dur * .5)) * .055, H + x, .1)
else:
    for j, (x, f) in enumerate(((5.95, 659.3), (6.45, 987.8), (6.95, 784), (7.6, 1174.7), (8.3, 987.8))): add(bell(f, 2.8, 1.1) * .10, H + x, (-.4, .4, -.2, .3, 0)[j]); add(plink(f, .5, 1.3) * .05, H + x)
add(whoosh(1.1, 300, 3000, .55) * .55, H + FLY, -.2); add(bell(END[2] * 2, 2.0, 1.8) * .14, H + FLY + .97); add(shimmer(.5, 18, 2800, 6000) * .035, H + FLY + .95)

# a small hall around everything
def hall(x):
    n = int(1.9 * SR); ir = rng.standard_normal(n) * np.exp(-t_(n) * 3.6); ir[:int(.012 * SR)] = 0; ir = lp(ir, .32); ir /= np.sqrt((ir ** 2).sum()); m = len(x) + n; return np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[: len(x)]
L += .24 * hall(L); R += .24 * hall(R)
mix = np.stack([L, R], 1); mix -= mix.mean(0); mix = np.tanh(mix / np.percentile(np.abs(mix), 99.93) * 1.05) * .74
f = int(.5 * SR); mix[-f:] *= np.linspace(1, 0, f)[:, None]
with wave.open(OUT, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
print(OUT, round(DUR, 2), 's')
