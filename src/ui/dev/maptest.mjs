#!/usr/bin/env node
// Checks of the map (dev only; docs/interface-core.md "The map"). Starts its own Vite server and a headless browser.
//   space   four widths × English / Hebrew × 100 / 150 % text × two hours × every step of the zoom: no two names or badges
//           closer than 12 px, none cut off, every name on or right beside its own shape, badges 44 px apart; measured on
//           what the browser laid out, not on what the code meant
//   perf    with the processor slowed four times, a phone (390 px, 3 device pixels a px) and a laptop (1366 px): opening,
//           drag, pinch, wheel, the sharp drawing after them, names, memory, no work while closed. A slowed processor is
//           not a phone: its graphics, memory and heat are not imitated.
// Prints PASS / FAIL and the numbers; exit 1 on any failure.
//   node src/ui/dev/maptest.mjs [--only space,perf] [--sizes 360x740,…] [--out dir]
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { launchBrowser, GPU_ARGS } from '../../../tools/browser.mjs';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const args = process.argv.slice(2), arg = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const only = new Set(arg('--only', 'space,perf').split(',')), out = arg('--out', '');
const SIZES = arg('--sizes', '360x740,390x844,768x1024,1366x768').split(',').map((s) => s.split('x').map(Number));
const HOURS = ['sunrise+200', 'd9'], SLOW = 4;
/** where each step of the zoom is looked at: a preset, or a place and px an amah */
const STEPS = [['1 all', 'mount'], ['2 courts', 'courts'], ['3 sanctuary', 'sanctuary'], ['4 altar', 'mizbeach', 8], ['4 hearth house', 'beit-hamoked', 9], ['5 rings', 'slaughter-zone', 20]];
if (out) mkdirSync(resolve(out), { recursive: true });

