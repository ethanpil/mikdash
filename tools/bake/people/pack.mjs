// Reduces the baked parts to the drawn levels and packs them for the app (src/people/prepared.js reads the files).
//   MESHOPT=<dir with node_modules/meshoptimizer> node tools/bake/people/pack.mjs <stage dir> <out dir> <set.json>
// set.json (parts.json): { file: name, levels: ['a', …], farFrom, influences: bones a vertex at each level, parts: { part: [triangles at each level, 0 = left out] } }
// A file is gzip( u32 header length · header JSON · data ): every attribute is quantised, stored as differences from the vertex
// before it, its bytes in planes (the high bytes together), which gzip packs well without any decoder in the app.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(join(process.env.MESHOPT || process.cwd(), 'x.js'));
const { MeshoptSimplifier: S, MeshoptEncoder: E } = await import(pathToFileURL(require.resolve('meshoptimizer')).href);
await Promise.all([S.ready, E.ready]);
const [stage, out, setFile] = process.argv.slice(2);
const set = JSON.parse(readFileSync(setFile, 'utf8'));

function load(name) {
  const m = JSON.parse(readFileSync(join(stage, `${name}.json`), 'utf8'));
  const b = readFileSync(join(stage, `${name}.raw`));
  const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  const o = {};
  for (const [k, v] of Object.entries(m)) {
    if (v && v.shape) { const n = v.shape.reduce((a, c) => a * c, 1); o[k] = v.t === 'u4' ? new Uint32Array(ab, v.off, n) : new Float32Array(ab, v.off, n); } else (o.meta ||= {})[k] = v;
  }
  return o;
}

const planes = (a, comps, bytes) => { // Uint16/Uint8 components interleaved → delta, byte planes per component
  const n = a.length / comps, r = new Uint8Array(a.length * bytes);
  let w = 0;
  for (let c = 0; c < comps; c++) {
    const d = new Uint16Array(n);
    for (let i = 0; i < n; i++) d[i] = (a[i * comps + c] - (i ? a[(i - 1) * comps + c] : 0)) & (bytes === 2 ? 0xffff : 0xff);
    // small signed steps → small unsigned ones (zigzag)
    const top = bytes === 2 ? 0x8000 : 0x80, mask = bytes === 2 ? 0xffff : 0xff;
    for (let i = 0; i < n; i++) d[i] = (d[i] & top) ? (((~d[i]) & mask) << 1 | 1) & mask : (d[i] << 1) & mask;
    if (bytes === 2) for (let i = 0; i < n; i++) r[w++] = d[i] >> 8;
    for (let i = 0; i < n; i++) r[w++] = d[i] & 255;
  }
  return r;
};
const q16 = (a, comps, lo, sp) => { const r = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) { const c = i % comps; r[i] = Math.max(0, Math.min(65535, Math.round((a[i] - lo[c]) / sp[c] * 65535))); } return r; };
const range = (a, comps) => { const lo = Array(comps).fill(1e9), hi = Array(comps).fill(-1e9); for (let i = 0; i < a.length; i++) { const c = i % comps; lo[c] = Math.min(lo[c], a[i]); hi[c] = Math.max(hi[c], a[i]); } return { lo, sp: hi.map((h, c) => Math.max(h - lo[c], 1e-6)) }; };
const oct = (x, y, z) => { const s = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z) || 1); let a = x * s, b = y * s; if (z < 0) { const t = a; a = (1 - Math.abs(b)) * (a >= 0 ? 1 : -1); b = (1 - Math.abs(t)) * (b >= 0 ? 1 : -1); } return [Math.round((a * 0.5 + 0.5) * 65535), Math.round((b * 0.5 + 0.5) * 65535)]; };

// a name with a * stands for every part it matches (lamb_leg*: the four legs)
const all = readdirSync(stage).filter((f) => f.endsWith('.raw')).map((f) => f.slice(0, -4));
for (const k of Object.keys(set.parts).filter((n) => n.includes('*'))) {
  const re = new RegExp(`^${k.replace('*', '[0-9]*')}$`), c = set.parts[k];
  delete set.parts[k];
  for (const n of all.filter((x) => re.test(x))) set.parts[n] = c;
}
/** turns the faces the reduction folded over (not where the source is wound alike throughout, `shut`: there a turned face is a hole), and gives a coarse mesh normals of its own faces (mixed with the source's) */
function tidy(idx, s, own, shut) {
  const p = s.p, N = s.nt, sum = new Map(), key = (v) => `${p[v * 3]},${p[v * 3 + 1]},${p[v * 3 + 2]}`;
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
    const u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), v = [0, 1, 2].map((k) => p[c + k] - p[a + k]);
    let f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (!shut && [0, 1, 2].reduce((t, k) => t + f[k] * (N[a + k] + N[b + k] + N[c + k]), 0) < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; f = f.map((x) => -x); }
    if (own) for (const w of [idx[i], idx[i + 1], idx[i + 2]]) { const k = key(w), q = sum.get(k) || sum.set(k, [0, 0, 0]).get(k); q[0] += f[0]; q[1] += f[1]; q[2] += f[2]; }
  }
  if (!own) return s;
  const nt = s.nt.slice();
  for (const v of new Set(idx)) {
    const q = sum.get(key(v)), l = Math.hypot(...q) || 1, r = [0, 1, 2].map((k) => 0.35 * N[v * 3 + k] + 0.65 * q[k] / l), m = Math.hypot(...r) || 1;
    for (let k = 0; k < 3; k++) nt[v * 3 + k] = r[k] / m;
  }
  return { ...s, nt };
}

