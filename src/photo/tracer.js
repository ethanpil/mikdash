// The photo's renderer: draws the surfaces with the live materials (snapshot.js), follows light paths from them on the GPU
// (glsl.js), adds the passes up, and shows the mean through the live frame's own last steps: the sky behind it, flames
// and smoke over it, then bloom, exposure, the grade and anti-aliasing of render/post.js.
import {
  WebGLRenderTarget, WebGLCubeRenderTarget, CubeCamera, Scene, Mesh, OrthographicCamera, BufferGeometry, Float32BufferAttribute,
  RawShaderMaterial, ShaderMaterial, BoxGeometry, DataTexture, FloatType, HalfFloatType, RGBAFormat, NearestFilter, LinearFilter,
  GLSL3, Vector2, Vector3, Vector4, Color, NoBlending, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, AlwaysDepth, BackSide,
} from 'three';
import { NODE_W, TRI_W } from './bvh.js';
import { QUAD_VS, FIRST_FS, NEXT_FS, LIGHT_FS, SMOOTH_FS, SHOW_FS, METER_FS, addFS, MAX_FIRES } from './glsl.js';

const SKY_LAYER = 30;
const BOUNCES = 5;                 // steps a path takes after the first surface
const FRAME_MS = 24;               // GPU time handed over at once: the page and the display driver stay responsive
const TILES = [32, 64, 128, 256, 512];
const FLAME_R = 0.35;              // a flame's radius, × its size (render/fx/lights.js)
const SUN_COS = 1 - Math.cos((0.2666 * Math.PI) / 180);
const CLAMP = 24;                  // the most one bounce may add, × display white
const SMOOTHING = 5;               // filter steps, each reaching twice as far (31 pixels a side in all)

const METER = [32, 18];            // cells of the light meter
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

const near = { minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false };

function floatTexture(data, w, h) {
  const t = new DataTexture(data, w, h, RGBAFormat, FloatType);
  Object.assign(t, near);
  t.needsUpdate = true;
  return t;
}

/** the R2 sequence: pixel offsets that cover the pixel evenly at any pass count */
const jitter = (n) => [((n + 0.5) * 0.7548776662466927) % 1 - 0.5, ((n + 0.5) * 0.5698402909980532) % 1 - 0.5];

/** the fires that matter to this view: [{ p (from the camera), r, c, near }]: the strongest, those of the eye's own room first */
export function fireList(ctx, eye) {
  const fx = ctx.fx, gain = fx?.materials?.shared?.uP?.value;
  if (!fx?.fires || !(gain > 0)) return [];
  const at = ctx.env.interiors?.at, room = (p) => { const a = at?.(p, {}); return a?.s > 0.5 ? a.vol : null; };
  const here = room(eye), out = [];
  for (const f of fx.fires.values()) {
    const cd = f.lightCandela * f.cur * (f.gain ?? 1) * gain;
    if (!f.preset?.light || f.spec?.light === false || !(cd > 0)) continue;
    const p = f.lightPos.clone().sub(eye);
    out.push({ p, r: Math.max(0.01, FLAME_R * f.size), c: [f.lightColor.r * cd, f.lightColor.g * cd, f.lightColor.b * cd], near: room(f.lightPos) === here, w: (f.lightCandela * f.cur) / Math.max(p.lengthSq(), 4) });
  }
  return out.sort((a, b) => b.w - a.w).slice(0, MAX_FIRES).sort((a, b) => b.near - a.near);
}

export class PhotoTracer {
  /** @param {{ surfaces: Scene, materials: Material[] }} set  snapshot.js collect() */
  constructor(ctx, set) {
    this.ctx = ctx;
    this.set = set;
    const r = (this.renderer = ctx.renderer);
    this.gl = r.getContext();
    this.count = 0;                // finished passes
    this.tile = 2;                 // index into TILES
    this.batch = 2;                // draw calls handed over at once
    this.beat = 17;                // ms between looks at the fence (tick)
    this.ticked = 0;
    this.bounces = BOUNCES;
    this.fence = null;
    this.work = null;
    // the camera of the picture: the live one's place, shifted by a part of a pixel each pass
    this.cam = ctx.camera.clone();
    this.cam.matrixWorldAutoUpdate = false;
    this.cam.matrixWorld.copy(ctx.camera.matrixWorld);
    this.cam.matrixWorldInverse.copy(ctx.camera.matrixWorldInverse);
    this.eye = new Vector3().setFromMatrixPosition(this.cam.matrixWorld);

    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new Mesh(g);
    this.quad.frustumCulled = false;
    this.quadScene = new Scene();
    this.quadScene.add(this.quad);
    this.quadScene.matrixWorldAutoUpdate = false;
    this.quadCam = new OrthographicCamera();
    this.quadCam.position.copy(this.eye); // (env's air reads the eye's height)
    this.size = new Vector2();
    this.state = [0, 1].map(() => new WebGLRenderTarget(TILES.at(-1), TILES.at(-1), { count: 4, type: FloatType, format: RGBAFormat, depthBuffer: false, ...near }));
  }

