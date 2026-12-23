// Procedural human figures: body parts and the garments of each archetype (rest pose, figure space).
// Only what can be seen is modelled (e.g. the michnasayim are entirely covered by the ketonet).
// Garment rules: report Part VIII §34 and Rambam Klei HaMikdash 8 (kohanim: ketonet to just above the heel with
// hand-wide sleeves to the wrist, michnasayim, the avnet 3 fingers wide wound winding on winding and embroidered
// with wool, the migba'at wound "like a hat"; Kohen Gadol: + me'il, ephod, choshen, tzitz, and the mitznefet wound
// "like a bandage"; all barefoot). See docs/decisions/people.md and docs/decisions/people-realism.md.
//
// LOD0 (heroes): sculpted head with modelled eyeballs and lids, per-instance face/body morphs, hair and beard with
// strand shells, toes and nails, separate finger joints; long robes skinned to the skirt cage (cloth.js).
import { Vector3, Matrix4 } from 'three';
import { getRig } from './rig.js';
import { MeshBuilder, envelope, normW, CLS, PAT, lin, MANTLE_ARMS } from './builder.js';
import { smooth, clamp, lerp } from './util.js';
import { AMAH } from '../core/units.js';
import { usePart, hemOf } from './prepared.js';

const V = (x, y, z) => new Vector3(x, y, z);
const R = (rig, n) => rig.rest[rig.index[n]];
const g2 = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - (((y - cy) / sy) ** 2));

// Fixed colours (sRGB). Dyes per report §26 / Part VII: techelet sky-blue wool — "the likeness of the firmament
// in the clarity of the sky" (Rambam Tzitzit 2:1), i.e. the deep blue of a clear sky, not a pale or violet one
// (the exact shade is reconstruction); argaman red-purple, tola'at shani crimson, shesh white linen; gold.
export const COL = {
  linen: '#eeeadf', linenKG: '#f7f4ec', techelet: '#183b74', argaman: '#6b2752', shani: '#a8202d',
  gold: '#e2b552', goldDeep: '#c4943a', shoham: '#20302b', tzitzit: '#f1ece0',
};

// The ephod / choshen / cheshev cloth seen from beyond arm's reach: each thread is twisted from 6 strands of each
// of the four colours and 4 of gold (Yoma 72a; Rashi Shemot 28:6), so the cloth reads as one even colour — the
// four dyes averaged (linear), darkened by the share of the gold foil strands, which add a gold specular (the
// people material, pattern 7). Baked into the vertex colour so it holds where the weave pattern is not drawn.
// The avnet's linen ground with its wool embroidery (rokem) as seen beyond the motif's resolution: about half the
// face is covered by the techelet / tola'at shani diamonds and argaman rails and hearts (people material, pattern 5).
export const AVNET_AVG = (() => {
  const L = lin(COL.linen), T = lin(COL.techelet), A = lin(COL.argaman), S = lin(COL.shani);
  return [0, 1, 2].map((i) => L[i] * 0.55 + (T[i] * 0.16 + S[i] * 0.16 + A[i] * 0.13));
})();

// the ephod's thread seen whole: 6 strands of 28 of each dye and of linen, 4 of gold. Between the mean of the strands and that
// of their light passed on from one to the next (which is what a twisted yarn shows): a dusty rose-mauve
export const EPHOD_AVG = (() => {
  const c = [COL.techelet, COL.argaman, COL.shani, COL.linen, COL.gold].map((h) => lin(h)), w = [6, 6, 6, 6, 4];
  return [0, 1, 2].map((i) => c.reduce((s, q, n) => s + q[i] * w[n], 0) / 56 + Math.exp(c.reduce((s, q, n) => s + Math.log(q[i]) * w[n], 0) / 28) / 2);
})();

// The twelve stones of the choshen (Shemot 28:17–20) in four rows — odem, pitdah, bareket / nofech, sapir,
// yahalom / leshem, shevo, achlamah / tarshish, shoham, yashfeh. Colours after the tribal-banner colours of
// Bamidbar Rabbah 2:7 (each banner matched its stone) — a traditional identification; see decisions log. Two are of several
// colours: bareket a third white, a third black, a third red, and yashfeh like all the colours (`bands`: the pattern in
// material.js draws them near by; the colour here is their mean, for farther off). Shevo is black and white mingled; achlamah
// is "like clear wine whose redness is not strong".
export const STONES = [
  ['odem', '#a1161b'], ['pitdah', '#4f8a3a'], ['bareket', '#8f6f6b', 10],
  ['nofech', '#4a8fc4'], ['sapir', '#1d2a55'], ['yahalom', '#eeede6'],
  ['leshem', '#2c4382'], ['shevo', '#8a8985'], ['achlamah', '#c58a8d'],
  ['tarshish', '#5fa8a0'], ['shoham', '#17171a'], ['yashfeh', '#8b7a70', 20],
];

// optional parts by instance mask bit (1 << (grp - 1)): mantle, head-cloth, (3 always on), the priestly headgear (on by
// default; Actor.setHeadgear(false) hides it) and the hair shells drawn instead when it is off; the hair and the beard
// (on by default) and the shaven scalp and face drawn instead when they are shaved (Actor.setShaven — people-4); the
// hedyot's avnet of wool and linen (on by default; off outside the avodah — Actor.setGarb({ avnet: false }), qa-r1)
// gate-people-r2: HAIR_OPEN (no mask bit of its own) — hair standing proud of the cap, drawn with the hair grown and no
// head-cloth on (material.js VERT_BEGIN), so it never pierces the cloth
export const GRP = { MANTLE: 1, HEADCLOTH: 2, HEADGEAR: 4, BARE: 5, HAIR: 6, SHAVEN: 7, BEARD: 8, SHAVEN_FACE: 9, AVNET: 10, HAIR_OPEN: 11 };

// segment counts per LOD; LOD3 (far silhouettes beyond the figure budget) thins LOD2 further
const L3 = (lod, a, b, c) => (lod === 0 ? a : lod === 1 ? b : lod === 2 || c <= 3 ? c : Math.max(3, Math.round(c * 0.65)));

// deterministic per-build pseudo-random (fold placement): same figure → same folds
function prng(seed) {
  let a = Math.floor(seed * 1e6) >>> 0 || 1;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}
// smooth 2D value noise in [0, 1] (deterministic; gate-people-r2: the hair's lumps)
function vhash(i, j) { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); }
// (periodic in x with period px cells when px is given: an azimuth that wraps)
function vnoise2(x, y, px = 0) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const w = (q) => (px ? ((q % px) + px) % px : q);
  const i0 = w(i), i1 = w(i + 1);
  return lerp(lerp(vhash(i0, j), vhash(i1, j), ux), lerp(vhash(i0, j + 1), vhash(i1, j + 1), ux), uy);
}

// --------------------------------------------------------------------------------------------- head
function headFrame(rig, lod = 1) {
  const d = rig.dims, fem = d.sex === 'f';
  const hs = d.headS * (fem ? 0.96 : 1);
  const pv = R(rig, 'head');
  const C = V(0, pv.y + 0.075 * hs, pv.z - 0.008 * hs);
  const r = [0.074 * hs * (fem ? 0.96 : 1), 0.108 * hs, 0.096 * hs];
  const f = { eyeY: 0.008 * hs, nTip: -0.036 * hs, mouthY: -0.061 * hs, chinY: -0.1 * hs };
  // LOD0 carries modelled eyeballs in deep sockets; LOD1+ paints the eyes on a shallow socket
  const sock = lod === 0 ? { d: 0.0135, sx: 0.0165, sy: 0.0098 } : { d: 0.0055, sx: 0.012, sy: 0.0085 };
  return { C, r, hs, f, young: !!d.young, fem, sock, elder: d.style === 'elder' };
}

/**
 * Head surface deformation (local coords relative to the head centre). v: shape variant (face morph) —
 * { nose, hook, jaw, chin, cheek, brow } offsets around 0; noSock: without the eye sockets (to seat the eyes).
 */
function headShape(H, v = {}, noSock = false) {
  const { r, hs, f, young, fem, sock } = H;
  const kid = young ? 0.6 : 1;
  const nose = 1 + 0.35 * (v.nose || 0), hook = v.hook || 0, jawW = 0.07 * (v.jaw || 0);
  const chin = 1 + 0.45 * (v.chin || 0), cheek = 1 + 0.5 * (v.cheek || 0), brow = (fem ? 0.55 : young ? 0.6 : 1) * (1 + 0.4 * (v.brow || 0));
  const ex = 0.031 * hs, ey = f.eyeY;
  const sd = noSock ? 0 : sock.d * hs, sx = sock.sx * hs, sy = sock.sy * hs;
  return (l) => {
    const { x, y, z } = l;
    const ny = y / r[1];
    const front = z < 0;
    const jaw = smooth(-0.1, -0.85, ny);
    const X = x * (1 - (young || fem ? 0.2 : 0.25) * jaw) * (1 + jawW * smooth(-0.25, -0.62, ny) * (1 - smooth(-0.78, -0.96, ny)));
    let Z = z;
    if (!front) Z *= 1 - 0.45 * jaw;
    else Z *= 1 - 0.1 * jaw;
    if (!front && ny > -0.2) Z *= 1.03;
    if (front) {
      const ax = Math.abs(x);
      // the face is flatter than an ellipsoid across the front (a broad flattening, not a groove at the midline)
      Z *= 1 - 0.05 * Math.exp(-((x / (0.08 * hs)) ** 2));
      const { nTip, mouthY, chinY } = f;
      // nose: bridge rising from the nasion between the brows (nothing above it — no keel up the forehead),
      // widening and rising to a rounded tip; alae (nostril wings)
      const t = smooth(ey + 0.01 * hs, nTip, y);
      const below = 1 - smooth(nTip - 0.001 * hs, nTip - 0.012 * hs, y);
      const nasion = smooth(ey + 0.026 * hs, ey + 0.006 * hs, y);
      // qa-r1: the dorsum stays narrow (the nasal bones) and widens only into the tip — a linear widening made a wedge
      const nw = lerp(0.0086, 0.0106, t ** 1.6) * hs;
      const prot = kid * hs * (0.006 + 0.012 * t * nose) * below * nasion;
      Z -= prot * Math.exp(-((x / nw) ** 2));
      Z -= kid * hook * 0.0026 * hs * g2(x, y, 0, ey - 0.021 * hs, nw * 0.9, 0.008 * hs);
      Z -= kid * nose * 0.0058 * hs * g2(x, y, 0, nTip + 0.0025 * hs, 0.0105 * hs, 0.0075 * hs);   // the rounded lobule
      Z -= 0.0052 * hs * (g2(x, y, 0.012 * hs, nTip + 0.0025 * hs, 0.0062 * hs, 0.0058 * hs) + g2(x, y, -0.012 * hs, nTip + 0.0025 * hs, 0.0062 * hs, 0.0058 * hs));
      Z += 0.0016 * hs * (g2(x, y, 0.0165 * hs, nTip + 0.006 * hs, 0.0028 * hs, 0.006 * hs) + g2(x, y, -0.0165 * hs, nTip + 0.006 * hs, 0.0028 * hs, 0.006 * hs)); // the alar groove
      // brow ridge (stronger in men: qa-r1 deeper, with the glabella), the eye sockets, cheekbones
      Z -= brow * (fem || young ? 0.005 : 0.0072) * hs * Math.exp(-(((y - (ey + 0.019 * hs)) / (0.0085 * hs)) ** 2)) * smooth(0.06 * hs, 0.018 * hs, ax);
      if (!fem && !young) Z -= 0.0022 * hs * g2(x, y, 0, ey + 0.016 * hs, 0.011 * hs, 0.008 * hs);
      Z += sd * (g2(x, y, ex, ey + 0.001 * hs, sx, sy) + g2(x, y, -ex, ey + 0.001 * hs, sx, sy));
      // cheekbones (the zygoma) — fuller and a little higher, with the hollow beneath them in an adult man's face
      Z -= cheek * 0.0052 * hs * (g2(x, y, 0.047 * hs, ey - 0.022 * hs, 0.0145 * hs, 0.012 * hs) + g2(x, y, -0.047 * hs, ey - 0.022 * hs, 0.0145 * hs, 0.012 * hs));
      if (!fem && !young) Z += 0.0024 * hs * (g2(x, y, 0.045 * hs, mouthY + 0.014 * hs, 0.012 * hs, 0.011 * hs) + g2(x, y, -0.045 * hs, mouthY + 0.014 * hs, 0.012 * hs, 0.011 * hs));
      // temples: a slight hollow behind the outer end of the brow
      Z += 0.0025 * hs * (g2(x, y, 0.064 * hs, ey + 0.022 * hs, 0.01 * hs, 0.016 * hs) + g2(x, y, -0.064 * hs, ey + 0.022 * hs, 0.01 * hs, 0.016 * hs));
      // nasolabial folds: a crease from the nostril wing down to beyond the mouth corner, the cheek fuller above it (adults)
      if (!young) {
        const u = clamp((nTip - y) / Math.max(1e-4, nTip - mouthY + 0.008 * hs));
        const xc = lerp(0.0145, 0.028, u) * hs;
        const env = Math.sin(Math.PI * Math.min(1, u * 1.1));
        Z += (fem ? 0.0007 : 0.0016) * hs * Math.exp(-(((ax - xc) / (0.0026 * hs)) ** 2)) * env;
        Z -= (fem ? 0.0006 : 0.0013) * hs * Math.exp(-(((ax - xc - 0.006 * hs) / (0.005 * hs)) ** 2)) * env;
      }
      // philtrum, lips (upper and lower vermilion), mouth corners, chin
      Z += 0.0008 * hs * g2(x, y, 0, (nTip + mouthY) / 2, 0.003 * hs, 0.007 * hs);
      Z -= 0.0034 * hs * g2(x, y, 0, mouthY + 0.0045 * hs, 0.017 * hs, 0.0042 * hs);
      Z -= 0.0038 * hs * g2(x, y, 0, mouthY - 0.006 * hs, 0.016 * hs, 0.005 * hs);
      Z += 0.0012 * hs * g2(ax, y, 0.023 * hs, mouthY, 0.004 * hs, 0.005 * hs);
      Z -= chin * 0.0048 * hs * g2(x, y, 0, chinY + 0.013 * hs, 0.017 * hs, 0.012 * hs);
    }
    // the zygomatic arch: the cheekbone carried back toward the ear, standing out a little sideways (qa-r1)
    let Xo = X;
    if (!young) Xo += Math.sign(x) * 0.0028 * hs * (fem ? 0.6 : 1) * Math.exp(-(((y - (f.eyeY - 0.02 * hs)) / (0.0065 * hs)) ** 2)) * smooth(-0.6, -0.15, z / r[2]) * smooth(0.035 * hs, 0.06 * hs, Math.abs(x));
    return V(Xo, y, Z);
  };
}

/** surface point of the head shape at azimuth phi (0 = front) and height y (relative to C) */
function headSurf(H, shape, phi, y) {
  const ny = clamp(y / H.r[1], -0.999, 0.999);
  const s = Math.sqrt(1 - ny * ny);
  return shape(V(Math.sin(phi) * s * H.r[0], y, -Math.cos(phi) * s * H.r[2]));
}

/** the front surface point at a given x (bisection on the azimuth) */
function frontPoint(H, shape, x, y) {
  let a = -1.5, b = 1.5;
  for (let i = 0; i < 28; i++) {
    const m = (a + b) / 2;
    if (headSurf(H, shape, m, y).x < x) a = m; else b = m;
  }
  return headSurf(H, shape, (a + b) / 2, y);
}

// longitudes concentrated toward the face
const phiFace = (k) => (t) => { const s = 2 * t - 1; return Math.PI * Math.sign(s) * Math.abs(s) ** k; };
// latitudes concentrated in the face band (brow → chin) at LOD0
function thFace(t) {
  const a = 0.36, b = 0.88;      // the band as fractions of π
  if (t < 0.18) return lerp(0, a, t / 0.18);
  if (t < 0.82) return lerp(a, b, (t - 0.18) / 0.64);
  return lerp(b, 1, (t - 0.82) / 0.18);
}

/**
 * Morph fields of a head (spatial, so skin, eyes, lids and beard shells move together):
 *   A (vector)  — a longer, hooked nose, heavier brow, wider jaw, bigger chin (negative weight = the opposite);
 *   B (scalar)  — fullness along the normal: cheeks, jowls, under the chin.
 */
function headMorph(H) {
  const base = headShape(H), vari = headShape(H, { nose: 1, hook: 1, jaw: 1, chin: 1, brow: 0.6, cheek: 0.3 });
  const { hs, f, r } = H;
  return (P) => {
    const q = P.clone().sub(H.C);
    const y = clamp(q.y, f.chinY - 0.004 * hs, r[1] * 0.98);
    const phi = Math.atan2(q.x, -q.z);
    const ny = clamp(y / r[1], -0.999, 0.999), s = Math.sqrt(1 - ny * ny);
    const l = V(Math.sin(phi) * s * r[0], y, -Math.cos(phi) * s * r[2]);
    const d = vari(l.clone()).sub(base(l.clone()));
    if (q.y > 0.03 * hs) d.multiplyScalar(smooth(0.06 * hs, 0.03 * hs, q.y)); // nothing above the brow
    const ax = Math.abs(q.x);
    const full = 0.0045 * g2(ax, q.y, 0.045 * hs, f.mouthY + 0.004 * hs, 0.022 * hs, 0.026 * hs) * (q.z < 0.01 ? 1 : 0.4)
      + 0.005 * g2(q.x, q.y, 0, f.chinY - 0.012 * hs, 0.03 * hs, 0.014 * hs);
    return [d.x, d.y, d.z, full];
  };
}

/** body fullness field: belly, waist and hips swell along the normal; arms and legs untouched */
function bodyMorph(rig) {
  const d = rig.dims, k = d.H / 1.67;
  const sp = R(rig, 'spine'), pv = R(rig, 'pelvis'), ch = R(rig, 'chest'), kn = R(rig, 'shin_r');
  return (P) => {
    const y = P.y;
    if (y > ch.y + 0.1 * k || y < kn.y) return [0, 0, 0, 0];
    const rx = d.hips[0] * 1.08, rz = d.hips[1] * 1.15;
    const rad = Math.hypot(P.x / rx, P.z / rz);
    const inside = 1 - smooth(1.2, 1.6, rad);
    const belly = 0.03 * Math.exp(-(((y - (sp.y - 0.03 * k)) / (0.13 * k)) ** 2)) * (P.z < 0 ? 1 : 0.45);
    const hips = 0.014 * Math.exp(-(((y - (pv.y - 0.05 * k)) / (0.12 * k)) ** 2));
    const chest = 0.008 * Math.exp(-(((y - ch.y) / (0.08 * k)) ** 2));
    const skirt = y < pv.y - 0.1 * k ? 0.012 * smooth(kn.y, pv.y - 0.1 * k, y) : 0;
    return [0, 0, 0, (belly + hips + chest + skirt) * inside];
  };
}

/** the prepared face of each rig */
const FACE_OF = { man: 'man', elder: 'elder', woman: 'woman', boy: 'boy', child: 'boy' };

export function head(B, rig, lod, o = {}) {
  const H = headFrame(rig, lod);
  if (B.noHead) return H;            // a body-only build (props.js sleeperField: the head lies outside the cover)
  // a prepared head with its neck (prepared.js); H.prep then tells the hair, beard and headgear to take theirs
  const face = FACE_OF[rig.dims.type];
  if (face && usePart(B, `head_${face}`)) { usePart(B, `eyes_${face}`); H.prep = face; return H; }
  const shape = headShape(H);
  const hb = rig.index.head;
  if (lod <= 1) B.morph = headMorph(H);
  B.set({ cls: CLS.SKIN, pat: lod === 0 ? PAT.FACE : lod === 1 ? PAT.FACE1 : PAT.SKIN, rough: 0.55, metal: 0, color: [1, 1, 1], grp: 0 });
  // qa-r1: LOD1 (3–8 m on high, the most common face distance) 26 × 18 with the rows gathered in the face band, like
  // LOD0 — at 18 × 12 the nose, brow and cheeks were a few flat facets (a wedge nose on a mannequin)
  const nu = L3(lod, 48, 26, 8), nv = L3(lod, 36, 18, 5);
  // a bearded man's face (the adult men's rigs): the face shader paints the beard's shadow above its line (the uv's
  // v carries −20 on the front: material.js pat 19/25)
  const bearded = !H.fem && !H.young;
  const { hs, f } = H;
  const sk = (l, x, y, sx, sy) => g2(l.x, l.y, x * hs, y, sx * hs, sy * hs) + g2(l.x, l.y, -x * hs, y, sx * hs, sy * hs);
  B.ellipsoid(H.C, H.r, {
    nu, nv, bone: hb,
    phiMap: lod === 0 ? phiFace(1.5) : lod === 1 ? phiFace(1.35) : null,
    thMap: lod <= 1 ? thFace : null,
    deform: lod >= 2 ? (l) => { l.x *= 1 - 0.2 * smooth(-0.1, -0.85, l.y / H.r[1]); return l; } : shape,
    uvFn: (q) => [q.x / hs, q.y / hs + (q.z > 0.004 ? 10 : bearded ? -20 : 0)],
    // ambient occlusion: the eye sockets, the crease of the upper lid under the brow, beside the nose, the nasolabial
    // folds and under the lower lip a touch darker (only on the front)
    shade: lod <= 1 ? (l) => (l.z < 0 ? 1 - 0.17 * sk(l, 0.031, f.eyeY, 0.014, 0.01) - 0.1 * sk(l, 0.03, f.eyeY + 0.0095 * hs, 0.012, 0.0035)
      - 0.08 * sk(l, 0.012, f.eyeY - 0.012 * hs, 0.004, 0.012) - (H.young ? 0 : 0.07) * sk(l, 0.024, f.mouthY + 0.012 * hs, 0.004, 0.012)
      - 0.1 * g2(l.x, l.y, 0, f.mouthY - 0.011 * hs, 0.012 * hs, 0.0035 * hs) - 0.12 * g2(l.x, l.y, 0, f.nTip - 0.006 * hs, 0.012 * hs, 0.0035 * hs) : 1) : null,
  });
  if (lod === 0) eyes(B, rig, H); else if (lod < 3) farEyes(B, rig, lod, H, shape);
  if (lod <= 1 && o.ears !== false) ears(B, rig, lod, H);
  const nk = R(rig, 'neck');
  const nr = rig.dims.neckR;
  B.set({ cls: CLS.SKIN, pat: PAT.SKIN, rough: 0.55, metal: 0, color: [1, 1, 1], grp: 0 });
  if (lod >= 3 || o.neck === false) { B.morph = null; return H; } // far silhouette: the collar meets the head
  // the neck flares into the trapezius at its root and is fuller at the back than the front; qa-r2: it tapers to the
  // jaw, the sternocleidomastoids run as two cords from the notch above the breastbone up and back to behind the ears,
  // the larynx stands out in front (a man's Adam's apple) — a plain tube read as a mannequin's post
  const top = V(0, H.C.y - 0.07 * H.hs, H.C.z + 0.018 * H.hs);
  const nRing = (u) => {
    const R4 = [[0, 1.45, 1.2], [0.25, 1.2, 1.06], [0.45, 1.05, 1.0], [0.75, 0.96, 0.97], [1, 0.95, 1.02]];   // [u, rx, rz] × neck radius
    let i = 0;
    while (i < R4.length - 2 && u > R4[i + 1][0]) i++;
    const [u0, x0, z0] = R4[i], [u1, x1, z1] = R4[i + 1], t = clamp((u - u0) / (u1 - u0));
    const y = u <= 0.45 ? lerp(nk.y - 0.045, nk.y + 0.03, u / 0.45) : lerp(nk.y + 0.03, top.y, (u - 0.45) / 0.55);
    const z = u <= 0.45 ? lerp(nk.z + 0.004, nk.z - 0.002, u / 0.45) : lerp(nk.z - 0.002, top.z, (u - 0.45) / 0.55);
    return { c: V(0, y, z), rx: nr * lerp(x0, x1, t), rz: nr * lerp(z0, z1, t), u };
  };
  const nUs = lod === 0 ? [0, 0.14, 0.27, 0.4, 0.52, 0.64, 0.78, 0.9, 1] : lod === 1 ? [0, 0.25, 0.45, 0.62, 0.8, 1] : [0, 0.25, 0.45, 0.75, 1];
  const neckRings = nUs.map(nRing);
  const man = !H.fem && !H.young;
  const FRONT = Math.PI * 1.5;
  const dAng = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  const scm = (th, u) => {
    const off = lerp(0.3, 1.3, u), env = smooth(0.02, 0.2, u) * (1 - smooth(0.82, 1, u));
    return env * (Math.exp(-((dAng(th, FRONT + off) / 0.2) ** 2)) + Math.exp(-((dAng(th, FRONT - off) / 0.2) ** 2)));
  };
  const larynx = (th, u) => Math.exp(-((dAng(th, FRONT) / 0.17) ** 2)) * Math.exp(-(((u - 0.52) / 0.11) ** 2));
  const notch = (th, u) => Math.exp(-((dAng(th, FRONT) / 0.28) ** 2)) * (1 - smooth(0, 0.22, u));
  B.tube(neckRings, { seg: L3(lod, 24, 12, 5), weights: (p) => envelope(rig, p, { chest: 0.6, neck: 1, head: 0.8 }, 4),
    radial: lod <= 1 ? (th, j, Rg) => {
      const u = Rg.u;
      return 1 + 0.05 * Math.max(0, Math.sin(th)) ** 2                    // the fuller nape
        + (lod === 0 ? 0.055 : 0.035) * scm(th, u) + (man ? 0.075 : 0.02) * larynx(th, u) - 0.05 * notch(th, u);
    } : null,
    // the shadow under the jaw (front, top), the hollows beside the cords a touch darker, the notch darker
    shade: lod <= 1 ? (th, j) => {
      const u = neckRings[j].u;
      return (u >= 0.7 ? 0.8 + 0.2 * Math.max(0, Math.sin(th)) : 1) * (1 + 0.05 * scm(th, u)) * (1 - 0.12 * notch(th, u));
    } : null,
  });
  B.morph = null;
  return H;
}

/** LOD1/2: the open eye alone, an almond a millimetre before the face (a head without eyes is a mannequin's, however far) */
function farEyes(B, rig, lod, H, shape) {
  B.set({ cls: CLS.FIX, pat: PAT.EYE, rough: 0.07, metal: 0, color: [1, 1, 1], grp: 0 });
  const n = lod === 1 ? 6 : 4, hs = H.hs;
  for (const sg of [-1, 1]) B.grid(n, 2, (i, j) => {
    const a = i / n * 2 - 1, k = Math.sqrt(1 - a * a), x = a * 0.0148, y = 0.0006 + 0.001 * a + (j - 1 > 0 ? 0.0043 : j - 1 < 0 ? -0.0058 : 0) * k;
    const X = sg * (0.031 + x) * hs, Y = H.f.eyeY + y * hs;
    const z = lod === 1 ? frontPoint(H, shape, X, Y).z - (0.0024 + 0.0016 * k) * hs : -H.r[2] * Math.sqrt(1 - (X / H.r[0]) ** 2 - (Y / H.r[1]) ** 2) - 0.001;
    return { p: V(X, Y, z).add(H.C), u: sg * x / 0.0119, v: y / 0.0119, w: rig.index.head };
  }, { inside: H.C });
}
/** modelled eyeballs (wet, with iris and pupil) in deep sockets, behind upper and lower lids */
function eyes(B, rig, H) {
  const hb = rig.index.head;
  const shape0 = headShape(H, {}, true);
  const re = 0.0122 * H.hs, rl = re * 1.035;
  const y = H.f.eyeY + 0.0006 * H.hs;
  for (const sg of [-1, 1]) {
    const x = sg * 0.031 * H.hs;
    const S = frontPoint(H, shape0, x, y);
    const c = H.C.clone().add(V(x, y, S.z + re + 0.0016 * H.hs));
    // the eyeball: uv = position on the front in eyeball radii (the shader draws iris and pupil about 0,0)
    B.set({ cls: CLS.FIX, pat: PAT.EYE, rough: 0.07, metal: 0, color: [1, 1, 1], grp: 0 });
    B.ellipsoid(c, [re, re, re], { nu: 16, nv: 11, bone: hb, uvFn: (q) => [(q.x * sg + 0.0006) / re * sg, (q.y + 0.0004) / re] });
    // lids: spherical shells just outside the eyeball; margins curve, the outer corner a little higher
    // (qa-r2: a little rougher — the lids' sheen read as glass beads in the sun)
    B.set({ cls: CLS.SKIN, pat: PAT.SKIN, rough: 0.62, metal: 0, color: [1, 1, 1], grp: 0 });
    // a calm, slightly hooded gaze: the upper lid covers the top of the iris, the lower lid touches its bottom
    const marginU = (a) => 0.18 * Math.cos(clamp(a / 1.3, -1, 1) * Math.PI / 2) ** 0.7 + 0.05 * Math.max(0, a);
    const marginL = (a) => -0.4 * Math.cos(clamp(a / 1.3, -1, 1) * Math.PI / 2) ** 1.1 + 0.03 * Math.max(0, a);
    const pt = (a, b, rr) => c.clone().add(V(sg * Math.sin(a) * Math.cos(b) * rr, Math.sin(b) * rr, -Math.cos(a) * Math.cos(b) * rr));
    for (const upper of [true, false]) {
      const nu = 14, nv = 5;
      B.grid(nu, nv, (i, j) => {
        const a = lerp(-1.48, 1.48, i / nu);   // + = toward the outer corner
        const m = upper ? marginU(a) : marginL(a);
        const k = j / nv;
        const b = upper ? m + k * k * 1.0 : m - k * k * 0.75;
        // the margin is a rounded rim; the outer rows dive under the socket skin
        // never inside the eyeball (re): the outer rows only settle onto it, under the socket skin
        // (qa-r2: the outer rows sink further under the socket's skin — the lids stood out of the face as puffy shells)
        const rr = rl * (j === 0 ? 0.992 : 1.0 + 0.008 * (j === 1 ? 1 : 0)) * (1 - 0.06 * smooth(0.35, 1, k)) * (1 - 0.02 * smooth(1.2, 1.48, Math.abs(a)));
        const shade = j === 0 ? (upper ? 0.3 : 0.7) : j === 1 ? (upper ? 0.72 : 0.92) : 0.96;
        return { p: pt(a, b, rr), u: a * 0.012, v: b * 0.012, w: hb, shade };
      }, { inside: c });
    }
    // qa-r2: the upper lashes — a dark band along the upper lid's margin, standing a little forward and up, thicker toward
    // the outer corner (the lid line that frames the eye at conversation distance)
    B.set({ cls: CLS.HAIR, pat: PAT.NONE, rough: 0.7, metal: 0, color: [1, 1, 1], grp: 0 });
    B.grid(12, 1, (i, j) => {
      const a = lerp(-1.25, 1.3, i / 12);
      const w = 0.035 + 0.03 * smooth(-0.6, 1.2, a);
      return { p: pt(a, marginU(a) + (j ? -w : 0.03), rl * (j ? 1.09 : 1.004)), u: a * 0.012, v: j * 0.002, w: hb, shade: 0.26 };
    }, { inside: c });
  }
}

/** ears: a cupped shell with a rolled rim (helix), angled off the head */
function ears(B, rig, lod, H) {
  const hb = rig.index.head;
  for (const sg of [-1, 1]) {
    // (gate-people: LOD1 lies closer to the head — 0.26 rad off it, its root sunk 2 mm further in — with the hollowed concha
    // and rolled helix of LOD0 and a thinner rim: a plain ellipsoid stood off the head as a disc, worst on low, where LOD1 is
    // drawn from 3 m)
    const yaw = lod ? 0.26 : 0.38;
    const m = new Matrix4().makeRotationY(sg * yaw).multiply(new Matrix4().makeRotationZ(-sg * 0.08));
    // (qa-r2: warmer than the face — thin skin over the cartilage, blood close under it)
    // (gate-people-r2: redder — [1.05, 0.95, 0.92] barely parted them from the face)
    B.set({ cls: CLS.SKIN, pat: PAT.SKIN, rough: 0.55, metal: 0, color: [1.1, 0.92, 0.88], grp: 0 });
    const er = [(lod ? 0.008 : 0.0095) * H.hs, 0.029 * H.hs, 0.017 * H.hs];
    B.ellipsoid(H.C.clone().add(V(sg * H.r[0] * (lod ? 0.95 : 0.97), H.f.eyeY - 0.014 * H.hs, 0.012 * H.hs)), er, {
      nu: lod ? 9 : 11, nv: lod ? 6 : 7, bone: hb, xf: m,
      deform: (l) => {
        // the outer face is hollowed (concha), the rim rolled; the lobe hangs a little fuller
        const u = l.y / er[1], w = l.z / er[2];
        const rimD = Math.hypot(u, w);
        if (l.x * sg > 0) l.x -= sg * 0.6 * er[0] * (1 - smooth(0.55, 0.85, rimD)) * smooth(-0.6, 0.0, u) * 1.2;
        if (u < -0.55) l.x *= 1.25;
        return l;
      },
      shade: (l) => (l.x * sg < 0 ? 0.78 : 0.95),
    });
  }
}

