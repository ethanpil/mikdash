"""Heads: the face, ears and neck of a shaped MakeHuman body fitted to a rig, their painted skin, and the hair and beard as
shells raised from the same faces.

Coordinates used for painting: q = (position − the point between the eyes) / head scale, metres; −z is forward.
"""
import numpy as np
import fit
from bakelib import unit, vnormals, smooth_field, tangents, raster, encode_normals, noise3, fbm, smooth, ao, subdivide

ZC = 0.072      # the head's axis behind the eyes


def g(x, s):
    return np.exp(-(x / s) ** 2)


def weights(F, names, idx):
    """bone weights of head and neck vertices, from MakeHuman's own (its three neck bones spread over the rig's one)"""
    B, W, N = names
    out = np.zeros((len(idx), B['n']))
    for j, n in enumerate(N):
        w = W[idx, j]
        if not w.any():
            continue
        s = fit.seg_of(n)
        for bone, k in (([('neck', .75), ('chest', .25)] if n == 'neck01' else [('neck', .8), ('head', .2)] if n == 'neck02' else [('neck', .4), ('head', .6)] if n == 'neck03'
                         else [('head', 1)] if s == 'head' else [('chest', 1)] if s in ('chest', 'hips') else [('clav' + s[-2:], .5), ('chest', .5)] if s.startswith('clav')
                         else [('uarm' + s[-2:], .4), ('clav' + s[-2:], .6)])):
            out[:, B[bone]] += w * k
    return out / np.maximum(out.sum(1, keepdims=True), 1e-9)


def collar(base, F, cloth, reach=0.045):
    """What a garment (p, tri, on the body F) hides of the neck: (the vertices deeper than `reach` under its edge, which are not
    drawn; how far the others under it draw in, so that the reduced cloth does not let them through). By MakeHuman's vertex
    numbers, so one garment's answer serves every face."""
    from mathutils import Vector, kdtree
    from mathutils.bvhtree import BVHTree
    p = F['p']
    f = base.f[base.faces('body')]
    tri = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])
    n = vnormals(p, tri)
    near = np.unique(f)
    e = F['eye']
    near = near[(p[near, 1] < e[1] - 0.12) & (p[near, 1] > e[1] - 0.36) & (np.abs(p[near, 0]) < 0.24)]
    t = BVHTree.FromPolygons([tuple(q) for q in cloth[0]], [tuple(map(int, q)) for q in cloth[1]])
    hit = np.array([t.ray_cast(Vector(p[v] - n[v] * 0.02), Vector(n[v]), 0.09)[0] is not None for v in near])
    kd = kdtree.KDTree(int((~hit).sum()))
    for i, v in enumerate(near[~hit]):
        kd.insert(p[v], i)
    kd.balance()
    drop, pull = np.zeros(len(p), bool), np.zeros_like(p)
    ax = np.array([0, 0, F['J']['neck'][2]])
    for v in near[hit]:
        d = kd.find(p[v])[2]
        drop[v] = d > reach
        o = (p[v] - ax) * [1, 0, 1]
        pull[v] = -o / max(np.linalg.norm(o), 1e-6) * (0.009 * min(1, d / 0.010) + 0.010 * min(1, max(0, d - 0.010) / 0.03)) + [0, -0.004 * min(1, d / 0.010), 0]
    return drop, pull


