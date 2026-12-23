// The leaves of a gate and the man who swings them ⚙: nothing opens by itself. A leaf is as far open as the man at its ring has
// drawn it: the gates (choreo/gates.js) and the men (night-watch.js, gates.js) read the same plan, a pure function of the minutes
// since it began. One man, leaf after leaf (Tamid 3:7 speaks of one who opens; the pace is our own).
import { AMAH } from '../../core/units.js';
import { RING } from '../../world/geom.js';
import { LEAF_HOLD } from '../../people/chamber-clips.js';
import { clamp, smooth, lerp } from './core.js';

const PULL = 0.42;            // m/s: the leaf's man along his arc
const WALK = 1.05;            // m/s between the leaves
const TURN = 0.7;             // s to turn on the spot
const LOCK = 7;               // s at the bolt: its key turned twice
const LOCK_AT = 0.5;          // m: the leaf's face before him as he turns the key (clip 'lock')
const R2D = 180 / Math.PI;
const angle = (a, b) => ((b - a + 540) % 360) - 180;

/** where the man stands at a leaf open by f: side +1 = on the side it swings to (he draws it open), -1 = on the other (he pushes) */
export function leafAt(sw, f, side, scale, out, one = false) {
  const th = f * sw.ang, c = Math.cos(th), s = Math.sin(th), k = scale / AMAH;
  const dx = sw.along[0] * c + sw.into[0] * s, dy = sw.along[1] * c + sw.into[1] * s;
  const nx = (sw.into[0] * c - sw.along[0] * s) * side, ny = (sw.into[1] * c - sw.along[1] * s) * side;
  // drawing it he stands past its free edge (it would shut him in against the wall), pushing it on the hinge's side of the ring
  out.right = (ny * dx - nx * dy) * side > 0;         // the ring on his right hand
  const r = sw.w - RING.edge + (one ? LEAF_HOLD.one * (out.right ? 1 : -1) : side > 0 ? LEAF_HOLD.wide : LEAF_HOLD.lat) * side * k, n = sw.face + RING.off + LEAF_HOLD.ahead * k;
  out.X = sw.hinge[0] + dx * r + nx * n; out.Y = sw.hinge[1] + dy * r + ny * n;
  out.h = Math.atan2(-nx, -ny) * R2D;
  return out;
}

/**
 * A shift at a gate. swings: the movable's (world/geom.js leafSwing); steps: ['lock', X, Y, h] | ['leaf', i, f0, f1, side] |
 * ['go', X, Y, h] | ['via', X, Y] (walked through) | ['act', pose, seconds, props after it, phase from, to]; from: where he comes from
 * [X, Y, h]. scale: the man's; one: one hand at the ring (a wicket).
 * → { len (min), leaf0 (min: the first leaf stirs), amount(i, m, before), man(m, out) → { X, Y, h, pose, ph, m (metres walked), held (the last act's props) } }
 */
