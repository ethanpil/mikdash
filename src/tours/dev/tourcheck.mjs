// Checks the guided tours' data, and, with a browser, what each stop really shows.
//
//   node src/tours/dev/tourcheck.mjs [tour id …]            the data, and every action on its real clock (a minute, no browser)
//       --data         the data alone (a second)
//       --world FILE   the walls count too in what hides the acting man (viewfind.mjs says how the file is made)
//   node src/tours/dev/tourcheck.mjs --live [tour id …]     and every stop visited in the running app
//       --sheet DIR    a picture of each stop and one contact sheet per tour (DIR/<tour>.jpg)
//       --stops 3,7    only these stops (counted from 1); or by tour: `--live morning:3,7 night:1`
//       --q low|medium|high|ultra   (default low)    --size 480x270    --lang he   the sheet's captions in Hebrew
//       --from 2027-06-20   the kinds of day are looked for from this date on (default 2 November 2026; without --live also
//                           20 June 2027, or several: --from 2026-11-02,2026-12-15)
//       --quick        no action check (see below)
//       --at "event=… t=… at=X,Y,Z look=X,Y,Z day=…"   one trial view instead of a tour (with --sheet)
//   node src/tours/dev/tourcheck.mjs --serve [port]         boots the app once and keeps it: --live runs started meanwhile
//                                                           use it (they read the tours' files anew, no reload)
//
// The actions (stage.mjs runs the simulation in Node, on a winter and a summer date): each `act` begins at least 2 s after
// the stop's minute and within its stay, or the right minute is printed; the man who acts fills a third to three fifths of
// the picture's height, is not seen from behind, and his hands are in the picture with nobody before them. A stop that
// shows many at once (a ring, a row, a crowd) says `wide: true` and is spared the size.
//
// The data: both languages, every source a reference with a number (a note when it has no link), known events that run on
// that kind of day at that minute, a place for every stop, inside the walls or where an event stands, no sharp steps.
// Live: the stop's own path through the engine (tours.placeAt), then: a floor under the feet, something farther than 2 m
// in front of the eye, a way on foot from the last stop, and how many of the event's people the view shows.
//
// A stop whose text names an action must arrive before it begins and stay until it is seen. Such a stop says what:
//   act: 'pose:throw'  a figure in view takes this pose      'cue:gevini'  this sound, or the caption with this id
//        'door:<id>'   this movable (gate, curtain, lamp) moves
// and live the clock is let run from the stop's `t`: the action has to begin within `stay` seconds and may not be over
// or under way on arrival. The sheet then shows three pictures: on arrival, in the action, at the end of the stay.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOURS } from '../index.js';
import { EVENTS, eventsFor } from '../../data/schedule.js';
import { SITE } from '../../data/site.js';
import { ZONE_CONTENT } from '../../data/zones-content.js';
import { createTime } from '../../time/index.js';
import { parseCitation } from '../../ui/sources.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const args = process.argv.slice(2);
const VALUED = new Set(['--sheet', '--stops', '--q', '--size', '--lang', '--at', '--port', '--from', '--world']);
const opt = {}, ids = [], picked = new Map(); // picked: tour id → '3,7'
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (VALUED.has(a)) opt[a.slice(2)] = args[++i];
  else if (a === '--serve') { opt.serve = true; if (/^\d+$/.test(args[i + 1] || '')) opt.port = args[++i]; } else if (a.startsWith('--')) opt[a.slice(2)] = true;
  else { const [id, n] = a.split(':'); ids.push(id); if (n) picked.set(id, n); }
}
const PORT = +(opt.port || 9333);
const FPS_READ = { words: 2.3, look: 4, min: 9 }; // the reading time of a stop, as tours/engine.js counts it

