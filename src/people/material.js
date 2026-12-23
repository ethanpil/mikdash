// Materials for instanced, GPU-animated figures and props.
// MeshStandardMaterial (MeshPhysicalMaterial with sheen on high/ultra) patched via onBeforeCompile:
//   vertex   : skinning matrices fetched from the animation atlas (texelFetch, 2 frames lerped, optional
//              cross-fade), optional garment parts collapsed by a per-instance mask, per-class palette colour.
//   fragment : per-vertex roughness/metalness and procedural detail (linen box weave, wool, techelet twill,
//              the ephod's gold-and-four-colours thread, hair, fleece, the Tzitz inscription …), applied as a
//              derivative bump — no textures downloaded, one draw call per batch.
// Depth/distance materials get the same vertex code so shadows follow the animation.
import {
  MeshStandardMaterial, MeshPhysicalMaterial, MeshDepthMaterial, MeshDistanceMaterial, Color, CanvasTexture,
  LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, ShaderChunk, Vector3,
} from 'three';
import { BLOCK_W, BLOCK_ROWS } from './anim.js';
import { AVNET_AVG } from './human.js';
import { MANTLE_ARMS } from './builder.js';
import { getRig } from './rig.js';
import { PREP_TEX } from './prepared.js';

const lin = (hex) => { const c = new Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
// qa-r2: figures write their shadow-map depth this far behind their surface (m, away from the light). people cast by
// their back faces (three's FrontSide → BackSide), and a cloth sheet's inner face is one: the mantle's lining (≈ 3 mm
// under the outer face), the hems' facings and the hair and beard shells over the skin put a back face just behind a lit
// surface, which then shadowed itself in the shadow map's texel grid (acne, dithered by the PCF kernel into a regular
// dot screen over the garments and faces at 2–4 m — worst on heroes, whose shadow comes from the coarser LOD1 proxy).
// Bodies are thicker than this, so a figure still shadows itself (an arm the torso, the mantle the tunic beyond it).
const SHADOW_BIAS = 0.02;

// qa-r2 (PPL-R2-1): a mantle is kept outside its wearer's arms. The cloth is skinned to the torso below the elbow (the
// arm share there lifted the mantle off the belt in semichah, qa-r1), so a forearm hanging forward or a sleeve swinging
// went through it. Each flagged vertex (pattern id + MANTLE_ARMS, human.js mantle; LOD0/1) is draped over
// two segments posed by the arm's own bones, every frame (cross-fades included): the upper arm (from 30 % below the
// shoulder joint to the elbow) and the forearm with the hand hanging from it (elbow → fingertips, tapering), each the
// sleeve's girth + 2.5 cm (pExit). The rest joints come from this table, one row of four per human rig (pAnimB.x =
// HUMAN_RIG_ID; the right arm mirrors the left).
export const HUMAN_RIG_ID = { man: 0, elder: 1, woman: 2, boy: 3, child: 4 };
const ARM_TABLE = (() => {
  const f = (v) => new Vector3(...v);
  const rows = [];
  let bones = null;
  for (const key of Object.keys(HUMAN_RIG_ID)) {
    const r = getRig(key), k = r.dims.H / 1.67, I = r.index;
    bones ||= [I.uarm_l, I.farm_l, I.uarm_r, I.farm_r];
    const sh = r.rest[I.uarm_l], el = r.rest[I.farm_l], kn = r.rest[I.fing_l], f2 = r.rest[I.fing2_l];
    const tip = f2.clone().add(f2.clone().sub(kn).multiplyScalar(0.5));      // the fingertips, the hand hanging open
    // radii: a long sleeve over the upper arm ≈ 5.7 cm, at the elbow 5.4 (human.js armBody) + 2.5 cm (the prepared tunic's folds); the forearm and the
    // hand (posed with the forearm: a relaxed wrist) one segment to the fingertips, tapering to the hand's half-width + 1 cm
    rows.push(f(sh.clone().lerp(el, 0.3).toArray()), f(el.toArray()), f(tip.toArray()), f([0.082 * k, 0.08 * k, 0.045 * k]));
  }
  // a uniform array, not a GLSL const array: dynamically indexed, a const array cost the figure programs ≈ 0.1 s each to
  // compile on ANGLE/D3D11 (an indexable temp)
  return { glsl: `uniform vec3 uPArm[${rows.length}];`, uniform: { value: rows }, bones };
})();

const VERT_PARS = /* glsl */`
uniform highp sampler2D uPBones;
attribute vec4 pIdx;
attribute vec4 pW;
attribute vec4 pMat;
attribute vec4 pAnimA;   // frame0, frame1, frac (cross-fades are pre-blended into scratch frames), fade (dither)
attribute vec4 pAnimB;   // x unused, y face-shape morph weight, z fullness morph weight, w part mask (figures)
attribute vec4 pTint;    // figures: skin, hair, garment A, garment B   props: rest xyz of the attach bone, bone
#ifdef P_MORPH
attribute vec4 pMorph;   // per-vertex shape deltas (rest space): xyz = face-shape field (× pAnimB.y), w = fullness along the normal (× pAnimB.z)
#endif
#ifndef P_DEPTH
uniform vec3 uPPal[18];
varying float vPFade;
varying vec4 vPMat;
varying vec2 vPUv;
varying vec3 vPStripe;
varying vec3 vPHair;
varying float vPSeed;
#endif
mat4 pFetch(int b, float frame) {
  int F = int(frame + 0.5);
  int x = (F >> 10) * ${BLOCK_W} + b * 3;
  int y = F & ${BLOCK_ROWS - 1};
  vec4 r0 = texelFetch(uPBones, ivec2(x, y), 0);
  vec4 r1 = texelFetch(uPBones, ivec2(x + 1, y), 0);
  vec4 r2 = texelFetch(uPBones, ivec2(x + 2, y), 0);
  return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
}
mat4 pBoneM(int b) {
  mat4 m = pFetch(b, pAnimA.x);
  #ifdef P_LERP
  if (pAnimA.z > 0.002) m += (pFetch(b, pAnimA.y) - m) * pAnimA.z;
  #endif
  return m;
}
mat4 pSkin() {
  #ifdef P_PROP
    if (pTint.w < -0.5) return mat4(1.0);
    mat4 m = pBoneM(int(pTint.w + 0.5));
    m[3].xyz += mat3(m) * pTint.xyz;
    return m;
  #else
    mat4 m = pBoneM(int(pIdx.x + 0.5)) * pW.x;
    if (pW.y > 0.0) m += pBoneM(int(pIdx.y + 0.5)) * pW.y;
    if (pW.z > 0.0) m += pBoneM(int(pIdx.z + 0.5)) * pW.z;
    if (pW.w > 0.0) m += pBoneM(int(pIdx.w + 0.5)) * pW.w;
    // a mantle's side panel below the seat (human.js mantle): a share of it hangs from the pelvis (bone 1) instead of
    // following the leg cage, as far as the pelvis stands upright — a seated man's mantle falls beside him; lying, the
    // cage alone. pMat.y = −0.98·hang on the cloth, −1 − 20·hang − h on its fringe (VERT_BEGIN)
    if (pMat.y < -0.005) {
      float hg = pMat.y > -0.99 ? -pMat.y / 0.98 : floor(-pMat.y - 1.0) / 20.0;
      if (hg > 0.01) {
        mat4 pel = pBoneM(1);
        hg *= smoothstep(0.7, 0.92, pel[1].y);
        m = m * (1.0 - hg) + pel * hg;
      }
    }
    return m;
  #endif
}
#if defined(P_G_FIG) && !defined(P_PROP) && !defined(P_DEPTH)
${ARM_TABLE.glsl}
// Keep p clear of an arm segment a → b (radius r.x at a … r.y at b) that hangs within ~35° of plumb, hand down (axis.y from −0.70,
// fully from −0.82: a man standing or walking, his arms swinging under the mantle; from 0.82 to 0.94 the swinging arm cut half through it in tatters). A raised arm (semichah, carrying, a hand held
// out) is out in front of the cloth, which falls behind it as it did before (pushed, the panels were lifted into a box).
// The cloth DRAPES over the arm as over a cylinder — in the plane across the arm, with s the depth along the cloth's
// outward direction (perpendicular to the axis) and d the offset sideways, the cloth must lie at s ≥ h(d), a half-ellipse
// over the arm (R + 1.4 cm high) that spreads T = 6 cm past its sides (and fades out beyond); it is lifted to it, less and less from 4 to 22 cm behind
// the arm (over 4 cm, as before, the lifted cloth turned back over the cloth left behind and stood open there). Pushed radially instead, the vertices either side of an arm lying in
// the cloth parted round it and the arm showed through the gap; jumped across it one by one, the lifted columns stood out
// beside it as a board. Beyond the segment's ends the lift fades over T. rad += the lifted surface's normal × the lift.
vec3 pExit(vec3 p, vec3 o, vec3 a, vec3 b, vec2 r, inout vec3 rad) {
  vec3 ab = b - a;
  float L = max(length(ab), 1e-4);
  vec3 u = ab / L;
  float hang = smoothstep(0.70, 0.82, -u.y);         // (down only: a forearm held up over the head took the cloth up with it into a torn box)
  float t0 = dot(p - a, u), t = clamp(t0, 0.0, L);
  float R = mix(r.x, r.y, t / L);
  vec3 q = p - a - u * t;
  q -= dot(q, u) * u;
  vec3 on = o - dot(o, u) * u;
  on *= inversesqrt(max(dot(on, on), 1e-6));
  vec3 e = cross(u, on);
  float s = dot(q, on), x = dot(q, e) / (R + 0.06);
  float h = (R + 0.014) * sqrt(max(1.0 - x * x, 0.0));
  // (an eighth of the depth is left: folds and lining all laid on the one surface cut through one another as dark slits)
  float lift = 0.88 * max(h - s, 0.0) * hang * smoothstep(-(R + 0.22), -(R + 0.04), s) * (1.0 - smoothstep(1.0, 1.8, abs(x))) * (1.0 - smoothstep(0.0, 0.06, abs(t0 - t)));
  // h'(d), for the lifted surface's normal
  rad += normalize(on + (R + 0.014) * x / ((R + 0.06) * sqrt(max(1.0 - x * x, 0.04))) * e) * lift;
  return on * lift;
}
// the offset that keeps a mantle vertex outside his arm: p its skinned position, o the cloth's outward direction, rest x < 0
// = his left side; bends the normal n with it
vec3 pArmPush(vec3 p, vec3 o, bool left, inout vec3 n) {
  int base = int(pAnimB.x + 0.5) * 4;
  vec3 m = vec3(left ? 1.0 : -1.0, 1.0, 1.0);
  mat4 mu = pBoneM(left ? ${ARM_TABLE.bones[0]} : ${ARM_TABLE.bones[2]});
  mat4 mf = pBoneM(left ? ${ARM_TABLE.bones[1]} : ${ARM_TABLE.bones[3]});
  vec3 s0 = (mu * vec4(uPArm[base] * m, 1.0)).xyz;
  vec3 el = (mf * vec4(uPArm[base + 1] * m, 1.0)).xyz;
  vec3 tp = (mf * vec4(uPArm[base + 2] * m, 1.0)).xyz;
  vec3 rr = uPArm[base + 3];
  vec3 rad = vec3(0.0);
  vec3 off = pExit(p, o, s0, el, rr.xx, rad);
  off += pExit(p + off, o, el, tp, rr.yz, rad);       // the forearm and the hand hanging from it, one tapering segment
  float k = clamp(length(rad) / 0.03, 0.0, 1.0) * 0.75;
  if (k > 0.0) { vec3 dn = normalize(rad); if (dot(n, dn) < 0.0) dn = -dn; n = normalize(mix(n, dn, k)); }
  return off;
}
#endif
#ifndef P_DEPTH
#if defined(P_G_BEAST) && !defined(P_PROP)
// gate-people: a pied coat (roles.js ANIMALS pied; system.js makeTint puts its phase in tint.y ≥ 2): white patches laid in
// the animal's rest space (metres), more of them low on the body, on the legs and the face, soft at their edges — in the
// vertex colour, so every LOD and tier shows them (the coat pattern adds its hair on top)
float pVH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float pVN(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(pVH(i), pVH(i + vec3(1.0, 0.0, 0.0)), f.x), mix(pVH(i + vec3(0.0, 1.0, 0.0)), pVH(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(pVH(i + vec3(0.0, 0.0, 1.0)), pVH(i + vec3(1.0, 0.0, 1.0)), f.x), mix(pVH(i + vec3(0.0, 1.0, 1.0)), pVH(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
vec3 pPied(vec3 c) {
  float ph = fract(pTint.y) * 37.0;
  vec3 q = position;
  // broad patches (≈ 30–40 cm) with a ragged edge, white mostly from the belly down (legs, belly, a blaze), the back dark
  float n = 0.62 * pVN(q * 3.2 + ph) + 0.38 * pVN(q * 9.0 - ph);
  float m = smoothstep(0.5, 0.7, n + 0.34 * smoothstep(0.52, 0.18, q.y) - 0.22 * smoothstep(0.55, 0.75, q.y));
  return mix(c, vec3(0.58, 0.54, 0.47), m);
}
#endif
vec3 pPalette(int cls) {
  #ifndef P_PROP
  if (cls == 1) return mix(uPPal[0], uPPal[1], clamp(pTint.x, 0.0, 1.0));
  if (cls == 2) return mix(uPPal[2], uPPal[3], clamp(pTint.y, 0.0, 1.0));
  // garments A / B: the role's four colours (tint 0..3); 4 = black, 5 = white (Actor.setGarb; palette 14..17)
  if (cls == 3 || cls == 4) {
    float tz = cls == 3 ? pTint.z : pTint.w;
    int i = int(clamp(floor(tz), 0.0, 5.0));
    return (i < 4 ? uPPal[(cls == 3 ? 4 : 8) + i] : uPPal[(cls == 3 ? 14 : 15) + (i - 4) * 2]) * (0.94 + 0.12 * fract(tz));
  }
  if (cls == 5) return pTint.z >= 4.0 ? uPPal[14 + int(clamp(floor(pTint.z) - 4.0, 0.0, 1.0)) * 2] * 0.9 : uPPal[12 + int(mod(floor(pTint.z * 7.0), 2.0))];
  #endif
  return vec3(1.0);
}
#endif
`;

const VERT_POS = /* glsl */`
vec3 pPos = position;
#ifdef P_MORPH
pPos += pMorph.xyz * pAnimB.y + normal * (pMorph.w * pAnimB.z);
#endif
`;

const VERT_BEGINNORMAL = /* glsl */`
mat4 pSkinM = pSkin();
#define P_SKINNED
${VERT_POS}
// a plumb fringe (pMat.y ≤ −1, see VERT_BEGIN) keeps its rest normal: it hangs in the figure's frame
vec3 objectNormal = pMat.y < -0.995 ? vec3(normal) : mat3(pSkinM) * vec3(normal);
#if defined(P_G_FIG) && !defined(P_PROP)
// a mantle kept outside the arms (qa-r2, ARM_TABLE): the offset, and its normal bent with it (figure programs only —
// the animals' and the props' never draw a mantle)
#define P_ARMS
vec3 pArmOff = vec3(0.0);
if (pMat.z > ${MANTLE_ARMS - 0.5}) pArmOff = pArmPush((pSkinM * vec4(pPos, 1.0)).xyz, normalize(mat3(pSkinM) * vec3(pPos.x, 0.0, pPos.z - 0.01) + vec3(0.0, 1e-5, 0.0)), pPos.x < 0.0, objectNormal);
#endif
#ifdef USE_TANGENT
vec3 objectTangent = vec3( tangent.xyz );
#endif
`;

const VERT_BEGIN = /* glsl */`
#ifndef P_SKINNED
mat4 pSkinM = pSkin();
${VERT_POS}
#endif
vec3 transformed = (pSkinM * vec4(pPos, 1.0)).xyz;
#ifndef P_PROP
// (the mantle's drape over the arms, VERT_BEGINNORMAL: colour passes only — the shadow passes cast by back faces 2 cm
// deep and skip it: their programs compile at the first frame, and every line there delays it)
#ifdef P_ARMS
transformed += pArmOff;
#endif
// a plumb fringe (the tzitzit): pMat.y = −1 − q − h, h = the vertex's height below its knot at rest (q: pSkin). The
// knot is skinned with the cloth; the strand hangs straight down from it in the figure's frame whatever the cloth does
// (the skirt cage turned it out horizontally over a seated man's knees), and what reaches the floor lies on it,
// pointing outward from where it meets the floor (or from under the knot, when the corner itself lies below it)
if (pMat.y < -0.995) {
  float pH = fract(-pMat.y - 1.0);
  transformed = (pSkinM * vec4(pPos + vec3(0.0, pH, 0.0), 1.0)).xyz - vec3(0.0, pH, 0.0);
  float under = 0.004 - transformed.y;
  if (under > 0.0) { transformed.y = 0.004; transformed.xz += normalize(transformed.xz + vec2(1e-4)) * min(under, pH) * 0.85; }
}
{
  int pg = int(pMat.w + 0.5) >> 3, pm = int(pAnimB.w + 0.5);
  // (gate-people-r2: group 11, human.js GRP.HAIR_OPEN — hair proud of the cap: with the hair (bit 6) and no head-cloth (bit 2))
  if (pg == 11) { if (((pm >> 5) & 1) == 0 || ((pm >> 1) & 1) == 1) transformed = vec3(0.0); }
  else if (pg > 0 && ((pm >> (pg - 1)) & 1) == 0) transformed = vec3(0.0);
}
#endif
#if defined(P_DEPTH) && !defined(P_PROP)
if (pAnimA.w < 0.5) transformed = vec3(0.0); // a figure dithered more than half out casts no shadow
#endif
#if !defined(P_DETAIL) && !defined(P_DEPTH) && !defined(P_PROP)
// gate-people: the hair and beard shells and the hairline fringe (pattern 23) are alpha-tested by the detail pattern code;
// a program without it (low's LOD1, every LOD2/3) drew them solid — an outer cap 4 mm proud of the hair with a pale band at
// the hairline: the low tier's "helmet". There the hair is its cap alone (human.js gives it the locks).
if (abs(pMat.z - 23.0) < 0.5) transformed = vec3(0.0);
#endif
#ifdef USE_ALPHAHASH
vPosition = vec3( position );
#endif
`;

const VERT_COLOR = /* glsl */`
#if defined( USE_COLOR )
{
  int pCls = int(pMat.w + 0.5) & 7;
  vec3 pCl = pPalette(pCls);
#if defined(P_G_BEAST) && !defined(P_PROP)
  // a pied coat's patches on the body and face colours (here, not in pPalette, which is inlined again for the stripe)
  if (pTint.y >= 2.0 && (pCls == 3 || pCls == 4)) pCl = pPied(pCl);
#endif
  vColor = vec4(color * pCl, 1.0);
}
#endif
// (a plumb fringe's hang height is not a metalness; the mantle's arm flag is not part of its pattern id)
vPMat = vec4(pMat.x, max(pMat.y, 0.0), pMat.z > ${MANTLE_ARMS - 0.5} ? pMat.z - ${MANTLE_ARMS.toFixed(1)} : pMat.z, pMat.w);
vPUv = uv;
// (gate-people-r2: a figure fading at the camera comes as 2 + alpha — its shadow stays, the depth pass reads w ≥ 0.5)
vPFade = pAnimA.w > 1.5 ? pAnimA.w - 2.0 : pAnimA.w;
#ifndef P_PROP
vPStripe = pPalette(5);
// the brows' colour; < 0 = shaved off with the beard (mask bit 256: human.js GRP.SHAVEN_FACE, the metzora's seventh day)
vPHair = ((int(pAnimB.w + 0.5) >> 8) & 1) == 1 ? vec3(-1.0) : mix(uPPal[2], uPPal[3], clamp(pTint.y, 0.0, 1.0)) * 0.8;
vPSeed = fract(pTint.x * 13.17 + pTint.z * 3.31);
#else
vPStripe = vec3(0.0);
vPHair = vec3(0.0);
vPSeed = 0.0;
#endif
`;

const FRAG_PARS = /* glsl */`
varying float vPFade;
varying vec4 vPMat;
varying vec2 vPUv;
varying vec3 vPStripe;
varying vec3 vPHair;
varying float vPSeed;
uniform sampler2D uPGlyph;
#ifdef P_PROP
uniform float uPEmber;
#endif
// the prepared parts' atlases (prepared.js): colour ratio / 2 + hair cover; normal + roughness (P_SKN); cloth normal + shade
uniform sampler2D uPCol;
uniform sampler2D uPCloth;
#ifdef P_SKN
uniform sampler2D uPNrm;
#endif
const vec3 P_GOLD = ${lin('#e2b552')};
const vec3 P_TECH = ${lin('#183b74')};
const vec3 P_ARG = ${lin('#6b2752')};
const vec3 P_SHANI = ${lin('#a8202d')};
const vec3 P_LINEN = ${lin('#eeeadf')};
const vec3 P_AVNET_AVG = vec3(${AVNET_AVG.map((x) => x.toFixed(4)).join(', ')});
// per-fragment lighting response, set by the pattern code, read by RE_Direct_People
float pWrap;     // wrapped diffuse (skin subsurface, fleece)
vec3 pSSS;       // tint of the light bled past the terminator
float pTrans;    // thin-cloth translucency (light through the weave from behind)
// interleaved gradient noise (Jimenez 2014): a cheap blue-noise-like threshold for the dither fades — no visible 4×4 grid
float pIGN(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float pHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float pNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(pHash(i), pHash(i + vec2(1.0, 0.0)), u.x), mix(pHash(i + vec2(0.0, 1.0)), pHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// gate-people: cloth fold zones (human.js garmentBody / armBody carry them in uv.v): gathered folds under a belt or the
// avnet — tight radial folds ≈ 2.9 cm apart from its lower edge, dying out a hand below, a softer blousing above (zv: the
// distance above the belt's middle, m; u: around, m) — and creases across a sleeve at the elbow (zv: above the elbow)
float pGatherH(float u, float zv) {
  float below = smoothstep(-0.012, -0.03, zv) * (1.0 - smoothstep(-0.07, -0.3, zv));
  float above = smoothstep(0.012, 0.03, zv) * (1.0 - smoothstep(0.035, 0.09, zv));
  // the folds hang plumb (u runs round the body from a side seam, or across it on the clavi tunics) and waver a little
  float w = u * 216.0 + 0.9 * pNoise(vec2(u * 20.0, zv * 2.5));
  float r = abs(sin(w)) - 0.637;
  return (0.003 * below * (1.0 - 0.55 * smoothstep(-0.03, -0.2, zv)) + 0.002 * above) * r;
}
float pElbowH(float u, float zv) {
  float env = exp(-(zv / 0.06) * (zv / 0.06));
  float c = sin(zv * 250.0 + 2.4 * sin(u * 36.0) + 1.2 * pNoise(vec2(u * 22.0, zv * 30.0)));
  return 0.0018 * env * (abs(c) - 0.637);
}
// gate-people: the surface-gradient bump (Mikkelsen 2010) with the position derivatives NOT normalised: pH is a height in
// metres, dFdx(pH) a height change per pixel, and the tilt is that over the pixel's footprint — the slope. three's
// perturbNormalArb normalises them (its bump maps are unitless, scaled by bumpScale); copied here as it was, every
// pattern's metre-scaled relief (cloth folds, weaves, pores, hair ridges, fleece locks) tilted the normal by ~1e-4 and
// shaded nothing. The slope is held under 0.9 (42°) so no normal turns away from the eye.
vec3 pPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir) {
  vec3 vSigmaX = dFdx(surf_pos);
  vec3 vSigmaY = dFdy(surf_pos);
  vec3 R1 = cross(vSigmaY, surf_norm);
  vec3 R2 = cross(surf_norm, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDir;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  float g = length(vGrad), lim = 0.9 * abs(fDet);
  if (g > lim) vGrad *= lim / g;
  return normalize(abs(fDet) * surf_norm - vGrad);
}
`;

// Lighting response of figures: physical lighting + (a) wrapped, reddened diffuse past the terminator for skin
// (a cheap subsurface-scattering approximation - no plastic look) and a soft wrap for fleece and coats, (b) light
// through thin linen and wool from behind. (Hair gets its anisotropic sheen from strand-aligned bump in the pattern:
// a Kajiya-Kay term here cost ~40 % of the frame on the HD 4600.)
// Applies to every direct light (sun, moon, torches); the shadow term is already in directLight.color.
const FRAG_LIGHT = /* glsl */`
void RE_Direct_People(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  float ndl = dot(geometryNormal, directLight.direction);
  vec3 diff = BRDF_Lambert(material.diffuseContribution);
  if (pWrap > 0.0) {
    float wrapped = max(0.0, (ndl + pWrap) / ((1.0 + pWrap) * (1.0 + pWrap)));
    float extra = max(0.0, wrapped - max(ndl, 0.0));
    reflectedLight.directDiffuse += directLight.color * diff * extra * pSSS;
  }
  if (pTrans > 0.0) {
    float back = max(0.0, -ndl);
    float vd = max(0.0, dot(geometryViewDir, -directLight.direction));
    reflectedLight.directDiffuse += directLight.color * diff * pTrans * back * (0.3 + 0.7 * vd * vd);
  }
}
`;

// The extra terms run only for the sun/moon (directional and SunLight loops); fire point lights keep the plain
// physical response - every light's RE_Direct is inlined, so this keeps programs small and compiles fast.
let _lightsBegin = null;
function lightsBegin() {
  if (_lightsBegin != null) return _lightsBegin;
  const src = ShaderChunk.lights_fragment_begin || '';
  const i = src.indexOf('#if ( NUM_SUN_LIGHTS > 0 )');
  const j = src.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  if (i < 0 || j < 0) { _lightsBegin = ''; return ''; }
  _lightsBegin = src.slice(0, i) + src.slice(i, j).split('RE_Direct( directLight').join('RE_Direct_People( directLight') + src.slice(j);
  return _lightsBegin;
}

// qa-r2: three's PCF (r186) rotates its 5-tap Vogel disk per pixel by interleaved gradient noise. On a figure much of the
// surface lies in a soft self-shadow penumbra (folds, the far side of a curve, a mantle's edge over the tunic), and there
// the rotation printed a regular dot screen over the garments and faces at 2–4 m (QA PPL-R2-6: the twill was blamed; the
// dots went with shadow radius 0, not with the twill). The people's programs take the taps unrotated: each is a hardware
// bilinear PCF, so the penumbra is a smooth ramp. The chunk is read at compile time (render/shadows.js patches it first).
const IGN_PHI = 'float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;';
function shadowPars() {
  const c = ShaderChunk.shadowmap_pars_fragment || '';
  return c.includes(IGN_PHI) ? c.split(IGN_PHI).join('float phi = 0.0; // people: unrotated taps (material.js shadowPars)') : '#include <shadowmap_pars_fragment>';
}

// pattern evaluation: modifies pCol, pH (height, metres), pRough, pMetal, pSheen and the lighting response
// (pWrap, pSSS, pTrans). pPx = metres per pixel.
// Every periodic detail of period P fades to its AVERAGE before it can alias: P_NY(P) = 1 while P spans >= 4 px,
// 0 once it spans <= 2 px (Nyquist), so weaves never turn into moire or crawl when the camera moves.
// Shell patterns (hair and beard) discard by a lock pattern and fade out entirely once the locks are sub-pixel.
const FRAG_PATTERN = /* glsl */`
#ifdef P_DITHER
if (vPFade < 0.999 && vPFade <= pIGN(gl_FragCoord.xy)) discard;
#endif
vec3 pCol = diffuseColor.rgb;
float pH = 0.0;
float pRough = vPMat.x;
float pMetal = vPMat.y;
float pSheen = 0.0;
pWrap = 0.0; pTrans = 0.0; pSSS = vec3(1.0);
vec2 pPx2 = fwidth(vPUv);
float pPx = max(max(pPx2.x, pPx2.y), 1e-6);
vec2 pGx = dFdx(vPUv), pGy = dFdy(vPUv);
#define P_NY(P) (1.0 - smoothstep(0.25 * (P), 0.5 * (P), pPx))
// (gate-people) the same for relief near the pixel scale: a normal from screen derivatives sparkles in the specular well
// before a colour aliases, so bump terms finer than ~3 mm fade between 8 and 4 px per period
#define P_NYB(P) (1.0 - smoothstep(0.125 * (P), 0.25 * (P), pPx))
int pat = int(vPMat.z + 0.5);
vec2 pUv = vPUv;
// prepared parts (41…48): their colour, hair and relief come from the atlases; then they go through the cloth's own pattern
// code (weave, slub, translucency) with the cloth's metres for uv
#ifdef P_PROP
const bool pPrep = false;
#else
bool pPrep = pat >= 41 && pat <= 48;
#endif
vec3 pNt = vec3(0.0, 0.0, 1.0);      // the normal map's vector
float pNk = 0.0;                     // … and whether it counts
if (pPrep) {
  // (the second channel: 0.05 + 0.9 × edge or darkness, + 1 where the normal map counts; prepared.js)
  float k = step(1.0, vPMat.y), ed = max(0.0, vPMat.y - k - 0.05) * 1.1;
  pMetal = 0.0;
  if (pat == 45 || pat == 46) {
    // fleece and short coat: a repeating tile of the skin atlas (parts.py FLEECE, COAT; uv in tiles), faded to its mean
    // (ratio 1, level) before the mips would mix it with its neighbours
    vec4 rc = pat == 45 ? vec4(0.75, 0.5, 0.25, 0.015625) : vec4(0.5, 0.75, 0.125, 0.03125);
    float inn = rc.z * (1.0 - 2.0 * rc.w), nr = 1.0 - smoothstep(0.012, 0.04, pPx);
    vec2 at = rc.xy + rc.z * rc.w + fract(vPUv) * inn;
    vec4 t = textureGrad(uPCol, at, pGx * inn, pGy * inn);
    pCol *= mix(vec3(1.0), t.rgb * 2.0, nr);
#ifdef P_SKN
    pNt.xy = textureGrad(uPNrm, at, pGx * inn, pGy * inn).xy * 2.0 - 1.0; pNk = nr;
#endif
    if (pat == 45) { pRough = 0.95; pSheen = 0.5; pWrap = 0.5; pSSS = vec3(1.0, 0.95, 0.85); }
    else { pRough = vPMat.x + 0.12 * (t.a - 0.5) * nr; pSheen = clamp(0.03 / max(dot(pCol, vec3(0.3, 0.59, 0.11)), 0.02), 0.2, 0.7); pWrap = 0.25; pSSS = vec3(1.0, 0.85, 0.75); }
  } else if (pat == 41 || pat == 43) {
    // hair and beard repeat a tile of strands (parts.py: their uv starts at 8), across and, folded, along; a bird's plumage and the
    // skin are painted for their place. Far away the tile fades to its mean before the mips mix it with its neighbours
    bool hr = pat == 43 && vPUv.x > 4.0;
    float inn = 0.25 * 0.96875, nr = hr ? 1.0 - smoothstep(0.012, 0.04, pPx) : 1.0;
    vec2 at = hr ? vec2(0.5) + 0.25 * 0.015625 + vec2(fract(vPUv.x), abs(1.0 - 2.0 * fract(vPUv.y * 0.5))) * inn : pUv, gx = hr ? pGx * inn : pGx, gy = hr ? pGy * inn : pGy;
    vec4 t = textureGrad(uPCol, at, gx, gy);
#ifdef P_DETAIL
    // hair: strand by strand at the roots' edge; opaque inside. Farther than the strands resolve the edge is the shell's own
    if (hr && t.a < ed) discard;
#endif
    pCol *= mix(vec3(1.0), t.rgb * 2.0, nr);
    if (pat == 41 && vPHair.x >= 0.0) pCol = mix(pCol, vPHair, t.a);
    if (pat == 43) { pRough = 0.62; pWrap = 0.22; pSSS = vec3(1.0, 0.8, 0.65); }
#ifdef P_SKN
    vec3 n = textureGrad(uPNrm, at, gx, gy).xyz;
    pRough = n.z;
    pNt.xy = (n.xy * 2.0 - 1.0); pNk = pat == 43 ? 0.7 * nr : k;
#endif
  } else {
    vec4 n = textureGrad(uPCloth, pUv, pGx, pGy);
    if (pat == 48) pCol = mix(vPStripe, pCol, n.a);        // the woven stripes (clavi)
    pNt.xy = n.xy * 2.0 - 1.0; pNk = k;
    // the hollows of the folds and the inner faces hold less light
    pCol *= mix(0.42, 1.0, n.z) * (1.0 - 0.75 * ed);
    float m = pat >= 47 ? 4.85 : 3.0;                      // metres of cloth to the atlas (parts.py WOOL_M, CLOTH_M)
    pUv *= m; pPx *= m;
    pat = pat == 42 ? 2 : pat == 44 ? 8 : 3;
  }
  pNt.z = sqrt(max(0.05, 1.0 - dot(pNt.xy, pNt.xy)));
}
// specular colour override (F0) for cloth that mixes metal and dyed strands; < 0 = the material's own
vec3 pSpec = vec3(-1.0);
#if defined(P_G_KG)
// the ephod's gold foil strands (4 of 28 per thread) make the even far colour glint gold
if (pat == 7) pSpec = mix(vec3(0.04), P_GOLD, 0.2);
#endif
// derivatives are taken here, never inside a pattern branch (gradients in flow control make the D3D compiler
// flatten every branch — compile times of many seconds per program on ANGLE)

if (pat == 1 || pat == 19 || pat == 25 || pat == 34 || pat == 41) {
  // skin: light scattered under it carries past the terminator, red-shifted (blood) — qa-r1 a little wider and redder
  pWrap = 0.52; pSSS = vec3(1.0, 0.56, 0.42);
  pCol *= mix(vec3(1.0, 0.985, 0.955), vec3(0.955, 1.0, 0.955), vPSeed); // per-figure undertone: tan … olive
}
#ifdef P_DETAIL
{
  vec2 uv = pUv;
  float fold = pPrep ? 0.5 : pNoise(vec2(uv.x * 13.0 + vPSeed * 7.0, uv.y * 1.4));   // (a draped garment has its own folds)
#if defined(P_G_BEAST) || defined(P_G_FIG) || defined(P_G_FLESH)
  if (pat == 1) { // skin: pores and mottling, slightly sheened
    float f = P_NY(0.007);
    float n = mix(0.5, pNoise(uv * 140.0), f);
    float m = pNoise(uv * 9.0 + vPSeed * 3.0);
    pCol *= (0.95 + 0.08 * n) * mix(vec3(1.0), vec3(1.04, 0.97, 0.95), m);
    pRough = 0.48 + 0.14 * n;
    pH += 0.00008 * n * f;
    pSheen = 0.12;
  }
#endif
#if defined(P_G_FIG) || defined(P_G_PROP)
  if (pat == 2 || pat == 8) { // linen: meshubetzet box weave (ketonet) / plain (migba'at, avnet YK)
#ifndef P_PROP
    if (uv.y > 5.0) { float zv = uv.y - (uv.y > 15.0 ? 20.0 : 10.0); pH += P_NY(0.027) * (uv.y > 15.0 ? pGatherH(uv.x, zv) : pElbowH(uv.x, zv)); uv.y = zv; }
#endif
    // (the chequer is of a fine twisted linen: checks of 4 mm, faint; at 8.5 mm it read as graph paper)
    float cell = pat == 2 ? 0.004 : 0.003;
    vec2 c = uv / cell;
    vec2 f = abs(fract(c) - 0.5);
    float box = max(f.x, f.y);
    // each 'box' a softly raised cushion of floats, the boxes set off by shallow sunken lines
    float groove = smoothstep(0.3, 0.5, box);
    float fade = P_NY(cell * 0.4);
    pCol *= 1.0 - 0.045 * mix(0.38, groove, fade);   // 0.38 = the groove's mean coverage
    // (gate-people: 0.18 mm, was 0.45 — an amplitude that never shaded before pPerturb was fixed; at full height the boxes read
    // as quilting within arm's reach)
    pH += 0.00007 * (1.0 - groove) * (1.0 - box) * fade;
    pH += 0.0035 * fold;
    // the fine thread texture and the slight slub of hand-spun linen
    float th = pNoise(vec2(uv.x * 900.0, uv.y * 60.0));
    pCol *= 0.975 + 0.05 * mix(0.5, pNoise(uv * 35.0), P_NY(0.028)) + 0.03 * (th - 0.5) * P_NY(0.0012);
    pSheen = 0.5;
    pTrans = 0.32;
  }
#endif
#if defined(P_G_FIG) || defined(P_G_KG) || defined(P_G_PROP)
  if (pat == 3 || pat == 15 || pat == 6) { // wool (tunics, mantles), clavi stripes, techelet twill
#ifndef P_PROP
    if (uv.y > 5.0) { float zv = uv.y - (uv.y > 15.0 ? 20.0 : 10.0); pH += 1.3 * P_NY(0.027) * (uv.y > 15.0 ? pGatherH(uv.x, zv) : pElbowH(uv.x, zv)); uv.y = zv; }
#endif
    float fade = P_NY(0.006);
    float n = mix(0.5, pNoise(uv * 170.0), fade);
    pCol *= 0.93 + 0.12 * n + 0.06 * (pNoise(uv * 23.0) - 0.5);
    if (pat == 6) pCol *= 1.0 - 0.07 * mix(0.5, step(0.5, fract((uv.x + uv.y) / 0.0035)), P_NY(0.0025));
    // qa-r1: the hand-spun weave — a fine diagonal twill rib within reach, and a roughness that varies with the slub of
    // the yarn and the nap rubbed down on the folds' ridges (a constant roughness read as paper)
    float tw = mix(0.5, 0.5 + 0.5 * sin((uv.x + uv.y) * 2513.0), P_NY(0.0025));
    pH += 0.0058 * fold + 0.0003 * (n - 0.5) * fade + 0.00005 * (tw - 0.5) * P_NYB(0.0025);
    pRough = clamp(vPMat.x * (0.9 + 0.14 * n) + 0.06 * (pNoise(uv * 41.0 + 3.7) - 0.5) - 0.07 * fold, 0.55, 1.0);
    if (pat == 15) {
      // clavi: two narrow stripes woven in, about 1.1 cm wide, either side of the neck opening, running over the shoulders
      // from the hem in front to the hem behind (Judean tunics of the period, reconstruction)
      float d = abs(abs(uv.x) - 0.098);
      float w = 0.0055;
      float s = 1.0 - smoothstep(w - pPx, w + pPx, d);
      pCol = mix(pCol, vPStripe * (0.9 + 0.1 * n), s * 0.92);
    }
    // (gate-people-r2: 0.45 → 0.2 — the sheen lobe lit the mantles' turning edges as a satin rim: plastic, cardboard)
    pSheen = 0.2;
    pTrans = pat == 6 ? 0.06 : 0.12;
    pWrap = 0.15;
  }
#endif
#if defined(P_G_FLESH) || defined(P_G_KG) || defined(P_G_PROP)
  if (pat == 4) { // metal: soft hammer marks
    float n = pNoise(uv * 55.0);
    float hm = pNoise(uv * 160.0);
    pRough = clamp(pRough * (0.75 + 0.5 * n), 0.05, 1.0);
    pH += 0.00025 * n + 0.00012 * hm * P_NY(0.006);
  }
#endif
#if defined(P_G_FIG) || defined(P_G_PROP)
  if (pat == 5) { // avnet: linen wound winding on winding, embroidered (rokem) with wool in techelet,
    // argaman and tola'at shani - the design shows on one face (Rambam Klei HaMikdash 8:1, 8:15, 8:19)
    // the motif repeats every 2.6 cm: it is drawn while that period spans >= 4 px (P_NY of the motif, not of the
    // thread), then fades to its average — which is baked into the vertex colour (human.js AVNET_AVG), so the
    // band reads coloured at any distance and where the pattern is not drawn at all (low tier LOD1+)
    float fd = P_NY(0.026);
    // a row of diamonds between two argaman rails, the diamonds alternating techelet / tola'at shani with an
    // argaman heart; a small linen gap between motifs
    vec2 q = vec2(fract(uv.x / 0.026) - 0.5, uv.y / 0.03);
    float dd = abs(q.x) * 1.15 + abs(q.y) * 0.95;
    float dia = 1.0 - smoothstep(0.36, 0.42, dd);
    float inner = 1.0 - smoothstep(0.13, 0.18, dd);
    float rail = 1.0 - smoothstep(0.025, 0.045, abs(abs(q.y) - 0.62));
    float k = mod(floor(uv.x / 0.026), 2.0);
    vec3 dye = k < 0.5 ? P_TECH : P_SHANI;
    vec3 ground = P_LINEN * (pCol / max(vec3(1e-3), P_AVNET_AVG)); // linen, carrying the vertex shading
    vec3 design = mix(mix(ground, dye, dia), P_ARG, inner);
    design = mix(design, P_ARG, rail);
    pCol = mix(pCol, design, fd);
    pH += 0.0003 * max(dia, rail) * fd;
    pCol *= 0.97 + 0.05 * mix(0.5, pNoise(uv * 160.0), P_NY(0.004));
    pSheen = 0.4;
    pTrans = 0.15;
  }
#endif
#if defined(P_G_KG)
  if (pat == 7) { // ephod / choshen / cheshev: plain weave of ~1 mm composite threads, each twisted from
    // 28 strands - 6 techelet, 6 argaman, 6 tola'at shani, 6 shesh and 4 of beaten gold (Yoma 72a; Rashi Shemot
    // 28:6) - so the cloth is one even colour with a gold sparkle; the dyes show within a metre or so.
    // It is weaver's work (ma'aseh choshev), its figure seen on both faces (Rambam Klei HaMikdash 8:15); which figure is not
    // told. With every thread alike only the turn of the twist can draw it: a lattice with the gold uppermost, the wools in its
    // fields, 2.4 cm (reconstruction), fading to the even colour
    vec2 c = uv / 0.0011;
    vec2 cell = floor(c), f = fract(c);
    bool alongX = mod(cell.x + cell.y, 2.0) < 1.0;
    float along = alongX ? c.x : c.y, across = alongX ? f.y : f.x;
    float slot = mod(floor(fract(along * 0.55 + across * 0.9) * 14.0), 14.0);
    vec3 strand = slot < 12.0 ? (mod(slot, 4.0) < 1.0 ? P_TECH : mod(slot, 4.0) < 2.0 ? P_ARG : mod(slot, 4.0) < 3.0 ? P_SHANI : P_LINEN) : P_GOLD;
    float isGold = step(11.5, slot);
    float round_ = 1.0 - pow(abs(across - 0.5) * 2.0, 2.0);
    float fs = P_NY(0.0011), fw = P_NY(0.0022);
    vec3 avg = pCol;  // the woven average, baked into the vertex colour (human.js EPHOD_AVG)
    vec2 a = abs(fract(uv / vec2(0.024, 0.032)) - 0.5) * 2.0;
    float e = abs(a.x + a.y - 1.0), ff = P_NY(0.012), gold = max(1.0 - smoothstep(0.16, 0.24, e), smoothstep(0.7, 0.78, e));
    avg *= mix(vec3(1.0), mix(vec3(0.84, 0.80, 1.05), vec3(1.21, 1.27, 0.93), gold), ff);     // (their mean is one)
    // within a metre the dyes themselves: a thread turns the techelet, argaman, shani and linen up one after the other, 4 mm of
    // each, no two threads in step
    float tw = fract((alongX ? uv.x : uv.y) * 62.0 + pHash(vec2(alongX ? cell.y : cell.x, alongX ? 3.7 : 8.3))) * 4.0;
    vec3 dye = tw < 1.0 ? P_TECH : tw < 2.0 ? P_ARG : tw < 3.0 ? P_SHANI : P_LINEN;
    avg += (dye - 0.25 * (P_TECH + P_ARG + P_SHANI + P_LINEN)) * (0.55 - 0.25 * gold) * P_NY(0.0026);
    fs *= 0.6;
    pCol = mix(avg, strand * (0.8 + 0.25 * round_), fs) * (0.95 + 0.07 * mix(0.5, pNoise(uv * 90.0), P_NY(0.011)));
    pMetal = mix(mix(vPMat.y, gold * 0.7, ff), isGold * 0.95, fs);
    pRough = mix(mix(vPMat.x, mix(0.75, 0.34, gold), ff), mix(0.62, 0.28, isGold), fs);
    pSpec = mix(pSpec, isGold > 0.5 ? P_GOLD : vec3(0.04), fs);
    pH += 0.00025 * round_ * fw + 0.0003 * gold * ff + 0.002 * fold;
  }
#endif
#if defined(P_G_BEAST) || defined(P_G_FIG)
  if (pat == 9) { // hair (scalp, beard): locks of strands
    float fade = P_NY(0.0024);
    float n = mix(0.5, pNoise(vec2(uv.x * 420.0, uv.y * 30.0)), fade);
    float clump = pNoise(vec2(uv.x * 90.0, uv.y * 8.0));
    // gate-people-r2: CLUMPED LOCKS instead of ruled lines (two sines across the hair, ≈ 1.9 and 0.24 cm, read from 2–4 m as
    // a grey cap ruled with lines — a beanie). The hair is cut into locks along its fall: a lock ≈ 2.2 cm wide whose edges
    // waver, each lock-segment (≈ 5 cm along the hair, staggered per lock) its own tone, the partings between them dark, and
    // its rounded body in the relief; finer locks of ≈ 0.8 cm inside within reach. Fades to its mean before it aliases.
    // (the warps reuse the clump and strand noise above, one hash per lock: each pNoise is four hashes inlined, and the
    // figure programs' compile time on ANGLE grows with every one)
    float lx = (uv.x + 0.012 * (clump - 0.5)) * 45.0;
    float li = floor(lx), lf = fract(lx);
    float lh = pHash(vec2(li, 3.1));
    float ls = floor(uv.y * 20.0 + lh * 3.0);
    float lt = fract(lh * 17.31 + ls * 0.618034);                       // each lock-segment its own tone
    float le = 2.0 * lf - 1.0;
    float lockP = 1.0 - le * le;                                         // a lock's rounded body: 0 at its edges
    float lfar = P_NY(0.022);
    float le2 = 2.0 * fract(lx * 2.8 + 0.8 * (n - 0.5)) - 1.0;
    float lockQ = mix(0.6, 1.0 - le2 * le2, P_NY(0.008));
    pCol *= mix(1.0, (0.72 + 0.5 * lt) * mix(0.62, 1.0, smoothstep(0.0, 0.45, lockP)) * (0.9 + 0.12 * lockQ), lfar);
    pCol *= mix(0.86, 1.08, clump) * (0.88 + 0.24 * n);
    // strands: fine ridges along the hair (v) stretch the specular lobe across them — an anisotropic sheen
    float ridge = mix(0.5, 0.5 + 0.5 * sin(uv.x * 2600.0 + clump * 6.0), P_NY(0.0012));
    pRough = 0.52 + 0.16 * n + 0.1 * (1.0 - clump) + 0.08 * (1.0 - lockP) * lfar;
    pH += 0.00018 * n * P_NYB(0.0024) + 0.0012 * clump + 0.00005 * (ridge - 0.5) * P_NYB(0.0012)
      + (0.0014 * lockP + 0.0004 * lockQ) * P_NYB(0.022);
    pWrap = 0.25; pSSS = vec3(1.0, 0.8, 0.65);
  }
#endif
#if defined(P_G_BEAST) || defined(P_G_FIG)
  if (pat == 23 || pat == 35) { // hair shells / long coat: locks thinning toward the outer layer
    float t = vPMat.y; pMetal = 0.0;
    // qa-r2: two scales of lock — strands within reach, and clumps (≈ 1.5 cm across, ≈ 9 cm along the hair) from
    // ~1 m out, so a shell keeps a broken outline at 2–6 m. With the strands alone (3.5 mm) the shells were discarded
    // beyond ~1.2 m and from 2 m on the hair and beard were their solid caps: a helmet with a hard edge and a mask.
    float fine = pNoise(vec2(uv.x * 260.0, uv.y * 24.0)) * 0.65 + pNoise(vec2(uv.x * 700.0, uv.y * 50.0)) * 0.35;
    float coarse = pNoise(vec2(uv.x * 70.0, uv.y * 9.0)) * 0.7 + pNoise(vec2(uv.x * 150.0, uv.y * 15.0)) * 0.3;
    float lk = mix(fine, coarse, smoothstep(0.0008, 0.0018, pPx));
    if (pat == 23 || t > 0.0) {                                // shells (not the solid long coat): alpha-tested
      float far = smoothstep(0.0055, 0.0095, pPx);            // the clumps unresolvable: the shell fades away
      if (lk < mix(0.42, 0.72, t) || far > pIGN(gl_FragCoord.xy)) discard;
    }
    pCol *= 0.8 + 0.4 * lk;
    pRough = pat == 35 ? 0.62 : 0.56;   // a long animal coat is duller than combed human hair (qa-r1: hair a dull sheen)
    // gate-people: the long coat's sheen along the locks (a black goat's form reads by it) and lock relief that holds out
    // (the sheen colour is pCol × pSheen: for a black coat that is nothing, yet black hair shines — so its brightness is held
    // near a 4–5 % grey, in the coat's own hue)
    if (pat == 35) { pSheen = clamp(0.05 / max(dot(pCol, vec3(0.3, 0.59, 0.11)), 0.02), 0.45, 2.5); pH += 0.0012 * coarse; }
    pH += 0.0002 * lk;
    pWrap = 0.3; pSSS = vec3(1.0, 0.8, 0.65);
  }
#endif
#if defined(P_G_BEAST) || defined(P_G_FLESH)
  if (pat == 10) { // fleece: dense locks (~1.5-3 cm) with dark crevices, fine crimp inside each lock
    vec2 w2 = uv * 48.0 + vec2(pNoise(uv * 17.0), pNoise(uv * 17.0 + 5.3)) * 1.8;
    float lock = pNoise(w2);
    float l2 = smoothstep(0.28, 0.78, lock);
    float fl = P_NY(0.02);
    float fine = mix(0.5, pNoise(uv * 230.0), P_NY(0.0045));
    float crimp = mix(0.5, 0.5 + 0.5 * sin((uv.y + 0.3 * pNoise(uv * 60.0)) * 900.0), P_NY(0.0025));
    pCol *= 0.8 + mix(0.12, 0.28 * l2, fl) + 0.07 * (fine - 0.5) + 0.04 * (crimp - 0.5) + 0.05 * (pNoise(uv * 5.0) - 0.5);
    pCol = mix(pCol, pCol * vec3(0.9, 0.82, 0.68), (1.0 - l2) * fl * 0.6);   // lanolin and dust in the crevices
    pH += 0.005 * l2 * fl + 0.0002 * (fine - 0.5) * P_NYB(0.0045);
    pRough = 0.95;
    pSheen = 0.6;
    pWrap = 0.55; pSSS = vec3(1.0, 0.95, 0.85);
  }
#endif
#if defined(P_G_PROP)
  if (pat == 11) { // wood
    float n = mix(0.5, pNoise(vec2(uv.x * 90.0, uv.y * 7.0)), P_NY(0.011));
    float ring = mix(0.5, 0.5 + 0.5 * sin(uv.x * 400.0 + pNoise(uv * vec2(20.0, 3.0)) * 6.0), P_NY(0.004));
    pCol *= 0.74 + 0.3 * n + 0.08 * (ring - 0.5);
    pH += 0.0003 * n;
  }
  if (pat == 40) { // bark of the pile's wood (Tamid 2:3): u round the branch, v along it. The roughness channel picks the
    // bark: smooth fig (≤ 0.8) with lenticels and faint rings, or the furrowed ridges of walnut / oil-wood (≥ 0.92)
    float deep = smoothstep(0.82, 0.92, vPMat.x);
    float fur = pNoise(vec2(uv.x * 85.0, uv.y * 6.0) + vec2(pNoise(uv * vec2(9.0, 2.0)) * 3.0, 0.0));
    float ridge = mix(0.5, 1.0 - abs(2.0 * fur - 1.0), P_NY(0.012));
    float mot = pNoise(uv * vec2(14.0, 5.0) + 1.7);
    // plates a hand's breadth long, split by dark cracks; in patches the bark is off and the bast shows, red-brown
    float pn = pNoise(vec2(uv.x * 62.0 + 2.6 * mot, uv.y * 15.0) + 11.0), pl = clamp((pn - 0.5) * 2.1 + 0.5, 0.0, 1.0);
    float crk = smoothstep(0.0, 0.11, abs(pNoise(vec2(uv.x * 40.0 + 2.0 * mot, uv.y * 9.0) + 31.0) - 0.5));
    mot = clamp((mot - 0.5) * 1.8 + 0.5, 0.0, 1.0);
    float off = smoothstep(0.72, 0.8, pNoise(uv * vec2(7.0, 3.2) + 23.0) + 0.25 * (pl - 0.5));
    float len = smoothstep(0.86, 0.94, pNoise(vec2(uv.x * 160.0, uv.y * 500.0))) * P_NY(0.005) * (1.0 - deep);
    float rings = mix(0.5, pNoise(vec2(uv.x * 4.0, uv.y * 60.0)), P_NY(0.01)) * (1.0 - deep);
    pCol *= mix(0.62 + 0.55 * mot + 0.22 * pl + 0.1 * (rings - 0.5), (0.6 + 0.7 * ridge) * (0.42 + 0.58 * crk) * (0.56 + 0.9 * pl) * (0.8 + 0.4 * mot), deep);
    pCol = mix(pCol, vec3(0.19, 0.12, 0.075) * (0.7 + 0.5 * pl), off * 0.7);
    pCol = mix(pCol, pCol * vec3(0.78, 0.76, 0.72), len);                      // lenticels: small faint dashes
    pCol = mix(pCol, pCol * vec3(0.92, 1.02, 0.9), smoothstep(0.7, 0.85, mot) * 0.5);   // a greenish film in places
    pRough = mix(0.72, 0.9, deep);
    pH += mix(0.0002 * (mot - 0.5) - 0.0003 * len, 0.0018 * (ridge - 0.5) + 0.0022 * (crk - 0.7), deep) * (1.0 - 0.7 * off);
  }
#endif
#if defined(P_G_BEAST) || defined(P_G_FLESH) || defined(P_G_PROP)
  if (pat == 12) { // horn / hoof: growth rings, ridged
    float f = P_NY(0.006);
    float r = fract(uv.y / 0.012);
    pCol *= 0.85 + 0.2 * mix(0.5, smoothstep(0.3, 0.7, r), f);
    pCol *= 0.92 + 0.14 * pNoise(vec2(uv.x * 80.0, uv.y * 8.0));
    pH += 0.0005 * (1.0 - abs(2.0 * r - 1.0)) * f;      // (up and down: a step back to 0 would be drawn as a line of bright specks)
  }
#endif
#if defined(P_G_KG) || defined(P_G_PROP)
  if (pat == 13) { // gem: polished cabochon
    // (a deep body, a little cloudy: at full strength the colours read as enamel)
    pRough = 0.05;
    if (uv.y > 5.0) {     // stones of several colours (human.js STONES), measured in half widths of the stone
      bool all = uv.y > 15.0;
      vec2 q = uv - vec2(0.0, all ? 20.0 : 10.0);
      float t = q.y + 0.22 * q.x + 0.35 * (pNoise(q * 2.3 + 7.0) - 0.5), e = max(0.05, pPx);
      if (all) {
        t += 0.5 * q.x + 0.8 * (pNoise(q * 1.7 + 3.0) - 0.5);
        vec3 c = 0.5 + 0.5 * cos(6.2832 * (t * 0.8 + vec3(0.02, 0.30, 0.62)));      // (a jasper: earth colours, green, blue-grey, wine)
        pCol *= mix(vec3(0.24, 0.17, 0.13), c * c * vec3(0.50, 0.36, 0.34) + 0.02, 0.55) * (0.7 + 0.6 * pNoise(vec2(t * 14.0, 1.0)));
      } else pCol *= mix(mix(vec3(0.40, 0.012, 0.014), vec3(0.012), smoothstep(-0.27 - e, -0.27 + e, t)), vec3(0.78, 0.76, 0.70), smoothstep(0.27 - e, 0.27 + e, t));
      uv = q * 0.012;
    }
    pCol *= 0.5 + 0.35 * pNoise(uv * 110.0);
  }
#endif
#if defined(P_G_KG)
  if (pat == 14) { // the Tzitz: gold band with its raised inscription
    float gl = textureGrad(uPGlyph, vec2(uv.x, 1.0 - uv.y), pGx, -pGy).r;
    pCol *= 1.0 - 0.45 * gl;
    pRough = 0.22 + 0.3 * gl;
    pH += 0.0006 * gl;
  }
#endif
#if defined(P_G_FLESH) || defined(P_G_PROP)
  if (pat == 16) { // reed / willow basketry: over-under plaits
    vec2 c = floor(uv / 0.012);
    vec2 fq = fract(uv / 0.012) - 0.5;
    float ch = mod(c.x + c.y, 2.0);
    float rnd = 1.0 - 4.0 * (ch > 0.5 ? fq.y * fq.y : fq.x * fq.x);
    float f = P_NY(0.012);
    pCol *= 0.8 + 0.25 * mix(0.6, rnd, f) * (0.85 + 0.3 * pNoise(uv * 80.0));
    pH += 0.0012 * rnd * f;
  }
#endif
#if defined(P_G_FLESH)
  if (pat == 17) { // meat (cut faces): dark muscle grain, continuous marbling veins of fat, wet
    float grain = mix(0.5, pNoise(vec2(uv.x * 30.0, uv.y * 140.0)), P_NY(0.007));
    float v1 = 1.0 - abs(2.0 * pNoise(uv * vec2(28.0, 46.0) + 3.1) - 1.0);
    float v2 = 1.0 - abs(2.0 * pNoise(uv * vec2(64.0, 41.0) + 7.7) - 1.0);
    float vein = smoothstep(0.86, 0.97, v1) * 0.9 + smoothstep(0.9, 0.98, v2) * 0.6;
    vein *= mix(0.35, 1.0, P_NY(0.006));
    pCol *= 0.82 + 0.3 * grain;
    pCol = mix(pCol, vec3(0.72, 0.6, 0.47), clamp(vein, 0.0, 1.0));
    pRough = 0.24 + 0.1 * vein;
    pH += 0.0004 * grain - 0.0003 * vein;
    pSheen = 0.25;
    pWrap = 0.3; pSSS = vec3(1.0, 0.3, 0.25);
  }
#endif
#if defined(P_G_FLESH)
  if (pat == 20) { // fat and fell of a flayed carcass: creamy, glossy membrane; red muscle shows where thin
    float n = pNoise(uv * 16.0) * 0.65 + pNoise(uv * 41.0) * 0.35;
    // where the fell is thin the red muscle shows through (the flayed limbs and lower legs, roughness <= 0.34);
    // the loose fat (the peder, roughness 0.42) stays creamy
    float expo = 1.0 - smoothstep(0.35, 0.4, vPMat.x);
    float thin = smoothstep(mix(0.52, 0.4, expo), mix(0.8, 0.7, expo), n) * mix(1.0, 1.15, expo);
    float fascia = 1.0 - abs(2.0 * pNoise(uv * vec2(55.0, 22.0)) - 1.0);
    fascia = smoothstep(0.88, 0.98, fascia) * P_NY(0.006);
    pCol = mix(pCol, pCol * vec3(0.62, 0.33, 0.27), thin * 0.75);
    pCol = mix(pCol, vec3(0.86, 0.8, 0.72), fascia * 0.4);
    pRough = 0.28 + 0.15 * (1.0 - thin);
    pH += 0.0009 * n;
    pSheen = 0.3;
    pWrap = 0.35; pSSS = vec3(1.0, 0.45, 0.35);
  }
#endif
#if defined(P_G_BEAST) || defined(P_G_FIG) || defined(P_G_PROP)
  if (pat == 18) { // cords / tzitzit strands
    pCol *= 0.88 + 0.16 * mix(0.5, step(0.5, fract((uv.y + uv.x) / 0.004)), P_NY(0.004));
  }
#endif
#if defined(P_G_BEAST) || defined(P_G_FLESH)
  if (pat == 21) { // short animal coat (bull, goat face): flowing strands, patchy tone
    float f = P_NY(0.003);
    float st = mix(0.5, pNoise(vec2(uv.x * 260.0, uv.y * 36.0)), f);
    float pch = pNoise(uv * 6.0);
    pCol *= (0.86 + 0.24 * st) * (0.9 + 0.2 * pch);
    pRough = 0.58 + 0.2 * st;
    pH += 0.0002 * (st - 0.5) * P_NYB(0.003) + 0.0015 * pNoise(uv * 24.0);
    pSheen = clamp(0.04 / max(dot(pCol, vec3(0.3, 0.59, 0.11)), 0.02), 0.35, 2.0);   // (as the long coat: a black coat shines too)
    pWrap = 0.3; pSSS = vec3(1.0, 0.85, 0.75);
  }
#endif
#if defined(P_G_FIG)
  if (pat == 26) { // wound linen (migba'at, mitznefet): a strip wound over itself - every winding laps the
    // last with a crisp edge and a little shadow under it; fine linen thread and soft creases inside each strip
    float P = 0.03;   // human.js WOUND_PITCH (qa-r2: the bands are modelled; 2.2 cm → 3 cm)
    float ph = fract((uv.x + uv.y) / P);
    float fe = P_NY(P);
    // ph runs up each band: its lower edge (ph ≈ 0) is the lip lying over the band below, rounded and proud; up the band
    // the cloth falls away under the next winding, whose lip shades the band's top (qa-r2: as the geometry, human.js wound)
    float lipR = smoothstep(0.0, 0.12, ph);
    pH += 0.0012 * lipR * (1.0 - ph) * fe;
    float shd = smoothstep(0.72, 1.0, ph);
    pCol *= 1.0 - (0.2 * shd + 0.06 * (1.0 - lipR)) * fe - 0.035 * (1.0 - fe);
    float th = pNoise(vec2(uv.x * 700.0, uv.y * 700.0));
    pCol *= 0.975 + 0.04 * mix(0.5, th, P_NY(0.0016)) + 0.04 * (pNoise(vec2((uv.x + uv.y) * 40.0, (uv.x - uv.y) * 140.0)) - 0.5);
    pSheen = 0.5;
    pTrans = 0.25;
  }
#endif
#if defined(P_G_BEAST) || defined(P_G_PROP)
  if (pat == 28) { // rope: two-ply twist of fibre
    float f = P_NY(0.006);
    float ply = abs(fract(uv.y / 0.009 + uv.x / 0.012) - 0.5) * 2.0;
    pCol *= 0.78 + 0.32 * mix(0.6, 1.0 - ply * ply, f) * (0.85 + 0.3 * pNoise(uv * 300.0));
    pH += 0.0006 * (1.0 - ply * ply) * f;
    pRough = 0.92;
  }
#endif
#if defined(P_G_PROP)
  if (pat == 29) { // salt: coarse crystals that sparkle
    vec2 c = floor(uv / 0.0018);
    float h = pHash(c);
    float f = P_NY(0.0018);
    pCol *= 0.9 + 0.16 * mix(0.5, h, f);
    pRough = mix(0.5, h > 0.82 ? 0.08 : 0.55, f);
    pH += 0.0004 * h * f;
  }
#endif
#if defined(P_G_PROP)
  if (pat == 30) { // bread crust: browned blisters, flour dust
    float n = pNoise(uv * 60.0), b = pNoise(uv * 18.0);
    pCol *= mix(vec3(1.0), vec3(0.72, 0.55, 0.38), smoothstep(0.45, 0.8, b) * 0.7) * (0.92 + 0.12 * n);
    pH += 0.0012 * b + 0.0003 * n;
    pRough = 0.8;
  }
#endif
#if defined(P_G_PROP)
  if (pat == 31) { // fine flour (solet): matte, faintly grainy
    pCol *= 0.96 + 0.06 * mix(0.5, pNoise(uv * 600.0), P_NY(0.002));
    pRough = 0.97;
  }
#endif
#if defined(P_G_FLESH) || defined(P_G_PROP)
  if (pat == 32) { // liquid surface (oil, wine, water, blood)
    pRough = 0.04;
    pH += 0.00015 * pNoise(uv * 40.0);
  }
#endif
#if defined(P_G_BEAST) || defined(P_G_FLESH) || defined(P_G_PROP)
  if (pat == 33) { // feathers: overlapping rows of feather tips with paler edges
    vec2 c = uv / vec2(0.009, 0.007);
    vec2 cf = fract(c + vec2(0.5 * mod(floor(c.y), 2.0), 0.0)) - vec2(0.5, 0.0);
    float tip = smoothstep(0.55, 0.45, length(cf * vec2(1.0, 1.4)));
    float f = P_NY(0.008);
    pCol *= 0.86 + mix(0.12, 0.24 * tip, f);
    pH += 0.0004 * tip * f;
    pSheen = 0.5;
    pRough = 0.6;
    pWrap = 0.3;
  }
#endif
#if defined(P_G_BEAST) || defined(P_G_FLESH)
  if (pat == 36) { // muzzle: moist, dark, finely pebbled
    float n = pNoise(uv * 400.0);
    pCol *= 0.88 + 0.2 * mix(0.5, n, P_NY(0.003));
    pRough = 0.3 + 0.2 * n;
    pH += 0.0002 * n * P_NY(0.003);
    pWrap = 0.25; pSSS = vec3(1.0, 0.5, 0.4);
  }
#endif
#if defined(P_G_FLESH)
  if (pat == 39) { // charred on the pyre: a cracked black crust over roasted meat, greasy where the fat ran (Tamid 2:1)
    // a black, matt, blistered crust broken into plates by a network of fissures; deep in the fissures the roasted
    // meat shows dark red-brown; grey-white ash settled on it; only small spots wet with fat. (A brown roast tone over
    // half the surface and broad greasy patches read as smooth leather with a sheen, and lit the cut ends' edges white.)
    vec2 w = uv * 42.0 + vec2(pNoise(uv * 17.0), pNoise(uv * 17.0 + 3.7)) * 2.4;
    float cell = pNoise(w);
    float crack = (1.0 - smoothstep(0.0, 0.085, abs(cell - 0.5))) * smoothstep(0.25, 0.55, pNoise(uv * 11.0 + 7.1)) * P_NY(0.014);
    float blister = smoothstep(0.55, 0.9, pNoise(uv * 70.0 + 1.3)) * P_NY(0.004);
    float n = mix(0.5, pNoise(uv * 150.0), P_NY(0.005));
    pCol *= 0.45 + 0.5 * n;
    float thin = smoothstep(0.62, 0.9, pNoise(uv * 4.5 + 5.3));               // here and there the crust is thinner
    pCol = mix(pCol, vec3(0.016, 0.007, 0.004), thin * 0.35);
    pCol = mix(pCol, vec3(0.012, 0.004, 0.002), crack * 0.9);                // the fissures: dark, a little red deep in them
    pCol += vec3(0.01, 0.0015, 0.0) * crack * smoothstep(0.03, 0.0, abs(cell - 0.5));
    float ash = smoothstep(0.72, 0.86, pNoise(uv * 48.0 + 11.7)) * smoothstep(0.35, 0.7, pNoise(uv * 5.0 + 3.1)) * P_NY(0.006);
    pCol = mix(pCol, vec3(0.07, 0.067, 0.064), ash * 0.35);
    float grease = smoothstep(0.8, 0.95, pNoise(uv * 9.0 + 2.0)) * (1.0 - ash) * (1.0 - crack);
    pRough = mix(mix(0.9, 0.55, grease), 0.98, ash);
    pH += 0.0016 * cell - 0.0016 * crack + 0.0005 * blister + 0.0002 * n + 0.0003 * ash;
    pSheen = 0.0;
  }
  if (pat == 38) { // the inner face of a flayed hide: pale fascia, fine vessels
    float v = 1.0 - abs(2.0 * pNoise(uv * vec2(30.0, 50.0)) - 1.0);
    pCol = mix(pCol, pCol * vec3(0.85, 0.5, 0.45), smoothstep(0.9, 0.98, v) * P_NY(0.006) * 0.6);
    pRough = 0.35;
    pSheen = 0.2;
  }
#endif
}
#endif
#if defined(P_PROP) && !defined(P_DETAIL)
if (pat == 40) { // bark at a few steps' distance (low's nearest too): the plates, the cracks between them, bare patches
  float deep = smoothstep(0.82, 0.92, vPMat.x), pl = clamp((pNoise(vec2(vPUv.x * 62.0, vPUv.y * 15.0) + 11.0) - 0.5) * 2.1 + 0.5, 0.0, 1.0), fur = pNoise(vec2(vPUv.x * 85.0, vPUv.y * 6.0) + 3.0);
  float crk = smoothstep(0.0, 0.11, abs(pNoise(vec2(vPUv.x * 40.0, vPUv.y * 9.0) + 31.0) - 0.5));
  pCol *= mix(0.6 + 0.8 * pl, (0.65 + 0.6 * mix(0.5, fur, P_NY(0.02))) * (0.42 + 0.58 * crk) * (0.56 + 0.9 * pl), deep);
  pCol = mix(pCol, vec3(0.19, 0.12, 0.075) * (0.7 + 0.5 * pl), 0.7 * smoothstep(0.72, 0.8, pNoise(vPUv * vec2(7.0, 3.2) + 23.0) + 0.25 * (pl - 0.5)));
}
#endif
#if defined(P_G_FIG)
if (pat == 22) { // eyeball: sclera, iris with radial fibres and a dark limbal ring, pupil; a wet cornea
  vec2 uv = vPUv;
  float r = length(uv);
  float aa = max(pPx * 0.75, 0.015);
  float ir = 0.5, pr = 0.19;
  float iris = 1.0 - smoothstep(ir - aa, ir + aa, r);
  float pupil = 1.0 - smoothstep(pr - aa, pr + aa, r);
  float ang = atan(uv.y, uv.x);
  float fib = 0.82 + 0.36 * pNoise(vec2(ang * 7.0, r * 16.0));
  // the figure's own colour: most dark to mid brown, some hazel, a few grey-green
  float ey = fract(vPSeed * 7.31 + 0.17);
  vec3 own = mix(vec3(0.060, 0.030, 0.014), vec3(0.150, 0.078, 0.032), smoothstep(0.0, 0.75, ey));
  own = mix(own, vec3(0.185, 0.125, 0.050), step(0.80, ey));
  own = mix(own, vec3(0.120, 0.130, 0.085), step(0.94, ey));
  vec3 irisC = mix(own * 0.45, own, smoothstep(pr, ir * 0.85, r)) * fib;
  irisC *= 1.0 - 0.65 * smoothstep(ir - 0.10, ir, r);
  // an off-white, veined toward the corners, darker where it turns under the lids: a bright white all round reads as a stare
  vec3 sclera = vec3(0.60, 0.565, 0.525) * (1.0 - 0.35 * smoothstep(0.5, 1.0, r)) * mix(vec3(1.0), vec3(1.0, 0.82, 0.78), smoothstep(0.45, 1.0, abs(uv.x)));
  pCol = mix(sclera, irisC, iris);
  pCol = mix(pCol, vec3(0.006), pupil);
  // the upper lid and its lashes shade the top of the eye
  pCol *= 1.0 - 0.70 * smoothstep(-0.05, 0.34, uv.y);
  // qa-r2: the catchlight — the bright sky mirrored in the wet cornea, up and to one side over the iris (both eyes alike).
  // Never thinner than a pixel; widened, it dims to keep its energy, so far off it is a faint spark, not a white blot.
  float gr = max(0.1, pPx * 0.8);
  float glint = (1.0 - smoothstep(gr * 0.55, gr, length(uv - vec2(0.19, 0.11)))) * (0.1 * 0.1) / (gr * gr);
  pCol = mix(pCol, vec3(0.92, 0.94, 0.96), clamp(glint, 0.0, 1.0) * 0.9);
  pRough = 0.07; pMetal = 0.0; pSheen = 0.0; pWrap = 0.0;
}
#endif
#if defined(P_G_BEAST) || defined(P_G_FLESH)
if (pat == 27) { // animal eye: a large dark-amber iris, horizontal oblong pupil, wet
  vec2 uv = vPUv;
  // sheep and goats: an oblong pupil lying level; cattle and birds (their uv lies at x = +4): a large, round-looking one
  bool ox = uv.x > 2.0;
  if (ox) uv.x -= 4.0;
  float r = length(uv);
  float aa = max(pPx, 0.02);
  float pup = ox ? 1.0 - smoothstep(0.52 - aa, 0.52 + aa, length(vec2(uv.x * 0.86, uv.y)))
    : 1.0 - smoothstep(1.0 - aa * 4.0, 1.0 + aa * 4.0, length(vec2(uv.x / 0.46, uv.y / 0.16)));
  vec3 irisC = pCol * (0.72 + 0.4 * pNoise(vec2(atan(uv.y, uv.x) * 6.0, r * 9.0)));
  irisC *= 1.0 - 0.6 * smoothstep(0.72, 0.98, r);
  pCol = mix(irisC, vec3(0.008), pup);
  // gate-people: the catchlight — the sky in the wet cornea, up and forward on the eye (as the human eye, pattern 22): never
  // thinner than a pixel, dimmed as it widens, so far off it is a faint spark that says "eye"
  float gr = max(0.12, pPx * 0.8);
  float glint = (1.0 - smoothstep(gr * 0.55, gr, length(uv - vec2(0.0, 0.06)))) * (0.12 * 0.12) / (gr * gr);
  pCol = mix(pCol, vec3(0.9, 0.92, 0.95), clamp(glint, 0.0, 1.0) * 0.85);
  pRough = 0.05; pMetal = 0.0; pSheen = 0.0;
}
#endif
#if defined(P_G_FIG)
if (pat == 34) { // nails
  pRough = 0.3; pSheen = 0.1;
}
#endif
#ifdef P_G_FIG
if (pat == 19 || pat == 25) { // face skin: brows, nostrils, lips, the flush of cheeks and nose; painted eyes at LOD1
  vec2 uv = vPUv;
  // a bearded man's face carries −20 in v on the front (human.js head): the beard's line is painted below
  float bearded = step(uv.y, -10.0);
  uv.y += 20.0 * bearded;
  float n = pNoise(uv * 140.0);
  pCol *= 0.96 + 0.06 * mix(0.5, n, P_NY(0.007));
  // (gate-people: drier skin 0.58–0.64 off the T-zone, ≈ 0.45 on it — a faint sheen on the forehead and nose, not a plastic
  // gloss all over; it was 0.46–0.58 everywhere)
  pRough = 0.58 + 0.06 * n;
  pSheen = 0.12;
  if (uv.y < 5.0) {
    // qa-r1: the skin's roughness varies — the forehead and nose (the T-zone) a little oilier and glossier, the cheeks
    // drier — and the colour: the nose tip and ears warmer, under the eyes a touch darker and cooler
    float tz = 0.6 * exp(-pow(uv.x / 0.018, 2.0)) * smoothstep(-0.048, -0.025, uv.y) * smoothstep(0.012, -0.004, uv.y) + 0.7 * exp(-pow(uv.x / 0.045, 2.0)) * smoothstep(0.022, 0.04, uv.y);
    pRough += -0.15 * clamp(tz, 0.0, 1.0) + 0.04 * exp(-pow((abs(uv.x) - 0.046) / 0.016, 2.0) - pow((uv.y + 0.026) / 0.016, 2.0));
    float under = exp(-pow((abs(uv.x) - 0.031) / 0.012, 2.0) - pow((uv.y + 0.0045) / 0.005, 2.0));
    pCol *= mix(vec3(1.0), vec3(0.9, 0.88, 0.92), under * 0.6);
    // qa-r2: the three zones of a face's colour (one flat tone read as a mannequin) — the forehead a little yellower; the
    // nose, cheeks and ears warmer (blood close under the skin: the flush below and the ears' own colour, human.js); the
    // jaw, chin and the upper lip cooler and greyer (a man's beard shadow, bluish; a woman's or a boy's barely)
    float zF = smoothstep(0.012, 0.042, uv.y);
    float zL = smoothstep(-0.032, -0.064, uv.y) * mix(0.35, 1.0, bearded)
      + exp(-pow(uv.x / 0.02, 2.0) - pow((uv.y + 0.049) / 0.0075, 2.0)) * mix(0.3, 0.8, bearded);
    pCol *= mix(vec3(1.0), vec3(1.025, 1.0, 0.935), zF * 0.75);
    // (gate-people-r2: the lower zone cooler and darker — a man's shaved-close beard shadow under the skin, blue-grey; it was
    // too faint to break the one orange-tan value of the face)
    pCol *= mix(vec3(1.0), vec3(0.86, 0.9, 0.98), clamp(zL, 0.0, 1.0) * 0.7);
    // the beard's shadow above its line (human.js beardTop / BEARD_PHI; the head's half-width ≈ 0.065 hs at the cheeks): hair the
    // eye cannot resolve, so the cheek line is soft at any distance and the sideburn runs into the temple's hair
    if (bearded > 0.5 && vPHair.x >= 0.0) {
      float aa = asin(clamp(abs(uv.x) / 0.065, 0.0, 1.0)) / 1.45;
      float yTop = aa < 0.28 ? mix(-0.07, -0.061, smoothstep(0.08, 0.28, aa))
        : mix(mix(-0.061, -0.008, pow(smoothstep(0.28, 0.86, aa), 0.85)), 0.038, smoothstep(0.8, 1.0, aa));
      float bs = smoothstep(yTop + 0.017, yTop - 0.002, uv.y);
      // (qa-r2: the dark of hair under the skin is bluish grey, part the hair's own colour)
      pCol = mix(pCol, mix(vPHair * 1.05, pCol * vec3(0.78, 0.81, 0.9), 0.45), 0.42 * bs);
      pRough = mix(pRough, 0.62, bs);
    }
    float ff = 1.0 - smoothstep(0.0018, 0.0036, pPx);
    float aa = max(pPx * 0.7, 0.0003);
    // gate-people: the facial planes as a height and cavity field in the face's own coordinates (units of hs, the head's
    // scale): the orbital recess under the brow ridge, the cheekbone, the nasolabial fold with the cheek's fullness above
    // it, the philtrum's two ridges, the vermilion border and the fuller lower lip, the mouth's line and the chin's crease.
    // The mesh carries these at LOD0 (48 × 36); LOD1 (26 × 18) loses everything narrower than ~1.5 cm, so there it is drawn
    // at full strength, at LOD0 at a third (fine edges only). A per-figure offset of the brow and cheekbones (vPSeed) varies
    // them with the head's morph. Analytic, so no texture and no fetch; the bump needs P_DETAIL, the cavity shade does not.
    {
      float lod1 = pat == 25 ? 1.0 : 0.35;
      float ax = abs(uv.x), sv = vPSeed - 0.5, ex = ax - 0.031, ey = uv.y - 0.008;
      float big = P_NY(0.03);
      float orb = exp(-(ex * ex) / (0.017 * 0.017) - (ey - 0.002) * (ey - 0.002) / (0.012 * 0.012));
      float browR = exp(-pow((ey - 0.0195 - 0.003 * sv) / 0.0062, 2.0)) * (1.0 - smoothstep(0.045, 0.066, ax));
      float cheekB = exp(-pow((ax - 0.047 - 0.004 * sv) / 0.014, 2.0) - pow((uv.y + 0.014) / 0.011, 2.0));
      float un = clamp((-0.036 - uv.y) / 0.032, 0.0, 1.0);
      float xc = mix(0.0145, 0.028, un);
      float nlEnv = sin(3.14159 * min(1.0, un * 1.08)) * step(uv.y, -0.034) * (bearded > 0.5 ? 0.6 : 1.0);
      float nl = exp(-pow((ax - xc) / 0.0024, 2.0)) * nlEnv;
      float nlFull = exp(-pow((ax - xc - 0.0055) / 0.0045, 2.0)) * nlEnv;
      float lyy = uv.y + 0.0615, lw2 = 1.0 - smoothstep(0.8, 1.0, abs(uv.x / 0.021));
      float phil = exp(-pow((ax - 0.0046) / 0.0016, 2.0)) * smoothstep(-0.058, -0.054, uv.y) * smoothstep(-0.04, -0.045, uv.y);
      float verm = exp(-pow((lyy - 0.0038) / 0.0011, 2.0)) * lw2;
      float lowL = exp(-pow((lyy + 0.0038) / 0.0032, 2.0)) * lw2;
      float mline = exp(-pow(lyy / 0.0009, 2.0)) * lw2;
      float chinC = exp(-pow((uv.y + 0.0745) / 0.0042, 2.0) - pow(uv.x / 0.018, 2.0));
      pH += lod1 * (big * (-0.0022 * orb + 0.0013 * browR + 0.0011 * cheekB + 0.0006 * nlFull)
        + ff * (-0.0009 * nl + 0.00035 * phil + 0.00045 * verm + 0.0007 * lowL - 0.0005 * mline - 0.0006 * chinC));
      // the cavities hold less light and less sheen: the inner corner of the socket, the fold, the mouth's corners, the chin
      float cav = clamp(0.5 * orb * smoothstep(0.004, -0.01, ex) + 0.9 * nl + 0.5 * mline + 0.45 * chinC
        + 0.6 * exp(-pow((ax - 0.0235) / 0.0035, 2.0) - pow(lyy / 0.004, 2.0)), 0.0, 1.0);
      pCol *= 1.0 - (0.06 + 0.1 * lod1) * cav * mix(1.0, ff, 0.6);
      pRough = mix(pRough, 0.66, cav * 0.6);
      // gate-people-r2: the planes in the value too, as light and shade lie on a face under a sky (the mesh's own shading is
      // too soft at 2–8 m to carry them, and none of it survives the low tier's vertex lighting): the whole orbital recess
      // darker under a lit brow ridge, the cheekbone's top and the nose's bridge catching light, the hollow under the
      // cheekbone and the temples a little darker — painted at full strength on LOD1, two thirds on LOD0 (whose modelled
      // sockets add their own shade)
      float pl = pat == 25 ? 1.0 : 0.65;
      float bridge = exp(-pow(uv.x / 0.006, 2.0)) * smoothstep(-0.04, -0.012, uv.y) * smoothstep(0.012, 0.0, uv.y);
      float hollow = exp(-pow((ax - 0.045) / 0.014, 2.0) - pow((uv.y + 0.036) / 0.012, 2.0)) * (bearded > 0.5 ? 0.4 : 1.0);
      float temple = exp(-pow((ax - 0.058) / 0.01, 2.0) - pow((uv.y - 0.016) / 0.014, 2.0));
      pCol *= (1.0 - pl * (0.17 * orb + 0.1 * hollow + 0.08 * temple)) * (1.0 + pl * (0.07 * browR + 0.06 * cheekB + 0.06 * bridge));
    }
    // blood under the skin: cheeks, nose and lips' surround warmer — gate-people-r2: redder and wider (with the less orange
    // skin palette the flush is what reads as living skin, not a single tan)
    float flush = exp(-pow((abs(uv.x) - 0.041) / 0.021, 2.0) - pow((uv.y + 0.02) / 0.019, 2.0)) + 0.9 * exp(-pow(uv.x / 0.012, 2.0) - pow((uv.y + 0.036) / 0.011, 2.0));
    pCol *= mix(vec3(1.0), vec3(1.08, 0.92, 0.9), clamp(flush, 0.0, 1.0));
    float ex = abs(uv.x) - 0.031;
    float ey = uv.y - 0.008;
    if (pat == 25) { // LOD1: eyes drawn on the face (no modelled eyeballs)
      float sock = exp(-(ex * ex) / (0.0125 * 0.0125) - (ey - 0.002) * (ey - 0.002) / (0.0095 * 0.0095));
      pCol *= 1.0 - (0.2 + 0.12 * (1.0 - ff)) * sock;
      // (qa-r1: a narrower, calmer opening, the sclera barely lighter than the skin and shaded by the lid)
      float ew = 0.0115;
      float tx = clamp(ex / ew, -1.0, 1.0);
      float hh = 0.0035 * (1.0 - tx * tx);
      float ec = ey + 0.0006 * tx;
      float inEye = (1.0 - smoothstep(hh - aa, hh + aa, abs(ec))) * step(abs(ex), ew) * ff;
      // (gate-people-r2: the white of the eye at its own value — a lid-shaded off-white, not skin a shade lighter — and a
      // dark brown iris with a darker rim, so the eye reads as an eye at 3–8 m, not a painted slit)
      vec3 sclera = mix(pCol * vec3(1.08, 1.04, 1.0), vec3(0.46, 0.43, 0.4), 0.65);
      float ir = length(vec2(ex + 0.0006, ey + 0.0003));
      float iris = 1.0 - smoothstep(0.0045 - aa, 0.0045 + aa, ir);
      vec3 eyeCol = mix(sclera, vec3(0.07, 0.04, 0.022) * (1.0 - 0.5 * smoothstep(0.0025, 0.0045, ir)), iris);
      eyeCol *= 1.0 - 0.55 * smoothstep(-0.0015, hh, ec);
      // (qa-r2) the catchlight over the iris, while it spans a pixel
      eyeCol = mix(eyeCol, vec3(0.75), (1.0 - smoothstep(0.0007, 0.0007 + aa, length(vec2(ex - 0.0016, ey - 0.0012)))) * ff * 0.8);
      pCol = mix(pCol, eyeCol, inEye);
      float lash = (1.0 - smoothstep(0.0004, 0.0004 + aa, abs(ec - hh))) * step(abs(ex), ew * 1.02) * ff;
      pCol = mix(pCol, vec3(0.03, 0.02, 0.015), lash * 0.8);
    } else {
      // around the modelled eyes: the socket a touch darker
      float sock = exp(-(ex * ex) / (0.016 * 0.016) - (ey - 0.003) * (ey - 0.003) / (0.011 * 0.011));
      pCol *= 1.0 - 0.12 * sock;
    }
    // brows: hair-coloured, thicker at the inner end, with a few strands
    float bxs = (ex + 0.002) / 0.02;
    float by = ey - (0.0185 + 0.0028 * (1.0 - bxs * bxs));
    float bw = 0.0021 * (1.0 - 0.5 * smoothstep(-0.6, 1.0, bxs));
    float strands = mix(1.0, 0.7 + 0.6 * pNoise(vec2(uv.x * 900.0, uv.y * 220.0)), ff);
    float brow = (1.0 - smoothstep(bw, bw + aa * 1.5, abs(by))) * (1.0 - smoothstep(0.88, 1.05, abs(bxs))) * strands;
    pCol = mix(pCol, vPHair * 0.9, clamp(brow, 0.0, 1.0) * mix(0.4, 0.68, ff) * step(0.0, vPHair.x));
    float nos = 1.0 - smoothstep(0.0016, 0.0016 + aa, length(vec2((abs(uv.x) - 0.0085) / 1.6, uv.y + 0.0395)));
    pCol *= 1.0 - 0.6 * nos * ff;
    float lx = uv.x / 0.021;
    float ly = uv.y + 0.0615;
    float lipW = 1.0 - smoothstep(0.82, 1.0, abs(lx));
    float upper = (1.0 - smoothstep(0.0038 - aa, 0.0038 + aa, ly)) * step(0.0, ly);
    float lower = (1.0 - smoothstep(0.005 - aa, 0.005 + aa, -ly)) * step(ly, 0.0);
    float lip = (upper + lower) * lipW * (1.0 - lx * lx * 0.5);
    pCol = mix(pCol, pCol * vec3(0.86, 0.6, 0.56), lip * 0.7);
    pRough = mix(pRough, 0.32, lip);
    float line = (1.0 - smoothstep(0.0005, 0.0005 + aa, abs(ly))) * lipW * ff;
    pCol = mix(pCol, pCol * 0.32, line);
  }
}
#endif
diffuseColor.rgb = pCol;
`;

let _glyph = null;
/** "קדש לה׳" — the Tzitz inscription, drawn at runtime (the Name abbreviated, as is customary in print) */
function glyphTexture() {
  if (_glyph) return _glyph;
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!c) return null;
  c.width = 256; c.height = 48;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 48);
  g.fillStyle = '#fff';
  g.font = 'bold 34px "Times New Roman", "David", "Frank Ruehl CLM", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.direction = 'rtl';
  g.fillText('קדש לה׳', 128, 26);
  _glyph = new CanvasTexture(c);
  _glyph.colorSpace = SRGBColorSpace;
  _glyph.minFilter = LinearMipmapLinearFilter;
  _glyph.magFilter = LinearFilter;
  return _glyph;
}

