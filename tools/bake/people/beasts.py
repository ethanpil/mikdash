"""The offerings' animals, modelled as solids (sdf.py) on the figures' quadruped rigs: anatomy first (skull wedge, jaw, eye
sockets, neck, barrel, shoulder and haunch, knees and hocks, cloven hooves, the fat tail), then the fleece's locks as relief.

A part's colour is a ratio on its palette colour (material.js pPalette): class GA the body's wool or coat, GB the face and legs.
"""
import numpy as np
import hide
from sdf import grid, ell, cone, path, smin, smax, nets
from bakelib import unit, vnormals, smooth_field, noise3, fbm, smooth, ao

CLS = dict(FIX=0, SKIN=1, HAIR=2, GA=3, GB=4, STRIPE=5)
PAT = dict(FLEECE=45, COAT=46, AEYE=27, HORN=12, MUZZLE=36)
# which rig bone's segment ends at which joint (builder.js boneSegments)
END = {'root': 'pelvis', 'pelvis': 'spine', 'spine': 'chest', 'chest': 'neck', 'neck': 'neck2', 'neck2': 'head', 'tail': 'tail2'}
for s in ('fl', 'fr', 'hl', 'hr'):
    END.update({f'{s}_up': f'{s}_lo', f'{s}_lo': f'{s}_ft'})


class Beast:
    def __init__(self, rig, kind, name):
        self.rig_name = name
        self.d, self.kind = rig['dims'], kind
        self.names, self.par = rig['names'], rig['parent']
        self.J = {n: np.array(q) for n, q in zip(rig['names'], rig['rest'])}
        d = self.d
        H = d['H']
        pitch = {'bull': -1.0, 'goat': -0.75}.get(kind, -0.88)
        self.fwd = np.array([0, np.sin(pitch), -np.cos(pitch)])
        self.up = np.array([0, np.cos(pitch), np.sin(pitch)])
        self.hw = .142 if kind == 'bull' else .055 * H / .66 if kind == 'sheep' else .05
        self.P0 = self.J['head'] + self.up * self.hw * .25 - self.fwd * self.hw * .55
        self.len = d['head'] * (.93 if kind == 'bull' else .95 if kind == 'sheep' else 1.0)
        self.parts = []

    def env(self, p, bones, power=4):
        w = np.zeros((len(p), len(self.names)))
        for n, k in bones.items():
            i = self.names.index(n)
            a = self.J[n]
            if n in END:
                b = self.J[END[n]]
            else:
                e = a - self.J[self.names[self.par[i]]]
                b = a + e / max(np.linalg.norm(e), 1e-6) * (.18 if n == 'head' else .06)
            ab = b - a
            t = np.clip((p - a) @ ab / (ab @ ab), 0, 1)
            w[:, i] = np.asarray(k) / (np.linalg.norm(p - a - t[:, None] * ab, axis=1) + .012) ** power
        return w / w.sum(1, keepdims=True)

    def one(self, p, **b):
        w = np.zeros((len(p), len(self.names)))
        for n, k in b.items():
            w[:, self.names.index(n)] = k
        return w / w.sum(1, keepdims=True)

    def hp(self, x, t, v):
        """head frame → space: x and v in half-widths, t along the head 0 poll … 1 lips"""
        return self.P0 + np.array([x * self.hw, 0, 0]) + self.fwd * t * self.len + self.up * v * self.hw

    def add(self, name, P, tri, W, cls, pat, rough, col=None, uv=None, n=None, scale=None, **m):
        n = vnormals(P, tri) if n is None else n
        if uv is None:
            P, tri, W, n, col, uv, at = planar(P, tri, W, n, col, scale)
            if 'fine' in m:
                m['fine'] = m['fine'][at]
        self.parts.append(dict(name=name, p=P, tri=tri, W=W, n=n, uv=uv, cls=cls, pat=pat, rough=rough, col=np.ones((len(P), 3)) if col is None else col, **m))


