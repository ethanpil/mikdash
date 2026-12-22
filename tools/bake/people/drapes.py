"""Drapes the cast's tunics (slow: some minutes each) and keeps each as <work>/<name>.pkl for bake.py.
(the mantle starts from the sheet human.js draws: node sheets.mjs <work dir> first)
  python drapes.py <mh dir> <rigs.json> <cloth exe> <work dir> [name …]"""
import json
import pickle
import sys
import bpy  # noqa: F401 (its mathutils)
import numpy as np
import mh
import fit
import garment
from faces import MIX
from bakelib import smooth, vnormals


def ketonet(F):
    """the kohen's: to the heel, sleeves to the wrist, girded over the heart (Rambam Klei HaMikdash 8:17, 8:19; Zevachim 18a)"""
    J = F['J']
    G = dict(top=1.385, chest=.30, hem=.455, flare_from=.3, cuff_x=.785, scye=.2, cuff=.108, neck=.078, neck_front=.05, neck_back=.006, length=1.278, belt=.285)
    return G, dict(gy=J['chest'][1] - .035, zc=-.012, rx=.152, rz=.114, cuff_y=J['hand_l'][1] + .004)


def tunic_long(F):
    """girded at the waist, to a hand above the ankle, sleeves to the wrist"""
    J = F['J']
    G = dict(top=1.385, chest=.31, hem=.42, flare_from=.4, cuff_x=.775, scye=.215, cuff=.13, neck=.085, neck_front=.06, neck_back=.008, length=1.235, belt=.42)
    return G, dict(gy=J['spine'][1] + .005, zc=-.004, rx=.152, rz=.116, cuff_y=J['hand_l'][1] + .012)


def tunic_short(F):
    """girded at the waist, to mid-shin, sleeves to the elbow"""
    J = F['J']
    G = dict(top=1.385, chest=.33, hem=.40, flare_from=.4, cuff_x=.525, scye=.24, cuff=.19, neck=.085, neck_front=.06, neck_back=.008, length=1.09, belt=.42)
    return G, dict(gy=J['spine'][1] + .005, zc=-.004, rx=.152, rz=.116, cuff_y=-9)


def meil(F):
    """the me'il: no sleeves (the armhole is cut at the shoulder's point), wide, to the feet, over the ketonet; the ephod's belt girds it at the
    heart. It is draped on a body with thicker arms, whose sleeves it must clear"""
    J = F['J']
    G = dict(top=1.40, chest=.31, hem=.50, flare_from=.25, cuff_x=.3166, scye=.27, cuff=.27, shoulder=.205, neck=.082, neck_front=.05, neck_back=.006, length=1.235, belt=.30)
    return G, dict(gy=J['chest'][1] - .035, zc=-.012, rx=.163, rz=.125, cuff_y=-9)


def clothed(B, F, work):
    """what the loose cloths lie on: the draped long tunic, closed, and the body in it"""
    x, G = pickle.load(open(f'{work}/tunic_long.pkl', 'rb'))[:2]
    t, v = garment.close_loops(G.tri, x)
    return [(v, t)] + [q[:2] for q in garment.body_parts(B, F)]


def uncrumple(p, tri, rounds=120):
    """where the solver left the cloth crushed at the size of its mesh, it is smoothed until it is not; the folds stay"""
    from bakelib import smooth_field
    p = p.copy()
    for _ in range(rounds):
        d = np.linalg.norm(smooth_field(p, tri, 1, 1.) - p, axis=1)
        w = (d > .0014).astype(float)
        w = np.minimum(smooth_field(w[:, None], tri, 14, .5) * 6, 1)
        if w.max() <= 0:
            break
        p += (smooth_field(p, tri, 3, .6) - p) * w
    return p


def shell(D, thick=.012):
    """a draped sheet as a closed plate, for another cloth to lie on"""
    from bakelib import vnormals
    p, tri, nu, nv = D['p'], D['tri'], D['nu'], D['nv']
    n = vnormals(p, tri)
    g = np.arange(len(p)).reshape(nv + 1, nu + 1)
    a = np.concatenate([g[0, :-1], g[:-1, -1], g[-1, :0:-1], g[:0:-1, 0]])
    b = np.roll(a, -1)
    k = len(p)
    return np.vstack([p + n * thick / 2, p - n * thick / 2]), np.concatenate([tri, tri[:, ::-1] + k, np.stack([a, b, a + k], 1), np.stack([b, b + k, a + k], 1)])


