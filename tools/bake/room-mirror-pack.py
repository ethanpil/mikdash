# Packs room-mirror.mjs's reading: python room-mirror-pack.py room.json public/assets/room/kodesh.webp
import json, os, sys
import numpy as np
from PIL import Image

J = json.load(open(sys.argv[1])); W, H = J['W'], J['H']
lum = np.array([.2126, .7152, .0722])
A = {k: np.maximum(np.array(J[k], np.float32).reshape(H, W, 3), 0) for k in ('day', 'night')}
area = np.sin((np.arange(H) + .5) / H * np.pi)[:, None]
def rel(v):
    y = v @ lum
    # the room's own mean: its gate and flames count no brighter than four times the rest (they have their own terms)
    m = float(np.median(y))
    for _ in range(20): m = float((np.minimum(y, 4 * m) * area).sum() / (area.sum() * W))
    return y / m, m
out = np.zeros((H, W, 3), np.float32)
for i, k in enumerate(('day', 'night')):
    y, m = rel(A[k]); out[..., i] = np.sqrt(np.clip(y / 4, 0, 1)); print(k, 'mean', m, 'max/mean', y.max())
# how far from gold: gold's blue is under a third of its red, the wool's and the sky's is not
d = A['day']; gold = d[..., 2] / np.maximum(d[..., 0], 1e-6)
g = d.reshape(-1, 3)[(gold < .2).ravel()]; g = g.sum(0); print('gold colour, luminance 1:', g / (g @ lum), 'night', (n := A['night'].reshape(-1, 3).sum(0)) / (n @ lum))
w = d.reshape(-1, 3)[((gold > .45) & (gold < 1.1)).ravel()].sum(0); print('wool', w / (w @ lum))
print('blue/red', np.percentile(gold, [5, 50, 95]))
out[..., 2] = np.clip((gold - .3) / .5, 0, 1)
os.makedirs(os.path.dirname(sys.argv[2]), exist_ok=True)
Image.fromarray((out * 255 + .5).astype(np.uint8)).save(sys.argv[2], quality=88, method=6)
print(os.path.getsize(sys.argv[2]), 'bytes')
