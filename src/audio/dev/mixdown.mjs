#!/usr/bin/env node
// Mixes the background down to files to listen to, and measures it (mixdown.js; needs ffmpeg):
//   node src/audio/dev/mixdown.mjs --out DIR [--only dawn,noon] [--seconds 60] [--tier low]
// Prints per scene: the loops that play with their level at the ear, how many chance sounds came, the mix's level
// (LUFS-like RMS, 5th and 95th percentile of 0.5 s), and any recording that failed to decode.
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { launchBrowser } from '../../../tools/browser.mjs';
import { mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const args = process.argv.slice(2), arg = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const out = resolve(arg('--out', 'sound-preview')), seconds = +arg('--seconds', 60), tier = arg('--tier', 'medium'), only = arg('--only', '').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });
const YISRAEL = [250, 330, 16.7], PYRE = [217, 321, 27]; // the Court of Israel, 17 m from the altar's fire
const SCENES = {
  'before-dawn': { t: 262, at: YISRAEL, look: PYRE, pyre: PYRE, torches: [[246, 318, 19]] },
  dawn: { t: 348, at: YISRAEL, look: PYRE, pyre: PYRE },
  noon: { t: 740, at: YISRAEL, look: PYRE, pyre: PYRE },
  evening: { t: 1100, at: YISRAEL, look: PYRE, pyre: PYRE },
  night: { t: 1270, at: YISRAEL, look: PYRE, pyre: PYRE, torches: [[246, 318, 19]] },
  // before the Nikanor gate, as the tour's stop stands (sim/choreo/g9/rosh-hashana.js)
  shofar: { t: 564, month: 9, seconds: 24, at: [273.5, 328.7, 13.4], look: [268.6, 330.5, 16.7], pyre: PYRE, cues: [['shofar-set', [268.6, 330.5, 16.7], {}, 3]] },
  song: { t: 560, at: YISRAEL, look: PYRE, pyre: PYRE, cues: [['choir-psalm', [243, 330, 19], { psalm: 24, section: 0, style: 'mishnah' }, 4]] },
};
const server = await createServer({ root, logLevel: 'error', configFile: join(root, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const base = server.resolvedUrls.local[0];
const { browser } = await launchBrowser(chromium, { headless: true, args: [] });
let bad = 0;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { bad++; console.log('page error', e.message); });
  await page.route('**/__mixdown', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>mixdown</title>' }));
  await page.goto(`${base}__mixdown`);
  for (const [name, sc] of Object.entries(SCENES)) {
    if (only.length && !only.includes(name)) continue;
    const r = await page.evaluate(async ([url, s]) => (await import(url)).mixdown(s), ['/src/audio/dev/mixdown.js', { seconds, ...sc, tier }]);
    const pcm = Buffer.from(r.pcm, 'base64'), n = pcm.length / 4, w = r.sr / 2, lv = [];
    for (let i = 0; i + w <= n; i += w) { let e = 0; for (let j = i; j < i + w; j++) { const a = pcm.readInt16LE(j * 4) / 32768, b = pcm.readInt16LE(j * 4 + 2) / 32768; e += (a * a + b * b) / 2; } lv.push(10 * Math.log10(e / w + 1e-12)); }
    const sorted = lv.slice(4).sort((a, b) => a - b), q = (p) => sorted[Math.floor(p * (sorted.length - 1))].toFixed(1);
    const f = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ar', String(r.sr), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '128k', join(out, `${name}.mp3`)], { input: pcm });
    if (f.status !== 0) { bad++; console.log(String(f.stderr)); }
    if (r.failed.length) bad++;
    console.log(`${name}: level ${q(0.5)} dBFS (${q(0.05)} … ${q(0.95)}); loops ${Object.entries(r.loops).map(([k, v]) => `${k} ${(v - 20).toFixed(0)}`).join(', ')}; chance ${Object.entries(r.played).map(([k, v]) => `${k} ×${v}`).join(', ') || 'none'}; files ${r.files.files}, ${(r.files.bytes / 1000).toFixed(0)} kB${r.failed.length ? `; FAILED ${r.failed}` : ''}`);
  }
} finally { await browser.close(); await server.close(); }
process.exit(bad ? 1 : 0);
