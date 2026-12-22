"""Turns the baked pieces (head.py, limbs.py, garment.py, headgear.py) into the parts and atlas tiles of the app.

A part's vertices: p, n0 (the smooth normal the reduced meshes carry and the normal maps are relative to), nt (the true normal,
for the far levels), uv (atlas), W (bone weights), mo (x,y,z of the face's variation, w fullness along the normal), edge (hair).
"""
import numpy as np
import skin
from limbs import hand_weights
from bakelib import unit, vnormals, smooth_field, tangents, raster, encode_normals, noise3, fbm, smooth, ao, save_part, unpinch

WOOL_M = 4.85            # … of the tunics' wool, whose folds are broader (material.js, patterns 47, 48)
CLOTH_M = 3.0            # metres of cloth to one unit of the cloth atlas (material.js uses it for the weave)
CLS = dict(FIX=0, SKIN=1, HAIR=2, GA=3, GB=4, STRIPE=5)
GRP = dict(MANTLE=1, HEADCLOTH=2, HEADGEAR=4, BARE=5, HAIR=6, SHAVEN=7, BEARD=8, SHAVEN_FACE=9, AVNET=10, HAIR_OPEN=11)
PAT = dict(SKIN=41, CLOTH_BOX=42, HAIR=43, CLOTH=44, FLEECE=45, HIDE=46, EYE=22, AVNET=5, LINEN=8, WOOL=3, CLOTH_WOOL=47, CLAVI=48, SKIN_PLAIN=1)


FLEECE, COAT = (.75, .5, .25, .25), (.5, .75, .125, .125)      # the repeating tiles in the skin atlas


def key_of(P):
    return np.unique(np.round(P * 1e6).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1)


def fullness(rig, p):
    """human.js bodyMorph: belly, hips and chest swell along the normal"""
    d = rig['dims']
    k = d['H'] / 1.67
    J = {n: np.array(q) for n, q in zip(rig['names'], rig['rest'])}
    sp, pv, ch, kn = J['spine'], J['pelvis'], J['chest'], J['shin_r']
    y = p[:, 1]
    rad = np.hypot(p[:, 0] / (d['hips'][0] * 1.08), p[:, 2] / (d['hips'][1] * 1.15))
    ins = 1 - smooth(1.2, 1.6, rad)
    f = 0.03 * np.exp(-((y - (sp[1] - 0.03 * k)) / (0.13 * k)) ** 2) * np.where(p[:, 2] < 0, 1, 0.45)
    f += 0.014 * np.exp(-((y - (pv[1] - 0.05 * k)) / (0.12 * k)) ** 2) + 0.008 * np.exp(-((y - ch[1]) / (0.08 * k)) ** 2)
    f += np.where(y < pv[1] - 0.1 * k, 0.012 * smooth(kn[1], pv[1] - 0.1 * k, y), 0)
    return np.where((y > ch[1] + 0.1 * k) | (y < kn[1]), 0, f * ins)


def rim(p, tri, where, reach=.03):
    """1 at the sheet's free edges that pass `where` (their points), falling to 0 `reach` metres off: pack.mjs keeps them finely"""
    k = key_of(p)
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    q, c = np.unique(np.sort(k[e], 1), axis=0, return_counts=True)
    free = np.isin(k, q[c == 1])
    v = p[free & where(p)]
    if not len(v):
        return np.zeros(len(p))
    d = np.full(len(p), 9.)
    for i in range(0, len(v), 200):
        d = np.minimum(d, np.linalg.norm(p[:, None] - v[None, i:i + 200], axis=2).min(1))
    return np.where(d < 1e-6, 1, .85 * smooth(reach, reach * .3, d))      # (1: the edge itself)


def put(name, out, p, tri, uv, n0, nt, W, mo=None, edge=None, vcol=None, **meta):
    n = len(p)
    if vcol is not None:
        meta['col'] = vcol
    save_part(out, name, p=p, tri=tri.astype(np.uint32), uv=uv, n0=n0, nt=nt, W=W, mo=np.zeros((n, 4)) if mo is None else mo,
              edge=np.zeros(n) if edge is None else edge, **meta)


def tile(atlas, rect, img):
    """rect (x, y, w, h) in 0..1 of the atlas; the image must have the tile's size"""
    H, W = atlas.shape[:2]
    x, y = int(round(rect[0] * W)), int(round(rect[1] * H))
    atlas[y:y + img.shape[0], x:x + img.shape[1]] = img


def tile_wrap(atlas, rect, img, pad=8):
    """a repeating tile with a margin of itself round it, for the filtering (material.js FLEECE / COAT)"""
    tile(atlas, rect, np.pad(img, ((pad, pad), (pad, pad), (0, 0)), mode='wrap'))


def into(uv, rect):
    return uv * [rect[2], rect[3]] + [rect[0], rect[1]]


