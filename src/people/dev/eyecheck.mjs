#!/usr/bin/env node
// Every figure must have eyes: the front of each face (the side of each animal's head) is rasterised as the eye sees it, and in
// each eye's opening there must be a dark pupil, enough iris, white (people) on both sides, the lids over the iris' top, and both
// eyes level.   node src/people/dev/eyecheck.mjs [--prepared low|medium|high]     (without: the procedural figures, LOD 0)
import { buildHumanGeometry } from '../human.js';
import { buildAnimalGeometry } from '../animals.js';
import { ARCHETYPES, ANIMALS } from '../roles.js';
import { PAT } from '../builder.js';
import { getRig } from '../rig.js';
import { partsFor } from './parts-node.mjs';

const lib = partsFor(), prepared = process.argv.includes('--prepared');
const CELL = 0.0004;                 // 0.4 mm a texel
let bad = 0;

/** what is seen along the axis `a` (0 x, 2 z) from the side `sg`: eye texels as [u, v, row, column] */
function see(g, eyes, a, sg) {
  const p = g.attributes.position.array, m = g.attributes.pMat.array, uv = g.attributes.uv.array, ix = g.index.array;
  const h = a === 2 ? 0 : 2, box = [Infinity, -Infinity, Infinity, -Infinity];
  for (const v of eyes) { box[0] = Math.min(box[0], p[v * 3 + h]); box[1] = Math.max(box[1], p[v * 3 + h]); box[2] = Math.min(box[2], p[v * 3 + 1]); box[3] = Math.max(box[3], p[v * 3 + 1]); }
  const W = Math.ceil((box[1] - box[0]) / CELL), H = Math.ceil((box[3] - box[2]) / CELL), z = new Float32Array(W * H).fill(Infinity), hit = new Array(W * H).fill(null);
  const mine = new Set(eyes);
  for (let i = 0; i < ix.length; i += 3) {
    const t = [ix[i], ix[i + 1], ix[i + 2]], grp = m[t[0] * 4 + 3] >> 3;
    if (grp === 1 || grp === 2 || grp === 5 || grp === 7 || grp === 9 || grp === 11) continue;      // (what is not worn or shown by default)
    const x = t.map((v) => (p[v * 3 + h] - box[0]) / CELL), y = t.map((v) => (p[v * 3 + 1] - box[2]) / CELL), d = t.map((v) => p[v * 3 + a] * -sg);
    const A = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
    if (Math.abs(A) < 1e-9) continue;
    for (let r = Math.max(0, Math.floor(Math.min(...y))); r <= Math.min(H - 1, Math.max(...y)); r++) for (let c = Math.max(0, Math.floor(Math.min(...x))); c <= Math.min(W - 1, Math.max(...x)); c++) {
      const X = c + 0.5, Y = r + 0.5, b = ((x[1] - X) * (y[2] - Y) - (x[2] - X) * (y[1] - Y)) / A, e = ((x[2] - X) * (y[0] - Y) - (x[0] - X) * (y[2] - Y)) / A, f = 1 - b - e;
      if (b < 0 || e < 0 || f < 0) continue;
      const q = b * d[0] + e * d[1] + f * d[2], o = r * W + c;
      if (q >= z[o]) continue;
      z[o] = q;
      hit[o] = mine.has(t[0]) ? [0, 1].map((k) => b * uv[t[0] * 2 + k] + e * uv[t[1] * 2 + k] + f * uv[t[2] * 2 + k]) : null;
    }
  }
  return hit.map((q, o) => q && [...q, Math.floor(o / W), o % W]).filter(Boolean);
}

function report(name, ok, text) { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(28)} ${text}`); }

for (const [k, def] of Object.entries(ARCHETYPES)) for (const lod of [0, 1, 2]) {
  const g = buildHumanGeometry(def.recipe, getRig(def.rig), lod, lib(lod)), p = g.attributes.position.array, m = g.attributes.pMat.array;
  const level = [], text = [];
  let ok = true;
  for (const sg of [-1, 1]) {
    const eyes = [];
    for (let v = 0; v < p.length / 3; v++) if (Math.round(m[v * 4 + 2]) === PAT.EYE && p[v * 3] * sg > 0) eyes.push(v);
    if (!eyes.length) { ok = false; text.push('no eye'); continue; }
    const T = see(g, eyes, 2, -1), n = (f) => T.filter(f).length, R = (q) => Math.hypot(q[0], q[1]);
    const pupil = n((q) => R(q) < 0.19), iris = n((q) => R(q) < 0.5), white = [n((q) => R(q) > 0.55 && q[0] < 0), n((q) => R(q) > 0.55 && q[0] > 0)];
    const full = Math.PI * (0.5 * 0.0119 / CELL) ** 2 * (getRig(def.rig).dims.headS || 1) ** 2, share = iris / full, top = n((q) => R(q) < 0.5 && q[1] > 0.42);
    const rows = T.filter((q) => R(q) < 0.19).map((q) => q[2]);
    level.push(rows.length ? rows.reduce((a, b) => a + b, 0) / rows.length : NaN);
    ok &&= pupil > 0.7 * full * 0.145 && share > 0.55 && Math.min(...white) > 0.025 * full && (!prepared || top < 0.02 * full);
    text.push(`iris ${(share * 100).toFixed(0)} % seen, pupil ${pupil}, white ${white.join('/')}`);
  }
  if (Math.abs(level[0] - level[1]) > 2) { ok = false; text.push(`not level: ${level.map((x) => x.toFixed(1))}`); }
  report(`${k} LOD${lod}`, ok, text.join(' · '));
}
for (const [k, def] of Object.entries(ANIMALS)) for (const lod of [0, 1]) {
  const g = buildAnimalGeometry(def, getRig(def.rig), lod, lib(lod)), p = g.attributes.position.array, m = g.attributes.pMat.array, text = [];
  let ok = true;
  for (const sg of [-1, 1]) {
    const eyes = [];
    for (let v = 0; v < p.length / 3; v++) if (Math.round(m[v * 4 + 2]) === PAT.AEYE && p[v * 3] * sg > 0) eyes.push(v);
    const T = eyes.length ? see(g, eyes, 0, sg) : [], pupil = T.filter((q) => (q[0] > 2 ? Math.hypot((q[0] - 4) * 0.86, q[1]) < 0.52 : Math.hypot(q[0] / 0.46, q[1] / 0.16) < 1)).length;
    if (T.length < 12 || !pupil) ok = false;
    text.push(`eye ${T.length} texels, pupil ${pupil}`);
  }
  report(`${k} LOD${lod}`, ok, text.join(' · '));
}
console.log(bad ? `${bad} without proper eyes` : 'all have eyes');
process.exit(bad ? 1 : 0);