/** how a part's faces meet, its corners welded by place: `twice` edges run over the same way by two faces, `open` ones with a face on one side only */
function seams(s) {
  const id = new Map(), at = new Uint32Array(s.p.length / 3), on = new Set();
  for (let i = 0; i < at.length; i++) { const k = `${s.p[i * 3]},${s.p[i * 3 + 1]},${s.p[i * 3 + 2]}`; if (!id.has(k)) id.set(k, i); at[i] = id.get(k); }
  let twice = 0, open = 0;
  for (let i = 0; i < s.tri.length; i += 3) for (let k = 0; k < 3; k++) { const a = at[s.tri[i + k]], b = at[s.tri[i + (k + 1) % 3]], e = a * at.length + b; if (a === b) continue; if (on.has(e)) twice++; on.add(e); }
  for (const e of on) if (!on.has((e % at.length) * at.length + Math.floor(e / at.length))) open++;
  return { twice, open };
}

/** a sheet of cloth for a coarser level: its folds eased (`steps` rounds, each out and back again so that it does not shrink) before it is reduced, or the narrow ones are cut open, and the
 *  whole laid `lift` metres farther out, so that the coarse cloth beneath does not come through */
function ease(s, steps, lift) {
  // (vertices in one place, split where the texture's charts meet, move as one, or the seams open)
  const n = s.p.length / 3, first = new Map(), one = new Uint32Array(n);
  for (let i = 0; i < n; i++) { const k = `${s.p[i * 3]},${s.p[i * 3 + 1]},${s.p[i * 3 + 2]}`; if (!first.has(k)) first.set(k, i); one[i] = first.get(k); }
  const on = new Map(), near = Array.from({ length: n }, () => []);
  for (let i = 0; i < s.tri.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = one[s.tri[i + k]], b = one[s.tri[i + (k + 1) % 3]], key = a < b ? a * n + b : b * n + a;
    on.set(key, (on.get(key) || 0) + 1);
  }
  const rim = new Set();
  for (const [k, c] of on) if (c === 1) { rim.add(Math.floor(k / n)); rim.add(k % n); }
  for (const [k, c] of on) { const a = Math.floor(k / n), b = k % n; if (c > 1 && rim.has(a) !== rim.has(b)) { if (!rim.has(a)) near[a].push(b); else near[b].push(a); } else if (c === 1 || !rim.has(a)) { near[a].push(b); near[b].push(a); } }
  // (the corners stay: the tzitzit hang from them)
  for (const c of s.meta.corners || []) { let b = 0, m = 1e9; for (let i = 0; i < n; i++) { const d = Math.hypot(s.p[i * 3] - c[0], s.p[i * 3 + 1] - c[1], s.p[i * 3 + 2] - c[2]); if (d < m) { m = d; b = i; } } near[one[b]] = []; }
  // (at the sides, where the arms sweep the cloth along, narrow folds would be pressed through one another: broad ones only)
  // (and between the shoulder blades, where the deepest folds stand closest)
  const more = (i) => {
    if (!s.meta.arms) return 0;
    const x = Math.abs(s.p[i * 3]), side = (x - 0.15) / 0.07, spine = s.p[i * 3 + 2] > 0 ? (0.18 - x) / 0.05 : 0;
    return Math.round(80 * Math.min(1, Math.max(0, side))) + Math.round(110 * Math.min(1, Math.max(0, spine)));
  };
  let p = s.p;
  for (let t = 0; t < 2 * (steps + 190); t++) {
    const q = new Float32Array(p.length);
    for (let i = 0; i < n; i++) { if (one[i] !== i) { for (let k = 0; k < 3; k++) q[i * 3 + k] = q[one[i] * 3 + k]; continue; } const m = near[i]; const w = m.length && t < 2 * (steps + more(i)) ? (t & 1 ? -0.52 : 0.5) : 0; for (let k = 0; k < 3; k++) { let a = 0; if (w) for (const j of m) a += p[j * 3 + k]; q[i * 3 + k] = p[i * 3 + k] + (w ? w * (a / m.length - p[i * 3 + k]) : 0); } }
    p = q;
  }
  const N = new Float32Array(p.length);
  for (let i = 0; i < s.tri.length; i += 3) {
    const [a, b, c] = [s.tri[i] * 3, s.tri[i + 1] * 3, s.tri[i + 2] * 3], u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), v = [0, 1, 2].map((k) => p[c + k] - p[a + k]);
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const w of [a, b, c]) for (let k = 0; k < 3; k++) N[one[w / 3] * 3 + k] += f[k];
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) N[i * 3 + k] = N[one[i] * 3 + k];
  const P = p.slice();
  for (let i = 0; i < n * 3; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; for (let k = 0; k < 3; k++) { N[i + k] /= l; P[i + k] += N[i + k] * lift; } }
  return { ...s, p: P, nt: N, n0: N };
}

