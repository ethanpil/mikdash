#!/usr/bin/env node
// Checks how the prepared figures come in during play (index.js prepare), on a build served by Vite:
//   node src/people/dev/loadcheck.mjs
//   1. a tier change while the parts are still loading, and two quick ones, end with the last tier's parts;
//   2. while a photo is being made (ctx.photo.session) nothing is swapped, and it goes on at 'photo:close';
//   3. the longest single step on the page's own thread is told: a figure put in, a texture handed over, a geometry built here.
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { launchBrowser, GPU_ARGS } from '../../../tools/browser.mjs';

const srv = await createServer({ logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await srv.listen();
const { browser: b } = await launchBrowser(chromium, { headless: true, args: [...GPU_ARGS, '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 480, height: 270 } });
p.on('pageerror', (e) => console.log('page error', e.message));
p.on('console', (m) => { if (/people|prepared/i.test(m.text())) console.log(m.text().slice(0, 200)); });
await p.goto(`${srv.resolvedUrls.local[0]}?q=low&t=sunrise%2B120&at=235,275&look=290,2`);
await p.waitForFunction(() => globalThis.__mikdash?.people?.system?.archs.size > 3, null, { timeout: 300000, polling: 200 });
const r = await p.evaluate(async () => {
  const ctx = __mikdash, sys = ctx.people.system, out = {}, steps = [], sleep = (ms) => new Promise((f) => setTimeout(f, ms));
  const time = (o, k, name) => { const f = o[k]; o[k] = function (...a) { const t = performance.now(); const v = f.apply(this, a); steps.push([name(a, this), performance.now() - t]); return v; }; };
  const A = Object.getPrototypeOf([...sys.archs.values()][0]);
  time(A, 'swap', (a, me) => `swap ${me.key}`); time(A, 'make', (a, me) => `make ${me.key}:${a[0]}${sys.lib ? ' prepared' : ''}`);
  time(ctx.renderer, 'initTexture', (a) => `texture ${a[0].name}`); time(ctx.renderer, 'copyTextureToTexture', (a) => `texture strip ${a[1].name} ${a[3].y}`);
  const tier = (detail) => { ctx.quality = { ...ctx.quality, detail }; ctx.bus.emit('quality:change'); };
  // every figure drawn has the level it should have: its geometry is the one the library's parts give
  const settled = async (detail) => {
    for (let i = 0; i < 1200; i++) { await sleep(250); if (sys.lib?.detail === detail && !swapsWithin(1500)) return true; }
    return false;
  };
  let last = performance.now();
  const swap = A.swap; A.swap = function (...a) { last = performance.now(); return swap.apply(this, a); };
  const swapsWithin = (ms) => performance.now() - last < ms;
  const parts = () => [...sys.archs.values()].reduce((n, a) => n + a.levels().reduce((m, l) => m + a.geos[l].index.count / 3, 0), 0);
  out.first = await settled(0); out.low = parts();
  ctx.engine.drawing = false;
  tier(1); await sleep(30); tier(0); await sleep(10); tier(1);
  for (const a of sys.archs.values()) { a.batch(0); a.batch(2); }
  out.twice = await settled(1); out.asked1 = sys.lib?.detail; out.medium = parts();
  // a photo
  tier(0); for (const a of sys.archs.values()) { a.batch(0); a.batch(2); }
  ctx.photo.session = {}; const n0 = steps.filter((s) => s[0].startsWith('swap')).length;
  await sleep(9000);
  out.duringPhoto = steps.filter((s) => s[0].startsWith('swap')).length - n0;
  ctx.photo.session = null; ctx.bus.emit('photo:close');
  out.afterPhoto = await settled(0); out.after = steps.filter((s) => s[0].startsWith('swap')).length - n0;
  const top = (re) => steps.filter((s) => re.test(s[0])).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([n, t]) => `${n} ${t.toFixed(1)} ms`);
  out.steps = { swap: top(/^swap/), texture: top(/^texture/), built_here_prepared: top(/^make .*prepared/), built_here: top(/^make (?!.*prepared)/) };
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close(); await srv.close();
process.exit(r.first && r.twice && r.afterPhoto && r.duringPhoto === 0 && r.after > 0 ? 0 : 1);
