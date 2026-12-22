// Fair-weather clouds: cumulus with their bases ≈ 1.1 km above the viewer and thin cirrus at ≈ 9 km, drawn by the sky dome
// only (never in front of the world: the dome is the last opaque draw, on the far plane), lit by the Sun's and the Moon's
// actual direction and colour at the cloud (the transmittance LUT), dimmed and hazed by the air in front of them.
//
// Cumulus: prepared offline by a volumetric renderer (tools/bake/clouds.cpp) as maps of the whole sky in an azimuthal
// equidistant projection, uv = 0.5 + 0.5 · normalize(dir.xz) · zenith angle / 92°: each texel holds the cloud's opacity,
// how much sky light reaches it, and the sunlight it scatters when the light is at the zenith or low in the E, S, W or N.
// The dome weighs the five by the light's direction and adds the forward scattering. Three skies (few, scattered,
// broken); the date's cloud amount picks one, or none. They drift by turning slowly about the zenith.
// Cirrus: a tile baked on the CPU in a Worker (clouds-core.js).
//
// Cost: three fetches a sky pixel on every tier (two cumulus, one cirrus), no loop, no branch. The stars read the cover
// once per star in their vertex shader. The maps are 1024² on the weak tiers (two RGBA8, ≈ 11 MB with mips, ≈ 340 KB
// to download) and 2048² on the others (≈ 45 MB, ≈ 1.1 MB); only the date's sky is loaded.
//
// Determinism: a pure function of the sim's absolute time and date — the date picks the sky, its starting turn and the
// cirrus offset (some days clear); the turn and the cirrus drift follow the minutes since the epoch (time.ms), wrapped in
// double precision on the CPU; fair-weather cumulus are convective, so their thin edges wear away toward night.
//
// Lighting of the courts is unchanged: the clouds are in neither the environment map's sky (ENV_PASS) nor the probe
// captures, the exposure meter reads the clear-sky LUT, and they cast no shadow on the ground.
import {
  DataTexture, RGBAFormat, RedFormat, UnsignedByteType, RepeatWrapping, ClampToEdgeWrapping, LinearFilter,
  LinearMipmapLinearFilter, Vector3, Vector4, MathUtils,
} from 'three';
import { bakeClouds } from './clouds-core.js';
import { decodeSky } from './clouds-sky.js';

// texels a side: the cirrus tile and the cumulus sky maps, on the weak tiers ('flat') and the others ('full')
export const CLOUD_SIZES = { flat: { cirrus: 512, sky: 1024 }, full: { cirrus: 1024, sky: 2048 } };
const CI_TILE = 160;    // km: the cirrus tile (strokes ≈ 27 × 4 km)
const CU_MID = 1.35, CI_ALT = 9.0; // km: the cumulus' middle above the viewer (haze, light); the cirrus above sea level
const CI_WIND = [1.15, -0.2]; // km per minute, world x east, z south: the upper westerlies ≈ 20 m/s ⚙
const CI_ROT_DEG = 35, CI_ROT = (CI_ROT_DEG * Math.PI) / 180; // the cirrus tile's turn (CLOUD_UNIFORMS_GLSL)
const CI_C = Math.cos(CI_ROT), CI_S = Math.sin(CI_ROT);
const CI_DRIFT = [CI_C * CI_WIND[0] - CI_S * CI_WIND[1], CI_S * CI_WIND[0] + CI_C * CI_WIND[1]]; // in the tile's frame
const CU_SPIN = (0.5 * Math.PI) / 180; // the cumulus map's turn about the zenith, rad per sim minute ⚙
const THETA_MAX = (92 * Math.PI) / 180; // the map's edge, 2° below the horizon (tools/bake/clouds.cpp)
// seasonal chance of a day with cumulus, and how many ⚙ — Jerusalem: dry summers (June–September cloudless), fair-weather
// cumulus and passing cloud from the early rains (yoreh, Cheshvan) through the winter; never overcast (no rain is drawn)
const CU_CHANCE = [0.6, 0.6, 0.55, 0.45, 0.25, 0.04, 0, 0, 0.06, 0.3, 0.6, 0.6];
const CU_AMOUNT = [0.06, 0.16];
// the sky a cloud amount shows
const skyFor = (amount) => (amount >= 0.145 ? 'broken' : amount >= 0.1 ? 'scattered' : amount > 0 ? 'few' : null);
// the season's least cirrus cover (gate-env-render: high cloud ahead of the early-rain fronts; summer clear)
export const CIRRUS_FLOOR = [0.3, 0.28, 0.24, 0.16, 0.06, 0, 0, 0, 0, 0.15, 0.28, 0.3];

