"""The wound linen headgear: the migba'at (a rounded dome of a band wound over and across itself) and the mitznefet (level
windings, broader and flatter), laid over a head's scalp, with the windings, their wrinkles and creases in the relief."""
import numpy as np
from bakelib import unit, vnormals, noise3, fbm, smooth, tangents, encode_normals, raster, smooth_field, ao


def wound(eye, hs, kind='migbaat', nu=384, nv=160, seed=3):
    """returns the fine grid: p (nv+1, nu+1, 3), arc coordinates (m), and the same surface without its relief"""
    rng = np.random.default_rng(seed)
    a = np.linspace(-np.pi, np.pi, nu + 1)            # round the head, 0 = front
    v = np.linspace(0, 1, nv + 1)                      # rim → crown
    A, V = np.meshgrid(a, v)
    c = np.cos(A)
    if kind == 'migbaat':
        rim = 0.036 + (c - 1) * 0.5 * 0.05 * 1.0       # the rim: just over the brows, lower at the nape
        top, rx, rz, bulge, k = 0.152, 0.088, 0.108, 0.012, 2.35
    else:
        rim = 0.040 + (c - 1) * 0.5 * 0.045
        top, rx, rz, bulge, k = 0.142, 0.096, 0.114, 0.016, 3.0
    zc = 0.072
    th = V * np.pi / 2
    prof = np.cos(th) ** (2 / k)                       # squarish dome
    up = np.sin(th) ** (2 / k * 0.9)
    r = prof * (1 + bulge / rx * np.sin(np.pi * np.clip(V * 1.25, 0, 1)) ** 1.0 * (V < 0.8))
    base = np.stack([np.sin(A) * rx * r, rim + (top - rim) * up, zc - np.cos(A) * rz * r], -1)
    flat = base.reshape(-1, 3)
    idx = np.arange((nv + 1) * (nu + 1)).reshape(nv + 1, nu + 1)
    tri = np.concatenate([np.stack([idx[:-1, :-1], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 3), np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:]], -1).reshape(-1, 3)])
    key = np.unique(np.round(flat * 1e6).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1)
    n = vnormals(flat, tri, key)
    if (n * (flat - [0, 0.05, zc])).sum() < 0:
        tri = tri[:, ::-1]
        n = -n
    # arc length from the rim, per column
    s = np.concatenate([np.zeros((1, nu + 1)), np.cumsum(np.linalg.norm(np.diff(base, axis=0), axis=2), 0)], 0)
    q = np.stack([np.sin(A), np.cos(A)], -1)
    # the band's passes: each a strip crossing the dome at its own slant; where they cross the later lies over the earlier
    d = np.zeros(A.shape)
    shade = np.ones(A.shape)
    passes = []
    if kind == 'migbaat':
        for i in range(13):
            passes.append((0.205 - i * 0.0165 + rng.uniform(-.004, .004), (0.030 if i % 2 else -0.030) * (1.15 - i * 0.05) + rng.uniform(-.006, .006), rng.uniform(-.5, .5), rng.uniform(.030, .037)))
    else:
        for i in range(9):
            passes.append((0.19 - i * 0.0205 + rng.uniform(-.003, .003), rng.uniform(-.008, .008), rng.uniform(-3, 3), rng.uniform(.034, .042)))
    for i, (s0, amp, ph, w) in enumerate(passes):
        mid = s0 + amp * np.cos(A * 1.0 + ph + (np.pi / 2 if i % 2 else 0)) + 0.004 * (fbm(np.stack([q[..., 0] * 1.6, q[..., 1] * 1.6, A * 0 + i], -1), 5, 2) - 0.5)
        u = (s - mid) / w * 2
        body = np.sqrt(np.clip(1 - np.abs(u) ** 4, 0, 1))
        # wrinkles run along the band, drawn tighter here and there
        al = np.stack([q[..., 0] * 2.2, q[..., 1] * 2.2, (s - mid) * 210 + i * 7.3], -1)
        wr = fbm(al, 20 + i, 3) - 0.5
        ridge = 1 - np.abs(2 * noise3(np.stack([q[..., 0] * 1.5, q[..., 1] * 1.5, (s - mid) * 120 + i * 3.1], -1), 60 + i) - 1)
        h = 0.0012 * i * 0.35 + 0.0066 * body + (0.0026 * wr + 0.0016 * (ridge ** 4)) * smooth(1.05, 0.7, np.abs(u))
        on = np.abs(u) < 1
        over = on & (h > d - 0.0025)
        edge = smooth(0.7, 1.0, np.abs(u))
        d = np.where(over, np.maximum(h, 0), d)
        shade = np.where(over, 1 - 0.28 * edge, shade)
    # everything settles toward the crown's button and the rolled rim
    d = d * smooth(0, 0.004, s) + 0.002 * smooth(0.010, 0, s)
    from numpy import roll
    P = base + (n.reshape(base.shape)) * d[..., None]
    P[:, -1] = P[:, 0]
    return dict(p=P.reshape(-1, 3) * hs + eye, base=flat * hs + eye, tri=tri, key=key, a=A, s=s, shade=shade, d=d, nu=nu, nv=nv, rx=rx)