export function leafShift(swings, from, steps, scale = 1, one = false) {
  const segs = [], at = { X: from[0], Y: from[1], h: from[2] };
  let T = 0, first = NaN, metres = 0, held = null;
  const add = (kind, s, o) => { segs.push({ kind, t0: T, t1: T + s, held, ...o }); T += s; };
  const turn = (h) => { if (Math.abs(angle(at.h, h)) > 4) { add('turn', TURN * Math.max(0.5, Math.abs(angle(at.h, h)) / 120), { X: at.X, Y: at.Y, h0: at.h, h1: h }); at.h = h; } };
  const go = (X, Y, h) => {
    const d = Math.hypot(X - at.X, Y - at.Y) * AMAH;
    if (d > 0.9) {
      const w = Math.atan2(X - at.X, Y - at.Y) * R2D;
      turn(w);
      add('walk', d / WALK, { X0: at.X, Y0: at.Y, X1: X, Y1: Y, h: w, m0: metres, d });
      metres += d; at.h = w;
    } else if (d > 0.02) { add('shift', d / 0.5, { X0: at.X, Y0: at.Y, X1: X, Y1: Y, h0: at.h, h1: h }); at.h = h; }
    at.X = X; at.Y = Y;
    turn(h);
  };
  const o = {};
  for (const st of steps) {
    if (st[0] === 'go') go(st[1], st[2], st[3]);
    else if (st[0] === 'via') go(st[1], st[2], Math.atan2(st[1] - at.X, st[2] - at.Y) * R2D);
    else if (st[0] === 'act') { add('act', st[2], { X: at.X, Y: at.Y, h: at.h, pose: st[1], a: st[4] ?? 0, b: st[5] ?? 1 }); held = st[3] ?? held; }
    else if (st[0] === 'lock') { go(st[1], st[2], st[3]); add('lock', LOCK, { X: at.X, Y: at.Y, h: at.h }); } else {
      const [, i, f0, f1, side] = st, sw = swings[i];
      leafAt(sw, f0, side, scale, o, one); go(o.X, o.Y, o.h);
      if (!(first >= 0)) first = T;
      const arc = Math.abs(f1 - f0) * sw.ang * (sw.w - RING.edge) * AMAH;
      add('leaf', Math.max(2, arc / PULL), { i, f0, f1, side });
      leafAt(sw, f1, side, scale, o, one); at.X = o.X; at.Y = o.Y; at.h = o.h;
    }
  }
  const leaves = swings.map((_, i) => segs.filter((g) => g.kind === 'leaf' && g.i === i));
  const find = (s) => { for (const g of segs) if (s < g.t1) return g; return segs[segs.length - 1]; };
  return {
    len: T / 60, leaf0: (first || 0) / 60, leaf1: (segs.filter((g) => g.kind === 'leaf').pop()?.t1 || 0) / 60, segs,
    /** the minute (into the shift) an act of this pose ends */
    endOf: (pose, n = 0) => (segs.filter((g) => g.pose === pose)[n]?.t1 ?? NaN) / 60,
    /** leaf i's amount m minutes into the shift */
    amount(i, m) {
      const L = leaves[i], s = m * 60;
      if (!L?.length) return NaN;
      let v = L[0].f0;
      for (const g of L) { if (s <= g.t0) break; v = lerp(g.f0, g.f1, smooth(g.t0, g.t1, s)); }
      return v;
    },
    man(m, out) {
      const s = clamp(m * 60, 0, T), g = find(s), q = clamp((s - g.t0) / (g.t1 - g.t0));
      out.ph = undefined; out.m = NaN; out.ring = NaN; out.held = g.held;
      if (g.kind === 'leaf') {
        leafAt(swings[g.i], lerp(g.f0, g.f1, smooth(0, 1, q)), g.side, scale, out, one);
        out.pose = one ? 'leaf_one' : g.side > 0 ? (out.right ? 'leaf_wide_r' : 'leaf_wide_l') : out.right ? 'leaf_r' : 'leaf_l'; out.ring = swings[g.i].hinge[2] + RING.hold;
      } else if (g.kind === 'walk') { out.X = lerp(g.X0, g.X1, q); out.Y = lerp(g.Y0, g.Y1, q); out.h = g.h; out.pose = 'walk'; out.m = g.m0 + q * g.d; } else if (g.kind === 'shift') {
        const e = smooth(0, 1, q); out.X = lerp(g.X0, g.X1, e); out.Y = lerp(g.Y0, g.Y1, e); out.h = g.h0 + angle(g.h0, g.h1) * e; out.pose = 'stand';
      } else { out.X = g.X; out.Y = g.Y; out.h = g.kind === 'turn' ? g.h0 + angle(g.h0, g.h1) * smooth(0, 1, q) : g.h; out.pose = g.kind === 'lock' ? 'lock' : g.pose || 'stand'; if (g.kind === 'lock') out.ph = (q * 2) % 1; else if (g.kind === 'act') out.ph = lerp(g.a, g.b, q); }
      return out;
    },
  };
}
/** the ring's height over his feet as the clip's phase: Z his floor (amot), scale his */
export const ringPhase = (ring, Z, scale) => clamp(((ring - Z) * AMAH / scale - LEAF_HOLD.y[0]) / (LEAF_HOLD.y[1] - LEAF_HOLD.y[0]));

/** a point past the free edge of a leaf open by f: the way round it from one side to the other */
export const roundEdge = (sw, f, past = 1.3) => { const th = f * sw.ang, r = sw.w + past, c = Math.cos(th), s = Math.sin(th); return ['via', sw.hinge[0] + (sw.along[0] * c + sw.into[0] * s) * r, sw.hinge[1] + (sw.along[1] * c + sw.into[1] * s) * r]; };
/** a leaf that ends against a wall: drawn open by f, then pushed on from its other side; and the same back again */
export const openRound = (sws, k, f) => [['leaf', k, 0, f, 1], roundEdge(sws[k], f), ['leaf', k, f, 1, -1]];
export const shutRound = (sws, k, f) => [['leaf', k, 1, f, -1], roundEdge(sws[k], f), ['leaf', k, f, 0, 1]];
/** which leaves of a shift belong to a gate: its leaves' first index in the shift's list */
export const leavesOf = (S, k) => { const L = S.segs.filter((g) => g.kind === 'leaf' && (g.i === k || g.i === k + 1)); return [L[0].t0 / 60, L[L.length - 1].t1 / 60]; };
/** the two leaves at index k opened, or shut, one after the other */
export const openTwo = (k, side) => [['leaf', k, 0, 1, side], ['leaf', k + 1, 0, 1, side]];
export const shutTwo = (k, side) => [['leaf', k + 1, 1, 0, side], ['leaf', k, 1, 0, side]];
/** before the leaves' meeting, its bolt at his right hand */
export function lockStep(sw, side, scale) {
  const a = sw[0], n = (LOCK_AT * scale) / AMAH + a.face, X = a.hinge[0] + a.along[0] * a.w + a.into[0] * n * side, Y = a.hinge[1] + a.along[1] * a.w + a.into[1] * n * side;
  return ['lock', X, Y, Math.atan2(-a.into[0] * side, -a.into[1] * side) * R2D];
}
