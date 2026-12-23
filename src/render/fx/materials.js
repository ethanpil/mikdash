// FX materials: noise-shader flames, coal beds, glow halos, streaked embers, sky-lit smoke puffs.
// All are ShaderMaterials over InstanceBatch quads. Two variants:
//   SOFT_DEPTH=1 (post tiers): drawn after AO by FXPass, depth-tested in-shader against the scene depth
//                texture (soft intersection + occlusion), GL depth test off.
//   SOFT_DEPTH=0 (low tier):   drawn as a second scene render into the canvas with GL depth test.
//
// Units: emitters carry PHYSICAL luminance (cd/m²) / intensity (cd) per instance and are multiplied by uP
// (= env.preExposure × env.fireScale) like every other light in the scene (env contract, src/env/index.js).
// Emission is then soft-capped (uCap, display-referred) so a flame stays brighter than anything it lights
// without flooding bloom.
// Fog: env replaces three's fog chunks with aerial perspective applied inside tonemapping_fragment; FX use
// fog:false and apply their own: transmittance only for additive emitters, full blend for smoke.
import {
  ShaderMaterial, CustomBlending, OneFactor, ZeroFactor, OneMinusSrcAlphaFactor, OneMinusSrcColorFactor, AddEquation,
  Vector2, Vector3, Vector4, Color, FrontSide, BackSide,
} from 'three';

const COMMON = /* glsl */`
#include <packing>
uniform float uTime;
uniform float uP;
uniform float uCap;
uniform float uFireGain; // ≤ 1: eye adapted to the flames themselves (night), keeps core/body/tip contrast
uniform vec3 uWB;        // env's white-balance gains (chromatic adaptation to a room's light), undone for emitters
uniform vec4 uFog;       // x mode (0 none, 1 linear, 2 exp2), y density, z near, w far
uniform vec3 uFogColor;
varying float vFxFog;
#ifdef SOFT_DEPTH
uniform sampler2D uDepth;
uniform vec2 uResolution;
uniform vec2 uNearFar;
float softFade(float fragViewZ, float softness) {
  float d = texture2D(uDepth, gl_FragCoord.xy / uResolution).x;
  float sceneZ = perspectiveDepthToViewZ(d, uNearFar.x, uNearFar.y);
  return clamp((fragViewZ - sceneZ) / softness, 0.0, 1.0);
}
#else
float softFade(float fragViewZ, float softness) { return 1.0; }
#endif
float fogAmount() {
  if (uFog.x > 1.5) return 1.0 - exp(-uFog.y * uFog.y * vFxFog * vFxFog);
  if (uFog.x > 0.5) return smoothstep(uFog.z, uFog.w, vFxFog);
  return 0.0;
}
// luminance-preserving soft cap of emission (keeps hue). render-env-2: the room's chromatic adaptation (env
// whiteBalance, applied to the whole frame at tone mapping) is mostly undone for the flames, embers and coal beds —
// the eye adapts locally to a bright source and sees it in its own colour; the flame ramp is paler than the fires'
// light colour, so a correction toward that light turned the hearth's flames blue-white
vec3 capEmission(vec3 c) {
  c /= mix(vec3(1.0), max(uWB, vec3(0.05)), 0.85);
  float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (y <= 1e-6) return c;
  return c * (uCap * (1.0 - exp(-y / uCap)) / y);
}
`;

const VCOMMON = /* glsl */`
uniform float uTime;
varying float vFxFog;
`;

// gate-env-render: the smoke the firelight crosses to reach a height of the column, in column widths (SMOKE_FS)
const SMOKE_GLOW_PATH = 2.5;
// The smoke column has two programs from one source. Without SIM: eddies from the noise basis, on screen at once. SIM
// (the default once public/assets/smoke/ is in, fx/smoke-sim.js):
//   wood     frames of a simulated plume (tools/bake/smoke.cpp), laid up the column along ∫dh / r so that a texel is as
//            tall as it is wide and the billows grow both ways; they ride at a speed that slows with height (two layers
//            that drift against a rigid rise and are renewed in turn, each then on a later frame), and a coarse third
//            read, at its own pace, thickens and thins them: three fetches, and no repeat to be seen
//   incense  a soft body of thin folded sheets of noise rising with it: two fetches
export const SMOKE_SIM = {
  rib: 1.9,                 // the ribbon reaches ± so many local radii: the tile (± 1.6 of the plume's) a little stretched
  flow: 2.4,                // s a drifting layer lives before it is renewed
  rise: [1.22, 0.62, 45],   // the smoke rises at caller's speed × (a − b·smoothstep(0, c m, height))
};
// (the tile's billows and wisps cover less than the noise cylinder did: the same optical depth, gathered thicker; and it
// thins more slowly with height than a smooth cone would, the smoke keeping to its billows)
const SIM_BODY = 1.8, SIM_THINNING = 0.75;
const fl = (v) => v.toFixed(2);
// gate-env-render: the low tier's hot flame core, capped apart from the body (FLAME_FS)
const LOW_CORE_CAP = 1.2;
const LOW_CORE_GAIN = 0.55; // …and its share of the core emission (the rest of it saturated to a white blob by day)

// altar-fire: the simulated flames' brightest, as a share of the display cap (uCap: 3 on the post tiers, 0.75 on low)
const SIM_CAP = 'SIM_CAP_V';

const OUTPUT = /* glsl */`
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;

function defines(soft, low) {
  const d = {};
  if (soft) d.SOFT_DEPTH = 1;
  if (low) d.LOW_Q = 1;
  return d;
}

/**
 * Blending per tier. Flames are premultiplied (emission + soot absorption). Glows (halo, ember, coal bed) are
 * additive in the HDR buffer; on low they land in the 8-bit canvas already tone-mapped, where screen blending
 * (One, OneMinusSrcColor) saturates toward their colour instead of clipping to white.
 */
function setBlend(m, kind, low) {
  m.blending = CustomBlending;
  m.blendEquation = AddEquation;
  m.blendSrc = OneFactor;
  if (kind === 'flame' || kind === 'smoke' || (kind === 'bed' && !low)) m.blendDst = OneMinusSrcAlphaFactor;
  else m.blendDst = low ? OneMinusSrcColorFactor : OneFactor;
  // qa-r2-fix-env-render: the buffer's alpha becomes an EMITTER MASK on the post tiers (FXPass sets it to 1 first):
  // flames, embers, glows and glints multiply it by (1 − their coverage), the shader's alpha (the flame's emissivity, a
  // glow's shape); smoke and the coal-bed decal leave it. The grade pass reads it: no heat shimmer on a flame's own pixels,
  // and at night the bloom keeps its glare for the emitters, not for the surfaces they light (post-effects.js)
  m.blendEquationAlpha = AddEquation;
  m.blendSrcAlpha = ZeroFactor;
  // (on low there is no such buffer: the target is the page's canvas, whose alpha must stay 1. A flame that lowered it let
  // the white page behind the canvas through: every fire was a white blur, whatever its colour)
  m.blendDstAlpha = low || kind === 'smoke' || kind === 'bed' || kind === 'spill' ? OneFactor : OneMinusSrcAlphaFactor;
  // the bed is a box: a decal drawn by its far faces on the post tiers (the camera may stand inside it), flattened into
  // a disc seen from above on low
  if (kind === 'bed') m.side = low ? FrontSide : BackSide;
}

// ---------------------------------------------------------------- flames
// qa-r1-fix-env-render: soft-edged procedural flipbook cards. Each card is a plume envelope eroded by noise that rises
// faster with height (the licks tear off and burn out at the top), drawn as two layers in one premultiplied output:
//   body  emission × visible density, alpha = its emissivity (Kirchhoff: a sooty flame hides what is behind it as much
//         as it emits), thinning to nothing at the edges — the path through a round flame there is short — so no dark
//         paper-cut rim can form where the emission fades before the alpha;
//   core  the hot core added on top (alpha 0): brighter than daylit stone, pale yellow.
// The base fades in over the fuel and, on the post tiers, against the scene depth (the logs), never a hard cut.
const FLAME_VS = /* glsl */`
attribute vec3 iPos;      // flame base, world
attribute vec2 iSize;     // width, height (m)
attribute vec4 iParams;   // seed, fuel intensity 0..1, turbulence, speed
attribute vec4 iLean;     // tip lean (x, z) per metre of height; overlap emission scale; luminance cd/m²
attribute float iCore;    // the hot core's added emission at its peak (× luminance)
attribute vec3 iLayer;    // gate-env-render: the card's layer — x temperature boost, y its soot opacity (× emissivity);
                          // z (sky-smoke-fire) the style: 0 a wood / pitch fire, 1 an oil lamp's steady flame
