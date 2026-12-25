// The Map: the plan of the Mount drawn from ctx.site, more of it the nearer one draws; the names that have room
// (map/labels.js); what is going on, as badges (map/badges.js); where you are; the route of a walk; and a tap on a place
// to go there. Under the plan: walking or the bird's-eye view, the list of places, closer and farther, where I am.
//
// How it stays quick (docs/interface-core.md "The map", measured by src/ui/dev/maptest.mjs): all that is on the plan lies
// in one layer. A gesture only moves and scales that layer, once a frame, and draws nothing. When the view has been still
// for a moment the plan is drawn sharp for it, in steps within a time budget (map/plan.js), then the names and badges are
// placed; a new gesture drops what is left of that work. Behind the sharp sheet lies one small picture of the whole
// Mount, so a fast drag never shows a hole. While the map is closed there is no work at all, and only that small picture is kept.
import { h, setText } from './dom.js';
import { ico } from './console/icons.js';
import { AMAH } from '../core/units.js';
import { planSteps, obstacles, sanctuaryBlock } from './map/plan.js';
import { createView } from './map/view.js';
import { layoutLabels, labelPlacer, clearMeasureCache, warmPlace, CLEAR } from './map/labels.js';
import { groupActs, spanOf, HIT } from './map/badges.js';
import { peopleMarks, KINDS } from './map/people.js';
import { t, isHe } from './i18n/index.js';
import { placeName, isSimple } from './plain.js';
import { createCard } from './map/card.js';
import { nearView, alongPath } from './map/near.js';

