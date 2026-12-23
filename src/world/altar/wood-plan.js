// Which log lies on which, and whose hand can lay it: the ma'arachah's wood as work (Tamid 2:3–5), as plain numbers. Shared
// by who stages it (sim/choreo/terumat-hadeshen.js) and by who draws it (wood-live.js). No three.js, no clock.
//
// The logs are those of woodpile-laid.js, each at the place where it came to rest. A log may be laid only when all that carry
// it lie there, and taken away only when nothing lies on it; both are looked for near the man whose turn it is.

/** the part of a log on the ground plan: its two ends (site amot) */
const ends = ([X, Y, , yaw, , , , len]) => { const c = Math.cos(yaw) * len / 2, s = Math.sin(yaw) * len / 2; return [X - c, Y - s, X + c, Y + s]; };
function apart(a, b) {                                 // the least distance of two segments in plan
  const o = (p, q, x, y) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
  const A = [a[0], a[1]], B = [a[2], a[3]], C = [b[0], b[1]], D = [b[2], b[3]];
  if (o(A, B, ...C) * o(A, B, ...D) < 0 && o(C, D, ...A) * o(C, D, ...B) < 0) return 0;
  const d = (P, Q, R) => { const x = Q[0] - P[0], y = Q[1] - P[1], t = Math.min(1, Math.max(0, ((R[0] - P[0]) * x + (R[1] - P[1]) * y) / (x * x + y * y || 1))); return Math.hypot(P[0] + x * t - R[0], P[1] + y * t - R[1]); };
  return Math.min(d(A, B, C), d(A, B, D), d(C, D, A), d(C, D, B));
}
const _on = new WeakMap();
/** for each log of a pile the earlier ones it may rest on */
export function supports(recs) {
  let S = _on.get(recs);
  if (!S) {
    const E = recs.map(ends);
    S = recs.map((r, j) => { const out = []; for (let i = 0; i < j; i++) if (apart(E[i], E[j]) < (recs[i][8] + r[8]) * 0.95) out.push(i); return out; });
    _on.set(recs, S);
  }
  return S;
}
const far = (r, at) => Math.hypot(r[0] - at[0], r[1] - at[1]);

/**
 * The night's pile taken down: strokes = [{ t, at: [X, Y] }] in the order of time, one log each (the highest within reach that
 * nothing lies on). Returns { off: [{ i, t }], keep: [the logs that stay, in the order laid] }.
 */
export function takeDown(recs, strokes, reach = 5) {
  const S = supports(recs), n = recs.length, over = new Int16Array(n), there = new Uint8Array(n).fill(1), off = [];
  for (const L of S) for (const i of L) over[i]++;
  for (const k of strokes) {
    let best = -1, bv = -Infinity;
    for (let i = 0; i < n; i++) {
      if (!there[i] || over[i]) continue;
      const d = far(recs[i], k.at), v = recs[i][2] * 2 - 0.35 * d - (d > reach ? 100 + 10 * d : 0);
      if (v > bv) { bv = v; best = i; }
    }
    if (best < 0) break;
    there[best] = 0;
    for (const i of S[best]) over[i]--;
    off.push({ i: best, t: k.t });
  }
  return { off, keep: Array.from({ length: n }, (_, i) => i).filter((i) => there[i]) };
}

/**
 * The new wood: which log each hand lays. keep = what lies there already, last = logs to be left to the end, fly = minutes a
 * log is in the air. take(t, at) → the log for a hand near `at` that lets go at minute t (-1: none can be laid there yet);
 * cost(t, at, n) → how far, on the average, the next n would be from it.
 */
export class BuildUp {
  constructor(recs, keep, { fly = 0.008, last = [] } = {}) {
    this.recs = recs; this.S = supports(recs); this.fly = fly; this.end = new Set(last);
    this.down = new Float64Array(recs.length).fill(Infinity);
    for (const i of keep) this.down[i] = -Infinity;
    this.left = recs.length - keep.length - this.end.size; this.more = recs.length - keep.length;
  }
  best(t, at) {
    let best = -1, bv = Infinity;
    for (let i = 0; i < this.recs.length; i++) {
      if (this.down[i] < Infinity || (this.end.has(i) && this.left > 0)) continue;
      const r = this.recs[i], v = far(r, at) + 0.006 * i + (r[2] - 25) * 0.6;
      if (v < bv && this.S[i].every((k) => this.down[k] <= t)) { bv = v; best = i; }
    }
    return best;
  }
  put(i, t) { this.down[i] = t + this.fly; this.more--; if (!this.end.has(i)) this.left--; }
  undo(i) { this.down[i] = Infinity; this.more++; if (!this.end.has(i)) this.left++; }
  take(t, at) { const i = this.best(t, at); if (i >= 0) this.put(i, t); return i; }
  cost(t, at, n = 4) {
    const L = [];
    let D = 0;
    for (let k = 0; k < n && this.more > 0; k++) { const i = this.best(t + 0.04 * k, at); if (i < 0) { D += 9; continue; } D += far(this.recs[i], at); this.put(i, t + 0.04 * k); L.push(i); }
    for (const i of L.reverse()) this.undo(i);
    return D / n;
  }
}
/** the logs at the pile's shoulders that nothing lies on: burnt down first, and first replaced (the night's wood) */
export function outermost(recs, k, wants) {
  const S = supports(recs), over = new Set(S.flat());
  return recs.map((r, i) => i).filter((i) => !over.has(i) && wants(recs[i])).sort((a, b) => recs[b][2] - recs[a][2]).slice(0, k);
}
