// The slaughter (Zevachim 3:1; Tamid 4:1): the man on his knees at the throat of the animal bound on its right side
// (animal-clips.js 'bound'), the blade across the throat and drawn to and fro (Chullin 2:3), the left hand holding the
// head back by the jaw. One pose for each height at which a neck lies.
//   slaughterStation(kind, X, Y, heading = 180)   the animal's kind, its place (amot) and heading as bound
//     → { pose, p: [X, Y], h, throat: [X, Y, Z above the floor] }: where the slaughterer's own actor stands, which pose
//   holdStation(kind, X, Y, heading = 180)   → { pose, p, h }: the same for the man who holds its legs together, on his
//     right (they were bound fore leg to hind leg, not tied: Tamid 4:1); receiveStation(…): for the one with the basin
// ⚙ The stance, and that the neck lies so, are reconstruction: the sources give the order and the cut, not the posture.
import { Vector3 } from 'three';

const V = (x, y, z) => new Vector3(x, y, z), A = 0.48;
/** m, in the bound animal's own frame (x: to its right side = away from the slaughterer; y up; z: toward its tail):
 *  the throat under the blade, and the jaw under the left palm */
const NECK = {
  slaughter_low: { cut: [0.333, 0.321, -0.523], jaw: [0.46, 0.30, -0.62] },
  slaughter_goat: { cut: [0.43, 0.231, -0.472], jaw: [0.56, 0.235, -0.57] },
  slaughter_ram: { cut: [0.395, 0.399, -0.65], jaw: [0.52, 0.375, -0.76] },
  slaughter_bull: { cut: [0.43, 0.483, -0.975], jaw: [0.6, 0.47, -1.2] },
};
const POSE = { lamb: 'slaughter_low', ewe: 'slaughter_low', goat: 'slaughter_goat', she_goat: 'slaughter_goat', ram: 'slaughter_ram', bull: 'slaughter_bull' };
/** the shanks of the upper fore leg and hind leg, where he holds them (the same frame):
 *  toward the tail, clear of the slaughterer's elbow */
const LEGS = {
  lamb: [[-0.106, 0.333, 0.02], [-0.035, 0.328, 0.16]], goat: [[-0.108, 0.255, 0.04], [-0.035, 0.25, 0.135]],
  ram: [[-0.133, 0.403, 0.02], [-0.056, 0.394, 0.18]], bull: [[-0.184, 0.52, 0.05], [-0.077, 0.504, 0.24]],
};
const LIKE = { ewe: 'lamb', she_goat: 'goat' }, HOLD_AHEAD = 0.44;
/** where the throat lies before the man (m, for a man of 1.67 m): how far ahead */
const AHEAD = { slaughter_low: 0.59, slaughter_goat: 0.55, slaughter_ram: 0.6, slaughter_bull: 0.62 };
/** the blade: from the hilt toward its point (his right, up, behind him) */
const BLADE = V(-0.66, -0.64, 0.38).normalize();

