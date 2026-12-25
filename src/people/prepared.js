// Prepared parts of the figures: heads, hands, feet, hair, beards, garments and animals modelled offline
// (tools/bake/people, docs/decisions/people-prepared-assets.md), drawn in place of the procedural ones once they are loaded.
//
//   loadPrepared({ quality, renderer }) → Promise<lib | null>     the tier's levels and textures (null: keep today's figures)
//   lib.level(lod) → { name: part }                                the parts of a drawn LOD on this tier
//   usePart(B, name, o) → bool                                     appends a part to a MeshBuilder, fitted to its rig
//
// The recipes (human.js, animals.js) ask for a part where they would model one; without it they model it as before, so a file
// that fails to load, or a part not prepared yet, leaves the procedural shape. Rigs, clips, mask groups and batches are shared.
import { Box2, Vector2, Vector3, DataTexture, RGBAFormat, UnsignedByteType, Texture, SRGBColorSpace, NoColorSpace, LinearFilter, LinearMipmapLinearFilter, ClampToEdgeWrapping } from 'three';
import { getRig } from './rig.js';

// drawn LOD 0–3 → file level, by the tier's detail (core/quality.js detail: 0 low, 1 medium, 2 high and ultra). Levels a, b
// carry the smooth normals the normal maps are relative to; c–e their own.
export const LEVELS = [['c', 'd', 'e', 'f'], ['b', 'c', 'e', 'f'], ['a', 'c', 'e', 'f']];
const DIR = 'assets/people/';

const px = (r, g, b, a) => { const t = new DataTexture(new Uint8Array([r, g, b, a]), 1, 1, RGBAFormat, UnsignedByteType); t.needsUpdate = true; return t; };
/** the figures' shared atlases, neutral until the files are there: colour ratio + hair cover; normal + roughness; cloth normal + shade */
export const PREP_TEX = { col: { value: px(128, 128, 128, 0) }, nrm: { value: px(128, 128, 140, 255) }, cloth: { value: px(128, 128, 255, 255) } };

const url = (f) => new URL(`${import.meta.env?.BASE_URL || './'}${DIR}${f}`, document.baseURI).href;

async function inflate(buf) {
  // (a server may already have undone the gzip as a transfer encoding)
  const h = new Uint8Array(buf, 0, 2);
  if (h[0] !== 0x1f || h[1] !== 0x8b) return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** undo pack.mjs `planes`: per component, zigzag steps from the vertex before (two byte planes for 16 bits) */
function unplane(u8, off, n, comps, bytes) {
  const r = bytes === 2 ? new Uint16Array(n * comps) : new Uint8Array(n * comps), mask = bytes === 2 ? 0xffff : 0xff;
  let o = off;
  for (let c = 0; c < comps; c++) {
    let a = 0;
    const lo = bytes === 2 ? o + n : o;
    for (let i = 0; i < n; i++) {
      const z = bytes === 2 ? (u8[o + i] << 8) | u8[lo + i] : u8[o + i];
      a = (a + ((z >> 1) ^ -(z & 1))) & mask;
      r[i * comps + c] = a;
    }
    o += n * bytes;
  }
  return r;
}
function floats(q, comps, lo, sp) {
  const r = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) { const c = i % comps; r[i] = lo[c] + q[i] / 65535 * sp[c]; }
  return r;
}

