// The shapes of what burns on the altar (burning.js): the parts as the kohanim carry them (people/props.js, people/limbs.js)
// without their vessels, and what only exists once it lies on the fire — a heap of fine flour, the broken pieces of the
// griddle-cake offering, a handful with its frankincense, a bird.
import { BufferGeometry, BufferAttribute } from 'three';
import { PROPS, buildPropGeometry } from '../../people/props.js';
import { PAT } from '../../people/builder.js';

/** the name without what its vessel holds ('solet:flour/1' → 'solet') and what is burnt of it */
const OF = { solet: 'flour', flour: 'flour', komets: 'handful', machavat: 'chavitin', marcheshet: 'chavitin', limb_charred: 'limb' };
export function burnName(name) {
  const n = String(name).split(':')[0].replace(/_charred$/, '');
  return OF[n] || n;
}
/** the ways a part may come to lie (turns about its long axis); heaps only as they are */
export const lieOf = (name) => (/flour|handful|chavitin|entrails|eimurim|bazichin/.test(name) ? [0] : /dofen|chazeh/.test(name) ? [0, Math.PI] : [0, Math.PI, Math.PI / 2, -Math.PI / 2]);

const stream = (a) => () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

class Lumps {
  constructor() { this.p = []; this.c = []; this.b = []; this.i = []; }
  /** a closed lump: half-axes r about c, turned by yaw, its outline and top uneven */
  lump(c, r, col, o = {}) {
    const nu = o.nu ?? 10, nv = o.nv ?? 6, rnd = stream((o.seed ?? 1) * 7717), k0 = this.p.length / 3, a0 = rnd() * 6.28, a1 = rnd() * 6.28, u = o.rough ?? 0.12, cy = Math.cos(o.yaw || 0), sy = Math.sin(o.yaw || 0);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = (i / nu) * Math.PI * 2, e = (j / nv - 0.5) * Math.PI, ce = Math.cos(e), se = Math.sin(e);
      const w = 1 + u * (Math.sin(2 * a + a0) + 0.7 * Math.sin(3 * a + a1 + e) + 0.5 * Math.sin(5 * a + a0 * 2 + 3 * e));
      const sq = o.flat ? Math.sign(se) * Math.min(1, Math.abs(se) * 1.7) : se;
      const x = Math.cos(a) * ce * r[0] * w, y = sq * r[1] * (1 + 0.5 * u * Math.sin(4 * a + a1)), z = Math.sin(a) * ce * r[2] * w;
      this.p.push(c[0] + x * cy + z * sy, c[1] + y, c[2] - x * sy + z * cy);
      const s = 0.86 + 0.14 * se + 0.08 * Math.sin(7 * a + 5 * e);
      this.c.push(col[0] * s, col[1] * s, col[2] * s);
      this.b.push(o.r ?? 0.8, o.fat ?? 0.6, 0);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = k0 + j * (nu + 1) + i, b = a + nu + 1; this.i.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.c), 3));
    g.setAttribute('bPart', new BufferAttribute(new Float32Array(this.b), 3));
    g.setIndex(new BufferAttribute(new Uint32Array(this.i), 1));
    g.computeVertexNormals();
    return g;
  }
}

