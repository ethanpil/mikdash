// What the vessels hold, and what leaves them (docs/decisions/actions-real.md).
//
// A prop is named with its contents, wherever a prop name is given (Actor.setProp / setProps, spawnProp, the scripts):
//   'mizrak_silver:blood/0.8'                    held, four fifths full
//   'mizrak_silver:blood/0.8>0.4'                emptied from 0.8 to 0.4 over the release of the pose it is held in (RELEASE)
//   'mizrak_silver:blood/0.8>0.4@247.1,336,19'   … and what leaves it lands at that site point (amot)
// The part before ':' is the prop (its geometry, grips and poses); no contents = an empty vessel.
//
// The surface in the vessel is one small mesh per substance, placed on the CPU: a liquid lies level in the world however
// the vessel tips (the plane cut by the vessel's inner profile, held under the lowest point of the rim), grain and coals
// lie as a heap across it. What is poured, thrown or sprinkled is a row of drops on their ballistic path from the rim to
// where they land. Both draw with the props' own programs (no new program), one instanced batch a substance, and are pure
// functions of the pose's phase, so a jump of the clock shows the same moment.
import { Vector3, Matrix4 } from 'three';
import { PAT } from './builder.js';
import { m2w } from '../core/units.js';

const V = (x, y, z) => new Vector3(x, y, z);
const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------- substances
// liquid: lies level; else a heap (h: its crown over its radius). drop: radius (m) of a stream's or a throw's drops; n:
// how many draw one pour
export const CONTENTS = {
  blood: { liquid: true, color: '#5c0b0a', rough: 0.28, drop: 0.0062, n: 34 },
  wine: { liquid: true, color: '#43101c', rough: 0.05, drop: 0.0052, n: 34 },
  water: { liquid: true, color: '#8fa5ad', rough: 0.03, drop: 0.0052, n: 34 },
  oil: { liquid: true, color: '#a5822c', rough: 0.05, drop: 0.0036, n: 30 },
  incense: { h: 0.42, color: '#6e4a2c', rough: 0.96, drop: 0.0036, n: 40 },
  levonah: { h: 0.4, color: '#ead9ae', rough: 0.72, drop: 0.0046, n: 26 },   // tears of frankincense (Vayikra 24:7)
  flour: { h: 0.3, color: '#f1ebdf', rough: 0.97, drop: 0.0046, n: 40 },
  salt: { h: 0.25, color: '#efede6', rough: 0.5, drop: 0.0024, n: 34 },
  ash: { h: 0.3, color: '#a49d92', rough: 0.98, drop: 0.0075, n: 40 },
  coals: { h: 0.34, color: '#241d1a', rough: 0.95, drop: 0.013, n: 30 },
  meat: { h: 0.4, color: '#7a4a34', rough: 0.7, drop: 0.012, n: 12 },      // cooked, in pieces
  coins: { h: 0.2, color: '#c9ccd0', rough: 0.3, drop: 0.009, n: 16 },
};

// ---------------------------------------------------------------------------------------------- names
// vessels that are never carried about for nothing: what they hold when the name does not say (':none' = empty)
const USUAL = { wine_jug: 'wine/0.85', cup_gold: 'water/0.85' };
const _parsed = new Map();
/** 'name:content/from>to@X,Y,Z' → { name, content, f0, f1, to (world Vector3 | null), str }; cached */
export function parseProp(str) {
  let p = _parsed.get(str);
  if (p) return p;
  const i = str.indexOf(':');
  p = { str, name: i < 0 ? str : str.slice(0, i), content: null, f0: 0, f1: 0, to: null };
  const what = i >= 0 ? str.slice(i + 1) : USUAL[str];
  if (what && what !== 'none') {
    const m = /^([a-z_]+)(?:\/([\d.]+)(?:>([\d.]+))?)?(?:@(.+))?$/.exec(what);
    if (!m || !CONTENTS[m[1]]) console.warn(`[people] prop contents not understood: "${str}"`);
    else {
      p.content = m[1];
      p.f0 = m[2] === undefined ? 0.8 : +m[2];
      p.f1 = m[3] === undefined ? p.f0 : +m[3];
      if (m[4]) { const q = m[4].split(',').map(Number); p.to = m2w(q[0], q[1], q[2]); }
    }
  }
  _parsed.set(str, p);
  return p;
}
/** the prop's own name, without its contents */
export const baseProp = (str) => { if (!str) return str; const i = str.indexOf(':'); return i < 0 ? str : str.slice(0, i); };
/** a prop string with a landing point (site amot) */
export const landing = (str, X, Y, Z) => `${str}@${X.toFixed(2)},${Y.toFixed(2)},${Z.toFixed(2)}`;