# ------------------------------------------------------------------------------------------------- garment
def tunic_parts(name, out, x, G, F, rig, B, cloth, corner, meta, y_hem=None, under=(), clavi=None, M=CLOTH_M):
    """x: the draped vertices, G: its pattern (garment.Tunic), corner: (u, v) of its tile block in the cloth atlas"""
    H, W = cloth.shape[:2]
    J = F['J']
    ti = G.tri
    n = vnormals(x, ti)
    sm = smooth_field(x, ti, 30, 0.5)
    n0 = vnormals(sm, ti)
    n0 = unit(smooth_field(n0, ti, 6, 0.5))
    occ = ao(x, ti, others=[*under], dist=0.16, samples=64)
    occ = smooth_field(occ[:, None], ti, 2, 0.5)[:, 0]
    # (the cuffs turned over in the drape and lie in their own shade; the sleeve is cut there, so its end is in the light)
    end = smooth(.24, .17, G.o['cuff_x'] - np.abs(G.rest[:, 0])) * (G.rest[:, 1] > -G.o['scye'] - 1e-6)
    occ = occ + np.maximum(.84 - occ, 0) * end
    # charts: front, back, four sleeve halves
    nb = G.o['chest']
    cx = np.abs(G.corner[:, :, 0]).max(1)
    slv = (cx > nb + 1e-6) & (G.corner[:, :, 1].min(1) > -G.o['scye'] - 1e-6)
    sg = np.sign(G.corner[:, :, 0].mean(1))
    ch = np.where(slv, 2 + G.tside * 2 + (sg > 0), G.tside)
    wB = G.o['hem'] * 2 / M
    lB = G.o['length'] / M
    ls, hs = (G.o['cuff_x'] - nb) / M, G.o['scye'] / M
    u0, v0 = corner
    gap = 0.006
    org = [(u0 + wB / 2, v0 + lB), (u0 + wB * 1.5 + gap, v0 + lB)]
    ox = u0 + 2 * (wB + gap)
    for c in range(4):
        org.append((ox + (c % 2) * (ls + gap), v0 + (c // 2) * (hs + gap)))
    cor = G.corner / M
    cuv = np.empty_like(cor)
    for c in range(6):
        m = ch == c
        q = cor[m].copy()
        if c < 2:
            q[..., 0] = q[..., 0] * (1 if c == 0 else -1) + org[c][0]     # the back seen from behind
            q[..., 1] = q[..., 1] + org[c][1]
        else:
            q[..., 0] = np.abs(q[..., 0]) - nb / M + org[c][0]
            q[..., 1] = q[..., 1] + org[c][1] + hs
        cuv[m] = q
    print(name, 'charts', cuv.reshape(-1, 2).min(0), cuv.reshape(-1, 2).max(0), 'free x from', ox)
    # one vertex per (cloth vertex, chart)
    k = np.concatenate([ti.reshape(-1, 1), np.repeat(ch, 3)[:, None]], 1)
    uq, idx, inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
    tri = inv.reshape(-1, 3)
    vi = uq[:, 0]
    uv = cuv.reshape(-1, 2)[idx]
    P, N, N0, AO = x[vi], n[vi], n0[vi], occ[vi]
    T, Q = tangents(sm[vi], uv, tri, N0)
    e = encode_normals(unit(N + (N0 - N) * end[vi][:, None]) if G.o['cuff_x'] > .7 else N, N0, T, Q)     # (nor its creases: it is laid round the wrist below)
    im, cov = raster(uv, tri, np.concatenate([e, AO[:, None]], 1), W, H, 6)
    m = (im != 0).any(-1)
    cloth[..., :3][m] = im[m]
    if clavi:
        # the two woven stripes that run over the shoulders down the front and the back (dye mask in the alpha)
        for c in range(2):
            y0, y1 = int(org[c][1] * H - lB * H) - 4, int(org[c][1] * H) + 5
            for sg_ in (-1, 1):
                c0 = (org[c][0] + sg_ * clavi / M) * W
                xs = np.arange(int(c0 - 24), int(c0 + 25))
                cloth[max(0, y0):y1, xs, 3] = np.minimum(cloth[max(0, y0):y1, xs, 3], np.clip(np.abs(xs + .5 - c0) - .011 / M * W + .5, 0, 1))
    # weights
    r = G.rest[vi]
    ax = np.abs(r[:, 0])
    y = -r[:, 1]
    sc = G.o['scye']
    arm = np.where((ax > nb) & (y < sc + 1e-6), 1.0, smooth(nb * 0.48, nb * 0.95, ax) * smooth(sc + 0.05, sc - 0.03, y))
    Wt = skin.tunic(J, B, P, arm, J['thigh_r'][1] - 0.06 * rig['dims']['H'] / 1.67, y_hem if y_hem is not None else P[:, 1].min())
    mo = np.zeros((len(P), 4))
    mo[:, 3] = fullness(rig, P) * (1 - arm)
    # the sleeve's last centimetres turn over in the drape: the sleeve ends at that fold (a whole column of the pattern's grid)
    d = np.where(arm >= 1, G.o['cuff_x'] - ax, G.o['length'] - y)
    cut = (d[tri].min(1) < 0.034) & (arm[tri] >= 1).all(1)
    tri = tri[~cut]
    d = np.where(arm >= 1, d - d[tri[(arm[tri] >= 1).all(1)]].min(), d)
    side = np.where(P[:, 0] < 0, -1.0, 1.0)[:, None]
    if G.o['cuff_x'] > .7:
        # what is left of the turned cuff stood off the wrist as a flap: the last centimetres lie round it
        k = (smooth(.125, .075, d) * (arm >= 1))[:, None]
        mir = np.concatenate([side, np.ones((len(P), 2))], 1)
        hd, u = np.abs(J['hand_r']) * mir, unit(np.array(J['hand_r']) - J['farm_r']) * mir
        hd[:, 2] = J['hand_r'][2]
        q = smooth_field(P, tri, 30, .5, weld=vi) - hd
        t = (q * u).sum(1, keepdims=True)
        q = q - t * u
        # (each ring of the cloth at its own place along the arm, so that none lies back over another)
        at = (arm >= 1) & (np.abs(d - .125) < .012)
        t0 = np.median(t[at])
        t = (t0 + min(.125, .012 - t0) * (1 - d / .125))[:, None]
        q = hd + t * u + unit(q) * np.clip(np.linalg.norm(q, axis=1, keepdims=True), .034, .042)
        P = P + (q - P) * k
        f = vnormals(P, tri, weld=vi)
        N, N0 = unit(N + (f - N) * k), unit(N0 + (f - N0) * k)
    # the hem and the cuffs have thickness: a rolled edge, then an inner face going up behind the outer one, dark toward its depth
    DEEP = 0.05
    wrist = np.abs(J['hand_r']) * np.concatenate([side, np.ones((len(P), 2))], 1)
    wrist[:, 2] = J['hand_r'][2]
    out_ = np.where((arm >= 1)[:, None], P - wrist, P) * [1, 0, 1]
    sN = unit(smooth_field(N, tri, 8, 0.5))
    fac = (sN * unit(out_)).sum(1)
    inn = (d[tri] < DEEP).all(1) & (fac[tri] > 0.3).all(1)
    ids, inv = np.unique(tri[inn], return_inverse=True)
    t2 = inv.reshape(-1, 3)[:, ::-1]
    gap = np.where(arm[ids] >= 1, 0.006, 0.0075) * smooth(-0.004, 0.012, d[ids]) + 0.001
    P2 = smooth_field(P, tri, 6, 0.5)[ids] * 0.5 + P[ids] * 0.5 - sN[ids] * gap[:, None]
    # the roll: every free edge of that strip gets a lip between the two faces
    E = np.sort(np.concatenate([vi[tri][:, [0, 1]], vi[tri][:, [1, 2]], vi[tri][:, [2, 0]]]), 1)
    eu, ec = np.unique(E, axis=0, return_counts=True)
    free = {tuple(q) for q in eu[ec == 1]}
    pos = -np.ones(len(P), int); pos[ids] = np.arange(len(ids))
    lip, tl = {}, []
    down = np.zeros_like(P); np.add.at(down, tri.reshape(-1), np.repeat(P[tri].mean(1), 3, 0)); cnt = np.bincount(tri.reshape(-1), minlength=len(P))
    down = P - down / np.maximum(cnt, 1)[:, None]
    down = unit(down - N * (down * N).sum(1, keepdims=True))
    for t in tri[inn]:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            if tuple(sorted((vi[a], vi[b]))) in free and max(d[a], d[b]) < 0.004:
                for v in (a, b):
                    lip.setdefault(v, len(lip))
                tl.append((a, b))
    lv = np.array(list(lip), int)
    n0_, n2 = len(P), len(ids)
    L = P[lv] + down[lv] * 0.0022 - sN[lv] * 0.0012
    t3 = []
    for a, b in tl:
        la, lb, ia, ib = n0_ + n2 + lip[a], n0_ + n2 + lip[b], n0_ + pos[a], n0_ + pos[b]
        t3 += [(b, a, la), (b, la, lb), (lb, la, ia), (lb, ia, ib)]
    cat = lambda *q: np.concatenate(q)
    edge = cat(np.zeros(n0_), 0.30 + 0.6 * np.clip(d[ids] / DEEP, 0, 1), np.full(len(lv), 0.08))
    NL = down[lv]
    src = cat(np.arange(n0_), ids, lv)
    meta['fine'] = cat(rim(P, tri, lambda q: (q[:, 1] > J['chest'][1] + .06) & (np.abs(q[:, 0]) < .14)), np.zeros(n2 + len(lv)))
    put(name, out, cat(P, P2, L), cat(tri, t2 + n0_, np.array(t3, int).reshape(-1, 3)), uv[src], cat(N0, -sN[ids], NL), cat(N, -sN[ids], NL), Wt[src], mo[src], edge, **meta)
    return dict(p=x, tri=ti)


def strap(pts, width, thick, sub=3):
    """a woven strap along points: a flat, slightly rounded section"""
    p = np.array(pts, float)
    t = np.linspace(0, len(p) - 1, (len(p) - 1) * sub + 1)
    p = np.stack([np.interp(t, np.arange(len(p)), p[:, k]) for k in range(3)], 1)
    for _ in range(2):
        p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
    d = unit(np.gradient(p, axis=0))
    o = unit(np.array([0, 0, -1.0]) - d * d[:, 2:] * -1)
    x = unit(np.cross(d, o))
    sec = [(-.5, 0), (-.46, .8), (0, 1), (.46, .8), (.5, 0), (0, -.2)]
    P = np.concatenate([p + x * width * a + o * thick * b for a, b in sec])
    m, k = len(p), len(sec)
    T = []
    for s in range(k):
        for i in range(m - 1):
            a, b = s * m + i, ((s + 1) % k) * m + i
            T += [(a, a + 1, b + 1), (a, b + 1, b)]
    for i in (0, m - 1):
        for s in range(1, k - 1):
            T.append((i, s * m + i, (s + 1) * m + i) if i else (i, (s + 1) * m + i, s * m + i))
    T = np.array(T)
    c = np.repeat(p[None], k, 0).reshape(-1, 3)
    if ((vnormals(P, T)) * (P - c)).sum() < 0:
        T = T[:, ::-1]
    return P, T


def band(name, out, sim, F, rig, B, yc, hh, meta, thick=0.006, seg=96, wind=5, ends=False):
    """a girdle wound round the draped cloth: follows the cloth's outermost points, eased; uv in metres round and across it"""
    x = sim['p']
    J = F['J']
    m = np.abs(x[:, 1] - yc) < hh + 0.004
    # the arms hang beside it: only the trunk's cloth
    m &= np.abs(x[:, 0]) < abs(J['uarm_r'][0]) - 0.012
    q = x[m]
    zc = (q[:, 2].min() + q[:, 2].max()) / 2
    a = np.arctan2(q[:, 0], -(q[:, 2] - zc))
    r = np.hypot(q[:, 0], q[:, 2] - zc)
    th = np.linspace(-np.pi, np.pi, seg, endpoint=False)
    R = np.array([r[np.abs((a - t + np.pi) % (2 * np.pi) - np.pi) < 0.12].max(initial=0.1) for t in th])
    # a tight band bridges the hollows: the convex hull of the section
    pts = np.stack([np.sin(th) * R, np.cos(th) * R], 1)
    from functools import reduce
    d = np.stack([np.sin(th), np.cos(th)], 1)
    sup = (pts @ d.T).max(0)                                             # support function
    R = np.min(sup[None, :] / np.maximum(d @ d.T, 1e-3) + (d @ d.T < 0.2) * 9, 1)
    for _ in range(3):
        R = (np.roll(R, 1) + 2 * R + np.roll(R, -1)) / 4
    rows = np.linspace(-1, 1, 4 * wind + 1)
    P, UV = [], []
    for v in rows:
        for i in range(seg + 1):
            t = th[i % seg]
            # windings: each a flat turn whose edges step in and out and wander a little
            w = (v + 1) / 2 * wind
            f = w - np.floor(min(w, wind - 1e-6))
            lift = 0.0014 * np.sin(np.pi * np.clip(f, 0, 1)) ** 0.5 + 0.0007 * np.sin(3 * t + np.floor(w) * 2.1)
            ed = 1 - abs(v) ** 14
            rr = R[i % seg] + 0.0015 + (thick + lift) * (0.25 + 0.75 * ed)
            yy = yc + v * hh + 0.0016 * np.sin(2 * t + 1.1)
            P.append([np.sin(t) * rr, yy, zc - np.cos(t) * rr])
            UV.append([(i / seg) * 2 * np.pi * R.mean(), v * hh])
    P, UV = np.array(P), np.array(UV)
    nr, nc = len(rows), seg + 1
    g = np.arange(nr * nc).reshape(nr, nc)
    tri = np.concatenate([np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:]], -1).reshape(-1, 3), np.stack([g[:-1, :-1], g[1:, 1:], g[:-1, 1:]], -1).reshape(-1, 3)])
    n = vnormals(P, tri, key_of(P))
    if (n * (P * [1, 0, 1])).sum() < 0:
        tri, n = tri[:, ::-1], -n
    if ends:
        # tied in front: a flat knot, its two ends hanging on the cloth beneath
        f0 = zc - R[seg // 2]
        q = sim['p']
        near = lambda x_, y_: q[(np.abs(q[:, 0] - x_) < .02) & (np.abs(q[:, 1] - y_) < .02) & (q[:, 2] < zc), 2].min(initial=f0)
        K, Kt = strap([[-.018, yc + .012, f0 - .010], [-.004, yc + .004, f0 - .020], [.012, yc - .006, f0 - .019], [.020, yc - .016, f0 - .010]], .026, .008)
        S = [(K, Kt)]
        for x_, ln, sw in ((-.012, .17, -.02), (.006, .145, .012)):
            pts = [[x_ * .4, yc, f0 - .014]]
            for j in range(1, 8):
                t = j / 7
                xx, yy = x_ + sw * t, yc - .012 - ln * t
                pts.append([xx, yy, min(near(xx, yy) - .006, f0 - .012 + .004 * np.sin(5 * t + x_ * 90))])
            S.append(strap(pts, .024, .004))
        for a, t in S:
            m_ = vnormals(a, t)
            tri = np.concatenate([tri, t + len(P)]); P = np.vstack([P, a]); n = np.vstack([n, m_]); UV = np.vstack([UV, a[:, :2]])
    W = skin.torso(J, B, P, 0.0)
    mo = np.zeros((len(P), 4))
    mo[:, 3] = fullness(rig, P)
    put(name, out, P, tri, UV, n, n, W, mo, **meta)


def clear_of(p, tri, q, qt, gap):
    """a sheet kept `gap` metres outside the garment (q, qt) beneath it"""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    b = BVHTree.FromPolygons([tuple(v) for v in q], [tuple(map(int, t)) for t in qt])
    out, gap = np.zeros_like(p), np.broadcast_to(gap, len(p))
    for i, v in enumerate(p):
        at, n, _, d = b.find_nearest(Vector(v), .05)
        if at is not None:
            k = gap[i] - (Vector(v) - at).dot(n)
            if 0 < k < .03:
                out[i] = np.array(n) * k
    return p + smooth_field(out, tri, 9, .5) * 1.25


def unfold(p, tri, whole=False, lim=.42, rounds=240, top=1.25, deep=.4):
    """a cloth on the body without folds that hang over themselves: given its thickness and reduced, their flanks crossed, and a dark
    slit showed the lining. The turned places, and round the stubborn ones their neighbours, are eased sideways until every face looks out.
    whole: in front as well (a robe that is not open there); top: how high the axis goes that they look out from"""
    p = p.copy()
    E = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    e = np.unique(np.concatenate([E, E[:, ::-1]]), axis=0)
    q, c = np.unique(np.sort(E, 1), axis=0, return_counts=True)
    rim_ = np.zeros(len(p), bool); rim_[q[c == 1]] = True
    n = len(p)
    cnt = np.maximum(np.bincount(e[:, 0], minlength=n), 1)
    for r in range(rounds):
        a, b, d = p[tri[:, 0]], p[tri[:, 1]], p[tri[:, 2]]
        f, m = unit(np.cross(b - a, d - a)), (a + b + d) / 3
        o = m - np.stack([m[:, 0] * 0, np.clip(m[:, 1], .6, top), m[:, 0] * 0], 1)
        bad = ((f * unit(o)).sum(1) < lim) & (whole | (m[:, 2] > .03)) & ~rim_[tri].any(1)
        if not bad.any():
            break
        w = np.zeros(n); w[tri[bad]] = 1
        for _ in range(min(5, 1 + r // 24)):
            g = np.zeros(n); np.maximum.at(g, e[:, 0], w[e[:, 1]]); w = np.maximum(w, g * .8)
        w[rim_] = 0
        avg = np.stack([np.bincount(e[:, 0], p[e[:, 1], k], n) / cnt for k in range(3)], 1)
        # (mostly sideways: the folds keep their depth, all but `deep` of what the easing would take)
        u = unit(p - np.stack([p[:, 0] * 0, np.clip(p[:, 1], .6, top), p[:, 0] * 0], 1))
        g = avg - p
        p += (g - (1 - deep) * u * (g * u).sum(1, keepdims=True)) * w[:, None]
    print('   unfold:', r + 1, 'rounds,', int(bad.sum()), 'faces left')
    return p


def sheet_part(name, out, D, F, rig, B, under, meta, thick=.007, head=False):
    """a loose cloth from drapes.py (mantle, veil): both faces and the rolled edge between them, the folds' shade in the vertex
    colour. The weights are what carries it to the other rigs; human.js replaces them with its own for the motion."""
    J = F['J']
    p, tri, nu, nv = D['p'], D['tri'], D['nu'], D['nv']
    p = unpinch(clear_of(unpinch(smooth_field(p, tri, 2, 0.5), tri), tri, *under[-1], .013 if head else .013 + .007 * smooth(.16, .21, np.abs(p[:, 0]))), tri, 90)      # (more at the arms, which move in it)
    if not head:
        # round the neck it lies on the tunic (held only by its edge there, the drape left it standing off like a hoop)
        from mathutils import Vector
        from mathutils.bvhtree import BVHTree
        bv = BVHTree.FromPolygons([tuple(v) for v in under[-1][0]], [tuple(map(int, t)) for t in under[-1][1]])
        row = np.repeat(np.arange(nv + 1) / nv, nu + 1)
        for i in np.flatnonzero(row < .16):
            at, nn, _, d = bv.find_nearest(Vector(p[i]), .12)
            if at is not None:
                k = 1 - smooth(.04, .16, row[i])
                p[i] += (np.array(at) + np.array(nn) * .007 - p[i]) * k
        p = np.where((row < .2)[:, None], smooth_field(p, tri, 3, .5), p)
    n = vnormals(p, tri)
    c = np.array([0, 0, J['chest'][2]])
    if (n * (p - c) * [1, 0, 1]).sum() < 0:
        tri, n = tri[:, ::-1], -n
    # its lower edge hangs even; the solver left it turned up here and there. (Its corners stay)
    i, j = np.tile(np.arange(nu + 1), nv + 1), np.repeat(np.arange(nv + 1), nu + 1)
    near = np.min([np.abs(i - q % (nu + 1)) for q in D.get('corners', (0, nu))], axis=0)
    p = p + (smooth_field(p, tri, 60, .5) - p) * (smooth(nv - 16, nv - 5, j) * smooth(3, 12, near))[:, None]
    if not head:      # the front panels: their edges at the opening fall in one clean line, and the hem is level between their two corners
        p = p + (smooth_field(p, tri, 120, .5) - p) * (smooth(9, 1, np.minimum(i, nu - i)) * smooth(4, 14, j) * smooth(nv, nv - 6, j))[:, None]
        y, c = p[-(nu + 1):, 1], sorted(D['corners'])[1] % (nu + 1)
        e = np.minimum(np.arange(nu + 1), nu - np.arange(nu + 1))
        p[:, 1] += ((y[:c].min() + .02 + .012 * e / c - y) * smooth(c + 7, c, e))[i] * smooth(nv - 30, nv, j)
        for _ in range(3):          # (and stand off the tunic, or they dip in and out of it as a dotted line)
            p = clear_of(p, tri, *under[-1], .013 + .012 * smooth(16, 6, np.minimum(i, nu - i)))
            p = p + (smooth_field(p, tri, 40, .5) - p) * (smooth(9, 1, np.minimum(i, nu - i)) * smooth(4, 14, j) * smooth(nv, nv - 6, j))[:, None]
    if head:          # (its two free corners swing in behind the back and hang a hand's breadth below the middle: all is brought to one level line)
        y = p[-(nu + 1):, 1]
        p[:, 1] += (np.median(y) - .02 - y)[i] * smooth(nv - 45, nv, j)
    p = unfold(p, tri, lim=.58, top=1.6 if head else 1.25)
    n = vnormals(p, tri)
    occ = ao(p, tri, others=[*under], dist=.2, samples=64)
    occ = smooth_field(occ[:, None], tri, 12, .5)[:, 0]
    if head:                       # clear of the hair
        p = p + n * (.009 * smooth(J['neck'][1] + .08, J['neck'][1] + .16, p[:, 1]))[:, None]
    # the inner face is dark where the cloth lies on the clothes
    back = ao(p - n * thick * .5, tri[:, ::-1], others=[*under], dist=.12, samples=32)
    p = p + n * thick * .5
    Wt = skin.tunic(J, B, p, np.zeros(len(p)), J['thigh_r'][1] - .06 * rig['dims']['H'] / 1.67, p[:, 1].min())
    if head:
        a = smooth(J['neck'][1] - .03, J['neck'][1] + .09, p[:, 1])[:, None]
        h = np.zeros_like(Wt); h[:, B['head']] = 1
        Wt = Wt * (1 - a) + h * a
    fine = rim(p, tri, (lambda q: (q[:, 1] > J['neck'][1] + .02) & (q[:, 2] < .06)) if head else (lambda q: (q[:, 1] > J['chest'][1] + .02) | (q[:, 2] < -.02)))      # (the neck, and the front panels' edges)
    if head:                       # the crown lies round on the skull: its loops are kept at every level
        top = p[:, 1].max()
        fine = np.maximum(fine, .28 * smooth(top - .15, top - .09, p[:, 1]))
    # only the outer face is written: pack.mjs gives the reduced sheet its inner face and its edge (reduced together, the two
    # faces crossed)
    put(name, out, p, tri, D['uv'], n, n, Wt, vcol=np.repeat((.55 + .46 * occ)[:, None], 3, 1), inner=.34 + .40 * back, sheet=thick, flat=1, fine=fine,
        **({'corners': [p[i].round(4).tolist() for i in D['corners']]} if 'corners' in D else {}), **meta)
    if head:                       # the coarse levels keep whole loops of the cloth, close together over the skull: a reduction leaves the crown a tent
        for lv, (c, r, soft, lift) in CAPS.items():
            c = np.round((np.concatenate([-np.array(c)[::-1], c]) + 1) / 2 * nu).astype(int)
            r = np.round(np.array(r) * nv).astype(int)
            q = smooth_field(p, tri, soft, .5)
            q = q + (p - q) * smooth(.10, 0, np.repeat(np.arange(nv + 1) / nv, nu + 1))[:, None]      # (its front edge stays at the brow)
            q = q + n * (lift + np.clip(((p - q) * n).sum(1), 0, .02))[:, None]      # (what the smoothing took off the round is given back)
            at = (r[:, None] * (nu + 1) + c[None]).ravel()
            m = len(c)
            i, j = np.meshgrid(np.arange(m - 1), np.arange(len(r) - 1))
            k = (j * m + i).ravel()
            up = i.ravel() < (m - 1) / 2                                             # (the diagonals run alike on both sides)
            t = np.concatenate([np.where(up[:, None], np.stack([k, k + 1, k + m + 1], 1), np.stack([k, k + 1, k + m], 1)),
                                np.where(up[:, None], np.stack([k, k + m + 1, k + m], 1), np.stack([k + 1, k + m + 1, k + m], 1))])
            g = q[at]
            # (a crease at the temple that folds back over itself shows its inside, black, at this distance: its corners are eased to their neighbours'
            # middle until every face about the head looks outward)
            gg, mid = g.reshape(len(r), m, 3), np.array([0, F['eye'][1] + .02 * F['hs'], .075 * F['hs']])
            for _ in range(40):
                g = gg.reshape(-1, 3)
                fn, at_ = np.cross(g[t[:, 1]] - g[t[:, 0]], g[t[:, 2]] - g[t[:, 0]]), g[t].mean(1) - mid
                fn *= np.sign((fn * n[at][t].sum(1)).sum())
                turned = ((fn * at_).sum(1) < .25 * np.linalg.norm(fn, axis=1) * np.linalg.norm(at_, axis=1)) & (g[t][:, :, 1].min(1) > mid[1] - .10 * F['hs'])
                if not turned.any():
                    break
                e_ = np.pad(gg, ((1, 1), (1, 1), (0, 0)), mode='edge')
                mean = (e_[:-2, 1:-1] + e_[2:, 1:-1] + e_[1:-1, :-2] + e_[1:-1, 2:]) / 4
                mean[0] = (e_[1, :-2] + e_[1, 2:]) / 2                               # (the front edge along itself)
                b = np.isin(np.arange(len(g)), t[turned]).reshape(len(r), m)
                gg = np.where(b[..., None], gg * .5 + mean * .5, gg)
            g = gg.reshape(-1, 3)
            print('   ', name, lv, int(turned.sum()), 'faces still turned')
            nn = vnormals(g, t)
            if (nn * n[at]).sum() < 0:
                t, nn = t[:, ::-1], -nn
            put(f'{name}@{lv}', out, g, t, D['uv'][at], nn, nn, Wt[at], vcol=np.repeat((.55 + .46 * occ[at])[:, None], 3, 1), inner=(.34 + .40 * back)[at], sheet=thick, flat=1, **meta)


# (across from the middle and back from the brow, as parts of the cloth: close at the middle, where the brow's edge is stretched round the head; rounds of smoothing; metres out)
CAPS = dict(
    d=([.03, .08, .14, .21, .31, .46, .64, .82, 1], [0, .05, .10, .16, .22, .29, .37, .47, .60, .75, .88, 1], 6, .004),
    e=([.035, .11, .20, .36, .64, 1], [0, .08, .17, .27, .42, .65, 1], 14, .005),
    f=([.04, .14, .36, 1], [0, .11, .24, .45, 1], 20, .007))


def kerchief_part(name, out, base, F, B, meta, nu=150, nv=70, thick=.003):
    """the kerchief tied close over a woman's hair, under the veil (Rambam Ishut 24:12: a mitpachat, and over it the redid): along the
    brows, before the ears, to under the jaw's corner and the nape"""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    f = base.f[base.faces('body')]
    bv = BVHTree.FromPolygons([tuple(q) for q in F['p']], [tuple(map(int, q)) for q in np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])])
    e, hs = F['eye'], F['hs']
    c = np.array([0, e[1] + .03 * hs, .075 * hs])
    az = np.linspace(-np.pi, np.pi, nu + 1)
    a = np.degrees(np.abs(az))
    low = .035 - .02 * smooth(10, 34, a) - .98 * smooth(29, 45, a) - .10 * smooth(80, 130, a)
    v = np.linspace(0, 1, nv + 1)[:, None]
    el = low + (np.pi / 2 - .002 - low) * v
    d = np.stack([np.sin(az) * np.cos(el), np.sin(el), -np.cos(az) * np.cos(el)], -1)
    r = np.zeros(el.shape)
    for j in range(nv + 1):
        for i in range(nu + 1):
            s0 = (.165 + .08 * max(0, -d[j, i, 2]) * (d[j, i, 1] > -.3)) * hs          # (from before the face)
            q = bv.ray_cast(Vector(c + d[j, i] * s0), Vector(-d[j, i]), s0)[0]
            r[j, i] = np.linalg.norm(np.array(q) - c) if q is not None else .08 * hs
    # stretched over the ears and the hollows about them
    def spread(q, n, w, how):
        for ax, md in ((0, 'edge'), (1, 'wrap')):
            core = q[:, :-1] if ax else q                    # (the seam column is there twice)
            pd = np.pad(core, [(n, n) if k_ == ax else (0, 0) for k_ in (0, 1)], mode=md)
            st = np.stack([np.roll(pd, -i, ax) for i in range(2 * n + 1)])
            got = how(st, w)
            q = got[:core.shape[0]] if ax == 0 else np.concatenate([got[:, :nu], got[:, :1]], 1)
        return q
    gauss = lambda q, sd: spread(q, 3 * sd, np.exp(-.5 * (np.arange(-3 * sd, 3 * sd + 1) / sd) ** 2), lambda st, w: np.tensordot(w / w.sum(), st, 1))
    most = lambda q, n: spread(q, n, None, lambda st, w: st.max(0))
    k = np.linspace(0, 1, nv + 1)[:, None]
    big = gauss(most(r, 3), 3)
    near = smooth(28, 44, a) * smooth(-.85, -.50, el)      # (below the ears it lies on the jaw and neck, or its ends stand off as strips)
    r = np.maximum(gauss(r, 1) * (1 - near) + big * near, r) + .004 + .003 * smooth(0, .15, k)
    # the hair gathered at the nape fills it out behind; soft creases run back from the brow
    r = r + .016 * smooth(100, 150, a) * np.exp(-((k - .28) / .22) ** 2) * hs
    r = r + .0016 * np.sin(k * 34 + 2.2 * np.sin(az * 2) + a * .02) * smooth(15, 50, a) * smooth(0, .12, k) * smooth(1, .75, k)
    P = (c + d * r[..., None]).reshape(-1, 3)
    tri = []
    m = nu + 1
    ij = np.arange((nv + 1) * m).reshape(nv + 1, m)
    ij[:, -1] = ij[:, 0]
    ij[-1] = ij[-1, 0]
    A, b_, C, D = ij[:-1, :-1].ravel(), ij[:-1, 1:].ravel(), ij[1:, 1:].ravel(), ij[1:, :-1].ravel()
    tri = np.concatenate([np.stack([A, b_, C], 1), np.stack([A, C, D], 1)])
    tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    n = vnormals(P, tri)
    if (n * (P - c)).sum() < 0:
        tri, n = tri[:, ::-1], -n
    occ = ao(P, tri, others=[(F['p'], np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]))], dist=.05, samples=48)
    uv = np.stack([np.tile(az * .09, nv + 1), np.repeat(v[:, 0] * .22, nu + 1)], 1)
    t = (.35 * smooth(e[1] - .06 * hs, e[1] - .11 * hs, P[:, 1]))[:, None]
    W = np.zeros((len(P), B['n'])); W[:, B['head']] = 1
    N = np.zeros_like(W); N[:, B['neck']] = 1
    ids, inv = np.unique(tri, return_inverse=True)
    put(name, out, P[ids], inv.reshape(-1, 3), uv[ids], n[ids], n[ids], (W * (1 - t) + N * t)[ids], vcol=np.repeat((.5 + .5 * occ)[:, None], 3, 1)[ids], inner=np.full(len(ids), .5), sheet=thick, lift=.3, flat=1, **meta)
    # the coarse levels: whole loops again (as the veil's in sheet_part), and only the band that shows below the veil
    for lv, (deg, rows, lift) in dict(d=([10, 27, 40, 62, 92, 128, 164], [0, .13, .30, .5], .0005), e=([14, 37, 78, 134], [0, .16, .42], .001), f=([26, 74, 132], [0, .12], 0)).items():
        col = np.round((np.concatenate([-np.array(deg)[::-1], deg]) / 360 + .5) * nu).astype(int)
        g = ij[np.round(np.array(rows) * nv).astype(int)[:, None], np.append(col, col[0])[None]]
        A, b_, C, D = g[:-1, :-1].ravel(), g[:-1, 1:].ravel(), g[1:, 1:].ravel(), g[1:, :-1].ravel()
        t_ = np.concatenate([np.stack([A, b_, C], 1), np.stack([A, C, D], 1)])
        t_ = t_[(t_[:, 0] != t_[:, 1]) & (t_[:, 1] != t_[:, 2]) & (t_[:, 0] != t_[:, 2])]
        i_, v_ = np.unique(t_, return_inverse=True)
        t_ = v_.reshape(-1, 3)
        q = P[i_] + n[i_] * lift
        nn = vnormals(q, t_)
        if (nn * n[i_]).sum() < 0:
            t_, nn = t_[:, ::-1], -nn
        put(f'{name}@{lv}', out, q, t_, uv[i_], nn, nn, (W * (1 - t) + N * t)[i_], vcol=np.repeat((.5 + .5 * occ)[:, None], 3, 1)[i_], inner=np.full(len(i_), .5), sheet=thick, flat=1, **meta)