// ---------------------------------------------------------------- days and hours
const BASIC = ['weekday', 'friday', 'shabbat'];
const DAY = 864e5;
const plus = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const times = new Map();
/** the clock on the next plain day of a kind ('weekday', 'friday', 'shabbat', else an occasion of the calendar), or null */
const FROM = (opt.from || '2026-11-02').split(',')[0];
function clockOf(kind, from = FROM) {
  if (times.has(kind)) return times.get(kind);
  const time = createTime(null, { date: from });
  let ok = false;
  if (BASIC.includes(kind)) {
    for (let i = 0; i < 40 && !ok; i++) { time.setDate(plus(from, i)); ok = time.dayType === kind && !time.occasions.length; }
  } else {
    // (as the tours do, src/tours/days.js: a festival in a year when it does not fall on Shabbat)
    const d = time.occasions.includes(kind) && time.dayType !== 'shabbat' ? from : time.nextOccasion?.(kind, undefined, { notShabbat: true });
    if (d) ok = time.setDate(d);
  }
  times.set(kind, ok ? time : null);
  return times.get(kind);
}
const inWindow = (t, a, b) => { const w = (x) => ((x % 1440) + 1440) % 1440; return w(t - a) <= w(b - a); };
const boxOf = (l) => SITE.elements[l?.el]?.box || null;
const pt = (l) => {
  if (Array.isArray(l)) return l.length >= 2 && l.every(Number.isFinite) ? l : null;
  const b = boxOf(l);
  return b ? [0, 1, 2].map((k) => b.min[k] + (b.max[k] - b.min[k]) * (l.f?.[k] ?? 0.5)) : null;
};

// ---------------------------------------------------------------- the data
const errors = [], notes = [];
const words = (s) => String(s || '').trim().split(/\s+/).length;
const seconds = (s) => Math.max(FPS_READ.min, s.stay || 0, words(s.text?.en) / FPS_READ.words + FPS_READ.look);
const HE = /[\u05d0-\u05ea]/;

