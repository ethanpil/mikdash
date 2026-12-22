"""The beasts' bodies as one closed skin: trunk, neck, head and legs of a single solid, meshed finer at the head. The trunk is lofted through
measured sections (top line, belly line, breadth), so its outline is drawn, not guessed from blobs; shoulder, haunch and leg are
muscle and bone laid on it. Heights and stations are the rig's (src/people/rig.js), proportions those of the living animal."""
import numpy as np
from sdf import ell, cone, path, smin, smax, nets
from bakelib import smooth

V = lambda x, y, z: np.array([x, y, z], float)


def curve(z, zs, vs):
    """a smooth curve through the stations without overshoot (monotone cubic)"""
    zs, vs = np.asarray(zs, float), np.asarray(vs, float)
    h = np.diff(zs)
    d = np.diff(vs) / h
    m = np.zeros(len(zs))
    m[1:-1] = np.where(d[:-1] * d[1:] > 0, 2 * d[:-1] * d[1:] / np.where(d[:-1] + d[1:] == 0, 1, d[:-1] + d[1:]), 0)
    m[0], m[-1] = d[0], d[-1]
    i = np.clip(np.searchsorted(zs, z) - 1, 0, len(h) - 1)
    t = np.clip((z - zs[i]) / h[i], 0, 1)
    a, b = vs[i], vs[i + 1]
    return a * (1 + 2 * t) * (1 - t) ** 2 + b * t * t * (3 - 2 * t) + h[i] * (m[i] * t * (1 - t) ** 2 - m[i + 1] * t * t * (1 - t))


def loft(p, S, e=2.3, low=.10):
    """solid through sections S: (z, top, belly, half breadth); e: how square, low: how far below the middle it is widest"""
    S = np.asarray(S, float)
    z = np.clip(p[:, 2], S[0, 0], S[-1, 0])
    top, bot, w = (curve(z, S[:, 0], S[:, k]) for k in (1, 2, 3))
    hy = np.maximum((top - bot) / 2, 1e-3)
    y = (p[:, 1] - (top + bot) / 2) / hy
    x = np.abs(p[:, 0]) / np.maximum(w * (1 - low * np.clip(y, -1, 1)), 1e-3)
    r = (x ** e + np.abs(y) ** e) ** (1 / e)
    d = (r - 1) * np.minimum(w, hy)
    out = np.maximum(S[0, 0] - p[:, 2], p[:, 2] - S[-1, 0])
    return np.where(out > 0, np.maximum(d, 0) + out, d)


def axis(*runs):
    """grid lines: runs of (from, to, step), one after another"""
    a = [np.arange(lo, hi - st * .5, st) for lo, hi, st in runs]
    return np.concatenate(a + [[runs[-1][1]]]).astype(np.float32)


def mesh(f, ax, ay, az):
    """the zero level of f over an uneven grid, one closed surface"""
    D = np.empty((len(ax), len(ay), len(az)), np.float32)
    for k in range(0, len(az), 12):
        G = np.stack(np.meshgrid(ax, ay, az[k:k + 12], indexing='ij'), -1)
        D[:, :, k:k + 12] = f(G.reshape(-1, 3)).reshape(G.shape[:3])
    P, T = nets(np.clip(D, -1, 1), np.zeros(3), 1.0)
    return np.stack([np.interp(P[:, i], np.arange(len(a)), a) for i, a in enumerate((ax, ay, az))], 1), T


def foreleg(p, r, el, kn, fe, ho):
    """forearm, knee, cannon, fetlock, pastern of a cloven-hoofed beast; r: the cannon's radius; the joints' places"""
    el, kn, fe, ho = map(np.asarray, (el, kn, fe, ho))
    z, y = V(0, 0, 1), V(0, 1, 0)
    fl = ((1, 0, 0), .86)
    m = el * .5 + kn * .5
    d = path(p, [el, m + z * .2 * r, kn + y * 1.3 * r], [2.45 * r, 1.85 * r, 1.30 * r], .5 * r, fl)
    d = smin(d, ell(p, kn - z * .15 * r, (1.42 * r, 1.75 * r, 1.5 * r)), .6 * r)                      # the knee: broad, flat in front
    d = smin(d, ell(p, kn + V(0, .5, 1.25) * r, (.6 * r, 1.0 * r, .6 * r)), .5 * r)                  # the bone behind it
    a, b = kn - y * 1.3 * r, fe + y * 1.0 * r
    d = smin(d, path(p, [a, (a + b) / 2, b], [1.12 * r, .92 * r, 1.0 * r], 0), .5 * r)              # the cannon
    d = smin(d, path(p, [a + z * .95 * r, b + z * .85 * r], [.45 * r, .5 * r], 0), .4 * r)          # its tendons
    return foot(p, d, r, fe, ho)