/** what the reduction left of overhanging folds on a sheet's back (parts.py unfold) laid flat: where a fold's flank faces back toward the body the eye looks past it to the lining, a dark slit. The
 *  corners of such faces are eased toward their neighbours until they face out again (the free edges, which roll in, stay) */
function unfold(idx, s) {
  const n = s.p.length / 3, first = new Map(), one = new Uint32Array(n), P = s.p.slice(), on = new Map();
  for (let i = 0; i < n; i++) { const k = `${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`; if (!first.has(k)) first.set(k, i); one[i] = first.get(k); }
  const near = new Map();
  for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = one[idx[i + k]], b = one[idx[i + (k + 1) % 3]], e = a < b ? a * n + b : b * n + a;
    on.set(e, (on.get(e) || 0) + 1);
    for (const [u, v] of [[a, b], [b, a]]) (near.get(u) || near.set(u, new Set()).get(u)).add(v);
  }
  const rim = new Set();
  for (const [e, c] of on) if (c === 1) { rim.add(Math.floor(e / n)); rim.add(e % n); }
  const face = (i) => {
    const [a, b, c] = [one[idx[i]] * 3, one[idx[i + 1]] * 3, one[idx[i + 2]] * 3], u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
    return [[u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], [0, 1, 2].map((k) => (P[a + k] + P[b + k] + P[c + k]) / 3)];
  };
  const moved = new Set();
  let bad = [];
  for (let round = 0; round < 60; round++) {
    bad = [];
    for (let i = 0; i < idx.length; i += 3) {
      const v = [0, 1, 2].map((k) => one[idx[i + k]]);
      if (v.some((x) => rim.has(x))) continue;
      const [f, m] = face(i), o = [m[0], m[1] - Math.min(s.meta.head ? 1.6 : 1.25, Math.max(0.6, m[1])), m[2]], l = Math.hypot(...f) * Math.hypot(...o) || 1;
      if (m[2] < 0.03 && !s.meta.hem) continue;      // (in front the cloth's own edges wrap round, and do turn)
      if ((f[0] * o[0] + f[1] * o[1] + f[2] * o[2]) / l < 0.12) bad.push(...v);
    }
    if (!bad.length) break;
    const to = new Map();
    for (const v of new Set(bad)) { const m = [...near.get(v)]; to.set(v, [0, 1, 2].map((k) => P[v * 3 + k] * 0.5 + 0.5 * m.reduce((t, w) => t + P[w * 3 + k], 0) / m.length)); }
    for (const [v, q] of to) { P.set(q, v * 3); moved.add(v); }
  }
  console.log(`   unfolded: ${moved.size} corners moved, ${bad.length / 3} faces still turned`);
  const sum = new Map(), nt = s.nt.slice();
  for (let i = 0; i < idx.length; i += 3) { const [f] = face(i); for (let k = 0; k < 3; k++) { const v = one[idx[i + k]], q = sum.get(v) || sum.set(v, [0, 0, 0]).get(v); for (let j = 0; j < 3; j++) q[j] += f[j]; } }
  const about = new Set([...moved].flatMap((v) => [v, ...near.get(v)]));
  for (let i = 0; i < n; i++) {
    if (one[i] !== i) for (let k = 0; k < 3; k++) P[i * 3 + k] = P[one[i] * 3 + k];
    if (about.has(one[i]) && sum.has(one[i])) { const q = sum.get(one[i]), l = Math.hypot(...q) || 1; for (let k = 0; k < 3; k++) nt[i * 3 + k] = q[k] / l; }
  }
  return { ...s, p: P, nt };
}