/** hair cap (and long hair falling to the shoulders — the nazir lets it grow); LOD0 adds strand shells */
export function hair(B, rig, lod, H, o = {}) {
  if (B.noHead) return;
  if (H.prep) {
    // the prepared hair follows the skull closely; under a mitre only what shows below its rim, the crown (underHat) in the
    // group shown when it is lifted off
    if (o.shellsOnly) return;
    const cut = (z) => H.f.eyeY + H.C.y + lerp(0.062, 0.012, clamp((z + 0.07) / 0.22)) * H.hs;
    const keep = o.napeOnly ? (x, y, z) => y >= cut(z) : o.covered ? (x, y, z) => y < cut(z) && (z > H.C.z + 0.0 || y < H.f.eyeY + H.C.y - 0.004 * H.hs) : null;
    if (usePart(B, `scalp_short_${H.prep}`, { grp: o.grp || 0, keep })) { if (o.long) longHair(B, rig, lod, H, o); return; }
  }
  const shape = headShape(H);
  const hb = rig.index.head;
  B.set({ cls: CLS.HAIR, pat: PAT.HAIR, rough: 0.7, metal: 0, color: [1, 1, 1], grp: o.grp || 0 });
  // (gate-people: LOD1 20 × 6, was 12 × 5 — the cap carries its locks in the geometry, since on low no shell is drawn there;
  // gate-people-r2: 28 × 8 where it shows, to carry the locks' tones along the fall)
  const nu = L3(lod, 32, o.covered ? 20 : 28, 6), nv = L3(lod, 11, o.covered ? 6 : 8, 3);
  const front = Math.acos(clamp((H.f.eyeY + (o.hairline ?? 0.05) * H.hs) / H.r[1], -1, 1));
  const side = Math.acos(clamp((H.f.eyeY + 0.014 * H.hs) / H.r[1], -1, 1));
  const back = Math.acos(clamp((o.long ? H.f.mouthY - 0.02 * H.hs : H.f.mouthY + 0.008 * H.hs) / H.r[1], -1, 1));
  const vol = 0.0065 * H.hs + (o.volume || 0);
  const wild = o.wild ?? 1;   // > 1: uncombed, unkempt locks (the metzora - Vayikra 13:45)
  // locks break the outline (qa-r1: at LOD1 too, and calm at the crown, where they drew a point)
  // gate-people-r2: lumps of hair, not a ruled cap — irregular clumps (value noise over azimuth and fall, seeded per head)
  // lift the cap by up to 1.5 × its volume and sink it to half between them, calm at the crown; with the old product of two
  // sines the outline was a smooth dome
  const hseed = 1.7 + (o.hairline ?? 0.05) * 13 + (o.long ? 0.3 : 0);
  const lump = (phi, th) => vnoise2(phi * 20 / (2 * Math.PI), th * 7 + hseed * 2, 20) * 0.65 + vnoise2(phi * 47 / (2 * Math.PI), th * 15 - hseed, 47) * 0.35;
  // (at most 1.5 × the volume, ≈ 1 cm: a head-cloth lies 1.2 cm off the head, and the hair stays under it)
  const lock = lod <= 1 ? (phi, th) => clamp(1 + 1.6 * Math.min(wild, 1.3) * (lump(phi, th) - 0.45) * smooth(0.12, 0.5, th), 0.45, 1.5) : () => 1;
  // gate-people: the locks' light and dark in the vertex colour too, along the hair's fall, darker between the lumps: the
  // low tier's LOD1 draws no hair pattern. gate-people-r2: from the lumps, not a regular wave (19 streaks round the head
  // read as the ruled lines of a beanie)
  // (and a finer noise drawn out along the fall — locks and their partings — strongest where the hair falls, calm at the
  // whorl: on low the cap's vertex colour is all the hair there is)
  const streak = lod <= 1 ? (phi, th) => {
    const fall = smooth(0.08, 0.4, th);
    return 0.8 + (0.3 * lump(phi, th) + 0.36 * (vnoise2(phi * 64 / (2 * Math.PI), th * 2.5 + hseed, 64) - 0.5)) * fall + 0.1 * (1 - fall);
  } : () => 1;
  // the hairline (polar angle from the crown at azimuth phi): the temples recede a little; qa-r2: it wavers irregularly
  // (three incommensurate waves, the phase per head) — one regular wave read as a scalloped cap
  const jit = lod <= 1 ? prng(1.7 + (o.hairline ?? 0.05) * 13 + (o.long ? 0.3 : 0)) : null;
  const jp = jit ? [jit() * 6.28, jit() * 6.28, jit() * 6.28] : null;
  const hairEdge = (phi) => {
    const c = Math.cos(phi);
    return (c > 0 ? lerp(side, front, c ** 1.5) : lerp(side, back, (-c) ** 0.8) + 0.06 * Math.max(0, -c) ** 3)
      + (jp ? 0.014 * Math.sin(phi * 11 + jp[0]) + (lod === 0 ? 0.009 * Math.sin(phi * 23 + jp[1]) + 0.006 * Math.sin(phi * 37 + jp[2]) : 0) : 0);
  };
  const capAt = (i, j, nU, nV, off) => {
    const phi = (i / nU) * Math.PI * 2;
    // an irregular hairline: temples recede a little, the line itself wavers
    // (qa-r1: the nape's hairline dips toward the middle — a straight cut round the back read as a bowl)
    const lb = hairEdge(phi);
    const th = Math.max(0.03, (j / nV) * lb);
    const y = Math.cos(th) * H.r[1];
    const S = headSurf(H, shape, phi, y);
    const n = S.clone().setY(S.y * 0.4).normalize();
    const edge = j === nV ? 0.25 : 1;
    // the hairline thins out: lighter (skin shows through) over the last two rows (qa-r1)
    const shade = (j === nV ? 1.38 : j === nV - 1 ? 1.12 : 1) * streak(phi, th);
    return { p: S.addScaledVector(n, off * edge * lock(phi, th)).add(H.C), u: phi * 0.09, v: -th * 0.1, th, phi, shade };
  };
  if (o.napeOnly) {
    // the short hair from the cap's back edge down to the nape (below the occiput, about the earlobes' bottom), behind
    // the ears: a covered cap ends at the mouth's level behind, which bare showed a bowl above a post of a neck
    const backN = Math.acos(clamp((H.f.mouthY - 0.016 * H.hs) / H.r[1], -1, 1));
    const nU = L3(lod, 16, 8, 4), nV = L3(lod, 4, 2, 1);
    const ph0 = Math.PI * 0.74, ph1 = Math.PI * 1.26;           // behind the ears the skull curves in: there it would lift off
    B.grid(nU, nV, (i, j) => {
      const phi = lerp(ph0, ph1, i / nU), c = Math.cos(phi);
      const w = (-c) ** 0.8;
      const fade = smooth(0.68, 0.95, -c);                      // thinning out toward behind the ears
      const lb = lerp(side, back, w), lbN = lerp(side, backN, w) + (lod === 0 ? 0.015 * Math.sin(phi * 13) : 0);
      const th = lerp(lb - 0.04, lerp(lb, Math.max(lb, lbN), fade), j / nV);
      const y = Math.cos(th) * H.r[1];
      const S = headSurf(H, shape, phi, y);
      const n = S.clone().setY(S.y * 0.4).normalize();
      const off = vol * (j === nV ? 0.22 : 0.85) * (0.4 + 0.6 * fade) * lock(phi, th);
      return { p: S.addScaledVector(n, off).add(H.C), u: phi * 0.09, v: -th * 0.1, w: hb };
    }, { inside: H.C });
    return;
  }
  if (!o.shellsOnly) B.grid(nu, nv, (i, j) => { const q = capAt(i, j, nu, nv, vol); return { p: q.p, u: q.u, v: q.v, w: hb, shade: o.covered ? 1 : q.shade }; }, { wrap: true, inside: H.C });
  // strand shells: a soft, broken outline instead of a helmet — qa-r2: three at LOD0 and one at LOD1 (their clumps now
  // hold out to ~6 m: material.js pattern 23), and a fringe over the hairline
  if (lod <= 1 && (!o.covered || o.shellsOnly) && !(lod === 1 && o.shellsOnly)) {
    // (the LOD1 shell and fringe keep the 12 × 5 grid: they are alpha-tested strands, and the cap under them has the locks)
    const nuS = lod === 1 ? 12 : nu, nvS = lod === 1 ? 5 : nv;
    // (gate-people-r2: the shells of grown hair stand up to 1.3 cm off the head, through a head-cloth 1.2 cm off it — dark
    // specks on the cloth's crown: group HAIR_OPEN, hidden under one; a bare kohen's shells stay in his BARE group)
    const shellGrp = o.shellsOnly ? o.grp || 0 : GRP.HAIR_OPEN;
    for (const t of lod === 0 ? [0.34, 0.67, 1] : [0.6]) {
      B.set({ cls: CLS.HAIR, pat: PAT.HAIR_SHELL, rough: 0.6, metal: t, color: [1.06 + 0.06 * t, 1.06 + 0.06 * t, 1.06 + 0.06 * t], grp: shellGrp });
      B.grid(nuS, nvS, (i, j) => { const q = capAt(i, j, nuS, nvS, vol + 0.0062 * t); return { p: q.p, u: q.u, v: q.v, w: hb }; }, { wrap: true, inside: H.C });
    }
    // the fringe: from a little inside the hairline to ~6 mm past it the hair thins out strand by strand over the skin
    // (alpha-tested like a shell, sparser toward its edge, close to the skin) — the cap's edge was one hard line
    const nF = L3(lod, 3, 2, 1), uF = Math.round(nuS * 0.7);
    B.grid(uF, nF, (i, j) => {
      const phi = lerp(-2.2, 2.2, i / uF);             // the forehead, temples and sides (the nape's edge is in shadow)
      const k = j / nF;
      const th = Math.max(0.03, hairEdge(phi) - 0.05 + 0.11 * k);
      const y = Math.cos(th) * H.r[1];
      const S = headSurf(H, shape, phi, y);
      const n = S.clone().setY(S.y * 0.4).normalize();
      // short strands (v × 4: the hairs at the line are short and grow back over the scalp, not hanging locks), lighter
      // toward the edge where the skin shows between them
      return { p: S.addScaledVector(n, lerp(vol * 0.5, 0.0006 * H.hs, k)).add(H.C), u: phi * 0.09, v: -th * 0.4, w: hb, shade: lerp(1.05, 1.32, k) };
    }, { inside: H.C });
    // its layer index rides in the metalness channel (pattern 23: denser at the cap, sparse at the edge)
    const v0 = B.count - (uF + 1) * (nF + 1);
    for (let j = 0; j <= nF; j++) for (let i = 0; i <= uF; i++) {
      const vi = v0 + j * (uF + 1) + i;
      B.mat[vi * 4] = 0.6; B.mat[vi * 4 + 1] = lerp(0.45, 1, j / nF); B.mat[vi * 4 + 2] = PAT.HAIR_SHELL; B.mat[vi * 4 + 3] = CLS.HAIR + 8 * (o.grp || 0);
    }
    // gate-people: tufts — small alpha-tested patches of strands from inside the cap's edge running past the hairline and
    // standing a little off the head, longer over the ears and at the nape (where the hair grows over), short and close on
    // the forehead: the cap's outline breaks into locks instead of the line of a beanie. 26 at LOD0, 12 at LOD1, seeded per
    // hairline; sparser toward their tips (metalness channel, as the fringe)
    if (!o.shellsOnly) {
      const nT = lod === 0 ? 26 : 12;
      const rT = prng(4.1 + (o.hairline ?? 0.05) * 7 + (o.long ? 0.5 : 0));
      for (let q = 0; q < nT; q++) {
        const phi = lerp(-2.95, 2.95, (q + 0.5) / nT) + (rT() - 0.5) * 0.14;
        const fk = smooth(0.25, 0.9, Math.cos(phi));                 // 1 on the forehead … 0 at the sides and back
        const lb = hairEdge(phi), past = lerp(0.17, 0.045, fk) * (0.7 + 0.6 * rT()), from = lb - 0.15;
        const dphi = lerp(0.24, 0.15, fk) * (0.8 + 0.4 * rT());
        const t0 = B.count;
        B.set({ cls: CLS.HAIR, pat: PAT.HAIR_SHELL, rough: 0.6, metal: 0.6, color: [1.08, 1.08, 1.08], grp: o.grp || 0 });
        B.grid(2, 3, (i, j) => {
          const k = j / 3;
          const ph = phi + (i / 2 - 0.5) * dphi * (1 - 0.4 * k);
          const th = Math.max(0.03, lerp(from, lb + past, k));
          const y = Math.cos(th) * H.r[1];
          const S = headSurf(H, shape, ph, y);
          const n = S.clone().setY(S.y * 0.4).normalize();
          const off = vol * lerp(0.95, 0.45, fk * k) + 0.0035 * H.hs * k * (1 - 0.7 * fk) + 0.0008;
          return { p: S.addScaledVector(n, off).add(H.C), u: ph * 0.09, v: -th * 0.1, w: hb, shade: lerp(1.0, 1.15, k) };
        }, { inside: H.C });
        for (let vi = t0; vi < B.count; vi++) B.mat[vi * 4 + 1] = lerp(0.5, 0.95, Math.floor((vi - t0) / 3) / 3);
      }
      // gate-people-r2: and over the crown and temples — longer locks lying along the hair's fall from the whorl, their tips
      // lifting off the cap (≈ 2.5–4 cm long, up to ~1.2 cm proud), so the dome's outline breaks into locks where it meets
      // the sky (the hairline tufts alone left a smooth cap above them). 22 at LOD0, 12 at LOD1; alpha-tested (pattern 23:
      // sparse toward the tips; none on low, where the lumped cap carries the outline)
      const nC = lod === 0 ? 22 : 12;
      const rC = prng(7.3 + (o.hairline ?? 0.05) * 5 + (o.long ? 0.7 : 0));
      for (let q = 0; q < nC; q++) {
        const phi = (q / nC) * Math.PI * 2 + (rC() - 0.5) * 0.5;
        const lb = hairEdge(phi);
        const th0 = lerp(0.12, Math.max(0.2, lb - 0.45), rC()), len = (0.26 + 0.14 * rC()) * (Math.cos(phi) > 0.6 ? 0.75 : 1);
        const th1 = Math.min(th0 + len, lb - 0.04), dphi = 0.22 + 0.12 * rC(), lift = (0.004 + 0.0045 * rC()) * H.hs;
        const t0 = B.count;
        B.set({ cls: CLS.HAIR, pat: PAT.HAIR_SHELL, rough: 0.6, metal: 0.6, color: [1.04, 1.04, 1.04], grp: GRP.HAIR_OPEN });
        B.grid(2, 3, (i, j) => {
          const k = j / 3;
          const ph = phi + (i / 2 - 0.5) * dphi * (1 - 0.35 * k) / Math.max(0.35, Math.sin(lerp(th0, th1, k)));
          const th = lerp(th0, th1, k);
          const y = Math.cos(th) * H.r[1];
          const S = headSurf(H, shape, ph, y);
          const n = S.clone().setY(S.y * 0.4).normalize();
          const off = vol * lock(ph, th) + 0.0015 * H.hs + lift * k * k;
          return { p: S.addScaledVector(n, off).add(H.C), u: ph * 0.09, v: -th * 0.1, w: hb, shade: lerp(0.95, 1.12, k) };
        }, { inside: H.C });
        for (let vi = t0; vi < B.count; vi++) B.mat[vi * 4 + 1] = lerp(0.45, 0.9, Math.floor((vi - t0) / 3) / 3);
      }
    }
  }
  if (o.long && !o.shellsOnly) longHair(B, rig, lod, H, o);
}

/** grown hair: the mass that falls behind and at the sides from the cap to the shoulders */
function longHair(B, rig, lod, H, o) {
  const wild = o.wild ?? 1, v0 = B.count;
  B.set({ cls: CLS.HAIR, pat: PAT.HAIR, rough: 0.7, metal: 0, color: [1, 1, 1], grp: o.grp || 0 });
  const sh = R(rig, 'uarm_r');
  const rings = [];
  const n = lod === 0 ? 6 : 4;
  for (let j = 0; j <= n; j++) {
    const t = j / n;
    const y = lerp(H.C.y + H.f.mouthY + 0.01, sh.y + 0.0, t);
    rings.push({ c: V(0, y, H.C.z + lerp(0.01, 0.035, t)), rx: lerp(H.r[0] * 0.98, rig.dims.shX * 0.78, t), rz: lerp(H.r[2] * 0.86, rig.dims.chest[1] * 1.1, t) });
  }
  const mass = {
    seg: L3(lod, 18, 8, 4), arc: [0.12, Math.PI - 0.12],
    weights: (p) => envelope(rig, p, { head: 1, neck: 0.9, chest: 0.5 }, 3),
    radial: wild > 1
      // unkempt: uneven locks, but held to the mass (≤ ±9 %), calm toward the sheet's side edges and the edges tucked in
      // to the neck and shoulders - seen from the front a free edge stood off beside the neck as a shard (people-4-fix)
      ? (th, j) => {
        const win = smooth(0.12, 0.7, th) * smooth(Math.PI - 0.12, Math.PI - 0.7, th);
        return (1 - 0.24 * (1 - win)) * (1 + (j ? Math.min(1, j / 2) * win * (0.055 * Math.sin(th * 11) + 0.035 * Math.sin(th * 23 + j * 2.3)) : 0));
      }
      : (th, j) => 1 + (j ? 0.06 * wild * Math.sin(th * 11) * Math.min(1, j / 2) : 0),
  };
  B.tube(rings, mass);
  // unkempt hair is a mass, not a sheet: its inner face too (from the front a sheet showed only as its edge)
  if (wild > 1 && lod <= 1) B.tube(rings.map((q) => ({ ...q, rx: q.rx * 0.965, rz: q.rz * 0.965 })), { ...mass, invert: true, shade: () => 0.72 });
  // over a prepared head: the prepared strands (their tile in the skin atlas), thinning to separate locks at the ends
  if (H.prep) {
    const top = H.C.y + H.f.mouthY + 0.01, low = R(rig, 'uarm_r').y;
    for (let i = v0; i < B.count; i++) {
      const x = B.pos[i * 3], y = B.pos[i * 3 + 1], z = B.pos[i * 3 + 2] - H.C.z, t = clamp((top - y) / (top - low));
      B.uv[i * 2] = 0.505 + 0.24 * (Math.abs(Math.atan2(x, z)) / 1.6 % 1); B.uv[i * 2 + 1] = 0.5 + 0.25 * lerp(0.3, 0.97, t);
      B.mat[i * 4 + 1] = 0.05 + 0.7 * smooth(0.72, 1, t); B.mat[i * 4 + 2] = PAT.P_HAIR;
    }
  }
}

/** a point of a shell following the face (relative to the head centre): r = { phi, y, t, hang } */
function shellPoint(H, shape, r) {
  const { phi, y, t, hang = 0 } = r;
  const chinY = H.f.chinY - 0.006 * H.hs;
  if (y >= chinY || hang === 0) {
    const p = headSurf(H, shape, phi, Math.max(y, chinY - 0.0001));
    const n = p.clone().setY(0).normalize();
    p.addScaledVector(n, t);
    if (y < chinY) p.y = y;
    return p;
  }
  const S = headSurf(H, shape, phi, chinY);
  const k = (chinY - y) / Math.max(1e-4, hang);
  const n = S.clone().setY(0).normalize();
  S.addScaledVector(n, t * (1 - 0.35 * k));
  S.x *= 1 - 0.4 * k;
  S.z += 0.012 * H.hs * k + Math.abs(S.x) * 0.15 * k;
  S.y = y;
  return S;
}

/** shell following the face: phi(a) azimuth, y(a,b); thickness t(a,b) */
function faceShell(B, H, shape, nu, nv, fn, wfn) {
  const inside = H.C.clone().add(V(0, H.f.mouthY, 0.03));
  B.grid(nu, nv, (i, j) => {
    const a = (i / nu) * 2 - 1, b = j / nv;
    const r = fn(a, b);
    const p = shellPoint(H, shape, r).add(H.C);
    return { p, u: r.phi * 0.08, v: -b * 0.08, w: wfn(p), shade: r.shade ?? 1 };
  }, { inside });
}

// the beard's line on the face (qa-r1): from under the lower lip, out along the cheek, up in front of the ear as the
// sideburn to the scalp hair's edge (the hair cap's side hairline is at eyeY + 0.014 hs). a = 0 at the chin … 1 at the
// sideburn (azimuth a·BEARD_PHI). The face shader (material.js, pattern 19/25) paints the beard's shadow above this
// line with the same numbers in units of hs (keep in step).
const BEARD_PHI = 1.45;
function beardTop(H, aa) {
  const { f, hs } = H;
  if (aa < 0.28) return lerp(f.mouthY - 0.009 * hs, f.mouthY, smooth(0.08, 0.28, aa));
  const cheek = lerp(f.mouthY, f.eyeY - 0.016 * hs, smooth(0.28, 0.86, aa) ** 0.85);
  return lerp(cheek, f.eyeY + 0.03 * hs, smooth(0.8, 1, aa));
}

/** full beard (and moustache): jaw line from the sideburns to below the lower lip; len = fall below the chin.
 *  A volume, not a decal: it thickens from nothing at its edges (so it grows out of the skin) to ~1.3 cm,
 *  its lower edge is closed back to the throat, and its outline is broken into soft locks; LOD0 adds strand
 *  shells so its edge is soft. Men did not shave the corners of the beard (Vayikra 19:27). */
export function beard(B, rig, lod, H, o = {}) {
  if (B.noHead) return;
  if (H.prep && usePart(B, `beard_${(o.len ?? 0.04) > 0.07 ? 'long' : 'short'}_${H.prep}`, { grp: o.grp || 0 })) return;
  const shape = headShape(H);
  const hb = rig.index.head, nb = rig.index.neck;
  const { f, hs } = H;
  const len = (o.len ?? 0.04) * hs;
  const vol = o.volume || 0;
  if (lod <= 1) B.morph = headMorph(H);
  B.set({ cls: CLS.HAIR, pat: PAT.HAIR, rough: 0.75, metal: 0, color: [1, 1, 1], grp: o.grp || 0 });
  const chinY = f.chinY - 0.006 * hs;
  const W = (p) => (p.y < H.C.y + chinY - 0.01 * hs ? normW([[hb, 0.8], [nb, 0.2]]) : [[hb, 1]]);
  const locks = lod === 0 ? (a, b) => 1 + 0.16 * Math.sin(a * 23 + 1.7) * Math.sin(b * 5 + a * 3) * smooth(0.25, 0.9, b) : () => 1;
  // qa-r1: the beard runs up in front of the ear as the sideburn and joins the scalp hair (its top at the sides reaches
  // over the hair cap's edge: beardTop), it ends in front of the ear (BEARD_PHI), not behind it; its fringe — the
  // cheek line, the sideburn and the lower edge — is lighter than its dense body (thinner hair: skin shows through), and
  // the body darker in the hollows between locks. (Before: a dark shell from the mouth to behind the ear with a hard
  // straight top edge and a gap to the hair — at 3–15 m it read as a cloth mask.)
  const prof = (a, b, extra = 0) => {
    const aa = Math.abs(a);
    // its back edge: the sideburn in front of the ear, then back along the jaw's angle below the ear
    const phi = a * (BEARD_PHI + 0.3 * smooth(0.45, 1, b));
    const yTop = beardTop(H, aa);
    // the lower edge: fuller and a little pointed under the chin, broken into uneven locks (no straight cut)
    const yBot = lerp(chinY - len * (1 + 0.22 * (1 - aa * aa)), f.mouthY - 0.038 * hs, smooth(0.5, 1, aa))
      - (lod <= 1 ? (0.0045 * Math.sin(a * 21 + 0.7) + 0.003 * Math.sin(a * 47 + 2.1)) * hs * (1 - smooth(0.6, 1, aa)) * (lod ? 0.6 : 1) : 0);
    const y = lerp(yTop, yBot, b);
    // the sideburn is thinner than the jaw's beard and thins to the skin at its back edge; the cheek line grows in over
    // its first fifth (an edge standing off the skin read as the strap of a mask)
    const edge = smooth(0, 0.3, b) * (1 - 0.6 * smooth(0.65, 0.9, aa)) * (1 - 0.85 * smooth(0.78, 1, aa));
    const t = ((0.0008 + 0.0125 * edge) * hs + vol * b) * locks(a, b) + extra * edge;
    const fringe = Math.max(1 - smooth(0, 0.22, b), smooth(0.8, 1, b) * 0.7, smooth(0.85, 1, aa) * 0.6);
    const lockShade = lod <= 1 ? 0.06 * Math.sin(a * 23 + 1.7) * Math.sin(b * 5 + a * 3) : 0;
    return { phi, y, t, hang: len, shade: 0.9 + 0.32 * fringe + lockShade };
  };
  const nu = L3(lod, 30, 16, 6), nv = L3(lod, 10, 6, 2);
  faceShell(B, H, shape, nu, nv, (a, b) => prof(a, b), W);
  if (lod <= 1) { // strand shells for a soft edge — qa-r2: three at LOD0, one at LOD1 (their clumps hold out to ~6 m)
    for (const t of lod === 0 ? [0.34, 0.67, 1] : [0.6]) {
      B.set({ cls: CLS.HAIR, pat: PAT.HAIR_SHELL, rough: 0.7, metal: t, color: [1.05 + 0.05 * t, 1.05 + 0.05 * t, 1.05 + 0.05 * t], grp: o.grp || 0 });
      faceShell(B, H, shape, nu, nv, (a, b) => prof(a, b, 0.0042 * t * hs), W);
    }
    // gate-people: tufts along the beard's lower edge, hanging a little past it (its locks' tips), and along the cheek line
    // growing in from it: alpha-tested like the shells, so the edge is broken into locks, not the outline of a mask
    const rB = prng(2.3 + len * 40);
    const nB = lod === 0 ? 18 : 10;
    for (let q = 0; q < nB; q++) {
      const a = lerp(-0.94, 0.94, (q + 0.5) / nB) + (rB() - 0.5) * 0.06, da = 0.07 + 0.05 * rB();
      const cheek = q % 3 === 2 && Math.abs(a) > 0.3;               // a third of them (off the chin) at the cheek line
      const bA = cheek ? -0.08 : 0.8, bB = cheek ? 0.16 : 1.1 + 0.12 * rB();
      const t0 = B.count;
      B.set({ cls: CLS.HAIR, pat: PAT.HAIR_SHELL, rough: 0.7, metal: 0.6, color: [1.08, 1.08, 1.08], grp: o.grp || 0 });
      faceShell(B, H, shape, 2, 2, (aa, bb) => prof(a + aa * da, lerp(bA, bB, bb), (cheek ? 0.0015 : 0.0035) * hs), W);
      for (let vi = t0; vi < B.count; vi++) B.mat[vi * 4 + 1] = cheek ? lerp(0.95, 0.6, Math.floor((vi - t0) / 3) / 2) : lerp(0.55, 0.95, Math.floor((vi - t0) / 3) / 2);
    }
    B.set({ cls: CLS.HAIR, pat: PAT.HAIR, rough: 0.75, metal: 0, color: [1, 1, 1], grp: o.grp || 0 });
  }
  // underside: from the beard's lower edge back to the throat, so the beard is a closed volume from below/behind
  if (lod < 3) {
    const nk = R(rig, 'neck'), nr = rig.dims.neckR;
    const uw = L3(lod, 18, 10, 4);
    B.grid(uw, 2, (i, j) => {
      const a = lerp(-0.9, 0.9, i / uw);
      const bot = shellPoint(H, shape, prof(a, 1)).add(H.C);
      const th = V(Math.sin(a * 1.4) * nr * 0.95, H.C.y + chinY - 0.012 * hs, nk.z - Math.cos(a * 1.4) * nr * 0.85);
      const k = j / 2;
      const p = bot.clone().lerp(th, k);
      p.y -= 0.006 * hs * Math.sin(Math.PI * k);
      return { p, u: a * 0.1, v: k * 0.05, w: W(p), shade: 0.6 };
    }, { inside: H.C.clone().add(V(0, f.mouthY, 0)) });
  }
  // moustache over the upper lip, drooping at the corners
  if (lod < 2) {
    faceShell(B, H, shape, L3(lod, 16, 8, 2), L3(lod, 3, 2, 1), (a, b) => {
      const aa = Math.abs(a);
      const phi = a * 0.52;
      // parted under the philtrum (thinner and a touch higher at the middle), drooping past the mouth's corners
      const yTop = lerp(f.nTip - 0.0075 * hs, f.mouthY + 0.004 * hs, smooth(0.3, 1, aa)) - 0.0015 * hs * (1 - smooth(0, 0.18, aa));
      const yBot = lerp(f.mouthY + 0.0028 * hs, f.mouthY - 0.008 * hs, smooth(0.45, 1, aa)) + 0.0012 * hs * (1 - smooth(0, 0.16, aa));
      const part = 0.55 + 0.45 * smooth(0.04, 0.2, aa);
      return { phi, y: lerp(yTop, yBot, b), t: (0.0012 + 0.0055 * part * Math.sin(Math.PI * Math.min(1, b * 1.3))) * hs + vol * 0.3, hang: 0,
        shade: 0.92 + 0.26 * Math.max(1 - smooth(0, 0.35, b), smooth(0.75, 1, b)) };
    }, () => [[hb, 1]]);
  }
  B.morph = null;
}

/**
 * The scalp shaved with a razor, shown instead of the hair (mask group SHAVEN; Actor.setShaven): a skin shell just over
 * the skull within the hairline - paler than the face (long under the hair) with the faint cool grey of the cut
 * stubble, fading out at its edge into the forehead and nape. The nazir at the end of his term (Bamidbar 6:18; Nazir
 * 6:8; his chamber, Middot 2:5), the metzora on his seventh day (Vayikra 14:9).
 */
export function shavenScalp(B, rig, lod, H, o = {}) {
  if (B.noHead || lod >= 3) return;
  const from = B.count;
  if (H.prep && usePart(B, `scalp_bald_${H.prep}`, { grp: o.grp ?? GRP.SHAVEN })) {
    // 4 mm out, 10 and 13 on the coarser levels: their skulls, with the roots painted on them, came through it in patches
    const n = B.nset[B.nset.length - 1][1], out = [0.004, 0.01, 0.013][lod];
    for (let i = 0; i < (B.count - from) * 3; i++) B.pos[from * 3 + i] += n[i] * out;
    return;
  }
  const shape = headShape(H);
  const hb = rig.index.head;
  const nu = L3(lod, 28, 12, 6), nv = L3(lod, 7, 4, 2);
  const front = Math.acos(clamp((H.f.eyeY + (o.hairline ?? 0.05) * H.hs) / H.r[1], -1, 1));
  const side = Math.acos(clamp((H.f.eyeY + 0.014 * H.hs) / H.r[1], -1, 1));
  const back = Math.acos(clamp((H.f.mouthY + 0.008 * H.hs) / H.r[1], -1, 1));
  B.set({ cls: CLS.SKIN, pat: PAT.SKIN, rough: 0.52, metal: 0, color: [1, 1, 1], grp: o.grp ?? GRP.SHAVEN });
  B.grid(nu, nv, (i, j) => {
    const phi = (i / nu) * Math.PI * 2, c = Math.cos(phi);
    const lb = c > 0 ? lerp(side, front, c ** 1.5) : lerp(side, back, (-c) ** 0.8);
    const th = Math.max(0.03, (j / nv) * lb);
    const y = Math.cos(th) * H.r[1];
    const S = headSurf(H, shape, phi, y);
    const n = S.clone().setY(S.y * 0.4).normalize();
    const e = 1 - smooth(0.55, 1, j / nv);                        // 1 inside, 0 at the hairline
    const p = S.addScaledVector(n, 0.0007 * H.hs * (0.25 + 0.75 * e)).add(H.C);
    return { p, u: phi * 0.09, v: -th * 0.1, w: hb, col: [lerp(1, 1.05, e), lerp(1, 1.035, e), lerp(1, 1.075, e)] };
  }, { wrap: true, inside: H.C });
}

/** the beard shaved off (mask group SHAVEN_FACE): a skin shell over the jaw and chin within the beard's line, a touch
 *  darker with the stubble's shadow, fading at its edge (the metzora's seventh day: "all his hair: his head, his beard
 *  and his eyebrows", Vayikra 14:9 - the brows are taken off in the face shader by the same mask bit) */
export function shavenFace(B, rig, lod, H, o = {}) {
  if (B.noHead || lod >= 2 || H.prep) return;     // (the prepared face shows the roots of a shaven beard itself)
  const shape = headShape(H);
  const hb = rig.index.head;
  const { f, hs } = H;
  const chinY = f.chinY - 0.004 * hs;
  B.set({ cls: CLS.SKIN, pat: PAT.SKIN, rough: 0.5, metal: 0, color: [0.97, 0.965, 0.975], grp: o.grp ?? GRP.SHAVEN_FACE });
  faceShell(B, H, shape, L3(lod, 22, 10, 6), L3(lod, 5, 3, 2), (a, b) => {
    const aa = Math.abs(a);
    const phi = a * 1.78;
    const yTop = aa < 0.28 ? lerp(f.mouthY - 0.009 * hs, f.mouthY, smooth(0.08, 0.28, aa)) : lerp(f.mouthY, f.eyeY - 0.014 * hs, smooth(0.28, 1.0, aa) ** 0.85);
    const yBot = lerp(chinY, f.mouthY - 0.038 * hs, smooth(0.5, 1, aa));
    const e = smooth(0, 0.3, b) * smooth(1, 0.7, b) * (1 - smooth(0.82, 1, aa));
    return { phi, y: lerp(yTop, yBot, b), t: 0.0005 * hs, hang: 0, shade: lerp(1.03, 0.96, e) };
  }, () => [[hb, 1]]);
}

// --------------------------------------------------------------------------------------------- headwear
function profileRings(H, prof, base, nRings, tall = 1) {
  // interpolate a [y, sx, sz] profile to nRings rings
  const out = [];
  const yMax = prof[prof.length - 1][0];
  for (let j = 0; j < nRings; j++) {
    const yy = (j / (nRings - 1)) * yMax;
    let k = 0;
    while (k < prof.length - 2 && yy > prof[k + 1][0]) k++;
    const [y0, x0, z0] = prof[k], [y1, x1, z1] = prof[k + 1];
    const t = (yy - y0) / Math.max(1e-6, y1 - y0);
    out.push({ c: V(0, H.C.y + base + yy * H.hs * tall, H.C.z + 0.004), rx: H.r[0] * lerp(x0, x1, t), rz: H.r[2] * lerp(z0, z1, t), yy });
  }
  return out;
}

/**
 * A wound linen head-dress: a long strip wound round the head, each winding lapping the last. The windings run
 * as diagonal bands (uv carries their phase to the WOUND pattern: crisp lapped edges and their shadows).
 * qa-r2: the bands are modelled — each a WOUND_PITCH (≈ 3 cm) of the strip showing, five or six up the head: from the
 * edge of the winding that laps it the cloth rises (a rounded lip standing ~3 mm proud, casting its shadow on the band
 * below) and falls away again under the next; the lowest turn sags a little at the back and sides; the strip's end is
 * tucked under a winding at the back. Before: a smooth white dome with a faint stripe pattern.
 */
const WOUND_PITCH = 0.03;
function wound(B, rig, lod, H, prof, o = {}) {
  const hb = rig.index.head;
  B.set({ cls: o.cls ?? CLS.GA, pat: lod <= 1 ? PAT.WOUND : PAT.LINEN, rough: 0.86, metal: 0, color: o.color || [1, 1, 1], grp: o.grp || 0 });
  const rings = profileRings(H, prof, (o.base ?? 0.042) * H.hs, lod >= 3 ? 3 : L3(lod, 34, 11, 5), o.tall || 1);
  const pitch = WOUND_PITCH, k = o.slant ?? 1;   // per turn the band advances k pitches (diagonal windings)
  const n = rings.length;
  const yMax = rings[n - 1].yy;
  const phase = (th, j) => (rings[j].yy * H.hs + (th / (Math.PI * 2)) * pitch * k) / pitch;
  // the band's cross-profile over its phase f (0 = where it comes out from under the winding above … 1 = its lower lip
  // over the band below): the lip is rounded and stands proud, the cloth falls back toward the next winding
  const bandProf = (f) => (f > 0.88 ? 1 - smooth(0.88, 1, f) * 0.9 : smooth(0, 0.88, f) ** 0.8);
  const start = B.count;
  const seg = L3(lod, 40, 16, 7);
  B.tube(rings, {
    seg, bone: hb, capB: 'flat',
    radial: lod >= 2 ? null : (th, j) => {
      if (j === 0) return 1;
      const top = smooth(0.7 * yMax, yMax, rings[j].yy);
      const ph = phase(th, j);
      const f = 1 - (ph - Math.floor(ph));                              // the band's phase down its height (lip at 1)
      const band = lod === 0 ? bandProf(f) : Math.sin(Math.PI * f);
      return 1 + ((lod === 0 ? 0.034 : 0.02) * band - 0.012) * (1 - top) + 0.035 * top * Math.max(0, Math.sin(th * 9 + j)) ** 3;
    },
    // the lowest winding sags a little at the back and the sides (it carries the others' weight over the occiput)
    lift: lod >= 2 ? null : (th, j) => -0.005 * H.hs * (1 - smooth(0, 0.45 * pitch / H.hs, rings[j].yy)) * (0.35 + 0.65 * Math.max(0, Math.sin(th))),
    shade: lod >= 2 ? null : (th, j) => {
      const top = smooth(0.75 * yMax, yMax, rings[j].yy);
      const ph = phase(th, j), f = 1 - (ph - Math.floor(ph));
      // the shadow under each lip on the band below it
      const under = lod === 0 ? smooth(0.22, 0, f) * 0.22 : 0;
      return (1 - 0.1 * top * (1 - Math.max(0, Math.sin(th * 9 + j)) ** 3) - (j === 0 ? 0.12 : 0)) * (1 - under * (1 - top));
    },
  });
  // uv: (diagonal phase offset, height) — the band lines are lines of constant u + v
  const g = B.uv;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i <= seg; i++) {
      const vi = start + j * (seg + 1) + i;
      const th = (i / seg) * Math.PI * 2;
      g[vi * 2] = (th / (Math.PI * 2)) * pitch * k;
      g[vi * 2 + 1] = rings[j].yy * H.hs;
    }
  }
  // the strip's end, tucked under a winding behind (LOD0/1): a short tapering tongue lying on the band below it
  if (lod <= 1) {
    const jm = Math.round(n * 0.42), thE = Math.PI * 0.5 + 0.35;      // a little to one side of the back
    const R0 = rings[jm];
    const nT = lod === 0 ? 6 : 3;
    const tongue = B.count;
    B.grid(nT, 2, (i, jj) => {
      const t = i / nT;                                                 // 0 = under the winding … 1 = the end
      const w = (1 - 0.75 * t) * 0.022 * H.hs;                          // tapering
      const th = thE + (jj - 1) * w / Math.max(0.05, R0.rx);
      const y = R0.c.y - t * 0.032 * H.hs;
      const r = 1.04 + 0.012 * Math.sin(Math.PI * t);
      const p = V(Math.cos(th) * R0.rx * r, y, R0.c.z + Math.sin(th) * R0.rz * r);
      return { p, u: (th / (Math.PI * 2)) * pitch * k, v: rings[jm].yy * H.hs - t * 0.032, w: hb, shade: t < 0.15 ? 0.8 : 1 };
    }, { inside: V(0, R0.c.y, R0.c.z) });
    // (the tongue is plain linen: its own edges are the pattern)
    for (let v = tongue; v < B.count; v++) B.mat[v * 4 + 2] = PAT.LINEN;
  }
}