export function parseParts(buf) {
  const n = new DataView(buf).getUint32(0, true), u8 = new Uint8Array(buf, 4 + n);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const out = {};
  for (const [name, h] of Object.entries(head.parts)) {
    const oc = unplane(u8, h.nr, h.n, 2, 2), nr = new Float32Array(h.n * 3);
    for (let i = 0; i < h.n; i++) {
      let x = oc[i * 2] / 65535 * 2 - 1, y = oc[i * 2 + 1] / 65535 * 2 - 1;
      const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(t)) * (y >= 0 ? 1 : -1); }
      const l = 1 / Math.hypot(x, y, z);
      nr[i * 3] = x * l; nr[i * 3 + 1] = y * l; nr[i * 3 + 2] = z * l;
    }
    const ix = new Uint16Array(h.i);
    for (let i = 0, next = 0; i < h.i; i++) { ix[i] = next - ((u8[h.ix + i] << 8) | u8[h.ix + h.i + i]); if (ix[i] === next) next++; }
    out[name] = {
      n: h.n, cls: h.cls, pat: h.pat, rough: h.rough, grp: h.grp, rig: h.rig || 'man', flat: !!h.flat, shut: !!h.shut, ix, nr,
      p: floats(unplane(u8, h.p[0], h.n, 3, 2), 3, h.p[1], h.p[2]), uv: floats(unplane(u8, h.uv[0], h.n, 2, 2), 2, h.uv[1], h.uv[2]),
      bi: unplane(u8, h.bi, h.n, 4, 1), bw: unplane(u8, h.bw, h.n, 4, 1),
      corners: h.corners || null, hem: h.hem || null, mo: h.mo ? floats(unplane(u8, h.mo[0], h.n, 4, 2), 4, h.mo[1], h.mo[2]) : null, ed: h.ed != null ? unplane(u8, h.ed, h.n, 1, 1) : null, cl: h.cl != null ? unplane(u8, h.cl, h.n, 3, 1) : null,
    };
  }
  return out;
}

async function get(u) {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`${u.split('/').pop()}: ${r.status}`);
  return r;
}
/** the parts in the file at `u` */
export const readLevel = (u) => get(u).then((r) => r.arrayBuffer()).then(inflate).then(parseParts);

const texs = new Map();
function texture(name, srgb) {
  if (texs.has(name)) return texs.get(name);
  const p = get(url(`${name}.webp`)).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((im) => {
    const t = new Texture(im);
    t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    t.flipY = false;                                    // (the files' first row is v = 0)
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
    t.needsUpdate = true;
    t.name = `people:${name}`;
    return t;
  });
  texs.set(name, p);
  p.catch(() => texs.delete(name));
  return p;
}

/** the marked places along the hem of part `name`, on this rig */
export function hemOf(B, name) {
  const P = B.lib[name], src = getRig(P.rig), k = B.rig.dims.H / src.dims.H, a = src.rest[src.index.pelvis], q = B.rig.rest[B.rig.index.pelvis];
  return P.hem.map(([x, y, z]) => new Vector3(q.x + (x - a.x) * k, q.y + (y - a.y) * k, q.z + (z - a.z) * k));
}

/** `shop`: the worker that reads the parts (workshop.js); without it, or if it fails, they are read here */
export async function loadPrepared({ quality, renderer = null, shop = null }) {
  const d = Math.max(0, Math.min(2, quality?.detail ?? 1)), lv = LEVELS[d], size = d ? 2 : 1;
  const need = [...new Set(lv)];
  const level = (l) => { const u = url(`people-${l}.bin`); return shop ? shop.read(l, u).catch(() => readLevel(u)) : readLevel(u); };
  const [col, cloth, nrm, ...parts] = await Promise.all([texture(`skin-col-${size}k`, true), texture(`cloth-${size}k`, false), d ? texture(`skin-nrm-${size}k`, false) : null, ...need.map(level)]);
  const byLevel = Object.fromEntries(need.map((l, i) => [l, parts[i]]));
  for (const t of [col, cloth, nrm]) if (t) { t.anisotropy = Math.min(4, quality?.anisotropy || 1); }
  const upload = [[PREP_TEX.col, col], [PREP_TEX.cloth, cloth], [PREP_TEX.nrm, nrm]].filter(([, t]) => t);
  return {
    detail: d,
    level: (lod) => byLevel[lv[Math.min(3, lod)]],
    file: (lod) => lv[Math.min(3, lod)],
    /** hands the textures to the materials, a strip of one a call, so no frame uploads them all: true when done */
    uploadStep() {
      const u = upload[0];
      if (!u) return true;
      if (renderer?.copyTextureToTexture && !strip(renderer, u[1])) return false;
      upload.shift();
      u[0].value = u[1];
      return !upload.length;
    },
  };
}

