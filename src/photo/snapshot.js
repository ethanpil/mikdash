// What the photo is made of, taken from the live scene at the moment it is opened.
//
// 1. The picture's own surfaces. The live materials are three's MeshStandardMaterial rewritten through onBeforeCompile
//    (world stone, terrain, robes, animals): no path tracer that reads `material.map` sees them as the walk does. So their
//    own shaders are kept and only their end is replaced: instead of lighting the surface they write it down (position,
//    normal, colour, roughness, metal, own glow, small-scale occlusion). surfaceMaterial() makes such a twin of a material
//    without touching it, and the twins draw the frame the tracer then lights (tracer.js).
// 2. The world the light travels through. The same twin, drawn as points, one pixel a vertex, writes every vertex's final
//    position and mean colour into a texture that is read back (capture): instancing, the figures' GPU skinning and every
//    colour rule have run by then, so nothing here knows how any of them works. The triangles go into a bounded list,
//    the smallest as seen from the camera left out first.
//
// The interface relied on, for whoever changes src/people or src/world/materials (all of it is stock three):
//   * every opaque lit thing is a Mesh / InstancedMesh with a MeshStandardMaterial or MeshPhysicalMaterial (or a subclass);
//   * its vertex shader leaves the final view-space position in `mvPosition`, as three's project_vertex does;
//   * its fragment shader keeps `#include <lights_physical_fragment>` in its text, and before it has set `diffuseColor`,
//     `roughnessFactor`, `metalnessFactor`, `normal` and `totalEmissiveRadiance`, as three's does;
//   * per-instance data are attributes of the geometry or the InstancedMesh; `count` and `drawRange` say what is drawn.
import {
  Scene, Layers, BufferGeometry, WebGLRenderTarget, FloatType, RGBAFormat, NearestFilter, NoBlending, Vector3, Sphere, Matrix4, Color, MeshBasicMaterial,
} from 'three';

const CAP_W = 2048, CAP_H = 1024;     // capture target: 2 M vertices at a time
let ids = 1 << 24;                    // material ids of our own, clear of three's

/** uniforms shared by every twin (one value each): photo capture on / off, the draw's vertices */
export function surfaceUniforms() {
  return {
    phG: { value: 0 },                        // 0 drawing the picture; 1 capturing vertices (every texture at its mean)
    phI: { value: new Int32Array([0, 0, 0, 0]) }, // capture: vertices an instance, first instance, first pixel, instances here
  };
}