varying vec2 vUv;
varying vec3 vLayer;
varying vec4 vParams;
varying float vEmit;
varying float vViewZ;
varying float vSoot;
varying vec2 vSize;
varying float vCore;
varying float vGraze;
${VCOMMON}
void main() {
  vUv = uv;
  vParams = iParams;
  vEmit = iLean.z * iLean.w;
  vCore = iCore;
  vLayer = iLayer;
  float seed = iParams.x;
  float inten = clamp(iParams.y, 0.0, 1.5);
  float t = uTime * iParams.w;
  // licking: the whole card stretches and shrinks a little; less fuel => smaller flames
  float lick = 1.0 + 0.09 * sin(t * 4.1 + seed * 31.0) + 0.05 * sin(t * 7.3 + seed * 17.0);
  float h = iSize.y * mix(1.0, lick, clamp(iParams.z, 0.0, 1.0)) * (0.3 + 0.7 * min(inten, 1.0));
  float w = iSize.x * (0.55 + 0.45 * min(inten, 1.0));
  vSize = vec2(w, h);
  // soot emissivity of a flame this thick (Beer–Lambert, κ ≈ 1.1 m⁻¹ for luminous wood flames): a 1 m pyre card ≈ 0.6,
  // a torch ≈ 0.2, an oil-lamp flame ≈ 0.04. gate-env-render: κ 0.8 — a pile's flame zone is tongues with gaps, not a solid
  // sheet (its time-averaged emissivity ≈ 0.4 at 2 m): by day the great pile's body read as an opaque orange card
  vSoot = 1.0 - exp(-0.8 * w);
  vec3 toCamH = cameraPosition - iPos; toCamH.y = 0.0;
  float lh = length(toCamH);
  vec3 dirC = lh > 1e-4 ? toCamH / lh : vec3(0.0, 0.0, 1.0);
  vec3 right = vec3(dirC.z, 0.0, -dirC.x);
  vec3 toCam = normalize(cameraPosition - iPos);
  vec3 sphUp = normalize(cross(toCam, right));
  // cylindrical billboard (stays vertical), leaning toward the camera when seen from well above or below
  // (qa-r2-fix-env-render: from below too — the altar's fire from its foot)
  vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), sphUp, 0.6 * smoothstep(0.3, 0.95, abs(toCam.y))));
  // a card seen within ≈ 25° of its own plane is a smear, not a flame: faded out (it cannot happen with the lean above
  // short of looking straight up or down the axis, but the cards' feet sit close to the viewer on the altar's top)
  vGraze = smoothstep(0.2, 0.42, abs(dot(normalize(cross(right, up)), toCam)));
  vec2 p = position.xy;
  vec3 lean = vec3(iLean.x, 0.0, iLean.y) * (p.y * p.y) * h;
  // the card's foot sits a little into the fuel: its fade-in hides the cut
  vec3 wp = iPos + right * (p.x * w) + up * (p.y * h - 0.06 * h) + lean;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vViewZ = mv.z;
  vFxFog = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const FLAME_FS = /* glsl */`
uniform sampler2D uNoise;
varying vec2 vUv;
varying vec4 vParams;
varying float vEmit;
varying float vViewZ;
varying float vSoot;
varying vec2 vSize;
varying float vCore;
varying float vGraze;
varying vec3 vLayer;
#ifdef FLAME_SIM
precision highp sampler2DArray;
uniform sampler2DArray uFlames;   // frames of a simulated wood fire: √ cover, temperature (tools/bake/flame.cpp)
uniform float uFrames;
#endif
${COMMON}
// deep red -> orange -> yellow-orange body -> pale yellow (wood-fire soot, ≈ 1100–1650 K, partly white-balanced)
vec3 fireRamp(float T) {
  vec3 c = mix(vec3(0.7, 0.1, 0.008), vec3(1.0, 0.3, 0.03), smoothstep(0.0, 0.35, T));
  c = mix(c, vec3(1.0, 0.52, 0.1), smoothstep(0.3, 0.7, T));
  c = mix(c, vec3(1.0, 0.74, 0.38), smoothstep(0.72, 1.0, T));
  return c;
}
// sky-smoke-fire: an oil lamp's flame (the Menorah, the night lamps): not a fire's torn tongues but the steady teardrop of
// a wick flame — a faint blue foot where the air meets the vapour, a dimmer core over the wick, the bright yellow-white
// luminous zone round it, an orange tip; it breathes and sways a little (the VS's lick) and never breaks up
vec3 oilFlame(vec2 uv, float t, float seed, out float cover) {
  float y = clamp(uv.y, 0.0, 1.0);
  // the teardrop: rounded at the foot, widest ≈ a quarter up, drawn to a point
  float sway = (0.05 * sin(t * 2.3 + seed * 7.0) + 0.025 * sin(t * 5.1 + seed * 3.0)) * y * y;
  float x = (uv.x - 0.5) * 2.0 - sway;
  float wy = pow(max(sin(3.14159 * pow(y, 0.6)), 0.0), 0.8) * (0.9 + 0.1 * sin(t * 3.7 + seed * 5.0));
  float d = 1.0 - abs(x) / max(wy, 1e-3);
  cover = smoothstep(-0.05, 0.35, d);
  float core = smoothstep(0.35, 0.95, d) * smoothstep(0.02, 0.2, y) * (1.0 - smoothstep(0.55, 0.95, y));
  float lum = smoothstep(0.0, 0.4, d) * smoothstep(0.08, 0.3, y);
  vec3 c = vec3(1.0, 0.45, 0.1) * smoothstep(-0.05, 0.25, d) * 0.5;                     // the envelope, orange
  c = mix(c, vec3(1.0, 0.74, 0.34) * 1.25, lum);                                        // the luminous zone
  c *= 1.0 - 0.35 * core * (1.0 - smoothstep(0.25, 0.45, y));                            // the darker vapour over the wick
  c = mix(c, vec3(1.0, 0.45, 0.1) * 0.8, smoothstep(0.72, 1.0, y) * smoothstep(0.0, 0.3, d)); // the tip
  c += vec3(0.12, 0.2, 0.75) * 0.35 * (1.0 - smoothstep(0.0, 0.22, y)) * smoothstep(-0.05, 0.3, d) * (1.0 - smoothstep(0.3, 0.7, d)); // blue foot
  return c * cover;
}
#ifdef FLAME_SIM
// altar-fire: the wood and pitch fires from frames of a simulated fire. What a flame is: thin, sooty, glowing gas — it covers
// what is behind it as much as it glows, so that tongues over tongues converge to the flame's own colour (they summed to a
// white blur), its colour goes with its temperature from yellow at the foot through orange to the dull red of the tips, and
// in full sunlight, no brighter than the stone behind it, it is a clear orange veil.
const float FPS = 25.0;
#ifdef LOW_Q
#define SIM_CAP_V 1.0
#else
#define SIM_CAP_V 0.36
#endif
vec3 woodFire(float T) {
  vec3 c = mix(vec3(0.6, 0.04, 0.003), vec3(1.0, 0.16, 0.009), smoothstep(0.0, 0.3, T));
  c = mix(c, vec3(1.0, 0.31, 0.022), smoothstep(0.25, 0.6, T));
  c = mix(c, vec3(1.0, 0.52, 0.09), smoothstep(0.55, 0.95, T));
  return c;
}
void main() {
  float seed = vParams.x, inten = vParams.y;
  vec2 q = vec2(fract(seed * 7.31) > 0.5 ? 1.0 - vUv.x : vUv.x, vUv.y);
  float f = mod(uTime * vParams.w * FPS + seed * 29.0, uFrames), f0 = floor(f);
  vec2 a = texture(uFlames, vec3(q, f0)).rg, b = texture(uFlames, vec3(q, mod(f0 + 1.0, uFrames))).rg;
  vec2 s = mix(a, b, f - f0);
  if (vLayer.z > 0.5) {
    float cov;
    vec3 oc = oilFlame(vUv, uTime * vParams.w, seed, cov);
    if (cov <= 0.002) discard;
    float kL = inten * vEmit * uP * uFireGain, fadeL = (1.0 - fogAmount()) * vGraze * min(inten, 1.0);
    vec3 colL = capEmission(oc * kL) * fadeL;
#ifdef LOW_Q
    // (a small bright flame over the dark: above low's cap, which the white page behind the canvas used to make up for)
    gl_FragColor = vec4(colL * 3.0, 1.0);
    ${OUTPUT}
    gl_FragColor.a = 0.0;
#else
    gl_FragColor = vec4(colL, clamp(0.5 * cov * fadeL, 0.0, 1.0));
    ${OUTPUT}
#endif
    return;
  }
  float cover = s.x * s.x;
  if (cover < 0.004) discard;
  float T = clamp(s.y * 1.1 + 0.5 * vLayer.x, 0.0, 1.0);
  float kE = inten * vEmit * uP * uFireGain;
#ifdef LOW_Q
  // in the dark (uFireGain: 1 by day, near 0 at night) there is no bloom here, and tongues blended after the tone mapping
  // came out at a fraction of what they are: brighter, and thin gas shows as much as it glows
  float dark = 1.0 - uFireGain;
  kE *= 1.0 + dark;
  cover = mix(cover, sqrt(cover) * smoothstep(0.004, 0.06, cover), dark);
#else
  const float dark = 0.0;
#endif
  // (the cap in the flame's own colour: it may not wash out to white)
  // (a room's white balance, which the tone mapping applies to the whole picture, undone as in capEmission: it turned the
  // flames green in every room lit by fire)
  vec3 col = woodFire(T) * (0.3 + 1.0 * T) / mix(vec3(1.0), max(uWB, vec3(0.05)), 0.85);
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722)) * kE, cap = uCap * ${SIM_CAP} * (1.0 + 1.2 * dark);
  col *= kE * cap * (1.0 - exp(-lum / cap)) / max(lum, 1e-6);
  float softness = clamp(0.18 * vSize.x, 0.05, 0.4);
  float fade = softFade(vViewZ, softness) * (1.0 - fogAmount()) * vGraze * min(inten, 1.0);
  float occ = cover * mix(0.93, 0.98, vSoot);         // (less, and the cool tips paled to white over a sunlit wall)
#ifdef LOW_Q
  gl_FragColor = vec4(col, 1.0);
  ${OUTPUT}
  // (blended after the tone mapping: what it covers it must hide as much as it adds, or the layers sum to white)
  // (in the dark it adds its light to what is behind, and keeps the deep colour the tone curve washes out of bright gas)
  gl_FragColor.rgb *= mix(vec3(1.0), vec3(1.9, 1.62, 1.05), dark);
  gl_FragColor = vec4(gl_FragColor.rgb * cover * fade, cover * mix(0.97, 0.7, dark) * fade);
#else
  gl_FragColor = vec4(col * cover * fade, occ * fade);
  ${OUTPUT}
#endif
}
#else
void main() {
  float seed = vParams.x;
  float inten = vParams.y;
  float turb = vParams.z;
  float t = uTime * vParams.w;
  float y = vUv.y;
  // the card's height in pixels (before any branch: ANGLE/D3D11): the finest erosion fades out where its cells fall
  // under a few pixels — at 25 m the great pile's flames are ≈ 60 px tall and that detail only shredded them
  float hPx = 1.0 / max(fwidth(y), 1e-4);
  // card coordinates in flame heights (isotropic noise whatever the card's aspect)
  float sc = 1.0 / max(vSize.y, 0.02);
  float mx = (vUv.x - 0.5) * vSize.x * sc;
  // big slow licks (domain warp), growing with height
  float w1 = texture2D(uNoise, vec2(mx * 0.42 + seed, y * 0.36 - t * 0.55)).r;
  float w2 = texture2D(uNoise, vec2(mx * 0.85 - seed * 1.3, y * 0.72 - t * 0.95)).g;
  float warp = ((w1 - 0.5) * 0.9 + (w2 - 0.5) * 0.4) * turb * (0.1 + 0.8 * y);
  float x = (vUv.x - 0.5) * 2.0 + warp;
  float ex = x * 0.5 * vSize.x * sc;
  // qa-r2-fix-env-render: the tongues ≈ 6 noise cells per flame height (a wide pile breaks into a few tongues, not into
  // a dozen fragments: at 17 cells per height the great pile read as a shredded orange sheet), the 17-cell layer only
  // frays their edges, faded by its cells' pixel size
  // gate-env-render: on low too (it took the coarse layer alone, and its few soft tongues read as an orange cotton ball)
  float e1 = texture2D(uNoise, vec2(ex * 0.72 + seed * 2.1, y * 0.78 - t * 1.05)).g;
  float e2 = texture2D(uNoise, vec2(ex * 1.05 - seed, y * 1.15 - t * 1.55)).b;
  // sky-smoke-fire: the luminous gas inside a tongue rolls and streaks upward faster than the tongue itself (the flat,
  // evenly filled tongues read as paper cut-outs); its brightness and temperature follow this finer, faster field
  float e3 = texture2D(uNoise, vec2(ex * 1.7 + seed * 0.7, y * 1.5 - t * 2.6)).a;
  float er = mix(e1, e2, 0.34 * smoothstep(2.0, 6.0, hPx / 17.0));
  if (vLayer.z > 0.5) {
    // an oil lamp (no derivative or fetch below: ANGLE/D3D11)
    float cov;
    vec3 oc = oilFlame(vUv, uTime * vParams.w, seed, cov);
    if (cov <= 0.002) discard;
    float kL = inten * vEmit * uP * uFireGain;
    float fadeL = (1.0 - fogAmount()) * vGraze * min(inten, 1.0);
    vec3 colL = capEmission(oc * kL) * fadeL;
#ifdef LOW_Q
    gl_FragColor = vec4(colL * 3.0, 1.0);
    ${OUTPUT}
    gl_FragColor = vec4(gl_FragColor.rgb, 0.0);
#else
    gl_FragColor = vec4(colL, 0.4 * cov * fadeL);
    ${OUTPUT}
#endif
    return;
  }
  // the plume's envelope: full width over the fuel, tapering to rounded tips (no threads)
  float halfW = mix(1.0, 0.3, pow(y, 0.9)) * (0.8 + 0.2 * smoothstep(0.0, 0.2, y));
  float body = 1.0 - abs(x) / halfW;
  // erosion rising faster than the gas below it: tongues tear off and burn out
  float d = body * 1.15 - (er - 0.32) * (0.3 + 1.1 * y) * turb - 0.4 * y * y;
  d *= smoothstep(0.0, 0.1, y);
  // sky-smoke-fire (r2): the card's own edges — a tongue's tip or flank reaching the card's border was cut there along a
  // straight line (by night a pale rectangular flap over the flames, against the lit smoke): the flame tapers out inside
  // the card's sides and top
  // (a fade of the flame's light and cover, not a shift of its edge: shifting d cut a tongue reaching the top along the
  // window's own straight contour — r2's night shot still showed the flap's flat top)
  float win = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x) * smoothstep(1.0, 0.7, y);
  // sky-smoke-fire: a thin glowing fringe beyond the luminous edge (emission only, it hides nothing): the edge of a flame is
  // its hot gas thinning out, not a cut
  float fringe = smoothstep(-0.2, 0.0, d) * (1.0 - step(0.0, d));
  fringe *= fringe;
  if (d <= -0.2) discard;
  // visible density: a wide soft edge band (no cut-out rim)
  float dens = smoothstep(0.0, 0.5, d);
  // the path through a round flame is short at its edge: emission and emissivity thin out together there
  float thick = sqrt(clamp(body, 0.0, 1.0));
  float roll = (e3 - 0.5) * 2.0;
  // temperature: hottest low on the axis, cooling outward and upward — and, in the intermittent upper flame, still
  // yellow inside each tongue (its soot glows; only the tongue's skin is orange-red): the old ramp left the whole upper
  // half orange, so from below the altar's edge, where only that half shows, the fire had no hot centre at all
  float T = clamp(d * (1.15 - 0.65 * y) + 0.3 * y * smoothstep(0.35, 0.9, d) * thick + vLayer.x * smoothstep(0.15, 0.6, d)
    + 0.06 * roll * smoothstep(0.05, 0.45, d), 0.0, 1.0);
  float vis = dens * mix(0.4, 1.0, thick);
  // (the roll modulates the light only: as a modulation of the soot too it printed dark streaks over the smoke behind)
  vec3 col = fireRamp(T) * (0.35 + 0.8 * T) * vis * (0.88 + 0.2 * roll * smoothstep(0.1, 0.5, d));
  // the fringe: dull orange-red glow of the thinning gas
  col += vec3(0.9, 0.3, 0.05) * 0.06 * fringe * (1.0 - 0.6 * y);
  // the hot core: an additive layer that does not hide anything (brighter than sunlit stone at noon), pale yellow-white
  vec3 hot = vec3(1.0, 0.88, 0.64) * (smoothstep(0.6, 1.0, T) * dens * vCore);
  float kE = inten * vEmit * uP * uFireGain;
#ifdef LOW_Q
  // gate-env-render: on low the core is its own additive layer, tone-mapped apart from the body below: within the body's
  // low cap (kept for its colour) a flame could not be brighter than the sunlit stone behind it, and by day read as a faint
  // orange haze. Its own cap is LOW_CORE_CAP × the body's
  col = capEmission(col * kE);
  vec3 hotC = capEmission(hot * kE * ${(LOW_CORE_GAIN / LOW_CORE_CAP).toFixed(4)}) * ${LOW_CORE_CAP.toFixed(2)};
#else
  col = capEmission((col + hot) * kE);
#endif
  float softness = clamp(0.18 * vSize.x, 0.06, 0.45);
  float fade = softFade(vViewZ, softness) * (1.0 - fogAmount()) * vGraze * win;
  col *= fade;
  // premultiplied: the sooty body also hides part of what is behind it (its emissivity), so overlapping cards converge
  // to the flame colour instead of summing to white, and the sky cannot tint the flame pink
  // the cool, thin margins (T → 0) hold little soot: they barely hide the background (no dark rim on a sunlit wall)
  // sky-smoke-fire: the cool margins hide nothing (0.3 → 0: before the smoke column stood behind the flames they hid sky and
  // stone, where it did not show; over the lit smoke they printed grey, ghostly sheets round every tongue)
  float occ = vSoot * vis * mix(0.5, 1.0, thick) * smoothstep(0.12, 0.45, T) * vLayer.y;
  // gate-env-render: the hottest zone is pale yellow-white and translucent — what the eye takes for the flame's body is its
  // thin luminous skin over a clear core, so by day the stone behind shows through it
  occ *= 1.0 - 0.7 * smoothstep(0.55, 0.95, T);
  float aOut = occ * fade * min(inten, 1.0);
#ifndef LOW_Q
  // qa-r2-fix-env-render: the alpha is also the emitter mask (setBlend). A lamp's or a torch's thin flame holds almost no
  // soot (emissivity ≈ 0.04) and would not mark it: its hot core counts at 0.4 at least — behind a core this bright the
  // extra occlusion cannot be seen
  aOut = max(aOut, 0.4 * smoothstep(0.5, 0.85, T) * dens * fade * min(inten, 1.0));
#endif
#ifdef LOW_Q
  // low draws into the tone-mapped 8-bit canvas: tone-map the flame's own colour per unit of its coverage, then apply
  // the coverage again — tone-mapping the premultiplied colour darkened the thin margins into an inked outline
  // sky-smoke-fire (r2): per unit of what is visibly there (the flame's density, its fringe), not of its soot alone — once the
  // cool margins stopped occluding, a torn-off tongue's coverage fell to the old 0.15 floor and its colour, tone-mapped at
  // ≈ 7× its radiance, washed out to a pale lilac flap over the night smoke
  float cov = max(max(aOut, 0.8 * vis * fade + 0.25 * fringe * fade), 0.03);
  gl_FragColor = vec4(col / cov, 1.0);
  ${OUTPUT}
  vec3 bodyOut = gl_FragColor.rgb * cov;
  gl_FragColor = vec4(hotC * fade, 1.0);
  ${OUTPUT}
  gl_FragColor = vec4(bodyOut + gl_FragColor.rgb, aOut);
#else
  gl_FragColor = vec4(col, aOut);
  ${OUTPUT}
#endif
}
#endif
`;

