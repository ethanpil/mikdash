#!/usr/bin/env node
// Checks that a figure's garments stay in their order from the slightest build to the stoutest, that bare arms are whole, and that
// the closed prepared parts are.
//   node src/people/dev/layercheck.mjs [--prepared low|medium|high] [--worst]
// Layers: every point of the inner layer the outer one covers (a level ray from the trunk's axis through it meets the outer
// layer farther out) must still be covered, or no more than TOL outside, with the fullness morph from -0.6 (the slightest build, system.js makeMorph) to 1.
// Arms: at every 2 cm from the elbow to the wrist some surface must stand on at least two of the bone's four sides.
// Closed parts (hides, birds, hoofs: pack.mjs marks them `shut`), at every level: each edge is run over as often one way as the other. A
// face turned over or lost is a pinhole, since back faces are not drawn.
import { Raycaster, Vector3, Mesh, BufferGeometry, BufferAttribute, MeshBasicMaterial, DoubleSide } from 'three';
import { getRig } from '../rig.js';
import { ARCHETYPES } from '../roles.js';
import { CLS, PAT } from '../builder.js';
import { GRP } from '../human.js';
import { buildFigure } from '../build.js';
import { partsFor } from './parts-node.mjs';

const TOL = 0.004, lib = partsFor(), args = process.argv.slice(2);
const cls = (m) => m % 8, grp = (m) => Math.floor(m / 8);
// [archetype, outer layer, inner layer]: by the material code of a vertex (class, mask group) and its height
const CASES = [
  ['levi', (m) => grp(m) === GRP.MANTLE, (m) => cls(m) === CLS.GA && !grp(m)], ['israelite', (m) => grp(m) === GRP.MANTLE, (m) => cls(m) === CLS.GA && !grp(m)],
  ['elder', (m) => grp(m) === GRP.MANTLE, (m) => cls(m) === CLS.GA && !grp(m)], ['woman', (m) => cls(m) === CLS.GB, (m) => cls(m) === CLS.GA],
  ['kohen_breeches', (m) => cls(m) === CLS.GA, (m) => cls(m) === CLS.SKIN], ['kohen_bathing', (m) => cls(m) === CLS.GA, (m) => cls(m) === CLS.SKIN],
];
let bad = 0;
const ray = new Raycaster(), o = new Vector3(), d = new Vector3(), p = new Vector3();
for (const [key, outer, inner] of CASES) {
  const def = ARCHETYPES[key], rig = getRig(def.rig), R = (n) => rig.rest[rig.index[n]];
  for (const lod of [0, 1]) {
    const g = buildFigure(def, false, rig, lod, lib(lod)), P = g.attributes.position.array, N = g.attributes.normal.array, M = g.attributes.pMat.array, mo = g.attributes.pMorph?.array;
    const si = g.attributes.pIdx.array, sw = g.attributes.pW.array, ix = g.index.array, arm = rig.names.map((n) => /^(uarm|farm|hand|clav|fing)/.test(n));
    const at = (f) => { const q = P.slice(); if (mo) for (let i = 0; i < q.length / 3; i++) for (let k = 0; k < 3; k++) q[i * 3 + k] += N[i * 3 + k] * mo[i * 4 + 3] * f; return q; };
    const out = []; for (let i = 0; i < ix.length; i += 3) if (outer(M[ix[i] * 4 + 3])) out.push(ix[i], ix[i + 1], ix[i + 2]);
    const used = new Set(ix), ins = [], y0 = R('shin_r').y, y1 = R('chest').y + 0.08;
    for (let i = 0; i < P.length / 3; i++) {
      if (!used.has(i) || !inner(M[i * 4 + 3]) || P[i * 3 + 1] < y0 || P[i * 3 + 1] > y1) continue;
      let w = 0; for (let k = 0; k < 4; k++) if (arm[si[i * 4 + k]]) w += sw[i * 4 + k] / 255;
      if (w < 0.3) ins.push(i);
    }
    const hits = (f) => {
      const q = at(f), mesh = new Mesh(new BufferGeometry().setAttribute('position', new BufferAttribute(q, 3)).setIndex(out), new MeshBasicMaterial({ side: DoubleSide }));
      mesh.updateMatrixWorld();
      return ins.map((i) => {
        p.fromArray(q, i * 3); o.set(0, p.y, 0.01); d.subVectors(p, o); const r = d.length(); d.normalize(); ray.set(o, d); ray.far = 2;
        const h = ray.intersectObject(mesh, false);
        return h.length ? h[h.length - 1].distance - r : -1;      // how far the outermost surface lies beyond it
      });
    };
    const base = hits(0), row = [];
    for (const f of [0, 0.5, 1, -0.6]) {
      const h = f ? hits(f) : base;
      let n = 0, worst = 0, where = -1;
      h.forEach((v, j) => { if (base[j] > -0.03 && v < -TOL && v > -0.2) { n++; if (-v > worst) { worst = -v; where = ins[j]; } } });
      row.push(n ? `${n} (${(worst * 1000).toFixed(0)} mm${args.includes('--worst') ? ` at ${[0, 1, 2].map((k) => P[where * 3 + k].toFixed(2))}` : ''})` : 'clean');
      bad += n;
    }
    console.log(`${key.padEnd(15)} LOD${lod} of ${ins.length}: fullness 0 ${row[0]}   0.5 ${row[1]}   1 ${row[2]}   -0.6 ${row[3]}`);
  }
}
for (const [key, def] of Object.entries(ARCHETYPES)) {
  const rig = getRig(def.rig);
  for (const lod of [0, 1, 2, 3]) {
    const mesh = new Mesh(buildFigure(def, false, rig, lod, lib(lod)), new MeshBasicMaterial({ side: DoubleSide }));
    mesh.updateMatrixWorld();
    for (const s of ['l', 'r']) {
      const a = rig.rest[rig.index[`farm_${s}`]], b = rig.rest[rig.index[`hand_${s}`]], n = Math.round(a.distanceTo(b) / 0.02), axis = d.subVectors(b, a).normalize().clone();
      const u = new Vector3().crossVectors(axis, new Vector3(0, 0, 1)).normalize(), v = new Vector3().crossVectors(axis, u);
      let gone = 0;
      for (let i = 0; i <= n; i++) {
        o.lerpVectors(a, b, i / n);
        let miss = 0;
        for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ray.set(o, d.copy(u).multiplyScalar(x).addScaledVector(v, y)); ray.far = 0.25; if (!ray.intersectObject(mesh, false).length) miss++; }
        if (miss > 2) gone++;
      }
      if (gone > 1) { bad++; console.log(`${key} LOD${lod}: the ${s === 'l' ? 'left' : 'right'} forearm is missing at ${gone} of ${n + 1} places`); }
    }
  }
}
let shut = 0;
for (const lod of [0, 1, 2, 3]) for (const [name, q] of Object.entries(lib(lod) || {})) {
  if (!q.shut) continue;
  shut++;
  const at = (v) => `${q.p[v * 3].toFixed(5)},${q.p[v * 3 + 1].toFixed(5)},${q.p[v * 3 + 2].toFixed(5)}`, runs = new Map();
  for (let i = 0; i < q.ix.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = at(q.ix[i + k]), b = at(q.ix[i + (k + 1) % 3]);
    if (a !== b) { const e = a < b ? `${a}|${b}` : `${b}|${a}`; runs.set(e, (runs.get(e) || 0) + (a < b ? 1 : -1)); }
  }
  let n = 0; for (const c of runs.values()) if (c) n++;
  if (n) { bad++; console.log(`${name} LOD${lod}: ${n} edges of a closed part do not pair`); }
}
if (lib(0)) console.log(`${shut} closed parts looked at`);
console.log(bad ? `${bad} found` : 'all whole and covered');
if (bad) process.exitCode = 1;
