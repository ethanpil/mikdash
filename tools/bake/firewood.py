"""The altar's firewood: one atlas of bark, riven wood and cut ends for the logs of src/world/altar/firewood.js.

    python3 tools/bake/firewood.py DIR        DIR holds the CC0 sources, unpacked:
        ph/{japanese_zelkova_bark,bark_willow_02,pine_bark}/{Diffuse,Displacement,Rough,AO}.jpg      Poly Haven, 1k
        acg/TreeEnd00{2,3,4,5}/TreeEnd00N_1K-JPG_{Color,Displacement,Opacity}.jpg                    ambientCG, 1K

Rows of the 1024 x 1024 atlas (1.6 m x 1.6 m; u runs along the log and repeats, each row closes on itself round the log):
fig (smooth, silvery), walnut (furrowed), oil-tree = pine (plates), riven wood, then four cut ends in a line.
Writes public/assets/fire/wood-col.webp (albedo), wood-nrm.webp (normal x, y; height in blue), wood-orm.webp (occlusion, roughness).
"""
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

N = 1024
ROWS = [('fig', 0, 224), ('walnut', 224, 224), ('pine', 448, 224), ('split', 672, 160)]
ENDS, ES = 832, 192
src, out = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', 'fire')
rng = np.random.default_rng(23)


def im(p, mode='RGB'):
    return np.asarray(Image.open(os.path.join(src, p)).convert(mode), np.float32) / 255


def blur(a, r):
    f = np.fft.rfft2(a, axes=(0, 1))
    y, x = np.fft.fftfreq(a.shape[0])[:, None], np.fft.rfftfreq(a.shape[1])[None]
    g = np.exp(-2 * (np.pi * r) ** 2 * (x * x + y * y))
    return np.fft.irfft2(f * (g if a.ndim == 2 else g[..., None]), s=a.shape[:2], axes=(0, 1))


def strip(a, h, at, fade=40):
    """h rows of a (grain along x) from `at`, its end blended back into its beginning"""
    s = np.take(a, np.arange(at, at + h + fade), axis=0, mode='wrap').copy()
    w = np.linspace(0, 1, fade)
    w = (w * w * (3 - 2 * w)).reshape(-1, *([1] * (a.ndim - 1)))
    s[:fade] = s[:fade] * w + s[h:h + fade] * (1 - w)
    return s[:h]


def noise(h, w, sy, sx, seed=0):
    """periodic smooth noise, sy / sx = correlation lengths in pixels, unit variance"""
    n = np.random.default_rng(seed).standard_normal((h, w))
    f = np.fft.rfft2(n)
    y, x = np.fft.fftfreq(h)[:, None], np.fft.rfftfreq(w)[None]
    r = np.fft.irfft2(f * np.exp(-2 * np.pi ** 2 * ((y * sy) ** 2 + (x * sx) ** 2)), s=(h, w))
    return r / r.std()


col, hgt, rgh, occ = np.zeros((N, N, 3), np.float32), np.zeros((N, N), np.float32), np.full((N, N), .85, np.float32), np.ones((N, N), np.float32)


def lum(c):
    return c @ np.array([.3, .59, .11], np.float32)


# ---- bark: (source, row offset, the pull toward a dry tone, that tone, gain, relief in px)
BARK = {
    'fig': ('ph/japanese_zelkova_bark', 520, .7, (.52, .50, .46), 1.0, 2.2),
    'walnut': ('ph/bark_willow_02', 60, .25, (.46, .42, .37), .95, 6.5),
    'pine': ('ph/pine_bark', 90, .45, (.42, .35, .29), 1.05, 6.0),
}
for name, y, h in ROWS[:3]:
    d, at, pull, tone, gain, rel = BARK[name]
    q = lambda f, m='L': np.rot90(im(f'{d}/{f}.jpg', m))
    c = strip(q('Diffuse', 'RGB'), h, at)
    L = lum(c)[..., None]
    c = (c * (1 - pull) + L / L.mean() * np.array(tone, np.float32) * pull) * gain
    # the logs are dry and dusted with ash: no green left, a little lighter on the crests
    c[..., 1] = np.minimum(c[..., 1], (c[..., 0] * .55 + c[..., 2] * .45) * 1.03)
    col[y:y + h] = np.clip(c, 0, 1)
    e = strip(q('Displacement'), h, at)
    e = (e - e.mean()) / (e.std() + 1e-6)
    hgt[y:y + h] = np.clip(e, -2.5, 2.5) * rel / 5
    rgh[y:y + h] = np.clip(strip(q('Rough'), h, at), .55, 1)
    occ[y:y + h] = strip(q('AO'), h, at)