// ---------------------------------------------------------------- halos (glare around a fire; mostly low tier)
const HALO_VS = /* glsl */`
attribute vec3 iPos;     // glow centre
attribute vec4 iParams;  // radius, luminance (cd/m² at centre), seed, its share after the cap
attribute vec3 iColor;
varying vec2 vUv;
varying vec3 vColor;
varying float vInten;
varying float vShare;
varying float vViewZ;
${VCOMMON}
void main() {
  vUv = uv;
  vShare = iParams.w;
  float r = iParams.x;
  float fl = 1.0 + 0.08 * sin(uTime * 6.1 + iParams.z * 21.0) + 0.05 * sin(uTime * 11.3 + iParams.z * 9.0);
  vInten = iParams.y * fl;
  vColor = iColor;
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 toCam = cameraPosition - iPos;
  float dist = length(toCam);
  // pull the sprite toward the viewer so nearby walls clip it less
  vec3 c = iPos + toCam / max(dist, 1e-3) * min(r * 0.7, dist * 0.5);
  vInten *= smoothstep(r * 1.2, r * 3.5, dist); // up close the sprite would intersect nearby surfaces
  vec2 p = position.xy;
  vec3 wp = c + (camRight * p.x + camUp * p.y) * r;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vViewZ = mv.z;
  vFxFog = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const HALO_FS = /* glsl */`