/** the props the contents draw with ('_' names are internal: not in PROP_NAMES) */
export function contentProps(S, sg) {
  const out = {};
  const grips = { free: { rot: new Matrix4(), pos: [0, 0, 0] } };
  for (const [k, c] of Object.entries(CONTENTS)) {
    // (blood is duller than water, wine or oil: the LIQUID pattern's mirror showed the sky in it, not its colour)
    const mat = (B, extra = {}) => S(B, c.liquid ? 'liquid' : k === 'salt' ? 'salt' : k === 'coins' ? 'silver' : 'flour', { color: c.color, rough: c.rough, ...(k === 'blood' ? { pat: PAT.NONE } : {}), ...extra });
    out[`_s_${k}`] = { grips, cache: true, build(B, lod) { mat(B); if (c.liquid) pool(B, sg(lod, 24, 12)); else if (k === 'coals') coalHeap(B, lod, S); else heap(B, lod, k); } };
    out[`_d_${k}`] = { grips, cache: true, build(B, lod) {
      if (k === 'coals') S(B, 'flour', { color: '#d8481a', rough: 0.9, pat: PAT.EMBER }); else mat(B, k === 'coins' ? {} : { pat: c.liquid ? PAT.NONE : PAT.FLOUR });
      B.ellipsoid(V(0, 0, 0), [1, 1, 1], { nu: sg(lod, 8, 5), nv: sg(lod, 6, 4), bone: 0 });
    } };
  }
  return out;
}
/** what is left where a liquid landed: a splash on a wall (its plane x–y, facing +z) or on a floor (x–z, facing up) */
export function markProps(S) {
  const out = {};
  const grips = { free: { rot: new Matrix4(), pos: [0, 0, 0] } };
  for (const k of ['blood', 'wine', 'water']) for (const at of ['wall', 'floor']) {
    out[`_mark_${k}_${at}`] = { grips, cache: true, build(B, lod) { S(B, 'liquid', { color: k === 'blood' ? '#6a1a14' : CONTENTS[k].color, rough: 0.5, pat: PAT.NONE }); splash(B, at === 'wall', lod); } };
  }
  // what one finger leaves: a dab on a horn; and seven drops from it, close together, on the golden altar's top
  for (const [k, wall, s] of [['_mark_blood_dab', true, 0.16], ['_mark_blood_drops', false, 0.42]]) out[k] = { grips, cache: true, build(B, lod) { S(B, 'liquid', { color: '#6a1a14', rough: 0.5, pat: PAT.NONE }); splash(B, wall, lod, s); } };
  return out;
}