def meil_part(name, out, x, G, F, rig, B, under, meta, bells=144, thick=.005):
    """the me'il from its drape: one sheet that pack.mjs doubles, a thicker woven edge round the neck (Shemot 28:32), and the
    places of the bells and pomegranates, evenly along the hem"""
    J, r = F['J'], G.rest
    tri = G.tri
    p = unfold(unpinch(smooth_field(x, tri, 2, .5), tri, 90), tri, whole=True, lim=.22, deep=0)
    n = vnormals(p, tri)
    occ = smooth_field(ao(p, tri, others=[*under], dist=.2, samples=64)[:, None], tri, 10, .5)[:, 0]
    back = ao(p - n * thick * .5, tri[:, ::-1], others=[*under], dist=.12, samples=32)
    E = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    have = {tuple(e) for e in E.tolist()}
    nxt = {a: b for a, b in E.tolist() if (b, a) not in have}
    loops = []
    while nxt:
        a, b = nxt.popitem()
        q = [a]
        while b in nxt:
            q.append(b); b = nxt.pop(b)
        loops.append(np.array(q))
    low = min(loops, key=lambda q: p[q, 1].mean())
    top = min((q for q in loops if len(q) > 12), key=lambda q: np.abs(p[q, 0]).max() - 9 * (p[q, 1].mean() > J['chest'][1] + .1))
    near = np.linalg.norm(p[:, None] - p[top][None], axis=2).min(1)
    p = p + n * (thick * .5 + .004 * smooth(.016, .010, near))[:, None]
    q = np.vstack([p[low], p[low[:1]]])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    t = np.arange(bells) / bells * s[-1]
    hem = np.stack([np.interp(t, s, q[:, k]) for k in range(3)], 1)
    arm = smooth(.17, .23, np.abs(p[:, 0])) * smooth(J['chest'][1] - .02, J['chest'][1] + .06, p[:, 1])
    Wt = skin.tunic(J, B, p, arm * .8, J['thigh_r'][1] - .06 * rig['dims']['H'] / 1.67, p[:, 1].min())
    ids, inv = np.unique(tri, return_inverse=True)
    put(name, out, p[ids], inv.reshape(-1, 3), r[ids], n[ids], n[ids], Wt[ids], vcol=np.repeat((.55 + .46 * occ[ids])[:, None], 3, 1), inner=.34 + .40 * back[ids],
        sheet=thick, lift=.6, flat=1, hem=hem.round(4).tolist(), **meta)
    print(name, 'loops', [(len(q), p[q].mean(0).round(3).tolist()) for q in loops], 'hem', s[-1].round(2), 'y', hem[:, 1].min().round(3), hem[:, 1].max().round(3))