  /** the snapshot's triangles (bvh.js), the light, the programs */
  async init(tree, signal) {
    this.tris = floatTexture(tree.tris, TRI_W, tree.triH);
    this.nodes = floatTexture(tree.nodes, NODE_W, tree.nodeH);
    tree.tris = tree.nodes = null;
    this.sky = this.makeSky();
    const fires = fireList(this.ctx, this.eye);
    const env = this.ctx.env, key = env.keyLight;
    const kc = new Color(0, 0, 0);
    if (key?.visible && env.keyDir.y > -0.05) kc.copy(key.color).multiplyScalar(key.intensity);
    const ground = ((env.globalIlluminance || 0) * env.preExposure * 0.3) / Math.PI;
    const P = [], C = [];
    for (let i = 0; i < MAX_FIRES; i++) {
      const f = fires[i];
      P.push(f ? f.p.x : 0, f ? f.p.y : 0, f ? f.p.z : 0, f ? f.r : 0);
      C.push(...(f ? f.c : [0, 0, 0]));
    }
    this.fires = fires.length;
    const u = (this.uniforms = {
      tNodes: { value: this.nodes }, tTris: { value: this.tris }, tSky: { value: this.sky.texture },
      uGround: { value: new Vector3(1.05, 1, 0.9).multiplyScalar(ground) },
      uKeyDir: { value: env.keyDir.clone().normalize() }, uKey: { value: new Vector3(kc.r, kc.g, kc.b) }, uKeyCos: { value: SUN_COS },
      uFires: { value: fires.length }, uNear: { value: fires.filter((f) => f.near).length }, uFireP: { value: new Float32Array(P) }, uFireC: { value: new Float32Array(C) },
      uPass: { value: 0 }, uStep: { value: 0 }, uTile: { value: new Int32Array(2) }, uClamp: { value: CLAMP / Math.max(this.ctx.post.exposureTotal, 1e-6) },
    });
    const mk = (name, fragmentShader, uniforms, extra) => new RawShaderMaterial({
      name: `photo:${name}`, glslVersion: GLSL3, vertexShader: QUAD_VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: NoBlending, ...extra,
    });
    const tex = (...n) => Object.fromEntries(n.map((k) => [k, { value: null }]));
    this.mats = {
      first: mk('first', FIRST_FS, { ...u, ...tex('tG0', 'tG1', 'tG2', 'tG3') }),
      next: mk('next', NEXT_FS, { ...u, ...tex('tS0', 'tS1', 'tS2', 'tS3'), uLast: { value: false } }),
      add: mk('add', addFS(), { ...tex('tSum', 'tSum1', 'tG0', 'tG1', 'tS3'), uTile: u.uTile, ...this.room() }),
      light: mk('light', LIGHT_FS, tex('tSum', 'tSum1')),
      smooth: mk('smooth', SMOOTH_FS, { ...tex('tL', 'tG0', 'tG2', 'tG3'), uReach: { value: 1 } }),
      meter: mk('meter', METER_FS, { ...tex('tImage', 'tG0'), uCells: { value: new Vector2(...METER) } }),
      show: mk('show', SHOW_FS, { ...tex('tSum', 'tSum1', 'tL', 'tG0'), uCount: { value: 1 }, uGain: { value: new Vector3(1, 1, 1) }, uForward: { value: new Vector3() }, uNF: { value: new Vector2(this.cam.near, this.cam.far) } }, {
        // over the sky, by how much of the pixel the surfaces cover
        transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, depthTest: true, depthFunc: AlwaysDepth, depthWrite: true,
      }),
    };
    this.cam.getWorldDirection(this.mats.show.uniforms.uForward.value);
    this.resize();
    await this.compile(signal);
    this.hook();
  }