/** migba'at: the kohen hedyot's 16-amah linen winding, worn "like a hat" — a rounded dome (Rambam KhM 8:2) */
export function migbaat(B, rig, lod, H, o = {}) {
  if (H.prep && usePart(B, 'migbaat', { grp: o.grp })) return;
  wound(B, rig, lod, H, [
    [0.0, 1.08, 1.06], [0.02, 1.15, 1.12], [0.05, 1.18, 1.14], [0.08, 1.16, 1.12], [0.104, 1.08, 1.04],
    [0.122, 0.94, 0.9], [0.136, 0.74, 0.71], [0.146, 0.48, 0.46], [0.152, 0.12, 0.12],
  ], { base: 0.04, slant: 2, grp: o.grp });   // (slant: whole pitches per turn, so the windings meet at the seam)
}

/** mitznefet: the Kohen Gadol's turban, wound "like one who bandages a fracture" — lower, broader, the windings
 *  nearly level (Rambam KhM 8:2) */
export function mitznefet(B, rig, lod, H, o = {}) {
  const from = B.count;
  if (H.prep && usePart(B, 'mitznefet', { grp: o.grp, cls: o.cls, color: o.color && lin(o.color) })) {
    // over the tzitz it sits back on the head, clear of the forehead: turned about the ears and lifted
    if (o.back) {
      const c = Math.cos(o.back), si = Math.sin(o.back), y0 = H.C.y + 0.05 * H.hs, z0 = H.C.z, N = B.nset[B.nset.length - 1][1];
      for (let i = from; i < B.count; i++) {
        const y = B.pos[i * 3 + 1] - y0, z = B.pos[i * 3 + 2] - z0, k = (i - from) * 3, ny = N[k + 1], nz = N[k + 2];
        B.pos[i * 3 + 1] = y0 + 0.012 * H.hs + y * c - z * si; B.pos[i * 3 + 2] = z0 + y * si + z * c;
        N[k + 1] = ny * c - nz * si; N[k + 2] = ny * si + nz * c;
      }
    }
    return;
  }
  wound(B, rig, lod, H, [
    [0.0, 1.13, 1.1], [0.02, 1.23, 1.17], [0.05, 1.27, 1.21], [0.078, 1.25, 1.19],
    [0.098, 1.15, 1.09], [0.11, 0.9, 0.86], [0.117, 0.45, 0.43], [0.12, 0.08, 0.08],
  ], { base: o.base ?? 0.068, cls: o.cls, color: o.color, slant: 1, grp: o.grp });
}

/** the prepared mantle (vertices `m0` to `m1`) pressed in under the head cloth worn over it (indices `c0` to `c1`): or
 *  its shoulders come through the head cloth's back. Seen from the breast, a point farther out than the head cloth is brought behind it */
function underCloth(B, rig, [m0, m1, i0], [c0, c1, always], lod) {
  const { pos: P, idx: I } = B, BINS = 48, bins = Array.from({ length: BINS }, () => []), T = Math.PI * 2, yc = R(rig, 'chest').y, yl = R(rig, 'pelvis').y, gap = 0.006 + 0.003 * lod;
  // (a ray from the body's axis meets only the triangles that stand round its bearing)
  for (let i = c0; i < c1; i += 3) {
    const a = [0, 1, 2].map((k) => Math.atan2(P[I[i + k] * 3], P[I[i + k] * 3 + 2])), b = a.map((x) => x + Math.round((a[0] - x) / T) * T), lo = Math.min(...b), hi = Math.max(...b), all = hi - lo > 2.5;
    for (let k = all ? 0 : Math.floor(lo / T * BINS); k <= (all ? BINS - 1 : Math.floor(hi / T * BINS)); k++) bins[((k % BINS) + BINS) % BINS].push(I[i], I[i + 1], I[i + 2]);
  }
  const o = V(), d = V(), need = new Float32Array(m1 - m0), under = new Uint8Array(m1 - m0), at = [];
  const towards = (v) => { const y = P[v * 3 + 1]; o.set(0, clamp(y, yl, yc), 0); d.set(P[v * 3], y - o.y, P[v * 3 + 2]); const l = d.length(); d.divideScalar(l); return l; };
  for (let v = m0; v < m1; v++) {
    const x = P[v * 3], z = P[v * 3 + 2], l = towards(v), bin = bins[((Math.floor(Math.atan2(x, z) / T * BINS) % BINS) + BINS) % BINS];
    const r = reach({ pos: P, idx: bin }, [0, bin.length], o, d, true) - gap;
    if (r < 0.05) continue;
    under[v - m0] = 1;
    if (r <= l && l - r <= 0.09) { need[v - m0] = l - r; at.push(v); }
  }
  // the cloth round such a point gives way with it, less and less over 2.5 cm: pressed in alone, it left a step at the head cloth's edge
  const EASE = 0.025, WIDE = 0.06, far = (u, v) => Math.hypot(P[u * 3] - P[v * 3], P[u * 3 + 1] - P[v * 3 + 1], P[u * 3 + 2] - P[v * 3 + 2]), push = need.slice();
  for (const u of at) for (let v = m0, n = need[u - m0]; v < m1; v++) {
    const i = Math.abs(P[u * 3 + 1] - P[v * 3 + 1]) < EASE ? n * (1 - far(u, v) / EASE) : 0;
    if (i > push[v - m0]) push[v - m0] = i;
  }
  const veil = [...new Set(I.slice(c0, c1))];      // (before the triangles are thinned out below: the ranges move)
  // well inside the edge of a veil that is always worn the mantle is not drawn at all
  if (always) {
    const bare = [], deep = (v) => under[v - m0] && !bare.some((u) => far(u, v) < WIDE);
    for (let v = m0; v < m1; v++) if (!under[v - m0]) bare.push(v);
    const hid = new Uint8Array(m1 - m0);
    for (let v = m0; v < m1; v++) hid[v - m0] = deep(v) ? 1 : 0;
    let n = 0;
    for (let i = 0; i < I.length; i += 3) {
      if (I[i] >= m0 && I[i] < m1 && hid[I[i] - m0] && hid[I[i + 1] - m0] && hid[I[i + 2] - m0]) continue;
      I[n++] = I[i]; I[n++] = I[i + 1]; I[n++] = I[i + 2];
    }
    I.length = n;
  }
  for (let v = m0; v < m1; v++) {
    if (!push[v - m0]) continue;
    const l = towards(v), r = Math.max(l - push[v - m0], Math.min(l, reach(B, [0, i0], o, d) + 0.003));      // (not down into the tunic)
    P[v * 3] = d.x * r; P[v * 3 + 1] = o.y + d.y * r; P[v * 3 + 2] = d.z * r;
  }
  // where the tunic is close under it the mantle has no room to give way: there the head cloth lies a little farther out over it
  const lift = new Map(), Q = [], m2 = [];
  for (let i = i0; i < I.length; i += 3) if (I[i] >= m0 && I[i] < m1) m2.push(I[i], I[i + 1], I[i + 2]);
  for (const v of veil) {
    if (P[v * 3 + 1] > yc + 0.3) continue;
    const l = towards(v), r = reach({ pos: P, idx: m2 }, [0, m2.length], o, d) + gap;
    lift.set(v, r > l && r - l < 0.035 ? r - l : 0);
    if (lift.get(v)) Q.push(v);
  }
  const ease = new Map();
  for (const v of lift.keys()) { let a = lift.get(v); for (const u of Q) { const f = far(u, v); if (f < 0.05) a = Math.max(a, lift.get(u) * (1 - f / 0.05)); } if (a) ease.set(v, a); }
  for (const [v, a] of ease) { const l = towards(v) + a; P[v * 3] = d.x * l; P[v * 3 + 1] = o.y + d.y * l; P[v * 3 + 2] = d.z * l; }
  // and it goes with the head cloth on it (what of that does not go with the head): or a raised arm brought the shoulder through
  const S = B.si, W = B.sw, skip = new Set([rig.index.head, rig.index.neck]), cloth = veil.filter((v) => { let h = 0; for (let j = 0; j < 4; j++) if (skip.has(S[v * 4 + j])) h += W[v * 4 + j]; return h < 0.7; });
  for (let v = m0; v < m1; v++) {
    if (!under[v - m0] ) continue;
    let q = -1, best = 0.0064;
    for (const c of cloth) { const x = P[c * 3] - P[v * 3], y = P[c * 3 + 1] - P[v * 3 + 1], z = P[c * 3 + 2] - P[v * 3 + 2], e = x * x + y * y + z * z; if (e < best) { best = e; q = c; } }
    if (q < 0) continue;
    const m = new Map(); let sum = 0;
    for (let j = 0; j < 4; j++) if (W[q * 4 + j] && !skip.has(S[q * 4 + j])) { m.set(S[q * 4 + j], W[q * 4 + j]); sum += W[q * 4 + j]; }
    if (!sum) continue;
    const w = normW([...m]);
    for (let j = 0; j < 4; j++) { S[v * 4 + j] = w[j]?.[0] ?? 0; W[v * 4 + j] = w[j]?.[1] ?? 0; }
  }
}

const armBones = (rig) => new Set(['uarm_l', 'uarm_r', 'farm_l', 'farm_r', 'hand_l', 'hand_r'].map((b) => rig.index[b]));

/** The prepared mantle is a sheet with a second one, facing in, 0.4 mm behind it. Worked on apart they crossed: slits and specks of
 *  the dark inner face over the cloth. Every point of the inner sheet is laid on its own of the outer one here (from vertex `v0`), so whatever is
 *  done to the place does it to both; `setLining` puts it back behind when all is done. */
function layLining(B, v0, i0) {
  const P = B.pos, N = B.nset.find(([from]) => from === v0)[1], n = B.count - v0, by = Array.from({ length: n }, (_, v) => v).sort((a, b) => P[(a + v0) * 3 + 1] - P[(b + v0) * 3 + 1]), of = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    const v = by[i], a = (v + v0) * 3;
    let best = 9e-6, m = -1;
    for (const dir of [-1, 1]) for (let j = i + dir; j >= 0 && j < n; j += dir) {
      const u = by[j], b = (u + v0) * 3, x = P[a] - P[b], y = P[a + 1] - P[b + 1], z = P[a + 2] - P[b + 2], d = x * x + y * y + z * z;
      if (y * y > best) break;
      if (d < best && N[u * 3] * N[v * 3] + N[u * 3 + 1] * N[v * 3 + 1] + N[u * 3 + 2] * N[v * 3 + 2] < 0) { best = d; m = u; }
    }
    of[v] = m;
  }
  // which of the two is the outer: a connected sheet whose normals look, all in all, away from the body
  const I = B.idx, up = Int32Array.from({ length: n }, (_, v) => v), root = (v) => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; }, face = new Float64Array(n), same = new Map();
  for (let v = 0; v < n; v++) { const a = (v + v0) * 3, c = [0, 1, 2].map((j) => Math.round(P[a + j] * 2e4)).join() + (N[v * 3] * P[a] + N[v * 3 + 2] * P[a + 2] > 0); if (same.has(c)) up[root(v)] = root(same.get(c)); else same.set(c, v); }
  for (let i = i0; i < I.length; i += 3) {
    const [a, b, c] = [I[i] - v0, I[i + 1] - v0, I[i + 2] - v0];
    if (of[a] === b || of[b] === c || of[c] === a || of[b] === a || of[c] === b || of[a] === c) continue;      // (the rim between them)
    up[root(a)] = root(b); up[root(b)] = root(c);
  }
  for (let v = 0; v < n; v++) { const a = (v + v0) * 3; face[root(v)] += N[v * 3] * P[a] + N[v * 3 + 2] * P[a + 2]; }
  for (let v = 0; v < n; v++) up[v] = root(v);
  for (let v = 0; v < n; v++) if (face[up[v]] >= 0) of[v] = -1;
  for (let v = 0; v < n; v++) if (of[v] >= 0) for (let j = 0; j < 4; j++) {
    if (j < 3) P[(v + v0) * 3 + j] = P[(of[v] + v0) * 3 + j];
    B.si[(v + v0) * 4 + j] = B.si[(of[v] + v0) * 4 + j]; B.sw[(v + v0) * 4 + j] = B.sw[(of[v] + v0) * 4 + j];
  }
  B.lining = { v0, of };
}
function setLining(B) {
  const { v0, of } = B.lining, P = B.pos, N = B.nset.find(([from]) => from === v0)[1];
  for (let v = 0; v < of.length; v++) if (of[v] >= 0) for (let j = 0; j < 3; j++) { const c = N[of[v] * 3 + j]; P[(v + v0) * 3 + j] = P[(of[v] + v0) * 3 + j] - 0.0005 * c; N[v * 3 + j] = -c; }
}

/** The prepared mantle's front ends ran out into strips a hand wide and its back into the tip of a bag: on a moving man, torn points.
 *  A mantle is a rectangle of cloth: each front end falls square to its two corners, the back hangs level from hip to hip, and
 *  only over the arms the hem rises (less than it was). Each bearing's own hem is measured and the cloth above it drawn down to its place,
 *  from the breast on. Vertices from `v0`, indices from `i0`; returns the four corners' vertices. */
function squareHem(B, rig, v0, i0, hemY, lod) {
  const { pos: P, idx: I } = B, k = rig.dims.H / 1.67, NB = 48, cz = 0.01, top = R(rig, 'uarm_r').y - 0.1 * k, low = [], NQ = lod ? 8 : 3;      // (samples along an edge: a coarse sheet's are long)
  const phi = (x, z) => Math.atan2(Math.abs(x), z - cz) / Math.PI * NB;      // 0 the back … NB the front
  for (const sd of [0, 1]) {
    const h = new Float64Array(NB + 1).fill(Infinity);
    for (let i = i0; i < I.length; i += 3) for (let j = 0; j < 3; j++) {
      const a = I[i + j] * 3, b = I[i + (j + 1) % 3] * 3;
      for (let q = 0; q <= NQ; q++) {
        const u = q / NQ, x = lerp(P[a], P[b], u), y = lerp(P[a + 1], P[b + 1], u);
        if ((x > 0 ? 1 : 0) !== sd) continue;
        const f = Math.round(phi(x, lerp(P[a + 2], P[b + 2], u)));
        if (y < h[f]) h[f] = y;
      }
    }
    for (let f = 1; f <= NB; f++) if (h[f] === Infinity) h[f] = h[f - 1];
    for (let f = NB - 1; f >= 0; f--) if (h[f] === Infinity) h[f] = h[f + 1];
    low.push(h.map((y, f) => (h[Math.max(0, f - 1)] + 2 * y + h[Math.min(NB, f + 1)]) / 4));
  }
  const want = (f) => { const g = f / NB * 180; return hemY + 0.17 * k * smooth(52, 84, g) * (1 - smooth(92, 106, g)); };
  // how far round to the front each end reaches at a height, and how far it should: as far as at the elbow, all the way down
  const OUT = 100, ramp = (lod ? 0.2 : 0.1) * k, yE = R(rig, 'farm_r').y - 0.04 * k, D = 0.04, rows = Math.ceil(top / D) + 1, edge = [0, 1].map(() => new Float64Array(rows));
  for (let i = i0; i < I.length; i += 3) for (let j = 0; j < 3; j++) {
    const a = I[i + j] * 3, b = I[i + (j + 1) % 3] * 3;
    for (let q = 0; q <= NQ; q++) {
      const u = q / NQ, x = lerp(P[a], P[b], u), y = lerp(P[a + 1], P[b + 1], u), g = phi(x, lerp(P[a + 2], P[b + 2], u)) / NB * 180, e = edge[x > 0 ? 1 : 0], n = Math.round(y / D);
      if (n < rows && g > e[n]) e[n] = g;
    }
  }
  for (const e of edge) { for (let n = rows - 2; n >= 0; n--) if (e[n] < OUT + 10) e[n] = e[n + 1]; for (let q = 0; q < 2; q++) e.set(e.map((g, n) => (e[Math.max(0, n - 1)] + 2 * g + e[Math.min(rows - 1, n + 1)]) / 4)); }
  // how far out the clothes under it stand (not the sleeves), by bearing and height
  const NA = 36, DY = 0.05, NY = Math.ceil(top / DY) + 1, body = new Float64Array(NA * NY), bin = (x, z) => ((Math.atan2(x, z - cz) / Math.PI + 1) / 2) * NA;
  const arm = armBones(rig);
  for (let i = 0; i < i0; i += 3) {
    let y = 0, a = 0;
    for (let j = 0; j < 3; j++) { const v = I[i + j]; y = Math.max(y, P[v * 3 + 1]); for (let q = 0; q < 4; q++) if (arm.has(B.si[v * 4 + q])) a += B.sw[v * 4 + q]; }
    if (y > top + DY || a > 0.6 || Math.round(B.mat[I[i] * 4 + 3]) >> 3) continue;
    for (const [u, w] of [[1, 0], [0, 1], [0, 0], [0.5, 0.5], [0.5, 0], [0, 0.5], [0.34, 0.33]]) {
      const at = (c) => P[I[i] * 3 + c] * u + P[I[i + 1] * 3 + c] * w + P[I[i + 2] * 3 + c] * (1 - u - w), x = at(0), z = at(2), r = Math.hypot(x, z - cz);
      const m = Math.min(NY - 1, Math.max(0, Math.round(at(1) / DY))) * NA + Math.floor(bin(x, z)) % NA;
      if (r > body[m]) body[m] = r;
    }
  }
  const under = (x, y, z) => {
    const f = bin(x, z) - 0.5, a = Math.floor(f), row = Math.min(NY - 1, Math.max(0, Math.round(y / DY))), g = (c) => { let m = 0; for (const j of [row - 1, row, row + 1]) if (j >= 0 && j < NY) m = Math.max(m, body[j * NA + ((c % NA) + NA) % NA]); return m; };
    return lerp(g(a), g(a + 1), f - a);
  };
  for (let v = v0; v < B.count; v++) {
    const y = P[v * 3 + 1];
    if (y >= top) continue;
    const x = P[v * 3], f = phi(x, P[v * 3 + 2]), a = Math.min(NB - 1, Math.floor(f)), L = low[x > 0 ? 1 : 0], h = lerp(L[a], L[a + 1], f - a);
    let g = f / NB * 180, z = P[v * 3 + 2] - cz, r = Math.hypot(x, z), yn = y;
    if (g < OUT + 18 && h <= top - 0.1 * k) yn = Math.max(top - (top - y) * (top - want(f)) / (top - h), want(f) - 0.012 * k);
    if (g > OUT && y < yE + ramp) {                                      // a front end: opened out to its full breadth
      const e = edge[x > 0 ? 1 : 0], n = Math.min(rows - 2, y / D), i = Math.floor(n), to = e[Math.round(yE / D)], now = Math.max(OUT + 8, lerp(e[i], e[i + 1], n - i)), w = smooth(yE + ramp, yE - 0.1 * k, y);
      const g2 = OUT + (g - OUT) * lerp(1, Math.max(1, (to - OUT) / (now - OUT)), w), t = clamp((g2 - OUT) / (to - OUT)), s = Math.sin(g2 * Math.PI / 180), c = Math.cos(g2 * Math.PI / 180), sx = x < 0 ? -1 : 1;
      r = lerp(r, Math.min(r, under(sx * s, y, cz + c) + 0.035 * k), (lod ? 0.3 : 0.85) * t * w);
      P[v * 3] = sx * s * r; P[v * 3 + 2] = cz + c * r; z = c * r; g = g2;
    }
    const q = P[v * 3], need = under(q, yn, P[v * 3 + 2]) + (0.014 + 0.018 * Math.min(2, lod) + lerp(0.045 + 0.012 * Math.min(1, lod), 0.02, smooth(60, 110, g)) * smooth(top - 0.2 * k, hemY + 0.1 * k, yn)) * k;
    P[v * 3 + 1] = yn;
    // (a coarser sheet cuts across between its points: it lies a little farther out, or the arms and the tunic's folds came through)
    if (r > 0.05) { const l = lerp(1, Math.max(need, r + 0.016 * k * Math.min(2, lod)) / r, smooth(top, top - 0.15 * k, yn)); P[v * 3] = q * l; P[v * 3 + 2] = cz + z * l; }
  }
  // drawn down, the sheet's points stood in heaps over the seat: they are spread evenly (the hem's along the hem), and kept off the tunic
  const n = B.count - v0, id = new Int32Array(n), at = new Map(), one = [], tri = new Map();
  for (let v = 0; v < n; v++) { const c = [0, 1, 2].map((j) => Math.round(P[(v + v0) * 3 + j] * 5e3)).join(); if (!at.has(c)) { at.set(c, one.length); one.push(v + v0); } id[v] = at.get(c); }
  for (let i = i0; i < I.length; i += 3) if (B.lining.of[I[i] - v0] < 0) for (let j = 0; j < 3; j++) { const a = id[I[i + j] - v0], b = id[I[i + (j + 1) % 3] - v0]; if (a !== b) { const c = Math.min(a, b) * 65536 + Math.max(a, b); tri.set(c, (tri.get(c) || 0) + 1); } }
  const near = one.map(() => []), rim = one.map(() => []);
  for (const [c, m] of tri) { const a = Math.floor(c / 65536), b = c % 65536; near[a].push(b); near[b].push(a); if (m === 1) { rim[a].push(b); rim[b].push(a); } }
  const X = Float64Array.from(one, (v) => P[v * 3]), Y = Float64Array.from(one, (v) => P[v * 3 + 1]), Z = Float64Array.from(one, (v) => P[v * 3 + 2]);
  const ease = one.map((v, i) => 0.5 * smooth(top - 0.25 * k, top - 0.5 * k, Y[i]) * (1 - smooth(88, 108, phi(X[i], Z[i]) / NB * 180)));
  for (let pass = 0; pass < (lod ? 4 : 12); pass++) for (let i = 0; i < one.length; i++) {
    const q = rim[i].length ? rim[i] : near[i];
    if (!ease[i] || q.length < 2) continue;
    let x = 0, y = 0, z = 0;
    for (const j of q) { x += X[j]; y += Y[j]; z += Z[j]; }
    X[i] += (x / q.length - X[i]) * ease[i]; Y[i] += (y / q.length - Y[i]) * ease[i]; Z[i] += (z / q.length - Z[i]) * ease[i];
    const r = Math.hypot(X[i], Z[i] - cz), need = under(X[i], Y[i], Z[i]) + (0.012 + (0.04 + 0.024 * Math.min(2, lod)) * smooth(top - 0.3 * k, top - 0.55 * k, Y[i])) * k;
    if (r > 0.05 && r < need) { X[i] *= need / r; Z[i] = cz + (Z[i] - cz) * need / r; }
  }
  for (let v = 0; v < n; v++) if (ease[id[v]]) { P[(v + v0) * 3] = X[id[v]]; P[(v + v0) * 3 + 1] = Y[id[v]]; P[(v + v0) * 3 + 2] = Z[id[v]]; }
  const out = [];
  for (const sd of [-1, 1]) for (const inner of [true, false]) {
    let at = -1, best = Infinity;
    for (let v = v0; v < B.count; v++) {
      const x = P[v * 3], f = phi(x, P[v * 3 + 2]) / NB * 180;
      if (x * sd <= 0 || P[v * 3 + 1] > hemY + 0.04 * k) continue;
      const c = (inner ? -f : Math.abs(f - 106)) + 150 * (P[v * 3 + 1] - hemY);
      if (c < best) { best = c; at = v; }
    }
    if (at >= 0) out.push(at);
  }
  return out;
}

/** Below the seat the mantle goes with the tunic it hangs on: each of its points (from `v0`) takes the bones of the tunic
 *  round it. With bones of its own a stride brought the tunic's folds out through its back. */
function goWithTunic(B, v0, ySeat, k) {
  if (!B.tunicAt) return;
  const { pos: P, si: S, sw: W } = B, S2 = (0.045 * k) ** 2, list = [], arm = armBones(B.rig), sleeve = (v) => { for (let j = 0; j < 4; j++) if (W[v * 4 + j] > 0.02 && arm.has(S[v * 4 + j])) return true; return false; };
  for (let v = B.tunicAt[0]; v < B.tunicAt[1]; v++) if (!sleeve(v) && P[v * 3 + 1] < ySeat + 0.15 * k && Math.abs(P[v * 3]) < 0.4 * k) list.push(v);
  const a = (v) => Math.atan2(P[v * 3], P[v * 3 + 2] - 0.01), D = 0.14 * k;      // (3 σ)
  list.sort((p, q) => P[p * 3 + 1] - P[q * 3 + 1]);
  const A = list.map(a), Y = list.map((v) => P[v * 3 + 1]);
  for (let v = v0; v < B.count; v++) {
    const y = P[v * 3 + 1], t = smooth(ySeat + 0.06 * k, ySeat - 0.06 * k, y);
    if (!t) continue;
    const m = new Map(), f = a(v);
    let sum = 0, lo = 0, hi = Y.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (Y[m] < y - D) lo = m + 1; else hi = m; }
    for (let i = lo; i < Y.length && Y[i] < y + D; i++) {
      const q = list[i], dy = Y[i] - y; let d = Math.abs(A[i] - f); if (d > Math.PI) d = 2 * Math.PI - d;
      const e = (dy * dy + (d * 0.2 * k) ** 2) / S2;
      if (e > 9) continue;
      const w = Math.exp(-e) + 1e-5; sum += w;
      for (let j = 0; j < 4; j++) if (W[q * 4 + j]) m.set(S[q * 4 + j], (m.get(S[q * 4 + j]) || 0) + w * W[q * 4 + j]);
    }
    if (!sum) continue;
    for (const [b, w] of m) m.set(b, w / sum * t);
    if (t < 1) for (let j = 0; j < 4; j++) if (W[v * 4 + j]) m.set(S[v * 4 + j], (m.get(S[v * 4 + j]) || 0) + (1 - t) * W[v * 4 + j]);
    const w = normW([...m]);
    for (let j = 0; j < 4; j++) { S[v * 4 + j] = w[j]?.[0] ?? 0; W[v * 4 + j] = w[j]?.[1] ?? 0; }
  }
}

/** the prepared mantle has a groove down the spine, a centimetre wide and as deep, one triangle across: its flank faces the
 *  sky or away from the sun alone, a slit in the cloth of every man seen from behind. Filled, outward only,
 *  from the vertices round it; their normals are taken again from the faces (the outer sheet's). Vertices from `v0`, indices from `i0`. */
function fillGrooves(B, v0, i0, yLow, wide) {
  const { pos: P, idx: I } = B, n = B.count - v0, id = new Int32Array(n), at = new Map(), near = [];
  for (let v = 0; v < n; v++) {
    const k = [0, 1, 2].map((j) => Math.round(P[(v + v0) * 3 + j] * 5e3)).join();
    if (!at.has(k)) { at.set(k, near.length); near.push(new Set()); }
    id[v] = at.get(k);
  }
  for (let i = i0; i < I.length; i += 3) for (let j = 0; j < 3; j++) { const a = id[I[i + j] - v0], b = id[I[i + (j + 1) % 3] - v0]; if (a !== b) { near[a].add(b); near[b].add(a); } }
  const z = new Float64Array(near.length), x = new Float64Array(near.length), y = new Float64Array(near.length);
  for (let v = 0; v < n; v++) { x[id[v]] = P[(v + v0) * 3]; y[id[v]] = P[(v + v0) * 3 + 1]; z[id[v]] = P[(v + v0) * 3 + 2]; }
  const zMean = z.reduce((a, b) => a + b, 0) / z.length, k = z.map((q, i) => (q > zMean ? smooth(wide, wide * 0.65, Math.abs(x[i])) * smooth(yLow - 0.25, yLow, y[i]) : 0));
  for (let pass = 0; pass < 6; pass++) {
    const was = z.slice();
    for (let i = 0; i < z.length; i++) {
      if (!k[i] || !near[i].size) continue;
      let sum = 0, w = 0;
      for (const j of near[i]) { const d = 1 / (0.01 + Math.hypot(x[j] - x[i], y[j] - y[i])); sum += was[j] * d; w += d; }
      z[i] = Math.max(was[i], was[i] + (sum / w - was[i]) * 0.7 * k[i]);
    }
  }
  const N = new Float64Array(near.length * 3), e = V(), f = V();
  for (let v = 0; v < n; v++) P[(v + v0) * 3 + 2] = z[id[v]];
  for (let i = i0; i < I.length; i += 3) {
    if (B.lining.of[I[i] - v0] >= 0) continue;
    const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3];
    e.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]).cross(f.set(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]));
    for (const q of [a, b, c]) { const g = id[q / 3 - v0] * 3; N[g] += e.x; N[g + 1] += e.y; N[g + 2] += e.z; }
  }
  // (where the fold lies over itself the faces there still look aside: the normals follow the cloth round them)
  for (let i = 0; i < near.length; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let j = 0; j < 3; j++) N[i * 3 + j] /= l; }
  for (let pass = 0; pass < 4; pass++) {
    const was = N.slice();
    for (let i = 0; i < near.length; i++) if (k[i]) for (let j = 0; j < 3; j++) { let m = 0; for (const q of near[i]) m += was[q * 3 + j]; N[i * 3 + j] += (m / near[i].size - was[i * 3 + j]) * 0.7 * k[i]; }
  }
  const set = B.nset?.find(([from]) => from === v0)?.[1];
  if (set) for (let v = 0; v < n; v++) {
    const g = id[v], w = Math.max(k[g], smooth(yLow + 0.3, yLow + 0.1, y[g]));      // (and where the cloth was drawn down)
    if (!w) continue;
    e.fromArray(N, g * 3).normalize(); f.fromArray(set, v * 3).lerp(e, w).normalize().toArray(set, v * 3);
  }
}

