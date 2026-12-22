#!/usr/bin/env node
// Checks of the interface (dev only; docs/console-design.md "Checks"). Starts its own Vite server and drives the app in a
// headless browser, in play:
//   audit      every view × 6 window sizes × English / Hebrew × light / dark × 100 / 150 % text: contrast, letter and
//              target sizes, names, overflow, things lying on controls (audit.js)
//   behave     the four buttons, keys, Back, search, tap to walk, bird's-eye, the map, tours, moments, languages, levels,
//              modules, focus
// Prints PASS / FAIL; exit 1 on any failure.
//   node src/ui/dev/consoletest.mjs [--only audit,behave] [--sizes 390x844,1366x768] [--quick] [--q low] [--out dir]
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { launchBrowser, GPU_ARGS } from '../../../tools/browser.mjs';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const args = process.argv.slice(2);
const arg = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const q = arg('--q', 'low');
const out = arg('--out', '');
const only = new Set(arg('--only', 'audit,behave').split(','));
const SIZES = arg('--sizes', '360x740,390x844,844x390,768x1024,1366x768,1920x1080').split(',').map((s) => s.split('x').map(Number));
const quick = args.includes('--quick');
if (out) mkdirSync(resolve(out), { recursive: true });

const server = await createServer({ root, logLevel: 'error', configFile: join(root, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const base = server.resolvedUrls.local[0];
const { browser } = await launchBrowser(chromium, { headless: true, args: [...GPU_ARGS, '--enable-unsafe-swiftshader'] });
let fails = 0, passes = 0;
const check = (name, ok, extra = '') => { if (!ok || !name.startsWith('·')) console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  — ${extra}` : ''}`); if (ok) passes++; else fails++; };
const logs = [];

async function boot(name, w, h, touch) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, locale: 'en-US' });
  context.setDefaultTimeout(60000);
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`[${name}] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[${name}] ${e.message}`));
  await page.goto(`${base}?q=${q}`);
  await page.waitForFunction(() => globalThis.__mikdashReady === true, null, { timeout: 280000, polling: 250 });
  return page;
}
const run = (pg, fn, a) => pg.evaluate(fn, a);
const sleep = (pg, ms) => pg.waitForTimeout(ms);
const st = (pg) => run(pg, () => __mikdash.ui.console.state());

// ---------------------------------------------------------------- the audit
/** the views: how to open each one (in the page) */
const VIEWS = {
  welcome: () => { __mikdash.ui.close(); document.querySelector('.mk-tour:not([hidden]) .mk-tour__end')?.click(); return __mikdash.ui.console.welcome(); },
  play: () => { __mikdash.ui.enter(); __mikdash.ui.close(); },
  explore: () => __mikdash.ui.open('explore'),
  now: () => __mikdash.ui.open('now'),
  map: () => __mikdash.ui.open('map'),
  mapcard: () => __mikdash.ui.map?.select?.('mizbeach'),
  more: () => __mikdash.ui.open('more'),
  tours: () => __mikdash.ui.open('tours'),
  places: () => __mikdash.ui.open('places'),
  nearby: () => __mikdash.ui.open('nearby'),
  order: () => __mikdash.ui.open('order'),
  moments: () => __mikdash.ui.open('moments'),
  time: () => __mikdash.ui.open('time'),
  settings: () => __mikdash.ui.open('settings'),
  sound: () => __mikdash.ui.open('listen'),
  learn: () => __mikdash.ui.open('learn'),
  words: () => __mikdash.ui.open('learn', { section: 'words' }),
  help: () => __mikdash.ui.open('help'),
  about: () => __mikdash.ui.open('about'),
  place: () => __mikdash.ui.card('zone:azarah'),
  rite: () => __mikdash.ui.card('event:ketoret-morning'),
  search: () => __mikdash.ui.search('menorah'),
  tour: async () => { __mikdash.settings.set('tourMap', 'small'); await __mikdash.ui.tour('morning'); },
  tourdrone: async () => { __mikdash.settings.set('tourMap', 'small'); __mikdash.settings.set('tourDrone', true); await __mikdash.ui.tour('morning'); __mikdash.settings.set('tourDrone', false); },
  tourmap: () => { document.querySelector('.mk-tmap__size').click(); },
  // (on foot, stopped on the way: the walk's own card shows for a moment before)
  tourwalk: async () => { __mikdash.settings.set('tourMap', 'small'); await __mikdash.ui.tour('morning'); for (let i = 0; i < 80 && document.querySelector('.mk-tour__walk').disabled; i++) await new Promise((r) => { setTimeout(r, 100); }); document.querySelector('.mk-tour__walk').click(); __mikdash.settings.set('tourWay', 'auto'); },
};
async function auditAll(page, w, h, touch) {
  await page.setViewportSize({ width: w, height: h });
  await sleep(page, 500);
  const looks = quick ? [['en', 'light', 100], ['he', 'dark', 150]] : ['en', 'he'].flatMap((l) => ['light', 'dark'].flatMap((th) => [100, 150].map((ts) => [l, th, ts])));
  for (const [lang, theme, ts] of looks) {
    await run(page, async (o) => {
      const ctx = __mikdash;
      ctx.ui.enter(); ctx.ui.close();
      document.querySelector('.mk-tour:not([hidden]) .mk-tour__end')?.click();
      ctx.settings.set('theme', o.theme); ctx.settings.set('textSize', o.ts);
      if (ctx.settings.get('language') !== o.lang) { ctx.ui.setLanguage(o.lang); await new Promise((r) => { setTimeout(r, 900); }); }
    }, { lang, theme, ts });
    let bad = 0;
    for (const [view, open] of Object.entries(VIEWS)) {
      await run(page, open);
      await sleep(page, /^tour(?!s)|^map$/.test(view) ? 1100 : 350);
      // (the map draws itself in small steps: its last one)
      if (view.startsWith('map')) await page.waitForFunction(() => __mikdash.ui.map?.settled, null, { timeout: 20000, polling: 60 }).catch(() => {});
      const list = await run(page, async (o) => (await import('/src/ui/dev/audit.js')).audit(o), { touch });
      check(`· ${w}×${h} ${lang} ${theme} ${ts} % ${view}`, !list.length, `\n        ${list.slice(0, 8).join('\n        ')}${list.length > 8 ? `\n        … ${list.length - 8} more` : ''}`);
      if (list.length) bad++;
      if (out && (list.length || args.includes('--shots'))) await page.screenshot({ path: resolve(out, `${w}x${h}-${lang}-${theme}-${ts}-${view}.png`), timeout: 60000 }).catch(() => {});
    }
    if (!bad) console.log(`PASS  ${w}×${h} ${lang} ${theme} ${ts} %: ${Object.keys(VIEWS).length} views`);
  }
}

