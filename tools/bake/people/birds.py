"""The birds of the offerings (Vayikra 1:14): the young pigeon, blue-grey with two wing bars, and the turtledove, smaller, with rufous
scalloped wings and the striped patch on its neck. Modelled as solids (sdf.py) on the bird rig; the plumage is painted into a small tile
of the skin atlas, seen from the side (z along the bird, y up), the left and the right alike."""
import numpy as np
from sdf import ell, cone, path, smin, smax
from bakelib import unit, vnormals, fbm, smooth
from beasts import mesh, eye, CLS, PAT

TILE = dict(pigeon=(0, .75, .25, .125), turtledove=(.25, .75, .25, .125))
BODY, WING = (0, 0, 290, 196, .00075), (292, 0, 220, 92, .00093)      # the tile's two charts: x, y, w, h in texels, metres a texel
AT = dict(body=(-.117, .046), wing=(-.056, .058))                     # (z, y) of each chart's corner
lin = lambda h: ((np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255 + .055) / 1.055) ** 2.4
GA = dict(pigeon=lin('#8f97a3'), turtledove=lin('#b39484'))           # the palette's colour, which the texture multiplies (roles.js)


def tilt(a):
    c, s = np.cos(a), np.sin(a)
    return [[1, 0, 0], [0, c, s], [0, -s, c]]


def scale_rows(z, y, dz, dy):
    """overlapping feathers, tips to the tail: (0 root … 1 tip, distance from the shaft 0…1, a number of its own)"""
    r = np.floor(y / dy)
    u = z / dz + .5 * (r % 2)
    i = np.floor(u)
    s, a = u - i, np.abs(y / dy - r - .5) * 2
    e = np.abs(np.sin(i * 12.9898 + r * 78.233) * 43758.5453) % 1
    return s + .42 * a * a, a, e


def plumage(kind):
    """(colour ratio, normal + roughness) of the tile"""
    W, H = 512, 256
    rgb = np.tile(GA[kind] * .9, (H, W, 1))
    hgt = np.zeros((H, W))
    mix = lambda c, col, k: c + (np.array(col) - c) * np.clip(k, 0, 1)[..., None]
    pig = kind == 'pigeon'
    for name, (x0, y0, w, h, m) in dict(body=BODY, wing=WING).items():
        j, i = np.mgrid[0:h, 0:w]
        z, y = AT[name][0] + (i + .5) * m, AT[name][1] + (j + .5) * m
        n = fbm(np.stack([z.ravel() * 160, y.ravel() * 240, 0 * z.ravel()], 1), 3, 3).reshape(z.shape)
        if name == 'body':
            head = smooth(.140, .153, y - .15 * (z + .08))
            neck = smooth(.108, .122, y + .55 * (z + .06)) * smooth(-.028, -.045, z)
            belly = smooth(.092, .066, y - .12 * z)
            if pig:
                c = mix(np.tile([.27, .295, .345], z.shape + (1,)), [.31, .335, .375], belly)
                k = .5 + .5 * np.sin((y - .45 * z) * 330 + 5 * n)
                c = mix(c, [.060, .150, .105], neck * (.45 + .55 * k))
                c = mix(c, [.150, .092, .135], neck * (1 - k) * .8)
                c = mix(c, [.095, .108, .140], head)
                c = mix(c, [.55, .56, .57], smooth(.040, .055, z) * smooth(.105, .112, y))          # the pale rump
            else:
                c = mix(np.tile([.235, .175, .135], z.shape + (1,)), [.60, .54, .455], belly)
                c = mix(c, [.43, .255, .215], smooth(-.02, -.045, z) * (1 - head) * smooth(.062, .078, y))
                c = mix(c, [.235, .250, .285], head)
                # the patch on the neck's side: black feathers with white edges
                p = smooth(.0125, .0095, np.hypot(z + .056, (y - .131) * 1.05))
                s = .5 + .5 * np.sin(((y - .131) + .5 * (z + .056)) * 1250)
                c = mix(c, [.015, .015, .018], p)
                c = mix(c, [.70, .70, .70], p * smooth(.62, .85, s))
            s, a, e = scale_rows(z, y, .0068, .0062)
            k = .5 * (1 - head)
        else:
            s, a, e = scale_rows(z, y + .1 * z, .0135, .0118)
            prim = smooth(.052, .062, z + .25 * (y - .10))
            if pig:
                c = np.tile([.33, .355, .40], z.shape + (1,))
                for b in (.018, .043):                                                                   # the two bars
                    c = mix(c, [.040, .042, .052], smooth(.0062, .0042, np.abs(z - b + .35 * (y - .10))))
                c = mix(c, [.085, .088, .100], prim)
            else:
                c = np.tile([.40, .195, .085], z.shape + (1,))
                mid = smooth(.80, .55, s) * smooth(.95, .6, a)
                c = mix(c, [.030, .024, .021], mid * (.75 + .25 * e))
                c = mix(c, [.26, .27, .30], smooth(.094, .084, y) * (1 - prim) * .8)                   # the blue-grey lower coverts
                c = mix(c, [.085, .074, .068], prim)
            # the flight feathers lie along the wing, each with a paler edge
            q = (y + .16 * z) / .0052
            line = np.abs(q - np.floor(q) - .5) * 2
            c = c * (1 + prim * (.75 * smooth(.72, .95, line) - .12))[..., None]
            k = 1 - prim
            hgt[y0:y0 + h, x0:x0 + w] += prim * (1 - line ** 2) * .5
        tip = smooth(.80, 1.0, s) * smooth(1.15, 1.0, s)
        c = c * ((1 + .20 * tip * k - .16 * smooth(.25, .0, s) * k) * (.90 + .2 * n))[..., None]
        hgt[y0:y0 + h, x0:x0 + w] += k * np.clip(s, 0, 1) * (1 - .3 * a)
        rgb[y0:y0 + h, x0:x0 + w] = c
    gx, gy = np.gradient(hgt, axis=1), np.gradient(hgt, axis=0)
    r = np.clip(rgb / GA[kind] * .5, 0, 1) ** (1 / 2.2)
    q = lambda g: .5 - np.clip(g * 1.1, -.55, .55) * .5
    return np.concatenate([r, np.zeros((H, W, 1))], -1), np.stack([q(gx), q(gy), np.full((H, W), .60)], -1)