varying vec2 vUv;
varying vec3 vColor;
varying float vInten;
varying float vShare;
varying float vViewZ;
${COMMON}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 >= 1.0) discard;
  // pure exponential glare, reaching exactly zero at the sprite edge (no rim, no disc)
  float g = (exp(-r2 * 6.0) - 0.0024788) / 0.9975212;
  g = 0.4 * g + 0.6 * exp(-r2 * 30.0) * (1.0 - r2);
  float hv = softFade(vViewZ, 2.0) * (1.0 - fogAmount()) * vShare;
  vec3 col = capEmission(vColor * vInten * uP * uFireGain) * g * hv;
  // (a fire that is out covers nothing: the unlit lamps of the Menorah showed as pale dots over their cups)
  gl_FragColor = vec4(col, vInten > 0.0 ? clamp(2.0 * g * hv, 0.0, 1.0) : 0.0); // alpha: emitter coverage (setBlend)
  ${OUTPUT}
}
`;

// ---------------------------------------------------------------- glints (render-env-2-fix)
// A mirror-polished convex body (Helena's nivreshet) returns the Sun as point sources of intensity E·F·R1R2/4 from tiny
// spots (the Sun's image on a lobe is ~1 mm: far below a pixel, so the surface shader cannot show it). Each spark is that
// flux, deposited into a Gaussian of uGlint.y px at its mirror point (fx/glint.js computes the peak in scene units),
// with the eye's own near glare round it (the bloom's kernel is too wide for a point at this scale).
const GLINT_VS = /* glsl */`
attribute vec3 iPos;      // world: the mirror point, pulled toward the viewer past the body's own surface
attribute vec3 iCol;      // the core's peak radiance (scene units, rgb)
uniform vec4 uGlint;      // x sprite half-size (px), y core sigma (px), zw the target's size (px)
varying vec2 vPx;
varying vec3 vCol;
varying float vViewZ;
${VCOMMON}
void main() {
  vCol = iCol;
  vec4 mv = viewMatrix * vec4(iPos, 1.0);
  vViewZ = mv.z;
  vFxFog = -mv.z;
  vec4 clip = projectionMatrix * mv;
  vPx = position.xy * uGlint.x;
  clip.xy += position.xy * uGlint.x * 2.0 / max(uGlint.zw, vec2(1.0)) * clip.w;
  gl_Position = clip;
}
`;

const GLINT_FS = /* glsl */`
uniform vec4 uGlint;
uniform vec4 uGlint2;     // x the core's footprint 2πσ²·Ω_px (sr): peak × x = the spark's illuminance at the eye; y deg per px
varying vec2 vPx;
varying vec3 vCol;
varying float vViewZ;
${COMMON}
void main() {
  float r = length(vPx);
  float r2 = r * r / (uGlint.y * uGlint.y);
  // the eye's own glare round a point source (CIE 2002 disability glare, young eye: L / E = 10 / θ³ + 5 / θ², θ in degrees),
  // 0.1–1.5°; the bloom's kernel is far wider than these few pixels. Its ≈ 17 % of the flux is taken from the core.
  float th = max(r * uGlint2.y, 0.1);
  float glare = (10.0 / (th * th * th) + 5.0 / (th * th)) * uGlint2.x * (1.0 - smoothstep(1.0, 1.5, th));
  float gv = softFade(vViewZ, 0.05) * (1.0 - fogAmount());
  vec3 col = vCol * (0.83 * exp(-0.5 * r2) + glare) * gv;
  gl_FragColor = vec4(col, exp(-0.5 * r2) * gv); // alpha: emitter coverage (setBlend)
  ${OUTPUT}
}
`;

// ---------------------------------------------------------------- embers (analytic GPU particles, motion-streaked)
const EMBER_VS = /* glsl */`
attribute vec3 iPos;      // fire base
attribute vec4 iParams;   // seed, spread radius, rise height, luminance (cd/m²)
attribute vec2 iParams2;  // rate (1/s), size (m)
varying vec2 vUv;
varying float vBright;
varying float vLife;
varying float vViewZ;
${VCOMMON}
float hash(float n) { return fract(sin(n) * 43758.5453123); }
vec3 emberOffset(float life, float s, float spread, float rise, float t) {
  float a = hash(s * 7.13) * 6.2831853;
  float r = sqrt(hash(s * 3.71)) * spread;
  vec3 p = vec3(cos(a) * r, 0.0, sin(a) * r);
  p.y += rise * (0.75 * life + 0.25 * life * life) * (0.6 + 0.8 * hash(s * 2.9));
  float drift = rise * 0.28 * life;
  p.x += sin(t * 2.3 + hash(s * 1.91) * 6.28 + life * 7.0) * 0.30 * spread * life + (hash(s * 9.1) - 0.5) * drift;
  p.z += cos(t * 1.9 + hash(s * 5.17) * 6.28 + life * 6.0) * 0.30 * spread * life + (hash(s * 4.3) - 0.5) * drift;
  return p;
}
void main() {
  vUv = uv;
  float seed = iParams.x;
  float rate = iParams2.x;
  float cyc = uTime * rate + hash(seed) * 17.0;
  float life = fract(cyc);
  float s = seed + floor(cyc) * 13.37;
  float alive = step(hash(s * 2.7), 0.7);
  vec3 p0 = iPos + emberOffset(life, s, iParams.y, iParams.z, uTime);
  vec3 p1 = iPos + emberOffset(max(life - 0.022 * rate, 0.0), s, iParams.y, iParams.z, uTime - 0.022);
  vec3 axis = p0 - p1;
  float al = length(axis);
  vec3 ax = al > 1e-5 ? axis / al : vec3(0.0, 1.0, 0.0);
  float size = iParams2.y * (1.0 - 0.6 * life);
  vec3 toCam = normalize(cameraPosition - p0);
  vec3 side = cross(ax, toCam);
  float sl = length(side);
  side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);
  vec2 q = position.xy; // x -0.5..0.5, y 0..1
  vec3 wp = mix(p1 - ax * size, p0 + ax * size, q.y) + side * q.x * 2.0 * size;
  float flick = 0.65 + 0.35 * sin(uTime * 23.0 + seed * 91.0);
  vBright = alive * iParams.w * pow(1.0 - life, 1.4) * flick * smoothstep(0.0, 0.05, life);
  vLife = life;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vViewZ = mv.z;
  vFxFog = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const EMBER_FS = /* glsl */`
varying vec2 vUv;
varying float vBright;
varying float vLife;
varying float vViewZ;
${COMMON}
void main() {
  if (vBright <= 1e-3) discard;
  float g = 1.0 - smoothstep(0.2, 1.0, abs(vUv.x * 2.0 - 1.0));
  vec3 c = mix(vec3(1.0, 0.55, 0.16), vec3(0.85, 0.11, 0.01), smoothstep(0.0, 0.7, vLife));
  float ev = softFade(vViewZ, 0.1) * (1.0 - fogAmount());
  vec3 col = capEmission(c * vBright * uP * uFireGain) * g * ev;
  gl_FragColor = vec4(col, g * ev); // alpha: emitter coverage (setBlend)
  ${OUTPUT}
}
`;

// ---------------------------------------------------------------- coal beds (glowing embers under the flames)
// qa-r1-fix-env-render: on the post tiers a deferred decal — a box round the fuel bed; each pixel reconstructs the scene
// surface from the depth texture and, inside the bed's cylinder, chars it and lets it glow in cracked seams: the coal
// bed, the logs' tops and inner ends, the ash round them, whatever geometry the builders put there. Up-facing surfaces
// under the flames glow most (from the depth's derivatives). On low (no depth texture) the box flattens into the old
// disc at the top of the fuel bed.
const BED_VS = /* glsl */`
attribute vec3 iPos;     // bed centre (fire base: the top of the fuel bed)
attribute vec4 iParams;  // radius (m), luminance (cd/m²), seed, height of the bed's volume (m)
attribute vec2 iChar;    // the char's reach ÷ radius (≤ 1: none beyond the bed), the floor's ash darkening there
varying vec4 vParams;
varying float vViewZ;
#ifdef SOFT_DEPTH
varying vec3 vWorld;
varying vec3 vBase;
varying vec2 vChar;
#else
varying vec2 vQ;
#endif
${VCOMMON}
void main() {
  vParams = iParams;
#ifdef SOFT_DEPTH
  vBase = iPos;
  vChar = iChar;
  float H = max(iParams.w, 0.05);
  float Rb = iParams.x * max(iChar.x, 1.0);
  // from below the fuel's top (the coals and the ash under the pile) up through the logs, as far out as the char reaches
  vec3 wp = iPos + vec3(position.x * Rb, mix(-0.55 * H, H, position.y * 0.5 + 0.5), position.z * Rb);
  vWorld = wp;
#else
  vQ = position.xz;
  vec3 wp = iPos + vec3(position.x * iParams.x, 0.04, position.z * iParams.x);
#endif
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vViewZ = mv.z;
  vFxFog = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const BED_FS = /* glsl */`
