// The interface (docs/console-design.md): the place strip at the top, the logo that opens into the bar's five buttons and the
// panel they open (shell/), the pages (pages/), cards, search, travel, activity markers, pointing at people and things, captions,
// notices, the veil, the welcome, the guided tours, the gamepad — one throttled ticker. The inspect core (ctx.inspect)
// is feature-detected: it is absent with ?inspect=0, and then cards for places, rites, words, offerings, roles and
// elements come from the interface's own describer (console/describe.js).
//
// The interface is mounted again, not reloaded, when its language or reading level changes (index.js): mountUi() gives
// its parts a view of ctx whose bus and engine subscriptions it can take back, and returns dispose().
import './styles/index.css';
import { PRIORITY } from '../core/engine.js';
import { Vector3 } from 'three';
import { h, setText, listen, endScope } from './dom.js';
import { w2m } from '../core/units.js';
import { t, L, dir, getLang, isHe } from './i18n/index.js';
import { createData } from './data.js';
import { createThings } from './map/things.js';
import { createModel } from './map/model.js';
import { eventName, placeName, placeNames } from './plain.js';
import { createInputMode } from './console/inputmode.js';
import { createLayout } from './console/layout.js';
import { createContent } from './console/content.js';
import { createDescriber, parseRef, refStr } from './console/describe.js';
import { createModules } from './console/modules.js';
import { createSearchEngine, addUiSources, createSearchUI } from './console/search.js';
import { createTravel } from './console/go.js';
import { createCaptions } from './console/captions.js';
import { createShowBar } from './console/showbar.js';
import { createMarkers } from './console/markers.js';
import { createPickUI } from './console/pickui.js';
import { createGamepad } from './console/gamepad.js';
import { ico } from './console/icons.js';
import { createShell, TABS } from './shell/shell.js';
import { createPlaceBar } from './shell/placebar.js';
import { createWelcome } from './shell/welcome.js';
import { createGoal } from './shell/goal.js';
import { createWalkMap } from './shell/walkmap.js';
import { stepRate, rateText } from './shell/speed.js';
import { createBirdseye } from './shell/birdseye.js';
import { createTours } from '../tours/engine.js';
import { exploreSection, toursSection, placesSection, nearbySection } from './pages/explore.js';
import { nowSection, orderSection, momentsSection } from './pages/now.js';
import { mapSection } from './pages/map.js';
import { moreSection } from './pages/more.js';
import { timeSection } from './pages/time.js';
import { learnSection } from './pages/learn.js';
import { soundSection } from './pages/sound.js';
import { settingsSection } from './pages/settings.js';
import { helpSection } from './pages/help.js';
import { registerWorker } from '../pwa/register.js';
import { aboutSection } from './pages/about.js';

/** section names of the interface before this one → where their content lives now */
const LEGACY = { here: 'explore', info: 'explore', happening: 'now', sound: 'listen', menu: 'more' };
const KEYS = { KeyI: 'explore', KeyN: 'now', KeyM: 'map', KeyT: 'time', KeyG: 'settings' };

// what the page has been through already: a second mount does not wait for it again
const boot = { drawn: false, settled: false, drained: false, onSettled: [], onDrained: [] };
const flush = (list, what) => { for (const f of list.splice(0)) { try { f(); } catch (e) { console.error(`[ui] after ${what}`, e); } } };

/** ctx as the interface's parts see it: the same objects, with bus and engine subscriptions that can be taken back */
function scoped(ctx) {
  const offs = [];
  const bus = {
    on(type, fn) { const off = ctx.bus.on(type, fn); offs.push(off); return off; },
    off: (type, fn) => ctx.bus.off(type, fn),
    emit: (type, e) => ctx.bus.emit(type, e),
  };
  // (what a part sets on the engine must reach the engine itself, not this view of it)
  const through = (k) => ({ get: () => ctx.engine[k], set: (v) => { ctx.engine[k] = v; } });
  const engine = Object.create(ctx.engine, { drawing: through('drawing'), passingCap: through('passingCap'), onUpdate: { value: (fn, prio) => { const off = ctx.engine.onUpdate(fn, prio); offs.push(off); return off; } } });
  const out = Object.create(ctx, { bus: { value: bus }, engine: { value: engine } });
  return { ctx: out, release() { for (const f of offs.splice(0)) { try { f?.(); } catch { /* gone already */ } } } };
}

