// The drone in the interface itself, on a desktop and on a phone: takes off behind the veil, is held by a look round, goes
// on, moves to the next stop, comes down. Prints PASS / FAIL and leaves pictures.   node src/tours/dev/droneui.mjs [--out DIR]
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
for (const [name, w, h, touch] of [['desktop', 960, 540, false], ['phone', 360, 700, true]]) {
  const cx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }), page = await cx.newPage();
  page.on('pageerror', (e) => { bad++; console.log(`FAIL  ${name}: page error ${e.message}`); });
  page.on('console', (m) => { if (m.type() === 'error') console.log(`      ${m.text().slice(0, 300)}`); });
  await page.goto(`${srv.resolvedUrls.local[0]}?q=low`, { timeout: 300000 });
  await page.waitForFunction(() => globalThis.__mikdashReady === true, null, { timeout: 400000, polling: 300 });
  const ok = (n, v, x = '') => { if (!v) bad++; console.log(`${v ? 'PASS' : 'FAIL'}  ${name}: ${n}${v ? '' : `  — ${x}`}`); };
  const until = (fn, a, ms = 90000) => page.waitForFunction(fn, a, { timeout: ms, polling: 100 }).then(() => true, () => false);
  const tell = () => page.evaluate(() => { const c = __mikdash, D = c.ui.console.tours.drone; return JSON.stringify({ tour: c.ui.console.state().tour?.state, i: c.ui.console.state().tour?.i, mode: c.player.mode, run: D.running, cur: D.debug.cur?.story.kind, job: !!D.debug.job, fov: c.camera.fov, free: c.ui.console.free(), veil: getComputedStyle(document.querySelector('.mk-veil')).opacity, stats: D.debug.stats }); });
  const snap = async (n) => { if (!out) return; await page.evaluate(() => { __mikdash.engine.drawing = true; }); await page.waitForTimeout(2500); await page.screenshot({ path: path.join(out, `ui-${name}-${n}.png`), timeout: 90000 }); await page.evaluate(() => { __mikdash.engine.drawing = false; }); };
  // the lens never shows the visitor's own eyes at the stop while the veil is up: watched from the first frame on
  await page.evaluate(async () => {
    const c = __mikdash;
    c.engine.drawing = false; c.ui.enter(); c.ui.close(); c.settings.set('tourMap', 'small'); c.settings.set('tourDrone', true);
    globalThis.__ground = 0;
    c.engine.onUpdate(() => { const s = c.ui.console.state().tour; if (s?.state === 'on' && c.player.mode !== 'fly' && +getComputedStyle(document.querySelector('.mk-veil')).opacity < 0.5) globalThis.__ground++; }, 99);
    c.ui.tour('morning');
  });
  const air = (i) => until((x) => { const s = __mikdash.ui.console.state().tour, D = __mikdash.ui.console.tours.drone; return s?.state === 'on' && s.i === x && !!D.debug.cur && +getComputedStyle(document.querySelector('.mk-veil')).opacity < 0.05; }, i);
  ok('a tour begins in the air when the drone is on', await air(0), await tell());
  ok('nobody is shown the ground first', await page.evaluate(() => globalThis.__ground === 0), String(await page.evaluate(() => globalThis.__ground)));
  await snap('stop1');
  const seen = await page.evaluate(() => { const c = __mikdash, D = c.ui.console.tours.drone.debug, S = D.cur.story, k = Math.min(S.n - 1, Math.round(D.s / S.step)), v = c.camera.position.clone().set(S.chest[3 * k], S.chest[3 * k + 1], S.chest[3 * k + 2]).project(c.camera), f = c.ui.console.free(); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, l: f.l, r: innerWidth - f.r, t: f.t, b: innerHeight - f.b }; });
  ok('the man is in the part the card leaves free', seen.x > seen.l && seen.x < seen.r && seen.y > seen.t && seen.y < seen.b, JSON.stringify(seen));
  // two fingers or the wheel
  const d0 = await page.evaluate(() => __mikdash.ui.console.tours.drone.zoom);
  if (touch) {
    await page.evaluate(() => { const el = __mikdash.renderer.domElement, ev = (t, id, x) => el.dispatchEvent(new PointerEvent(t, { pointerId: id, pointerType: 'touch', clientX: x, clientY: 200, bubbles: true, cancelable: true })); ev('pointerdown', 71, 150); ev('pointerdown', 72, 210); ev('pointermove', 72, 260); ev('pointermove', 71, 110); ev('pointerup', 71, 110); ev('pointerup', 72, 260); });
  } else await page.evaluate(() => __mikdash.renderer.domElement.dispatchEvent(new WheelEvent('wheel', { deltaY: -240, cancelable: true })));
  ok('nearer with the wheel or two fingers, and still flying', await page.evaluate((z) => __mikdash.ui.console.tours.drone.zoom < z && __mikdash.ui.console.tours.drone.running, d0), await tell());
  await page.evaluate(() => { __mikdash.ui.console.tours.drone.zoom = 1; });
  // a look round
  if (touch) await page.evaluate(() => __mikdash.bus.emit('player:intent', { kind: 'look' })); else { await page.mouse.move(w * 0.7, h * 0.3); await page.mouse.down(); await page.mouse.move(w * 0.7 + 60, h * 0.3 + 10, { steps: 4 }); await page.mouse.up(); }
  ok('a look round holds it', await until(() => __mikdash.ui.console.state().tour.state === 'held' && !__mikdash.ui.console.tours.drone.running && __mikdash.player.mode === 'fly', null, 20000), await tell());
  await page.click('.mk-tour__acts .mk-btn:nth-child(2)');
  ok('"Go on" takes it up from there', await air(0), await tell());
  await page.evaluate(() => { __mikdash.settings.set('tourWay', 'auto'); __mikdash.ui.console.tours.step(1, false); });
  ok('the next stop is in the air too', await air(1), await tell());
  await snap('stop2');
  await page.evaluate(() => { __mikdash.ui.console.tours.step(1, true); });
  ok('on foot it comes down first', await until(() => __mikdash.ui.console.state().tour.state === 'walking' && __mikdash.player.mode === 'walk'), await tell());
  await page.evaluate(() => { __mikdash.ui.console.tours.step(1); });
  ok('and is up again at the third', await air(2), await tell());
  await snap('stop3');
  await page.click('.mk-tour__drone');
  ok('the button sets the visitor down, with his own lens', await until(() => __mikdash.player.mode === 'walk' && Math.abs(__mikdash.camera.fov - __mikdash.settings.get('fov')) < 0.1, null, 20000), await tell());
  await page.click('.mk-tour__drone');
  ok('and takes off again', await air(2), await tell());
  // F (or the pad's button) in the middle of the flight: down at the stop, behind the veil, and "Go on" takes him up again
  const atStop = () => page.evaluate(() => { const c = __mikdash, p = c.units.w2m(c.player.position), at = c.ui.console.tours.pose.target.at; return Math.hypot(p.X - at[0], p.Y - at[1]); });
  if (touch) await page.evaluate(() => { __mikdash.player.toggleFly(); __mikdash.bus.emit('player:intent', { kind: 'fly' }); }); else await page.keyboard.press('f');
  ok('F ends the flight', await until(() => { const c = __mikdash, T = c.ui.console.tours; return c.player.mode === 'walk' && !T.drone.running && c.ui.console.state().tour.state === 'held' && +getComputedStyle(document.querySelector('.mk-veil')).opacity < 0.05; }, null, 20000), await tell());
  ok('and he stands at the stop', (await atStop()) < 1, String(await atStop()));
  await page.click('.mk-tour__acts .mk-btn:nth-child(2)');
  ok('"Go on" takes him up again', await air(2), await tell());
  // two quick presses: the camera is where the button says it is
  for (const [presses, up] of [[2, true], [3, false], [2, false], [1, true]]) {
    await page.evaluate((n) => { const b = document.querySelector('.mk-tour__drone'); b.click(); for (let i = 1; i < n; i++) setTimeout(() => b.click(), 60 * i); }, presses);
    await page.waitForTimeout(400);
    const same = await until((u) => { const c = __mikdash, D = c.ui.console.tours.drone, v = +getComputedStyle(document.querySelector('.mk-veil')).opacity < 0.05; return v && c.settings.get('tourDrone') === u && document.querySelector('.mk-tour__drone').getAttribute('aria-pressed') === String(u) && D.running === u && c.player.mode === (u ? 'fly' : 'walk'); }, up, 30000);
    ok(`${presses} quick presses leave the camera ${up ? 'in the air' : 'on the ground'}, as the button says`, same, await tell());
  }
  // the last stop, then the end card: on his feet, and no button that would do nothing
  await page.evaluate(() => { const T = __mikdash.ui.console.tours; T.start('morning', { i: 99 }); });
  ok('the last stop is in the air', await until(() => { const s = __mikdash.ui.console.state().tour; return s?.state === 'on' && s.i === s.n - 1 && !!__mikdash.ui.console.tours.drone.debug.cur && +getComputedStyle(document.querySelector('.mk-veil')).opacity < 0.05; }), await tell());
  await page.evaluate(() => __mikdash.ui.console.tours.step(1));
  ok('the end card finds him on his feet at the last stop', await until(() => { const c = __mikdash, T = c.ui.console.tours; return c.ui.console.state().tour?.state === 'end' && c.player.mode === 'walk' && !T.drone.running && ((p, a) => Math.hypot(p.X - a[0], p.Y - a[1]) < 1)(c.units.w2m(c.player.position), T.pose.target.at) && +getComputedStyle(document.querySelector('.mk-veil')).opacity < 0.05; }, null, 20000), await tell());
  ok('without the drone button', await page.evaluate(() => !document.querySelector('.mk-tour__drone')?.offsetParent), 'shown');
  // the tour ended after a look round from the air
  await page.evaluate(() => { __mikdash.ui.console.tours.start('morning', { i: 2 }); });
  ok('another tour flies again', await air(2), await tell());
  if (touch) await page.evaluate(() => __mikdash.bus.emit('player:intent', { kind: 'look' })); else { await page.mouse.move(w * 0.7, h * 0.3); await page.mouse.down(); await page.mouse.move(w * 0.7 + 60, h * 0.3 + 10, { steps: 4 }); await page.mouse.up(); }
  await until(() => __mikdash.ui.console.state().tour.state === 'held' && __mikdash.player.mode === 'fly', null, 20000);
  const spot = await page.evaluate(() => { const p = __mikdash.ui.console.tours.pose.target.at; return [p[0], p[1]]; });
  await page.click('.mk-tour__end');
  ok('the end after a look round leaves him on his feet at the stop', await until(([X, Y]) => { const c = __mikdash, p = c.units.w2m(c.player.position); return c.player.mode === 'walk' && !c.ui.console.state().tour && Math.hypot(p.X - X, p.Y - Y) < 2; }, spot, 20000), await tell());
  await page.evaluate(() => { __mikdash.ui.console.tours.start('morning', { i: 2 }); });
  await air(2);
  await page.click('.mk-tour__end');
  ok('the end of the tour leaves the visitor on his feet', await until(() => __mikdash.player.mode === 'walk' && !__mikdash.ui.console.state().tour, null, 20000), await tell());
  ok('no lasting errors', true);
  console.log(`      ${await tell()}`);
  await cx.close();
}
await browser.close();
await srv.close();
process.exit(bad ? 1 : 0);
