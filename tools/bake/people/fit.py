"""Fits a MakeHuman body to one of the figures' skeletons (rig.js): every body segment is moved, turned and scaled from
its MakeHuman joints to the rig's, and the segments are blended with MakeHuman's own weights. The head, the neck and the
collar keep their true shape (one uniform scale, the eyes at the height the rig's head expects).

Everything returned is in the figure's frame: metres, y up, the figure faces -z, +x is its right (MakeHuman's own frame
faces +z, so the body is turned half way round).
"""
import numpy as np

FLIP = np.array([-1.0, 1.0, -1.0])


def norm(a):
    return a / max(np.linalg.norm(a), 1e-9)


def frame(y, z):
    """orthonormal columns with y along the segment and z as near `z` as may be"""
    y = norm(y)
    z = norm(z - y * np.dot(z, y))
    return np.stack([np.cross(y, z), y, z], 1)


class Seg:
    """a segment a->b with a side direction z, mapped onto a2->b2, z2; its girth is scaled by `wide`"""

    def __init__(self, a, b, z, a2, b2, z2, wide=1.0, wz=None):
        F, G = frame(b - a, z), frame(b2 - a2, z2)
        s = np.linalg.norm(b2 - a2) / max(np.linalg.norm(b - a), 1e-9)
        self.M = G @ np.diag([wide, s, wide if wz is None else wz]) @ F.T
        self.a, self.a2 = a, a2

    def __call__(self, p):
        return (p - self.a) @ self.M.T + self.a2


# MakeHuman bone -> segment name ('_l' is added for the left side)
def seg_of(n):
    base, _, side = n.partition('.')
    s = {'L': '_l', 'R': '_r'}.get(side, '')
    if base.startswith('finger'):
        k, j = int(base[6]), int(base[8])
        return f'f{k}{j}{s}'
    if base.startswith('metacarpal') or base == 'wrist':
        return 'palm' + s
    if base.startswith('toe'):
        return 'toe' + s
    for a, b in (('upperarm', 'uarm'), ('lowerarm', 'farm'), ('upperleg', 'thigh'), ('lowerleg', 'shin'), ('foot', 'foot')):
        if base.startswith(a):
            return b + s
    if base in ('clavicle', 'shoulder01'):
        return 'clav' + s
    if base in ('pelvis', 'root', 'spine05', 'spine04'):
        return 'hips'
    if base in ('spine03', 'spine02', 'spine01', 'breast'):
        return 'chest'
    return 'head'


# the fingers' relaxed cascade (human.js hand): base bone, offset toward the little finger, drop, proximal length factor,
# distal length, flex of the middle joint in degrees
FINGERS = {
    2: ('idx', 0.004, 0.002, 1.0, 0.042, 4),
    3: ('fing', -0.0135, 0.0, 1.0, 0.045, 9),
    4: ('fing', 0.0045, 0.002, 0.96, 0.042, 14),
    5: ('fing', 0.0205, 0.006, 0.86, 0.034, 20),
}