def foot(p, d, r, fe, ho):
    y, z = V(0, 1, 0), V(0, 0, 1)
    d = smin(d, ell(p, fe, (1.38 * r, 1.25 * r, 1.42 * r)), .5 * r)                                    # the fetlock
    d = smin(d, cone(p, fe, ho, 1.0 * r, 1.30 * r), .5 * r)                                            # the pastern, sloping forward
    for sg in (-1, 1):
        d = smin(d, ell(p, fe + V(sg * .62, -.55, 1.15) * r, (.42 * r, .55 * r, .42 * r)), .2 * r)  # the dewclaws
    return d


def hindleg(p, r, st, ho_, fe, ho):
    """from the stifle: gaskin, hock with its point behind, cannon, fetlock, pastern"""
    st, ho_, fe, ho = map(np.asarray, (st, ho_, fe, ho))
    y, z = V(0, 1, 0), V(0, 0, 1)
    fl = ((1, 0, 0), .84)
    m = st * .45 + ho_ * .55 - z * .4 * r
    d = path(p, [st, m, ho_ + y * 1.3 * r - z * .1 * r], [3.0 * r, 1.95 * r, 1.30 * r], .6 * r, fl)
    pt = ho_ + V(0, 1.55, 1.30) * r
    d = smin(d, path(p, [st + V(0, .4, 2.6) * r, (st + pt) / 2 + z * 1.5 * r, pt], [1.1 * r, .55 * r, .55 * r], 0), .7 * r)      # the hamstring to the hock's point
    d = smin(d, ell(p, ho_, (1.35 * r, 1.9 * r, 1.6 * r)), .6 * r)
    d = smin(d, cone(p, pt, ho_ + V(0, .1, .8) * r, .62 * r, .8 * r), .4 * r)
    a, b = ho_ - y * 1.4 * r + z * .1 * r, fe + y * 1.0 * r
    d = smin(d, path(p, [a, (a + b) / 2, b], [1.22 * r, .98 * r, 1.05 * r], 0), .5 * r)
    d = smin(d, path(p, [a + z * 1.0 * r, b + z * .85 * r], [.5 * r, .5 * r], 0), .4 * r)
    return foot(p, d, r, fe, ho)


def drawn(B, L0):
    """the bodies are drawn for a rig L0 long; → (a place's station in the drawing, the drawing's station in the rig, the rig's joints in the
    drawing). Between the fore and the hind cannons the stations are spaced evenly, beyond them moved along unchanged"""
    L = B.d['L']
    a, b, A, C = -.40 * L, .52 * L, -.40 * L0, .52 * L0
    old = lambda z: np.where(z < a, z - a + A, np.where(z > b, z - b + C, A + (z - a) * (C - A) / (b - a)))
    new = lambda z: np.where(z < A, z - A + a, np.where(z > C, z - C + b, a + (z - A) * (b - a) / (C - A)))
    return old, new, {k: np.array([v[0], v[1], float(old(v[2]))]) for k, v in B.J.items()}


