// Contact on the altar's top (altar-fire): a height field of whatever lies there, drawn from the pieces' own triangles, and the
// pose in which a thing dropped on it comes to rest. The wood pile is stacked with it log by log (woodpile.js) and every
// limb laid on the fire (burning.js) settles with it, so nothing hangs in the air and nothing is pushed through a log.
// Site amot throughout (X east, Y north, Z up); no three.js here: the checks run it under Node (dev/pile-check.mjs).

/** top surface on a grid of `c` amot over [x0, x1] × [y0, y1]; base(X, Y) = what is there before anything is laid */
export class Field {
  constructor(x0, y0, x1, y1, c, base) {
    this.x0 = x0; this.y0 = y0; this.c = c;
    this.nx = Math.ceil((x1 - x0) / c) + 1; this.ny = Math.ceil((y1 - y0) / c) + 1;
    this.h = new Float32Array(this.nx * this.ny);
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) this.h[j * this.nx + i] = base(x0 + i * c, y0 + j * c);
  }
  copy() { const f = Object.create(Field.prototype); Object.assign(f, this); f.h = this.h.slice(); return f; }
  /** a copy of the part of it within r of (X, Y) */
  near(X, Y, r) {
    const { c, nx } = this, i0 = Math.max(0, Math.floor((X - r - this.x0) / c)), j0 = Math.max(0, Math.floor((Y - r - this.y0) / c));
    const i1 = Math.min(nx - 1, Math.ceil((X + r - this.x0) / c)), j1 = Math.min(this.ny - 1, Math.ceil((Y + r - this.y0) / c));
    const f = Object.create(Field.prototype);
    f.c = c; f.x0 = this.x0 + i0 * c; f.y0 = this.y0 + j0 * c; f.nx = i1 - i0 + 1; f.ny = j1 - j0 + 1; f.h = new Float32Array(f.nx * f.ny);
    for (let j = 0; j < f.ny; j++) f.h.set(this.h.subarray((j0 + j) * nx + i0, (j0 + j) * nx + i1 + 1), j * f.nx);
    return f;
  }
  /** height at (X, Y), bilinear; outside the grid the edge's */
  at(X, Y) {
    const u = Math.min(this.nx - 1.001, Math.max(0, (X - this.x0) / this.c)), v = Math.min(this.ny - 1.001, Math.max(0, (Y - this.y0) / this.c));
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * this.nx + i, h = this.h;
    return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + this.nx] * (1 - a) + h[k + this.nx + 1] * a) * b;
  }
  /** raise the field to a triangle's top (site amot) */
  tri(ax, ay, az, bx, by, bz, cx, cy, cz) {
    const { x0, y0, c, nx, ny, h } = this;
    // (most of a limb's triangles are finer than the grid and hold no point of it: out as early as may be)
    const i0 = Math.max(0, Math.ceil(((ax < bx ? (ax < cx ? ax : cx) : bx < cx ? bx : cx) - x0) / c)), i1 = Math.min(nx - 1, Math.floor(((ax > bx ? (ax > cx ? ax : cx) : bx > cx ? bx : cx) - x0) / c));
    if (i0 > i1) return;
    const j0 = Math.max(0, Math.ceil(((ay < by ? (ay < cy ? ay : cy) : by < cy ? by : cy) - y0) / c)), j1 = Math.min(ny - 1, Math.floor(((ay > by ? (ay > cy ? ay : cy) : by > cy ? by : cy) - y0) / c));
    if (j0 > j1) return;
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(d) < 1e-9) return;
    for (let j = j0; j <= j1; j++) {
      const Y = y0 + j * c;
      for (let i = i0; i <= i1; i++) {
        const X = x0 + i * c;
        const l1 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d, l2 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d, l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
        const z = l1 * az + l2 * bz + l3 * cz, k = j * nx + i;
        if (z > h[k]) h[k] = z;
      }
    }
  }
  /** a triangle list p (x, y, z … site amot), indexed or not */
  mesh(p, idx = null) {
    const n = idx ? idx.length : p.length / 3;
    for (let q = 0; q < n; q += 3) {
      const a = (idx ? idx[q] : q) * 3, b = (idx ? idx[q + 1] : q + 1) * 3, c = (idx ? idx[q + 2] : q + 2) * 3;
      this.tri(p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2]);
    }
  }
}

/**
 * The rest of a rigid piece on a field: the lowest pose of its centre of mass that keeps every point of its underside on or
 * above the surface (min over tilt of the largest lift: a convex problem in two slopes, so it ends on three supports round
 * the centre, or against the slope limit). pts: the underside's points [x, y, z, …] about the centre of mass, already
 * turned to their heading (site amot); at: [X, Y]. Returns { z, sx, sy, g }: the centre's height, the slopes dz/dx and
 * dz/dy (to `fine`), and the mean height of the underside over the surface under it (how well it lies).
 */
export function restPose(F, pts, X, Y, max = 0.5, only = 0, fine = 0.006) {
  const n = pts.length / 3, g = new Float64Array(n);
  let sx = 0, sy = 0, z = 0;
  const lift = (a, b) => { let m = -Infinity; for (let i = 0; i < n; i++) { const v = g[i] - a * pts[i * 3] - b * pts[i * 3 + 1]; if (v > m) m = v; } return m; };
  // (the underside's points move a little as it tilts: twice is enough)
  for (let it = 0; it < 2; it++) {
    const kx = 1 / Math.sqrt(1 + sx * sx), ky = 1 / Math.sqrt(1 + sy * sy);
    for (let i = 0; i < n; i++) g[i] = F.at(X + pts[i * 3] * kx - sx * kx * pts[i * 3 + 2], Y + pts[i * 3 + 1] * ky - sy * ky * pts[i * 3 + 2]) - pts[i * 3 + 2] * kx * ky;
    let a = sx, b = sy, st = max / 2, best = lift(a, b);
    while (st > fine) {
      let na = a, nb = b;
      for (let u = -1; u <= 1; u++) for (let v = only ? 0 : -1; v <= (only ? 0 : 1); v++) {
        const p = Math.max(-max, Math.min(max, a + u * st)), q = Math.max(-max, Math.min(max, b + v * st)), m = lift(p, q);
        if (m < best - 1e-7) { best = m; na = p; nb = q; }
      }
      if (na === a && nb === b) st *= 0.5; else { a = na; b = nb; }
    }
    sx = a; sy = b; z = best;
  }
  let s = 0;
  for (let i = 0; i < n; i++) s += z - (g[i] - sx * pts[i * 3] - sy * pts[i * 3 + 1]);
  return { z, sx, sy, g: s / n };
}

/** the lowest points of a point cloud (x, y, z …) on cells of c: the part of it that can touch what lies below */
export function underside(p, c) {
  const m = new Map();
  for (let i = 0; i < p.length; i += 3) {
    const k = Math.round(p[i] / c) * 4096 + Math.round(p[i + 1] / c), q = m.get(k);
    if (q === undefined || p[i + 2] < p[q + 2]) m.set(k, i);
  }
  const out = new Float32Array(m.size * 3);
  let o = 0;
  for (const i of m.values()) { out[o++] = p[i]; out[o++] = p[i + 1]; out[o++] = p[i + 2]; }
  return out;
}