/** a liquid's surface: the unit disc facing up */
function pool(B, seg) {
  B.grid(seg, 3, (i, j) => {
    const th = (i / seg) * TAU, r = [0, 0.6, 0.94, 1][j];
    return { p: V(Math.cos(th) * r, 0, Math.sin(th) * r), u: Math.cos(th) * r * 0.1, v: Math.sin(th) * r * 0.1, w: 0 };
  }, { wrap: true, inside: V(0, -1, 0) });
}
const rnd = (i, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7 + 7.3) * 43758.5453; return s - Math.floor(s); };
/** a heap on the unit disc, its crown at y = 1 */
function heap(B, lod, k) {
  const nu = lod ? 12 : 22, nv = lod ? 4 : 7;
  const loose = k === 'ash' || k === 'incense', rough = k === 'incense' || k === 'levonah' ? 0.16 : k === 'ash' ? 0.14 : 0.09;
  B.grid(nu, nv, (i, j) => {
    const th = (i / nu) * TAU, r = j / nv;
    const e = loose ? 1 - 0.09 * r * r * (0.5 + 0.28 * Math.sin(3 * th + 1) + 0.22 * Math.sin(7 * th)) : 1;   // (not a coin's edge)
    const b = 1 + rough * (Math.sin(3 * th + 5 * r) + Math.sin(7 * th - 9 * r + 1.3) * 0.6) * (r > 0.01 ? 1 : 0);
    return { p: V(Math.cos(th) * r * e, j === nv ? -0.05 : (1 - r * r) ** 0.85 * b, Math.sin(th) * r * e), u: Math.cos(th) * r * 0.1, v: Math.sin(th) * r * 0.1, w: 0, shade: 1 - 0.12 * rnd(i % nu, j) };
  }, { wrap: true, inside: V(0, -1, 0) });
}
/** live coals: lumps over a bed, black-grey outside, glowing between (Tamid 5:5) */
function coalHeap(B, lod, S) {
  // what they lie on: the ash they shed, spread to an uneven edge; the glow is seen in the gaps between the lumps only (a
  // glowing disc with a clean edge read as a plate hanging over the altar's top)
  const nu = lod ? 11 : 22, edge = (th) => 1 + 0.045 * Math.sin(3 * th + 0.7) + 0.035 * Math.sin(5 * th + 2.1) + 0.03 * Math.sin(8 * th);
  S(B, 'flour', { color: '#4a423c', rough: 0.98, pat: PAT.NONE });
  B.grid(nu, 3, (i, j) => { const th = (i / nu) * TAU, r = [0.6, 0.86, 0.97, 1.03][j] * (j ? edge(th) : 1); return { p: V(Math.cos(th) * r, [0.42, 0.24, 0.07, -0.03][j], Math.sin(th) * r), u: r * 0.1, v: th * 0.1, w: 0, shade: [0.5, 0.6, 0.95, 0.8][j] * (0.85 + 0.3 * rnd(i % nu, j)) }; }, { wrap: true, inside: V(0, -1, 0) });
  S(B, 'flour', { color: '#d0480f', rough: 0.95, pat: PAT.EMBER });
  B.ellipsoid(V(0, 0, 0), [0.84, 0.6, 0.84], { nu: lod ? 10 : 16, nv: 4, bone: 0, lat: [0, 0.45], shade: (q) => 1 - 0.75 * Math.min(1, Math.hypot(q.x, q.z) / 0.84) ** 2 });
  const n = lod ? 20 : 46;
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt((i + 0.5) / n) * 0.9, th = i * 2.39996, s = 0.105 + 0.08 * rnd(i, 1), hot = rnd(i, 2) > 0.76, y = 0.62 * Math.sqrt(1 - r * r);
    // a lump's own glow dies toward its top, where the ash has formed
    S(B, 'flour', hot ? { color: '#e27a34', rough: 0.95, pat: PAT.EMBER } : { color: ['#6f6862', '#1d1715', '#2b221e', '#453a34'][Math.floor(rnd(i, 3) * 4)], rough: 0.97, pat: PAT.NONE });
    const turn = new Matrix4().makeRotationY(6.28 * rnd(i, 7));
    B.ellipsoid(V(Math.cos(th) * r, Math.max(0.1, y), Math.sin(th) * r), [s * (0.8 + 0.6 * rnd(i, 4)), s * 2.1 * (0.7 + 0.5 * rnd(i, 5)), s * (0.75 + 0.5 * rnd(i, 6))],
      { nu: lod ? 5 : 6, nv: lod ? 3 : 4, bone: 0, xf: turn, shade: hot ? (q) => (q.y > 0 ? 0.35 : 1) : null });
  }
}
const SPLASH = 0.36;   // m to the splash's unit
/** what a cast leaves: a thin spread of drops, close in the middle and scattered about it; on a wall a few of them have run */
function splash(B, wall, lod, scale = 1) {
  const put3 = (x, y, h) => (wall ? V(x, y, h) : V(x, h, -y));
  const blob = (cx, cy, r, seg, k, sy = 1) => B.grid(seg, 1, (i, j) => {
    const th = (i / seg) * TAU, w = 1 + 0.2 * Math.sin(2 * th + k) + 0.16 * Math.sin(3 * th + 2.1 * k) + 0.1 * Math.sin(5 * th + k * 3.3);
    const q = (j || 0.03) * r * w;
    return { p: put3(cx + Math.cos(th) * q, cy + Math.sin(th) * q * sy, 0.0008), u: Math.cos(th) * q, v: Math.sin(th) * q, w: 0 };
  }, { wrap: true, inside: wall ? V(cx, cy, -1) : V(cx, -1, -cy) });
  const n = Math.round((lod ? 26 : 110) * Math.min(1, scale * 0.8 + 0.2)), W = (wall ? 0.13 : 0.1) * scale;
  for (let i = 0; i < n; i++) {
    const a = rnd(i, 1) * TAU, d = W * Math.pow(rnd(i, 2), 0.8) * (i % 5 ? 1 : 1.7), core = 1 - Math.min(1, d / W);
    const r = (0.0035 + 0.02 * core * rnd(i, 3) + 0.006 * rnd(i, 4)) * (lod ? 1.7 : 1) * Math.sqrt(scale);
    blob(Math.cos(a) * d * 1.15, Math.sin(a) * d * 0.85, r, lod ? 5 : 9, i, 1 + 0.5 * rnd(i, 5));
  }
  if (wall && scale === 1) for (let i = 0; i < (lod ? 2 : 5); i++) {
    const x = (i - 2) * 0.034 + 0.02 * rnd(i, 5), y = -0.02 - 0.04 * rnd(i, 8), L = 0.05 + 0.15 * rnd(i, 6), w = 0.0018 + 0.0014 * rnd(i, 7);
    B.grid(1, 4, (a, b) => ({ p: put3(x + (a - 0.5) * 2 * w * (b === 4 ? 1.5 : 1 - 0.1 * b) + 0.002 * Math.sin(b * 2 + i), y - (L * b) / 4, 0.0009), u: a * w, v: b * 0.1, w: 0 }), { inside: V(x, y, -1) });
  }
}