def bull_solid(B):
    from beasts import head_solid
    old, _, J = drawn(B, 1.5)
    head = head_solid(B, dict(face=.66, muzzle=.80, muzzle_h=.62, jaw=.14, w=1.06, stub=0, nostril=(2.0, .15)))
    S = [(-1.18, 1.185, .915, .085), (-1.08, 1.245, .840, .132), (-.95, 1.300, .745, .158), (-.80, 1.328, .650, .192), (-.68, 1.328, .598, .220),
         (-.50, 1.312, .560, .245), (-.28, 1.285, .548, .272), (0, 1.268, .562, .290), (.22, 1.266, .598, .284), (.40, 1.274, .665, .262),
         (.56, 1.278, .745, .248), (.68, 1.262, .840, .228), (.78, 1.222, .930, .175), (.85, 1.150, 1.010, .070)]

    def f(P):
        p = np.stack([np.abs(P[:, 0]), P[:, 1], old(P[:, 2])], 1)
        d = loft(p, S, 2.25, .12)
        # shoulder: the blade's slope, the point before the chest, the arm's mass down to the elbow
        d = smin(d, path(p, [V(.150, 1.13, -.46), V(.195, .98, -.60), V(.185, .88, -.70)], [.075, .100, .075], .05), .09)
        d = smin(d, path(p, [V(.190, .93, -.62), V(.195, .78, -.52)], [.095, .088], .04), .08)
        d = smin(d, ell(p, V(.02, .640, -.62), (.120, .086, .190)), .12)                                 # brisket
        # the dewlap: a thin fold from the throat to the brisket
        lap = path(p, [V(0, .885, -1.02), V(0, .765, -.93), V(0, .640, -.82), V(0, .565, -.70), V(0, .560, -.60)], [.040, .055, .062, .045, .020], .02, ((1, 0, 0), .24))
        d = smin(d, lap, .045)
        d = smin(d, cone(p, V(0, .640, .26), V(0, .580, .06), .050, .030), .12)                          # the sheath
        d = smin(d, foreleg(p, .0335, V(.190, .735, -.515), V(.180, .490, -.585), V(.180, .158, -.578), V(.180, .085, -.612)), .06)
        # haunch: rump, the round thigh behind, the stifle low in front
        d = smin(d, ell(p, V(.155, 1.035, .575), (.118, .195, .215)), .08)
        d = smin(d, path(p, [V(.130, 1.060, .720), V(.155, .890, .715), V(.180, .745, .690)], [.105, .100, .070], .05), .07)
        d = smin(d, path(p, [V(.165, .960, .560), V(.195, .800, .530)], [.130, .092], .05), .08)
        d = smin(d, hindleg(p, .0345, V(.195, .755, .560), V(.190, .482, .782), V(.190, .160, .748), V(.190, .085, .712)), .06)
        d = smin(d, ell(p, V(.190, 1.178, .405), (.045, .034, .075)), .11)                               # hooks
        d = smin(d, ell(p, V(.085, 1.150, .800), (.040, .040, .045)), .05)                               # pins
        # flank: hollow before the hip, below the loin
        d = smax(d, -ell(p, V(.315, 1.120, .300), (.055, .085, .110)), .06)
        d = smin(d, path(p, [V(0, 1.205, .740), V(0, 1.195, .835), V(0, 1.080, .886), V(0, .800, .895), V(0, .560, .885)], [.045, .036, .025, .017, .013], .02), .025)
        return smin(d, head(P), .05)
    return f


K = 1.0      # grid coarseness, for quick looks


def bull_mesh(B, k=None):
    k = k or K
    ax = np.concatenate([-axis((0, .16, .0052 * k), (.16, .38, .009 * k))[:0:-1], axis((0, .16, .0052 * k), (.16, .38, .009 * k))])
    return mesh(bull_solid(B), ax, axis((.040, .56, .0085 * k), (.56, 1.24, .0062 * k), (1.24, 1.40, .0085 * k)), axis((-1.58, -1.22, .0038 * k), (-1.22, -1.06, .0050 * k), (-1.06, .96, .0105 * k)))


