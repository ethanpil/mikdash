// What the Kodesh's gold mirrors, for tiers that cannot capture it live (low, phones): node tools/bake/room-mirror.mjs
// Boots the medium tier inside the Kodesh, by day (the great gate open) and at night (the Menorah lit, the gate shut),
// and reads the room's own reflection probe. Written as one small map over the directions from the room's middle
// (public/assets/room/kodesh.webp; u round the horizon from +x through +z, v from up to down):
//   r the day's brightness, g the night's, each as sqrt( value ÷ ( 4 × the room's mean ) ); b how little of the gold's hue it has
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { launchBrowser, GPU_ARGS } from '../browser.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const W = 256, H = 128, N = 128;
const srv = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await srv.listen();
const { browser } = await launchBrowser(chromium, { args: [...GPU_ARGS, '--enable-unsafe-swiftshader'] });

async function capture(t) {
  const page = await browser.newPage({ viewport: { width: 160, height: 90 } });
  await page.goto(`${srv.resolvedUrls.local[0]}?shot=1&q=medium&at=136,330.5&look=270,0&t=${t}`);
  await page.waitForFunction(() => globalThis.__mikdashReady === true, null, { timeout: 600000, polling: 500 });
  const out = await page.evaluate(async ({ W, H, N }) => {
    const ctx = globalThis.__mikdash, r = ctx.renderer;
    const p = ctx.env.probes.probes.find((x) => x.id === 'kodesh');
    const n = p.rt.width, faces = [];
    const half = (h) => { const e = (h >> 10) & 31, f = h & 1023; return (h & 0x8000 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + f / 1024) : f * 2 ** -24); };
    for (let f = 0; f < 6; f++) { const b = new Uint16Array(n * n * 4); r.readRenderTargetPixels(p.rt, 0, 0, n, n, b, f); faces.push(b); }
    const map = new Array(W * H * 3);
    const cams = p.cam.children;
    // each direction: the face camera that sees it nearest its middle, bilinear
    const m = cams.map((c) => c.matrixWorldInverse.elements);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const ph = ((x + 0.5) / W) * 2 * Math.PI, th = ((y + 0.5) / H) * Math.PI;
      const d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      let bf = 0, bz = 1, bx = 0, by = 0;
      for (let f = 0; f < 6; f++) {
        const e = m[f], cx = e[0] * d[0] + e[4] * d[1] + e[8] * d[2], cy = e[1] * d[0] + e[5] * d[1] + e[9] * d[2], cz = e[2] * d[0] + e[6] * d[1] + e[10] * d[2];
        if (cz < bz) { bz = cz; bf = f; bx = cx / -cz; by = cy / -cz; }
      }
      const P = cams[bf].projectionMatrix.elements;
      const u = Math.min(n - 1.001, Math.max(0, (bx * P[0] * 0.5 + 0.5) * n - 0.5)), v = Math.min(n - 1.001, Math.max(0, (by * P[5] * 0.5 + 0.5) * n - 0.5));
      const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
      for (let c = 0; c < 3; c++) {
        const g = (I, J) => half(faces[bf][(J * n + I) * 4 + c]);
        map[(y * W + x) * 3 + c] = (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
      }
    }
    return { n, map };
  }, { W, H, N });
  await page.close();
  return out;
}

const day = await capture('sunrise%2B120'), night = await capture('n3');
await browser.close(); await srv.close();
fs.writeFileSync(process.argv[2] || 'room.json', JSON.stringify({ W, H, day: day.map, night: night.map }));
console.log('faces', day.n);
process.exit(0);