def hat(name, out, h, B, cloth, corner, meta, under=()):
    H, W = cloth.shape[:2]
    P, tri = h['p'], h['tri']
    n = vnormals(P, tri, h['key'])
    n0 = vnormals(h['base'], tri, h['key'])
    n0 = unit(smooth_field(n0, tri, 10, 0.5, h['key']))
    occ = ao(P, tri, dist=0.05, samples=64)
    circ = 0.60
    uv = np.stack([(h['a'].ravel() / (2 * np.pi) + 0.5) * circ / CLOTH_M + corner[0], h['s'].ravel() / CLOTH_M + corner[1]], 1)
    T, Q = tangents(P, uv, tri, n0)
    im, cov = raster(uv, tri, np.concatenate([encode_normals(n, n0, T, Q), (occ * h['shade'].ravel())[:, None]], 1), W, H, 6)
    m = (im != 0).any(-1)
    cloth[..., :3][m] = im[m]
    # a turned-under rim, so the edge has thickness
    nu = h['nu']
    rim = P[:nu + 1]
    c = rim.mean(0)
    i1 = rim + unit((c - rim) * [1, 0, 1]) * 0.022 + [0, 0.004, 0]           # to the head
    i2 = i1 + unit((c - rim) * [1, 0, 1]) * 0.003 + [0, 0.014, 0]
    k = len(P)
    P2 = np.vstack([P, rim, i1, i2])
    uv2 = np.vstack([uv, uv[:nu + 1], uv[:nu + 1] + [0, 0.002], uv[:nu + 1] + [0, 0.005]])
    r = [np.arange(nu + 1) + k + j * (nu + 1) for j in range(3)]
    t2 = []
    for a, b in ((r[0], r[1]), (r[1], r[2])):
        for i in range(nu):
            t2 += [(a[i], a[i + 1], b[i]), (a[i + 1], b[i + 1], b[i])]
    t2 = np.array(t2)
    nn = vnormals(P2, t2)
    if nn[r[1]][:, 1].mean() > 0:
        t2, nn = t2[:, ::-1], -nn
    n0 = np.vstack([n0, nn[k:]]); nt = np.vstack([n, nn[k:]])
    tri2 = np.vstack([tri, t2])
    W_ = np.zeros((len(P2), B['n']))
    W_[:, B['head']] = 1
    edge = np.zeros(len(P2))
    edge[r[1]], edge[r[2]] = .45, .8
    put(name, out, P2, tri2, uv2, n0, nt, W_, edge=edge, **meta)
    # the far levels: a coarse dome through the windings' outer surface, with its rim turned in (the reduction of so many
    # crossing passes fell in on the skull, and the hair stood through the hat)
    nv = h['nv']
    g = np.arange((nv + 1) * (nu + 1)).reshape(nv + 1, nu + 1)
    S = smooth_field(P, tri, 60, 0.5, h['key'])
    cen = P.mean(0) * [1, 0, 1] + [0, P[:, 1].min() + .02, 0]
    for lv, m, rows in (('d', 14, (0, .13, .36, .62, .85)), ('e', 9, (0, .3, .7)), ('f', 6, (0, .5))):
        ci = np.round(np.linspace(0, nu, m + 1)).astype(int)
        i = np.concatenate([g[int(v * nv)][ci] for v in rows])
        top = np.array([P[g[nv]].mean(0) + [0, .001, 0]])
        q = S[i] + unit(S[i] - cen) * .004 * (1 + 6 / m)
        q[:m + 1] = P[i[:m + 1]]
        lip = P[ci] + unit((c - P[ci]) * [1, 0, 1]) * .024 + [0, .006, 0]
        q = np.vstack([q, top, lip])
        n_ = np.vstack([unit(S[i] - cen), [[0, 1, 0]], np.tile([[0, -1., 0]], (m + 1, 1))])
        t = []
        for r_ in range(len(rows)):
            for x in range(m):
                a0 = r_ * (m + 1) + x
                if r_ + 1 < len(rows):
                    t += [(a0, a0 + 1, a0 + m + 2), (a0, a0 + m + 2, a0 + m + 1)]
                else:
                    t.append((a0, a0 + 1, len(rows) * (m + 1)))
        l0 = len(rows) * (m + 1) + 1
        for x in range(m):
            t += [(x, l0 + x, x + 1), (x + 1, l0 + x, l0 + x + 1)]
        t = np.array(t)
        fn = np.cross(q[t[:, 1]] - q[t[:, 0]], q[t[:, 2]] - q[t[:, 0]])
        body_ = t[:-2 * m]
        if (fn[:-2 * m] * (q[body_].mean(1) - cen)).sum() < 0:
            t = t[:, ::-1]
        uq = np.vstack([uv[i], uv[g[nv, nu // 2]][None], uv[ci]])
        w_ = np.zeros((len(q), B['n'])); w_[:, B['head']] = 1
        e_ = np.zeros(len(q)); e_[l0:] = .7
        put(f'{name}@{lv}', out, q, t, uq, n_, n_, w_, edge=e_, **meta)


def head_parts(tag, out, h, B, rect, haircorner, skc, skn, rig='man', beard=None, scalp=None):
    """h: head.Head. Paints its tile and writes head_<tag>, eyes_<tag>, beard_<tag>, scalp_<tag>"""
    H, W = skc.shape[:2]
    w, hh = int(rect[2] * W), int(rect[3] * H)
    col, nrm, _ = h.skin(w, hh, hair=h.o.get('hair_shown', 1), beard=bool(beard))
    tile(skc, rect, col); tile(skn, rect, nrm)
    # the drawn mesh: the source's own density (one subdivision is not needed at arm's length)
    P, tri, uv, A = h.hi
    n0 = h.smooth_normals(P)
    n = h.soft_normals()
    from mathutils import kdtree
    ids = np.unique(h.quads)
    kd = kdtree.KDTree(len(ids))
    for i, v in enumerate(ids):
        kd.insert(h.p[v], i)
    kd.balance()

    def wt(P):
        o = np.zeros((len(P), B['n']))
        for i, q in enumerate(P):
            r = kd.find_n(q, 4)
            k = np.array([1 / (d + 1e-5) ** 2 for _, _, d in r])
            o[i] = (h.W[ids[[a for _, a, _ in r]]] * k[:, None]).sum(0) / k.sum()
        return o
    q = A[:, 5:8]
    full = lambda q: (0.0045 * np.exp(-((np.abs(q[:, 0]) - 0.045) / 0.022) ** 2 - ((q[:, 1] + 0.062) / 0.026) ** 2) * np.where(q[:, 2] < 0.08, 1, 0.4)
                      + 0.005 * np.exp(-(q[:, 0] / 0.03) ** 2 - ((q[:, 1] + 0.12) / 0.014) ** 2)) * h.hs
    mo = np.concatenate([A[:, :3], full(q)[:, None]], 1)
    put('head_' + tag, out, P, tri, into(h.local_uv(uv), rect), n0, n, wt(P), mo, face=1, cls=CLS['SKIN'], pat=PAT['SKIN'], rough=0.55, grp=0, rig=rig)
    # eyes: uv = the position on the front from the pupil, 1 = 11.9 mm (the iris is 0.5: material.js pattern 22). The pupil lies so
    # that the lower lid just touches the iris and the upper one covers its top: a level, calm look
    lids = h.lids()
    drop = np.mean([np.interp(0, xs, lo) for _, _, xs, lo, _ in lids]) + .0057 * h.hs
    print(tag, 'eyes: opening', [round(float(np.interp(0, xs, hi) - np.interp(0, xs, lo)) * 1000 / h.hs, 1) for _, _, xs, lo, hi in lids], 'mm, pupil', round(drop * 1000, 1))
    b = h.base
    EP, ET, EU, EM = [], [], [], []
    for s in 'lr':
        f = b.f[b.faces(f'helper-{s}-eye')]
        i, inv = np.unique(f, return_inverse=True)
        f = inv.reshape(-1, 4)
        p = h.p[i]
        c = (p.min(0) + p.max(0)) / 2
        r = (p.max(0) - p.min(0)).mean() / 2
        o = sum(len(e) for e in EP)
        t = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])
        t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        t = t[(p[t][:, :, 2].max(1) < c[2] + 0.2 * r)]                    # the front of the ball
        EP.append(p); ET.append(t + o)
        EU.append(np.stack([p[:, 0] - c[0], p[:, 1] - c[1] - drop], 1) / (.0119 * h.hs))
        EM.append(np.repeat(h.morph[i].mean(0)[None], len(i), 0))
    EP, ET, EU, EM = np.vstack(EP), np.vstack(ET), np.vstack(EU), np.vstack(EM)
    en = vnormals(EP, ET)
    if en[:, 2].mean() > 0:
        ET, en = ET[:, ::-1], -en
    EW = np.zeros((len(EP), B['n'])); EW[:, B['head']] = 1
    put('eyes_' + tag, out, EP, ET, EU, en, en, EW, np.concatenate([EM, np.zeros((len(EP), 1))], 1), cls=CLS['FIX'], pat=PAT['EYE'], rough=0.07, grp=0, rig=rig)
    # the far level: the open eye alone, an almond before the face (a head of two hundred triangles has no lids to look out between)
    AP, AT, AU, AM = [], [], [], []
    for i, (c, r, xs, lo, hi) in enumerate(lids):
        op = np.flatnonzero(hi - lo > .0005)
        xx = np.linspace(xs[op[0]] - .001, xs[op[-1]] + .001, 7)
        a, b_ = np.interp(xx, xs, lo), np.interp(xx, xs, hi)
        a[[0, -1]] = b_[[0, -1]] = (a + b_)[[0, -1]] / 2
        o = 21 * i
        for y in (a, (a + b_) / 2, b_):
            AP.append(np.stack([c[0] + xx, c[1] + y, c[2] - np.sqrt(np.maximum(0, r * r - xx * xx - y * y)) - .0026 * h.hs], 1))
            AU.append(np.stack([xx, y - drop], 1) / (.0119 * h.hs))
        AT += [f for j in range(2) for k in range(6) for q in [o + j * 7 + k] for f in ((q, q + 7, q + 1), (q + 1, q + 7, q + 8))]
        AM.append(np.repeat(EM[EP[:, 0] * c[0] > 0][:1], 21, 0))
    AP, AT, AU, AM = np.vstack(AP), np.array(AT), np.vstack(AU), np.vstack(AM)
    AT = AT[(np.linalg.norm(np.cross(AP[AT[:, 1]] - AP[AT[:, 0]], AP[AT[:, 2]] - AP[AT[:, 0]]), axis=1) > 1e-9)]
    if vnormals(AP, AT)[:, 2].mean() > 0:
        AT = AT[:, ::-1]
    an = vnormals(AP, AT)
    for lv in 'de':
        put(f'eyes_{tag}@{lv}', out, AP, AT, AU, an, an, EW[:1].repeat(len(AP), 0), np.concatenate([AM, np.zeros((len(AP), 1))], 1), cls=CLS['FIX'], pat=PAT['EYE'], rough=0.07, grp=0, rig=rig)
    for kind, args in (('beard', beard), ('scalp', scalp)):
        if not args:
            continue
        for nm, a in args.items():
            sh = h.shell(kind, a['thick'], drop=a.get('drop', (0, -0.8, -0.1)), wave=a.get('wave', 0.004))
            # the strand tile (hair.py), 11 cm to the tile; + 8: the shader's sign that it repeats
            uv = np.stack([8 + sh['u'] / .11 + .37 * (sh['side'] > 0), 1 + sh['along'] / .11], 1)
            nn = vnormals(sh['p'], sh['tri'])
            s0 = unit(smooth_field(nn, sh['tri'], 5, 0.5))
            mo = np.concatenate([sh['morph'], full(sh['q'])[:, None]], 1)
            if a.get('bald'):      # the shaven scalp (the metzora, the nazir): the skin itself, over the roots painted on it
                put(f'{kind}_{nm}_{tag}', out, sh['p'], sh['tri'], np.stack([sh['ph'] * .0016, -sh['along']], 1), s0, s0, wt(sh['root']), mo, cls=CLS['SKIN'], pat=PAT['SKIN_PLAIN'], rough=0.52, grp=0, flat=1, rig=rig)
                continue
            p_, t_, W_, ed = sh['p'], sh['tri'], wt(sh['root']), sh['edge']
            q_ = sh['q'] * [1, 1, 1]
            if kind == 'beard':
                p_, t_, uv, s0, W_, mo, ed, src = fringe(p_, t_, uv, s0, W_, mo, ed, .012 + .25 * a['len'], h.hs)
                q_ = q_[src]
            # locks a shade lighter or darker, the depth under the chin and the lip dark
            vc = (.80 + .40 * fbm(q_ * [150, 34, 150], 5, 3)) * (.72 + .28 * smooth(-.35, .25, s0[:, 1] + .6 * np.hypot(s0[:, 0], s0[:, 2])))
            put(f'{kind}_{nm}_{tag}', out, p_, t_, uv, s0, s0, W_, mo, ed, vcol=np.repeat(vc[:, None], 3, 1), cls=CLS['HAIR'], pat=PAT['HAIR'], rough=0.55, grp=0, tile=1, rig=rig)


def fringe(p, tri, uv, n, W, mo, ed, length, hs, cols=57, seed=3):
    """the beard's lower edge: hair ends hanging past the shell, two layers of a strip whose lower border is uneven and is cut hair by hair
    (edge → 1). Returns the enlarged arrays and, for each new vertex, the shell's vertex it hangs from"""
    rng = np.random.default_rng(seed)
    c = np.array([0, 0, p[:, 2].max()])
    az = np.degrees(np.arctan2(p[:, 0], c[2] - p[:, 2]))
    A = np.linspace(-68, 68, cols)
    out = [[p], [tri], [uv], [n], [W], [mo], [ed], [np.arange(len(p))]]
    k = len(p)
    root = []
    for a in A:
        m = np.flatnonzero(np.abs(az - a) < 3.5)
        # the shell's outermost low point there: down as much as out
        f = -p[m, 1] + .55 * np.hypot(p[m, 0], p[m, 2] - c[2])
        root.append(m[np.argmax(f)])
    root = np.array(root)
    base = p[root].copy()
    for _ in range(3):
        base[1:-1] = (base[:-2] + 2 * base[1:-1] + base[2:]) / 4
    o = unit((base - c) * [1, 0, 1])
    fall = np.cos(np.radians(A) * 1.15) ** .7
    for lay, (inn, lg) in enumerate(((.0015, 1.0), (.009, 1.25))):
        jag = .62 + .38 * rng.random(cols) + .25 * np.sin(np.arange(cols) * .9 + lay * 2)
        L = length * lg * fall * jag * hs
        up = .011 * hs
        for t, e in ((-1, 0), (0, .05), (.5, .45), (1, .96)):
            d = np.where(t < 0, up * t, L * t)
            q = base - o * (inn + .20 * np.maximum(d, 0)[:, None] + (.004 if t < 0 else 0)) - [0, 1, 0] * d[:, None]
            out[0].append(q)
            out[2].append(np.stack([8.5 + A * .0052 * 3 + .31 * lay, uv[root, 1] + d / .11], 1))
            out[3].append(unit(o + [0, -.25, 0])); out[4].append(W[root]); out[5].append(mo[root]); out[6].append(np.full(cols, e, float)); out[7].append(root)
        for r in range(3):
            i = np.arange(cols - 1) + k + r * cols
            T = np.concatenate([np.stack([i, i + cols, i + 1], 1), np.stack([i + 1, i + cols, i + cols + 1], 1)])
            out[1].append(T)
        k += 4 * cols
    P = np.concatenate(out[0])
    N = np.concatenate(out[3])
    T = np.concatenate(out[1])
    new = T >= len(p)
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    turn = new.all(1) & ((fn * N[T[:, 0]]).sum(1) < 0)
    T[turn] = T[turn][:, ::-1]
    return P, T, np.concatenate(out[2]), N, np.concatenate(out[4]), np.concatenate(out[5]), np.concatenate(out[6]), np.concatenate(out[7])


def torso_part(name, out, base, F, bones):
    """the bare trunk from under the jaw to the waist, with the arms to the wrists: skin of one even colour (a plain texel of the
    atlas), its hollows, nipples and the hair of the chest in the vertex colour. human.js weighs it as its own bare torso."""
    p0, J = F['p'], F['J']
    f = base.f[base.faces('body')]
    arm = {s: sum(w for n, w in F['acc'].items() if n.endswith('_' + s) and (n[:4] in ('uarm', 'farm', 'palm') or n[0] == 'f' and n[1].isdigit())) for s in 'lr'}
    m = (p0[:, 1] > J['spine'][1] - .045) & (p0[:, 1] < F['eye'][1] - .150 * F['hs'])
    for s in 'lr':
        ax = unit(J[f'hand_{s}'] - J[f'farm_{s}'])
        t = (p0 - J[f'hand_{s}']) @ ax
        m = np.where(arm[s] > .5, t < -.020, m)      # (into the hand's own wrist)
    keep = m[f].all(1)
    ids, inv = np.unique(f[keep], return_inverse=True)
    q = inv.reshape(-1, 4)
    p = p0[ids].copy()
    tri = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    n = vnormals(p, tri)
    y0 = F['eye'][1] - .150 * F['hs']
    end = np.max([np.where(arm[s] > .5, smooth(-.045, -.030, (p0 - J[f'hand_{s}']) @ unit(J[f'hand_{s}'] - J[f'farm_{s}'])), 0) for s in 'lr'], 0)[ids]
    p -= n * (.003 * smooth(y0 - .045, y0 - .01, p[:, 1]) + .0015 * end)[:, None]        # inside the head's own neck, and the wrist
    occ = smooth_field(ao(p, tri, dist=.10, samples=64)[:, None], tri, 2, .5)[:, 0]
    c = np.ones((len(p), 3)) * (.62 + .40 * occ)[:, None]
    ch = J['chest']
    front = smooth(-.02, -.06, p[:, 2] - ch[2])
    x, y = np.abs(p[:, 0]), p[:, 1]
    hair = front * np.exp(-(x / .075) ** 2 - ((y - ch[1] - .035) / .065) ** 2) + front * .6 * np.exp(-(x / .014) ** 2) * smooth(ch[1] + .02, ch[1] - .05, y)
    c *= 1 - (.42 * hair * (.5 + .8 * fbm(p * [260, 90, 260], 4, 3)))[:, None] * [.85, 1.0, 1.05]
    # nipples: on the front, over the ribs, a hand's breadth from the middle
    k = front * smooth(.013, .008, np.hypot(x - .098, y - ch[1] - .028))
    c *= 1 - k[:, None] * [.35, .50, .50]
    W = np.zeros((len(p), bones['n'])); W[:, bones['chest']] = 1
    put(name, out, p, tri, np.tile([[.72, .93]], (len(p), 1)), n, n, W, vcol=c, cls=CLS['SKIN'], pat=PAT['SKIN'], rough=.58, grp=0, flat=1)


def limb_part(name, out, L, rect, skc, skn, meta):
    H, W = skc.shape[:2]
    pt, col, nrm = L.build(int(rect[2] * W), int(rect[3] * H))
    tile(skc, rect, col); tile(skn, rect, nrm)
    put(name, out, pt['p'], pt['tri'], into(pt['uv'], rect), pt['n'], pt['n1'], pt['W'], cls=CLS['SKIN'], pat=PAT['SKIN'], rough=0.58, grp=0)
    return pt, into(pt['uv'], rect)


def bare_part(name, out, L, end, a, b):
    """the bare limb between its end (a hand or foot: `end` as limb_part returned it, ragged at its upper edge) and the garment: the
    shin, the forearm. Plain skin, so it takes the colour of the end's own upper edge, found by the direction round the bone a → b"""
    from mathutils import kdtree
    fp, fuv = end[0]['p'], end[1]
    J = L.F['J']
    A, ax = J[a], unit(J[b] - J[a])
    al = lambda P: (P - A) @ ax
    top = al(fp).max() - .012
    ids, inv = np.unique(L.quads, return_inverse=True)
    q = inv.reshape(-1, 4)
    p = L.p[ids].copy()
    tri = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    n = vnormals(p, tri)
    ring = np.flatnonzero((al(fp) > top - .035) & (al(fp) < top - .012))
    kd = kdtree.KDTree(len(ring))
    d = lambda P: unit(P - A - al(P)[:, None] * ax)
    for i, v in zip(ring, d(fp[ring])):
        kd.insert(v, int(i))
    kd.balance()
    uv = np.array([fuv[kd.find(v)[1]] for v in d(p)])
    p -= n * (.0014 * smooth(top + .012, top - .004, al(p)) + (.0022 * smooth(top - .012, top - .03, al(p)) if name == 'farm' else 0))[:, None]
    W = hand_weights(L.F, L.W, L.names, ids, L.bones)
    put(name, out, p, tri, uv, n, n, W, cls=CLS['SKIN'], pat=PAT['SKIN'], rough=0.58, grp=0, flat=1)