/** from `o` along the unit `d`: how far out the farthest of B's triangles in the index range `at` lies, or with `first` the nearest (0: none in the way) */
function reach(B, at, o, d, first = false) {
  const { pos: P, idx: I } = B;
  let far = 0;
  for (let i = at[0]; i < at[1]; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const px = d.y * vz - d.z * vy, py = d.z * vx - d.x * vz, pz = d.x * vy - d.y * vx, det = ux * px + uy * py + uz * pz;
    if (Math.abs(det) < 1e-12) continue;
    const tx = o.x - P[a], ty = o.y - P[a + 1], tz = o.z - P[a + 2], u = (tx * px + ty * py + tz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, v = (d.x * qx + d.y * qy + d.z * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const t = (vx * qx + vy * qy + vz * qz) / det;
    if (t > far ? !first || !far : first && t > 0) far = t;
  }
  return far;
}

/** tzitz: a plate of gold two fingers high on the forehead from ear to ear (Rambam KhM 9:1), above the brows; hair is seen between it and
 *  the mitznefet, where the tefillin lie (Zevachim 19a); techelet cord behind (Shemot 28:36–38) */
export function tzitz(B, rig, lod, H, o = {}) {
  const shape = headShape(H);
  const hb = rig.index.head;
  const { hs, f } = H;
  // on the prepared head the plate follows its own forehead and hair, a fingerbreadth being 1/24 amah
  const on = H.prep && B.headAt, y0 = f.eyeY + (on ? 0.0285 : 0.021) * hs, y1 = on ? y0 + AMAH / 12 * hs : f.eyeY + 0.058 * hs, o3 = V(), d3 = V();
  const surf = (phi, y, out) => {
    if (on) {
      const r = reach(B, B.headAt, o3.set(0, H.C.y + y, H.C.z), d3.set(Math.sin(phi), 0, -Math.cos(phi)));
      if (r > 0) return o3.clone().addScaledVector(d3, r + out);
    }
    const S = headSurf(H, shape, phi, y);
    return S.addScaledVector(S.clone().setY(0).normalize(), out).add(H.C);
  };
  B.set({ cls: CLS.FIX, pat: PAT.TZITZ, rough: 0.2, metal: 1, color: COL.gold, grp: o.grp || 0 });
  const nu = L3(lod, 24, 10, 6);
  B.grid(nu, 2, (i, j) => {
    const phi = lerp(-1.42, 1.42, i / nu);
    const y = lerp(y1, y0, j / 2);
    return { p: surf(phi, y, (0.0045 + 0.0025 * lod) * hs), u: 1 - i / nu, v: j / 2, w: hb };
  }, { inside: H.C });
  B.set({ cls: CLS.FIX, pat: PAT.CORD, rough: 0.8, metal: 0, color: COL.techelet, grp: o.grp || 0 });
  const nc = L3(lod, 14, 8, 4);
  B.grid(nc, 1, (i, j) => {
    const phi = lerp(1.42, Math.PI * 2 - 1.42, i / nc);
    const y = lerp(0.005, -0.003, j) * hs + (y0 + y1) / 2 - 0.02 * hs * Math.sin(Math.PI * i / nc);   // (lower at the nape)
    return { p: surf(phi, y, 0.006 * hs), u: i * 0.02, v: j * 0.01, w: hb };
  }, { inside: H.C });
}

/** veil / head-cloth: covers the hair, frames the face and falls over the shoulders and back */
export function headCloth(B, rig, lod, H, o = {}) {
  if (o.grp && B.skipGrp?.has(o.grp)) return;
  const shape = headShape(H);
  const { hs, f } = H;
  const sh = R(rig, 'uarm_r'), ch = R(rig, 'chest'), nk = R(rig, 'neck');
  if (H.prep && !o.wrap) {
    const top = nk.y + 0.1 * hs;
    const weigh = (q) => { const t = clamp((top - q.y) / Math.max(0.1, top - ch.y)); return envelope(rig, q, { head: 1.0 - 0.75 * smooth(0.12, 0.65, t), neck: 0.8, chest: t > 0 ? 0.9 : 0.05, clav_l: 0.4 + 0.4 * t, clav_r: 0.4 + 0.4 * t }, 4); };
    const at = B.idx.length;
    if (usePart(B, o.short || o.grp ? 'headcloth' : 'veil', { cls: o.cls ?? CLS.GB, grp: o.grp || 0, weigh })) {
      B.clothAt = [at, B.idx.length, !o.grp];      // (the third: worn by every figure of this kind)
      return;
    }
  }
  B.set({ cls: o.cls ?? CLS.GB, pat: o.pat ?? PAT.WOOL, rough: 0.9, metal: 0, color: [1, 1, 1], grp: o.grp || 0 });
  const nu = L3(lod, 34, 14, 7);
  const nv = L3(lod, 16, 9, 4);
  const open = o.open ?? 0.95;
  const bottomBack = o.backY ?? (ch.y - 0.05);
  const yEndAt = (phi) => lerp(f.eyeY + 0.042 * hs, f.mouthY - 0.012 * hs, smooth(-0.3, 0.9, -Math.cos(phi)));
  // the cap follows the head; the hanging cloth hands over to the neck, collarbones and chest as it falls (qa-r1: weighted
  // to the head all the way down, the ends swung out with every turn of the head)
  const W = (t) => (q) => envelope(rig, q, { head: 1.0 - 0.75 * smooth(0.12, 0.65, t), neck: 0.8, chest: t > 0 ? 0.9 : 0.05, clav_l: 0.4 + 0.4 * t, clav_r: 0.4 + 0.4 * t }, 4);
  const neckClear = (y, back) => rig.dims.neckR * lerp(1.5, 1.1, smooth(nk.y - 0.05, nk.y + 0.06, y)) + 0.016 + 0.012 * Math.max(0, back);
  const clearNeck = (p, back) => {
    if (p.y > nk.y + 0.12 || p.y < nk.y - 0.08) return p;
    const dx = p.x, dz = p.z - nk.z, d = Math.hypot(dx, dz), m = neckClear(p.y, back);
    if (d < m && d > 1e-6) { p.x = dx * m / d; p.z = nk.z + dz * m / d; }
    return p;
  };
  const tr = torsoRings(rig, { thick: 0.035 }).filter((q) => q.c.y > ch.y - 0.12);
  const lift = backLift(rig);
  const torsoClear = (y, ang) => {
    if (y > tr[0].c.y + 0.02 || y < tr[tr.length - 1].c.y) return 0;
    let k = 0;
    while (k < tr.length - 2 && y < tr[k + 1].c.y) k++;
    const A = tr[k], Bq = tr[k + 1];
    const t = clamp((A.c.y - y) / Math.max(1e-4, A.c.y - Bq.c.y));
    const rx = lerp(A.rx, Bq.rx, t), rz = lerp(A.rz, Bq.rz, t);
    const dx = Math.sin(ang), dz = -Math.cos(ang);
    const back = Math.max(0, dz);
    const up = lerp(lift(Math.PI / 2, 0, A), lift(Math.PI / 2, 0, Bq), t) * back ** 1.5;
    return 1 / Math.sqrt((dx / rx) ** 2 + (dz / rz) ** 2) + 0.012 + up * 0.6;
  };
  const capRows = L3(lod, 6, 4, 2);
  B.grid(nu, capRows, (i, j) => {
    const phi = Math.PI + (i / nu) * Math.PI * 2;
    const k = j / capRows;
    const th = lerp(0.05, Math.acos(clamp(yEndAt(phi) / H.r[1], -1, 1)), k);
    const p = headSurf(H, shape, phi, Math.cos(th) * H.r[1]);
    // offset along the head's own normal (a flattened normal pinched the crown into a cowl's point)
    const nrm = V(p.x / H.r[0] ** 2, p.y / H.r[1] ** 2, p.z / H.r[2] ** 2).normalize();
    p.addScaledVector(nrm, 0.012 * hs + 0.004 * k).add(H.C);
    clearNeck(p, -Math.cos(phi));
    return { p, u: phi * 0.12, v: -k * 0.2, w: W(0) };
  }, { wrap: true, inside: H.C });
  // drape: from the cap's edge, hugging the cheeks and neck, then over the shoulders and back, in soft folds
  const folds = lod === 0 ? (phi, k) => 1 + 0.045 * k * k * (Math.abs(Math.sin(phi * 4.5 + 0.7)) - 0.64) : () => 1;
  if (o.wrap) { wrapDrape(B, rig, lod, H, shape, { nu, nv, open, bottomBack, yEndAt, W, neckClear, torsoClear, folds }); return; }
  // the drape (qa-r1): wool hangs plumb from the cap's edge — at the sides of the face straight down past the jaw — until
  // it meets the neck, the trapezius and the shoulders, which it then lies on (neckClear / torsoClear push it out over
  // them); it widens only a little toward its foot, more behind. The ends at the front reach the collarbones even on the
  // short cloth. (Before, each column ran in a straight line from the cap to a point out on the shoulder tip, and the
  // short cloth stopped 8 cm above the shoulder: the front ends stood out from the temples like wings.)
  B.grid(nu, nv, (i, j) => {
    const phi = lerp(open, Math.PI * 2 - open, i / nu);
    const c = -Math.cos(phi);
    const k = j / nv;
    const top = headSurf(H, shape, phi, yEndAt(phi));
    top.addScaledVector(top.clone().setY(top.y * 0.3).normalize(), 0.02 * hs).add(H.C);
    const yB = lerp(sh.y + 0.03, bottomBack, smooth(-0.5, 1, c)) + (o.short ? 0.08 * smooth(-0.2, 0.6, c) - 0.03 * Math.max(0, -c) : 0);
    const y = lerp(top.y, yB, smooth(0, 1, k));
    const rTop = Math.hypot(top.x, top.z - H.C.z);
    const ang = Math.atan2(top.x, -(top.z - H.C.z));
    const kk = k * k * (1.4 - 0.4 * k);
    let r = rTop * (1 + (0.05 + 0.1 * Math.max(0, c)) * kk) * (1 + 0.03 * Math.sin(Math.PI * k)) * folds(phi, k);
    if (y > nk.y - 0.08 && y < nk.y + 0.12) r = Math.max(r, neckClear(y, c) + 0.002);
    if (k > 0) r = Math.max(r, torsoClear(y, ang));
    const p = V(Math.sin(ang) * r, y, H.C.z - Math.cos(ang) * r);
    // the edge framing the face is rolled; inner folds a touch darker
    const edge = Math.min(phi - open, Math.PI * 2 - open - phi);
    const shade = 1 - 0.12 * smooth(0.12, 0, edge) - (lod === 0 ? 0.08 * k * Math.max(0, 0.64 - Math.abs(Math.sin(phi * 4.5 + 0.7))) : 0);
    return { p, u: phi * 0.12, v: -0.2 - k * 0.5, w: W(k), shade };
  }, { inside: (A) => V(0, A.y, H.C.z) });
}

/**
 * The atifah (people-4-fix): the head-cloth wound round the head and the sides of the face down to the beard - "any
 * wrapping not like the Ishmaelites' is no wrapping; Rav Nachman showed it: up to the sides of the beard" (Moed Katan
 * 24a) - and a fold of it brought over the mouth ("al safam ya'teh", Vayikra 13:45; Rambam Avel 5:19). The mourner's;
 * the menudeh's by the same (reconstruction, Moed Katan 15a leaves it open). From under the cap's edge the cloth hugs
 * the head over the beard to the chin (no gap at the cap), then falls round the neck to the shoulders and back.
 */
function wrapDrape(B, rig, lod, H, shape, q) {
  const { hs, f } = H;
  const { nu, nv, open, bottomBack, yEndAt, W, neckClear, torsoClear, folds } = q;
  const sh = R(rig, 'uarm_r'), ch = R(rig, 'chest'), nk = R(rig, 'neck');
  const yC = f.chinY - 0.004 * hs;
  const off = (y) => lerp(0.016, 0.021, smooth(f.eyeY, f.mouthY, y)) * hs;    // clear of the hair, and of the beard below the cheekbones
  const hug = (phi, y) => { const S = headSurf(H, shape, phi, y); return S.addScaledVector(S.clone().setY(S.y * 0.3).normalize(), off(y)).add(H.C); };
  const kH = 0.45;
  B.grid(nu, nv, (i, j) => {
    const phi = lerp(open, Math.PI * 2 - open, i / nu), c = -Math.cos(phi), k = j / nv;
    let p;
    if (k <= kH) p = hug(phi, lerp(yEndAt(phi) + 0.01 * hs, yC, (k / kH) ** 0.9));   // from under the cap's edge
    else {
      const t = (k - kH) / (1 - kH), top = hug(phi, yC);
      const yB = lerp(sh.y + 0.03, bottomBack, smooth(-0.5, 1, c));
      const rx = rig.dims.shX + 0.04, rz = rig.dims.chest[1] + 0.035, front = Math.max(0, -c);
      const lowX = Math.sin(phi) * rx * (1 - 0.35 * front), lowZ = ch.z - Math.cos(phi) * rz + 0.01;
      const tt = t * t * (1.4 - 0.4 * t), y = lerp(top.y, yB, smooth(0, 1, t));
      const rTop = Math.hypot(top.x, top.z - H.C.z), rLow = Math.hypot(lowX, lowZ - H.C.z);
      let r = lerp(rTop, rLow, tt) * (1 + 0.04 * Math.sin(Math.PI * t)) * folds(phi, t);
      if (y > nk.y - 0.08 && y < nk.y + 0.12) r = Math.max(r, neckClear(y, c) + 0.002);
      const ang = Math.atan2(lerp(top.x, lowX, tt), -lerp(top.z - H.C.z, lowZ - H.C.z, tt));
      r = Math.max(r, torsoClear(y, ang));
      p = V(Math.sin(ang) * r, y, H.C.z - Math.cos(ang) * r);
    }
    const edge = Math.min(phi - open, Math.PI * 2 - open - phi);
    return { p, u: phi * 0.12, v: -0.2 - k * 0.5, w: W(k > kH ? 1 : 0), shade: 1 - 0.12 * smooth(0.12, 0, edge) };
  }, { inside: (A) => V(0, A.y, H.C.z) });
  // the fold over the mouth: from under the nose to the chin, its ends under the drape's edges, the edges rolled
  const hb = rig.index.head;
  faceShell(B, H, shape, L3(lod, 16, 8, 4), L3(lod, 3, 2, 1), (a, b) => ({
    phi: a * (open + 0.12), y: lerp(f.nTip - 0.01 * hs, f.chinY + 0.002 * hs, b),
    t: lerp(0.022, 0.016, smooth(0.75, 1, Math.abs(a))) * hs * (1 + (lod === 0 ? 0.05 * Math.sin(a * 9 + b * 3) : 0)), hang: 0,
    shade: Math.abs(b - 0.5) > 0.4 ? 0.86 : 1,
  }), () => [[hb, 1]]);
}

// --------------------------------------------------------------------------------------------- limbs
function limbRings(points, radii) {
  const n = points.length;
  return points.map((c, j) => {
    const dir = (j < n - 1 ? points[j + 1].clone().sub(c) : c.clone().sub(points[j - 1])).normalize();
    if (j > 0 && j < n - 1) dir.add(c.clone().sub(points[j - 1]).normalize()).normalize();
    const ref = Math.abs(dir.z) > 0.9 ? V(0, 1, 0) : V(0, 0, 1);
    const az = ref.clone().addScaledVector(dir, -ref.dot(dir)).normalize();
    const ax = new Vector3().crossVectors(az, dir).normalize();
    const [rx, rz] = Array.isArray(radii[j]) ? radii[j] : [radii[j], radii[j]];
    return { c, rx, rz, ax, az };
  });
}

/**
 * Arm: a sleeve (garment class) to `sleeveTo` ('wrist' | 'elbow' | 'short' | 'none') and skin below.
 * The sleeve top is a low dome tucked inside the torso's shoulder so raised arms never open a hole.
 * Sleeves bunch a little at the elbow and close at the wrist; the inner arm is shaded (armpit, against the body).
 */
export function arm(B, rig, lod, s, o = {}) {
  const morph = B.morph;
  B.morph = null;                                   // sleeves and hands keep their shape whatever the build
  armBody(B, rig, lod, s, o);
  B.morph = morph;
}

function armBody(B, rig, lod, s, o) {
  const k = rig.dims.H / 1.67;
  const sg = s === 'l' ? -1 : 1;
  const sh = R(rig, `uarm_${s}`), el = R(rig, `farm_${s}`), wr = R(rig, `hand_${s}`);
  const W = (p) => envelope(rig, p, { [`clav_${s}`]: 0.5, [`uarm_${s}`]: 1, [`farm_${s}`]: 1, [`hand_${s}`]: 0.7, chest: 0.2 }, 4);
  const mid = (a, b, t) => a.clone().lerp(b, t);
  const seg = L3(lod, 16, 7, 5);
  const sleeve = o.sleeveTo || 'wrist';
  const t = o.thick ?? 0.006;
  const fem = rig.dims.sex === 'f';
  const ra = (fem ? 0.04 : 0.046) * k, re = (fem ? 0.033 : 0.038) * k, rf = (fem ? 0.031 : 0.036) * k, rw = (fem ? 0.023 : 0.026) * k;
  const top = sh.clone().add(V(-sg * 0.02 * k, -0.03 * k, 0));
  // the side of the arm facing the body (+/−x toward the midline) is in the body's shadow
  const inner = lod <= 1 ? (th, j, p) => 1 - 0.14 * Math.max(0, -sg * (p.x - (j < 2 ? sh.x : el.x)) / (ra + t)) * (j <= 2 ? 1 : 0.5) : null;
  B.set({ cls: CLS.SKIN, pat: PAT.SKIN, rough: 0.55, metal: 0, color: [1, 1, 1], grp: 0 });
  if (sleeve === 'elbow' || sleeve === 'short' || sleeve === 'none') {
    const from = sleeve === 'none' ? top : sleeve === 'short' ? mid(sh, el, 0.45) : mid(sh, el, 0.82);
    B.tube(limbRings([from, el, mid(el, wr, 0.5), wr.clone().add(V(0, 0.01, 0))], [ra * 0.92, re * 0.95, rf * 0.98, rw]), { seg, weights: W, shade: inner });
  }
  if (sleeve !== 'none') {
    B.set({ cls: o.cls ?? CLS.GA, pat: o.pat ?? PAT.LINEN_BOX, rough: o.rough ?? 0.85, metal: 0, color: o.color || [1, 1, 1], grp: o.grp || 0 });
    let pts, rad;
    // a long sleeve is cut full over the arm — the cloth stands off it — and closes to a hand's width at the wrist (Rambam
    // KhM 8:17); fuller than the arm by ~12 % above the elbow and ~10 % below (qa-r1: raised in the blessing, sleeves cut
    // to the arm's own girth read as sticks)
    const fu = 1.12, ff = 1.1;
    if (sleeve === 'wrist' && lod >= 3) {
      pts = [top, el, wr.clone().add(V(0, 0.016 * k, 0))];
      rad = [(ra + t + 0.006) * fu, (re + t) * fu, rw + t * 0.8];
    } else if (sleeve === 'wrist' && lod <= 1) {
      // a little bunching at the elbow, the sleeve closing at the wrist (hand-wide — Rambam KhM 8:17)
      pts = [top, mid(sh, el, 0.3), mid(sh, el, 0.65), mid(sh, el, 0.9), el, mid(el, wr, 0.2), mid(el, wr, 0.55), mid(el, wr, 0.85), wr.clone().add(V(0, 0.016 * k, 0))];
      rad = [ra + t + 0.006, (ra + t + 0.002) * fu, (ra * 0.97 + t) * fu, (re * 1.08 + t) * fu, (re * 1.1 + t) * fu, (re * 1.04 + t) * ff, (rf * 0.95 + t * 0.8) * ff, rw * 1.12 + t * 0.7, rw + t * 0.8];
    } else if (sleeve === 'wrist') {
      pts = [top, mid(sh, el, 0.45), el, mid(el, wr, 0.55), wr.clone().add(V(0, 0.016 * k, 0))];
      rad = [ra + t + 0.006, (ra * 0.98 + t) * fu, (re + t) * fu, (rf + t * 0.6) * ff, rw + t * 0.8];
    } else if (sleeve === 'elbow') {
      pts = [top, mid(sh, el, 0.5), mid(sh, el, 0.92)];
      rad = [ra + t + 0.008, ra * 1.1 + t, re * 1.32 + t];
    } else {
      pts = [top, mid(sh, el, 0.48)];
      rad = [ra + t + 0.008, ra * 1.12 + t];
    }
    const nP = pts.length;
    rad[0] *= 0.94;
    // gate-people: the elbow's crease zone in uv.v — v = 10 at the elbow, v − 10 the distance above it along the sleeve
    // (material.js pElbowH)
    let sEl = 0, acc = 0, best = Infinity;
    for (let i = 0; i < nP; i++) {
      if (i) acc += pts[i].distanceTo(pts[i - 1]);
      const dd = pts[i].distanceTo(el);
      if (dd < best) { best = dd; sEl = acc + (i === nP - 1 ? dd : 0); }
    }
    B.tube(limbRings(pts, rad), {
      seg, weights: W, capA: lod >= 2 ? 'flat' : 'dome', domeH: 0.35, v0: 10 + sEl,
      radial: lod === 0 ? (th, j) => 1 + 0.05 * (Math.abs(Math.sin(th * 2.5 + j * 1.3)) - 0.6) * (j > 1 && j < nP - 1 ? 1 : 0.3) : null,
      shade: inner,
    });
  }
  hand(B, rig, lod, s);
}

export function hand(B, rig, lod, s, top = Infinity) {
  if (usePart(B, 'hand', { side: s, below: top })) return;
  const sg = s === 'l' ? -1 : 1;
  const hs = rig.dims.handS;
  const w = R(rig, `hand_${s}`), kn = R(rig, `fing_${s}`), k2 = R(rig, `fing2_${s}`), ix = R(rig, `idx_${s}`), i2 = R(rig, `idx2_${s}`), th = R(rig, `thb_${s}`);
  const down = kn.clone().sub(w).normalize();
  const palmN = new Vector3().crossVectors(down, V(0, 0, 1)).multiplyScalar(sg).normalize(); // palm faces the thigh
  const back = new Vector3().crossVectors(palmN, down).multiplyScalar(sg).normalize();       // +z: toward the little finger
  const rot = new Matrix4().makeBasis(palmN, down.clone().negate(), back.clone().negate());
  const I = rig.index;
  const hb = I[`hand_${s}`], fb = I[`fing_${s}`], f2 = I[`fing2_${s}`], ib = I[`idx_${s}`], i2b = I[`idx2_${s}`], tb = I[`thb_${s}`];
  B.set({ cls: CLS.SKIN, pat: PAT.SKIN, rough: 0.55, metal: 0, color: [1, 1, 1], grp: 0 });
  const palmL = kn.distanceTo(w);
  if (lod === 1) { handLod1(B, rig, s, { sg, hs, w, kn, k2, ix, i2, th, down, palmN, back, rot, hb, fb, f2, ib, i2b, tb, palmL }); return; }
  if (lod >= 2) {
    // mitten: palm + fingers in one shape (fingers curl with fing_*), thumb separate at LOD1
    const q = L3(lod, 0, 7, 5);
    B.ellipsoid(w.clone().addScaledVector(down, palmL * 0.95), [0.0145 * hs, palmL * 1.05, 0.036 * hs], { nu: q, nv: lod === 1 ? 5 : 3, xf: rot,
      weights: (p) => normW([[hb, 1], [fb, 2 * smooth(kn.y + 0.01, kn.y - 0.045, p.y)]]) });
    if (lod === 1) B.ellipsoid(th.clone().addScaledVector(down, 0.024 * hs).addScaledVector(back, -0.006 * hs), [0.0105 * hs, 0.03 * hs, 0.01 * hs], { nu: 5, nv: 3, xf: rot, bone: tb });
    return;
  }
  // wrist: skin between the sleeve's cuff and the palm
  B.tube(limbRings([w.clone().addScaledVector(down, -0.03 * hs), w.clone().addScaledVector(down, 0.012 * hs)], [[0.019 * hs, 0.027 * hs], [0.0155 * hs, 0.031 * hs]]), {
    seg: 12, weights: (p) => normW([[I[`farm_${s}`], 1 - smooth(-0.02 * hs, 0.01 * hs, p.clone().sub(w).dot(down))], [hb, smooth(-0.02 * hs, 0.01 * hs, p.clone().sub(w).dot(down))]]),
  });
  // palm: a rounded block, a little narrower at the wrist, thicker at the heel of the hand; knuckle ridge on the back
  const pc = w.clone().addScaledVector(down, palmL * 0.52).addScaledVector(back, 0.002 * hs);
  const pr = [0.0158 * hs, palmL * 0.57, 0.04 * hs];
  B.ellipsoid(pc, pr, {
    nu: 12, nv: 8, xf: rot,
    deform: (l) => {
      const qx = l.x / pr[0], qy = l.y / pr[1], qz = l.z / pr[2];
      const e = (t) => Math.sign(t) * Math.abs(t) ** 0.9;
      l.set(e(qx) * pr[0], e(qy) * pr[1], e(qz) * pr[2]);
      l.z *= 1 - 0.16 * smooth(0, 1, qy);                 // narrower toward the wrist (+y = up)
      if (qx > 0) l.x *= 1 + 0.08 * smooth(0.1, 1, qy);    // the fleshy heel of the palm
      if (qx < 0) l.x *= 1 + 0.18 * Math.exp(-(((qy + 0.85) / 0.18) ** 2)); // the knuckle ridge (back of the hand)
      if (qx > 0) l.x *= 1 - 0.18 * Math.exp(-((qy / 0.5) ** 2)) * (1 - qz * qz); // the hollow of the palm
      return l;
    },
    weights: (p) => normW([[hb, 1], [I[`farm_${s}`], 0.4 * smooth(w.y - 0.02, w.y + 0.02, p.y)]]),
    shade: (l) => (l.x > 0 ? 0.94 : 1),
  });
  // thenar pad at the base of the thumb
  B.ellipsoid(w.clone().addScaledVector(down, palmL * 0.3).addScaledVector(back, -0.028 * hs).addScaledVector(palmN, 0.007 * hs),
    [0.0125 * hs, 0.028 * hs, 0.016 * hs], { nu: 8, nv: 5, xf: rot, weights: [[hb, 0.6], [tb, 0.4]] });
  // fingers: separate two-segment capsules (proximal on fing_/idx_, middle+distal on fing2_/idx2_), knuckles,
  // nails. The ring and little fingers carry a little more natural flex than the middle (a relaxed cascade).
  const fl = k2.distanceTo(kn), il = i2.distanceTo(ix);
  const curlAxis = new Vector3().crossVectors(down, palmN).normalize();   // rotating +θ about it moves a tip toward the palm
  const fingers = [
    { base: ix, zo: 0.004, b1: ib, b2: i2b, p: il, d: 0.042, r: 0.0098, drop: 0.002, flex: 2 },
    { base: kn, zo: -0.0135, b1: fb, b2: f2, p: fl, d: 0.045, r: 0.0101, drop: 0, flex: 6 },
    { base: kn, zo: 0.0025, b1: fb, b2: f2, p: fl * 0.96, d: 0.042, r: 0.0096, drop: 0.002, flex: 12 },
    { base: kn, zo: 0.0175, b1: fb, b2: f2, p: fl * 0.86, d: 0.034, r: 0.0087, drop: 0.006, flex: 19 },
  ];
  for (const g of fingers) {
    const o = g.base.clone().addScaledVector(back, g.zo * hs).addScaledVector(down, g.drop * hs);
    const pipStraight = g.base.clone().addScaledVector(back, g.zo * hs).addScaledVector(down, g.p);
    const pip = pipStraight;
    // the middle and distal phalanges flex a little from the PIP joint for the cascade
    const fdir = down.clone().applyAxisAngle(curlAxis, (g.flex * Math.PI) / 180);
    const tip = pip.clone().addScaledVector(fdir, g.d * hs);
    const r = g.r * hs;
    const knuckle = o.clone().addScaledVector(down, -0.006 * hs).addScaledVector(palmN, -0.0025 * hs);
    B.tube(limbRings([knuckle, o.clone().lerp(pip, 0.5), pip], [[r * 1.12, r * 1.1], [r * 0.92, r * 0.98], [r * 0.98, r * 1.02]]), {
      seg: 7, weights: (p) => normW([[g.b1, 1], [hb, 1.2 * (1 - smooth(0, 0.016 * hs, p.clone().sub(o).dot(down)))]]),
    });
    B.tube(limbRings([pip.clone().addScaledVector(down, -0.004 * hs), pip.clone().lerp(tip, 0.55), tip], [[r * 0.98, r * 1.02], [r * 0.86, r * 0.92], [r * 0.8, r * 0.86]]), {
      seg: 7, capB: 'dome', domeH: 0.95, bone: g.b2,
      shade: (th2, j) => (j === 1 ? 0.92 : 1),
    });
    B.set({ cls: CLS.SKIN, pat: PAT.NAIL, rough: 0.3, metal: 0, color: [1.14, 1.04, 1.0], grp: 0 });
    const nailUp = palmN.clone().negate();
    B.ellipsoid(tip.clone().addScaledVector(nailUp, r * 0.8 - 0.0012).addScaledVector(fdir, -0.005 * hs), [r * 0.6, 0.0026 * hs, 0.0062 * hs],
      { nu: 6, nv: 3, lat: [0, 0.5], bone: g.b2, xf: new Matrix4().makeBasis(back, nailUp, fdir) });
    B.set({ cls: CLS.SKIN, pat: PAT.SKIN, rough: 0.55, metal: 0, color: [1, 1, 1], grp: 0 });
  }
  // thumb: metacarpal (blended into the palm), proximal and distal phalanx, lying along the index
  // the thumb lies along the side of the index, a little toward the palm (relaxed), not splayed forward
  const tdir = down.clone().multiplyScalar(0.95).addScaledVector(back, 0.04).addScaledVector(palmN, 0.1).normalize();
  // the metacarpal lies inside the thenar pad; the free thumb starts at its knuckle
  const t0 = th.clone().addScaledVector(tdir, 0.012 * hs), t1 = th.clone().addScaledVector(tdir, 0.04 * hs);
  const t2 = th.clone().addScaledVector(tdir, 0.064 * hs), t3 = th.clone().addScaledVector(tdir, 0.084 * hs);
  B.tube(limbRings([t0, t1, t2, t3], [0.0118 * hs, 0.0106 * hs, 0.0098 * hs, 0.0088 * hs]), {
    seg: 9, capB: 'dome', domeH: 0.95, weights: (p) => normW([[tb, 1], [hb, 0.9 * (1 - smooth(0, 0.03 * hs, p.distanceTo(t0)))]]),
  });
  B.set({ cls: CLS.SKIN, pat: PAT.NAIL, rough: 0.3, metal: 0, color: [1.14, 1.04, 1.0], grp: 0 });
  const dors = palmN.clone().multiplyScalar(-0.5).addScaledVector(back, -0.85);
  dors.addScaledVector(tdir, -dors.dot(tdir)).normalize();
  const tx = new Vector3().crossVectors(dors, tdir).normalize();
  B.ellipsoid(t3.clone().addScaledVector(tdir, -0.006 * hs).addScaledVector(dors, 0.0094 * hs * 0.82), [0.0058 * hs, 0.0026 * hs, 0.0066 * hs],
    { nu: 6, nv: 3, lat: [0, 0.5], bone: tb, xf: new Matrix4().makeBasis(tx, dors, tdir) });
  B.set({ cls: CLS.SKIN, pat: PAT.SKIN, rough: 0.55, metal: 0, color: [1, 1, 1], grp: 0 });
}

/**
 * gate-people: the LOD1 hand (≈ 3–8 m on low, 5–12 m on high — the distance the 'Go' views see hands from): a palm with
 * the knuckle ridge, four separate fingers in the relaxed cascade (each a proximal and a distal segment on its own bones,
 * so a grip or a gesture bends them) and the thumb along the index — the silhouette of a hand, not of a mitten. The same
 * joints and cascade as LOD0, ≈ 230 triangles (the mitten: 100).
 */
function handLod1(B, rig, s, q) {
  const { hs, w, kn, k2, ix, i2, th, down, palmN, back, rot, hb, fb, f2, ib, i2b, tb, palmL } = q;
  const I = rig.index;
  B.ellipsoid(w.clone().addScaledVector(down, palmL * 0.5).addScaledVector(back, 0.002 * hs), [0.0152 * hs, palmL * 0.58, 0.039 * hs], {
    nu: 8, nv: 5, xf: rot,
    deform: (l) => { if (l.x < 0) l.x *= 1 + 0.16 * Math.exp(-((((l.y / (palmL * 0.58)) + 0.85) / 0.2) ** 2)); return l; },
    weights: (p) => normW([[hb, 1], [I[`farm_${s}`], 0.4 * smooth(w.y - 0.02, w.y + 0.02, p.y)]]),
  });
  B.ellipsoid(w.clone().addScaledVector(down, palmL * 0.3).addScaledVector(back, -0.028 * hs).addScaledVector(palmN, 0.007 * hs),
    [0.012 * hs, 0.027 * hs, 0.015 * hs], { nu: 6, nv: 4, xf: rot, weights: [[hb, 0.6], [tb, 0.4]] });
  const fl = k2.distanceTo(kn), il = i2.distanceTo(ix);
  const curlAxis = new Vector3().crossVectors(down, palmN).normalize();
  const fingers = [
    { base: ix, zo: 0.004, b1: ib, b2: i2b, p: il, d: 0.042, r: 0.0098, drop: 0.002, flex: 2 },
    { base: kn, zo: -0.0135, b1: fb, b2: f2, p: fl, d: 0.045, r: 0.0101, drop: 0, flex: 6 },
    { base: kn, zo: 0.0025, b1: fb, b2: f2, p: fl * 0.96, d: 0.042, r: 0.0096, drop: 0.002, flex: 12 },
    { base: kn, zo: 0.0175, b1: fb, b2: f2, p: fl * 0.86, d: 0.034, r: 0.0087, drop: 0.006, flex: 19 },
  ];
  for (const g of fingers) {
    const o = g.base.clone().addScaledVector(back, g.zo * hs).addScaledVector(down, g.drop * hs);
    const pip = g.base.clone().addScaledVector(back, g.zo * hs).addScaledVector(down, g.p);
    const fdir = down.clone().applyAxisAngle(curlAxis, (g.flex * Math.PI) / 180);
    const tip = pip.clone().addScaledVector(fdir, g.d * hs);
    const r = g.r * hs * 1.05;          // a touch fuller: at 5–10 m a finger of true girth is under a pixel wide
    const knuckle = o.clone().addScaledVector(down, -0.006 * hs).addScaledVector(palmN, -0.0025 * hs);
    B.tube(limbRings([knuckle, pip], [[r * 1.12, r * 1.1], [r * 0.98, r * 1.02]]), {
      seg: 5, weights: (p) => normW([[g.b1, 1], [hb, 1.2 * (1 - smooth(0, 0.016 * hs, p.clone().sub(o).dot(down)))]]),
    });
    B.tube(limbRings([pip.clone().addScaledVector(down, -0.004 * hs), tip], [[r * 0.98, r * 1.02], [r * 0.82, r * 0.88]]), {
      seg: 5, capB: 'dome', domeH: 0.9, bone: g.b2,
    });
  }
  const tdir = down.clone().multiplyScalar(0.95).addScaledVector(back, 0.04).addScaledVector(palmN, 0.1).normalize();
  const t0 = th.clone().addScaledVector(tdir, 0.012 * hs), t2 = th.clone().addScaledVector(tdir, 0.058 * hs), t3 = th.clone().addScaledVector(tdir, 0.084 * hs);
  B.tube(limbRings([t0, t2, t3], [0.0122 * hs, 0.0102 * hs, 0.0092 * hs]), {
    seg: 5, capB: 'dome', domeH: 0.9, weights: (p) => normW([[tb, 1], [hb, 0.9 * (1 - smooth(0, 0.03 * hs, p.distanceTo(t0)))]]),
  });
}

/**
 * A bare shin from the ankle up to `to` (at most just above the knee): the ankle's narrow neck with the malleoli either
 * side (the inner one higher and further forward), the Achilles tendon behind, the tibia's flat inner face and its
 * crest in front, the calf's belly in the upper half behind (its inner head lower and fuller), the knee with the
 * kneecap and the condyles, the thigh's start above. Rings in u = 0 at the ankle joint … 1 at the knee joint:
 * [u, across, front–back, centre shift back].
 */
function bareShin(B, rig, lod, s, to, legW) {
  const k = rig.dims.H / 1.67, sg = s === 'l' ? -1 : 1;
  const an = R(rig, `foot_${s}`), sn = R(rig, `shin_${s}`);
  const L = sn.y - an.y;
  const prof = [[-0.03, 0.031, 0.029, 0.004], [0.06, 0.034, 0.03, 0.003], [0.2, 0.029, 0.031, 0.006], [0.42, 0.034, 0.039, 0.01],
    [0.62, 0.042, 0.048, 0.014], [0.8, 0.045, 0.047, 0.011], [0.93, 0.043, 0.042, 0.004], [1.03, 0.047, 0.047, 0], [1.15, 0.053, 0.055, 0.004]];
  const sel = lod === 0 ? prof : prof.filter((_, i) => [0, 2, 4, 6, 7, 8].includes(i));
  const uTo = (to - an.y) / L;
  const rows = sel.filter(([u]) => u < uTo - 0.02);
  // the last ring at `to`, interpolated
  const lastI = prof.findIndex(([u]) => u >= uTo);
  if (lastI > 0) {
    const [u0, a0, b0, z0] = prof[lastI - 1], [u1, a1, b1, z1] = prof[lastI], t = (uTo - u0) / (u1 - u0);
    rows.push([uTo, lerp(a0, a1, t), lerp(b0, b1, t), lerp(z0, z1, t)]);
  } else rows.push([uTo, ...prof[prof.length - 1].slice(1)]);
  const rings = rows.map(([u, a, b, zb]) => ({
    c: V(lerp(an.x, sn.x, clamp(u)), an.y + u * L, lerp(an.z, sn.z, clamp(u)) + zb * k), rx: a * k, rz: b * k, u,
    ax: V(1, 0, 0), az: V(0, 0, 1),                       // θ = 0 toward +x, π/2 toward the back
  }));
  const bump = (u, c, w) => Math.exp(-(((u - c) / w) ** 2));
  B.tube(rings, {
    seg: L3(lod, 16, 9, 5), weights: legW,
    radial: (th, j) => {
      const u = rings[j].u, sn2 = Math.sin(th), cs = Math.cos(th);
      const F = Math.max(0, -sn2), Bk = Math.max(0, sn2), med = Math.max(0, -sg * cs), lat = Math.max(0, sg * cs);
      let m = 1;
      m += 0.14 * med ** 3 * bump(u, 0.05, 0.05) + 0.12 * lat ** 3 * bump(u, 0.02, 0.05);          // the malleoli
      m += 0.08 * Bk ** 4 * bump(u, 0.12, 0.12);                                                    // the Achilles tendon
      m -= 0.06 * F ** 3 * bump(u, 0.5, 0.3) * (1 - 0.6 * med);                                     // the tibia's flat face …
      m += 0.025 * Math.exp(-(((cs + sg * 0.25) / 0.18) ** 2)) * F * bump(u, 0.5, 0.3);              // … and its crest
      m += 0.08 * Bk ** 1.5 * bump(u, 0.66, 0.16) + 0.05 * Bk * med * bump(u, 0.58, 0.14);          // the calf, its inner head lower
      m += 0.1 * F ** 3 * bump(u, 1.03, 0.05) + 0.05 * Math.abs(cs) ** 4 * bump(u, 1.0, 0.06);      // the kneecap, the condyles
      m -= 0.05 * Bk ** 3 * bump(u, 1.0, 0.05);                                                      // the hollow behind the knee
      return m;
    },
    shade: (th, j) => {
      const u = rings[j].u, Bk = Math.max(0, Math.sin(th));
      return 1 - 0.12 * Bk ** 2 * bump(u, 1.0, 0.05) - 0.06 * Bk * bump(u, 0.2, 0.08);
    },
  });
}

/**
 * Bare foot (and ankle up to `to` height) — everyone is barefoot on Har HaBayit (Rambam BhB 7:2; the kohanim
 * with nothing between foot and floor, Zevachim 24a). LOD0: heel, arch, ankle bones, the ball of the foot and
 * five toes with nails; the sole a little darker (dust of the courts). LOD1+: one shaped volume.
 */
export function foot(B, rig, lod, s, o = {}) {
  const sg = s === 'l' ? -1 : 1;
  const k = rig.dims.H / 1.67;
  const an = R(rig, `foot_${s}`), toe = R(rig, `toe_${s}`), sn = R(rig, `shin_${s}`);
  const fb = rig.index[`foot_${s}`], tb = rig.index[`toe_${s}`];
  B.set({ cls: CLS.SKIN, pat: PAT.SKIN, rough: 0.6, metal: 0, color: [1, 1, 1], grp: 0 });
  const to = Math.min(o.to ?? an.y + 0.16, sn.y + 0.06);
  // (the prepared foot reaches 17 cm over the ankle; the shin above it as far as the garment shows it)
  const v0 = B.pos.length / 3;
  if ((to < an.y + 0.17 * k || B.lib?.shin) && usePart(B, 'foot', { side: s })) {
    if (to > an.y + 0.16 * k) usePart(B, 'shin', { side: s, keep: (x, y) => y * k < to + 0.02 });
    // over the hem the leg is out of sight: drawn in up to 2 cm toward its bone, so the calf does not touch a reduced tunic
    if (o.hem) for (let v = v0; v < B.pos.length / 3; v++) {
      const y = B.pos[v * 3 + 1], w = 0.02 * smooth(o.hem + 0.01, o.hem + 0.06, y);
      if (!w) continue;
      const u = clamp((y - an.y) / (sn.y - an.y), 0, 1), cx = an.x + (sn.x - an.x) * u, cz = an.z + (sn.z - an.z) * u, dx = B.pos[v * 3] - cx, dz = B.pos[v * 3 + 2] - cz, f = Math.max(0.4, 1 - w / (Math.hypot(dx, dz) || 1));
      B.pos[v * 3] = cx + dx * f; B.pos[v * 3 + 2] = cz + dz * f;
    }
    return;
  }
  const legW = (p) => envelope(rig, p, { [`shin_${s}`]: 1, [`foot_${s}`]: 0.6, [`thigh_${s}`]: 0.3 }, 4);
  if (to > an.y + 0.2 && lod <= 1) bareShin(B, rig, lod, s, to, legW);   // a bare shin to the knee (breeches, the bather)
  else {
    const pts = [V(an.x, an.y - 0.012, an.z + 0.004), V(an.x, lerp(an.y, to, 0.45), an.z), V(an.x, to, an.z - 0.004)];
    if (to > sn.y - 0.12) pts.splice(2, 0, V(sn.x, sn.y - 0.13 * k, sn.z));
    const rad = pts.map((p) => (p.y < an.y + 0.05 ? 0.034 * k : p.y > sn.y - 0.06 ? 0.048 * k : 0.04 * k));
    if (lod < 3) B.tube(limbRings(lod >= 2 ? [pts[0], pts[pts.length - 1]] : pts, lod >= 2 ? [rad[0], rad[rad.length - 1]] : rad), { seg: L3(lod, 14, 6, 4), weights: legW,
      radial: lod === 0 ? (th, j) => 1 + (j === 1 ? 0.06 * Math.max(0, -Math.sin(th)) : 0) : null }); // the calf behind
  }
  const len = rig.dims.footLen * 0.95;
  if (lod >= 2) {
    const cz = an.z - len * 0.26;
    const c = V(an.x + sg * 0.003, 0.036 * k, cz);
    B.ellipsoid(c, [0.038 * k, 0.042 * k, len * 0.5], {
      nu: L3(lod, 14, 8, 5), nv: L3(lod, 9, 5, 3),
      deform: (l) => {
        if (l.y < -0.028 * k) l.y = -0.028 * k - (l.y + 0.028 * k) * 0.15;
        const front = -l.z / (len * 0.52);
        l.y *= 1 - 0.55 * smooth(0.0, 1, front);
        l.x *= 1 + 0.12 * smooth(0.2, 0.8, front) - 0.25 * smooth(-0.3, -1, front);
        l.x += sg * 0.008 * smooth(0, 1, front);
        if (l.y > 0) l.y *= 1 + 0.6 * smooth(-0.1, -0.9, front);
        return l;
      },
      weights: (p) => (p.z < toe.z + 0.01 ? normW([[tb, 1], [fb, 0.6 * smooth(toe.z - 0.03, toe.z + 0.01, p.z)]]) : normW([[fb, 1], [tb, 0.3 * smooth(toe.z + 0.04, toe.z, p.z)]])),
      shade: (l) => (l.y < -0.02 * k ? 0.8 : 1),
    });
    return;
  }
  // LOD0 and (qa-r2) LOD1: the body of the foot lofted from the heel to the ball, sole flat with the medial arch lifted,
  // the toes apart. (LOD1 was one pointed ellipsoid: from 3–14 m, the distance most kohanim are seen at, the bare feet
  // of the kohanim — Zevachim 24a — read as toeless orange paddles.) The sole's edge is darker (the dust of the courts)
  // and so is everything within a centimetre of the floor (contact occlusion under the heel, the ball and the toes).
  const heelZ = an.z + len * 0.25, ballZ = toe.z + 0.012 * k;
  const secs0 = [ // [z, centre y, half-width, half-height, x shift outward]; the bottoms dip below 0 and are cut flat
    [heelZ + 0.004, 0.03, 0.014, 0.03, 0],
    [heelZ - 0.01, 0.032, 0.028, 0.036, 0],
    [an.z + 0.015, 0.045, 0.032, 0.05, 0],
    [an.z - 0.03, 0.04, 0.036, 0.045, 0.002],
    [lerp(an.z, ballZ, 0.55), 0.03, 0.04, 0.034, 0.004],
    [ballZ + 0.02, 0.02, 0.044, 0.024, 0.006],
    [ballZ - 0.004, 0.016, 0.045, 0.018, 0.007],
  ];
  const secs = lod === 0 ? secs0 : [secs0[0], secs0[2], secs0[3], secs0[4], secs0[6]];
  const iArch = lod === 0 ? [2, 4] : [1, 3], iMid = lod === 0 ? 3 : 2, iAnkle = lod === 0 ? 2 : 1;
  const rings = secs.map(([z, y, w, h, xs]) => ({ c: V(an.x + sg * (0.003 + xs) * k, y * k, z), rx: w * k, rz: h * k, ax: V(1, 0, 0), az: V(0, 1, 0) }));
  const fw = (p) => (p.z < ballZ + 0.02 ? normW([[fb, 1], [tb, 0.6 * smooth(ballZ + 0.02, ballZ - 0.01, p.z)]]) : normW([[fb, 1], [rig.index[`shin_${s}`], 0.4 * smooth(0.08 * k, 0.12 * k, p.y)]]));
  const floorAO = (p) => 1 - 0.2 * smooth(0.014 * k, 0.002 * k, p.y);
  B.tube(rings, {
    seg: lod === 0 ? 14 : 8, weights: fw, capA: 'dome', capB: lod === 0 ? 'dome' : 'flat', domeH: 0.5,
    radial: (th, j, Rg) => {
      const sinT = Math.sin(th), cosT = Math.cos(th);
      // the sole is cut flat on the floor; under the arch its inner side lifts; the ankle bones bulge
      let m = 1;
      const medial = -sg * cosT;            // +1 on the inner side
      if (j === iAnkle) m *= 1 + 0.08 * Math.abs(cosT) * Math.max(0, sinT + 0.2);
      if (sinT < 0) {
        const level = (0.0025 + (j >= iArch[0] && j <= iArch[1] ? 0.014 * Math.max(0, medial) * (j === iMid ? 1 : 0.6) : 0)) * k;
        m = Math.min(m, (Rg.c.y - level) / (Rg.rz * -sinT));
      }
      return Math.max(0.2, m);
    },
    shade: (th, j, p) => (Math.sin(th) < -0.6 ? 0.78 : Math.sin(th) < -0.25 ? 0.9 : 1) * floorAO(p),
  });
  // toes: the big toe and four smaller ones, splayed a little, with nails (LOD1: the big toe and the four others in two
  // pairs, mitten-like, no nails)
  const toes = lod === 0 ? [ // [x offset (× inner→outer), length, radius, width ×]
    [-0.026, 0.05, 0.0125, 1], [-0.006, 0.042, 0.0088, 1], [0.011, 0.038, 0.0082, 1], [0.026, 0.032, 0.0076, 1], [0.039, 0.026, 0.007, 1],
  ] : [[-0.026, 0.05, 0.0125, 1], [0.0025, 0.04, 0.0088, 1.9], [0.0325, 0.029, 0.0074, 1.8]];
  for (const [xo, L, r, wx] of toes) {
    const x0 = an.x + sg * (0.007 + xo) * k;
    const z0 = ballZ + 0.01 * k + Math.abs(xo) * 0.35;
    const y0 = 0.014 * k;
    const spread = sg * xo * 0.35;
    const p0 = V(x0, y0 + 0.003 * k, z0), p1 = V(x0 + spread * L, y0 + 0.002 * k, z0 - L * 0.55 * k), p2 = V(x0 + spread * L * 1.6, r * k * 0.85, z0 - L * k);
    B.set({ cls: CLS.SKIN, pat: PAT.SKIN, rough: 0.6, metal: 0, color: [1, 1, 1], grp: 0 });
    // the crease where the toe leaves the foot and the one across its joint (top), its underside on the floor
    B.tube(limbRings([p0, p1, p2], [[r * k * 1.05 * wx, r * k * 0.95], [r * k * wx, r * k * 0.82], [r * k * 0.9 * wx, r * k * 0.75]]), {
      seg: lod === 0 ? 6 : 5, capB: 'dome', domeH: 0.9, weights: (p) => normW([[tb, 1], [fb, 0.5 * smooth(z0 - 0.01, z0 + 0.005, p.z)]]),
      shade: (th, j, p) => (Math.sin(th) < -0.5 ? 0.8 : 1) * (j === 0 ? 0.84 : j === 1 && Math.sin(th) > 0.3 ? 0.93 : 1) * floorAO(p),
    });
    if (lod > 0) continue;
    B.set({ cls: CLS.SKIN, pat: PAT.NAIL, rough: 0.3, metal: 0, color: [1.12, 1.03, 0.98], grp: 0 });
    B.ellipsoid(p2.clone().add(V(0, r * k * 0.62, 0.004 * k)), [r * k * 0.62, 0.0018 * k, r * k * 0.75], { nu: 6, nv: 3, lat: [0, 0.5], bone: tb });
  }
}

// --------------------------------------------------------------------------------------------- garments
function torsoRings(rig, o = {}) {
  const d = rig.dims, k = d.H / 1.67;
  const nk = R(rig, 'neck'), sh = R(rig, 'uarm_r'), ch = R(rig, 'chest'), sp = R(rig, 'spine'), pv = R(rig, 'pelvis'), hp = R(rig, 'thigh_r');
  const t = o.thick ?? 0.006;
  const fem = d.sex === 'f';
  // neck → shoulder line: the trapezius falls ~5.5 cm (men) from the neck root to the shoulder tip, steep
  // near the neck and flattening outward (y = yAcr + drop·(1 − u)^1.4 along u = 0 … 1)
  const xN = d.neckR + t + 0.006, xA = d.shX + 0.012 * k + t;
  const yN = nk.y + 0.04 * k, yA = sh.y + 0.004 * k;
  const shoulderY = (u) => yA + (yN - yA) * (1 - u) ** 1.4;
  const rings = [
    { c: V(0, yN, nk.z + 0.002), rx: xN, rz: d.neckR + t + 0.004, tag: 'collar' },
    { c: V(0, shoulderY(0.24), 0.01), rx: lerp(xN, xA, 0.24), rz: lerp(d.neckR * 1.25, d.chest[1] * 0.98, 0.3) + t, tag: 'trap0' },
    { c: V(0, shoulderY(0.55), 0.012), rx: lerp(xN, xA, 0.55), rz: d.chest[1] * 0.84 + t, tag: 'trap' },
    { c: V(0, yA, 0.008), rx: xA, rz: d.chest[1] * 0.98 + t, tag: 'shoulder' },
    { c: V(0, ch.y + 0.075 * k, -0.002), rx: d.chest[0] * 1.02 + t, rz: d.chest[1] + t + (fem ? 0.008 : 0), tag: 'chest' },
    { c: V(0, ch.y - 0.03 * k, 0.0), rx: d.chest[0] * 0.95 + t, rz: d.chest[1] * 0.97 + t, tag: 'ribs' },
    { c: V(0, sp.y, 0.002), rx: d.waist[0] + t, rz: d.waist[1] + t, tag: 'waist' },
    { c: V(0, pv.y - 0.035 * k, 0.004), rx: d.hips[0] + t, rz: d.hips[1] + t, tag: 'hips' },
    { c: V(0, hp.y - 0.06 * k, 0.008), rx: d.hips[0] * 1.03 + t, rz: d.hips[1] * 1.05 + t, tag: 'seat' },
  ];
  let out = rings;
  if (o.from) out = rings.slice(rings.findIndex((r) => r.tag === o.from));
  if (o.lod === 2) out = out.filter((r) => ['collar', 'trap', 'shoulder', 'chest', 'waist', 'hips', 'seat'].includes(r.tag));
  if (o.lod >= 3) out = out.filter((r) => ['collar', 'shoulder', 'chest', 'waist', 'hips'].includes(r.tag));
  return out;
}

function skirtRings(rig, hemY, o = {}) {
  const d = rig.dims, k = d.H / 1.67;
  const hp = R(rig, 'thigh_r');
  const t = o.thick ?? 0.006;
  const top = hp.y - 0.06 * k;
  const flare = o.flare ?? 0.05 * k;
  const step = o.lod === 0 ? 0.1 : 0.16;
  const n = o.lod >= 3 ? 1 : o.lod === 2 ? 2 : Math.max(2, Math.round((top - hemY) / (step * k)));
  const rings = [];
  for (let j = 1; j <= n; j++) {
    const s = j / n;
    const y = lerp(top, hemY, s);
    rings.push({ c: V(0, y, 0.008 + 0.01 * s), rx: d.hips[0] * 1.03 + t + flare * s ** 1.3 + (o.extra || 0), rz: d.hips[1] * 1.05 + t + flare * 0.85 * s ** 1.3 + (o.extra || 0), s });
  }
  return rings;
}

function torsoW(rig, armMul = 0.18) {
  return (p) => envelope(rig, p, { pelvis: 1, spine: 1, chest: 1, neck: 0.5, clav_l: 0.35, clav_r: 0.35, uarm_l: armMul, uarm_r: armMul }, 4);
}

/**
 * Skirt weights on the cage (cloth.js): pelvis at the seat → the upper cage bone toward the knee → the hem cage
 * bone below it; left/right by side with a soft blend across the middle (the cloth webs between the legs).
 */
function skirtW(rig, yTop, yHem, mid = 0.05) {
  const I = rig.index;
  const kneeY = R(rig, 'skh_r').y;
  const tw = torsoW(rig);
  return (p) => {
    if (p.y > yTop) return tw(p);
    const u = clamp((yTop - p.y) / Math.max(0.05, yTop - kneeY));
    const wPel = 1 - smooth(0, 0.6, u);
    const wHem = p.y < kneeY + 0.03 ? smooth(kneeY + 0.03, kneeY - 0.12, p.y) * (yHem < kneeY - 0.02 ? 1 : 0) : 0;
    const wUp = (1 - wPel) * (1 - wHem);
    const fl = smooth(mid, -mid, p.x);
    return normW([[I.pelvis, wPel], [I.skt_l, wUp * fl], [I.skt_r, wUp * (1 - fl)], [I.skh_l, wHem * fl * (1 - wPel)], [I.skh_r, wHem * (1 - fl) * (1 - wPel)]]);
  };
}

const SIT_ROWS = [[0.035, -0.045, -0.12, 0.16], [0.035, -0.045, -0.12, 0.16], [0.02, -0.065]];      // by level, over the knee in m on a man of 1.67 m
/** Rows where a sitting or kneeling man's skirt bends. A reduced garment keeps next to no points between the hip and the hem: seated,
 *  its cloth ran straight from the lap to the shins and the knees and hands came through it. Long edges are cut at the hip's and
 *  the knee's bend (an edge's own length decides, so two triangles never differ about it) and the new points take the skirt's weights.
 *  Call it right after usePart (part from vertex `v0`, indices from `i0`); `rows`: their heights. */
function bendRows(B, rig, v0, i0, W, rows, y0 = R(rig, 'skh_r').y, on = null) {
  const { pos: P, idx: I } = B, k = rig.dims.H / 1.67, N = B.nset.find(([from]) => from === v0)[1], q = V(), e = V();
  for (const dy of rows) {
    const y = y0 + dy * k;
    const cut = new Map(), end = I.length;
    const at = (a, b) => {
      const ya = P[a * 3 + 1] - y, yb = P[b * 3 + 1] - y;
      if (ya * yb >= 0 || Math.min(Math.abs(ya), Math.abs(yb)) < 0.012 * k || Math.abs(ya - yb) < 0.07 * k || (on && !(on(a) && on(b)))) return -1;
      const lo = Math.min(a, b), hi = Math.max(a, b), key = lo * 65536 + hi;
      if (cut.has(key)) return cut.get(key);
      const v = B.count, u = (y - P[lo * 3 + 1]) / (P[hi * 3 + 1] - P[lo * 3 + 1]), mix = (A, n) => { for (let j = 0; j < n; j++) A.push(lerp(A[lo * n + j], A[hi * n + j], u)); };
      mix(B.uv, 2); mix(B.col, 3); mix(B.mat, 4); if (B.mo) mix(B.mo, 4);
      e.set(...[0, 1, 2].map((j) => lerp(N[(lo - v0) * 3 + j], N[(hi - v0) * 3 + j], u))).normalize(); N.push(e.x, e.y, e.z);
      mix(P, 3);
      const w = W(q.fromArray(P, v * 3)).slice(0, B.maxInfluences || 4), t = w.reduce((m, c) => m + c[1], 0);
      for (let j = 0; j < 4; j++) { B.si.push(w[j]?.[0] ?? 0); B.sw.push((w[j]?.[1] ?? 0) / t); }
      cut.set(key, v);
      return v;
    };
    for (let i = i0; i < end; i += 3) {
      const t = [I[i], I[i + 1], I[i + 2]], c = [at(t[0], t[1]), at(t[1], t[2]), at(t[2], t[0])], n = c.filter((v) => v >= 0).length;
      if (!n) continue;
      if (n === 1) { const j = c.findIndex((v) => v >= 0), a = t[j], b = t[(j + 1) % 3], d = t[(j + 2) % 3]; I[i] = a; I[i + 1] = c[j]; I[i + 2] = d; I.push(c[j], b, d); continue; }
      const j = c.findIndex((v) => v < 0), a = t[j], b = t[(j + 1) % 3], d = t[(j + 2) % 3], bd = c[(j + 1) % 3], da = c[(j + 2) % 3];      // (d stands alone on its side)
      I[i] = d; I[i + 1] = da; I[i + 2] = bd; I.push(da, a, b, da, b, bd);
    }
  }
}

const ELBOW_ROWS = [[0.05, 0.015, -0.02, -0.055], [0.03, -0.035]];      // by level
/** the same at the elbows of a reduced tunic, whose sleeves ran from the shoulder's bones to the wrist's without a point between */
function elbowRows(B, rig, lod, v0, i0) {
  const arm = armBones(rig), I = rig.index, k = rig.dims.H / 1.67, y0 = R(rig, 'farm_r').y;
  const share = (v) => { let a = 0; for (let j = 0; j < 4; j++) if (arm.has(B.si[v * 4 + j])) a += B.sw[v * 4 + j]; return a > 0.6; };
  bendRows(B, rig, v0, i0, (p) => { const w = smooth(y0 + 0.05 * k, y0 - 0.05 * k, p.y), s = p.x < 0 ? 'l' : 'r'; return [[I[`uarm_${s}`], 1 - w], [I[`farm_${s}`], w]]; }, ELBOW_ROWS[lod], y0, share);
}

/**
 * Drape of a long garment: folds fall from where the cloth is held (belt / shoulders) and open toward the hem —
 * rounded ridges between sharp creases (|sin|), two incommensurate families slanting slightly, valleys shaded
 * (ambient occlusion in the creases). Returns { radial, shade, lift } for MeshBuilder.tube.
 */
function drape(lod, o) {
  if (lod >= 2) return { radial: null, shade: null };
  const r = prng(o.seed ?? 1.3);
  const n1 = o.n ?? 9, n2 = Math.round(n1 * 1.63) + 1;
  const s1 = r() * 6.28, s2 = r() * 6.28;
  const amp = o.amp ?? 0.05, start = o.start ?? 0, span = Math.max(1, o.span ?? 5);
  // o.soft (0…1): heavy wool folds rounder — the crease profile |sin| blended toward sin² (rounded both ways); linen
  // keeps its sharp creases (qa-r1: the mantle's sharp creases between flat panels read as folded paper)
  const sf = o.soft ?? 0, mean = 0.637 * (1 - sf) + 0.5 * sf;
  const g = (x) => { const s = Math.sin(x); return Math.abs(s) * (1 - sf) + s * s * sf - mean; };
  const F = (th, j) => 0.62 * g((n1 * th) / 2 + s1 + 0.07 * j) + 0.38 * g((n2 * th) / 2 + s2 - 0.05 * j);
  const A = (j) => amp * smooth(start - 0.6, start + span, j);
  return {
    radial: (th, j) => 1 + A(j) * F(th, j) * 2.2,
    shade: (th, j) => 1 - (lod === 0 ? 0.32 : 0.24) * (o.ao ?? 1) * (A(j) / amp) * Math.max(0, -F(th, j)) * 2.2,
    hem: (th, j) => A(j) * F(th, j) * 0.25,
  };
}

/** the collar and trapezius rings rise toward the back: the muscle climbs the back of the neck */
export function backLift(rig) {
  const k = rig.dims.H / 1.67;
  return (th, j, R) => {
    const up = { collar: 0.017, trap0: 0.013, trap: 0.006 }[R.tag] || 0;
    return up ? up * k * Math.max(0, Math.sin(th)) ** 1.5 : 0;
  };
}

/**
 * Torso + skirt of a garment as one tube. o: thick, flare, folds (amplitude), nFolds, seed, foldFrom (ring tag
 * where the folds begin — the belt), uvMode, inner (add the hem's inner facing).
 */
function garmentBody(B, rig, lod, hemY, o = {}) {
  const top = torsoRings(rig, { ...o, lod });
  if (o.rent) rentRings(top, o.rent, lod);
  const sk = skirtRings(rig, hemY, { ...o, lod });
  const rings = top.concat(sk);
  const ySeat = R(rig, 'thigh_r').y - 0.06 * rig.dims.H / 1.67;
  const nTop = top.length;
  const from = o.foldFrom ? Math.max(0, rings.findIndex((q) => q.tag === o.foldFrom)) : nTop - 1;
  const dr = drape(lod, { amp: o.folds ?? 0.045, n: o.nFolds ?? 9, seed: o.seed ?? 1.3, start: from, span: Math.max(2, rings.length - 1 - from) * 0.7 });
  const bl = backLift(rig);
  const last = rings.length - 1;
  const W = skirtW(rig, ySeat, hemY);
  const tw = torsoW(rig);
  const seg = L3(lod, 40, 16, 7);
  // a rent (o.rent, keri'ah): the tube starts at the front centre so its seam is there, and the seam is parted along the
  // rent - the cloth's own edges, the chest behind (rentFront)
  const rent = o.rent || null;
  // gate-people: a garment girded at o.gatherY (the avnet, a belt) carries its gather zone in uv.v: v = 20 at the belt's
  // middle, v − 20 the distance along the cloth above it (material.js pGatherH: the radial gather folds under it)
  let v0 = 0;
  if (o.gatherY != null) {
    let acc = 0;
    for (let j = 1; j < rings.length; j++) {
      const A = rings[j - 1].c, Bq = rings[j].c, dd = A.distanceTo(Bq);
      if (Bq.y <= o.gatherY) { acc += dd * clamp((A.y - o.gatherY) / Math.max(1e-5, A.y - Bq.y)); break; }
      acc += dd;
    }
    v0 = 20 + acc;
  }
  // (and u from its front centre: the tube runs from the back, its seam welded there — see MeshBuilder.tube uPhase)
  const fromBack = o.gatherY != null && !rent && o.uvMode !== 'x';
  const g = B.tube(rings, {
    seg, uvMode: o.uvMode, arc: rent ? [-Math.PI / 2, Math.PI * 1.5] : fromBack ? [Math.PI / 2, Math.PI * 2.5] : undefined, thMap: rent ? rentMap(rent, seg) : undefined, v0,
    uPhase: fromBack ? Math.PI * 1.5 : 0,
    lift: (th, j, Rg) => bl(th, j, Rg) + (j === last && dr.hem ? dr.hem(th, j) : 0),
    weights: (p, j) => (j < nTop - 1 ? tw(p) : W(p)),
    radial: dr.radial, shade: dr.shade,
  });
  if (rent) {
    for (let j = 0; j < rings.length; j++) if (!(rent.half(rings[j].c.y) > 0)) B.seams.push([g.id(0, j), g.id(seg, j)]);
    rings.rentGrid = { g, seg };
  }
  if (fromBack) for (let j = 0; j < rings.length; j++) B.seams.push([g.id(0, j), g.id(seg, j)]);
  // the hem's inner facing: cloth thickness at the edge, dark inside (seen from low angles and when it lifts)
  if (lod <= 1 && o.inner !== false) {
    const hem = rings[last];
    const seg = L3(lod, 40, 16, 7);
    B.tube([
      { c: hem.c.clone(), rx: hem.rx, rz: hem.rz },
      { c: hem.c.clone().add(V(0, 0.05, 0)), rx: hem.rx * 0.97, rz: hem.rz * 0.97 },
    ], { seg, invert: true, weights: (q) => W(V(q.x, hem.c.y, q.z)), radial: dr.radial ? (th) => dr.radial(th, last) : null, // the hem's own weights
      lift: (th, j) => (j === 0 && dr.hem ? dr.hem(th, last) : 0), shade: () => 0.55 });
  }
  rings.radial = dr.radial;                                  // (the drape, for pieces laid on this garment)
  return rings;
}

/** The prepared tunics hang from a deep armhole: a hand below the shoulder the sleeve and the side are one cloth, whose
 *  points went wholly with the arm on one side of an edge and wholly with the trunk on the other. An arm raised over the
 *  head tore it there: a fringe of spikes down the side, and the side drawn up from the hip. The side lets go of the arm within a
 *  hand under the armhole; round it the weights are spread over the cloth, each point's with its neighbours', so that a gusset opens. Vertices from `v0`, indices from `i0`. */
function easeArmholes(B, rig, v0, i0) {
  const { pos: P, idx: I, si: S, sw: W } = B, k = rig.dims.H / 1.67, n = B.count - v0, sh = R(rig, 'uarm_r'), yp = sh.y - 0.25 * k, at = new Map(), id = new Int32Array(n), near = [], own = [], fade = [];
  const arm = armBones(rig);
  for (let v = 0; v < n; v++) {
    const q = v + v0, x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2], key = `${Math.round(x * 2e3)},${Math.round(y * 2e3)},${Math.round(z * 2e3)}`;
    if (!at.has(key)) {
      at.set(key, near.length); near.push(new Set());
      fade.push(1 - smooth(0.08 * k, 0.22 * k, Math.hypot((Math.abs(x) - 0.93 * sh.x) * (Math.abs(x) > 0.93 * sh.x ? 5 : 1.7), (y - (sh.y - 0.2 * k)) * 0.8)));
      const m = new Map(); own.push(m);
      let a = 0;
      for (let j = 0; j < 4; j++) { const b = S[q * 4 + j], w = W[q * 4 + j]; if (!w) continue; m.set(b, (m.get(b) || 0) + w); if (arm.has(b)) a += w; }
      const keep = lerp(smooth(yp - 0.13 * k, yp + 0.04 * k, y), 1, smooth(0.55, 0.75, a));      // (more than that: the sleeve)
      if (a > 0 && a < 1 && keep < 1) for (const [b, w] of m) m.set(b, arm.has(b) ? w * keep : w * (1 - a * keep) / (1 - a));
    }
    id[v] = at.get(key);
  }
  for (let i = i0; i < I.length; i += 3) for (let j = 0; j < 3; j++) { const a = id[I[i + j] - v0], b = id[I[i + (j + 1) % 3] - v0]; if (a !== b) { near[a].add(b); near[b].add(a); } }
  // (dense rows over the few bones round an armhole, and only the points near one: a figure may be built on the page)
  const on = [], bones = [], col = new Map(), row = new Int32Array(near.length).fill(-1), edge = [];
  for (let i = 0; i < near.length; i++) if (fade[i] > 0) { row[i] = on.length; on.push(i); }
  const inner = on.length;
  for (let q = 0; q < inner; q++) for (const j of near[on[q]]) if (row[j] < 0) { row[j] = on.length; on.push(j); }
  for (const i of on) for (const b of own[i].keys()) if (!col.has(b)) { col.set(b, bones.length); bones.push(b); }
  const nb = bones.length, from = new Int32Array(inner + 1);
  for (let q = 0; q < inner; q++) { from[q] = edge.length; for (const j of near[on[q]]) edge.push(row[j]); }
  from[inner] = edge.length;
  let now = new Float32Array(on.length * nb), next = now;
  on.forEach((i, q) => { for (const [b, w] of own[i]) now[q * nb + col.get(b)] = w; });
  next = now.slice();
  for (let pass = 0; pass < 12; pass++) {
    for (let q = 0; q < inner; q++) {
      const f = 0.6 * fade[on[q]], g = f / Math.max(1, from[q + 1] - from[q]);
      for (let b = 0; b < nb; b++) { let w = 0; for (let e = from[q]; e < from[q + 1]; e++) w += now[edge[e] * nb + b]; next[q * nb + b] = now[q * nb + b] * (1 - f) + w * g; }
    }
    const t = now; now = next; next = t;
  }
  for (let q = 0; q < inner; q++) { const m = own[on[q]]; m.clear(); for (let b = 0; b < nb; b++) if (now[q * nb + b] > 1e-4) m.set(bones[b], now[q * nb + b]); }
  for (let v = 0; v < n; v++) {
    const w = normW([...own[id[v]]]);
    for (let j = 0; j < 4; j++) { S[(v + v0) * 4 + j] = w[j]?.[0] ?? 0; W[(v + v0) * 4 + j] = w[j]?.[1] ?? 0; }
  }
}

/** where the arm begins under a prepared sleeve (from vertex `v0`): three fingers above its hem. What the cloth covers came through it where the arm bends */
function sleeveEnd(B, rig, v0) {
  const arm = armBones(rig);
  let y = Infinity;
  for (let v = v0; v < B.count; v++) if (arm.has(B.si[v * 4]) && B.sw[v * 4] > 0.6) y = Math.min(y, B.pos[v * 3 + 1]);
  return y + 0.035 * rig.dims.H / 1.67;
}

/** the ketonet: fitted linen tunic to just above the heel, hand-wide sleeves to the wrist, boxed (meshubetzet)
 *  weave; it hangs low and straight (meshulshalim — Rambam KhM 8:4, 8:16–17) and blouses softly at the avnet */
export function ketonet(B, rig, lod, o = {}) {
  const hemY = R(rig, 'foot_r').y + 0.04 * rig.dims.H / 1.67, v0 = B.count, i0 = B.idx.length;
  if (usePart(B, 'ketonet', { cls: o.cls, color: o.color && lin(o.color), keep: o.noBody ? (x, y, z, arm) => arm > 0.5 && Math.abs(x) > 0.14 : null })) {     // (under the me'il the sleeves alone, from a little inside its armholes)
    if (!o.noBody && lod < 3) bendRows(B, rig, v0, i0, skirtW(rig, R(rig, 'thigh_r').y - 0.06 * rig.dims.H / 1.67, hemY), SIT_ROWS[lod]);
    if (lod < 2) elbowRows(B, rig, lod, v0, i0);
    easeArmholes(B, rig, v0, i0);
    const top = sleeveEnd(B, rig, v0);
    for (const s of ['l', 'r']) hand(B, rig, lod, s, top);
    return hemY;
  }
  B.set({ cls: o.cls ?? CLS.GA, pat: PAT.LINEN_BOX, rough: 0.82, metal: 0, color: o.color || [1, 1, 1], grp: 0 });
  if (!o.noBody) garmentBody(B, rig, lod, hemY, { folds: 0.05, nFolds: 11, flare: 0.05, thick: 0.005, foldFrom: 'ribs', seed: o.seed ?? 2.1, gatherY: R(rig, 'chest').y - 0.035 * rig.dims.H / 1.67 });
  for (const s of ['l', 'r']) arm(B, rig, lod, s, { sleeveTo: 'wrist', cls: o.cls ?? CLS.GA, pat: PAT.LINEN_BOX, color: o.color });
  return hemY;
}

/** the avnet: 3 fingers wide, 32 amot long, wound winding on winding over the heart (Rambam KhM 8:19); wool
 *  embroidery (rokem) in techelet, argaman and tola'at shani on the linen (8:1), except the white YK avnet. The
 *  embroidered avnet is sha'atnez, worn only in the avodah: mask group AVNET, off outside it (Rambam KhM 8:11 —
 *  Actor.setGarb({ avnet: false })); the all-linen YK avnet is not kilayim and has no group */
export function avnet(B, rig, lod, o = {}) {
  const d = rig.dims, k = d.H / 1.67;
  const ch = R(rig, 'chest');
  if (usePart(B, 'avnet', { pat: o.white ? PAT.LINEN : undefined, color: o.white ? lin(COL.linenKG) : AVNET_AVG, grp: o.white ? 0 : GRP.AVNET })) return;
  const yc = ch.y - 0.035 * k, hh = AMAH / 16;            // 3 etzba'ot = 1/8 amah wide
  B.set({ cls: CLS.FIX, pat: o.white ? PAT.LINEN : PAT.AVNET, rough: 0.8, metal: 0, color: o.white ? COL.linenKG : AVNET_AVG, grp: o.white ? 0 : GRP.AVNET });
  const t = 0.0055;                                         // ~16 windings of fine linen: a flat band, not a roll
  const us = lod >= 2 ? [-1, 1] : [-1, -0.97, -0.75, 0, 0.75, 0.97, 1];
  const rings = us.map((u) => {
    const bulge = 1 - Math.abs(u) ** 8;                     // square-edged: the edges of flat windings
    return { c: V(0, yc + u * hh, 0.0), rx: d.chest[0] * 0.95 + 0.005 + t * (0.3 + 0.7 * bulge), rz: d.chest[1] * 0.97 + 0.005 + t * (0.3 + 0.7 * bulge), u };
  });
  const seg = L3(lod, 40, 16, 7);
  const start = B.count;
  B.tube(rings, {
    seg, weights: torsoW(rig, 0),
    // the outermost windings show as stepped edges at top and bottom; a slight twist in the band
    radial: lod >= 2 ? null : (th, j) => 1 + 0.004 * Math.sin(j * 3.1 + th * 2) * (j > 0 && j < us.length - 1 ? 1 : 0) + (Math.abs(us[j]) > 0.9 ? 0.003 * Math.sin(th * 3 + 1) : 0),
    shade: lod >= 2 ? null : (th, j) => (Math.abs(us[j]) > 0.99 ? 0.8 : 1),
  });
  // uv for the embroidery: around (m) × height (m)
  for (let j = 0; j < rings.length; j++) {
    for (let i = 0; i <= seg; i++) {
      const vi = start + j * (seg + 1) + i;
      const th = (i / seg) * Math.PI * 2;
      B.uv[vi * 2] = th * (rings[j].rx + rings[j].rz) / 2;
      B.uv[vi * 2 + 1] = rings[j].u * hh;
    }
  }
}

/** plain cloth belt at the waist (Israelites / Levites / women) */
export function belt(B, rig, lod, o = {}) {
  if (B.prepTunic && usePart(B, `belt_${B.prepTunic}`, { cls: o.cls, color: o.color || [0.9, 0.9, 0.9], grp: o.grp, girth: true })) return;
  const d = rig.dims, k = d.H / 1.67;
  const sp = R(rig, 'spine');
  const yc = sp.y - 0.01 * k, hh = 0.022 * k;
  B.set({ cls: o.cls ?? CLS.STRIPE, pat: PAT.WOOL, rough: 0.9, metal: 0, color: o.color || [0.9, 0.9, 0.9], grp: o.grp || 0 });
  const t = (o.thick ?? 0.006) + 0.01;
  B.tube((lod >= 2 ? [-1, 1] : [-1, -0.5, 0, 0.5, 1]).map((u) => ({ c: V(0, yc + u * hh, 0.002), rx: d.waist[0] + t - Math.abs(u) ** 3 * 0.004, rz: d.waist[1] + t - Math.abs(u) ** 3 * 0.004 })), {
    seg: L3(lod, 32, 14, 7), weights: torsoW(rig, 0),
    radial: lod === 0 ? (th, j) => 1 + 0.02 * Math.sin(th * 7 + j) : null,
  });
  // the knot and its hanging ends at the front
  if (lod === 0) {
    B.ellipsoid(V(-0.01 * k, yc, -d.waist[1] - t - 0.004), [0.018 * k, 0.016 * k, 0.012 * k], { nu: 8, nv: 5, weights: torsoW(rig, 0) });
    for (const x of [-0.014, 0.0]) {
      B.ribbon([V(x * k - 0.006, yc - 0.01, -d.waist[1] - t - 0.006), V(x * k - 0.004, yc - 0.12 * k, -d.waist[1] - t - 0.03), V(x * k, yc - 0.2 * k, -d.waist[1] - t - 0.035)], 0.022 * k,
        { side: V(1, 0, 0), weights: torsoW(rig, 0) });
    }
  }
}

/** an ordinary tunic (chaluk) of wool/linen; uvMode 'x' lets the shader draw clavi stripes */
export function tunic(B, rig, lod, o = {}) {
  const d = rig.dims, k = d.H / 1.67;
  const hemY = o.hemY ?? R(rig, 'shin_r').y - 0.17 * k;
  const len = o.sleeve === 'wrist' ? 'long' : 'short';
  const v0 = B.count, i0 = B.idx.length;
  if (!o.rent && usePart(B, `tunic_${len}`, { cls: o.cls, pat: o.pat === PAT.WOOL ? PAT.P_WOOL : undefined, hemY, girth: true })) {
    if (lod < 3) bendRows(B, rig, v0, i0, skirtW(rig, R(rig, 'thigh_r').y - 0.06 * k, hemY), SIT_ROWS[lod]);
    if (lod < 2 && len === 'long') elbowRows(B, rig, lod, v0, i0);
    easeArmholes(B, rig, v0, i0);
    B.prepTunic = len; B.tunicAt = [v0, B.count];
    const top = sleeveEnd(B, rig, v0);
    for (const s of ['l', 'r']) { hand(B, rig, lod, s, len === 'long' ? top : Infinity); if (len === 'short') usePart(B, 'farm', { side: s, below: top }); }
    return hemY;
  }
  B.set({ cls: o.cls ?? CLS.GA, pat: o.pat ?? PAT.WOOL_CLAVI, rough: 0.9, metal: 0, color: [1, 1, 1], grp: 0 });
  const rent = o.rent && lod <= 2 ? rentShape(rig) : null;
  // (every tunic is girded: belt() at the spine's height − 1 cm — the gather zone is there)
  const rings = garmentBody(B, rig, lod, hemY, { folds: o.folds ?? 0.085, nFolds: o.nFolds ?? 8, flare: o.flare ?? 0.07 * k, thick: 0.008, uvMode: o.pat === PAT.WOOL ? undefined : 'x', seed: o.seed ?? 0.7, foldFrom: 'waist', rent, gatherY: R(rig, 'spine').y - 0.01 * k });
  for (const s of ['l', 'r']) arm(B, rig, lod, s, { sleeveTo: o.sleeve || 'elbow', cls: o.cls ?? CLS.GA, pat: PAT.WOOL, rough: 0.9 });
  if (rent) rentFront(B, rig, lod, rings, rent, { cls: o.cls ?? CLS.GA });
  return hemY;
}

/**
 * Keri'ah: the tunic rent at the breast from the neckline down - the metzora's "garments shall be rent" (Vayikra 13:45;
 * Rambam Tumat Tzara'at 10:6), a mourner's a tefach and more (Moed Katan 22b): a V from the collar ring (the neckline)
 * 20 cm down, half(y) wide each side of the middle, closing to nothing at the bottom (people-4-fix: a real opening -
 * the tube's seam parted, not a patch laid over the cloth).
 */
function rentShape(rig) {
  const k = rig.dims.H / 1.67;
  const y0 = R(rig, 'neck').y + 0.04 * k, len = 0.2 * k, hw = 0.036 * k;   // y0: torsoRings' collar ring
  return { y0, len, half: (y) => hw * clamp((y - (y0 - len)) / len) ** 0.75 };
}
/** rows for the rent's V (the torso rings are 4-12 cm apart): rings interpolated at fractions of its length, the
 *  closing row always */
function rentRings(top, rent, lod) {
  for (const t of lod === 0 ? [0.3, 0.55, 0.8, 1] : lod === 1 ? [0.55, 1] : [1]) {
    const y = rent.y0 - rent.len * t;
    const j = top.findIndex((q, i) => i > 0 && q.c.y < y);
    if (j < 1) continue;
    const a = top[j - 1], b = top[j];
    if (t < 1 && Math.min(a.c.y - y, y - b.c.y) < 0.015) continue;      // a ring there already
    const u = (a.c.y - y) / (a.c.y - b.c.y);
    top.splice(j, 0, { c: a.c.clone().lerp(b.c, u), rx: lerp(a.rx, b.rx, u), rz: lerp(a.rz, b.rz, u) });
  }
}
/** the tube's angle map for a rent: column 0 (θ = -90°, the front centre, his right side of the seam) and column seg
 *  (his left) part to ±half(y); the cloth within 0.45 rad of the edge gathers toward it */
function rentMap(rent, seg) {
  return (th, j, Rg, i) => {
    const h = rent.half(Rg.c.y);
    if (!(h > 0)) return th;
    const right = i <= seg / 2, a = Math.abs(right ? th + Math.PI / 2 : th - Math.PI * 1.5);
    const hA = Math.asin(Math.min(0.9, h / Rg.rx)), A = hA + 0.45;
    if (a >= A) return th;
    return -Math.PI / 2 + (right ? 1 : -1) * (hA + a * (A - hA) / A);
  };
}
/** the chest seen in the rent (a strip of skin 7 mm inside the cloth, reaching 1.2 cm under each edge, shaded where the
 *  cloth overhangs) and the torn edges: frayed lips of the cloth along both, turned out a little - laid on the tube's
 *  own edge vertices */
function rentFront(B, rig, lod, rings, rent, o = {}) {
  const { g, seg } = rings.rentGrid;
  const k = rig.dims.H / 1.67;
  const tw = torsoW(rig);
  const rows = [];
  for (let j = 0; j < rings.length; j++) { rows.push(j); if (!(rent.half(rings[j].c.y) > 0)) break; }
  const tOf = (j) => clamp((rent.y0 - rings[j].c.y) / rent.len);
  B.set({ cls: CLS.SKIN, pat: PAT.SKIN, rough: 0.55, metal: 0, color: [0.96, 0.94, 0.93], grp: 0 });
  const nu = L3(lod, 8, 4, 2);
  B.grid(nu, rows.length - 1, (i, jj) => {
    const Rg = rings[rows[jj]];
    const hA = Math.asin(Math.min(0.9, (rent.half(Rg.c.y) + 0.012 * k) / Rg.rx));
    const a = hA * (2 * i / nu - 1), th = -Math.PI / 2 + a;
    const p = V(Rg.c.x + Math.cos(th) * (Rg.rx - 0.007), Rg.c.y, Rg.c.z + Math.sin(th) * (Rg.rz - 0.007));
    const e = Math.abs(a) / Math.max(1e-4, hA);
    return { p, u: p.x, v: p.y, w: tw, shade: 1 - 0.32 * smooth(0.45, 1, e) - 0.12 * smooth(0.6, 1, tOf(rows[jj])) };
  }, { inside: V(0, rent.y0 - rent.len / 2, 0.03) });
  B.set({ cls: o.cls ?? CLS.GA, pat: PAT.WOOL, rough: 0.92, metal: 0, color: [1, 1, 1], grp: 0 });
  for (const [col, sg] of [[0, 1], [seg, -1]]) {
    const side = V(sg, 0, -0.4).normalize();
    const pts = [], wid = [];
    rows.forEach((j, n) => {
      const t = tOf(j), w = (0.009 * (1 - t) + 0.003) * k;
      const fray = lod === 0 && n < rows.length - 1 ? 0.0018 * (0.5 + 0.5 * Math.sin(n * 5.3 + sg)) : 0;
      const e = V(B.pos[g.id(col, j) * 3], B.pos[g.id(col, j) * 3 + 1], B.pos[g.id(col, j) * 3 + 2]);
      pts.push(e.addScaledVector(side, w / 2 - fray).add(V(0, 0, -0.0015 * (1 - t))));
      wid.push(w);
    });
    B.ribbon(pts, (u) => wid[Math.round(u * (wid.length - 1))], { side, weights: tw });
  }
}

/**
 * Mantle (tallit): a large rectangle laid over both shoulders and around the back, open in front. Its two ends
 * hang as front panels to the shin, the back falls to the shin, and at the sides the cloth falls over the upper
 * arms to about the elbow, so the hem rises from front and back toward the arms (the way a wrapped shawl hangs;
 * reconstruction). Tzitzit hang from the four corners — the inner and outer bottom corners of the two front
 * panels: 4 strings doubled (8 ends), one of them techelet (Bamidbar 15:38; Rambam Tzitzit 1:6), wound (gedil)
 * at the top. Heavy wool: deep folds from the shoulders, the front edges rolled. The sides are skinned to the
 * upper arms, the panels below the seat to the skirt cage (cloth.js).
 */
export function mantle(B, rig, lod, o = {}) {
  const d = rig.dims, k = d.H / 1.67;
  const hemLow = o.hemY ?? R(rig, 'shin_r').y + 0.02 * k;
  const grp = o.grp ?? GRP.MANTLE;
  if (B.skipGrp?.has(grp)) return;   // (a build that leaves the optional mantle out — props.js sleeperField)
  const gap = o.gap ?? 0.5;                                   // half-angle of the open front (rad)
  const a0 = -Math.PI / 2 + gap, a1 = Math.PI * 1.5 - gap;
  const sh = R(rig, 'uarm_r'), el = R(rig, 'farm_r'), nk = R(rig, 'neck'), ch = R(rig, 'chest');
  const ySeat = R(rig, 'thigh_r').y - 0.06 * k;
  const SW = skirtW(rig, ySeat, hemLow, 0.09 * k);
  // body section under the mantle at a height (torso rings, then the skirt below the seat), plus clearance
  // (gate-people-r2: from the collar ring — the top edge lies round the neck on the trapezius; from the 'trap' ring it stood
  // ~5 cm off the neck as a wide yoke, the dark lining showing across the shoulders)
  const tr = torsoRings(rig, { thick: 0.02, from: 'collar' });
  const sk = skirtRings(rig, hemLow, { thick: 0.03, flare: 0.05 * k, extra: 0.004, lod: 1 });
  const prof = tr.concat(sk);
  const bodyAt = (y) => {
    if (y >= prof[0].c.y) return { rx: prof[0].rx, rz: prof[0].rz, cz: prof[0].c.z };
    for (let i = 0; i < prof.length - 1; i++) {
      const A = prof[i], Bq = prof[i + 1];
      if (y <= A.c.y && y >= Bq.c.y) {
        const t = (A.c.y - y) / Math.max(1e-5, A.c.y - Bq.c.y);
        return { rx: lerp(A.rx, Bq.rx, t), rz: lerp(A.rz, Bq.rz, t), cz: lerp(A.c.z, Bq.c.z, t) };
      }
    }
    const L = prof[prof.length - 1];
    return { rx: L.rx, rz: L.rz, cz: L.c.z };
  };
  // the hem: each front panel (the two ends of the cloth) hangs to the shin with a square outer corner; from the
  // corner the edge steps up to the elbow over the arm and falls again in a curve to the middle of the back
  const pw = o.panel ?? 0.82;                                 // angular width of a front panel from the opening
  const backC = Math.PI - gap;                                 // the middle of the back, measured from the opening
  const fromOpen = (th) => (th < Math.PI / 2 ? th - a0 : a1 - th);
  const sideMask = (th) => {
    const ph = fromOpen(th);
    const panel = 1 - smooth(pw - 0.035, pw + 0.035, ph);
    const u = clamp((ph - pw) / Math.max(0.1, backC - pw));
    return (1 - panel) * (1 - smooth(0, 1, u)) ** 1.15;
  };
  const yTopAt = (th) => nk.y + 0.02 * k + 0.012 * k * Math.max(0, Math.sin(th));   // over the trapezius, higher behind
  const shY = R(rig, 'uarm_r').y + 0.004 * k;               // the top of the shoulder (torsoRings' 'shoulder' ring)
  const yHemAt = (th) => lerp(hemLow, el.y + 0.02 * k, sideMask(th));
  // over the upper arm the cloth clears it (the A-pose arm of the rest rig, which the stand pose brings in)
  const armClear = (th, y) => {
    if (y > sh.y + 0.02 || y < el.y - 0.06) return 0;
    const t = clamp((sh.y - y) / Math.max(0.01, sh.y - el.y));
    return (lerp(sh.x, el.x, t) + 0.052 * k) * smooth(0.55, 0.95, Math.abs(Math.cos(th)));
  };
  // gate-people-r2: the drape in the geometry — heavy wool falls in a few deep folds, rounded ridges between narrow valleys
  // (two families, ≈ 12 and 7.5 cm apart round the body — two or three across a front panel; LOD2 one, ≈ 23 cm) from
  // where it is held: none on the trapezius, growing over the shoulder and the chest to their full depth (≈ 4.5 cm) half a
  // metre below it, and on the front panels they fan out from the shoulder (their phase pulled toward it near the top). The cloth only stands OUT from its clearance (valleys on it, ridges proud),
  // so nothing sinks into the tunic. The hem follows the folds (a wavy edge, ±1 cm), the front edges cascade (a slow
  // zigzag), valleys are shaded. The old drape (13 + 22 folds round the body as radial ripples and crease shade) aliased on
  // LOD1's 32 columns into streaks: flat panels with "fold shading" (gate round 2). LOD3 keeps a plain sheet.
  const Am = o.plain ? 0 : (lod === 0 ? 0.046 : lod === 1 ? 0.042 : lod === 2 ? 0.034 : 0) * k;
  const rf = prng(o.seed ?? 3.7);
  const fs1 = rf() * 6.28, fs2 = rf() * 6.28, fs3 = rf() * 6.28;
  const foldAmp = (y) => Am * smooth(sh.y + 0.03 * k, sh.y - 0.5 * k, y);
  // fold field in [0, 1] (0 = a valley lying on the clearance) at material angle th, height y and row fraction t
  const foldF = (th, y, t) => {
    if (!Am) return 0.5;
    const front = smooth(0.25, -0.5, Math.sin(th));
    const thS = Math.cos(th) >= 0 ? 0 : Math.PI;
    const phi = th + (thS - th) * (1 - (0.45 + 0.55 * smooth(0, 0.8, t))) * front;
    if (lod >= 2) return (0.5 - 0.5 * Math.cos(phi * 6 + fs1)) ** 0.7;
    const r1 = 0.5 - 0.5 * Math.cos(phi * 11 + fs1 + 0.5 * Math.sin(t * 4 + fs3));
    const r2 = 0.5 - 0.5 * Math.cos(phi * 18 + fs2 - 0.4 * Math.sin(t * 3 + fs1));
    return 0.6 * r1 ** 0.6 + 0.4 * r2 ** 0.7;
  };
  const hemWave = (th) => (Am ? (foldF(th, hemLow, 1) - 0.5) * 0.02 * k : 0);
  // the front edges cascade: within 0.3 rad of the opening the cloth's angle zigzags slowly as it falls
  const edgeShift = (th, y) => (Am ? 0.1 * Math.sin(y * 16 / k + fs3) * (foldAmp(y) / Am) * (1 - smooth(0, 0.3, Math.min(th - a0, a1 - th))) : 0);
  // hang: below the seat, the share of the panels' outer (side) cloth that hangs from the pelvis instead of following
  // the leg cage while the figure is upright (material.js pSkin scales it by how upright the pelvis is) — a seated man's
  // mantle falls beside him from the arms to the floor and only its inner edges lie on the thighs (all on the cage, the
  // outer part stretched from the elbow to the knee: a stiff wedge with its inside showing); lying, the cage alone
  const hangAt = (th) => smooth(0.5, 0.93, Math.abs(Math.cos(th)));    // 0 at the opening's edges … 1 at the sides
  // (qa-r1: LOD1 24 × 11 instead of 16 × 9 — at 3–8 m the coarser sheet showed flat facets; qa-r2: 32 × 12 — the cloth
  // is lifted over the hanging arms vertex by vertex (material.js pArmPush), and between the sparser columns the lift
  // stood out beside the arm as a board)
  // (gate-people-r2: LOD0 56 and LOD1 40 columns, were 44 / 32 — a front panel had ~6 columns at LOD1, room for one fold;
  // LOD2 14 × 6 with its inner face, was 7 × 4 single — low draws it from ~9 m, and there it was a flat board with a panel
  // missing where its inside faced the camera; LOD3 5 × 3)
  const nu = lod === 0 ? 56 : lod === 1 ? 40 : lod === 2 ? 14 : 5, nv = lod === 0 ? 15 : lod === 1 ? 12 : lod === 2 ? 6 : 3;
  const angleOf = (p) => { const a = Math.atan2((p.z - bodyAt(p.y).cz), p.x); return a < -Math.PI / 2 ? a + 2 * Math.PI : a; };
  // the tzitzit of one corner, hung from `base`
  const fringe = (base, th, own = null, hang = hangAt(th)) => {
    const tang = V(-Math.sin(th), 0, Math.cos(th));
    const out = V(Math.cos(th), 0, Math.sin(th));
    const wts = own || ((p) => W(p, 0));
    const gl = 0.045 * k;
    const v0 = B.count;
    B.set({ cls: CLS.FIX, pat: PAT.CORD, rough: 0.85, metal: 0, color: COL.techelet, grp });
    B.tube([{ c: base.clone().addScaledVector(out, 0.004), rx: 0.0035, rz: 0.0035 }, { c: base.clone().addScaledVector(out, 0.006).add(V(0, -gl, 0)), rx: 0.0032, rz: 0.0032 }],
      { seg: 5, weights: wts, capB: 'flat' });
    // the eight strands (LOD0); at LOD1 the hanging tassel as one bundle, white with its techelet strand beside it —
    // three strands of 1.6 mm were sub-pixel there and broke into flickering dashes at the hems (qa-r2)
    const n = lod === 0 ? 8 : 2;
    for (let q = 0; q < n; q++) {
      const blue = q === n - 1;
      B.set({ cls: CLS.FIX, pat: PAT.CORD, rough: 0.85, metal: 0, color: blue ? COL.techelet : COL.tzitzit, grp });
      const off = lod === 0 ? (q - (n - 1) / 2) * 0.0022 : (blue ? 0.0036 : -0.001);
      const top0 = base.clone().addScaledVector(out, 0.006).add(V(0, -gl, 0)).addScaledVector(tang, off * 0.4);
      const pts = [0, 0.5, 1].map((u) => top0.clone().addScaledVector(tang, off * u * 1.6).addScaledVector(out, 0.004 * u).add(V(0, -u * 0.1 * k, 0)));
      B.ribbon(pts, lod === 0 ? 0.0016 : blue ? 0.003 : 0.0095, { side: tang, weights: wts });
    }
    // plumb: each vertex carries its height h below the knot (material.js VERT_BEGIN) — the strings hang from the
    // corner straight down in any pose and lie on the floor where they reach it — and the corner's hang share q/20 (so
    // the knot stays on the corner): metalness channel = −1 − q − h
    const q = Math.round(hang * 20);
    for (let i = v0; i < B.count; i++) B.mat[i * 4 + 1] = -1 - q - Math.min(0.95, Math.max(0, base.y - B.pos[i * 3 + 1]));
  };
  const cols = [];
  const store = [[], []];     // each sheet's vertices { p, w, hang } by j·(nu+1)+i, for the rolled edges below
  B.set({ cls: CLS.GB, pat: PAT.WOOL, rough: 0.93, metal: 0, color: [1, 1, 1], grp });
  const W = (p, side) => {
    const base = p.y > ySeat ? envelope(rig, p, { pelvis: 0.6, spine: 1, chest: 1, neck: 0.3, clav_l: 0.6, clav_r: 0.6 }, 4) : SW(p);
    if (side < 0.02) return base;
    const s = p.x < 0 ? 'l' : 'r';
    const arm = envelope(rig, p, { [`clav_${s}`]: 0.5, [`uarm_${s}`]: 1, [`farm_${s}`]: 0.02 }, 4);
    return normW([...base.map(([b, w]) => [b, w * (1 - side)]), ...arm.map(([b, w]) => [b, w * side])]);
  };
  const sideAt = (p, th) => smooth(0.62, 0.95, Math.abs(Math.cos(th))) * smooth(el.y + 0.02 * k, el.y + 0.16 * k, p.y) * 0.2;
  const s1 = B.count, i1 = B.idx.length;
  if (!o.plain && usePart(B, 'mantle', { cls: CLS.GB, grp, girth: true, hemY: hemLow, weigh: (p) => W(p, sideAt(p, angleOf(p))) })) {
    // the draped cloth (prepared.js): the same place, weights, hang and arm clearance as the sheet below, with real folds
    if (lod < 2) bendRows(B, rig, s1, i1, (p) => W(p, 0), [0.035, -0.12]);
    const q = V(0, 0, 0), end = B.count;
    B.mantleAt = [s1, end, i1];
    layLining(B, s1, i1);
    const corners = squareHem(B, rig, s1, i1, hemLow, lod);
    goWithTunic(B, s1, ySeat, k);
    fillGrooves(B, s1, i1, ySeat, lod ? 0.17 : 0.1);
    for (let v = s1; v < end; v++) {
      q.fromArray(B.pos, v * 3);
      const th = angleOf(q), ph = Math.atan2(Math.abs(q.x), q.z - 0.01) * 180 / Math.PI;
      // (the front ends lie on the thighs: hung from the pelvis, a knee lifted in a dance or a stride went through them)
      const hang = q.y <= ySeat ? hangAt(th) * (1 - 0.8 * smooth(98, 124, ph)) : 0;
      if (hang > 0.01) B.mat[v * 4 + 1] = -0.98 * hang;
      if (lod <= 2) B.mat[v * 4 + 2] += MANTLE_ARMS;
    }
    if (lod < 2 && o.tzitzit !== false) for (const v of corners) {
      const c = V(B.pos[v * 3], B.pos[v * 3 + 1], B.pos[v * 3 + 2]), w = [0, 1, 2, 3].map((j) => [B.si[v * 4 + j], B.sw[v * 4 + j]]).filter((q) => q[1]);
      const hang = Math.max(0, -B.mat[v * 4 + 1] / 0.98);
      fringe(c.add(V(0, 0.01, 0)), angleOf(c), () => w, hang < 1.01 ? hang : 0);      // (with the bones of the corner it hangs from)
    }
    return;
  }
  const sheet = (inner) => B.grid(nu, nv, (i, j) => {
    const th = lerp(a0, a1, i / nu);
    // (gate-people-r2: rows gathered toward the shoulders, where the cloth turns over the trapezius — with the top edge on the
    // neck, evenly spaced rows cut a chord through the tunic's shoulders; the hanging cloth below needs fewer)
    const t = (j / nv) ** 1.45;
    const yT = yTopAt(th), yH = yHemAt(th) + hemWave(th);
    const y = lerp(yT, yH, t);
    const body = bodyAt(y);
    // the front edges (near the opening) hang a little flatter and cascade: a slow zigzag of the edge as it falls
    const edge = Math.min(th - a0, a1 - th);
    const A = foldAmp(y), F = foldF(th, y, t), Ar = Am ? A / Am : 0;
    const thp = th + edgeShift(th, y);
    const c = Math.cos(thp), sn = Math.sin(thp);
    const off = A * F * (1 - 0.25 * smooth(0.3, 0.05, edge));
    let rx = body.rx + 0.022 * k + off, rz = body.rz + 0.022 * k + off;
    const need = armClear(th, y);
    rx = Math.max(rx, need);
    // gate-people-r2: thick wool bridges the shoulder's corner instead of following it — a fillet of ~5 cm where the flat
    // top of the shoulder meets the arm (it read as a square yoke: a horizontal top, then a vertical drop)
    if (y > shY - 0.03 * k) {
      const rf = 0.05 * k, oy = shY + 0.035 * k - rf, ox = sh.x + 0.052 * k - rf;
      if (y > oy) rx = Math.min(rx, lerp(rx, ox + Math.sqrt(Math.max(0, rf * rf - (y - oy) ** 2)), smooth(0.35, 0.85, Math.abs(c))));
    }
    // below the arms the cloth falls from them and narrows gently toward the hem (it is not a box)
    if (y < el.y && sideMask(th) < 1) {
      const wide = (el.x + 0.04 * k) * smooth(0.5, 0.95, Math.abs(c)) * 0.92;
      rx = Math.max(rx, lerp(wide, body.rx + 0.03 * k, smooth(el.y, el.y - 0.35 * k, y)));
    }
    // the top edge is turned over and rolls softly onto the shoulders (outer surface tucked in at row 0)
    const r = 1 - (inner ? 0.012 : 0) - (!inner && j === 0 ? 0.01 : 0);
    const p = V(c * rx * r, y, body.cz + sn * rz * r);
    // the shoulders: the cloth lies on the trapezius and the shoulder top
    if (t < 0.12) p.y += 0.004 * k * Math.sin(Math.PI * t / 0.12);
    // the sides follow the upper arms — but only well above the elbow: at the waist the cloth stays with the torso (qa-r1:
    // with the arms forward in semichah the band just above the elbow line was pulled off the body and the belt showed
    // through as a red patch)
    const side = smooth(0.62, 0.95, Math.abs(Math.cos(th))) * smooth(el.y + 0.02 * k, el.y + 0.16 * k, y);
    // the valleys hold less light (the normals carry the folds' own shading); the lining is dark where the cloth hangs and
    // lit where it turns over at the collar
    const shade = (1 - 0.4 * (1 - F) ** 2 * Ar) * (1 + 0.04 * F * Ar) * (1 - 0.12 * smooth(0.06, 0, edge)) * (t > 0.93 ? 0.9 : 1);
    if (!inner) cols.push(p);
    const hang = y <= ySeat ? hangAt(th) : 0;
    hv.push(hang);
    const w = W(p, side * 0.42);
    store[inner ? 1 : 0].push({ p, w, hang, u: th * (rx + rz) / 2 });
    return { p, u: th * (rx + rz) / 2, v: -y, w, shade: inner ? shade * lerp(0.86, 0.62, smooth(0.03, 0.2, t)) : shade };
  }, { inside: (A) => V(0, A.y, 0), invert: inner });
  const hv = [], s0 = B.count;
  sheet(false);
  if (lod <= 2) sheet(true);
  // the hang share rides in the (zero) metalness channel: −0.98·hang (material.js pSkin)
  for (let i = 0; i < hv.length; i++) if (hv[i] > 0.01) B.mat[(s0 + i) * 4 + 1] = -0.98 * hv[i];
  // qa-r1: the cloth's edges — the hem and the two front edges — are rolled: a strip from the outer sheet's edge round a
  // bulge (about 4 mm proud) to the inner sheet's edge, so the mantle has a thickness where it ends instead of two bare
  // surfaces (the faceted, paper-thin hem). Skinned like the edge it closes, with its hang share.
  if (lod <= 1) {
    const at = (s, i, j) => store[s][j * (nu + 1) + i];
    const roll = (n, pick, bulge, out) => {
      const r0 = B.count;
      const g0 = [at(0, ...pick(0)), at(1, ...pick(0))], g1 = [at(0, ...pick(1)), at(1, ...pick(1))];
      // winding: the first quad's normal must face `out` (away from the cloth)
      const A = g0[0].p, Bq = g1[0].p, C = g0[0].p.clone().lerp(g0[1].p, 0.5).add(bulge(0));
      const nrm = new Vector3().crossVectors(Bq.clone().sub(A), C.clone().sub(A));
      const flip = nrm.dot(out(0)) < 0;
      B.grid(n, 2, (i, j) => {
        const O = at(0, ...pick(i)), I = at(1, ...pick(i));
        const p = j === 0 ? O.p.clone() : j === 2 ? I.p.clone() : O.p.clone().lerp(I.p, 0.5).add(bulge(i));
        return { p, u: O.u, v: j * 0.004, w: O.w, shade: j === 0 ? 0.96 : j === 1 ? 0.86 : 0.6 };
      }, { flip });
      for (let v = r0; v < B.count; v++) {
        const i = (v - r0) % (n + 1), h = at(0, ...pick(i)).hang;
        if (h > 0.01) B.mat[v * 4 + 1] = -0.98 * h;
      }
    };
    // (gate-people: a hemmed edge ≈ 1–1.5 cm thick — the bulge 8 mm down at the hem, 6 mm out at the front edges, was 4: a
    // paper edge)
    const down = V(0, -0.008, 0);
    // the hem: outward and down
    roll(nu, (i) => [i, nv], (i) => down.clone().addScaledVector(at(0, i, nv).p.clone().setY(0).normalize(), 0.003), (i) => at(0, i, nv).p.clone().setY(0).normalize().add(V(0, -1, 0)));
    // the front edges: toward the opening (the edge's own tangent away from the sheet)
    for (const e of [0, nu]) {
      const nb = e === 0 ? 1 : nu - 1;
      const dir = (j) => at(0, e, j).p.clone().sub(at(0, nb, j).p).setY(0).normalize();
      roll(nv, (j) => [e, j], (j) => dir(j).multiplyScalar(0.006), dir);
    }
  }
  // qa-r2: the whole cloth (sheets and rolled edges, not the tzitzit) is kept outside the arms in the vertex shader — the
  // pattern channel carries + MANTLE_ARMS × (1 + margin step) (material.js pArmPush): the arms moved through a mantle
  // skinned to the torso below the elbow (the forearms of a man standing showed through its front, the sleeve through its
  // side). Not the far silhouettes' sheet (LOD3, 5 × 3: from ~20 m an arm in it is a pixel or two; gate-people-r2: LOD2,
  // drawn from ~9 m on low, is now 14 × 6 and kept off the arms too — its forearms showed through)
  if (lod <= 2) for (let v = s0; v < B.count; v++) B.mat[v * 4 + 2] += MANTLE_ARMS;
  // (no separate collar tube: a rolled ring standing off the neck read as a torus — the sheet's own rolled
  // top row and the dark inner face give the edge)
  if (false) {
    const ring = [];
    const n = L3(lod, 30, 12, 6);
    for (let i = 0; i <= n; i++) {
      const th = lerp(a0, a1, i / n);
      const body = bodyAt(yTopAt(th));
      ring.push(V(Math.cos(th) * (body.rx + 0.026 * k), yTopAt(th) + 0.006, body.cz + Math.sin(th) * (body.rz + 0.026 * k)));
    }
    B.set({ cls: CLS.GB, pat: PAT.WOOL, rough: 0.93, metal: 0, color: [0.92, 0.92, 0.92], grp });
    B.tube(ring.map((c, j) => {
      const nx = ring[Math.min(ring.length - 1, j + 1)].clone().sub(ring[Math.max(0, j - 1)]).normalize();
      const az = V(0, 1, 0).addScaledVector(nx, -nx.y).normalize();
      return { c, rx: 0.011 * k, rz: 0.011 * k, ax: new Vector3().crossVectors(az, nx), az };
    }), { seg: 6, weights: (p) => envelope(rig, p, { chest: 1, neck: 0.5, clav_l: 0.5, clav_r: 0.5 }, 4) });
  }
  if (lod < 2 && o.tzitzit !== false) {
    // the four corners: inner and outer bottom corners of the two front panels
    // the outer corners: the bottom of each front panel's outer edge
    const corners = [a0 + 0.03, a1 - 0.03, a0 + pw - 0.05, a1 - pw + 0.05];
    for (const th of corners) {
      const y = yHemAt(th) + hemWave(th);
      const body = bodyAt(y);
      const need = armClear(th, y);
      // (gate-people-r2: on the fold at the corner, and on the cascading edge)
      const fo = foldAmp(y) * foldF(th, y, 1), tp = th + edgeShift(th, y);
      const rx = Math.max(body.rx + 0.022 * k + fo, need);
      const base = V(Math.cos(tp) * rx * 1.02, y + 0.012, body.cz + Math.sin(tp) * (body.rz + 0.022 * k + fo) * 1.02);
      fringe(base, th);
    }
  }
}

/** me'il: robe entirely of techelet, sleeveless, to the feet; hem of golden bells and wool pomegranates */
export function meil(B, rig, lod) {
  const d = rig.dims, k = d.H / 1.67;
  const hemY = R(rig, 'foot_r').y + 0.085 * k;
  B.set({ cls: CLS.FIX, pat: PAT.TECHELET, rough: 0.88, metal: 0, color: COL.techelet, grp: 0 });
  const from = B.idx.length, prep = usePart(B, 'meil', { color: lin(COL.techelet) }) && hemOf(B, 'meil');
  if (prep) B.meilAt = [from, B.idx.length];        // (what ephod and choshen lie on)
  const rings = prep ? skirtRings(rig, hemY, { lod }) : garmentBody(B, rig, lod, hemY, { folds: 0.065, nFolds: 10, flare: 0.07 * k, thick: 0.014, foldFrom: 'waist', seed: 5.3 });
  // woven binding at the neck opening (Shemot 28:32)
  const nk = rings[0];
  if (!prep) B.tube([-1, 0, 1].map((u) => ({ c: nk.c.clone().add(V(0, u * 0.008, 0)), rx: nk.rx + 0.006 - Math.abs(u) * 0.003, rz: nk.rz + 0.006 - Math.abs(u) * 0.003 })),
    { seg: L3(lod, 20, 12, 6), weights: torsoW(rig, 0) });
  const hem = rings[rings.length - 1];
  const ySeat = R(rig, 'thigh_r').y - 0.06 * k;
  const W = skirtW(rig, ySeat, hemY);
  const far = prep && lod >= 2 ? prep.filter((_, i) => i % 12 === 0) : null;
  if (lod >= 2) {
    B.set({ cls: CLS.FIX, pat: PAT.METAL, rough: 0.3, metal: 1, color: COL.gold });
    if (far) for (let i = 0; i < far.length; i++) B.ribbon([far[i], far[(i + 1) % far.length]].map((p) => p.clone().add(V(0, -0.012, 0))), 0.02, { side: V(0, 1, 0), weights: W });
    else B.tube([0, 1].map((u) => ({ c: hem.c.clone().add(V(0, -0.012 - u * 0.02, 0)), rx: hem.rx + 0.006, rz: hem.rz + 0.006 })), { seg: 9, weights: W });
    return;
  }
  // golden bells and pomegranates in turn, 72 of each (Zevachim 88b; Rambam KhM 9:4). Every pomegranate is of the three wools twined
  // together, techelet, argaman and tola'at shani, in the shape of one "whose mouth has not opened": no crown stands open below
  const pomCols = [COL.techelet, COL.argaman, COL.shani].map((c) => lin(c)), pomMean = [0, 1, 2].map((k) => (pomCols[0][k] + pomCols[1][k] + pomCols[2][k]) / 3);
  const dr = drape(lod, { amp: 0.045, n: 10, seed: 5.3, start: 0, span: 1 });
  const rad = (th) => (dr.radial ? 1 + (dr.radial(th, 99) - 1) : 1);
  if (lod === 1) { // a fringe of small alternating tabs reads the same at mid range
    for (let i = 0; i < 72; i++) {
      const th = (i / 72) * Math.PI * 2;
      const p = prep ? prep[i * 2].clone() : hem.c.clone().add(V(Math.cos(th) * (hem.rx * rad(th) + 0.004), -0.004, Math.sin(th) * (hem.rz * rad(th) + 0.004)));
      const tang = prep ? prep[(i * 2 + 1) % 144].clone().sub(prep[i * 2]).setY(0).normalize() : V(-Math.sin(th), 0, Math.cos(th));
      if (i % 2 === 0) B.set({ cls: CLS.FIX, pat: PAT.METAL, rough: 0.25, metal: 1, color: COL.gold });
      else B.set({ cls: CLS.FIX, pat: PAT.WOOL, rough: 0.9, metal: 0, color: pomMean });
      B.ribbon([p, p.clone().add(V(0, -0.026 * k, 0))], 0.02 * k, { side: tang, weights: W });
    }
    return;
  }
  const N = 72;
  for (let i = 0; i < N * 2; i++) {
    const th = (i / (N * 2)) * Math.PI * 2;
    const p = prep ? prep[i].clone() : hem.c.clone().add(V(Math.cos(th) * hem.rx * rad(th), -0.004, Math.sin(th) * hem.rz * rad(th)));
    const s = 0.011 * k;
    if (i % 2 === 0) {
      B.set({ cls: CLS.FIX, pat: PAT.METAL, rough: 0.22, metal: 1, color: COL.gold });
      B.tube([
        { c: p.clone().add(V(0, -0.002, 0)), rx: s * 0.25, rz: s * 0.25 },
        { c: p.clone().add(V(0, -0.012, 0)), rx: s * 0.6, rz: s * 0.6 },
        { c: p.clone().add(V(0, -0.024, 0)), rx: s * 0.95, rz: s * 0.95 },
      ], { seg: 6, weights: W, capA: 'flat', capB: 'flat' });
    } else {
      B.set({ cls: CLS.FIX, pat: PAT.WOOL, rough: 0.9, metal: 0, color: [1, 1, 1] });
      B.ellipsoid(p.clone().add(V(0, -0.016, 0)), [s * 0.9, s, s * 0.9], { nu: 6, nv: 5, weights: W,
        col: (l, phi, th) => pomCols[(Math.round(phi / (Math.PI * 2) * 6) + Math.round(th / Math.PI * 5)) % 3],     // the strands wind round it
        deform: (l) => { const t = smooth(-s * 0.55, -s, l.y); l.x *= 1 - 0.55 * t; l.z *= 1 - 0.55 * t; l.y -= s * 0.35 * t; return l; } }); // the closed mouth's tip
    }
  }
}

/** ephod (back apron to the heels) + its belt (cheshev) + shoulder-pieces with the two shoham stones.
 *  Woven of gold thread twisted with techelet, argaman, tola'at shani and shesh (28 strands — Yoma 72a). */
export function ephod(B, rig, lod) {
  const d = rig.dims, k = d.H / 1.67;
  const ch = R(rig, 'chest');
  const hemY = R(rig, 'foot_r').y + 0.11 * k;
  B.set({ cls: CLS.FIX, pat: PAT.EPHOD, rough: 0.34, metal: 0, color: EPHOD_AVG, grp: 0 });
  const top = torsoRings(rig, { thick: 0.024, from: 'ribs', lod });
  const sk = skirtRings(rig, hemY, { thick: 0.03, flare: 0.07 * k, extra: 0.006, lod });
  const rings = top.concat(sk);
  const ySeat = R(rig, 'thigh_r').y - 0.06 * k;
  const nTop = top.length;
  const SW = skirtW(rig, ySeat, hemY);
  const dr = drape(lod, { amp: 0.03, n: 5, seed: 0.4, start: 2, span: rings.length * 0.6 });
  if (B.meilAt) { ephodOver(B, rig, lod, rings, nTop, SW); return; }
  B.tube(rings, {
    seg: L3(lod, 20, 9, 5), arc: [0.1, Math.PI - 0.1],
    weights: (p, j) => (j < nTop - 1 ? torsoW(rig, 0)(p) : SW(p)),
    radial: dr.radial, shade: dr.shade,
  });
  const yb = ch.y - 0.035 * k, out = B.lib?.meil ? 0.037 : 0.03;      // (over the me'il, whose draped folds are deeper)
  B.tube((lod >= 2 ? [-1, 1] : [-1, 0, 1]).map((u) => ({ c: V(0, yb + u * 0.026 * k, 0.0), rx: d.chest[0] * 0.95 + out - Math.abs(u) * 0.003, rz: d.chest[1] * 0.97 + out - Math.abs(u) * 0.003 })),
    { seg: L3(lod, 32, 14, 7), weights: torsoW(rig, 0) });
  for (const sg of [-1, 1]) {
    const sh = R(rig, sg < 0 ? 'uarm_l' : 'uarm_r');
    const x = sg * (d.shX * 0.62);
    const pts = [V(x, ch.y - 0.0, 0.11 * k), V(x, sh.y - 0.02, 0.095 * k), V(x * 1.02, sh.y + 0.05 * k, 0.015), V(x, sh.y - 0.005, -0.09 * k), V(x, ch.y + 0.1 * k, -d.chest[1] - 0.03)];
    B.set({ cls: CLS.FIX, pat: PAT.EPHOD, rough: 0.34, metal: 0, color: EPHOD_AVG });
    B.ribbon(pts, 0.05 * k, { side: V(1, 0, 0), weights: (p) => envelope(rig, p, { chest: 1, clav_l: 0.5, clav_r: 0.5, neck: 0.2 }, 4) });
    const W2 = [[rig.index[sg < 0 ? 'clav_l' : 'clav_r'], 0.5], [rig.index.chest, 0.5]];
    B.set({ cls: CLS.FIX, pat: PAT.METAL, rough: 0.25, metal: 1, color: COL.goldDeep });
    const sp = V(x * 1.02, sh.y + 0.058 * k, 0.012);
    B.ellipsoid(sp, [0.023 * k, 0.008 * k, 0.027 * k], { nu: lod ? 8 : 14, nv: 4, weights: W2 });
    B.set({ cls: CLS.FIX, pat: PAT.GEM, rough: 0.12, metal: 0, color: COL.shoham });
    B.ellipsoid(sp.clone().add(V(0, 0.006 * k, 0)), [0.017 * k, 0.008 * k, 0.021 * k], { nu: lod ? 8 : 14, nv: 5, lat: [0, 0.5], weights: W2 });
  }
}

/** choshen: a zeret square (half an amah — Shemot 28:16) of the ephod's weave on the heart, 12 stones in four
 *  rows set in gold settings, gold chains to the shoulder-pieces, techelet cords below */
/** the same laid on the draped me'il: apron, belt and shoulder pieces follow the robe's own surface a few millimetres out */
function ephodOver(B, rig, lod, rings, nTop, SW) {
  const d = rig.dims, k = d.H / 1.67, ch = R(rig, 'chest'), at = B.meilAt, o = V(), dir = V();
  const cloth = () => B.set({ cls: CLS.FIX, pat: PAT.EPHOD, rough: 0.34, metal: 0, color: EPHOD_AVG, grp: 0 });
  const yb = ch.y - 0.035 * k;
  // round the body at a height, from an axis inside: never out to the robe's shoulder caps, and stretched over its hollows
  const round = (n, a0, a1, rows, gap, wrap) => {
    const r = rows.map((q) => Array.from({ length: n + 1 }, (_, i) => {
      const th = lerp(a0, a1, i / n), base = 1 / Math.hypot(Math.cos(th) / q.rx, Math.sin(th) / q.rz);
      let far = 0;
      const snug = !wrap && q.c.y > yb - 0.03 * k;           // (its top edge goes in under the belt)
      for (const v of [-0.045, -0.02, 0, 0.02, 0.045]) if (!snug || !v) far = Math.max(far, reach(B, at, o.set(0, q.c.y + v * k, q.c.z), dir.set(Math.cos(th), 0, Math.sin(th))));
      // (at the sides no farther than the chest's own round, or it would follow the arm's cap out)
      return clamp(far + (snug ? gap * 0.4 : gap), base * 0.9, base * (wrap ? 1.42 - 0.17 * Math.cos(th) ** 2 : 1.4));
    }));
    for (let t = 0; t < 2; t++) for (const q of r) {
      const e = q.slice(), g = (i) => e[wrap ? (i + n) % n : clamp(i, 0, n)];
      for (let i = 0; i <= n; i++) q[i] = Math.max(e[i], (g(i - 1) + g(i) + g(i + 1)) / 3);
    }
    return r;
  };
  const sheet = (n, a0, a1, rows, r, w) => B.grid(n, rows.length - 1, (i, j) => {
    const th = lerp(a0, a1, i / n);
    return { p: V(Math.cos(th) * r[j][i], rows[j].c.y, rows[j].c.z + Math.sin(th) * r[j][i]), u: (th - a0) * rows[j].rx, v: -rows[j].c.y, w: w(j) };
  }, { inside: (A) => V(0, A.y, 0), wrap: a1 - a0 > 6.28 });
  cloth();
  const slack = 0.005 * lod;            // (coarser pieces cut across the robe's folds: a little farther out)
  const nA = L3(lod, 28, 12, 6);
  rings[0].c.y = Math.max(rings[0].c.y, ch.y - 0.04 * k);      // (from under the belt, at every level)
  sheet(nA, 0.1, Math.PI - 0.1, rings, round(nA, 0.1, Math.PI - 0.1, rings, 0.017 + slack), (j) => (j < nTop - 1 ? torsoW(rig, 0) : SW));
  const belt = (lod >= 2 ? [1, -1] : [1, 0.8, -0.8, -1]).map((u) => ({ c: V(0, yb + u * 0.026 * k, 0), rx: d.chest[0], rz: d.chest[1] }));
  const nB = L3(lod, 36, 16, 8), rb = round(nB, 0, Math.PI * 2, belt, 0.017 + slack * 1.4, true);
  if (lod < 2) for (const j of [0, 3]) rb[j] = rb[j].map((x) => x - 0.006);          // (its edges turn in)
  const b0 = B.idx.length;
  sheet(nB, 0, Math.PI * 2, belt, rb, () => torsoW(rig, 0));
  B.beltAt = [b0, B.idx.length];
  B.shoham = {};
  for (const sg of [-1, 1]) {
    const x0 = sg * d.shX * 0.62, y0 = ch.y + 0.03 * k, n = L3(lod, 14, 7, 4), w = 0.05 * k, step = (Math.PI + 0.84) / n;
    const on = (x, a, gap) => {
      // (the farthest of the places about it, or a fold between two rows would come through)
      let r = 0;
      for (const u of [-0.25, 0, 0.25]) for (const v of [-0.4, 0, 0.4]) r = Math.max(r, reach(B, at, o.set(x + u * w, y0, 0), dir.set(0, Math.sin(a + v * step), -Math.cos(a + v * step))));
      r = (r || 0.13 * k) + gap + slack;
      return V(x, y0 + Math.sin(a) * r, -Math.cos(a) * r);
    };
    cloth();
    B.grid(2, n, (i, j) => {
      const a = lerp(lod < 2 ? -0.42 : 0.2, Math.PI + 0.42, j / n);
      return { p: on(x0 + (i / 2 - 0.5) * w, a, i === 1 ? 0.007 : 0.005), u: i / 2 * w, v: j / n * 0.5, w: (p) => envelope(rig, p, { chest: 1, clav_l: 0.5, clav_r: 0.5, neck: 0.2 }, 4) };
    }, { inside: V(x0, y0, 0) });
    const W2 = [[rig.index[sg < 0 ? 'clav_l' : 'clav_r'], 0.5], [rig.index.chest, 0.5]], sp = on(x0, Math.PI / 2 - 0.12, 0.008);
    B.shoham[sg] = sp;
    B.set({ cls: CLS.FIX, pat: PAT.METAL, rough: 0.25, metal: 1, color: COL.goldDeep });
    B.ellipsoid(sp, [0.023 * k, 0.008 * k, 0.027 * k], { nu: lod ? 8 : 14, nv: 4, weights: W2 });
    B.set({ cls: CLS.FIX, pat: PAT.GEM, rough: 0.12, metal: 0, color: COL.shoham });
    B.ellipsoid(sp.clone().add(V(0, 0.006 * k, 0)), [0.017 * k, 0.008 * k, 0.021 * k], { nu: lod ? 8 : 14, nv: 5, lat: [0, 0.5], weights: W2 });
  }
}

export function choshen(B, rig, lod) {
  const d = rig.dims, k = d.H / 1.67;
  const ch = R(rig, 'chest');
  const zeret = AMAH / 2;
  const cy = ch.y + 0.085 * k - 0.01, cz = -(d.chest[1] + 0.006 + 0.03);
  const W = (p) => envelope(rig, p, { chest: 1, spine: 0.3 }, 4);
  // on the draped robe: before its foremost folds, a little nearer below than above as the breast falls
  const lie = B.meilAt && [1, -1].map((half) => {
    let z = 0;
    for (let i = -3; i <= 3; i++) for (let j = 0; j <= 3; j++) {
      const x = i / 6 * zeret;
      z = Math.min(z, -reach(B, B.meilAt, V(x, cy + half * j / 6 * zeret, 0), V(0, 0, -1)) - x * x * 1.2);
    }
    return z - 0.015 - 0.012 * lod;
  });
  const curveZ = (x, y = cy) => (lie ? lerp(lie[1], lie[0], clamp((y - cy) / zeret + 0.5)) : cz) + x * x * 1.2;
  B.set({ cls: CLS.FIX, pat: PAT.EPHOD, rough: 0.34, metal: 0, color: EPHOD_AVG, grp: 0 });
  const nu = lod >= 2 ? 2 : 6;
  B.grid(nu, nu, (i, j) => {
    const x = (i / nu - 0.5) * zeret, y = cy + (0.5 - j / nu) * zeret;
    return { p: V(x, y, curveZ(x, y)), u: x, v: y, w: W };
  }, { inside: V(0, cy, 0) });
  // the folded double cloth shows its thickness at the edges (it was doubled — Shemot 28:16)
  if (lod < 2) {
    B.set({ cls: CLS.FIX, pat: PAT.EPHOD, rough: 0.34, metal: 0, color: EPHOD_AVG.map((x) => x * 0.85), grp: 0 });
    for (const [a, b] of [[[-0.5, 0.5], [0.5, 0.5]], [[0.5, 0.5], [0.5, -0.5]], [[0.5, -0.5], [-0.5, -0.5]], [[-0.5, -0.5], [-0.5, 0.5]]]) {
      // (from the face backward, bent as it is, so that no edge of it stands before or beside the face)
      B.ribbon(Array.from({ length: nu + 1 }, (_, i) => {
        const x = lerp(a[0], b[0], i / nu) * zeret, y = cy + lerp(a[1], b[1], i / nu) * zeret;
        return V(x, y, curveZ(x, y) + 0.0045);
      }), 0.009, { side: V(0, 0, 1), weights: W });
    }
  }
  const cellW = zeret / 3, cellH = zeret / 4;
  const xf = new Matrix4().makeRotationX(-Math.PI / 2);
  for (let rI = 0; rI < (lod >= 3 ? 0 : 4); rI++) {
    for (let cI = 0; cI < 3; cI++) {
      const [, hex, bands] = STONES[rI * 3 + cI], rx = cellW * 0.34, rz = cellH * 0.33;
      // Hebrew order as read by someone facing the Kohen Gadol: each row runs from the viewer's right
      // (the wearer's left, −x) to the viewer's left — odem top-right. See docs/decisions/people.md.
      const x = (cI - 1) * cellW, y = cy + (1.5 - rI) * cellH;
      const z = curveZ(x, y) - 0.002;
      if (lod < 2) { // gold setting (mishbetzot): a raised rim with a beaded edge around each stone
        B.set({ cls: CLS.FIX, pat: PAT.METAL, rough: 0.22, metal: 1, color: COL.goldDeep });
        B.ellipsoid(V(x, y, z), [cellW * 0.43, 0.005, cellH * 0.43], { nu: lod ? 10 : 20, nv: 3, lat: [0, 0.5], weights: W, xf,
          deform: lod === 0 ? (l) => { const a = Math.atan2(l.z, l.x); l.y *= 1 + 0.25 * Math.max(0, Math.cos(a * 10)); return l; } : null });
      }
      // the stone: an oval cabochon with a flattened table, standing proud of its setting; a darker heart and a
      // brighter rim (light carried through the stone) give it depth
      const g0 = B.count;
      B.set({ cls: CLS.FIX, pat: PAT.GEM, rough: 0.06, metal: 0, color: bands && lod === 0 ? '#ffffff' : hex });
      B.ellipsoid(V(x, y, z - 0.0025), [rx, 0.0085, rz], {
        uvFn: bands && lod === 0 ? (q) => [q.x / rx, bands + q.z / rz] : null,
        nu: lod === 0 ? 16 : 6, nv: lod === 0 ? 6 : 2, lat: [0, 0.5], weights: W, xf,
        deform: lod === 0 ? (l) => { if (l.y > 0.0062) l.y = 0.0062 + (l.y - 0.0062) * 0.25; return l; } : null,
        shade: lod === 0 ? (l) => 0.7 + 0.5 * (1 - smooth(0, 0.0085, l.y)) : null,
      });
      if (lod === 0) {      // (the dome's own normals: the fan of faces about its middle showed as a star)
        const nr = [], q = V();
        for (let i = g0; i < B.count; i++) { q.set((B.pos[i * 3] - x) / (rx * rx), (B.pos[i * 3 + 1] - y) / (rz * rz), (B.pos[i * 3 + 2] - z + 0.0025) / (0.0085 * 0.0085)).normalize(); nr.push(q.x, q.y, q.z); }
        B.normals(g0, nr);
      }
    }
  }
  if (lod < 2) {
    for (const sg of [-1, 1]) {
      const sh = R(rig, sg < 0 ? 'uarm_l' : 'uarm_r');
      const a = V(sg * zeret / 2, cy + zeret / 2, curveZ(zeret / 2, cy + zeret / 2)), on = B.shoham?.[sg];
      const b = on ? on.clone().add(V(0, 0, -0.02 * k)) : V(sg * d.shX * 0.62, sh.y + 0.035 * k, -d.chest[1] * 0.45);
      const mid = a.clone().lerp(b, 0.5).add(V(0, 0, -0.03));
      B.set({ cls: CLS.FIX, pat: PAT.METAL, rough: 0.2, metal: 1, color: COL.gold });
      // gold chains of twisted (cord-like) work — Shemot 28:14
      const n = lod === 0 ? 10 : 2;
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const p = a.clone().lerp(b, t).addScaledVector(V(0, 0, -1), Math.sin(Math.PI * t) * (on ? 0.004 : 0.03));
        if (on) { const r = reach(B, B.meilAt, V(p.x, p.y, 0), V(0, 0, -1)); if (r) p.z = Math.min(p.z, -r - 0.012); }     // (over the shoulder piece)
        pts.push(p);
      }
      if (lod === 0) {
        const nk = pts.length;
        B.tube(pts.map((c, j) => {
          const dir = (j < nk - 1 ? pts[j + 1].clone().sub(c) : c.clone().sub(pts[j - 1])).normalize();
          const az = V(0, 0, 1).addScaledVector(dir, -dir.z).normalize();
          return { c, rx: 0.0028, rz: 0.0028, ax: new Vector3().crossVectors(az, dir), az };
        }), { seg: 6, weights: (p) => envelope(rig, p, { chest: 1, clav_l: 0.4, clav_r: 0.4 }, 4), radial: (th, j) => 1 + 0.35 * Math.sin(th * 2 + j * 2.4) });
      } else B.ribbon([a, mid, b], 0.008, { side: V(1, 0, 0), weights: (p) => envelope(rig, p, { chest: 1, clav_l: 0.4, clav_r: 0.4 }, 4) });
      B.set({ cls: CLS.FIX, pat: PAT.CORD, rough: 0.8, metal: 0, color: COL.techelet });
      const c0 = V(sg * zeret / 2, cy - zeret / 2, curveZ(zeret / 2, cy - zeret / 2) + 0.002);
      if (B.meilAt) {      // a cord from the ring at its lower corner to the ring of the ephod, low on the shoulder piece above the belt (Shemot 28:26-28)
        if (lod) continue;
        const e = V(sg * (zeret / 2 - 0.004), cy - zeret / 2 + 0.009, 0), f = V(sg * (zeret / 2 + 0.013), ch.y - 0.004 * k, 0);
        for (const q of [e, f]) q.z = Math.min(q === e ? curveZ(q.x, q.y) : 0, -reach(B, [B.meilAt[0], B.idx.length], V(q.x, q.y, 0), V(0, 0, -1))) - 0.003;
        const ring = (c, r) => B.tube(Array.from({ length: 11 }, (_, i) => {
          const t = i / 10 * Math.PI * 2, az = V(Math.cos(t), Math.sin(t), 0);
          return { c: c.clone().addScaledVector(az, r), rx: 0.0013, rz: 0.0013, ax: V(0, 0, 1), az };
        }), { seg: 5, weights: W });
        const m = e.clone().lerp(f, 0.5).add(V(0, -0.003, -0.003)), dir = f.clone().sub(e).normalize(), az = V(0, 0, 1).addScaledVector(dir, -dir.z).normalize(), ax = new Vector3().crossVectors(az, dir);
        B.tube([e, m, f].map((c) => ({ c, rx: 0.002, rz: 0.002, ax, az })), { seg: 6, weights: W });
        B.set({ cls: CLS.FIX, pat: PAT.METAL, rough: 0.22, metal: 1, color: COL.gold });
        ring(e, 0.0052); ring(f, 0.0052);
      } else B.ribbon([c0, c0.clone().add(V(sg * 0.01, -0.035 * k, 0.01))], 0.005, { side: V(1, 0, 0), weights: W });
    }
  }
}


