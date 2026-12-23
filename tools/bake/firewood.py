"""The altar's firewood: one atlas of bark, riven wood and cut ends for the logs of src/world/altar/woodpile.js.

    python3 tools/bake/firewood.py DIR        DIR holds the CC0 sources, unpacked:
        ph/{japanese_zelkova_bark,bark_willow_02,pine_bark}/{Diffuse,Displacement,Rough,AO}.jpg      Poly Haven, 2k
        acg/Wood0{59,61}/Wood0NN_2K-JPG_{Color,Displacement,Roughness,AmbientOcclusion}.jpg          ambientCG, 2K
        acg/TreeEnd00{1,2,3,4,5}/TreeEnd00N_1K-JPG_{Color,Displacement,Opacity}.jpg                  ambientCG, 1K

The atlas is 1.6 m wide (u runs along the log and repeats) and 3.2 m high; rows in 1/2048 of its height (WOOD in woodpile.js):
  0 fig | 384 walnut | 768 oil-tree (pine)     bark, each 0.6 m round the log and closed on itself, peeled in a few places
  1152 pale | 1376 weathered                   riven faces, 0.35 m, a rim of bark at both edges, the heart in the middle
  1600, 1792                                   ten cut ends of 192: fig 0-2, walnut 3-5, pine 6-7, hewn with the axe 8-9
Writes public/assets/fire/wood-{col,nrm,orm}.webp (1024 x 2048) and wood2-{col,nrm}.webp (1536 x 3072, the finer tiers):
albedo; normal x, y with the height in blue; occlusion, roughness.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

K = 2                                        # worked at twice the small atlas: 0.78 mm a pixel
W, H = 1024 * K, 2048 * K
src, out = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', 'fire')
rng = np.random.default_rng(23)
A3 = lambda *c: np.array(c, np.float32)


def im(p, mode='RGB'):
    return np.asarray(Image.open(os.path.join(src, p)).convert(mode), np.float32) / 255


def blur(a, r):
    f = np.fft.rfft2(a, axes=(0, 1))
    y, x = np.fft.fftfreq(a.shape[0])[:, None], np.fft.rfftfreq(a.shape[1])[None]
    g = np.exp(-2 * (np.pi * r) ** 2 * (x * x + y * y))
    return np.fft.irfft2(f * (g if a.ndim == 2 else g[..., None]), s=a.shape[:2], axes=(0, 1)).astype(np.float32)


def strip(a, h, at, fade=90):
    """h rows of a (grain along x) from `at`, its end blended back into its beginning"""
    s = np.take(a, np.arange(at, at + h + fade), axis=0, mode='wrap').copy()
    w = np.linspace(0, 1, fade)
    w = (w * w * (3 - 2 * w)).reshape(-1, *([1] * (a.ndim - 1))).astype(np.float32)
    s[:fade] = s[:fade] * w + s[h:h + fade] * (1 - w)
    return s[:h]


def noise(h, w, sy, sx, seed=0):
    """periodic smooth noise, sy / sx = correlation lengths in pixels, unit variance"""
    n = np.random.default_rng(seed).standard_normal((h, w))
    f = np.fft.rfft2(n)
    y, x = np.fft.fftfreq(h)[:, None], np.fft.rfftfreq(w)[None]
    r = np.fft.irfft2(f * np.exp(-2 * np.pi ** 2 * ((y * sy) ** 2 + (x * sx) ** 2)), s=(h, w))
    return (r / r.std()).astype(np.float32)


lum = lambda c: c @ A3(.3, .59, .11)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
col, hgt = np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32)
rgh, occ = np.full((H, W), .85, np.float32), np.ones((H, W), np.float32)


def unit(e):
    return np.clip((e - e.mean()) / (e.std() + 1e-6), -2.5, 2.5)


def grade(c, tone, pull):
    """pull a photograph toward a tone by its own light and shade"""
    L = lum(c)[..., None]
    return c * (1 - pull) + L / L.mean() * tone * pull


def planed(n, at, h):
    """a strip of torn grain: colour, relief, roughness, occlusion"""
    p = f'acg/Wood0{n}/Wood0{n}_2K-JPG_'
    return (strip(im(p + 'Color.jpg'), h, at), unit(strip(im(p + 'Displacement.jpg', 'L'), h, at)),
            strip(im(p + 'Roughness.jpg', 'L'), h, at), strip(im(p + 'AmbientOcclusion.jpg', 'L'), h, at))


# ---- bark: source, row offset, tone, pull toward it, gain, relief (px), tone of the bare wood where it has peeled
BARK = {
    'fig': ('ph/japanese_zelkova_bark', 1040, A3(.50, .475, .43), .55, 1.0, 5.0, A3(.60, .49, .35)),
    'walnut': ('ph/bark_willow_02', 120, A3(.40, .36, .31), .35, .92, 14.0, A3(.47, .34, .22)),
    'pine': ('ph/pine_bark', 180, A3(.40, .315, .25), .55, .98, 13.0, A3(.62, .44, .26)),
}
h = 384 * K
for k, (name, (d, at, tone, pull, gain, rel, bare)) in enumerate(BARK.items()):
    y = k * h
    q = lambda f, m='L': np.rot90(im(f'{d}/{f}.jpg', m))
    c = grade(strip(q('Diffuse', 'RGB'), h, at), tone, pull) * gain
    c[..., 1] = np.minimum(c[..., 1], (c[..., 0] * .55 + c[..., 2] * .45) * 1.03)      # dry wood: no green left
    e = unit(strip(q('Displacement'), h, at)) * rel / 5
    r, o = np.clip(strip(q('Rough'), h, at), .6, 1), strip(q('AO'), h, at)
    # long stains and paler, dusty crests
    c = c * (1 + .10 * noise(h, W, 30, 150, 40 + k)[..., None]) + .035 * np.clip(e / rel * 5, 0, 2)[..., None]
    # where the bark has come away: long ragged patches, the wood under it bare, a shadow under the lifted edge
    f = noise(h, W, 26, 95, 60 + k) + .33 * noise(h, W, 5, 14, 70 + k) + .16 * noise(h, W, 2, 5, 80 + k)
    t = np.quantile(f, .90 if name != 'fig' else .94)
    m = sm(t, t + .10, f)
    wc, we, wr, wo = planed('61' if name != 'walnut' else '59', 300 + 400 * k, h)
    wc = grade(wc, bare, .8) * (1 + .10 * noise(h, W, 9, 160, 90 + k)[..., None])
    under = sm(t - .02, t + .12, f) * (1 - sm(t + .12, t + .5, f))                      # inner bark, darker, at the rim
    wc *= (1 - .42 * under)[..., None]
    c = c * (1 - m[..., None]) + wc * m[..., None]
    lift = np.exp(-((f - t + .10) / .10) ** 2)                                            # the edge that curls away
    e = (e + lift * rel * .16) * (1 - m) + (we * .9 - rel * .45) * m
    col[y:y + h], hgt[y:y + h] = np.clip(c, 0, 1), e
    rgh[y:y + h], occ[y:y + h] = r * (1 - m) + np.clip(wr, .6, 1) * m, (o * (1 - m) + wo * m) * (1 - .45 * under)

# ---- riven faces: photographed torn grain over broad steps where splinters came away, checks, the heart, the bark's rim
h = 224 * K
for k, (n, at, tone, pull, grey) in enumerate([('61', 60, A3(.64, .485, .325), .72, .16), ('59', 900, A3(.47, .385, .29), .6, .5)]):
    y = (1152 + 224 * k) * K
    c, e, r, o = planed(n, at, h)
    v = np.linspace(-1, 1, h, dtype=np.float32)[:, None]
    wander = .10 * noise(h, W, 40, 260, 100 + k)
    # the steps: terraces along the grain with a torn lip
    s = 1.5 * noise(h, W, 15, 230, 110 + k) + .35 * noise(h, W, 4, 60, 112 + k)
    st = np.floor(s) + sm(.80, 1.0, s - np.floor(s))
    lip = np.exp(-((s - np.floor(s) - .9) / .07) ** 2)
    chk = np.clip(1 - np.abs(noise(h, W, 11, 420, 120 + k) + .06 * noise(h, W, 2, 30, 122 + k)) * 26, 0, 1) * np.clip(noise(h, W, 40, 160, 124 + k) - .25, 0, 1).clip(0, 1)
    heart = np.exp(-((v + wander) / .42) ** 2)
    c = grade(c, tone * 1.0, pull)
    c = c * (1 - heart[..., None] * A3(.20, .27, .34)) * (1 + .07 * noise(h, W, 7, 300, 130 + k)[..., None] + .05 * (st - st.mean())[..., None])
    # long darker streaks (the wet heart, resin), hand and rope dirt
    c *= 1 - .20 * np.clip(noise(h, W, 5, 380, 140 + k) - .7, 0, 1.6)[..., None]
    g = np.clip(grey + .16 * noise(h, W, 30, 130, 150 + k), 0, .85)[..., None]
    c = c * (1 - g) + lum(c)[..., None] * A3(1.0, .965, .91) * g
    c *= (1 - .38 * lip - .72 * chk)[..., None]
    # the rim: sapwood paler, then bark
    b = sm(.945, .975, np.abs(v) + .02 * noise(h, W, 6, 40, 160 + k))
    c = c * (1 - b[..., None]) + A3(.26, .21, .165) * (1 + .2 * noise(h, W, 2, 8, 170 + k)[..., None]) * b[..., None]
    col[y:y + h], hgt[y:y + h] = np.clip(c, 0, 1), e * 1.7 + 3.2 * st - 7 * chk + 2.5 * b
    rgh[y:y + h], occ[y:y + h] = np.clip(r * .5 + .48, .6, 1), np.clip(o * (1 - .6 * chk - .3 * lip), 0, 1)

# ---- cut ends: every disc fills its tile (radius .47), its bark carried on past it
ES = 192 * K
g = (np.arange(ES, dtype=np.float32) + .5) / ES * 2 - 1
gx, gy = np.meshgrid(g, g)
RR, TT = np.hypot(gx, gy) / .94, np.arctan2(gy, gx)


def disc(n, spin, flip):
    """a photographed trunk end, its outline drawn out to the unit circle"""
    p = f'acg/TreeEnd00{n}/TreeEnd00{n}_1K-JPG_'
    c = im(p + 'Color.jpg')
    if n == 5:
        yy, xx = np.mgrid[0:c.shape[0], 0:c.shape[1]] / c.shape[0] - .5
        m = np.hypot(xx, yy) < .44
    else:
        m = im(p + 'Opacity.jpg', 'L') > .5
    ys, xs = np.nonzero(m)
    cy, cx = ys.mean(), xs.mean()
    th = np.linspace(-np.pi, np.pi, 361)
    inside = lambda y, x: 0 <= int(y) < c.shape[0] and 0 <= int(x) < c.shape[1] and m[int(y), int(x)]
    rim = np.array([next((r for r in range(int(.7 * c.shape[0]), 10, -2) if inside(cy + r * np.sin(t), cx + r * np.cos(t))), 100) for t in th], np.float32)
    rim = np.convolve(np.r_[rim[-9:], rim, rim[:9]], np.ones(7) / 7, 'same')[9:-9] * .97
    t = (TT * (-1 if flip else 1) + spin + np.pi) % (2 * np.pi) - np.pi
    R = np.minimum(RR, 1) * np.interp(t, th, rim)
    X, Y = np.clip(cx + R * np.cos(t), 0, c.shape[1] - 1).astype(int), np.clip(cy + R * np.sin(t), 0, c.shape[0] - 1).astype(int)
    s = np.asarray(Image.fromarray((c * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8)), np.float32)[Y, X] / 255
    he = im(p + 'Displacement.jpg', 'L')[Y, X] if os.path.exists(os.path.join(src, p + 'Displacement.jpg')) else lum(s)
    return s, he


def checks(n, seed):
    """n drying cracks from the heart outward, no two alike: one gapes, the rest are hairs"""
    q, a = np.random.default_rng(seed), np.zeros((ES, ES), np.float32)
    t0 = q.uniform(-np.pi, np.pi)
    for i in range(n):
        t, r0 = t0 + i * 2 * np.pi / n + q.uniform(-.9, .9), q.uniform(0, .25)
        r1, w = (1.02, .019) if i == 0 else (q.uniform(.45, .95), q.uniform(.006, .014))
        bend = .07 * np.sin(RR * q.uniform(2, 5) + q.uniform(0, 6)) + .008 * np.sin(RR * 23 + i)
        da = np.abs((TT - t - bend + np.pi) % (2 * np.pi) - np.pi) * RR
        ww = w * np.clip((RR - r0) / .5, .15, 1) * (RR < r1) * (RR > r0 * .5)
        a = np.maximum(a, np.clip(1.5 - da / np.maximum(ww, 1e-4), 0, 1) * (ww > 0))
    return a


#        source, heart tone, sap tone, pull, how far out the heart goes, rim of bark, checks, soot
ENDS = [(4, A3(.60, .50, .36), A3(.66, .57, .43), .75, .30, .045, 3, .10), (2, A3(.55, .47, .35), A3(.62, .54, .42), .7, .35, .05, 1, .3), (3, A3(.50, .42, .31), A3(.60, .52, .41), .7, .4, .045, 5, .2),
        (3, A3(.27, .175, .11), A3(.55, .44, .31), .8, .62, .085, 2, .1), (5, A3(.31, .21, .135), A3(.52, .42, .30), .8, .55, .08, 4, .25), (1, A3(.25, .17, .115), A3(.50, .40, .29), .8, .7, .09, 1, .35),
        (5, A3(.55, .36, .20), A3(.66, .52, .33), .65, .5, .10, 4, .1), (2, A3(.50, .34, .20), A3(.62, .49, .32), .7, .45, .11, 2, .3)]
for k, (n, inner, outer, pull, hr, rim, nc, soot) in enumerate(ENDS):
    y0, x0 = (1600 + 192 * (k // 5)) * K, (k % 5) * ES
    s, he = disc(n, 1.3 * k + .4, k % 2)
    nz = noise(ES, ES, 24, 24, 200 + k)
    w = sm(hr + .10, hr - .10, RR + .05 * nz)[..., None]
    L = lum(s)
    ring = L - blur(L, 9)
    s = grade(s, inner * w + outer * (1 - w), pull) * (1 + 1.5 * ring[..., None])
    ck = checks(nc, 300 + k)
    saw = noise(ES, ES, 1.4, 70, 320 + k)                       # the saw's strokes across it
    s *= (1 + .035 * saw)[..., None]
    s *= (1 - .75 * np.exp(-(RR / .035) ** 2))[..., None]        # the pith
    s = s * (1 - soot * np.clip(.5 + .5 * noise(ES, ES, 40, 40, 340 + k), 0, 1))[..., None]     # weather and smoke
    s *= (1 - .82 * ck)[..., None]
    b = sm(1 - rim - .02, 1 - rim + .01, RR + .012 * noise(ES, ES, 8, 8, 360 + k))
    lite = np.exp(-((RR - 1 + rim + .035) / .022) ** 2)           # the pale growing layer under the bark
    s = s * (1 + .13 * lite[..., None])
    s = s * (1 - b[..., None]) + A3(.25, .20, .155) * (1 + .22 * noise(ES, ES, 3, 3, 380 + k)[..., None]) * b[..., None]
    col[y0:y0 + ES, x0:x0 + ES] = np.clip(s, 0, 1)
    hgt[y0:y0 + ES, x0:x0 + ES] = unit(he) * .5 + ring * 14 + saw * .35 - ck * 8 - 1.2 * b
    occ[y0:y0 + ES, x0:x0 + ES] = 1 - .7 * ck
# hewn with the axe: broad bites one below the other, each with its torn lip, the fibre crushed between them
for k in (8, 9):
    y0, x0 = (1600 + 192 * (k // 5)) * K, (k % 5) * ES
    c, e, r, o = planed('61' if k == 8 else '59', 200 + 700 * (k - 8), ES)
    c, e, o = [np.rot90(a[:, 300:300 + ES]) for a in (c, e, o)]
    s = gx * 3.1 + .30 * noise(ES, ES, 60, 60, 400 + k) + .10 * noise(ES, ES, 6, 12, 402 + k) + .5 * (k - 8)
    f = s - np.floor(s)
    st = np.random.default_rng(410 + k).uniform(-1, 1, 16)[np.floor(s).astype(int) + 8]
    lip = sm(.86, .97, f)
    c = grade(c, A3(.66, .53, .37) if k == 8 else A3(.52, .42, .31), .75) * (1 + .10 * st + .12 * (f - .5) - .42 * lip)[..., None]
    b = sm(.93, .97, RR + .02 * noise(ES, ES, 6, 6, 420 + k))
    c = c * (1 - b[..., None]) + A3(.26, .21, .16) * b[..., None]
    col[y0:y0 + ES, x0:x0 + ES], occ[y0:y0 + ES, x0:x0 + ES] = np.clip(c, 0, 1), o * (1 - .35 * lip)
    hgt[y0:y0 + ES, x0:x0 + ES] = e * 1.2 + 11 * (f - lip) + 1.5 * st - 1.5 * b
# (what no log samples: more riven wood, so that nothing black creeps in at the borders)
for a in (col, hgt, rgh, occ):
    a[1600 * K:1984 * K, 5 * ES:] = a[1152 * K:1536 * K, 5 * ES:]
    a[1984 * K:] = a[1200 * K:1264 * K]

hgt = blur(hgt, .8)
ROWS = [(0, 384), (384, 384), (768, 384), (1152, 224), (1376, 224), (1600, 192), (1792, 192), (1984, 64)]
S8 = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))


def write(name, w, orm=False):
    size = (w, 2 * w)
    e = np.asarray(Image.fromarray(hgt).resize(size, Image.LANCZOS), np.float32) * w / W     # px of this atlas
    dx, dy = (np.roll(e, -1, 1) - np.roll(e, 1, 1)) * .5, np.zeros_like(e)
    for y, n in ROWS:                                     # each row closes on itself
        a, b = y * w // 1024, (y + n) * w // 1024
        dy[a:b] = (np.roll(e[a:b], -1, 0) - np.roll(e[a:b], 1, 0)) * .5
    k = 1 / np.sqrt(1 + dx * dx + dy * dy)
    # v runs down the picture (flipY off): the normal's y follows +v
    nrm = np.stack([-dx * k * .5 + .5, -dy * k * .5 + .5, np.clip(e * W / w / 24 + .5, 0, 1)], -1)
    S8(col).resize(size, Image.LANCZOS).save(f'{out}/{name}-col.webp', quality=80, method=6)
    S8(nrm).save(f'{out}/{name}-nrm.webp', quality=66, method=6)
    if orm:
        S8(np.stack([occ, rgh, np.zeros_like(occ)], -1)).resize((w // 2, w), Image.LANCZOS).save(f'{out}/{name}-orm.webp', quality=74, method=6)
    for f in ('col', 'nrm') + (('orm',) if orm else ()):
        print(name, f, os.path.getsize(f'{out}/{name}-{f}.webp') // 1024, 'KB')


os.makedirs(out, exist_ok=True)
write('wood', 1024, True)
write('wood2', 1536)
