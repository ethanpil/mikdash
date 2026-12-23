// Where what is thrown on the ma'arachah comes to rest, and how far it has burnt (altar-fire). No drawing here: burning.js
// draws it, dev/pile-check.mjs checks it (nothing floats, nothing lies outside the pile, nothing goes through a log).
//
// The parts are thrown on the fire, and "after he throws them, he goes back and arranges them on the fire" (Rambam Ma'aseh
// HaKorbanot 6:4): each flies from the hand to the pile and lies where it settles on the logs, by real contact (rest.js), in
// a free place inside the pile; what is left at night is turned (Temidin uMusafin 1:6). How long each kind takes to burn
// away is a reconstruction ⚙ (limbs "not consumed since evening" are still there before dawn: Tamid 2:1).
import { Field, restPose, underside } from './rest.js';
import { laidLog, turn, tilted } from './woodpile.js';
import * as LAID from './woodpile-laid.js';
import { bedHeight, greatBed } from './pile-shape.js';

export const AMAH = 0.48;
/** minutes until a part is ash, by kind ⚙ */
const BURNS = [[/^bull_|entrails_bull/, 420], [/head/, 270], [/^limb/, 240], [/entrails|innards/, 170], [/eimurim|fats/, 110], [/bird/, 75], [/chavitin|loaf/, 45], [/flour|komets|solet|bazichin/, 24]];
export const burnsFor = (name) => (BURNS.find(([re]) => re.test(name)) || [0, 240])[1];
/** the share of an hour a throw is in the air, in minutes of the clock */
export const FLIGHT = 0.55 / 60;
const TURN = 0.05;                                   // a limb turned over with the fork: 3 s
const cl = (x) => Math.min(1, Math.max(0, x)), sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const stream = (a) => () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/**
 * The burning of a part, `age` minutes after it reached the fire, of `burn`: brown (0..1) the surface seared, char how far the
 * black has crept in from its edges, gloss the melted fat, bubbling, ash the white crust, ember what glows in it, flame the
 * fire feeding on it, size its shrinking to the last crumb of ash.
 */
export function burnState(age, burn, o = {}) {
  const u = age / burn;
  o.brown = sm(0, Math.min(0.12, 14 / burn), u);
  o.char = 0.12 * sm(0.01, 0.06, u) + 0.88 * sm(0.05, 0.55, u);
  o.gloss = sm(0, 0.03, u) * (1 - sm(0.3, 0.6, u));
  o.ash = sm(0.5, 0.95, u);
  o.ember = 0.25 * sm(0.08, 0.3, u) + 0.75 * sm(0.45, 0.8, u);
  o.flame = age < 0 ? 0 : sm(0, 1.2, age) * (1 - 0.35 * sm(0.4, 0.7, u)) * (1 - sm(0.78, 0.96, u));
  o.size = 1 - 0.34 * sm(0.06, 0.75, u) - 0.63 * sm(0.72, 1, u);
  return o;
}

/** the top of the great pile as it lies: the logs over the coals and the tapuach's flank (built once) */
let _pile = null;
export function pileField(area) {
  if (_pile?.key === area.key) return _pile.F;
  const { min: [x0, y0, Z], max: [x1, y1] } = area.great, [tx, ty] = area.tapuach.center, TR = area.tapuach.radius;
  const F = new Field(x0 - 2.5, y0 - 1, x1 + 1, y1 + 1, 0.05, (X, Y) => Math.max(bedHeight(area, X, Y), Z + Math.max(0, 0.84 * (TR - Math.hypot(X - tx, Y - ty)))));
  for (const r of LAID.GREAT) { const g = laidLog(r, 14, 6); F.mesh(g.p, g.idx); }
  _pile = { key: area.key, F };
  return F;
}
let _inc = null;
export function incenseField(area) {
  if (_inc?.key === area.key) return _inc.F;
  const b = area.incense, F = new Field(b.min[0] - 1, b.min[1] - 1, b.max[0] + 1, b.max[1] + 1, 0.05, (X, Y) => bedHeight(area, X, Y));
  for (const r of LAID.INCENSE) { const g = laidLog(r, 14, 6); F.mesh(g.p, g.idx); }
  _inc = { key: area.key, F };
  return F;
}

/**
 * A part's shape for the contact: { p: its surface's points about its middle (site amot, lying as modelled), idx }.
 * Adds the footprint's radius and, for each way it may lie, the points that can touch.
 */