/** keep: what the mount before this one had open ({ open, zone, welcome, tour }) */
export function mountUi(realCtx, { keep = null, remount = () => {} } = {}) {
  const scope = scoped(realCtx);
  const { ctx } = scope;
  let root = document.getElementById('ui-root');
  if (!root) { root = h('div#ui-root'); document.body.append(root); }
  root.className = '';
  for (const el of [root, document.documentElement]) { el.setAttribute('lang', getLang()); el.setAttribute('dir', dir()); }
  const mq = (q) => { try { return matchMedia(q).matches; } catch { return false; } };
  const coarse = mq('(pointer: coarse)') && !mq('(pointer: fine)');

  const app = {
    ctx, root, coarse, fine: mq('(pointer: fine)'),
    touch: coarse || (globalThis.navigator?.maxTouchPoints || 0) > 0,
    settings: ctx.settings,
    data: createData(ctx),
    flags: {},
    reducedMotion: () => !!ctx.settings.get('reducedMotion') || mq('(prefers-reduced-motion: reduce)'),
  };
  let model = null;
  let mapThings = null;
  /** furniture and vessels with their place on the plan (map/things.js) */
  app.mapThings = () => (mapThings ||= createThings(ctx));
  app.mapModel = () => { if (!model) model = createModel(ctx, app.data, (id) => placeNames(app, id)); return model; };
  app.input = createInputMode(root, { coarse });
  let shell = null;
  app.layout = createLayout(app, { onChange: () => { shell?.relayout(); shell?.applyInput(); app.walkMap?.relayout(); } });
  app.content = createContent();
  const describer = createDescriber(app);
  app.describe = (ref, at) => describer.describe(ref, at);
  /** what a card's subject is called, in the interface's language and at its reading level */
  app.titleOf = (ref) => {
    const r = parseRef(ref), ev = r?.kind === 'event' ? app.findEvent(r.id) : null;
    return r?.kind === 'zone' ? placeName(app, r.id) : ev ? app.eventName(ev) : describer.titleOf(ref);
  };
  app.eventName = (ev) => eventName(app, ev);
  app.findEvent = (id) => app.data.events().find((e) => e.id === id) || ctx.schedule?.byId?.(id) || null;
  /** what a pick hit or a "near you" item is called, in the interface's language */
  app.labelOf = (o) => {
    if (!o) return '';
    const l = o.label ?? o.title;
    const m = /^zone:(.+)$/.exec(o.ref || '');
    if (m) return placeName(app, m[1]);
    return L(isHe() && !(l && typeof l === 'object' && l.he) && o.title?.he ? o.title : l) || (o.ref ? app.titleOf(o.ref) : '') || '';
  };
  app.modules = createModules(app);
  app.searchEngine = createSearchEngine(app);

  // ---------------- notices (toasts) and the veil ----------------
  const notices = h('div.mk-notices', { 'aria-live': 'polite' });
  /** at most 2, at the top of the free area, 3.2 s; opts.id replaces a notice with that id */
  function toast(msg, ms = 3200, { id } = {}) {
    const text = L(msg);
    if (!text) return;
    if (id) for (const el of notices.querySelectorAll(`[data-toast="${id}"]`)) el.remove();
    const el = h('div.mk-toast', text);
    if (id) el.dataset.toast = id;
    notices.append(el);
    while (notices.children.length > 2) notices.firstChild.remove();
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 400); }, ms);
  }
  app.toast = toast;
  const veil = h('div.mk-veil', { 'aria-hidden': 'true' });
  document.body.append(veil);
  let veilAnim = null, veilSettle = null;
  /** fade(to 0..1, ms) — the player's contract; fade(ms) alone = dip to black, resolve when black, then lift. A fade
   * superseded by a newer one settles at once (its caller must never hang: the director and veiled teleports await it) */
  function fade(a, b) {
    let to, ms, dip = false;
    if (b === undefined && a > 1) { to = 1; ms = a; dip = true; } else { to = Math.max(0, Math.min(1, +a || 0)); ms = b ?? 300; }
    if (app.reducedMotion()) ms = Math.min(ms, 80);
    const from = +getComputedStyle(veil).opacity || 0;
    const prev = veilSettle;
    veilSettle = null;
    veilAnim?.cancel?.();
    prev?.();
    veil.style.opacity = String(from);
    return new Promise((resolve) => {
      const anim = veil.animate?.([{ opacity: from }, { opacity: to }], { duration: Math.max(1, ms), easing: 'ease-in-out', fill: 'forwards' });
      veilAnim = anim;
      let settled = false;
      const settle = () => { if (!settled) { settled = true; resolve(); } };
      veilSettle = settle;
      const done = () => {
        if (veilSettle === settle) veilSettle = null;
        veil.style.opacity = String(to);
        settle();
        if (dip) requestAnimationFrame(() => requestAnimationFrame(() => fade(0, ms * 1.4)));
      };
      if (anim) anim.onfinish = done; else done();
    });
  }
  app.fade = fade;
  const live = h('div.sr-only', { 'aria-live': 'polite' });
  app.announce = (s) => { setText(live, ''); requestAnimationFrame(() => setText(live, s)); };

  // ---------------- looks: theme, text size, contrast ----------------
  const html = document.documentElement;
  let theme = '';
  /** light, dark, or by the scene's hour: dark from nightfall to dawn */
  function applyTheme() {
    const s = ctx.settings.get('theme');
    const z = ctx.time?.zmanim, m = ctx.time?.t;
    const v = s === 'dark' ? 'dark' : s === 'auto' && z ? (m < z.alot || m >= z.tzeit ? 'dark' : 'light') : 'light';
    if (v === theme) return;
    theme = v;
    html.dataset.theme = v;
    app.mapPanelIfMade?.()?.retheme?.();
    app.tours?.retheme();
    app.walkMap?.retheme();
  }
  const applyLooks = () => {
    applyTheme();
    html.style.setProperty('--mk-ts', String((+ctx.settings.get('textSize') || 100) / 100));
    html.classList.toggle('mk-contrast', !!ctx.settings.get('contrast'));
    html.classList.toggle('mk-reduce', !!ctx.settings.get('reducedMotion'));
    root.classList.toggle('mk-coarse', app.touch);
    app.mapPanelIfMade?.()?.retheme?.();
    app.tours?.retheme();
    app.walkMap?.retheme();
    requestAnimationFrame(() => { shell?.relayout(); app.updateCaptionGap?.(); });
  };

  /** how fast time runs: the tour's own speed while there is one, else the clock's (0: stopped) */
  app.rate = () => (app.tours?.running ? app.tours.rate : !ctx.time || ctx.time.paused ? 0 : ctx.time.speed);
  app.setRate = (r) => {
    if (app.tours.running) app.tours.setRate(r);
    else if (ctx.time) { ctx.time.pause(r === 0); if (r) ctx.time.setSpeed(r); }
    app.announce(r ? t('Speed: {n} times', { n: r }) : t('The clock is stopped'));
  };

  // ---------------- the parts ----------------
  app.travel = createTravel(app);
  app.captions = createCaptions(app);
  app.showbar = createShowBar(app);
  const place = createPlaceBar(app);
  const goal = createGoal(app);
  app.birdseye = createBirdseye(app);
  const markers = createMarkers(app);
  const pick = createPickUI(app);
  const pad = createGamepad(app);
  shell = createShell(app);
  app.shell = shell;
  const search = createSearchUI(app);
  shell.searchView.append(search.field, search.view);
  const welcome = createWelcome(app);
  app.welcome = welcome;
  const tours = createTours(app);
  app.tours = tours;
  app.placeEl = place.el;
  app.walkMap = createWalkMap(app);
  addUiSources(app, app.searchEngine);

  // touch flying: labelled Higher / Lower
  const vbtn = (d, icon, label) => {
    const b = h('button.mk-btn.mk-vert', { type: 'button' }, ico(icon), h('span', label));
    const set = (v) => { try { ctx.player?.setVertical?.(v); } catch { /* ignore */ } };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); set(d); });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, () => set(0));
    return b;
  };
  const photo = h('button.mk-btn', { type: 'button', hidden: true, on: { click: () => ctx.photo?.open?.() } }, ico('camera'), h('span', t('Take a photo')));
  const flyBar = h('div.mk-flybar.mk-live', { hidden: true, role: 'group', 'aria-label': t('Bird’s-eye') },
    vbtn(1, 'rise', t('Higher')), vbtn(-1, 'sink', t('Lower')),
    photo, h('button.mk-btn.mk-btn--primary', { type: 'button', on: { click: () => app.birdseye.down() } }, ico('walk'), h('span', t('Back to walking'))));

  // in Tab order: the place, the bar, the panel, what the moment brings, the world's own marks
  const parts = [welcome.still, place.el, shell.nav, shell.el, tours.mapEl, app.walkMap.el, tours.el, app.travel.bar, app.showbar.bar, app.showbar.chip, flyBar,
    markers.el, pick.el, goal.el, app.captions.el, notices, pick.chooser, pick.nameChip, welcome.el, live, place.live, app.showbar.live];
  root.append(...parts);
  const onBody = [veil, app.travel.vignette, app.showbar.veilTxt];
  document.body.append(app.travel.vignette, app.showbar.veilTxt);
  applyLooks();

  // captions ride above whatever stands at the bottom (the travel bar, a tour's card, a Show-me's bar): its height
  // varies, so it is measured whenever one of them changes size or shows
  const bottom = [app.travel.bar, app.showbar.bar, app.showbar.chip, tours.el, flyBar];
  let capGap = -1, capSide = '';
  app.updateCaptionGap = () => {
    let top = Infinity;
    const beside = tours.running && app.layout.mode === 'dock';
    for (const b of bottom) { if (b.hidden || !b.isConnected || (beside && b === tours.el)) continue; const r = b.getBoundingClientRect(); if (r.height && r.width > innerWidth * 0.2) top = Math.min(top, r.top); }
    const base = innerHeight - app.layout.free.b;
    const gap = Number.isFinite(top) && top < base ? Math.round(base - top + 8) : 0;
    if (gap !== capGap) { capGap = gap; root.style.setProperty('--mk-bottom-gap', `${gap}px`); }
    // (a tour's card in a wide window may stand anywhere: where it reaches down to the captions they take the wider side of it)
    let l = 0, r = 0;
    if (beside) { const c = tours.el.getBoundingClientRect(); if (c.width && c.bottom > innerHeight - 190) { if (c.left > innerWidth - c.right) r = innerWidth - c.left; else l = c.right; } }
    const side = `${Math.round(l)} ${Math.round(r)}`;
    if (side !== capSide) { capSide = side; root.style.setProperty('--mk-cap-l', `${Math.round(l)}px`); root.style.setProperty('--mk-cap-r', `${Math.round(r)}px`); }
  };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { app.updateCaptionGap(); }) : null;
  for (const b of bottom) ro?.observe(b);

  // ---------------- opening things ----------------
  const from = (o) => o.from || (document.activeElement && document.activeElement !== document.body && root.contains(document.activeElement) ? 'nav' : 'world');
  app.menuOpen = () => shell.isOpen;
  app.welcomeOpen = () => welcome.open;
  app.fullScreen = () => shell.fullScreen();
  app.barHidden = () => tours.running;
  app.applyInput = () => shell.applyInput();
  app.openMenu = (o = {}) => app.open(shell.lastTab || 'explore', o);
  app.open = (name, opts = {}) => {
    if (welcome.open) welcome.enter(null);
    if (tours.running) tours.end();
    let id = LEGACY[name] || name, o = opts;
    if (name === 'about' && opts.section === 'controls') { id = 'help'; o = { ...opts, topic: 'controls' }; }
    if ((name === 'info' || name === 'here') && opts.zone) return app.card(`zone:${opts.zone}`, opts);
    if (!shell.sectionIds().includes(id)) return false;
    // a page opened from the world (a key, a caller) has its own tab under it, so Back leads somewhere known
    return shell.open(id, { ...o, from: from(o) });
  };
  app.close = (opts) => shell.close(opts);
  app.back = () => (shell.isOpen ? shell.back() : false);
  app.toggle = (name) => {
    const id = LEGACY[name] || name;
    const v = shell.view;
    if (shell.isOpen && v?.type === 'section' && v.id === id) return shell.close();
    return app.open(id, { from: 'world' });
  };
  Object.defineProperty(app, 'section', { get: () => (shell.isOpen && shell.view?.type === 'section' ? shell.view.id : null) });
  app.stepSection = (d) => {
    const i = Math.max(0, TABS.indexOf(shell.stack[0]?.id));
    app.open(TABS[(i + d + TABS.length) % TABS.length], { from: 'nav' });
  };
  app.stepClock = (hrs) => app.stepClockFn?.(hrs);
  app.mapPan = (dx, dy) => app.mapPanel?.()?.pan(dx, dy);
  app.togglePause = () => { const T = ctx.time; if (T) { T.pause(!T.paused); const s = T.paused ? t('The clock is stopped') : t('The clock is running'); app.announce(s); toast(s, 2000, { id: 'clock' }); } };
  app.search = (q = null, { scope: sc } = {}) => {
    if (welcome.open) welcome.enter(null);
    if (tours.running) tours.end();
    const over = shell.isOpen && shell.view?.type === 'section' ? shell.view.id : null;
    if (!shell.isOpen) shell.open('more', { from: 'nav', focus: false });
    if (shell.view?.type !== 'search') { search.begin(over, sc); shell.pushView({ type: 'search' }, { from: 'nav' }); } else if (sc) search.setScope(sc);
    search.render();
    requestAnimationFrame(() => search.focus(q));
  };
  app.showSearch = () => app.search();
  app.whatsAhead = () => pick.pickAt(NaN, NaN, { source: 'key', announceOnly: true });
  app.cardRef = () => (shell.isOpen && shell.view?.type === 'card' ? shell.view.ref : null);
  app.startTour = (id, o) => tours.start(id, o);
  app.goMoment = (id) => tours.moment(id);
  app.setLanguage = (v) => { if (v !== getLang()) { ctx.settings.set('language', v); remount(state()); } };
  app.setLevel = (v) => { if (v !== ctx.settings.get('level')) { ctx.settings.set('level', v); remount(state()); } };

  /** open the card for a subject: a ref ('kind:id' | { kind, id }) or a pick hit */
  app.card = (subject, opts = {}) => {
    const r = parseRef(subject);
    if (!r) return false;
    if (welcome.open) welcome.enter(null);
    if (tours.running) tours.end();
    if (r.kind === 'learn') return app.open('learn', { section: r.id, from: 'nav' });
    if (r.kind === 'help') return app.open('help', { topic: r.id, from: 'nav' });
    if (r.kind === 'setting') { app.openSetting?.(r.id); return true; }
    const card = app.describe(subject?.ref && subject.kind ? subject : refStr(r));
    if (!card) { toast(t('Nothing is written about this yet')); return false; }
    shell.openCard(card, opts);
    ctx.bus.emit('ui:card', { ref: refStr(parseRef(card.ref)), card });
    // keep the subject in the free area (a 400 ms turn) when the opened panel covers it: a pick hit's screen point, else
    // (near you, search) the subject's live anchor projected now
    if (FRAMABLE.test(r.kind)) { frameRef = refStr(r); scheduleFrame(subject?.screen || null); } else frameRef = null;
    return true;
  };
  // ---------------- keeping a card's subject in the free area ----------------
  const FRAMABLE = /^(actor|crowd|el|fire)$/;
  let frameRef = null, frameRaf = 0, framingUntil = 0, frameFreeKey = '';
  const freeKey = () => { const f = app.layout.free; return `${f.l},${f.r},${f.t},${f.b}`; };
  /** next frame: turn to the open card's subject when its point (pt, else its anchor now) is outside the free area.
   * Always by its ref string: the inspect core reads a pick hit's kind ('person') as the ref's */
  function scheduleFrame(pt = null) {
    cancelAnimationFrame(frameRaf);
    frameRaf = requestAnimationFrame(() => {
      const ref = frameRef;
      frameFreeKey = freeKey();
      if (!ref || !ctx.inspect?.frame || app.cardRef() !== ref || shell.fullScreen()) return;
      const sh = ctx.inspect.show;
      // the director frames its own subject while it places, sets the clock and shows it; on a phone sheet, once it is
      // showing, a figure picked beside it is framed too (the card's sheet covered it)
      if (sh && !['done', 'cancelled', 'failed'].includes(sh.phase) && !(sh.phase === 'showing' && app.layout.isSheet)) return;
      const f = app.layout.free, m = 20;
      const inside = (q) => q.x >= f.l + m && q.x <= innerWidth - f.r - m && q.y >= f.t + m && q.y <= innerHeight - f.b - m;
      // the tap point, and on a phone sheet the subject's chest too: a tap on a head just above the sheet left the body
      // under it
      const pts = [pt || screenOf(ref), pt && app.layout.isSheet ? screenOf(ref) : null].filter(Boolean);
      if (!pts.length || pts.every(inside)) return;
      framingUntil = performance.now() + 450;
      try { ctx.inspect.frame(ref)?.catch?.(() => {}); } catch (e) { console.error('[ui] frame', e); }
    });
  }
  app.onCardClose = () => { frameRef = null; };
  /** the free area changed under an open card: its subject is checked again */
  function refreshFrame() {
    if (!frameRef || performance.now() < framingUntil || freeKey() === frameFreeKey) return;
    scheduleFrame(null);
  }
  /** client px of a subject's anchor (chest height for figures); off screen or behind → a point outside the viewport */
  function screenOf(ref) {
    let p = null;
    try { p = ctx.inspect.anchorOf?.(ref); } catch { p = null; }
    if (!p || !ctx.camera) return null;
    const v = p.clone();
    if (/^(actor|crowd):/.test(ref)) v.y += 1.2;
    else { try { const hgt = ctx.inspect.describer?.heightOf?.(ref); if (hgt > 0) v.y += hgt / 2; } catch { /* base */ } }
    v.project(ctx.camera);
    if (v.z >= 1) return { x: -1e4, y: -1e4 };
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }

  // ---------------- pointer lock (the captured-mouse option) and the panel ----------------
  let expectUntil = 0, lastFs = -1e9;
  app.expectUnlock = () => { expectUntil = performance.now() + 500; };
  listen(document, 'fullscreenchange', () => { lastFs = performance.now(); });
  listen(document, 'pointerlockchange', () => {
    if (document.pointerLockElement) return;
    // freed by the browser on Esc: open the panel — but not when we freed it, on alt-tab or blur, or leaving fullscreen
    const at = performance.now();
    if (at < expectUntil || document.visibilityState !== 'visible' || at - lastFs < 300) return;
    requestAnimationFrame(() => {
      if (!document.hasFocus() || welcome.open || shell.isOpen || tours.running || performance.now() - lastFs < 300) return;
      app.openMenu({ from: 'world' });
    });
  });
  // a click on a subject opens it instead of capturing the mouse; with the panel open or on a tour it is never captured
  ctx.player?.setLockFilter?.(() => !(shell.isOpen || tours.running || !!pick.hover));

  // ---------------- taps: a mark, a person or a thing, else the ground to walk to ----------------
  const eye = new Vector3(), ray = new Vector3();
  /** the ground under a client point: walk there. False when the point is not on walkable ground */
  function walkTo(x, y) {
    const cam = ctx.camera;
    if (!cam || !ctx.physics?.raycast || !Number.isFinite(x)) return false;
    eye.copy(cam.position);
    ray.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(cam).sub(eye).normalize();
    let hit = null;
    try { hit = ctx.physics.raycast(eye, ray, ctx.player?.mode === 'fly' ? 600 : 160); } catch { return false; }
    if (!hit || !(hit.normal?.y > 0.7)) return false;
    const s = w2m(hit.point);
    app.travel.start({ at: [s.X, s.Y, s.Z] }, { tap: true });
    return true;
  }
  function tapAt(x, y, pointerType) {
    if (welcome.open || tours.running) return;
    const ev = markers.hitAt(x, y);
    if (ev) { app.card(`event:${ev.id}`); return; }
    pick.pickAt(x, y, { source: 'click', pointerType, places: false, ground: () => walkTo(x, y) });
  }
  ctx.bus.on('player:tap', (e) => tapAt(e?.x, e?.y, e?.pointerType || 'mouse'));
  ctx.bus.on('player:inspect', (e) => {
    if (welcome.open || tours.running) return;
    // with focus inside the panel, letters do nothing but move
    const a = document.activeElement;
    if (e?.source === 'key' && a && a !== document.body && shell.el.contains(a)) return;
    pick.pickAt(e?.x ?? NaN, e?.y ?? NaN, { source: e?.source || 'key' });
  });

  /** how to move, said once a visit, when the first screen is left for a walk */
  let told = false;
  app.tellHow = () => {
    if (told) return;
    told = true;
    toast(app.coarse ? (ctx.settings.get('joystick') ? t('Left thumb: walk. Right thumb: look round. Or tap the ground to go there.') : t('Drag to look round. Tap the ground to walk there.')) : t('Drag to look round. Click the ground to walk there.'), 7000);
  };
  app.onWelcomeClosed = () => { shell.unfold(true); shell.updateFree(); };

  // ---------------- keyboard ----------------
  const typing = (el) => !!el?.closest?.('input:not([type=range]):not([type=button]), textarea, select, [contenteditable=""], [contenteditable="true"]');
  const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea, [tabindex]:not([tabindex="-1"])';
  function trapTab(e, el) {
    // only real Tab stops: a button kept out of the order (tabindex -1) must not be the "last" one
    const list = [...el.querySelectorAll(FOCUSABLE)].filter((x) => x.tabIndex >= 0 && x.getClientRects().length && !x.closest('[inert], [hidden]'));
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1], a = document.activeElement;
    if (e.shiftKey ? (a === first || !el.contains(a)) : (a === last || !el.contains(a))) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  }
  listen(window, 'keydown', (e) => {
    if (welcome.open) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); welcome.enter(e); return; }
      if (e.key === 'Tab') trapTab(e, welcome.el);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); app.search(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') {
      // a field with text clears itself; a popover closes itself (their own handlers)
      if (typing(e.target) && e.target.value) return;
      if (e.target.closest?.('.mk-pop:not([hidden])')) return;
      e.preventDefault();
      e.stopImmediatePropagation(); // never the player's: Esc does not cancel a walk
      if (shell.isOpen) shell.back(); else if (tours.running) tours.end(); else app.openMenu({ from: 'nav' });
      return;
    }
    if (typing(e.target) || e.repeat) return;
    if ((e.key === '>' || e.key === '<') && !shell.fullScreen()) { e.preventDefault(); const r = stepRate(app.rate() || 1, e.key === '>' ? 1 : -1); app.setRate(r); toast(t('Speed: {n}', { n: rateText(r) }), 1500, { id: 'rate' }); return; }
    if (tours.running) {
      const onBtn = e.target.closest?.('button, a');
      if (e.key === ' ' && !onBtn) { e.preventDefault(); e.stopImmediatePropagation(); tours.toggle(); return; }
      if (e.key === 'n' || e.key === 'N' || e.key === 'PageDown') { e.preventDefault(); tours.step(1); return; }
      if (e.key === 'b' || e.key === 'B' || e.key === 'PageUp') { e.preventDefault(); tours.step(-1); return; }
      if (e.code === 'KeyM') { e.preventDefault(); tours.toggleMap(); return; }
      if (e.code === 'KeyV') { e.preventDefault(); tours.toggleDrone(); return; }
      if (e.code === 'KeyH') { e.preventDefault(); tours.toggleMini(); }
      return;
    }
    // speed during a walk (the map keeps + and − for its zoom)
    if (app.travel.trip && ['+', '=', '-', '_'].includes(e.key) && !e.target.closest?.('.mk-mapv__stage')) {
      if (app.travel[e.key === '+' || e.key === '=' ? 'faster' : 'slower']()) { e.preventDefault(); return; }
    }
    if (e.key === '/') { e.preventDefault(); app.search(); return; }
    // letters work from the world only: inside the panel they do nothing (the movement keys stay the player's)
    const a = document.activeElement;
    if (a && a !== document.body && shell.el.contains(a)) return;
    if (e.key === '?') { e.preventDefault(); app.toggle('help'); return; }
    if (e.code === 'KeyP') { e.preventDefault(); app.togglePause(); return; }
    const name = KEYS[e.code];
    if (name) { e.preventDefault(); app.toggle(name); }
  }, true);

  // ---------------- view changes ----------------
  app.onView = () => { if (app.layout.isSheet) place.speed.open(false); root.classList.toggle('mk-full', shell.fullScreen()); requestAnimationFrame(() => app.updateCaptionGap()); };
  app.onClose = () => { root.classList.remove('mk-full'); requestAnimationFrame(() => app.updateCaptionGap()); };
  app.onFree = () => {
    root.classList.toggle('mk-full', shell.fullScreen());
    requestAnimationFrame(() => app.updateCaptionGap());
    refreshFrame();
  };
  // a walk is watched in the world: a phone's sheet gets out of its way, the side panel of a wide window stays
  app.onTripStart = () => { app.showbar.noteTrip(); if (app.layout.isSheet && shell.isOpen) shell.close(); shell.updateFree(); };
  /** a Show me is starting: a phone's sheet closes first, so the director frames its subject in the whole view */
  app.onShowStart = () => { if (app.layout.isSheet && shell.isOpen) shell.close(); };
  app.onTripEnd = () => { shell.updateFree(); };
  app.onTour = () => { shell.updateFree(); shell.applyInput(); requestAnimationFrame(() => app.updateCaptionGap()); };

  // a focus frame round something large (the map) only for those who move by keys
  listen(window, 'keydown', () => document.documentElement.classList.add('mk-kb'), true);
  listen(window, 'pointerdown', () => document.documentElement.classList.remove('mk-kb'), true);

  // ---------------- live settings ----------------
  ctx.bus.on('settings:change', (e) => {
    if (['theme', 'textSize', 'contrast', 'reducedMotion'].includes(e?.key)) applyLooks();
    if (e?.key === 'labels' || e?.key === 'aggadah') markers.refresh();
    if (e?.key === 'joystick') shell.updateFree();
  });
  ctx.bus.on('time:date', () => { markers.refresh(); place.refresh(); });

  // ---------------- boot ----------------
  let resume = false, resumeMenu = null;
  if (!keep) {
    try {
      resume = sessionStorage.getItem('mikdash.resume') === '1';
      sessionStorage.removeItem('mikdash.resume');
      resumeMenu = sessionStorage.getItem('mikdash.resumeMenu');
      sessionStorage.removeItem('mikdash.resumeMenu');
    } catch { /* ignore */ }
  }
  // The boot settles after the first frame (main.js 'warmup:issued'): until then the GPU process links the first view's
  // own late programs, and every frame that needs one waits for it. The GPU process also rasters each new DOM layer and
  // runs accelerated canvas work, so the interface's work that no one sees yet (the map's raster, the search index, the
  // card texts) waits for 'settled' or 'drained'. The ticker does nothing before the first frame.
  app.afterSettle = (fn) => { if (boot.settled) fn(); else boot.onSettled.push(fn); };
  /** fn() once the boot's background compile queue has drained */
  app.afterDrained = (fn) => { if (boot.drained) fn(); else boot.onDrained.push(fn); };
  const settle = () => { if (!boot.settled) { boot.settled = true; flush(boot.onSettled, 'settle'); } };
  const idle = (fn, ms) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: ms }) : setTimeout(fn, ms / 2));
  const loadRest = () => app.afterDrained(() => {
    if (gone) return;
    idle(() => { try { if (!gone) app.mapPanel?.()?.prewarm?.(); } catch (e) { console.error('[ui] map prewarm failed', e); } }, 3000);
    idle(() => { app.content.load(); app.searchEngine.load(); }, 5000);
    idle(registerWorker, 20000);
  });
  let gone = false, vertOn = null, themeAcc = 0;
  if (!boot.drawn) {
    root.classList.add('mk-booting', 'mk-quiet');
    ctx.bus.on('warmup:issued', settle);
    ctx.bus.on('firstFrame', () => {
      boot.drawn = true;
      root.classList.remove('mk-booting');
      shell.updateFree();
      shell.unfold(true);
      if (!resume) welcome.show(true); else if (resumeMenu) app.open(resumeMenu, { from: 'nav' });
      setTimeout(settle, 4000); // (no warm-up queue: a build without main.js's signal)
      // no ambient animation runs until the boot's background compiles are done: a compositor animation keeps the GPU
      // process drawing while this thread waits on a program link (at most 4 min: the warm-up check's own limit)
      const t0 = performance.now();
      const poll = () => {
        if (ctx.bootTimes?.drained > 0 || performance.now() - t0 > 240000) { boot.drained = true; root.classList.remove('mk-quiet'); flush(boot.onDrained, 'drain'); } else setTimeout(poll, 1000);
      };
      setTimeout(poll, 1000);
      loadRest();
    });
  }

  // ---------------- the pages (through the registry, as modules do) ----------------
  for (const def of [exploreSection, nowSection, mapSection, moreSection, toursSection, placesSection, nearbySection, orderSection, momentsSection,
    timeSection, soundSection, learnSection, settingsSection, helpSection, aboutSection]) app.modules.register(def(app));
  shell.rebuild();

  // ---------------- ticker ----------------
  const stats = { tickMs: 0, tickMax: 0, n: 0, parts: {} };
  const part = (name, fn, dt) => {
    const t0 = performance.now();
    fn(dt);
    const d = performance.now() - t0;
    const p = stats.parts[name] || (stats.parts[name] = { ema: 0, max: 0 });
    p.ema = p.ema * 0.95 + d * 0.05;
    p.max = Math.max(p.max * 0.999, d);
  };
  ctx.engine.onUpdate((dt) => {
    if (!boot.drawn) return; // (the boot's discovery frames: nothing of the interface is on screen)
    const t0 = performance.now();
    part('pad', pad.tick, dt);
    part('shell', shell.tick, dt);
    part('place', place.tick, dt);
    part('travel', app.travel.tick, dt);
    part('goal', goal.tick, dt);
    part('walkmap', app.walkMap.tick, dt);
    part('tours', tours.tick, dt);
    part('captions', app.captions.tick, dt);
    part('showbar', app.showbar.tick, dt);
    markers.setHidden(shell.fullScreen() || welcome.open || app.showbar.active || tours.running);
    part('markers', markers.tick, dt);
    part('pick', pick.tick, dt);
    if (ctx.player?.mode !== 'fly') app.birdseye.onFoot();
    const v = ctx.player?.mode === 'fly' && !tours.running && !welcome.open;
    if (v !== vertOn) { vertOn = v; flyBar.hidden = !v; photo.hidden = !ctx.photo?.available; shell.updateFree(); app.updateCaptionGap(); }
    if ((themeAcc += dt) > 1) { themeAcc = 0; applyTheme(); }
    const ms = performance.now() - t0;
    stats.tickMs = stats.tickMs * 0.95 + ms * 0.05;
    stats.tickMax = Math.max(stats.tickMax * 0.999, ms);
    stats.n++;
  }, PRIORITY.ui);

  // ---------------- a mount after the first: what was open opens again ----------------
  const state = () => ({
    welcome: welcome.open, tour: tours.state, modules: app.modules.external(),
    stack: shell.stack.map((s) => (s.type === 'section' ? { id: s.id } : s.type === 'card' ? { ref: s.ref } : null)).filter(Boolean),
  });
  if (keep) {
    for (const def of keep.modules || []) app.modules.register(def);
    shell.unfold(true);
    shell.updateFree();
    loadRest();
    if (keep.welcome) welcome.show(true);
    else if (keep.tour) tours.resume(keep.tour);
    else for (const s of keep.stack || []) { if (s.id) app.open(s.id, { from: 'nav' }); else app.card(s.ref); }
  }

  // ---------------- ctx.ui ----------------
  return {
    toast: (m, ms, o) => toast(m, ms, o),
    fade: (a, b) => fade(a, b),
    open: (name, opts) => app.open(name, opts),
    close: () => app.close(),
    toggle: (name) => app.toggle(name),
    get panel() { return shell.isOpen ? (shell.view?.type === 'section' ? shell.view.id : shell.stack[0]?.id || null) : null; },
    /** there is no hint bar any more; kept for callers */
    hints() {},
    enter: () => welcome.enter(null),
    /** debugging / tests: the map's view and selection (null until the map has been opened once) */
    get map() { return app.mapPanelIfMade?.()?.api || null; },
    card: (ref, opts) => app.card(ref, opts),
    search: (q, opts) => app.search(q, opts),
    banner: (z) => place.show(z),
    modules: app.modules,
    announce: app.announce,
    tour: (id) => app.startTour(id),
    moment: (id) => app.goMoment(id),
    setLanguage: (v) => app.setLanguage(v),
    setLevel: (v) => app.setLevel(v),
    console: {
      state: () => ({ open: shell.isOpen, layout: app.layout.mode, view: shell.view ? { type: shell.view.type, id: shell.view.id || shell.view.ref || null } : null, section: app.section, detent: app.layout.isSheet ? shell.detent : null, welcome: welcome.open, tour: tours.state, stack: shell.stack.map((s) => s.type) }),
      results: () => search.results,
      card: () => (shell.view?.type === 'card' ? shell.view.card?.card || null : null),
      place: () => ({ list: place.list, note: place.note }),
      pick: (x, y) => { const hit = ctx.inspect?.pick?.(x, y) || null; if (hit) app.card(hit); return hit; },
      tap: (x, y) => tapAt(x, y, 'touch'),
      birdseye: () => app.birdseye.toggle(),
      welcome: () => { if (!welcome.open) welcome.show(true); },
      bar: { get out() { return shell.unfolded; }, idle: (s) => shell.idle(s), unfold: (on) => shell.unfold(on) },
      tours,
      markers: () => markers.list(),
      free: () => ({ ...app.layout.free }),
      stats: () => JSON.parse(JSON.stringify(stats)),
      /** be in a place at once, facing its best view (the pictures' bake and the checks) */
      arrive: (id) => app.travel.goZone(id, { way: 'instant' }),
      walkMap: app.walkMap,
      goZone: (id, o) => app.travel.goZone(id, o),
      travel: () => (app.travel.trip ? { ...app.travel.trip, pathSite: undefined } : null),
      input: () => app.input.mode,
    },
    state,
    dispose() {
      gone = true;
      welcome.dispose();
      tours.running && tours.end({ quiet: true });
      ctx.player?.setVertical?.(0);
      shell.dispose();
      ro?.disconnect();
      app.walkMap.dispose();
      endScope();
      scope.release();
      for (const el of [...parts, ...onBody]) el.remove();
      root.replaceChildren();
    },
  };
}
