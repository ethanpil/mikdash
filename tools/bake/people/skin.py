"""Skinning weights of the garments: the same envelopes and the same skirt cage as the drawn figures (builder.js envelope,
human.js torsoW / skirtW), so a prepared garment moves with every clip as they do."""
import numpy as np
from bakelib import smooth

END = {'pelvis': 'spine', 'spine': 'chest', 'chest': 'neck', 'neck': 'head'}
for s in 'lr':
    END.update({f'clav_{s}': f'uarm_{s}', f'uarm_{s}': f'farm_{s}', f'farm_{s}': f'hand_{s}', f'hand_{s}': f'fing_{s}', f'thigh_{s}': f'shin_{s}', f'shin_{s}': f'foot_{s}'})


def envelope(J, B, p, bones, power=4):
    out = np.zeros((len(p), B['n']))
    for n, k in bones.items():
        a = J[n]
        b = J[END[n]] if n in END else a + [0, 0.18, 0]
        ab = b - a
        t = np.clip(((p - a) @ ab) / max(ab @ ab, 1e-12), 0, 1)
        d = np.linalg.norm(p - a - t[:, None] * ab, axis=1)
        k = np.asarray(k)
        out[:, B[n]] += k / (d + 0.012) ** power
    return out


def norm(w):
    return w / np.maximum(w.sum(1, keepdims=True), 1e-12)


def torso(J, B, p, arm=0.18):
    return norm(envelope(J, B, p, dict(pelvis=1, spine=1, chest=1, neck=0.5, clav_l=0.35, clav_r=0.35, uarm_l=arm, uarm_r=arm)))


def skirt(J, B, p, y_top, y_hem):
    kn = J['skh_r'][1]
    y = p[:, 1]
    u = np.clip((y_top - y) / max(0.05, y_top - kn), 0, 1)
    pel = 1 - smooth(0, 0.6, u)
    hem = np.where(y < kn + 0.03, 1 - smooth(kn - 0.12, kn + 0.03, y), 0) * (1 if y_hem < kn - 0.02 else 0)
    up = (1 - pel) * (1 - hem)
    fl = 1 - smooth(-0.05, 0.05, p[:, 0])
    w = np.zeros((len(p), B['n']))
    w[:, B['pelvis']] = pel
    w[:, B['skt_l']], w[:, B['skt_r']] = up * fl, up * (1 - fl)
    w[:, B['skh_l']], w[:, B['skh_r']] = hem * fl * (1 - pel), hem * (1 - fl) * (1 - pel)
    w = norm(w)
    return np.where((y > y_top)[:, None], torso(J, B, p), w)


def tunic(J, B, p, armness, y_seat, y_hem):
    """armness: 0 on the body's cloth, 1 on the sleeves, easing over the shoulder's cap"""
    a = {}
    for s in 'lr':
        a.update({f'clav_{s}': 0.5, f'uarm_{s}': 1.0, f'farm_{s}': 1.0, f'hand_{s}': 0.7})
    own = np.where(p[:, 0] < 0, 'l', 'r')
    e = np.zeros((len(p), B['n']))
    for s in 'lr':
        m = own == s
        e[m] = envelope(J, B, p[m], {**{k: v for k, v in a.items() if k.endswith(s)}, 'chest': 0.2})
    e = norm(e)
    t = armness[:, None]
    return norm(e * t + skirt(J, B, p, y_seat, y_hem) * (1 - t))