const STRIP = 256, _from = new Box2(), _to = new Vector2();
/** the next STRIP rows of `t` to the graphics card (a 2048² picture in one go held the page up to 70 ms): true when all are there */
function strip(renderer, t) {
  const h = t.image.height, y = t.userData.rows || 0;
  if (y >= h) return true;
  if (!y) { t.source.dataReady = false; renderer.initTexture(t); t.source.dataReady = true; t.userData.from = new Texture(t.image); }      // (its place alone)
  t.generateMipmaps = y + STRIP >= h;                 // (the smaller sizes once, at the end)
  _from.min.set(0, y); _from.max.set(t.image.width, Math.min(h, y + STRIP)); _to.set(0, y);
  renderer.copyTextureToTexture(t.userData.from, t, _from, _to);
  t.userData.rows = y + STRIP;
  if (y + STRIP < h) return false;
  t.userData.from = null;
  return true;
}

/**
 * Append part `name` of the builder's library to B, fitted to B.rig: every vertex goes with its bones from the rest pose of the
 * rig it was made on to this rig's (each bone moved to its joint and scaled by the figures' heights), so one hand serves all.
 *   o.side 'l' | 'r': the parts are made for the left side; 'r' mirrors them.   o.grp: mask group.   o.cls / o.color / o.pat / o.rough
 *   o.keep(x, y, z, arm): only the triangles that pass (their centres, in the part's own rest space; arm 0…1 how far the arms carry them)    o.scale: extra scale
 *   o.below: only the triangles under that height on this rig
 *   o.shade(x, y, z)    o.girth: cloth over the trunk is widened or narrowed to this rig's chest, waist and hips
 *   o.weigh(p) → [[bone, weight], …]: its own weights, from the place
 *   o.hemY: the skirt (below the hips) is lengthened or shortened to end there
 */