/** a reduced sheet of cloth → the closed cloth: its inner face `meta.sheet` metres behind it, and the edge between them */
function thicken(idx, s, li) {
  // (the hanging cloths, mantle and veil, are one sheet with two faces, at one place and without a rim between them: with the cloth's real thickness the arms' push parted the faces at the
  // elbows and carried the lining through the cloth, and an edge that turned away from the eye was a gap)
  const one = s.meta.arms || s.meta.head, t = one ? 0.0004 : s.meta.sheet * [1, 1, 1, 0.6, 0.5, 0.5][li], shade = [0, 0, 0, 0.5, 0.6, 0.6][li], used = [...new Set(idx)], at = new Map(used.map((v, i) => [v, i])), n = used.length, ends = new Map();
  for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = idx[i + k], b = idx[i + (k + 1) % 3], r = `${b},${a}`;
    if (ends.has(r)) ends.delete(r); else ends.set(`${a},${b}`, [a, b]);
  }
  const rim = [...ends.values()], src = [...used, ...used], side = [...used.map(() => 1), ...used.map(() => -1)], nr = [], ix = [], inner = [];
  for (const v of used) nr.push(s.nt[v * 3], s.nt[v * 3 + 1], s.nt[v * 3 + 2]);
  for (const v of used) nr.push(-s.nt[v * 3], -s.nt[v * 3 + 1], -s.nt[v * 3 + 2]);
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [at.get(idx[i]), at.get(idx[i + 1]), at.get(idx[i + 2])]; ix.push(a, b, c); inner.push([idx[i], idx[i + 1], idx[i + 2]]); }
  const P = (v, sd) => [0, 1, 2].map((k) => s.p[v * 3 + k] - (sd < 0 ? t * s.nt[v * 3 + k] : 0));
  // (in a crease sharper than the cloth is thick the inner face turns over and shows through the outer one as a dark slit: left out there)
  const flat = (v, sd) => { const [a, b, c] = v.map((x) => P(x, sd)), u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]); const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...f) || 1; return f.map((x) => x / l); };
  for (const v of inner) { const f = flat(v, 1), g = flat(v, -1); if (one || f[0] * g[0] + f[1] * g[1] + f[2] * g[2] > 0.5 && v.every((x) => f[0] * s.nt[x * 3] + f[1] * s.nt[x * 3 + 1] + f[2] * s.nt[x * 3 + 2] > 0.35)) ix.push(at.get(v[0]) + n, at.get(v[2]) + n, at.get(v[1]) + n); }
  if (!one) for (const [a, b] of rim) {
    const o = src.length, A = P(a, 1), B = P(b, 1), C = P(a, -1), u = B.map((x, k) => x - A[k]), v = C.map((x, k) => x - A[k]);
    const f = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(...f) || 1;
    for (const [w, sd] of [[a, 1], [b, 1], [a, -1], [b, -1]]) { src.push(w); side.push(sd); nr.push(f[0] / l, f[1] / l, f[2] / l); }
    ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
  }
  const free = new Set(rim.flat());      // (one woollen cloth, nearly as light inside as out, and quite so at its edges: a dark lining drew a dotted line along them, and every opening looked a hole)
  const take = (a, c) => { const r = new Float32Array(src.length * c); src.forEach((v, i) => { for (let k = 0; k < c; k++) r[i * c + k] = a[v * c + k]; }); return r; };
  const nb = s.W.length / (s.p.length / 3), p = take(s.p, 3), col = take(s.col, 3);
  src.forEach((v, i) => { if (side[i] < 0) for (let k = 0; k < 3; k++) { p[i * 3 + k] -= t * s.nt[v * 3 + k]; col[i * 3 + k] = Math.max(shade, one ? s.col[v * 3 + k] * (free.has(v) ? 1 : 0.85) : 0, s.inner[v]); } });
  const N = new Float32Array(nr);
  return [new Uint32Array(ix), { ...s, p, n0: N, nt: N, uv: take(s.uv, 2), W: take(s.W, nb), mo: take(s.mo, 4), edge: take(s.edge, 1), col }];
}

/** the part of `u` farther out than x = `from`: of the ketonet under the me'il only the sleeves are worn (human.js) */
const beyond = (u, from) => (from ? { ...u, idx: u.idx.filter((_, i) => { const t = i - i % 3; return [0, 1, 2].every((k) => Math.abs(u.p[u.idx[t + k] * 3]) > from); }) } : u);

/** a part made on another rig, its head carried to the joint and the size of this one's (as usePart() does) */
function toRig(u, j) {
  if (!j || !u.joint || u.joint.join() === j.join()) return u;
  const f = j[2] / u.joint[2], p = u.p.slice();
  for (let i = 0; i < p.length; i += 3) { p[i] *= f; p[i + 1] = j[0] + (p[i + 1] - u.joint[0]) * f; p[i + 2] = j[1] + (p[i + 2] - u.joint[1]) * f; }
  return { ...u, p };
}

/** a reduced cloth on the head (idx, s) moved out where the reduced head, hair or kerchief `under` it would come through: from the head's
 *  middle, every vertex and face centre beneath must lie `gap` metres inside the cloth */
