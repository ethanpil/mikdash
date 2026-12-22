// Photo mode on small scenes whose answer is known (run by check.mjs): the numbers below are linear, before the grade.
//   furnace  a uniform sky of radiance 1 round white and grey balls: white stays 1 (nothing is lost or made), grey ≈ 0.5
//   resize   the grey ball again, the window halved meanwhile
//   sun      E = π on a plane of albedo 0.5, no sky: 0.5; in the shadow of a slab: 0
//   east     a sky lit in its +x half alone: of a box's two faces, turned 45° to it, the +x one is the bright one
//   lamp     1 cd, 2 m above a plane of albedo 0.5: 0.5 / π / 4, and a great fire above a slab that hides it: nothing
//   room     a closed box, sky outside: black (no light through walls)
//   shader   a material rewritten through onBeforeCompile, an instanced one, a textured one: their colours, seen and as bounce
import {
  WebGLRenderer, Scene, PerspectiveCamera, Mesh, InstancedMesh, SphereGeometry, PlaneGeometry, BoxGeometry, MeshStandardMaterial,
  ShaderMaterial, BackSide, Vector3, Color, Matrix4, DirectionalLight, DataTexture, RGBAFormat, NoToneMapping, HalfFloatType, SRGBColorSpace,
} from 'three';
import { EffectComposer, RenderPass, EffectPass, VignetteEffect } from 'postprocessing';
import { surfaceUniforms, collect, capture } from '../snapshot.js';
import { buildAsync } from '../bvh.js';
import { PhotoTracer } from '../tracer.js';

const canvas = document.getElementById('scene');
const W = 240, H = 136;
canvas.width = W; canvas.height = H;
const renderer = new WebGLRenderer({ canvas, preserveDrawingBuffer: true });
renderer.setSize(W, H, false);
renderer.toneMapping = NoToneMapping;
renderer.info.autoReset = false;
renderer.setClearColor(0x8090ff, 1);   // (the walk has one: it must not get into the sums)

function context({ sky = 0, east = false, sun = 0, sunDir = [0, 1, 0], fires = [], eye = [0, 1.7, 6], look = [0, 1, 0], build }) {
  const scene = new Scene(), camera = new PerspectiveCamera(50, W / H, 0.05, 500);
  camera.position.set(...eye); camera.lookAt(...look); camera.updateMatrixWorld();
  const dome = new Mesh(new BoxGeometry(2, 2, 2), new ShaderMaterial({
    uniforms: { uL: { value: new Vector3(sky, sky, sky) }, uLutScale: { value: 1 }, uOutScale: { value: 1 } }, side: BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4( mat3( modelViewMatrix ) * position, 1.0 ); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 uL; uniform float uOutScale; void main() { gl_FragColor = vec4( uL * uOutScale * ( ${east ? 'step( 0.0, vD.x )' : '1.0'} ), 1.0 ); }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = 1e6;
  scene.add(dome);
  const key = new DirectionalLight(0xffffff, sun);
  scene.add(key);
  build(scene);
  scene.updateMatrixWorld(true);
  const composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new EffectPass(camera, new VignetteEffect({ darkness: 0 })));
  composer.setSize(W, H, false);
  const post = { composer, ao: null };
  return {
    renderer, scene, camera, quality: { photo: true },
    env: { sky: dome, keyLight: key, keyDir: new Vector3(...sunDir).normalize(), ambientScale: 1, globalIlluminance: (sky * Math.PI) / 0.3, preExposure: 1, bindPrograms() {} },
    fx: { scene: new Scene(), materials: { shared: { uP: { value: 1 } }, spill: null }, fires: new Map(fires.map((f, i) => [i, { lightCandela: f.cd, cur: 1, size: f.size, preset: { light: {} }, lightPos: new Vector3(...f.pos), lightColor: new Color(1, 1, 1) }])) },
    post: { exposureTotal: 1, pipeline: { post, updateFrame() {}, render: () => composer.render(0) } },
    end() { composer.dispose(); scene.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => m.dispose()); if (o.isInstancedMesh) o.dispose(); }); },
  };
}

const std = (c, r = 1, m = 0, extra = {}) => new MeshStandardMaterial({ color: new Color().setRGB(...[].concat(c, c, c).slice(0, 3)), roughness: r, metalness: m, ...extra });

async function shoot(def, passes, at, resize = 1) {
  const ctx = context(def), u = surfaceUniforms();
  const set = collect(ctx, u);
  const soup = await capture(renderer, ctx.camera, set, u, 1e5);
  const tree = await buildAsync(soup.pos, soup.pack);
  const t = new PhotoTracer(ctx, set);
  await t.init(tree);
  let w = W, h = H;
  if (resize !== 1) {
    // the window changes size after the first passes: the live frame once, then the picture anew
    while (t.count < 2) { t.tick(); await new Promise((r) => setTimeout(r, 0)); }
    t.present();
    w = W * resize; h = H * resize;
    t.unhook(); renderer.setSize(w, h, false); ctx.post.pipeline.post.composer.setSize(w, h, false); ctx.post.pipeline.render(); t.hook();
    t.tick();
  }
  t.batch = 1;
  const t0 = performance.now();
  while (t.count < passes) { t.tick(); await new Promise((r) => setTimeout(r, 0)); }
  const ms = (performance.now() - t0) / passes;
  t.present();
  const png = canvas.toDataURL();
  // the running sum, read where asked (0..1 from the lower left), a 5 × 5 mean
  const out = {};
  const b = new Float32Array(100);
  for (const [k, [x, y]] of Object.entries(at)) {
    renderer.readRenderTargetPixels(t.sums[0], Math.round(x * w) - 2, Math.round(y * h) - 2, 5, 5, b);
    const s = [0, 0, 0, 0];
    b.forEach((v, i) => { s[i % 4] += v / 25 / passes; });
    out[k] = s.map((v) => +v.toFixed(4));
  }
  out.passes = t.count;
  t.dispose(); set.dispose(); ctx.end();
  renderer.setSize(W, H, false);
  return { out, ms: Math.round(ms), triangles: soup.count, png };
}

