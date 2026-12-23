// "Walk there" with the drone off and on: to a stop whose place is found by the action (find.view) and to one on another
// kind of day. Checks where the visitor (or his camera) is when he has arrived.   node src/tours/dev/dronewalk.mjs [--out DIR]
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { launchBrowser, GPU_ARGS } from '../../../tools/browser.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), i0 = process.argv.indexOf('--out'), out = i0 > 0 ? process.argv[i0 + 1] : null;
if (out) fs.mkdirSync(out, { recursive: true });
const srv = await createServer({ root, logLevel: 'error', configFile: path.join(root, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await srv.listen();
const { browser } = await launchBrowser(chromium, { args: [...GPU_ARGS, '--enable-unsafe-swiftshader'] });
let bad = 0;
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => { bad++; console.log(`FAIL  page error ${e.message}`); });
page.on('console', (m) => { if (m.type() === 'error') console.log(`      ${m.text().slice(0, 300)}`); });
await page.goto(`${srv.resolvedUrls.local[0]}?q=low`, { timeout: 300000 });
await page.waitForFunction(() => globalThis.__mikdashReady === true, null, { timeout: 400000, polling: 300 });
const ok = (n, v, x = '') => { if (!v) bad++; console.log(`${v ? 'PASS' : 'FAIL'}  ${n}  — ${x}`); };
const until = (fn, a, ms = 120000) => page.waitForFunction(fn, a, { timeout: ms, polling: 100 }).then(() => true, () => false);
const tell = () => page.evaluate(() => { const c = __mikdash, s = c.ui.console.state().tour, D = c.ui.console.tours.drone; return JSON.stringify({ state: s?.state, i: s?.i, mode: c.player.mode, date: c.time.dateString, t: c.time.format(c.time.t), fly: D.running, kind: D.debug.cur?.story.kind }); });
await page.evaluate(() => { const c = __mikdash; c.engine.drawing = false; c.ui.enter(); c.ui.close(); c.settings.set('tourMap', 'small'); });
const at = (i) => until((x) => { const s = __mikdash.ui.console.state().tour; return s?.i === x && s.state === 'on' && +getComputedStyle(document.querySelector('.mk-veil')).opacity < 0.05; }, i);
// a stop's place as the data and the action give it on the day that is shown
const where = (id, i) => page.evaluate(async ([tour, k]) => {
  const { TOURS } = await import('/src/tours/index.js'), { settle } = await import('/src/tours/find.js'), { m2w } = await import('/src/core/units.js');
  const c = __mikdash, D = c.ui.console.tours.drone, def = TOURS.find((d) => d.id === tour), raw = (await def.load()).default[k], s = settle(c, raw), a = m2w(...s.at), p = D.running ? null : c.player.position;
  const S = D.debug.cur?.story, hour = c.time.resolve(s.t);
  return { off: p ? Math.hypot(p.x - a.x, p.z - a.z) : null, fly: D.running, kind: S?.kind, stand: S ? Math.hypot(S.stand.x - a.x, S.stand.z - a.z) : null, late: ((c.time.t - hour + 2160) % 1440) - 720, date: c.time.dateString, mode: c.player.mode };
}, [id, i]);
for (const [id, from, name] of [['midday', +(process.env.MIDDAY || 4), 'found by the action'], [process.env.TOUR2 || 'omer', +(process.env.FROM2 || 5), 'another kind of day']]) for (const drone of [false, true]) {
  const head = `${name} (${id} ${from + 2}), drone ${drone ? 'on' : 'off'}`;
  await page.evaluate(([d, x]) => { const c = __mikdash; c.settings.set('tourDrone', d); c.settings.set('tourWay', 'auto'); c.ui.tour(x); }, [drone, id]);
  await at(0);
  for (let i = 1; i <= from; i++) { await page.evaluate(() => __mikdash.ui.console.tours.step(1, false)); await at(i); }
  const d0 = await page.evaluate(() => __mikdash.time.dateString), way = await until(() => { const b = document.querySelector('.mk-tour__walk'); return b && !b.hidden && !b.disabled; }, null, 30000);
  ok(`${head}: "Walk there" is offered`, way, await tell());
  if (!way) continue;
  await page.evaluate(() => document.querySelector('.mk-tour__walk').click());
  ok(`${head}: he sets out on foot`, await until(() => { const c = __mikdash; return c.ui.console.state().tour.state === 'walking' && c.player.mode !== 'fly' && !!c.player.trip && !c.ui.console.tours.drone.running; }), await tell());
  ok(`${head}: he arrives`, await at(from + 1), await tell());
  if (drone) await until(() => __mikdash.ui.console.tours.drone.running && !!__mikdash.ui.console.tours.drone.debug.cur, null, 20000);
  const w = await where(id, from + 1), x = JSON.stringify(w);
  ok(`${head}: at the settled place`, (drone ? w.stand : w.off) < 1.5, x);
  ok(`${head}: at its hour`, Math.abs(w.late) < 1, x);
  ok(`${head}: ${drone ? 'the drone is up' : 'on his feet'}`, drone ? w.fly && w.mode === 'fly' && !!w.kind : !w.fly && w.mode === 'walk', x);
  if (name[0] === 'a') ok(`${head}: the day has changed`, d0 !== w.date, `${d0} to ${w.date}`);
  if (out) { await page.evaluate(() => { __mikdash.engine.drawing = true; }); await page.waitForTimeout(4000); await page.screenshot({ path: path.join(out, `walk-${id}-${drone ? 'drone' : 'foot'}.png`), timeout: 90000 }); await page.evaluate(() => { __mikdash.engine.drawing = false; }); }
}
console.log(bad ? `${bad} failed` : 'all passed');
await browser.close(); await srv.close();
process.exit(bad ? 1 : 0);