# ---- riven wood: long torn fibres, splinters lifted along the grain, a few checks, the heart darker than the sap
_, y, h = ROWS[3]
f = .6 * noise(h, N, .9, 45, 1) + .4 * noise(h, N, 2.4, 120, 2) + .45 * noise(h, N, .7, 14, 3)
step = noise(h, N, 7, 120, 4)
tear = np.floor(step * 1.6 + .15 * f) / 1.6                          # terraces: where a splinter came away
e = .9 * f + 2.4 * tear
chk = np.clip(1 - np.abs(noise(h, N, 5, 240, 5) + .12 * f) * 16, 0, 1) * np.clip(noise(h, N, 20, 90, 6) - .5, 0, 1)
e -= 6 * chk
hgt[y:y + h] = e * .45
v = np.linspace(-1, 1, h)[:, None]
heart = np.exp(-((v + .1 * noise(h, N, 30, 200, 7)) / .5) ** 2)
base = np.array([.62, .49, .345], np.float32) * (1 - .2 * heart[..., None]) + np.array([.0, -.015, -.03], np.float32) * heart[..., None]
tone = 1 + .17 * f + .06 * tear + .05 * noise(h, N, 9, 40, 8) - .55 * chk
grey = np.clip(.4 + .15 * noise(h, N, 14, 70, 9), 0, .8)[..., None]
c = base * tone[..., None]
col[y:y + h] = np.clip(c * (1 - grey) + lum(c)[..., None] * np.array([1.0, .97, .92], np.float32) * grey, 0, 1)
rgh[y:y + h] = np.clip(.8 + .05 * f, .6, 1)
occ[y:y + h] = np.clip(1 - .6 * chk - .1 * np.clip(-f, 0, 2), 0, 1)