// --------------------------------------------------------------------------------------------- bare body (people-3)
// A kohen stripped to the michnasayim (Tamid 5:3 "they left them only the breeches") and a bather in a linen wrap
// (Tamid 1:1–2; Yoma 3:3). Only the upper body is bare: chest and shoulder girdle sculpted (pectorals over the
// sternum's groove, collar bones, shoulder blades, the spine's furrow, the lats), arms with deltoid, biceps and the
// forearm's bulk. Kept modest (docs/decisions/people-3.md).

/** the neck's rings under the head (head(): same placement), for a torso that carries its own neck */
function neckRings(rig, H) {
  const nk = R(rig, 'neck'), nr = rig.dims.neckR;
  // the top ring well inside the skull (under the occiput the head's own underside does not reach down far enough)
  const top = V(0, H.C.y - 0.035 * H.hs, H.C.z + 0.014 * H.hs);
  return [
    { c: top, rx: nr * 0.94, rz: nr * 1.0, tag: 'neck2', f: 0, b: 0, rf: 1 },
    { c: V(0, lerp(nk.y + 0.03, top.y, 0.55), lerp(nk.z, top.z, 0.55) - 0.003), rx: nr * 0.98, rz: nr * 0.99, tag: 'neck1', f: 0, b: 0, rf: 1 },
    { c: V(0, nk.y + 0.03, nk.z - 0.002), rx: nr * 1.04, rz: nr * 1.0, tag: 'neck0', f: 0, b: 0, rf: 1 },
  ];
}