export function slaughterClips({ keyKneel, fist, openHand }) {
  const out = {};
  for (const [name, N] of Object.entries(NECK)) {
    const F = AHEAD[name], y = N.cut[1], up = y - 0.35;
    const jaw = [N.jaw[2] - N.cut[2], N.jaw[1], -(F + N.jaw[0] - N.cut[0])];
    out[name] = {
      frames: 24, loop: true, rate: 0.8, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const k = r.dims.H / 1.67, s = Math.sin(ph * Math.PI * 2), b = 1 - up * 1.6;
        keyKneel(P, r);
        P.rot('pelvis', -20 * b, 0, 0); P.rot('spine', -18 * b, -3, 0); P.rot('chest', -13 * b, -4 + 3 * s, 0); P.rot('neck', 2, 0, 0); P.rot('head', -16, 4, 0);
        for (const [q, sg] of [['l', -1], ['r', 1]]) { P.rot(`thigh_${q}`, -2 + 20 * b, 0, 4 * sg); P.rot(`shin_${q}`, -90, 0, 0); P.rot(`foot_${q}`, -70, 0, 0); }
        // 15 cm of the blade lie before the throat at rest; it is drawn 5 cm to and fro
        const c = V(0, y, -F * k).addScaledVector(BLADE, -(0.15 + 0.05 * s) * k);
        fist(P, r, 'r', c, BLADE, V(-0.3, -0.5, -0.8), { elbow: [0.9, 0.2, 0.5] });
        openHand(P, 'l', V((jaw[0] - 0.02) * k, jaw[1] + 0.03, jaw[2] * k + 0.08), V(0.9, 0.1, 0.2), V(0.15, -0.25, -1), { curl: 34, icurl: 28, thumb: 30, elbow: [0.9, 0.1, 0.4] });
      },
    };
  }
  const F = V(0, -0.5, -0.866), N = V(0, -0.866, 0.5);
  for (const [kind, L] of Object.entries(LEGS)) {
    const w = Math.hypot(L[1][0] - L[0][0], L[1][2] - L[0][2]) / 2 + 0.01, shank = kind === 'bull' ? 0.03 : 0.012;
    out[`hold_legs_${kind}`] = {
      frames: 16, loop: true, rate: 0.3,
      fn(P, r, ph) {
        const k = r.dims.H / 1.67, tug = 0.004 * Math.sin(ph * Math.PI * 4), b = 1 - (L[0][1] - 0.35) * 2.2;
        keyKneel(P, r);
        P.rot('pelvis', -14 * b, 0, 0); P.rot('spine', -18 * b, 0, 0); P.rot('chest', -14 * b, 0, 0); P.rot('neck', 2, 0, 0); P.rot('head', -14, 0, 0);
        for (const [q, sg] of [['l', -1], ['r', 1]]) {
          P.rot(`thigh_${q}`, -2 + 14 * b, 0, 4 * sg); P.rot(`shin_${q}`, -90, 0, 0); P.rot(`foot_${q}`, -70, 0, 0);
          const at = V(sg * w, L[q === 'l' ? 0 : 1][1] + tug, -HOLD_AHEAD * k).addScaledVector(F, -0.078 * k).addScaledVector(N, -shank - 0.014);
          openHand(P, q, at, V(-sg, 0, 0), F, { curl: 62, icurl: 58, thumb: 34, elbow: [0.8, 0.1, 0.5] });
        }
      },
    };
  }
  return out;
}


/** a point of the animal's own frame (x to its right, z toward its tail; m) on the site */
const onSite = (X, Y, heading, x, z) => { const a = (heading * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a); return [X + (x * c - z * s) / A, Y - (x * s + z * c) / A]; };

export function slaughterStation(kind, X, Y, heading = 180) {
  const pose = POSE[kind] || 'slaughter_low', { cut } = NECK[pose];
  return { pose, p: onSite(X, Y, heading, cut[0] - AHEAD[pose], cut[2]), h: (heading + 90) % 360, throat: [...onSite(X, Y, heading, cut[0], cut[2]), cut[1] / A] };
}
export function holdStation(kind, X, Y, heading = 180) {
  const k = LEGS[kind] ? kind : LIKE[kind] || 'lamb', [f, h] = LEGS[k], x = (f[0] + h[0]) / 2, z = (f[2] + h[2]) / 2, a = Math.atan2(f[0] - h[0], h[2] - f[2]);
  return { pose: `hold_legs_${k}`, p: onSite(X, Y, heading, x - HOLD_AHEAD * Math.cos(a), z - HOLD_AHEAD * Math.sin(a)), h: (heading + 90 + (a * 180) / Math.PI + 360) % 360 };
}
/** he who receives the blood (pose 'receive', the basin in his right hand): on his knees before the throat, facing the
 *  tail, his basin's middle under the cut and a palm outward from it, clear of the slaughterer's head and arm */
export function receiveStation(kind, X, Y, heading = 180) {
  const { cut } = NECK[POSE[kind] || 'slaughter_low'], b = kind === 'bull' ? 0.09 : 0.06, x = cut[0] - b, z = cut[2] - 0.13;
  // ahead of him is (−sin 15°, cos 15°), his right hand (−cos, −sin); the basin 0.47 m ahead and 0.11 to the right
  return { pose: 'receive', p: onSite(X, Y, heading, x + 0.47 * 0.259 + 0.11 * 0.966, z - 0.47 * 0.966 + 0.11 * 0.259), h: (heading + 180 + 15) % 360 };
}