// ---------------------------------------------------------------------------------------------- the vessels' insides
// inside: the inner profile [radius, height] bottom → rim in the prop's own frame (m); at: the axis' offset; sx, sz: a
// rectangular pan's half widths over its profile (its front wall is lower: spill). props.js adds the pans and the measure,
// whose sizes follow the amah.
export const FLASK_NECK = 0.159;   // the golden flask (3 log): where the fist holds its neck, m over its base (props.js, sukkot-clips.js)
export const INSIDE = {
  mizrak_gold: { inside: [[0.004, 0.005], [0.028, 0.016], [0.064, 0.044], [0.094, 0.085], [0.107, 0.112], [0.112, 0.119]] },
  bowl: { inside: [[0.05, 0.004], [0.086, 0.031], [0.096, 0.06], [0.099, 0.064]] },
  cup_gold: { inside: [[0.02, 0.041], [0.045, 0.07], [0.05, 0.1], [0.051, 0.103]] },
  wine_jug: { inside: [[0.046, 0.004], [0.071, 0.05], [0.066, 0.12], [0.036, 0.17], [0.03, 0.2], [0.037, 0.214]] },
  kuz: { inside: [[0.046, 0.004], [0.066, 0.04], [0.068, 0.1], [0.046, 0.16], [0.021, 0.19], [0.028, 0.231]] },
  teni: { inside: [[0.061, 0.004], [0.0886, 0.0278], [0.1034, 0.0926], [0.1081, 0.1204], [0.1127, 0.125]] },
  oil_flask: { inside: [[0.03, 0.004], [0.04, 0.03], [0.036, 0.07], [0.012, 0.1], [0.012, 0.126]] },
  bazach_open: { inside: [[0.034, 0.005], [0.052, 0.02], [0.058, 0.03]] },
  bazach: { inside: [[0.034, 0.005], [0.052, 0.02], [0.058, 0.03]] },
  handful: { inside: [[0.03, 0], [0.047, 0.012]] },   // both palms cupped (clips.js cupArms)
  kometz: { inside: [[0.008, 0], [0.016, 0.004]] },   // a handful closed in one palm (clip let_fall_2)
  _finger: { inside: [[0.002, 0], [0.004, 0.002]] },   // the finger dipped (FLICK)
  _pinch: { inside: [[0.006, 0], [0.014, 0.004]] },   // what the fingers take of the salt (clip salt)
  // no vessel: what lies on the golden altar's top — the coals heaped and spread (fuller = wider), the incense on them
  coal_bed: { inside: [[0.45, 0.002], [1, 0.004]], sx: 0.155, sz: 0.155 },
  coal_bed_aside: { inside: [[0.45, 0.002], [1, 0.004]], sx: 0.165, sz: 0.078 },
  // (flat: a peras of it, some 0.4 l, over all of them is a layer of a finger's breadth at most, not a cone)
  incense_bed: { inside: [[0.3, 0.002], [1, 0.004]], sx: 0.13, sz: 0.13, flat: 0.3 },
};
INSIDE.mizrak_silver = INSIDE.mizrak_gold_set = INSIDE.mizrak_silver_set = INSIDE.mizrak_gold;

function radiusAt(P, y) {
  if (y <= P[0][1]) return P[0][0];
  for (let i = 1; i < P.length; i++) if (y <= P[i][1]) { const a = P[i - 1], b = P[i]; return a[0] + ((b[0] - a[0]) * (y - a[1])) / Math.max(1e-6, b[1] - a[1]); }
  return P[P.length - 1][0];
}