export function shapeOf(p, idx, lie = [0]) {
  let r = 0;
  for (let i = 0; i < p.length; i += 3) r = Math.max(r, Math.hypot(p[i], p[i + 1]));
  return { p, idx, r, lie };
}

/**
 * The plan of what burns: items sorted by the minute they are thrown, each given its rest pose when first asked for.
 * item: { name, t (the minute it leaves the hand), from [X, Y, Z] (site amot), h (its heading there), near [X, Y], burn (minutes; else its kind's × pace),
 *         pile 'great' | 'incense', turns: [minutes it is turned over], seed,
 *         aside: { off, on, end, keys: [{ t, X, Y, Z?, h, dur }] } — drawn off the fire to the altar's side at `off` (Tamid
 *         2:1), moved about there, back on the fire where it lay at `on` (2:5; null: it is not put back), gone at `end` }
 * Off the fire it does not burn on: it is two thirds gone when it is drawn aside, and burns away between `on` and `end`.
 */
export const LEFTOVER = 0.6;
const _st = {};
/** the most air under any half of it (points v, its middle at X, Y): 0 where it is held all round */
function held(F, v, X, Y) {
  let worst = 0;
  for (let b = 0; b < 8; b++) {
    const c = Math.cos(b * 0.785), s = Math.sin(b * 0.785);
    let g = 9;
    for (let i = 0; i < v.length; i += 3) if ((v[i] - X) * c + (v[i + 1] - Y) * s > 0) g = Math.min(g, v[i + 2] - F.at(v[i], v[i + 1]));
    worst = Math.max(worst, g);
  }
  return worst;
}
export class BurnPlan {
  constructor(area, shapes) {
    this.area = area; this.shapes = shapes;          // shapes(name) → shapeOf(…)
    this.items = []; this.solved = 0;
  }
  set(items) {
    this.items = items.filter((it) => Number.isFinite(it.t)).map((it) => ({ ...it, burn: it.burn ?? burnsFor(it.name) * (it.pace ?? 1), pose: null }))
      .filter((it) => this.end(it) > 0)
      .sort((a, b) => a.t - b.t || (a.key < b.key ? -1 : 1));
    this.solved = 0;
    // What lies there at midnight keeps its place on both sides of it, where the rest of the day is not known: its place is
    // chosen first, on the wood and each other alone, and what is thrown before it leaves that place free.
    this.keep = this.items.filter((it) => (it.t < 0 ? 0 : 1440) < this.end(it));
    this.kept = false;
  }
  end(it) { return it.aside ? it.aside.end : it.t + FLIGHT + it.burn; }
  /** minutes item `it` has burnt at t */
  burnt(it, t) {
    const a = t - it.t - FLIGHT, S = it.aside;
    if (!S) return a;
    const off = S.off - it.t - FLIGHT, k = it.burn * LEFTOVER;
    if (t < S.off) return a * k / off;
    return S.on == null || t < S.on ? k : k + (it.burn - k) * (t - S.on) / (S.end - S.on);
  }
  /** pose everything thrown up to minute t (each rests on what lay there before it); within about `ms`: false if some are left */
  upTo(t, ms = Infinity) {
    const t0 = ms < Infinity ? performance.now() : 0;
    while (this.solved < this.items.length && this.items[this.solved].t <= t) { this._solve(this.solved++); if (ms < Infinity && performance.now() - t0 > ms) break; }
    return this.solved >= this.items.length || this.items[this.solved].t > t;
  }
  _solve(k) {
    if (!this.kept) { this.kept = true; for (const o of this.keep) this._place(o, this.keep, []); }
    const it = this.items[k];
    if (!it.pose) this._place(it, this.items, this.keep.filter((o) => o.t > it.t && o.t < this.end(it)));
  }
  _place(it, all, ahead) {
    const S = this.shapes(it.name), A = this.area, small = it.pile === 'incense';
    const box = small ? A.incense : A.great, F0 = small ? incenseField(A) : pileField(A);
    const rnd = stream((Math.imul(it.seed ?? 1, 7919) + Math.round((((it.t % 1440) + 1440) % 1440) * 10)) ^ 0x51d);
    const { min: [x0, y0, Z], max: [x1, y1] } = box, R = Math.min(S.r, small ? 0.4 : 1.9);
    const heart = small ? [(x0 + x1) / 2, (y0 + y1) / 2] : greatBed(A).heart;
    // where it is thrown: over the pile's edge and in among the flames, short of the heart
    let near = it.near;
    if (!near) {
      const f = it.from || [heart[0], y0 - 1.1], dx = heart[0] - f[0], dy = heart[1] - f[1], d = Math.hypot(dx, dy) || 1;
      // where the throw comes over the pile's edge (a bird is thrown from the south-east horn, ten amot off), and on from there
      const edge = Math.max(0, dx > 0 ? (x0 - f[0]) / dx : (x1 - f[0]) / (dx || -1e9), dy > 0 ? (y0 - f[1]) / dy : (y1 - f[1]) / (dy || -1e9)) * d, reach = Math.min(d, edge + 1.2 + 2.1 * rnd());
      near = [f[0] + dx / d * reach + (rnd() - 0.5) * 0.9, f[1] + dy / d * reach + (rnd() - 0.5) * 0.4];
    }
    const act = [];
    for (const o of all) { if (o === it) break; if (o.pose && (o.pile === 'incense') === small && this.end(o) > it.t && !(o.aside?.on === null && o.aside.off <= it.t)) act.push(o); }
    // the free place nearest to it: inside the pile with the whole part, on top of the wood, clear of what lies there
    const inset = small ? 0.1 : 0.12, cand = [];
    for (let n = 0; n < 90; n++) {
      const a = n * 2.39996, q = 0.3 * Math.sqrt(n) * (small ? 0.35 : 1);
      const X = Math.min(x1 - inset - R, Math.max(x0 + inset + R, near[0] + Math.cos(a) * q)), Y = Math.min(y1 - inset - R, Math.max(y0 + inset + R, near[1] + Math.sin(a) * q));
      const h0 = F0.at(X, Y);
      let lo = h0, hi = h0, bare = 0;                   // bare: how much of its round has no wood under it
      for (let b = 0; b < 8; b++) { const v = F0.at(X + Math.cos(b * 0.785) * R * 0.8, Y + Math.sin(b * 0.785) * R * 0.8); lo = Math.min(lo, v); hi = Math.max(hi, v); if (v < Z + (small ? 0.15 : 0.7)) bare++; }
      let c = 0.5 * Math.hypot(X - near[0], Y - near[1]) + 1.1 * (hi - lo) + 2.5 * Math.max(0, Z + (small ? 0.3 : 1.15) - lo);
      c += 9 * bare;
      for (const o of act) {
        const d = Math.hypot(X - o.pose.X, Y - o.pose.Y), left = 1 - 0.55 * cl(this.burnt(o, it.t) / o.burn), m = (R + this.shapes(o.name).r * left) * 0.86;
        if (d < m) c += 6 * (1 - d / m) + 0.6;
      }
      for (const o of ahead) {
        const d = Math.hypot(X - o.pose.X, Y - o.pose.Y), m = S.r + this.shapes(o.name).r;
        if ((o.pile === 'incense') === small && d < m) c += 60 * (1 - d / m) + 20;
      }
      cand.push([c, X, Y]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    const base = it.h != null ? -it.h * Math.PI / 180 + (S.y0 || 0) : rnd() * 6.283;
    // tried coarsely in a few of these places, headings and ways up; then the best one settled properly
    const max = small ? 0.6 : 0.7;
    let best = null;
    for (let n = 0; n < 9 && (n < 3 || best.hang > 0.3); n++) {
      const [c, X, Y] = cand[n];
      const F = this._over(F0, act, X, Y, R, it.t);
      for (let m = 0; m < 3; m++) for (const roll of S.lie) {
        const yaw = base + (m - 1) * 0.7 + (rnd() - 0.5) * 0.3, q = restPose(F, underside(turn(S.p, yaw, roll), 0.2), X, Y, max, 0, 0.08);
        const pts = underside(turn(S.p, yaw, roll), 0.2), hang = held(F, tilted(pts, q, X, Y, q.z), X, Y);   // on both its sides, not by one end
        const high = q.z - F0.at(X, Y);              // (not on the top of a heap, nor on edge, while there is room beside it)
        const e = c * 0.35 + 1.6 * Math.max(0, high - 1) + 1.8 * Math.hypot(q.sx, q.sy) + 4 * Math.max(0, hang - 0.12) + q.g * 1.6 + 0.4 * (q.z - F.at(X, Y)) + (roll === S.lie[0] ? 0 : 0.03);
        if (!best || e < best.e) best = { e, X, Y, yaw, roll, F, hang };
      }
    }
    it.yaw = best.yaw; it.roll = best.roll;
    it.under = act;                                  // what lay there before it: it may rest on them
    // turned over, about where it lay
    const land = it.t + FLIGHT, end = this.end(it), life = end - land;
    it.flips = (it.turns || []).filter((tt) => tt > it.t + 5 && tt < end - 8);
    // when its place is settled anew: now and then as it burns; oftener where it lies on others; as it or they are turned,
    // and as one of them is gone
    const on = act.filter((o) => Math.hypot(o.pose.X - best.X, o.pose.Y - best.Y) < S.r + this.shapes(o.name).r), n = on.length ? 20 : 8, T = [];
    for (let i = 0; i <= n; i++) T.push(land + life * i / n);
    it.moves = it.flips.flatMap((q) => [q, q + TURN]);
    for (const o of on) {
      const e = this.end(o), b = o.burn * (o.aside ? 0.4 : 1);
      it.moves.push(...o.moves, e - 0.3 * b, e - 0.2 * b, e - 0.1 * b, e - 0.01, e + 0.3);
    }
    it.moves = [...new Set(it.moves)].filter((q) => q > land && q < end);
    T.push(...it.moves);
    it.kt = T.sort((a, b) => a - b);
    it.keys = []; it.lean = []; it.fine = it.kt.map(() => false);
    this._key(it, S, 0, it.pose = {}, best);
  }
  /**
   * As it burns it shrinks, and what is under it burns away. How it leans goes slowly from how it came to rest to how it would
   * lie on the bare logs, shrunk; how high it lies is measured anew at moments of its burning (it.kt), each on the wood and the
   * older parts as they are by then (made when first asked for; between two it creeps). So it never jumps to another balance:
   * what rests on it follows, too.
   */
  _key(it, S, n, out = {}, at = it.pose) {
    const small = it.pile === 'incense', F0 = small ? incenseField(this.area) : pileField(this.area), max = small ? 0.6 : 0.7;
    const t = it.kt[n], X = at.X, Y = at.Y, now = it.flips.filter((q) => q + TURN <= t + 1e-6).length, roll = it.roll + Math.PI * now;
    const shape = (size) => { const v = turn(S.p, it.yaw, roll); if (size !== 1) for (let i = 0; i < v.length; i++) v[i] *= size; return v; };
    const v = shape(n ? burnState(this.burnt(it, t), it.burn, _st).size : 1);
    // the older parts near it at that minute; how it leans on them when it comes to lie so
    let g = it.lean[now], F = this._over(F0, it.under, X, Y, S.r, t);
    const t0 = now ? it.flips[now - 1] + TURN : it.t + FLIGHT;
    if (!g) {
      const q = restPose(now && t > t0 + 0.01 ? this._over(F0, it.under, X, Y, S.r, t0) : F, underside(now ? shape(burnState(this.burnt(it, t0), it.burn, _st).size) : v, 0.1), X, Y, max);
      const e = restPose(F0, underside(shape(0.7), 0.1), X, Y, max);
      g = it.lean[now] = { x: q.sx, y: q.sy, ex: e.sx, ey: e.sy };
    }
    const w = sm(0.05, 0.8, (this.burnt(it, t) - this.burnt(it, t0)) / (it.burn - this.burnt(it, t0)));
    out.X = X; out.Y = Y; out.sx = g.x + (g.ex - g.x) * w; out.sy = g.y + (g.ey - g.y) * w;
    const p = tilted(v, out, X, Y, 0);
    let gap = Infinity;
    for (let i = 0; i < p.length; i += 3) gap = Math.min(gap, p[i + 2] - F.at(p[i], p[i + 1]));
    out.Z = -gap - 0.025;
    it.keys[n] = out;
    return out;
  }
  /** the pile with those of `act` that lie about (X, Y) on it at minute t */
  _over(F0, act, X, Y, R, t) {
    let F = F0;
    const o = {};
    for (const b of act) {
      const S = this.shapes(b.name);
      if (Math.hypot(b.pose.X - X, b.pose.Y - Y) > R + S.r || !this.at(b, t, o) || o.air < 1 || o.off) continue;
      if (F === F0) F = F0.near(X, Y, R * 1.3 + 0.3);
      const s = burnState(this.burnt(b, t), b.burn, _st).size, v = turn(S.p, o.yaw, o.roll);
      for (let i = 0; i < v.length; i++) v[i] *= s;
      F.mesh(tilted(v, o, o.X, o.Y, o.Z), S.idx);
    }
    return F;
  }
  /** how high the middle of `it` is over flat ground it lies on, off the fire */
  middle(it) { const S = this.shapes(it.name), k = burnState(it.burn * LEFTOVER, it.burn, _st).size; S.under ??= -S.p.reduce((m, v, i) => (i % 3 === 2 ? Math.min(m, v) : m), 0); return S.under * k; }
  /**
   * Where item k (its place in the order, or itself) is at minute t: null before the throw and after its end; else writes o { X, Y, Z, yaw, roll, sx, sy, air
   * (0..1 of its flight, 1 lying), age }.
   */
  at(k, t, o) {
    const it = typeof k === 'number' ? this.items[k] : k;
    if (t < it.t || t >= this.end(it) || !it.pose) return null;
    const p = it.pose;
    const f = (t - it.t) / FLIGHT;
    o.age = this.burnt(it, t);
    o.off = false;
    o.air = cl(f);
    if (f < 1) {
      const a = it.from || [p.X, p.Y, p.Z + 1];
      o.X = a[0] + (p.X - a[0]) * f; o.Y = a[1] + (p.Y - a[1]) * f;
      // a low arc from the hands (the apex a little over them)
      o.Z = a[2] + (p.Z - a[2]) * f + (0.9 + 0.12 * Math.hypot(p.X - a[0], p.Y - a[1])) * f * (1 - f) * 2;
      const h = it.h != null ? -it.h * Math.PI / 180 + (this.shapes(it.name).y0 || 0) : it.yaw, w = f * f;
      o.yaw = h + (it.yaw - h) * f; o.roll = it.roll * f; o.sx = p.sx * w; o.sy = p.sy * w;
      return o;
    }
    const T = it.kt, S0 = this.shapes(it.name);
    let n = Math.min(it.at ?? 0, T.length - 2);
    while (n > 0 && T[n] > t) n--;
    while (n < T.length - 2 && T[n + 1] <= t) n++;
    it.at = n;
    let a = it.keys[n] || this._key(it, S0, n), b = it.keys[n + 1] || this._key(it, S0, n + 1);
    // (measured once more half way, and so on where that is not where the two ends put it: something under it is falling in)
    while (it.under.length && !it.fine[n] && T[n + 1] - T[n] > 0.04) {
      T.splice(n + 1, 0, (T[n] + T[n + 1]) / 2); it.keys.splice(n + 1, 0, undefined);
      const m = this._key(it, S0, n + 1), good = Math.abs(m.Z - (a.Z + b.Z) / 2) < 0.03 && Math.abs(a.Z - b.Z) < 0.1 && T[n + 2] - T[n] < 5;
      it.fine.splice(n, 1, good, good);
      if (t < T[n + 1]) b = m; else { a = m; n++; }
      it.at = n;
    }
    const g = T[n + 1] > T[n] ? cl((t - T[n]) / (T[n + 1] - T[n])) : 1;
    for (const q of ['X', 'Y', 'Z', 'sx', 'sy']) o[q] = a[q] + (b[q] - a[q]) * g;
    o.yaw = it.yaw; o.roll = it.roll;
    // turned over on the fork: lifted as it goes over
    for (const q of it.flips) if (t >= q) { const w = sm(0, TURN, t - q); o.roll += Math.PI * w; if (w < 1) o.Z += 0.7 * Math.sin(Math.PI * w); }
    const S = it.aside;
    if (S && t >= S.off) {
      // over the pile's edge on the fork, then sliding on the altar top before it
      o.off = S.on == null || t < S.on;
      const put = (a, b, w) => { for (const q of ['X', 'Y', 'Z', 'yaw', 'roll', 'sx', 'sy']) o[q] = a[q] + (b[q] - a[q]) * w; }, lie = { ...o };
      let a = lie, b = a, u = 1, lift = 0;
      const ground = (q) => { const v = q.h == null ? it.yaw : -q.h * Math.PI / 180; return { X: q.X, Y: q.Y, Z: q.Z ?? this.area.great.min[2] + this.middle(it), yaw: v, roll: 0, sx: 0, sy: 0 }; };
      for (const q of S.keys) {
        if (t < q.t) break;
        a = b; b = q.rest ? lie : ground(q); u = cl((t - q.t) / (q.dur || TURN));
        lift = Math.max(0, Math.max(a.Z, b.Z) - Math.min(a.Z, b.Z) - 0.3);
        if (u < 1 && b !== a) break;
      }
      put(a, b, u);
      if (u < 1) o.Z = a.Z + (b.Z - a.Z) * (b.Z < a.Z ? sm(0.35, 1, u) : sm(0, 0.65, u)) + 0.5 * Math.min(1, lift) * Math.sin(Math.PI * u);
    }
    return o;
  }
}