function checkText(at, o, what, lim) {
  for (const l of ['en', 'he']) {
    const s = o?.[l];
    if (typeof s !== 'string' || !s.trim()) { errors.push(`${at}: no ${what}.${l}`); continue; }
    if (l === 'he' && (!HE.test(s) || /[A-Za-z]{2,}/.test(s))) errors.push(`${at}: ${what}.he is not Hebrew`);
    if (l === 'en' && HE.test(s)) errors.push(`${at}: ${what}.en holds Hebrew letters`);
    if (/\s{2,}|^\s|\s$/.test(s)) errors.push(`${at}: ${what}.${l} has stray spaces`);
    if (s.length > lim) notes.push(`${at}: ${what}.${l} is long (${s.length} letters)`);
    if (what === 'text' && !/[.!?״”:]$/.test(s)) errors.push(`${at}: ${what}.${l} does not end a sentence`);
  }
}
async function checkTour(def) {
  const at0 = def.id;
  checkText(at0, def.title, 'title', 60);
  checkText(at0, def.lead, 'lead', 180);
  if (!['day', 'special', 'topic'].includes(def.group)) errors.push(`${at0}: group "${def.group}"`);
  let stops;
  try { stops = (await def.load()).default; } catch (e) { errors.push(`${at0}: does not load: ${e.message}`); return []; }
  if (!Array.isArray(stops) || !stops.length) { errors.push(`${at0}: no stops`); return []; }
  if (def.stops !== stops.length) errors.push(`${at0}: index says ${def.stops} stops, the file has ${stops.length}`);
  const mins = Math.max(1, Math.round(stops.reduce((n, s) => n + seconds(s), 0) / 60));
  if (def.minutes !== mins) errors.push(`${at0}: index says ${def.minutes} minutes, reading takes ${mins}`);
  if (def.cover != null && !stops[def.cover]) errors.push(`${at0}: cover ${def.cover} is no stop`);
  let last = null;
  stops.forEach((s, i) => {
    const at = `${at0} ${i + 1} (${s.title?.en || '?'})`;
    checkText(at, s.title, 'title', 48);
    checkText(at, s.text, 'text', 430);
    if (s.when) checkText(at, s.when, 'when', 60);
    if (s.act && !/^(pose|cue|door):[\w.~-]+$/.test(s.act)) errors.push(`${at}: act "${s.act}"`);
    if (s.act && !(s.stay >= 6)) errors.push(`${at}: names an action but has no stay`);
    if (!s.act && s.stay) notes.push(`${at}: a stay without an act: nothing checks what it waits for`);
    if (s.find && !(s.find.in && (s.find.pose || s.find.cue || s.find.moment)) && s.find.sky !== 'moon' && !(s.find.event && Number.isFinite(s.find.min))) errors.push(`${at}: find ${JSON.stringify(s.find)}`);
    if (!Array.isArray(s.sources) || !s.sources.length) errors.push(`${at}: no source`);
    for (const r of s.sources || []) {
      if (typeof r !== 'string' || !/\d/.test(r)) errors.push(`${at}: source "${r}" names no place in its book`);
      else if (!parseCitation(r).url && !/^(Yerushalmi|Tosefta)\b/.test(r)) errors.push(`${at}: source "${r}" is not understood`);
    }
    const kind = s.day || def.day || 'weekday', time = clockOf(kind);
    if (!time) { errors.push(`${at}: no day of the kind "${kind}" in the calendar`); return; }
    const t = time.resolve(s.t);
    if (!Number.isFinite(t)) { errors.push(`${at}: hour "${s.t}"`); return; }
    // the hours run on through the day (after midnight and the next day begin again)
    const key = (t < time.zmanim.alot - 120 && last && last.t > 900 ? t + 1440 : t);
    if (last && last.kind === kind && key < last.t - 0.01 && !(last.t > time.zmanim.sunset && t < time.zmanim.sunrise)) notes.push(`${at}: earlier than the stop before it (${time.format(t)} after ${time.format(last.t)})`);
    last = { kind, t: key };
    let ev = null;
    if (s.event) {
      const any = EVENTS.find((e) => e.id === s.event);
      ev = eventsFor(kind === 'friday' || kind === 'shabbat' ? kind : time.dayType, time).find((e) => e.id === s.event);
      if (!any) errors.push(`${at}: unknown event "${s.event}"`);
      else if (!ev) { if (any.dayTypes?.includes('occasional')) notes.push(`${at}: "${s.event}" is an occasional event, never on the clock`); else errors.push(`${at}: "${s.event}" does not happen on a ${kind}`); ev = any; } else {
        const a = time.resolve(ev.when.start), b = time.resolve(ev.when.end);
        if (!inWindow(t, a - 0.2, b)) errors.push(`${at}: "${s.event}" runs ${time.format(a)} to ${time.format(b)}, the stop is at ${time.format(t)}`);
      }
    }
    const from = s.at ? pt(s.at) : pt(ev?.view?.at) || (ev && ZONE_CONTENT[ev.zone]?.stand);
    if (!from) errors.push(`${at}: nowhere to stand (no at, no event view)`);
    else if (!s.event && !(from[0] >= -60 && from[0] <= 560 && from[1] >= -60 && from[1] <= 560)) notes.push(`${at}: stands outside the Mount`);
    if (s.look && !pt(s.look)) errors.push(`${at}: look ${JSON.stringify(s.look)}`);
    if (!s.look && s.heading == null && !ev && !s.find?.sky) errors.push(`${at}: nothing to look at (no look, heading or event)`);
    const to = s.look && pt(s.look);
    if (to && from && Math.hypot(to[0] - from[0], to[1] - from[1]) < 1) errors.push(`${at}: looks at its own feet`);
  });
  return stops;
}