function patchVertex(src, { depth, prop = false }) {
  let s = src.replace('#include <common>', `#include <common>\n${depth ? '#define P_DEPTH\n' : ''}${VERT_PARS}`);
  if (s.includes('#include <beginnormal_vertex>')) s = s.replace('#include <beginnormal_vertex>', VERT_BEGINNORMAL);
  s = s.replace('#include <begin_vertex>', VERT_BEGIN);
  // qa-r2 (SHADOW_BIAS): a figure's depth in an orthographic shadow map moved away from the light (ortho: z_clip grows by
  // 2·b / (far − near) = −P[2][2]·b); in the fires' cube maps MeshDistanceMaterial's distance (createPeopleDepthMaterials)
  if (depth && !prop) s = s.replace('#include <project_vertex>', `#include <project_vertex>
if (projectionMatrix[3][3] > 0.5) gl_Position.z -= projectionMatrix[2][2] * ${SHADOW_BIAS.toFixed(4)};`);
  if (!depth) s = s.replace('#include <color_vertex>', `#include <color_vertex>\n${VERT_COLOR}`);
  return s;
}

/** the light of a live coal in a pan (scene units; system.js sets it each frame from env's exposure) */
export const EMBER = { value: 0 };

/**
 * opts: { atlas (AnimAtlas), palette: Color[18], prop: bool, lerp: bool, detail: bool, physical: bool, morph: bool,
 *         groups: ['FIG'|'KG'|'BEAST'|'PROP'|'FLESH'] (pattern code compiled in; default FIG, or PROP for props),
 *         skn: bool (the prepared skin's normal map: tiers above low),
 *         dither: bool (per-instance fade in pAnimA.w by ordered dither: far-cap and flowing-crowd fades) }
 */