function clear(idx, s, under, gap, most) {
  const far = new Float32Array(s.p.length / 3);      // (never more than `most`: a coarse cloth is not drawn out to a point over one hair)
  const p = s.p.slice(), o = [0, 0, 0], q = [];
  for (const u of under) {
    const used = [...new Set(u.idx)];
    for (const v of used) q.push([u.p[v * 3], u.p[v * 3 + 1], u.p[v * 3 + 2]]);
    // (and places all over its faces, 2 cm apart at most)
    for (let i = 0; i < u.idx.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((v) => [0, 1, 2].map((k) => u.p[u.idx[i + v] * 3 + k])), n = Math.min(8, Math.ceil(Math.max(Math.hypot(...a.map((x, k) => x - b[k])), Math.hypot(...b.map((x, k) => x - c[k])), Math.hypot(...c.map((x, k) => x - a[k]))) / 0.02));
      for (let x = 0; x <= n; x++) for (let y = 0; x + y <= n; y++) if (x % n || y % n) q.push([0, 1, 2].map((k) => (a[k] * x + b[k] * y + c[k] * (n - x - y)) / n));
    }
  }
  let hi = -1e9, zs = [1e9, -1e9];
  for (const v of q) hi = Math.max(hi, v[1]);
  const head = q.filter((v) => v[1] > hi - 0.17);
  for (const v of head) { zs[0] = Math.min(zs[0], v[2]); zs[1] = Math.max(zs[1], v[2]); }
  o[1] = hi - 0.085; o[2] = (zs[0] + zs[1]) / 2 + 0.01;
  let left = 0;
  for (let round = 0; round < 12; round++) {
    const out = new Float32Array(p.length / 3);
    left = 0;
    // (each face's direction from the middle and how wide it looks from there: most are passed over at once)
    const cone = new Float32Array(idx.length / 3 * 4);
    for (let i = 0; i < idx.length; i += 3) {
      const w = [0, 1, 2].map((v) => { const r = [0, 1, 2].map((k) => p[idx[i + v] * 3 + k] - o[k]), l = Math.hypot(...r) || 1; return r.map((x) => x / l); });
      const m = [0, 1, 2].map((k) => w[0][k] + w[1][k] + w[2][k]), l = Math.hypot(...m) || 1;
      for (let k = 0; k < 3; k++) cone[i / 3 * 4 + k] = m[k] / l;
      cone[i / 3 * 4 + 3] = Math.min(...w.map((x) => (x[0] * m[0] + x[1] * m[1] + x[2] * m[2]) / l)) - 0.02;
    }
    for (const v of head) {
      const d = v.map((x, k) => x - o[k]), l = Math.hypot(...d);
      if (l < 0.02) continue;
      for (let k = 0; k < 3; k++) d[k] /= l;
      for (let i = 0; i < idx.length; i += 3) {
        const j = i / 3 * 4;
        if (d[0] * cone[j] + d[1] * cone[j + 1] + d[2] * cone[j + 2] < cone[j + 3]) continue;
        const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], e = [0, 1, 2].map((k) => p[b + k] - p[a + k]), f = [0, 1, 2].map((k) => p[c + k] - p[a + k]);
        const h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], det = e[0] * h[0] + e[1] * h[1] + e[2] * h[2];
        if (Math.abs(det) < 1e-12) continue;
        const r = [0, 1, 2].map((k) => o[k] - p[a + k]), u = (r[0] * h[0] + r[1] * h[1] + r[2] * h[2]) / det;
        if (u < -0.02 || u > 1.02) continue;
        const g = [r[1] * e[2] - r[2] * e[1], r[2] * e[0] - r[0] * e[2], r[0] * e[1] - r[1] * e[0]], w = (d[0] * g[0] + d[1] * g[1] + d[2] * g[2]) / det;
        if (w < -0.02 || u + w > 1.02) continue;
        const t = (f[0] * g[0] + f[1] * g[1] + f[2] * g[2]) / det, m = l + gap - t;
        if (t > 0.02 && m > 0 && m < 0.06) { left++; for (const x of [a, b, c]) out[x / 3] = Math.max(out[x / 3], m); }
      }
    }
    if (!left) break;
    for (let i = 0; i < out.length; i++) if (out[i]) { const r = [0, 1, 2].map((k) => p[i * 3 + k] - o[k]), l = Math.hypot(...r), m = Math.min(0.01, out[i] * 0.7 + 0.0003, most - far[i]); far[i] += m; for (let k = 0; k < 3; k++) p[i * 3 + k] += (r[k] / l) * m; }
  }
  if (left) console.warn(`   ${left} places still through`);
  return { ...s, p };
}

/** the same for a cloth on the body: every vertex and face centre of the garment beneath that is near it must lie `gap` metres behind it,
 *  along the garment's normal there (a fold's flank faces aside, and would only slide along its own) */