// ---------------------------------------------------------------- the actions, in Node
// (of many in the same action the one the picture shows best)
const worth = (v) => (v.seen ? 9 : 0) + v.hands * 2 - Math.max(0, 0.35 - v.share) * 12 - Math.max(0, v.side - 100) / 15;
const DOORS = Object.keys(SITE.elements).filter((id) => /\.(gate|door)[.-]|\.door$/.test(id) && SITE.elements[id].box);
const LEAD = 5; // seconds a stop should arrive before its action
async function stage(list) {
  const { openStage, begins, eyeOf, sight, doing, clockName } = await import('./stage.mjs');
  const wall = opt.world ? ((W) => (a, b) => W.hits(a, b))((await import('./viewfind.mjs')).openWorld(opt.world)) : null;
  for (const from of opt.from ? opt.from.split(',') : [FROM, '2027-06-20']) {
    const X = await openStage(from), T = X.ctx.time;
    for (const { def, stops } of list) {
      const pick = picked.get(def.id) || opt.stops, only = pick ? new Set(pick.split(',').map((n) => +n - 1)) : null;
      for (let i = 0; i < stops.length; i++) {
        const s0 = stops[i], at = `${def.id} ${i + 1} (${s0.title?.en}) on ${from}`;
        if (!s0.act || (only && !only.has(i))) continue;
        if (!(await X.toKind(s0.day || def.day || 'weekday'))) continue;
        const s = X.settle(s0), t = T.resolve(s.t), ev = s.event && EVENTS.find((e) => e.id === s.event);
        if (s0.find && !s.found) { if (s0.find.maybe) notes.push(`${at}: nobody for it`); else errors.push(`${at}: find ${JSON.stringify(s0.find)} finds nothing`); continue; }
        const place = s.at ? pt(s.at) : pt(ev?.view?.at) || ZONE_CONTENT[ev?.zone]?.stand;
        if (!place) continue;
        let look = s.look ? pt(s.look) : null;
        if (!look && s.heading == null) { const q = ev?.pos || place; look = [q[0], q[1], (q[2] ?? place[2]) + 2.6]; }
        const E = eyeOf({ at: place, look, heading: s.heading, pitch: s.pitch });
        // the walls have their openings, not the leaves in them: whoever stands in a closed doorway sees a door
        for (const id of DOORS) { const { min, max } = SITE.elements[id].box; if (place[0] > min[0] && place[0] < max[0] && place[1] > min[1] && place[1] < max[1] && place[2] > min[2] - 1 && place[2] < max[2]) { X.at(t); if ((X.door(id) ?? 1) < 0.6) errors.push(`${at}: he stands in the closed doorway of ${id}`); } }
        let b = begins(X, s.act, t, E, s.stay);
        if (b.t0 == null || b.after < 2) {
          const c = begins(X, s.act, t - 1.5, E, 240);
          errors.push(`${at}: ${s.act} ${b.t0 == null ? `does not begin within ${s.stay} s` : `begins ${b.after.toFixed(1)} s after arrival`}${c.t0 != null ? `; it begins at ${clockName(X, c.t0)}: arrive at ${clockName(X, c.t0 - LEAD / 60)}` : `${b.why ? ` (${b.why})` : ''}; not in the four minutes around either`}`);
          if (c.t0 == null) continue;
          b = { ...c, after: c.after - 90 };
        }
        let line = `${def.id} ${i + 1}`.padEnd(16) + `${from}  ${T.format(b.t0)}  ${s.act} +${b.after.toFixed(1)} s`;
        if (b.who) {
          X.at(b.t0 + Math.min(1.8, b.len * 0.6) / 60);
          const F = X.figures(), men = doing(X, E, s.act.slice(5)).map((f) => ({ f, v: sight(X, E, f, F, wall) })).sort((p, q) => worth(q.v) - worth(p.v));
          const m = men[0];
          if (!m) continue;
          const v = m.v;
          line += `  ${m.f.owner}/${m.f.pool}#${m.f.i} ${m.f.prop ? m.f.prop.name : 'bare hands'}  ${Math.round(v.share * 100)} % high, ${v.dist} m, side ${v.side}, hands ${v.hands}${v.why ? ` (${v.why})` : ''}`;
          const bad = [];
          if (!v.seen) bad.push(`he is not seen${v.why ? `: ${v.why}` : ''}`);
          else {
            if (!s.wide && v.share < 0.33 && v.dist > 3) /* (nearer: he bends, or is a lamb) */ bad.push(`he fills only ${Math.round(v.share * 100)} % of the height`);
            if (!s.wide && v.share > 0.68) bad.push(`he fills ${Math.round(v.share * 100)} % of the height`);
            if (v.side > 125) bad.push('he is seen from behind');
            if (!v.hands && !m.f.animal) bad.push(`his hands are not seen: ${v.why}`);
          }
          if (bad.length) errors.push(`${at}: ${bad.join(', ')}`);
        }
        if (opt.verbose || opt.list) console.log(line);
      }
    }
    await X.close();
  }
}