const server = await createServer({ root, logLevel: 'error', configFile: join(root, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const { browser } = await launchBrowser(chromium, { headless: true, args: [...GPU_ARGS, '--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
let fails = 0, passes = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`); if (ok) passes++; else fails++; };

async function boot(w, h, touch, dpr = 1, init = null) {
  const cx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: dpr, locale: 'en-US' });
  const page = await cx.newPage();
  page.on('pageerror', (e) => check(`no error in the page: ${e.message}`, false));
  if (init) await page.addInitScript(init);
  await page.goto(`${server.resolvedUrls.local[0]}?q=low`);
  await page.waitForFunction(() => globalThis.__mikdashReady === true, null, { timeout: 280000, polling: 250 });
  // the scene itself costs seconds a frame without a graphics card
  await page.evaluate(() => { __mikdash.engine.drawing = false; __mikdash.ui.enter(); __mikdash.time.pause(true); });
  await page.waitForTimeout(3000);
  return page;
}
const settle = (page) => page.waitForFunction(() => __mikdash.ui.map?.settled, null, { timeout: 30000, polling: 60 });

// ---------------------------------------------------------------- names and badges
/** in the page: what is wrong with where the names and badges stand */
function audit() {
  const bad = [], sr = document.querySelector('.mk-mapv__stage').getBoundingClientRect(), m = __mikdash.ui.map.marks();
  const at = (e) => { const r = e.getBoundingClientRect(); return { l: r.left - sr.left, t: r.top - sr.top, r: r.right - sr.left, b: r.bottom - sr.top }; };
  const items = [];
  for (const e of document.querySelectorAll('.mk-mapname')) {
    const p = m.names.find((x) => x.id === e.dataset.zone), r = at(e);
    items.push({ name: e.textContent, kind: 'name', ...r });
    if (!p) { bad.push(`${e.textContent}: shown but not placed`); continue; }
    const [l, t, rr, b] = p.own;
    if (p.line) {
      const [x0, y0, x1, y1] = p.line;
      if (x0 < l - 1 || x0 > rr + 1 || y0 < t - 1 || y0 > b + 1 || x1 < r.l - 2 || x1 > r.r + 2 || y1 < r.t - 2 || y1 > r.b + 2) bad.push(`${e.textContent}: its line does not join it to its place`);
      if (Math.hypot(x1 - x0, y1 - y0) > 112) bad.push(`${e.textContent}: a long line`);
    } else if (r.l > rr + 4 || r.r < l - 4 || r.t > b + 4 || r.b < t - 4) bad.push(`${e.textContent}: not at its place`);
    // across no wall, ring or outline (the letters' own height, not the whole line's)
    for (let i = 0; i < m.bars.length; i += 5) {
      const [bl, bt, br, bb, solid] = m.bars.slice(i, i + 5), q = { l: r.l + 1, r: r.r - 1, t: r.t + 3, b: r.b - 3 };
      if (q.l >= br || q.r <= bl || q.t >= bb || q.b <= bt) continue;
      if (solid || q.l < bl || q.r > br || q.t < bt || q.b > bb) { bad.push(`${e.textContent}: across a line of the plan`); break; }
    }
    if (parseFloat(getComputedStyle(e).fontSize) < 14) bad.push(`${e.textContent}: small letters`);
  }
  for (const e of document.querySelectorAll('.mk-mapbadge:not([hidden])')) {
    const hit = e.getBoundingClientRect();
    if (hit.width < 43.9 || hit.height < 43.9) bad.push('a badge under 44 px');
    if (!e.getAttribute('aria-label')) bad.push('a badge without a name');
    items.push({ name: `badge ${e.textContent || 1}`, kind: 'badge', ...at(e.firstChild) });
  }
  for (const a of items) if (a.l < 0 || a.t < 0 || a.r > sr.width || a.b > sr.height) bad.push(`${a.name}: cut off`);
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j], dx = Math.max(a.l - b.r, b.l - a.r), dy = Math.max(a.t - b.b, b.t - a.b);
    const round = a.kind === 'badge' && b.kind === 'badge';
    const d = round ? Math.hypot((a.l + a.r - b.l - b.r) / 2, (a.t + a.b - b.t - b.b) / 2) - (a.r - a.l) / 2 - (b.r - b.l) / 2 : Math.max(dx, dy);
    if (d < 11.4) bad.push(`${a.name} and ${b.name}: ${d.toFixed(1)} px`);
  }
  const s = m.top;
  if (s) for (const a of items) if (a.l < s.r && a.r > s.l && a.t < s.b && a.b > s.t) bad.push(`${a.name}: under the switch`);
  return { bad, names: items.filter((x) => x.kind === 'name').length, badges: items.length - items.filter((x) => x.kind === 'name').length };
}
async function space() {
  for (const [w, h] of SIZES) {
    const page = await boot(w, h, w < 1000);
    for (const lang of ['en', 'he']) for (const ts of [100, 150]) {
      await page.evaluate(async (o) => {
        __mikdash.settings.set('textSize', o.ts);
        if (__mikdash.settings.get('language') !== o.lang) { __mikdash.ui.setLanguage(o.lang); await new Promise((r) => { setTimeout(r, 900); }); }
        __mikdash.ui.close();
      }, { lang, ts });
      for (const hour of HOURS) {
        await page.evaluate((t) => { __mikdash.time.set(__mikdash.time.parse(t)); __mikdash.ui.open('map'); }, hour);
        await page.waitForTimeout(500);
        for (const [name, where, k] of STEPS) {
          await page.evaluate(([p, kk]) => { const m = __mikdash.ui.map; m.deselect(); if (kk) { const a = m.anchor(p); m.setView({ cx: a[0], cy: a[1], k: kk }); } else m.fit(p); }, [where, k]);
          await page.waitForTimeout(120);
          await settle(page);
          // (the names have come in, not on their way)
          await page.waitForFunction(() => [...document.querySelectorAll('.mk-mapname')].every((e) => getComputedStyle(e).opacity === '1'), null, { timeout: 15000, polling: 30 }).catch(() => {});
          const r = await page.evaluate(audit);
          check(`${w} px ${lang} ${ts} % ${hour} ${name}: ${r.names} names, ${r.badges} badges`, !r.bad.length, r.bad.slice(0, 6).join('; '));
          if (out && (r.bad.length || args.includes('--shots'))) await page.screenshot({ path: resolve(out, `map-${w}-${lang}-${ts}-${hour}-${name.replace(/ /g, '-')}.png`) }).catch(() => {});
        }
      }
    }
    await page.context().close();
  }
}

// ---------------------------------------------------------------- speed
/** before the page's own code: time the map's handlers and frames, and count reads of the layout inside them */
function spy() {
  const S = globalThis.__spy = { on: false, handlers: [], frames: [], at: [], reads: 0, raf: 0 };
  let inside = false;
  const timed = (fn, to) => function (...a) {
    if (!S.on) return fn.apply(this, a);
    const t = performance.now(); inside = true;
    if (to === 'handlers') S.at.push(t);
    try { return fn.apply(this, a); } finally { inside = false; S[to].push(performance.now() - t); }
  };
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, fn, o) {
    if (this.classList?.contains('mk-mapv__stage') && /^pointermove|wheel/.test(type)) fn = timed(fn, 'handlers');
    return add.call(this, type, fn, o);
  };
  const raf = globalThis.requestAnimationFrame.bind(globalThis);
  const known = new WeakMap();
  globalThis.requestAnimationFrame = (fn) => {
    let g = known.get(fn);
    if (g === undefined) { g = /runJob\(\)/.test(String(fn)) ? timed(fn, 'frames') : null; if (typeof fn === 'function') known.set(fn, g); }
    if (g) S.raf++;
    return raf(g || fn);
  };
  const read = (o, k) => { const d = Object.getOwnPropertyDescriptor(o, k); if (d?.get) Object.defineProperty(o, k, { ...d, get() { if (inside) S.reads++; return d.get.call(this); } }); else if (d) o[k] = function (...a) { if (inside) S.reads++; return d.value.apply(this, a); }; };
  for (const k of ['clientWidth', 'clientHeight', 'scrollTop', 'getBoundingClientRect', 'getClientRects']) read(Element.prototype, k);
  for (const k of ['offsetWidth', 'offsetHeight', 'offsetTop', 'offsetLeft']) read(HTMLElement.prototype, k);
}
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
const ms = (x) => `${x.toFixed(1)} ms`;

async function perf(w, h, touch, dpr) {
  const tag = `${w} px`, page = await boot(w, h, touch, dpr, spy), cdp = await page.context().newCDPSession(page);
  const ev = (f, a) => page.evaluate(f, a), nap = (t) => page.waitForTimeout(t);
  await ev(() => { __mikdash.time.set(__mikdash.time.parse('sunrise+200')); });
  // the map's quiet preparation after the first view (it can be opened before that: slower, never empty)
  const ready = await page.waitForFunction(() => __mikdash.ui.map?.stats().ready, null, { timeout: 90000, polling: 250 }).then(() => true, () => false);
  await nap(500);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW });

  // ---- opening, three times: the first is the coldest
  const opens = [];
  for (let i = 0; i < 3; i++) {
    opens.push(await ev(async () => {
      const t0 = performance.now();
      __mikdash.ui.open('map');
      const s = () => __mikdash.ui.map.stats();
      while (!s().done) await new Promise((r) => { setTimeout(r, 4); });
      return [s().first - t0, s().done - t0, s().showMs];
    }));
    if (i < 2) { await ev(() => __mikdash.ui.close()); await nap(300); }
  }
  check(`${tag}: something drawn within 150 ms of opening`, opens[0][0] < 150, `first ${ms(opens[0][0])}, again ${ms(opens[2][0])}${ready ? '' : ' (not prepared yet)'}; the map's own part of it ${ms(opens[0][2])}, ${ms(opens[2][2])}`);
  check(`${tag}: complete within 400 ms of opening`, opens[0][1] < 400, `first ${ms(opens[0][1])}, again ${ms(opens[2][1])}`);
  await settle(page);
  // under a phone's map the scene must stop drawing by itself
  if (touch) { await ev(() => { __mikdash.engine.drawing = true; }); await page.waitForFunction(() => !__mikdash.engine.drawing, null, { timeout: 60000 }).catch(() => {}); }

  // ---- gestures
  const box = await ev(() => { const r = document.querySelector('.mk-mapv__stage').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  const finger = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const start = () => ev(() => { const S = __spy; S.on = true; S.handlers = []; S.frames = []; S.at = []; S.reads = 0; __mikdash.ui.map.resetStats(); });
  const stop = () => ev(() => { const S = __spy; S.on = false; let pauses = 0; for (let i = 1; i < S.at.length; i++) if (S.at[i] - S.at[i - 1] > 110) pauses++; return { pauses, h: S.handlers, f: S.frames, reads: S.reads, st: __mikdash.ui.map.stats() }; });
  let moved = 0;
  const gesture = async (name, k, run) => {
    await ev((kk) => { __mikdash.ui.map.setView({ cx: 300, cy: 260, k: kk }); }, k);
    await nap(200); await settle(page);
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 1024, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    await start();
    const cap = await run();
    const r = await stop();
    const { profile } = await cdp.send('HeapProfiler.stopSampling');
    let bytes = 0;
    const walk = (n) => { if (/ui\/(mappanel|map\/)/.test(n.callFrame.url)) bytes += n.selfSize; n.children.forEach(walk); };
    walk(profile.head);
    const n = Math.max(1, r.f.length), per = (r.h.reduce((a, b) => a + b, 0) + r.f.reduce((a, b) => a + b, 0)) / n;
    check(`${tag}: ${name}: under 8 ms of script a frame`, q(r.f, 0.95) + q(r.h, 0.95) < 8, `mean ${ms(per)}, 95 % under ${ms(q(r.f, 0.95) + q(r.h, 0.95))}, ${r.f.length} frames, ${r.h.length} events`);
    check(`${tag}: ${name}: no layout read, drawn again only in a pause`, r.reads === 0 && r.st.draws <= r.pauses, `${r.reads} reads, ${r.st.draws} drawings, ${r.pauses} pauses over 110 ms in the gesture`);
    check(`${tag}: ${name}: little garbage`, bytes / n < 4096, `${Math.round(bytes / n)} bytes a frame`);
    if (cap !== undefined) check(`${tag}: ${name}: the scene behind steps back`, cap.ok, cap.text);
    // the sharp drawing after it
    const t0 = Date.now();
    await settle(page);
    const runs = [await ev(() => __mikdash.ui.map.stats())], after = Date.now() - t0;
    // the box may be busy with something else in one of them: the same drawing twice more, a little further on; the middle one counts
    for (let i = 1; i < 3; i++) {
      await ev((o) => { const m = __mikdash.ui.map; m.resetStats(); m.setView({ cx: 300 + o[0], cy: 260, k: o[1] }); }, [++moved * 1.7, k]); // (a spot not seen before: its names are not kept yet)
      await nap(60); await settle(page);
      runs.push(await ev(() => __mikdash.ui.map.stats()));
    }
    const mid = (f) => runs.map((r2) => r2[f]).sort((x, y) => x - y)[1], all = (f) => runs.map((r2) => r2[f].toFixed(1)).join(', ');
    check(`${tag}: ${name}: sharp again in under 50 ms of drawing`, mid('drawMs') < 50, `${ms(mid('drawMs'))} (${all('drawMs')}) in pieces of at most ${ms(mid('longest'))}; the first ${after} ms after`);
    check(`${tag}: ${name}: names placed in under 10 ms`, mid('labelMs') < 10, `${ms(mid('labelMs'))} (${all('labelMs')})`);
  };
  const behind = () => ev((t) => { const e = __mikdash.engine; return t ? { ok: e.drawing === false, text: `drawing ${e.drawing}` } : { ok: e.passingCap === 15, text: `at most ${e.passingCap} frames a second` }; }, touch);
  const [X, Y] = box;
  for (const [step, k] of [['far', 0.7], ['courts', 1.6], ['rooms', 4], ['inside', 9], ['closest', 20]]) {
    if (touch) {
      await gesture(`drag (${step})`, k, async () => {
        await finger('touchStart', [[X, Y]]);
        for (let i = 1; i <= 40; i++) await finger('touchMove', [[X + 90 * Math.sin(i / 6), Y + 70 * Math.sin(i / 9)]]);
        const c = await behind();
        await finger('touchEnd', []);
        return c;
      });
      await gesture(`pinch (${step})`, k, async () => {
        await finger('touchStart', [[X - 50, Y], [X + 50, Y]]);
        for (let i = 1; i <= 40; i++) { const d = 50 + 40 * Math.sin(i / 7); await finger('touchMove', [[X - d, Y], [X + d, Y + 6]]); }
        await finger('touchEnd', []);
      });
    } else {
      await gesture(`drag (${step})`, k, async () => {
        await page.mouse.move(X, Y); await page.mouse.down();
        for (let i = 1; i <= 40; i++) await page.mouse.move(X + 160 * Math.sin(i / 6), Y + 120 * Math.sin(i / 9));
        const c = await behind();
        await page.mouse.up();
        return c;
      });
      await gesture(`wheel (${step})`, k, async () => {
        for (let i = 0; i < 30; i++) await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: X, y: Y, deltaX: 0, deltaY: i % 12 < 6 ? -40 : 40 });
      });
    }
  }
  // ---- memory; closed
  const m = await ev(() => __mikdash.ui.map.stats());
  check(`${tag}: its pictures hold at most 1.55 × the view`, m.pixels / m.view <= 1.55, `${(m.pixels / m.view).toFixed(2)} × (${(m.pixels / 1e6).toFixed(1)} million pixels)`);
  await ev(() => { __mikdash.ui.close(); __mikdash.engine.drawing = false; });
  await nap(400);
  const c = await ev(async () => { __spy.raf = 0; __mikdash.ui.map.resetStats(); await new Promise((r) => { setTimeout(r, 1200); }); const s = __mikdash.ui.map.stats(); return { raf: __spy.raf, frames: s.frames, pixels: s.pixels, cap: __mikdash.engine.passingCap }; });
  check(`${tag}: closed, it does nothing and keeps only its small picture`, !c.raf && !c.frames && c.pixels <= 320 * 320 + 1 && !c.cap, `${c.frames} frames, ${c.pixels} pixels`);
  await page.context().close();
}

if (only.has('space')) await space();
if (only.has('perf')) { await perf(390, 844, true, 3); await perf(1366, 768, false, 1); }
console.log(`\n${passes} passed, ${fails} failed${only.has('perf') ? `  (times: processor slowed ${SLOW}×, not a real phone)` : ''}`);
await browser.close(); await server.close();
process.exit(fails ? 1 : 0);
