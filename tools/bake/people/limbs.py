"""Hands with the wrist, forearms, feet with the ankle, shins: the left ones of a fitted MakeHuman body with painted skin
(the figure's right ones are their mirror images)."""
import numpy as np
import fit
from bakelib import unit, vnormals, smooth_field, tangents, raster, encode_normals, noise3, fbm, smooth, ao, subdivide

G = lambda x, s: np.exp(-(x / s) ** 2)


def hand_weights(F, W, names, idx, B):
    """MakeHuman's finger bones onto the rig's: the index on idx/idx2, the other three on fing/fing2, the thumb on thb"""
    out = np.zeros((len(idx), B['n']))
    for j, n in enumerate(names):
        w = W[idx, j]
        if not w.any():
            continue
        s = fit.seg_of(n)
        b, sd = s[:-2], s[-2:]
        t = {'palm': 'hand', 'farm': 'farm', 'uarm': 'uarm', 'clav': 'clav', 'thigh': 'thigh', 'shin': 'shin', 'foot': 'foot', 'toe': 'toe'}.get(b)
        if t is None and b[0] == 'f' and b[1:].isdigit():
            k, q = int(b[1]), int(b[2])
            t = 'thb' if k == 1 else ('idx' if k == 2 else 'fing') + ('' if q == 1 else '2')
        t = (t + sd) if t else ('chest' if s in ('chest', 'head') else 'pelvis')
        out[:, B[t]] += w
    return out / np.maximum(out.sum(1, keepdims=True), 1e-9)


def gather(uvq, gap=.004):
    """the chart's pieces side by side, the largest first: a wrist's strip lying far off in the source's layout left the hand a
    quarter of its tile"""
    k = np.unique(np.round(uvq.reshape(-1, 2) * 1e5).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1, 4)
    lab = np.arange(k.max() + 1)
    while True:
        new = lab.copy()
        np.minimum.at(new, k.reshape(-1), np.repeat(lab[k].min(1), 4))
        if (new == lab).all():
            break
        lab = new
    fl, out, x = lab[k[:, 0]], uvq.copy(), 0
    c = [(np.ptp(uvq[fl == l].reshape(-1, 2), axis=0), l) for l in np.unique(fl)]
    for d, l in sorted(c, key=lambda q: -q[0][0] * q[0][1]):
        m = fl == l
        out[m] += [x, 0] - uvq[m].reshape(-1, 2).min(0)
        x += d[0] + gap
    return out


