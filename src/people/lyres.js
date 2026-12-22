// The Levites' two lyres and the hands that play them (Arachin 2:3–6, 13b; Tehillim 33:2; docs/decisions/actions-real.md).
//
// One description serves the instrument's model (props.js), its place on the body, the hands (clips.js play_kinnor,
// play_nevel, hold_kinnor, hold_nevel) and the plucked string's swing (system.js), so the fingertip meets the string the
// model draws. Both are plucked with the fingers: David "played with his hand" (I Shmuel 16:23); no source names a
// plectrum for the Levites. The shapes follow the lyres on Judean coins of the period; how they are held and which string
// sounds when are reconstruction ⚙.
//
// The instrument's own frame (m): x along the yoke, y up the strings, −z its face (the side the right hand plays; the left
// hand is behind the strings). It rests on the left hip and forearm, leaning out a little at the top.
import { Vector3, Matrix4, Euler } from 'three';

const D = Math.PI / 180;
const span = (n, w) => (i) => -w / 2 + (i * w) / (n - 1);
export const LYRES = {
  kinnor: {
    strings: 7,                                    // "the kinnor of the Mikdash was of seven strings" (Arachin 13b)
    tail: { y: 0.026, z: -0.041, x: span(7, 0.12) }, bridge: { y: 0.1, z: -0.05, x: span(7, 0.128) }, yoke: { y: 0.405, z: -0.0135, x: span(7, 0.17) },
    at: [-0.15, 0.9, -0.18], rot: [-9, -18, 9],     // its foot's middle on the body (rest pose, figure 1.67 m), degrees
    // the plucks of one turn of the clip: [string, how far up it from the bridge (0) to the yoke (1)]
    plucks: [[1, 0.36], [3, 0.38], [5, 0.42], [4, 0.36], [2, 0.34], [4, 0.4], [6, 0.44], [3, 0.38]],
  },
  nevel: {
    strings: 10,                                   // "with a ten-stringed nevel" (Tehillim 33:2)
    tail: { y: 0.05, z: -0.062, x: span(10, 0.13) }, bridge: { y: 0.15, z: -0.083, x: span(10, 0.15) }, yoke: { y: 0.69, z: -0.017, x: span(10, 0.225) },
    at: [-0.145, 0.8, -0.2], rot: [-8, -16, 7],
    plucks: [[2, 0.3], [5, 0.33], [7, 0.37], [4, 0.32], [8, 0.38], [3, 0.31]],
  },
};
/** the instrument's own frame → the figure's rest frame, as a rotation (about its foot) */
export const lyreRot = (L) => new Matrix4().makeRotationFromEuler(new Euler(L.rot[0] * D, L.rot[1] * D, L.rot[2] * D, 'ZXY'));
/** a point of string i, u = 0 at the bridge … 1 at the yoke (instrument frame) */
export const stringAt = (L, i, u, out = new Vector3()) => out.set(
  L.bridge.x(i) + (L.yoke.x(i) - L.bridge.x(i)) * u, L.bridge.y + (L.yoke.y - L.bridge.y) * u, L.bridge.z + (L.yoke.z - L.bridge.z) * u);

/** pluck k of the turn is let go at this phase of the clip */
export const PLUCK = { let: 0.55 };                // of its share of the clip
export const pluckPhase = (L, k) => (k + PLUCK.let) / L.plucks.length;
/** the strings sounding at this phase: [{ i, age (in plucks since it was let go) }], the last two */
export function sounding(L, phase, out = []) {
  const n = L.plucks.length, q = (((phase % 1) + 1) % 1) * n - PLUCK.let, k = Math.floor(q);
  out.length = 0;
  for (let b = 0; b < 2; b++) out.push({ i: L.plucks[(((k - b) % n) + n) % n][0], age: q - k + b });
  return out;
}
