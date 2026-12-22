// The people and animals who are there now, as small marks from above, when the map is very near: a disc with a point the
// way one faces, linen white for a kohen, sky blue for a Levite, sand for an Israelite, rose for a woman; an animal is a
// long brown shape with its head. Taken from the live figures (ctx.people) and from those the service has in place
// but does not draw, being far from the visitor (the choreography runtime), a few times a second, only those in view, as
// five paths over the plan: the plan is not drawn again.
import { AMAH } from '../../core/units.js';

export const KINDS = ['kohen', 'levite', 'man', 'woman', 'animal'];
const memo = new Map();
function kindOf(role, animal) {
  if (animal) return 4;
  let k = memo.get(role);
  if (k === undefined) { k = /kohen|segan/.test(role) ? 0 : /levi/.test(role) ? 1 : /woman|girl/.test(role) ? 3 : 2; memo.set(role, k); }
  return k;
}
const BIG = { bull: 2.3, lamb: 0.85, goat: 0.95, ram: 1, dove: 0.25, pigeon: 0.25, turtledove: 0.25 }; // half a body's length, amot

/** view: { x0, x1, y0, y1 (site amot), sx(X), sy(Y), k }; → { d: [a path for each of KINDS], count } */
export function peopleMarks(people, view, runtime = null) {
  const d = ['', '', '', '', ''], out = { d, count: 0 };
  const sys = people?.system;
  if (!sys) return out;
  const { k } = view;
  const mark = (wx, wy, wz, heading, role, animal, scale) => {
    const X = wx / AMAH, Y = -wz / AMAH, Z = wy / AMAH;
    if (X < view.x0 || X > view.x1 || Y < view.y0 || Y > view.y1 || Z < -2 || Z > 34) return; // (not below ground, nor on the roofs)
    if (out.count >= 400) return;
    out.count++;
    const x = view.sx(X), y = view.sy(Y), h = (heading * Math.PI) / 180, i = kindOf(role, animal);
    const fx = Math.sin(h), fy = -Math.cos(h); // the way it faces, on the screen
    const f = (v) => v.toFixed(1);
    if (!animal) {
      const r = Math.max(3.2, 0.4 * k), c = 0.62, s = 0.785; // where the point leaves the disc
      d[i] += `M${f(x + fx * r * 1.6)} ${f(y + fy * r * 1.6)}L${f(x + (fx * c - fy * s) * r)} ${f(y + (fy * c + fx * s) * r)}A${f(r)} ${f(r)} 0 1 1 ${f(x + (fx * c + fy * s) * r)} ${f(y + (fy * c - fx * s) * r)}Z`;
      return;
    }
    const L = (BIG[role] ?? 0.95) * scale, a = Math.max(3.2, L * k), b = Math.max(1.8, L * 0.42 * k), deg = f((Math.atan2(fy, fx) * 180) / Math.PI), r = Math.max(1.5, L * 0.27 * k);
    d[i] += `M${f(x - fx * a)} ${f(y - fy * a)}A${f(a)} ${f(b)} ${deg} 1 1 ${f(x + fx * a)} ${f(y + fy * a)}A${f(a)} ${f(b)} ${deg} 1 1 ${f(x - fx * a)} ${f(y - fy * a)}ZM${f(x + fx * a * 1.1 - r)} ${f(y + fy * a * 1.1)}a${f(r)} ${f(r)} 0 1 1 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 1 ${f(-2 * r)} 0Z`;
  };
  const crowd = (c) => {
    for (let i = 0; i < c.count; i++) mark(c.x[i], c.y[i], c.z[i], (-c.yaw[i] * 180) / Math.PI, c.role[i], !!c.arch[i]?.isAnimal, 1);
  };
  const figure = (a) => { const p = a.object3D.position; mark(p.x, p.y, p.z, a.heading || 0, a.role || '', a.kind === 'animal', a.scale || 1); };
  for (const a of sys.actors) if (a.visible && !a.disposed && a.kind !== 'prop') figure(a);
  for (const e of runtime?.entries || []) {
    if (!e.relevant) continue;
    for (const p of e.pools) for (const s of p.slots) if (s.want && !s.shown && s.actor?.object3D && !s.actor.visible && s.actor.kind !== 'prop') figure(s.actor);
    for (const c of e.crowds) if (c.want && c.crowd?.x && !c.crowd.visible) crowd(c.crowd);
  }
  for (const c of sys.crowds) if (c.visible) crowd(c);
  return out;
}