class Limb:
    """kind: 'hand' | 'farm' | 'foot' | 'shin'"""

    def __init__(self, base, F, bones, kind):
        self.kind, self.F = kind, F
        J, p = F['J'], F['p']
        self.p = p
        fb = base.faces('body')
        f, ft = base.f[fb], base.ft[fb]
        A = F['acc']
        z = np.zeros(len(p))
        arm = sum((w for n, w in A.items() if n.endswith('_l') and (n[:4] in ('uarm', 'farm', 'palm') or n[0] == 'f' and n[1].isdigit())), z)
        leg = sum((w for n, w in A.items() if n in ('thigh_l', 'shin_l', 'foot_l', 'toe_l')), z)
        ax = unit(J['hand_l'] - J['farm_l'])
        s = (p - J['hand_l']) @ ax                       # along the forearm, + toward the fingers
        lf = np.linalg.norm(J['hand_l'] - J['farm_l'])
        y = p[:, 1]
        if kind == 'hand':
            m = (arm > 0.5) & (s > -0.05)
        elif kind == 'farm':
            m = (arm > 0.5) & (s < -0.014) & (s > -lf - 0.10)             # (from well under the hand's upper edge: a boy's hand is scaled apart from his arm)
        elif kind == 'foot':
            m = (leg > 0.5) & (y < 0.26)
        else:
            m = (leg > 0.5) & (y > 0.182) & (y < 0.60)           # (over the foot's upper edge)
        keep = m[f].all(1)
        self.quads, self.uvq = f[keep], base.vt[ft[keep]].copy()
        self.uvq = gather(self.uvq)
        self.bones = bones
        self.joints, self.nails = (F['fingers'], F['nails']) if kind == 'hand' else (F['toes'], F['toenails'])
        self.W, self.names = base.weights()

    def build(self, W, H, dirt=0.0):
        kind, J = self.kind, self.F['J']
        P, tri, uv, _, src = subdivide(self.p, self.quads, self.uvq, 2 if kind in ('hand', 'foot') else 1)
        # the chart fills the tile
        lo, hi = uv.min(0), uv.max(0)
        px = min((W - 12) / (hi[0] - lo[0]), (H - 12) / (hi[1] - lo[1]))
        uv = (uv - lo) * px / [W, H] + [6 / W, 6 / H]
        key = np.unique(np.round(P * 1e6).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1)
        n = vnormals(P, tri, key)
        oc = ao(P, tri, dist=0.05, samples=64)
        im, cov = raster(uv, tri, np.concatenate([P, n, oc[:, None]], 1), W, H, 8)
        S = im.reshape(-1, 7)
        Q, N, AO = S[:, :3], unit(S[:, 3:6]), S[:, 6]
        c = np.ones((len(Q), 3))
        def mul(col, k): c.__imul__(1 + (np.array(col) - 1) * np.clip(k, 0, 1)[:, None])
        c *= (0.93 + 0.13 * fbm(Q * 60, 3, 3))[:, None]
        c *= (0.95 + 0.1 * fbm(Q * 260, 5, 2))[:, None]
        h = 0.00022 * (fbm(Q * 420, 7, 2) - 0.5)
        rough = np.full(len(Q), 0.6)
        if kind == 'hand':
            d = unit(J['fing_l'] - J['hand_l'])
            dors = smooth(-0.1, 0.5, N @ np.array([-1.0, 0, 0]))
            palm = 1 - smooth(-0.6, 0.0, N @ np.array([-1.0, 0, 0]))
            mul([1.06, 0.98, 0.97], palm); c *= (1 + 0.12 * palm)[:, None]
            # knuckles and finger joints: ruddier, creased
            jn = np.zeros(len(Q))
            for a in self.joints:
                r = np.linalg.norm(Q - a, axis=1)
                jn = np.maximum(jn, G(r, 0.0105))
            mul([0.92, 0.78, 0.74], jn * (0.45 + 0.4 * dors))
            t = Q @ d
            h -= 0.00035 * jn * dors * smooth(0.55, 0.9, noise3(np.stack([t * 900, Q[:, 2] * 90, Q[:, 0] * 0], 1), 11))
            # tendons and veins on the back
            veins = 1 - np.abs(2 * fbm(np.stack([Q[:, 2] * 70, t * 20, t * 0], 1), 13, 2) - 1)
            v = smooth(0.86, 0.98, veins) * dors * smooth(0.0, 0.3, 1 - jn)
            h += 0.0005 * v; mul([0.93, 0.95, 0.97], v)
            for a, b in self.nails:
                # an oval plate on each fingertip's back
                e = Q - a
                along, side = e @ b[0], e @ b[1]
                nz = N @ b[2]
                r = np.hypot(along / 0.0066, side / 0.0052)
                k = smooth(1.05, 0.9, r) * smooth(0.25, 0.5, nz) * (np.abs(e @ b[2]) < 0.013)
                mul([1.14, 0.98, 0.95], k); rough = rough * (1 - k) + 0.34 * k
                rim = smooth(0.8, 1.0, r) * smooth(1.3, 1.05, r) * smooth(0.2, 0.5, nz) * (np.abs(e @ b[2]) < 0.013)
                mul([0.68, 0.52, 0.48], rim * 0.8); h += 0.0004 * k - 0.0002 * rim
                tip = smooth(0.62, 0.8, along / 0.0066) * k
                mul([1.12, 1.14, 1.12], tip)
        elif kind == 'foot':
            sole = smooth(0.35, 0.8, -N[:, 1])
            mul([0.8, 0.74, 0.68], sole)
            dust = smooth(0.035, 0.004, Q[:, 1])
            mul([0.82, 0.76, 0.68], dust * (0.5 + 0.5 * fbm(Q * 90, 17, 3)))
            jn = np.zeros(len(Q))
            for a in self.joints:
                jn = np.maximum(jn, G(np.linalg.norm(Q - a, axis=1), 0.012))
            mul([0.93, 0.8, 0.76], jn * 0.6)
            for a, b in self.nails:
                e = Q - a
                along, side = e @ b[0], e @ b[1]
                sz = b[3]
                r = np.hypot(along / (0.0062 * sz), side / (0.0062 * sz))
                k = smooth(1.05, 0.88, r) * smooth(0.2, 0.5, N @ b[2])
                mul([1.12, 1.0, 0.95], k); rough = rough * (1 - k) + 0.4 * k
                rim = smooth(0.8, 1.0, r) * smooth(1.35, 1.05, r) * smooth(0.2, 0.5, N @ b[2])
                mul([0.62, 0.5, 0.45], rim * 0.8); h += 0.0004 * k
            tend = 1 - np.abs(2 * noise3(np.stack([Q[:, 0] * 75, Q[:, 2] * 7, Q[:, 0] * 0], 1), 19) - 1)
            h += 0.0008 * smooth(0.7, 1, tend) * smooth(0.3, 0.8, N[:, 1]) * smooth(0.02, 0.05, Q[:, 1])
        c *= (0.40 + 0.60 * smooth(0.0, 0.95, AO))[:, None] ** np.array([0.8, 1.0, 1.05])
        a = np.zeros(len(Q))
        if kind in ('farm', 'shin'):      # short dark hairs lying down the limb
            hx = noise3(np.stack([np.arctan2(N[:, 0], N[:, 2]) * 60, Q[:, 1] * 160, Q[:, 0] * 0], 1), 23)
            a = 0.35 * smooth(0.7, 0.9, hx)
        rgb = np.clip(c * 0.5, 0, 1) ** (1 / 2.2)
        col = np.concatenate([rgb, a[:, None]], 1).reshape(H, W, 4)
        # normals
        sm = smooth_field(P, tri, 8, 0.5, key)
        n0 = vnormals(sm, tri, key)
        T, Bt = tangents(P, uv, tri, n0)
        e, _ = raster(uv, tri, encode_normals(n, n0, T, Bt), W, H, 8)
        # metres a texel, from the chart's mean scale
        d1, d2 = (uv[tri[:, 1]] - uv[tri[:, 0]]) * [W, H], (uv[tri[:, 2]] - uv[tri[:, 0]]) * [W, H]
        mpp = np.sqrt(np.linalg.norm(np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]]), axis=1).sum() /
                      np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum())
        hh = h.reshape(H, W)
        gx, gy = (np.roll(hh, -1, 1) - np.roll(hh, 1, 1)) / (2 * mpp), (np.roll(hh, -1, 0) - np.roll(hh, 1, 0)) / (2 * mpp)
        nrm = np.stack([e[..., 0] - np.clip(gx, -.8, .8) * .5, e[..., 1] - np.clip(gy, -.8, .8) * .5, rough.reshape(H, W)], -1)
        w = hand_weights(self.F, self.W, self.names, np.arange(len(self.p)), self.bones)
        # weights of the subdivided vertices: from the nearest original one's neighbourhood
        from mathutils import kdtree
        ids = np.unique(self.quads)
        kd = kdtree.KDTree(len(ids))
        for i, v in enumerate(ids):
            kd.insert(self.p[v], i)
        kd.balance()
        Wv = np.zeros((len(P), w.shape[1]))
        for i, q in enumerate(P):
            r = kd.find_n(q, 4)
            ww = np.array([1 / (d + 1e-5) ** 2 for _, _, d in r])
            Wv[i] = (w[ids[[k for _, k, _ in r]]] * ww[:, None]).sum(0) / ww.sum()
        return dict(p=P, tri=tri, uv=uv, n=n0, n1=n, W=Wv, ao=oc), col, nrm