class Head:
    def __init__(self, base, rig, mix, delta, bones, o=None, collar=None):
        self.o = o or {}
        F = self.F = fit.fit(base, base.shape(mix), rig)
        G = fit.fit(base, base.shape({k: mix.get(k, 0) + delta.get(k, 0) for k in {**mix, **delta}}), rig)
        H = fit.fit(base, base.shape({k: mix.get(k, 0) - delta.get(k, 0) for k in {**mix, **delta}}), rig)
        p = F['p']
        self.hs, self.eye = F['hs'], F['eye']
        # the lips closed: the line where the face turns into the mouth's inside meets itself
        fb = base.faces('body')
        f, ft = base.f[fb], base.ft[fb]
        c = base.vt[ft].mean(1)
        inner = (c[:, 0] > 0.74) & (c[:, 1] < 0.15)
        near = np.abs(p[f][:, :, 0]).max(1) < 0.13
        loop = np.intersect1d(np.unique(f[inner]), np.unique(f[~inner & near]))
        loop = loop[p[loop][:, 1] > self.eye[1] - 0.1 * self.hs]
        lx = p[loop][:, 0]
        t = np.array([np.median(p[loop][np.abs(lx - x) < 0.006, 1]) for x in lx])
        up = np.array([p[i, 1] > m for i, m in zip(loop, t)])
        mid = np.array([(p[loop][(np.abs(lx - x) < 0.004), 1].max() + p[loop][(np.abs(lx - x) < 0.004), 1].min()) / 2 for x in lx])
        dy = np.zeros(len(p))
        near_ = np.unique(f[near])
        for i, v in enumerate(near_):
            r = np.hypot(p[v, 0] - lx, p[v, 1] - p[loop][:, 1])
            j = np.argmin(r)
            if r[j] < 0.006 and p[v, 2] < 0:
                dy[v] = (mid[j] - p[loop[j], 1]) * (1 - r[j] / 0.006)
        p = p + np.stack([dy * 0, dy, dy * 0], 1)
        q = (p - self.eye) / self.hs
        d = (G['p'] - H['p']) / 2
        # nothing moves above the brow (the hat and the hairline sit there) or below the jaw
        d *= (smooth(0.052, 0.03, q[:, 1]) * smooth(-0.175, -0.13, q[:, 1]))[:, None]
        qf = q[f]
        keep = (qf[:, :, 1].min(1) > -0.232) & (np.abs(qf[:, :, 0]).max(1) < 0.125) & ~inner
        if collar is not None:
            keep &= ~collar[0][f].any(1)
            p = p + collar[1] * self.hs
        self.quads, self.uvq = f[keep], base.vt[ft[keep]].copy()
        self.ear = (self.uvq.mean(1)[:, 0] < 0.2)
        self.p, self.q, self.morph = p, q, d
        self.W = weights(F, (bones, *base.weights()), np.arange(len(p)))
        t = lambda n: np.linalg.norm(base.target(n), axis=1)
        m = lambda n, a=0.5: np.clip(t(n) / (a * t(n).max()), 0, 1)
        self.mask = np.stack([m('mouth/mouth-upperlip-volume-incr', 0.6), m('mouth/mouth-lowerlip-volume-incr', 0.6)], 1)
        self.base = base

    # ---- where the hair grows ------------------------------------------------------------------------------------
    def fields(self, q):
        """(beard, thickness of the beard, scalp) masks of points q; signed distances in metres, positive inside"""
        x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
        ph = np.degrees(np.arctan2(x, -(z - ZC)))
        o = self.o
        # the cheek line: from the sideburn before the ear, down across the cheek, to the moustache's corner
        top = np.interp(ph, [0, 14, 22, 34, 48, 62, 74, 90, 110], [-0.098, -0.094, -0.066, -0.062, -0.054, -0.038, -0.012, -0.004, -0.03])
        neck = np.interp(ph, [0, 30, 60, 90, 110], [-0.140, -0.137, -0.126, -0.103, -0.085])
        under = q[:, 2] - np.interp(ph, [0, 60, 95], [-0.05, -0.02, 0.02])      # how far back under the jaw
        chin = np.minimum(top - y, y - neck)
        chin = np.minimum(chin, np.where(y > -0.05, 80 - ph, 94 - ph) * 0.0014)
        # the moustache: from the nose's foot over the lip and down past the mouth's corners into the beard
        mt = np.interp(x, [0, 0.008, 0.02, 0.032, 0.04], [-0.0515, -0.0495, -0.0525, -0.063, -0.076])
        mb = np.interp(x, [0, 0.012, 0.022, 0.026, 0.034], [-0.0612, -0.0605, -0.0645, -0.075, -0.105])
        mo = np.minimum(np.minimum(mt - y, y - mb), 0.042 - x)
        mo = np.where(z < 0.03, mo, -1)
        soul = np.minimum(np.minimum(-0.0835 - y, y + 0.105), 0.010 - x)
        beard = np.maximum(np.maximum(chin, mo), np.where(z < 0.03, soul, -1))
        # the lips stay clear
        lips = np.minimum(np.minimum(-0.0615 - y, y + 0.0805), 0.0222 - x)
        beard = np.where(z < 0.02, np.minimum(beard, -lips + 0.0012), beard)
        hl = o.get('hairline', 0.075)       # the hairline's height over the eyes
        side = np.interp(ph, [0, 35, 52, 62, 76, 90, 104, 125, 180], [hl, hl - 0.002, hl - 0.012, 0.03, 0.012, 0.012, 0.0, -0.075, -0.098])
        scalp = np.where((np.hypot(x, z - ZC) < 0.112) & (y > -0.115), y - side, -1.0)
        # hair keeps off the ear
        ear = np.hypot((z - 0.082) / 0.021, (y + 0.013) / 0.036)
        scalp = np.minimum(scalp, (ear - 1) * 0.02 + np.where(ph > 100, 0.01, 0.0) * 0)
        # the sideburn (pe'ah) joins the hair to the beard before the ear
        pe = np.minimum(0.009 - np.abs(ph - 79) * 0.0011, np.minimum(y + 0.06, 0.05 - y))
        self_top = np.maximum(beard, pe)
        return self_top, scalp, ph

    # ---- skin ----------------------------------------------------------------------------------------------------
    def skin(self, W, H, hair=True, beard=True):
        """paints the head's tile, W x H texels: (colour ratio + hair cover, normal + roughness, coverage)"""
        o = self.o
        lv = 2
        at = np.concatenate([self.morph, self.mask, self.q], 1)
        P, tri, uv, A, src = subdivide(self.p, self.quads, self.uvq, lv, at)
        self.hi = (P, tri, uv, A)
        n = vnormals(P, tri, src)
        occ = ao(P, tri, dist=0.09, samples=64)
        q = A[:, 5:8]
        im, cov = raster(self.local_uv(uv), tri, np.concatenate([q, n, A[:, 3:5], occ[:, None]], 1), W, H, 8)
        S = im.reshape(-1, 9)
        Q, N, lip, AO = S[:, :3], unit(S[:, 3:6]), S[:, 6:8], S[:, 8]
        x, y, z = np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]
        bd, sc, ph = self.fields(Q)
        age = o.get('age', 0.4)
        man = o.get('man', 1)
        c = np.ones((len(Q), 3))
        mul = lambda col, k: c.__imul__(1 + (np.array(col) - 1) * np.clip(k, 0, 1)[:, None])
        front = smooth(0.05, 0.02, z)
        # broad mottling, small freckling, pores
        n1, n2 = fbm(Q * 55, 3, 3), fbm(Q * 210, 9, 3)
        c *= (0.94 + 0.12 * n1)[:, None]
        mul([1.0, 0.975, 0.965], smooth(0.45, 0.75, fbm(Q * 38, 21, 3)))
        c *= (0.95 + 0.1 * n2)[:, None]
        fr = noise3(Q * 420, 33)
        mul([0.86, 0.8, 0.76], smooth(0.86, 0.95, fr) * smooth(-0.075, -0.01, y) * 0.5 * front)
        # sun and blood: the forehead yellower, cheeks, nose and ears ruddier
        mul([0.96, 0.95, 0.9], smooth(0.02, 0.05, y) * front)
        mul([1.01, 0.965, 0.955], (g(x - 0.043, 0.02) * g(y + 0.034, 0.018) + g(x, 0.013) * g(y + 0.04, 0.014)) * front * 0.9)
        ear = (np.hypot((z - 0.082) / 0.03, (y + 0.013) / 0.045) < 1) & (x > 0.066)
        mul([1.03, 0.93, 0.90], ear * 0.8)
        # the eye's surroundings: brown shadow, the lids' folds and rims
        ex, ey = x - 0.0295, y
        sock = g(ex + 0.002, 0.021) * g(ey - 0.004, 0.015) * front
        mul([0.84, 0.79, 0.78], sock * (0.75 + 0.25 * age))
        mul([0.82, 0.74, 0.74], g(ex + 0.001, 0.014) * g(ey + 0.0145, 0.0045) * front * (0.3 + 0.7 * age))
        rim = smooth(0.0195, 0.0145, np.hypot(ex, ey * 1.9)) * front
        mul([0.78, 0.66, 0.63], rim * 0.7)
        # the lashes: a dark line along the upper lid's edge, a little past the outer corner, and a faint one below
        for c_, r_, xs, lo, hi in self.lids():
            u, v = (Q[:, 0] * self.hs + self.eye[0] - c_[0]), (y * self.hs + self.eye[1] - c_[1])
            in_ = smooth(1.12 * r_, 0.90 * r_, np.abs(u)) * front
            up = v - np.interp(u, xs, hi)
            mul([0.15, 0.115, 0.10], smooth(-0.0012, -0.0002, up) * smooth(0.0021, 0.0009, up) * in_)
            dn = np.interp(u, xs, lo) - v
            mul([0.55, 0.43, 0.39], smooth(-0.0008, 0.0, dn) * smooth(0.0013, 0.0005, dn) * in_)
            # the fold of the lid over them
            mul([0.80, 0.72, 0.70], g(up - 0.0052, 0.0011) * in_ * (0.7 + 0.3 * age))
        # lips
        lp = np.clip(np.maximum(lip[:, 0] * smooth(-0.0585, -0.062, y), lip[:, 1] * smooth(-0.0835, -0.0795, y)), 0, 1) * smooth(0.0265, 0.021, x) * front
        crack = noise3(np.stack([Q[:, 0] * 900, y * 90, z * 90], 1), 5)
        mul([0.80, 0.60, 0.57], smooth(0.25, 0.8, lp) * (0.85 + 0.15 * crack))
        mul([0.45, 0.3, 0.28], g(y + 0.0675 - 0.0012 * np.cos(x * 130), 0.0011) * smooth(0.026, 0.021, x) * front)
        # the nasolabial fold, crow's feet, forehead lines: shade here, relief in the normals below
        lines = np.zeros(len(Q))
        t = np.clip((-0.040 - y) / 0.034, 0, 1)
        lines += 0.55 * g(x - (0.0185 + 0.0165 * t ** 1.2), 0.0016) * np.sin(np.pi * np.clip(t * 1.1, 0, 1)) * front
        for i, yy in enumerate((0.048, 0.057, 0.067)):
            lines += (0.35 + 0.4 * age) * g(y - yy - 0.003 * np.cos(x * 55 + i) - 0.0016 * (noise3(Q * 60, 40 + i) - 0.5), 0.0011) * smooth(0.045, 0.03, x) * front * (0.5 + noise3(Q * 45, 50 + i))
        for i, a in enumerate((-0.5, -0.12, 0.28)):
            dx, dy = x - 0.047, y - 0.001
            along, ac = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a)
            lines += (0.25 + 0.55 * age) * g(ac, 0.0009) * smooth(0, 0.004, along) * smooth(0.018, 0.008, along) * front
        for sx in (0.0062,):
            lines += (0.2 + 0.5 * age) * g(x - sx - 0.06 * (y - 0.02), 0.0012) * smooth(0.012, 0.018, y) * smooth(0.036, 0.028, y) * front
        lines *= o.get('lines', 1.0)
        mul([0.8, 0.72, 0.7], lines * 0.75)
        # hollows hold less light
        c *= (0.42 + 0.58 * smooth(0.0, 0.95, AO))[:, None] ** np.array([0.9, 1.0, 1.02])
        nost = g(x - 0.0088, 0.0042) * g(y + 0.0505, 0.0026) * front
        mul([0.25, 0.16, 0.14], nost)
        # (a tan is olive before it is red: a low sun does the rest)
        c = c * 0.84 + (c @ [0.3, 0.59, 0.11])[:, None] * 0.16
        # ---- hair in the alpha: brows drawn hair by hair, the roots of the beard and the scalp
        a = np.zeros(len(Q))
        yb = np.interp(x, [0.006, 0.02, 0.036, 0.05, 0.058], [0.0175, 0.0215, 0.0235, 0.0185, 0.0125]) + o.get('brow_y', 0)
        wb = np.interp(x, [0.004, 0.012, 0.03, 0.05, 0.06], [0.003, 0.0056, 0.0052, 0.0028, 0.0008]) * o.get('brow_w', 1.0)
        lean = np.interp(x, [0.0, 0.015, 0.035, 0.06], [0.2, 0.7, 1.5, 2.2])         # brow hairs turn from upright to level
        s1 = noise3(np.stack([(x * 1.0 - (y - yb) * lean) * 1500, (y - yb) * 60, np.zeros_like(x) + 2.5 + (Q[:, 0] > 0)], 1), 61)
        bw = smooth(1.25, 0.35, np.abs(y - yb) / np.maximum(wb, 1e-5) + 0.6 * (noise3(Q * 900, 63) - 0.5)) * smooth(0.0065, 0.0125, x + 0.004 * (noise3(Q * 700, 64) - 0.5)) * (x < 0.06)
        a = np.maximum(a, bw * smooth(0.25, 0.75, s1 + 0.25 * bw) * front * 0.95)
        lash = smooth(0.0021, 0.0004, np.abs(ey - (0.0062 * np.sqrt(np.clip(1 - (ex / 0.0165) ** 2, 0, 1)) + 0.0008))) * smooth(0.0175, 0.015, np.abs(ex)) * front
        a = np.maximum(a, 0.0 * lash)
        strand = noise3(np.stack([ph * 14 + 3 * fbm(Q * 60, 71, 2), y * 95, z * 0], 1), 72)
        if beard:
            roots = smooth(-0.004, 0.006, bd + 0.007 * (fbm(Q * 160, 75, 3) - 0.5))
            stub = smooth(-0.019, -0.002, bd + 0.004 * (noise3(Q * 300, 77) - 0.5))
            a = np.maximum(a, roots * (0.55 + 0.45 * strand))
            dots = smooth(0.62, 0.8, noise3(Q * 1100, 78))
            a = np.maximum(a, stub * (0.18 + 0.4 * dots))
            mul([0.86, 0.88, 0.92], stub)
        if hair:
            hr = smooth(-0.005, 0.006, sc + 0.010 * (fbm(np.stack([ph * 1.2, y * 30, z * 0], 1), 81, 3) - 0.5))
            a = np.maximum(a, hr * (0.6 + 0.4 * strand))
        # ---- relief
        hgt = -0.00055 * lines + 0.00012 * (noise3(Q * 520, 91) - 0.5) + 0.00016 * (fbm(Q * 260, 92, 2) - 0.5) + 0.0003 * a * (s1 * (bw > 0) + strand * (bw <= 0) - 0.5)
        rough = 0.56 + 0.08 * (n2 - 0.5) - 0.13 * g(x, 0.02) * smooth(0.06, 0.03, np.abs(y - 0.02)) * front - 0.1 * g(x, 0.008) * g(y + 0.03, 0.02) * front - 0.18 * smooth(0.3, 0.8, lp) + 0.1 * a
        rgb = np.clip(c * 0.5, 0, 1) ** (1 / 2.2)
        col = np.concatenate([rgb, np.clip(a, 0, 1)[:, None]], 1).reshape(H, W, 4)
        nrm = self.relief(uv, tri, P, n, hgt.reshape(H, W), W, H, rough.reshape(H, W))
        return col, nrm, cov

    def lids(self):
        """the opening between the lids, both eyes: [(centre of the ball, its radius, xs, lower lid, upper lid)], heights and xs from the
        ball's centre, metres; where the lids meet the two are equal"""
        from mathutils import Vector
        from mathutils.bvhtree import BVHTree
        b, out = self.base, []
        bv = BVHTree.FromPolygons([tuple(q) for q in self.p], [tuple(map(int, q)) for q in self.quads])
        for s in 'lr':
            p = self.p[np.unique(b.f[b.faces(f'helper-{s}-eye')])]
            c, r = (p.min(0) + p.max(0)) / 2, (p.max(0) - p.min(0)).mean() / 2
            xs = np.linspace(-1.02, 1.02, 41) * r
            lo, hi = [], []
            for x in xs:
                ok = []
                for y in np.arange(-.9, .9, .025) * r:
                    k = r * r - x * x - y * y
                    q = bv.ray_cast(Vector((c[0] + x, c[1] + y, c[2] - .06)), Vector((0, 0, 1)), .2)[0]
                    if k > 0 and (q is None or q.z > c[2] - k ** .5):
                        ok.append(y)
                lo.append(min(ok) if ok else np.nan); hi.append(max(ok) if ok else np.nan)
            lo, hi = np.array(lo), np.array(hi)
            g = np.isfinite(lo)
            mid = np.interp(xs, xs[g], ((lo + hi) / 2)[g])
            out.append((c, r, xs, np.where(g, lo, mid), np.where(g, hi, mid)))
        return out

    def local_uv(self, uv):
        """MakeHuman's head chart fills the tile; the ears go into its empty corners"""
        u = np.empty_like(uv)
        ear = uv[:, 0] < 0.2
        u[:, 0] = (uv[:, 0] - 0.638) / 0.362
        u[:, 1] = (uv[:, 1] - 0.145) / 0.678
        neck = (uv[:, 1] > 0.83) & ~ear                                      # the top of the torso chart: under the collar
        u[neck, 0] = 0.928 + (uv[neck, 1] - 0.8357) / 0.1383 * 0.066           # (turned, along the tile's empty lower right edge)
        u[neck, 1] = 0.803 + (uv[neck, 0] - 0.231) / 0.299 * 0.190
        u[ear, 0] = 0.005 + (uv[ear, 0] - 0.0105) / 0.145 * 0.40
        u[ear, 1] = 0.002 + (uv[ear, 1] - 0.545) / 0.093 * 0.128
        return np.clip(u, 0.002, 0.998)

    def relief(self, uv, tri, P, n, h, W, H, rough):
        """the fine normal of the subdivided head plus the height field h, in the frame of the low mesh's smooth normals"""
        lo = self.smooth_normals(P)
        T, Bt = tangents(P, uv, tri, lo)
        e = encode_normals(n, lo, T, Bt)
        im, _ = raster(self.local_uv(uv), tri, np.concatenate([e, np.linalg.norm(P[tri[:, 1]] - P[tri[:, 0]], axis=1).mean() * np.ones((len(P), 1))], 1), W, H, 8)
        # texel size in metres along u and v, from the charts' mean scale
        a, b, c = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]
        lu = self.local_uv(uv) * [W, H]
        ar3 = np.linalg.norm(np.cross(b - a, c - a), axis=1).sum()
        d1, d2 = lu[tri[:, 1]] - lu[tri[:, 0]], lu[tri[:, 2]] - lu[tri[:, 0]]
        ar2 = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum()
        px = np.sqrt(ar3 / max(ar2, 1e-9))
        gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px)
        gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px)
        r = np.empty((H, W, 3), np.float32)
        r[..., 0] = im[..., 0] - np.clip(gx, -0.8, 0.8) * 0.5
        r[..., 1] = im[..., 1] - np.clip(gy, -0.8, 0.8) * 0.5
        r[..., 2] = np.clip(rough, 0.05, 1)
        return r

    def soft_normals(self):
        """the true normals a little eased: what a mesh of a thousand triangles can carry (the pores' and wrinkles' own
        normals, picked up at single vertices, stood on it as facets)"""
        P, tri, uv, A = self.hi
        k = self._key(P)
        return vnormals(smooth_field(P, tri, 5, 0.5, k), tri, k)

    def smooth_normals(self, P):
        """normals of a gently smoothed head: what the reduced meshes carry, and what the normal map is relative to"""
        P_, tri, uv, A = self.hi
        k = self._key(P_)
        s = smooth_field(P_, tri, 14, 0.5, k)
        n = vnormals(s, tri, k)
        return n

    @staticmethod
    def _key(P):
        _, inv = np.unique(np.round(P * 1e6).astype(np.int64), axis=0, return_inverse=True)
        return inv.reshape(-1)

    # ---- hair and beard ------------------------------------------------------------------------------------------
    def shell(self, kind, thick, drop=(0, -0.8, -0.1), rows=4, lv=1, wave=0.0):
        """The skin's own faces where the hair grows, raised into the hair's outer surface. Every vertex carries `edge`: 1 at the
        roots' border (the strand texture is cut there hair by hair) to 0 inside. thick(q, inside) -> metres."""
        P, tri, uv, A, src = subdivide(self.p, self.quads, self.uvq, lv, np.concatenate([self.morph, self.q], 1))
        q = A[:, 3:6]
        bd, sc, ph = self.fields(q)
        m = bd if kind == 'beard' else sc
        m = np.where(uv[:, 0] < 0.2, -1, m)
        out = 0.004
        keep = (m[tri] > -out).all(1) & (m[tri].max(1) > 0)
        tri = tri[keep]
        ids, inv = np.unique(self._key(P)[tri], return_inverse=True)
        first = np.zeros(self._key(P).max() + 1, int)
        first[self._key(P)] = np.arange(len(P))
        v = first[ids]
        tri = inv.reshape(-1, 3)
        # keep the largest connected piece(s): stray faces of the collar are dropped
        P, q, m, mo, ph = P[v], q[v], m[v], A[v][:, :3], ph[v]
        n0 = vnormals(P, tri)
        ins = np.clip((m + out) / 0.012, 0, 1)
        # it rises from the skin at half a right angle at most: a shell that stood off at its border showed light behind it at
        # the corners of the mouth
        th = np.minimum(smooth_field((thick(q, ins, ph) * self.hs)[:, None], tri, 6, 0.5)[:, 0], 0.0008 + 0.5 * np.maximum(0, m))
        dr = np.array(drop)
        p2 = P + n0 * th[:, None] + dr * (th * smooth(0.2, 1, ins))[:, None]
        if wave:
            p2 += n0 * ((fbm(np.stack([ph * 0.55, q[:, 1] * 38, q[:, 2] * 0], 1), 11, 3) - 0.5) * wave * ins)[:, None]
        # eased, and held to the skin along its border: hair grows out of the face, it does not hang before it
        p2 = P + smooth_field(p2 - P, tri, 12, 0.5) * smooth(-out * 0.6, 0.012, m)[:, None] + n0 * 0.0007
        edge = np.clip(1 - (m + out) / (0.013 if kind == 'beard' else 0.009), 0, 1)       # (it starts sparse)
        # texture: round the head (mirrored left and right, the halves shifted) and down along the hair
        sx = np.sign(q[:, 0])
        u = ph / 180 * 0.29
        along = -q[:, 1] + 0.25 * np.abs(q[:, 2] - ZC) * (kind != 'beard')
        return dict(p=p2, tri=tri, n0=n0, edge=edge, u=u, along=along, side=sx, morph=mo, ph=ph, q=q, m=m, root=P, th=th)