/** the bare shoulder line, [|x|, y]: the trapezius from the neck's side out to the top of the shoulder */
function trapLine(rig) {
  const d = rig.dims, k = d.H / 1.67, nk = R(rig, 'neck'), sh = R(rig, 'uarm_r');
  return [[d.neckR * 1.04, nk.y + 0.03], [d.neckR * 1.6, nk.y + 0.016 * k], [d.shX * 0.66, sh.y + 0.03 * k]];
}
/** the deltoid cap over the shoulder joint as a circular arc in the [|x|, y] profile: a(deg) → [x, y] (90° = on top,
 *  0° = its widest, ≈ 0.49 m across both — the bideltoid breadth, wider than anything on the arm below it) */
function deltArc(rig, deg) {
  const d = rig.dims, k = d.H / 1.67, sh = R(rig, 'uarm_r');
  const a = deg * Math.PI / 180, r = 0.058 * k;
  return [d.shX - 0.003 * k + r * Math.cos(a), sh.y - 0.042 * k + r * Math.sin(a)];
}

/**
 * The bare torso from under the head down to the ring tagged `until` (tucked inside the garment that starts there).
 * The NECK is part of the same tube (head(…, { neck: false })): from under the skull it widens into the trapezius,
 * whose rings descend toward the front and the back as well as to the sides, so the skin runs on without a seam —
 * down to the collarbones in front, down the nape to the upper back behind (a separate neck tube meeting a torso ring
 * read as a post set in a collar). The shoulder line stays inside the deltoid caps (bareArm). H: head() frame.
 */
