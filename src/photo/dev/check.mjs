// node src/photo/dev/check.mjs [outDir] [name …]: the photo tracer on small scenes with known answers (check.js)
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const [dir, ...only] = process.argv.slice(2);
const srv = await createServer({ root, logLevel: 'error', configFile: `${root}vite.config.js`, server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await srv.listen();
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 300, height: 200 } });
let bad = 0;
p.on('pageerror', (e) => { bad++; console.log('ERR', e.message); });
p.on('console', (m) => { if (m.type() === 'error') { bad++; console.log('CERR', m.text().slice(0, 1500)); } });
await p.goto(`${srv.resolvedUrls.local[0]}src/photo/dev/check.html`);
await p.waitForFunction(() => window.ready, null, { timeout: 60000 });
const near = (a, b2, tol) => Math.abs(a - b2) <= tol;
const TESTS = {
  furnace: (o) => near(o.white[1], 1, 0.03) && near(o.grey[1], 0.5, 0.06) && o.metal[1] > 0.9 && o.metal[1] < 1.03,
  resize: (o) => near(o.grey[1], 0.5, 0.06) && near(o.grey[2], 0.48, 0.06),
  sun: (o) => near(o.lit[1], 0.5, 0.03) && o.shade[1] < 0.02,
  east: (o) => Math.abs(o.toEast[1] - 0.46) < 0.04 && Math.abs(o.toWest[1] - 0.29) < 0.04,   // (the ground below shines alike on both)
  lamp: (o) => near(o.under[1], 0.5 / Math.PI / 4, 0.003),
  room: (o) => o.wall[1] < 1e-4 && o.corner[1] < 1e-4,
  shader: (o) => o.green[1] > 0.3 && o.green[0] < 0.1 && o.red[0] > 0.3 && o.red[1] < 0.1 && o.byGreen[1] > o.byGreen[0] * 1.02 && o.byChecker[0] > o.byChecker[1] && o.sky[3] === 0,
};
for (const [k, ok] of Object.entries(TESTS)) {
  if (only.length && !only.includes(k)) continue;
  const r = await p.evaluate((n) => window.checks[n](), k).catch((e) => ({ error: e.message }));
  // (the weight, a: one for every pass that met a surface, neither more nor less)
  const pass = !r.error && ok(r.out) && Object.values(r.out).every((v) => !Array.isArray(v) || v[3] === 1 || v[3] === 0);
  if (!pass) bad++;
  console.log(pass ? 'ok  ' : 'FAIL', k, r.error || JSON.stringify(r.out), `${r.triangles} triangles, ${r.ms} ms a pass`);
  if (dir && r.png) writeFileSync(`${dir}/check-${k}.png`, Buffer.from(r.png.split(',')[1], 'base64'));
}
if (!only.length) {
  const l = await p.evaluate(() => window.leak()).catch((e) => ({ error: e.message }));
  const same = !l.error && JSON.stringify(l.a) === JSON.stringify(l.b);
  if (!same) bad++;
  console.log(same ? 'ok  ' : 'FAIL', 'leak', JSON.stringify(l));
}
await b.close(); await srv.close();
process.exit(bad ? 1 : 0);