const VERT_PARS = `
uniform float phG;
uniform ivec4 phI;
`;
const VERT_END = `
  if ( phG > 0.5 ) {
    int phN = gl_InstanceID - phI.y;
    int phAt = phI.z + phN * phI.x + gl_VertexID;
    bool phIn = phN >= 0 && phN < phI.w;
    vec2 phP = ( vec2( float( phAt % ${CAP_W} ), float( phAt / ${CAP_W} ) ) + 0.5 ) / vec2( ${CAP_W}.0, ${CAP_H}.0 );
    gl_Position = phIn ? vec4( phP * 2.0 - 1.0, 0.0, 1.0 ) : vec4( 2.0, 2.0, 2.0, 1.0 );
    gl_PointSize = 1.0;
  }
`;
// every texture read goes through explicit derivatives, so that one program draws the picture (phG 0: the usual mip) and
// captures vertices (phG 1: a footprint of the whole tile, i.e. its mean colour)
const FRAG_PARS = `
layout(location = 1) out highp vec4 phO1;
layout(location = 2) out highp vec4 phO2;
layout(location = 3) out highp vec4 phO3;
uniform float phG;
float phCut = 1.0;
vec4 phTex( sampler2D s, vec2 u ) { return textureGrad( s, u, dFdx( u ) + phG, dFdy( u ) + phG ); }
vec4 phTex( sampler2D s, vec2 u, float b ) { return textureGrad( s, u, ( dFdx( u ) + phG ) * exp2( b ), ( dFdy( u ) + phG ) * exp2( b ) ); }
float phOk( float x, float other ) { return x >= 0.0 ? min( x, 1.0 ) : x < 0.0 ? 0.0 : other; }
vec2 phOct( vec3 n ) {
  n /= abs( n.x ) + abs( n.y ) + abs( n.z );
  return n.z >= 0.0 ? n.xy : ( 1.0 - abs( n.yx ) ) * vec2( n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0 );
}
#undef texture2D
#define texture2D phTex
#define dFdx( x ) ( dFdx( x ) + phG )
#define dFdy( x ) ( dFdy( x ) + phG )
`;
const FRAG_END = `
  vec3 phP = ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;   // from the camera, world axes (m)
  float phAO = 1.0;
#ifdef USE_AOMAP
  phAO = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
#endif
  // (one invalid value would spread through the sums and the grain filter: a comparison with it fails, so it is replaced)
  vec3 phC = vec3( phOk( diffuseColor.r, 0.3 ), phOk( diffuseColor.g, 0.3 ), phOk( diffuseColor.b, 0.3 ) );
  float phR = phOk( roughnessFactor, 1.0 ), phM = phOk( metalnessFactor, 0.0 );
  if ( phG > 0.5 ) {
    gl_FragColor = vec4( phP, 1.0 + floor( phR * 63.0 + 0.5 ) + 64.0 * floor( clamp( PH_ALPHA * phCut, 0.0, 1.0 ) * 63.0 + 0.5 ) );
    phO1 = vec4( phC, phM );
    phO2 = phO3 = vec4( 0.0 );
  } else {
    vec3 phGn = cross( dFdx( vViewPosition ), dFdy( vViewPosition ) );
    float phL = length( phGn );
    phGn = phL > 0.0 ? phGn * ( dot( phGn, vViewPosition ) < 0.0 ? - 1.0 : 1.0 ) / phL : normalize( vViewPosition );
    phGn = ( vec4( phGn, 0.0 ) * viewMatrix ).xyz;
    vec3 phN = ( vec4( normalize( normal ), 0.0 ) * viewMatrix ).xyz;
    vec2 phE = floor( ( phOct( phGn ) * 0.5 + 0.5 ) * 4094.0 + 0.5 );
    gl_FragColor = vec4( phP, 1.0 + phE.x * 4096.0 + phE.y );      // (the face's own normal, 2 x 12 bits: exact in a float)
    phO1 = vec4( phC, phM );
    phO2 = vec4( dot( phN, phN ) > 0.5 ? phN : phGn, phR );
    phO3 = vec4( dot( totalEmissiveRadiance, vec3( 1.0 ) ) > 0.0 ? max( totalEmissiveRadiance, vec3( 0.0 ) ) : vec3( 0.0 ), phOk( phAO, 1.0 ) );
  }
}
`;
const CUT = '#include <lights_physical_fragment>';
// lighting code the surface's own part never reads: dropped before the live patch runs (it skips what it cannot find),
// which leaves programs a tenth the length of the live ones
const DROP = ['cube_uv_reflection_fragment', 'envmap_common_pars_fragment', 'envmap_physical_pars_fragment', 'fog_pars_fragment',
  'lights_pars_begin', 'lights_physical_pars_fragment', 'transmission_pars_fragment', 'shadowmap_pars_fragment'];
const drop = (src, names) => names.reduce((s, n) => s.replace(`#include <${n}>`, ''), src);

/** a material that reads every property of `live` but draws the surface itself instead of its light; dispose() frees it alone */
export function surfaceMaterial(live, uniforms) {
  const m = Object.create(live);
  Object.assign(m, { _listeners: undefined, fog: false, blending: NoBlending, transparent: false, dithering: false, depthTest: true, depthWrite: true, envMap: null, polygonOffset: false });
  Object.defineProperty(m, 'id', { value: ++ids });
  m.customProgramCacheKey = () => `${live.customProgramCacheKey.call(live)}|photo${live.transparent || live.alphaTest > 0 || live.alphaHash ? 'a' : ''}`;
  m.onBeforeCompile = (shader, renderer) => {
    shader.fragmentShader = drop(shader.fragmentShader, DROP);
    live.onBeforeCompile.call(live, shader, renderer);
    let vs = shader.vertexShader, fs = shader.fragmentShader;
    const at = fs.indexOf(CUT);
    if (at < 0 || !vs.includes('mvPosition')) throw new Error(`photo: unexpected shader (${live.name || live.type})`);
    vs = vs.replace('#include <shadowmap_pars_vertex>', '').replace('#include <shadowmap_vertex>', '');
    vs = VERT_PARS + vs.slice(0, vs.lastIndexOf('}')) + VERT_END + '}\n';
    // (a cut-out leaf keeps its vertices while capturing: its mean opacity becomes the triangle's. A vertex the live shader
    // drops, by a hair shell's locks or a figure's dithered fade, counts as open, so its triangle lets that share of light by)
    fs = fs.slice(0, at).replace('#include <alphatest_fragment>', '#ifdef USE_ALPHATEST\n if ( phG < 0.5 && diffuseColor.a < alphaTest ) discard;\n#endif')
      .replace('#include <alphahash_fragment>', '').replace(/\bdiscard\s*;/g, '{ if ( phG < 0.5 ) discard; else phCut = 0.0; }');
    shader.vertexShader = vs;
    // (a solid material's alpha is not its opacity: the masonry keeps its joints' distance there)
    const sheer = live.transparent || live.alphaTest > 0 || live.alphaHash;
    shader.fragmentShader = `#define PH_ALPHA ${sheer ? 'diffuseColor.a' : '1.0'}\n${FRAG_PARS}${fs}${FRAG_END}`;
    Object.assign(shader.uniforms, uniforms);
  };
  return m;
}

