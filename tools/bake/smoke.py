#!/usr/bin/env python3
"""The smoke's looping textures (public/assets/smoke/), from the fluid simulation in smoke.cpp.

  nice python3 tools/bake/smoke.py [--work DIR] [--keep] [--preview PNG]

Needs g++, numpy and Pillow (with WebP). About 10 minutes on four cores. No outside data.

wood.webp     greyscale planes, stacked: for each of the frames the column's optical depth, the light it sends the
              viewer with the Sun in front of it and above it, and the difference between the Sun right and left.
smoke.json    sizes, and the small fits from which the shader gets the light it does not store.
"""
import argparse, json, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'public', 'assets', 'smoke')
W, H, FRAMES, CH = 96, 320, 24, 7
TAU_MAX, TAU_REF = 6.0, 2.4
RIB = 1.6


def run_sim(work):
    exe = os.path.join(work, 'smoke')
    subprocess.run(['g++', '-O3', '-march=native', '-ffast-math', '-pthread', os.path.join(HERE, 'smoke.cpp'), '-o', exe], check=True)
    r = subprocess.run([exe, work], check=True, stdout=subprocess.PIPE)
    info = json.loads(r.stdout)
    json.dump(info, open(os.path.join(work, 'info.json'), 'w'))


def fill(values, weight):
    """push-pull: give the texels without smoke the light of their neighbours, so filtering does not darken the edges"""
    h, w = weight.shape
    if h <= 1 and w <= 1:
        return values / np.maximum(weight, 1e-9)[..., None]
    ph, pw = h + h % 2, w + w % 2
    v = np.zeros((ph, pw, values.shape[2]), np.float64)
    g = np.zeros((ph, pw), np.float64)
    v[:h, :w] = values
    g[:h, :w] = weight
    v2 = v.reshape(ph // 2, 2, pw // 2, 2, -1).sum((1, 3))
    g2 = g.reshape(ph // 2, 2, pw // 2, 2).sum((1, 3))
    low = fill(v2, g2)
    low = np.repeat(np.repeat(low, 2, 0), 2, 1)[:h, :w]
    have = np.minimum(weight, 1.0)[..., None]
    mean = values / np.maximum(weight, 1e-9)[..., None]
    return mean * have + low * (1 - have)


def fit(features, target, weight):
    a = np.stack(features + [np.ones_like(target)], 1)
    s = np.sqrt(weight)
    co = np.linalg.lstsq(a * s[:, None], target * s, rcond=None)[0]
    err = np.sqrt(np.average((a @ co - target) ** 2, weights=weight))
    return [round(float(c), 4) for c in co], float(err)


def pack(wood):
    # the widest billows reach the tile's sides: thinned there gently, or they would end on a straight line
    edge = np.clip((0.5 - np.abs((np.arange(W) + 0.5) / W - 0.5)) / 0.17, 0, 1)
    tau = wood[..., 0] * (edge * edge * (3 - 2 * edge))
    op = 1 - np.exp(-tau * TAU_MAX)
    light = np.empty(wood.shape[:3] + (6,))
    for f in range(FRAMES):
        light[f] = fill(wood[f, ..., 1:] * op[f, ..., None], op[f].astype(np.float64))
    L, R, U, F, B, A = [light[..., i] for i in range(6)]
    side = (R - L) / 2
    pick = op > 0.02
    w = op[pick]
    fits = {}
    fits['mid'], e1 = fit([F[pick], U[pick]], ((L + R) / 2)[pick], w)
    fits['amb'], e2 = fit([F[pick], U[pick]], A[pick], w)
    thru = np.exp(-tau[pick] * TAU_MAX * 0.5)
    fits['back'], e3 = fit([F[pick], U[pick], thru], B[pick], w)
    print('fit errors (rms of 0..1): mid %.3f amb %.3f back %.3f' % (e1, e2, e3), 'side rms %.3f' % np.sqrt(np.average(side[pick] ** 2, weights=w)))
    planes = np.stack([np.sqrt(tau), np.sqrt(np.clip(F, 0, 1)), np.sqrt(np.clip(U, 0, 1)), np.clip(side + 0.5, 0, 1)])
    return planes, fits  # planes: (4, FRAMES, H, W)


def atlas(layers, cols):
    n, h, w = layers.shape
    rows = (n + cols - 1) // cols
    out = np.zeros((rows * h, cols * w), layers.dtype)
    for i in range(n):
        out[(i // cols) * h:(i // cols + 1) * h, (i % cols) * w:(i % cols + 1) * w] = layers[i]
    return out


def save_webp(path, a, budget):
    img = Image.fromarray(np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8), 'L')
    for q in (92, 88, 84, 80, 75, 70, 64, 56):
        img.save(path, 'WEBP', quality=q, method=6)
        if os.path.getsize(path) <= budget:
            break
    back = np.asarray(Image.open(path).convert('L'), np.float32) / 255
    print('%s: %d x %d, q%d, %d bytes, mean error %.4f' % (os.path.basename(path), img.width, img.height, q, os.path.getsize(path), np.abs(back - a).mean()))


# ------------------------------------------------------------------------------------------------ preview
def preview(path, planes, fits, info):
    """the column as the shader composes it, under a few suns, against a plain sky: for tuning without the app"""
    PW, PH = 260, 900
    Hm, r0, k = 34.0, 1.3, 0.085
    ys = (np.arange(PH)[::-1] + 0.5) / PH * Hm
    xs = ((np.arange(PW) + 0.5) / PW - 0.5) * 14
    X, Y = np.meshgrid(xs, ys)
    r = r0 + k * Y
    u = X / (2 * RIB * r) + 0.5
    s = np.log1p(k * Y / r0) / k
    v = s / info['period']
    inside = (u > 0) & (u < 1)

    def sample(a, frame, vv):
        hh, ww = a.shape[-2:]
        fx = np.clip(u * ww - 0.5, 0, ww - 1.001)
        fy = (vv % 1) * hh - 0.5
        x0 = fx.astype(int); y0 = np.floor(fy).astype(int)
        tx = fx - x0; ty = fy - y0
        g = a[frame]
        return ((g[y0 % hh, x0] * (1 - tx) + g[y0 % hh, x0 + 1] * tx) * (1 - ty) + (g[(y0 + 1) % hh, x0] * (1 - tx) + g[(y0 + 1) % hh, x0 + 1] * tx) * ty)

    def column(sun, frame, phase):
        f0 = int(frame) % FRAMES; a = frame - int(frame)
        c = [sample(planes[i], f0, v - phase) * (1 - a) + sample(planes[i], (f0 + 1) % FRAMES, v - phase) * a for i in range(4)]
        tau = c[0] ** 2 * TAU_MAX / TAU_REF
        F, U, side = c[1] ** 2, c[2] ** 2, c[3] - 0.5
        mid = fits['mid'][0] * F + fits['mid'][1] * U + fits['mid'][2]
        amb = fits['amb'][0] * F + fits['amb'][1] * U + fits['amb'][2]
        thru = np.exp(-tau * TAU_REF * 0.5)
        back = fits['back'][0] * F + fits['back'][1] * U + fits['back'][2] * thru + fits['back'][3]
        sx, sy, sz = sun
        d = max(sx, 0) ** 2 * (mid + side) + max(-sx, 0) ** 2 * (mid - side) + sy ** 2 * U + max(sz, 0) ** 2 * F + max(-sz, 0) ** 2 * back
        sky = np.array([0.20, 0.30, 0.52]); sunc = np.array([1.0, 0.86, 0.68]) * 2.2; gnd = np.array([0.35, 0.30, 0.24])
        col = 0.62 * (sunc * np.clip(d, 0, 1)[..., None] + (sky * 1.3 + gnd * 0.4) * np.clip(amb, 0, 1)[..., None])
        tt = tau * 1.6 * (r0 / r) ** 0.75
        al = np.where(inside, 1 - np.exp(-tt), 0)[..., None]
        bg = np.broadcast_to(np.array([0.28, 0.45, 0.72]), col.shape)
        img = col * al + bg * (1 - al)
        return (np.clip(img, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)

    n = lambda v: tuple(np.array(v) / np.linalg.norm(v))
    cells = [column(n((-1, 0.6, 0.3)), 0, 0), column(n((0.1, 0.5, 1)), 0, 0), column(n((0.3, 0.3, -1)), 0, 0),
             column(n((0.1, 0.5, 1)), 3.0, 0.06), column(n((0.1, 0.5, 1)), 6.0, 0.12)]
    sep = np.zeros((PH, 6, 3), np.uint8)
    row = []
    for c in cells:
        row += [c, sep]
    Image.fromarray(np.concatenate(row[:-1], 1)).save(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--work')
    ap.add_argument('--reuse', action='store_true', help='keep the simulation already in --work')
    ap.add_argument('--preview')
    args = ap.parse_args()
    work = args.work or tempfile.mkdtemp(prefix='smoke-')
    os.makedirs(work, exist_ok=True)
    if not (args.reuse and os.path.exists(os.path.join(work, 'info.json'))):
        run_sim(work)
    info = json.load(open(os.path.join(work, 'info.json')))
    wood = np.fromfile(os.path.join(work, 'wood.f32'), np.float32).reshape(FRAMES, H, W, CH)  # row 0 is the foot (v = 0), kept so in the files
    planes, fits = pack(wood)
    os.makedirs(OUT, exist_ok=True)
    save_webp(os.path.join(OUT, 'wood.webp'), np.concatenate([atlas(planes[i], 8) for i in range(4)], 0), 760_000)
    json.dump({
        'wood': {'w': W, 'h': H, 'frames': FRAMES, 'cols': 8, 'tauScale': round(TAU_MAX / TAU_REF, 4),
                 'period': info['period'], 'fit': fits},
    }, open(os.path.join(OUT, 'smoke.json'), 'w'), indent=1)
    if args.preview:
        preview(args.preview, planes, fits, info)


if __name__ == '__main__':
    main()
