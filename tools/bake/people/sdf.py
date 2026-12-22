"""Solid modelling with signed distances on a grid: primitives (numpy, negative inside), smooth unions, and a surface-nets
mesher. The animals (beasts.py) are modelled with it: anatomy as overlapping muscles and bones, blended where they meet."""
import numpy as np


def grid(lo, hi, h):
    ax = [np.arange(a, b + h, h, dtype=np.float32) for a, b in zip(lo, hi)]
    return np.stack(np.meshgrid(*ax, indexing='ij'), -1), np.array([a[0] for a in ax]), h


def ell(p, c, r, m=None):
    """ellipsoid, centre c, radii r; m: rows = its axes"""
    q = p - np.asarray(c, np.float32)
    if m is not None:
        q = q @ np.asarray(m, np.float32).T
    r = np.asarray(r, np.float32)
    k0 = np.sqrt(((q / r) ** 2).sum(-1))
    k1 = np.sqrt(((q / (r * r)) ** 2).sum(-1))
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def cone(p, a, b, ra, rb, flat=None):
    """round cone from a to b; flat: (axis, factor) squeezes it along an axis (factor < 1 = thinner)"""
    a, b = np.asarray(a, np.float32), np.asarray(b, np.float32)
    q = p - a
    ab = b - a
    if flat is not None:
        n, f = np.asarray(flat[0], np.float32), flat[1]
        q = q + n * ((q @ n) * (1 / f - 1))[..., None]
        ab = ab + n * (ab @ n) * (1 / f - 1)
    t = np.clip((q @ ab) / max(float(ab @ ab), 1e-9), 0, 1)
    d = np.sqrt(((q - t[..., None] * ab) ** 2).sum(-1)) - (ra + (rb - ra) * t)
    return d


def path(p, pts, rad, k=0.0, flat=None):
    """a limb through points with radii"""
    d = None
    for i in range(len(pts) - 1):
        e = cone(p, pts[i], pts[i + 1], rad[i], rad[i + 1], flat)
        d = e if d is None else (np.minimum(d, e) if k <= 0 else smin(d, e, k))
    return d


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def nets(V, lo, h):
    """surface nets: (vertices, triangles) of the zero level, outward facing"""
    nx, ny, nz = V.shape
    s = V < 0
    c = np.zeros((nx - 1, ny - 1, nz - 1), np.uint8)
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1):
                c += s[i:nx - 1 + i, j:ny - 1 + j, k:nz - 1 + k]
    act = (c > 0) & (c < 8)
    I = np.argwhere(act)
    idx = -np.ones(act.shape, np.int64)
    idx[act] = np.arange(len(I))
    acc, cnt = np.zeros((len(I), 3)), np.zeros(len(I))
    cor = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    for a in cor:
        for ax in range(3):
            if a[ax]:
                continue
            b = list(a); b[ax] = 1
            va = V[I[:, 0] + a[0], I[:, 1] + a[1], I[:, 2] + a[2]].astype(float)
            vb = V[I[:, 0] + b[0], I[:, 1] + b[1], I[:, 2] + b[2]].astype(float)
            m = (va < 0) != (vb < 0)
            t = np.where(m, va / np.where(m, va - vb, 1), 0)
            q = np.array(a, float) + np.eye(3)[ax] * t[:, None]
            acc[m] += q[m]
            cnt[m] += 1
    P = (I + acc / cnt[:, None]) * h + lo
    quads = []
    for ax in range(3):
        u, v = (ax + 1) % 3, (ax + 2) % 3
        sl0, sl1 = [slice(None)] * 3, [slice(None)] * 3
        sl0[ax], sl1[ax] = slice(0, -1), slice(1, None)
        ch = s[tuple(sl0)] != s[tuple(sl1)]
        E = np.argwhere(ch)
        ok = (E[:, u] > 0) & (E[:, v] > 0) & (E[:, u] < V.shape[u] - 1) & (E[:, v] < V.shape[v] - 1)
        E = E[ok]
        eu, ev = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[v]
        q = np.stack([idx[tuple((E - eu - ev).T)], idx[tuple((E - ev).T)], idx[tuple(E.T)], idx[tuple((E - eu).T)]], 1)
        inside = s[E[:, 0], E[:, 1], E[:, 2]]
        q[~inside] = q[~inside][:, ::-1]
        quads.append(q)
    Q = np.concatenate(quads)
    return P, np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
