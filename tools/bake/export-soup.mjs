// The static world as one coloured triangle soup, for the offline bakers (gi.cpp):
//   node tools/bake/export-soup.mjs <out.bin> [extra query]
// Boots the app on the low tier (its geometry is the same building with less ornament) in full daylight with the gates
// open, and writes every world triangle inside the Mount's surroundings: uint32 count, then per triangle 9 floats (world
// metres) and 3 floats (linear albedo). People, animals, sky, smoke, fire and transparent things are left out.
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const [, , out = 'soup.bin', extra = ''] = process.argv;
const server = await createServer({ logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
await page.goto(`${server.resolvedUrls.local[0]}?shot=1&q=low&t=sunrise%2B150&${extra}`);
await page.waitForFunction(() => globalThis.__mikdashReady === true, null, { timeout: 170000, polling: 300 });
const n = await page.evaluate(() => {
  const ctx = globalThis.__mikdash;
  const keyOf = new Map();
  for (const k of ctx.mats.keys || []) { try { keyOf.set(ctx.mats.get(k), k); } catch { /* a key without a material */ } }
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const hex = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));
  const albedoOf = (m) => {
    const f = ctx.mats.flatOf?.(keyOf.get(m));
    if (f) return hex(f);
    return m.color ? [m.color.r, m.color.g, m.color.b] : [0.4, 0.36, 0.3];
  };
  const chunks = [];
  let count = 0;
  const M = ctx.camera.matrixWorld.clone(), I = M.clone();
  ctx.scene.updateMatrixWorld(true);
  ctx.scene.traverse((o) => {
    const g = o.geometry, P = g?.attributes?.position;
    if (!o.isMesh || o.isSkinnedMesh || !P) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (!mats.some((m) => m?.isMeshStandardMaterial && !m.transparent && !(m.alphaTest > 0))) return;
    // (materials the warm-up hides are still part of the world: only a hidden parent counts)
    for (let a = o.parent; a; a = a.parent) if (!a.visible) return;
    if (/people|contact|smoke|flame|cloud|cage/i.test(`${o.name} ${o.parent?.name}`)) return;
    const idx = g.index?.array, nIdx = idx ? idx.length : P.count;
    const groups = g.groups?.length && mats.length > 1 ? g.groups : [{ start: 0, count: nIdx, materialIndex: 0 }];
    const inst = o.isInstancedMesh ? o.count : 1;
    for (let k = 0; k < inst; k++) {
      M.copy(o.matrixWorld);
      if (o.isInstancedMesh) { I.fromArray(o.instanceMatrix.array, k * 16); M.multiply(I); }
      const e = M.elements;
      for (const gr of groups) {
        const c = albedoOf(mats[gr.materialIndex] || mats[0]);
        const end = Math.min(nIdx, gr.start + gr.count), buf = new Float32Array(((end - gr.start) / 3 | 0) * 12);
        let w = 0;
        for (let i = gr.start; i + 2 < end; i += 3) {
          let near = false;
          const w0 = w;
          for (let v = 0; v < 3; v++) {
            const j = idx ? idx[i + v] : i + v, x = P.getX(j), y = P.getY(j), z = P.getZ(j);
            const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
            buf[w++] = X; buf[w++] = Y; buf[w++] = Z;
            if (X > -500 && X < 900 && Z > -800 && Z < 500) near = true;
          }
          buf[w++] = c[0]; buf[w++] = c[1]; buf[w++] = c[2];
          if (!near) w = w0;
        }
        if (w) { chunks.push(buf.subarray(0, w)); count += w / 12; }
      }
    }
  });
  globalThis.__soup = chunks;
  globalThis.__at = [0, 0];
  return count;
});
const fd = fs.openSync(out, 'w');
fs.writeSync(fd, new Uint32Array([n]));
for (;;) {
  const s = await page.evaluate(() => {
    const L = globalThis.__soup, parts = [];
    let size = 0;
    while (L.length && size < 3e6) { const c = L.shift(); parts.push(new Uint8Array(c.buffer, c.byteOffset, c.byteLength)); size += c.byteLength; }
    if (!size) return '';
    const all = new Uint8Array(size);
    let o = 0;
    for (const p of parts) { all.set(p, o); o += p.length; }
    let str = '';
    for (let i = 0; i < size; i += 32768) str += String.fromCharCode(...all.subarray(i, i + 32768));
    return btoa(str);
  });
  if (!s) break;
  fs.writeSync(fd, Buffer.from(s, 'base64'));
}
fs.closeSync(fd);
console.log(`${n} triangles -> ${out}`);
await browser.close();
await server.close();
process.exit(0);