function clearNear(idx, s, under, gap) {
  const p = s.p.slice(), q = [];
  for (const u of under) for (let i = 0; i < u.idx.length; i += 3) {
    const [a, b, c] = [u.idx[i] * 3, u.idx[i + 1] * 3, u.idx[i + 2] * 3];
    for (const w of [[1, 0, 0], [.33, .33, .34], [.5, .5, 0], [0, .5, .5], [.5, 0, .5]]) q.push([...[0, 1, 2].map((k) => u.p[a + k] * w[0] + u.p[b + k] * w[1] + u.p[c + k] * w[2]), ...[0, 1, 2].map((k) => (u.nt[a + k] + u.nt[b + k] + u.nt[c + k]) / 3)]);
  }
  let left = 0;
  for (let round = 0; round < 8; round++) {
    const out = new Float32Array(p.length / 3), way = new Float32Array(p.length), nt = idx.length / 3, box = new Float32Array(nt * 6), N = [];
    left = 0;
    for (let i = 0; i < nt; i++) {
      const t = [0, 1, 2].map((k) => idx[i * 3 + k] * 3), e = [0, 1, 2].map((k) => p[t[1] + k] - p[t[0] + k]), f = [0, 1, 2].map((k) => p[t[2] + k] - p[t[0] + k]);
      const g = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...g) || 1;
      N.push(g.map((x) => x / l));
      for (let k = 0; k < 3; k++) { box[i * 6 + k] = Math.min(p[t[0] + k], p[t[1] + k], p[t[2] + k]) - 0.025; box[i * 6 + 3 + k] = Math.max(p[t[0] + k], p[t[1] + k], p[t[2] + k]) + 0.025; }
    }
    for (const v of q) {
      let best = 0.025, at = -1, h = 0;
      for (let i = 0; i < nt; i++) {
        const o = i * 6;
        if (v[0] < box[o] || v[1] < box[o + 1] || v[2] < box[o + 2] || v[0] > box[o + 3] || v[1] > box[o + 4] || v[2] > box[o + 5]) continue;
        const [a, b, c] = [idx[i * 3] * 3, idx[i * 3 + 1] * 3, idx[i * 3 + 2] * 3], n = N[i];
        if (v[3] * n[0] + v[4] * n[1] + v[5] * n[2] < 0.1) continue;      // (a fold's inner layer faces the garment)
        const d = (v[0] - p[a]) * n[0] + (v[1] - p[a + 1]) * n[1] + (v[2] - p[a + 2]) * n[2];
        if (Math.abs(d) >= best) continue;
        // (its foot inside the triangle)
        const w = [0, 1, 2].map((k) => v[k] - d * n[k]), side = (x, y) => { const u = [0, 1, 2].map((k) => p[y + k] - p[x + k]), r = [0, 1, 2].map((k) => w[k] - p[x + k]); return (u[1] * r[2] - u[2] * r[1]) * n[0] + (u[2] * r[0] - u[0] * r[2]) * n[1] + (u[0] * r[1] - u[1] * r[0]) * n[2]; };
        if (side(a, b) < 0 || side(b, c) < 0 || side(c, a) < 0) continue;
        best = Math.abs(d); at = i; h = d;
      }
      if (at < 0 || h < -gap) continue;
      left++;
      for (let k = 0; k < 3; k++) { const j = idx[at * 3 + k]; if (h + gap > out[j]) { out[j] = h + gap; way.set(v.slice(3), j * 3); } }
    }
    if (!left) break;
    for (let i = 0; i < out.length; i++) if (out[i]) for (let k = 0; k < 3; k++) p[i * 3 + k] += way[i * 3 + k] * Math.min(0.008, out[i] * 0.7 + 0.0003);
  }
  if (left) console.warn(`   ${left} places still through`);
  return { ...s, p };
}