/** the same object drawn from another scene with another material: nothing on the live one changes */
function twin(o, material) {
  const p = Object.create(o);
  p.material = material;
  p.children = [];
  p.parent = null;
  p.visible = true;
  p.castShadow = p.receiveShadow = false;
  p.layers = new Layers();
  return p;
}

const lit = (m) => !!m?.isMeshStandardMaterial && m.visible && m.colorWrite;
const NONE = new MeshBasicMaterial({ visible: false }); // (a slot of a multi-material mesh that is not a lit surface)

/**
 * The drawable things of the live scene: { items: [{ o, mats }], surfaces: Scene, materials, skipped, dispose() }.
 * `surfaces` holds the twins that draw the picture's surfaces. Unlit things are not in it: the sky is drawn live behind
 * the picture and the fires' scene over it (tracer.js); the figures' painted contact shadows are left out, being traced.
 */
export function collect(ctx, uniforms) {
  const twins = new Map(); // live material -> its twin
  const of = (m) => {
    if (!lit(m)) return null;
    if (!twins.has(m)) twins.set(m, surfaceMaterial(m, uniforms));
    return twins.get(m);
  };
  const items = [], skipped = new Set();
  const surfaces = new Scene();
  surfaces.matrixWorldAutoUpdate = false;
  const visit = (o) => {
    if (!o.visible) return;
    if (o.isMesh && o.layers.test(ctx.camera.layers) && o.geometry?.attributes?.position && !(o.isInstancedMesh && !o.count)) {
      const mats = Array.isArray(o.material) ? o.material.map(of) : of(o.material);
      const any = Array.isArray(mats) ? mats.some(Boolean) : mats;
      if (any) {
        const p = twin(o, Array.isArray(mats) ? mats.map((m) => m || NONE) : mats);
        surfaces.children.push(p);
        items.push({ o, mats });
      } else if (o.material?.colorWrite !== false) skipped.add(o.material?.name || o.material?.type || '?');
    }
    for (const c of o.children) visit(c);
  };
  visit(ctx.scene);
  return { items, surfaces, skipped: [...skipped], materials: [...twins.values()], dispose() { for (const m of twins.values()) m.dispose(); NONE.dispose(); } };
}

// ---------------------------------------------------------------------------------------------- the triangles
/**
 * A bounded list of triangles: { pos (9 floats, from the camera), pack [colour, surface] }. When it is full, those that
 * look smallest from the camera (size / distance) go, and nothing smaller is taken from then on.
 */
export class TriangleList {
  constructor(max) {
    this.max = max;
    this.cap = Math.ceil(max * 1.25);
    this.pos = new Float32Array(this.cap * 9);
    this.pack = new Uint32Array(this.cap * 2);
    this.size = new Float32Array(this.cap);
    this.n = 0;
    this.seen = 0;
    this.least = 2e-4; // rad: under a third of a pixel in any view
  }