def planar(P, tri, W, n, col, scale):
    """texture coordinates in tiles: every face laid on the axis plane it faces most, its hair running down or back"""
    sn = unit(smooth_field(n, tri, 12, .5))
    fn = unit(sn[tri].sum(1))
    # sides are preferred, so a flank is one chart from the back to the belly
    s = np.abs(fn) * [1.35, 1, 1]
    ax = s.argmax(1) * 2 + (np.take_along_axis(fn, s.argmax(1)[:, None], 1)[:, 0] > 0)
    # majority over neighbouring faces, so the charts' borders are clean
    for _ in range(4):
        v = np.zeros((len(P), 6))
        for c in range(3):
            np.add.at(v, (tri[:, c], ax), 1)
        ax = v[tri].sum(1).argmax(1)
    k = np.concatenate([tri.reshape(-1, 1), np.repeat(ax, 3)[:, None]], 1)
    uq, inv = np.unique(k, axis=0, return_inverse=True)
    i, a = uq[:, 0], uq[:, 1]
    q = P[i]
    u = np.where(a // 2 == 0, q[:, 2] * np.where(a % 2, 1, -1), q[:, 0])
    w = np.where(a // 2 == 1, q[:, 2], -q[:, 1])
    uv = np.stack([u, w], 1) / np.array(scale) + a[:, None] * [.37, .61]
    return q, inv.reshape(-1, 3), W[i], n[i], None if col is None else col[i], uv - np.floor(uv.min(0)), i


def mesh(f, lo, hi, h, chunk=None):
    G, o, h = grid(lo, hi, h)
    V = f(G.reshape(-1, 3)).reshape(G.shape[:3])
    V = np.maximum(V, -1)
    return nets(V, o, h)


def tufts(p, f, seed=0):
    """soft round tufts of wool: overlapping domes without creases between them, 0…1 (f: tufts a metre)"""
    from bakelib import _h
    q = p * f
    c = np.floor(q).astype(np.int64)
    a = np.zeros(len(p))
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                i = c + [dx, dy, dz]
                j = np.stack([_h(i[:, 0], i[:, 1], i[:, 2], seed + 11 + k) for k in range(4)], -1)
                r2 = (((i + .1 + .8 * j[:, :3]) - q) ** 2).sum(1)
                a = np.maximum(a, (.75 + .25 * j[:, 3]) * np.exp(-r2 * 2.2))
    return a


# --------------------------------------------------------------------------------------------------------- sheep
def lids(B, P, tri):
    """the lids' thin edges eased: at the mesh's step they came out toothed"""
    from bakelib import smooth_field
    r = np.minimum(*[np.linalg.norm(P - B.hp(sg * .620, .325, .19), axis=1) for sg in (-1, 1)]) / B.hw
    return P + (smooth_field(P, tri, 8, .5) - P) * smooth(.40, .31, r)[:, None]


def head_solid(B, o):
    """the skull, jaw and soft parts of a sheep's or goat's head in the head frame's half-widths; o: proportions"""
    hw, L = B.hw, B.len
    M = np.stack([[1, 0, 0], B.fwd, B.up])
    lt = L / hw                                             # the head's length in half-widths
    w, fw, mw, mh = o.get('w', 1), o.get('face', .44), o.get('muzzle', .47), o.get('muzzle_h', .47)
    rom, jaw = o.get('roman', 0), o.get('jaw', 0)

    # the eye's ball (fittings() puts it there) and its axes in the head's frame: out, along the head, up
    ec = np.array([.620, .325 * lt, .19])
    ea = unit(M @ unit(np.array([.92, .16, -.32])))
    eh = unit(np.array([0, 1, 0]) - ea * ea[1])
    ev = np.cross(ea, eh)
    ev = ev * np.sign(ev[2])

    def f(P):
        q = ((P - B.P0) @ M.T) / hw
        x = np.sqrt(q[:, 0] ** 2 + 1e-4)
        p = np.stack([x, q[:, 1] / lt, q[:, 2]], 1)          # x ≥ 0, t, v
        p[:, 1] *= lt
        T = lambda t: t * lt
        d = ell(p, (0, T(.20), -.02), (.80 * w, T(.27), .86))                                       # the braincase
        d = smin(d, cone(p, (0, T(.24), -.05), (0, T(.84), -.20), .68 * w, fw * w, ((0, 0, 1), 1.22)), .25)      # the face, tapering
        d = smin(d, cone(p, (0, T(.34), .42 + .5 * rom), (0, T(.80), .10 + .4 * rom), .30, .24), .30)      # the nose's bridge
        d = smin(d, ell(p, (0, T(.90), -.20), (mw * w, T(.13), mh)), .18)                          # the muzzle
        d = smin(d, cone(p, (.36 * w, T(.30), -.82 - jaw), (.13 + .5 * (mw - .47), T(.86), -.62), .30, .20), .20)            # the jaw's two branches
        d = smin(d, ell(p, (.42 * w, T(.32), -.48), (.30, T(.14), .50)), .18)                        # the cheek's muscle
        d = smin(d, ell(p, (0, T(.88), -.62), (.24 + .7 * (mw - .47), T(.075), .17)), .12)                             # chin and lower lip
        d = smin(d, cone(p, (.60 * w, T(.24), .52), (.70 * w, T(.36), .30), .19, .15), .16)          # the brow's ridge
        e = np.array([.70 * w, T(.325), .20])
        d = smax(d, -ell(p, e + [.16, 0, 0], (.24, .27, .21)), .10)                                  # the socket
        # the lids: a cap over the ball, cut open to an almond; the upper one heavier, the brow above it
        r = p - ec
        l = np.linalg.norm(r, axis=1)
        d = smin(d, l - .285, .17)
        d = smin(d, cone(p, (.60 * w, T(.12), .02), (.50 * w, T(.60), -.12), .24, .10), .20)         # the cheekbone, under the eye from the ear to the face
        d = smin(d, cone(p, (.68 * w, T(.215), .43), (.40 * w, T(.58), .16), .13, .04), .22)      # (it runs out down the face: ending at the eye it stood on the head as a knob)
        h, v = r @ eh, r @ ev
        slit = np.maximum(np.abs(v - .015) - .165 * np.maximum(0, 1 - (h / .30) ** 2), .05 - (r @ ea))
        d = smax(d, -np.maximum(slit, .215 - l), .025)
        d = smax(d, -cone(p, (.70 * w, T(.44), .02), (.60 * w, T(.54), -.06), .05, .02), .09)        # the hollow before the eye
        nk, nx = o.get('nostril', (1, 0))
        d = smax(d, -path(p, [(.10 + nx, T(1.02), .10), (.20 + nx * 1.3, T(.985), .17), (.27 + nx * 1.6, T(.93), .20)], [.055 * nk, .05 * nk, .02 * nk]), .06)      # the nostril, a comma
        # the mouth's line and the parted upper lip
        ml = np.abs(p[:, 2] + .45 + .10 * smooth(T(1.0), T(.70), p[:, 1]))
        d = d + .05 * np.exp(-(ml / .035) ** 2) * smooth(T(.70), T(.76), p[:, 1])
        d = d + .05 * np.exp(-(x / .035) ** 2) * smooth(T(.93), T(1.0), p[:, 1]) * smooth(.12, .0, p[:, 2]) * smooth(-.45, -.35, p[:, 2])
        if o.get('stub', 1):
            d = smin(d, cone(p, (0, T(.12), -.35), (0, T(-.35), -.75), .78, .95), .30)                   # into the neck
        return d * hw
    return f


def ear(B, s, el, ew, droop, fwdt=.22, turn=.75, nu=14, nv=22, at=None):
    """a leaf-shaped, cupped ear with thickness (outer face hairy, the hollow paler)"""
    sg = -1 if s == 'l' else 1
    a = unit(np.array([sg * np.cos(droop), -np.sin(droop), fwdt]))
    n = np.array([sg * np.sin(droop), np.cos(droop), .1])
    n = unit(n - a * (n @ a))
    c, si = np.cos(sg * turn), np.sin(sg * turn)
    n = unit(n * c + np.cross(a, n) * si)
    b = np.cross(n, a)
    root = (B.J[f'ear_{s}'] if at is None else at) + [sg * .0, -.004, .006]
    P, col, tri = [], [], []
    for face in (0, 1):
        for j in range(nv + 1):
            u = 1 - (1 - j / nv) ** 1.7          # (rows close together at the tip, which is round)
            wd = ew * .5 * (.42 + .58 * np.sin(np.pi * min(1, u * .82 + .14))) * np.sqrt(max(0, 1 - max(0, (u - .72) / .28) ** 2.2))
            wd *= .50 + .50 * smooth(0, .30, u)          # (narrow at the root, which goes into the head)
            curl = .35 * u * u
            for i in range(nu + 1):
                w = i / nu * 2 - 1
                cup = (1 - w * w) * ew * (.24 * (1 - u) + .10) * (1 if face else 1)
                th = el * .035 * (1 - .75 * u) * (1 - w * w) ** .5
                p = root + a * ((u * 1.10 - .10) * el) + b * (w * wd) + n * cup + n * (th if face == 0 else -.0008)
                p = p + np.array([0, -1, 0]) * curl * el * .25 + n * .012 * np.sin(5 * u + 2 * w) * ew
                P.append(p)
                col.append([1, .98, .95] if face == 0 else list(np.array([1.10, 1.0, .95]) * (.45 + .55 * abs(w) ** .8 + .25 * u)))
    P, col = np.array(P), np.array(col)
    m = (nu + 1) * (nv + 1)
    for face in (0, 1):
        for j in range(nv):
            for i in range(nu):
                q = [face * m + j * (nu + 1) + i, face * m + j * (nu + 1) + i + 1, face * m + (j + 1) * (nu + 1) + i + 1, face * m + (j + 1) * (nu + 1) + i]
                if face:
                    q = q[::-1]
                tri += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    tri = np.array(tri)
    N = vnormals(P, tri)
    if (N[:m] @ n).mean() < 0:
        tri = tri[:, ::-1]
    return P, tri, np.clip(col, 0, 1.6), root


def hoof(B, leg, lw, at=None):
    """two claws, flat-soled, toes forward and a little apart"""
    ft = B.J[f'{leg}_ft']
    s = lw / .046
    c = np.array([ft[0], 0, ft[2] - .018 * s])
    if at is not None:      # (x, z, size)
        c, s = np.array([at[0], 0, at[1]]), at[2]

    def f(P):
        q = P - c
        x = np.abs(q[:, 0])
        p = np.stack([x, q[:, 1], q[:, 2]], 1)
        d = cone(p, np.array([.0105, .013, -.012]) * s, np.array([.0120, .028, .010]) * s, .0112 * s, .0145 * s)
        d = smin(d, cone(p, np.array([.0085, .008, -.021]) * s, np.array([.0105, .030, -.002]) * s, .0055 * s, .012 * s), .006 * s)
        d = smax(d, .0014 * s - x, .002 * s)                                        # the cleft
        top = q[:, 1] - (.038 - .22 * (q[:, 2] / s)) * s
        d = smax(d, top, .003 * s)
        return smax(d, -q[:, 1], .002 * s)
    r = .034 * s
    return mesh(f, c + [-r, -.004, -.05 * s], c + [r, .05 * s, .04 * s], .0016 * s)


def leg_solid(B, leg, k):
    """bone and tendon below the wool: knee or hock, cannon, fetlock, pastern (k: thickness)"""
    J = B.J
    up, lo, ft = (J[f'{leg}_{n}'] for n in ('up', 'lo', 'ft'))
    s = B.d['legW'] / .046
    H = B.d['H']
    fr = leg[0] == 'f'
    z = np.array([0, 0, 1.0])
    y = np.array([0, 1.0, 0])
    top = up * .4 + lo * .6
    fet = np.array([ft[0], .062 * H / .66, ft[2] + .004 * s])
    cor = np.array([ft[0], .030 * H / .66, ft[2] - .014 * s])

    def f(P):
        if fr:
            el = up * .52 + lo * .48 + z * .012 * s
            d = cone(P, up * .75 + lo * .25, el, .036 * s * k, .030 * s * k)
            d = smin(d, cone(P, el, lo + y * .018 * s, .027 * s * k, .0165 * s * k, ((1, 0, 0), .82)), .015 * s)
            d = smin(d, ell(P, lo - z * .002 * s, (.0165 * s * k, .024 * s, .0185 * s * k)), .010 * s)      # the knee (carpus)
            d = smin(d, ell(P, lo + z * .014 * s + y * .004 * s, (.008 * s, .014 * s, .008 * s)), .008 * s)      # the bone behind it
            a, b = lo - y * .018 * s, fet
        else:
            st = up * .50 + lo * .50 - z * .030 * s
            d = cone(P, up * .8 + lo * .2, st, .050 * s * k, .040 * s * k)
            d = smin(d, cone(P, st, lo + y * .030 * s - z * .004 * s, .034 * s * k, .0145 * s * k, ((1, 0, 0), .8)), .018 * s)      # the gaskin
            d = smin(d, cone(P, lo + y * .075 * s + z * .010 * s, lo + y * .022 * s + z * .017 * s, .0055 * s, .0075 * s), .012 * s)      # the hamstring's cord
            d = smin(d, ell(P, lo + y * .010 * s + z * .010 * s, (.013 * s * k, .026 * s, .0185 * s * k)), .010 * s)      # the hock and its point
            d = smin(d, ell(P, lo + y * .026 * s + z * .019 * s, (.0075 * s, .012 * s, .0085 * s)), .008 * s)
            a, b = lo - y * .016 * s, fet
        d = smin(d, cone(P, a, b + y * .012 * s, .0122 * s * k, .0108 * s * k, ((1, 0, 0), .92)), .010 * s)                # the cannon
        d = smin(d, cone(P, a + z * .011 * s, b + z * .009 * s, .0055 * s, .0062 * s), .006 * s)                              # the tendons behind it
        d = smin(d, ell(P, fet, (.0165 * s * k, .0155 * s, .0165 * s * k)), .008 * s)                                          # the fetlock
        d = smin(d, cone(P, fet, cor, .0125 * s * k, .0155 * s * k), .008 * s)                                                 # the pastern
        for sg in (-1, 1):
            d = smin(d, ell(P, fet + np.array([sg * .008, -.010, .015]) * s, (.005 * s, .007 * s, .005 * s)), .003 * s)      # the dewclaws
        return d
    lo_ = np.minimum(np.minimum(up, ft), lo) - [.06 * s, 0, .07 * s]
    hi_ = np.maximum(np.maximum(up, ft), lo) + [.06 * s, 0, .07 * s]
    lo_[1] = .016
    hi_[1] = (up * .42 + lo * .58)[1] if fr else (up * .40 + lo * .60)[1]
    P, t = mesh(f, lo_, hi_, .0032 * s)
    W = B.env(P, {('chest' if fr else 'pelvis'): .6, f'{leg}_up': 1, f'{leg}_lo': 1, f'{leg}_ft': 1}, 5)
    return P, t, W


def hoof_part(B, lg, feet=None):
    P, T = hoof(B, lg, B.d['legW'], None if feet is None else feet[lg])
    c = np.array([.030, .024, .019]) * (.75 + .6 * smooth(0, .03, P[:, 1]))[:, None] * (.85 + .3 * noise3(P * [60, 700, 60], 71))[:, None]
    B.add('hoof', P, T, B.one(P, **{f'{lg}_ft': 1}), CLS['FIX'], PAT['HORN'], .5, c, P[:, [2, 1]] * 1.0)


def eye(B, c, r, out, seg=14):
    """a ball with the pupil's axis along `out`; uv = place on the front in radii"""
    x = unit(np.cross([0, 1, 0], out))
    y = np.cross(out, x)
    P, T, U = [], [], []
    n, m = seg, seg // 2
    for j in range(m + 1):
        th = j / m * 1.75
        for i in range(n + 1):
            a = i / n * 2 * np.pi
            l = np.array([np.sin(th) * np.cos(a), np.sin(th) * np.sin(a), np.cos(th)])
            P.append(c + r * (x * l[0] + y * l[1] + out * l[2])); U.append(l[:2])
    for j in range(m):
        for i in range(n):
            a = j * (n + 1) + i
            T += [(a, a + n + 1, a + n + 2), (a, a + n + 2, a + 1)]
    P, T, U = np.array(P), np.array(T), np.array(U)
    N = unit(P - c)
    if (np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]) * N[T[:, 0]]).sum() < 0:
        T = T[:, ::-1]
    return P, T, U, N


