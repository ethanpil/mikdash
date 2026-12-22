"""The strand texture: hair drawn as thousands of tapering strokes gathered in locks, tileable across, with a coverage in
the alpha that thins toward strand tips."""
import numpy as np
from bakelib import noise3, fbm, smooth


def strands(W, H, seed=4):
    """A tile about 11 cm wide: (H,W,4) rgb = brightness ratio (0.5 = the hair's own colour, the tile's mean), alpha = coverage height
    0..1; and normals (x,y,rough). It repeats across; along the hair the app folds it back and forth. Every strand is its own stroke:
    its tone, its bend, where it starts and where it ends, so that none runs through like the grain of wood."""
    rng = np.random.default_rng(seed)
    h, tone = np.zeros((H, W)), np.full((H, W), .30)
    y = np.arange(H)
    per = lambda f, s: noise3(np.stack([np.cos(np.arange(W) / W * 2 * np.pi) * f / 6.283, np.sin(np.arange(W) / W * 2 * np.pi) * f / 6.283, np.zeros(W)], -1), s)
    lk = .5 * per(9, seed) + .5 * per(23, seed + 1)                       # locks: how high a strand lies, by its place
    px = W / 512
    for i in range(5200):
        d = i / 5200                                                       # from the deep ones to the topmost
        x0, y0, L = rng.uniform(0, W), rng.uniform(-.35, 1) * H, rng.uniform(.18, .62) * H
        a, b = max(0, int(y0)), min(H, int(y0 + L))
        if b - a < 8:
            continue
        t = (y[a:b] - y0) / L
        bend = rng.normal(0, 14) * px * np.sin(t * rng.uniform(1.5, 4.5) + rng.uniform(0, 6.3)) + rng.normal(0, 10) * px * t
        pull = 7 * px * np.sin(2 * np.pi * (x0 / W * 9 + .15 * t))         # locks draw together
        xs = x0 + bend + pull * t
        w = rng.uniform(.7, 1.5) * px * np.sqrt(np.clip(np.minimum(t * 9, (1 - t) * 5), 0, 1))
        z = .25 + .5 * d + .25 * lk[int(x0) % W] - .12 * t
        br = np.clip(.30 + .55 * d + rng.normal(0, .17), .12, 1.25) * (.8 + .4 * lk[int(x0) % W])
        for k in range(-2, 3):
            c = np.floor(xs).astype(int) + k
            f = np.clip(w + .5 - np.abs(c + .5 - xs), 0, 1)
            q = (np.arange(a, b), c % W)
            up = (f > .05) & (z >= h[q] - .06)
            r = (q[0][up], q[1][up])
            f = f[up]
            h[r] = h[r] * (1 - f) + z[up] * f if np.ndim(z) else h[r]
            tone[r] = tone[r] * (1 - f) + br * f * (1 - .25 * (np.abs(k) > 0))
    lum = (tone / tone.mean()) ** 1.3
    lum /= lum.mean()
    cov = h + .10 * noise3(np.stack(np.broadcast_arrays(np.arange(W)[None] * .9 / px, np.arange(H)[:, None] * .05 / px, 0.), -1), seed + 9)
    # equalised, so a threshold t leaves the share 1 - t
    r = np.argsort(np.argsort(cov.ravel())).reshape(cov.shape) / cov.size
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * W / 512 * 1.6
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * H / 512 * 1.6
    rgb = np.clip(lum * 0.5, 0, 1) ** (1 / 2.2)
    col = np.stack([rgb, rgb, rgb, r], -1)
    nrm = np.stack([0.5 - np.clip(gx, -0.8, 0.8) * 0.5, 0.5 - np.clip(gy, -0.8, 0.8) * 0.5, 0.42 + 0.25 * (1 - h)], -1)
    return col, nrm