function hash01(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return ((h >>> 0) % 100000) / 100000;
}
const smooth = (a, b, x) => { const t = MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = (x) => x - Math.floor(x);
// bilinear read of one channel of a square byte image (0..1), wrapping or clamping at its edges
const texel = (data, n, stride, i, j, repeat) => {
  if (repeat) { i = ((i % n) + n) % n; j = ((j % n) + n) % n; } else { i = Math.min(n - 1, Math.max(0, i)); j = Math.min(n - 1, Math.max(0, j)); }
  return data[(j * n + i) * stride] / 255;
};
function bilinear(data, n, stride, u, v, repeat) {
  const x = u * n - 0.5, y = v * n - 0.5, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  return (texel(data, n, stride, i, j, repeat) * (1 - fx) + texel(data, n, stride, i + 1, j, repeat) * fx) * (1 - fy)
    + (texel(data, n, stride, i, j + 1, repeat) * (1 - fx) + texel(data, n, stride, i + 1, j + 1, repeat) * fx) * fy;
}

// ------------------------------------------------------------------------------------------------ GLSL
// Uniforms shared by the dome and the stars.
export const CLOUD_UNIFORMS_GLSL = /* glsl */`
uniform sampler2D uCloudTex; // the cirrus tile (r)
uniform sampler2D uCuTexA;   // the cumulus sky map: opacity, sky light, sunlight from the zenith (square roots)
uniform vec4 uCuUV;    // xy cos, sin of the cumulus map's turn about the zenith, z cumulus opacity, w cloud amount
uniform vec4 uCuLit;   // x, y weight of the zenith light for the Sun, the Moon; z how far the thin edges are worn; w low Sun
uniform vec4 uCiUV;    // xy cirrus offset (tile), z 1 / tile (1/km), w coverage
uniform vec4 uCloudH;  // x cumulus, z cirrus — km above the viewer; w master opacity (0 = none)
// the cirrus field turned ${CI_ROT_DEG}° from the world's axes: its fibres run from the WNW, oblique to the Temple's east–west
// axis (aligned with it, the opening frame looking west saw them converge on the vanishing point like searchlight beams)
const mat2 MK_CI_ROT = mat2( ${Math.cos(CI_ROT).toFixed(6)}, ${Math.sin(CI_ROT).toFixed(6)}, ${(-Math.sin(CI_ROT)).toFixed(6)}, ${Math.cos(CI_ROT).toFixed(6)} );
float mkShellDist( float r0, float mu, float dh ) { float b = r0 * mu; return - b + sqrt( b * b + dh * ( 2.0 * r0 + dh ) ); }
// the cumulus map's coordinates of a view direction (azimuthal equidistant about the zenith, turned by the drift)
vec2 mkCuUV( vec3 dir ) {
  vec2 q = dir.xz * ( acos( clamp( dir.y, -1.0, 1.0 ) ) * ${(1 / THETA_MAX).toFixed(6)} / max( length( dir.xz ), 1e-4 ) );
  return 0.5 + 0.5 * vec2( uCuUV.x * q.x + uCuUV.y * q.y, uCuUV.x * q.y - uCuUV.y * q.x );
}
// the map's opacity as drawn now: its thin edges worn away toward night (uCuLit.z)
float mkCuAlpha( float a ) { return clamp( ( a - uCuLit.z ) / ( 1.0 - uCuLit.z ), 0.0, 1.0 ) * uCuUV.z; }
`;

// The cover a point of light behind the clouds (a star) sees: explicit LOD (vertex shaders have no derivatives)
export const CLOUD_COVER_GLSL = /* glsl */`
float mkCloudCover( vec3 dir, float r0 ) {
  float mu = max( dir.y, 0.0 );
  vec2 uvC = MK_CI_ROT * dir.xz * mkShellDist( r0, mu, uCloudH.z ) * uCiUV.z + uCiUV.xy;
  float aB = mkCuAlpha( textureLod( uCuTexA, mkCuUV( dir ), 2.0 ).r );
  float aC = 0.6 * smoothstep( 1.0 - uCiUV.w, 1.0 - uCiUV.w + 0.3, textureLod( uCloudTex, uvC, 2.0 ).r );
  return uCloudH.w * ( 1.0 - ( 1.0 - aB ) * ( 1.0 - aC ) ) * smoothstep( 0.0, 0.05, dir.y );
}
`;

// The dome. Needs hgPhase, uObsR, uSunDir, uMoonDir. mkClouds composites the two layers over the sky radiance L (scene
// units) and returns the transmittance a disc behind them keeps. No flow control: implicit derivatives throughout.
export const CLOUD_GLSL = /* glsl */`
${CLOUD_UNIFORMS_GLSL}
uniform sampler2D uCuTexB;  // sunlight from the low E, S, W, N (square roots)
uniform vec4 uCuWSun;       // their weights for the Sun's direction (in the map's frame) …
uniform vec4 uCuWMoon;      // … and the Moon's
uniform vec3 uCuSig;        // mean extinction (1/km) of the air between the viewer and the cumulus
uniform vec3 uCiSig;        // … and the cirrus
uniform vec3 uCuSunE;       // the Sun's beam at the cumulus (its air path and the Earth's shadow included; lx, physical)
uniform vec3 uCiSunE;       // … at the cirrus
uniform vec3 uCloudMoonE;   // the Moon's beam at the clouds (lx, physical, its own air path included)
uniform vec3 uCloudAmb;     // sky radiance reaching a cloud from around (Esky / π, physical)
uniform vec3 uCloudGnd;     // the lit ground below it (radiance, physical)
// water droplets scatter forward: a gentle lobe over the whole cloud, a strong one through its thin edges (the silver
// lining); 1 = what an isotropic scatterer would send
float mkCuPhase( float c, float thin ) {
  return 0.78 + 0.22 * 4.0 * PI * hgPhase( c, 0.35 ) + 0.35 * thin * min( 4.0 * PI * hgPhase( c, 0.65 ), 9.0 );
}
float mkClouds( vec3 dir, vec3 Tfull, float outScale, inout vec3 L ) {
  float r0 = uObsR;
  float mu = max( dir.y, 0.0 );
  float tm = mkShellDist( r0, mu, uCloudH.x ), tC = mkShellDist( r0, mu, uCloudH.z );
  vec2 uvM = mkCuUV( dir );
  vec4 cA = texture( uCuTexA, uvM ), cB = texture( uCuTexB, uvM );
  float cirrus = texture( uCloudTex, MK_CI_ROT * dir.xz * tC * uCiUV.z + uCiUV.xy ).r;
  vec3 Lsky = L;
  float cs = dot( dir, uSunDir ), cm = dot( dir, uMoonDir );

  // ---- cirrus (behind the cumulus): thin, fibrous; forward-scattering ice. (The forward peak capped: by the setting Sun
  // the old cirrus blew out into a white fan.) Thin ice, optical depth ≈ 0.3 at the fibres' cores: moonlit, a faint veil
  float aC = 0.45 * smoothstep( 1.0 - uCiUV.w, 1.0 - uCiUV.w + 0.3, cirrus ) * smoothstep( 0.0, 0.03, dir.y ) * uCloudH.w;
  float phC = min( mix( hgPhase( cs, 0.75 ), hgPhase( cs, -0.2 ), 0.35 ) * 4.0 * PI, 2.2 );
  float phM = min( mix( hgPhase( cm, 0.75 ), hgPhase( cm, -0.2 ), 0.35 ) * 4.0 * PI, 3.0 );
  vec3 Lci = uCiSunE * phC * 0.05 + uCloudMoonE * phM * 0.02 + uCloudAmb * 0.85;
  vec3 TfC = exp( - uCiSig * tC );
  vec3 frontC = clamp( ( 1.0 - TfC ) / max( 1.0 - Tfull, vec3( 1e-3 ) ), 0.0, 1.0 );
  L = mix( L, Lci * outScale * TfC + Lsky * frontC, aC );

  // ---- cumulus: the sunlight the map holds for this light, the sky's and the ground's light on what they reach
  float aCu = mkCuAlpha( cA.r ) * uCloudH.w * smoothstep( 0.004, 0.05, dir.y );
  float amb = cA.g;
  float zen = cA.b * cA.b;
  vec4 low = cB * cB;
  float thin = 1.0 - smoothstep( 0.35, 0.97, cA.r );
  float sun = ( dot( low, uCuWSun ) + zen * uCuLit.x ) * mkCuPhase( cs, thin );
  float moon = ( dot( low, uCuWMoon ) + zen * uCuLit.y ) * mkCuPhase( cm, thin );
  // (the constant: what diffuses through a high-lit cloud to its shaded side, past the map's few orders of scattering; a
  // Sun near the horizon lights the undersides a little instead, the parts that see little of the sky)
  vec3 Lcu = uCuSunE * ( 0.56 * sun + mix( 0.025, 0.02 * ( 1.0 - amb ), uCuLit.w ) ) + uCloudMoonE * ( 0.56 * moon + 0.02 )
           + uCloudAmb * 1.15 * amb + uCloudGnd * 0.3 * ( 1.0 - amb );
  vec3 Tf = exp( - uCuSig * tm );
  vec3 front = clamp( ( 1.0 - Tf ) / max( 1.0 - Tfull, vec3( 1e-3 ) ), 0.0, 1.0 );
  L = mix( L, Lcu * outScale * Tf + Lsky * front, aCu );
  // what a disc behind keeps (the cirrus is thin ice: the Sun shines through it, dimmed)
  return ( 1.0 - aCu ) * ( 1.0 - 0.6 * aC );
}
`;

// ------------------------------------------------------------------------------------------------ CPU side
export function createCloudUniforms() {
  return {
    uCloudTex: { value: null },
    uCuTexA: { value: null },
    uCuTexB: { value: null },
    uCuUV: { value: new Vector4(1, 0, 0, 0) },
    uCuLit: { value: new Vector4(1, 1, 0, 0) },
    uCuWSun: { value: new Vector4() },
    uCuWMoon: { value: new Vector4() },
    uCiUV: { value: new Vector4(0, 0, 1 / CI_TILE, 0) },
    uCloudH: { value: new Vector4(CU_MID, 0, 8, 0) },
    uCuSig: { value: new Vector3() },
    uCiSig: { value: new Vector3() },
    uCuSunE: { value: new Vector3() },
    uCiSunE: { value: new Vector3() },
    uCloudMoonE: { value: new Vector3() },
    uCloudAmb: { value: new Vector3() },
    uCloudGnd: { value: new Vector3() },
  };
}

/** run one job on a fresh worker; resolves its message, or null if there is no worker or it fails */
function inWorker(job) {
  return new Promise((resolve) => {
    let worker = null;
    try { worker = new Worker(new URL('./clouds.worker.js', import.meta.url), { type: 'module', name: 'mikdash-clouds' }); } catch { resolve(null); return; }
    const done = (d) => { worker.terminate(); resolve(d); };
    worker.onmessage = (e) => done(e.data?.error ? null : e.data);
    worker.onerror = () => done(null);
    worker.postMessage(job);
  });
}

let bake = null; // the cirrus tile's promise
/**
 * start the cirrus bake (a Worker; IndexedDB-cached). Idempotent: the first call's size stands (a later tier switch keeps
 * it). Screenshots start it in env's prewarm, beside the world build, and wait for it; normal play after the first view.
 */
export function startCloudBake(size = CLOUD_SIZES.full.cirrus) {
  bake ||= inWorker({ size }).then((m) => m?.data || bakeClouds(size));
  return bake;
}

/** a prepared sky's two arrays (clouds-sky.js), in a worker or else here; null if they cannot be had */
async function loadSky(name, size) {
  const base = new URL(`${import.meta.env.BASE_URL}assets/clouds/`, document.baseURI);
  const urls = ['a', 'b'].map((k) => new URL(`${name}-${size}-${k}.webp`, base).href);
  const d = await inWorker({ sky: urls });
  if (d) return d;
  try {
    return await decodeSky(urls, (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }));
  } catch (e) {
    console.warn('[env] cloud sky unavailable', e);
    return null;
  }
}