def sheep(rig, name, male=True, horns='bud', wool=1.0, h=.0045):
    B = Beast(rig, 'sheep', name)
    d, J = B.d, B.J
    H, L = d['H'], d['L']
    s = H / .66
    q = lambda x, y, z: np.array([x, y, z]) * s
    zf, zr = d['zf'], d['zr']
    # ---- the fleece over barrel, neck, shoulders, haunches and the fat tail
    n1, n2, hd = J['neck'], J['neck2'], J['head']
    tl = J['tail']

    # drawn for the lamb's rig (0.66 m), carried to the ram's by size: top line, belly line, breadth of the fleeced trunk
    S = [(-.405, .600, .410, .060), (-.345, .642, .345, .108), (-.24, .656, .312, .140), (-.06, .642, .300, .158), (.12, .642, .306, .164), (.26, .656, .336, .152),
         (.35, .642, .400, .124), (.412, .590, .450, .070)]

    def solid(P):
        x = np.abs(P[:, 0])
        p = np.stack([x, P[:, 1], P[:, 2]], 1)
        f = hide.loft(p / s, S, 2.15, .10) * s
        f = smin(f, ell(p, q(0, .425, zf / s + .10), q(.095, .100, .115)), .05 * s)       # the brisket
        f = smin(f, path(p, [q(0, .515, zf / s + .10), n1 + q(0, -.012, .012), n2 + q(0, -.014, .010), hd + q(0, -.004, .030)],
                         [.128 * s, .102 * s, .078 * s, .058 * s], .03 * s), .05 * s)       # the neck
        # the wool of the upper legs, to above the knee and the hock
        f = smin(f, path(p, [q(.078, .470, -.310), q(.088, .375, -.292), q(.089, .315, -.297)], [.066 * s, .036 * s, .024 * s], .03 * s), .035 * s)
        f = smin(f, path(p, [q(.075, .500, .270), q(.092, .390, .305), q(.093, .305, .365)], [.098 * s, .058 * s, .027 * s], .03 * s), .045 * s)
        # the fat tail: broad, two lobes parted by a groove, hanging from the rump to the hocks (Vayikra 3:9)
        t = cone(p, tl + q(0, -.02, -.02), tl + q(0, -.10, .046), .070 * s, .076 * s)
        t = smin(t, ell(p, tl + q(.060, -.175, .064), q(.086, .112, .054)), .04 * s)
        t = smin(t, ell(p, tl + q(0, -.285, .070), q(.024, .05, .022)), .02 * s)
        t = t + .010 * s * np.exp(-(x / (.012 * s)) ** 2) * smooth(tl[1] - .06 * s, tl[1] - .13 * s, P[:, 1]) * smooth(tl[2], tl[2] + .06 * s, P[:, 2])
        f = smin(f, t, .022 * s)
        # the wool runs over the poll onto the forehead
        pl = np.stack([p[:, 0], (p - B.P0) @ B.fwd, (p - B.P0) @ B.up], 1) / B.hw
        return smin(f, ell(pl, (0, .10 * B.len / B.hw, .48), (.80, .17 * B.len / B.hw, .62)) * B.hw, .015 * s)
    P, tri = mesh(solid, q(-.24, .17, zf / s - .30), q(.24, .80, zr / s + .16), h * s)
    n = vnormals(P, tri)
    # wool length: full on the body, short toward the legs' ends, the throat and the poll
    face = smooth(.10 * s, .035 * s, np.linalg.norm(P - (hd + q(0, -.01, -.02)), axis=1))
    lw = np.ones(len(P))
    for lg in ('fl', 'fr', 'hl', 'hr'):
        up, lo = J[f'{lg}_up'], J[f'{lg}_lo']
        e = (up * .06 + lo * .94)[1] if lg[0] == 'f' else (up * .20 + lo * .80)[1]
        near = (np.abs(P[:, 0] - lo[0]) < .09 * s) & (np.abs(P[:, 2] - lo[2]) < .12 * s)
        lw = np.where(near, np.minimum(lw, smooth(e - .02 * s, e + .11 * s, P[:, 1])), lw)
    lw = np.minimum(lw, 1 - .55 * face)
    tail = smooth(tl[2] + .02 * s, tl[2] + .07 * s, P[:, 2])
    lw *= 1 - .45 * tail
    # the fleece's surface: broad soft clumps drawn out downward, never cells; the staples themselves are the tile's
    wq = P + .020 * s * np.stack([fbm(P * 16 / s, 71 + i, 2) - .5 for i in range(3)], -1)
    big = fbm(wq * [15 / s, 8 / s, 15 / s], 9, 2)
    lk = fbm(wq * [44 / s, 20 / s, 44 / s], 3, 2)
    top = smooth(.55, .95, n[:, 1])                                      # calmer along the back
    # soft round tufts, and over them the small curls the tile draws in full
    tf = tufts(wq * [1, .8, 1], 30 / s, 5)
    cu = tufts(wq, 74 / s, 8)
    disp = wool * s * lw * (.020 * (big - .5) * (1 - .6 * top) + .0125 * (tf - .5) + .0050 * (cu - .5) + .002)
    lk = .5 * lk + .5 * tf
    P2 = P + n * disp[:, None] - np.array([0, 1, 0]) * (.013 * s * lw * lk * smooth(.45, -.6, n[:, 1]))[:, None]
    P2 = P2 + .3 * (smooth_field(P2, tri, 1, .5) - P2)
    # colour: clean on the back, yellowed and dusty underneath and at the breech, dark in the creases
    y = P[:, 1] / H
    low = smooth(.70, .46, y)
    br = smooth(zr - .06 * L, zr + .08 * L, P[:, 2]) * smooth(.80, .5, y)
    soil = np.clip(.75 * low + .45 * br + .5 * (fbm(P * 9, 31, 3) - .5), 0, 1)
    occ = ao(P2, tri, dist=.06 * s, samples=48)
    cre = .55 * (1 - smooth(.25, .6, .5 * lk + .5 * big))
    col = np.array([1.03, .965, .85]) * (.58 + .48 * occ)[:, None]                  # cream: lanolin and dust
    col *= 1 - soil[:, None] * [.12, .19, .33]
    col *= 1 - (lw * cre)[:, None] * [.20, .27, .40]
    col *= (.95 + .1 * fbm(P * 6, 41, 2))[:, None]
    W = B.env(P, dict(pelvis=1, spine=1, chest=1, neck=.9, neck2=.7, head=.5, fl_up=.22, fr_up=.22, hl_up=.27, hr_up=.27, tail=.35), 3.4)
    # the legs' wool goes with the legs, the tail with the tail
    for lg in ('fl', 'fr', 'hl', 'hr'):
        up, lo = J[f'{lg}_up'], J[f'{lg}_lo']
        fr = lg[0] == 'f'
        sd = -1 if lg[1] == 'l' else 1
        k = smooth(up[1] - .06 * s, up[1] - .20 * s, P[:, 1]) * smooth(.045 * s, .09 * s, P[:, 0] * sd) * smooth(.15 * s, .10 * s, np.abs(P[:, 2] - (up[2] * .6 + lo[2] * .4)))
        WL = B.env(P, {('chest' if fr else 'pelvis'): .6, f'{lg}_up': 1, f'{lg}_lo': 1}, 5)
        W = W * (1 - k[:, None]) + WL * k[:, None]
    WT = B.one(P, tail=1) * (1 - smooth(J['tail'][1] - .02 * s, J['tail2'][1] - .08 * s, P[:, 1]))[:, None] + B.one(P, tail2=1) * smooth(J['tail'][1] - .02 * s, J['tail2'][1] - .08 * s, P[:, 1])[:, None]
    k = smooth(tl[2] + .002 * s, tl[2] + .055 * s, P[:, 2] + .25 * np.minimum(0, P[:, 1] - tl[1] + .05 * s) * 0)[:, None]
    W = W * (1 - k) + WT * k
    B.add('wool', P2, tri, W, CLS['GA'], PAT['FLEECE'], .95, col, scale=.26)
    # ---- the short-haired face and legs, whole pieces that go up into the wool
    o = dict(roman=.42, male=male, horns=horns, hide=1, ear=(.112, .062, .62, .30), ear_x=.84, eye=[.115, .058, .018], stub=0, w=1.04, face=.48, muzzle=.52,
             feet={f'{a}{b}': (sg * x * s, z_ * s, .84 * s) for a, x, z_ in (('f', .088, -.316), ('h', .092, .358)) for b, sg in (('l', -1), ('r', 1))})
    face_ = head_solid(B, o)

    def skin(P):
        p = np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1)
        d = hide.foreleg(p, .0122 * s, q(.092, .385, -.290), q(.088, .262, -.306), q(.088, .079, -.300), q(.088, .042, -.316))
        d = np.minimum(d, hide.hindleg(p, .0126 * s, q(.096, .385, .290), q(.092, .245, .397), q(.092, .079, .374), q(.092, .042, .358)))
        return np.minimum(d, smin(face_(P), cone(P, hd + q(0, -.006, .020), n2 + q(0, -.010, .010), .046 * s, .056 * s), .03 * s))
    ax = hide.axis((0, .15 * s, .0026 * s))
    P, tri = hide.mesh(skin, np.concatenate([-ax[:0:-1], ax]), hide.axis((.018 * s, .46 * s, .0036 * s), (.46 * s, .86 * s, .0028 * s)),
                       hide.axis((hd[2] - .30 * s, n2[2] + .05 * s, .0026 * s), (n2[2] + .05 * s, .50 * s, .0036 * s)))
    P = lids(B, P + .4 * (smooth_field(P, tri, 2, .5) - P), tri)
    W, h = hide.weights(B, P, .40 * s, .40 * s)
    occ = ao(P, tri, [(P2, B.parts[-1]['tri'])] if len(P2) == len(B.parts[-1]['p']) else (), dist=.05 * s, samples=48)
    c = np.ones((len(P), 3)) * (.45 + .6 * occ)[:, None] * (1 + (head_tone(B, o, P) - 1) * h[:, None]) * (.88 + .24 * fbm(P * 14, 61, 3))[:, None]
    y = P[:, 1] / s
    dk = (smooth(.30, .10, y) * (1 - h))[:, None] * .22                                    # the shins a little darker, dust at the feet
    du = (smooth(.12, .03, y) * (1 - h))[:, None] * .45
    c = c * (1 - dk)
    c = c * (1 - du) + c * [1.35, 1.28, 1.16] * du
    B.add('skin', P, tri, W, CLS['GB'], PAT['COAT'], .7, c, scale=.16, fine=.4 * h)
    fittings(B, o)
    return B