// ---------------------------------------------------------------- behaviour
async function behave(page, touch) {
  const tag = touch ? 'phone' : 'desktop';
  const ok = (name, v, extra = '') => check(`${tag}: ${name}`, !!v, v ? '' : extra);
  const press = async (sel) => { if (touch) await page.tap(sel); else await page.click(sel); await sleep(page, 350); };
  // (on a software renderer a frame can take a second: what comes with the frames is waited for, not timed)
  const until = async (fn, a, ms = 60000) => { try { await page.waitForFunction(fn, a, { timeout: ms, polling: 100 }); return true; } catch { return false; } };
  const pos = () => run(page, () => { const p = __mikdash.player.position; return [p.x, p.z]; });
  const reset = () => run(page, () => { __mikdash.ui.enter(); __mikdash.ui.close(); });

  let s = await st(page);
  ok('the first screen opens on arrival', s.welcome);
  ok('it has three doors, two languages and the sound', await run(page, () => document.querySelectorAll('.mk-door').length === 3 && document.querySelectorAll('.mk-welcome .mk-seg button').length === 2 && !!document.querySelector('.mk-welcome__snd')));
  await press('.mk-door:nth-child(2)');
  s = await st(page);
  ok('"Walk freely" enters the scene', !s.welcome && !s.open);
  ok('the walk begins before dawn, on the Mount before the Chel steps', await run(page, () => { const c = __mikdash, z = c.time.zmanim; return c.time.t < z.alot && c.time.t > z.alot - 60; }));
  ok('in play only the place strip and the four buttons are pressable', await run(page, () => {
    const v = [...document.querySelectorAll('#ui-root button, #ui-root a')].filter((b) => b.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !b.closest('.mk-markers'));
    return v.length === 5 && v.filter((b) => b.matches('.mk-bar__b')).length === 4;
  }), await run(page, () => [...document.querySelectorAll('#ui-root button')].filter((b) => b.checkVisibility({ visibilityProperty: true })).map((b) => b.className).join(' | ')));

  for (const id of ['explore', 'now', 'map', 'more']) {
    await press(`.mk-bar__b[data-section="${id}"]`);
    s = await st(page);
    ok(`the ${id} button opens ${id}`, s.open && s.section === id, JSON.stringify(s));
  }
  await press('.mk-bar__b[data-section="more"]');
  ok('the lit button closes its panel', !(await st(page)).open);

  await run(page, () => __mikdash.ui.open('more'));
  await press('[data-open="settings"]');
  ok('a page opens over its tab', (await st(page)).stack.length === 2);
  await press('.mk-panel__head .mk-panel__btn:first-child');
  ok('Back returns to the tab', (await st(page)).section === 'more');
  await run(page, () => __mikdash.ui.open('settings'));
  await sleep(page, 200);
  await page.goBack().catch(() => {});
  await sleep(page, 500);
  ok('the browser\'s Back goes one level up', (await st(page)).section === 'more' && page.url().startsWith(base), JSON.stringify(await st(page)));
  await reset();

  // older section names
  for (const [old, now] of [['here', 'explore'], ['happening', 'now'], ['sound', 'listen'], ['menu', 'more']]) {
    await run(page, (o) => __mikdash.ui.open(o), old);
    ok(`ui.open('${old}') opens ${now}`, (await st(page)).section === now);
  }
  await run(page, () => __mikdash.ui.open('info', { zone: 'mizbeach' }));
  ok("ui.open('info', { zone }) opens the place's card", (await st(page)).view?.id === 'zone:mizbeach');
  await reset();

  // the battery saver
  await run(page, () => __mikdash.ui.open('settings'));
  await sleep(page, 200);
  const saver = () => run(page, () => [!!__mikdash.saver?.active, __mikdash.engine.frameCap]);
  const sv0 = await saver(), flip = () => run(page, () => [...document.querySelectorAll('.mk-panel [role="switch"], .mk-panel input[type="checkbox"]')].find((e) => /Save battery/.test(e.getAttribute('aria-label') || e.closest('label, .mk-set, .mk-row, div')?.textContent || ''))?.click());
  await flip(); await sleep(page, 200);
  const sv1 = await saver();
  await flip(); await sleep(page, 200);
  ok('"Save battery" in Settings turns the saver on and off', !sv0[0] && sv1[0] && sv1[1] === 30 && !(await saver())[0], JSON.stringify([sv0, sv1, await saver()]));
  await run(page, () => __mikdash.ui.close());

  // search
  await run(page, () => __mikdash.ui.search('kohen gadol'));
  await sleep(page, 900);
  ok('search finds the High Priest', (await run(page, () => __mikdash.ui.console.results()?.length || document.querySelectorAll('.mk-sres').length)) > 0);
  await reset();

  // tap the ground to walk there
  await run(page, () => { const c = __mikdash; c.settings.set('travelWay', 'walk'); c.player.teleport({ at: [420, 330.5, 0] }); c.player.setLook(270, -25); c.engine.drawing = true; });
  await sleep(page, 1500);
  await run(page, () => { __mikdash.engine.drawing = false; });
  const vp = page.viewportSize(), p0 = await pos();
  const px = [Math.round(vp.width * 0.55), Math.round(vp.height * 0.62)];
  if (touch) await page.touchscreen.tap(...px); else await page.mouse.click(...px);
  await sleep(page, 700);
  ok('a tap on the ground starts a walk', !!(await run(page, () => __mikdash.ui.console.travel())), JSON.stringify(await run(page, () => __mikdash.player.position)));
  ok('the target is marked on the ground', await run(page, () => { const g = document.querySelector('.mk-goal'); return g && !g.hidden; }));
  await sleep(page, 1200);
  const p1 = await pos();
  ok('the visitor moves', Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 0.3, `${p0} → ${p1}`);
  if (!touch) {
    if (await run(page, () => !!__mikdash.ui.console.travel())) { await page.keyboard.down('KeyS'); await sleep(page, 400); await page.keyboard.up('KeyS'); }
    ok('a movement key takes over from the walk', !(await run(page, () => !!__mikdash.ui.console.travel())));
  } else await run(page, () => __mikdash.player.cancel());

  // drag to look
  await sleep(page, 300);
  const h0 = await run(page, () => __mikdash.player.heading);
  if (!touch) { await page.mouse.move(vp.width * 0.6, vp.height * 0.45); await page.mouse.down(); await page.mouse.move(vp.width * 0.6 + 160, vp.height * 0.45, { steps: 8 }); await page.mouse.up(); await sleep(page, 300); ok('dragging the mouse turns the view, without capturing it', Math.abs((await run(page, () => __mikdash.player.heading)) - h0) > 2 && !(await run(page, () => !!document.pointerLockElement))); }
  s = await st(page);
  if (s.open) await reset();

  // bird's-eye and back to the same spot
  const b0 = await pos();
  await run(page, () => __mikdash.ui.console.birdseye());
  await sleep(page, 600);
  ok('bird\'s-eye rises over the courts', await run(page, () => __mikdash.player.mode === 'fly' && __mikdash.player.position.y > 40));
  await press('.mk-flybar .mk-btn--primary');
  await sleep(page, 700);
  const b1 = await pos();
  ok('"Back to walking" returns to the spot', (await run(page, () => __mikdash.player.mode)) === 'walk' && Math.hypot(b1[0] - b0[0], b1[1] - b0[1]) < 1.5, `${b0} → ${b1}`);

  // a flight ended by the F key leaves no spot to be sent back to
  await run(page, () => __mikdash.ui.console.birdseye());
  await sleep(page, 600);
  await run(page, () => { __mikdash.player.setMode('walk'); __mikdash.player.teleport({ at: [280, 330.5, 5] }); });
  await sleep(page, 400);
  const f0 = await pos();
  await run(page, () => __mikdash.player.setMode('fly'));
  await sleep(page, 200);
  await press('.mk-flybar .mk-btn--primary');
  await sleep(page, 700);
  const f1 = await pos();
  ok('a later landing does not go back to the first spot', Math.hypot(f1[0] - f0[0], f1[1] - f0[1]) < 3, `${f0} → ${f1}`);
  await run(page, ([x, z]) => __mikdash.player.teleport({ at: [x / 0.48, -z / 0.48] }), b0);

  // the map: nearer, a badge, a thing, a place, back
  await run(page, () => { __mikdash.time.pause(true); __mikdash.time.set(__mikdash.time.parse('sunrise+200')); __mikdash.ui.open('map'); });
  const still = async () => { await sleep(page, 250); await page.waitForFunction(() => __mikdash.ui.map?.settled, null, { timeout: 20000, polling: 60 }).catch(() => {}); };
  const spot = (X, Y) => run(page, ([x, y]) => { const r = document.querySelector('.mk-mapv__stage').getBoundingClientRect(), q = __mikdash.ui.map.siteToScreen(x, y); return [r.left + q[0], r.top + q[1]]; }, [X, Y]);
  const tapAt = async ([x, y], twice) => { if (touch) { await page.touchscreen.tap(x, y); if (twice) await page.touchscreen.tap(x, y); } else if (twice) await page.mouse.dblclick(x, y); else await page.mouse.click(x, y); await sleep(page, 500); await still(); };
  const kNow = () => run(page, () => __mikdash.ui.map.view().k), shown = () => run(page, () => document.querySelector('.mk-mapv__presets [aria-pressed="true"]')?.dataset.preset);
  await run(page, () => __mikdash.ui.map.fit('mount'));
  await still();
  ok('the map shows all of it, and says so', (await shown()) === 'mount', await shown());
  ok('few names from afar', (await run(page, () => document.querySelectorAll('.mk-mapname').length)) <= 8);
  let k0 = await kNow();
  await tapAt(await spot(250, 180), true);
  ok('a double tap comes nearer', (await kNow()) > k0 * 1.6, `${k0} → ${await kNow()}`);
  await press('.mk-mapv__presets [data-preset="courts"]');
  await still();
  ok('the switch glides to the courts', (await shown()) === 'courts');
  k0 = await kNow();
  const many = await run(page, () => { const e = [...document.querySelectorAll('.mk-mapbadge:not([hidden])')].find((b) => b.textContent); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + 22, r.top + 22]; });
  if (many) { await tapAt(many); ok('a badge with a count comes nearer, or lists what is on', (await kNow()) > k0 * 1.2 || (await run(page, () => !document.querySelector('.mk-mapcard').hidden)), `${k0} → ${await kNow()}`); }
  await run(page, () => { __mikdash.ui.map.deselect(); __mikdash.ui.map.setView({ cx: 200, cy: 330, k: 5 }); });
  await still();
  await tapAt(await spot(217, 291));
  ok('a tap on a place opens its card on the map', (await run(page, () => __mikdash.ui.map.selected())) === 'kevesh' && await run(page, () => /Walk there/.test(document.querySelector('.mk-mapcard').textContent)), await run(page, () => __mikdash.ui.map.selected()));
  await page.keyboard.press('Escape');
  await sleep(page, 200);
  ok('Esc closes that card, not the map', (await st(page)).section === 'map' && !(await run(page, () => __mikdash.ui.map.selected())));
  await run(page, () => __mikdash.ui.map.setView({ cx: 130, cy: 330, k: 14 }));
  await still();
  await tapAt(await spot(130.3, 323.25));
  ok('a tap on a vessel opens its card', (await st(page)).view?.id === 'el:heichal.menorah', JSON.stringify((await st(page)).view));
  await run(page, () => __mikdash.ui.close());
  ok('closed, the map keeps only its small picture', await run(page, () => __mikdash.ui.map.stats().pixels <= 320 * 320 + 1));
  await reset();

  // a place's card
  await run(page, () => __mikdash.ui.card('zone:azarah'));
  await sleep(page, 300);
  ok('a place\'s card has "Walk there" and "Go now"', await run(page, () => { const x = document.querySelector('.mk-card')?.textContent || ''; return x.includes('Walk there') && x.includes('Go now'); }));
  await run(page, () => [...document.querySelectorAll('.mk-card button')].find((b) => /Go now/.test(b.textContent)).click());
  await sleep(page, 1800);
  ok('"Go now" is there at once', await run(page, () => /azarah|ezrat|mizbeach|slaughter|haulam/.test(__mikdash.zones?.current || __mikdash.ui.console.place().list.at(-1)?.zone || '')), await run(page, () => JSON.stringify(__mikdash.ui.console.place().list.at(-1))));
  await reset();

  // Shift and the side keys: sideways, at a walk; with a forward key it runs
  if (!touch) {
    await run(page, () => { __mikdash.engine.drawing = false; __mikdash.player.teleport({ at: [250, 100] }); __mikdash.player.setLook(0, 0); document.activeElement?.blur?.(); });
    await sleep(page, 400);
    const move = async (...keys) => { const a = await run(page, () => [__mikdash.player.position.x, __mikdash.player.position.z, __mikdash.player.heading, 0]); for (const k of keys) await page.keyboard.down(k); await sleep(page, 1200); const b = await run(page, () => [__mikdash.player.position.x, __mikdash.player.position.z, __mikdash.player.heading]); for (const k of keys) await page.keyboard.up(k); await sleep(page, 250); return { dx: b[0] - a[0], dz: b[1] - a[1], turn: Math.abs(((b[2] - a[2] + 540) % 360) - 180) }; };
    let m = await move('Shift', 'ArrowRight');
    ok('Shift and → step to the right without turning', m.turn < 1 && m.dx > 0.5 && m.dx < 2.6 && Math.abs(m.dz) < 0.2, JSON.stringify(m));
    m = await move('Shift', 'ArrowLeft');
    ok('Shift and ← step to the left', m.turn < 1 && m.dx < -0.5, JSON.stringify(m));
    m = await move('Shift', 'KeyD');
    ok('Shift and D step sideways at a walk', m.dx > 0.5 && m.dx < 2.6, JSON.stringify(m));
    m = await move('ArrowRight');
    ok('without Shift the arrows turn', m.turn > 5 && Math.hypot(m.dx, m.dz) < 0.2, JSON.stringify(m));
    await run(page, () => __mikdash.player.setLook(0, 0));
    m = await move('Shift', 'ArrowUp', 'ArrowRight');
    ok('Shift with both runs at a slant', m.dx > 1.2 && m.dz < -1.2 && m.turn < 1, JSON.stringify(m));
    await run(page, () => { __mikdash.engine.drawing = true; });
  }

  // moments
  await run(page, () => { __mikdash.time.setSpeed(600); __mikdash.ui.moment('incense'); });
  await until(() => __mikdash.time.speed === 1 && Math.abs(__mikdash.time.t - __mikdash.time.resolve('sunrise+64')) < 3, null, 15000);
  ok('a moment runs at the clock\'s own pace', (await run(page, () => __mikdash.time.speed)) === 1);
  ok('a moment sets the hour', await run(page, () => Math.abs(__mikdash.time.t - __mikdash.time.resolve('sunrise+64')) < 3), String(await run(page, () => __mikdash.time.t)));

  // a tour
  await run(page, () => { __mikdash.ui.tour('morning'); });
  await until(() => __mikdash.ui.console.state().tour?.state === 'on');
  s = await st(page);
  ok('a tour starts at its first stop', s.tour?.i === 0 && s.tour.state === 'on', JSON.stringify(s.tour));
  ok('the four buttons make way for it', await run(page, () => getComputedStyle(document.querySelector('.mk-bar')).visibility === 'hidden'));
  const card = () => run(page, () => ({ t: document.querySelector('.mk-tour__t').textContent, h: document.querySelector('.mk-tour__h').checkVisibility() ? document.querySelector('.mk-tour__h').textContent : '', p: document.querySelector('.mk-tour__p').textContent, b: [...document.querySelectorAll('.mk-tour__acts .mk-btn')].filter((b) => b.checkVisibility()).map((b) => b.textContent) }));
  const tourIs = (state, ms) => until((x) => __mikdash.ui.console.state().tour?.state === x, state, ms);
  let c = await card();
  ok('its card says the hour, and when that is today', /^\D.* \(\d{1,2}:\d\d[ap]m today\)$/.test(c.h), c.h);
  ok('its map shows the whole Mount first', (await st(page)).tour.map.mode === 'overview', JSON.stringify((await st(page)).tour.map));
  await run(page, () => { __mikdash.engine.drawing = false; });
  ok('then comes to the place', await until(() => { const m = __mikdash.ui.console.state().tour.map; return m.mode === 'place' && m.still && m.k > 1; }), JSON.stringify((await st(page)).tour.map));
  ok('no more than 60 ms of drawing in a frame', (await st(page)).tour.map.longest < 60, String((await st(page)).tour.map.longest));
  await press('.mk-tmap__size');
  const big = await run(page, () => document.querySelector('.mk-tour__mapbox').getBoundingClientRect().height);
  await press('.mk-tmap__size');
  ok('the map grows and shrinks, and is remembered', big > 1.25 * await run(page, () => document.querySelector('.mk-tour__mapbox').getBoundingClientRect().height) && await run(page, () => __mikdash.settings.get('tourMap')) === 'small');
  await press('.mk-tour__map');
  ok('the map can be put away', await run(page, () => !document.querySelector('.mk-tour__mapbox').checkVisibility()));
  await press('.mk-tour__map');
  // on foot to the next stop
  const w0 = await pos();
  ok('there is a way on foot to the second stop', c.b.includes('Walk there') && await until(() => !document.querySelector('.mk-tour__walk').disabled), c.b.join(' | '));
  await press('.mk-tour__walk');
  ok('"Walk there" sets out', await tourIs('walking'));
  c = await card();
  ok('the card says where to and how far', /^Walking to: ./.test(c.t) && /\d+ m to go/.test(c.p) && c.b.join() === 'Stop here,Faster,Go straight there', JSON.stringify(c));
  await sleep(page, 2500);
  await press('.mk-tour__acts .mk-btn:nth-child(1)');
  ok('"Stop here" stops on the way', await tourIs('stray', 8000), JSON.stringify((await st(page)).tour));
  const w1 = await pos();
  ok('it was a walk, not a jump', Math.hypot(w1[0] - w0[0], w1[1] - w0[1]) > 0.5 && Math.hypot(w1[0] - w0[0], w1[1] - w0[1]) < 30, `${w0} → ${w1}`);
  await press('.mk-tour__acts .mk-btn--primary');
  ok('"Walk on" goes on', await tourIs('walking'));
  for (let i = 0; i < 4; i++) await run(page, () => document.querySelector('.mk-tour__acts .mk-btn:nth-child(2)').click());
  ok('it arrives', await tourIs('on', 90000), JSON.stringify((await st(page)).tour));
  ok('at the stop\'s own hour', await run(page, async () => { const s = (await (await import('/src/tours/index.js')).TOURS.find((x) => x.id === 'morning').load()).default[1]; const { settle } = await import('/src/tours/find.js'); const d = __mikdash.time.t - __mikdash.time.resolve(settle(__mikdash, s).t); return Math.abs(d) < 0.6 ? '' : d; }) === '');
  // the drone: into the air and after the action, held by a look round, on again from there, and down
  const flying = (yes, ms) => until((y) => (__mikdash.player.mode === 'fly' && !!__mikdash.ui.console.tours?.drone?.debug.cur) === y && !+getComputedStyle(document.querySelector('.mk-veil')).opacity, yes, ms);
  await press('.mk-tour__drone');
  ok('"Drone" takes off and finds what to follow', await flying(true), JSON.stringify((await st(page)).tour));
  ok('it is remembered, and the button says so', await run(page, () => __mikdash.settings.get('tourDrone') === true && document.querySelector('.mk-tour__drone').getAttribute('aria-pressed') === 'true'));
  ok('the lens is above the ground and in the open', await run(page, () => { const c = __mikdash.camera.position; return !__mikdash.physics.insideAt(c.x, c.y, c.z); }));
  const z0 = await run(page, () => __mikdash.ui.console.tours.drone.zoom);
  await run(page, () => __mikdash.renderer.domElement.dispatchEvent(new WheelEvent('wheel', { deltaY: -200, cancelable: true })));
  ok('the wheel brings it nearer', await run(page, () => __mikdash.ui.console.tours.drone.zoom) < z0);
  await run(page, () => __mikdash.bus.emit('player:intent', { kind: 'look' }));
  ok('a look round holds it where it is', await tourIs('held', 4000) && await run(page, () => __mikdash.player.mode === 'fly' && !__mikdash.ui.console.tours.drone.running));
  await press('.mk-tour__acts .mk-btn:nth-child(2)');
  ok('"Go on" takes it up again', await tourIs('on', 8000) && await flying(true) && (await st(page)).tour.i === 1);
  await press('.mk-tour__drone');
  ok('pressed again it sets the visitor down at the stop', await flying(false) && await run(page, () => __mikdash.player.mode === 'walk' && __mikdash.settings.get('tourDrone') === false && Math.abs(__mikdash.camera.fov - __mikdash.settings.get('fov')) < 0.1), await run(page, () => `${__mikdash.player.mode} ${__mikdash.camera.fov}`));
  await run(page, () => { __mikdash.engine.drawing = true; __mikdash.settings.set('tourWay', 'auto'); });
  await press('.mk-tour__acts .mk-btn:nth-child(1)');
  await tourIs('on');
  ok('Back goes back', (await st(page)).tour?.i === 0);
  await press('.mk-tour__acts .mk-btn--primary');
  await sleep(page, 200);
  await tourIs('on');
  ok('Next goes to the second stop', (await st(page)).tour?.i === 1);
  await press('.mk-tour__acts .mk-btn:nth-child(2)');
  ok('Pause holds it', (await st(page)).tour?.state === 'paused');
  await run(page, () => __mikdash.bus.emit('player:intent', { kind: 'look' }));
  await press('.mk-tour__acts .mk-btn:nth-child(2)');
  await sleep(page, 900);
  ok('Go on resumes it', (await st(page)).tour?.state === 'on', JSON.stringify((await st(page)).tour));
  await run(page, () => __mikdash.ui.setLanguage('he'));
  await sleep(page, 1500);
  await tourIs('on');
  s = await st(page);
  ok('a change of language in a tour stays at its stop', s.tour?.i === 1 && await run(page, () => document.documentElement.dir === 'rtl' && /[א-ת]/.test(document.querySelector('.mk-tour__p').textContent)), JSON.stringify(s.tour));
  await run(page, () => __mikdash.ui.setLanguage('en'));
  await sleep(page, 3000);
  // Next twice in a moment, at the end: the veil does not stay
  for (let i = 0; i < 40 && (await st(page)).tour?.state !== 'end'; i++) await run(page, () => { const b = document.querySelector('.mk-tour__acts .mk-btn--primary'); b.click(); });
  await sleep(page, 1200);
  ok('hurried to its end, the tour leaves the view clear', (await st(page)).tour?.state === 'end' && await run(page, () => +getComputedStyle(document.querySelector('.mk-veil')).opacity < 0.05), JSON.stringify((await st(page)).tour));
  await press('.mk-tour__end');
  ok('End leaves the tour', !(await st(page)).tour);
  const day = await run(page, () => __mikdash.time.dateString);
  await run(page, () => { __mikdash.time.setDate('2026-11-07'); }); // a Shabbat: the tour of a weekday moves on to one
  await run(page, () => { __mikdash.ui.tour('morning'); });
  await tourIs('on');
  ok('a tour goes to a day of its own kind', await run(page, () => __mikdash.time.dayType) === 'weekday', await run(page, () => __mikdash.time.dateString));
  for (let i = 0; i < 40 && (await st(page)).tour?.state !== 'end'; i++) await run(page, () => { document.querySelector('.mk-tour__next').click(); });
  ok('its end offers the way back to the day before it', (await card()).b.includes('Back to the day you came from'), (await card()).b.join(' | '));
  await run(page, () => [...document.querySelectorAll('.mk-tour__acts .mk-btn')].find((b) => /Back to the day/.test(b.textContent)).click());
  await until(() => __mikdash.time.dateString === '2026-11-07', null, 15000);
  ok('and goes there', await run(page, () => __mikdash.time.dateString) === '2026-11-07' && !(await st(page)).tour, await run(page, () => __mikdash.time.dateString));
  await run(page, (d) => { __mikdash.time.setDate(d); }, day);

  // reading level
  await run(page, () => { __mikdash.ui.open('settings'); __mikdash.ui.setLevel('scholar'); });
  await sleep(page, 900);
  ok('Scholar mounts again with the same page open', (await st(page)).section === 'settings');
  await run(page, () => __mikdash.ui.card('event:ketoret-morning'));
  await sleep(page, 300);
  ok('Scholar shows the confidence badge', await run(page, () => !!document.querySelector('.mk-card .mk-badge')));
  await run(page, () => __mikdash.ui.setLevel('simple'));
  await sleep(page, 900);
  ok('Simple shows none', await run(page, () => !document.querySelector('.mk-card .mk-badge')));
  await reset();

  // modules
  const mod = await run(page, async () => {
    const ui = __mikdash.ui, wait = (ms) => new Promise((r) => { setTimeout(r, ms); }), has = (x) => !!document.querySelector(`[data-demo="${x}"]`), o = {};
    const { registerDemo } = await import('/src/ui/dev/demo-module.js');
    const { off } = registerDemo(ui);
    o.section = ui.open('demo') && has('section');
    ui.open('listen'); await wait(100); o.listen = has('listen');
    ui.card('event:ketoret-morning'); await wait(100); o.action = !!document.querySelector('[data-act="module-demo-act"]');
    ui.search('zzyzx'); for (let i = 0; i < 80 && (o.found = document.querySelectorAll('.mk-sres').length) < 2; i++) await wait(100);
    off(); ui.close();
    o.gone = !ui.open('demo');
    ui.close();
    return o;
  });
  ok('a module\'s section, sound block, card action, search document and command appear, and go with it', mod.section && mod.listen && mod.action && mod.found >= 2 && mod.gone, JSON.stringify(mod));

  if (!touch) {
    // the keyboard alone
    await page.keyboard.press('Escape');
    await sleep(page, 300);
    ok('Esc opens the panel', (await st(page)).open);
    ok('focus is inside it', await run(page, () => document.querySelector('.mk-panel').contains(document.activeElement)));
    await page.keyboard.press('Escape');
    await sleep(page, 300);
    ok('Esc closes it', !(await st(page)).open);
    await run(page, () => document.activeElement?.blur());
    const seen = [];
    for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); seen.push(await run(page, () => document.activeElement?.dataset?.section || (document.activeElement?.closest('.mk-place') ? 'place' : document.activeElement?.className || ''))); }
    ok('Tab reaches the place strip and the four buttons', ['explore', 'now', 'map', 'more'].every((x) => seen.includes(x)) && seen.includes('place'), seen.join(', '));
    await run(page, () => document.activeElement?.blur());
    for (const [k, id] of [['i', 'explore'], ['n', 'now'], ['m', 'map'], ['t', 'time'], ['g', 'settings'], ['?', 'help']]) {
      await page.keyboard.press(k);
      await sleep(page, 250);
      ok(`${k} opens ${id}`, (await st(page)).section === id, JSON.stringify(await st(page)));
      await reset();
      await run(page, () => document.activeElement?.blur());
    }
    await page.keyboard.press('/');
    await sleep(page, 300);
    ok('/ opens the search, ready to type', await run(page, () => document.activeElement?.matches('.mk-search__input')));
    await reset();
  } else {
    // the sheet's handle
    await run(page, () => __mikdash.ui.open('explore'));
    await sleep(page, 400);
    const g = await run(page, () => { const r = document.querySelector('.mk-panel__grab').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    const cdp = await page.context().newCDPSession(page);
    const drag = async (from, to) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from[0], y: from[1] }] }); for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from[0], y: from[1] + ((to - from[1]) * i) / 6 }] }); await sleep(page, 30); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(page, 500); };
    await drag(g, 60);
    ok('the handle drags the sheet to full height', (await st(page)).detent === 'full', JSON.stringify(await st(page)));
    const g2 = await run(page, () => { const r = document.querySelector('.mk-panel__grab').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await drag(g2, vp.height - 90);
    ok('and down to close it', !(await st(page)).open, JSON.stringify(await st(page)));
  }
}

try {
  if (only.has('behave')) {
    let page = await boot('desktop', 1366, 768, false);
    await run(page, () => { __mikdash.engine.drawing = false; });
    await behave(page, false);
    await page.context().close();
    page = await boot('phone', 390, 844, true);
    await run(page, () => { __mikdash.engine.drawing = false; });
    await behave(page, true);
    await page.context().close();
  }
  if (only.has('audit')) {
    for (const touch of [true, false]) {
      const sizes = SIZES.filter(([w, h]) => touch === (Math.min(w, h) < 760 || w === 768 || h === 768 && w < 1100));
      if (!sizes.length) continue;
      const page = await boot(touch ? 'touch' : 'mouse', ...sizes[0], touch);
      await run(page, () => { __mikdash.engine.drawing = false; });
      for (const [w, h] of sizes) await auditAll(page, w, h, touch);
      await page.context().close();
    }
  }
} catch (e) { check('the run', false, e.stack); }
check('no errors in the console', !logs.length, [...new Set(logs)].slice(0, 12).join('\n        '));
console.log(`${passes} passed, ${fails} failed`);
await browser.close();
await server.close();
process.exit(fails ? 1 : 0);