def fit(base, v, rig, girth=1.0, hand_wide=None):
    """v: a shaped MakeHuman mesh. Returns positions in the rig's frame, the weight matrix, and useful scalars."""
    J = {n: np.array(p) for n, p in zip(rig['names'], rig['rest'])}
    d = rig['dims']
    k = d['H'] / 1.67
    v = v * 0.1 * FLIP
    jt = lambda n: base.joint(v, n)
    side = {'l': -1.0, 'r': 1.0}
    seg = {}
    # the head: one uniform scale, the eyes where headFrame (human.js) has them
    eye = (jt('l-eye') + jt('r-eye')) / 2
    ids = np.unique(base.f[base.faces('body')])
    top = v[ids][:, 1].max()
    cm = np.linalg.norm(base.target('chin/chin-prominent-incr'), axis=1)
    cm = (cm > 0.25 * cm.max()) & (np.abs(v[:, 0]) < 0.012)
    chin_y = v[cm][:, 1].min()                                  # the chin's lowest point
    hs = d['headS'] * (0.96 if d['sex'] == 'f' else 1.0)
    sc = 0.222 * hs / (top - chin_y)
    eye2 = np.array([0.0, J['head'][1] + 0.083 * hs, J['head'][2] - 0.083 * hs])
    head = lambda p: (p - eye) * sc + eye2
    # torso: from the hip joints to the rig's, and from the shoulders to the rig's
    hipm = (jt('l-upper-leg') + jt('r-upper-leg')) / 2
    shm = (jt('l-shoulder') + jt('r-shoulder')) / 2
    hip2 = (J['thigh_l'] + J['thigh_r']) / 2
    # the rig hangs its arm from the height of the shoulder's tip; the true joint lies lower inside it
    low = np.array([0, -0.05 * k, 0])
    sh2 = (J["uarm_l"] + J["uarm_r"]) / 2 + low
    zf = np.array([0, 0, 1.0])
    wx = d['shX'] / abs(jt('l-shoulder')[0])
    seg['hips'] = Seg(hipm, shm, zf, hip2 + [0, 0, 0.006], sh2, zf, wide=0.9 * girth * d['hips'][0] / 0.157)
    seg['chest'] = Seg(hipm, shm, zf, hip2 + [0, 0, 0.006], sh2, zf, wide=min(1.0, wx * 1.02), wz=0.95 * girth)
    for s, sg in side.items():
        g = girth * k * 0.98
        sh, el, wr = jt(f'{s}-shoulder'), jt(f'{s}-elbow'), jt(f'{s}-hand')
        J_ = lambda n: J[f'{n}_{s}']
        seg[f'clav_{s}'] = seg['chest']
        fwd = np.array([0, 0, -1.0])
        # the elbow's hinge: the upper arm keeps the bend plane it has in the source, turned to face forward
        nb = norm(np.cross(el - sh, wr - el))                      # hinge axis in the source
        nb2 = np.array([sg, 0, 0.0]) * np.sign(np.dot(nb, [sg, 0, 0]) or 1)
        seg[f'uarm_{s}'] = Seg(sh, el, nb, J_("uarm") + low, J_("farm"), nb2, wide=g)
        m = {i: jt(f'{s}-finger-{i}-1') for i in range(1, 6)}
        across = m[5] - m[2]
        down2 = norm(J_('fing') - J_('hand'))
        # the forearm turns with the hand (pronation), so it takes the palm's side as its second axis
        seg[f'farm_{s}'] = Seg(el, wr, across, J_('farm'), J_('hand'), np.array([0, 0, 1.0]), wide=g * 0.97)
        hs_ = d['handS']
        hw = hand_wide or 0.074 / np.linalg.norm(across) * 0.86
        seg[f'palm_{s}'] = Seg(wr, m[3], across, J_('hand'), J_('fing') + np.array([0, 0, -0.0135 * hs_]), np.array([0, 0, 1.0]), wide=hw * hs_)
        palm2 = norm(np.cross(down2, zf)) * sg                      # the palm faces the thigh
        back2 = norm(np.cross(palm2, down2)) * sg
        curl = norm(np.cross(down2, palm2))
        rot = lambda vec, deg: vec * np.cos(np.radians(deg)) + np.cross(curl, vec) * np.sin(np.radians(deg)) + curl * np.dot(curl, vec) * (1 - np.cos(np.radians(deg)))
        for i, (bone, zo, drop, pf, dl, flex) in FINGERS.items():
            b1, b2 = J_(bone), J_(bone + '2')
            pl = np.linalg.norm(b2 - b1) * pf
            o = b1 + back2 * zo * hs_
            pip = o + down2 * pl
            j2, j3, j4 = (jt(f'{s}-finger-{i}-{q}') for q in (2, 3, 4))
            l1, l2 = np.linalg.norm(j3 - j2), np.linalg.norm(j4 - j3)
            d1, d2 = rot(down2, flex), rot(down2, flex * 1.6)
            dip = pip + d1 * dl * hs_ * l1 / (l1 + l2)
            tip = dip + d2 * dl * hs_ * l2 / (l1 + l2)
            w = hw * hs_ * 0.98
            seg[f'f{i}1_{s}'] = Seg(m[i], j2, across, o - down2 * 0.006 * hs_, pip, zf, wide=w)
            seg[f'f{i}2_{s}'] = Seg(j2, j3, across, pip, dip, zf, wide=w)
            seg[f'f{i}3_{s}'] = Seg(j3, j4, across, dip, tip, zf, wide=w)
        # the thumb lies along the index, a little toward the palm (human.js)
        j = [jt(f'{s}-finger-1-{q}') for q in (1, 2, 3, 4)]
        tb = J_('thb')
        td = norm(down2 * 0.9 - back2 * 0.18 + palm2 * 0.22)
        L = [np.linalg.norm(j[q + 1] - j[q]) for q in range(3)]
        tot = 0.09 * hs_
        p0 = tb - down2 * 0.004
        p = [p0]
        for q in range(3):
            p.append(p[-1] + td * tot * L[q] / sum(L))
        nail = norm(np.cross(j[2] - j[1], across))                  # some fixed side of the source thumb
        nail2 = norm(np.cross(td, zf)) * np.sign(np.dot(np.cross(td, zf), palm2)) * np.sign(np.dot(nail, np.cross(down2, zf)) or 1)
        for q in range(3):
            seg[f'f1{q + 1}_{s}'] = Seg(j[q], j[q + 1], across, p[q], p[q + 1], norm(back2 * 0.7 - palm2 * 0.55), wide=hw * hs_ * 0.95)
        # legs: hip, knee, ankle, ball of the foot
        hp, kn, an = jt(f'{s}-upper-leg'), jt(f'{s}-knee'), jt(f'{s}-ankle')
        toe = jt(f'{s}-toe-2-1')
        ft = jt(f'{s}-foot-2')
        f2 = norm(np.array([sg * 0.12, 0, -1.0]))                   # the foot turned out a little
        fd = norm((toe - an) * [1, 0, 1])
        seg[f'thigh_{s}'] = Seg(hp, kn, fd, J_('thigh'), J_('shin'), f2, wide=g)
        seg[f'shin_{s}'] = Seg(kn, an, fd, J_('shin'), J_('foot'), f2, wide=g)
        ground = v[ids][:, 1].min()
        ank_h, ank2 = an[1] - ground, J_('foot')[1]
        yaw = np.arctan2(f2[0], f2[2]) - np.arctan2(fd[0], fd[2])
        c, sn = np.cos(yaw), np.sin(yaw)
        Ry = np.array([[c, 0, sn], [0, 1, 0], [-sn, 0, c]])
        fl = d['footLen'] / 0.254
        S = np.diag([fl * 0.98, ank2 / ank_h, fl])

        def footmap(p, an=an, Ry=Ry, S=S, a2=J_('foot')):
            return (p - an) @ S.T @ Ry.T + a2
        seg[f'foot_{s}'] = footmap
        seg[f'toe_{s}'] = footmap
    seg['head'] = head
    W, names = base.weights()
    # the lower neck eases from the head's rigid placement into the chest: a smooth ramp by height instead of the weights
    wh = np.zeros(len(v))
    out = np.zeros_like(v)
    tot = np.zeros(len(v))
    acc = {}
    for j, n in enumerate(names):
        acc[seg_of(n)] = acc.get(seg_of(n), 0) + W[:, j]
    nk = jt('neck')
    for n, w in acc.items():
        m = np.asarray(w) > 1e-6
        if not m.any():
            continue
        out[m] += seg[n](v[m]) * w[m][:, None]
        tot[m] += w[m]
    out[tot < 1e-6] = head(v[tot < 1e-6])
    # neck ramp
    y = v[:, 1]
    lo, hi = nk[1] - 0.045, nk[1] + 0.02
    t = np.clip((y - lo) / (hi - lo), 0, 1)
    t = t * t * (3 - 2 * t)
    core = (np.abs(v[:, 0]) < 0.17) & (y > lo - 0.001)
    hp = head(v)
    out[core] = out[core] * (1 - t[core])[:, None] + hp[core] * t[core][:, None]
    # the finger and toe joints, and the nails: (centre, (along, across, outward, size))
    fj, nails, tj, tnails = [], [], [], []
    for i in range(1, 6):
        q = [seg[f'f{i}{min(c, 3)}_l'](jt(f'l-finger-{i}-{c}')) for c in (1, 2, 3, 4)]
        fj += q[1:3] if i > 1 else q[1:3]
        a = norm(q[3] - q[2])
        o_ = np.array([-1.0, 0, 0]) if i > 1 else norm(np.array([-0.45, 0, -0.9]))
        o_ = norm(o_ - a * np.dot(o_, a))
        nails.append((q[3] - a * 0.0075, (a, np.cross(a, o_), o_, 1.15 if i == 1 else 0.85 if i == 5 else 1.0)))
        n_ = 3 if i == 1 else 4
        q = [seg['toe_l'](jt(f'l-toe-{i}-{c}')) for c in range(1, n_ + 1)]
        tj += q[1:-1]
        a = norm((q[-1] - q[0]) * [1, 0, 1])
        up = np.array([0, 1.0, 0])
        tnails.append((q[-1] - a * (0.008 if i == 1 else 0.005), (a, np.cross(a, up), up, 1.45 if i == 1 else 0.75)))
    return {'fingers': fj, 'nails': nails, 'toes': tj, 'toenails': tnails, 'p': out, 'acc': acc, 'head_scale': sc, 'eye': eye2, 'hs': hs, 'J': J}
