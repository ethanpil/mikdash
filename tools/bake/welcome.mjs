// The daylight picture behind the loading bar and the first screen, in two shapes: public/assets/welcome/wide.webp
// (1600 × 900) and tall.webp (900 × 1600). Renders of this scene from above the north-east of the Mount, two hours after
// sunrise, aimed so that the Sanctuary stands in the upper half: the card with the doors covers the lower one.
//   node tools/bake/welcome.mjs [--q=medium]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { launchBrowser, GPU_ARGS } from '../browser.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'public/assets/welcome');
const q = process.argv.find((a) => a.startsWith('--q='))?.slice(4) || 'medium';
const SHAPES = [
  { name: 'wide', w: 1600, h: 900, max: 180, view: 'pos=410,460,92&look=241,-13&fov=42' },
  { name: 'tall', w: 900, h: 1600, max: 140, view: 'pos=410,460,92&look=241,-17&fov=66' },
];
fs.mkdirSync(out, { recursive: true });
const srv = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await srv.listen();
const { browser } = await launchBrowser(chromium, { args: [...GPU_ARGS, '--enable-unsafe-swiftshader'] });
for (const s of SHAPES) {
  const page = await browser.newPage({ viewport: { width: s.w, height: s.h } });
  page.on('pageerror', (e) => console.error('page error', e.message));
  await page.goto(`${srv.resolvedUrls.local[0]}?shot=1&q=${q}&fly=1&${s.view}&t=sunrise%2B120`);
  await page.waitForFunction(() => globalThis.__mikdashReady === true, null, { timeout: 280000 });
  await page.waitForTimeout(1500);
  const png = (await page.screenshot({ timeout: 60000 })).toString('base64');
  const [webp, quality] = await page.evaluate(async ({ b64, max }) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(img.width, img.height);
    c.getContext('2d').drawImage(img, 0, 0);
    let blob, k = 0.86;
    do { blob = await c.convertToBlob({ type: 'image/webp', quality: k }); k -= 0.04; } while (blob.size > max * 1024 && k > 0.3);
    const buf = new Uint8Array(await blob.arrayBuffer());
    let t = '';
    for (let i = 0; i < buf.length; i++) t += String.fromCharCode(buf[i]);
    return [btoa(t), k + 0.04];
  }, { b64: png, max: s.max });
  fs.writeFileSync(path.join(out, `${s.name}.webp`), Buffer.from(webp, 'base64'));
  console.log(`${s.name}.webp ${(fs.statSync(path.join(out, `${s.name}.webp`)).size / 1024).toFixed(0)} KB, quality ${quality.toFixed(2)}`);
  await page.close();
}
await browser.close();
await srv.close();
process.exit(0);
