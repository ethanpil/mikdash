// Does what burns on the altar really lie there? (dev/pile-check.mjs under Node, sim/dev/tests/altar-fire.js in the app)
import { burnState, pileField, incenseField, FLIGHT } from '../burn-plan.js';
import { turn, tilted } from '../woodpile.js';

export const LIMITS = { float: 0.06, cut: 0.1, out: 0.02 };       // amot: 3 cm of air, 5 cm into what lies under it, 1 cm over the edge

/** the worst of every item of a solved BurnPlan at the minutes `at(item)` returns: [{ key, name, t, float, cut, out }] */
export function checkPlan(plan, at = null) {
  const A = plan.area, out = [], o = {}, st = {}, q = {};
  const when = at || ((it) => [0.02, 0.25, 0.6, 0.95].map((f) => it.t + FLIGHT + 0.001 + (plan.end(it) - it.t - FLIGHT) * f));
  plan.items.forEach((it, k) => {
    const small = it.pile === 'incense', F0 = small ? incenseField(A) : pileField(A), box = small ? A.incense : A.great, S = plan.shapes(it.name);
    const w = { key: it.key, name: it.name, t: 0, float: 0, cut: 0, out: 0, hang: 0, high: 0 };
    for (const t of when(it)) {
      if (!plan.at(k, t, o) || o.off || o.air < 1) continue;
      if (it.flips.some((p) => t > p && t < p + 0.06)) continue;    // on the fork
      const s = burnState(plan.burnt(it, t), it.burn, st).size, v0 = turn(S.p, o.yaw, o.roll);
      for (let i = 0; i < v0.length; i++) v0[i] *= s;
      const v = tilted(v0, o, o.X, o.Y, o.Z);
      // the wood, and what was thrown before it, as it is now
      let F = F0;
      for (let j = 0; j < k; j++) {
        const b = plan.items[j];
        if ((b.pile === 'incense') !== small || !b.pose || Math.hypot(b.pose.X - o.X, b.pose.Y - o.Y) > S.r + plan.shapes(b.name).r) continue;
        if (!plan.at(j, t, q) || q.off || q.air < 1) continue;
        if (F === F0) F = F0.copy();
        const B = plan.shapes(b.name), z = burnState(plan.burnt(b, t), b.burn, st).size, u = turn(B.p, q.yaw, q.roll);
        for (let i = 0; i < u.length; i++) u[i] *= z;
        F.mesh(tilted(u, q, q.X, q.Y, q.Z), B.idx);
      }
      let gap = Infinity, cut = 0, over = 0;
      const side = new Float32Array(8).fill(9);        // the least air under each half of it: a part held at one end only hangs
      for (let i = 0; i < v.length; i += 3) {
        const g = v[i + 2] - F.at(v[i], v[i + 1]);
        gap = Math.min(gap, g); cut = Math.max(cut, -g);
        const dx = v[i] - o.X, dy = v[i + 1] - o.Y;
        for (let b = 0; b < 8; b++) if (dx * Math.cos(b * 0.785) + dy * Math.sin(b * 0.785) > 0 && g < side[b]) side[b] = g;
        over = Math.max(over, box.min[0] - v[i], v[i] - box.max[0], box.min[1] - v[i + 1], v[i + 1] - box.max[1]);
      }
      if (gap > w.float) { w.float = gap; w.t = t; }
      if (cut > w.cut) { w.cut = cut; w.tc = t; }
      if (gap < Infinity) w.high = Math.max(w.high, o.Z - S.r * s * 0.5 - F0.at(o.X, o.Y));   // on how high a heap
      const hang = Math.max(...side);
      if (hang > w.hang) { w.hang = hang; w.th = t; }
      w.out = Math.max(w.out, over);
    }
    out.push(w);
  });
  return out;
}
export const failures = (list, k = 1) => list.filter((w) => w.float > LIMITS.float * k || w.cut > LIMITS.cut * k || w.out > LIMITS.out);
