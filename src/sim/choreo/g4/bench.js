// What lies on the tables, hearths and floors of the chambers while men work there: each thing from the minute a hand puts it down to
// the minute a hand takes it up, a pure function of the day's minute. The figures' scripts say when (g4/lib.js Itin: a step's end is the
// moment a thing changes hands); a thing of one kind is drawn by whichever actor of its kind is free. Actors are made when first wanted
// and only while someone is near.
import { within } from '../../lib/core.js';
import { observerNear } from './lib.js';

export class Bench {
  constructor(seed = 1, range = 34) { this.seed = seed; this.range = range; this.places = []; this.pool = new Map(); }
  reset() { this.places = []; this.hide(); }
  /** a place of work: its things are looked after only while the visitor is within range of at ([X, Y, Z]) */
  place(at) {
    const items = [];
    this.places.push({ at, items });
    const api = {
      items,
      /** name lies at (X, Y, Z), heading h, from t0 to t1 (minutes of the day) */
      lie(name, X, Y, Z, h, t0, t1) { if (t1 - t0 > 1e-6) items.push({ name, X, Y, Z, h, t0, t1 }); return api; },
    };
    return api;
  }
  update(ctx, t) {
    const pool = this.pool;
    for (const q of pool.values()) q.n = 0;
    for (let i = 0; i < this.places.length; i++) {
      const p = this.places[i];
      if (!ctx.everywhere && !observerNear(ctx, p.at, this.range)) continue;
      for (let k = 0; k < p.items.length; k++) {
        const it = p.items[k];
        if (!within(t, it.t0, it.t1)) continue;
        let q = pool.get(it.name);
        if (!q) pool.set(it.name, (q = { n: 0, a: [] }));
        let s = q.a[q.n];
        if (s === undefined) {
          let a = null;
          try { a = ctx.people?.spawnProp?.(it.name, { seed: this.seed + q.n }) || null; } catch { a = null; }
          a?.setVisible?.(false);
          s = q.a[q.n] = { a, on: false, X: NaN, Y: NaN, Z: NaN, h: NaN };
        }
        q.n++;
        if (!s.a) continue;
        if (s.X !== it.X || s.Y !== it.Y || s.Z !== it.Z) { s.X = it.X; s.Y = it.Y; s.Z = it.Z; s.a.setSite(it.X, it.Y, it.Z); }
        if (s.h !== it.h) { s.h = it.h; s.a.setHeading(it.h); }
        if (!s.on) { s.on = true; s.a.setVisible(true); }
      }
    }
    for (const q of pool.values()) for (let i = q.n; i < q.a.length; i++) if (q.a[i].on) { q.a[i].on = false; q.a[i].a.setVisible(false); }
  }
  hide() { for (const q of this.pool.values()) for (const s of q.a) if (s?.on) { s.on = false; s.a.setVisible(false); } }
  dispose() { for (const q of this.pool.values()) for (const s of q.a) s?.a?.dispose?.(); this.pool.clear(); }
}

/** minutes a man needs to put a thing down with a reach (half of the clip each way) */
export const LAY_MIN = 0.045;
/** one reach: he goes down with `a` in his hands (right[, left]), it changes hands at the end of the first half, he comes up with `b` → the minute */
export function reachStep(it, pose, h, a, b, o = {}) {
  const w = (n) => (Array.isArray(n) ? { prop: n[0], left: n[1] } : { prop: n || null });
  const d = o.min || LAY_MIN;
  it.stand(d * 0.55, h, { at: o.at, pose, phase: (k) => 0.55 * k, turn: false, ...w(a) });
  const m = it.T;
  it.stand(d * 0.45, h, { at: o.at, pose, phase: (k) => 0.55 + 0.45 * k, turn: false, ...w(b) });
  return m;
}
/** where a man at `at` facing h (deg) has the point (x right, z ahead; metres), and where he stands to have it at `to` */
const AMAH_M = 0.48;
export const atHand = (at, h, x, z) => { const a = (h * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a); return [at[0] + (s * z + c * x) / AMAH_M, at[1] + (c * z - s * x) / AMAH_M]; };
export const standFrom = (to, h, x, z, Z) => { const p = atHand([0, 0], h, x, z); return [to[0] - p[0], to[1] - p[1], Z]; };