def udder(B, k=1.0):
    """a young female's: small, bare-skinned, two teats"""
    s, zr = B.d['H'] / .66, B.d['zr']
    q = lambda x, y, z: np.array([x, y, z]) * s
    c = np.array([0, B.J['pelvis'][1] * .60, zr - .10 * B.d['L']])

    def f(P):
        p = np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1)
        d = smin(ell(p, c + q(.012, 0, 0) * k, q(.026, .030, .036) * k), cone(p, c + q(0, .05, 0) * k, c, .035 * s * k, .028 * s * k), .02 * s * k)
        return smin(d, cone(p, c + q(.015, -.020, -.004) * k, c + q(.020, -.044, -.010) * k, .0065 * s * k, .0040 * s * k), .006 * s * k)
    P, T = mesh(f, c - q(.07, .07, .07) * k, c + q(.07, .055, .07) * k, .0035 * s * k)
    B.add('udder', P, T, B.env(P, dict(pelvis=1, hl_up=.15, hr_up=.15), 4), CLS['SKIN'], 1, .6, np.ones((len(P), 3)) * [1.0, .90, .87], scale=.2)


def head_tone(B, o, P):
    """a head's own markings: dark about the eye, muzzle, nostrils, the mouth's line"""
    bull = B.kind == 'bull'
    r = (P - B.P0) @ np.stack([[1, 0, 0], B.fwd, B.up]).T
    x, t, v = np.abs(r[:, 0]) / B.hw, r[:, 1] / B.len, r[:, 2] / B.hw
    col = np.ones((len(P), 3))
    g = lambda a, b: np.exp(-(a / b) ** 2)
    col *= 1 - .5 * (g(np.hypot(x - .72, (t - .325) * B.len / B.hw), .30) * smooth(.4, .6, x))[:, None]      # the dark about the eye
    muz = smooth(.86, .97, t) if not bull else smooth(.84, .91, t - .06 * smooth(.25, .5, x)) * smooth(-.78, -.60, v)
    col *= 1 - muz[:, None] * np.array(o.get('muz', [.45, .47, .45]))
    nx, nw = (.37, .15) if bull else (.20, .10)
    nos = g(np.minimum(np.hypot(x - nx, (v - .17) * .9), 9), nw) * smooth(.88, .96, t)
    lip = g(v + .45 + .10 * smooth(1.0, .70, t), .035) * smooth(.70, .78, t)
    col *= 1 - (.80 * np.clip(nos, 0, 1) + .65 * lip * (1 - np.clip(nos, 0, 1)))[:, None]
    col *= (.90 + .2 * fbm(P * 60, 51, 3))[:, None]
    # paler down the nose's bridge and toward the poll, as the breed's brown faces fade
    pale = 0 * t if bull else .35 * smooth(.25, .0, t) + .15 * g(x, .3) * smooth(.2, .5, t) * smooth(.9, .7, t)
    col *= 1 + pale[:, None] * [1.0, .95, .85]
    return col


