"""Sound for the Platinum welcome film, made from scratch (synthesised, no samples). One stereo track, timed to the
film: 0-5 s the box opens and the card rises, 5-5.85 s the camera swings in, then (H = 5.85 s) the card's two shots:
name engraved by laser, points counting up, the words, and the flight into the wallet. Usage: python3 make_sfx.py OUT.wav
"""
import sys, numpy as np, wave
SR = 44100; H = 5.85; FLY = 9.25; DUR = H + FLY + 1.45
N = int(SR * DUR); L = np.zeros(N); R = np.zeros(N)
rng = np.random.default_rng(7)
def t_(n): return np.arange(n) / SR
def add(sig, at, pan=0.0, gain=1.0):
    i = int(at * SR); sig = sig[: max(0, N - i)]
    l = np.cos((pan + 1) * np.pi / 4); r = np.sin((pan + 1) * np.pi / 4)
    if np.ndim(pan) == 0:
        L[i:i + len(sig)] += sig * gain * l * 1.414; R[i:i + len(sig)] += sig * gain * r * 1.414
def env(n, a, d, shape=2.0):
    x = np.ones(n); na = max(1, int(a * SR)); nd = max(1, int(d * SR))
    x[:na] = np.linspace(0, 1, na) ** 2
    if nd < n: x[-nd:] *= np.linspace(1, 0, nd) ** shape
    return x
def lp(x, a):  # one-pole low-pass, a in (0,1]: smaller = darker
    y = np.empty_like(x); s = 0.0
    for i in range(len(x)): s += a * (x[i] - s); y[i] = s
    return y
def bp(x, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    X[(f < lo) | (f > hi)] = 0; return np.fft.irfft(X, len(x))
def noise(sec): return rng.standard_normal(int(sec * SR))
def bell(f0, sec, decay=1.6, parts=((1, 1), (2.76, .45), (5.4, .25), (8.9, .12))):
    tt = t_(int(sec * SR)); s = sum(a * np.sin(2 * np.pi * f0 * m * tt) * np.exp(-tt * decay * (1 + m * .35)) for m, a in parts)
    return s * (1 - np.exp(-tt * 900))
def whoosh(sec, lo, hi, peak=.55):
    n = int(sec * SR); x = noise(sec); out = np.zeros(n); seg = 2048
    for k in range(0, n, seg):
        p = k / n; c = lo + (hi - lo) * p
        out[k:k + seg] = bp(np.pad(x[k:k + seg], (0, seg - len(x[k:k + seg]))), c * .6, c * 1.5)[: len(x[k:k + seg])]
    e = np.interp(np.arange(n) / n, [0, peak, 1], [0, 1, 0]) ** 1.6
    return out * e
def boom(f=48, sec=1.6):
    tt = t_(int(sec * SR)); fr = f * (1 + 1.4 * np.exp(-tt * 9))
    return np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-tt * 2.6) * (1 - np.exp(-tt * 300))
def click(sec=.03, tone=2400):
    tt = t_(int(sec * SR)); return (np.sin(2 * np.pi * tone * tt) * .6 + rng.standard_normal(len(tt)) * .4) * np.exp(-tt * 260)

# ambience: a warm low bed under everything, swelling slightly for the card
tt = t_(N)
bed = (np.sin(2 * np.pi * 55 * tt) * .5 + np.sin(2 * np.pi * 82.4 * tt) * .3 + np.sin(2 * np.pi * 110 * tt + np.sin(tt * .7)) * .2)
bedenv = np.interp(tt, [0, 1.2, 3.0, H, H + 4.8, H + FLY - .15, DUR], [0, .5, .6, .7, .7, .5, 0])
add(bed * bedenv * .10, 0)
air = lp(noise(DUR), .02); air = air / np.abs(air).max()
add(air[:N] * bedenv * .05, 0)

