// Running water as a tube along its ballistic path: thicker where it leaves, drawn thin as it quickens, a little uneven.
// The material is the still water's (no program of its own). Metres, world directions.
import { Mesh, BufferGeometry, BufferAttribute } from 'three';

const G = 9.81;
export class Stream {
  constructor(mat, name, { rings = 12, sides = 7 } = {}) {
    const n = (rings + 1) * (sides + 1), g = new BufferGeometry(), idx = [], uv = new Float32Array(n * 2);
    this.rings = rings; this.sides = sides;
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3), 3));
    for (let i = 0; i <= rings; i++) for (let k = 0; k <= sides; k++) {
      const q = i * (sides + 1) + k, w = q + sides + 1;
      uv[q * 2] = k / sides * 0.1; uv[q * 2 + 1] = i * 0.05;
      if (i < rings && k < sides) idx.push(q, q + 1, w, q + 1, w + 1, w);
    }
    g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mesh = new Mesh(g, mat);
    this.mesh.name = name; this.mesh.visible = false; this.mesh.frustumCulled = false;
    this.mesh.castShadow = false; this.mesh.receiveShadow = true;
  }
  /**
   * From (x, y, z) with the level speed (vx, vz) m/s down to the height y1; r = its half width across at the start (rw: across
   * the way it goes, when it is a sheet), head, tail 0..1 = how far down it has come and how much of its beginning is gone; t: seconds (the unevenness).
   */
  set(x, y, z, vx, vz, y1, r, rw = r, head = 1, tail = 0, t = 0) {
    const m = this.mesh, P = m.geometry.attributes.position, N = m.geometry.attributes.normal, T = Math.sqrt((2 * Math.max(0.01, y - y1)) / G);
    if (head <= tail) { m.visible = false; return; }
    m.visible = true;
    const v = Math.hypot(vx, vz), hx = v > 1e-3 ? vx / v : 1, hz = v > 1e-3 ? vz / v : 0, v0 = Math.max(0.35, v);
    let n = 0;
    for (let i = 0; i <= this.rings; i++) {
      const s = T * (tail + ((head - tail) * i) / this.rings), vy = -G * s, sp = Math.max(1e-3, Math.hypot(v, vy)), thin = Math.sqrt(v0 / Math.max(v0, sp));
      const wob = 1 + 0.14 * Math.sin(s * 46 - t * 38) + 0.08 * Math.sin(s * 91 - t * 61);
      const px = x + vx * s, py = y - 0.5 * G * s * s, pz = z + vz * s;
      // across the way it goes: the level (−hz, hx), and the other way across it
      const ux = (-vy / sp) * hx, uz = (-vy / sp) * hz, uy = v / sp;
      const a = (rw + (r - rw) * Math.min(1, (s / T) * 1.6)) * thin * wob, b = r * thin * (2 - wob);
      for (let k = 0; k <= this.sides; k++) {
        const q = (k / this.sides) * Math.PI * 2, c = Math.cos(q), d = Math.sin(q);
        P.array[n] = px - hz * c * a + ux * d * b; P.array[n + 1] = py + uy * d * b; P.array[n + 2] = pz + hx * c * a + uz * d * b;
        N.array[n] = -hz * c + ux * d; N.array[n + 1] = uy * d; N.array[n + 2] = hx * c + uz * d;
        n += 3;
      }
    }
    P.needsUpdate = true; N.needsUpdate = true;
  }
}
