// The frame of the interface: the logo in the bottom corner, which opens into a strip of buttons (Explore, Tours, Now, Map, More),
// and the one panel they open. The strip folds back into the logo when it has not been used for FOLD seconds, or at a press.
//   dock (wide windows)     the strip in the bottom corner, the panel above it: the middle of the view stays free
//   sheet-portrait (phones) the strip along the bottom, the panel a sheet above it (half or full height; its handle drags
//                           it, and down closes it)
//   sheet-landscape         the strip along the bottom, the panel above it at the start side
// The panel holds a stack of views: a tab (one of the five), pages opened from it, cards, the search. "Back" goes one
// level up, Close (or the lit button of the bar) puts the panel away, and the browser's own Back does the same: each
// level is one history entry, cleaned up when the panel closes.
import { h, fill, listen } from '../dom.js';
import { ico } from '../console/icons.js';
import { sheetDrag } from '../console/layout.js';
import { renderCard } from '../console/card.js';
import { parseRef, refStr } from '../console/describe.js';
import { t } from '../i18n/index.js';
import { hist } from './history.js';
import { logo } from './logo.js';

export const TABS = ['explore', 'tours', 'now', 'map', 'more'];
const FOLD = 90; // seconds unused until the strip folds into the logo
const WIDE = new Set(['map', 'tours', 'moments']);
const FULL = new Set(['map', 'tours']); // on phones these open at full height

