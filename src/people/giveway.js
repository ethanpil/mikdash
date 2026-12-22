// Nobody walks through anybody: men whose ways cross, or who come down one path at once, give way to each other by half a
// step where they are drawn (their scripts are left as they are; footwork.js answers for the step aside). Each keeps to
// his own right of a man who comes toward him; of two who go the same way one takes the right and one the left. A man
// at work (his hands on something) keeps his place and the others go round him. A function of where they are and how
// they face, eased over a few frames (docs/decisions/actions-real.md). No allocation per frame.
const R = 0.52, SIDE = 0.12, CELLS = 512;
export const GIVE_M = 34;            // within so many metres of the eye
const IDLE = /^(stand|hold_|carry|walk_hold|torch$|staff$|sway)/;
/** how readily he gives way: walking 1, standing about 0.25, at work 0 */
export const yields = (clip) => (clip._yields ??= clip.stride ? 1 : IDLE.test(clip.name || '') && !/hold_legs/.test(clip.name) ? 0.25 : 0);

const head = new Int32Array(CELLS), hash = (i, j) => ((i * 73856093) ^ (j * 19349663)) & (CELLS - 1);
let N = 0, next = new Int32Array(256), X = new Float64Array(256), Y = new Float64Array(256), Z = new Float64Array(256), H = new Float64Array(256), W = new Float64Array(256);
/** where each has moved to, metres: read after giveWay() */
export let OX = new Float64Array(256), OZ = new Float64Array(256);
export function begin() { N = 0; }
/** x, y, z: world metres; yaw: his rotation about y; w: yields(clip) → his place in OX, OZ */
export function add(x, y, z, yaw, w) {
  if (N === X.length) { const g = (a) => { const b = new a.constructor(a.length * 2); b.set(a); return b; }; next = g(next); X = g(X); Y = g(Y); Z = g(Z); H = g(H); W = g(W); OX = g(OX); OZ = g(OZ); }
  X[N] = x; Y[N] = y; Z[N] = z; H[N] = yaw; W[N] = w; OX[N] = OZ[N] = 0;
  return N++;
}
function push(a, dx, dz, amount, sgn, cos) {
  // to his right (−sgn·cos: of two going one way the second takes the left)
  const s = SIDE * (sgn > 0 ? 1 : -cos), nx = dx + Math.cos(H[a]) * s, nz = dz - Math.sin(H[a]) * s, l = Math.hypot(nx, nz) || 1;
  OX[a] += (nx / l) * amount; OZ[a] += (nz / l) * amount;
}
export function giveWay() {
  head.fill(-1);
  for (let i = 0; i < N; i++) {
    const ci = Math.floor(X[i]), cj = Math.floor(Z[i]);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (let j = head[hash(ci + a, cj + b)]; j >= 0; j = next[j]) {
        if (Math.floor(X[j]) !== ci + a || Math.floor(Z[j]) !== cj + b) continue;
        const w = W[i] + W[j], dx = X[i] - X[j], dz = Z[i] - Z[j], d2 = dx * dx + dz * dz;
        if (w === 0 || d2 >= R * R || Math.abs(Y[i] - Y[j]) > 1) continue;
        const d = Math.sqrt(d2), cos = Math.cos(H[i] - H[j]);
        if (W[i]) push(i, dx, dz, ((R - d) * W[i]) / w, 1, cos);
        if (W[j]) push(j, -dx, -dz, ((R - d) * W[j]) / w, -1, cos);
      }
    }
    const h = hash(ci, cj); next[i] = head[h]; head[h] = i;
  }
  for (let i = 0; i < N; i++) { const l = Math.hypot(OX[i], OZ[i]); if (l > R) { OX[i] *= R / l; OZ[i] *= R / l; } }
}