def goat_solid(B):
    from beasts import head_solid
    old, _, J = drawn(B, .82)
    head = head_solid(B, dict(w=1.0, face=.50, muzzle=.56, muzzle_h=.52, roman=.06, stub=0))
    n1, n2, hd, tl = J['neck'], J['neck2'], J['head'], J['tail']
    S = [(-.445, .640, .490, .030), (-.40, .690, .415, .068), (-.33, .724, .378, .092), (-.22, .724, .366, .110), (-.05, .706, .368, .126), (.10, .702, .388, .128),
         (.22, .710, .430, .118), (.31, .710, .475, .108), (.385, .690, .520, .092), (.435, .645, .560, .040)]

    def f(P):
        p = np.stack([np.abs(P[:, 0]), P[:, 1], old(P[:, 2])], 1)
        d = loft(p, S, 2.15, .16)
        d = smin(d, path(p, [V(.060, .660, -.270), V(.080, .560, -.325), V(.070, .510, -.360)], [.036, .044, .034], .03), .06)
        d = smin(d, path(p, [V(.088, .530, -.335), V(.088, .435, -.290)], [.048, .042], .02), .04)
        d = smin(d, path(p, [V(0, .560, -.330), n1 + V(0, -.018, .010), n2 + V(0, -.014, .010), hd + V(0, -.020, .022)], [.105, .072, .056, .046], .03, ((1, 0, 0), .78)), .05)
        d = smin(d, foreleg(p, .0118, V(.086, .405, -.290), V(.080, .272, -.326), V(.080, .083, -.320), V(.080, .044, -.336)), .03)
        d = smin(d, ell(p, V(.070, .585, .320), (.062, .105, .110)), .05)
        d = smin(d, path(p, [V(.055, .590, .400), V(.075, .480, .395), V(.085, .405, .385)], [.048, .046, .028], .03), .04)
        d = smin(d, path(p, [V(.078, .530, .310), V(.090, .435, .290)], [.062, .040], .03), .04)
        d = smin(d, hindleg(p, .0122, V(.090, .415, .305), V(.084, .262, .428), V(.084, .083, .404), V(.084, .044, .388)), .03)
        d = smin(d, ell(p, V(.072, .682, .250), (.018, .016, .034)), .05)
        d = smin(d, path(p, [tl + V(0, .004, -.02), tl + V(0, .045, .024), tl + V(0, .088, .030)], [.026, .018, .007], .012, ((1, 0, 0), 1.3)), .02)       # the short tail, carried up
        return smin(d, head(P), .025)
    return f


def goat_mesh(B, k=None, more=None):
    k = k or K
    ax = np.concatenate([-axis((0, .09, .0026 * k), (.09, .20, .0040 * k))[:0:-1], axis((0, .09, .0026 * k), (.09, .20, .0040 * k))])
    g = goat_solid(B)
    return mesh(g if more is None else (lambda P: more(P, g(P))), ax, axis((.018, .30, .0038 * k), (.30, .98, .0036 * k)), axis((-.88, -.52, .0022 * k), (-.52, .54, .0046 * k)))


# ------------------------------------------------------------------------------------------------- the hides, dressed
def weights(B, P, elbow, knee):
    """the skin's bones: the trunk's by nearness, each leg its own below the elbow and the stifle, the head and jaw, the tail"""
    J, d = B.J, B.d
    y = P[:, 1]
    W = B.env(P, dict(pelvis=1, spine=1, chest=1, neck=1, neck2=.9, head=.5, fl_up=.22, fr_up=.22, hl_up=.27, hr_up=.27), 3.4)
    s = d['H'] / 1.3
    for lg in ('fl', 'fr', 'hl', 'hr'):
        fr, sd = lg[0] == 'f', -1 if lg[1] == 'l' else 1
        up, lo = J[f'{lg}_up'], J[f'{lg}_lo']
        e = elbow if fr else knee
        side = smooth(.05 * s, .11 * s, P[:, 0] * sd)
        near = smooth(.34 * s, .20 * s, np.abs(P[:, 2] - (up[2] * .5 + lo[2] * .5)))
        k = np.maximum(smooth(up[1] + .02 * s, e, y) * .92 * near, smooth(e, e - .10 * s, y) * smooth(.50 * s, .36 * s, np.abs(P[:, 2] - lo[2]))) * side
        WL = B.env(P, {('chest' if fr else 'pelvis'): .6, f'{lg}_up': 1, f'{lg}_lo': 1, f'{lg}_ft': 1}, 5)
        W = W * (1 - k[:, None]) + WL * k[:, None]
    from beasts import head_weights
    WH, (t, v), nk = head_weights(B, P)
    h = (1 - nk[:, 0]) * smooth(-2.4, -1.6, v)
    W = W * (1 - h[:, None]) + WH * h[:, None]
    return W, h


