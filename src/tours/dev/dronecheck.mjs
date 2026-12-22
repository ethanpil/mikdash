// Flies the drone ("Follow the action") at every stop of the tours and measures it. A browser with a WebGL context is
// needed, no window; the clock is stepped by hand and only a few pictures are drawn.
//
//   node src/tours/dev/dronecheck.mjs [tour id or id:3,7 …]
//       --secs 22       how long at each stop
//       --sheet DIR     four pictures of each stop, a sheet for each tour (DIR/<tour>.jpg)
//       --shots 1,5,10,17   at these seconds                --size 480x270
//       --still         as with reduced motion             --phone       an upright phone with the card under the picture
//       --from 2026-11-02   the kinds of day are looked for from this date   --json FILE   the numbers
//       --eval FILE     this script's body first, with ctx (to look into something)
//       --each FILE     one line a stop is added to FILE as it is done (to go on after a break: --skip N stops)
// seen: the share of the time in which his head and a hand are in the free part of the picture with no wall, door, curtain
// or other person before them (for a place or a door: that it is). in: frames inside something solid. gap, body: the least
// distance to a wall and to a person (m). v, w: the greatest speed (m/s) and turn (degrees/s), cuts apart.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { launchBrowser, GPU_ARGS } from '../../../tools/browser.mjs';
import { TOURS } from '../index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const VAL = new Set(['--secs', '--sheet', '--shots', '--size', '--from', '--json', '--each', '--skip', '--q', '--cols', '--eval']);
const opt = {}, ids = [];
for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (VAL.has(a)) opt[a.slice(2)] = process.argv[++i]; else if (a.startsWith('--')) opt[a.slice(2)] = true; else ids.push(a.split(':')); }
const [w, h] = (opt.size || (opt.phone ? '270x480' : '480x270')).split('x').map(Number);
const shots = opt.sheet ? (opt.shots || '1.2,5,10,17').split(',').map(Number) : [];
const free = opt.phone ? { l: 0, r: 0, t: Math.round(h * 0.06), b: Math.round(h * 0.42) } : null;