// ---------------------------------------------------------------------------------------------- when a pose lets go
/**
 * The part of a clip's phase over which what is held leaves it, by clip. kind 'pour' (a stream), 'throw' (all at once, a
 * sheet of drops), 'sift' (grain let fall in passes). fall: where it lands when the prop names no point: metres ahead of
 * the rim and below it.
 */
export const RELEASE = {
  pour: { at: [0.4, 0.66], kind: 'pour', fall: [0.05, 0.32] },
  pour_low: { at: [0.4, 0.62], kind: 'pour', fall: [0.05, 0.3] },
  pour_out: { at: [0.4, 0.62], kind: 'pour', fall: [0.05, 0.35] },
  pour_into: { at: [0.4, 0.62], kind: 'pour', fall: [0.02, 0.1] },
  throw: { at: [0.445, 0.5], kind: 'throw', fall: [1.5, 0.35] },
  // the other way: what runs into the vessel from the prop's point (the lamb's neck), its level rising (f0 < f1)
  receive: { at: [0.1, 0.86], kind: 'fill' },
  scoop_pan: { at: [0.54, 0.68], kind: 'fill' },
  pour_pan: { at: [0.36, 0.6], kind: 'pour', fall: [0.02, 0.1] },
  scoop_ash: { at: [0.63, 0.7], kind: 'pour', fall: [0, 0.16] },
  salt: { at: [0.47, 0.5], kind: 'throw', fall: [0.16, 0.92], fan: 0.09 },
  lay_incense: { at: [0.12, 0.86], kind: 'sift', fall: [0, 0.12] },
  let_fall_2: { at: [0.42, 0.72], kind: 'pour', fall: [0.02, 0.2] },
  lamp_fill: { at: [0.5, 0.74], kind: 'pour', fall: [0.02, 0.08] },
  lay_low: { at: [0.13, 0.87], kind: 'sift', fall: [0, 0.1] },
  fill_hands: { at: [0.3, 0.6], kind: 'fill' },
  water_beast: { at: [0.1, 0.92], kind: 'lap' },   // drunk out of it: its level sinks, nothing falls
};

/** how full a held vessel is at this phase of its clip */
export function fillAt(P, clip, phase) {
  if (P.f1 === P.f0) return P.f0;
  const R = RELEASE[clip?.name];
  if (!R || (P.f1 > P.f0) !== (R.kind === 'fill')) return P.f0;
  const k = Math.min(1, Math.max(0, (phase - R.at[0]) / (R.at[1] - R.at[0])));
  return P.f0 + (P.f1 - P.f0) * (R.kind === 'throw' ? k : k * k * (3 - 2 * k));
}

// ---------------------------------------------------------------------------------------------- placing
const _B = V(0, 0, 0), _A = V(0, 0, 0), _U = V(0, 0, 0), _e1 = V(0, 0, 0), _e2 = V(0, 0, 0), _C = V(0, 0, 0), _n = V(0, 0, 0), _t = V(0, 0, 0);
const _p = V(0, 0, 0), _v = V(0, 0, 0), _v0 = V(0, 0, 0), _lip = V(0, 0, 0), _q1 = V(0, 0, 0), _q2 = V(0, 0, 0);
const UP = V(0, 1, 0);

/** write a basis (three columns, already scaled) and an origin into a matrix's 16 elements */
function put(e, x, y, z, o) {
  e[0] = x.x; e[1] = x.y; e[2] = x.z; e[3] = 0;
  e[4] = y.x; e[5] = y.y; e[6] = y.z; e[7] = 0;
  e[8] = z.x; e[9] = z.y; e[10] = z.z; e[11] = 0;
  e[12] = o.x; e[13] = o.y; e[14] = o.z; e[15] = 1;
  return e;
}

/**
 * The surface of a vessel's contents: M = the prop's world matrix (its own frame → world), I = INSIDE[name], c = the
 * substance, f = how full. Writes the instance matrix of its unit mesh into e; false when there is nothing to see.
 */