// ---------------------------------------------------------------- the app
async function boot() {
  const [{ chromium }, { createServer }, { launchBrowser, GPU_ARGS }] = await Promise.all([import('playwright-core'), import('vite'), import('../../../tools/browser.mjs')]);
  const srv = await createServer({ root, logLevel: 'error', configFile: path.join(root, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
  await srv.listen();
  const [w, h] = (opt.size || '480x270').split('x').map(Number);
  const { browser } = await launchBrowser(chromium, { args: [...GPU_ARGS, '--enable-unsafe-swiftshader', ...(opt.serve ? [`--remote-debugging-port=${PORT}`] : [])] });
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => console.error('page error', e.message));
  await page.goto(`${srv.resolvedUrls.local[0]}?q=${opt.q || 'low'}`);
  await page.waitForFunction(() => globalThis.__mikdashReady === true, null, { timeout: 280000 });
  await page.addStyleTag({ content: '#ui-root, .mk-vignette, .mk-veiltxt, .mk-veil { visibility: hidden !important; }' });
  await page.evaluate(() => globalThis.__mikdash.ui.enter());
  return { page, close: async () => { await browser.close(); await srv.close(); } };
}
async function attach() {
  try { await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(800) }); } catch { return null; }
  const { chromium } = await import('playwright-core');
  const b = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const page = b.contexts()[0].pages().find((p) => /127\.0\.0\.1/.test(p.url()));
  if (!page) return null;
  if (opt.size) { const [w, h] = opt.size.split('x').map(Number); await page.setViewportSize({ width: w, height: h }); }
  return { page, close: () => b.close() };
}

