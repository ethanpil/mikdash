// A rope that is wound on a drum and pulled: one laid rope (material 'rope') as two meshes that only change how much of
// themselves they show, so nothing is rebuilt in play and its strands travel with it.
//   Span   the free part: grows from its lower (loaded) end, so the strands go up and down with the load
//   Coil   the part on a drum, a child of the wheel: it lies where it was laid and turns with it
// Lengths in metres; the parent of a Span is at the world's origin.
import { Mesh, BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

const TILE = 0.12, UP = new Vector3(0, 1, 0), _d = new Vector3();

/** rings of `sides` points along at(i) → { p, a, b } (a, b: two unit vectors across it), index in the order of the rings */
function tube(n, sides, r, step, at) {
  const pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const { p, a, b } = at(i);
    for (let k = 0; k <= sides; k++) {
      const t = (k / sides) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nx = a[0] * c + b[0] * s, ny = a[1] * c + b[1] * s, nz = a[2] * c + b[2] * s;
      pos.push(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r); nor.push(nx, ny, nz); uv.push((k / sides) * TILE, typeof step === 'function' ? step(i) : i * step);
    }
    if (i < n) for (let k = 0; k < sides; k++) { const q = i * (sides + 1) + k, w = q + sides + 1; idx.push(q, w, q + 1, q + 1, w, w + 1); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** a rope that lies still along points (metres) in a plane x = const: bent over a sheave, its strands going on over the bend */
export function strand(pts, r, sides = 7) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  return tube(pts.length - 1, sides, r, (i) => cum[i], (i) => {
    const p = pts[Math.max(0, i - 1)], q = pts[Math.min(pts.length - 1, i + 1)], ty = q[1] - p[1], tz = q[2] - p[2], l = Math.hypot(ty, tz) || 1;
    return { p: pts[i], a: [1, 0, 0], b: [0, -tz / l, ty / l] };
  });
}

export class Span {
  constructor(mat, name, { length, r, sides = 7, step = 0.04 }) {
    const n = Math.ceil(length / step);
    this.step = step; this.per = sides * 6; this.n = n;
    // (a × b must point along it: the ring runs counter-clockwise seen from its upper end)
    this.mesh = new Mesh(tube(n, sides, r, step, (i) => ({ p: [0, i * step, 0], a: [1, 0, 0], b: [0, 0, 1] })), mat);
    this.mesh.name = name;
    this.mesh.castShadow = false; this.mesh.receiveShadow = true;
  }
  /** from the load at (x, y, z) up to (X, Y, Z); its last ring may pass that point by less than a step, behind the drum */
  set(x, y, z, X, Y, Z) {
    const m = this.mesh, L = _d.set(X - x, Y - y, Z - z).length();
    m.position.set(x, y, z);
    m.quaternion.setFromUnitVectors(UP, _d.multiplyScalar(1 / Math.max(1e-6, L)));
    m.geometry.setDrawRange(0, Math.max(1, Math.min(this.n, Math.ceil(L / this.step))) * this.per);
  }
}

export class Coil {
  /** wound on a drum about x: R (to the rope's middle), max = the most that is wound (rad), pitch a turn, x0 its first turn,
   *  phi(u) = the angle on the drum, from up toward +z, of the rope wound at u */
  constructor(mat, name, { R, r, max, pitch, x0, phi, sides = 6, seg = 30 }) {
    const du = (Math.PI * 2) / seg, n = Math.ceil(max / du);
    this.du = du; this.per = sides * 6; this.n = n;
    const back = phi(1) > phi(0);
    const at = (i) => { const f = phi(i * du), c = Math.cos(f), s = Math.sin(f); return { p: [x0 + (pitch * i * du) / (Math.PI * 2), c * R, s * R], a: back ? [0, c, s] : [1, 0, 0], b: back ? [1, 0, 0] : [0, c, s] }; };
    this.mesh = new Mesh(tube(n, sides, r, du * R, at), mat);
    this.mesh.name = name;
    this.mesh.castShadow = false; this.mesh.receiveShadow = true;
  }
  set(u) { this.mesh.geometry.setDrawRange(0, Math.max(0, Math.min(this.n, Math.ceil(u / this.du))) * this.per); }
}
