// The rejoicing of the water drawing (Sukkah 5:1–4). An example of a structure that stands on certain dates only, with
// fires of its own: the four golden lampstands of the women's court, fifty amot high (Sukkah 52b), four bowls each. The
// ladders, the lighting, the dance and the procession at cockcrow are still to be staged (docs/decisions/festivals.md).
import { CylinderGeometry, SphereGeometry, Matrix4, MathUtils } from 'three';
import { festivalModule, datedSet, datedFires } from '../festival/kit.js';
import { m2w, AMAH } from '../../../core/units.js';

const Z0 = 6, TALL = 50;
export const LAMPSTANDS = [[318, 296], [318, 365], [345, 296], [345, 365]];   // Ezrat Nashim, clear of the axis ⚙
const BOWL = 1.7;                                 // amot from the shaft to a bowl's middle ⚙
export const BOWLS = LAMPSTANDS.flatMap(([X, Y], i) => [0, 1, 2, 3].map((k) => {
  const a = MathUtils.degToRad(45 + 90 * k);
  return { id: `sbh.lamp-${i}-${k}`, lamp: i, pos: [X + BOWL * Math.cos(a), Y + BOWL * Math.sin(a), Z0 + TALL] };
}));

/** a turned shaft on a stepped base, two crossed arms and four open bowls */
function lampstand(b, X, Y) {
  const at = (g, x, y, z) => { const p = m2w(x, y, z); return g.applyMatrix4(new Matrix4().makeTranslation(p.x, p.y, p.z)); };
  const cyl = (r0, r1, z0, z1, n = 20) => at(new CylinderGeometry(r1 * AMAH, r0 * AMAH, (z1 - z0) * AMAH, n), X, Y, Z0 + (z0 + z1) / 2);
  const M = 'gold_vessel';
  b.geo(cyl(2.2, 2.0, 0, 0.6), M); b.geo(cyl(1.5, 1.2, 0.6, 1.4), M); b.geo(cyl(0.9, 0.55, 1.4, 3), M);
  b.geo(cyl(0.5, 0.32, 3, TALL - 1.1), M);
  for (let z = 8; z < TALL - 3; z += 8) b.geo(at(new SphereGeometry(0.72 * AMAH, 18, 10), X, Y, Z0 + z), M);   // the knops
  for (const k of [0, 1]) {
    const g = new CylinderGeometry(0.13 * AMAH, 0.13 * AMAH, 2 * BOWL * AMAH, 10);
    g.rotateZ(Math.PI / 2).rotateY(Math.PI / 4 + (k * Math.PI) / 2);
    b.geo(at(g, X, Y, Z0 + TALL - 1.0), M);
  }
  for (const q of BOWLS) if (LAMPSTANDS[q.lamp][0] === X && LAMPSTANDS[q.lamp][1] === Y) b.geo(at(new CylinderGeometry(0.95 * AMAH, 0.35 * AMAH, 0.9 * AMAH, 20), q.pos[0], q.pos[1], q.pos[2] - 0.45), M);
}
const LIT = 8, EACH = 6 / BOWLS.length;           // minutes into sbh-lighting (FESTIVAL_ACTIONS): one bowl after another

export default festivalModule({
  importance: 3,
  always: true,                                   // the lampstands stand there by day too
  bounds: [[262, 263, 6], [395, 398, 40]],
  init({ ctx }) {
    return { fires: datedFires(ctx, BOWLS.map((q) => ({ id: q.id, kind: 'brazier', pos: q.pos, size: 1.3 }))), stands: datedSet(ctx, 'sbh.lampstands', (b) => { for (const [X, Y] of LAMPSTANDS) lampstand(b, X, Y); }) };
  },
  update({ ctx }, S) {
    const occ = ctx.time.occasions || [];
    const on = occ.includes('sbh-evening') || occ.includes('sbh-night');
    S.stands.show(on); S.fires.show(on);
  },
  parts: {
    'sbh-lighting': {
      update({ sim }, m) { BOWLS.forEach((q, i) => sim.fireWant(q.id, m >= LIT + i * EACH ? 1 : 0)); },
    },
    'sbh-dancing': { lead: 0, update({ sim }) { for (const q of BOWLS) sim.fireWant(q.id, 1); } },
    'sbh-dancing-late': { lead: 0, update({ sim }) { for (const q of BOWLS) sim.fireWant(q.id, 1); } },
    'sbh-cockcrow': { lead: 0, lag: 20, update({ sim }) { for (const q of BOWLS) sim.fireWant(q.id, 0.8); } },
  },
});
