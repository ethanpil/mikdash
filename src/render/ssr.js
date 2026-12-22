// Live reflections (quality.reflections 'screen': ultra). After the scene and the fires are drawn, the frame's light and its
// distance go into one half-size texture; next frame, smooth surfaces (gold, bronze, silver, water, polished marble) follow
// their reflected ray through it (env/interiors-glsl.js mkReflect) and show what it meets: people, flames, the wall opposite.
// Where the ray leaves the picture, the sky's and the rooms' own reflections stay as they were. One sampler, no new pass on
// the materials; the picture is one frame old and is looked up with that frame's camera, so it does not swim.
import {
  WebGLRenderTarget, HalfFloatType, RGBAFormat, LinearFilter, LinearMipmapLinearFilter, ShaderLib, RawShaderMaterial, GLSL3, Matrix4, Vector2,
} from 'three';
import { Pass } from 'postprocessing';

export const SSR_UNIFORM = 'mkSsrTex';
let target = null;

/** before any lit program compiles: the texture every lit material shares */
export function createReflections() {
  target = new WebGLRenderTarget(2, 2, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  target.texture.name = 'render:last-frame';
  // three copies a built-in material's uniforms and puts null for a render target's texture: this stands in for it there and
  // hands over the texture itself, one for every material
  const stand = { isTexture: true, isRenderTargetTexture: false, clone: () => target.texture };
  for (const lib of [ShaderLib.standard, ShaderLib.physical]) if (lib?.uniforms) lib.uniforms[SSR_UNIFORM] = { value: stand };
  return target;
}

export class ReflectionPass extends Pass {
  constructor(ctx) {
    super('ReflectionPass');
    this.ctx = ctx;
    this.needsSwap = false;
    this.needsDepthTexture = true;
    this.vp = new Matrix4();
    this.size = new Vector2(2, 2);
    this.fullscreenMaterial = new RawShaderMaterial({
      name: 'render:last-frame', glslVersion: GLSL3, depthTest: false, depthWrite: false,
      uniforms: { tC: { value: null }, tD: { value: null }, uNF: { value: new Vector2(0.1, 1000) }, uMax: { value: 1 } },
      vertexShader: 'in vec3 position; out vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 1.0, 1.0 ); }',
      fragmentShader: `precision highp float;
in vec2 v; out vec4 o; uniform sampler2D tC; uniform highp sampler2D tD; uniform vec2 uNF; uniform float uMax;
void main() {
  float z = textureLod( tD, v, 0.0 ).r * 2.0 - 1.0;
  float d = 2.0 * uNF.x * uNF.y / ( uNF.y + uNF.x - z * ( uNF.y - uNF.x ) );
  o = vec4( min( textureLod( tC, v, 0.0 ).rgb, vec3( uMax ) ), min( d, 60000.0 ) );
}`,
    });
  }

  setDepthTexture(t) { this.fullscreenMaterial.uniforms.tD.value = t; }

  setSize(w, h) { this.size.set(Math.max(2, w >> 1), Math.max(2, h >> 1)); target?.setSize(this.size.x, this.size.y); this.warm = 0; }

  render(renderer, inputBuffer) {
    const u = this.fullscreenMaterial.uniforms, cam = this.ctx.camera, I = this.ctx.env?.interiors;
    if (!target || !I?.setReflections || !u.tD.value) return;
    u.tC.value = inputBuffer.texture;
    u.uNF.value.set(cam.near, cam.far);
    u.uMax.value = 12 / Math.max(this.ctx.post?.pipeline?.exposureTotal || 1, 1e-6);   // a flame's core must not sparkle in the mips
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    I.setReflections(this.vp, 1);
  }

  dispose() { this.ctx.env?.interiors?.setReflections?.(this.vp, 0); super.dispose(); }
}
