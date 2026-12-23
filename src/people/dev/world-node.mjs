// The built world in Node, without a browser: the app's own builders (src/world) on flat materials, for the checks that must know
// what a hand touches or what a thing stands on (touch-check.mjs; node-sim.mjs openSim({ world: true })). About 2 s.
import { Group, MeshStandardMaterial } from 'three';

export async function buildWorldNode(ctx, load, parts = ['mount', 'courts', 'altar', 'heichal']) {
  const mats = new Map();
  const get = (k) => { let m = mats.get(k); if (!m) { m = new MeshStandardMaterial(); m.name = k; mats.set(k, m); } return m; };
  ctx.mats = {
    get, has: () => true, keys: [], ready: async () => {}, info: () => ({}), tile: () => ({ tile: [1, 1] }),
    courseAt: () => ({ index: 0, y0: 0, h: 1, setOut: false, type: null }), flatOf: () => null, forEach() {}, values: () => mats.values(), stats: {},
  };
  // the few textures drawn on a canvas: nobody looks at them here
  const c2d = new Proxy({}, {
    get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'createImageData' || k === 'getImageData' ? (w, h) => ({ data: new Uint8ClampedArray(4 * (w * h || 1)), width: w, height: h })
      : typeof k === 'string' ? t[k] ?? (() => ({ addColorStop() {} })) : undefined),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  globalThis.document ||= { createElement: () => ({ getContext: () => c2d, style: {}, width: 1, height: 1 }) };
  const out = new Group();
  out.name = 'world';
  ctx.world = out;
  for (const n of parts) { const o = await (await load(`/src/world/${n}/index.js`)).build(ctx); if (o) { o.name ||= n; out.add(o); } }
  ctx.scene.add(out);
  out.updateMatrixWorld(true);
  return out;
}