def even(p, nu, nv, side):
    """the arm's fold on one side came out crushed: that side is made from the other's (`side` -1: from x < 0), the middle of the back
    keeps its own folds, which are not alike left and right"""
    q = p.reshape(nv + 1, nu + 1, 3)
    m = q[:, ::-1] * [-1, 1, 1]
    i = (np.arange(nu + 1) - nu / 2) / nu * np.sign((q[:, -1, 0] - q[:, 0, 0]).mean()) * -side          # (0 in the middle of the back, + toward the crushed side)
    w = smooth(.06, .17, i)[None, :, None]
    return (q + (m - q) * w).reshape(-1, 3)


def mantle(B, F, exe, work, h=.0105, full=1.12):
    """the tallit: the smooth sheet of human.js mantle() (sheets.mjs), its cloth wider than its place by `full` below the
    shoulders, held at the neck and let fall: what is too much gathers in folds. It is a stiff woollen cloth with little to spare: a
    fuller, softer one fell in folds so narrow that they went through one another once it had its thickness"""
    m = json.load(open(f'{work}/mantle.json'))
    S = np.array(m['p']).reshape(m['nv'] + 1, m['nu'] + 1, 3)
    seg = np.linalg.norm(np.diff(S, axis=1), axis=2)
    dn = np.linalg.norm(np.diff(S, axis=0), axis=2)
    nu, nv = int(seg.sum(1).max() * full / h), int(dn.sum(0).max() / h)
    # even steps down every column
    a = np.concatenate([np.zeros((1, S.shape[1])), np.cumsum(dn, 0)]) / dn.sum(0)
    r = np.linspace(0, 1, nv + 1)
    C = np.stack([[np.interp(r, a[:, i], S[:, i, c]) for c in range(3)] for i in range(S.shape[1])], 2)      # (3, nv+1, cols)
    c = np.linspace(0, m['nu'], nu + 1)
    i0 = np.minimum(c.astype(int), m['nu'] - 1)
    X = (C[:, :, i0] * (1 - (c - i0)) + C[:, :, i0 + 1] * (c - i0)).transpose(1, 2, 0)
    tri, ij = garment.grid_tris(nu, nv)
    # the flat measure: every cell its own rectangle
    lu, lv = np.linalg.norm(np.diff(X, axis=1), axis=2), np.linalg.norm(np.diff(X, axis=0), axis=2)
    # (fullest in the middle of the back and of the front panels, hardly at the panels' outer edges and over the arms, where it
    # stood out in wings)
    e = np.minimum(np.arange(nu) + .5, nu - np.arange(nu) - .5) / nu
    cn = m['corner']
    fu = 1 + (full - 1) * np.where(e < cn, np.clip((cn * .85 - e) / (cn * .35), 0, 1), np.clip((e - cn - .10) / .08, 0, 1)) 
    fu += .02
    lu = (lu[:-1] + lu[1:]) / 2 * (1 + (fu - 1) * np.clip(r[:-1, None] / .25, 0, 1) ** 1.3)
    lv = (lv[:, :-1] + lv[:, 1:]) / 2
    ci, cj = ij[..., 0].min(1), ij[..., 1].min(1)
    cor = np.stack([(ij[..., 0] - ci[:, None]) * lu[cj, ci][:, None], -(ij[..., 1] - cj[:, None]) * lv[cj, ci][:, None]], -1)
    x = X.reshape(-1, 3).copy()
    x += np.random.default_rng(4).normal(0, .0015, x.shape)
    out = x - [0, 0, F['J']['chest'][2]]
    out[:, 1] = 0
    j = np.repeat(np.arange(nv + 1), nu + 1) / nv
    x += out / np.maximum(np.linalg.norm(out, axis=1), 1e-6)[:, None] * (.03 * np.clip(j / .1, 0, 1))[:, None]
    w = np.where(j < .008, 0., 1.)
    y = garment.drape_sheet(exe, f'{work}/mantle', x, tri, cor, w, clothed(B, F, work), bend=3e-7, thick=.006, selfd=.008, fric=.28, frames=420)
    y = even(uncrumple(y, tri), nu, nv, -1)
    k = int(round(cn * .70 * nu))          # (where the draped edge turns up toward the arm)
    corners = [nv * (nu + 1) + i for i in (1, nu - 1, k, nu - k)]           # where the tzitzit hang
    return dict(corners=corners, p=y, tri=tri, nu=nu, nv=nv, uv=np.stack([np.tile(np.linspace(0, lu.sum(1).max(), nu + 1), nv + 1), -np.repeat(r * lv.sum(0).max(), nu + 1)], 1))