def head_weights(B, P):
    """(head and jaw, the places' t and v along and over the head, how far a place belongs to the neck)"""
    r = (P - B.P0) @ np.stack([[1, 0, 0], B.fwd, B.up]).T
    t, v = r[:, 1] / B.len, r[:, 2] / B.hw
    jw = .85 * smooth(.45, .75, t) * smooth(-.17, -.47, v)
    return B.one(P, head=1) * (1 - jw)[:, None] + B.one(P, jaw=1) * jw[:, None], (t, v), smooth(.02, -.12, t)[:, None]


def fittings(B, o):
    """head, eyes, ears, horns, legs, hooves and the sex of a beast; o: head proportions (head_solid) and the pieces' options"""
    d, J = B.d, B.J
    s = d['H'] / .66
    zr = d['zr']
    male = o.get('male', True)
    bull = B.kind == 'bull'
    # ---- head (the hide's own, when the body is one closed skin: hide.py)
    if not o.get('hide'):
        f = head_solid(B, o)
        c = [B.hp(0, t, 0) for t in (-.3, 1.05)]
        lo_, hi_ = np.minimum(*c) - 1.55 * B.hw, np.maximum(*c) + 1.3 * B.hw
        P, tri = mesh(f, lo_, hi_, .0024 * B.hw / .055)
        keep = ((P[tri].mean(1) - B.P0) @ B.fwd > -.16 * B.len)
        tri = tri[keep]
        ids, inv = np.unique(tri, return_inverse=True)
        P, tri = P[ids], inv.reshape(-1, 3)
        P = P + .5 * (smooth_field(P, tri, 2, .5) - P)
        occ = ao(P, tri, dist=.55 * B.hw, samples=48)
        col = np.ones((len(P), 3)) * (.45 + .6 * occ)[:, None] * head_tone(B, o, P)
        W, _, nk = head_weights(B, P)
        W = W * (1 - nk) + B.env(P, dict(neck2=1, head=.8), 4) * nk
        B.add('head', P, tri, W, CLS['GB'], PAT['COAT'], .66, col, scale=.16)
    for sd in 'lr':
        sg = -1 if sd == 'l' else 1
        c = B.hp(sg * .620, .325, .19)
        P, T, U, N = eye(B, c, .235 * B.hw, unit(np.array([sg * .92, .16, -.32])))
        B.add('eye', P, T, B.one(P, head=1), CLS['FIX'], PAT['AEYE'], .05, np.tile(o['eye'], (len(P), 1)), U + [4 * (o.get('horns') == 'bull'), 0], N)   # (+4: the shader's round pupil)
        P, T, C, _ = ear(B, sd, o['ear'][0] * s, o['ear'][1] * s, o['ear'][2], turn=o['ear'][3], at=B.hp(sg * o.get('ear_x', .74), .06, .38))
        B.add('ear', P, T, B.one(P, **{f'ear_{sd}': 1}), CLS['GA' if o.get('hide') and B.kind != 'sheep' else 'GB'], PAT['COAT'], .7, C, scale=.16)
    # ---- legs
    for lg in ('fl', 'fr', 'hl', 'hr'):
        if o.get('hide'):
            hoof_part(B, lg, o['feet'])
            continue
        P, T, W = leg_solid(B, lg, o.get('leg', 1.0))
        occ = ao(P, T, dist=.03, samples=32)
        c = np.ones((len(P), 3)) * (.5 + .55 * occ)[:, None] * (.9 + .2 * fbm(P * 50, 61, 2))[:, None]
        # dust on the lower legs
        du = smooth(.16 * s, .03, P[:, 1])[:, None] * .5
        c = c * (1 - du) + c * [1.5, 1.42, 1.28] * du
        B.add('leg', P, T, W, CLS['GB'], PAT['COAT'], .7, c, scale=.16)
        hoof_part(B, lg)
    if male:
        k = o.get('scrotum', 1.0) * s
        c = np.array([0, J['pelvis'][1] * .60, zr - .035 * s])
        e = lambda x, y, z: c + np.array([x, y, z]) * k
        r = np.array([.026, .042, .028]) * k
        P, T = mesh(lambda p: smin(smin(ell(p, e(.017, 0, 0), r), cone(p, e(0, .10, -.005), e(0, .025, 0), .02 * k, .024 * k), .02 * k), ell(p, e(-.017, 0, 0), r), .012 * k),
                    e(-.06, -.065, -.065), e(.06, .115, .065), .004 * k)
        B.add('scrotum', P, T, B.env(P, dict(pelvis=1, hl_up=.2, hr_up=.2), 4), CLS['GA'], PAT['COAT'], .85, np.ones((len(P), 3)) * [.80, .66, .55] * (.7 + .4 * smooth(-.045, .06, (P[:, 1] - c[1]) / k))[:, None], scale=.16)
    if o.get('horns'):
        horns(B, o['horns'])


