// The firewood of the ma'arachot (altar-fire): single logs and their stacking.
//
// The logs: "marbiyot" — grown branches — of fig, walnut and oil-tree (Tamid 2:3), cut to about an amah and more ("the inner
// ones were long, until they touched the tapuach", Bartenura on Tamid 2:4), left round or riven in halves and quarters. One
// mesh each: bark, riven faces and both cut ends with their rings, mapped on the prepared atlas (tools/bake/firewood.py,
// public/assets/fire/wood-*.webp).
// The stack: log after log is set down where the pile still lacks height and comes to REST there on what already lies
// (rest.js), so every log is carried and there is air between them, as the kindling needs it (Tamid 2:4). Most run east–west,
// their inner ends on the tapuach's flank, their outer ends the pile's face to the east; some lie across.
// Site amot, no three.js: the checks run it under Node (dev/pile-check.mjs).
import { Field, restPose, underside } from './rest.js';

/** the atlas: width and height (m); its rows [v0, v1] (m); the ends' tile (m), the first [u, v] of each and which ends a wood has */
const PX = 1.6 / 1024;
export const WOOD = {
  size: 1.6, high: 3.2,
  bark: [[1, 383], [385, 767], [769, 1151]].map((r) => r.map((q) => q * PX)), split: [[1154, 1374], [1378, 1598]].map((r) => r.map((q) => q * PX)),
  tile: 192 * PX, end: (k) => [(k % 5) * 192 * PX, (1600 + 192 * Math.floor(k / 5)) * PX], sawn: [[0, 1, 2], [3, 4, 5], [6, 7, 6]], hewn: [8, 9],
};

const TAU = 2 * Math.PI;

/**
 * One log along +x about its middle (amot): { p, n, uv (m), cap (1 on a cut end) , idx }.
 * o: { len, r, kind 'round' | 'half' | 'quarter' | 'stub', sp 0..2, seg, rows, taper }; rnd: the random stream.
 * o.fine: as it is SEEN - lumps and knots, stubs of the lopped shoots, riven faces torn in steps, ends sawn or hewn to a blunt
 * edge with the axe. All of it lies within the plain log (the stubs excepted), which is what the piles were stacked with and what
 * the limbs come to rest on (burn-plan.js), so it changes no contact.
 */