const srv = await createServer({ root, logLevel: 'error', configFile: path.join(root, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await srv.listen();
const { browser } = await launchBrowser(chromium, { args: [...GPU_ARGS, '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
const logs = [];
page.on('pageerror', (e) => logs.push(`page error ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' || /\[drone\]/.test(m.text())) logs.push(m.text().slice(0, 500)); });
await page.goto(`${srv.resolvedUrls.local[0]}?shot=1&q=${opt.q || 'low'}&t=sunrise&at=250,345`, { timeout: 300000 });
await page.exposeFunction('__snap', async () => `data:image/png;base64,${(await page.screenshot({ timeout: 90000 })).toString('base64')}`);
await page.waitForFunction(() => globalThis.__mikdashReady === true, null, { timeout: 500000, polling: 400 });
console.log('booted');

if (opt.eval) console.log(await page.evaluate(`(async (ctx) => { ${fs.readFileSync(opt.eval, 'utf8')} })(globalThis.__mikdash)`));
const all = [];
let skip = +(opt.skip || 0);
for (const def of TOURS.filter((d) => !ids.length || ids.some((x) => x[0] === d.id))) {
  const some = ids.find((x) => x[0] === def.id)?.[1], only = some ? new Set(some.split(',').map((n) => +n - 1)) : null;
  const stops = (await def.load()).default, pics = [];
  console.log(`\n${def.id}`);
  for (let i = 0; i < stops.length; i++) {
    if (only && !only.has(i)) continue;
    if (skip-- > 0) continue;
    const s = stops[i];
    const run = () => page.evaluate(async (o) => (await import('/src/tours/dev/dronerun.js')).fly(globalThis.__mikdash, o), { stop: s, day: s.day || def.day || 'weekday', from: opt.from || '2026-11-02', secs: +(opt.secs || 22), shots, free, still: !!opt.still });
    let r;
    try { r = await run(); } catch (e) { console.log(`${i + 1} ${s.title.en}: ${e.message.slice(0, 600)}`); continue; }
    const pc = (x) => `${String(Math.round((100 * x) / Math.max(1, r.n))).padStart(3)}%`;
    const line = `${String(i + 1).padStart(3)} ${s.title.en.slice(0, 28).padEnd(28)} ${(r.kind || '-').padEnd(6)} seen ${pc(r.seen)} head ${pc(r.head)} hand ${pc(r.hand)} frame ${pc(r.frame)}  in ${r.inside}${r.inside ? `@${r.insideAt.toFixed(1)}` : ''} gap ${r.gap.toFixed(2)} body ${r.body.toFixed(2)}  v ${r.v.toFixed(1)}@${(r.vAt || 0).toFixed(1)} w ${r.w.toFixed(0)}@${(r.wAt || 0).toFixed(1)} cuts ${r.cuts}  plan ${Math.round(r.stats.ms)} ms/${r.stats.plans}, slice ${Math.round(r.stats.sliceMax)}, in flight ${Math.round(r.stats.sliceFly)}`;
    console.log(line);
    if (r.kind === 'people') console.log(`      ${r.lead.join(' → ').slice(0, 300)}\n      of: ${r.who.join(', ')}`);
    if (r.seen < 0.95 * r.n) console.log(`      not seen: ${r.why.slice(0, 40).join(' ')}`);
    for (const x of r.trace || []) console.log(`      ${x}`);
    while (logs.length) console.log(`      ! ${logs.shift()}`);
    for (const x of r.shots) pics.push({ png: x.png, cap: `${i + 1} ${s.title.en} +${x.s.toFixed(0)}s` });
    delete r.shots;
    all.push({ tour: def.id, i: i + 1, title: s.title.en, ...r });
    if (opt.each) fs.appendFileSync(opt.each, `${def.id} ${line}\n`);
  }
  if (opt.sheet && pics.length) {
    fs.mkdirSync(opt.sheet, { recursive: true });
    // (a sheet of at most eight stops: more is too large to look at)
    const per = 8 * shots.length;
    for (let a = 0, no = 1; a < pics.length; a += per, no++) {
      const jpg = await page.evaluate(async ({ list, w, h, cols }) => {
        const c = document.createElement('canvas'), bar = 16;
        c.width = cols * w; c.height = Math.ceil(list.length / cols) * (h + bar);
        const g = c.getContext('2d');
        g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#eee'; g.font = '12px sans-serif';
        for (let i = 0; i < list.length; i++) { const im = new Image(); im.src = list[i].png; await im.decode(); const x = (i % cols) * w, y = Math.floor(i / cols) * (h + bar); g.drawImage(im, x, y); g.fillText(list[i].cap, x + 4, y + h + 12); }
        return c.toDataURL('image/jpeg', 0.85);
      }, { list: pics.slice(a, a + per), w, h, cols: +(opt.cols || shots.length) });
      const f = path.join(opt.sheet, `${def.id}${some ? `-s${some.replace(/,/g, '_')}` : ''}${pics.length > per ? `-${no}` : ''}${opt.still ? '-still' : ''}${opt.phone ? '-phone' : ''}.jpg`);
      fs.writeFileSync(f, Buffer.from(jpg.split(',')[1], 'base64'));
      console.log(`  ${f}`);
    }
  }
}
if (opt.json) fs.writeFileSync(opt.json, JSON.stringify(all));
const P = all.filter((r) => r.n), sum = (f) => P.reduce((n, r) => n + f(r), 0);
console.log(`\n${P.length} stops: seen ${((100 * sum((r) => r.seen)) / Math.max(1, sum((r) => r.n))).toFixed(1)} % of the time; under 95 %: ${P.filter((r) => r.seen < 0.95 * r.n).map((r) => `${r.tour} ${r.i} (${Math.round((100 * r.seen) / r.n)})`).join(', ') || 'none'}; inside something: ${sum((r) => r.inside)} frames; fastest ${Math.max(...P.map((r) => r.v)).toFixed(1)} m/s, ${Math.max(...P.map((r) => r.w)).toFixed(0)} °/s`);
await browser.close();
await srv.close();
