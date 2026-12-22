# Turns scanned CC0 surfaces into the two small images the material generator reads (src/world/materials/gen, `scan`):
#   python tools/bake/scan-pack.py <folder of sources> public/assets/scan
# <id>-<px>a.webp  colour ÷ the scan's own mean and its slow light/dark drift, × 0.5 (so 128 = no change)
# <id>-<px>h.webp  height, rebuilt from the normal map (the shipped 8-bit heights are terraced), ±1 at 1 % / 99 %
# The size in metres and the strength at which a set uses a scan are the set's choice (sets.js).
import os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image

SRC, DST = sys.argv[1], sys.argv[2]
os.makedirs(DST, exist_ok=True)
A = lambda n, k: f'{SRC}/{n}/{n}_2K-JPG_{k}.jpg'          # ambientCG
P = lambda n, k: f'{SRC}/ph/{n}_{ {"Color": "d", "NormalGL": "n"}[k] }.jpg'   # Poly Haven
# id: (colour, normal, how much of the scan's own hue to keep, radius of the drift removed as a share of the tile)
SCANS = {
    'hewn': (A('Rock018', 'Color'), A('Rock018', 'NormalGL'), 0.35, 0.10),
    'dressed': (A('Rock054', 'Color'), A('Rock054', 'NormalGL'), 0.25, 0.10),
    # (polished in the scan: they borrow the height of `dressed`, gen/scans.js)
    'cream': (A('Marble014', 'Color'), None, 0.9, 0.25),
    'veined': (A('Marble012', 'Color'), None, 0.5, 0.25),
    'bedded': (A('Travertine009', 'Color'), None, 0.6, 0.35),
    'plaster': (P('plastered_wall_04', 'Color'), P('plastered_wall_04', 'NormalGL'), 0.3, 0.12),
    'rock': (P('aerial_rocks_02', 'Color'), P('aerial_rocks_02', 'NormalGL'), 0.12, 0.2),
    'soil': (P('rocky_terrain_02', 'Color'), P('rocky_terrain_02', 'NormalGL'), 0.12, 0.2),
}

def freq(n):
    f = np.fft.fftfreq(n) * n
    return np.meshgrid(f, f)

def low(c, r):      # periodic gaussian blur, r a share of the tile
    x, y = freq(c.shape[0])
    g = np.exp(-2 * (np.pi * r) ** 2 * (x * x + y * y))
    return np.stack([np.fft.ifft2(np.fft.fft2(c[..., k]) * g).real for k in range(c.shape[2])], -1)

def pack(item):
    id_, (col, nor, hue, drift) = item
    if not os.path.exists(col) or (nor and not os.path.exists(nor)):
        return f'missing {id_}', 0
    N = 1024
    c = np.asarray(Image.open(col).convert('RGB').resize((N, N), Image.LANCZOS), 'f8') / 255
    c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    if c.mean((0, 1)).min() < .1 * c.mean((0, 1)).max():      # an AO/roughness/metal map given as the colour
        return f'missing {id_}: {col} is not a colour map', 0
    c = c / np.maximum(low(c, drift), 1e-3)
    l = (c @ [.2126, .7152, .0722])[..., None]
    c = np.clip(l + (c - l) * hue, 0, 2)
    c /= c.mean((0, 1))                                    # (the clip takes a little off a dark channel)
    h = None
    if nor:
        n = np.asarray(Image.open(nor).convert('RGB').resize((N, N), Image.LANCZOS), 'f8') / 127.5 - 1
        gx, gy = -n[..., 0] / np.maximum(n[..., 2], .2), n[..., 1] / np.maximum(n[..., 2], .2)   # image rows run down
        x, y = freq(N)
        F = 2j * np.pi
        d = (F * x) ** 2 + (F * y) ** 2
        d[0, 0] = 1
        H = (F * x * np.fft.fft2(gx) + F * y * np.fft.fft2(gy)) / d
        H *= 1 - np.exp(-(x * x + y * y) / (2 * 1.5 ** 2))          # no slope across the whole tile
        H[0, 0] = 0
        h = np.fft.ifft2(H).real
        a, b = np.percentile(h, [1, 99])
        h = np.clip((h - (a + b) / 2) / (b - a) * 2, -1, 1)
    note, total = f'{id_}: colour contrast {l.std():.3f}', 0
    if nor:
        note += f', relief ±{(b - a) / 2:.4f} of the tile'
    for px in (1024, 512):
        maps = [('a', c * .5, 78)]
        if nor:
            maps.append(('h', np.repeat((h * .5 + .5)[..., None], 3, 2), 84))
        for k, v, q in maps:
            f = f'{DST}/{id_}-{px}{k}.webp'
            Image.fromarray((np.clip(v, 0, 1) * 255 + .5).astype('u1')).resize((px, px), Image.LANCZOS).save(f, quality=q, method=6)
            total += os.path.getsize(f)
    return note, total


if __name__ == '__main__':
    with Pool(2) as pool:
        done = pool.map(pack, SCANS.items(), chunksize=1)
    for note, _ in done:
        print(note)
    print(sum(t for _, t in done) // 1024, 'KB')
    if any(note.startswith('missing') for note, _ in done):
        sys.exit(1)