const src = {};      // (a part `x@e` is the part x at the level e, made by hand where the reduction does badly)
for (const p of Object.keys(set.parts)) { if (all.includes(p)) src[p] = load(p); else { console.warn(`not baked: ${p}`); delete set.parts[p]; } }
mkdirSync(out, { recursive: true });
const joins = {};
set.levels.forEach((lv, li) => {
  const head = { parts: {} }, chunks = [], made = {};
  let off = 0, tris = 0;
  const push = (u8) => { const o = off; chunks.push(u8); off += u8.length; return o; };
  for (const [name, counts] of Object.entries(set.parts)) {
    let want = Array.isArray(counts) ? counts[li] : counts;
    if (!want) continue;
    const own = all.includes(`${name}@${lv}`);
    const edges = joins[name] ||= seams(src[name]), shut = edges.open === 0 && !src[name].meta.sheet;
    let s = own ? load(`${name}@${lv}`) : src[name];
    if (s.meta.sheet && !own) s = ease(s, (s.meta.arms ? [40, 40, 30, 30, 34, 34] : [8, 8, 8, 9, 14, 14])[li], [0, 0.002, s.meta.arms ? 0.006 : 0.009, 0.011, 0.014, 0.016][li] * (s.meta.lift ?? 1));
    // (a coat's hanging locks reduce to rags)
    if (s.meta.ease && li > 1) s = ease(s, [0, 0, 7, 12, 14, 14][li], 0);
    let n = s.p.length / 3;
    const nb = s.W.length / n;
    if (s.meta.sheet) want = Math.round(want * 0.46);       // (the inner face and the edge come after)
    // the attributes the reduction must respect: normals, texture place, the strongest weights' spread, the hair's edge
    // (`fine` 0…1: edges seen against the skin or the sky, the neck's, the veil's brow: their place counts for more)
    const fine = s.fine, na = fine ? 11 : 8, at = new Float32Array(n * na);
    // (measured from their own middle: from the ground, the mere fading of `fine` would outweigh every shape and take all the triangles)
    const mid = [0, 0, 0];
    if (fine) { let t = 0; for (let i = 0; i < n; i++) { t += fine[i]; for (let k = 0; k < 3; k++) mid[k] += fine[i] * s.p[i * 3 + k]; } for (let k = 0; k < 3; k++) mid[k] /= t || 1; }
    for (let i = 0; i < n; i++) { at.set([s.nt[i * 3], s.nt[i * 3 + 1], s.nt[i * 3 + 2], s.uv[i * 2], s.uv[i * 2 + 1], s.edge[i], s.mo[i * 4 + 3] * 20, s.col ? s.col[i * 3 + 1] : 0], i * na); if (fine) for (let k = 0; k < 3; k++) at[i * na + 8 + k] = (s.p[i * 3 + k] - mid[k]) * fine[i]; }
    // a face keeps its triangles in front (nose, lids, mouth): under the hat, the hair and the collar few are needed
    if (s.meta.face) for (let i = 0; i < n; i++) { const p = i * 3, back = Math.min(1, Math.max(0, (s.p[p + 2] + 0.05) / 0.05)), k = 1.7 - 1.35 * back; at[i * na] *= k; at[i * na + 1] *= k; at[i * na + 2] *= k; }
    let idx = s.tri;
    if (!own && want * 3 < idx.length) {
      const uw = s.meta.flat ? 0.02 : s.meta.tile ? 0.06 : 1.5;   // (a repeating tile's place matters little)
      // (a sheet's normals are made anew from what is left: weighed fully, its hundred small folds took every triangle from the round of the head)
      const nw = s.meta.sheet ? 0.04 : li >= set.levels.length - 2 ? 0.25 : 0.5, cw = s.meta.sheet ? 0.08 : 0.3;
      // from the level before when it is fine enough (the same surface, reduced further)
      const from = s.last && s.last.length > want * 3 ? s.last : s.tri;
      // the edges at the neck and the brow (`fine` 1) and the crown (0.28) keep points at even steps, or their round turns to a few long chords
      let hold = null;
      if (fine) {
        const step = [0.01, 0.015, 0.022, 0.04, 0.09, 0.16][li], got = [];
        hold = new Uint8Array(n);
        for (const [lo, d] of [[0.9, step], [0.2, step * 1.9]]) for (const i of new Set(from)) {
          if (fine[i] < lo || (lo < 0.5 && fine[i] > 0.5)) continue;
          const [x, y, z] = [s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2]];
          if (got.some((g) => Math.hypot(g[0] - x, g[1] - y, g[2] - z) < d)) continue;
          got.push([x, y, z]); hold[i] = 1;
        }
      }
      const cut = (opts, err = 1) => S.simplifyWithAttributes(from, s.p, 3, at, na, [nw, nw, nw, uw, uw, 0.25, 0.2, cw, ...(fine ? [3, 3, 3] : [])], hold, want * 3, err, opts)[0];
      const base = li < 3 ? [] : ['Permissive'];
      // (now and then the last pass folds a part up altogether, or the seams of the chart stop it early: the first try near
      // the wanted count is taken, or else the nearest)
      const near = (x) => (x.length < want * 1.8 ? 1e9 : Math.abs(x.length - want * 3));
      idx = null;
      for (const f of [() => cut([...base, 'Prune']), () => cut(base), () => cut(['Permissive']), () => cut(['Permissive'], 0.2), () => cut(['Permissive'], 0.1), () => cut(['Permissive'], 0.05), () => cut(['Permissive'], 0.03), () => cut(['Permissive'], 0.02), () => S.simplify(from, s.p, 3, want * 3, 1, ['Permissive'])[0]]) {
        const x = f();
        if (!idx || near(x) < near(idx)) idx = x;
        if (near(idx) < want * 0.6) break;
      }
    }
    if (!own && idx.length < want * 1.2) throw new Error(`${name} at ${lv}: ${idx.length / 3} of ${want} triangles`);
    idx = new Uint32Array(idx);
    s.last = idx.slice();
    if (!own) s = tidy(idx, s, li >= set.farFrom || !!s.meta.sheet, !s.meta.sheet && (edges.open === 0 || edges.twice === 0));
    if (s.meta.sheet) s = unfold(idx, s);
    if (s.meta.over) s = (s.meta.head ? clear : clearNear)(idx, s, s.meta.over.map((u) => made[u] && beyond(toRig(made[u], s.meta.joint), s.meta.from)).filter(Boolean), s.meta.sheet + s.meta.gap * (s.meta.head ? 1 : [1, 1.5, 4, 5, 6, 8][li]), [0.006, 0.008, 0.012, 0.025, 0.035, 0.035][li]);
    if (s.meta.sheet) s = unfold(idx, s);      // (clearing the garment below turns a fold's flank here and there)
    if (s.meta.sheet) { [idx, s] = thicken(idx, s, li); n = s.p.length / 3; }
    made[name] = { p: s.p, nt: s.nt, idx: idx.slice(), joint: s.meta.joint || Object.values(src).find((x) => x.meta.joint && (x.meta.rig || 'man') === (s.meta.rig || 'man'))?.meta.joint };
    const [remap, unique] = E.reorderMesh(idx, true, true);
    const pos = new Float32Array(unique * 3), nr = new Uint16Array(unique * 2), uv = new Float32Array(unique * 2), mo = new Float32Array(unique * 4), bi = new Uint8Array(unique * 4), bw = new Uint8Array(unique * 4), ed = new Uint8Array(unique), cl = s.col ? new Uint8Array(unique * 3) : null;
    // far levels are drawn without the normal maps, so they carry the true normals; the skin's map is used at the near levels alone
    const far = li >= set.farFrom || s.meta.flat || (s.meta.cls === 1 && li >= 2);
    let hasMo = false, hasEd = false;
    for (let i = 0; i < n; i++) {
      const o = remap[i];
      if (o === undefined || o === 0xffffffff) continue;      // (remap ends at the last vertex used)
      pos.set(s.p.subarray(i * 3, i * 3 + 3), o * 3); uv.set(s.uv.subarray(i * 2, i * 2 + 2), o * 2); mo.set(s.mo.subarray(i * 4, i * 4 + 4), o * 4);
      const N = far ? s.nt : s.n0;
      nr.set(oct(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]), o * 2);
      ed[o] = Math.round(s.edge[i] * 255);
      if (s.edge[i]) hasEd = true;
      if (cl) for (let k = 0; k < 3; k++) cl[o * 3 + k] = Math.round(Math.sqrt(Math.max(0, Math.min(2, s.col[i * 3 + k])) / 2) * 255);
      for (let k = 0; k < 4; k++) if (Math.abs(s.mo[i * 4 + k]) > 1e-5) hasMo = true;
      let w = [];
      for (let b = 0; b < nb; b++) if (s.W[i * nb + b] > 0.02) w.push([b, s.W[i * nb + b]]);
      w.sort((a, b) => b[1] - a[1]); w = w.slice(0, set.influences[li]);
      const sum = w.reduce((a, b) => a + b[1], 0) || 1;
      let t = 0; const ww = w.map(([, x]) => { const v = Math.round(x / sum * 255); t += v; return v; });
      ww[0] += 255 - t;
      for (let k = 0; k < w.length; k++) { bi[o * 4 + k] = w[k][0]; bw[o * 4 + k] = ww[k]; }
    }
    const rp = range(pos, 3), ru = range(uv, 2), rm = range(mo, 4);
    const di = new Uint16Array(idx.length);  // index buffers after reordering: distance below the next new vertex
    let next = 0;
    for (let i = 0; i < idx.length; i++) { di[i] = (next - idx[i]) & 0xffff; if (idx[i] === next) next++; }
    const ib = new Uint8Array(di.length * 2); for (let i = 0; i < di.length; i++) { ib[i] = di[i] >> 8; ib[di.length + i] = di[i] & 255; }
    const h = { n: unique, i: idx.length, ...s.meta, flat: far ? 1 : undefined, shut: shut ? 1 : undefined, p: [push(planes(q16(pos, 3, rp.lo, rp.sp), 3, 2)), rp.lo, rp.sp], nr: push(planes(nr, 2, 2)), uv: [push(planes(q16(uv, 2, ru.lo, ru.sp), 2, 2)), ru.lo, ru.sp], bi: push(planes(bi, 4, 1)), bw: push(planes(bw, 4, 1)), ix: push(ib) };
    if (hasMo) h.mo = [push(planes(q16(mo, 4, rm.lo, rm.sp), 4, 2)), rm.lo, rm.sp];
    if (hasEd) h.ed = push(planes(ed, 1, 1));
    if (cl) h.cl = push(planes(cl, 3, 1));
    head.parts[name] = h;
    tris += idx.length / 3;
    console.log(`${lv} ${name}: ${idx.length / 3} tris, ${unique} vertices`);
  }
  const hj = Buffer.from(JSON.stringify(head, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(7) : v)));
  const pad = Buffer.alloc(4); pad.writeUInt32LE(hj.length);
  const file = join(out, `${set.file}-${lv}.bin`), z = gzipSync(Buffer.concat([pad, hj, ...chunks]), { level: 9 });
  writeFileSync(file, z);
  console.log(`${file}: ${tris} tris, ${(z.length / 1024).toFixed(0)} KB`);
});