def horns(B, kind):
    for sg in (-1, 1):
        P, T, C = horn(B, sg, kind)
        B.add('horn', P, T, B.one(P, head=1), CLS['FIX'], PAT['HORN'], .55, C, np.stack([np.tile(np.arange(15) / 14 * .15, 45), np.repeat(np.cumsum(np.r_[0, np.linalg.norm(np.diff(P.reshape(45, 15, 3).mean(1), axis=0), axis=1)]), 15)], 1))      # (the rings go round it)


def horn(B, sg, kind, n=44, seg=14):
    s = B.d['H'] / .66
    base = B.hp(sg * (.32 if kind[:4] == 'goat' else .48 if kind == 'bull' else .46), .10 if kind != 'bull' else .02, .62 if kind[:4] != 'goat' else .36)
    hue = dict(goat=[.045, .038, .032], bull=[.40, .33, .23]).get(kind[:4], [.36, .27, .165])
    g = .55 if kind == 'goat_f' else 1.0
    pts, rad = [], []
    for i in range(n + 1):
        t0 = {'bull': -.32, 'goat': -.10}.get(kind[:4], 0)
        t = t0 + (1 - t0) * i / n      # (rooted in the skull)
        if kind == 'ram':
            a, R = t * np.pi * 1.95, .072 * (1 - .22 * t)
            off = np.array([sg * (.012 + .055 * t), R * np.sin(a) * .9 - .055 * t, R * (1 - np.cos(a)) * .95 - .012 * t])
            c, z = np.cos(-sg * .6), np.sin(-sg * .6)
            off = np.array([off[0] * c - off[1] * z, off[0] * z + off[1] * c, off[2]])
            pts.append(base + off); rad.append(.033 * (1 - t) ** .75 + .003)
        elif kind[:4] == 'goat':        # a scimitar: up from the poll, then back, the tips parting
            a = t * 1.5
            pts.append(base + np.array([sg * (.004 + .05 * t * t) * g, .17 * g * np.sin(a) * .85, .17 * g * (1 - np.cos(a)) * .95 + .01 * t])); rad.append((.0255 * (1 - max(t, 0)) ** .9 + .0025) * (.6 + .4 * g))
        elif kind == 'bull':
            r = min(t, 0)                     # (the root goes down into the skull, narrower)
            pts.append(base + np.array([sg * (.19 * t - .03 * t ** 3), .10 * max(t, 0) ** 2 + .02 * t + .14 * r, -.085 * t * t])); rad.append((.037 * (1 - max(t, 0)) ** .65 + .004) * (1 + 1.4 * r))
        elif kind == 'bud':              # a yearling's: a finger's breadth, lost in the wool of the poll
            pts.append(base + np.array([sg * .010 * t, .020 * t - .024, .012 * t]) * s); rad.append((.0095 * (1 - t) ** .5 + .002) * s)
        else:
            pts.append(base + np.array([sg * .036 * t, .034 * t - .036 * t * t, .052 * t + .024 * t * t]) * s); rad.append((.0145 * (1 - t) ** .7 + .0022) * s)
    pts, rad = np.array(pts), np.array(rad)
    d = unit(np.gradient(pts, axis=0))
    x = unit(np.cross(d, [0, 1, .3]))
    y = np.cross(d, x)
    P, T, C = [], [], []
    for i in range(n + 1):
        rg = 1 + (.012 if kind == 'bull' else .055) * abs(np.sin(i * .95)) * (1 - i / n)
        for k in range(seg + 1):
            a = k / seg * 2 * np.pi
            tri_ = 1 + (.10 * np.cos(3 * a) if kind in ('ram', 'lamb') else 0)      # a sheep's horn is three-sided, a goat's flat
            P.append(pts[i] + (x[i] * np.cos(a) * (.62 if kind[:4] == 'goat' else 1) + y[i] * np.sin(a)) * rad[i] * rg * tri_)
            C.append(np.array(hue) * (1.05 - .82 * smooth(.70, .97, i / n)) if kind == 'bull' else np.array(hue) * (.55 + .5 * abs(np.sin(i * .95)) ** .5) * (.8 + .35 * i / n))
    m = seg + 1
    for i in range(n):
        for k in range(seg):
            a = i * m + k
            T += [(a, a + m, a + m + 1), (a, a + m + 1, a + 1)]
    P, T = np.array(P), np.array(T)
    N = vnormals(P, T)
    if (N * (P - np.repeat(pts, m, 0))).sum() < 0:
        T = T[:, ::-1]
    return P, T, np.array(C)


