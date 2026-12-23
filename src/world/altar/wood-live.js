// The ma'arachah's wood as it is worked (Tamid 2:2–5): every log is taken off by a fork and laid on by a hand, at the minute
// the rite's own plan gives (sim/choreo/terumat-hadeshen.js, altar-night.js), and flies from that hand to the place where it
// lies. Nothing here grows by itself. All of it a pure function of the clock, so a jump finds the pile as it stands then.
//
//   new LiveWood(A, { recs, geos, material, name })   one pile, one mesh: the logs in the order they come, drawn up to the last
//     .plan(p)    p = { base (the minute its day begins: before the first stroke), off: [{ i, t }] (a log falls to coals under a
//                 fork), keep: [i …], lays: [{ i, t, from: [X, Y, Z], h (deg), x (across him) }] in order, light (the minute it
//                 is lit), last: [i …] (the shoulder's logs, which the night burns away) }
//     .night(l)   [{ t, from, h, x }]: the night's wood, each in the place of one of `last`, burnt away before it
//   new LiveBoards(…)  the two gizrin: .lay([{ k, t, from, h, burn }])
import { Mesh, BufferGeometry, Quaternion, Vector3, Matrix4, Group, OctahedronGeometry } from 'three';
import { singleInstance } from '../../render/warmup.js';
import { mergeGeometries } from '../geom.js';

const DAY = 1440, mod = (x) => ((x % DAY) + DAY) % DAY;
/** minutes a log is in the air; minutes it takes to break down under the fork; minutes it takes the fire to char it ⚙ */
export const FLY = 0.42 / 60, FALL = 2.4 / 60, CHAR = 24;
const MOVERS = 8, LEVELS = 24;
const cl = (x) => Math.min(1, Math.max(0, x)), sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const _c = new Vector3(), _p = new Vector3(), _d = new Vector3(), _e = new Vector3(), _q = new Quaternion(), _i = new Quaternion(), _s = new Vector3(), _m = new Matrix4();

/** the middle and the axis of a laid log in the world's frame */
function lie(r, AMAH) {
  const [X, Y, Z, yaw, , sx, sy] = r, x = Math.cos(yaw), y = Math.sin(yaw);
  return { c: new Vector3(X * AMAH, Z * AMAH, -Y * AMAH), a: new Vector3(x, sx * x + sy * y, -y).normalize() };
}
/** the matrix of a log on its way from the hand to its place, k = 0 … 1 */
function flying(L, w, k, AMAH) {
  const h = w.h * Math.PI / 180, s = Math.sin(h), c = Math.cos(h);
  _d.set(w.x ? c : s, -0.12, w.x ? s : -c).normalize();
  if (_d.dot(L.a) < 0) _d.negate();
  _q.setFromUnitVectors(L.a, _d).slerp(_i.identity(), sm(0, 0.9, k));
  _p.set(w.from[0] * AMAH, w.from[2] * AMAH, -w.from[1] * AMAH);
  const D = _p.distanceTo(L.c);
  _p.lerp(L.c, k); _p.y += (0.1 + 0.12 * D) * 4 * k * (1 - k);
  return _m.compose(_p, _q, _s.set(1, 1, 1)).multiply(_M.makeTranslation(-L.c.x, -L.c.y, -L.c.z));
}
const _M = new Matrix4();
/** … breaking down into the coals under the fork */
function falling(L, k, seed) {
  _e.set(Math.sin(seed * 2.4), 0, Math.cos(seed * 2.4));
  _q.setFromAxisAngle(_e, 0.5 * k * k);
  _p.copy(L.c); _p.y -= 0.17 * k * k; _p.addScaledVector(_e, 0.05 * k);
  const z = 1 - 0.55 * k * k;
  return _m.compose(_p, _q, _s.set(z, z * (1 - 0.35 * k), z)).multiply(_M.makeTranslation(-L.c.x, -L.c.y, -L.c.z));
}

/** the number of entries of a sorted list with u ≤ x */
const upTo = (a, x) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m].u <= x) lo = m + 1; else hi = m; } return lo; };