export function usePart(B, name, o = {}) {
  const P = B.lib?.[name];
  if (!P) return false;
  const rig = B.rig, src = getRig(P.rig), k = (o.scale ?? 1) * (rig.dims.type === src.dims.type ? 1 : rig.dims.H / src.dims.H);
  const mir = o.side === 'r', same = rig === src && k === 1;
  const kh = o.headScale ?? (src.dims.headS ? rig.dims.headS / src.dims.headS : k), hb = src.index.head, map = [], ks = [];
  for (let b = 0; b < src.n; b++) {
    const nm = src.names[b];
    map[b] = rig.index[mir ? nm.replace(/_l$/, '_#').replace(/_r$/, '_l').replace(/_#$/, '_r') : nm] ?? 0;
    ks[b] = b === hb || nm === 'jaw' ? kh : k;
  }
  // o.keep: the triangles whose centre passes, and their vertices. o.below: those whose centre, on this rig, is under that height
  // (a child's elbow is lower than an adult's scaled down)
  let use = null, ix = P.ix;
  const fitY = (i) => {
    if (same) return P.p[i * 3 + 1];
    let Y = 0;
    for (let j = 0; j < 4; j++) { const w = P.bw[i * 4 + j] / 255, b = P.bi[i * 4 + j]; if (w) Y += w * (rig.rest[map[b]].y + (P.p[i * 3 + 1] - src.rest[b].y) * ks[b]); }
    return Y;
  };
  if (o.keep || o.below < Infinity) {
    use = new Int32Array(P.n).fill(-1);
    const t = [];
    for (let i = 0; i < P.ix.length; i += 3) {
      const a = P.ix[i], b = P.ix[i + 1], d = P.ix[i + 2], m = (j) => (P.p[a * 3 + j] + P.p[b * 3 + j] + P.p[d * 3 + j]) / 3;
      if (o.below < Infinity ? (fitY(a) + fitY(b) + fitY(d)) / 3 < o.below : o.keep(m(0), m(1), m(2), armShare(P, src, a))) { t.push(a, b, d); use[a] = use[b] = use[d] = 0; }
    }
    ix = t;
  }
  const cls = o.cls ?? P.cls, pat = o.pat ?? P.pat, rough = o.rough ?? P.rough, code = cls + 8 * (o.grp ?? P.grp ?? 0), c = o.color || null;
  const from = B.count, nr = [];
  const girth = o.girth && !same ? trunk(rig, src, k) : null;
  if ((P.mo || B.morph) && !B.mo) B.mo = new Array(from * 4).fill(0);
  let at = from;
  for (let i = 0; i < P.n; i++) {
    if (use) { if (use[i] < 0) continue; use[i] = at; }
    at++;
    const sx = mir ? -1 : 1;
    let x = P.p[i * 3], y = P.p[i * 3 + 1], z = P.p[i * 3 + 2];
    if (!same) {
      let X = 0, Y = 0, Z = 0;
      for (let j = 0; j < 4; j++) {
        const w = P.bw[i * 4 + j] / 255;
        if (!w) continue;
        const b = P.bi[i * 4 + j], a = src.rest[b], q = rig.rest[map[b]], m = ks[b];
        X += w * (sx * q.x + (x - a.x) * m); Y += w * (q.y + (y - a.y) * m); Z += w * (q.z + (z - a.z) * m);
      }
      x = X; y = Y; z = Z;
      if (girth) { const g = girth(P, i, y); x *= g[0]; z *= g[1]; }
    }
    B.pos.push(x * sx, y, z);
    B.uv.push(P.uv[i * 2], P.uv[i * 2 + 1]);
    const s = o.shade ? o.shade(x, y, z) : 1;
    let r = s, g = s, bl = s;
    if (P.cl) { r *= 2 * (P.cl[i * 3] / 255) ** 2; g *= 2 * (P.cl[i * 3 + 1] / 255) ** 2; bl *= 2 * (P.cl[i * 3 + 2] / 255) ** 2; }
    if (c) { r *= c[0]; g *= c[1]; bl *= c[2]; }
    B.col.push(r, g, bl);
    // the second channel: hair and the garments' inner faces how near the edge / how dark (0.05…0.95); + 1 where the normal map counts
    B.mat.push(rough, pat < 41 ? 0 : 0.05 + (P.ed ? P.ed[i] * 0.9 / 255 : 0) + (P.flat ? 0 : 1), pat, code);
    B.si.push(map[P.bi[i * 4]], map[P.bi[i * 4 + 1]], map[P.bi[i * 4 + 2]], map[P.bi[i * 4 + 3]]);
    B.sw.push(P.bw[i * 4] / 255, P.bw[i * 4 + 1] / 255, P.bw[i * 4 + 2] / 255, P.bw[i * 4 + 3] / 255);
    if (B.mo) { if (P.mo) B.mo.push(P.mo[i * 4] * sx, P.mo[i * 4 + 1], P.mo[i * 4 + 2], P.mo[i * 4 + 3]); else B.mo.push(0, 0, 0, B.morph ? swell(B, x * sx, y, z, P.nr[i * 3] * sx, P.nr[i * 3 + 2]) * (1 - armShare(P, src, i)) : 0); }
    nr.push(P.nr[i * 3] * sx, P.nr[i * 3 + 1], P.nr[i * 3 + 2]);
  }
  for (let i = 0; i < ix.length; i += 3) {
    const a = use ? use[ix[i]] : ix[i] + from, b = use ? use[ix[i + 1]] : ix[i + 1] + from, d = use ? use[ix[i + 2]] : ix[i + 2] + from;
    if (mir) B.idx.push(a, d, b); else B.idx.push(a, b, d);
  }
  B.normals(from, nr);
  if (o.hemY != null) {
    let low = Infinity;
    for (let i = from; i < B.count; i++) low = Math.min(low, B.pos[i * 3 + 1]);
    const y0 = rig.rest[rig.index.thigh_r].y - 0.06 * rig.dims.H / 1.67, f = (y0 - o.hemY) / (y0 - low);
    for (let i = from; i < B.count; i++) if (B.pos[i * 3 + 1] < y0) B.pos[i * 3 + 1] = y0 - (y0 - B.pos[i * 3 + 1]) * f;
  }
  if (o.weigh) {
    const q = new Vector3();
    for (let i = from; i < B.count; i++) {
      const w = o.weigh(q.fromArray(B.pos, i * 3), i - from).slice(0, 4);
      for (let j = 0; j < 4; j++) { B.si[i * 4 + j] = w[j]?.[0] ?? 0; B.sw[i * 4 + j] = w[j]?.[1] ?? 0; }
    }
  }
  return true;
}

/**
 * How far a part without fullness of its own (mantle, me'il, bare trunk) goes out along its normal on a stout figure: as far as
 * the body under it does there (human.js bodyMorph, read just over the skin: it fades out to the sides), and by the way the
 * normal faces, so that a fold's flank and the cloth's inner face go with the body too.
 */
const _s = new Vector3();
function swell(B, x, y, z, nx, nz) {
  const d = B.rig.dims, r = Math.hypot(x / (d.hips[0] * 1.08), z / (d.hips[1] * 1.15)), f = Math.min(1, 1.1 / Math.max(r, 1e-6)), l = Math.hypot(x, z) || 1;
  const m = B.morph(_s.set(x * f, y, z * f))[3], c = (nx * x + nz * z) / l;
  return m * Math.max(-1, Math.min(1, c / 0.7));
}

/** how much of a vertex goes with an arm (0…1) */
const ARM = /^(uarm|farm|hand|clav)/;
function armShare(P, src, i) { let a = 0; for (let j = 0; j < 4; j++) if (ARM.test(src.names[P.bi[i * 4 + j]])) a += P.bw[i * 4 + j] / 255; return a; }

/** how much wider than the scaled source a rig's trunk is, by height; the sleeves (arm bones) keep their size */
function trunk(rig, src, k) {
  const y = (n) => rig.rest[rig.index[n]].y, lv = [['chest', y('chest')], ['waist', y('spine')], ['hips', y('pelvis')]];
  const r = lv.map(([n, h]) => [h, rig.dims[n][0] / (src.dims[n][0] * k), rig.dims[n][1] / (src.dims[n][1] * k)]);
  const arm = src.names.map((n) => ARM.test(n)), g = [1, 1];
  return (P, i, h) => {
    let a = 0;
    for (let j = 0; j < 4; j++) if (arm[P.bi[i * 4 + j]]) a += P.bw[i * 4 + j] / 255;
    let q = r[0], t = 0, n = r[0];
    if (h < r[2][0]) q = n = r[2]; else if (h < r[0][0]) { const m = h < r[1][0] ? 1 : 0; q = r[m]; n = r[m + 1]; t = (q[0] - h) / (q[0] - n[0]); }
    for (let c = 0; c < 2; c++) g[c] = 1 + (q[c + 1] + (n[c + 1] - q[c + 1]) * t - 1) * (1 - a);
    return g;
  };
}

// the pieces each animal is put together from: [part prefix, the pieces it leaves out]. The ram is the lamb's shape carried to
// the ram's rig with its own horns; the ewe lamb is polled; the she-goat's horns are shorter
const BEASTS = {
  lamb: [['lamb', /udder/]], ewe: [['lamb', /horn|scrotum/]], ram: [['lamb', /udder|horn/], ['ram', null]],
  goat: [['goat', /udder/]], she_goat: [['goat', /horn|scrotum/], ['shegoat', null]], bull: [['bull', null]],
  pigeon: [['pigeon', null]], turtledove: [['turtledove', null]],
};
/** the parts of a prepared animal; false when the library lacks one of its groups */
export function useBeast(B, kind, each = null) {   // each(name, from): after a part's vertices from `from` on were added
  const sets = BEASTS[kind], names = Object.keys(B.lib || {});
  if (!sets?.every(([p]) => names.some((n) => n.startsWith(`${p}_`)))) return false;
  for (const [p, not] of sets) for (const n of names) if (n.startsWith(`${p}_`) && !not?.test(n)) { const from = B.count; usePart(B, n); each?.(n, from); }
  return true;
}