def bull(rig, name):
    """a young bull (par): level back, deep chest, a thin dewlap, tucked flank; the tail to the hock with its switch"""
    from beasts import Beast, lids, CLS, PAT, fittings, head_tone
    from bakelib import vnormals, smooth_field, fbm, ao, unit
    B = Beast(rig, 'bull', name)
    nz = drawn(B, 1.5)[1]
    o = dict(hide=1, feet={f'{a}{b}': (sg * x, float(nz(z)), 2.2) for a, x, z in (('f', .180, -.618), ('h', .190, .706)) for b, sg in (('l', -1), ('r', 1))},
             horns='bull', ear=(.102, .064, .30, 1.15), eye=[.045, .022, .010], scrotum=1.35, muz=[.80, .77, .72])
    P, T = bull_mesh(B)
    P = lids(B, P, T)
    old, new, J = drawn(B, 1.5)
    n = vnormals(P, T)
    y, z = P[:, 1], old(P[:, 2])      # (stations as drawn)
    W, h = weights(B, P, .74, .76)
    tl = J['tail']
    # ribs under the hide, the folds of neck and dewlap, the coat's own slight unevenness
    rib = np.sin(z * 58 - 5 * y) * smooth(-.30, -.10, z) * smooth(.34, .14, z) * smooth(.62, .74, y) * smooth(1.12, .98, y)
    fold = np.sin(z * 75 + 18 * y + 3 * fbm(P * 7, 3, 2)) * smooth(-.70, -.80, z) * smooth(-1.12, -1.0, z) * smooth(1.10, .90, y)
    P2 = P + n * (.0006 * rib + .0022 * fold + .0022 * (fbm(P * 16, 5, 3) - .5) * (1 - h))[:, None]
    occ = ao(P2, T, dist=.20, samples=48)
    c = np.ones((len(P), 3)) * (.42 + .62 * occ)[:, None]
    tone = head_tone(B, o, P)
    c *= 1 + (tone - 1) * h[:, None]
    c *= (.80 + .28 * smooth(.55, 1.15, y))[:, None]
    dark = np.clip(.42 * smooth(-.60, -.95, z) + .55 * smooth(.62, .40, y), 0, 1)                       # neck, head and legs darker
    c *= 1 - dark[:, None] * [.42, .46, .50]
    c *= (.90 + .20 * fbm(P * 8, 41, 3))[:, None]
    du = smooth(.34, .06, y)[:, None] * .30                                                             # dust on the lower legs
    c = c * (1 - du) + c * [1.7, 1.6, 1.4] * du
    # the tail
    k = smooth(tl[2] + .045, tl[2] + .085, z)[:, None] * smooth(.50, .56, y)[:, None]
    t = smooth(tl[1] - .06, J['tail2'][1] - .16, y)[:, None]
    W = W * (1 - k) + (B.one(P, tail=1) * (1 - t) + B.one(P, tail2=1) * t) * k
    B.add('hide', P2, T, W, CLS['GA'], PAT['COAT'], .72, c, scale=.20, fine=.45 * h)
    q = B.J['tail'] + V(0, -.70, .108)
    from beasts import mesh as solid
    P, T = solid(lambda p: path(p, [q + V(0, .16, 0), q + V(0, .04, 0), q + V(0, -.10, .004), q + V(0, -.18, .012)], [.014, .032, .030, .005], .02), q - V(.07, .24, .07), q + V(.07, .20, .07), .006)
    P = P + vnormals(P, T) * (.012 * (fbm(P * [90, 8, 90], 3, 2) - .5))[:, None]
    B.add('switch', P, T, B.one(P, tail2=1), CLS['GB'], PAT['COAT'], .6, np.ones((len(P), 3)) * (.35 + .4 * fbm(P * [120, 8, 120], 8, 2))[:, None], scale=(.10, .3))
    fittings(B, o)
    c = B.hp(0, .05, .66)                                                                                # the curls between the horns
    P, T = solid(lambda p: ell(p, c, [.074, .034, .058]), c - .11, c + .11, .006)
    P = P + vnormals(P, T) * (.012 * (fbm(P * 55, 3, 2) - .5))[:, None]
    B.add('poll', P, T, B.one(P, head=1), CLS['GA'], PAT['COAT'], .8, np.ones((len(P), 3)) * (.45 + .4 * fbm(P * 55, 3, 2))[:, None], scale=.12)
    return B


