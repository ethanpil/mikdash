#!/usr/bin/env python3
"""The flames' looping picture (public/assets/fire/flame.webp), from the fluid simulation in flame.cpp.

  nice python3 tools/bake/flame.py [--work DIR] [--reuse] [--draft] [--preview PNG]

Needs g++, numpy and Pillow (with WebP). About ten minutes on four cores. No outside data.
flame.webp: two greyscale planes, stacked, each 8 x 6 frames of 96 x 144 (row 0 the foot): the flame's cover, and the
temperature of its light (0 dull red .. 1 bright yellow).
"""
import argparse
import os
import subprocess
import tempfile
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'public', 'assets', 'fire')
W, H, N, COLS = 96, 144, 48, 8


def atlas(a):
    out = np.zeros((N // COLS * H, COLS * W), a.dtype)
    for i in range(N):
        out[i // COLS * H:(i // COLS + 1) * H, i % COLS * W:(i % COLS + 1) * W] = a[i]
    return out


def ramp(t):
    k = np.array([[.55, .07, .01], [1, .26, .03], [1, .5, .1], [1, .72, .28], [1, .86, .52]])
    x = np.clip(t, 0, 1) * 4
    i = np.minimum(x.astype(int), 3)
    f = (x - i)[..., None]
    return (k[i] * (1 - f) + k[i + 1] * f) * (.25 + .75 * t[..., None])


ap = argparse.ArgumentParser()
ap.add_argument('--work')
ap.add_argument('--reuse', action='store_true')
ap.add_argument('--draft', action='store_true')
ap.add_argument('--preview')
o = ap.parse_args()
work = o.work or tempfile.mkdtemp(prefix='flame-')
os.makedirs(work, exist_ok=True)
if not o.reuse:
    exe = os.path.join(work, 'flame')
    subprocess.run(['g++', '-O3', '-march=native', '-ffast-math', '-pthread', *(['-DDRAFT'] if o.draft else []), os.path.join(HERE, 'flame.cpp'), '-o', exe], check=True)
    subprocess.run([exe, work], check=True)
a = np.fromfile(os.path.join(work, 'flame.f32'), np.float32).reshape(N, H, W, 2)
cover, tem = a[..., 0].copy(), a[..., 1] / np.maximum(a[..., 0], 1e-3)
print('cover mean', cover.mean(), 'max', cover.max(), 'temperature p10/50/90', np.percentile(tem[cover > .2], [10, 50, 90]))
# nothing may end on the picture's border
x = np.abs((np.arange(W) + .5) / W - .5) * 2
y = (np.arange(H) + .5) / H
s = lambda e0, e1, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - e0) / (e1 - e0), 0, 1))
# (soot too cold to glow is smoke, not flame)
cover *= s(.04, .2, tem)
cover *= s(1, .84, x)[None, None] * s(1, .84, y)[None, :, None] * s(.02, .12, y)[None, :, None]
# the temperature carried a little beyond the edge, so that filtering does not darken it
for _ in range(4):
    w = np.clip(cover * 8, 0, 1)
    b = sum(np.roll(tem * w, d, ax) for d, ax in ((1, 1), (-1, 1), (1, 2), (-1, 2))) / np.maximum(sum(np.roll(w, d, ax) for d, ax in ((1, 1), (-1, 1), (1, 2), (-1, 2))), 1e-3)
    tem = tem * w + b * (1 - w)
img = Image.fromarray((np.clip(np.concatenate([atlas(np.sqrt(cover)), atlas(tem)]), 0, 1) * 255 + .5).astype(np.uint8), 'L')
if not o.draft:
    os.makedirs(OUT, exist_ok=True)
    img.save(os.path.join(OUT, 'flame.webp'), 'WEBP', quality=78, method=6)
    print(img.size, os.path.getsize(os.path.join(OUT, 'flame.webp')) // 1024, 'KB')
if o.preview:
    P = []
    for bg in (np.array([.62, .57, .48]), np.array([.01, .012, .02])):
        for f in range(0, 32, 4):
            c = cover[f][..., None]
            P.append((bg * (1 - c) + 1.5 * ramp(tem[f]) * c)[::-1])
    rows = [np.concatenate(P[i:i + 8], 1) for i in (0, 8)]
    q = np.concatenate(rows, 0)
    q = 1 - np.exp(-q * 1.2)
    Image.fromarray((np.clip(q, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).resize((W * 16, H * 4), Image.LANCZOS).save(o.preview)