export function bareTorso(B, rig, lod, until = 'waist', H = headFrame(rig, lod)) {
  if (H.prep && until === 'waist') {
    const w = { pelvis: 0.5, spine: 1, chest: 1, neck: 0.6 };
    const side = (s) => ({ ...w, [`clav_${s}`]: 0.5, [`uarm_${s}`]: 1, [`farm_${s}`]: 1, [`hand_${s}`]: 0.7 });
    const L = side('l'), Rt = side('r');
    const from = B.count;
    if (usePart(B, 'torso', { weigh: (p) => envelope(rig, p, p.x < 0 ? L : Rt, 4) })) { B.prepTorso = [from, B.count]; return; }
  }
  const d = rig.dims, k = d.H / 1.67;
  const ch = R(rig, 'chest'), sh = R(rig, 'uarm_r'), nk = R(rig, 'neck');
  const base = torsoRings(rig, { thick: -0.001 });
  const end = base.findIndex((q) => q.tag === until);
  const nr = d.neckR;
  const tl = trapLine(rig);
  // (a prepared head brings its own neck: the torso's own stands inside it, down to where it flares into the shoulders)
  const neck = lod >= 3 ? [] : neckRings(rig, H).map((q) => (H.prep ? { ...q, rx: q.rx * 0.86, rz: q.rz * 0.84 } : q));
  // the shoulder carries the deltoid (one skin over the joint): over the acromion, its widest ≈ 4 cm lower, then in
  // under it to the armpit — the arm (bareArm) grows out from inside this mass below its widest. (A dome on the arm's
  // tube read as a lid set on a pipe, with a seam where it met the torso.) The trapezius falls gently toward the back.
  // rings round the deltoid's arc (the rz grows from the trapezius' to the chest's depth over the cap)
  const arcR = (deg, tag, f = 0, b = 0) => {
    const [x, y] = deltArc(rig, deg), u = clamp((90 - deg) / 90);
    return { c: V(0, y, lerp(0.01, 0.012, u)), rx: x, rz: d.chest[1] * lerp(0.92, 1.0, u), tag, f: f * (1 - u), b: b * (1 - u), rf: lerp(0.97, 1, u) };
  };
  // the arc ends at its widest: there the arm (bareArm) takes over the outer contour, and the torso turns in steeply
  // under it to the armpit (a clean crossing; running on down beside the arm, the two surfaces fought)
  const arcs = lod === 0 ? [[80, 'shoulder'], [56, 'delt1'], [30, 'delt2'], [0, 'delt']] : lod === 1 ? [[74, 'shoulder'], [32, 'delt1'], [0, 'delt']] : [[70, 'shoulder'], [0, 'delt']];
  const up = [
    ...neck,
    { c: V(0, tl[1][1], nk.z), rx: tl[1][0], rz: nr * 1.2, tag: 'trap0', f: -0.014, b: -0.004, rf: 0.88 },
    { c: V(0, tl[2][1], 0.012), rx: tl[2][0], rz: d.chest[1] * 0.8, tag: 'trap', f: -0.03, b: -0.005, rf: 0.94 },
    ...arcs.map(([deg, tag]) => arcR(deg, tag, -0.024, -0.004)),
    { c: V(0, sh.y - 0.084 * k, 0.006), rx: d.chest[0] * 1.05, rz: d.chest[1] * 1.02, tag: 'pit', f: 0, b: 0, rf: 1 },   // in under the cap
  ];
  const body = base.slice(base.findIndex((q) => q.tag === 'shoulder') + 1, end + 1).map((q) => ({ ...q, c: q.c.clone(), f: 0, b: 0, rf: 1 }));
  let rings = [...up, ...body];
  const yPec = ch.y + 0.01 * k, yTop = sh.y - 0.012 * k;
  if (lod === 0) { // rows placed on the pectorals' and shoulder blades' features
    const src = [up[up.length - 1], ...body];
    const at = (y, tag) => {
      let j = 1;
      while (j < src.length - 1 && src[j].c.y > y) j++;
      const a = src[j - 1], b = src[j], t = clamp((a.c.y - y) / Math.max(1e-4, a.c.y - b.c.y));
      return { c: a.c.clone().lerp(b.c, t), rx: lerp(a.rx, b.rx, t), rz: lerp(a.rz, b.rz, t), tag, f: lerp(a.f, b.f, t), b: lerp(a.b, b.b, t), rf: lerp(a.rf, b.rf, t) };
    };
    const ys = [yPec + 0.06 * k, yPec + 0.035 * k, yPec + 0.014 * k, yPec - 0.004 * k, yPec - 0.026 * k, yPec - 0.06 * k];
    const extra = ys.filter((y) => y > body[body.length - 1].c.y).map((y, i) => at(y, `f${i}`));
    rings = [...up, ...extra, ...body.filter((q) => q.c.y < yPec - 0.07 * k)];
    const lowest = rings[rings.length - 1];
    if (until !== 'ribs' && lowest.tag !== until) rings.push(body[body.length - 1]);
  } else if (lod >= 2) rings = rings.filter((q) => ['neck2', 'neck0', 'trap0', 'shoulder', 'delt', 'chest', 'waist', 'hips'].includes(q.tag) || q.tag === until);
  const nNeck = rings.findIndex((q) => q.tag === 'trap0');
  const win = (y, a, b, c, e) => smooth(a, b, y) * (1 - smooth(c, e, y));
  const pecAt = (ax, F, y) => 0.25 * Math.exp(-(((ax - 0.43) / 0.22) ** 2)) * F ** 0.5 * win(y, yPec - 0.012 * k, yPec + 0.022 * k, yTop - 0.045 * k, yTop + 0.01 * k);
  const sculpt = (th, j) => {
    const Rg = rings[j];
    const cs = Math.cos(th), sn = Math.sin(th);
    const F = Math.max(0, -sn), Bk = Math.max(0, sn), ax = Math.abs(cs);
    const front = 1 - (1 - Rg.rf) * F ** 1.5;                       // the upper rings narrower in front (the throat)
    if (lod >= 2) return front;
    if (j < nNeck) {                                                  // the neck: fuller nape, the larynx in front
      return 1 + 0.05 * Bk ** 2 + (lod === 0 ? 0.03 * F ** 6 * (Rg.tag === 'neck1' ? 1 : 0.4) : 0);
    }
    const y = Rg.c.y;
    if (Rg.tag.startsWith('delt') || Rg.tag === 'shoulder') {
      const heads = 0.05 * Math.sin(2 * th) ** 2 * smooth(0.4, 0.8, ax);   // the anterior and posterior deltoid
      return front * (1 + heads + 0.04 * Bk * Math.exp(-(((ax - 0.5) / 0.25) ** 2)));   // and the blade's spine behind
    }
    // pectorals either side of the sternum's groove, their lower border a soft step; collar bones over them
    const pec = pecAt(ax, F, y);
    const sternum = -0.05 * Math.exp(-((cs / 0.13) ** 2)) * F * win(y, yPec - 0.08 * k, yPec, yTop, yTop + 0.03 * k);
    const clav = 0.045 * Math.exp(-(((ax - 0.5) / 0.3) ** 2)) * F * win(y, sh.y - 0.03 * k, sh.y - 0.012 * k, sh.y + 0.004 * k, sh.y + 0.02 * k);
    // shoulder blades, the spine's furrow between the long back muscles, the lats under the arms
    const blade = 0.13 * Math.exp(-(((ax - 0.45) / 0.2) ** 2)) * Bk * win(y, ch.y - 0.05 * k, ch.y + 0.03 * k, yTop - 0.03 * k, yTop + 0.02 * k)
      + 0.05 * Math.exp(-(((ax - 0.36) / 0.1) ** 2)) * Bk * Math.exp(-(((y - (ch.y - 0.035 * k)) / (0.02 * k)) ** 2))   // the lower angles
      - 0.035 * Math.exp(-(((ax - 0.2) / 0.08) ** 2)) * Bk * win(y, ch.y - 0.02 * k, ch.y + 0.02 * k, yTop - 0.04 * k, yTop);   // between blade and spine
    const spine = -0.05 * Math.exp(-((cs / 0.09) ** 2)) * Bk + 0.03 * Math.exp(-(((ax - 0.22) / 0.11) ** 2)) * Bk * (1 - smooth(ch.y, sh.y, y));
    const lats = 0.05 * Math.exp(-(((ax - 0.86) / 0.14) ** 2)) * win(y, ch.y - 0.11 * k, ch.y - 0.03 * k, ch.y + 0.07 * k, ch.y + 0.12 * k);
    // the belly's gentle round and the navel's hollow (front, below the ribs)
    const belly = 0.035 * F * F * win(y, R(rig, 'pelvis').y - 0.06 * k, R(rig, 'spine').y - 0.04 * k, ch.y - 0.09 * k, ch.y - 0.04 * k)
      - 0.03 * Math.exp(-((cs / 0.06) ** 2)) * F * Math.exp(-(((y - (R(rig, 'spine').y - 0.03 * k)) / (0.012 * k)) ** 2));
    return front * (1 + pec + sternum + clav + blade + spine + lats + belly);
  };
  const shade = lod >= 2 ? null : (th, j, p) => {
    if (j < nNeck) return j === 0 ? 0.82 + 0.18 * Math.max(0, Math.sin(th)) : 1;    // the shadow under the jaw
    const F = Math.max(0, -Math.sin(th)), Bk = Math.max(0, Math.sin(th)), ax = Math.abs(Math.cos(th));
    // under the pectorals' border, the sternum's groove, the armpit's hollow, the furrow of the spine, the notch
    // between the collarbones
    const under = 0.24 * Math.exp(-(((p.y - (yPec - 0.008 * k)) / (0.016 * k)) ** 2)) * Math.exp(-(((ax - 0.52) / 0.3) ** 2)) * F;
    const groove = 0.1 * Math.exp(-((Math.cos(th) / 0.1) ** 2)) * (F + Bk) * win(p.y, yPec - 0.1 * k, yPec - 0.02 * k, yTop, yTop + 0.04 * k);
    const notch = 0.12 * Math.exp(-((Math.cos(th) / 0.12) ** 2)) * F * win(p.y, sh.y - 0.03 * k, sh.y - 0.01 * k, sh.y + 0.01 * k, sh.y + 0.025 * k);
    const pit = 0.2 * smooth(0.8, 0.97, ax) * win(p.y, ch.y - 0.02 * k, ch.y + 0.05 * k, sh.y - 0.07 * k, sh.y - 0.03 * k);
    const ridge = 0.05 * pecAt(ax, F, p.y) / 0.25;   // the pectorals' tops catch a little more light
    const bladeAO = 0.1 * Bk * Math.exp(-(((ax - 0.42) / 0.2) ** 2)) * Math.exp(-(((p.y - (ch.y - 0.055 * k)) / (0.025 * k)) ** 2));
    return 1 - under - groove - notch - pit - bladeAO + ridge;
  };
  B.set({ cls: CLS.SKIN, pat: PAT.SKIN, rough: 0.55, metal: 0, color: [1, 1, 1], grp: 0 });
  const tw = torsoW(rig);
  const nw = (p) => envelope(rig, p, { chest: 0.6, neck: 1, head: 0.8 }, 4);
  // the deltoid's mass on the torso goes partly with the arm (and its clavicle), so a raised or swung arm carries it
  const I = rig.index;
  const dw = (p) => {
    const ax = Math.abs(p.x), side = p.x < 0 ? 'l' : 'r';
    const f = 0.6 * smooth(d.shX - 0.035 * k, d.shX + 0.03 * k, ax) * smooth(sh.y - 0.11 * k, sh.y - 0.05 * k, p.y) * (1 - smooth(sh.y + 0.005 * k, sh.y + 0.035 * k, p.y));
    const base = tw(p);
    return f < 0.01 ? base : normW([...base.map(([b, w]) => [b, w * (1 - f)]), [I[`clav_${side}`], 0.3 * f], [I[`uarm_${side}`], 0.7 * f]]);
  };
  const v0 = B.count;
  B.tube(rings, { seg: L3(lod, 44, 18, 8), radial: sculpt, shade, capA: lod >= 3 ? null : 'flat',
    // the neck's rings follow the neck and head, the trapezius blends from them into the torso
    weights: (p, j) => (j < nNeck ? nw(p) : j === nNeck ? normW([...nw(p).map(([b, w]) => [b, w * 0.4]), ...tw(p).map(([b, w]) => [b, w * 0.6])]) : dw(p)),
    // the upper rings fall away toward the front (to the collarbones) and the back (down the nape)
    lift: (th, j, Rg) => (Rg.f * Math.max(0, -Math.sin(th)) ** 1.2 + Rg.b * Math.max(0, Math.sin(th)) ** 1.2) * k });
  // under the deltoid's widest, where the torso turns in and the arm takes over the outer contour, the torso is shaded
  // as the arm is (its normals as good as level): no dark crease along the junction
  if (lod <= 1) {
    const yW = deltArc(rig, 0)[1], yP = sh.y - 0.084 * k;
    B.normalFix(v0, B.count, (p, n) => {
      if (p.y > yW + 0.003 * k || p.y < yP - 0.004 * k || Math.abs(p.x) < d.shX - 0.025 * k || n.y > 0) return n;
      n.y *= 0.15;
      return n.normalize();
    });
  }
}