def uv_of(P, name, kind):
    x0, y0, w, h, m = dict(body=BODY, wing=WING)[name]
    u = x0 + np.clip((P[:, 2] - AT[name][0]) / m, 1, w - 1)
    v = y0 + np.clip((P[:, 1] - AT[name][1]) / m, 1, h - 1)
    r = TILE[kind]
    return np.stack([r[0] + u / 512 * r[2], r[1] + v / 256 * r[3]], 1)


def env(B, p, segs, power=4):
    """weights by the distance to each bone's stretch: {bone: (from, to, strength)}"""
    w = np.zeros((len(p), len(B.names)))
    for n, (a, b, k) in segs.items():
        a, b = np.array(a, float), np.array(b, float)
        t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
        w[:, B.names.index(n)] += k / (np.linalg.norm(p - a - t[:, None] * (b - a), axis=1) + .006) ** power
    return w / w.sum(1, keepdims=True)


def bird(B, kind):
    pig = kind == 'pigeon'
    s = 1.0 if pig else .90
    J = B.J
    T = tilt(-.24)

    def solid(P):
        p = np.stack([np.sqrt(P[:, 0] ** 2 + 1e-6), P[:, 1], P[:, 2]], 1)
        d = ell(p, (0, .088, .002), (.0345 * s, .037 * s, .066), T)
        d = smin(d, ell(p, (0, .096, -.034), (.0315 * s, .034 * s, .032)), .02)                       # the full breast
        d = smin(d, cone(p, (0, .092, .040), (0, .093, .088), .021 * s, .008, ((1, 0, 0), 1.15)), .025)      # the rump
        d = smin(d, path(p, [(0, .112, -.050), (0, .134, -.062), (0, .160, -.071)], [.0255 * s, .0180 * s, .0135 * s], .01), .016)
        d = smin(d, ell(p, (0, .1700, -.0775), (.0142 * s, .0150 * s, .0185)), .006)                 # the head
        d = smin(d, cone(p, (0, .1665, -.088), (0, .1645, -.097), .0085 * s, .0045 * s), .006)
        return d

    P, tri = mesh(solid, (-.045, .040, -.112), (.045, .192, .105), .0022)
    P, tri = np.array(P), np.array(tri)
    W = env(B, P, dict(body=((0, .085, -.02), (0, .088, .06), 1), neck=((0, .122, -.057), (0, .150, -.068), .8), head=((0, .166, -.074), (0, .172, -.086), .9), tail=((0, .092, .078), (0, .092, .12), .8)))
    B.add('body', P, tri, W, CLS['GA'], 43, .62, None, uv_of(P, 'body', kind), flat=0)

    end = .138 if pig else .124
    for sg, sd in ((-1, 'l'), (1, 'r')):
        def wing(P):
            p = P * [sg, 1, 1]
            d = ell(p, (.0275 * s, .101, .006), (.0095, .0265 * s, .056), tilt(.10))
            d = smin(d, ell(p, (.0290 * s, .103, -.028), (.0090, .0190 * s, .022)), .012)            # the wing's bend
            n = unit(np.array([1, .25, .22]))
            d = smin(d, cone(p, (.0225 * s, .1015, .040), (.0065, .0985, end), .0175 * s, .0038, (n, .24)), .012)     # the primaries, crossed over the tail
            return d
        P, tri = mesh(wing, (-.045, .060, -.058), (.045, .136, end + .012), .0019)
        P, tri = np.array(P), np.array(tri)
        a, b = J[f'wing_{sd}'], J[f'wing_{sd}2']
        k = smooth(a[2] + .01, b[2] + .03, P[:, 2])
        W = B.one(P, **{f'wing_{sd}': 1 - k + 1e-6, f'wing_{sd}2': k})
        B.add('wing', P, tri, W, CLS['GA'], 43, .60, None, uv_of(P, 'wing', kind), flat=0)
        # the eye, in a pale (the dove's: red) ring of bare skin
        c = np.array([sg * .0118 * s, .1722, -.0832])
        out = unit(np.array([sg * .95, .10, -.28]))
        P, t, U, N = eye(B, c, .0034, out, 10)
        B.add('eye', P, t, B.one(P, head=1), CLS['FIX'], PAT['AEYE'], .05, np.tile([.50, .14, .015] if pig else [.42, .16, .02], (len(P), 1)), U + [4, 0], N)
        n, m = 12, 2
        x, y = unit(np.cross([0, 1, 0], out)), None
        y = np.cross(out, x)
        R = [c + (x * np.cos(q) + y * np.sin(q)) * r + out * o for r, o in ((.0030, .0022), (.0042, .0016), (.0050, -.0002)) for q in np.arange(n) / n * 2 * np.pi]
        t = [f for j in range(m) for i in range(n) for a_, b_, c_, d_ in [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + i, (j + 1) * n + (i + 1) % n)] for f in ((a_, c_, b_), (b_, c_, d_))]
        R, t = np.array(R), np.array(t)
        t = t if (vnormals(R, t) @ out).mean() > 0 else t[:, ::-1]
        B.add('ring', R, t, B.one(R, head=1), CLS['FIX'], 1, .6, np.tile([.33, .31, .30] if pig else [.36, .075, .055], (len(R), 1)), R[:, :2] * 0)
        # the legs: feathered thighs, scaled red shanks, three toes before and one behind
        q = J[f'leg_{sd}']
        f = lambda P: smin(cone(P, q + [0, .010, .006], q + [0, -.022, .002], .0105 * s, .0040), cone(P, q + [0, -.014, .003], (q[0], .006, q[2] - .004), .0030, .0026), .003)
        P, t = mesh(f, q - [.014, .058, .014], q + [.014, .024, .020], .0015)
        P, t = np.array(P), np.array(t)
        k = smooth(.030, .036, P[:, 1])[:, None]
        B.add('leg', P, t, B.one(P, **{f'leg_{sd}': 1}), CLS['FIX'], 1, .6, np.array([.36, .085, .075]) * (1 - k) + np.array([.30, .32, .36] if pig else [.55, .49, .42]) * k, P[:, :2] * 0)
        o = np.array([q[0], .004, q[2] - .004])
        def foot(P):
            d = None
            for a_, l in ((-.55, .019), (0, .023), (.55, .019), (np.pi, .012)):
                e = path(P, [o, o + np.array([np.sin(a_), 0, -np.cos(a_)]) * l * .75 + [0, .0004, 0], o + np.array([np.sin(a_), 0, -np.cos(a_)]) * l + [0, -.0014, 0]], [.0026, .0020, .0008])
                d = e if d is None else smin(d, e, .0015)
            return d
        P, t = mesh(foot, o - [.018, .005, .028], o + [.018, .005, .018], .0011)
        P, t = np.array(P), np.array(t)
        B.add('foot', P, t, B.one(P, **{f'leg_{sd}': 1}), CLS['FIX'], 1, .6, np.tile([.36, .085, .075], (len(P), 1)), P[:, :2] * 0)

    # the tail: a shallow fan, the pigeon's with a dark band at its end, the dove's dark with white tips
    L, wa, wb = (.092, .014, .029) if pig else (.094, .012, .030)
    nu, nv = 10, 9
    P, col = [], []
    for sd in (1, -1):
        for j in range(nv + 1):
            for i in range(nu + 1):
                u, v = i / nu * 2 - 1, j / nv
                P.append([u * (wa + (wb - wa) * v), .0925 - .004 * u * u + sd * .0016 * (1 - .6 * v) * (1 - u ** 4), .078 + L * v * (1 - (.03 if pig else .10) * u * u)])
                e = 1 + .25 * (abs((u * 5.5) % 1 - .5) > .38)
                if pig:
                    c = np.array([.27, .295, .345]) + (np.array([.045, .048, .058]) - [.27, .295, .345]) * smooth(.62, .70, np.array(v)) + np.array([.12] * 3) * smooth(.93, .97, np.array(v))
                else:
                    c = np.array([.13, .10, .085]) * (1 if sd > 0 else .5); c = c + (np.array([.66, .65, .62]) - c) * smooth(.80 + .12 * (1 - abs(u)), .86 + .12 * (1 - abs(u)), np.array(v))
                col.append(c * e / 1.05)
    g = lambda i, j: j * (nu + 1) + i
    t = [f for j in range(nv) for i in range(nu) for f in ((g(i, j), g(i, j + 1), g(i + 1, j)), (g(i + 1, j), g(i, j + 1), g(i + 1, j + 1)))]
    k = (nu + 1) * (nv + 1)
    t += [(a + k, c + k, b + k) for a, b, c in t]
    ed = [(g(i, nv), g(i + 1, nv)) for i in range(nu)] + [(g(nu, j + 1), g(nu, j)) for j in range(nv)] + [(g(0, j), g(0, j + 1)) for j in range(nv)]
    t += [f for a, b in ed for f in ((a, a + k, b), (b, a + k, b + k))]
    P, t = np.array(P), np.array(t)
    B.add('tail', P, t, B.one(P, tail=1), CLS['FIX'], 1, .65, np.array(col), P[:, :2] * 0)
    # the bill, with the pigeon's white cere over its root
    f = lambda P: smin(path(P, [(0, .1665, -.0935), (0, .1650, -.103), (0, .1605, -.1125)], [.0042 * s, .0032 * s, .0010]), path(P, [(0, .1635, -.0935), (0, .1605, -.1095)], [.0030 * s, .0009]), .0008)
    P, t = mesh(f, (-.008, .154, -.117), (.008, .174, -.086), .0010)
    P, t = np.array(P), np.array(t)
    B.add('bill', P, t, B.one(P, head=1), CLS['FIX'], 1, .45, np.tile([.045, .040, .042], (len(P), 1)), P[:, :2] * 0)
    if pig:
        f = lambda P: ell(np.stack([np.sqrt(P[:, 0] ** 2 + 4e-7), P[:, 1], P[:, 2]], 1), (.0018, .1700, -.0955), (.0024, .0018, .0042))
        P, t = mesh(f, (-.006, .165, -.102), (.006, .174, -.089), .0008)
        P, t = np.array(P), np.array(t)
        B.add('cere', P, t, B.one(P, head=1), CLS['FIX'], 1, .75, np.tile([.62, .60, .57], (len(P), 1)), P[:, :2] * 0)