  /** drop the smallest until at most `keep` are left */
  shrink(keep) {
    if (this.n <= keep) return;
    const bins = new Uint32Array(1024), key = (s) => Math.min(1023, Math.max(0, Math.floor((Math.log2(s) + 16) * 40)));
    for (let i = 0; i < this.n; i++) bins[key(this.size[i])]++;
    let k = 1023, sum = 0;
    while (k > 0 && sum + bins[k] <= keep) sum += bins[k--];
    this.least = Math.max(this.least, 2 ** ((k + 1) / 40 - 16));
    let w = 0;
    for (let i = 0; i < this.n; i++) {
      if (key(this.size[i]) <= k) continue;
      if (w !== i) {
        this.pos.copyWithin(w * 9, i * 9, i * 9 + 9);
        this.pack[w * 2] = this.pack[i * 2]; this.pack[w * 2 + 1] = this.pack[i * 2 + 1];
        this.size[w] = this.size[i];
      }
      w++;
    }
    this.n = w;
  }

  finish() {
    this.shrink(this.max);
    return { pos: this.pos.slice(0, this.n * 9), pack: this.pack.slice(0, this.n * 2), count: this.n, seen: this.seen, least: this.least };
  }
}

/** pack a surface: colour as three square roots of 8 bits; roughness, metal, opacity 6 bits each */
export const packColour = (r, g, b) => Math.round(Math.sqrt(r) * 255) * 65536 + Math.round(Math.sqrt(g) * 255) * 256 + Math.round(Math.sqrt(b) * 255);
export const packSurface = (rough, metal, cover) => rough + metal * 64 + cover * 4096;

/** triangles a drawable shows, as [start, end, material index] in index (or vertex) counts */
function ranges(o) {
  const g = o.geometry, total = g.index ? g.index.count : g.attributes.position.count;
  const from = Math.max(0, g.drawRange.start), to = Math.min(total, g.drawRange.start + g.drawRange.count);
  if (!Array.isArray(o.material)) return [[from, to, -1]];
  return g.groups.map((r) => [Math.max(from, r.start), Math.min(to, r.start + r.count), r.materialIndex]).filter((r) => r[1] > r[0]);
}

const _s = new Sphere(), _m = new Matrix4(), _v = new Vector3();

/** angular size (diameter / distance) of an item's nearest and biggest copy, to skip what is a speck before drawing it */
function apparent(o, eye) {
  const g = o.geometry;
  if (!o.frustumCulled || o.userData.photoWhole) return Infinity; // (its bounds are not to be trusted: GPU-placed figures)
  if (!g.boundingSphere) g.computeBoundingSphere();
  if (!o.isInstancedMesh || o.count === 1) {
    _s.copy(g.boundingSphere).applyMatrix4(o.isInstancedMesh ? _m.multiplyMatrices(o.matrixWorld, (o.getMatrixAt ? (o.getMatrixAt(0, _m), _m) : _m.identity())) : o.matrixWorld);
    return (2 * _s.radius) / Math.max(_v.subVectors(_s.center, eye).length() - _s.radius, 1);
  }
  return Infinity;
}

/**
 * Read the scene's triangles as drawn now. `step(done, total)` is awaited between batches (progress, leaving).
 * Returns TriangleList.finish()'s object.
 */