uniform sampler2D uNoise;
varying vec4 vParams;
varying float vViewZ;
#ifdef SOFT_DEPTH
varying vec3 vWorld;
varying vec3 vBase;
varying vec2 vChar;
#else
varying vec2 vQ;
#endif
${COMMON}
vec3 emberRamp(float heat) {
  vec3 c = mix(vec3(0.35, 0.03, 0.0), vec3(1.0, 0.30, 0.03), smoothstep(0.15, 0.7, heat));
  return mix(c, vec3(1.0, 0.62, 0.22), smoothstep(0.75, 1.0, heat));
}
void main() {
  float seed = vParams.z;
#ifdef SOFT_DEPTH
  // the scene surface on this pixel's ray (the box itself only selects the pixels)
  float dz = texture2D(uDepth, gl_FragCoord.xy / uResolution).x;
  float sceneZ = perspectiveDepthToViewZ(dz, uNearFar.x, uNearFar.y);
  vec3 P = cameraPosition + (vWorld - cameraPosition) * (sceneZ / min(vViewZ, -1e-4));
  // its facing, from the depth's screen derivatives (taken before any branch: ANGLE/D3D11)
  vec3 N = normalize(cross(dFdx(P), dFdy(P)) + vec3(0.0, 1e-6, 0.0));
  vec3 L = P - vBase;
  float R = max(vParams.x, 0.02), H = max(vParams.w, 0.05);
  float r = length(L.xz) / R;
  float h = L.y / H;
  float m = (1.0 - smoothstep(0.55, 1.0, r)) * smoothstep(-0.55, -0.2, h) * (1.0 - smoothstep(0.45, 1.0, h));
  // qa-r2-fix-env-render (ENV-R2-5): beyond the bed (a hearth's iChar.x > 1): the logs' charred outer lengths and the
  // ash and soot strewn round the kerb on the floor
  float rc = length(L.xz) / (R * max(vChar.x, 1.0));
  float mc = step(1.001, vChar.x) * (1.0 - smoothstep(0.7, 1.0, rc)) * smoothstep(-0.55, -0.4, h) * (1.0 - smoothstep(0.6, 1.0, h));
  if (max(m, mc) <= 1e-3 || vParams.y <= 1e-3) discard;
  float n1 = texture2D(uNoise, P.xz * 0.8 + seed).a;
  float n2 = texture2D(uNoise, vec2(P.x + P.z, P.y) * 0.75 + seed * 1.7).b;
  float n3 = texture2D(uNoise, P.xz * 0.3 + vec2(0.0, uTime * 0.03) + seed).g;
  // cracked char: glowing seams between the scales, slowly breathing
  float seam = 1.0 - smoothstep(0.0, 0.17, abs(mix(n1, n2, 0.4) - 0.5));
  float breathe = 0.6 + 0.4 * sin(uTime * (0.8 + n3) + n3 * 11.0);
  float top = smoothstep(-0.25, 0.65, N.y);                                     // log tops, the bed under the flames
  float hot = (1.0 - smoothstep(0.0, 0.85, r)) * (1.0 - smoothstep(0.35, 1.0, h)); // under and among the flames' foot
  float heat = clamp(seam * (0.5 + 0.5 * top) * (0.6 + 0.4 * hot) + hot * (0.3 + 0.55 * n3) - 0.18, 0.0, 1.0) * breathe * m;
  // above the floor (the logs, the kerb's top) vs the floor itself (1.0 − h ≈ the fire base's height over the floor)
  float logs = smoothstep(-0.38, -0.28, h);
  // the logs smoulder in their cracks toward the fire (dull red, fading out along them)
  heat = max(heat, seam * logs * top * (1.0 - smoothstep(0.2, 0.7, rc)) * 0.3 * breathe * mc);
  vec3 col = capEmission(emberRamp(heat) * heat * vParams.y * uP * uFireGain) * (1.0 - fogAmount());
  // char: what does not glow round the flames' foot is blackened (premultiplied: alpha darkens the surface)
  float charA = m * 0.85 * (1.0 - smoothstep(0.05, 0.55, heat)) * (1.0 - smoothstep(0.2, 0.95, r));
  // …and beyond it the logs are charred black, the floor round the kerb greyed by ash (vChar.y), both mottled
  // (sides — the kerb's outer face, the logs' flanks — take less soot than the tops)
  charA = max(charA, mc * mix(vChar.y * (0.75 + 0.5 * n2), (0.82 + 0.1 * n1) * mix(0.55, 1.0, top), logs) * (1.0 - smoothstep(0.05, 0.4, heat)));
  gl_FragColor = vec4(col, charA);
#else
  float d2 = dot(vQ, vQ);
  if (d2 >= 1.0 || vParams.y <= 1e-3) discard;
  vec2 p = vQ * vParams.x; // metres
  float n1 = texture2D(uNoise, p * 0.55 + seed).a;
  float n2 = texture2D(uNoise, p * 0.23 + seed * 1.7).b;
  float n3 = texture2D(uNoise, p * 0.31 - vec2(0.0, uTime * 0.03) + seed).g;
  // cracked coal: bright seams between darker lumps, slowly breathing
  float seam = 1.0 - smoothstep(0.0, 0.16, abs(n1 - 0.5));
  float breathe = 0.65 + 0.35 * sin(uTime * (0.9 + n2) + n3 * 12.0);
  float heat = clamp(seam * 0.8 + n2 * 0.5 - 0.25, 0.0, 1.0) * breathe;
  heat *= pow(1.0 - d2, 1.2);
  vec3 col = capEmission(emberRamp(heat) * heat * vParams.y * uP * uFireGain);
  col *= (1.0 - fogAmount());
  gl_FragColor = vec4(col, 1.0);
#endif
  ${OUTPUT}
}
`;

// ---------------------------------------------------------------- gate spill (gate-env-render)
// The light a court's open gate throws out onto the steps and the pavement before it at night: the opening is a
// rectangular area light of the radiance it shows (the firelit court beyond, measured by fx), its passage's depth narrowing
// what each point outside sees of it (the inner face's rectangle shifted over the outer's: a trapezoid on the ground).
// Drawn on horizontal patches laid on the treads and the paving (site-derived, fx/index.js), each pixel's irradiance by
// Lambert's polygon formula, as light on stone of the steps' albedo (additive; occluded by the scene's depth).
const SPILL_VS = /* glsl */`
attribute vec4 iRect;     // x0, z0, x1, z1 (world m)
attribute float iY;       // the surface's height (world y)
varying vec3 vWorld;
varying float vViewZ;
${VCOMMON}
void main() {
  vec2 p = position.xy;   // x −0.5 … 0.5, y 0 … 1
  // +x along x, then toward −z: the quad faces up (front side)
  vec3 wp = vec3(mix(iRect.x, iRect.z, p.x + 0.5), iY + 0.02, mix(iRect.w, iRect.y, p.y));
  vWorld = wp;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vViewZ = mv.z;
  vFxFog = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const SPILL_FS = /* glsl */`
uniform vec4 uGateC;      // xyz the outer face's centre at the threshold's height, w half width (m)
uniform vec4 uGateU;      // xyz along the opening's width (unit, horizontal), w the passage's depth (m)
uniform vec4 uGateN;      // xyz outward normal (unit, horizontal), w the opening's height (m)
uniform vec4 uSpillT0;    // the luminance the opening shows (physical cd/m²) along rays of slope uSpillS.x + k × uSpillS.y
uniform vec4 uSpillT1;    // (k = 0 … 7, rising inward): what lies beyond the gate at that angle — the firelit facade low,
uniform vec2 uSpillS;     // the sky high above it
uniform vec3 uSpillCol;   // the light's colour (luminance 1)
uniform float uSpillCap;  // the patch's local adaptation: its luminance soft-capped at this (scene units)
uniform float uSpillRef;  // env's adaptation level (scene units): the stone's own level, for the low tier
uniform vec3 uSpillAlb;   // the stone's albedo
varying vec3 vWorld;
varying float vViewZ;
${COMMON}
float spillLum(float sl) {
  float x = clamp((sl - uSpillS.x) / uSpillS.y, 0.0, 7.0);
  float k = floor(x), f = x - k;
  float a = k < 0.5 ? uSpillT0.x : k < 1.5 ? uSpillT0.y : k < 2.5 ? uSpillT0.z : k < 3.5 ? uSpillT0.w : k < 4.5 ? uSpillT1.x : k < 5.5 ? uSpillT1.y : k < 6.5 ? uSpillT1.z : uSpillT1.w;
  float b = k < 0.5 ? uSpillT0.y : k < 1.5 ? uSpillT0.z : k < 2.5 ? uSpillT0.w : k < 3.5 ? uSpillT1.x : k < 4.5 ? uSpillT1.y : k < 5.5 ? uSpillT1.z : uSpillT1.w;
  return mix(a, b, f);
}
float mkEdge(vec3 a, vec3 b) {
  vec3 c = cross(a, b);
  return acos(clamp(dot(a, b), -0.9999, 0.9999)) * c.y / max(length(c), 1e-6);
}
void main() {
  vec3 P = vWorld;
  vec3 C = uGateC.xyz, U = uGateU.xyz, N = uGateN.xyz;
  float hw = uGateC.w, H = uGateN.w, D = uGateU.w;
  vec3 dc = C + vec3(0.0, 0.5 * H, 0.0) - P;
  float dn = dot(dc, -N);
  if (dn <= 0.05) discard; // beside or behind the opening's plane
  vec3 v0 = normalize(C - U * hw - P), v1 = normalize(C + U * hw - P);
  vec3 v2 = normalize(C + U * hw + vec3(0.0, H, 0.0) - P), v3 = normalize(C - U * hw + vec3(0.0, H, 0.0) - P);
  // Lambert: E = L / 2 × Σ θ_edge (n · γ_edge), n up
  float F = abs(mkEdge(v0, v1) + mkEdge(v1, v2) + mkEdge(v2, v3) + mkEdge(v3, v0)) * 0.5;
  // the passage: what of the opening the inner face lets through from here
  float ov = clamp(1.0 - D * abs(dot(dc, U)) / (dn * 2.0 * hw), 0.0, 1.0) * clamp(1.0 - D * abs(dc.y) / (dn * H), 0.0, 1.0);
  // what the opening shows from here: the table at the slopes of four rows across it
  float Lo = 0.25 * (spillLum((C.y + 0.125 * H - P.y) / dn) + spillLum((C.y + 0.375 * H - P.y) / dn)
    + spillLum((C.y + 0.625 * H - P.y) / dn) + spillLum((C.y + 0.875 * H - P.y) / dn));
  vec3 col = uSpillAlb * uSpillCol * (Lo * F * ov * 0.3183099 * uP);
  float yl = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col *= uSpillCap / (uSpillCap + yl);
#ifdef SOFT_DEPTH
  // under whatever stands on the stone (a figure, the soreg): its depth is nearer than the patch's
  float d = texture2D(uDepth, gl_FragCoord.xy / uResolution).x;
  float sceneZ = perspectiveDepthToViewZ(d, uNearFar.x, uNearFar.y);
  if (sceneZ > vViewZ + 0.05 + 0.004 * abs(vViewZ)) discard;
#endif
  col *= 1.0 - fogAmount();
#ifdef LOW_Q
  // low draws into the tone-mapped canvas: the light added to stone at the scene's own level (uSpillRef), as
  // the tone curve renders that difference — tone-mapping the added light alone lifted it through the curve's toe (pink)
  vec3 base = vec3(uSpillRef);
  gl_FragColor = vec4(base + col, 1.0);
  ${OUTPUT}
  vec3 lit = gl_FragColor.rgb;
  gl_FragColor = vec4(base, 1.0);
  ${OUTPUT}
  gl_FragColor = vec4(max(lit - gl_FragColor.rgb, vec3(0.0)), 0.0);
#else
  gl_FragColor = vec4(col, 0.0);
  ${OUTPUT}
#endif
}
`;

// ---------------------------------------------------------------- smoke (columns rising straight up)
// sky-smoke-fire: ONE soft column per plume, not a stack of puffs. The puffs (qa-r1-fix-env-render) were each ≈ the column's
// width; over the altar's 80 m they read as three or four thin parallel streaks (one per pile) that faded in only ≈ 15 m
// above the flames. Now each column is a ribbon of 24 quads turned to the viewer about the column's vertical axis (one
// instance, one draw call for all columns), shaped in the vertex shader to the plume's radius r(h) = r0 + k·h (an entraining
// plume widens linearly with height), and shaded as a CYLINDER of smoke: per pixel the chord through it (2r·√(1 − x²)), its
// optical depth from the column's own (mass conserved: τ across ∝ 1/r, so it thins as it widens), billows from the fx noise
// basis rising with the smoke (three fetches; one octave fewer on low), the key light through the column (bright on its
// sunward side, shaded on the far side, a forward-scattered rim when backlit), sky and ground light, and at night the fire's
// glow from below. The axis stays vertical: the wind never overcame the pillar of smoke (Avot 5:5 "ולא נצחה הרוח את עמוד
// העשן"); it "came and went like a palm tree, but was not scattered" (Yoma 21b "דאזיל ואתי כדיקלי, ואבדורי לא הוה
// מיבדר"): the upper column sways by at most ≈ 1° and slowly, never bends off or breaks up.
// The incense's smoke lying under its room's ceiling (Yoma 53a): a box's back faces, the eye's path through the box
// worked out per pixel, two fetches of noise for its flat, slowly drifting billows.
const VEIL_VS = /* glsl */`
varying vec3 vWorld;
varying float vViewZ;
${VCOMMON}
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vec4 mv = viewMatrix * wp;
  vViewZ = mv.z;
  vFxFog = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const VEIL_FS = /* glsl */`
uniform sampler2D uNoise;
uniform vec3 uSunColor;
uniform vec3 uSky;
uniform vec3 uGround;
uniform float uOpen;      // the room's share of the open sky and Sun
uniform vec3 uMin;        // the layer's box (world)
uniform vec3 uMax;
uniform vec4 uVeil;       // the column's head (x, z), how far the smoke has spread from it (m), optical depth a metre
varying vec3 vWorld;
varying float vViewZ;
${COMMON}
void main() {
  vec3 rd = normalize(vWorld - cameraPosition);
  vec3 t0 = (uMin - cameraPosition) / rd, t1 = (uMax - cameraPosition) / rd;
  vec3 tn = min(t0, t1), tf = max(t0, t1);
  float near = max(max(tn.x, tn.y), max(tn.z, 0.0)), len = min(min(tf.x, tf.y), tf.z) - near;
  if (len <= 0.0) discard;
  vec3 p = cameraPosition + rd * (near + 0.5 * len);
  float n1 = textureLod(uNoise, p.xz * 0.04 + uTime * vec2(0.0021, 0.0013), 0.0).r;
  float n2 = textureLod(uNoise, p.xz * 0.075 - uTime * vec2(0.0032, 0.0), 0.0).g;
  float n = clamp(0.9 + 1.2 * (n1 - 0.5) + 0.7 * (n2 - 0.5), 0.0, 1.8);
  float spread = 1.0 - smoothstep(0.4 * uVeil.z, uVeil.z, length(p.xz - uVeil.xy) + (n1 - 0.5) * 5.0);
  float up = clamp((p.y - uMin.y) / max(uMax.y - uMin.y, 0.1), 0.0, 1.0);
  float a = min(1.0 - exp(-uVeil.w * len * spread * n * (0.3 + 1.4 * up)), 0.7);
  vec3 sun = mix(vec3(dot(uSunColor, vec3(0.2126, 0.7152, 0.0722))), uSunColor, 0.5);
  float light = dot(sun * 0.22 + mix(uGround, uSky, 0.6) * 0.92, vec3(0.2126, 0.7152, 0.0722));
  vec3 col = vec3(0.84, 0.82, 0.78) * light * uOpen / mix(vec3(1.0), max(uWB, vec3(0.05)), 0.85);
  col = mix(col, uFogColor, fogAmount());
  a *= softFade(vViewZ, 0.05);
  gl_FragColor = vec4(col, 1.0);
  ${OUTPUT}
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}
`;

const SMOKE_VS = /* glsl */`
attribute vec3 iPos;    // column foot (the fire's base)
attribute vec4 iCol;    // height (m), base radius r0 (m), widening k (dr/dh), optical depth across the base (τ0)
attribute vec4 iPuff;   // seed, kind (0 wood, 1 incense), rise speed (m/s), height of the visible smoke's start above iPos (m)
attribute vec3 iGlow;   // fire beneath: colour × luminous intensity (cd, physical)
attribute vec3 iMisc;   // sway at the top (m), the share of the height over which it dissolves at the top, the share of
                        // the open sky and Sun that reaches it (a room's column: its room's)
varying vec2 vQ;        // x across (units of the local radius), y height above the smoke's start (m)
varying vec4 vCol;      // r (m), τ across here, the dissolve factor, seed
varying vec4 vPuff;     // kind, rise, f (height fraction), h0
varying vec3 vRight;
varying vec3 vFwd;
varying float vViewZ;
varying vec3 vGlow;
varying vec3 vWorld;
varying float vOpen;
#ifdef SIM
attribute vec4 iAnim;   // the billows' rigid rise (tiles, mod 1), the drifting layers' clock (cycles, mod 24), the coarse
                        // layer's rise (mod 1), the rigid rise's rate (tiles/s)
uniform float uPx;      // a pixel's size (m) at 1 m from the eye
uniform vec2 uTile;     // the wood tile's height in column radii, its texels across
varying vec2 vUv;       // across, the mip level
varying vec4 vFlow;     // up the tile; this height's rate past the rigid one (tiles/s); the layers' clock here; the coarse v
#endif
${VCOMMON}
void main() {
  vOpen = iMisc.z;
  float H = max(iCol.x, 0.1), r0 = max(iCol.y, 0.01), k = iCol.z, tau0 = iCol.w;
  float seed = iPuff.x, h0 = iPuff.w;
  float f = position.y;
  float h = f * H;
  float r = r0 + k * h;
  // the palm's sway (Yoma 21b): ≤ iMisc.x at the top, ∝ f², two slow incommensurate periods (≈ 50–70 s)
  vec2 sw = iMisc.x * f * f * vec2(sin(uTime * 0.11 + seed * 6.1), cos(uTime * 0.087 + seed * 3.3) * 0.6);
  vec3 c = iPos + vec3(sw.x, h0 + h, sw.y);
  vec3 toCamH = cameraPosition - iPos; toCamH.y = 0.0;
  float lh = length(toCamH);
  vec3 dirC = lh > 1e-4 ? toCamH / lh : vec3(0.0, 0.0, 1.0);
  vec3 right = vec3(dirC.z, 0.0, -dirC.x);
  // the ribbon is a little wider than the column: the billows bulge past its mean radius
#ifdef SIM
  float x = position.x * (iPuff.y < 0.5 ? ${fl(SMOKE_SIM.rib)} : 1.6);
#else
  float x = position.x * 1.45;
#endif
  vec3 wp = c + right * (x * r);
  vQ = vec2(x, h);
  // mass conserved: concentration ∝ 1/r², the chord ∝ r: τ across ∝ r0 / r
  float tau = tau0 * r0 / r;
#ifdef SIM
  float texel, lod = 0.0;
  vFlow = vec4(0.0);
  if (iPuff.y < 0.5) {
    tau = ${fl(SIM_BODY)} * tau0 * pow(r0 / r, ${fl(SIM_THINNING)});
    float kk = max(k, 1e-4);
    float v = log(1.0 + kk * h / r0) / kk / uTile.x;
    float rate = min(iPuff.z * (${fl(SMOKE_SIM.rise[0])} - ${fl(SMOKE_SIM.rise[1])} * smoothstep(0.0, ${fl(SMOKE_SIM.rise[2])}, h)) / (uTile.x * r), 0.35);
    vFlow = vec4(v - iAnim.x, rate - iAnim.w, iAnim.y + 0.35 * v, 0.41 * v - iAnim.z);
    texel = ${fl(2 * SMOKE_SIM.rib)} * r / uTile.y;
    // smoother over the fire, not yet broken into eddies; at the top into a soft haze
    lod = 1.0 - smoothstep(0.0, 4.0 * r0, h) + 3.5 * smoothstep(0.45, 1.0, f);
  } else {
    tau = tau0 * pow(r0 / r, 0.6);
    texel = r / (0.22 * 128.0);                             // (the noise's texels, fx/noise.js)
  }
#endif
  // dissolving at the top
  float diss = 1.0 - smoothstep(1.0 - iMisc.y, 1.0, f);
  // the viewer standing in the column: fade (no screen-filling sheet)
  float dist = length((cameraPosition - c).xz);
  diss *= smoothstep(r * 0.4, r * 1.6, dist);
  vCol = vec4(r, tau, diss, seed);
  vPuff = vec4(iPuff.y, iPuff.z, f, h0);
  vRight = right; vFwd = dirC;
  vGlow = iGlow;
  vWorld = wp;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vViewZ = mv.z;
  vFxFog = -mv.z;
  gl_Position = projectionMatrix * mv;
#ifdef SIM
  // the mip level, chosen here: the textures are fetched inside branches, where implicit derivatives would not do
  vUv = vec2(position.x * 0.5 + 0.5, lod + max(log2(max(uPx * -mv.z / texel, 1e-3)), 0.0));
#endif
  // a pile whose smoke another column draws (its plume): no column of its own (clipped away whole)
  if (tau0 < 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
}
`;

const SMOKE_FS = /* glsl */`
uniform sampler2D uNoise;
uniform vec3 uSunDir;
uniform vec3 uSunColor;   // key light irradiance, scene units
uniform vec3 uSky;        // sky radiance from above, scene units
uniform vec3 uGround;     // bounce radiance from below, scene units
varying vec2 vQ;
varying vec4 vCol;
varying vec4 vPuff;
varying vec3 vRight;
varying vec3 vFwd;
varying float vViewZ;
varying vec3 vGlow;
varying vec3 vWorld;
varying float vOpen;
#ifdef SIM
uniform highp sampler2DArray uWood;     // r √(optical depth), g √(light, Sun in front), b √(light, Sun above), a Sun right − left
uniform float uTauScale;                // the wood tile's stored 1, in optical depths of its column's middle
uniform vec3 uFitMid;                   // the light not stored, fitted from the light that is (tools/bake/smoke.py)
uniform vec3 uFitAmb;
uniform vec4 uFitBack;
varying vec2 vUv;
varying vec4 vFlow;
#endif
${COMMON}
float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / (12.566 * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
void main() {
  float r = vCol.x, tau = vCol.y, diss = vCol.z, seed = vCol.w;
  float kind = vPuff.x, rise = vPuff.y, h = vQ.y;
  vec3 V = normalize(vWorld - cameraPosition);
  // sky-smoke-fire (r2): the key light's colour half desaturated on the smoke — the deep red of a sun on the horizon, scattered
  // by grey particles and seen with the ambient's blue in the shade, read as a magenta plume; lit smoke at sunset is warm
  // grey-orange on its lit side
  vec3 sun = mix(vec3(dot(uSunColor, vec3(0.2126, 0.7152, 0.0722))), uSunColor, 0.5);
#ifdef SIM
  float dens, lit, sky, under;
  float sx = dot(uSunDir, vRight), sy = uSunDir.y, sz = dot(uSunDir, vFwd);
  if (kind < 0.5) {
    float own = floor(seed * 3.1);          // the plume's own frames
    // the coarse layer: the same frames read wider apart up the column, rising more slowly; it thickens, thins and
    // nudges aside the billows that pass through it
    vec4 big = textureLod(uWood, vec3((vUv.x - 0.5) * 0.6 + 0.5, vFlow.w, mod(own + 11.0, 24.0)), vUv.y + 1.0);
    float x = vUv.x + (big.a - 0.5) * 0.16;
    // two layers drifting at this height's own speed against the rigid rise, each renewed (unseen) in turn and then
    // a few frames on: the billows roll over, and never twice alike
    float ca = vFlow.z, fa = fract(ca), fb = fract(ca + 0.5);
    float wa = 1.0 - abs(2.0 * fa - 1.0);
    wa = smoothstep(0.25, 0.75, wa);        // (mostly one layer at a time: an even mix of the two is flat)
    vec4 c = mix(
      textureLod(uWood, vec3(x, vFlow.x - vFlow.y * (fb - 0.5) * ${fl(SMOKE_SIM.flow)}, mod(floor(ca + 0.5) * 5.0 + own, 24.0)), vUv.y),
      textureLod(uWood, vec3(x, vFlow.x - vFlow.y * (fa - 0.5) * ${fl(SMOKE_SIM.flow)}, mod(floor(ca) * 5.0 + 3.0 + own, 24.0)), vUv.y), wa);
    float billow = 0.5 + 0.55 * min(big.r * big.r * uTauScale, 1.8);
    dens = c.r * c.r * uTauScale * mix(billow, 1.0, smoothstep(0.5, 0.9, vPuff.z));
    float F = c.g * c.g, U = c.b * c.b, side = c.a - 0.5;
    // the Sun's light from its direction: the baked views weighed by the squares of its components
    float mid = max(dot(uFitMid, vec3(F, U, 1.0)), 0.0);
    float back = max(dot(uFitBack, vec4(F, U, exp(-1.2 * c.r * c.r * uTauScale), 1.0)), 0.0);
    lit = sx * sx * max(mid + (sx > 0.0 ? side : -side), 0.0) + sy * sy * U + sz * sz * (sz > 0.0 ? F : back);
    sky = clamp(dot(uFitAmb, vec3(F, U, 1.0)), 0.0, 1.0);
    under = 1.0 - U;
  } else {
    // a soft staff of smoke (Yoma 38a: it rose like a stick): a smooth neck over the coals that opens into thin folded
    // sheets, turning over one another as they rise (cells about four times as tall as they are wide: longer ones read as
    // bars of light). Near-straight below, a slow waver higher up
    float up = smoothstep(0.1, 2.6, h);
    vec4 n1 = textureLod(uNoise, vec2(vQ.x * 0.05 + seed * 0.37, (h - rise * uTime) * 0.11), vUv.y);
    float x = vQ.x / mix(0.5, 1.0, smoothstep(0.0, 1.6, h)) + ((n1.r - 0.5) * 1.1 + (n1.g - 0.5) * 0.6) * up;
    vec4 n2 = textureLod(uNoise, vec2(x * 0.11 + n1.g * 0.12 + seed * 0.71, (h - 1.15 * rise * uTime) * 0.13), vUv.y);
    float fold = 1.0 - abs(2.0 * n2.b - 1.0);
    fold *= fold;
    dens = (1.0 - smoothstep(0.15, 1.25, abs(x))) * mix(1.0, 0.25 + 1.35 * fold * (0.6 + 0.8 * n2.g), 0.35 + 0.65 * up);
    lit = 0.6; sky = 0.7; under = 0.5;
  }
  // forming over the first metres above the flames (hot gas, little soot yet)
  float form = kind < 0.5 ? smoothstep(0.0, 1.0 + 0.8 * r, h) : smoothstep(0.0, 0.35, h);
  // denser low down, where it has not yet drawn the air in
  float tauP = tau * dens * form * (kind < 0.5 ? 1.0 + 0.7 * (1.0 - smoothstep(0.0, 8.0 * r, h)) : 1.0);
  float a = (1.0 - exp(-tauP)) * diss;
  if (a <= 0.003) discard;
  // behind the column its thin parts shine (forward scattering)
  float fwd = hg(dot(V, uSunDir), 0.6) * 12.566 * exp(-0.7 * tauP);
  vec3 direct = sun * (lit * lit * 0.62 + fwd * 0.012);   // (squared: the billows' shaded sides stand out)
  vec3 amb = mix(uGround, uSky, 0.6) * (0.05 + 1.25 * sky);
  float ember = 0.3 + 0.7 * under;                          // the flames light what faces down
#else
  float t = uTime;
  // the smoke's own coordinates (m): across the column, and up it, moving up with the gas; the eddies grow with the column
  float ed = 0.6 + 0.8 * r;                                    // the large eddies' size (m)
  vec2 m = vec2(vQ.x * r, h - rise * t);
  // (the basis: 4 / 8 / 16 / 32 cells a tile in r / g / b / a — fx/noise.js)
  // the roll: a slow domain warp (≈ 1.5 eddies) that turns over as it rises
  vec2 w = texture2D(uNoise, m / (ed * 6.0) + vec2(seed * 0.37, t * 0.003)).rg - 0.5;
  vec2 mw = m + w * ed * 1.2;
  float n1 = texture2D(uNoise, mw / (ed * 8.0) + vec2(seed * 0.71, 0.0)).g;
#ifdef LOW_Q
  float n = n1;
#else
  float n2 = texture2D(uNoise, mw / (ed * 7.0) + vec2(seed * 1.3, -t * 0.01)).b;
  float n = n1 * 0.68 + n2 * 0.32;
#endif
  // the column's edge bulges with the billows: the effective radius ±25 %
  // (the bulge ≤ 1.3: the ribbon reaches 1.45 radii, so the column never meets the ribbon's straight sides — r2: a bulge of
  // 1.375 inside a 1.3 ribbon showed as a vertical cut)
  float xe = vQ.x / clamp(1.0 + 0.5 * (n - 0.5) + 0.25 * (w.x), 0.75, 1.3);
  float chord = sqrt(max(1.0 - xe * xe, 0.0));
  if (chord <= 0.0 || diss <= 0.002) discard;
  // forming over the first metres above the flames (hot gas, little soot yet)
  float form = smoothstep(0.0, 2.0 + 0.8 * r, h);
  float tauP = tau * chord * (0.3 + 1.4 * n) * form;
  float a = (1.0 - exp(-tauP)) * diss;
  if (a <= 0.003) discard;
  // the cylinder's normal here, tilted by the billows' relief
  vec3 nrm = normalize(vRight * (xe + w.x * 0.8) + vec3(0.0, w.y * 0.8, 0.0) + vFwd * chord);
  // key light: through the column to this point (none on its sunward face, the whole width on the far side), a multiple-
  // scattering floor, and the forward-scattered rim when the light is behind
  float ndl = dot(nrm, uSunDir);
  float tauL = tau * 0.5 * (1.0 - ndl) * (0.6 + 0.8 * n);
  float diff = exp(-tauL) * clamp(ndl * 0.5 + 0.5, 0.0, 1.0) + 0.22 * exp(-0.3 * tauL);
  float fwd = hg(dot(V, uSunDir), 0.6) * 12.566 * exp(-tauL * 0.6) * (1.0 - a * 0.6);
  vec3 direct = sun * (diff * 0.318 + fwd * 0.05);
  // sky above, the lit ground below; the column's core sees less of either
  vec3 amb = mix(uGround, uSky, nrm.y * 0.5 + 0.5) * (0.55 + 0.45 * exp(-0.4 * tauP));
  float ember = 0.4 + 0.6 * clamp(0.3 - nrm.y, 0.0, 1.0);
#endif
  // the fire beneath lights the column from below: inverse square from the flames (physical cd × uP), through at most a few
  // widths of smoke on its way up the flanks (gate-env-render SMOKE_GLOW_PATH)
  float hb = h + vPuff.w * 0.5 + r;
  float tg = tau * 0.6 * min(h, ${SMOKE_GLOW_PATH.toFixed(1)} * 2.0 * r) / max(2.0 * r, 0.1);
  vec3 glow = vGlow * uP * exp(-tg) / (hb * hb) * 0.318 * ember;
  vec3 night = vec3(0.0);
#ifdef SIM
  if (kind < 0.5) {
    // by night the column is never a black cut-out: the great pyre, a broad fire, throws a faint warmth up its lower part
    // even where the flames are hidden behind a wall, and the sky (the Moon, when up) greys what stands above
    glow += vGlow * uP * 0.25 * ember / (h * h + 100.0);
    float dark = 1.0 - smoothstep(0.02, 0.3, dot(uSunColor, vec3(0.2126, 0.7152, 0.0722)));
    night = vec3(0.8, 0.9, 1.15) * dot(uSky, vec3(0.2126, 0.7152, 0.0722)) * 2.2 * dark * (0.3 + 0.7 * smoothstep(5.0, 30.0, h));
  }
#endif
  // wood smoke: fine grey particles (a little warm); incense paler
  vec3 albedo = mix(vec3(0.5, 0.49, 0.48), vec3(0.8, 0.81, 0.84), kind);
  vec3 ambD = mix(vec3(dot(amb, vec3(0.2126, 0.7152, 0.0722))), amb, 0.6);
  vec3 col = albedo * ((direct + ambD + night) * vOpen + glow);
  // indoors the incense is lit by its room (gold, lamps), the colour the eye has adapted to and more than the little sky
  // that reaches in: a pale staff, not a sky-blue one
  vec3 room = vec3(1.13, 1.0, 0.76) * (1.0 + 0.3 * (1.0 - vOpen)) / mix(vec3(1.0), max(uWB, vec3(0.05)), 0.85);
  col = mix(col, dot(col, vec3(0.2126, 0.7152, 0.0722)) * room, kind);
  col = mix(col, uFogColor, fogAmount());
  a *= softFade(vViewZ, 1.5);
  gl_FragColor = vec4(col, 1.0);
  ${OUTPUT}
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}
`;

/**
 * Create the FX materials. `shared` uniforms (time, noise, depth, exposure, fog) are shared by reference.
 */
export function createFxMaterials({ soft, low, noise }) {
  const shared = {
    uTime: { value: 0 },
    uNoise: { value: noise },
    uDepth: { value: null },
    uResolution: { value: new Vector2(1, 1) },
    uNearFar: { value: new Vector2(0.1, 1000) },
    uP: { value: 3e-5 },
    uCap: { value: 24 },
    uFireGain: { value: 1 },
    uWB: { value: new Vector3(1, 1, 1) },
    uFog: { value: new Vector4(0, 0, 0, 1) },
    uFogColor: { value: new Color(0, 0, 0) },
  };
  const def = defines(soft, low);
  const common = { defines: def, transparent: true, depthWrite: false, depthTest: !soft, fog: false };
  const make = (name, kind, vs, fs, extra = {}) => {
    const m = new ShaderMaterial({ ...common, name, uniforms: { ...shared, ...extra }, vertexShader: vs, fragmentShader: fs });
    m.userData.fxKind = kind;
    setBlend(m, kind, low);
    return m;
  };
  const flame = make('fx.flame', 'flame', FLAME_VS, FLAME_FS);
  // the simulated flames: the same source, their frames set when they arrive (fx/smoke-sim.js)
  const flameSim = make('fx.flameSim', 'flame', FLAME_VS, FLAME_FS, { uFlames: { value: null }, uFrames: { value: 48 } });
  flameSim.userData.defines = { FLAME_SIM: 1 };
  flameSim.defines = { ...defines(soft, low), FLAME_SIM: 1 };
  const halo = make('fx.halo', 'halo', HALO_VS, HALO_FS);
  const ember = make('fx.ember', 'ember', EMBER_VS, EMBER_FS);
  const bed = make('fx.bed', 'bed', BED_VS, BED_FS);
  const glint = make('fx.glint', 'glint', GLINT_VS, GLINT_FS, { uGlint: { value: new Vector4(4, 0.7, 1, 1) }, uGlint2: { value: new Vector4(0, 0.1, 0, 0) } });
  const spill = make('fx.spill', 'spill', SPILL_VS, SPILL_FS, {
    uGateC: { value: new Vector4() }, uGateU: { value: new Vector4() }, uGateN: { value: new Vector4() },
    uSpillT0: { value: new Vector4() }, uSpillT1: { value: new Vector4() }, uSpillS: { value: new Vector2(-0.1, 0.15) },
    uSpillCol: { value: new Vector3(1, 1, 1) }, uSpillCap: { value: 1 }, uSpillRef: { value: 0 }, uSpillAlb: { value: new Vector3(0.5, 0.45, 0.36) },
  });
  const smoke = make('fx.smoke', 'smoke', SMOKE_VS, SMOKE_FS, {
    uSunDir: { value: new Vector3(0, 1, 0) },
    uSunColor: { value: new Color(0, 0, 0) },
    uSky: { value: new Color(0.1, 0.12, 0.15) },
    uGround: { value: new Color(0.04, 0.04, 0.04) },
  });
  // the simulated column: the same source and light uniforms, its textures set when they arrive (fx/smoke-sim.js)
  const smokeSim = make('fx.smokeSim', 'smoke', SMOKE_VS, SMOKE_FS, {
    ...Object.fromEntries(['uSunDir', 'uSunColor', 'uSky', 'uGround'].map((k) => [k, smoke.uniforms[k]])),
    uWood: { value: null }, uPx: { value: 0.001 }, uTile: { value: new Vector2() }, uTauScale: { value: 1 },
    uFitMid: { value: new Vector3() }, uFitAmb: { value: new Vector3() }, uFitBack: { value: new Vector4() },
  });
  smokeSim.userData.defines = { SIM: 1 };
  smokeSim.defines = { ...defines(soft, low), SIM: 1 };
  const veil = make('fx.veil', 'smoke', VEIL_VS, VEIL_FS, {
    ...Object.fromEntries(['uSunColor', 'uSky', 'uGround'].map((k) => [k, smoke.uniforms[k]])),
    uOpen: { value: 0 }, uMin: { value: new Vector3() }, uMax: { value: new Vector3() }, uVeil: { value: new Vector4() },
  });
  veil.side = BackSide;
  return { shared, flame, flameSim, halo, ember, smoke, smokeSim, veil, bed, glint, spill };
}

/** Switch soft-depth / quality defines (tier change) and recompile. */
export function setFxMaterialMode(mats, { soft, low }) {
  for (const m of [mats.flame, mats.flameSim, mats.halo, mats.ember, mats.smoke, mats.smokeSim, mats.veil, mats.bed, mats.glint, mats.spill]) {
    m.defines = { ...defines(soft, low), ...m.userData.defines };
    m.depthTest = !soft;
    setBlend(m, m.userData.fxKind, low);
    m.needsUpdate = true;
  }
}