/** a bare arm: from inside the shoulder's deltoid (bareTorso carries its top) — the deltoid's lower part, its
 *  insertion, biceps and triceps, the narrower part above the elbow, the elbow's bones, the forearm's bulk, the hand */
export function bareArm(B, rig, lod, s) {
  if (B.prepTorso) { hand(B, rig, lod, s); return; }      // (the prepared trunk has the arms on)
  const morph = B.morph;
  B.morph = null;
  const k = rig.dims.H / 1.67, sg = s === 'l' ? -1 : 1;
  const sh = R(rig, `uarm_${s}`), el = R(rig, `farm_${s}`), wr = R(rig, `hand_${s}`);
  const Wa = (p) => envelope(rig, p, { [`clav_${s}`]: 0.5, [`uarm_${s}`]: 1, [`farm_${s}`]: 1, [`hand_${s}`]: 0.7, chest: 0.25 }, 4);
  // the top (inside the torso's deltoid) goes with the shoulder girdle and the arm as the torso there does; the arm
  // takes over over ≈ 6 cm below the joint
  const I = rig.index;
  const W = (p) => {
    const f = smooth(sh.y, sh.y - 0.065 * k, p.y);
    if (f >= 0.999) return Wa(p);
    return normW([[I[`clav_${s}`], 0.45 * (1 - f)], [I[`uarm_${s}`], 0.4 * (1 - f)], [I.chest, 0.15 * (1 - f)], ...Wa(p).map(([b, w]) => [b, w * f])]);
  };
  const mid = (a, b, t) => a.clone().lerp(b, t);
  // the tube starts inside the deltoid (bareTorso's 'delt' ring is ≈ shX + 5 cm wide) and comes out below its widest
  const inTop = sh.clone().add(V(-sg * 0.016 * k, -0.012 * k, 0));
  let pts, rad;
  if (lod >= 2) {
    pts = [inTop, mid(sh, el, 0.3), el, wr.clone().add(V(0, 0.012, 0))];
    rad = [[0.03, 0.036], [0.05, 0.055], [0.041, 0.042], [0.029, 0.022]];
  } else {
    pts = [inTop, mid(sh, el, 0.17), mid(sh, el, 0.29), mid(sh, el, 0.44), mid(sh, el, 0.6), mid(sh, el, 0.76), mid(sh, el, 0.9), el,
      mid(el, wr, 0.17), mid(el, wr, 0.38), mid(el, wr, 0.68), wr.clone().add(V(0, 0.012, 0))];
    // [across, front–back]: the deltoid's lower part, its insertion, the biceps/triceps (deepest front–back at the
    // biceps' peak), narrower above the elbow, the elbow, the forearm's flexor/extensor bulk (widest a hand below the
    // elbow), the flatter wrist
    rad = [[0.028, 0.032], [0.048, 0.05], [0.049, 0.054], [0.046, 0.054], [0.045, 0.053], [0.042, 0.046], [0.039, 0.041], [0.04, 0.043],
      [0.046, 0.044], [0.043, 0.038], [0.035, 0.029], [0.029, 0.022]];
  }
  B.set({ cls: CLS.SKIN, pat: PAT.SKIN, rough: 0.55, metal: 0, color: [1, 1, 1], grp: 0 });
  const sc = (r) => (Array.isArray(r) ? [r[0] * k, r[1] * k] : r * k);
  const rings = limbRings(pts, rad.map(sc));
  const J = lod >= 2 ? { bi: [] } : { delt: 1, ins: 2, bi: [3, 4], above: 6, elbow: 7, fore: 8, fore2: 9 };
  B.tube(rings, {
    seg: L3(lod, 20, 9, 5), weights: W,
    // θ = 0 toward +x (outside of the right arm), π/2 toward the back: the deltoid rounder at the outside, the biceps in
    // front and triceps behind, the olecranon's point and the epicondyles at the elbow with its hollow in front, the
    // forearm's extensor bulk toward the outside-front
    radial: lod === 0 ? (th, j) => {
      const F = Math.max(0, -Math.sin(th)), Bk = Math.max(0, Math.sin(th)), out = Math.max(0, sg * Math.cos(th)), side = Math.abs(Math.cos(th));
      let m = 1;
      if (j === J.delt) m += 0.03 * F;
      if (j === J.ins) m += 0.03 * out + 0.02 * F - 0.02 * (1 - out) * Bk;
      if (J.bi.includes(j)) m += (j === J.bi[1] ? 0.12 : 0.08) * F ** 1.6 + 0.07 * Bk ** 1.3;
      if (j === J.above) m += -0.04 * F + 0.03 * Bk;
      if (j === J.elbow) m += 0.13 * Bk ** 6 - 0.06 * F + 0.05 * side ** 4;
      if (j === J.fore) m += 0.1 * Math.max(0, 0.7 * out + 0.7 * F) ** 2;
      if (j === J.fore2) m += 0.05 * Math.max(0, 0.7 * out + 0.7 * F) ** 2;
      return m;
    } : null,
    // the side toward the body in its shadow; the hollow in front of the elbow
    shade: lod <= 1 ? (th, j, p) => 1 - 0.12 * Math.max(0, -sg * (p.x - (j < 7 ? sh.x : el.x)) / 0.05) * (j <= 6 ? 1 : 0.5)
      - (lod === 0 && j === J.elbow ? 0.08 * Math.max(0, -Math.sin(th)) : 0) : null,
  });
  hand(B, rig, lod, s);
  B.morph = morph;
}

/** the michnasayim: plain linen breeches "from the loins to the thighs" — from above the navel close under the chest to
 *  the knee, closed like a pouch, with drawstrings (Rambam Klei HaMikdash 8:18; Shemot 28:42). Loose linen, gathered
 *  in fine pleats under the drawstring and filling out over the hips. Cut like trousers: the body tube ends at the
 *  seat, and each leg starts as that ring's half — a D whose flat inner wall is the crotch seam, skinned like the body
 *  there — so the legs grow out of the seat with no hem or step in any pose, then round out and taper to the knee. */
export function michnasayim(B, rig, lod) {
  const d = rig.dims, k = d.H / 1.67;
  const ch = R(rig, 'chest'), sp = R(rig, 'spine'), pv = R(rig, 'pelvis'), hp = R(rig, 'thigh_r');
  const top = ch.y - 0.05 * k;
  B.set({ cls: CLS.GA, pat: PAT.LINEN, rough: 0.86, metal: 0, color: [1, 1, 1], grp: 0 });
  const seat = { c: V(0, hp.y - 0.025 * k, 0.012), rx: d.hips[0] * 0.98 + 0.016, rz: d.hips[1] * 1.02 + 0.018 };
  const rings = [
    { c: V(0, top, 0.0), rx: d.chest[0] * 0.94 + 0.006, rz: d.chest[1] * 0.96 + 0.007 },             // gathered under the string, just over the skin
    { c: V(0, top - 0.025 * k, 0.0), rx: d.chest[0] * 0.93 + 0.011, rz: d.chest[1] * 0.95 + 0.013 },
    { c: V(0, sp.y, 0.002), rx: d.waist[0] + 0.016, rz: d.waist[1] + 0.018 },
    { c: V(0, pv.y - 0.03 * k, 0.006), rx: d.hips[0] + 0.02, rz: d.hips[1] + 0.02 },               // filling out over the hips
    seat,
  ];
  tuck(B, rig, rings, 0.009);
  const nr = lod >= 2 ? [rings[0], rings[2], rings[4]] : rings;
  const seg = L3(lod, 40, 16, 7);
  // folds: fine pleats under the string that open into a few soft folds falling over the hips (none at the seat ring,
  // which the legs continue)
  const pleat = (th, j) => (Math.abs(Math.sin(th * 13 + j * 0.35)) - 0.637);
  const fold = (th, j) => (Math.abs(Math.sin(th * 4.5 + 0.8 + j * 0.2)) - 0.637);
  const pA = [0.03, 0.065, 0.035, 0.012, 0], fA = [0, 0.01, 0.035, 0.03, 0];
  const bodyW = torsoW(rig, 0.05);
  // the body and the legs meet on the seat ring: both are shaded there with the ring's own (ellipse) normal, so the
  // junction leaves no line
  const seatN = (q, n) => {
    if (Math.abs(q.y - seat.c.y) > 0.002 || Math.abs(q.x) < 0.012) return n;
    return n.set(q.x / (seat.rx * seat.rx), 0.15 * n.y, (q.z - seat.c.z) / (seat.rz * seat.rz)).normalize();
  };
  const v0 = B.count;
  B.tube(nr, { seg, weights: bodyW,
    radial: lod === 0 ? (th, j) => 1 + pleat(th, j) * pA[j] + fold(th, j) * fA[j] : null,
    shade: lod <= 1 ? (th, j) => 1 - Math.max(0, -pleat(th, j)) * pA[j] * 4 - Math.max(0, -fold(th, j)) * fA[j] * 5 : null });
  // the legs: from the seat ring's half down to the knee — loose linen, folds spiralling a little
  for (const [s, sg] of [['l', -1], ['r', 1]]) {
    const th = R(rig, `thigh_${s}`), kn = R(rig, `shin_${s}`);
    const legW = (p) => {
      const u = clamp((th.y - p.y) / Math.max(0.05, th.y - kn.y));
      return normW([[rig.index.pelvis, 1.2 * (1 - smooth(0, 0.35, u))], [rig.index[`thigh_${s}`], 1], [rig.index[`shin_${s}`], 0.9 * smooth(0.82, 1.08, u)]]);
    };
    // the D: centred half-way out, half as wide as the seat ring; its outer side lies on the seat ring's ellipse, its
    // inner side is a flat wall at the midline (m: the radius multiplier per θ, θ = 0 toward +x)
    const D = (th0) => {
      const c = Math.cos(th0) * sg, sn = Math.sin(th0);
      const a = 0.25 * c * c + sn * sn, bq = 0.5 * c;
      const mE = (-bq + Math.sqrt(bq * bq + 3 * a)) / (2 * a);
      return c < -1e-3 ? Math.min(mE, -1 / c) : mE;
    };
    const yA = seat.c.y;
    // loose linen: the legs stay full to the knee (no tailored taper), hanging a little off the thigh behind
    const legRings = [
      { c: V(sg * seat.rx / 2, yA, seat.c.z), rx: seat.rx / 2, rz: seat.rz, dn: 1 },
      { c: V(sg * (seat.rx / 2 + 0.008 * k), yA - 0.045 * k, seat.c.z - 0.002), rx: seat.rx / 2 + 0.008 * k, rz: seat.rz * 0.92, dn: 0.55 },
      { c: V(th.x * 1.0, lerp(th.y, kn.y, 0.3), 0.004), rx: 0.097 * k, rz: 0.1 * k, dn: 0 },
      { c: V(th.x * 1.01, lerp(th.y, kn.y, 0.55), 0.002), rx: 0.094 * k, rz: 0.097 * k, dn: 0 },
      { c: V(kn.x * 1.02, lerp(th.y, kn.y, 0.8), -0.002), rx: 0.09 * k, rz: 0.093 * k, dn: 0 },
      { c: V(kn.x * 1.02, kn.y - 0.025 * k, -0.004), rx: 0.089 * k, rz: 0.091 * k, dn: 0 },
    ];
    const sel = lod >= 2 ? [0, 2, 5] : lod === 1 ? [0, 1, 2, 4, 5] : [0, 1, 2, 3, 4, 5];
    const lr = sel.map((i) => legRings[i]);
    const last = lr.length - 1;
    // folds: a few soft ones spiralling down, and drag folds from the crotch out toward the outer knee (deeper in the
    // upper leg, where the cloth is pulled between the legs)
    const lf = (t, j) => (Math.abs(Math.sin(t * 3 + j * 0.9 + sg)) - 0.637);
    const drag = (t, j) => Math.max(0, Math.cos(t * 2 - sg * 0.6 + j * 0.55)) ** 3 * (j >= 1 && j <= 3 ? 1 : 0.35);
    // an uneven hem: the cloth hangs a little lower behind and at the outside, with a soft wave
    const hemLift = (t) => (0.012 * Math.sin(t * 3 + 1.3 * sg) - 0.012 * Math.max(0, Math.sin(t)) - 0.008 * Math.max(0, sg * Math.cos(t))) * k;
    B.tube(lr, { seg: L3(lod, 24, 10, 5),
      weights: (p, j) => (j === 0 ? bodyW(p) : legW(p)),               // the first ring skinned as the seat it continues
      radial: (t, j) => {
        const dn = lr[j].dn, m = dn > 0 ? lerp(1, D(t), dn) : 1;
        return m * (lod === 0 && j > 1 ? 1 + 0.08 * lf(t, j) - 0.05 * drag(t, j) : 1);
      },
      lift: lod <= 1 ? (t, j) => (j === last ? hemLift(t) : 0) : null,
      shade: lod <= 1 ? (t, j) => 1 - (j > 1 ? 0.18 * Math.max(0, -lf(t, j)) + 0.16 * drag(t, j) : 0) - 0.14 * Math.max(0, -sg * Math.cos(t)) * smooth(0, 1, lr[j].dn) : null });
    if (lod <= 1) {
      const hm = lr[last];
      B.tube([{ ...hm, c: hm.c.clone() }, { ...hm, c: hm.c.clone().add(V(0, 0.04, 0)), rx: hm.rx * 0.95, rz: hm.rz * 0.95 }], { seg: L3(lod, 24, 10, 5), invert: true, weights: legW, shade: () => 0.55,
        lift: (t, j) => (j === 0 ? hemLift(t) : 0),
        radial: lod === 0 ? (t) => 1 + 0.08 * lf(t, last) - 0.05 * drag(t, last) : null });
    }
  }
  B.normalFix(v0, B.count, seatN);
  // the drawstring and its knot at the front (shnatzim)
  if (lod === 0) {
    B.set({ cls: CLS.FIX, pat: PAT.CORD, rough: 0.8, metal: 0, color: '#e8e2d2', grp: 0 });
    const r0 = rings[0], W = torsoW(rig, 0);
    const pts = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return V(Math.cos(a) * (r0.rx * 1.02 + 0.006), top - 0.002, Math.sin(a) * (r0.rz * 1.02 + 0.006)); });
    B.tube(limbRings(pts, pts.map(() => 0.0042)), { seg: 5, weights: W });
    const kn0 = V(0.01, top - 0.006, -r0.rz - 0.01);
    B.ellipsoid(kn0, [0.009, 0.007, 0.006], { nu: 7, nv: 4, weights: W });
    for (const x of [-0.004, 0.012]) B.ribbon([kn0.clone().add(V(x, -0.004, -0.002)), kn0.clone().add(V(x * 1.5, -0.07 * k, -0.012)), kn0.clone().add(V(x * 2, -0.13 * k, -0.016))], 0.006, { side: V(1, 0, 0), weights: W });
  }
}

/** the bather's linen sheet, wrapped round from the waist to mid-calf and tucked in at the front-left; it stands for
 *  the towel of "he came up and dried himself" (Tamid 1:1) — the immersion itself is without garments */
/** the prepared trunk meets the cloth girded round it: toward the cloth's top ring and below it the skin follows the cloth's rings,
 *  just inside them, so neither shows through the other and no gap stands round the waist */
function tuck(B, rig, rings, gap) {
  const [a, b] = B.prepTorso || [0, 0], arm = rig.names.map((n) => /^(uarm|farm|hand|clav)/.test(n)), k = rig.dims.H / 1.67, top = rings[0].c.y;
  // (the trunk has the arms on, and they hang past the cloth: what goes with an arm is left as it is)
  const armed = (v) => { let w = 0; for (let j = 0; j < 4; j++) if (arm[B.si[v * 4 + j]]) w += B.sw[v * 4 + j]; return w > 0.45; };
  for (let i = a; i < b; i++) {
    const x = B.pos[i * 3], y = B.pos[i * 3 + 1], z = B.pos[i * 3 + 2], t = 1 - smooth(top + 0.012 * k, top + 0.075 * k, y);
    if (t <= 0 || armed(i)) continue;
    let j = 0;
    while (j < rings.length - 2 && y < rings[j + 1].c.y) j++;
    const p = rings[j], q = rings[j + 1], u = clamp((p.c.y - y) / (p.c.y - q.c.y)), cz = lerp(p.c.z, q.c.z, u), zz = z - cz, g = gap + 0.022 * smooth(top + 0.006, top - 0.012, y);
    const m = 1 / Math.max(1e-6, Math.hypot(x / (lerp(p.rx, q.rx, u) - g), zz / (lerp(p.rz, q.rz, u) - g))), f = 1 + (m - 1) * t;
    B.pos[i * 3] = x * f; B.pos[i * 3 + 2] = cz + zz * f;
  }
  // (what lies wholly under the cloth is not drawn)
  const under = (v) => v >= a && v < b && B.pos[v * 3 + 1] < top - 0.006 && !armed(v);
  let n = 0;
  for (let i = 0; i < B.idx.length; i += 3) {
    if (under(B.idx[i]) && under(B.idx[i + 1]) && under(B.idx[i + 2])) continue;
    for (let j = 0; j < 3; j++) B.idx[n++] = B.idx[i + j];
  }
  B.idx.length = n;
}

export function bathWrap(B, rig, lod) {
  const k = rig.dims.H / 1.67;
  const hemY = R(rig, 'shin_r').y - 0.17 * k;
  B.set({ cls: CLS.GA, pat: PAT.LINEN, rough: 0.86, metal: 0, color: [1, 1, 1], grp: 0 });
  // wrapped snug (thick 0.008): a towel stands off the skin only by its own thickness, so the back's curve in the
  // immersion crouch does not lift its rolled top off the lower back
  const rings = garmentBody(B, rig, lod, hemY, { from: 'waist', folds: 0.06, nFolds: 9, flare: 0.045 * k, thick: 0.008, foldFrom: 'hips', seed: 3.7 });
  tuck(B, rig, rings, 0.007);
  if (lod <= 1) {
    // the tucked end: a vertical fold standing a little proud at the front-left, laid on the wrap's own drape (on plain
    // rings it cut in and out of the folds); and the rolled top edge, close round the waist
    const W = skirtW(rig, R(rig, 'thigh_r').y - 0.06 * k, hemY);
    const th0 = Math.PI * 1.32;
    const dr = rings.radial || (() => 1);
    B.grid(2, rings.length - 1, (i, j) => {
      const Rg = rings[j], t = th0 + (i / 2) * 0.22;
      const out = (dr(t, j) + 0.03 + 0.01 * Math.sin((i / 2) * Math.PI)) * 1.005;
      return { p: V(Math.cos(t) * Rg.rx * out, Rg.c.y, Rg.c.z + Math.sin(t) * Rg.rz * out), u: i * 0.05, v: -j * 0.1, w: (q) => (j === 0 ? torsoW(rig)(q) : W(q)), shade: 0.92 };
    }, { inside: (A) => V(0, A.y, 0) });
    const r0 = rings[0];
    B.tube(limbRings(Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * Math.PI * 2; return V(Math.cos(a) * (r0.rx + 0.002), r0.c.y + 0.003, r0.c.z + Math.sin(a) * (r0.rz + 0.002)); }), Array(33).fill(0.0075)), { seg: 6, weights: torsoW(rig) });
  }
  return hemY;
}

// --------------------------------------------------------------------------------------------- recipes
function withBody(B, rig, lod, fn) {
  if (lod <= 1) B.morph = bodyMorph(rig);
  fn();
  B.morph = null;
}

/** the priestly headgear in its mask group, and the hair shells shown in its place when it is lifted off (Yoma 25a) */
function headgear(B, rig, lod, H, fn, hairline) {
  B.headAt = [0, B.idx.length];       // (what the tzitz lies on)
  fn({ grp: GRP.HEADGEAR });
  if (lod <= 1) hair(B, rig, lod, H, { hairline, napeOnly: true, grp: GRP.BARE });
  if (lod === 0) hair(B, rig, lod, H, { hairline, shellsOnly: true, grp: GRP.BARE });
}

export const RECIPES = {
  kohen(B, rig, lod) {
    const H = head(B, rig, lod);
    hair(B, rig, lod, H, { hairline: 0.04, covered: true });   // kohanim kept their hair short (Taanit 17a)
    beard(B, rig, lod, H, { len: 0.04 });
    headgear(B, rig, lod, H, (o) => migbaat(B, rig, lod, H, o), 0.04);
    let hemY;
    withBody(B, rig, lod, () => { hemY = ketonet(B, rig, lod); avnet(B, rig, lod); });
    for (const s of ['l', 'r']) foot(B, rig, lod, s, { to: hemY + 0.1, hem: hemY });
  },
  kg_white(B, rig, lod) {
    const H = head(B, rig, lod);
    hair(B, rig, lod, H, { hairline: 0.04, covered: true });
    beard(B, rig, lod, H, { len: 0.05 });
    headgear(B, rig, lod, H, (o) => mitznefet(B, rig, lod, H, { cls: CLS.FIX, color: COL.linenKG, base: 0.05, ...o }), 0.04);
    let hemY;
    withBody(B, rig, lod, () => { hemY = ketonet(B, rig, lod, { cls: CLS.FIX, color: COL.linenKG }); avnet(B, rig, lod, { white: true }); });
    for (const s of ['l', 'r']) foot(B, rig, lod, s, { to: hemY + 0.1, hem: hemY });
  },
  kg_gold(B, rig, lod) {
    const H = head(B, rig, lod);
    hair(B, rig, lod, H, { hairline: 0.04, covered: !H.prep });        // (a strip of it shows between tzitz and mitznefet)
    beard(B, rig, lod, H, { len: 0.05 });
    headgear(B, rig, lod, H, (o) => { tzitz(B, rig, lod, H, o); mitznefet(B, rig, lod, H, { ...o, back: 0.24 }); }, 0.04);
    withBody(B, rig, lod, () => {
      ketonet(B, rig, lod, { noBody: true }); // only the sleeves show from under the sleeveless me'il
      meil(B, rig, lod);
      ephod(B, rig, lod);
      choshen(B, rig, lod);
    });
    for (const s of ['l', 'r']) foot(B, rig, lod, s, { to: R(rig, 'foot_r').y + 0.2 });
  },
  // an elder of the beit av in the four garments: the older rig, receding hairline, long grey beard
  kohen_elder(B, rig, lod) {
    const H = head(B, rig, lod);
    hair(B, rig, lod, H, { hairline: 0.07, covered: true });
    beard(B, rig, lod, H, { len: 0.1, volume: 0.004 });
    headgear(B, rig, lod, H, (o) => migbaat(B, rig, lod, H, o), 0.07);
    let hemY;
    withBody(B, rig, lod, () => { hemY = ketonet(B, rig, lod); avnet(B, rig, lod); });
    for (const s of ['l', 'r']) foot(B, rig, lod, s, { to: hemY + 0.1, hem: hemY });
  },
  // stripped to the michnasayim (Tamid 5:3): bare from the chest up, head bare, linen breeches to the knee, bare shins
  kohen_breeches(B, rig, lod) {
    const H = head(B, rig, lod, { neck: false });
    hair(B, rig, lod, H, { hairline: rig.dims.style === 'elder' ? 0.07 : 0.04 });
    beard(B, rig, lod, H, rig.dims.style === 'elder' ? { len: 0.1, volume: 0.004 } : { len: 0.04 });
    withBody(B, rig, lod, () => { bareTorso(B, rig, lod, 'waist', H); michnasayim(B, rig, lod); });
    for (const s of ['l', 'r']) { bareArm(B, rig, lod, s); foot(B, rig, lod, s, { to: R(rig, `shin_${s}`).y + 0.06 }); }
  },
  // the bather: a linen sheet wrapped from the waist to mid-calf (Tamid 1:1–2; Yoma 3:3)
  kohen_bathing(B, rig, lod) {
    const H = head(B, rig, lod, { neck: false });
    hair(B, rig, lod, H, { hairline: rig.dims.style === 'elder' ? 0.07 : 0.04 });
    beard(B, rig, lod, H, rig.dims.style === 'elder' ? { len: 0.1, volume: 0.004 } : { len: 0.04 });
    let hemY;
    // the skin ends under the wrap's rolled top (the belly's round would cross the wrap's folds below it), and the shins
    // only just above the hem (higher, the knees came out through the wrap as they bent in the immersion)
    withBody(B, rig, lod, () => { bareTorso(B, rig, lod, 'waist', H); hemY = bathWrap(B, rig, lod); });
    for (const s of ['l', 'r']) { bareArm(B, rig, lod, s); foot(B, rig, lod, s, { to: hemY + 0.05 }); }
  },
  levi(B, rig, lod) {
    const H = head(B, rig, lod);
    hair(B, rig, lod, H, { hairline: 0.05 });
    beard(B, rig, lod, H, { len: 0.035 });
    let hemY;
    withBody(B, rig, lod, () => {
      hemY = tunic(B, rig, lod, { hemY: R(rig, 'foot_r').y + 0.14 * rig.dims.H / 1.67, sleeve: 'wrist', pat: PAT.WOOL });
      belt(B, rig, lod, { thick: 0.008 });
      mantle(B, rig, lod, { hemY: R(rig, 'shin_r').y - 0.05 });
    });
    for (const s of ['l', 'r']) foot(B, rig, lod, s, { to: hemY + 0.12, hem: hemY });
  },
  israelite(B, rig, lod, cloth = null) {
    const H = head(B, rig, lod);
    hair(B, rig, lod, H, { hairline: 0.05, grp: GRP.HAIR });
    beard(B, rig, lod, H, { len: 0.045, grp: GRP.BEARD });
    shavenScalp(B, rig, lod, H, { hairline: 0.05 });
    shavenFace(B, rig, lod, H);
    headCloth(B, rig, lod, H, cloth || { grp: GRP.HEADCLOTH, short: true, open: 1.05, backY: R(rig, 'uarm_r').y - 0.08 });
    let hemY;
    withBody(B, rig, lod, () => {
      hemY = tunic(B, rig, lod, { hemY: R(rig, 'shin_r').y - 0.2 * rig.dims.H / 1.67 });
      belt(B, rig, lod, { thick: 0.008 });
      mantle(B, rig, lod, {});
    });
    for (const s of ['l', 'r']) foot(B, rig, lod, s, { to: hemY + 0.12, hem: hemY });
  },
  // the mourner and the one under a ban (Middot 2:2): an Israelite wrapped in the atifah (wrapDrape) (people-4-fix)
  mourner(B, rig, lod) { RECIPES.israelite(B, rig, lod, { grp: GRP.HEADCLOTH, wrap: true, open: 0.72 }); },
  nazir(B, rig, lod) {
    const H = head(B, rig, lod);
    hair(B, rig, lod, H, { hairline: 0.055, long: true, volume: 0.006, grp: GRP.HAIR });
    beard(B, rig, lod, H, { len: 0.085, volume: 0.004, grp: GRP.BEARD });
    shavenScalp(B, rig, lod, H, { hairline: 0.055 });
    shavenFace(B, rig, lod, H);
    let hemY;
    withBody(B, rig, lod, () => {
      hemY = tunic(B, rig, lod, { hemY: R(rig, 'shin_r').y - 0.2 * rig.dims.H / 1.67 });
      belt(B, rig, lod, { thick: 0.008 });
      mantle(B, rig, lod, {});
    });
    for (const s of ['l', 'r']) foot(B, rig, lod, s, { to: hemY + 0.12, hem: hemY });
  },
  // the metzora of Vayikra 13:45: the tunic rent at the breast, the hair let grow long and uncombed, the beard untrimmed
  // ("he may not cut his hair or wash his clothes all the days of his declaration" - Rambam Tumat Tzara'at 10:6); shaven
  // all over on his seventh day (Actor.setShaven('all'), Vayikra 14:9)
  metzora(B, rig, lod) {
    const H = head(B, rig, lod);
    hair(B, rig, lod, H, { hairline: 0.055, long: true, volume: 0.009, wild: 1.7, grp: GRP.HAIR });
    beard(B, rig, lod, H, { len: 0.1, volume: 0.007, grp: GRP.BEARD });
    shavenScalp(B, rig, lod, H, { hairline: 0.055 });
    shavenFace(B, rig, lod, H);
    let hemY;
    withBody(B, rig, lod, () => {
      hemY = tunic(B, rig, lod, { hemY: R(rig, 'shin_r').y - 0.2 * rig.dims.H / 1.67, rent: true, seed: 1.9 });
      belt(B, rig, lod, { thick: 0.008 });
      mantle(B, rig, lod, { gap: 0.5 });
    });
    for (const s of ['l', 'r']) foot(B, rig, lod, s, { to: hemY + 0.12, hem: hemY });
  },
  elder(B, rig, lod) {
    const H = head(B, rig, lod);
    hair(B, rig, lod, H, { hairline: 0.07 });
    beard(B, rig, lod, H, { len: 0.1, volume: 0.004 });
    headCloth(B, rig, lod, H, { grp: GRP.HEADCLOTH, cls: CLS.GB, open: 1.0 });
    let hemY;
    withBody(B, rig, lod, () => {
      hemY = tunic(B, rig, lod, { hemY: R(rig, 'foot_r').y + 0.1 * rig.dims.H / 1.67, sleeve: 'wrist', pat: PAT.WOOL });
      belt(B, rig, lod, { thick: 0.008 });
      mantle(B, rig, lod, { hemY: R(rig, 'shin_r').y - 0.12, gap: 0.42 });
    });
    for (const s of ['l', 'r']) foot(B, rig, lod, s, { to: hemY + 0.12, hem: hemY });
  },
  woman(B, rig, lod) {
    const H = head(B, rig, lod);
    if (!H.prep) hair(B, rig, lod, H, { hairline: 0.05, covered: true });   // (a married woman's hair is covered whole: Ketubot 7:6, 72a)
    let hemY;
    withBody(B, rig, lod, () => {
      hemY = tunic(B, rig, lod, { hemY: R(rig, 'foot_r').y + 0.05 * rig.dims.H / 1.67, sleeve: 'wrist', pat: PAT.WOOL, flare: 0.09, folds: 0.07, nFolds: 10, seed: 4.4 });
      belt(B, rig, lod, { thick: 0.008 });
      mantle(B, rig, lod, { hemY: R(rig, 'shin_r').y - 0.02, gap: 0.55, tzitzit: false, grp: 0, seed: 6.1 });
    });
    if (H.prep) usePart(B, 'kerchief', { color: lin('#e3d8c2') });      // under the veil (Rambam Ishut 24:12)
    headCloth(B, rig, lod, H, { cls: CLS.GB, open: 0.92, backY: R(rig, 'pelvis').y - 0.05 });
    for (const s of ['l', 'r']) foot(B, rig, lod, s, { to: hemY + 0.12, hem: hemY });
  },
  boy(B, rig, lod) { // levi_boy
    const H = head(B, rig, lod);
    hair(B, rig, lod, H, { hairline: 0.055 });
    let hemY;
    withBody(B, rig, lod, () => {
      hemY = tunic(B, rig, lod, { hemY: R(rig, 'shin_r').y - 0.12, sleeve: 'elbow', pat: PAT.WOOL });
      belt(B, rig, lod, { thick: 0.008 });
    });
    for (const s of ['l', 'r']) foot(B, rig, lod, s, { to: hemY + 0.12, hem: hemY });
  },
  child(B, rig, lod) {
    const H = head(B, rig, lod);
    hair(B, rig, lod, H, { hairline: 0.06, volume: 0.003 });
    let hemY;
    withBody(B, rig, lod, () => {
      hemY = tunic(B, rig, lod, { hemY: R(rig, 'shin_r').y + 0.02, sleeve: 'elbow' });
      belt(B, rig, lod, { thick: 0.008 });
    });
    for (const s of ['l', 'r']) foot(B, rig, lod, s, { to: hemY + 0.12, hem: hemY });
  },
};

/** lib: the parts of this LOD (prepared.js lib.level(lod)), or null */
export function buildHumanGeometry(key, rig, lod, lib = null) {
  const B = new MeshBuilder(rig);
  B.lib = lib;
  if (lod >= 2) B.maxInfluences = 2; // far crowd / silhouettes: half the skinning fetches
  const recipe = RECIPES[key];
  if (!recipe) throw new Error(`[people] no recipe ${key}`);
  recipe(B, rig, lod);
  if (B.mantleAt && B.clothAt) underCloth(B, rig, B.mantleAt, B.clothAt, lod);
  if (B.lining) setLining(B);
  return B.build();
}
