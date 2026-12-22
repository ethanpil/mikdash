// The small map of a guided tour: the whole Temple Mount with the stop marked, then a zoom into the stop's place, which
// stays as a live map with the visitor's arrow; on a walk, the way that is left and the arrow moving along it.
//
// The same plan (plan.js), gestures (view.js), names (labels.js) and speed rule as the map itself (../mappanel.js): what
// moves is only moved and scaled; the plan is drawn in small steps within a time budget, and only when the view is to
// rest somewhere no drawn sheet covers. A zoom knows where it ends, so the sheet for its end is drawn before it gets
// there and is faded in; under it lies one sheet of the whole Mount, so there is never a hole. It has no frame loop of its
// own: tick() comes with the scene's frames, and does nothing while nothing moves.
import { h, setText } from '../dom.js';
import { AMAH } from '../../core/units.js';
import { planSteps, obstacles } from './plan.js';
import { createView } from './view.js';
import { labelPlacer, clearMeasureCache } from './labels.js';
import { t } from '../i18n/index.js';

const BUDGET = 5;          // ms of drawing in one frame
const MARGIN = 0.5;        // a sheet reaches this much of the box beyond it on each side
const ZOOM = 1500, OUT = 650, FOLLOW = 900; // ms
const NAMES = 5;           // names at a time, besides the place's own
const ease = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** opts: { onTap() }: a tap on the map (its size changes) */
export function createInset(app, { onTap }) {
  const { ctx } = app;
  const SVG = 'http://www.w3.org/2000/svg';
  const S = (tag, cls) => { const e = document.createElementNS(SVG, tag); e.setAttribute('class', cls); return e; };
  const slot = () => ({ cv: h('canvas.mk-tmap__sheet'), cx: 0, cy: 0, k: 0, w: 0, h: 0 });
  const base = slot(), over = S('svg', 'mk-mapv__over'), way = S('g', ''), r0 = S('path', 'mk-mo-route0'), r1 = S('path', 'mk-mo-route');
  let cur = slot(), spare = slot();
  for (const p of [r0, r1]) p.setAttribute('vector-effect', 'non-scaling-stroke');
  way.append(r0, r1);
  over.append(way);
  const names = h('div.mk-tmap__names'), ring = h('div.mk-tmap__goal', { hidden: true }, h('i'), h('b'));
  const me = h('div.mk-mapme', { html: '<svg viewBox="-60 -60 120 120"><path class="mk-mapme__cone" d="M0 0 L-42 -34 A54 54 0 0 1 42 -34 Z"/><path class="mk-mapme__a" d="M0 -13 L9 9 L0 4.5 L-9 9 Z"/></svg>' });
  const stage = h('div.mk-tmap__stage', { 'aria-hidden': 'true' }, base.cv, cur.cv, spare.cv, over, names, ring, me);
  const label = h('p.mk-tmap__name');

  let on = false, W = 0, H = 0, dpr = 1, model = null, view = null;
  let mode = 'overview';                 // 'overview' | 'place' | 'walk' | 'free' (the visitor moved it)
  let goal = null;                       // { X, Y, look: [X, Y] | null, zone, name }
  let glide = null, wait = 0, then = 'place'; // the zoom under way; seconds until the next begins, and what it goes to
  let job = null, dirty = true, named = '', rest = 0, slow = 0;
  let path = null;                       // the way left on a walk, site amot
  const pos = { X: 0, Y: 0, h: 0 };
  const stats = { longest: 0, draws: 0, frames: 0 };

  // ---------------- where to look ----------------
  const mount = () => {
    const r = model.presets.mount.rect, o = [[...r[0]], [...r[1]]];
    for (const p of [goal, mode === 'walk' ? pos : null]) if (p) { o[0][0] = Math.min(o[0][0], p.X - 25); o[0][1] = Math.min(o[0][1], p.Y - 25); o[1][0] = Math.max(o[1][0], p.X + 25); o[1][1] = Math.max(o[1][1], p.Y + 25); }
    return o;
  };
  const fit = (r, pad = 0) => ({ cx: (r[0][0] + r[1][0]) / 2, cy: (r[0][1] + r[1][1]) / 2, k: Math.min((W - 2 * pad) / (r[1][0] - r[0][0]), (H - 2 * pad) / (r[1][1] - r[0][1])) });
  /** near enough to know the place by its neighbours, with what is looked at on it too when that is close */
  function placeView() {
    const z = goal.zone ? model.get(goal.zone) : null, m = z?.main;
    const least = m ? Math.min(m[1][0] - m[0][0], m[1][1] - m[0][1]) : 60, inside = m && ['en', 'azarah', 'chambers', 'sanctuary'].includes(z.group);
    const span = clamp(least * 0.8, 58, inside ? 84 : 170), k = Math.min(H / span, W / span);
    let { X, Y } = goal;
    if (goal.look) { const dx = goal.look[0] - X, dy = goal.look[1] - Y, d = Math.hypot(dx, dy) || 1, s = Math.min(d / 2, span * 0.28); X += (dx / d) * s; Y += (dy / d) * s; }
    return { cx: X, cy: Y, k };
  }
  /** the visitor, the goal and the way between them */
  function walkView() {
    const pts = [[pos.X, pos.Y], ...(path || []), [goal.X, goal.Y]], o = [[Infinity, Infinity], [-Infinity, -Infinity]];
    for (const [X, Y] of pts) { o[0][0] = Math.min(o[0][0], X); o[0][1] = Math.min(o[0][1], Y); o[1][0] = Math.max(o[1][0], X); o[1][1] = Math.max(o[1][1], Y); }
    const v = fit([[o[0][0] - 1, o[0][1] - 1], [o[1][0] + 1, o[1][1] + 1]], Math.min(W, H) * 0.2);
    return { ...v, k: Math.min(v.k, H / 64, W / 64) };
  }
  const want = () => (mode === 'overview' ? fit(mount(), 6) : mode === 'walk' ? walkView() : placeView());
  /** go to a view: a zoom about the point that stays where it is, so that the stop never leaves the box on the way */
  function to(v, ms) {
    named = '';
    if (!ms || app.reducedMotion() || !on || !W) { glide = null; view.set(v); return; }
    const s = view.state;
    glide = { from: s, to: v, t: 0, ms, same: Math.abs(s.k / v.k - 1) < 0.02 };
  }
  function stepGlide(dt) {
    const g = glide;
    g.t += dt * 1000;
    const u = ease(Math.min(1, g.t / g.ms)), { from: a, to: b } = g, k = a.k * (b.k / a.k) ** u, f = g.same ? 1 - u : (1 / k - 1 / b.k) / (1 / a.k - 1 / b.k);
    if (g.t >= g.ms) glide = null;
    view.set({ k, cx: b.cx + (a.cx - b.cx) * f, cy: b.cy + (a.cy - b.cy) * f });
  }

  // ---------------- drawing ----------------
  const farK = () => { const r = model.presets.courts.rect; return 0.8 * Math.min((W - 28) / (r[1][0] - r[0][0]), (H - 28) / (r[1][1] - r[0][1])); };
  const detail = (k) => { const f = farK(), p = Math.max(1.9, f * 1.56); return { far: clamp((f * 1.06 - k) / (f * 0.14), 0, 1), parts: clamp((k / p - 0.93) / 0.07, 0, 1), things: app.mapThings() }; };
  /** draw the plan for view v into sheet s; done() when it is whole */
  function draw(s, v, margin, done) {
    s.cx = v.cx; s.cy = v.cy; s.k = v.k; s.w = W * (1 + 2 * margin); s.h = H * (1 + 2 * margin);
    s.cv.width = Math.round(s.w * dpr); s.cv.height = Math.round(s.h * dpr);
    s.cv.style.width = `${s.w}px`; s.cv.style.height = `${s.h}px`;
    s.cv.classList.remove('in');
    job = planSteps(ctx, model, { g: s.cv.getContext('2d', { alpha: false }), k: v.k, x0: v.cx - s.w / 2 / v.k, y1: v.cy + s.h / 2 / v.k, w: s.w, h: s.h, dpr, land: ctx.landMap, ...detail(v.k) });
    job.push(done);
    stats.draws++;
  }
  function run(budget = BUDGET) {
    const t0 = performance.now();
    while (job?.length) { job.shift()(); if (performance.now() - t0 > budget) break; }
    if (job && !job.length) job = null;
    stats.longest = Math.max(stats.longest, performance.now() - t0);
  }
  /** does a sheet cover a view, near enough to its own scale? */
  const covers = (s, v) => s.k > 0 && v.k / s.k < 1.25 && v.k / s.k > 0.8 && Math.abs(v.cx - s.cx) * v.k + W / 2 <= (s.w / 2) * (v.k / s.k) + 1 && Math.abs(v.cy - s.cy) * v.k + H / 2 <= (s.h / 2) * (v.k / s.k) + 1;
  function prepare() {
    if (job) return;
    if (!base.k) { draw(base, fit(model.presets.mount.rect, 6), 0.35, () => { base.cv.classList.add('in'); dirty = true; }); return; }
    const v = glide ? glide.to : wait > 0 && then === 'place' && mode !== 'free' ? placeView() : view.state;
    if ((view.held || view.gliding) || covers(cur, v) || covers(base, v)) return;
    const s = spare;
    draw(s, v, MARGIN, () => { spare = cur; cur = s; dirty = true; });
  }

  // ---------------- what lies on it ----------------
  const sx = (X, v) => (X - v.cx) * v.k + W / 2, sy = (Y, v) => H / 2 - (Y - v.cy) * v.k;
  function lay() {
    const v = view.state;
    for (const s of [base, cur, spare]) {
      if (!s.k) continue;
      const f = v.k / s.k, seen = s === base || (s === cur && f > 0.5 && f < 2.4);
      if (s !== base && s.seen !== seen) { s.seen = seen; s.cv.classList.toggle('in', seen); }
      s.cv.style.transform = `translate(${W / 2 - (s.w / 2) * f + (s.cx - v.cx) * v.k}px,${H / 2 - (s.h / 2) * f - (s.cy - v.cy) * v.k}px) scale(${f})`;
    }
    way.setAttribute('transform', `matrix(${v.k} 0 0 ${-v.k} ${W / 2 - v.cx * v.k} ${H / 2 + v.cy * v.k})`);
    if (goal) ring.style.transform = `translate(${sx(goal.X, v)}px,${sy(goal.Y, v)}px)`;
    layMe(v);
  }
  const layMe = (v) => { me.style.transform = `translate(${sx(pos.X, v).toFixed(1)}px,${sy(pos.Y, v).toFixed(1)}px) rotate(${pos.h.toFixed(0)}deg) scale(.86)`; };
  function readMe() {
    const p = ctx.player?.position;
    if (!p) return false;
    const X = p.x / AMAH, Y = -p.z / AMAH, hd = ctx.player.heading || 0;
    if (Math.abs(X - pos.X) < 0.1 && Math.abs(Y - pos.Y) < 0.1 && Math.abs(hd - pos.h) < 1) return false;
    pos.X = X; pos.Y = Y; pos.h = hd;
    return true;
  }
  /** a few names of what is round the place, once the map is at rest */
  function nameAll() {
    const v = view.state, d = detail(v.k), T = view.tf(), box = label.getBoundingClientRect(), sr = stage.getBoundingClientRect(), out = [];
    const x0 = T.X(0), x1 = T.X(W), y0 = T.Y(H), y1 = T.Y(0);
    const add = (id, name, main, o) => out.push({ id, tier: 1, name, main, grid: null, inside: true, beside: false, ...o });
    if (d.far > 0.5) { const r = model.temple; add('~temple', t('The Temple'), r, { anchor: [(r[0][0] + r[1][0]) / 2, (r[0][1] + r[1][1]) / 2], beside: true, lead: true }); }
    else {
      const near = model.ground.filter((z) => z.id !== goal?.zone && z.group !== 'around' && z.id !== 'har-habayit' && z.main[1][0] > x0 && z.main[0][0] < x1 && z.main[1][1] > y0 && z.main[0][1] < y1);
      near.sort((a, b) => b.tier - a.tier || b.area - a.area);
      for (const z of near.slice(0, 14)) add(z.id, model.nameOf(z).short, z.main, { get anchor() { return model.anchorOf(z).anchor; }, get grid() { return model.anchorOf(z).grid; }, beside: z.area < 2500, lead: z.tier === 3 });
    }
    const bars = new Float32Array(obstacles(ctx, model, { k: v.k, ...d, x0, x1, y0, y1 }).flatMap((o) => [T.x(o[0]), T.y(o[3]), T.x(o[2]), T.y(o[1]), o[4] ? 1 : 0]));
    const px = T.x(pos.X), py = T.y(pos.Y), taken = [{ l: px - 12, r: px + 12, t: py - 14, b: py + 12, c: 3 }, { l: box.left - sr.left, r: box.right - sr.left, t: box.top - sr.top, b: box.bottom - sr.top, c: 5 }];
    const btn = el.parentElement?.querySelector('.mk-tmap__size')?.getBoundingClientRect();
    if (btn) taken.push({ l: btn.left - sr.left, r: btn.right - sr.left, t: btn.top - sr.top, b: btn.bottom - sr.top, c: 0 });
    if (goal && !ring.hidden) { const gx = T.x(goal.X), gy = T.y(goal.Y); taken.push({ l: gx - 14, r: gx + 14, t: gy - 14, b: gy + 14, c: 3 }); }
    const open = (id, X, Y) => { const o = model.groundAt(X, Y); return id === '~temple' || !o || o === id || o === 'har-habayit' || o === 'azarah' || o === 'ezrat-nashim' || o === 'chel'; };
    const p = labelPlacer(out, T, taken, Math.min(1.3, (+ctx.settings.get('textSize') || 100) / 100), { open, clearOf: open, bars, lead: 0 });
    const next = () => {
      if (p.placed.length < NAMES && p.next()) { job.unshift(next); return; }
      names.replaceChildren(...p.placed.map((q) => h('span.mk-mapname.in', { style: `font:${q.font};transform:translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-50%)${q.rot ? ' rotate(-90deg)' : ''}` }, q.item.name)));
      names.classList.add('in');
    };
    job = [next];
  }

  // ---------------- size ----------------
  function build() {
    model = app.mapModel();
    view = createView({
      el: stage, size: () => ({ W, H }), bounds: mount, home: mount, kMax: 20, reduced: () => app.reducedMotion(),
      onChange: () => { dirty = true; named = ''; }, onTap: () => onTap(),
    });
    // a hand on it: it stays where it is put until the next stop
    stage.addEventListener('pointermove', () => { if (view.held) taken(); });
    stage.addEventListener('wheel', taken, { passive: true });
    new ResizeObserver(resize).observe(stage);
  }
  const taken = () => { if (mode !== 'free') { mode = 'free'; glide = null; wait = 0; } };
  function resize() {
    const w = stage.clientWidth, hh = stage.clientHeight;
    if (!on || !w || !hh || (w === W && hh === H)) return;
    W = w; H = hh; dpr = Math.min(2, devicePixelRatio || 1);
    while (W * H * dpr * dpr * (1 + 2 * MARGIN) ** 2 > 5e6 && dpr > 1) dpr = Math.max(1, dpr - 0.25);
    redo();
  }
  /** every sheet is drawn again (another size, other colours) */
  function redo() {
    job = null;
    for (const s of [base, cur, spare]) { s.k = 0; s.seen = false; s.cv.classList.remove('in'); }
    if (mode === 'free') mode = 'place';
    to(want(), 0);
    dirty = true;
  }

  // ---------------- the tour's steps ----------------
  function setPath(p) {
    path = p && p.length > 1 ? p : null;
    const d = path ? path.map(([X, Y], i) => `${i ? 'L' : 'M'}${X.toFixed(2)} ${Y.toFixed(2)}`).join('') : '';
    r0.setAttribute('d', d); r1.setAttribute('d', d);
  }
  const el = h('div.mk-tmap', stage, label);

  return {
    el,
    /** the map comes on the page; nothing of it is kept while it is off it */
    show() {
      if (on) return;
      on = true;
      if (!model) build();
      readMe();
      W = 0;
      resize();
    },
    hide() {
      if (!on) return;
      on = false;
      job = null; glide = null; W = 0;
      for (const s of [base, cur, spare]) { s.k = 0; s.cv.width = s.cv.height = 1; s.cv.classList.remove('in'); s.seen = false; }
      names.replaceChildren();
    },
    /** a stop is coming: the whole Mount with its place marked. first: without a way out of the last place */
    overview(g, { first = false } = {}) {
      goal = g;
      setText(label, g.name || '');
      mode = 'overview'; wait = 0;
      ring.hidden = false;
      setPath(null);
      if (on && W) to(want(), first ? 0 : OUT);
    },
    /** the stop is reached: in `sec` seconds, into its place */
    arrive(sec) { ring.hidden = false; then = 'place'; wait = Math.max(0.01, sec); },
    /** a walk: the way to it and the visitor, always both in sight. path: site amot */
    walk(p, sec) { setPath(p); mode = then = 'walk'; wait = Math.max(0.01, sec); },
    route: (p) => { setPath(p); },
    /** the names, letters or colours changed */
    retheme() { clearMeasureCache(); named = ''; if (on && W) redo(); },
    get stats() { return { ...stats, mode, on, W, H, k: view?.state.k || 0, cx: view?.state.cx, cy: view?.state.cy, names: [...names.children].map((n) => n.textContent), still: !glide && !job && wait <= 0 && named !== '' }; },
    tick(dt) {
      if (!on || !W) return;
      stats.frames++;
      const step = Math.min(dt, 0.1);
      if (wait > 0 && !glide && (wait -= dt) <= 0) {
        // into the place: as soon as its sheet is whole, so that the zoom ends on a sharp plan
        if (job && then === 'place') wait = 0.01; else if (mode !== 'free') { const far = mode === 'overview'; mode = then; to(want(), far ? ZOOM : ZOOM * 0.7); }
      }
      if (glide) stepGlide(step); else view.step(step);
      const moved = readMe();
      if (dirty) { if (names.classList.contains('in') && !named) names.classList.remove('in'); dirty = false; lay(); rest = 0; } else if (moved) layMe(view.state);
      if (mode === 'walk' && wait <= 0 && !glide && (slow += dt) > 0.3) {
        slow = 0;
        const v = want(), s = view.state;
        if (v.k > s.k * 1.35 || v.k < s.k * 0.8 || Math.abs(pos.X - s.cx) * s.k > W * 0.38 || Math.abs(pos.Y - s.cy) * s.k > H * 0.36) to(v, FOLLOW);
      }
      if (mode === 'place' && !glide && !ring.hidden) ring.hidden = true;
      if (job) { run(); return; }
      prepare();
      if (job || glide || view.held || view.gliding) return;
      if ((rest += dt) > 0.2 && !named && (mode !== 'walk' || wait <= 0)) { named = 'yes'; nameAll(); }
    },
  };
}
