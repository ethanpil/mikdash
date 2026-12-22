#!/usr/bin/env node
// The background in the running app (headless): which loops sound at dawn, noon and night where the visitor stands, their
// level at the output (an analyser on the mix), and that every recording was fetched after the first view and decoded.
//   node src/audio/dev/ambience-live.mjs [--at X,Y]
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { launchBrowser, GPU_ARGS } from '../../../tools/browser.mjs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../../..', import.meta.url))), args = process.argv.slice(2);
const at = args.includes('--at') ? args[args.indexOf('--at') + 1] : '250,330';
const server = await createServer({ root, logLevel: 'error', configFile: join(root, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const { browser } = await launchBrowser(chromium, { headless: true, args: [...GPU_ARGS, '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  let first = 0; const early = [], audioLogs = [];
  page.on('request', (r) => { if (/assets\/audio\//.test(r.url()) && !first) early.push(r.url()); });
  page.on('console', (m) => { if (/\[audio\]|decod/i.test(m.text())) audioLogs.push(m.text()); if (m.text() === 'mk-first-frame') first = 1; });
  page.on('pageerror', (e) => audioLogs.push(`page error: ${e.message}`));
  await page.addInitScript(() => { const t = setInterval(() => { const c = globalThis.__mikdash; if (c?.bus?.on) { clearInterval(t); c.bus.on('firstFrame', () => console.log('mk-first-frame')); } }, 20); });
  await page.goto(`${server.resolvedUrls.local[0]}?q=low&at=${at}`);
  await page.waitForFunction(() => globalThis.__mikdashReady === true, null, { timeout: 280000, polling: 250 });
  await page.evaluate(async () => { const c = __mikdash; c.ui?.enter?.(); await c.audio.unlock(); c.engine.drawing = false; });
  for (const [name, t] of [['dawn', 'sunrise+10'], ['noon', 'chatzot'], ['night', 'sunset+110']]) {
    const r = await page.evaluate(async (when) => {
      const c = __mikdash, E = c.audio.engine, wait = (ms) => new Promise((f) => setTimeout(f, ms));
      c.time.setSpeed(1); c.time.set(c.time.parse(when));
      await wait(16000);
      const an = E.ac.createAnalyser(); an.fftSize = 8192; E.master.connect(an);
      const x = new Float32Array(8192), lv = [];
      for (let k = 0; k < 25; k++) { await wait(200); an.getFloatTimeDomainData(x); let e = 0; for (const v of x) e += v * v; lv.push(10 * Math.log10(e / x.length + 1e-12)); }
      E.master.disconnect(an); lv.sort((a, b) => a - b);
      return { t: c.time.t, state: E.ac.state, space: E.space, level: lv[12], loops: [...E.loops].filter((l) => l.nodes).map((l) => `${l.id}${l.sOpts.far ? ' far' : ''} ${(20 * Math.log10(E.estimate(l)) - 20).toFixed(0)}`), cues: [...E.voices].map((v) => v.id), files: E.renderer.recordings.stats, cacheMB: E.renderer.stats.bytes / 1048576, synthRenders: E.renderer.stats.renders };
    }, t);
    console.log(`${name} (t ${r.t?.toFixed(0)}, ${r.space}, ${r.state}): ${r.level.toFixed(1)} dBFS; loops ${r.loops.join(', ')}; cues ${r.cues.join(', ') || '–'}; files ${JSON.stringify(r.files)}; cache ${r.cacheMB.toFixed(1)} MB`);
    if (r.state !== 'running' || r.files.failures || !r.loops.length || !(r.level > -60 && r.level < -15)) bad++;
  }
  if (early.length) { bad++; console.log('fetched before the first view:', early); }
  if (audioLogs.length) { bad++; console.log(audioLogs.join('\n')); }
} finally { await browser.close(); await server.close(); }
console.log(bad ? 'FAIL' : 'ok');
process.exit(bad ? 1 : 0);