def veil(B, F, exe, work, wide=1.15, long=1.24, h=.0095, name='veil', close=True):
    """a cloth laid over the head: its front edge lies along the hair line from temple to temple (close: along the
    brows and down before the ears to under the jaw, so that no hair shows), the rest falls as it will, over the mantle"""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    f = B.f[B.faces('body')]
    t = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])
    bv = BVHTree.FromPolygons([tuple(q) for q in F['p']], [tuple(map(int, q)) for q in t])
    e, hs = F['eye'], F['hs']
    c = np.array([0, e[1] + .03 * hs, .075 * hs])              # the skull's middle
    def skin(d, lift):
        d = np.asarray(d, float) / np.linalg.norm(d)
        r = .165 + .07 * max(0, -d[2]) * (d[1] > -.2)        # (from before the brow; lower down the shoulders are in the way)
        q = bv.ray_cast(Vector(c + d * r), Vector(-d), r)[0]
        return np.array(q) + d * lift
    # the middle line: brow, crown, nape, then down behind the shoulders
    mid = [skin([0, np.sin(a), -np.cos(a)], .013) for a in np.radians(np.linspace(3 if close else 14, 165, 40))]
    mid += [mid[-1] + [0, -.02 * i, .012 * i] for i in range(1, 60)]
    mid = np.array(mid)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(mid, axis=0), axis=1))])
    nu, nv = 2 * int(wide / h / 2), int(long / h)
    sv = np.linspace(0, long, nv + 1)
    M = np.stack([np.interp(sv, s, mid[:, k]) for k in range(3)], 1)
    xs = np.linspace(-wide / 2, wide / 2, nu + 1)
    X = np.repeat(M[:, None], nu + 1, 1)
    X[..., 0] += xs
    X[..., 1] += .01 * (np.abs(xs) > .06)
    w = np.ones(X.shape[:2])
    for i, a in enumerate(xs):
        if abs(a) <= .098 * hs:                       # along the brow and down to the temples
            g = a / (.092 * hs)
            # (close: at the brows, so that no hair shows; else at the hair line)
            X[0, i] = skin([np.sin(g), .055 - .02 * g * g if close else .25 - .13 * g * g, -np.cos(g)], .013 if close else .008)
            w[0, i] = 0
        elif close and abs(a) <= .215:
            t = (abs(a) - .098 * hs) / (.215 - .098 * hs)
            az = np.radians(61 + 10 * t)
            X[0, i] = skin([np.sign(a) * np.sin(az), .032 - .957 * t, -np.cos(az)], .013 + .002 * t)
            w[0, i] = 0
    tri, ij = garment.grid_tris(nu, nv)
    cor = np.stack([xs[ij[..., 0]], -sv[ij[..., 1]]], -1)
    x = X.reshape(-1, 3) + np.random.default_rng(2).normal(0, .0006, (X.shape[0] * X.shape[1], 3))
    y = garment.drape_sheet(exe, f'{work}/{name}', x, tri, cor, w.ravel(), clothed(B, F, work) + [shell(pickle.load(open(f'{work}/mantle.pkl', 'rb')))], bend=3e-7, thick=.008, selfd=.008, fric=.5, frames=340)
    y = uncrumple(y, tri)
    return dict(p=y, tri=tri, nu=nu, nv=nv, uv=np.stack([np.tile(xs, nv + 1), -np.repeat(sv, nu + 1)], 1))


SHEETS = dict(mantle=mantle, veil=veil, headcloth=lambda *a: veil(*a, wide=.95, long=.80, name='headcloth', close=False))
KINDS = dict(ketonet=ketonet, meil=meil, tunic_long=tunic_long, tunic_short=tunic_short)

if __name__ == '__main__':
    D, rigs, exe, work, *names = sys.argv[1:]
    B = mh.Base(f'{D}/base.obj', f'{D}/mh/makehuman/data', f'{D}/default_weights.mhw')
    F = fit.fit(B, B.shape(MIX['mature']), json.load(open(rigs))['man'])
    parts = garment.body_parts(B, F)
    for n in names or [*KINDS, *SHEETS]:
        if n in SHEETS:
            pickle.dump(SHEETS[n](B, F, exe, work), open(f'{work}/{n}.pkl', 'wb'))
            continue
        o, p = KINDS[n](F)
        G = garment.Tunic(o, h=.0066)
        on = parts if n != 'meil' else [parts[0]] + [(v + vnormals(v, t) * .014, t, *q) for v, t, *q in parts[1:]]
        x = garment.drape(exe, f'{work}/{n}', G, on, wrist=F['J']['hand_r'], cuff_r=.036, bend=1.2e-6, sub=18, fric=.35, **p)
        pickle.dump((x, G), open(f'{work}/{n}.pkl', 'wb'))
