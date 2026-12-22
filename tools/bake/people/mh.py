"""MakeHuman base mesh, targets and weights (CC0), read into numpy arrays.

The source tree is not in the repository: see docs/ASSETS.md for where the files come from. `root` is a checkout's
`makehuman/data` directory; the base mesh is `root/3dobjs/base.obj`.
"""
import json
import os
import numpy as np


class Base:
    """The base mesh: v (n,3) decimetres, y up, facing +z; uv; quads with their uv corners and group names."""

    def __init__(self, obj, root, weights):
        self.root = root
        v, vt, f, ft, g = [], [], [], [], []
        cur = ''
        self.groups = {}
        with open(obj) as fh:
            for ln in fh:
                p = ln.split()
                if not p:
                    continue
                if p[0] == 'v':
                    v.append([float(x) for x in p[1:4]])
                elif p[0] == 'vt':
                    vt.append([float(x) for x in p[1:3]])
                elif p[0] == 'g':
                    cur = p[1]
                elif p[0] == 'f':
                    c = [q.split('/') for q in p[1:]]
                    a = [int(q[0]) - 1 for q in c]
                    b = [int(q[1]) - 1 for q in c]
                    if len(a) == 3:
                        a.append(a[2]); b.append(b[2])
                    self.groups.setdefault(cur, []).append(len(f))
                    f.append(a); ft.append(b)
        self.v0 = np.array(v, float)
        self.vt = np.array(vt, float)
        self.f = np.array(f, int)
        self.ft = np.array(ft, int)
        self.w = json.load(open(weights))['weights']
        self._t = {}

    def target(self, name):
        """offsets of one target file as a dense (n,3) array"""
        if name not in self._t:
            d = np.zeros_like(self.v0)
            with open(os.path.join(self.root, 'targets', name + '.target')) as fh:
                for ln in fh:
                    if ln[:1] == '#' or not ln.strip():
                        continue
                    p = ln.split()
                    d[int(p[0])] = [float(p[1]), float(p[2]), float(p[3])]
            self._t[name] = d
        return self._t[name]

    def shape(self, mix):
        """base + Σ weight × target; a name starting with 'lr:' is applied to both l- and r- files"""
        v = self.v0.copy()
        for name, k in mix.items():
            if name.startswith('lr:'):
                d, n = name[3:].rsplit('/', 1)
                v += k * (self.target(f'{d}/l-{n}') + self.target(f'{d}/r-{n}'))
            else:
                v += k * self.target(name)
        return v

    def joint(self, v, name):
        ids = np.unique(self.f[self.groups['joint-' + name]])
        return v[ids].mean(0)

    def faces(self, *groups):
        return np.concatenate([np.array(self.groups[g]) for g in groups])

    def weights(self):
        """(n, nb) weights and the bone names"""
        names = list(self.w)
        W = np.zeros((len(self.v0), len(names)))
        for j, n in enumerate(names):
            for i, x in self.w[n]:
                W[i, j] += x
        s = W.sum(1, keepdims=True)
        s[s == 0] = 1
        return W / s, names