export async function capture(renderer, camera, set, uniforms, max, step = null) {
  const rt = new WebGLRenderTarget(CAP_W, CAP_H, { count: 2, type: FloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });
  const scene = new Scene();
  scene.matrixWorldAutoUpdate = false;
  const list = new TriangleList(max);
  const cap = CAP_W * CAP_H;
  let P = null, C = null, at = 0, jobs = [], fresh = true;
  const eye = _v.clone().setFromMatrixPosition(camera.matrixWorld);

  const take = (job) => {
    const { o, inst, base } = job;
    const g = o.geometry, nV = g.attributes.position.count, idx = g.index?.array || null;
    const { pos, pack, size } = list;
    for (const [a, b, mi] of ranges(o)) {
      if (mi !== job.mi) continue;
      for (let k = 0; k < inst; k++) {
        const v0 = base + k * nV;
        for (let i = a; i + 2 < b; i += 3) {
          list.seen++;
          const A = (v0 + (idx ? idx[i] : i)) * 4, B = (v0 + (idx ? idx[i + 1] : i + 1)) * 4, D = (v0 + (idx ? idx[i + 2] : i + 2)) * 4;
          if (!(P[A + 3] > 0 && P[B + 3] > 0 && P[D + 3] > 0)) continue;
          const ax = P[A], ay = P[A + 1], az = P[A + 2];
          const ux = P[B] - ax, uy = P[B + 1] - ay, uz = P[B + 2] - az, vx = P[D] - ax, vy = P[D + 1] - ay, vz = P[D + 2] - az;
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const area2 = nx * nx + ny * ny + nz * nz;
          if (!(area2 > 1e-14)) continue;
          // distance to the triangle, not to its first corner: a floor slab's corner is far, the slab is underfoot
          const len = Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz));
          const dist = Math.max(Math.sqrt(ax * ax + ay * ay + az * az) - len, 1);
          const s = Math.sqrt(0.5 * Math.sqrt(area2)) / dist;
          if (s < list.least) continue;
          if (list.n >= list.cap) { list.shrink(Math.floor(list.max * 0.8)); if (s < list.least) continue; }
          const q = list.n++, w = q * 9;
          pos[w] = ax; pos[w + 1] = ay; pos[w + 2] = az;
          pos[w + 3] = P[B]; pos[w + 4] = P[B + 1]; pos[w + 5] = P[B + 2];
          pos[w + 6] = P[D]; pos[w + 7] = P[D + 1]; pos[w + 8] = P[D + 2];
          size[q] = s;
          pack[q * 2] = packColour((C[A] + C[B] + C[D]) / 3, (C[A + 1] + C[B + 1] + C[D + 1]) / 3, (C[A + 2] + C[B + 2] + C[D + 2]) / 3);
          const e = P[A + 3] - 1;
          pack[q * 2 + 1] = packSurface(e % 64, Math.round(((C[A + 3] + C[B + 3] + C[D + 3]) / 3) * 63), Math.floor(e / 64));
        }
      }
    }
  };
  const flush = () => {
    if (!jobs.length) return;
    const rows = Math.ceil(at / CAP_W), n = rows * CAP_W * 4;
    if (!P || P.length < n) { P = new Float32Array(n); C = new Float32Array(n); }
    renderer.readRenderTargetPixels(rt, 0, 0, CAP_W, rows, P, undefined, 0);
    renderer.readRenderTargetPixels(rt, 0, 0, CAP_W, rows, C, undefined, 1);
    for (const j of jobs) take(j);
    jobs = []; at = 0; fresh = true;
  };

  const auto = renderer.autoClear, target = renderer.getRenderTarget();
  const clear = renderer.getClearColor(new Color()), clearA = renderer.getClearAlpha();
  const geos = [];
  try {
    renderer.autoClear = false;
    let done = 0;
    for (const { o, mats } of set.items) {
      done++;
      const g = o.geometry, nV = g.attributes.position.count, count = o.isInstancedMesh ? o.count : 1;
      if (nV > cap || apparent(o, eye) < 1e-3) continue;
      // the vertices once each: the same buffers without the index
      const flat = new BufferGeometry();
      flat.attributes = g.attributes;
      geos.push(flat);
      for (const [mi, m] of (Array.isArray(mats) ? mats.map((x, i) => [i, x]) : [[-1, mats]])) {
        if (!m) continue;
        const p = twin(o, m);
        p.geometry = flat; p.isMesh = false; p.isPoints = true; p.frustumCulled = false;
        for (let first = 0; first < count;) {
          let room = Math.floor((cap - at) / nV);
          if (!room) { flush(); room = Math.floor(cap / nV); }
          const inst = Math.min(room, count - first);
          uniforms.phG.value = 1;
          uniforms.phI.value.set([nV, first, at, inst]);
          renderer.setRenderTarget(rt);
          if (fresh) { renderer.setClearColor(0, 0); renderer.clear(true, false, false); fresh = false; }
          scene.children[0] = p;
          renderer.render(scene, camera);
          jobs.push({ o, inst, base: at, mi });
          at += inst * nV;
          first += inst;
        }
      }
      uniforms.phG.value = 0;
      if (step && done % 16 === 0) { renderer.setRenderTarget(target); await step(done, set.items.length); }
    }
    flush();
  } finally {
    uniforms.phG.value = 0;
    renderer.autoClear = auto;
    renderer.setClearColor(clear, clearA);
    renderer.setRenderTarget(target);
    scene.children.length = 0;
    // (the buffers belong to the live geometry: let go of them first)
    for (const f of geos) { f.attributes = {}; f.dispose(); }
    rt.dispose();
  }
  return list.finish();
}