def leg_blend(B, P, W, lg, y, yr, xr, zr_):
    """the leg's skin goes with the leg: eased over heights yr, the distance out xr and along the body zr_"""
    up, lo = B.J[f'{lg}_up'], B.J[f'{lg}_lo']
    sd = -1 if lg[1] == 'l' else 1
    k = smooth(up[1] - yr[0], up[1] - yr[1], y) * smooth(xr[0], xr[1], P[:, 0] * sd) * smooth(zr_[1], zr_[0], np.abs(P[:, 2] - (up[2] * .6 + lo[2] * .4)))
    return W * (1 - k[:, None]) + B.env(P, {('chest' if lg[0] == 'f' else 'pelvis'): .6, f'{lg}_up': 1, f'{lg}_lo': 1}, 5) * k[:, None]


# --------------------------------------------------------------------------------------------------- coat tiles
def tile_noise(u, v, fu, fv, seed):
    """value noise over a tile that repeats in u and v (fu, fv: whole numbers of cells)"""
    from bakelib import _h
    x, y = u * fu, v * fv
    i, j = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    a, b = x - i, y - j
    a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
    g = lambda p, q: _h(p % fu, q % fv, 0 * p, seed)
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b


def fleece_tile(N=496, seed=5):
    """a coarse fleece, 26 cm across, repeating: wool drawn as fibres that follow a curling field (line integral convolution),
    gathered in wavy locks that hang down. (colour ratio + height, normal + roughness)"""
    v, u = (np.mgrid[0:N, 0:N] + .5) / N
    n = lambda f, g, k: tile_noise(u, v, f, g, seed + k)
    # tight curls 1.5 to 2 cm across: in each the wool winds round in a spiral; between them it falls, crimped
    from bakelib import _h
    cu, cv = 14, 13
    x, y = u * cu + .5 * (n(9, 9, 0) - .5), v * cv + .5 * (n(9, 9, 1) - .5)
    i0, j0 = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    dome, tone = np.zeros((N, N)), np.zeros((N, N))
    vx, vy = np.zeros((N, N)), np.full((N, N), .10)
    for ox in (-1, 0, 1):
        for oy in (-1, 0, 1):
            i, j = i0 + ox, j0 + oy
            r = [_h(i % cu, j % cv, 0 * i, seed + 20 + k) for k in range(5)]
            ex, ey = x - (i + .12 + .76 * r[0]), y - (j + .12 + .76 * r[1])
            d2 = ex * ex + ey * ey
            w = np.exp(-d2 * 4.2)
            hand = np.where(r[2] < .5, -1.0, 1.0)
            l = np.sqrt(d2) + 1e-6
            vx += w * w * (hand * -ey / l - .45 * ex / l)
            vy += w * w * (hand * ex / l - .45 * ey / l + .30)
            d = (.72 + .28 * r[3]) * np.exp(-d2 * 2.4) * (1 - .30 * np.exp(-d2 * 40))      # a dome with a dimple where it turns in
            tone = np.where(d > dome, r[4], tone)
            dome = np.maximum(dome, d)
    th = np.arctan2(vy, vx) + .5 * np.sin(2 * np.pi * (v * 30 + u * 7 + 1.6 * n(9, 9, 3)))
    dx, dy = np.cos(th), np.sin(th)
    l = np.hypot(dx, dy) + 1e-6
    dx, dy = dx / l, dy / l
    rng = np.random.default_rng(seed)

    def blur(a, k):
        for _ in range(k):
            a = (2 * a + np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 6
        return a

    def lic(src, L):
        out, y0, x0 = src.copy(), *np.mgrid[0:N, 0:N].astype(float)
        for sg in (-1, 1):
            x, y = x0.copy(), y0.copy()
            for _ in range(L):
                i, j = np.round(y).astype(int) % N, np.round(x).astype(int) % N
                x += sg * dx[i, j]
                y += sg * dy[i, j]
                out += src[np.round(y).astype(int) % N, np.round(x).astype(int) % N]
        out = blur(out, 1)
        r = np.argsort(np.argsort(out.ravel())).reshape(N, N) / N ** 2         # equalised
        return r
    lock = lic(blur(rng.random((N, N)), 14), 16)
    strand = lic(blur(rng.random((N, N)), 4), 14)
    fibre = lic(rng.random((N, N)), 10)
    h = .62 * dome + .20 * lock * (.4 + .6 * dome) + .13 * strand + .05 * fibre
    h = (h - h.min()) / (h.max() - h.min())
    lum = .66 + .36 * smooth(.10, .70, h) + .09 * (fibre - .5) + .10 * (strand - .5) + .05 * (tone - .5)
    lum /= lum.mean()
    warm = smooth(.6, .1, h)
    rgb = np.stack([lum, lum * (1 - .045 * warm), lum * (1 - .15 * warm)], -1)
    hb = blur(h, 1)
    gx = (np.roll(hb, -1, 1) - np.roll(hb, 1, 1)) / 2 * 7
    gy = (np.roll(hb, -1, 0) - np.roll(hb, 1, 0)) / 2 * 7
    col = np.concatenate([np.clip(rgb * .5, 0, 1) ** (1 / 2.2), h[..., None]], -1)
    return col, np.stack([.5 - np.clip(gx, -.8, .8) * .5, .5 - np.clip(gy, -.8, .8) * .5, .85 + .1 * (1 - h)], -1)


def coat_tile(N=240, seed=9):
    """short hair lying along v, 16 cm across, repeating"""
    v, u = (np.mgrid[0:N, 0:N] + .5) / N
    w = u + .03 * (tile_noise(u, v, 5, 3, seed) - .5) + .012 * (tile_noise(u, v, 17, 9, seed + 1) - .5)
    w = w % 1
    a, b, c = tile_noise(w, v, 26, 6, seed + 2), tile_noise(w, v, 74, 13, seed + 3), tile_noise(w, v, 120, 22, seed + 4)
    h = .35 * a + .38 * b + .27 * c
    lum = 1 + .55 * (h - .5) + .12 * (tile_noise(u, v, 4, 4, seed + 5) - .5)
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .9
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .9
    rgb = np.repeat(np.clip(lum * .5, 0, 1)[..., None] ** (1 / 2.2), 3, -1)
    return np.concatenate([rgb, h[..., None]], -1), np.stack([.5 - np.clip(gx, -.6, .6) * .5, .5 - np.clip(gy, -.6, .6) * .5, .6 + .2 * (1 - h)], -1)


# ----------------------------------------------------------------------------------------------- one part a beast
def save(B, name, out, put):
    """each piece its own part file: <name>_<piece>[_k]; pack.mjs reduces them apart and the app draws them as one"""
    seen = {}
    names = []
    for q in B.parts:
        k = seen[q['name']] = seen.get(q['name'], 0) + 1
        nm = f"{name}_{q['name']}{k if k > 1 else ''}"
        W = q['W']
        put(nm, out, q['p'], q['tri'], q['uv'], q['n'], q['n'], W, vcol=q['col'], cls=q['cls'], pat=q['pat'], rough=q['rough'], grp=0, flat=q.get('flat', 1), ease=q.get('ease', 0), rig=B.rig_name, **({'fine': q['fine']} if 'fine' in q else {}))
        names.append(nm)
    return names
