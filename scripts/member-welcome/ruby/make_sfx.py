"""Sound for the Ruby welcome film, synthesised (no samples). The hand-off onwards (laser, count, words, wallet) is the
Platinum track's own code (../make_sfx.py) moved to Ruby's hero time; what comes before is written here: the stone in the
dark, the lock, the rings, the gate, the hall. Usage: python3 make_sfx.py OUT.wav"""
import pathlib
src = (pathlib.Path(__file__).resolve().parent.parent / 'make_sfx.py').read_text()
a, b = src.index('# the box: latch'), src.index('# hand-off: a bright glint')
FILM = r'''
LOCK, OPEN, IN = 4.43, 6.34, 7.65  # seconds of the film; the cuts are at 1.55, 2.95, 3.75, 5.25, 6.25, 7.65, 8.85
def strings(freqs, sec, dark=.10):
    tl = t_(int(sec * SR)); s = np.zeros(len(tl))
    for f, g in freqs:
        for d in (-.35, 0, .4):
            ph = 2 * np.pi * f * (1 + d / 100) * tl + .25 * np.sin(2 * np.pi * 4.8 * tl + d * 9)
            s += g * sum(np.sin(ph * k) / k ** 1.6 for k in range(1, 7))
    return lp(s, dark)
def clank(sec=1.6):
    tl = t_(int(sec * SR)); return sum(g * np.sin(2 * np.pi * f * tl) * np.exp(-tl * d) for f, g, d in ((311, .6, 5), (487, .5, 6), (829, .4, 8), (1370, .3, 11), (2210, .25, 15))) * (1 - np.exp(-tl * 1500))
# the stone alone: two slow heartbeats, a glassy shimmer, a glint
add(boom(44, 1.5) * .5, .35); add(boom(44, 1.5) * .6, 1.15)
for k, f in enumerate((1975.5, 2637, 3322, 3951)): add(bell(f, 2.0, 2.0) * .035, .3 + k * .22, (-.6, .5, -.2, .7)[k])
add(boom(50, 1.6) * .55, 1.55); add(whoosh(.6, 400, 2600, .8) * .35, 1.0, .4)
add(bell(2637, 2.4, 1.6) * .13, 2.65, .3); add(bell(3951, 1.8, 2.2) * .06, 2.68, .4)
# it flies into the lock
add(whoosh(1.25, 250, 3200, .85) * .75, LOCK - 1.15, -.2)
add(boom(38, 2.4) * 1.05, LOCK); add(clank() * .45, LOCK); add(click(.05, 900) * .7, LOCK)
# eight gold claws close on the stone, one after the other; gold dust
for k in range(8): add(click(.03, 2100 + 160 * k) * .55, LOCK + .06 + k * .028, (-1) ** k * .5); add(bell(1760 + 140 * k, .9, 5) * .05, LOCK + .06 + k * .028, (-1) ** k * .5)
dst = np.zeros(int(1.3 * SR))
for k in range(40):
    s = bell(rng.uniform(3200, 7200), .35, 10) * rng.uniform(.2, 1); i = int(rng.uniform(0, .8) ** 1.4 * SR); dst[i:i + len(s)] += s[: len(dst) - i]
add(dst * .05, LOCK + .03)
# light runs along the gold; three rings turn like a clockwork
rise = t_(int(.95 * SR)); add(np.sin(2 * np.pi * np.cumsum(330 * 2 ** (rise * 1.7)) / SR) * env(len(rise), .5, .2) * .05, LOCK + .05)
add(whoosh(.9, 700, 4200, .5) * .4, LOCK + .02, .3)
for k in range(26): add(click(.022, 1500 + 90 * (k % 3)) * (.25 + .014 * k), LOCK + .45 + 1.35 * (k / 25) ** .85, (-.4, 0, .4)[k % 3])
add(clank(.9) * .22, OPEN - .02, .1)
# the gate: stone on stone, a deep hit, light coming through
n = int(1.35 * SR); rum = lp(rng.standard_normal(n), .035); rum = rum / np.abs(rum).max() * (1 + .35 * np.sin(2 * np.pi * 13 * t_(n)))
add(rum * env(n, .12, .6) * .55, OPEN); add(boom(34, 2.6) * 1.0, OPEN)
s1 = strings(((110, .8), (164.8, .6), (220, .6), (277.2, .5), (329.6, .4)), 4.6); s1 = s1 / np.abs(s1).max()
add(s1 * env(len(s1), 1.3, 1.5, 1.4) * .5, OPEN + .05)
# through the stone: everything is pulled in, then the hall opens out
add(whoosh(.75, 500, 5000, .92) * .8, IN - .7); add(boom(52, 2.0) * .8, IN)
s2 = strings(((440, .5), (554.4, .4), (659.3, .4), (880, .25)), 3.4, .16); s2 = s2 / np.abs(s2).max()
add(s2 * env(len(s2), .5, 1.8, 1.4) * .32, IN + .02)
sp = np.zeros(int(2.6 * SR))
for k in range(34):
    s = bell(rng.uniform(2400, 5600), .6, 6) * rng.uniform(.25, 1); i = int(rng.uniform(0, 2.0) * SR); sp[i:i + len(s)] += s[: len(sp) - i]
add(sp * .045, IN + .05, .1)
# the card turns; the diamond catches the light
add(whoosh(1.2, 300, 2400, .6) * .35, IN + .05, -.4); add(bell(3322, 1.8, 2) * .09, 8.55, .3)
add(boom(48, 1.6) * .5, 8.85); add(whoosh(.7, 300, 1800, .5) * .45, 8.9, -.5); add(whoosh(.8, 300, 1500, .5) * .35, 9.55, .5)
for k, f in enumerate((1318.5, 1661.2, 1975.5, 2637)): add(bell(f, 2.2, 1.7) * .075, H - .55 + k * .07, -.3 + .2 * k)
'''
src = src[:a] + FILM + src[b:]
# Phone speakers play nothing under ~150 Hz: the hits get overtones and less sub, the music comes forward.
src = src.replace("return np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-tt * 2.6)", "ph = 2 * np.pi * np.cumsum(fr) / SR; return .5 * (np.sin(ph) + .55 * np.sin(2 * ph) + .4 * np.sin(4 * ph) * np.exp(-tt * 3)) * np.exp(-tt * 2.6)")
src = src.replace('* .07, H + 4.4)', '* .17, H + 4.4)')
src = src.replace('H = 5.85;', 'H = 11.1;').replace('FLY = 9.25', 'FLY = 12.9').replace('[0, 1.2, 3.0, H,', '[0, .8, 7.7, H,').replace('H + 4.8, H + FLY', 'H + 7.4, H + FLY')
# after the hero: dive to the name, laser 1.1-2.9, cut to the diamond 3.15, cut to the points 4.15, count 4.5-6, words 7.1
for a, b in (("ls, le = H + .95, H + 2.15", "ls, le = H + 1.1, H + 2.9"), ("* .28; R[i:i + n] +=", "* .36; R[i:i + n] +="),
             ("add(whoosh(.35, 800, 4000, .6) * .6, H + 2.45, .5); add(boom(55, 1.2) * .45, H + 2.62)",
              "add(whoosh(.35, 800, 4000, .6) * .6, H + 2.98, .5); add(boom(55, 1.2) * .5, H + 3.15); add(bell(2637, 2.2, 1.8) * .15, H + 3.5, .2); add(bell(3951, 1.8, 2.2) * .08, H + 3.55, -.2)\nadd(whoosh(.35, 800, 4000, .6) * .6, H + 3.98, -.5); add(boom(55, 1.2) * .5, H + 4.15); add(whoosh(1.7, 300, 4200, .92) * .55, H + 4.4)"),
             ("c0, cd = H + 3.05, 1.1", "c0, cd = H + 4.5, 1.5"), ("int(vv * 40)", "int(vv * 60)"),
             ("add(bell(1568, 2.4, 1.4) * .16, c0 + cd + .02)", "add(boom(46, 2.0) * .9, c0 + cd); add(bell(1046.5, 2.6, 1.2) * .16, c0 + cd); add(bell(1318.5, 2.6, 1.2) * .13, c0 + cd + .05); add(bell(1568, 2.4, 1.4) * .16, c0 + cd + .1)"),
             ("H + 4.4)", "H + 6.7)")):
    if a not in src: raise SystemExit('make_sfx.py changed: ' + a)
    src = src.replace(a, b)
