# Packs gi.cpp's output for the browser: python gi-pack.py out.raw public/assets/gi
# One greyscale WebP per light term (the sky seen, the sky bounced, each sun direction bounced), so a visit downloads only
# the terms around its hour. In each file: the grid's y slices side by side (z down, x across), four bands one under
# another: sqrt(a / max), then b.x, b.y, b.z as shares of a (−2 … 2). index.json holds the grid and the directions.
import json, os, sys
import numpy as np
from PIL import Image

raw, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)
with open(raw, 'rb') as f:
    _, nx, ny, nz, T, K = np.fromfile(f, '<i4', 6)
    grid = np.fromfile(f, '<f4', 4)
    dirs = np.fromfile(f, '<f4', K * 3).reshape(K, 3)
    A = np.fromfile(f, '<f4', T * nz * ny * nx * 4).reshape(T, nz, ny, nx, 4)
    own = np.fromfile(f, '<f4', nz * ny * nx).reshape(nz, ny, nx)

# the path tracer's noise: one light blur among open points only (never across a wall's own cells)
def blur(v):
    w = own.copy(); s = v * own[..., None]
    for ax in range(3):
        k = [(-1, .5), (1, .5)]
        s2, w2 = s.copy(), w.copy()
        for d, g in k:
            r, q = np.roll(s, d, ax), np.roll(w, d, ax)
            e = [slice(None)] * 3; e[ax] = 0 if d > 0 else -1
            r[tuple(e)] = 0; q[tuple(e)] = 0
            s2 += g * r; w2 += g * q
        s, w = s2, w2
    out = s / np.maximum(w, 1e-6)[..., None]
    return np.where((own > 0)[..., None], .5 * v + .5 * out, v)

meta = {'dims': [int(nx), int(ny), int(nz)], 'origin': [float(x) for x in grid[:3]], 'cell': float(grid[3]),
        'dirs': [[round(float(c), 5) for c in d] for d in dirs], 'max': [], 'mean': []}
total = 0
for t in range(T):
    v = blur(A[t])
    a = np.maximum(v[..., 0], 0)
    m = float(np.percentile(a, 99.95)) or 1.0
    meta['max'].append(round(m, 5)); meta['mean'].append(round(float(a[own > 0].mean()), 5))
    r = np.clip(v[..., 1:] / np.maximum(a, 1e-5)[..., None], -2, 2)
    bands = [np.sqrt(np.clip(a / m, 0, 1))] + [r[..., k] / 4 + .5 for k in range(3)]
    img = np.concatenate([b.transpose(0, 1, 2).reshape(nz, ny * nx) for b in bands], 0)
    name = f'{dst}/t{t}.webp'
    Image.fromarray((img * 255 + .5).astype('u1')).convert('RGB').save(name, quality=82, method=6)
    total += os.path.getsize(name)
json.dump(meta, open(f'{dst}/index.json', 'w'), separators=(',', ':'))
print(f'{T} terms, {total / 1024:.0f} KB, {total / T / 1024:.0f} KB each')
