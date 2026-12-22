"""The parts of a lamb as its limbs are cut for the altar (Tamid 4:2-3; Rambam, Ma'aseh HaKorbanot 6:5-14), modelled as
solids (signed distances) and packed for src/people/limbs.js:

    PY tools/bake/limbs.py [--preview DIR]        PY: a Python with numpy and Blender's bpy (for thinning the meshes)

Writes public/assets/limbs/limbs.bin + limbs.json. No outside data. Frames and holds are those of people/props.js: the
hind leg hangs along -y from its cut at y 0; the rest lie on the palm at y 0, fingers toward -z, wrist +z. Metres.
Colours: the skin side of a flayed limb is pale fell over muscle with sheets and seams of white fat; the cut faces are dark
muscle, marbled, with the bone in them.
"""
import argparse
import json
import os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'public', 'assets', 'limbs')
A = lambda *v: np.array(v, np.float32)
NONE, FAT, MEAT = 0, 20, 17                                   # people/builder.js PAT


# ------------------------------------------------------------------------------------------------ solids
def ell(p, c, r):
    q = (p - A(*c)) / A(*r)
    k = np.linalg.norm(q, axis=-1)
    k2 = np.linalg.norm(q / A(*r), axis=-1)
    return k * (k - 1) / np.maximum(k2, 1e-6)


