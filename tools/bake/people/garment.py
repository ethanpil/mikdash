"""Cuts a tunic (front and back in one T-shaped piece each, sewn at the shoulders, the sides and under the sleeves), and
drapes it on the fitted body with cloth.cpp: the arms start raised and come down, then the girdle is drawn in.

The panels are structured grids, so the drape keeps its pattern coordinates: they are the garment's texture coordinates.
"""
import struct
import subprocess
import numpy as np


def close_loops(tris, v):
    """fans over the open edges of a cut-out body part, so it has an inside"""
    e = {}
    for t in tris:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            if (b, a) in e:
                del e[(b, a)]
            else:
                e[(a, b)] = 1
    nxt = {}
    for a, b in e:
        nxt.setdefault(a, []).append(b)
    out, extra = [], []
    while nxt:
        s = next(iter(nxt))
        loop, cur = [s], s
        while True:
            q = nxt.get(cur)
            if not q:
                break
            n = q.pop()
            if not q:
                del nxt[cur]
            if n == s:
                break
            loop.append(n)
            cur = n
        if len(loop) > 2:
            c = len(v) + len(extra)
            extra.append(v[loop].mean(0))
            out += [(loop[(i + 1) % len(loop)], loop[i], c) for i in range(len(loop))]
    return np.array(list(map(tuple, tris)) + out, int), np.vstack([v] + ([np.array(extra)] if extra else []))


def body_parts(base, F):
    """[(v, tris, pivot, raise angle)] — the trunk with legs and head, and the two arms, closed"""
    f = base.f[base.faces('body')]
    tri = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])
    tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    A = F['acc']
    arm = {s: sum(w for n, w in A.items() if n.endswith('_' + s) and (n[:4] in ('uarm', 'farm', 'palm') or n[0] == 'f' and n[1].isdigit())) for s in 'lr'}
    parts = []
    m = {s: (arm[s][tri] > 0.5).all(1) for s in 'lr'}
    for sel, piv, ang in ((~(m['l'] | m['r']), None, 0.0), (m['l'], 'uarm_l', -1), (m['r'], 'uarm_r', 1)):
        t = tri[sel]
        ids, inv = np.unique(t, return_inverse=True)
        t, v = close_loops(inv.reshape(-1, 3), F['p'][ids])
        parts.append((v, t, F['J'][piv] - [0, 0.05, 0] if piv else np.zeros(3), ang))
    return parts