export function createPeopleMaterial(opts) {
  const { atlas, prop = false, lerp = true, detail = true, physical = false, dither = false } = opts;
  const M = physical ? MeshPhysicalMaterial : MeshStandardMaterial;
  const params = { vertexColors: true, roughness: 0.8, metalness: 0 };
  if (physical) Object.assign(params, { sheen: 1, sheenRoughness: 0.6, sheenColor: new Color(1, 1, 1) });
  const mat = new M(params);
  mat.name = prop ? 'people-prop' : 'people-figure';
  // pattern groups compiled into this program (see FRAG_PATTERN): FIG, KG, BEAST, PROP, FLESH
  const groups = (opts.groups || (prop ? ['PROP'] : ['FIG'])).map((g) => `P_G_${g}`);
  const defines = [prop ? 'P_PROP' : null, lerp ? 'P_LERP' : null, detail ? 'P_DETAIL' : null, dither ? 'P_DITHER' : null, opts.morph ? 'P_MORPH' : null, detail && opts.skn ? 'P_SKN' : null, ...groups].filter(Boolean);
  mat.defines = Object.fromEntries(defines.map((d) => [d, '']));
  const palette = { value: opts.palette || Array.from({ length: 18 }, () => new Color(1, 1, 1)) };
  const glyph = { value: glyphTexture() };
  mat.userData.palette = palette;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPBones = atlas.uniform;
    shader.uniforms.uPPal = palette;
    shader.uniforms.uPGlyph = glyph;
    shader.uniforms.uPCol = PREP_TEX.col; shader.uniforms.uPCloth = PREP_TEX.cloth; shader.uniforms.uPNrm = PREP_TEX.nrm;
    if (prop) shader.uniforms.uPEmber = EMBER;
    if (!prop) shader.uniforms.uPArm = ARM_TABLE.uniform;
    shader.vertexShader = patchVertex(shader.vertexShader, { depth: false });
    let f = shader.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`);
    f = f.replace('#include <shadowmap_pars_fragment>', shadowPars());
    const lb = lightsBegin();
    if (lb) {
      f = f.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${FRAG_LIGHT}`);
      f = f.replace('#include <lights_fragment_begin>', lb);
    }
    f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_PATTERN}`);
    f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;');
    f = f.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pMetal;');
    f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifdef P_DETAIL
{
  // the prepared parts' normal maps: the frame from the derivatives of position and uv (three's getTangentFrame)
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec3 a1 = cross(q1, normal), a0 = cross(normal, q0);
  vec3 T = a1 * pGx.x + a0 * pGy.x, Bt = a1 * pGx.y + a0 * pGy.y;
  float dt = max(dot(T, T), dot(Bt, Bt));
  float sc = dt == 0.0 ? 0.0 : faceDirection * inversesqrt(dt) * pNk;
  normal = normalize(T * (pNt.x * sc) + Bt * (pNt.y * sc) + normal * pNt.z);
}
normal = pPerturb(-vViewPosition, normal, vec2(dFdx(pH), dFdy(pH)), faceDirection);
#endif`);
    f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