/**
 * The cloud state: the textures (1 × 1 empty ones until they land, then faded in) and the per-frame uniforms.
 * opts: { ATMO, mie } from env (the extinction of the air in front of each layer); size: one of CLOUD_SIZES.
 */
export function createClouds(ctx, U, { ATMO, mie, size = CLOUD_SIZES.full }) {
  const blank = (format, channels) => {
    const t = new DataTexture(new Uint8Array(channels), 1, 1, format, UnsignedByteType);
    t.needsUpdate = true;
    return t;
  };
  const texture = (data, n, format, wrap, name) => {
    const t = new DataTexture(data, n, n, format, UnsignedByteType);
    t.wrapS = t.wrapT = wrap;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = Math.min(8, ctx.renderer?.capabilities?.getMaxAnisotropy?.() || 1);
    t.name = name;
    t.needsUpdate = true;
    return t;
  };
  const noCirrus = blank(RedFormat, 1), noSky = blank(RGBAFormat, 4);
  U.uCloudTex.value = noCirrus;
  U.uCuTexA.value = noSky; U.uCuTexB.value = noSky;

  const p = ctx.params?.raw;
  const urlCu = parseFloat(p?.get?.('cumulus')), urlCi = parseFloat(p?.get?.('cirrus'));
  const off = p?.get?.('clouds') === '0';
  const shot = !!ctx.params?.shot;
  const out = { sunT: 1 };
  let cirrus = null;      // { tex, data, n }
  let cu = null;          // { name, a, b, data, n }: the sky on the GPU
  let wanted = null;      // the sky the date asks for
  let loading = null;     // the name being fetched
  let started = false;    // loads allowed (a screenshot at once, play after the first view)
  let ciAt = -1, cuAt = -1; // when each layer began to fade in

  const dropSky = () => {
    if (!cu) return;
    cu.a.dispose(); cu.b.dispose(); cu = null; cuAt = -1;
    U.uCuTexA.value = noSky; U.uCuTexB.value = noSky;
  };
  /** fetch the wanted sky unless it is here or on its way; resolves when the wanted one is in (or cannot be had) */
  let pending = Promise.resolve();
  function fetchWanted() {
    if (!started || off) return pending;
    const name = wanted;
    if (!name || cu?.name === name || loading === name) return pending;
    loading = name;
    pending = loadSky(name, size.sky).then((d) => {
      if (loading !== name) return pending; // another date was asked for meanwhile: wait for that one
      loading = null;
      if (!d || wanted !== name) return undefined;
      dropSky();
      cu = { name, n: d.size, data: d.a, a: texture(d.a, d.size, RGBAFormat, ClampToEdgeWrapping, `env.cumulus.${name}.a`), b: texture(d.b, d.size, RGBAFormat, ClampToEdgeWrapping, `env.cumulus.${name}.b`) };
      U.uCuTexA.value = cu.a; U.uCuTexB.value = cu.b;
      return undefined;
    });
    return pending;
  }
  const landCirrus = (data) => {
    if (!data || cirrus || off) return;
    const n = Math.round(Math.sqrt(data.length));
    cirrus = { data, n, tex: texture(data, n, RedFormat, RepeatWrapping, 'env.cirrus') };
    U.uCloudTex.value = cirrus.tex;
    noCirrus.dispose();
  };

  let dateKey = '', day = null;
  function dayWeather(time) {
    const ds = time.dateString || '';
    if (ds === dateKey && day) return day;
    dateKey = ds;
    const m = ((time.date?.m ?? 1) - 1 + 12) % 12;
    // ⚙ the salts are chosen so that the default date (2026-11-02, the opening frame) has a scattering of cumulus
    const hc = hash01(`${ds}#cu7`), ha = hash01(`${ds}#cua8`), hci = hash01(`${ds}#ci`), hfl = hash01(`${ds}#c`);
    const amount = hc < CU_CHANCE[m] ? CU_AMOUNT[0] + (CU_AMOUNT[1] - CU_AMOUNT[0]) * ha : 0;
    // cirrus as before (gate-env-render): the season's floor varied ±25 %, or a per-date draw that can only add to it
    const floor = CIRRUS_FLOOR[m] ?? 0;
    const ci = Math.max(floor * (0.75 + 0.5 * hfl), hci < 0.45 ? 0 : ((hci - 0.45) / 0.55) * 0.5);
    day = { cu: amount, ci, turn: hash01(`${ds}#ox`) * 2 * Math.PI, cx: hash01(`${ds}#cx`), cy: hash01(`${ds}#cy`) };
    return day;
  }
  const want = (d) => {
    const name = skyFor(Number.isFinite(urlCu) ? urlCu : d.cu);
    if (name === wanted) return;
    wanted = name;
    if (cu && cu.name !== name) dropSky();
    fetchWanted();
  };

  // a screenshot waits for the clouds (deterministic frames; the cirrus bake was started in env's prewarm, beside the
  // world build); normal play loads them after the first view (CLAUDE.md: non-view work after 'firstFrame') and fades
  // them in
  let ready = Promise.resolve();
  const start = () => {
    started = true;
    if (ctx.time?.dateString) want(dayWeather(ctx.time));
    return Promise.all([startCloudBake(size.cirrus).then(landCirrus), fetchWanted()]);
  };
  if (!off) {
    if (shot) ready = start();
    else ctx.bus?.on?.('firstFrame', () => { setTimeout(start, 1000); });
  }

  // the mean extinction of the air between the viewer and a layer (exponential atmosphere, straight path): the path
  // length × the mean of σ(h) over the heights it crosses — the same for every elevation (flat-earth slant), 1/km
  const h0 = ATMO.observerAltitude;
  const sigma = (h1, out) => {
    const mean = (H) => (H * (Math.exp(-h0 / H) - Math.exp(-h1 / H))) / (h1 - h0);
    const r = mean(ATMO.rayleighHeight), m = mean(ATMO.mieHeight);
    out.set(ATMO.rayleighScattering[0] * r + mie.ext[0] * m, ATMO.rayleighScattering[1] * r + mie.ext[1] * m, ATMO.rayleighScattering[2] * r + mie.ext[2] * m);
  };
  sigma(h0 + CU_MID, U.uCuSig.value);
  sigma(CI_ALT, U.uCiSig.value);
  U.uCloudH.value.set(CU_MID, 0, CI_ALT - h0, 0);

  // the weights of the four low lights for a world direction, in the map's frame; returns the zenith light's weight
  function lightWeights(dir, c, s, w) {
    const x = c * dir.x + s * dir.z, z = c * dir.z - s * dir.x;
    const flat = Math.hypot(x, z);
    const zen = flat > 1e-5 ? smooth(15, 75, Math.asin(MathUtils.clamp(dir.y, -1, 1)) / MathUtils.DEG2RAD) : 1;
    const k = flat > 1e-5 ? (1 - zen) / (flat * flat) : 0;
    const e = Math.max(x, 0), so = Math.max(z, 0), we = Math.max(-x, 0), n = Math.max(-z, 0);
    w.set(k * e * e, k * so * so, k * we * we, k * n * n); // cos² of the azimuth's distance: they sum to 1
    return zen;
  }

  // the cover toward a direction, on the CPU (as the stars' mkCloudCover): the Sun's, for render/'s sun shafts (ultra),
  // which a cumulus over the Sun should dim
  function coverToward(dir, r0) {
    if (dir.y <= 0.0) return 0;
    let aB = 0, aC = 0;
    const turn = U.uCuUV.value, lit = U.uCuLit.value, ci = U.uCiUV.value;
    if (cu) {
      const r = Math.acos(Math.min(1, dir.y)) / THETA_MAX / Math.max(Math.hypot(dir.x, dir.z), 1e-4);
      const qx = dir.x * r, qz = dir.z * r;
      const u = 0.5 + 0.5 * (turn.x * qx + turn.y * qz), v = 0.5 + 0.5 * (turn.x * qz - turn.y * qx);
      const a = bilinear(cu.data, cu.n, 4, u, v, false);
      aB = MathUtils.clamp((a - lit.z) / (1 - lit.z), 0, 1) * turn.z;
    }
    if (cirrus) {
      const b = r0 * dir.y, dh = U.uCloudH.value.z, t = -b + Math.sqrt(b * b + dh * (2 * r0 + dh));
      const x = (CI_C * dir.x - CI_S * dir.z) * t, z = (CI_S * dir.x + CI_C * dir.z) * t;
      const g = bilinear(cirrus.data, cirrus.n, 1, x * ci.z + ci.x, z * ci.z + ci.y, true);
      const s = MathUtils.clamp((g - (1 - ci.w)) / 0.3, 0, 1);
      aC = 0.45 * s * s * (3 - 2 * s);
    }
    return 1 - (1 - aB) * (1 - 0.6 * aC);
  }

  const T = [0, 0, 0];
  const fade = (at, now) => (at < 0 ? 0 : shot ? 1 : smooth(0, 4000, now - at));
  /** per frame: drift, amount, light at the clouds. */
  function update(time, { sunE0, sunDir, moonDir, moonE, moonColor, sky, ground, transmittanceCPU, obsR }) {
    if (off || !time) { U.uCloudH.value.w = 0; return; }
    const d = dayWeather(time);
    want(d);
    const min = Number.isFinite(time.ms) ? time.ms / 60000 : (time.t || 0);
    const turn = (d.turn + min * CU_SPIN) % (2 * Math.PI), c = Math.cos(turn), s = Math.sin(turn);
    U.uCiUV.value.set(wrap(d.cx - (CI_DRIFT[0] * min) / CI_TILE), wrap(d.cy - (CI_DRIFT[1] * min) / CI_TILE), 1 / CI_TILE, 0);
    // fair-weather cumulus are convective: they build with the day's heating and their thin edges wear away by night ⚙
    const hr = (((time.t || 0) / 60) % 24 + 24) % 24;
    const heat = smooth(8, 13, hr) * (1 - smooth(16, 21, hr));
    const amount = Number.isFinite(urlCu) ? MathUtils.clamp(urlCu, 0, 0.6) : d.cu * (0.55 + 0.45 * heat);
    const ci = Number.isFinite(urlCi) ? MathUtils.clamp(urlCi, 0, 1) : Number.isFinite(ctx.env?.cirrus) ? MathUtils.clamp(ctx.env.cirrus, 0, 1) : d.ci;
    U.uCiUV.value.w = ci;
    // fade in over 4 s once a layer has landed (after the first view; the start view's sky is dark before dawn)
    const now = performance.now();
    if (cirrus && ciAt < 0) ciAt = now;
    if (cu && cuAt < 0) cuAt = now;
    U.uCuUV.value.set(c, s, amount > 0 ? fade(cuAt, now) : 0, amount);
    // a time-lapse: at 600× the sky turns in seconds and the cirrus races: their opacity is lowered with the clock's speed
    // past 60× (to 30 % by 600×) — still a function of the time, the speed only sets how much shows
    const sp = time.paused ? 0 : Math.abs(time.speed || 0);
    U.uCloudH.value.w = Math.max(fade(ciAt, now), fade(cuAt, now)) * (1 - 0.7 * smooth(60, 600, sp));
    // the Sun's beam at each layer (its slant path from there; 0 once the layer is in the Earth's shadow)
    transmittanceCPU(obsR + CU_MID, sunDir.y, ATMO, T, 24);
    U.uCuSunE.value.set(sunE0 * T[0], sunE0 * T[1], sunE0 * T[2]);
    transmittanceCPU(obsR + (CI_ALT - h0), sunDir.y, ATMO, T, 24);
    U.uCiSunE.value.set(sunE0 * T[0], sunE0 * T[1], sunE0 * T[2]);
    // the Moon's beam at the cumulus (the cirrus see nearly the same), gone as it sets
    const up = moonDir ? smooth(-0.02, 0.02, moonDir.y) : 0;
    if (moonE > 0 && up > 0) {
      transmittanceCPU(obsR + CU_MID, moonDir.y, ATMO, T, 24);
      U.uCloudMoonE.value.set(up * moonE * T[0] * moonColor[0], up * moonE * T[1] * moonColor[1], up * moonE * T[2] * moonColor[2]);
    } else U.uCloudMoonE.value.set(0, 0, 0);
    const lit = U.uCuLit.value;
    lit.x = lightWeights(sunDir, c, s, U.uCuWSun.value);
    lit.y = moonDir ? lightWeights(moonDir, c, s, U.uCuWMoon.value) : 0;
    lit.z = Number.isFinite(urlCu) ? 0 : 0.18 * (1 - heat);
    lit.w = smooth(0.2, 0.0, sunDir.y);
    // sky: irradiance rgb (lx); ground: its lit radiance rgb (cd/m²)
    U.uCloudAmb.value.set(sky[0] / Math.PI, sky[1] / Math.PI, sky[2] / Math.PI);
    U.uCloudGnd.value.set(ground[0], ground[1], ground[2]);
    out.sunT = 1 - U.uCloudH.value.w * coverToward(sunDir, obsR);
  }

  return {
    uniforms: U,
    ready,
    update,
    /** probe captures and other passes that must not see the clouds: run fn with them hidden */
    hidden(fn) { const w = U.uCloudH.value.w; U.uCloudH.value.w = 0; try { return fn(); } finally { U.uCloudH.value.w = w; } },
    /** the cirrus tile (null until baked) */
    get texture() { return cirrus?.tex ?? null; },
    /** the name of the cumulus sky on screen (null: none, or not loaded yet) */
    get sky() { return cu?.name ?? null; },
    /** the share of the Sun's light the clouds let through toward the viewer (1 = clear), for screen-space effects */
    get sunTransmittance() { return out.sunT; },
    /** GPU memory held (with mipmaps) */
    get bytes() { return Math.round(((cirrus ? cirrus.n * cirrus.n : 0) + (cu ? 8 * cu.n * cu.n : 0)) * 4 / 3); },
    dispose() { wanted = null; dropSky(); cirrus?.tex.dispose(); noCirrus.dispose(); noSky.dispose(); },
  };
}