class Tunic:
    """o: top (y of the shoulder fold), chest / hem half widths, waist flare start, sleeve length (x of the cuff), scye and
    cuff heights, neck half width and depths, length (shoulder to hem), belt (pattern distance of its middle below the top)."""

    def __init__(self, o, h=0.0085):
        self.o = o
        scye, L = o['scye'], o['length']
        ns = int(round(scye / h))
        dy = scye / ns
        nl = int(round(L / dy))
        nb = int(round(o['chest'] / h))
        nx = int(round((o['cuff_x'] - o['chest']) / h))
        self.ns, self.nl, self.nb, self.nx = ns, nl, nb, nx
        pts, uv, ident = [], [], {}
        self.key = {}

        def top_y(x, back):
            t = abs(x) / o['neck']
            if t >= 1:
                return 0.0
            return -(o['neck_back'] if back else o['neck_front']) * np.sqrt(max(0, 1 - t ** 2.4))

        half = self.half
        nk = max(4, ns // 2)

        def rest(side, i, j):   # column i (−nb−nx … nb+nx), row j
            if abs(i) <= nb:
                y = j * dy
                x = i / nb * half(y)
                if j < nk:
                    a = top_y(x, side)
                    y = -a + (nk * dy + a) * j / nk
                return x, -y
            t = (abs(i) - nb) / nx
            x = np.sign(i) * (half(j * dy) + t * (o['cuff_x'] - o['chest']))
            hgt = scye + (o['cuff'] - scye) * t ** 0.75
            return x, -hgt * j / ns

        def vid(side, i, j):
            welded = (j == 0 and abs(i) / nb * o['chest'] >= o['neck'] - 1e-6) or (abs(i) == nb and j >= ns) or (abs(i) > nb and j == ns)
            k = (0 if welded else side, i, j)
            if k not in self.key:
                self.key[k] = len(pts)
                pts.append(rest(side, i, j))
                self.side.append(0.5 if welded else side)
            return self.key[k]
        self.side = []
        tri, corner, cs = [], [], []
        for side in (0, 1):
            for j in range(nl):
                w = nb + nx if j < ns else nb
                for i in range(-w, w):
                    q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                    ids = [vid(side, *c) for c in q]
                    r = [rest(side, *c) for c in q]
                    for t in (((0, 1, 2), (0, 2, 3)) if (i + j) % 2 else ((0, 1, 3), (1, 2, 3))):
                        a = t if side == 0 else t[::-1]
                        tri.append([ids[c] for c in a]); corner.append([r[c] for c in a]); cs.append(side)
        self.rest = np.array(pts)
        self.side = np.array(self.side)
        self.tri = np.array(tri)
        self.corner = np.array(corner)       # pattern coordinates per triangle corner
        self.tside = np.array(cs)            # 0 front, 1 back

    def half(self, y):
        """half width of the body at the distance y below the shoulder"""
        o = self.o
        w = o.get('shoulder')
        if w is not None and np.ndim(y) == 0 and y < o['scye']:      # an armhole cut into the panel: straight down from the shoulder's point, then out to the side seam
            return w + (o['chest'] - w) * np.clip(y / o['scye'], 0, 1) ** 4
        return o['chest'] + (o['hem'] - o['chest']) * np.clip((y - o['flare_from']) / (o['length'] - o['flare_from']), 0, 1)

    def start(self):
        """the panels either side of the body with raised arms, bowed round it"""
        o = self.o
        x, y = self.rest[:, 0], self.rest[:, 1]
        ax = np.abs(x)
        t = np.clip((ax - o['chest'] * 0.72) / (o['chest'] * 0.4), 0, 1)
        t = t * t * (3 - 2 * t)
        hw = np.where(-y < o['scye'], o['cuff_x'], o['hem'] + 0.02)
        prof = np.sqrt(np.clip(1 - (ax / np.maximum(hw, 1e-3)) ** 6, 0, 1))
        body = 0.175 * np.clip(-y / 0.1, 0, 1) ** 0.5
        loc = np.clip(-y / o['scye'], 0, 1)
        arm = 0.085 * np.sqrt(np.clip(4 * loc * (1 - loc), 0, 1))
        inarm = -y < o['scye']
        z = np.where(inarm, body * (1 - t) + arm * t, 0.175 * prof)
        s = np.where(self.side == 0, -1.0, np.where(self.side == 1, 1.0, 0.0))
        return np.stack([x, y + o['top'], s * z + 0.012], 1)


def drape(exe, work, G, parts, raise_deg=80, seed=1, **p):
    P = dict(frames=420, sub=14, stretch=2e-8, bend=4e-6, thick=0.004, selfd=0.0045, fric=0.35, down=90, g0=110, g1=200, gy=1.0, gh=0.03, rx=0.17, rz=0.12, zc=0.004,
             drag=1.2, floor=0.0, lift=0, fold=0, noise=0, cuff_y=-9.0, wrist=(0, 0, 0), cuff_r=0.04)
    P.update(p)
    x = G.start()
    x += np.random.default_rng(seed).normal(0, 0.0008, x.shape)
    band = np.zeros(len(x), np.int32)
    yb = -G.rest[:, 1] - G.o['belt']
    m = (np.abs(yb) < P['gh']) & (np.abs(G.rest[:, 0]) <= G.o['hem'] + 1)
    m &= np.array([True] * len(x))
    band[m] = np.round(100 - yb[m] * 1e4).astype(int)
    band[(band == 0) & m] = 1
    # round the girdle: the front's width over the front half, the back's over the back half
    w = np.array([G.half(-y) for y in G.rest[:, 1]])
    a = np.clip(G.rest[:, 0] / w, -1, 1) * np.pi / 2
    ang = np.where(m, np.where(G.side > 0.75, np.pi - a, a), 99.0)
    miny = np.where(np.abs(G.rest[:, 0]) > G.o['cuff_x'] - 0.03, P['cuff_y'] + (G.o['cuff_x'] - np.abs(G.rest[:, 0])) * 0.8, -9.0)
    with open(work + '.in', 'wb') as f:
        f.write(struct.pack('<ii', len(x), len(G.tri)))
        f.write(x.astype('<f4').tobytes()); f.write(G.tri.astype('<i4').tobytes()); f.write(G.corner.astype('<f4').tobytes())
        f.write(np.ones(len(x), '<f4').tobytes()); f.write(band.astype('<i4').tobytes()); f.write(ang.astype('<f4').tobytes()); f.write(miny.astype('<f4').tobytes())
        f.write(struct.pack('<i', len(parts)))
        for v, t, piv, ang in parts:
            f.write(struct.pack('<ii', len(v), len(t))); f.write(v.astype('<f4').tobytes()); f.write(t.astype('<i4').tobytes())
            f.write(np.asarray(piv, '<f4').tobytes()); f.write(struct.pack('<f', ang * np.radians(raise_deg)))
        keys = ['frames', 'sub', 'stretch', 'bend', 'thick', 'selfd', 'fric', 'down', 'g0', 'g1', 'gy', 'gh', 'rx', 'rz', 'zc', 'drag', 'floor', 'lift', 'fold', 'noise']
        f.write(np.array([P[k] for k in keys] + [*P['wrist'], P['cuff_r']], '<f4').tobytes())
    subprocess.run([exe, work + '.in', work + '.out'], check=True)
    return np.fromfile(work + '.out', '<f4').reshape(-1, 3).astype(float)


def drape_sheet(exe, work, x, tri, corner, w, bodies, **p):
    """a loose cloth: x its start, corner its flat measure (m) per triangle corner, w = 0 where it is held; bodies: [(v, tri)] closed"""
    P = dict(frames=360, sub=16, stretch=2e-8, bend=6e-6, thick=0.007, selfd=0.006, fric=0.45, down=0, g0=1e6, g1=2e6, gy=0, gh=0, rx=1, rz=1, zc=0, drag=1.5, floor=0.0, lift=0, fold=0, noise=0)
    P.update(p)
    n = len(x)
    with open(work + '.in', 'wb') as f:
        f.write(struct.pack('<ii', n, len(tri)))
        f.write(x.astype('<f4').tobytes()); f.write(tri.astype('<i4').tobytes()); f.write(corner.astype('<f4').tobytes())
        f.write(w.astype('<f4').tobytes()); f.write(np.zeros(n, '<i4').tobytes()); f.write(np.full(n, 99, '<f4').tobytes()); f.write(np.full(n, -9, '<f4').tobytes())
        f.write(struct.pack('<i', len(bodies)))
        for v, t in bodies:
            f.write(struct.pack('<ii', len(v), len(t))); f.write(v.astype('<f4').tobytes()); f.write(t.astype('<i4').tobytes())
            f.write(struct.pack('<4f', 0, 0, 0, 0))
        keys = ['frames', 'sub', 'stretch', 'bend', 'thick', 'selfd', 'fric', 'down', 'g0', 'g1', 'gy', 'gh', 'rx', 'rz', 'zc', 'drag', 'floor', 'lift', 'fold', 'noise']
        f.write(np.array([P[k] for k in keys] + [0, 0, 0, 1], '<f4').tobytes())
    subprocess.run([exe, work + '.in', work + '.out'], check=True)
    return np.fromfile(work + '.out', '<f4').reshape(-1, 3).astype(float)


def grid_tris(nu, nv):
    """triangles of a (nv+1) x (nu+1) grid, and which of its cells' corners each uses: (i, j) pairs"""
    ij = []
    for j in range(nv):
        for i in range(nu):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            ij += [[q[c] for c in t] for t in (((0, 1, 2), (0, 2, 3)) if (i + j) % 2 else ((0, 1, 3), (1, 2, 3)))]
    ij = np.array(ij)
    return ij[..., 1] * (nu + 1) + ij[..., 0], ij
