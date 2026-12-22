// The welcome picture, step 1: takes the built Temple, its people and the lie of the land out of the running app, for Blender
// (docs/decisions/welcome-picture.md).  node tools/bake/welcome/export.mjs [work folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { GPU_ARGS, launchBrowser } from '../../browser.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../..');
const out = path.join(path.resolve(process.argv[2] || path.join(root, 'tmp/welcome')), 'out');
fs.mkdirSync(out, { recursive: true });
const srv = await createServer({ root, logLevel: 'error', cacheDir: path.join(out, '.vite'), server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await srv.listen();
const { browser } = await launchBrowser(chromium, { args: [...GPU_ARGS, '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
page.setDefaultTimeout(600000);
await page.exposeFunction('__save', (n, s, more) => (more ? fs.appendFileSync : fs.writeFileSync)(path.join(out, n), Buffer.from(s, 'base64')));
await page.goto(`${srv.resolvedUrls.local[0]}?shot=1&q=high&fly=1&pos=410,460,92&look=241,-13&fov=42&t=sunrise%2B180`);
await page.waitForFunction(() => globalThis.__mikdashReady === true);
await page.evaluate(() => { window.saveArr = async (n, a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), S = 3 << 20;
  for (let i = 0; i < u.length || i === 0; i += S) { const c = u.subarray(i, i + S); let s = ''; for (let k = 0; k < c.length; k += 32768) s += String.fromCharCode.apply(null, c.subarray(k, k + 32768)); await window.__save(n, btoa(s), i > 0); } }; });
const read = (f) => fs.readFileSync(path.join(here, f), 'utf8');
for (const [name, js] of [['land', read('export-land.js')], ['world', read('export-world.js')], ['people', read('capture.part.js') + read('export-people.js')], ['figures', read('capture.part.js') + read('export-figures.js')]]) {
  const r = await page.evaluate(`(async()=>{${js}\n})()`);
  console.log(name, JSON.stringify(r).slice(0, 300));
}
await browser.close(); await srv.close(); process.exit(0);