  /** the sky's light in every direction, without the Sun and the Moon themselves (they are the key light) nor the clouds
   * (which light nothing in the walk either); env's own dome, its atmosphere tables and the night's floor included */
  makeSky() {
    const env = this.ctx.env, live = env.sky.material, k = env.ambientScale ?? 1;
    const { CLOUDS, CLOUD_MARCH, CLOUD_SLICES, ...defines } = live.defines || {};
    void CLOUDS; void CLOUD_MARCH; void CLOUD_SLICES;
    const u = { ...live.uniforms };
    for (const n of ['uSunRadiance', 'uMoonRadiance', 'uEarthshine']) u[n] = { value: new Vector3() };
    for (const n of ['uLutScale', 'uOutScale']) u[n] = { value: live.uniforms[n].value * k };
    const mat = new ShaderMaterial({ name: 'photo:sky', uniforms: u, vertexShader: live.vertexShader, fragmentShader: live.fragmentShader, defines, side: BackSide, depthTest: false, depthWrite: false, toneMapped: false });
    const rt = new WebGLCubeRenderTarget(128, { type: HalfFloatType, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    const scene = new Scene(), box = new Mesh(new BoxGeometry(2, 2, 2), mat), cube = new CubeCamera(0.1, 10, rt);
    box.frustumCulled = false;
    scene.add(box, cube);
    cube.update(this.renderer, scene);
    mat.dispose(); box.geometry.dispose();
    return rt;
  }

  /** (re)make what depends on the picture's size; the picture starts again */
  resize() {
    this.renderer.getDrawingBufferSize(this.size);
    const { x: w, y: h } = this.size;
    this.g?.dispose(); for (const t of [...(this.sums || []), ...(this.soft || [])]) t.dispose();
    this.g = new WebGLRenderTarget(w, h, { count: 4, type: HalfFloatType, format: RGBAFormat, ...near });
    this.g.textures[0].type = FloatType;
    this.soft = [0, 1].map(() => new WebGLRenderTarget(w, h, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, ...near }));
    this.sums = [0, 1].map(() => new WebGLRenderTarget(w, h, { count: 2, type: FloatType, format: RGBAFormat, depthBuffer: false, ...near }));
    const live = this.ctx.camera;
    this.cam.aspect = live.aspect; this.cam.fov = live.fov; this.cam.updateProjectionMatrix();
    this.count = 0;
    this.work = null;
    this.stale = true;             // the sums hold nothing yet
  }

  /** every program linked before the first pass, in parallel where the browser can; a wrong one is found here */
  async compile(signal) {
    const r = this.renderer;
    r.setRenderTarget(this.g);
    const jobs = [r.compileAsync(this.set.surfaces, this.cam)];
    const quads = new Scene();
    for (const m of Object.values(this.mats)) quads.add(new Mesh(this.quad.geometry, m));
    r.setRenderTarget(this.sums[0]);
    jobs.push(r.compileAsync(quads, this.quadCam));
    r.setRenderTarget(null);
    await Promise.all(jobs);
    signal?.throwIfAborted();
    for (const m of [...this.set.materials, ...Object.values(this.mats)]) {
      const p = r.properties.get(m).currentProgram;
      if (p && !this.gl.getProgramParameter(p.program, this.gl.LINK_STATUS)) {
        throw new Error(`photo program failed (${m.name || m.type}): ${this.gl.getProgramInfoLog(p.program) || ''}`);
      }
    }
    this.ctx.env.bindPrograms?.();
  }

  draw(mat, target) {
    const r = this.renderer;
    r.setRenderTarget(target);
    this.quad.material = mat;
    r.render(this.quadScene, this.quadCam);
  }

  /** the draw calls of one pass, one at a time */
  * pass() {
    const r = this.renderer, n = this.count, { x: w, y: h } = this.size, M = this.mats, U = this.uniforms;
    const [jx, jy] = jitter(n);
    this.cam.setViewOffset(w, h, jx, jy, w, h);
    r.setRenderTarget(this.g);
    r.clear(true, true, false);
    r.render(this.set.surfaces, this.cam);
    for (let k = 0; k < 4; k++) M.first.uniforms[`tG${k}`].value = this.g.textures[k];
    yield;
    U.uPass.value = n;
    const T = TILES[this.tile], [from, to] = this.sums;
    if (this.stale) { for (const s of this.sums) { r.setRenderTarget(s); r.clear(true, false, false); } this.stale = false; }
    for (let y = 0; y < h; y += T) {
      for (let x = 0; x < w; x += T) {
        const tw = Math.min(T, w - x), th = Math.min(T, h - y);
        for (const s of this.state) s.viewport.set(0, 0, tw, th);
        U.uTile.value[0] = x; U.uTile.value[1] = y;
        U.uStep.value = 0;
        let [a, b] = this.state;
        this.draw(M.first, a);
        yield;
        for (let s = 1; s <= this.bounces; s++) {
          for (let k = 0; k < 4; k++) M.next.uniforms[`tS${k}`].value = a.textures[k];
          U.uStep.value = s;
          M.next.uniforms.uLast.value = s === this.bounces;
          this.draw(M.next, b);
          [a, b] = [b, a];
          yield;
        }
        const A = M.add.uniforms;
        [A.tSum.value, A.tSum1.value] = from.textures; [A.tG0.value, A.tG1.value] = this.g.textures; A.tS3.value = a.textures[3];
        to.scissorTest = true;
        to.scissor.set(x, y, tw, th);
        this.draw(M.add, to);
        yield;
      }
    }
    to.scissorTest = false;
    this.sums = [to, from];
    this.count++;
  }

  /**
   * Hand the GPU the next few draw calls, if it has finished the last ones. The number adapts to FRAME_MS and, between
   * passes, the tile's size to the number. Returns true when a pass was completed.
   */
  tick() {
    const gl = this.gl, now = performance.now();
    // the display's own beat (the shortest gap of late; at most 30 ms): a fence is only looked at once a beat, so work done
    // by the first look may have taken any part of it, and a 30 or 50 Hz display must not read as a slow GPU
    this.beat = Math.min(this.beat * 1.01, 30, Math.max(4, now - this.ticked));
    this.ticked = now;
    if (this.fence) {
      const s = gl.clientWaitSync(this.fence, 0, 0);
      if (s === gl.TIMEOUT_EXPIRED) return false;
      gl.deleteSync(this.fence);
      this.fence = null;
      const ms = now - this.sent;
      if (ms < Math.max(FRAME_MS * 0.7, this.beat * 1.2)) this.batch = Math.min(64, this.batch + Math.max(1, this.batch >> 1));
      else if (ms > FRAME_MS * 1.5) this.batch = Math.max(1, Math.floor((this.batch * FRAME_MS) / ms));
      this.ms = ms;
    }
    const size = this.renderer.getDrawingBufferSize(new Vector2());
    if (size.x !== this.size.x || size.y !== this.size.y) this.resize();
    if (!this.work) {
      if (this.count > 0) {
        if (this.batch === 1 && this.ms > FRAME_MS * 3) this.tile = Math.max(0, this.tile - 1);
        else if (this.batch >= 16) { this.tile = Math.min(TILES.length - 1, this.tile + 1); this.batch >>= 2; }
      }
      this.work = this.pass();
    }
    let done = false;
    const r = this.renderer, auto = r.autoClear, clear = r.getClearColor(new Color()), alpha = r.getClearAlpha();
    r.autoClear = false;
    r.setClearColor(0, 0);         // (here, not in pass(): a pass goes on over several ticks)
    try {
      for (let i = 0; i < this.batch; i++) if (this.work.next().done) { this.work = null; done = true; break; }
    } finally {
      r.autoClear = auto;
      r.setClearColor(clear, alpha);
      r.setRenderTarget(null);
    }
    this.sent = performance.now();
    this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    return done;
  }

  /** put the picture in the place of the live scene's pass in the post chain; what only the live light needs rests */
  hook() {
    const { ctx } = this, post = ctx.post.pipeline.post, passes = post.composer.passes;
    const scenePass = passes[0], own = Object.hasOwn(scenePass, 'render') ? scenePass.render : null;
    const rest = passes.filter((p) => p === post.ao || p.name === 'ReflectionPass').map((p) => [p, p.enabled]);
    for (const [p] of rest) p.enabled = false;
    // (the firelight that fx paints through doors onto floors: the paths carry it)
    const spill = ctx.fx.scene.children.filter((o) => o.material === ctx.fx.materials.spill && o.visible);
    for (const o of spill) o.visible = false;
    scenePass.render = (r, input) => this.compose(r, input);
    this.unhook = () => {
      if (own) scenePass.render = own; else delete scenePass.render;
      for (const [p, on] of rest) p.enabled = on;
      for (const o of spill) o.visible = true;
      this.unhook = null;
    };
  }

  /** the sky as the walk draws it, then the picture over it with its depth */
  compose(r, target) {
    const { scene, camera, env, post } = this.ctx, sm = r.shadowMap;
    const auto = r.autoClear, su = sm.autoUpdate, sn = sm.needsUpdate, mask = camera.layers.mask;
    r.setRenderTarget(target);
    r.autoClear = false;
    r.clear(true, true, false);
    // the live scene with only its sky on the camera's layer, and its lights, so that no program is built anew
    const shown = [env.sky, env.stars, env.planets].filter(Boolean);
    scene.traverse((o) => { if (o.isLight) shown.push(o); });
    const masks = shown.map((o) => o.layers.mask);
    for (const o of shown) o.layers.enable(SKY_LAYER);
    camera.layers.set(SKY_LAYER);
    sm.autoUpdate = sm.needsUpdate = false;
    try {
      const draw = () => r.render(scene, camera);
      if (post.shadows?.withFrameLights) post.shadows.withFrameLights(draw); else draw();
    } finally {
      camera.layers.mask = mask;
      shown.forEach((o, i) => { o.layers.mask = masks[i]; });
      sm.autoUpdate = su; sm.needsUpdate = sn;
    }
    this.show(target);
    r.autoClear = auto;
  }

  show(target) {
    const S = this.mats.show.uniforms;
    [S.tSum.value, S.tSum1.value] = this.sums[0].textures;
    S.tL.value = this.soft[0].texture; S.tG0.value = this.g.textures[0]; S.uCount.value = Math.max(1, this.count);
    this.draw(this.mats.show, target);
  }

  /** an image's surfaces, measured: { y: brightness, c: mean colour at brightness 1 } or null.
   * The brightness is the mean of the roots, squared: neither a lamp nor a black corner alone decides it */
  meter(texture) {
    const [w, h] = METER, M = this.mats.meter.uniforms, r = this.renderer;
    this.meterRT ||= new WebGLRenderTarget(w, h, { type: FloatType, format: RGBAFormat, depthBuffer: false, ...near });
    M.tImage.value = texture; M.tG0.value = this.g.textures[0];
    this.draw(this.mats.meter, this.meterRT);
    const b = new Float32Array(w * h * 4), c = [0, 0, 0];
    r.readRenderTargetPixels(this.meterRT, 0, 0, w, h, b);
    let root = 0, n = 0;
    for (let i = 0; i < b.length; i += 4) if (b[i + 3] >= 0) { n++; root += b[i + 3]; for (let k = 0; k < 3; k++) c[k] += b[i + k]; }
    const y = lum(c);
    return n && y > 0 && root > 0 ? { y: (root / n) ** 2, c: c.map((v) => Math.max(v / y, 0.02)) } : null;
  }

  /**
   * Inside a room the eye settles on the light there. The walk works that light out by estimate, above all what a gilded
   * room's walls pass to one another; the paths carry all of it: more light, and more golden, for the same exposure. So in
   * a room the picture as a whole is brought to the walk's mean brightness and tint, as an eye that has settled there; how
   * the light falls within it stays the paths' own. Under the open sky (and by a doorway's share of it) nothing changes.
   */
  adapt() {
    const { ctx } = this, gain = this.mats.show.uniforms.uGain.value.set(1, 1, 1);
    const s = ctx.env.interiors?.at?.(this.eye, {})?.s || 0;
    if (!(s > 0.01)) return;
    const r = this.renderer, auto = r.autoClear;
    if (this.walk === undefined) {
      // the live scene, once, as the post chain gets it (present() draws over it in the same task)
      this.unhook();
      const { pipeline } = ctx.post, pass = pipeline.post.composer.passes[0];
      const own = Object.hasOwn(pass, 'render') ? pass.render : null, draw = pass.render;
      this.walk = null;
      pass.render = (g, input, ...rest) => {
        draw.call(pass, g, input, ...rest);
        g.autoClear = false;
        this.walk = this.meter(input.texture);
        g.autoClear = auto;
      };
      const { shadows } = ctx.post; // (cascades: their sun stands in for env's while a frame is drawn, render/index.js)
      const frame = () => { pipeline.updateFrame(); pipeline.render(0); };
      try { if (shadows) shadows.withFrameLights(frame); else frame(); } finally {
        if (own) pass.render = own; else delete pass.render;
        this.hook();
      }
    }
    r.autoClear = false;
    r.setRenderTarget(this.soft[1]);
    const clear = r.getClearColor(new Color()), alpha = r.getClearAlpha();
    r.setClearColor(0, 0);
    r.clear(true, false, false);
    r.setClearColor(clear, alpha);
    this.show(this.soft[1]);
    const now = this.meter(this.soft[1].texture);
    r.setRenderTarget(null);
    r.autoClear = auto;
    if (!now || !this.walk) return;
    const y = Math.min(16, Math.max(1 / 64, this.walk.y / now.y));
    // (half the difference in tint: brought all the way, a corner that only the sky's light reaches turns navy blue)
    gain.fromArray(now.c.map((c, k) => (Math.sqrt(this.walk.c[k] / c) * y) ** s));
    // what is brightened afterwards must have had its rare bright samples cut lower, or they stand as sparks along the
    // joints: the first measure alone decides, or a late one would throw a long picture away; the picture begins anew
    const first = !this.cut;
    this.cut = true;
    if (first && y > 1.5) {
      this.uniforms.uClamp.value /= y ** s;
      this.again = true;             // (present() begins anew once this one is drawn)
    }
  }

  /** the mean light so far, its grain smoothed (glsl.js LIGHT, SMOOTH), into soft[0] */
  smooth() {
    const { light, smooth } = this.mats, r = this.renderer, auto = r.autoClear;
    r.autoClear = false;
    [light.uniforms.tSum.value, light.uniforms.tSum1.value] = this.sums[0].textures;
    this.draw(light, this.soft[0]);
    const S = smooth.uniforms;
    S.tG0.value = this.g.textures[0]; S.tG2.value = this.g.textures[2]; S.tG3.value = this.g.textures[3];
    for (let k = 0; k < SMOOTHING; k++) {
      S.tL.value = this.soft[0].texture; S.uReach.value = 1 << k;
      this.draw(smooth, this.soft[1]);
      this.soft.reverse();
    }
    r.setRenderTarget(null);
    r.autoClear = auto;
  }

  /** the room the eye is in, for the air (glsl.js addFS): its box from the camera, and the share of sky seen there */
  room() {
    const at = this.ctx.env?.interiors?.at?.(this.eye, {}), v = at?.vol, e = this.eye;
    if (!v) return { uRoomLo: { value: new Vector4(0, 0, 0, 1) }, uRoomHi: { value: new Vector3() } };
    const m = v.margin || 0;
    return {
      uRoomLo: { value: new Vector4(v.min.x - m - e.x, v.min.y - m - e.y, v.min.z - m - e.z, at.V) },
      uRoomHi: { value: new Vector3(v.max.x + m - e.x, v.max.y + m - e.y, v.max.z + m - e.z) },
    };
  }

  /** draw the mean so far onto the canvas */
  present() {
    this.smooth();
    this.adapt();
    const { pipeline } = this.ctx.post;
    pipeline.updateFrame();
    pipeline.render(0);
    // the flames' pass leaves its mask in the alpha channel: a saved picture must be opaque
    const { gl } = this, mask = gl.getParameter(gl.COLOR_WRITEMASK), clear = gl.getParameter(gl.COLOR_CLEAR_VALUE);
    this.renderer.setRenderTarget(null);
    gl.colorMask(false, false, false, true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.colorMask(...mask);
    gl.clearColor(...clear);
    if (this.again) { this.again = false; this.count = 0; this.work = null; this.stale = true; }
  }

  dispose() {
    this.unhook?.();
    if (this.fence) { this.gl.deleteSync(this.fence); this.fence = null; }
    this.work = null;
    for (const t of [this.g, ...(this.sums || []), ...(this.soft || []), ...this.state, this.sky, this.tris, this.nodes]) t?.dispose();
    for (const m of Object.values(this.mats || {})) m.dispose();
    this.quad.geometry.dispose();
    this.meterRT?.dispose();
  }
}