# the box: latch, lid, thud, the glow
add(click(.04, 1800) * .7, 0.98, -.1); add(click(.03, 2600) * .5, 1.05, .1)
creak = bp(noise(1.3), 300, 900) * (1 + .6 * np.sin(2 * np.pi * 11 * t_(int(1.3 * SR))))
add(creak * env(len(creak), .3, .5) * .18, 1.15)
add(whoosh(1.3, 300, 1200, .7) * .45, 1.15)
add(boom(70, .8) * .45, 2.42)
add(bell(880, 2.2, 1.2) * .10, 2.55, -.3); add(bell(1318.5, 2.2, 1.3) * .07, 2.68, .3)
sparkle = np.zeros(int(1.6 * SR))
for k in range(18):
    s = bell(rng.uniform(2600, 5200), .5, 7) * rng.uniform(.3, 1); i = int(rng.uniform(0, 1.1) * SR); sparkle[i:i + len(s)] += s[: len(sparkle) - i]
add(sparkle * .05, 2.6)
# the card rises out of the silk
silk = bp(noise(2.0), 2000, 7000) * (rng.random(int(2.0 * SR)) > .985) * 3 + bp(noise(2.0), 900, 3000) * .5
add(silk * env(len(silk), .5, .9) * .10, 2.95)
add(whoosh(2.0, 200, 1800, .8) * .5, 3.0)
# the camera swings in
add(whoosh(.95, 500, 2500, .7) * .55, 4.95, .4)
# hand-off: a bright glint as their card comes alive
add(bell(1760, 1.8, 2.2) * .12, H, 0); add(bell(2637, 1.4, 2.8) * .07, H + .03)
# shot 1: the card turns on its side; an impact and a sweep
add(boom(42, 2.0) * .7, H + .32); add(whoosh(.7, 400, 2200, .3) * .5, H + .25, -.3)
# the laser writing the name: a fine electric buzz with crackle, moving left to right
ls, le = H + .95, H + 2.15; n = int((le - ls) * SR); tl = t_(n)
buzz = np.sign(np.sin(2 * np.pi * 1180 * tl + 3 * np.sin(2 * np.pi * 63 * tl))) * .25 + np.sin(2 * np.pi * 2360 * tl) * .2
crack = bp(noise(n / SR), 3000, 9000) * (rng.random(n) > .97) * 2.2
las = (lp(buzz, .25) + crack) * env(n, .04, .12)
pan = np.linspace(-.6, .6, n); i = int(ls * SR)
L[i:i + n] += las * np.cos((pan + 1) * np.pi / 4) * .28; R[i:i + n] += las * np.sin((pan + 1) * np.pi / 4) * .28
add(bell(1046.5, 1.6, 1.8) * .09, le + .02)
# cut to shot 2: a whip and a softer hit
add(whoosh(.35, 800, 4000, .6) * .6, H + 2.45, .5); add(boom(55, 1.2) * .45, H + 2.62)
# the points counting up: ticks that slow down as the count settles (same curve as the numbers), then a chime
c0, cd = H + 3.05, 1.1
k = np.linspace(0, 1, 400); v = 1 - (1 - k) ** 3; last = -1
for kk, vv in zip(k, v):
    step = int(vv * 40)
    if step != last: add(click(.018, 3400) * .38, c0 + kk * cd, rng.uniform(-.2, .2)); last = step
add(bell(1568, 2.4, 1.4) * .16, c0 + cd + .02); add(bell(2093, 2.0, 1.6) * .08, c0 + cd + .06)
# the card settles; the words: a warm chord swell
tc = t_(int(3.0 * SR)); chord = sum(np.sin(2 * np.pi * f * tc) * a for f, a in ((220, .5), (277.2, .35), (329.6, .35), (440, .2)))
add(chord * env(len(tc), 1.0, 1.6) * .07, H + 4.4)
# into the wallet: a long whoosh and a soft landing
add(whoosh(1.1, 300, 3000, .55) * .6, H + FLY, -.2)
add(bell(1318.5, 1.6, 2.4) * .12, H + FLY + .95); add(click(.05, 900) * .3, H + FLY + .95)

mix = np.stack([L, R], 1)
mix = np.tanh(mix / np.abs(mix).max() * 1.4) * .7
fade = np.ones(N); fade[-int(.4 * SR):] = np.linspace(1, 0, int(.4 * SR)); mix *= fade[:, None]
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
print('wrote', sys.argv[1], round(DUR, 2), 's')