export function surface(M, I, c, f, e) {
  if (f <= 0.004) return false;
  const P = I.inside, m = M.elements, y0 = P[0][1], y1 = P[P.length - 1][1];
  _A.set(m[4], m[5], m[6]).normalize();
  _B.set(I.at ? I.at[0] : 0, 0, I.at ? I.at[1] : 0).applyMatrix4(M);
  if (_A.y < 0.12) return false;                                    // tipped right over: what there was has run out
  // the plane: level for a liquid; a heap lies across the vessel, leaning toward level as grain does
  _U.copy(UP);
  if (!c.liquid) _U.lerp(_A, 0.75).normalize();
  const ct = Math.min(1, _A.dot(_U)), st = Math.sqrt(Math.max(0, 1 - ct * ct));
  let y = y0 + (y1 - y0) * (0.14 + 0.8 * Math.pow(f, 0.72));
  if (I.sx) { // a pan: the heap across it, along its own sides
    _e1.set(m[0], m[1], m[2]).normalize(); _e2.set(m[8], m[9], m[10]).normalize();
    if (_n.crossVectors(_e1, _A).dot(_e2) < 0) _e1.negate();   // (a vessel in the left hand is placed mirrored)
    const r = radiusAt(P, y), h = (c.h || 0.001) * I.sx * (I.flat || 1) * Math.min(1, 0.35 + f);
    _C.copy(_B).addScaledVector(_A, y * (I.spill || 1));
    put(e, _e1.multiplyScalar(I.sx * r), _n.copy(_A).multiplyScalar(h), _e2.multiplyScalar(I.sz * r), _C);
    return true;
  }
  // never above the lowest point of the rim
  if (st > 1e-3) y = Math.min(y, y1 - (P[P.length - 1][0] * st) / ct);
  if (y < y0 + 0.002) y = y0 + 0.002;
  const r = radiusAt(P, y), k = (radiusAt(P, Math.min(y1, y + 0.004)) - radiusAt(P, Math.max(y0, y - 0.004))) / 0.008;
  // steepest direction in the plane, up along the axis, and the level one across it
  _e1.copy(_A).addScaledVector(_U, -ct);
  if (_e1.lengthSq() < 1e-6) _e1.set(1, 0, 0).addScaledVector(_U, -_U.x);
  _e1.normalize();
  _e2.crossVectors(_e1, _U).normalize();
  const sUp = r / Math.max(0.15, ct - k * st), sDn = r / Math.max(0.15, ct + k * st);
  _C.copy(_B).addScaledVector(_A, y).addScaledVector(_e1, (sUp - sDn) / 2);
  const h = c.liquid ? 1 : r * c.h * Math.min(1, 0.3 + f * 1.1);
  put(e, _e1.multiplyScalar((sUp + sDn) / 2), _n.copy(_U).multiplyScalar(h), _e2.multiplyScalar(r), _C);
  return true;
}

/** the lowest point of the rim (world) of a vessel at M, into out; level, the side toward fwd */
export function lipOf(M, I, fwd, out) {
  const P = I.inside, m = M.elements;
  _A.set(m[4], m[5], m[6]).normalize();
  _t.copy(_A).multiplyScalar(_A.y).sub(UP);
  if (_t.lengthSq() < 0.02) _t.copy(fwd).addScaledVector(_A, -fwd.dot(_A));
  _t.normalize();
  return out.set(I.at ? I.at[0] : 0, 0, I.at ? I.at[1] : 0).applyMatrix4(M)
    .addScaledVector(_A, P[P.length - 1][1] * (I.spill || 1)).addScaledVector(_t, P[P.length - 1][0] * (I.sz || 1));
}

const G = 9.81;
const throwTime = (D) => Math.min(0.62, Math.max(0.24, D / 4.2));
/** a throw's drops start where the vessel was at this phase: the caller samples the pose there */
export const releasePhase = (clip, phase) => { const R = RELEASE[clip.name]; return R && R.kind === 'throw' ? R.at[0] + 0.02 : phase; };
/** true while something is in the air (or on its way out) at this phase */
export function flowing(P, clip, phase) {
  const R = RELEASE[clip.name];
  if (R?.kind === 'fill') return P.f1 > P.f0 && !!P.to && phase > R.at[0] && phase < R.at[1];
  if (!(P.f1 < P.f0) || R?.kind === 'lap') return false;
  return !!R && phase > R.at[0] && (phase - R.at[1]) / clip.rate < 0.75;
}
/** the finger dipped in the vessel or the palm of the other hand, and flicked: what leaves its tip (a vessel named with `>`,
 *  and what a palm holds) */