const STILL = 150, HELD = 300; // ms without movement before the plan is drawn again: hands off it, and with a finger still down
const ASIDE = [0, -20, 20, -40, 40, -60, 60, -80, 80];
const BUDGET = 6, AT_ONCE = 40, FIRST = 4; // ms of drawing in one frame: after a gesture, while the map is opening, and with its panel
const MARGIN = 0.06; // the sheet reaches this much beyond the view on each side
const UNDER = 320;   // px: the small picture behind it
const SCALES = [2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
const BIG_ZONE = 60; // amot: a tap in a place at least this wide in both directions remembers the exact spot
const PEOPLE_FROM = 13; // px an amah: near enough to tell one person from another

// ---------------- which places ask for a name ----------------
const COURTS = ['heichal', 'mizbeach', 'ezrat-nashim', 'azarah', 'ezrat-yisrael', 'ezrat-kohanim'];
const PARTS = ['heichal', 'mizbeach', 'kodesh-hakodashim', 'ulam', 'kevesh', 'kiyor', 'ulam-steps', 'taim', 'beit-hachalifot', 'slaughter-zone'];
const FAR_GATES = ['gate-shushan', 'gate-tadi', 'gate-kiponus', 'gate-chuldah-w', 'gate-chuldah-e'];
const AROUND = new Set(['outside', 'kidron', 'har-hamishchah', 'parah-causeway']);
const ON_IT_ONLY = new Set(['heichal', 'ulam', 'taim', 'amah-traksin', 'mesibah', 'stoa', 'soreg', 'chel', 'har-habayit', ...COURTS.slice(2)]);
/** these may stand off from their place with a thin line to it, at any scale */
const LEAD = new Set(['heichal', 'mizbeach', 'ezrat-nashim', 'azarah', 'ulam', 'kodesh-hakodashim', 'kiyor', 'ulam-steps', 'kevesh', 'taim', 'beit-hachalifot']);
/** ground a neighbour's name may stand on */
const OPEN = new Set(['har-habayit', 'chel', 'soreg', 'azarah', 'ezrat-nashim', 'bein-haulam-lamizbeach', 'outside', 'stoa', 'parah-causeway']);
/** narrow courts: a room's name lying on them would read as theirs, that of something standing in them does not */
const NARROW = new Set(['ezrat-yisrael', 'ezrat-kohanim', 'slaughter-zone']);

export function createMapPanel(app) {
  const { ctx, data } = app;
  const { engine } = ctx;
  const textScale = () => (+ctx.settings.get('textSize') || 100) / 100;

  // ---------------- the parts ----------------
  const under = h('canvas.mk-mapv__under', { 'aria-hidden': 'true' });
  const sheet = h('canvas.mk-mapv__sheet', { 'aria-hidden': 'true' });
  const SVG = 'http://www.w3.org/2000/svg';
  const S = (tag, cls) => { const e = document.createElementNS(SVG, tag); if (cls) e.setAttribute('class', cls); return e; };
  const over = S('svg', 'mk-mapv__over');
  over.setAttribute('aria-hidden', 'true');
  const pFig = KINDS.map((k) => S('path', `mk-fig mk-fig--${k}`));
  const pAct = S('path', 'mk-mo-act'), pHover = S('path', 'mk-mo-hover'), pSel = S('path', 'mk-mo-sel'), pRoute0 = S('path', 'mk-mo-route0'), pRoute = S('path', 'mk-mo-route'), pLead = S('path', 'mk-mo-lead'), pTo = S('circle', 'mk-mo-to'), pSpot = S('path', 'mk-mo-spot');
  pTo.setAttribute('r', '7');
  over.append(pAct, ...pFig, pLead, pHover, pSel, pRoute0, pRoute, pTo, pSpot);
  const names = h('div.mk-mapv__names', { 'aria-hidden': 'true' });
  const badges = h('div.mk-mapv__badges');
  const me = h('div.mk-mapme', { 'aria-hidden': 'true', html: '<svg viewBox="-60 -60 120 120"><path class="mk-mapme__cone" d="M0 0 L-42 -34 A54 54 0 0 1 42 -34 Z"/><path class="mk-mapme__a" d="M0 -13 L9 9 L0 4.5 L-9 9 Z"/></svg>' });
  const layer = h('div.mk-mapv__layer', under, sheet, over, names, me, badges);
  const edge = h('div.mk-mapedge', { 'aria-hidden': 'true', hidden: true, html: '<svg viewBox="-16 -16 32 32"><circle r="14"/><path d="M8 0 L-4 -6 L-1 0 L-4 6 Z"/></svg>' });
  const tip = h('div.mk-mapv__tip', { 'aria-hidden': 'true' });
  const hintId = `mk-maphint-${Math.random().toString(36).slice(2, 7)}`;
  const stage = h('div.mk-mapv__stage', {
    tabindex: '0', role: 'application', 'aria-roledescription': t('map'), 'aria-label': t('Map of the Temple'), 'aria-describedby': hintId,
  }, layer, edge, tip);
  const hint = h('p.sr-only', { id: hintId }, t('The arrow keys move the map, plus and minus zoom, zero shows all of it, Enter walks to the chosen place. The same places are in the list under the map.'));
  const live = h('div.sr-only', { 'aria-live': 'polite' });
  const presetSeg = h('div.mk-seg.mk-mapv__presets', { role: 'group', 'aria-label': t('Show') });
  const vp = h('div.mk-mapv', stage, presetSeg, hint, live);

  const svgIcon = (inner) => h('span.mk-ib', { html: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">${inner}</svg>` });
  const zoomBtn = (label, icon, fn) => h('button.mk-btn.mk-mapv__btn', { type: 'button', 'aria-label': label, title: label, on: { click: fn } }, icon);
  const wayBtn = (up, icon, label) => h('button', { type: 'button', 'aria-pressed': 'false', on: { click: () => { (up ? app.birdseye.up() : app.birdseye.down()).then(paintWay); } } }, ico(icon), h('span', label));
  const wWalk = wayBtn(false, 'walk', t('Walk')), wBird = wayBtn(true, 'fly', t('Bird’s-eye'));
  const scaleBar = h('i'), scaleTxt = h('span');
  const keyNow = h('span.mk-mapfoot__k', h('span', h('i.lg-now'), t('Happening now')), h('span', h('i.lg-you'), t('You')));
  const keyWho = h('span.mk-mapfoot__k.mk-mapfoot__who', { hidden: true }, [['kohen', t('Kohen')], ['levite', t('Levite')], ['man', t('Israelite')], ['woman', t('Woman')], ['animal', t('Animal')]].map(([k, w]) => h('span', h(`i.lg-${k}`), w)));
  const foot = h('div.mk-mapfoot',
    h('div.mk-mapfoot__row',
      h('div.mk-seg.mk-mapfoot__way', { role: 'group', 'aria-label': t('How to look') }, wWalk, wBird),
      h('button.mk-btn.mk-mapfoot__list', { type: 'button', 'aria-label': t('List of places'), on: { click: () => app.open('places', { from: 'nav' }) } }, ico('list'), h('span', t('List'))),
      h('div.mk-mapfoot__zoom', { role: 'group', 'aria-label': t('Closer or farther') },
        zoomBtn(t('Farther'), svgIcon('<path d="M6 12h12"/>'), () => zoomStep(1 / view.STEP)),
        zoomBtn(t('Closer'), svgIcon('<path d="M12 6v12M6 12h12"/>'), () => zoomStep(view.STEP)),
        zoomBtn(t('Where I am'), svgIcon('<circle cx="12" cy="12" r="3" fill="currentColor"/><circle cx="12" cy="12" r="7"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5"/>'), () => centerOnMe()))),
    h('p.mk-mapfoot__key', keyNow, keyWho, h('span.mk-mapscale', { 'aria-hidden': 'true' }, h('b.mk-mapnorth', t('N'), svgIcon('<path d="M12 20V5M6.5 10.5L12 4.5l5.5 6"/>')), scaleBar, scaleTxt)));
  const body = h('div.mk-mapbody', vp, foot);
  let wayUp = null;
  function paintWay() {
    const up = app.birdseye.on;
    if (up === wayUp) return;
    wayUp = up;
    wWalk.setAttribute('aria-pressed', up ? 'false' : 'true');
    wBird.setAttribute('aria-pressed', up ? 'true' : 'false');
  }

  // ---------------- state ----------------
  let things = [], figs = 0;
  let model = null, view = null, card = null, warm = null;
  let W = 0, H = 0, dpr = 1, top = 0; // the stage in css px; what the row of presets takes of it
  let isOpen = false, firstOpen = true;
  let v0 = { cx: 0, cy: 0, k: 1 };    // the view the layer was last drawn for
  let raf = 0, lastTs = 0, lastChange = 0, moved = false, stale = false, relabel = false, job = null, scaling = false, held = false, frozen = false;
  let underDone = false;
  let sel = null, hover = null;       // { id, spot }, a hit
  let revealTimer = 0, tapTimer = 0, step = 0;
  let placed = [], groups = [];
  let activity = { byZone: new Map(), events: [], acts: [], key: '' };
  let trip = null;                    // { key, path: [[X, Y] …] | null, target: [X, Y] }
  const mine = { X: 0, Y: 0, h: 0, x: 0, y: 0, off: false, ex: 0, ey: 0 }; // the visitor: site, layer px, the edge mark
  const cache = new Map();            // names placed before, by view, language, hour and choice
  const stats = { frames: 0, draws: 0, dropped: 0, drawMs: 0, longest: 0, labelMs: 0, places: 0, first: 0, done: 0, ready: false };

  function build() {
    model = app.mapModel(); // (a place's middle is worked out when it is first asked for: placeOf)
    things = app.mapThings();
    view = createView({
      el: stage, size: () => size, insets: () => pads, bounds, home, least: 0.8, kMax: 72,
      reduced: () => app.reducedMotion(),
      onChange: () => { moved = true; lastChange = performance.now(); if (job) { job = null; stale = true; stats.dropped++; } hideTip(); wake(); },
      onTap: tap, onZoomTap: () => clearTimeout(tapTimer), onHover: hoverAt,
      onLeave: () => { setHover(null); },
    });
    for (const [k, p] of Object.entries(model.presets)) {
      presetSeg.append(h('button', { type: 'button', 'data-preset': k, 'aria-pressed': 'false', on: { click: () => fitPreset(k) } }, p.label));
    }
    card = createCard(app, {
      model,
      onClose: () => deselect(true),
      onGo: (id, how) => app.travel.goZone(id, how),
      onSpot: (spot, how) => goSpot(spot, how),
      onInfo: (id) => app.card(`zone:${id}`),
      onSelect: (id) => select(id, { fly: true }),
      onEvent: (ev) => app.card(`event:${ev.id}`),
    });
    body.append(card.el);
    // the card grows as its rows arrive: the chosen place is kept clear of it
    let cardH = 0;
    new ResizeObserver(() => {
      if (!isOpen || card.el.hidden) return;
      const hh = card.el.offsetHeight;
      if (Math.abs(hh - cardH) < 4) return;
      cardH = hh;
      measure();
      relabel = true;
      wake();
      if (sel?.id) { const z = placeOf(sel.id), p = sel.spot || z?.anchor; if (p) view.ensureVisible(p[0], p[1], 40); }
    }).observe(card.el);
    new ResizeObserver(() => { if (isOpen) resize(); }).observe(stage);
    // letters are measured again when the right ones have come (another script loads its own file later)
    const letters = () => { clearMeasureCache(); cache.clear(); relabel = true; if (isOpen) wake(); };
    document.fonts?.ready?.then(letters);
    document.fonts?.addEventListener?.('loadingdone', letters);
  }
  const placeOf = (id) => { const z = model?.get(id); return z ? model.anchorOf(z) : null; };
  const size = { W: 0, H: 0 }, pads = { l: 0, t: 0, r: 0, b: 0 };

  /** the middle of the view stays on the Mount (or between it and the visitor, or the place chosen, beyond it) */
  function home() {
    const r = model.presets.mount.rect, out = [[r[0][0], r[0][1]], [r[1][0], r[1][1]]];
    const add = (X, Y) => { out[0][0] = Math.min(out[0][0], X - 30); out[0][1] = Math.min(out[0][1], Y - 30); out[1][0] = Math.max(out[1][0], X + 30); out[1][1] = Math.max(out[1][1], Y + 30); };
    readMe();
    add(mine.X, mine.Y);
    const z = sel?.id && AROUND.has(sel.id) ? placeOf(sel.id) : null;
    if (z?.anchor) add(z.anchor[0], z.anchor[1]);
    return out;
  }
  const bounds = home;

  /** what lies on the stage: the switch at its top, the chosen place's card */
  let cardBox = null;
  const behindCard = (x, y) => cardBox && x > cardBox[0] && x < cardBox[2] && y > cardBox[1] && y < cardBox[3];
  function measure() {
    const sr = stage.getBoundingClientRect(), pr = presetSeg.getBoundingClientRect();
    top = pr.width ? pr.bottom - sr.top + 6 : 0;
    pads.t = top; pads.b = 0; pads.r = 0;
    cardBox = null;
    if (card && !card.el.hidden) {
      const c = card.el.getBoundingClientRect();
      pads.b = Math.max(0, sr.bottom - c.top + 6);
      cardBox = [c.left - sr.left, c.top - sr.top, c.right - sr.left, c.bottom - sr.top];
    }
  }
  function resize() {
    const w = stage.clientWidth, hh = stage.clientHeight, d = Math.min(2, devicePixelRatio || 1);
    if (!w || !hh) return;
    measure();
    if (w === W && hh === H && d === dpr && sheet.width > 1) return;
    W = size.W = w; H = size.H = hh; dpr = d;
    // (never more than 8 million device pixels, however large the window)
    while (W * H * dpr * dpr * (1 + 2 * MARGIN) ** 2 > 8e6 && dpr > 1) dpr = Math.max(1, dpr - 0.25);
    sheet.width = Math.round(W * (1 + 2 * MARGIN) * dpr);
    sheet.height = Math.round(H * (1 + 2 * MARGIN) * dpr);
    sheet.style.cssText = `left:${-W * MARGIN}px;top:${-H * MARGIN}px;width:${sheet.width / dpr}px;height:${sheet.height / dpr}px`;
    view.clamp();
    stale = true;
    lastChange = 0;
    wake();
  }

  // ---------------- one frame ----------------
  function wake() { if (!raf && isOpen) raf = requestAnimationFrame(frame); }
  function frame(ts) {
    raf = 0;
    if (!isOpen || !W) return;
    const dt = Math.min(0.1, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    stats.frames++;
    if (view.step(dt)) { moved = true; lastChange = performance.now(); }
    if (moved) { moved = false; stale = true; follow(); beside(true); }
    if (job) runJob();
    else if (view.gliding) { /* the layer follows; nothing to draw */ }
    else if (stale) { if (performance.now() - lastChange >= (view.held ? HELD : STILL)) redraw(); }
    else if (relabel) { relabel = false; job = [overlay, layoutAll]; stats.labelMs = 0; runJob(); }
    if (view.gliding || stale || job) wake(); else { lastTs = 0; beside(false); }
  }
  /** move and scale the layer to where the view is now */
  function follow() {
    const s = view.state, f = s.k / v0.k;
    layer.style.transform = `translate(${W / 2 - (f * W) / 2 + (v0.cx - s.cx) * s.k}px,${H / 2 - (f * H) / 2 - (v0.cy - s.cy) * s.k}px) scale(${f})`;
    const far = f > 1.35 || f < 0.74;
    if (far !== scaling) { scaling = far; layer.classList.toggle('is-scaling', far); }
    if (!edge.hidden) edge.hidden = true;
  }
  /** beside the live view (a wide window) the scene draws fewer frames while the map moves; under a phone's map, none */
  function beside(on) {
    if (on === held) return;
    held = on;
    pace();
  }
  // (it waits while the map opens; under a phone's map it goes on, unseen, at a slower beat)
  const pace = () => { engine.passingCap = fresh() ? 0 : isOpen && job && !stats.done ? 5 : frozen ? 12 : held ? 15 : 0; };
  // after a jump of the clock the scene is drawn for that hour before it is held back again
  let jumpAt = -1e9, jumpFrame = -9;
  const fresh = () => performance.now() - jumpAt < 700 || engine.frame - jumpFrame < 3;
  for (const e of ['time:jump', 'time:date']) ctx.bus.on(e, () => { jumpAt = performance.now(); jumpFrame = engine.frame; if (isOpen) { freeze(false); pace(); } });
  function freeze(on) {
    if (on && fresh()) on = false;
    if (on === frozen || (on && !engine.drawing)) return;
    frozen = on;
    engine.drawing = !on;
    pace();
  }

  // ---------------- drawing ----------------
  const farK = () => 0.8 * fitK(model.presets.courts.rect);
  /** 1 the whole Mount · 2 the courts · 3 rooms · 4 inside · 5 closest */
  function stepOf(k) { const f = farK(); return k < f ? 1 : k < partsK(f) ? 2 : k < 6 ? 3 : k < 14 ? 4 : 5; }
  // (from here on the Sanctuary shows its own rooms; before, it is one plain block)
  const partsK = (f = farK()) => Math.max(1.9, f * 1.56);
  const partsOf = (k) => { const p = partsK(); return Math.max(0, Math.min(1, (k / p - 0.93) / 0.07)); };
  // (the Temple as one plain block only where its courts would be smaller than a thumb: never an empty square)
  const farness = (k) => Math.max(0, Math.min(1, (0.42 - k) / 0.08));
  function fitK(r) {
    return Math.min((W - 28) / (r[1][0] - r[0][0]), (H - top - 28) / (r[1][1] - r[0][1]));
  }
  function redraw(ms) {
    stale = relabel = moved = false;
    const s = view.state;
    v0 = { cx: s.cx, cy: s.cy, k: s.k };
    layer.style.transform = '';
    if (scaling) { scaling = false; layer.classList.remove('is-scaling'); }
    const g = sheet.getContext('2d', { alpha: false }), w = sheet.width / dpr, hh = sheet.height / dpr;
    job = planSteps(ctx, model, { g, k: s.k, x0: s.cx - (W / 2 + W * MARGIN) / s.k, y1: s.cy + (H / 2 + H * MARGIN) / s.k, w, h: hh, dpr, far: farness(s.k), parts: partsOf(s.k), things, land: ctx.landMap, first: !stats.done && !underDone });
    // as the map opens, the small picture made beforehand stands in for the plan until that is whole
    const stand = !stats.done && underDone;
    sheet.style.visibility = stand ? 'hidden' : '';
    if (stand) { placeUnder(); stats.first ||= performance.now(); job.push(() => { sheet.style.visibility = ''; }); } else if (underDone) job.push(placeUnder);
    job.push(...(stats.done ? [] : [computeActivity]), overlay, people, layoutAll);
    if (!underDone) job.push(finish, placeUnder);
    stats.draws++; stats.drawMs = 0; stats.longest = 0; stats.labelMs = 0;
    runJob(ms);
  }
  const finish = () => { if (!stats.done) { stats.done = performance.now(); pace(); } };
  function runJob(budget = stats.done ? BUDGET : AT_ONCE) {
    const t0 = performance.now();
    while (job && job.length) {
      const f = job.shift(), a = performance.now();
      f();
      if (f.names) stats.labelMs += performance.now() - a;
      if (!stats.first) stats.first = performance.now();
      if (performance.now() - t0 > budget) break;
    }
    if (job && !job.length) { job = null; finish(); }
    const ms = performance.now() - t0;
    stats.drawMs += ms; stats.longest = Math.max(stats.longest, ms);
  }
  /** the small picture of the whole Mount and a little of the city behind the sheet */
  function drawUnder() {
    const r = model.presets.mount.rect, p = 150, x0 = r[0][0] - p, y1 = r[1][1] + p, k = UNDER / (r[1][0] - r[0][0] + 2 * p);
    under.width = under.height = UNDER;
    const g = under.getContext('2d', { alpha: false });
    under.at = { x0, y1, w: UNDER / k };
    return planSteps(ctx, model, { g, k, x0, y1, w: UNDER, h: UNDER, far: 0, parts: 0, land: ctx.landMap });
  }
  function placeUnder() {
    if (!underDone) { job.unshift(...drawUnder(), () => { underDone = true; }, placeUnder); return; }
    const a = under.at;
    under.style.cssText = `left:${lx(a.x0)}px;top:${ly(a.y1)}px;width:${a.w * v0.k}px;height:${a.w * v0.k}px`;
  }
  const lx = (X) => (X - v0.cx) * v0.k + W / 2, ly = (Y) => H / 2 - (Y - v0.cy) * v0.k;
  const boxes = (list) => list.map((b) => `M${lx(b[0][0]).toFixed(1)} ${ly(b[1][1]).toFixed(1)}h${((b[1][0] - b[0][0]) * v0.k).toFixed(1)}v${((b[1][1] - b[0][1]) * v0.k).toFixed(1)}h${(-(b[1][0] - b[0][0]) * v0.k).toFixed(1)}Z`).join('');

  /** what changes with the hour and the choice: rooms in use, the chosen place, the route, the visitor */
  function overlay() {
    const s = stepOf(v0.k);
    let d = '';
    if (s > 1) for (const id of activity.byZone.keys()) { const z = model.get(id); if (z && !z.stacked && z.area < 2500) d += boxes([z.main]); }
    pAct.setAttribute('d', d);
    const z = sel?.id && sel.id !== 'outside' ? model.get(sel.id) : null;
    pSel.setAttribute('d', z ? boxes(z.boxes) : '');
    pSpot.setAttribute('d', sel?.spot ? `M${lx(sel.spot[0])} ${ly(sel.spot[1])}c-7 -9 -7 -17 0 -17s7 8 0 17Z` : '');
    drawTrip();
    placeMe(true);
  }
  /** those who are there, very near only; the plan under them is not drawn again */
  function people() {
    if (v0.k < PEOPLE_FROM) {
      if (figs) { figs = 0; for (const p of pFig) { p.d = ''; p.setAttribute('d', ''); } }
      return;
    }
    const mx = W * MARGIN, my = H * MARGIN;
    const m = peopleMarks(ctx.people, { k: v0.k, sx: lx, sy: ly, x0: v0.cx - (W / 2 + mx) / v0.k, x1: v0.cx + (W / 2 + mx) / v0.k, y0: v0.cy - (H / 2 + my) / v0.k, y1: v0.cy + (H / 2 + my) / v0.k }, ctx.schedule?.runtime);
    pFig.forEach((p, i) => { if (p.d !== m.d[i]) { p.d = m.d[i]; p.setAttribute('d', m.d[i]); } });
    figs = m.count + 1;
  }
  function drawTrip() {
    let d = '';
    if (trip) {
      readMe();
      const pts = [[mine.X, mine.Y], ...(trip.path ? trip.path.slice(nearestOnPath(trip.path)) : [trip.target])];
      d = pts.map(([X, Y], i) => `${i ? 'L' : 'M'}${lx(X).toFixed(1)} ${ly(Y).toFixed(1)}`).join('');
      pTo.setAttribute('cx', lx(trip.target[0])); pTo.setAttribute('cy', ly(trip.target[1]));
    }
    pTo.style.display = trip ? '' : 'none';
    pRoute0.setAttribute('d', d); pRoute.setAttribute('d', d);
  }
  function nearestOnPath(path) {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < path.length; i++) { const d = (path[i][0] - mine.X) ** 2 + (path[i][1] - mine.Y) ** 2; if (d < bd) { bd = d; bi = i; } }
    return bi;
  }

  // ---------------- the visitor ----------------
  function readMe() {
    const p = ctx.player?.position;
    if (!p) return false;
    const X = p.x / AMAH, Y = -p.z / AMAH, hd = ctx.player.heading || 0;
    const same = Math.abs(X - mine.X) < 0.15 && Math.abs(Y - mine.Y) < 0.15 && Math.abs(hd - mine.h) < 1;
    if (!same) { mine.X = X; mine.Y = Y; mine.h = hd; }
    return !same;
  }
  /** the arrow on the plan; when it is out of sight, a mark on the edge pointing to it */
  function placeMe(force) {
    if (!readMe() && !force) return;
    me.style.transform = `translate(${lx(mine.X).toFixed(1)}px,${ly(mine.Y).toFixed(1)}px) rotate(${mine.h.toFixed(0)}deg)`;
    if (job || stale || view.gliding) { if (!force) return; }
    const x = lx(mine.X), y = ly(mine.Y), l = 24, t0 = pads.t + 22, r = W - 24, b = H - pads.b - 24;
    mine.x = x; mine.y = y;
    mine.off = x < 8 || y < 8 || x > W - 8 || y > H - pads.b - 8;
    edge.hidden = !mine.off || b <= t0;
    if (edge.hidden) return;
    const cx = (l + r) / 2, cy = (t0 + b) / 2, dx = x - cx, dy = y - cy, f = Math.min((r - l) / 2 / Math.abs(dx || 1e-6), (b - t0) / 2 / Math.abs(dy || 1e-6));
    mine.ex = cx + dx * f; mine.ey = cy + dy * f;
    // (it slides along the edge rather than cover a badge)
    const side = Math.abs(Math.abs(mine.ex - cx) - (r - l) / 2) < 1, x0 = mine.ex, y0 = mine.ey;
    for (const o of ASIDE) {
      const ex = side ? x0 : x0 + o, ey = side ? y0 + o : y0;
      if (ex < l || ex > r || ey < t0 || ey > b || groups.some((g) => Math.hypot(g.x - ex, g.y - ey) < g.R + 16)) continue;
      mine.ex = ex; mine.ey = ey;
      break;
    }
    edge.style.transform = `translate(${mine.ex.toFixed(1)}px,${mine.ey.toFixed(1)}px) rotate(${((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(0)}deg)`;
  }

  // ---------------- what is going on ----------------
  const zonesOf = (ev) => [ev.zone, ...(Array.isArray(ev.zones) ? ev.zones : [])].filter((id) => id && model.get(id));
  const inBox = (r, X, Y) => X > r[0][0] && X < r[1][0] && Y > r[0][1] && Y < r[1][1];
  function areaOf(X, Y) {
    if (inBox(model.temple, X, Y)) { const e = model.get('ezrat-nashim'); return e && X > e.main[0][0] - 2 ? 'en' : 'inner'; }
    return inBox(model.presets.mount.rect, X, Y) ? 'mount' : 'around';
  }
  function computeActivity() {
    const m = ctx.time?.t;
    if (!Number.isFinite(m)) return false;
    const events = data.active(m);
    const key = events.map((e) => e.id).join();
    if (key === activity.key) return false;
    const byZone = new Map(), acts = [];
    for (const ev of events) {
      for (const id of zonesOf(ev)) { if (!byZone.has(id)) byZone.set(id, []); byZone.get(id).push(ev); }
      const p = data.eventPos(ev);
      if (p) acts.push({ ev, X: p[0], Y: p[1], area: areaOf(p[0], p[1]) });
    }
    activity = { byZone, events, acts, key };
    return true;
  }

  // ---------------- names and badges ----------------
  const pool = [];
  function layoutAll() {
    const k = v0.k, s = stepOf(k), scale = textScale(), sc = Math.min(1.3, scale);
    const T = { k, W, H, x: lx, y: ly, X: (px) => (px - W / 2) / k + v0.cx, Y: (py) => v0.cy - (py - H / 2) / k };
    // the badges first: they mark the very spot
    const R1 = 9 * sc, RN = 14 * sc, least = Math.max(HIT, RN * 2 + 13);
    groups = [];
    for (const g of groupActs(activity.acts, k, { far: s === 1, least })) {
      const R = g.acts.length > 1 ? RN : R1, x = lx(g.X), y = ly(g.Y);
      if (x < R + 3 || y < R + 3 || x > W - R - 3 || y > H - R - 3 || (y < top + R && overSwitch(x, R))) continue;
      groups.push({ ...g, x, y, R });
    }
    // among the courts, the Sanctuary and the altar keep their names: a badge in the way moves aside by its own width
    const how = lastHow = howTo(s, T), kept = s === 2 ? keepNames(T, scale, least, how) : [];
    placeMe(true);
    job.unshift(showBadges, () => nameAll(s, k, T, scale, kept, how));
  }
  function showBadges() {
    groups.forEach(showBadge);
    for (let i = groups.length; i < pool.length; i++) pool[i].hidden = true;
  }
  function nameAll(s, k, T, scale, kept, how) {
    // then the names, from what is most sought at this scale
    const key = `${k.toFixed(3)}|${v0.cx.toFixed(1)}|${v0.cy.toFixed(1)}|${W}x${H}|${activity.key}|${sel?.id}|${mine.off ? '' : `${mine.x | 0},${mine.y | 0}`}`;
    const known = cache.get(key);
    if (known) { placed = known; job.unshift(showNames); }
    else {
      const taken = groups.map((g) => ({ l: g.x - g.R, r: g.x + g.R, t: g.y - g.R, b: g.y + g.R }));
      const sw = switchBox();
      if (sw) taken.push({ ...sw, c: 6 });
      if (mine.off) taken.push({ l: mine.ex - 14, r: mine.ex + 14, t: mine.ey - 14, b: mine.ey + 14, c: 4 });
      else taken.push({ l: mine.x - 11, r: mine.x + 11, t: mine.y - 13, b: mine.y + 11, c: 4 });
      for (const n of kept) taken.push(n);
      const t0 = performance.now(), p = labelPlacer(wanted(s).filter((x) => !kept.some((n) => n.id === x.id)), T, taken, scale, how);
      const more = () => {
        if (p.next()) { job.unshift(more); return; }
        placed = kept.concat(p.placed);
        cache.set(key, placed);
        if (cache.size > 24) cache.delete(cache.keys().next().value);
        job.unshift(showNames);
      };
      more.names = true;
      job.unshift(more);
      stats.labelMs += performance.now() - t0;
    }
    paintScale(s);
    stats.places++;
  }
  /** what the names have to keep to at this view: walls and outlines, how many may stand off with a line, their share of a room */
  let lastHow = null;
  function howTo(s, T) {
    const { k } = T, x0 = T.X(-20), x1 = T.X(W + 20), y0 = T.Y(H + 20), y1 = T.Y(-20);
    const list = obstacles(ctx, model, { k, far: farness(k), parts: partsOf(k), things, x0, x1, y0, y1 }), bars = new Float32Array(list.length * 5);
    list.forEach((o, i) => { bars[i * 5] = lx(o[0]); bars[i * 5 + 1] = ly(o[3]); bars[i * 5 + 2] = lx(o[2]); bars[i * 5 + 3] = ly(o[1]); bars[i * 5 + 4] = o[4] ? 1 : 0; });
    const areas = new Map();
    const room = (it) => {
      const id = it.thing ? thingRoom(it.id) : null, z = id && model.get(id);
      if (!z || OPEN.has(id)) return null;
      if (!areas.has(id)) { const m = z.main; areas.set(id, { id, area: Math.max(0, Math.min(W, lx(m[1][0])) - Math.max(0, lx(m[0][0]))) * Math.max(0, Math.min(H, ly(m[0][1])) - Math.max(0, ly(m[1][1]))) }); }
      return areas.get(id);
    };
    return { open: openTo, clearOf: openGround, bars, lead: Math.round((W * H) / 45000) + 1, room };
  }
  function keepNames(T, scale, least, how) {
    const sw = switchBox(), out = [], me0 = mine.off ? [] : [{ l: mine.x - 11, r: mine.x + 11, t: mine.y - 13, b: mine.y + 11, c: 4 }];
    for (const it of wanted(2)) {
      if (it.id !== 'heichal' && it.id !== 'mizbeach') continue;
      const [L] = layoutLabels([it], T, out.concat(me0, sw ? [{ ...sw, c: 6 }] : []), scale, how);
      if (!L) continue;
      // where every badge in its way would go
      const to = groups.map((g) => {
        const l = L.l - CLEAR - g.R, r = L.r + CLEAR + g.R, t0 = L.t - CLEAR - g.R, b = L.b + CLEAR + g.R;
        if (g.x <= l || g.x >= r || g.y <= t0 || g.y >= b) return [g.x, g.y];
        return [[l, g.y], [r, g.y], [g.x, t0], [g.x, b]].reduce((p, q) => (Math.hypot(q[0] - g.x, q[1] - g.y) < Math.hypot(p[0] - g.x, p[1] - g.y) ? q : p));
      });
      const ok = to.every(([x, y], i) => Math.hypot(x - groups[i].x, y - groups[i].y) < 36 && to.every(([u, v], j) => i === j || Math.hypot(x - u, y - v) >= least - 0.5) && out.every((n) => x < n.l - CLEAR - groups[i].R || x > n.r + CLEAR + groups[i].R || y < n.t - CLEAR - groups[i].R || y > n.b + CLEAR + groups[i].R));
      if (!ok) continue;
      to.forEach(([x, y], i) => { groups[i].x = x; groups[i].y = y; });
      out.push(L);
    }
    return out;
  }
  let sw0 = null;
  function switchBox() {
    if (!top) return null;
    if (!sw0 || sw0.W !== W || sw0.top !== top) { const a = presetSeg.getBoundingClientRect(), b = stage.getBoundingClientRect(); sw0 = { W, top, l: a.left - b.left, r: a.right - b.left, t: a.top - b.top, b: a.bottom - b.top }; }
    return sw0;
  }
  const overSwitch = (x, R) => { const s = switchBox(); return !!s && x + R > s.l && x - R < s.r; };
  const rooms = new Map();
  /** the place a thing stands in */
  function thingRoom(id) {
    if (!rooms.has(id)) { const x = things.find((q) => q.id === id); rooms.set(id, x ? model.groundAt(x.anchor[0], x.anchor[1]) : null); }
    return rooms.get(id);
  }
  /** may the name of a place stand on this ground beside it? only where no other room could claim it */
  function openTo(id, X, Y) {
    if (id === 'kodesh-hakodashim' || id === '~temple') return true;
    const o = model.groundAt(X, Y);
    if (!o || o === id || OPEN.has(o)) return true;
    if (id.includes(':')) return NARROW.has(o) || o === thingRoom(id);
    return NARROW.has(o) && PARTS.includes(id);
  }

  /** a name with a line to its place may lie on open ground, or in the room its thing stands in: on another room it would read as that room's */
  function openGround(id, X, Y) {
    const o = model.groundAt(X, Y);
    return !o || o === id || OPEN.has(o) || (id.includes(':') && o === thingRoom(id));
  }
  /** the names of furniture and vessels, of the kind the scale shows; what is on beside its badge, very near */
  function wantedThings(s, out) {
    if (s < 3) return;
    const k = v0.k;
    if (s > 4) for (const g of groups) if (g.acts.length === 1) { const R = g.R / k, ev = g.acts[0].ev; out.push({ id: `event:${ev.id}`, tier: 2, name: app.eventName(ev), main: [[g.X - R, g.Y - R], [g.X + R, g.Y + R]], anchor: [g.X, g.Y], grid: null, inside: false, beside: true, gap: CLEAR + 1 }); }
    for (const x of things) if (k >= x.named) out.push({ id: x.id, tier: x.tier, name: t(x.en), main: x.main, anchor: x.anchor, grid: null, inside: true, beside: x.beside, lead: x.beside && x.main[1][0] - x.main[0][0] < 60, gap: 2, thing: x });
  }
  /** the places that ask for a name at this step, the most sought first */
  function wanted(s) {
    const out = [], seen = new Set();
    const add = (id, tier, o = {}) => {
      const z = model.get(id);
      if (!z || seen.has(id)) return;
      seen.add(id);
      // from afar "the Sanctuary" is the whole building; a gate is named at its opening, not along its passage or its steps
      const g = id.startsWith('gate-') || id === 'nikanor' ? (ctx.site.elements[`${FAR_GATES.includes(id) ? 'mount' : 'azarah'}.gate.${id.replace('gate-', '')}`]?.box || null) : null;
      // (the washbasin's place includes its wheel, which has a name of its own)
      const b = id === 'kiyor' ? ctx.site.elements['altar.kiyor']?.box : g;
      const whole = id === 'heichal' && s < 3 ? sanctuaryBlock(ctx.site) : b ? [b.min, b.max] : null;
      out.push({
        id, tier, name: model.nameOf(z).short, main: whole || z.main, // (its middle and its ground are worked out when its turn comes)
        get anchor() { return whole ? [(whole[0][0] + whole[1][0]) / 2, (whole[0][1] + whole[1][1]) / 2] : model.anchorOf(z).anchor; }, get grid() { return whole ? null : model.anchorOf(z).grid; },
        inside: true, beside: !ON_IT_ONLY.has(id) && z.area < 2500, lead: LEAD.has(id) || (s > 2 && z.area < 2500 && z.tier < 3 && !ON_IT_ONLY.has(id)), ...o,
      });
    };
    if (sel?.id) add(sel.id, 2, { beside: true, force: true });
    if (s === 1) {
      const k0 = v0.k;
      const r = model.temple;
      if (farness(k0) < 0.5) for (const id of COURTS.slice(0, 4)) add(id, id === 'heichal' ? 2 : 1, { beside: true, edge: 5, lead: true });
      else out.push({ id: '~temple', tier: 3, name: t('The Temple'), main: r, anchor: [(r[0][0] + r[1][0]) / 2, (r[0][1] + r[1][1]) / 2], grid: null, inside: true, beside: true, force: true });
      add('har-habayit', 3);
      for (const id of FAR_GATES) add(id, 1, { beside: true, force: true });
      if (view.state.k < 0.8 * fitK(model.presets.mount.rect)) for (const id of AROUND) if (id !== 'outside') add(id, 2);
      return out;
    }
    const cur = data.currentZoneId();
    if (s > 3) { add('kiyor', 2); wantedThings(s, out); }
    // (a great court that has no room for its name may take it outside its wall)
    (s === 2 ? COURTS : PARTS.concat(COURTS)).forEach((id, i) => add(id, i < 2 ? 3 : 2, s === 2 && (id === 'ezrat-nashim' || id === 'azarah') ? { beside: true, edge: 5 } : {}));
    if (s === 2) for (const id of ['fifteen-steps', 'nikanor', 'kevesh', 'en-gate-east']) add(id, 1, { beside: false });
    const rooms = model.ground.filter((z) => !seen.has(z.id) && !AROUND.has(z.id) && z.id !== 'har-habayit' && (s > 2 || (z.area < 2500 && z.group !== 'sanctuary')));
    const rank = (z) => (z.id === cur ? 1e6 : 0) + (activity.byZone.has(z.id) ? 1e5 : 0) + z.tier * 1e4 + Math.min(9e3, z.area);
    rooms.sort((a, b) => rank(b) - rank(a));
    // from the courts a room is named only on its own floor; nearer, also right beside it
    for (const z of rooms) add(z.id, 1, s === 2 ? { beside: false } : {});
    // out on the Mount: its name and its gates
    for (const id of FAR_GATES) add(id, 1, { beside: true });
    add('har-habayit', 1);
    if (s === 3) wantedThings(s, out);
    if (s > 3) for (const z of model.stacked) if (!z.standless && z.level === 'below') { add(z.id, 1); const it = out[out.length - 1]; if (it.id === z.id) it.name = `${it.name} (${t('underground')})`; }
    return out;
  }
  let leads = '';
  const spans = new Map(); // id → element, those shown
  function showNames() {
    const now = new Set();
    let d = '';
    for (const L of placed) if (L.line) d += `M${L.line.map((v) => v.toFixed(1)).join(' ')}`;
    if (d !== leads) { leads = d; pLead.setAttribute('d', d); }
    for (const L of placed) {
      now.add(L.id);
      let e = spans.get(L.id);
      if (!e) { e = h('span.mk-mapname', { 'data-zone': L.id }); names.append(e); spans.set(L.id, e); requestAnimationFrame(() => e.classList.add('in')); }
      const css = `translate(${L.x.toFixed(1)}px,${L.y.toFixed(1)}px) translate(-50%,-50%)${L.rot ? ' rotate(-90deg)' : ''}`;
      if (e.at !== css) { e.at = css; e.style.transform = css; }
      if (e.f !== L.font) { e.f = L.font; e.style.font = L.font; }
      setText(e, L.item.name);
      e.classList.toggle('is-sel', L.id === sel?.id);
      e.classList.toggle('is-low', L.item.tier === 1);
    }
    for (const [id, e] of spans) if (!now.has(id)) { e.remove(); spans.delete(id); }
  }
  function badgeName(g) {
    const list = g.acts.map((a) => app.eventName(a.ev));
    if (list.length === 1) { const z = zonesOf(g.acts[0].ev)[0]; return z ? `${list[0]}, ${placeName(app, z)}` : list[0]; }
    return `${t('{n} things are happening here', { n: list.length })}: ${list.slice(0, 5).join(', ')}${list.length > 5 ? '…' : ''}`;
  }
  function showBadge(g, i) {
    let e = pool[i];
    if (!e) {
      e = pool[i] = h('div.mk-mapbadge', { role: 'button', tabindex: '0', on: { click: (ev) => { if (!ev.detail) pressBadge(e.g); }, keydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); pressBadge(e.g); } } } }, h('i'));
      badges.append(e);
    }
    e.g = g;
    e.hidden = !!behindCard(g.x, g.y);
    e.style.transform = `translate(${(g.x - HIT / 2).toFixed(1)}px,${(g.y - HIT / 2).toFixed(1)}px)`;
    e.firstChild.style.cssText = `width:${g.R * 2}px;height:${g.R * 2}px;font-size:${Math.round(15 * Math.min(1.3, textScale()))}px`;
    setText(e.firstChild, g.acts.length > 1 ? String(g.acts.length) : '');
    const n = badgeName(g);
    if (e.getAttribute('aria-label') !== n) e.setAttribute('aria-label', n);
    e.classList.toggle('is-sel', !!sel && g.acts.some((a) => zonesOf(a.ev).includes(sel.id)));
  }
  /** a badge of one act: its place's card. Of several: nearer, until they part; where they cannot, the list of them */
  function pressBadge(g) {
    if (!g) return;
    if (g.acts.length === 1) { const id = zonesOf(g.acts[0].ev)[0]; if (id) select(id, { fly: true }); else app.card(`event:${g.acts[0].ev.id}`); return; }
    const { rect, span } = spanOf(g.acts), k = view.state.k;
    if (span * 12 < HIT || k >= 12) {
      sel = null;
      card.list(g.acts.map((a) => a.ev));
      opened();
      return;
    }
    const p = Math.max(6, span * 0.12);
    view.fit([[rect[0][0] - p, rect[0][1] - p], [rect[1][0] + p, rect[1][1] + p]], { pad: 26, kLo: Math.min(12, k * 1.5), kHi: 12 });
  }

  // ---------------- the scale, the switch, the step spoken ----------------
  let scaleKey = '';
  function paintScale(s) {
    let L = SCALES[SCALES.length - 1];
    for (const x of SCALES) if (x * v0.k >= 40) { L = x; break; }
    const key = `${L}|${Math.round(L * v0.k)}`;
    if (key !== scaleKey) {
      scaleKey = key;
      scaleBar.style.width = `${Math.round(L * v0.k)}px`;
      const m = L * AMAH, mt = t('{n} m', { n: m >= 10 ? Math.round(m) : m.toFixed(1) });
      setText(scaleTxt, isSimple(app) ? mt : `${t('{n} amot', { n: L })} ≈ ${mt}`);
    }
    // the switch follows the zoom by itself
    const c = model.presets.sanctuary.rect, sanct = 0.8 * fitK(c);
    const vis = view.visible(), X = (vis.cx - W / 2) / v0.k + v0.cx, Y = v0.cy - (vis.cy - H / 2) / v0.k;
    const on = s === 1 ? 'mount' : v0.k >= sanct && inBox(c, X, Y) ? 'sanctuary' : inBox(model.temple, X, Y) ? 'courts' : '';
    for (const b of presetSeg.children) { const v = b.dataset.preset === on ? 'true' : 'false'; if (b.getAttribute('aria-pressed') !== v) b.setAttribute('aria-pressed', v); }
    if (keyWho.hidden !== v0.k < PEOPLE_FROM) { keyWho.hidden = v0.k < PEOPLE_FROM; keyNow.hidden = !keyWho.hidden; }
    if (s !== step) {
      if (step && !sel) setText(live, [t('The whole Mount'), t('The courts'), t('Rooms'), t('Inside the rooms'), t('Closest')][s - 1]);
      step = s;
    }
  }

  // ---------------- what is under the pointer ----------------
  function hitAt(x, y) {
    if (!edge.hidden && Math.hypot(x - mine.ex, y - mine.ey) < 24) return { kind: 'me', id: null };
    // (the layer may stand a little off the view it was drawn for)
    const s = view.state, f = v0.k / s.k, px = W / 2 + ((x - W / 2) / s.k + s.cx - v0.cx) * v0.k, py = H / 2 - (s.cy - (y - H / 2) / s.k - v0.cy) * v0.k;
    let best = null, bd = (HIT / 2) * f;
    for (const g of groups) { const d = Math.hypot(g.x - px, g.y - py); if (d < bd) { bd = d; best = g; } }
    if (best) return { kind: 'badge', id: null, group: best };
    for (const L of placed) if (px >= L.l - 4 && px <= L.r + 4 && py >= L.t - 6 && py <= L.b + 6) return { kind: 'label', id: L.id };
    const X = (x - W / 2) / s.k + s.cx, Y = s.cy - (y - H / 2) / s.k;
    // something on the plan that is large enough to point at: the smallest under the finger, else the nearest within its width
    let thing = null, ta = Infinity, td = Infinity;
    const slack = 18 / s.k;
    for (const q of things) {
      const [a, b] = q.main;
      if (s.k < q.named * 0.8 || X < a[0] - slack || X > b[0] + slack || Y < a[1] - slack || Y > b[1] + slack) continue;
      const area = (b[0] - a[0]) * (b[1] - a[1]), off = Math.hypot(Math.max(0, a[0] - X, X - b[0]), Math.max(0, a[1] - Y, Y - b[1]));
      if (off < td || (off === td && area < ta)) { td = off; ta = area; thing = q; }
    }
    if (thing) return { kind: 'thing', id: thing.id, thing };
    return { kind: 'zone', id: model.groundAt(X, Y), spot: [X, Y] };
  }
  function setHover(hit) {
    const id = hit?.kind === 'zone' || hit?.kind === 'label' || hit?.kind === 'thing' ? hit.id : null, key = hit ? `${hit.kind}|${id}|${hit.group ? groups.indexOf(hit.group) : ''}` : '';
    if ((hover?.key || '') === key) return;
    hover = hit ? { ...hit, key } : null;
    const z = id && id !== sel?.id && id !== 'outside' ? model.get(id) || null : null;
    pHover.setAttribute('d', z && z.area < 20000 ? boxes(z.boxes) : '');
    stage.style.cursor = hit && (hit.kind !== 'zone' || z?.area < 20000) ? 'pointer' : '';
    if (!hit) { hideTip(); return; }
    const text = hit.kind === 'me' ? t('You are here') : hit.group ? badgeName(hit.group) : hit.thing ? t(hit.thing.en) : z && hit.kind === 'zone' ? placeName(app, id) : '';
    setText(tip, text);
    tip.classList.toggle('in', !!text);
  }
  function hoverAt(x, y) {
    setHover(hitAt(x, y));
    if (tip.classList.contains('in')) tip.style.transform = `translate(${x < W / 2 ? x + 14 : x - 14}px,${y < 70 ? y + 18 : y - 14}px) translate(${x < W / 2 ? '0' : '-100%'},${y < 70 ? '0' : '-100%'})`;
  }
  function hideTip() { if (hover) setHover(null); tip.classList.remove('in'); }

  function tap(x, y) {
    const hit = hitAt(x, y);
    clearTimeout(tapTimer);
    if (hit.kind === 'me') { centerOnMe(false); return; }
    if (hit.kind === 'badge') { pressBadge(hit.group); return; }
    if (hit.id === '~temple') { fitPreset('courts'); return; }
    if (hit.kind === 'thing' || hit.id?.includes(':')) { openRef(hit.id); return; }
    if (hit.kind === 'label') { select(hit.id, { fly: true }); return; }
    // bare ground: only once a second tap (which comes nearer) can no longer follow
    tapTimer = setTimeout(() => {
      if (!isOpen) return;
      const z = hit.id ? model.get(hit.id) : null;
      if (!z) { deselect(); return; }
      const big = z.main[1][0] - z.main[0][0] >= BIG_ZONE && z.main[1][1] - z.main[0][1] >= BIG_ZONE;
      select(z.id, { spot: big ? hit.spot : null });
    }, 345);
  }

  // ---------------- choosing and going ----------------
  /** a thing or an act named on the plan opens its own card (its id is the card's, with '#…' where a card has two) */
  function openRef(id) { app.card(id.replace(/#.*$/, '')); }
  function opened() {
    vp.classList.add('has-card');
    body.classList.add('has-card');
    measure();
    hideTip();
    relabel = true;
    wake();
  }
  function select(id, { spot = null, fly = false } = {}) {
    const z = model.get(id);
    if (!z) { deselect(); return; }
    model.anchorOf(z);
    sel = { id, spot };
    card.show(id, { spot });
    opened();
    const p = spot || z.anchor;
    if (fly) glideTo(z); else view.ensureVisible(p[0], p[1], 40);
    setText(live, card.summary());
  }
  function deselect(focusMap = false) {
    if (!sel && card.el.hidden) return;
    sel = null;
    card.hide();
    vp.classList.remove('has-card');
    body.classList.remove('has-card');
    measure();
    relabel = true;
    wake();
    if (focusMap) stage.focus({ preventScroll: true });
  }
  /** near enough to know a place by; never farther off than the visitor already is */
  function glideTo(z) {
    const [mn, mx] = z.main, w = mx[0] - mn[0], hh = mx[1] - mn[1], vis = view.visible();
    const k = Math.min(9, 0.62 * Math.min((vis.r - vis.l) / w, (vis.b - vis.t) / hh)), at = z.area > 1e6 ? z.anchor : [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2];
    if (k > view.state.k * 1.12) view.centerOn(at[0], at[1], k); else view.ensureVisible(z.anchor[0], z.anchor[1], 56);
  }
  function goSpot(spot = sel?.spot, how) {
    if (!spot) return;
    const m = sel?.id ? model.get(sel.id) : null;
    const X = Math.round(spot[0] * 10) / 10, Y = Math.round(spot[1] * 10) / 10;
    app.travel.start({ at: Number.isFinite(m?.floorZ) ? [X, Y, m.floorZ] : [X, Y] }, { ...how, label: sel?.id ? placeName(app, sel.id) : '' });
  }
  function centerOnMe(focus = true) {
    if (!ctx.player?.position) return;
    readMe();
    handed = -1e9;
    view.centerOn(mine.X, mine.Y, Math.max(view.target.k, aroundMe().k));
    if (focus) stage.focus({ preventScroll: true });
  }
  const fitPreset = (k, animate = true) => { hand(); view.fit(model.presets[k].rect, { pad: 14, animate }); };
  function zoomStep(f) { hand(); const vis = view.visible(); view.zoomAt(vis.cx, vis.cy, f, true); }

  stage.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !view) return;
    const d = e.shiftKey ? 240 : 80, k = e.key;
    if (k === 'ArrowLeft') view.panBy(d, 0);
    else if (k === 'ArrowRight') view.panBy(-d, 0);
    else if (k === 'ArrowUp') view.panBy(0, d);
    else if (k === 'ArrowDown') view.panBy(0, -d);
    else if (k === '+' || k === '=') zoomStep(view.STEP);
    else if (k === '-' || k === '_') zoomStep(1 / view.STEP);
    else if (k === '0') fitPreset('mount');
    else if (k === 'Enter' && sel?.id) app.travel.goZone(sel.id);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });

  // ---------------- walks ----------------
  function syncTrip() {
    const tr = app.travel.trip;
    if (!tr || tr.way === 'instant') { if (trip) { trip = null; drawTrip(); } return; }
    const route = app.travel.routeSite(), target = tr.to || route?.[route.length - 1] || null;
    trip = target ? { key: `${tr.key}`, target, path: route && route.length > 1 ? route : null } : null;
    drawTrip();
  }

  // ---------------- open, close ----------------
  /** as it opens: where the visitor is, near enough to read what lies round them; among the courts all the courts, if they fit with their names */
  function initialView() {
    readMe();
    const t0 = model.temple, on = mine.X > t0[0][0] - 45 && mine.X < t0[1][0] + 45 && mine.Y > t0[0][1] - 45 && mine.Y < t0[1][1] + 45;
    if (on) { const r = model.presets.courts.rect; view.fit([[Math.min(r[0][0], mine.X - 12), Math.min(r[0][1], mine.Y - 12)], [Math.max(r[1][0], mine.X + 12), Math.max(r[1][1], mine.Y + 12)]], { pad: 14, animate: false }); } else { const v = aroundMe(); view.centerOn(v.X, v.Y, v.k, false); }
  }

  // ---------------- with the visitor ----------------
  // While the visitor walks with the map open (beside the view, or under half a sheet), it comes near and goes with them:
  // it stays still while they cross it and is moved on before they reach its edge, so it is drawn only now and then.
  // A hand on the map stops that; it begins again some seconds after they walk on, or with "Where I am".
  let seenAt = [0, 0], handed = -1e9, base = null, away = 0, near = false;
  const HAND = 7000;
  function aroundMe() {
    const vis = view.visible(), half = Math.min(vis.r - vis.l, vis.b - vis.t) / 2, n = nearView(model, mine.X, mine.Y, half, Math.min(3, Math.max(1.8, half / 90))), k = n.k;
    let a = null;
    if (trip?.path?.length > 1) a = alongPath([[mine.X, mine.Y], ...trip.path.slice(nearestOnPath(trip.path))], (half * 0.9) / k);
    return a ? { X: (mine.X + a[0]) / 2, Y: (mine.Y + a[1]) / 2, k } : n;
  }
  function keepUp() {
    if (!base || Math.hypot(mine.X - base[0], mine.Y - base[1]) > 300) { base = [mine.X, mine.Y]; return; }
    away = Math.hypot(mine.X - base[0], mine.Y - base[1]);
    // (a hand on it, or a place chosen: only what they walk after that counts)
    if (sel || view.held || performance.now() - handed < HAND) { base = [mine.X, mine.Y]; return; }
    if (away < 2.5 || view.gliding || ctx.player?.mode === 'fly') { if (away < 2.5 && !trip) near = false; return; }
    const vis = view.visible(), T = view.tf(), x = T.x(mine.X), y = T.y(mine.Y), hw = (vis.r - vis.l) / 2, hh = (vis.b - vis.t) / 2, v = aroundMe();
    const out = Math.abs(x - vis.cx) > hw * 0.62 || Math.abs(y - vis.cy) > hh * 0.62, k = view.state.k;
    if (!near ? k < v.k * 0.8 || out : out || k < v.k * 0.7 || k > v.k * 2.2) view.centerOn(v.X, v.Y, near || k < v.k * 0.8 ? v.k : k);
    near = true;
    base = [mine.X, mine.Y];
  }
  const hand = () => { handed = performance.now(); near = false; };
  for (const e of ['pointerdown', 'wheel', 'keydown']) stage.addEventListener(e, hand, { passive: true });

  /**
   * Prepare the places in idle time after the first view, a few at a time, so the first opening is quick. The map can be
   * opened before that: it then works out what it shows, and the rest goes on here between gestures.
   */
  function prewarm() {
    if (warm) return;
    const idle = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(() => fn(null), 300));
    let i = 0;
    const next = (dl) => {
      if (isOpen && (job || stale || view.gliding || view.held)) { setTimeout(() => idle(next), 250); return; }
      try {
        if (!warm) { warm = app.mapModel(); if (warm.list.length) warm.nameOf(warm.list[0]); idle(next); return; }
        const t0 = performance.now(), lim = dl && !dl.didTimeout ? Math.max(2, dl.timeRemaining() - 1) : 12;
        do { const z = warm.list[i++]; if (z) { warm.anchorOf(z); warmPlace(warm.nameOf(z).short, z, textScale()); } } while (i < warm.list.length && performance.now() - t0 < lim);
        if (i < warm.list.length) idle(next); else idle(() => { if (!model) build(); idle(() => { if (!isOpen) computeActivity(); prepareUnder(); }); });
      } catch { warm = null; /* the first opening computes it, and shows any error */ }
    };
    idle(next);
  }
  /** the small picture of all of it, drawn in idle time so that the map has something to show the moment it opens */
  function prepareUnder() {
    let steps = null;
    const next = () => {
      if (isOpen || underDone) { stats.ready = true; return; }
      steps ||= drawUnder();
      steps.shift()();
      if (!steps.length) { underDone = true; stats.ready = true; return; }
      idleOnce(next);
    };
    idleOnce(next);
  }
  const idleOnce = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(fn, 300));
  const covering = () => app.layout.mode === 'sheet-portrait' && !!app.shell?.fullScreen?.();

  return {
    el: body,
    prewarm,
    focusTarget: () => stage,
    get open() { return isOpen; },
    get api() {
      return {
        select: (id, o) => select(id, { fly: true, ...o }), deselect, view: () => view?.state, setView: (s, o) => view?.set(s, o),
        fit: (k) => view && fitPreset(k, false), labels: () => placed.map((p) => p.id), model: () => model, activity: () => activity, selected: () => sel?.id || null, step: () => (view ? stepOf(view.state.k) : 0),
        /** still, sharp and named: nothing is left to do */
        get settled() { return isOpen && !raf && !job && !stale; },
        /** for the checks: what lies where, css px of the stage */
        marks: () => ({ W, H, top: switchBox(), bars: [...(lastHow?.bars || [])], names: placed.map((p) => ({ id: p.id, name: p.item.name, l: p.l, t: p.t, r: p.r, b: p.b, line: p.line || null, own: ((m, e) => [lx(m[0][0] - e), ly(m[1][1] + e), lx(m[1][0] + e), ly(m[0][1] - e)])(p.item.main, (p.item.edge || 0) + (p.item.gap > 6 ? p.item.gap / v0.k : 0)) })), badges: groups.map((g) => ({ n: g.acts.length, x: g.x, y: g.y, R: g.R })) }),
        stats: () => ({ ...stats, pixels: sheet.width * sheet.height + under.width * under.height, view: W * H * dpr * dpr }), resetStats: () => { stats.frames = stats.draws = stats.dropped = stats.places = 0; },
        siteToScreen: (X, Y) => { const T = view.tf(); return [T.x(X), T.y(Y)]; }, screenToSite: (x, y) => { const T = view.tf(); return [T.X(x), T.Y(y)]; },
        anchor: (id) => placeOf(id)?.anchor || null,
        hit: (x, y) => { const r = hitAt(x, y); return { kind: r.kind, id: r.id || null }; },
      };
    },
    pan(dx, dy) { view?.panBy(dx, dy); },
    /** the theme or the text size changed: the plan is drawn again in its colours */
    retheme() { clearMeasureCache(); cache.clear(); underDone = false; stale = true; scaleKey = ''; if (isOpen && model) { requestAnimationFrame(() => { resize(); stale = true; wake(); }); } else if (stats.ready) prepareUnder(); },
    show(opts = {}) {
      isOpen = true;
      stats.first = stats.done = 0;
      const t0 = performance.now();
      if (!model) build();
      freeze(covering());
      resize();
      // (the bar under the panel takes its open height after this; back at the size it had last, the observer says nothing)
      requestAnimationFrame(() => { if (isOpen) resize(); });
      paintWay();
      stale = true;
      lastChange = 0;
      readMe();
      base = [mine.X, mine.Y];
      if (W && (firstOpen || Math.hypot(mine.X - seenAt[0], mine.Y - seenAt[1]) > 12)) { initialView(); firstOpen = false; }
      seenAt = [mine.X, mine.Y];
      lastChange = 0;
      if (opts.zone && model.get(opts.zone)) select(opts.zone, { fly: true });
      else if (sel) card.show(sel.id, { spot: sel.spot });
      if (opts.centerMe) centerOnMe(false);
      syncTrip();
      // the plan is on the page with the panel itself; what is on it follows in the next frames
      if (W) redraw(FIRST);
      pace();
      wake();
      stats.showMs = performance.now() - t0;
    },
    hide() {
      if (!isOpen) return;
      isOpen = false;
      seenAt = [mine.X, mine.Y];
      cancelAnimationFrame(raf);
      raf = 0;
      job = null;
      clearTimeout(tapTimer); clearTimeout(revealTimer);
      hideTip();
      beside(false);
      freeze(false);
      pace();
      // closed, it keeps only the small picture, for the next opening
      sheet.width = sheet.height = 1;
      stale = true;
    },
    onEscape() {
      if (sel || (card && !card.el.hidden)) { deselect(true); return true; }
      return false;
    },
    /** a place chosen in the search while the map is open: select it here */
    selectPlace(id) { if (!model) build(); select(id, { fly: true }); },
    /** with the scene's own frames: only the visitor's arrow, when they have moved */
    tick() { if (isOpen && W && !raf) placeMe(false); },
    /** four times a second */
    update() {
      if (!isOpen) return;
      freeze(covering());
      pace();
      if (!job && computeActivity()) { relabel = true; wake(); }
      card.update();
      syncTrip();
      keepUp();
      paintWay();
      if (figs && !job && !stale && !view.gliding && !view.held) people();
    },
  };
}