def goat(rig, name):
    """the goat of the land: lean, high-withered; one coat, short on face and legs, long on neck, flanks and belly, where it hangs in
    locks; lop ears, a beard, horns swept back"""
    from beasts import Beast, lids, CLS, PAT, fittings, head_tone
    from bakelib import vnormals, smooth_field, fbm, ao
    B = Beast(rig, 'goat', name)
    nz = drawn(B, .82)[1]
    o = dict(hide=1, feet={f'{a}{b}': (sg * x, float(nz(z)), .84) for a, x, z in (('f', .080, -.336), ('h', .084, .388)) for b, sg in (('l', -1), ('r', 1))},
             horns='goat', ear=(.155, .062, .95, .25), ear_x=.50, eye=[.30, .19, .05], scrotum=.85, muz=[.35, .35, .35])
    P, T = goat_mesh(B)
    P = lids(B, P, T)
    old, new, J = drawn(B, .82)
    n = vnormals(P, T)
    y, z = P[:, 1], old(P[:, 2])      # (stations as drawn)
    W, h = weights(B, P, .415, .42)
    tl = J['tail']
    # hair length: short on the head and below the elbow and stifle, growing evenly up the neck, flanks and thighs, longest along the belly
    ln = smooth(.33, .50, y) * smooth(1.0, .35, h) * smooth(tl[2] + .02, tl[2] - .03, z)
    trunk = smooth(.105, .075, np.abs(P[:, 0])) * smooth(-.36, -.28, z) * smooth(.30, .22, z)
    ln = np.maximum(ln, trunk * smooth(.345, .37, y))
    side = ln * smooth(.85, .20, n[:, 1])
    w = P + .012 * np.stack([fbm(P * 20, 71 + i, 2) - .5 for i in range(3)], -1)
    lk = fbm(w * [46, 7, 46], 7, 2)
    st = fbm(w * [110, 13, 110], 5, 2)
    f = P + n * (.0015 * ln + ln * .0022 * (st - .5) + side * (.0060 * (lk - .4) + .0030 * (st - .4)))[:, None]
    # the belly's hair hangs, a little ragged, never as a hem
    f[:, 1] -= trunk * smooth(.1, -.7, n[:, 1]) * (.006 + .040 * np.clip(lk - .30, 0, 1) + .012 * st)
    P2 = f + .3 * (smooth_field(f, T, 1, .5) - f)
    occ = ao(P2, T, dist=.08, samples=48)
    c = np.ones((len(P), 3)) * (.42 + .62 * occ)[:, None]
    c *= 1 + (head_tone(B, o, P) - 1) * h[:, None]
    c *= (1 - side * .30 * (1 - smooth(.35, .62, .5 * st + .5 * lk)))[:, None]
    c *= (.84 + .28 * smooth(.35, .68, y))[:, None]
    c *= (1 + ln * (.55 * (st - .5) + .35 * (lk - .5)))[:, None]                                       # hair over hair, the back's too
    c *= 1 + (smooth(.45, .25, y) * .30)[:, None] * [1.0, .85, .65]                                     # sun-browned, dusty below
    k = (smooth(tl[2] - .01, tl[2] + .025, z) * smooth(tl[1] - .03, tl[1] + .01, y))[:, None]
    W = W * (1 - k) + B.one(P, tail=1) * k
    B.add('hide', P2, T, W, CLS['GA'], PAT['COAT'], .86, c, scale=(.24, .52), fine=.40 * h)
    fittings(B, o)
    from beasts import mesh as solid
    c = B.hp(0, .80, -.78)
    b = lambda x, y_, z_: c + V(x, y_, z_)
    P, T = solid(lambda p: path(p, [b(0, .02, 0), b(0, -.03, .008), b(0, -.080, .020), b(0, -.115, .032)], [.014, .015, .009, .002], .01, ((1, 0, 0), .60)), b(-.03, -.15, -.04), b(.03, .05, .08), .0022)
    P = P + vnormals(P, T) * (.004 * (fbm(P * [180, 14, 180], 3, 2) - .5))[:, None]
    B.add('beard', P, T, B.one(P, jaw=.7, head=.3), CLS['GA'], PAT['COAT'], .62, np.ones((len(P), 3)) * (.60 + .5 * fbm(P * [220, 14, 220], 8, 2))[:, None], scale=(.10, .2))
    return B


def lamb(rig, name):
    from beasts import sheep
    return sheep(rig, name, h=.0045 * K)