const OWN = {
  // the fine flour of the libation's meal offering, moist with its oil, cast on the fire: a low heap, broken in clods
  flour(B, k) {
    const c = [0.74, 0.64, 0.45], rnd = stream(5);
    B.lump([0, 0.018, 0], [0.105, 0.03, 0.085], c, { nu: 18 * k, nv: 8, seed: 3, rough: 0.09 });
    for (let i = 0; i < 9 * k; i++) { const a = rnd() * 6.28, d = 0.055 + 0.07 * rnd(), r = 0.012 + 0.018 * rnd(); B.lump([Math.cos(a) * d, r * 0.7, Math.sin(a) * d * 0.85], [r, r * 0.75, r * 0.9], c, { nu: 7, nv: 4, seed: i + 9, rough: 0.16 }); }
  },
  // a handful of flour and oil with all its frankincense (Vayikra 2:2)
  handful(B, k) {
    B.lump([0, 0.013, 0], [0.042, 0.018, 0.03], [0.72, 0.6, 0.4], { nu: 12 * k, nv: 6, seed: 4, rough: 0.12 });
    const rnd = stream(8);
    for (let i = 0; i < 8; i++) B.lump([(rnd() - 0.5) * 0.06, 0.026, (rnd() - 0.5) * 0.04], [0.005, 0.005, 0.005], [0.8, 0.7, 0.42], { nu: 5, nv: 3, seed: i, r: 0.3, fat: 1 });
  },
  // the High Priest's griddle cakes, broken in pieces (Vayikra 6:14; Rambam Ma'aseh HaKorbanot 13:4)
  chavitin(B, k) {
    const rnd = stream(12);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, d = 0.025 + 0.085 * Math.sqrt(i / 11), r = 0.03 + 0.016 * rnd();
      B.lump([Math.cos(a) * d, 0.008 + 0.012 * (i % 3), Math.sin(a) * d * 0.8], [r, 0.0075, r * (0.6 + 0.3 * rnd())], [0.55, 0.35, 0.15], { nu: 9 * k, nv: 5, seed: i + 30, yaw: rnd() * 6, flat: 1, rough: 0.14, r: 0.5, fat: 0.8 });
    }
  },
  // the frankincense of the showbread's two bowls
  bazichin(B, k) {
    const rnd = stream(17);
    for (let i = 0; i < 26 * k; i++) { const a = i * 2.4, d = 0.05 * Math.sqrt(i / 26 / k), r = 0.006 + 0.006 * rnd(); B.lump([Math.cos(a) * d, r + 0.012 * (1 - d / 0.05), Math.sin(a) * d], [r, r * 0.8, r], [0.8, 0.68, 0.4], { nu: 6, nv: 4, seed: i, r: 0.3, fat: 1 }); }
  },
  // a bird burnt whole, its head beside it, its head by itself, in its feathers (Vayikra 1:15–17)
  bird(B, k) {
    const c = [0.42, 0.38, 0.35];
    B.lump([0, 0.032, 0], [0.085, 0.034, 0.042], c, { nu: 14 * k, nv: 8, seed: 5, rough: 0.05 });
    for (const s of [-1, 1]) B.lump([-0.015, 0.034, s * 0.055], [0.08, 0.008, 0.028], [0.34, 0.31, 0.29], { nu: 12, nv: 5, seed: 6 + s, yaw: s * 0.35, rough: 0.07 });
    B.lump([-0.115, 0.02, 0.004], [0.05, 0.006, 0.02], [0.33, 0.3, 0.28], { nu: 9, nv: 4, seed: 9, rough: 0.05 });
  },
  bird_head(B) {
    B.lump([0, 0.016, 0], [0.021, 0.016, 0.015], [0.42, 0.38, 0.35], { nu: 9, nv: 6, seed: 10, rough: 0.03 });
    B.lump([0.024, 0.013, 0], [0.01, 0.004, 0.004], [0.2, 0.16, 0.13], { nu: 5, nv: 3, seed: 11 });
  },
};
export const BURN_SHAPES = Object.keys(OWN);

/** the geometry of a part about its middle, its length along x: position, normal, color, bPart (roughness, fat, edge) */
export function burnGeometry(name0, lod = 0) {
  const name = burnName(name0);
  let g;
  if (OWN[name]) { const B = new Lumps(); OWN[name](B, lod ? 1 : 2); g = B.build(); } else {
    const n = PROPS[name] ? name : 'limb', s = buildPropGeometry(n, 'free', 'r', lod), m = s.attributes.pMat, c = s.attributes.color, N = m.count;
    const part = new Float32Array(N * 3), id = s.index.array, keep = [];
    for (let i = 0; i < N; i++) {
      const pat = m.getZ(i) & 63, l = 0.3 * c.getX(i) + 0.6 * c.getY(i) + 0.1 * c.getZ(i);
      part[i * 3] = m.getX(i); part[i * 3 + 1] = pat === PAT.FAT || (l > 0.45 && pat !== PAT.MEAT) ? 1 : 0;
    }
    // (the vessel stays in his hand)
    for (let i = 0; i < id.length; i += 3) if (m.getY(id[i]) < 0.4) keep.push(id[i], id[i + 1], id[i + 2]);
    g = new BufferGeometry();
    g.setAttribute('position', s.attributes.position); g.setAttribute('normal', s.attributes.normal); g.setAttribute('color', c);
    g.setAttribute('bPart', new BufferAttribute(part, 3));
    // only the vertices still used
    const at = new Map(), idx = new Uint32Array(keep.length);
    keep.forEach((v, i) => { let q = at.get(v); if (q === undefined) at.set(v, (q = at.size)); idx[i] = q; });
    for (const k of Object.keys(g.attributes)) {
      const a = g.attributes[k], b = new Float32Array(at.size * 3);
      for (const [v, q] of at) { b[q * 3] = a.getX(v); b[q * 3 + 1] = a.getY(v); b[q * 3 + 2] = a.getZ(v); }
      g.setAttribute(k, new BufferAttribute(b, 3));
    }
    g.setIndex(new BufferAttribute(idx, 1));
    s.dispose();
  }
  // about its middle, its long side along x
  g.computeBoundingBox();
  const b = g.boundingBox, p = g.attributes.position, n = g.attributes.normal, mx = (b.min.x + b.max.x) / 2, mz = (b.min.z + b.max.z) / 2;
  let my = 0;
  for (let i = 0; i < p.count; i++) my += p.getY(i) / p.count;
  const turn = b.max.z - b.min.z > b.max.x - b.min.x;
  g.userData.turned = turn;
  let R = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - mx, y = p.getY(i) - my, z = p.getZ(i) - mz, nx = n.getX(i), nz = n.getZ(i);
    if (turn) { p.setXYZ(i, z, y, -x); n.setXYZ(i, nz, n.getY(i), -nx); } else p.setXYZ(i, x, y, z);
    R = Math.max(R, Math.hypot(x, y, z));
  }
  const e = g.attributes.bPart;
  for (let i = 0; i < p.count; i++) e.setZ(i, Math.min(1, Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) / R));
  return g;
}