def cone(p, a, b, ra, rb, flat=None):
    """a rounded cone from a (ra) to b (rb); flat: (axis, factor) thins it across that axis"""
    a, b = A(*a), A(*b)
    q = p
    if flat:
        q = p.copy(); q[..., flat[0]] = a[flat[0]] + (p[..., flat[0]] - a[flat[0]]) * flat[1]
    d = b - a
    t = np.clip(((q - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(q - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)


def tube(p, pts, r):
    d = np.full(p.shape[:-1], 9, np.float32)
    for i in range(len(pts) - 1):
        ra, rb = (r[i], r[i + 1]) if np.ndim(r) else (r, r)
        a, b = pts[i], pts[i + 1]
        lo, hi = np.minimum(a, b) - .03, np.maximum(a, b) + .03
        m = np.all((p > lo - .02) & (p < hi + .02), -1)
        if m.any():
            d[m] = np.minimum(d[m], cone(p[m], a, b, ra, rb))
    return d


def plane(p, n, o):
    n = A(*n) / np.linalg.norm(n)
    return (p - A(*o)) @ n


def su(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def cut(d, pl, k=.004):
    h = np.clip(.5 - .5 * (-pl - d) / k, 0, 1)
    return -su(-d, -pl, k) if k else np.maximum(d, pl)


def hsh(i, s):
    n = (i[..., 0] * 374761393 + i[..., 1] * 668265263 + i[..., 2] * 1274126177 + s * 2246822519).astype(np.int64) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff).astype(np.float32) / 65535


def noise(p, f, s=1):
    q = p * f
    i = np.floor(q).astype(np.int64)
    t = q - i
    t = t * t * (3 - 2 * t)
    o = 0
    for c in range(8):
        e = np.array([c & 1, c >> 1 & 1, c >> 2])
        w = np.prod(np.where(e, t, 1 - t), -1)
        o = o + w * hsh(i + e, s)
    return o * 2 - 1


# ------------------------------------------------------------------------------------------------ the parts
# each: f(p) -> [(name of the stuff, distance)], first the body; box; the stuff is what lies nearest
FELL, FATC, MUS, BONE, CART = A(.80, .62, .52), A(.93, .87, .76), A(.36, .07, .055), A(.90, .85, .74), A(.86, .84, .80)
LIVER, KID, LUNG, HEART, SPLEEN, GUT, SUET = A(.17, .035, .03), A(.22, .05, .04), A(.80, .42, .38), A(.30, .055, .05), A(.20, .05, .075), A(.76, .60, .52), A(.94, .90, .80)


def muscles(p, bellies, k):
    """bellies side by side: a shallow seam where two meet; returns the solid and how near a seam"""
    d = np.stack([b(p) for b in bellies])
    o = np.sort(d, 0)
    s = d[0]
    for q in d[1:]:
        s = su(s, q, k)
    return s, np.clip(1 - (o[1] - o[0]) / .012, 0, 1) if len(bellies) > 1 else np.zeros_like(s)


def hind(p):
    b, seam = muscles(p, [
        lambda p: ell(p, (.006, -.075, .034), (.047, .105, .050)),
        lambda p: ell(p, (-.004, -.085, -.030), (.050, .100, .046)),
        lambda p: ell(p, (.030, -.10, .002), (.034, .088, .044)),
        lambda p: cone(p, (0, -.17, .004), (.002, -.25, .012), .037, .021),
        lambda p: cone(p, (.004, -.18, -.012), (.0, -.27, -.002), .028, .014)], .014)
    shank = su(cone(p, (0, -.24, .006), (0, -.335, .0), .017, .0125), ell(p, (0, -.345, .001), (.0165, .018, .019)), .01)
    b = su(b, shank, .02) + .0012 * noise(p, 60, 3)
    b = cut(b, plane(p, (0, 1, .12), (0, .002, 0)))
    femur = np.maximum(cone(p, (.006, .02, .008), (.0, -.15, .002), .0135, .012), plane(p, (0, 1, .12), (0, .006, 0)))
    knob = np.maximum(ell(p, (0, -.352, .001), (.0135, .014, .0155)), 1e-4 - (p[..., 1] + .5))
    return [('body', b, seam), ('bone', femur), ('bone', knob)]


def fore(p):
    b, seam = muscles(p, [
        lambda p: ell(p, (.014, .028, .052), (.030, .024, .072)),
        lambda p: ell(p, (-.018, .027, .046), (.030, .022, .070)),
        lambda p: ell(p, (.004, .029, -.022), (.040, .027, .050)),
        lambda p: cone(p, (.004, .027, -.055), (-.004, .021, -.135), .025, .0135)], .012)
    shank = su(cone(p, (-.003, .021, -.12), (-.006, .017, -.205), .0135, .0095), ell(p, (-.006, .017, -.212), (.0135, .0125, .014)), .008)
    b = su(b, shank, .014) + .0011 * noise(p, 60, 4)
    # the inner side, where it lay against the ribs, is flat; the blade's edge shows there
    b = cut(b, plane(p, (0, -1, 0), (0, .006, 0)), .008)
    blade = np.maximum(cone(p, (0, .0365, .115), (.002, .04, .02), .026, .006, (1, 4.5)), 1e-4 - (p[..., 1] + 1))
    knob = ell(p, (-.006, .017, -.219), (.0108, .0098, .0105))
    return [('body', b, seam), ('cart', blade), ('bone', knob)]


def oketz(p):
    b, seam = muscles(p, [
        lambda p: ell(p, (.031, .036, .012), (.040, .033, .062)),
        lambda p: ell(p, (-.031, .036, .012), (.040, .033, .062)),
        lambda p: ell(p, (0, .030, -.03), (.052, .028, .040))], .012)
    b = cut(b + .001 * noise(p, 60, 5), plane(p, (0, .1, 1), (0, 0, .060)))
    # the alyah: two broad lobes of fat with the groove between them, hanging over the fingers, the thin tail's tip below
    w = .5 + .5 * np.clip((-p[..., 2] - .05) / .05, 0, 1)
    l = np.minimum(ell(p, (.038, -.012, -.098), (.047, .072, .026)), ell(p, (-.038, -.012, -.098), (.047, .072, .026)))
    s = su(ell(p, (.036, -.012, -.098), (.048, .073, .027)), ell(p, (-.036, -.012, -.098), (.048, .073, .027)), .007)
    s = su(s, ell(p, (0, .036, -.068), (.052, .024, .036)), .025)
    s = su(s, cone(p, (0, -.06, -.098), (.004, -.112, -.093), .017, .007), .012) + .0022 * noise(p, 34, 6)
    k = su(ell(p, (.026, .073, .006), (.019, .0135, .027)), ell(p, (.019, .079, .003), (.008, .012, .009)) * -1 + 9, .001)
    k2 = ell(p, (-.030, .073, -.004), (.019, .0135, .026))
    suet = su(ell(p, (.028, .064, .008), (.029, .012, .036)), ell(p, (-.031, .064, -.002), (.029, .012, .035)), .008) + .003 * noise(p, 90, 7)
    liv = ell(p, (-.004, .073, .040), (.034, .0075 , .021)) + .0015 * noise(p, 50, 8)
    vert = np.maximum(ell(p, (0, .040, .060), (.015, .013, .006)), -(ell(p, (0, .048, .064), (.0045, .004, .02))))
    return [('body', b, seam), ('fat', np.minimum(s, l + 9)), ('suet', suet), ('kidney', k), ('kidney', k2), ('liver', liv), ('bone', vert)]


def chazeh(p):
    b, seam = muscles(p, [
        lambda p: ell(p, (.026, .024, -.006), (.038, .021, .098)),
        lambda p: ell(p, (-.026, .024, -.006), (.038, .021, .098))], .010)
    b = su(b, ell(p, (0, .017, .06), (.034, .018, .045)), .02) + .0012 * noise(p, 55, 9)
    b = np.maximum(cut(b, plane(p, (1, -.25, 0), (.052, .024, 0))), plane(p, (-1, -.25, 0), (-.052, .024, 0)))
    b = cut(b, plane(p, (0, 0, -1), (0, 0, -.098)))
    out = [('body', b, seam)]
    # the inner face: the breastbone's segments with the rib gristles running off them to the cut
    st = np.full(p.shape[:-1], 9, np.float32)
    for i in range(6):
        st = np.minimum(st, ell(p, (0, .0435 - .0006 * i, .066 - .028 * i), (.0095, .0052, .0118)))
    rb = np.full(p.shape[:-1], 9, np.float32)
    for i in range(6):
        for s in (-1, 1):
            z = .052 - .028 * i
            rb = np.minimum(rb, tube(p, [A(s * .006, .0425, z), A(s * .028, .0405, z - .006), A(s * .0525, .0335, z - .016)], [.0034, .0036, .0042]))
    rb = np.maximum(rb, b - .0035)
    return out + [('bone', st), ('cart', rb)]


def gerah(p):
    b, seam = muscles(p, [
        lambda p: cone(p, (.020, .040, .075), (.021, .044, -.075), .024, .030),
        lambda p: cone(p, (-.020, .040, .075), (-.021, .044, -.075), .024, .030),
        lambda p: cone(p, (0, .022, .075), (0, .024, -.075), .021, .025),
        lambda p: cone(p, (0, .056, .07), (0, .064, -.07), .018, .023)], .010)
    b = b + .0012 * noise(p, 60, 10)
    b = np.maximum(cut(b, plane(p, (0, .1, 1), (0, 0, .076))), plane(p, (0, .1, -1), (0, 0, -.082)))
    v = np.minimum(np.maximum(ell(p, (0, .042, .077), (.017, .015, .004)), -ell(p, (0, .049, .078), (.005, .005, .02))),
                   np.maximum(ell(p, (0, .046, -.084), (.018, .016, .004)), -ell(p, (0, .054, -.084), (.0055, .0055, .02))))
    r = np.full(p.shape[:-1], 9, np.float32)
    for s in (-1, 1):
        for z in (-.045, -.07):
            r = np.minimum(r, tube(p, [A(s * .018, .060, z), A(s * .052, .050, z - .012), A(s * .070, .020, z - .032), A(s * .066, -.022, z - .050)], [.0052, .0050, .0046, .0042]))
    web = np.maximum(np.abs(np.hypot(p[..., 0] * .95, (p[..., 1] - .004) * 1.0) - .062) - .0032, np.maximum(np.abs(p[..., 2] + .073 + .35 * (.055 - p[..., 1]) * .4) - .016, np.maximum(-.02 - p[..., 1], 0 - np.abs(p[..., 0]) + .02)))
    wind = tube(p, [A(0, .012, .080), A(0, -.012, .100), A(0, -.05, .108), A(0, -.078, .106)], [.0105, .0105, .010, .0095]) + .0009 * np.sin(p[..., 1] * 1500)
    lung = np.minimum(su(ell(p, (.036, -.135, .104), (.031, .070, .025)), ell(p, (.030, -.10, .112), (.026, .036, .022)), .012), su(ell(p, (-.036, -.130, .104), (.030, .066, .024)), ell(p, (-.030, -.10, .112), (.024, .034, .021)), .012)) + .0018 * noise(p, 45, 11)
    heart = su(ell(p, (.002, -.118, .128), (.026, .030, .023)), ell(p, (.006, -.142, .130), (.015, .026, .015)), .014)
    hf = ell(p, (0, -.100, .127), (.024, .010, .021)) + .002 * noise(p, 80, 12)
    return [('body', b, seam), ('bone', v), ('bone', r), ('body', web, seam * 0), ('cart', wind), ('lung', lung), ('heart', heart), ('suet', hf)]


def flank(side):
    def f(p):
        # a plate of ribs curved as the animal's side: the skin side below on the palm, the ribs on the inner face above
        x, z = p[..., 0], p[..., 2] + .015
        y0 = .012 + 2.6 * x * x + .35 * z * z
        d = p[..., 1] - y0
        th = .0105 + .003 * noise(p, 22, 13) + .004 * np.clip(-z * 8, 0, 1)
        plate = (np.abs(d) - th) * .82
        out = np.maximum(np.abs(x) - (.074 + .006 * np.sin(z * 24)), np.abs(z) - (.128 + .008 * np.sin(x * 40)))
        b = np.maximum(plate, out)
        b = su(b, b + .002, .002) + .001 * noise(p, 70, 14)
        r = np.full(p.shape[:-1], 9, np.float32)
        for i in range(8):
            zc = .100 - .029 * i
            if zc < -.11:
                break
            zz = z - zc + .18 * (x + .02) - .9 * x * x
            r = np.minimum(r, np.maximum(np.hypot(zz, (d - .0098) * 1.25) - (.0050 - .008 * np.clip(x - .02, 0, 1)), np.abs(x) - .0775))
        L = [('body', b, np.zeros_like(b)), ('bone', r)]
        if side == 'r':        # "the right flank, and the liver hanging on it"
            liv = su(ell(p, (.012, .046, .030), (.050, .012, .062)), ell(p, (-.022, .044, .062), (.032, .010, .040)), .012) + .002 * noise(p, 30, 15)
            liv = np.maximum(liv, -(np.abs(p[..., 0] + .004 + .3 * (p[..., 2] - .06)) - .0018 + 6 * np.maximum(0, .05 - p[..., 2])) )
            L.append(('liver', liv))
        else:                  # "the left flank with the spine, and the spleen hanging on it"
            sp = np.full(p.shape[:-1], 9, np.float32)
            for i in range(9):
                zc = .098 - .028 * i
                sp = np.minimum(sp, su(ell(p, (-.078, .036, zc), (.0125, .0125, .0125)), su(ell(p, (-.094, .030, zc), (.018, .0045, .006)), ell(p, (-.080, .050, zc - .004), (.0055, .012, .0045)), .004), .006))
            mt = su(cone(p, (-.082, .024, .104), (-.082, .024, -.122), .0175, .0165), cone(p, (-.079, .036, .102), (-.079, .036, -.120), .0095, .009), .008) + .0015 * noise(p, 60, 16)
            L[0] = ('body', su(b, mt, .012), np.zeros_like(b))
            L.append(('bone', sp))
            L.append(('spleen', np.maximum(ell(p, (.022, .040, .012), (.021, .0075, .055)), -1) + .001 * noise(p, 40, 17)))
        return L
    return f


def coil(n, seed, amp, r, y0, lift, turns):
    u = np.linspace(0, turns, n)
    x = amp[0] * (.60 * np.sin(1.31 * u + seed) + .40 * np.sin(3.7 * u + 2 * seed))
    z = amp[1] * (.58 * np.sin(1.73 * u + .5 + seed) + .42 * np.cos(4.3 * u + seed))
    m = 1 - np.minimum(1, np.hypot(x / (amp[0] * 1.15), z / (amp[1] * 1.15)))
    y = y0 + r + lift * m + .012 * (.5 + .5 * np.sin(2.9 * u + 2 * seed))
    return [A(*q) for q in np.stack([x, y, z], -1)], r * (.86 + .28 * (.5 + .5 * np.sin(u * 5.1 + seed)))


def innards(p):
    """the innards, rinsed, with the lower legs over them (Tamid 4:3: 'the innards in a bazach and the shanks over them')"""
    g, r = coil(96, .7, (.092, .082), .0085, .008, .022, 17)
    g2, r2 = coil(34, 2.3, (.080, .070), .0135, .006, .020, 6)
    small, large = tube(p, g, r), tube(p, g2, r2)
    sac = su(ell(p, (-.045, .032, .042), (.052, .027, .040)), ell(p, (-.006, .030, .060), (.036, .022, .030)), .012) + .0028 * noise(p, 48, 18)
    mes = ell(p, (.01, .016, -.006), (.082, .016, .070)) + .004 * noise(p, 40, 19)
    L = [('gut', small, None), ('gut2', large), ('sac', sac), ('suet', mes)]
    for (x, z, a, y) in ((-.040, .004, .30, .062), (.004, -.012, -.22, .067), (.046, .010, .52, .061), (.012, .022, 1.35, .080)):
        d = A(np.sin(a), .02, np.cos(a))
        c = A(x, y, z)
        L.append(('shank', su(cone(p, c - d * .062, c + d * .045, .0088, .0072), ell(p, c - d * .066, (.0125, .0115, .0125)), .008)))
        L.append(('bone', ell(p, c - d * .073, (.0090, .0085, .0090))))
        s = A(np.cos(a), 0, -np.sin(a)) * .0048
        for q in (-1, 1):
            L.append(('hoof', cone(p, c + d * .055 + s * q, c + d * .076 + s * q * 1.2 - A(0, .002, 0), .0074, .0046)))
        L.append(('shank', ell(p, c + d * .050, (.0105, .0095, .0105))))
    return L


PARTS = {
    'limb': (hind, (-.075, -.375, -.09), (.075, .012, .095), 1900),
    'limb_foreleg': (fore, (-.06, -.002, -.24), (.06, .065, .135), 1500),
    'limb_oketz': (oketz, (-.095, -.135, -.135), (.095, .10, .075), 2100),
    'limb_chazeh': (chazeh, (-.075, -.005, -.112), (.075, .06, .115), 1900),
    'limb_gerah': (gerah, (-.085, -.215, -.145), (.085, .10, .165), 2500),
    'limb_dofen': (flank('r'), (-.095, -.005, -.16), (.095, .08, .13), 2100),
    'limb_dofen_l': (flank('l'), (-.125, -.005, -.16), (.095, .08, .13), 2500),
    'innards': (innards, (-.13, -.004, -.12), (.13, .11, .12), 3200),
}


# ------------------------------------------------------------------------------------------------ meshing
def field(f, p):
    return np.min(np.stack([s[1] for s in f(p)]), 0)


def nets(f, lo, hi, h):
    n = [int(np.ceil((b - a) / h)) + 3 for a, b in zip(lo, hi)]
    ax = [np.float32(a - h) + np.arange(k, dtype=np.float32) * h for a, k in zip(lo, n)]
    d = np.empty(n, np.float32)
    for i in range(0, n[0], 16):
        d[i:i + 16] = field(f, np.stack(np.meshgrid(ax[0][i:i + 16], ax[1], ax[2], indexing='ij'), -1))
    s = d < 0
    cs = [s[i:n[0] - 1 + i, j:n[1] - 1 + j, k:n[2] - 1 + k] for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    cnt = sum(c.astype(np.int8) for c in cs)
    cell = (cnt > 0) & (cnt < 8)
    ids = np.full(cell.shape, -1, np.int64)
    ii = np.argwhere(cell)
    ids[cell] = np.arange(len(ii))
    acc, w = np.zeros((len(ii), 3), np.float32), np.zeros(len(ii), np.float32)
    o = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    for a in range(8):
        for b in range(a + 1, 8):
            if sum(x != y for x, y in zip(o[a], o[b])) != 1:
                continue
            da, db = d[tuple((ii + o[a]).T)], d[tuple((ii + o[b]).T)]
            m = (da < 0) != (db < 0)
            t = np.where(m, da / np.where(m, da - db, 1), 0)
            acc += m[:, None] * (np.array(o[a]) + t[:, None] * (np.array(o[b]) - np.array(o[a])))
            w += m
    v = np.array([a[0] for a in ax], np.float32) + (ii + acc / w[:, None]) * h
    F = []
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        sl = lambda e: tuple(slice(0, -1) if q == a else slice(1, -1) for q in range(3))
        A0 = np.take(s, range(0, n[a] - 1), a); A1 = np.take(s, range(1, n[a]), a)
        e = np.argwhere(A0 != A1)
        e = e[(e[:, b] > 0) & (e[:, c] > 0) & (e[:, b] < n[b] - 1) & (e[:, c] < n[c] - 1)]
        inside = A0[tuple(e.T)]
        ub, uc = np.eye(3, dtype=int)[b], np.eye(3, dtype=int)[c]
        q = [ids[tuple((e - x).T)] for x in (ub + uc, uc, 0 * ub, ub)]
        q = np.stack(q, 1)
        q[~inside] = q[~inside][:, ::-1]
        F.append(q[(q >= 0).all(1)])
    return v, np.concatenate(F)


def thin(v, quads, target):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new('m')
    me.from_pydata(v.tolist(), [], quads.tolist())
    ob = bpy.data.objects.new('m', me)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    t = ob.modifiers.new('t', 'TRIANGULATE')
    n = len(quads) * 2
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio = min(1, target / n)
    m.use_collapse_triangulate = True
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    return np.array([q.co[:] for q in e.vertices], np.float32), np.array([q.vertices[:] for q in e.polygons], np.int64)


def grad(f, p, h=.0012):
    g = np.stack([field(f, p + A(*(h if i == k else 0 for k in range(3)))) - field(f, p - A(*(h if i == k else 0 for k in range(3)))) for i in range(3)], -1)
    return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)


def stuff(f, p):
    L = f(p)
    d = np.stack([s[1] for s in L])
    k = np.argmin(d, 0)
    return np.array([s[0] for s in L])[k], L[0][2]


def look(name, kind, seam, p, n):
    """colour (linear), roughness, pattern id at points p with normals n"""
    c, r, pat = np.zeros((len(p), 3), np.float32), np.full(len(p), .34, np.float32), np.zeros(len(p), np.int64)
    a, b = noise(p, 22, 31), noise(p, 70, 32)
    def put(m, col, rough, pt, v=.12):
        c[m] = np.asarray(col) * (1 + v * (a[m] + .5 * b[m]))[..., None]; r[m] = rough; pat[m] = pt
    body = kind == 'body'
    if body.any():
        # which way is a cut: the hip of the leg, the ends of the neck, the sides of the breast, the rims of the flanks …
        if name == 'limb':
            ct = (n[:, 1] > .75) & (p[:, 1] > -.012)
        elif name == 'limb_foreleg':
            ct = (n[:, 1] < -.8) & (p[:, 2] > -.05)
        elif name == 'limb_oketz':
            ct = (n[:, 2] > .8) & (p[:, 2] > .045)
        elif name == 'limb_chazeh':
            ct = (np.abs(n[:, 0]) > .75) | (n[:, 2] < -.85)
        elif name == 'limb_gerah':
            ct = (np.abs(n[:, 2]) > .8) & ((p[:, 2] > .06) | (p[:, 2] < -.06))
        else:
            ct = (np.abs(n[:, 0]) > .72) | (np.abs(n[:, 2]) > .72)
        inner = (n[:, 1] > .3) & np.isin(name, ['limb_dofen', 'limb_dofen_l', 'limb_chazeh'])
        s = seam if seam is not None else 0 * a
        # the fell: thin and pink over the muscle, white where fat lies under it and along the seams
        f = np.clip(.45 + .75 * a + .35 * b + .5 * s, 0, 1)
        w = np.clip(.42 + .5 * noise(p, 14, 33), 0, 1) * (1 - f)
        cc = FELL * (1 - f[:, None]) + FATC * f[:, None]
        cc = cc * (1 - .75 * w[:, None]) + A(.50, .15, .115) * .75 * w[:, None]
        c[body] = cc[body]; r[body] = .33; pat[body] = FAT
        i = body & inner
        c[i] = (A(.52, .17, .13) * (1 - .55 * f[:, None]) + FELL * .55 * f[:, None])[i]; r[i] = .28; pat[i] = FAT
        put(body & ct, MUS, .3, MEAT)
    put(kind == 'bone', BONE, .42, NONE, .06)
    put(kind == 'cart', CART, .3, NONE, .05)
    put(kind == 'fat', FATC, .42, FAT, .05)
    put(kind == 'suet', SUET, .55, FAT, .06)
    put(kind == 'kidney', KID, .16, NONE)
    put(kind == 'liver', LIVER, .15, NONE)
    put(kind == 'spleen', SPLEEN, .2, NONE)
    put(kind == 'lung', LUNG, .28, NONE, .16)
    put(kind == 'heart', HEART, .2, NONE)
    put(kind == 'gut', GUT, .2, NONE, .08)
    put(kind == 'gut2', GUT * A(.93, .86, .80), .2, NONE, .08)
    put(kind == 'sac', A(.66, .55, .43), .3, NONE, .12)
    put(kind == 'shank', A(.70, .45, .36), .34, FAT, .16)
    put(kind == 'hoof', A(.10, .085, .07), .45, NONE)
    return np.clip(c, 0, 1), r, pat


def shade(f, p, n):
    o = np.zeros(len(p), np.float32)
    for d, w in ((.006, .35), (.014, .35), (.030, .30)):
        o += w * np.clip(field(f, p + n * d) / d, 0, 1)
    return .45 + .55 * o


def pack(name, f, v, t):
    """split where the stuff changes, so that no pattern bleeds over an edge"""
    tc = v[t].mean(1)
    kind, seam = stuff(f, tc)
    n = grad(f, v)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    _, _, pat = look(name, kind, seam, tc, fn)
    lab = np.unique(np.stack([np.unique(kind, return_inverse=True)[1], pat], 1), axis=0, return_inverse=True)[1].reshape(-1)
    key = t.reshape(-1) * 64 + np.repeat(lab, 3)
    u, inv = np.unique(key, return_inverse=True)
    first = np.zeros(len(u), np.int64); first[inv] = np.arange(len(key))
    vi, ki = u // 64, first // 3
    P, N = v[vi], n[vi]
    # (a vertex on an edge takes the stuff of its triangle, and the triangle's side of the edge)
    turnd = (N * fn[ki]).sum(1) < .35
    N[turnd] = fn[ki][turnd]
    c, r, pt = look(name, kind[ki], stuff(f, P)[1], P, np.where((pat[ki] == MEAT)[:, None], fn[ki], N))
    pt = pat[ki]
    ao = shade(f, P + N * .001, N)
    return P, N, c * (ao ** 1.3)[:, None], r, pt, inv.reshape(-1, 3)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview')
    ap.add_argument('--only')
    o = ap.parse_args()
    blob, info = b'', {}
    pre = {}
    for name, (f, lo, hi, target) in PARTS.items():
        if o.only and name not in o.only.split(','):
            continue
        v, q = nets(f, lo, hi, .0024)
        info[name] = []
        for tgt in (target, target // 4):
            tv, tt = thin(v, q, tgt)
            P, N, c, r, pt, t = pack(name, f, tv, tt)
            if tgt == target:
                pre[name] = (P, N, c, t)
            s = float(np.abs(P).max())
            m = len(P)
            rec = np.concatenate([np.round(P / s * 32767).astype('<i2').tobytes() and np.frombuffer(np.round(P / s * 32767).astype('<i2').tobytes(), np.uint8),
                                  np.frombuffer(np.round(N * 127).astype(np.int8).tobytes(), np.uint8), np.round(np.sqrt(c) * 255).astype(np.uint8).ravel(),
                                  np.round(r * 255).astype(np.uint8), pt.astype(np.uint8)])
            at = len(blob)
            blob += rec.tobytes()
            if len(blob) % 2:
                blob += b'\0'
            ia = len(blob)
            blob += t.astype('<u2').tobytes()
            info[name].append({'at': at, 'n': m, 's': round(s, 6), 'i': ia, 'm': int(t.size)})
        print(name, len(v), '->', [(x['n'], x['m'] // 3) for x in info[name]], flush=True)
    if o.preview:
        np.savez(os.path.join(o.preview, 'limbs.npz'), **{f'{k}_{i}': a for k, x in pre.items() for i, a in enumerate(x)})
    if not o.only:
        os.makedirs(OUT, exist_ok=True)
        open(os.path.join(OUT, 'limbs.bin'), 'wb').write(blob)
        json.dump(info, open(os.path.join(OUT, 'limbs.json'), 'w'))
        print(len(blob) // 1024, 'KB')


main()
