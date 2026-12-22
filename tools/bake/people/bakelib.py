"""Small geometry and image helpers for the people bakes: normals, tangents, a UV-space rasteriser, ambient occlusion by
Cycles, noise, and image files (through Blender, which reads and writes them)."""
import json
import os
import numpy as np

THREADS = int(os.environ.get('BAKE_THREADS', 0)) or os.cpu_count()


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)


def vnormals(p, tri, weld=None):
    """angle-weighted vertex normals; `weld`: vertices with the same key share one"""
    n = np.zeros_like(p)
    a, b, c = p[tri[:, 0]], p[tri[:, 1]], p[tri[:, 2]]
    fn = unit(np.cross(b - a, c - a))
    for i, (x, y, z) in enumerate(((a, b, c), (b, c, a), (c, a, b))):
        w = np.arccos(np.clip((unit(y - x) * unit(z - x)).sum(1), -1, 1))
        np.add.at(n, tri[:, i], fn * w[:, None])
    if weld is not None:
        m = np.zeros((weld.max() + 1, 3))
        np.add.at(m, weld, n)
        n = m[weld]
    return unit(n)


def neighbours(n, tri):
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    return np.unique(e, axis=0)


def smooth_field(f, tri, it, lam=0.5, weld=None):
    """Laplacian smoothing of any per-vertex field over the mesh"""
    f = np.array(f, float)
    key = np.arange(len(f)) if weld is None else weld
    m = key.max() + 1
    cnt0 = np.maximum(np.bincount(key, minlength=m), 1)
    g = np.stack([np.bincount(key, f[:, k], m) / cnt0 for k in range(f.shape[1])], 1)
    e = neighbours(m, key[tri])
    e = e[e[:, 0] != e[:, 1]]
    cnt = np.maximum(np.bincount(e[:, 0], minlength=m), 1)
    for _ in range(it):
        avg = np.stack([np.bincount(e[:, 0], g[e[:, 1], k], m) / cnt for k in range(g.shape[1])], 1)
        g += lam * (avg - g)
    return g[key]


def tangents(p, uv, tri, n):
    """unit tangent (dp/du) and bitangent (dp/dv), each square to n"""
    a, b, c = p[tri[:, 0]], p[tri[:, 1]], p[tri[:, 2]]
    ua, ub, uc = uv[tri[:, 0]], uv[tri[:, 1]], uv[tri[:, 2]]
    d1, d2, s1, s2 = b - a, c - a, ub - ua, uc - ua
    det = s1[:, 0] * s2[:, 1] - s2[:, 0] * s1[:, 1]
    r = 1 / np.where(np.abs(det) < 1e-14, 1e-14, det)
    t = (d1 * s2[:, 1:2] - d2 * s1[:, 1:2]) * r[:, None]
    q = (d2 * s1[:, 0:1] - d1 * s2[:, 0:1]) * r[:, None]
    ar = np.linalg.norm(np.cross(d1, d2), axis=1)[:, None]
    T, Q = np.zeros_like(p), np.zeros_like(p)
    for i in range(3):
        np.add.at(T, tri[:, i], unit(t) * ar)
        np.add.at(Q, tri[:, i], unit(q) * ar)
    T = unit(T - n * (T * n).sum(1, keepdims=True))
    Q = unit(Q - n * (Q * n).sum(1, keepdims=True))
    return T, Q