class Live {
  /** the logs' geometries as one, with where each begins; the burn painting as the full fire leaves it */
  constructor(A, { recs, geos, material, name }) {
    this.A = A; this.recs = recs; this.n = recs.length; this.last = NaN;
    this.lies = recs.map((r) => lie(r, A.AMAH));
    this.v = [0]; this.k = [0];
    for (const g of geos) { this.v.push(this.v.at(-1) + g.attributes.position.count); this.k.push(this.k.at(-1) + g.index.count); }
    const g = this.g = mergeGeometries(geos, false);
    this.idx = g.index.array.slice();
    this.burn = g.attributes.mkBurn;
    this.full = this.burn.array.slice();
    this.level = new Float32Array(this.n).fill(1);
    this.group = new Group();
    this.group.name = name;
    this.material = material;
    this.mesh = this.part(g, `${name}:${material.name || 'firewood'}`);
  }
  part(g, name) {
    const m = new Mesh(g, this.material);
    m.name = name; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false;
    this.group.add(m);
    return m;
  }
  /** a mesh that draws one log out of the whole (the same buffers) */
  single() {
    const g = new BufferGeometry();
    for (const k in this.g.attributes) g.setAttribute(k, this.g.attributes[k]);
    g.setIndex(this.g.index.clone());                  // (in the logs' own order: the pile's changes)
    g.index.array.set(this.idx);
    g.setDrawRange(0, 0);
    if (!this.g.boundingSphere) this.g.computeBoundingSphere();
    g.boundingSphere = this.g.boundingSphere;
    const m = this.part(g, this.mesh.name);
    m.visible = false; m.frustumCulled = false;
    if (this.mesh.userData.mkSingle) singleInstance(m);      // (made after the boot: drawn as the others are, or the wood compiles a second program)
    return m;
  }
  show(m, i, matrix) {
    m.geometry.setDrawRange(this.k[i], this.k[i + 1] - this.k[i]);
    if (matrix) m.matrix.copy(matrix); else m.matrix.identity();
    m.matrixWorldNeedsUpdate = true;
    m.visible = true;
  }
  /** how far each log is charred: lev(i) in 0 … 1 */
  paint(lev) {
    let any = false;
    const a = this.burn.array, f = this.full;
    for (let i = 0; i < this.n; i++) {
      const c = Math.round(lev(i) * LEVELS) / LEVELS;
      if (c === this.level[i]) continue;
      this.level[i] = c; any = true;
      for (let q = this.v[i] * 4; q < this.v[i + 1] * 4; q += 4) { a[q] = f[q] * c; a[q + 1] = f[q + 1] * c; a[q + 2] = f[q + 2] * c; }   // (the fourth: how open it lies)
    }
    if (any) this.burn.needsUpdate = true;
  }
}