# ---- cut ends: the disc filling its tile, the bark's rim carried on past it
for k, n in enumerate((2, 3, 4, 5)):
    p = f'acg/TreeEnd00{n}/TreeEnd00{n}_1K-JPG_'
    c = im(p + 'Color.jpg')
    if n == 5:
        yy, xx = np.mgrid[0:c.shape[0], 0:c.shape[1]] / c.shape[0] - .5
        m = (np.hypot(xx, yy) < .44).astype(np.float32)
    else:
        m = im(p + 'Opacity.jpg', 'L') > .5
        m = m.astype(np.float32)
    ys, xs = np.nonzero(m)
    cy, cx = ys.mean(), xs.mean()
    # radial normalisation: the outline of every end becomes the unit circle
    th = np.linspace(-np.pi, np.pi, 361)
    rim = np.array([next((r for r in range(int(.7 * c.shape[0]), 10, -2) if 0 <= int(cy + r * np.sin(t)) < c.shape[0] and 0 <= int(cx + r * np.cos(t)) < c.shape[1]
                          and m[int(cy + r * np.sin(t)), int(cx + r * np.cos(t))] > .5), 100) for t in th], np.float32)
    rim = np.convolve(np.r_[rim[-9:], rim, rim[:9]], np.ones(7) / 7, 'same')[9:-9] * .985
    g = (np.arange(ES) + .5) / ES * 2 - 1
    gx, gy = np.meshgrid(g, g)
    r, t = np.hypot(gx, gy) * 1.02, np.arctan2(gy, gx)
    R = np.minimum(r, 1) * np.interp(t, th, rim)
    X, Y = np.clip(cx + R * np.cos(t), 0, c.shape[1] - 1), np.clip(cy + R * np.sin(t), 0, c.shape[0] - 1)
    small = np.asarray(Image.fromarray((c * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6)), np.float32) / 255
    s = small[Y.astype(int), X.astype(int)]
    if n == 5:
        s = s * np.array([.86, .84, .86], np.float32)
    # weathered and smoked: the fresh saw-yellow pulled toward a dull straw, rings and checks kept
    L = lum(s)[..., None]
    s = (s * .6 + L * np.array([1.02, .93, .80], np.float32) * .4) * .8
    he = np.zeros((ES, ES), np.float32)
    if os.path.exists(os.path.join(src, p + 'Displacement.jpg')):
        d = im(p + 'Displacement.jpg', 'L')
        he = d[Y.astype(int), X.astype(int)]
    ringy = lum(s) - blur(lum(s), 5)
    # radial checks opened by the drying
    chk = np.zeros((ES, ES), np.float32)
    for _ in range(9):
        a, r0, r1 = rng.uniform(-np.pi, np.pi), rng.uniform(.05, .45), rng.uniform(.75, 1.02)
        da = np.abs((t - a - .02 * np.sin(r * 7 + a * 5) + np.pi) % (2 * np.pi) - np.pi) * r
        w = .012 * np.clip((r - r0) / .3, 0, 1) * (r < r1)
        chk = np.maximum(chk, np.clip(1 - da / np.maximum(w, 1e-4), 0, 1) * (w > .001))
    bark = np.clip((r - .93) / .05, 0, 1)
    s = s * (1 - .75 * chk[..., None])
    s = s * (1 - bark[..., None]) + np.array([.30, .25, .20], np.float32) * (1 + ringy[..., None]) * bark[..., None]
    x0 = k * ES
    col[ENDS:, x0:x0 + ES] = np.clip(s, 0, 1)
    hgt[ENDS:, x0:x0 + ES] = (he - he.mean()) * 3 + ringy * 7 - chk * 4 + bark * 1.2
    occ[ENDS:, x0:x0 + ES] = 1 - .7 * chk
    rgh[ENDS:, x0:x0 + ES] = .84
# (the spare quarter beside the ends: more riven wood, so that nothing samples black at the borders)
col[ENDS:, 4 * ES:], hgt[ENDS:, 4 * ES:] = col[672:832, 4 * ES:][np.arange(ES) % 160], hgt[672:832, 4 * ES:][np.arange(ES) % 160]

hgt = blur(hgt, .6)
dx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * .5
dy = np.zeros_like(hgt)
for y0, h in [(a, b) for _, a, b in ROWS] + [(ENDS, ES)]:
    r = hgt[y0:y0 + h]
    dy[y0:y0 + h] = (np.roll(r, -1, 0) - np.roll(r, 1, 0)) * .5
# v runs down the picture (flipY off, v = row / 1024): the normal's y follows +v
k = 1 / np.sqrt(1 + dx * dx + dy * dy)
hn = np.clip(hgt / 12 + .5, 0, 1)
nrm = np.stack([-dx * k * .5 + .5, -dy * k * .5 + .5, hn], -1)
orm = np.stack([occ, rgh, np.zeros_like(occ)], -1)
os.makedirs(out, exist_ok=True)
S = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
S(col).save(f'{out}/wood-col.webp', quality=82, method=6)
S(nrm).save(f'{out}/wood-nrm.webp', quality=72, method=6)
S(orm).resize((512, 512), Image.LANCZOS).save(f'{out}/wood-orm.webp', quality=78, method=6)
for f in ('col', 'nrm', 'orm'):
    print(f, os.path.getsize(f'{out}/wood-{f}.webp') // 1024, 'KB', col.mean((0, 1)) if f == 'col' else '')