export function createShell(app) {
  const { ctx } = app;

  // ---------------- the bar ----------------
  const strip = h('div.mk-bar__strip', { id: 'mk-strip' });
  const logoBtn = h('button.mk-bar__logo', { type: 'button', 'aria-controls': 'mk-strip', on: { click: () => { if (isOpen) { close(); unfold(false); } else unfold(!unfolded); } } }, logo('mk-bar__mark'));
  const nav = h('nav.mk-bar.mk-live', { 'aria-label': t('Main buttons') }, logoBtn, strip);
  const tabBtn = new Map();
  let unfolded = false, unused = 0, over = false;
  /** the strip out of the logo, or back into it */
  function unfold(on, quiet = false) {
    unused = 0;
    if (on === unfolded && !quiet) return;
    unfolded = on;
    nav.classList.toggle('is-out', on);
    strip.inert = !on;
    logoBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
    logoBtn.setAttribute('aria-label', on ? t('Fold the menu') : t('Menu'));
    logoBtn.title = logoBtn.getAttribute('aria-label');
    if (!on && strip.contains(document.activeElement)) logoBtn.focus({ preventScroll: true });
    if (!quiet) updateFree();
  }
  for (const [k, v] of [['pointerenter', true], ['pointerleave', false]]) nav.addEventListener(k, (e) => { if (e.pointerType === 'mouse') over = v; });

  // ---------------- the panel ----------------
  const title = h('h2.mk-panel__title', { tabindex: '-1' });
  const backBtn = h('button.mk-panel__btn', { type: 'button', on: { click: () => back() } }, ico('prev'), h('span', t('Back')));
  const closeBtn = h('button.mk-panel__btn.mk-panel__close', { type: 'button', on: { click: () => close() } }, h('span', t('Close')), ico('close'));
  const grab = h('div.mk-panel__grab', { 'aria-hidden': 'true' });
  const head = h('header.mk-panel__head', backBtn, title, closeBtn);
  const cardView = h('div.mk-view.mk-scroll', { 'data-view': 'card' });
  const searchView = h('div.mk-view.mk-scroll', { 'data-view': 'search' });
  const body = h('div.mk-panel__body', cardView, searchView);
  const el = h('section.mk-panel.mk-live', { role: 'dialog', 'aria-modal': 'false', hidden: true, id: 'mk-panel' }, grab, head, body);

  // ---------------- sections: the tabs and the pages (from the registry) ----------------
  const views = new Map(); // id -> { rec, el, inst }
  function rebuild() {
    const recs = app.modules.sections();
    const ids = new Set(recs.map((r) => r.def.section.id));
    for (const [id, v] of views) if (!ids.has(id)) { v.inst?.dispose?.(); v.el.remove(); views.delete(id); }
    for (const rec of recs) {
      const s = rec.def.section;
      const v = views.get(s.id);
      if (v) { v.rec = rec; continue; }
      const vel = h(`div.mk-view${s.noScroll ? '' : '.mk-scroll'}`, { 'data-view': 'section', 'data-section': s.id });
      body.append(vel);
      views.set(s.id, { rec, el: vel, inst: null });
    }
    fill(strip, TABS.filter((id) => views.has(id)).map((id) => {
      const s = views.get(id).rec.def.section;
      const b = h('button.mk-bar__b', { type: 'button', 'data-section': id, 'aria-expanded': 'false', 'aria-controls': 'mk-panel', on: { click: () => (isOpen && stack[0]?.id === id && stack.length === 1 ? close() : open(id, { from: 'nav' })) } },
        ico(s.icon), h('span.mk-bar__t', app.modules.t(s.label)));
      tabBtn.set(id, b);
      return b;
    }));
    mark();
  }

  // ---------------- state ----------------
  let isOpen = false;
  let stack = []; // [{ type: 'section' | 'card' | 'search', id?, card?, ref?, state? }]
  let lastTab = null, detent = 'half', invoker = null, shown = null;
  const top = () => stack[stack.length - 1] || null;

  // the browser's Back
  hist.onBack = () => { if (isOpen) back({ fromHistory: true }); };

  // ---------------- views ----------------
  const viewEl = (e) => (!e ? null : e.type === 'card' ? cardView : e.type === 'search' ? searchView : views.get(e.id)?.el || null);
  function sectionInst(id) {
    const v = views.get(id);
    if (!v) return null;
    if (!v.inst) v.inst = app.modules.call(v.rec, 'section.mount', v.rec.def.section.mount, v.el, v.rec.api) || {};
    return v.inst;
  }
  const labelOf = (e) => (e?.type === 'section' ? app.modules.t(views.get(e.id)?.rec.def.section.label) : e?.type === 'search' ? t('Search') : '');
  function showTop(opts = {}) {
    const e = top();
    for (const v of body.children) v.classList.toggle('is-current', v === viewEl(e));
    const sid = e?.type === 'section' ? e.id : null;
    el.dataset.view = e?.type || '';
    el.dataset.section = sid || '';
    // the map and the lists of pictures get a wider panel (before the map's show hook, which fits the plan to its size)
    el.classList.toggle('is-wide', WIDE.has(sid));
    if (app.layout.isSheet) setDetent(opts.detent || (FULL.has(sid) || e?.type === 'search' || views.get(sid)?.rec.def.section.fullDetent ? 'full' : opts.back || opts.keepDetent ? detent : stack.length > 1 && detent === 'full' ? 'full' : 'half'), true);
    if (shown && shown !== sid) { try { views.get(shown)?.inst?.hide?.(); } catch (err) { console.error('[ui] section hide', err); } }
    if (sid) {
      if (TABS.includes(sid)) lastTab = sid;
      const inst = sectionInst(sid);
      try { inst?.show?.(opts); } catch (err) { console.error('[ui] section show', err); }
    }
    shown = sid;
    const name = labelOf(e);
    title.textContent = name;
    title.hidden = !name;
    el.setAttribute('aria-label', name || (e?.card ? app.titleOf(e.ref) : ''));
    backBtn.hidden = stack.length < 2;
    mark();
    updateFree();
    applyInput();
    app.onView?.(e);
  }
  function mark() {
    for (const [id, b] of tabBtn) {
      const on = isOpen && (stack[0]?.type === 'section' ? stack[0].id : null) === id;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-expanded', on ? 'true' : 'false');
    }
  }

  // ---------------- the phone sheet's height ----------------
  const barH = () => (app.layout.mode === 'sheet-portrait' ? nav.offsetHeight : 0);
  /** the strip's height, which grows with the letters, for what stands above it (CSS) */
  function measure() { const v = `${nav.offsetHeight}px`; if (nav.offsetHeight && app.root.style.getPropertyValue('--mk-bar-h') !== v) app.root.style.setProperty('--mk-bar-h', v); }
  // (its letters may come after it: the panel over it is fitted then, not at the next chance)
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => measure()).observe(nav);
  function offsets() {
    const H = el.offsetHeight || innerHeight * 0.9;
    return { full: 0, half: Math.max(0, H - (innerHeight - barH()) * 0.6) };
  }
  function setDetent(d, quiet = false) {
    detent = d === 'full' ? 'full' : 'half';
    el.dataset.detent = detent;
    if (app.layout.mode === 'sheet-portrait') el.style.setProperty('--mk-sheet-off', `${detent === 'full' ? 0 : Math.round(offsets().half)}px`);
    else el.style.removeProperty('--mk-sheet-off');
    if (!quiet) { updateFree(); applyInput(); app.onView?.(top()); }
  }
  sheetDrag(el, [grab, head], {
    axis: 'y',
    enabled: () => isOpen && app.layout.mode === 'sheet-portrait',
    detents: () => { const o = offsets(); return [{ id: 'full', offset: 0 }, { id: 'half', offset: o.half }]; },
    current: () => detent,
    set: (d) => setDetent(d),
    close: () => close(),
  });

  // ---------------- what the panel leaves free ----------------
  function updateFree() {
    measure();
    const b = nav.getBoundingClientRect(), hidden = nav.hidden || app.barHidden?.();
    const f = { l: 0, r: 0, t: 0, b: 0 };
    // (on an upright phone what comes and goes at the bottom stands over the logo too; in a wider window beside it, unless the strip is out and leaves no room)
    if (!hidden && (app.layout.mode === 'sheet-portrait' || (unfolded && !isOpen && innerWidth < b.width * 3.4))) f.b = innerHeight - b.top;
    const tour = app.tours?.running ? app.tours.el.getBoundingClientRect() : null;
    if (tour?.width) {
      // (the map leaves the upper corner to a card that was put there)
      const map = app.tours.mapEl;
      map.classList.toggle('is-low', tour.top < innerHeight * 0.3 && tour.bottom < innerHeight * 0.72 && (app.layout.mode === 'sheet-portrait' || (app.layout.isSheet ? tour.left < innerWidth * 0.25 : app.root.dir === 'rtl' ? tour.left < 230 : tour.right > innerWidth - 230)));
      // (in a wide window the card stands in the corner: the middle is free; one put into the middle leaves both sides as they are)
      if (app.layout.isSheet && !app.tours.mini) {
        if (innerHeight - tour.bottom < 60) f.b = innerHeight - tour.top; else if (tour.top < 60) f.t = tour.bottom;
        // (the tour's map, made large, takes the other end of a phone)
        const m = app.layout.mode === 'sheet-portrait' && map.dataset.size === 'large' && !map.hidden ? map.getBoundingClientRect() : null;
        if (m?.height) { if (map.classList.contains('is-low')) f.b = innerHeight - m.top; else f.t = m.bottom; }
      }
    }
    if (isOpen) {
      if (app.layout.mode === 'sheet-portrait') f.b = barH() + (detent === 'full' ? el.offsetHeight : (innerHeight - barH()) * 0.6);
      else {
        const p = el.getBoundingClientRect();
        if (p.left + p.width / 2 < innerWidth / 2) f.l = p.right; else f.r = innerWidth - p.left;
      }
    }
    app.layout.setFree(f);
    // the thumb stick waits in the lower left of what is free, over the logo; not under a full sheet, nor in the drone's picture
    const r = Math.max(44, Math.min(70, Math.min(innerWidth, innerHeight) * 0.12));
    // (a tour's card pushes it up only where it lies on it)
    let low = Math.max(tour?.width ? 0 : f.b, app.root.dir === 'rtl' || hidden ? 0 : innerHeight - b.top);
    if (tour?.width && tour.left < r * 2 + 30 && tour.bottom > innerHeight - low - r * 2 - 26) low = innerHeight - tour.top;
    const room = innerHeight - low - f.t > r * 2 + 90 && !app.welcomeOpen?.() && !fullScreen() && !app.tours?.flying && !app.travel?.trip;
    ctx.player?.setStick?.(room ? { x: f.l + r + 22, y: innerHeight - low - r - 18 } : null, { l: f.l, r: innerWidth - f.r });
    app.onFree?.();
  }
  /** the panel covers (nearly) the whole screen: a phone's full sheet */
  const fullScreen = () => isOpen && app.layout.mode === 'sheet-portrait' && detent === 'full';

  // ---------------- the player's input beside the panel ----------------
  function applyInput() {
    const P = ctx.player;
    if (!P?.setInputEnabled) return;
    try {
      if (app.welcomeOpen?.() || fullScreen()) {
        if (P.locked) app.expectUnlock();
        P.setInputEnabled(false);
      } else if (isOpen) {
        // walk on and look round beside the panel; no captured mouse, and the gamepad drives the panel
        P.setInputEnabled({ keys: true, move: true, look: true, touch: true, pointerLock: false, pad: false });
        if (P.locked) { app.expectUnlock(); P.unlock?.(); }
      } else P.setInputEnabled(true);
    } catch (e) { console.error('[ui] setInputEnabled', e); }
  }

  // ---------------- open / back / close ----------------
  function ensureOpen(opts) {
    if (isOpen) return false;
    isOpen = true;
    unfold(true);
    const a = document.activeElement;
    invoker = (opts.from instanceof Element ? opts.from : null) || (a && a !== document.body && app.root.contains(a) ? a : null);
    el.hidden = false;
    app.root.classList.add('mk-open');
    measure(); // (the bar under an open panel has another height: the map is drawn once, at its right size)
    stack = [];
    hist.push();
    if (ctx.player?.locked) { app.expectUnlock(); try { ctx.player.unlock?.(); } catch { /* ignore */ } }
    return true;
  }
  /** a view about to be covered keeps its state, so Back shows it as it was */
  function cover(e) {
    if (!e) return;
    e.scroll = viewEl(e)?.scrollTop || 0;
    if (e.type === 'section') { try { e.state = views.get(e.id)?.inst?.state?.() || null; } catch { /* ignore */ } }
  }
  /** open a tab (it becomes the only level) or a page (over the current view) */
  function open(id, opts = {}) {
    if (!views.has(id)) return false;
    const fresh = ensureOpen(opts);
    const e = { type: 'section', id };
    if (fresh) stack = [e];
    else if (TABS.includes(id)) { while (stack.length > 1) { stack.pop(); hist.pop(); } if (stack[0]?.type === 'card') app.onCardClose?.(); stack[0] = e; }
    else {
      const i = stack.findIndex((x) => x.type === 'section' && x.id === id);
      if (i >= 0) while (stack.length - 1 > i) { stack.pop(); hist.pop(); }
      else { cover(top()); stack.push(e); hist.push(); }
    }
    showTop(opts);
    if (!opts.section && !opts.topic && !opts.scrollTo) { const v = viewEl(e); if (v && !fresh && !views.get(id).rec.def.section.noScroll) v.scrollTop = 0; }
    focusView(fresh, opts);
    ctx.bus.emit('ui:menu', { open: true, section: id });
    return true;
  }
  function pushView(e, opts = {}) {
    const fresh = ensureOpen(opts);
    if (fresh) stack = [e];
    else if (top()?.type === e.type && e.type === 'search') stack[stack.length - 1] = e;
    else { cover(top()); stack.push(e); hist.push(); }
    if (stack.length > 12) stack.splice(1, 1);
    showTop(opts);
    if (e.type !== 'search') focusView(fresh, { ...opts, from: opts.from ?? (fresh ? null : 'nav') });
    ctx.bus.emit('ui:menu', { open: true, section: null });
  }
  /** focus moves into the panel when it was opened from the interface; the world keeps it when opened from the world, so
   * its keys go on working */
  function focusView(fresh, opts) {
    const into = opts.focus !== false && (opts.from === 'nav' || (fresh && invoker));
    if (!into) return;
    requestAnimationFrame(() => {
      const e = top();
      const f = e?.type === 'card' ? e.card?.el.querySelector('.mk-card__title') : views.get(e?.id)?.inst?.focusTarget?.() || title;
      f?.focus?.({ preventScroll: true });
    });
  }
  function back({ fromHistory = false } = {}) {
    if (!isOpen) return false;
    const e = top();
    if (e?.type === 'section' && views.get(e.id)?.inst?.onEscape?.()) { if (fromHistory) hist.push(); return true; }
    if (stack.length <= 1) { close({ fromHistory }); return true; }
    const was = stack.pop();
    if (!fromHistory) hist.pop();
    if (was.type === 'card') app.onCardClose?.();
    const n = top();
    if (n.type === 'card') cardView.replaceChildren(n.card.el);
    showTop({ back: true, state: n.state || null });
    const v = viewEl(n);
    if (v) { v.scrollTop = n.scroll || 0; }
    requestAnimationFrame(() => {
      if (!app.root.contains(document.activeElement) && document.activeElement !== document.body) return;
      (n.type === 'card' ? n.card.el.querySelector('.mk-card__title') : title)?.focus?.({ preventScroll: true });
    });
    ctx.bus.emit('ui:menu', { open: true, section: n.type === 'section' ? n.id : null });
    return true;
  }
  function close({ fromHistory = false } = {}) {
    if (!isOpen) return false;
    isOpen = false;
    unused = 0;
    if (shown) { try { views.get(shown)?.inst?.hide?.(); } catch { /* ignore */ } shown = null; }
    const cards = stack.some((e) => e.type === 'card');
    stack = [];
    if (!fromHistory || hist.depth > 0) hist.clear();
    if (cards) { cardView.replaceChildren(); app.onCardClose?.(); }
    el.classList.remove('is-wide');
    app.root.classList.remove('mk-open');
    const hadFocus = el.contains(document.activeElement);
    el.hidden = true;
    mark();
    updateFree();
    applyInput();
    app.onClose?.();
    const inv = invoker;
    invoker = null;
    if (hadFocus) {
      if (inv?.isConnected && inv.offsetParent !== null) inv.focus({ preventScroll: true });
      else document.activeElement?.blur?.();
    }
    ctx.bus.emit('ui:menu', { open: false, section: null });
    return true;
  }

  // ---------------- cards ----------------
  function openCard(card, opts = {}) {
    const r = renderCard(app, card, opts.cardOpts || {});
    cardView.replaceChildren(r.el);
    pushView({ type: 'card', ref: refStr(parseRef(card.ref)), card: r }, opts);
    cardView.scrollTop = 0;
    return r;
  }

  // ---------------- 4 Hz ----------------
  let slow = 1;
  function tick(dt) {
    if (unfolded && !isOpen) {
      // (it stays while it is looked at: the mouse on it, or a keyboard's place in it)
      if (over || nav.contains(document.activeElement) || app.barHidden?.() || app.welcomeOpen?.()) unused = 0;
      else if ((unused += Math.min(dt, 1)) > FOLD) unfold(false);
    }
    if (!isOpen) return;
    const e = top();
    const inst = e?.type === 'section' ? views.get(e.id)?.inst : null;
    inst?.tick?.(dt);
    slow += dt;
    if (slow < 0.25) return;
    slow = 0;
    if (inst) { try { inst.update?.(); } catch (err) { console.error('[ui] section update', err); } }
    if (e?.type === 'card') e.card?.update();
  }

  const offMods = app.modules.onChange(rebuild);
  unfold(false, true);
  const barRo = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
  barRo?.observe(nav);
  listen(window, 'resize', () => { requestAnimationFrame(() => { if (isOpen && app.layout.isSheet) setDetent(detent, true); updateFree(); }); });

  return {
    el, nav, searchView, cardView, unfold,
    get unfolded() { return unfolded; },
    /** as if the strip had not been used for so many seconds (the checks) */
    idle(s) { unused += s; },
    rebuild, open, close, back, pushView, openCard, tick, setDetent, updateFree, applyInput, fullScreen, sectionInst,
    get isOpen() { return isOpen; },
    get view() { return top(); },
    get stack() { return stack.slice(); },
    get lastTab() { return lastTab; },
    get detent() { return detent; },
    sectionIds: () => [...views.keys()],
    /** the text size changed: the sheet's height and the free area with it */
    relayout() { if (isOpen && app.layout.isSheet) setDetent(detent, true); updateFree(); },
    dispose() { offMods(); barRo?.disconnect(); hist.clear(); for (const v of views.values()) { try { v.inst?.dispose?.(); } catch { /* ignore */ } } },
  };
}