export class LiveWood extends Live {
  constructor(A, o) {
    super(A, o);
    const all = Array.from({ length: this.n }, (_, i) => i);
    this.P = null; this.N = []; this.order = null; this.shown = this.n;
    this.all = all;
    this.movers = Array.from({ length: MOVERS }, () => this.single());
    this.tail = [];
    this.nights = [];
    const w = this;
    this.group.userData = {
      kind: 'pile', id: o.name, billets: this.n, logs: o.recs,
      plan: (p) => w.plan(p), night: (l) => { w.nights = l || []; w.fit(); },
      get amount() { return w.shown / w.n; }, get openAmount() { return w.shown / w.n; },
      /** which logs lie there now (their numbers), for the checks */
      list: (t) => w.lying(t),
    };
  }
  plan(p) { this.src = p; this.fit(); }
  fit() {
    const p = this.src;
    if (!p) return;
    const u = (t) => mod(t - p.base), P = { keep: p.keep, light: u(p.light), last: p.last || [] };
    P.off = p.off.map((o) => ({ i: o.i, u: u(o.t) })).sort((a, b) => a.u - b.u);
    P.lays = p.lays.filter((o) => o.i >= 0).map((o) => ({ ...o, u: u(o.t) })).sort((a, b) => a.u - b.u);
    // before the first log is laid: what stays, then what the forks take, the last to fall first
    P.A = [...p.keep, ...P.off.map((o) => o.i).reverse()];
    P.B = [...p.keep, ...P.lays.map((o) => o.i)];
    P.turn = P.lays.length ? P.lays[0].u : 0;
    this.K = new Set(p.keep);
    // the night: the shoulder's logs burn away in the evening, one by one, and each new one is laid where one is wanting
    const tail = P.last.filter((i) => P.B.indexOf(i) >= P.B.length - P.last.length), l = this.nights.map((o) => ({ ...o, u: u(o.t) })).sort((a, b) => a.u - b.u);
    P.tail = tail.map((i, k) => { const on = l.filter((_, j) => j % tail.length === k); return { i, on, off: on.map((o, j) => (j ? Math.max(on[j - 1].u + 60, o.u - 40) : l[0].u - 75 + 14 * k)) }; });
    P.night = l.length ? Math.min(...P.tail.flatMap((x) => x.off)) : Infinity;
    while (this.tail.length < tail.length) this.tail.push(this.single());
    this.P = P; this.order = null; this.last = NaN;
  }
  setOrder(o) {
    if (this.order === o) return;
    this.order = o;
    const a = this.g.index.array;
    let q = 0;
    for (const i of o) { const s = this.idx.subarray(this.k[i], this.k[i + 1]); a.set(s, q); q += s.length; }
    this.g.index.needsUpdate = true;
  }
  /** how far log i is charred at u */
  charred(i, u, late) {
    const P = this.P;
    if (this.K.has(i) || u < P.turn) return 1;
    if (late) for (const T of P.tail) if (T.i === i) for (let j = T.on.length - 1; j >= 0; j--) if (u >= T.on[j].u) return sm(0, CHAR, u - T.on[j].u);
    return sm(0.3, CHAR, u - P.light);
  }
  update(t) {
    const P = this.P;
    if (!P || t === this.last) return;
    this.last = t;
    const u = mod(t - this.src.base), AM = this.A.AMAH, up = u >= P.turn, late = u >= P.night;
    let nm = 0, count;
    const mover = (i, m) => { if (nm < this.movers.length) this.show(this.movers[nm++], i, m); };
    if (!up) {
      this.setOrder(P.A);
      const gone = upTo(P.off, u);
      count = this.n - gone;
      for (let q = gone - 1; q >= 0 && u - P.off[q].u < FALL; q--) mover(P.off[q].i, falling(this.lies[P.off[q].i], (u - P.off[q].u) / FALL, P.off[q].i));
    } else {
      this.setOrder(P.B);
      const left = upTo(P.lays, u);
      let land = left;
      for (let q = left - 1; q >= 0 && u - P.lays[q].u < FLY; q--) { land = q; mover(P.lays[q].i, flying(this.lies[P.lays[q].i], P.lays[q], (u - P.lays[q].u) / FLY, AM)); }
      count = P.keep.length + land;
    }
    // the night's: each of the shoulder's logs by itself while one of them is wanting
    let wanting = false;
    if (late) for (const T of P.tail) { T.st = this.tailAt(T, u); if (T.st !== 'lies') wanting = true; }
    this.tail.forEach((m, k) => {
      const T = P.tail[k];
      if (!wanting || !T || T.st === null) { m.visible = false; return; }
      this.show(m, T.i, T.st === 'lies' ? null : T.st < 0 ? falling(this.lies[T.i], -T.st, T.i) : flying(this.lies[T.i], T.w, T.st, AM));
    });
    if (wanting) count -= P.tail.length;
    this.shown = count + (wanting ? P.tail.filter((T) => T.st === 'lies').length : 0);
    for (let q = nm; q < this.movers.length; q++) this.movers[q].visible = false;
    let e = 0;
    const o = this.order;
    for (let q = 0; q < count; q++) e += this.k[o[q] + 1] - this.k[o[q]];
    this.g.setDrawRange(0, e);
    this.mesh.visible = e > 0;
    this.paint((i) => this.charred(i, u, late));
  }
  /** 'lies', null (burnt away), a number > 0 (in the air) or < 0 (falling to coals) */
  tailAt(T, u) {
    let st = 'lies';
    for (let j = 0; j < T.on.length; j++) {
      if (u < T.off[j]) return st;
      if (u - T.off[j] < FALL) return -Math.max(1e-3, (u - T.off[j]) / FALL);
      st = null;
      if (u < T.on[j].u) return st;
      if (u - T.on[j].u < FLY) { T.w = T.on[j]; return Math.max(1e-3, (u - T.on[j].u) / FLY); }
      st = 'lies';
    }
    return st;
  }
  lying(t) {
    const P = this.P;
    if (!P) return this.all;
    const u = mod(t - this.src.base);
    const L = u < P.turn ? P.A.slice(0, this.n - upTo(P.off, u)) : P.B.slice(0, P.keep.length + upTo(P.lays, u - FLY));
    return u < P.night ? L : L.filter((i) => { const T = P.tail.find((x) => x.i === i); return !T || this.tailAt(T, u) === 'lies'; });
  }
}

