// The small pictures of the interface: a place's best view, a tour's first view, a moment. They are renders of this
// scene itself, from the very viewpoints the interface takes the visitor to:
//   node tools/bake/ui-pictures.mjs [id ...] [--q=medium]
// (ids: a zone id, tour-<id> or moment-<id>; none = all). Writes public/assets/ui/<id>.webp, 640 × 360, and lists what
// is there in src/data/pictures.js. Places are taken by day; the tours and the moments at their own hours.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { launchBrowser, GPU_ARGS } from '../browser.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'public/assets/ui');
const args = process.argv.slice(2), q = args.find((a) => a.startsWith('--q='))?.slice(4) || 'medium';
const only = args.filter((a) => !a.startsWith('--'));
fs.mkdirSync(out, { recursive: true });

const PLACE_HOUR = 'sunrise+75';
const srv = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await srv.listen();
const { browser } = await launchBrowser(chromium, { args: [...GPU_ARGS, '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.error('page error', e.message));
await page.goto(`${srv.resolvedUrls.local[0]}?q=${q}`);
await page.waitForFunction(() => globalThis.__mikdashReady === true, null, { timeout: 280000 });
await page.addStyleTag({ content: '#ui-root, .mk-vignette, .mk-veiltxt, .mk-veil { visibility: hidden !important; }' });
const ids = await page.evaluate(async () => {
  const [{ MAIN_PLACES }, { TOURS }, { MOMENTS }] = await Promise.all([import('/src/ui/plain.js'), import('/src/tours/index.js'), import('/src/tours/moments.js')]);
  globalThis.__mikdash.ui.enter();
  return [...MAIN_PLACES, ...TOURS.map((r) => `tour-${r.id}`), ...MOMENTS.map((m) => `moment-${m.id}`)];
});
for (const id of only.length ? only : ids) {
  await page.evaluate(async ({ id: pic, hour }) => {
    const ctx = globalThis.__mikdash, ui = ctx.ui, [, kind, name] = /^(?:(tour|moment)-)?(.+)$/.exec(pic);
    if (kind === 'tour') {
      const { TOURS } = await import('/src/tours/index.js');
      const def = TOURS.find((r) => r.id === name), stops = (await def.load()).default;
      await ui.console.tours.placeAt(stops[def.cover ?? 0], def);
    } else if (kind === 'moment') await ui.moment(name);
    else { ctx.time.set(ctx.time.resolve(hour)); await ui.console.arrive(name); }
    // the turn on arriving, the adaptation of the eye, the figures of the new hour: some drawn frames
    const t0 = performance.now();
    await new Promise((r) => { let n = 0; const f = () => (++n >= 24 && performance.now() - t0 > 3500 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  }, { id, hour: PLACE_HOUR });
  const png = (await page.screenshot({ timeout: 60000 })).toString('base64');
  const webp = await page.evaluate(async (b64) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob(), { resizeWidth: 640, resizeHeight: 360, resizeQuality: 'high' });
    const c = new OffscreenCanvas(640, 360);
    c.getContext('2d').drawImage(img, 0, 0);
    const buf = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 0.8 })).arrayBuffer());
    let s = '';
    for (const b of buf) s += String.fromCharCode(b);
    return btoa(s);
  }, png);
  fs.writeFileSync(path.join(out, `${id}.webp`), Buffer.from(webp, 'base64'));
  console.log(`${id}.webp ${(fs.statSync(path.join(out, `${id}.webp`)).size / 1024).toFixed(0)} KB`);
}
await browser.close();
await srv.close();
const have = fs.readdirSync(out).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5)).sort();
fs.writeFileSync(path.join(root, 'src/data/pictures.js'), `// The small pictures in public/assets/ui/ (written by tools/bake/ui-pictures.mjs, which lists here what it made).\nexport const PICTURES = new Set([\n${have.map((n) => `  '${n}',\n`).join('')}]);\n`);
process.exit(0);
