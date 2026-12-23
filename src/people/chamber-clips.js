// The poses of the work in the chambers (chamber.js adds them once the first view stands). clips.js hands its helpers in.
//   draw_pail   the fellow of the wheelman at the well (world/courts/well-plan.js): his left hand takes the pail by its bail
//               as it hangs over the mouth and brings it in over the trough, his right goes under its base and tips it; he
//               gives it back to the rope. Phase = the seconds of TAKE / HOLD.end: the pail is placed by the same plan, so that
//               his hands are where it is. Scale 1.
import { Vector3 } from 'three';
import { smooth } from './util.js';
import { WELL, HOLD, TAKE, wellAt, wellState, toMan } from '../world/courts/well-plan.js';
import { AMAH } from '../core/units.js';

const V = (x, y, z) => new Vector3(x, y, z);
const D2R = Math.PI / 180;

export function chamberClips({ stance, fist, openHand }) {
  const o = wellState(), P0 = V(), N = V(), E = V();
  toMan([0, 1, 0], N, true); toMan([1, 0, 0], E, true);
  const side = (s) => V((s === 'r' ? 1 : -1) * 0.215, 0.83, -0.06);
  return {
    draw_pail: {
      frames: 100, loop: false, rate: 1 / HOLD.end,
      fn(P, r, ph) {
        const h = ph * HOLD.end;
        wellAt(TAKE[0] + Math.min(HOLD.end - 1e-3, Math.max(1e-3, h)), o);
        const p = toMan(o.P, P0), q = o.tilt * D2R;
        const reach = smooth(0.15, HOLD.grab, h) * (1 - smooth(HOLD.go, HOLD.end, h));
        const under = smooth(HOLD.right[0], HOLD.right[1], h) * (1 - smooth(HOLD.leave[0], HOLD.leave[1], h));
        // he turns with it: toward the mouth for it, to the trough with it
        const turn = reach * (p.x < 0 ? 26 * Math.min(1, -p.x / 0.6) : -30 * Math.min(1, p.x / 0.3));
        const out = reach * smooth(0.25, 0.6, -p.x), low = under * (1 - smooth(0.5, 1.5, q));
        stance(P, r, { px: -0.05 * out + 0.03 * under, pz: -0.03 * reach + 0.06 * low, pp: -10 * low, dy: -0.012 * reach - 0.05 * low, py: turn * 0.35, sy: turn * 0.3, cy: turn * 0.4, lean: -9 * out - 16 * low, chest: -5 * out - 8 * low,
          ny: turn * 0.15, hy: turn * 0.35, neck: -3 * reach, head: -14 * reach - 4 * low, lz: -0.05, rz: 0.05, lx: -0.03, rx: 0.02 });
        // the left hand on the bail beside the rope's knot
        const g = p.clone().addScaledVector(N, 0.058); g.y -= 0.022;
        const c = side('l').lerp(g, reach);
        const shut = smooth(HOLD.grab - 0.3, HOLD.grab, h) * (1 - smooth(HOLD.go, HOLD.go + 0.25, h));
        const th = V(0.35, 0, -0.95).lerp(N.clone().add(V(0, 0.25, 0)), reach), fg = V(-0.1, -1, -0.15).lerp(V(-0.35, -0.55, -0.8), reach);
        fist(P, r, 'l', c, th, fg, { curl: 26 + 60 * shut, icurl: 20 + 60 * shut, thumb: 10 + 34 * shut, elbow: [0.6, -1, 0.35] });
        // the right under the base, near its rim
        const W = WELL.pail, sn = Math.sin(q), cs = Math.cos(q);
        const b = p.clone().addScaledVector(E, (sn * W.h) * AMAH); b.y -= (W.bail + cs * W.h) * AMAH;
        const n = E.clone().multiplyScalar(-sn); n.y += cs;                    // up the pail's axis, away from the palm
        const e = E.clone().multiplyScalar(cs); e.y += sn;                     // the side of the base toward him, as it turns up
        const f = e.clone().multiplyScalar(-1);
        const w = b.clone().addScaledVector(e, 0.05 + 0.085).addScaledVector(n, -0.03);
        const cR = side('r').lerp(w, under), fR = V(0.1, -1, -0.15).lerp(f, under), tR = V(-0.35, 0, -0.95).lerp(new Vector3().crossVectors(f, n), under);
        openHand(P, 'r', cR, tR, fR, { curl: 26 - 8 * under, icurl: 20 - 8 * under, thumb: 14, elbow: [0.7, -1, 0.35] });
      },
    },
  };
}