const FLICK = {
  sprinkle: { at: [0.46, 0.49], kind: 'throw', fall: [1.1, 1.35], fan: 0.05, n: 11 },
  sprinkle_palm: { at: [0.5, 0.53], kind: 'throw', fall: [1, 1.05], fan: 0.05, n: 11 },
};
const TIP = {};
for (const k of ['blood', 'oil', 'water']) TIP[k] = { name: '_finger', side: 'r', c: { ...parseProp(`_finger:${k}/1>0`) } };
/** … as a thing held at the fingertip (its `c` names where it lands), or null when nothing is in the air now */
export function flicked(prop, clip, phase) {
  const R = FLICK[clip.name];
  if (!R) return null;
  const P = prop.c, T = prop.name === 'palm_oil' ? TIP.oil : prop.name === 'palm_blood' ? TIP.blood : P && P.f1 < P.f0 ? TIP[P.content] : null;
  if (!T || phase <= R.at[0] || (phase - R.at[1]) / clip.rate > 0.75) return null;
  T.c.to = P ? P.to : null; T.R = R;
  return T;
}
/**
 * What is leaving a vessel now, drop by drop, each written into e and pushed: M = the prop's world matrix (for a throw,
 * at the moment of release), P = parseProp, fwd = the way the figure faces (world, level). Returns the number of drops.
 */
