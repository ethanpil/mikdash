// The simulated smoke column (tools/bake/smoke.cpp; public/assets/smoke/): loads its frames and sets them on the
// column's second material (materials.js smokeSim). Until then, and with ?smoke=0, the noise column is drawn.
import { DataArrayTexture, RGBAFormat, UnsignedByteType, ClampToEdgeWrapping, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { decodeSmoke } from './smoke-decode.js';
import { SMOKE_SIM } from './materials.js';

function inWorker(base) {
  return new Promise((resolve) => {
    let w = null;
    const end = (v) => { w?.terminate(); resolve(v); };
    try {
      w = new Worker(new URL('./smoke.worker.js', import.meta.url), { type: 'module' });
      w.onmessage = (e) => end(e.data?.error ? null : e.data);
      w.onerror = () => end(null);
      w.postMessage({ base });
    } catch { end(null); }
  });
}

/** Resolves { info, period, textures } with the material's uniforms set, or null (the file or the canvas cannot be read). */
export async function loadSmokeSim(material) {
  const base = new URL(`${import.meta.env.BASE_URL}assets/smoke/`, document.baseURI).href;
  let d = await inWorker(base);
  if (!d) {
    try {
      d = await decodeSmoke(base, (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }));
    } catch (e) {
      console.warn('[fx] simulated smoke unavailable', e);
      return null;
    }
  }
  const W = d.info.wood;
  const wood = new DataArrayTexture(d.wood, W.w, W.h, W.frames);
  wood.format = RGBAFormat;
  wood.type = UnsignedByteType;
  wood.wrapS = ClampToEdgeWrapping;
  wood.wrapT = RepeatWrapping;
  wood.magFilter = LinearFilter;
  wood.minFilter = LinearMipmapLinearFilter;
  wood.generateMipmaps = true;
  wood.name = 'smokeWood';
  wood.needsUpdate = true;
  // the tile's height in the column's radii, as the ribbon stretches it (its texels then as tall as wide)
  const period = (W.period * SMOKE_SIM.rib) / 1.6;
  const u = material.uniforms;
  u.uWood.value = wood;
  u.uTile.value.set(period, W.w);
  u.uTauScale.value = W.tauScale;
  u.uFitMid.value.fromArray(W.fit.mid);
  u.uFitAmb.value.fromArray(W.fit.amb);
  u.uFitBack.value.fromArray(W.fit.back);
  return { info: d.info, period, textures: [wood] };
}