/** the two gizrin of the morning and of the afternoon (Yoma 2:5), each laid by a hand, burnt away in `burn` minutes */
export class LiveBoards extends Live {
  constructor(A, o) {
    super(A, o);
    this.mesh.visible = false;
    this.each = o.recs.map(() => this.single());
    this.list = [];
    this.group.visible = false;
    const w = this;
    this.group.userData = { kind: 'pile', id: o.name, lay: (l) => { w.list = l || []; w.last = NaN; }, get amount() { return w.each.filter((m) => m.visible).length / 2; } };
  }
  update(t) {
    if (t === this.last) return;
    this.last = t;
    const lev = this.level.slice();
    this.each.forEach((m, k) => {
      m.visible = false;
      for (const w of this.list) {
        if (w.k !== k) continue;
        const e = mod(t - w.t);
        if (e > w.burn) continue;
        this.show(m, k, e < FLY ? flying(this.lies[k], w, e / FLY, this.A.AMAH) : e > w.burn - 1.5 ? falling(this.lies[k], (e - w.burn + 1.5) / 1.5, k) : null);
        lev[k] = sm(0.5, 0.45 * w.burn, e - (w.dry || 0));
        break;
      }
    });
    this.group.visible = this.each.some((m) => m.visible);
    this.paint((i) => lev[i]);
  }
}

const CAST = 0.5 / 60;
/** shovelfuls in the air */
export class AshCast {
  constructor(A, material, merge) {
    const lumps = [];
    // (many small round clots, closest at the middle: a few big ones read as a flight of stones)
    for (let i = 0; i < 72; i++) {
      const a = i * 2.4, u = (i + 0.5) / 72, r = 0.105 * u, g = new OctahedronGeometry(0.0035 + 0.0085 * ((i * 0.618) % 1) ** 2, 1);
      g.scale(1.25, 0.8, 1); g.translate(Math.cos(a) * r, (1 - 0.6 * u) * 0.05 * Math.sin(i * 5.1), Math.sin(a) * r * 1.5);
      lumps.push(g);
    }
    this.group = new Group(); this.group.name = 'altar.ash-cast';
    this.meshes = Array.from({ length: 4 }, () => { const m = new Mesh(undefined, material); m.visible = false; m.frustumCulled = false; this.group.add(m); return m; });
    const g = merge(lumps, false);
    for (const m of this.meshes) m.geometry = g;
    this.list = []; this.last = NaN; this.AMAH = A.AMAH;
    this.group.userData = { kind: 'cast', id: 'altar.ash-cast', cast: (l) => { this.list = (l || []).map((c) => ({ ...c, t: mod(c.t) })).sort((a, b) => a.t - b.t); this.last = NaN; } };
    A.group.add(this.group);
  }
  update(t) {
    if (t === this.last) return;
    this.last = t;
    let n = 0;
    for (const c of this.list) {
      const e = mod(t - c.t);
      if (e >= CAST || n >= this.meshes.length) continue;
      const k = e / CAST, m = this.meshes[n++], z = 1 + 1.3 * k;
      m.position.set(c.from[0], c.from[2], -c.from[1]).lerp(_p.set(c.to[0], c.to[2], -c.to[1]), k).multiplyScalar(this.AMAH);
      m.position.y += 0.9 * k * (1 - k);
      m.rotation.set(2 * k, c.t * 7, k); m.scale.set(z, 1 + 0.6 * k, z);
      m.visible = true;
    }
    for (let q = n; q < this.meshes.length; q++) this.meshes[q].visible = false;
  }
}