export function flow(M, I, P, clip, phase, fwd, e, push, R = RELEASE[clip.name]) {
  const c = CONTENTS[P.content];
  const tau = (phase - R.at[0]) / clip.rate, dur = (R.at[1] - R.at[0]) / clip.rate;
  if (R.kind === 'fill') return runsIn(M, I, P, R, c, phase, e, push);
  lipOf(M, I, fwd, _lip);
  if (R.kind === 'sift') _lip.set(0, -0.012, 0).applyMatrix4(M);
  // the landing point, relative to the rim
  let dx, dy, dz;
  if (R.kind === 'sift') { dx = dz = 0; dy = P.to ? P.to.y - _lip.y : -R.fall[1]; } else if (P.to) { dx = P.to.x - _lip.x; dy = P.to.y - _lip.y; dz = P.to.z - _lip.z; } else {
    const q = R.kind === 'throw' ? fwd : _t, L = Math.hypot(q.x, q.z) || 1;   // on from the lip, the way it is tipped
    dx = (q.x / L) * R.fall[0]; dz = (q.z / L) * R.fall[0]; dy = -R.fall[1];
  }
  const D = Math.hypot(dx, dz);
  const T = R.kind === 'throw' ? Math.max(throwTime(D), dy < 0 ? 0.8 * Math.sqrt((-2 * dy) / G) : 0) : Math.sqrt((2 * Math.max(0.03, -dy)) / G);
  if (tau > dur + T + 0.1) return 0;
  _v0.set(dx / T, R.kind === 'throw' ? (dy + 0.5 * G * T * T) / T : 0, dz / T);
  const amount = Math.min(1, 0.35 + (P.f0 - P.f1) * 1.3);
  let n = 0;
  if (R.kind === 'pour') {
    // a stream: the drops overlap into one thread, thinner as it quickens, breaking up at its tail
    const head = Math.min(T, tau), tail = Math.max(0, tau - dur);
    if (tail >= head) return 0;
    const N = Math.max(4, Math.round((c.n * (head - tail)) / T)), dt = (head - tail) / N, tick = Math.floor(tau * 24);
    for (let i = 0; i < N; i++) {
      const s = tail + (i + (c.liquid ? 0.5 : rnd(i, 1 + tick))) * dt;
      _v.copy(_v0); _v.y -= G * s;
      _p.copy(_lip).addScaledVector(_v0, s); _p.y -= 0.5 * G * s * s;
      const sp = Math.max(0.35, _v.length());
      let r = c.drop * amount * Math.min(1.25, Math.max(0.5, Math.sqrt(0.9 / sp)));
      if (c.liquid) {
        r *= 1 + 0.16 * Math.sin(s * 150 - tau * 40);
        drop(e, _p, _v, r, Math.max(r, sp * dt * 0.85));
      } else {
        const j = c.drop * 3.2;
        _p.x += (rnd(i, 3 + tick) - 0.5) * j; _p.z += (rnd(i, 5 + tick) - 0.5) * j;
        r *= 0.7 + 0.6 * rnd(i, 6);
        drop(e, _p, _v, r, r);
      }
      push(); n++;
    }
    return n;
  }
  if (R.kind === 'throw') {
    // one cast: a sheet that opens as it flies, large drops in front, a fringe of small ones behind (Tamid 4:1)
    const N = R.n || c.n + 50, lag = R.n ? 0.03 : 0.1;
    _q1.set(-_v0.z, 0, _v0.x).normalize();
    for (let i = 0; i < N; i++) {
      const a = rnd(i, 1), b = rnd(i, 2), w = rnd(i, 3), s = tau - a * lag;
      if (s <= 0 || s >= T * (1 + 0.05 * (w - 0.5))) continue;
      const side = (b - 0.5) * 2, spread = (0.11 * D + (R.fan || 0)) * side * (0.6 + 0.4 * w), lift = 0.07 * D * (rnd(i, 4) - 0.5) * 2;
      _v.copy(_v0).addScaledVector(_q1, spread / T); _v.y += lift / T;
      _p.copy(_lip).addScaledVector(_q1, side * (R.n ? 0.004 : 0.035)).addScaledVector(_v, s); _p.y -= 0.5 * G * s * s;
      _v.y -= G * s;
      const near = 1 - Math.min(1, s / T), r = c.drop * (0.35 + 1.15 * (1 - a) * w) * (0.8 + 0.5 * near);
      drop(e, _p, _v, r, r * (1.5 + 3.2 * near));
      push(); n++;
    }
    return n;
  }
  // grain let fall from between the hands as they pass to and fro: a thin veil (Rambam Temidin uMusafin 3:8)
  const N = c.n * 2, period = T;
  for (let i = 0; i < N; i++) {
    const k = (tau / period + rnd(i, 1)) % 1, born = tau - k * T;
    if (born < 0 || born > dur) continue;
    const s = k * T;
    _p.copy(_lip); _p.x += (rnd(i, 2) - 0.5) * 0.09; _p.z += (rnd(i, 3) - 0.5) * 0.09;
    _p.y -= 0.5 * G * s * s;
    const r = c.drop * (0.4 + 0.7 * rnd(i, 4));
    drop(e, _p, _v.set(0, -1, 0), r, r);
    push(); n++;
  }
  return n;
}
/** a thin stream from the prop's point into the vessel, a little stronger at first, beating (the blood from the neck) */
function runsIn(M, I, P, R, c, phase, e, push) {
  const L = I.inside, m = M.elements, k = (phase - R.at[0]) / (R.at[1] - R.at[0]);
  _A.set(m[4], m[5], m[6]).normalize();
  _p.set(I.at ? I.at[0] : 0, 0, I.at ? I.at[1] : 0).applyMatrix4(M).addScaledVector(_A, L[L.length - 1][1] * 0.55);
  const dx = _p.x - P.to.x, dy = _p.y - P.to.y, dz = _p.z - P.to.z, T = Math.max(0.12, Math.sqrt((2 * Math.max(0.03, -dy)) / G));
  const N = Math.max(8, Math.round(c.n * 0.6)), dt = T / N, thick = c.drop * (1 - 0.75 * k) * (0.85 + 0.15 * Math.sin(phase * 190));
  if (thick < c.drop * 0.1) return 0;
  _v0.set(dx / T, (dy + 0.5 * G * T * T) / T, dz / T);
  for (let i = 0; i < N; i++) {
    const s = (i + 0.5) * dt;
    _v.copy(_v0); _v.y -= G * s;
    _p.copy(P.to).addScaledVector(_v0, s); _p.y -= 0.5 * G * s * s;
    const r = thick * (1 + 0.2 * Math.sin(s * 120 - phase * 900));
    drop(e, _p, _v, r, Math.max(r, _v.length() * dt * 0.85));
    push();
  }
  return N;
}
/** a drop at p, stretched to half-length L along v */
function drop(e, p, v, r, L) {
  _n.copy(v).normalize();
  _q2.copy(UP); if (Math.abs(_n.y) > 0.9) _q2.set(1, 0, 0);
  _e1.crossVectors(_q2, _n).normalize(); _e2.crossVectors(_e1, _n);
  put(e, _e1.multiplyScalar(r), _n.multiplyScalar(L), _e2.multiplyScalar(r), p);
}
/** seconds from the start of a clip until what it lets go lands `D` metres away (staging: marks, sounds) */
export function landsAfter(name, rate, D = 1.5) {
  const R = RELEASE[name];
  return R.at[0] / rate + (R.kind === 'throw' ? throwTime(D) : 0.25);
}

/** what the right hand alone lets go of, by clip, while the vessel is in the left: the salt, and the omer's handful (festival-props.js) */
export const PINCHED = { salt: { name: '_pinch', side: 'r', c: parseProp('_pinch:salt/1>0') } };