if (pSpec.x >= 0.0) { material.specularColor = pSpec; material.specularColorBlended = mix(pSpec, diffuseColor.rgb, metalnessFactor); }`);
    if (prop) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (pat == 49) totalEmissiveRadiance += pCol * uPEmber;');
    if (physical) {
      f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef USE_SHEEN
material.sheenColor = pCol * pSheen;
material.sheenRoughness = 0.6;
#endif`);
    }
    shader.fragmentShader = f;
  };
  const key = `people:${defines.join(',')}:${physical ? 'phys' : 'std'}:v15`;
  mat.customProgramCacheKey = () => key;
  return mat;
}

export function createPeopleDepthMaterials(atlas, prop = false) {
  const mk = (M, extra) => {
    const m = new M(extra);
    m.defines = prop ? { P_PROP: '', P_LERP: '' } : { P_LERP: '' };
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uPBones = atlas.uniform;
      shader.vertexShader = patchVertex(shader.vertexShader, { depth: true, prop });
      if (!prop) shader.fragmentShader = shader.fragmentShader.replace('float dist = length( vWorldPosition - referencePosition );', `float dist = length( vWorldPosition - referencePosition ) + ${SHADOW_BIAS.toFixed(4)};`);
    };
    const key = `people-depth:${prop ? 'prop' : 'fig'}:v6`;
    m.customProgramCacheKey = () => key;
    return m;
  };
  return { depth: mk(MeshDepthMaterial, {}), distance: mk(MeshDistanceMaterial, {}) };
}