# 2026-12-26, v5 (owner: "gold ke jo end mein luxury sa music hai kuch aisa hi ruby mein"): the Gold film's players, in A, for a court:
# tanpura under everything, santoor along the gold, a gong for the gate and the card, strings, a low choir, and a reed's melody.
MUSIC = r"""
def norm(x): return x / max(1e-9, np.abs(x).max())
def lpq(x, a, k=2):
    for _ in range(k): x = lp(x, a)
    return x
def mpad(freqs, sec, a, d, bright=.12, det=.35):
    tl = t_(int(sec * SR)); s = np.zeros(len(tl))
    for f, g in freqs:
        for q in (-det, 0, det * 1.1):
            ph = 2 * np.pi * f * (1 + q / 100) * tl + .22 * np.sin(2 * np.pi * 4.6 * tl + q * 9); s += g * sum(np.sin(ph * k) / k ** 1.7 for k in range(1, 7))
    return norm(lp(s, bright)) * env(len(s), a, d, 1.4)
def choir(freqs, sec, a, d): # an open 'aah': a rich tone through three resonances
    tl = t_(int(sec * SR)); s = np.zeros(len(tl))
    for f in freqs:
        for q in (-.4, .1, .5): s += sum(np.sin(2 * np.pi * f * (1 + q / 100) * k * tl + .3 * np.sin(2 * np.pi * (4.3 + q) * tl)) / k for k in range(1, 22) if f * k < 5200)
    X = np.fft.rfft(s); fr = np.fft.rfftfreq(len(s), 1 / SR); X *= sum(g * np.exp(-((fr - c) / w) ** 2) for c, w, g in ((640, 130, 1), (1080, 160, .6), (2500, 260, .22))) + .05; return norm(np.fft.irfft(X, len(s))) * env(len(s), a, d, 1.4)
def pluck(f, sec=1.8, dec=2.6):
    tl = t_(int(sec * SR)); s = sum(np.sin(2 * np.pi * f * k * (1 + .0006 * k * k) * dt * tl) * np.exp(-tl * dec * (.7 + .42 * k)) / k ** .9 for k in range(1, 9) for dt in (1, 1.0022)); return s * .3 * (1 - np.exp(-tl * 2500))
def gong(f=220, sec=5):
    tb = t_(int(sec * SR)); return sum(g * np.sin(2 * np.pi * f * m * tb) * np.exp(-tb * d) for m, g, d in ((1, .7, .6), (2.01, .5, .9), (3.0, .35, 1.3), (4.8, .22, 1.9), (6.7, .16, 2.7), (10.1, .08, 4))) * (1 - np.exp(-tb * 1200))
def tabla(low, sec=.5):
    tl = t_(int(sec * SR)); f = (82 * (1 + .55 * np.exp(-tl * 22))) if low else 392 * np.ones(len(tl)); ph = 2 * np.pi * np.cumsum(f) / SR
    return (np.sin(ph) + .5 * np.sin(2 * ph) + (0 if low else .3 * np.sin(3 * ph))) * np.exp(-tl * (7 if low else 15)) * (1 - np.exp(-tl * 1800))
def reed(f0, f1, dur, g=.055, at=0, pan=.1):
    tl = t_(int(dur * SR)); fr = f0 + (f1 - f0) * np.clip((tl / dur - .55) / .25, 0, 1); fr = fr * (1 + .011 * np.sin(2 * np.pi * 5.5 * tl) * np.clip(tl / .3, 0, 1)); ph = 2 * np.pi * np.cumsum(fr) / SR
    s = sum(np.sin(ph * m) * q for m, q in ((1, .6), (2, .9), (3, .75), (4, .5), (5, .42), (6, .25), (7, .16), (8, .1))); add(lp(s, .42) * env(len(s), .09, min(.8, dur * .5)) * g, at, pan)
A = 110.0; SC = [A * m for m in (2, 2.25, 2.5, 3, 3.3333, 4, 4.5, 5, 6, 6.6667, 8, 9, 10)]  # sa re ga pa dha
mt = t_(N); dr = sum(np.sin(2 * np.pi * A * m * k * mt + .8 * np.sin(2 * np.pi * (.21 + .07 * k) * mt + k)) * (.55 + .45 * np.sin(2 * np.pi * (.33 * k + .1 * m) * mt + 2 * m)) / k ** .85 for m in (1, 1.5, 2) for k in range(1, 9))
add(norm(dr) * np.interp(mt, [0, 1.2, 4.4, OPEN, H, H + 6, H + FLY, DUR], [0, .55, .8, 1, .7, .9, .7, 0]) * .085, 0)
# the stone alone: three far-off notes; light along the gold: the santoor climbs with it
for k, (x, n) in enumerate(((.5, 5), (1.0, 7), (1.75, 8), (2.35, 7), (2.75, 10))): add(pluck(SC[n], 2.2, 1.8) * .20, x, (-.5, .4, -.2, .5, 0)[k])
for k in range(16): add(pluck(SC[min(12, k * 3 // 4)], 1.5) * (.12 + .010 * k), LOCK + .5 + 1.32 * (k / 15) ** .9, -.6 + .08 * k)
# the gate: gong, strings, the choir; then the hall
add(gong(110, 6) * .34, OPEN); add(gong(220, 5) * .20, OPEN + .02)
add(mpad(((110, .9), (165, .7), (220, .6), (277.2, .5), (330, .45)), 5.6, .9, 2.0) * .50, OPEN); add(choir((220, 277.2, 330, 440), 5.4, 1.0, 2.0) * .17, OPEN + .1)
for k in range(12): add(pluck(SC[(12, 10, 9, 8, 7, 8, 9, 8, 7, 5, 7, 8)[k]], 1.7) * .17, IN + .1 + k * .145, .6 - .1 * k)
reed(660, 742.5, .9, .032, IN + 1.0, -.2); reed(880, 825, 1.5, .032, IN + 1.9, -.2)
add(gong(220, 5.5) * .34, H - .1); add(mpad(((110, .7), (220, .6), (330, .5), (440, .3)), 7.4, 1.0, 2.0, .10) * .30, H)
# the name: one string for every stroke; the diamond; the points climb the scale
for k, n in enumerate((5, 7, 6, 8, 7, 9, 8, 10, 9, 10, 12, 10)): add(pluck(SC[n], 1.6, 2.8) * .19, H + 1.1 + 1.8 * (k + .15) / 12, -.65 + .118 * k)
add(gong(440, 3) * .10, H + 3.2)
for k in range(14): add(pluck(SC[min(12, k)], 1.2, 3.4) * (.08 + .008 * k), H + 4.5 + 1.5 * (k / 14) ** 1.25, -.5 + .07 * k)
add(gong(220, 4) * .26, H + 6.0)
# the words: the court plays
W0 = H + 6.6
add(mpad(((110, .9), (165, .7), (220, .6), (277.2, .55), (330, .5), (440, .35)), 8.4, 1.2, 2.8, .13) * .56, W0); add(choir((220, 330, 440, 554.4), 8.0, 1.6, 2.8) * .15, W0 + .2)
for x, d, a0, a1 in ((.5, .85, 660, 742.5), (1.3, .70, 880, 880), (1.95, .60, 742.5, 660), (2.5, 1.25, 554.4, 554.4), (3.8, .55, 495, 554.4), (4.3, .60, 660, 660), (4.85, .55, 554.4, 495), (5.35, 2.3, 440, 440)): reed(a0, a1, d, .078, W0 + x)
for k in range(26): add(pluck(SC[(5, 7, 8, 7, 9, 8, 7, 5, 6, 8, 10, 8, 7)[k % 13]], 1.5) * .10, W0 + .4 + k * .235, .5 * np.sin(k * 1.1))
for k in range(14): lo = k % 4 in (0, 3); add(tabla(lo) * (.20 if lo else .09), W0 + .4 + k * .47, -.15 if lo else .25)
for k in range(7): add(bell(SC[8] * 2, .9, 5) * .05, W0 + 1.3 + k * .09, -.4 + .13 * k) # the crown's stones
add(gong(220, 5) * .24, W0 + 5.35); add(gong(440, 3.4) * .16, H + FLY + .95)
def hall(x):
    n = int(2.3 * SR); ir = rng.standard_normal(n) * np.exp(-t_(n) * 3.0); ir[:int(.014 * SR)] = 0; ir = lp(ir, .30); ir /= np.sqrt((ir ** 2).sum()); m = len(x) + n; return np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[: len(x)]
L += .26 * hall(L); R += .26 * hall(R)
"""
cut = src.index('mix = np.stack'); src = src[:cut] + MUSIC + src[cut:]
src = src.replace("DUR = H + FLY + 1.45", "DUR = H + FLY + 2.2")
exec(compile(src, 'ruby_sfx', 'exec'))
