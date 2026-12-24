"""Sound for the Ruby welcome film, synthesised (no samples). The hand-off onwards (laser, count, words, wallet) is the
Platinum track's own code (../make_sfx.py) moved to Ruby's hero time; what comes before is written here: the stone in the
dark, the lock, the rings, the gate, the hall. Usage: python3 make_sfx.py OUT.wav"""
import pathlib
src = (pathlib.Path(__file__).resolve().parent.parent / 'make_sfx.py').read_text()
a, b = src.index('# the box: latch'), src.index('# hand-off: a bright glint')
FILM = r'''
C2, LOCK, OPEN, IN = 2.05, 2.95, 3.75, 5.05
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
add(bell(2637, 2.4, 1.6) * .13, 1.42, .3); add(bell(3951, 1.8, 2.2) * .06, 1.45, .4)
# it flies into the lock
add(whoosh(1.25, 250, 3200, .85) * .75, LOCK - 1.15, -.2)
add(boom(38, 2.4) * 1.05, LOCK); add(clank() * .45, LOCK); add(click(.05, 900) * .7, LOCK)
# light runs along the gold; three rings turn like a clockwork
rise = t_(int(.95 * SR)); add(np.sin(2 * np.pi * np.cumsum(330 * 2 ** (rise * 1.7)) / SR) * env(len(rise), .5, .2) * .05, LOCK + .05)
add(whoosh(.9, 700, 4200, .5) * .4, LOCK + .02, .3)
for k in range(15): add(click(.022, 1500 + 90 * (k % 3)) * (.25 + .02 * k), LOCK + .12 + .66 * (k / 14) ** .8, (-.4, 0, .4)[k % 3])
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
add(whoosh(.7, 300, 1800, .5) * .45, IN + .1, -.5); add(whoosh(.8, 300, 1500, .5) * .35, IN + .75, .5)
for k, f in enumerate((1318.5, 1661.2, 1975.5, 2637)): add(bell(f, 2.2, 1.7) * .075, H - .55 + k * .07, -.3 + .2 * k)
'''
src = src[:a] + FILM + src[b:]
# Phone speakers play nothing under ~150 Hz: the hits get overtones and less sub, the music comes forward.
src = src.replace("return np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-tt * 2.6)", "ph = 2 * np.pi * np.cumsum(fr) / SR; return .5 * (np.sin(ph) + .55 * np.sin(2 * ph) + .4 * np.sin(4 * ph) * np.exp(-tt * 3)) * np.exp(-tt * 2.6)")
src = src.replace('* .07, H + 4.4)', '* .17, H + 4.4)')
src = src.replace('H = 5.85;', 'H = 7.6;').replace('[0, 1.2, 3.0, H,', '[0, .8, 5.2, H,')
exec(compile(src, 'ruby_sfx', 'exec'))
