#!/usr/bin/env python3
"""Bake the cumulus skies of env/clouds.js into public/assets/clouds/ (needs g++, numpy, Pillow with WebP).

    python3 tools/bake/clouds.py [--work DIR] [--only few,scattered,broken] [--keep]

Each sky is rendered by clouds.cpp at 2048² (9 samples a pixel; ≈ 3 min a sky on 4 cores), then written twice, at 2048²
(the tiers that draw the fine cirrus tile) and box-filtered to 1024², as two lossy greyscale WebP atlases each:

    <sky>-<N>-a.webp   N × 3N, top to bottom: alpha, ambient, sunlight from the zenith
    <sky>-<N>-b.webp   2N × 2N: sunlight from low in the E (top left), S (top right), W (bottom left), N (bottom right)

Colour channels are not premultiplied by alpha and are filled smoothly past the clouds' edges (so filtering and mipmaps
do not darken them). The sunlight channels are stored as their square root (precision in the shade): clouds.js squares them.
--work keeps the raw renders there (--keep: do not render again what is there).
"""
import argparse, io, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'public', 'assets', 'clouds')
SKIES = ['few', 'scattered', 'broken']
SIZE, SPP = 2048, 3
# WebP quality per size: (alpha, the rest). The 2048² set is looked at with half as much magnification.
QUALITY = {2048: (86, 76), 1024: (84, 72)}
BUDGET = {2048: 1_200_000, 1024: 350_000}  # bytes per sky


def down2(a):
    return 0.25 * (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2])


def dilate(value, weight):
    """fill value where weight is small from a pyramid of weighted averages (pull, then push)"""
    vs, ws = [value * weight[..., None]], [weight]
    while ws[-1].shape[0] > 1:
        vs.append(down2(vs[-1]))
        ws.append(down2(ws[-1]))
    fill = vs[-1] / np.maximum(ws[-1], 1e-12)[..., None]
    for v, w in zip(vs[-2::-1], ws[-2::-1]):
        # bilinear ×2 of the coarser fill, then this level's own values where it has weight
        up = fill.repeat(2, 0).repeat(2, 1)
        up = 0.25 * (up + np.roll(up, 1, 0) + np.roll(up, 1, 1) + np.roll(np.roll(up, 1, 0), 1, 1))
        k = np.clip(w / 0.03, 0, 1)[..., None]
        fill = v / np.maximum(w, 1e-12)[..., None] * k + up * (1 - k)
    return fill


def webp(arr, q):
    b = io.BytesIO()
    Image.fromarray(np.clip(np.rint(arr * 255), 0, 255).astype(np.uint8), 'L').save(b, 'WEBP', quality=q, method=6)
    return b.getvalue()


def encode(sky, img):
    """img: N × N × 7 float; writes the sky's two atlases and returns their size"""
    n = img.shape[0]
    alpha = img[..., 0]
    colour = dilate(img[..., 1:], alpha)
    colour[..., 1:] = np.sqrt(np.clip(colour[..., 1:], 0, 1))
    qa, qc = QUALITY[n]
    while True:  # step the quality down until the sky fits its budget
        a = np.concatenate([alpha, colour[..., 0], colour[..., 1]], 0)
        b = np.concatenate([np.concatenate([colour[..., 2], colour[..., 3]], 1),
                            np.concatenate([colour[..., 4], colour[..., 5]], 1)], 0)
        da, db = webp(a, qa), webp(b, qc)
        total = len(da) + len(db)
        if total <= BUDGET[n] or qc <= 30:
            break
        qa, qc = qa - 3, qc - 4
    for name, data in ((f'{sky}-{n}-a.webp', da), (f'{sky}-{n}-b.webp', db)):
        with open(os.path.join(OUT, name), 'wb') as f:
            f.write(data)
    # the error the compression makes, on the pixels that have cloud
    back = np.asarray(Image.open(io.BytesIO(da)).convert('L'), np.float32) / 255
    err_a = np.abs(back[:n] - alpha)
    back_b = np.asarray(Image.open(io.BytesIO(db)).convert('L'), np.float32) / 255
    err_c = np.abs(back_b[:n, :n] - colour[..., 2])[alpha > 0.5]
    print(f'  {sky} {n}: {len(da)} + {len(db)} = {total} bytes (q {qa}/{qc}), rms alpha {np.sqrt((err_a ** 2).mean()) * 255:.1f}, '
          f'light {np.sqrt((err_c ** 2).mean()) * 255:.1f} /255')
    return total


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--work')
    ap.add_argument('--only')
    ap.add_argument('--keep', action='store_true')
    args = ap.parse_args()
    work = args.work or tempfile.mkdtemp(prefix='clouds-bake-')
    os.makedirs(work, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    exe = os.path.join(work, 'clouds-render')
    subprocess.run(['g++', '-O3', '-march=native', '-ffast-math', '-pthread', os.path.join(HERE, 'clouds.cpp'), '-o', exe], check=True)
    for sky in (args.only.split(',') if args.only else SKIES):
        raw = os.path.join(work, f'{sky}.f32')
        if not (args.keep and os.path.exists(raw)):
            subprocess.run([exe, sky, str(SIZE), str(SPP), raw], check=True)
        img = np.fromfile(raw, np.float32).reshape(SIZE, SIZE, 7)
        encode(sky, img)
        a = img[..., :1]
        small = down2(a)
        col = down2(img[..., 1:] * a) / np.maximum(small, 1e-9)
        encode(sky, np.concatenate([small, col], -1).astype(np.float32))


if __name__ == '__main__':
    sys.exit(main())