def raster(uv, tri, attr, W, H, grow=6):
    """attr (n,k) interpolated over a W×H image (row 0 at v = 0). Returns the image and its coverage; the charts' edges are
    grown by `grow` texels so filtering and mips do not pick up the background."""
    k = attr.shape[1]
    im = np.zeros((H, W, k), np.float32)
    cov = np.zeros((H, W), bool)
    P = uv * [W, H] - 0.5
    for t in tri:
        p = P[t]
        x0, y0 = np.floor(p.min(0)).astype(int)
        x1, y1 = np.ceil(p.max(0)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W - 1), min(y1, H - 1)
        if x1 < x0 or y1 < y0:
            continue
        d = (p[1, 0] - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (p[1, 1] - p[0, 1])
        if abs(d) < 1e-9:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        b = ((X - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (Y - p[0, 1])) / d
        c = ((p[1, 0] - p[0, 0]) * (Y - p[0, 1]) - (X - p[0, 0]) * (p[1, 1] - p[0, 1])) / d
        a = 1 - b - c
        m = (a >= -1e-3) & (b >= -1e-3) & (c >= -1e-3)
        if not m.any():
            continue
        yy, xx = Y[m], X[m]
        im[yy, xx] = a[m][:, None] * attr[t[0]] + b[m][:, None] * attr[t[1]] + c[m][:, None] * attr[t[2]]
        cov[yy, xx] = True
    full = cov.copy()
    for _ in range(grow):
        acc, cnt = np.zeros_like(im), np.zeros((H, W), np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            s = np.roll(full, (dy, dx), (0, 1))
            acc += np.roll(im, (dy, dx), (0, 1)) * s[..., None]
            cnt += s
        m = ~full & (cnt > 0)
        im[m] = acc[m] / cnt[m][:, None]
        full |= m
    return im, cov


def encode_normals(n_hi, n0, T, Q):
    """the fine normal in the smooth surface's frame, as x and y in 0..1"""
    x, y = (n_hi * T).sum(1), (n_hi * Q).sum(1)
    z = np.maximum((n_hi * n0).sum(1), 0.15)
    s = 1 / np.sqrt(x * x + y * y + z * z)
    return np.stack([x * s * 0.5 + 0.5, y * s * 0.5 + 0.5], 1)


# ---------------------------------------------------------------------------------------------------- noise
def _h(ix, iy, iz, seed):
    a = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1274126177) & 0xffffffff
    a = ((a ^ (a >> 13)) * 1274126177) & 0xffffffff
    return ((a ^ (a >> 16)) & 0xffff) / 65535.0


def noise3(p, seed=0):
    """value noise, 0..1"""
    p = np.asarray(p, float)
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * (3 - 2 * f)
    r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                r = r + w * _h(i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz, seed)
    return r


def fbm(p, seed=0, oct=4):
    r, a, s = 0, 0.5, 0
    for o in range(oct):
        r = r + a * noise3(np.asarray(p) * 2 ** o, seed + o)
        s += a
        a *= 0.5
    return r / s


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# -------------------------------------------------------------------------------------------------- Blender
def image_write(path, a):
    """a: (H, W, 3|4) floats 0..1, row 0 at v = 0 (Blender's own order)"""
    import bpy
    H, W, c = a.shape
    b = np.ones((H, W, 4), np.float32)
    b[..., :c] = np.clip(a, 0, 1)
    im = bpy.data.images.new('w', W, H, alpha=c == 4)
    im.alpha_mode = 'CHANNEL_PACKED'
    im.pixels.foreach_set(b.ravel())
    im.filepath_raw = path
    im.file_format = 'PNG'
    im.save()
    bpy.data.images.remove(im)


def image_read(path):
    import bpy
    im = bpy.data.images.load(path)
    im.colorspace_settings.name = 'Non-Color'
    a = np.empty(len(im.pixels), np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(im.size[1], im.size[0], -1).copy()
    bpy.data.images.remove(im)
    return a


def ao(p, tri, others=(), dist=0.25, samples=96):
    """per-vertex ambient occlusion by Cycles, with `others` [(p, tri)] as further occluders"""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = int(os.environ.get("BAKE_AO", samples))      # (few, for a quick look)
    s.render.threads_mode = 'FIXED'
    s.render.threads = THREADS
    s.world = bpy.data.worlds.new('w')
    s.world.light_settings.distance = dist
    obs = []
    for i, (v, t) in enumerate([(p, tri), *others]):
        me = bpy.data.meshes.new('m')
        me.from_pydata(np.asarray(v).tolist(), [], np.asarray(t).tolist())
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        o = bpy.data.objects.new('m', me)
        s.collection.objects.link(o)
        obs.append(o)
    o = obs[0]
    me = o.data
    a = me.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = a
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    m = bpy.data.materials.new('x')
    me.materials.append(m)
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    r = np.empty(len(me.vertices) * 4, np.float32)
    a.data.foreach_get('color', r)
    return r.reshape(-1, 4)[:, 0].astype(float)


def subdivide(p, quads, uvq, levels, attrs=None):
    """Catmull–Clark through Blender: (p, tri, uv, attrs) with one vertex per (position, uv) pair. uvq: uv of every quad corner"""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new('s')
    f = [list(dict.fromkeys(map(int, q))) for q in quads]
    me.from_pydata(p.tolist(), [], f)
    ul = me.uv_layers.new(name='u')
    c = []
    for q, u in zip(quads, uvq):
        seen = []
        for a, b in zip(q, u):
            if a not in seen:
                seen.append(a)
                c.append(b)
    ul.data.foreach_set('uv', np.array(c, np.float32).ravel())
    nk = 0 if attrs is None else attrs.shape[1]
    for k in range(nk):
        a = me.attributes.new(f'a{k}', 'FLOAT', 'POINT')
        a.data.foreach_set('value', attrs[:, k].astype(np.float32))
    o = bpy.data.objects.new('s', me)
    bpy.context.scene.collection.objects.link(o)
    if levels:
        md = o.modifiers.new('s', 'SUBSURF')
        md.levels = md.render_levels = levels
        md.uv_smooth = 'PRESERVE_BOUNDARIES'
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    ev.calc_loop_triangles()
    n = len(ev.vertices)
    P = np.empty(n * 3, np.float32); ev.vertices.foreach_get('co', P); P = P.reshape(-1, 3).astype(float)
    L = np.empty(len(ev.loops), np.int32); ev.loops.foreach_get('vertex_index', L)
    U = np.empty(len(ev.loops) * 2, np.float32); ev.uv_layers[0].data.foreach_get('uv', U); U = U.reshape(-1, 2).astype(float)
    LT = np.empty(len(ev.loop_triangles) * 3, np.int32); ev.loop_triangles.foreach_get('loops', LT); LT = LT.reshape(-1, 3)
    A = np.zeros((n, nk))
    for k in range(nk):
        x = np.empty(n, np.float32); ev.attributes[f'a{k}'].data.foreach_get('value', x); A[:, k] = x
    key = np.concatenate([L[:, None], np.round(U * 1e5).astype(np.int64)], 1)
    uq, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    tri = inv[LT]
    return P[L[idx]], tri, U[idx], (A[L[idx]] if nk else None), L[idx]


# ------------------------------------------------------------------------------------------------ stage files
def save_part(d, name, **a):
    """raw arrays for pack.mjs: name.json (shapes) and name.raw"""
    meta, off = {}, 0
    with open(os.path.join(d, name + '.raw'), 'wb') as f:
        for k, v in a.items():
            if not isinstance(v, np.ndarray):
                meta[k] = v
                continue
            v = v.astype('<u4' if v.dtype.kind in 'iu' else '<f4')
            meta[k] = {'t': 'u4' if v.dtype.kind == 'u' else 'f4', 'shape': list(v.shape), 'off': off}
            b = v.tobytes()
            f.write(b)
            off += len(b)
    json.dump(meta, open(os.path.join(d, name + '.json'), 'w'))


def unpinch(P, tri, rounds=220):
    """Eases a draped sheet round the places where it is folded sharper than cloth of its thickness folds, until none is left (or the
    rounds are up); the rest stays as it was. Pinches come through one another as torn edges once the sheet is reduced."""
    n = len(P)
    E = np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1)
    F = np.tile(np.arange(len(tri)), 3)
    k = E[:, 0].astype(np.int64) * n + E[:, 1]
    o = np.argsort(k, kind='stable')
    k, F = k[o], F[o]
    s = np.flatnonzero(k[1:] == k[:-1])
    pair = np.stack([F[s], F[s + 1]], 1)
    e, c = np.unique(k, return_counts=True)
    e = np.stack([e // n, e % n], 1)
    rim = np.zeros(n, bool)
    rim[e[c == 1].ravel()] = True
    A, K = P.copy(), np.zeros(n)
    for _ in range(rounds):
        N = unit(np.cross(A[tri[:, 1]] - A[tri[:, 0]], A[tri[:, 2]] - A[tri[:, 0]]))
        m = (N[pair[:, 0]] * N[pair[:, 1]]).sum(1) < .1
        if not m.any():
            break
        w = np.zeros(n)
        w[tri[pair[m].ravel()].ravel()] = 1
        for _ in range(10):
            v = np.maximum(w[e[:, 0]], w[e[:, 1]]) - .1
            np.maximum.at(w, e[:, 0], v)
            np.maximum.at(w, e[:, 1], v)
        K = np.maximum(K * .97, w)
        S, c_ = np.zeros_like(A), np.zeros(n)
        for a, b in ((0, 1), (1, 0)):                        # (the edge follows only itself)
            ok = ~rim[e[:, a]] | rim[e[:, b]]
            np.add.at(S, e[ok, a], A[e[ok, b]])
            np.add.at(c_, e[ok, a], 1)
        A += (.5 * K)[:, None] * (S / np.maximum(c_, 1)[:, None] - A)
    return A
