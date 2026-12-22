"""How far the hair stands off the skin (metres at head scale 1), over the face's coordinates."""
import numpy as np
from bakelib import smooth


def beard_thick(length):
    """length: the beard's length at the chin; the cheeks and the moustache are shorter"""
    def f(q, ins, ph):
        x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
        base = np.interp(ph, [0, 25, 50, 72, 95], [1.0, 0.84, 0.52, 0.28, 0.16]) * length
        # fullest at the chin and along the jaw's edge, short on the cheek and under the jaw; before the ear it lies close (farther
        # off, daylight showed between the cheek and the hair)
        v = np.interp(y, [-0.15, -0.125, -0.105, -0.085, -0.06, -0.03, 0.02], [0.25, 0.8, 1.0, 0.72, 0.34, 0.14, 0.10])
        t = base * v
        mo = (y > -0.0835) & (x < 0.04) & (z < 0.03)
        t = np.where(mo, np.minimum(t, 0.0045 + 0.12 * length), t)
        return 0.0015 + t * smooth(0.0, 1.0, ins)
    return f


def scalp_thick(length):
    def f(q, ins, ph):
        return 0.0012 + length * smooth(0, 1, ins)
    return f
