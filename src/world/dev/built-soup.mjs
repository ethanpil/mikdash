// The world as it is really built, for measuring: boots the app on a tier and brings back every drawn triangle of the
// Mount as site amot, by mesh, with the mesh's names (its own and its parents'). Used by scale-check.mjs.
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, GPU_ARGS } from '../../../tools/browser.mjs';

const root = resolve(fileURLToPath(new URL('../../..', import.meta.url)));

/** → { meshes: [{ name, a, b }], tris: Float32Array (9 a triangle, X east, Y north, Z up, amot; a…b its triangles) } */
export async function builtSoup(tier = 'low', query = '', time = 'sunrise+150') {
  const { browser } = await launchBrowser(chromium, { headless: true, args: [...GPU_ARGS, '--enable-unsafe-swiftshader'] });
  const server = await createServer({ root, logLevel: 'error', configFile: `${root}/vite.config.js`, server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
  await server.listen();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${server.resolvedUrls.local[0]}?shot=1&q=${tier}&t=${encodeURIComponent(time)}&${query}`, { timeout: 300000 });
    await page.waitForFunction(() => globalThis.__mikdashReady === true, null, { timeout: 500000, polling: 300 });
    const meshes = await page.evaluate(() => {
      const ctx = globalThis.__mikdash, out = [], chunks = [];
      let n = 0;
      const M = ctx.camera.matrixWorld.clone(), I = M.clone(), A = ctx.units.AMAH;
      ctx.scene.updateMatrixWorld(true);
      ctx.scene.traverse((o) => {
        const g = o.geometry, P = g?.attributes?.position;
        if (!o.isMesh || o.isSkinnedMesh || !P) return;
        const names = [];
        for (let a = o; a; a = a.parent) { if (a !== o && !a.visible) return; if (a.name) names.push(a.name); }
        const name = names.join(' < ');
        if (/people|contact|smoke|flame|cloud|cage|sky|star|glow|spark/i.test(name)) return;
        const idx = g.index?.array, nIdx = Math.min(idx ? idx.length : P.count, (g.drawRange.start || 0) + g.drawRange.count), first = n;
        const inst = o.isInstancedMesh ? o.count : 1;
        for (let k = 0; k < inst; k++) {
          M.copy(o.matrixWorld);
          if (o.isInstancedMesh) { I.fromArray(o.instanceMatrix.array, k * 16); M.multiply(I); }
          const e = M.elements, buf = new Float32Array(3 * nIdx);
          let w = 0;
          for (let i = g.drawRange.start || 0; i + 2 < nIdx; i += 3) {
            let near = false;
            const w0 = w;
            for (let v = 0; v < 3; v++) {
              const j = idx ? idx[i + v] : i + v, x = P.getX(j), y = P.getY(j), z = P.getZ(j);
              const X = (e[0] * x + e[4] * y + e[8] * z + e[12]) / A, Y = -(e[2] * x + e[6] * y + e[10] * z + e[14]) / A, Z = (e[1] * x + e[5] * y + e[9] * z + e[13]) / A;
              buf[w++] = X; buf[w++] = Y; buf[w++] = Z;
              if (X > -12 && X < 512 && Y > -12 && Y < 512) near = true;
            }
            if (!near) w = w0;
          }
          if (w) { chunks.push(buf.subarray(0, w)); n += w / 9; }
        }
        if (n > first) out.push({ name, mat: (Array.isArray(o.material) ? o.material[0] : o.material)?.name || '', a: first, b: n });
      });
      globalThis.__soup = chunks;
      return out;
    });
    const parts = [];
    for (;;) {
      const s = await page.evaluate(() => {
        const L = globalThis.__soup, p = [];
        let size = 0;
        while (L.length && size < 6e6) { const c = L.shift(); p.push(new Uint8Array(c.buffer, c.byteOffset, c.byteLength)); size += c.byteLength; }
        if (!size) return '';
        const all = new Uint8Array(size);
        let o = 0;
        for (const q of p) { all.set(q, o); o += q.length; }
        let str = '';
        for (let i = 0; i < size; i += 32768) str += String.fromCharCode(...all.subarray(i, i + 32768));
        return btoa(str);
      });
      if (!s) break;
      parts.push(Buffer.from(s, 'base64'));
    }
    const all = Buffer.concat(parts);
    return { tier, errors, meshes, tris: new Float32Array(all.buffer.slice(all.byteOffset, all.byteOffset + all.length)) };
  } finally { await browser.close(); await server.close(); }
}