const plane = (s, m, y = 0) => { const p = new Mesh(new PlaneGeometry(40, 40), m); p.rotation.x = -Math.PI / 2; p.position.y = y; s.add(p); return p; };
const ball = (s, m, x, y = 1, r = 1) => { const p = new Mesh(new SphereGeometry(r, 48, 32), m); p.position.set(x, y, 0); s.add(p); return p; };

const checker = () => {
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const on = ((i % n) >> 3) + (((i / n) | 0) >> 3) & 1; d.set(on ? [255, 0, 0, 255] : [0, 0, 255, 255], i * 4); }
  const t = new DataTexture(d, n, n, RGBAFormat);
  t.generateMipmaps = true; t.minFilter = 1008; t.magFilter = 1006; t.wrapS = t.wrapT = 1000; t.colorSpace = SRGBColorSpace; t.needsUpdate = true;
  return t;
};

window.checks = {
  furnace: () => shoot({ sky: 1, eye: [0, 1, 7], look: [0, 1, 0], build(s) { ball(s, std(1, 1), -2.4); ball(s, std(0.5, 0.8), 0); ball(s, std(1, 0.4, 1), 2.4); } }, 48,
    { white: [0.285, 0.5], grey: [0.5, 0.5], metal: [0.715, 0.5] }),
  resize: () => shoot({ sky: 1, eye: [0, 1, 7], look: [0, 1, 0], build(s) { ball(s, std(0.5, 0.8), 0); } }, 24, { grey: [0.5, 0.5] }, 0.5),
  sun: () => shoot({ sun: Math.PI, sunDir: [0, 1, 0], build(s) { plane(s, std(0.5)); const b = new Mesh(new BoxGeometry(2, 0.2, 2), std(0)); b.position.set(0, 2.5, 0); s.add(b); } }, 16,
    { lit: [0.1, 0.12], shade: [0.5, 0.32] }),
  east: () => shoot({ sky: 1, east: true, eye: [0, 1, 6], look: [0, 1, 0], build(s) { const b = new Mesh(new BoxGeometry(2, 2, 2), std(0.5)); b.position.y = 1; b.rotation.y = Math.PI / 4; s.add(b); } }, 32,
    { toEast: [0.56, 0.5], toWest: [0.44, 0.5] }),
  lamp: () => shoot({ fires: [{ cd: 300, size: 0.5, pos: [0, 30, 0] }, { cd: 1, size: 0.05, pos: [0, 2, 0] }], eye: [0, 3, 5], look: [0, 0, 0], build(s) { plane(s, std(0.5)); const b = new Mesh(new BoxGeometry(8, 0.2, 8), std(0)); b.position.y = 25; s.add(b); } }, 64, { under: [0.5, 0.5] }),
  room: () => shoot({ sky: 100, sun: 100, sunDir: [0.3, 1, 0.2], eye: [0, 1.5, 0], look: [1, 1, -2], build(s) {
    const m = std(0.8, 1, 0, { side: BackSide });          // solid, with something else than opacity in its alpha, as the masonry has
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a = 0.3;'); };
    m.customProgramCacheKey = () => 'alpha';
    const b = new Mesh(new BoxGeometry(8, 3, 8), m); b.position.y = 1.5; s.add(b); } }, 16,
    { wall: [0.5, 0.5], corner: [0.2, 0.2] }),
  shader: () => shoot({ sky: 1, eye: [0, 2, 7], look: [0, 0.8, 0], build(s) {
    const m = std(1);
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += 1.0;'); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vec3( 0.0, 0.8, 0.0 );'); };
    m.customProgramCacheKey = () => 'green';
    ball(s, m, -2.4, 0);                                   // raised 1 m by its own vertex shader
    const g = new InstancedMesh(new BoxGeometry(1, 1, 1), std(1), 2);
    g.setMatrixAt(0, new Matrix4().makeTranslation(0, 0.5, 0)); g.setMatrixAt(1, new Matrix4().makeTranslation(0, 1.5, 0));
    g.setColorAt(0, new Color(1, 0, 0)); g.setColorAt(1, new Color(1, 0, 0));
    s.add(g);
    ball(s, std(1, 1, 0, { map: checker() }), 2.4);
    plane(s, std(0.8));
  } }, 32, { green: [0.285, 0.52], red: [0.5, 0.42], byGreen: [0.285, 0.37], byChecker: [0.71, 0.37], sky: [0.5, 0.95] }),
};
window.leak = async () => {
  const n = () => ({ ...renderer.info.memory, programs: renderer.info.programs.length });
  await window.checks.lamp();
  const a = n();
  await window.checks.lamp(); await window.checks.lamp();
  return { a, b: n() };
};
window.ready = true;