/** (in the page) go to a stop as the engine does and report what is there */
async function visit({ stop: raw, kind, prev, frames, from }) {
  const ctx = globalThis.__mikdash, T = ctx.time, tours = ctx.ui.console.tours;
  const { figuresOf, seen } = await import('/src/sim/lib/watch.js');
  const { addDays, formatDate } = await import('/src/time/zmanim.js');
  const { settle } = await import(`/src/tours/find.js?t=${Date.now()}`);
  const basic = ['weekday', 'friday', 'shabbat'].includes(kind);
  const is = () => (basic ? T.dayType === kind && !T.occasions.length : T.occasions.includes(kind) && T.dayType !== 'shabbat');
  if (from) T.setDate(from);
  if (!is()) {
    if (basic) { let d = T.date; for (let i = 0; i < 40 && !is(); i++) { d = addDays(d, 1); T.setDate(formatDate(d)); } } else { const d = T.nextOccasion(kind, undefined, { notShabbat: true }); if (d) T.setDate(d); }
  }
  T.pause(false); T.setSpeed(1);
  const stop = { ...settle(ctx, raw), find: null };
  await tours.placeAt(stop);
  T.pause(true);
  // (a new date's plans are made in slices, a few a frame: on a software renderer that takes many seconds)
  ctx.engine.drawing = false;
  for (let i = 0; i < 1500 && ctx.schedule.runtime.plans && !ctx.schedule.runtime.plans.done; i++) await new Promise((r) => { requestAnimationFrame(() => r()); });
  ctx.engine.drawing = true;
  const tStop = T.resolve(stop.t);
  T.set(tStop); // (the seconds of the fade given back: the check starts at the stop's own minute)
  const t0 = performance.now();
  await new Promise((r) => { let n = 0; const f = () => (++n >= frames && performance.now() - t0 > 900 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  const A = 0.48, p = ctx.player.position, h = ctx.player.heading, pitch = ctx.player.pitch;
  const feet = p.clone(), eye = ctx.camera.position;
  const V = p.constructor, dir = new V();
  ctx.camera.getWorldDirection(dir);
  const hit = ctx.physics.raycast(eye.clone(), dir.clone(), 60);
  const R = ctx.schedule.runtime;
  const mine = [], all = [];
  for (const e of R?.entries || []) {
    const f = figuresOf(e, feet, 45);
    all.push(...f);
    if (stop.event && e.events.some((x) => (x.id || x) === stop.event)) mine.push(...f);
  }
  const deg = (x) => Math.round(x * 10) / 10;
  const look = (figs) => { const s = seen(ctx, feet, h, figs, pitch); return { n: s.n, of: figs.length, frac: Math.round(s.frac * 100), why: s.why }; };
  let walk = null;
  const want = stop.at || null;
  if (prev && ctx.nav?.findPath) {
    const path = ctx.nav.findPath(new V(prev[0] * A, prev[2] * A, -prev[1] * A), p.clone());
    if (path) { walk = 0; for (let i = 1; i < path.length; i++) walk += path[i].distanceTo(path[i - 1]); walk = Math.round(walk); }
  }
  const at = [p.x / A, -p.z / A, p.y / A].map(deg);
  return { at, off: want ? deg(Math.hypot(at[0] - want[0], at[1] - want[1])) : 0, dz: want && Number.isFinite(want[2]) ? deg(at[2] - want[2]) : 0,
    heading: deg(h), pitch: deg(pitch), ahead: hit ? deg(hit.distance) : null, event: look(mine), people: look(all), walk, clock: T.format(), date: T.dateString,
    t: tStop, waits: raw.find ? !!stop.found : null, active: (ctx.schedule.active(T.t) || []).some((e) => e.id === stop.event) };
}

/** (in the page) let the clock run through the stay: when does the action begin? → { t, had, seen } */
async function action({ stop, t }) {
  const ctx = globalThis.__mikdash, T = ctx.time, R = ctx.schedule.runtime, [, how, what] = stop.act.match(/^(\w+):(.*)$/);
  const A = 0.48, eye = ctx.player.position, h = ctx.player.heading * Math.PI / 180;
  const inView = (p) => { const dx = p.x - eye.x, dz = p.z - eye.z, d = Math.hypot(dx, dz); return d < 25 && (d < 2 || (dx * Math.sin(h) - dz * Math.cos(h)) / d > 0.55); };
  // (the same act at another beast's height counts: find.js samePose)
  const same = (pose) => pose === what || /^(semichah|slaughter|hold_legs)$/.test(what) && !!pose?.startsWith(`${what}_`);
  const doing = () => {
    const s = new Set();
    for (const e of R.entries) {
      e.nextAt = 0;
      if (!e.relevant) continue;
      e.pools.forEach((pool, p) => pool.slots.forEach((f, i) => { f._dueAt = 0; if (f.want && f.placed && same(f._pose) && inView(f.pos)) s.add(`${e.id}/${p}.${i}`); }));
      e.crowds.forEach((c, i) => { if (c.want && same(c._pose || c.poseName || c.crowd?.poseName) && (!c.pos || inView(c.pos))) s.add(`${e.id}/crowd${i}`); });
    }
    return s;
  };
  const door = () => { const u = (ctx.movables.get(`door:${what}`) || ctx.movables.get(what))?.userData; const v = u && (u.openAmount ?? u.lit ?? u.raised ?? u.amount); return v == null ? null : +v; };
  const au = ctx.audio, was = {}, heard = [];
  let off = null, first = null, d0 = null, had = null;
  const hear = (id) => heard.push([id, T.t]);
  if (how === 'cue') {
    if (au) for (const k of ['cue', 'tekiahSet', 'libation']) if (typeof au[k] === 'function') { was[k] = au[k]; au[k] = (id) => { hear(k === 'cue' ? id : k); return null; }; }
    off = ctx.bus.on('caption', (e) => e?.id && hear(e.id));
  }
  const frame = () => new Promise((r) => { requestAnimationFrame(() => r()); });
  ctx.engine.drawing = false;
  try {
    T.set(t); for (let i = 0; i < 4; i++) await frame();
    if (how === 'pose') had = doing(); else if (how === 'door') { d0 = door(); if (d0 == null) return { t: null, why: 'no such movable' }; }
    heard.length = 0;
    T.pause(false); T.setSpeed(6);
    const end = (stop.stay + 4) / 60, t0 = performance.now();
    while (T.t - t < end && first == null && performance.now() - t0 < 60000) {
      await frame();
      if (how === 'pose') { for (const id of doing()) if (!had.has(id)) { first = T.t; break; } } else if (how === 'door') { if (Math.abs(door() - d0) > 0.01) first = T.t; } else { const e = heard.find((x) => x[0] === what); if (e) first = e[1]; }
    }
  } finally {
    T.pause(true); T.setSpeed(1); ctx.engine.drawing = true; off?.();
    for (const k of Object.keys(was)) au[k] = was[k];
  }
  return { t: first, after: first == null ? null : (first - t) * 60, had: had?.size || 0, d0, heard: heard.map((x) => `${x[0]} +${((x[1] - t) * 60).toFixed(1)}`) };
}
/** (in the page) the same place at another minute */
async function moment(t) {
  const T = globalThis.__mikdash.time;
  T.pause(true); T.set(t);
  await new Promise((r) => { let n = 0; const t0 = performance.now(), f = () => (++n >= 6 && performance.now() - t0 > 600 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
}

async function live(list) {
  const app = (await attach()) || (await boot());
  const dir = opt.sheet && path.resolve(opt.sheet);
  if (dir) fs.mkdirSync(dir, { recursive: true });
  let from = FROM;
  for (const { def, stops } of list) {
    const pick = picked.get(def.id) || opt.stops, only = pick ? new Set(pick.split(',').map((n) => +n - 1)) : null;
    const shots = [];
    let prev = null;
    console.log(`\n${def.id}`);
    for (let i = 0; i < stops.length; i++) {
      if (only && !only.has(i)) continue;
      const s = stops[i], kind = s.day || def.day || 'weekday';
      const r = await app.page.evaluate(visit, { stop: s, kind, prev, frames: opt.sheet ? 14 : 4, from });
      from = null;
      prev = r.at;
      const at = `${def.id} ${i + 1} (${s.title.en})`;
      if (r.off > 6 || Math.abs(r.dz) > 1.2) errors.push(`${at}: stands at ${r.at.join(', ')}, not where it says`);
      if (r.ahead != null && r.ahead < 2) errors.push(`${at}: something ${r.ahead} m in front of the eye`);
      if (s.event && r.event.of && !r.event.n) notes.push(`${at}: none of the event's ${r.event.of} figures in view (${r.event.why})`);
      if (i && r.walk == null) notes.push(`${at}: no way on foot from the stop before`);
      console.log(`${String(i + 1).padStart(3)}  ${kind.padEnd(9)} ${r.clock}  at ${r.at.join(',').padEnd(18)} h ${String(Math.round(r.heading)).padStart(3)} p ${String(Math.round(r.pitch)).padStart(3)}  ahead ${r.ahead ?? '∞'} m  event ${r.event.n}/${r.event.of} (${r.event.frac}%)  people ${r.people.n}/${r.people.of}  walk ${r.walk ?? '–'} m  ${s.title.en}`);
      const none = r.waits === false && s.find.maybe; // (nobody comes for it on this date, and the text allows for that)
      if (none) notes.push(`${at}: nobody for it on ${r.date}`);
      else if (r.waits === false) errors.push(`${at}: find ${JSON.stringify(s.find)} finds nothing on ${r.date}`);
      const shoot = async (cap) => {
        if (!dir) return;
        for (let n = 0; ; n++) try { shots.push({ png: (await app.page.screenshot({ timeout: 45000 })).toString('base64'), cap }); return; } catch (e) { if (n > 3) throw e; } // (a busy machine)
      };
      await shoot(`${i + 1}  ${r.clock}  ${s.title[opt.lang === 'he' ? 'he' : 'en']}`);
      if (s.act && !none && !opt.quick) {
        const a = await app.page.evaluate(action, { stop: s, t: r.t });
        if (a.t == null) errors.push(`${at}: ${s.act} does not begin within ${s.stay} s${a.why ? ` (${a.why})` : ''}${a.heard?.length ? `; heard ${a.heard.join(', ')}` : ''}`);
        else if (a.after > s.stay) errors.push(`${at}: ${s.act} begins ${a.after.toFixed(1)} s after arrival, the stay is ${s.stay} s`);
        else if (a.after < 2) errors.push(`${at}: ${s.act} begins ${a.after.toFixed(1)} s after arrival: before the view is clear`);
        if (a.had) notes.push(`${at}: ${a.had} in view already in "${s.act.slice(5)}" on arrival`);
        if (a.t != null) console.log(`       ${s.act} begins ${a.after.toFixed(1)} s after arrival`);
        if (dir) {
          const lag = s.act.startsWith('door') ? 4 : 1.6;
          await app.page.evaluate(moment, a.t != null ? a.t + lag / 60 : r.t + s.stay / 120);
          await shoot(`   in the action (${a.t != null ? `+${(a.after + lag).toFixed(0)} s` : 'not found'})`);
          await app.page.evaluate(moment, r.t + s.stay / 60);
          await shoot(`   at the end of the stay (+${s.stay} s)`);
        }
      }
    }
    if (dir && shots.length) {
      const jpg = await app.page.evaluate(async (list_) => {
        const imgs = await Promise.all(list_.map(async (x) => createImageBitmap(await (await fetch(`data:image/png;base64,${x.png}`)).blob())));
        const w = imgs[0].width, h = imgs[0].height, bar = 22, cols = Math.min(list_.length, w > 700 ? 2 : 3), rows = Math.ceil(list_.length / cols);
        const c = new OffscreenCanvas(cols * w, rows * (h + bar)), g = c.getContext('2d');
        g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height);
        g.font = '15px sans-serif'; g.fillStyle = '#eee';
        imgs.forEach((im, i) => { const x = (i % cols) * w, y = Math.floor(i / cols) * (h + bar); g.drawImage(im, x, y); g.fillText(list_[i].cap, x + 6, y + h + 16); });
        const buf = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.86 })).arrayBuffer());
        let s = ''; for (const b of buf) s += String.fromCharCode(b);
        return btoa(s);
      }, shots);
      const file = path.join(dir, `${def.id}${only ? `-${pick.replace(/,/g, '_')}` : ''}${opt.q && opt.q !== 'low' ? `-${opt.q}` : ''}.jpg`);
      fs.writeFileSync(file, Buffer.from(jpg, 'base64'));
      console.log(`  ${file}`);
    }
  }
  await app.close();
}

// ---------------------------------------------------------------- run
if (opt.serve) {
  const t0 = Date.now(), app = await boot();
  console.log(`ready on port ${PORT} after ${Math.round((Date.now() - t0) / 1000)} s; stop with Ctrl+C`);
  const bye = async () => { await app.close(); process.exit(0); };
  process.on('SIGINT', bye); process.on('SIGTERM', bye);
} else {
  const list = [];
  if (opt.at) {
    const list_ = fs.existsSync(opt.at) ? JSON.parse(fs.readFileSync(opt.at, 'utf8')) : [Object.fromEntries(opt.at.split(/\s+/).map((kv) => { const [k, v] = kv.split(/=(.*)/s); return [k, k === 'at' || (k === 'look' && !v.startsWith('{')) ? v.split(',').map(Number) : v.startsWith('{') ? JSON.parse(v) : /^(heading|pitch)$/.test(k) ? +v : v]; }))];
    list.push({ def: { id: 'trial' }, stops: list_.map((s) => ({ ...s, title: s.title || { en: `${s.event || ''} ${s.t} ${s.at || ''} → ${typeof s.look === 'object' && !Array.isArray(s.look) ? JSON.stringify(s.look) : s.look || s.heading || ''}`, he: '' } })) });
    opt.live = true;
  } else {
    for (const id of ids) if (!TOURS.some((d) => d.id === id)) errors.push(`no tour "${id}"`);
    for (const def of TOURS.filter((d) => !ids.length || ids.includes(d.id))) list.push({ def, stops: await checkTour(def) });
  }
  if (!opt.at && !opt.data && !opt.live && !opt.sheet) await stage(list);
  if (opt.live || opt.sheet) await live(list);
  for (const n of notes) console.log(`note: ${n}`);
  for (const e of errors) console.log(`WRONG ${e}`);
  console.log(`${list.length} tour(s), ${list.reduce((n, l) => n + l.stops.length, 0)} stops: ${errors.length ? `${errors.length} wrong` : 'all right'}`);
  process.exit(errors.length ? 1 : 0);
}