export function makeLog(o, rnd) {
  const { len, r, kind = 'round', sp = 1, seg = 10, rows = 5 } = o;
  if (kind === 'board') return makeBoard(len, r, rnd);
  const fine = !!o.fine;
  const f1 = rnd() * TAU, f2 = rnd() * TAU, f3 = rnd() * TAU, lob = 0.03 + 0.05 * rnd();
  const straight = kind === 'half' || kind === 'quarter' ? 0.3 : 1;      // what splits well is the straight wood
  const by = (rnd() - 0.5) * 0.1 * len * straight, bz = (rnd() - 0.5) * 0.07 * len * straight, tw = (rnd() - 0.5) * 0.5;
  const taper = o.taper ?? 0.86 + 0.12 * rnd();
  const u0 = rnd(), rad = (a, t) => r * (1 + (taper - 1) * t) * (1 + lob * Math.sin(2 * a + f1 + t) + 0.6 * lob * Math.sin(3 * a + f2 - 2 * t) + 0.25 * lob * Math.sin(5 * a + f3 + 4 * t));
  // the section: runs of points { a | flat between two points }, each its own strip of the mesh with its own texture row
  const arc = kind === 'half' ? [0, Math.PI] : kind === 'quarter' ? [Math.PI * 0.22, Math.PI * 0.78] : [0, TAU];
  const na = Math.max(3, Math.round(seg * (arc[1] - arc[0]) / TAU) + (kind === 'round' ? 0 : 1)), nf = fine || seg >= 10 ? 4 : 2;
  const k2 = kind === 'quarter' ? 1.55 : kind === 'half' ? 1.12 : 1;      // a riven piece comes from a thicker branch
  const dz = kind === 'quarter' ? -0.62 * r * k2 : kind === 'half' ? -0.4 * r * k2 : 0;   // its middle back on the axis
  const p = [], n = [], uv = [], cap = [], idx = [];
  const bend = (t) => { const q = 4 * t * (1 - t); return [by * q, bz * q]; };
  // (its own stream: a log is the same log at every level of detail)
  let js = (rnd() * 1e6) | 0;
  const jag = Array.from({ length: 64 }, () => ((js = (js * 16807 + 11) % 2147483647) / 2147483647 - 0.5));
  // cut ends: not square to the log (axe work), the two never alike
  const slant = [[(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5], [(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5]];
  // as seen: a stream of its own (the plain log's stays as it was), smooth lumps along and round it, the knots
  let fs = (js % 2147483000) + 7;
  const fr = () => { fs = (fs * 48271) % 2147483647; return fs / 2147483647; };
  const F = Array.from({ length: 8 }, () => fr() * TAU), knots = [];
  if (fine) {
    fr(); fr();
    const nk = kind === 'round' ? Math.floor(fr() * 3.2) : fr() < 0.4 ? 1 : 0;
    for (let i = 0; i < nk; i++) knots.push({ t: 0.14 + 0.72 * fr(), a: arc[0] + (arc[1] - arc[0]) * (0.2 + 0.6 * fr()) + (kind === 'round' ? fr() * TAU : 0), h: 0.2 + 0.16 * fr(), lean: (fr() - 0.35) * 1.1 });
  }
  const tile = Math.floor(rnd() * 4), rot = rnd() * TAU;
  // each end sawn across, or hewn from two sides to a blunt edge (both within the log's length)
  const ends = [0, 1].map((e) => {
    const hewn = fine && fr() < 0.42, [eu, ev] = WOOD.end(hewn ? WOOD.hewn[fr() < 0.5 ? 0 : 1] : WOOD.sawn[sp][fine ? Math.floor(fr() * 3) : tile % 3]);
    const turn = rot + (fine ? e * 2.1 : 0);
    return { hewn, eu, ev, c: Math.cos(turn), s: Math.sin(turn), ridge: fine ? (fr() - 0.5) * 0.5 * r : 0, bite: hewn ? 0.4 + 0.45 * fr() : 0 };
  });
  const cutAt = (e, y, z) => { const E = ends[e]; return E.bite ? Math.min(0.75 * len / rows, E.bite * Math.max(0, Math.abs(y * E.c - (z - dz) * E.s - E.ridge) - 0.12 * r) * (0.8 + 0.2 * Math.sin(9 * y / r + F[6]))) : 0; };
  const put = (y, z, t) => {
    const w = tw * (t - 0.5), c = Math.cos(w), s = Math.sin(w), [cy, cz] = bend(t);
    const e = Math.min(1, Math.max(0, 1 - 6 * t)), g = Math.min(1, Math.max(0, 6 * t - 5));
    const x = (t - 0.5) * len + (t === 0 ? cutAt(0, y, z) : t === 1 ? -cutAt(1, y, z) : 0) + e * (slant[0][0] * y + slant[0][1] * z) + g * (slant[1][0] * y + slant[1][1] * z);
    p.push(x, y * c - z * s + cy, y * s + z * c + cz);
  };
  const lerp = (a, b, q) => a + (b - a) * q;
  const strip = (cols, at, row, wrapV, q0 = 0.01, q1 = 0.99) => {
    const b = p.length / 3;
    for (let k = 0; k <= rows; k++) for (let i = 0; i <= cols; i++) {
      const t = k / rows, [y, z] = at(i, t, k);
      put(y, z, t); n.push(0, 0, 0); cap.push(0);
      const q = i / cols;
      uv.push(u0 * WOOD.size + t * len * 0.48, row[0] + (row[1] - row[0]) * (wrapV ? q : lerp(q0, q1, q)));
    }
    for (let k = 0; k < rows; k++) for (let i = 0; i < cols; i++) {
      const a = b + k * (cols + 1) + i, c = a + cols + 1;
      idx.push(a, a + 1, c, a + 1, c + 1, c);
    }
    return b;
  };
  const lump = (a, t) => {
    if (!fine) return 1;
    let q = 0.965 - 0.02 * Math.sin(3.1 * TAU * t * len + F[0] + 2 * Math.sin(a + F[1])) - 0.02 * Math.sin(1.3 * TAU * t * len + F[2] + a);
    for (const k of knots) { const da = Math.atan2(Math.sin(a - k.a), Math.cos(a - k.a)) / 0.55, dt = ((t - k.t) * len) / (1.1 * r + 0.06); q += 0.15 * Math.exp(-da * da - dt * dt); }
    return Math.min(q, 1.05);
  };
  // (a riven piece's edge wanders: the wood tore along its grain)
  const wav = (i, t) => (fine && kind !== 'round' && kind !== 'stub' && (i === 0 || i === na) ? (i ? -1 : 1) * (0.07 + 0.06 * Math.sin(5 * t * len + F[3 + (i ? 1 : 0)]) + 0.05 * Math.sin(13 * t * len + F[5])) : 0);
  const onArc = (i, t) => { const a = arc[0] + (arc[1] - arc[0]) * i / na + wav(i, t), q = rad(a, t) * k2 * lump(a, t); return [Math.cos(a) * q, Math.sin(a) * q + dz]; };
  const wrap = kind === 'round' || kind === 'stub', bark = WOOD.bark[sp], v0 = fine && !wrap ? fr() * 0.4 : 0.02;
  const bb = strip(na, onArc, bark, wrap, v0, v0 + 0.6 * (arc[1] - arc[0]) / Math.PI);
  const flats = [];
  // (the riven face as seen: a hollow along the grain, and steps where long splinters came away with one side or the other)
  const riven = (q, t, w) => {
    const e = Math.sin(Math.PI * q), s = Math.sin(1.7 * t * len + F[w] + 5 * q) + 0.6 * Math.sin(4.1 * t * len + F[w + 1] - 9 * q);
    return -r * (0.05 + 0.10 * e * (0.5 + 0.5 * Math.sin(F[w + 2] + 2 * t)) + 0.055 * Math.floor(s * 1.6 + 2.6) * Math.min(1, 3 * e));
  };
  const faces = [];                       // the riven faces' own points, for the outline of the cut ends
  const flat = (A, B, w, q0, q1) => { const at = (i, t, k) => {
    const [ay, az] = A(t), [cy, cz] = B(t), q = i / nf, l = Math.hypot(cy - ay, cz - az) || 1;
    const j = i > 0 && i < nf ? (fine ? -riven(q, t, w) : jag[(k * (nf + 1) + i + w) % jag.length] * 0.13 * r) : 0;
    return [ay + (cy - ay) * q + (cz - az) / l * j, az + (cz - az) * q - (cy - ay) / l * j];
  }; faces.push(at); return strip(nf, at, WOOD.split[fine && fr() < 0.45 ? 1 : 0], false, q0, q1); };
  const heart = () => [0, dz];
  if (kind === 'half') flats.push(flat((t) => onArc(na, t), (t) => onArc(0, t), 0, 0.01, 0.99));
  if (kind === 'quarter') flats.push(flat((t) => onArc(na, t), heart, 0, 0.01, 0.5), flat(heart, (t) => onArc(0, t), 3, 0.5, 0.99));
  // smooth normals strip by strip
  const smooth = (from, to) => { for (let q = from; q < to; q += 3) {
    const [a, b, c] = [idx[q] * 3, idx[q + 1] * 3, idx[q + 2] * 3];
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const v of [a, b, c]) { n[v] += x; n[v + 1] += y; n[v + 2] += z; }
  } };
  smooth(0, idx.length);
  if (kind === 'round' || kind === 'stub') for (let k = 0; k <= rows; k++) {      // the seam round the log
    const a = (bb + k * (na + 1)) * 3, c = (bb + k * (na + 1) + na) * 3;
    for (let q = 0; q < 3; q++) n[a + q] = n[c + q] = n[a + q] + n[c + q];
  }
  // the cut ends: a fan with a ring half-way in (the char creeps in from the rim), the rings of the branch about its heart
  for (const e of [0, 1]) {
    const { hewn, eu, ev, c: cr, s: sr } = ends[e], i0 = idx.length;
    const ring = [];
    for (let i = 0; i < na + (kind === 'round' || kind === 'stub' ? 0 : 1); i++) ring.push(onArc(i, e));
    if (fine) for (const [w, at] of faces.entries()) for (let i = 1; i < nf + (w < faces.length - 1 ? 1 : 0); i++) ring.push(at(i, e, e ? rows : 0));
    else if (kind === 'quarter') ring.push([0, dz]);
    const m = ring.length, cy = ring.reduce((s, q) => s + q[0], 0) / m, cz = ring.reduce((s, q) => s + q[1], 0) / m;
    const b = p.length / 3, R = r * (1 + (taper - 1) * e) * k2 * 1.04, dir = e ? 1 : -1;
    const add = (y, z, s) => {
      put(y, z, e); p[p.length - 3] -= dir * (hewn ? 0 : 0.06 * r * (1 - s));
      n.push(hewn ? 0 : dir, 0, 0); cap.push(1);
      const qy = y / R, qz = (z - dz) / R;
      uv.push(eu + (0.5 + 0.47 * (qy * cr - qz * sr)) * WOOD.tile, ev + (0.5 + 0.47 * (qy * sr + qz * cr)) * WOOD.tile);
    };
    add(cy, cz, 0);
    for (const s of [0.55, 1]) for (const [y, z] of ring) add(cy + (y - cy) * s, cz + (z - cz) * s, s);
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m, A = b + 1 + i, B = b + 1 + j, C = A + m, D = B + m;
      const t = [[b, A, B], [A, C, B], [B, C, D]];
      for (const [x, y, z] of t) if (e) idx.push(x, y, z); else idx.push(x, z, y);
    }
    if (hewn) smooth(i0, idx.length);
  }
  // the lopped shoots: a short stub at a knot, its own cut end pale
  if (kind === 'round' && fine) for (const k of knots) {
    const [y0, z0] = onArc((k.a / TAU) * na, k.t), l = Math.hypot(y0, z0), uy = y0 / l, uz = z0 / l, b = p.length / 3, q0 = r * k.h, m = 6, i0 = idx.length, [eu, ev] = WOOD.end(WOOD.sawn[sp][0]);
    const at = (h, w, a, cp) => {
      const s = Math.sin(a) * w, c = Math.cos(a) * w;
      put(y0 + uy * h - uz * s, z0 + uz * h + uy * s, Math.min(0.96, Math.max(0.04, k.t))); p[p.length - 3] += (k.t - Math.min(0.96, Math.max(0.04, k.t))) * len + c + k.lean * Math.max(0, h);
      n.push(0, 0, 0); cap.push(cp);
      if (cp) uv.push(eu + (0.5 + 0.44 * Math.cos(a) * w / q0 / 0.72) * WOOD.tile, ev + (0.5 + 0.44 * Math.sin(a) * w / q0 / 0.72) * WOOD.tile);
      else uv.push(u0 * WOOD.size + k.t * len * 0.48 + h * 0.48, bark[0] + (bark[1] - bark[0]) * (0.1 + 0.25 * a / TAU));
    };
    const top = r * (0.16 + 0.5 * k.h);
    for (const [h, w] of [[-0.25 * r, 1.25], [top, 0.72]]) for (let i = 0; i <= m; i++) at(h, q0 * w, (i / m) * TAU, 0);
    for (let i = 0; i < m; i++) { const A = b + i, C = A + m + 1; idx.push(A, C, A + 1, A + 1, C, C + 1); }
    const d = p.length / 3;
    at(top, 0, 0, 1); for (let i = 0; i <= m; i++) at(top, q0 * 0.72, (i / m) * TAU, 1);
    for (let i = 0; i < m; i++) idx.push(d, d + 2 + i, d + 1 + i);
    smooth(i0, idx.length);
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return { p, n, uv, cap, idx };
}

/** a gizer of Moshe's measure (Zevachim 62b): a riven board, `len` square, `th` thick, its faces a little uneven */
function makeBoard(len, th, rnd) {
  const p = [], n = [], uv = [], cap = [], idx = [], N = 6, S = WOOD.size, [v0, v1] = WOOD.split[0], h = len / 2, t = th / 2, u0 = rnd();
  const bump = Array.from({ length: 49 }, () => (rnd() - 0.5) * 0.22 * th);
  const face = (A, B, nx, ny, nz, m, end) => {        // A, B → the point at (i, j)
    const b = p.length / 3;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= N; i++) {
      p.push(...A(i / N, j / m, i, j)); n.push(nx, ny, nz); cap.push(end ? 1 : 0);
      uv.push((u0 + (B(i / N, j / m)[0] * 0.48) / S) * S, v0 + (v1 - v0) * (0.04 + 0.92 * B(i / N, j / m)[1]));
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < N; i++) { const a = b + j * (N + 1) + i, c = a + N + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  };
  const z = (i, j, up) => up * t + (i % N && j % N ? up * bump[(j * 7 + i) % 49] : 0);
  face((u, v, i, j) => [(u - 0.5) * len, (v - 0.5) * len, z(i, j, 1)], (u, v) => [u * len, v], 0, 0, 1, N);
  face((u, v, i, j) => [(0.5 - u) * len, (v - 0.5) * len, z(i, j, -1)], (u, v) => [u * len, 1 - v], 0, 0, -1, N);
  for (const s of [1, -1]) {
    face((u, v) => [s * (0.5 - u) * len, s * h, (v - 0.5) * th], (u, v) => [u * len, 0.1 + 0.1 * v], 0, s, 0, 1);
    face((u, v) => [s * h, s * (u - 0.5) * len, (v - 0.5) * th], (u, v) => [0.05 * v, u], s, 0, 0, 1, true);
  }
  return { p, n, uv, cap, idx };
}

/** turn a log's points / normals: about its own axis by `roll`, then to `yaw` (rad from +X, counter-clockwise in plan) */
export function turn(v, yaw, roll) {
  const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(roll), b = Math.sin(roll), o = new Float32Array(v.length);
  for (let i = 0; i < v.length; i += 3) {
    const y = v[i + 1] * a - v[i + 2] * b, z = v[i + 1] * b + v[i + 2] * a;
    o[i] = v[i] * c - y * s; o[i + 1] = v[i] * s + y * c; o[i + 2] = z;
  }
  return o;
}

/** the frame of a rest pose: [ex, ey, ez] rows applied to a turned point (the slopes as two small rotations) */
export function tilted(v, q, X = 0, Y = 0, Z = 0) {
  const kx = 1 / Math.sqrt(1 + q.sx * q.sx), ky = 1 / Math.sqrt(1 + q.sy * q.sy), o = new Float32Array(v.length);
  for (let i = 0; i < v.length; i += 3) {
    const x = v[i], y = v[i + 1], z = v[i + 2];
    o[i] = X + x * kx - q.sx * kx * z; o[i + 1] = Y + y * ky - q.sy * ky * z; o[i + 2] = Z + q.sx * kx * x + q.sy * ky * y + z * kx * ky;
  }
  return o;
}

/** a laid log's record [X, Y, Z, yaw, roll, sx, sy, len, r, kind, sp, seed] → its mesh, placed (site amot) */
export const KINDS = ['round', 'half', 'quarter', 'board'];
/** a random stream */
export const stream = (a) => () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export function laidLog([X, Y, Z, yaw, roll, sx, sy, len, r, kind, sp, seed], seg, rows, fine = false) {
  const g = makeLog({ len, r, kind: KINDS[kind], sp, seg, rows, fine }, stream(seed)), q = { sx, sy };
  return { p: tilted(turn(g.p, yaw, roll), q, X, Y, Z), n: tilted(turn(g.n, yaw, roll), q), uv: g.uv, cap: g.cap, idx: g.idx, X, Y, Z, r, sp };
}
/** set one log down on the field where it comes to rest: its record, or null if it would not lie quietly there (bridge: it
 *  may span a hollow) */
export function layLog(F, d, top = Infinity, bridge = false) {
  const g = makeLog({ len: d.len, r: d.r, kind: KINDS[d.kind], sp: d.sp, seg: 14, rows: 6 }, stream(d.seed));
  const v = turn(g.p, d.yaw, d.roll), q = restPose(F, underside(v, F.c * 2), d.X, d.Y, 0.42), Z = q.z - 0.012;
  if (Math.hypot(q.sx, q.sy) > 0.34 || (!bridge && q.g > 2.2 * d.r + 0.1) || Z + d.r * 0.8 > top) return null;
  F.mesh(tilted(v, q, d.X, d.Y, Z), g.idx);
  const f = (x) => Math.round(x * 1e4) / 1e4;
  return [f(d.X), f(d.Y), f(Z), f(d.yaw), f(d.roll), f(q.sx), f(q.sy), f(d.len), f(d.r), d.kind, d.sp, d.seed];
}

/**
 * Stack a pile (offline: tools/bake/woodpile.mjs). o: { F the field (changed), rnd, target(X, Y) → the height wanted (site Z),
 * xs, ys: the ground plan, len, r: [min, max], across: share of logs laid N–S, sp: species or null (any), least: the lack of
 * height a log answers }. Returns the records in the order laid.
 */
export function stack(o) {
  const { F, rnd, target, xs, ys } = o, out = [];
  let miss = 0;
  while (miss < 40) {
    let best = null;
    for (let k = 0; k < 24; k++) {
      const X = xs[0] + (xs[1] - xs[0]) * rnd(), Y = ys[0] + (ys[1] - ys[0]) * rnd(), across = rnd() < o.across;
      const len = o.len[0] + (o.len[1] - o.len[0]) * Math.pow(rnd(), 1.2), yaw = (across ? Math.PI / 2 : 0) + (rnd() - 0.5) * (rnd() < 0.2 ? 0.7 : 0.24);
      const c = Math.cos(yaw) * len / 2, s = Math.sin(yaw) * len / 2;
      // what the pile still lacks along it: every part of the log must be wanted there
      let want = 0, low = Infinity;
      for (let q = -2; q <= 2; q++) { const x = X + c * q / 2, y = Y + s * q / 2, d = target(x, y) - F.at(x, y); want += d; low = Math.min(low, d + (Math.abs(q) === 2 ? 0.12 : 0)); }
      const v = want / 5 + Math.min(0, low - 0.05) * 2;
      if (!best || v > best.v) best = { v, X, Y, len, yaw };
    }
    if (best.v < (o.least ?? 0.2)) { miss++; continue; }
    const { X, Y, len, yaw } = best, u = rnd(), kind = u < 0.5 ? 0 : u < 0.75 ? 1 : 2;
    const r = o.r[0] + (o.r[1] - o.r[0]) * rnd();
    // a riven piece lies on a flat side or on its bark, a round one anyhow
    const roll = kind === 1 ? (rnd() < 0.6 ? 0 : Math.PI) + (rnd() - 0.5) * 0.5 : kind === 2 ? [0, 2.25, -2.25][Math.floor(rnd() * 3)] + (rnd() - 0.5) * 0.4 : rnd() * TAU;
    const rec = layLog(F, { X, Y, len, r, yaw, roll, kind, sp: o.sp ?? Math.min(2, Math.floor(rnd() * 3)), seed: Math.floor(rnd() * 1e9) }, target(X, Y) + 0.2);
    if (rec) { out.push(rec); miss = Math.max(0, miss - 2); } else miss += 0.5;
  }
  return out;
}
export { Field };
