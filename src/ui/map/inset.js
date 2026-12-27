// The small map of a guided tour: always near, always with names. At a stop it shows the stop's place and what lies round
// it; when the visitor walks, by the tour or by themselves, it goes with them: the place they are in, the names of what is
// near, the walls, the way ahead. Where the goal is out of sight a gold mark on the edge points to it. It never draws back
// to the whole Mount: at this size that is an empty square (the map itself shows it, ../mappanel.js).
//
// The same plan (plan.js), gestures (view.js), names (labels.js) and speed rule as the map itself: what moves is only moved;
// the plan is drawn in small steps within a time budget, on a sheet twice as wide as the box, and the next sheet is begun
// before the visitor comes to the edge of this one. The names lie on the sheet and move with it; those in sight stay where
// they are, and others are added as their places come in sight. One that would be cut by the edge, or lies under the arrow
// or a button, waits until it is clear. Under it all lies one sheet of the whole Mount,
// so there is never a hole. It has no frame loop of its own: tick() comes with the scene's frames.
import { h, setText } from '../dom.js';
import { AMAH } from '../../core/units.js';
import { planSteps, obstacles, sanctuaryBlock } from './plan.js';
import { createView } from './view.js';
import { labelPlacer, clearMeasureCache } from './labels.js';
import { nearView as nearOf, alongPath } from './near.js';

const BUDGET = 5;          // ms of drawing in one frame
const MARGIN = 0.5;        // a sheet reaches this much of the box beyond it on each side
const MOVE = 900, ZOOM = 700; // ms: to another place, to another scale
const NAMES = 14;          // names at a time
const LETTERS = 0.97;      // of the map's own size
const BEST = 1.75;            // px an amah among the courts, in the small box
const LEADS = 4;           // of them with a thin line to their place
const HOME = 6;            // seconds after a hand moved it until it goes with the visitor again
const AROUND = new Set(['outside', 'kidron', 'har-hamishchah', 'parah-causeway']);
const COURT = new Set(['azarah', 'ezrat-nashim']);      // their names may lie on any of their open floor
const FLOOR = new Set(['slaughter-zone', 'bein-haulam-lamizbeach', 'fifteen-steps']);
const GROUND = new Set(['har-habayit', 'azarah', 'ezrat-nashim', 'chel', 'soreg', 'outside', 'stoa']); // a name may stand here beside its place
const WIDE = new Set(['har-habayit', 'chel', 'azarah', 'ezrat-nashim', 'soreg', 'stoa']);
const ease = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** opts: { onTap() }: a tap on the map (its size changes) */
export function createInset(app, { onTap }) {
  const { ctx } = app;
  const SVG = 'http://www.w3.org/2000/svg';
  const S = (tag, cls) => { const e = document.createElementNS(SVG, tag); e.setAttribute('class', cls); return e; };
  const slot = () => ({ cv: h('canvas.mk-tmap__sheet'), nm: h('div.mk-tmap__names'), names: [], cx: 0, cy: 0, k: 0, w: 0, h: 0 });
  const base = slot(), over = S('svg', 'mk-mapv__over'), way = S('g', ''), r0 = S('path', 'mk-mo-route0'), r1 = S('path', 'mk-mo-route');
  let cur = slot(), spare = slot();
  for (const p of [r0, r1]) p.setAttribute('vector-effect', 'non-scaling-stroke');
  way.append(r0, r1);
  over.append(way);
  const ring = h('div.mk-tmap__goal', { hidden: true }, h('i'), h('b'));
  const me = h('div.mk-mapme', { html: '<svg viewBox="-60 -60 120 120"><path class="mk-mapme__cone" d="M0 0 L-42 -34 A54 54 0 0 1 42 -34 Z"/><path class="mk-mapme__a" d="M0 -13 L9 9 L0 4.5 L-9 9 Z"/></svg>' });
  const stage = h('div.mk-tmap__stage', { 'aria-hidden': 'true' }, base.cv, cur.cv, spare.cv, over, cur.nm, spare.nm, ring, me);
  const label = h('p.mk-tmap__name');

  let on = false, W = 0, H = 0, dpr = 1, model = null, view = null;
  let mode = 'place';                    // 'place' (the stop) | 'near' (with the visitor) | 'free' (the visitor moved it)
  let goal = null;                       // { X, Y, look: [X, Y] | null, zone, name }
  let glide = null;                      // a move under way
  let job = null, stale = false, dirty = true, idle = 0, slow = 0, here = null, at = null; // at: the place they stand in
  let path = null;                       // the way left on a walk, site amot
  const pos = { X: 0, Y: 0, h: 0 };
  const stats = { longest: 0, draws: 0, frames: 0 };

  // ---------------- where to look ----------------
  const bounds = () => {
    const r = model.presets.mount.rect, o = [[...r[0]], [...r[1]]];
    for (const p of [goal, pos]) if (p) { o[0][0] = Math.min(o[0][0], p.X - 25); o[0][1] = Math.min(o[0][1], p.Y - 25); o[1][0] = Math.max(o[1][0], p.X + 25); o[1][1] = Math.max(o[1][1], p.Y + 25); }
    return o;
  };
  let wide = 1;            // under 1: drawn back a little, where the box held nothing with a name (the middle of a large court on a phone)
  const best = () => BEST * clamp(Math.min(W, H) / 208, 0.82, 1.4) * wide;
  /** near enough to know the place by its neighbours, with what is looked at on it too when that is close */
  function placeView() {
    const z = goal.zone ? model.get(goal.zone) : null, m = z?.main;
    const least = m ? Math.min(m[1][0] - m[0][0], m[1][1] - m[0][1]) : 60, inside = m && ['en', 'azarah', 'chambers', 'sanctuary'].includes(z.group);
    const span = clamp(least * 0.8, 78, inside ? 90 : 170), k = Math.min(H / span, W / span);
    let { X, Y } = goal;
    if (goal.look) { const dx = goal.look[0] - X, dy = goal.look[1] - Y, d = Math.hypot(dx, dy) || 1, s = Math.min(d / 2, span * 0.28); X += (dx / d) * s; Y += (dy / d) * s; }
    return { cx: X, cy: Y, k };
  }
  /** the visitor and a little of the way ahead */
  function nearView() {
    const half = Math.min(W, H) / 2, n = nearOf(model, pos.X, pos.Y, half, best()), a = path ? alongPath(path, (half * 1.1) / n.k) : null;
    if (a) {
      const dx = (a[0] - pos.X) / 2 + (n.X - pos.X) * 0.7, dy = (a[1] - pos.Y) / 2 + (n.Y - pos.Y) * 0.7;
      const f = Math.min(1, (half * 0.66) / n.k / Math.max(1, Math.hypot(dx, dy)));
      return { cx: pos.X + dx * f, cy: pos.Y + dy * f, k: n.k };
    }
    return { cx: n.X, cy: n.Y, k: n.k };
  }
  const want = () => (mode === 'near' || !goal ? nearView() : placeView());
  /** where it goes back to by itself: with a visitor who is on a way, has no stop (a walk outside a tour) or has left it */
  const home = () => (path || !goal || strayed() ? 'near' : 'place');
  /** has the visitor gone off from the stop? (not the drone, whose eye is in the air) */
  const strayed = () => ctx.player?.mode !== 'fly' && goal && Math.hypot(pos.X - goal.X, pos.Y - goal.Y) > 14;
  /** go to a view: a zoom about the point that stays where it is, so that the stop never leaves the box on the way */
  function to(v, ms) {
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

  /** the view keeps up with the visitor; another scale is a move of its own */
  function follow(dt) {
    const v = nearView(), s = view.state;
    if (v.k > s.k * 1.28 || v.k < s.k * 0.8) { to(v, ZOOM); return; }
    const dx = v.cx - s.cx, dy = v.cy - s.cy, off = Math.hypot(dx, dy) * s.k;
    if (off < 0.6) return;
    if (off > Math.max(W, H) * 1.5) { to(v, 0); return; }          // (put somewhere else)
    if (app.reducedMotion()) { if (off > W * 0.2) to({ cx: v.cx, cy: v.cy, k: s.k }, 0); return; }
    const f = 1 - Math.exp(-dt * 2.2);
    view.set({ k: s.k, cx: s.cx + dx * f, cy: s.cy + dy * f });
  }

  // ---------------- drawing ----------------
  const farK = () => { const r = model.presets.courts.rect; return 0.8 * Math.min((W - 28) / (r[1][0] - r[0][0]), (H - 28) / (r[1][1] - r[0][1])); };
  const detail = (k) => {
    const f = farK(), p = Math.max(2.3, f * 1.56); // (the Sanctuary's own rooms only at a stop: on the way it is one building with its name)
    return { far: clamp((f * 1.06 - k) / (f * 0.14), 0, 1), parts: clamp((k / p - 0.93) / 0.07, 0, 1), things: app.mapThings() };
  };
  /** draw the plan for view v into sheet s; done() when it is whole */
  function draw(s, v, margin, named, done, size = null) {
    s.cx = v.cx; s.cy = v.cy; s.k = v.k; s.w = size ? size[0] : W * (1 + 2 * margin); s.h = size ? size[1] : H * (1 + 2 * margin);
    s.cv.width = Math.round(s.w * dpr); s.cv.height = Math.round(s.h * dpr);
    s.cv.style.width = `${s.w}px`; s.cv.style.height = `${s.h}px`;
    s.cv.classList.remove('in'); s.nm.classList.remove('in'); s.seen = s.named = false; s.names = []; s.nm.replaceChildren();
    job = planSteps(ctx, model, { g: s.cv.getContext('2d', { alpha: false }), k: v.k, x0: v.cx - s.w / 2 / v.k, y1: v.cy + s.h / 2 / v.k, w: s.w, h: s.h, dpr, land: ctx.landMap, ...detail(v.k), ...(named ? null : { far: 0 }) });
    // (the names in sight go over to the new sheet as they stand)
    if (named && cur.k && Math.abs(cur.k / s.k - 1) < 0.01) { const dx = (s.w - cur.w) / 2 + (cur.cx - s.cx) * s.k, dy = (s.h - cur.h) / 2 - (cur.cy - s.cy) * s.k; s.names = cur.names.filter((q) => q.on).map((q) => mark({ ...q, on: false, l: q.l + dx, r: q.r + dx, t: q.t + dy, b: q.b + dy, line: q.line && [q.line[0] + dx, q.line[1] + dy, q.line[2] + dx, q.line[3] + dy] })); s.nm.replaceChildren(...s.names.flatMap(partsOf)); }
    if (named) { s.nv = v; job.push(() => nameAll(s, v)); }
    job.push(done);
    stats.draws++;
  }
  function run(budget = BUDGET) {
    const t0 = performance.now();
    while (job?.length) { job.shift()(); if (performance.now() - t0 > budget) break; }
    if (job && !job.length) job = null;
    const ms = performance.now() - t0;
    if (ms > stats.longest) { stats.longest = ms; stats.at = stats.frames; }
  }
  /** does a sheet cover a view, near enough to its own scale? */
  const covers = (s, v) => s.k > 0 && v.k / s.k < 1.25 && v.k / s.k > 0.8 && Math.abs(v.cx - s.cx) * v.k + W / 2 <= (s.w / 2) * (v.k / s.k) + 1 && Math.abs(v.cy - s.cy) * v.k + H / 2 <= (s.h / 2) * (v.k / s.k) + 1;
  /** is the view about to leave the sheet? */
  const nearEdge = (s, v) => Math.abs(v.cx - s.cx) * v.k + W / 2 > (s.w / 2) * (v.k / s.k) - W * 0.14 || Math.abs(v.cy - s.cy) * v.k + H / 2 > (s.h / 2) * (v.k / s.k) - H * 0.14;
  function prepare() {
    if (job || view.held || view.gliding) return;
    const v = glide ? glide.to : view.state;
    // (names stand only on a sheet of the view's own scale)
    if (covers(cur, v) && Math.abs(v.k / cur.k - 1) < 0.02 && !(mode === 'near' && nearEdge(cur, v))) {
      if (!glide && cur.nv && (stale || Math.hypot(v.cx - cur.nv.cx, v.cy - cur.nv.cy) * v.k > Math.min(W, H) * (cur.names.length > 1 ? 0.1 : 0.04))) { cur.nv = v; stale = false; job = [() => nameAll(cur, v)]; return; }
      // the whole Mount under it, once: what shows while a hand drags the map far away
      if (!base.k && !glide) { const r = model.presets.mount.rect, k = 1; draw(base, { cx: (r[0][0] + r[1][0]) / 2, cy: (r[0][1] + r[1][1]) / 2, k }, 0, false, () => { base.cv.classList.add('in'); dirty = true; }, [560, 560]); }
      return;
    }
    // (on the way the sheet lies a little ahead)
    const s = spare, a = mode === 'near' && path && !glide ? alongPath(path, (W * 0.3) / v.k) : null;
    draw(s, a ? { cx: v.cx + (a[0] - pos.X) * 0.6, cy: v.cy + (a[1] - pos.Y) * 0.6, k: v.k } : v, MARGIN, true, () => { spare = cur; cur = s; spare.seen = spare.named = false; spare.cv.classList.remove('in'); spare.nm.classList.remove('in'); dirty = true; });
  }

  // ---------------- what lies on it ----------------
  const sx = (X, v) => (X - v.cx) * v.k + W / 2, sy = (Y, v) => H / 2 - (Y - v.cy) * v.k;
  let bars0 = null; // where the label and the button stand in the box
  function lay() {
    const v = view.state;
    for (const s of [base, cur, spare]) {
      if (!s.k) continue;
      const f = v.k / s.k, seen = s === base || (s === cur && f > 0.4 && f < 2.6);
      if (s !== base && !!s.seen !== seen) { s.seen = seen; s.cv.classList.toggle('in', seen); }
      const x = W / 2 - (s.w / 2) * f + (s.cx - v.cx) * v.k, y = H / 2 - (s.h / 2) * f - (s.cy - v.cy) * v.k;
      s.cv.style.transform = `translate(${x}px,${y}px) scale(${f})`;
      if (s !== cur) continue;
      const still = Math.abs(f - 1) < 0.02;
      if (s.named !== still) { s.named = still; s.nm.classList.toggle('in', still); }
      if (still) { s.nm.style.transform = `translate(${x}px,${y}px)`; clearNames(s, x, y, v); }
    }
    way.setAttribute('transform', `matrix(${v.k} 0 0 ${-v.k} ${W / 2 - v.cx * v.k} ${H / 2 + v.cy * v.k})`);
    layGoal(v);
    layMe(v);
  }
  /** only names that stand wholly in the box, clear of the arrow, the goal, the label and the button */
  function clearNames(s, x, y, v) {
    const mx = sx(pos.X, v), my = sy(pos.Y, v);
    for (const q of s.names) {
      const l = q.l + x, r = q.r + x, tt = q.t + y, b = q.b + y;
      let ok = l > 3 && r < W - 3 && tt > 2 && b < H - 2 && !(l < mx + 10 && r > mx - 10 && tt < my + 11 && b > my - 11);
      if (ok && !ring.hidden) ok = !(l < ring.x + 13 && r > ring.x - 13 && tt < ring.y + 13 && b > ring.y - 13);
      if (ok && bars0) for (const o of bars0) if (l < o.r + 2 && r > o.l - 2 && tt < o.b && b > o.t) { ok = false; break; }
      if (ok !== q.on) { q.on = ok; q.e.classList.toggle('in', ok); q.le?.classList.toggle('in', ok); }
    }
  }
  /** the goal: a mark on it, or on the edge, where the way to it leaves the box */
  function layGoal(v) {
    if (!goal || ring.hidden) return;
    const x0 = 13, x1 = W - 13, y0 = 13, y1 = H - 13, within = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    let x = sx(goal.X, v), y = sy(goal.Y, v);
    const out = !within(x, y);
    if (out) {
      const way0 = path || [[pos.X, pos.Y], [goal.X, goal.Y]];
      let px = clamp(sx(way0[0][0], v), x0, x1), py = clamp(sy(way0[0][1], v), y0, y1);
      for (let i = 1; i <= way0.length; i++) {
        const q = way0[i] || [goal.X, goal.Y], qx = sx(q[0], v), qy = sy(q[1], v);
        if (within(qx, qy)) { px = qx; py = qy; continue; }
        const dx = qx - px, dy = qy - py, f = Math.min(1, dx ? ((dx > 0 ? x1 : x0) - px) / dx : 1, dy ? ((dy > 0 ? y1 : y0) - py) / dy : 1);
        px += dx * f; py += dy * f;
        break;
      }
      x = px; y = py;
    }
    if (ring.out !== out) { ring.out = out; ring.classList.toggle('is-out', out); }
    ring.x = x; ring.y = y;
    ring.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }
  /** the label: the place they stand in on the way, the stop's at the stop */
  function nameHere() {
    let id = null;
    try { id = app.data.currentZoneId(); } catch { /* a place without a name */ }
    if (id !== at) { at = id; wide = 1; if (mode === 'near' && covers(cur, view.state)) dirty = stale = true; }
    const z = model.get(mode === 'place' ? goal?.zone : id), n = z ? model.nameOf(z).short : goal?.name || '';
    if (n !== here) { here = n; setText(label, n); measure(); dirty = true; }
  }
  function measure() {
    if (!W) return;
    const sr = stage.getBoundingClientRect(), f = (e) => { const r = e?.getBoundingClientRect(); return r?.width ? { l: r.left - sr.left, r: r.right - sr.left, t: r.top - sr.top, b: r.bottom - sr.top } : null; };
    const b = f(el.parentElement?.querySelector('.mk-tmap__size'));
    if (b) { b.l += 4; b.r -= 4; b.t += 4; b.b -= 4; }          // (its field is 5 px smaller than where a finger finds it)
    bars0 = [f(label) || { l: 0, r: 0, t: H, b: H }, b || { l: W, r: W, t: 0, b: 0 }];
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
  const warm = new Set();
  const mark = (q) => {
    if (q.line) { const [x0, y0, x1, y1] = q.line; q.le = h('i.mk-tmap__lead', { style: `width:${Math.hypot(x1 - x0, y1 - y0).toFixed(1)}px;transform:translate(${x0.toFixed(1)}px,${y0.toFixed(1)}px) rotate(${Math.atan2(y1 - y0, x1 - x0).toFixed(3)}rad)` }); }
    q.e = h('span.mk-mapname', { style: `font:${q.font};transform:translate(${((q.l + q.r) / 2).toFixed(1)}px,${((q.t + q.b) / 2).toFixed(1)}px) translate(-50%,-50%)${q.rot ? ' rotate(-90deg)' : ''}` }, q.name);
    return q;
  };
  const partsOf = (q) => (q.le ? [q.le, q.e] : [q.e]);
  /** the names in view v, on sheet s: where the visitor is, where they go to, then what is round them */
  function nameAll(s, v) {
    // (the ground of each place in sight is worked out once, one place a step)
    const hx = W / 2 / s.k, hy = H / 2 / s.k, cold = model.ground.filter((z) => !warm.has(z.id) && z.main[1][0] > v.cx - hx && z.main[0][0] < v.cx + hx && z.main[1][1] > v.cy - hy && z.main[0][1] < v.cy + hy);
    if (cold.length) { job.unshift(...cold.map((z) => () => { warm.add(z.id); model.anchorOf(z); }), () => nameAll(s, v)); return; }
    const d = detail(s.k), sw = s.w, sh = s.h, k = s.k, T = { k, W: sw, H: sh, x: (X) => (X - s.cx) * k + sw / 2, y: (Y) => sh / 2 - (Y - s.cy) * k, X: (px) => (px - sw / 2) / k + s.cx, Y: (py) => s.cy - (py - sh / 2) / k };
    // the box on the sheet (px), and in the site
    const bx = T.x(v.cx) - W / 2, by = T.y(v.cy) - H / 2, x0 = T.X(bx), x1 = T.X(bx + W), y0 = T.Y(by + H), y1 = T.Y(by), out = [], seen = new Set();
    const hs = sanctuaryBlock(ctx.site), mine = [pos.X, pos.Y], shown = mode === 'place' ? goal?.zone : at;    // (its name is on the label)
    const stay = s.names.filter((q) => q.on && q.id !== shown && q.r > bx && q.l < bx + W && q.b > by && q.t < by + H);
    for (const q of stay) seen.add(q.id);
    const add = (z, tier) => {
      if (!z || seen.has(z.id) || z.id === shown || (z.stacked && !z.id.startsWith('gate-'))) return;
      seen.add(z.id);
      let m = z.main, whole = false;
      if (z.group === 'sanctuary' && d.parts < 0.5) { if (z.id !== 'heichal') return; m = sanctuaryBlock(ctx.site); whole = true; }
      const g = z.id.startsWith('gate-') ? (ctx.site.elements[`mount.gate.${z.id.slice(5)}`] || ctx.site.elements[`azarah.gate.${z.id.slice(5)}`])?.box : null;
      if (g) { m = [g.min, g.max]; whole = true; }
      // the part of it that is in sight: its name goes there
      const a = [Math.max(m[0][0], x0), Math.max(m[0][1], y0)], b = [Math.min(m[1][0], x1), Math.min(m[1][1], y1)];
      if (b[0] - a[0] < 1 || b[1] - a[1] < 1) return;
      const cut = a[0] > m[0][0] || a[1] > m[0][1] || b[0] < m[1][0] || b[1] < m[1][1], grid = whole ? null : model.anchorOf(z).grid;
      const court = COURT.has(z.id);
      if (court) whole = true;
      out.push({ id: z.id, tier, name: model.nameOf(z).short, main: whole ? [a, b] : m, inside: true, on: court ? (X, Y) => { if (X > hs[0][0] && X < hs[1][0] && Y > hs[0][1] && Y < hs[1][1]) return false; const o = model.groundAt(X, Y); return !o || o === z.id || FLOOR.has(o); } : null, beside: !court && z.id !== 'heichal' && (z.area < 2500 || !!g), lead: court || (!cut && z.id !== 'heichal' && z.area < 2500),
        anchor: whole || cut ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : z.anchor, grid: whole ? null : grid && cut ? { ...grid } : grid });   // (a grid of its own: labels.js keeps the order of its cells by the grid)
      if (z.id === 'mizbeach') out.push({ ...out[out.length - 1], tier: 1, again: true, beside: false, lead: false });      // (in lighter letters rather than not at all)
    };
    const now = app.data.currentZoneId?.();
    for (const id of ['heichal', 'mizbeach', 'ezrat-nashim', 'azarah']) add(model.get(id), 2);
    add(model.get(now), 1);
    if (goal?.zone) add(model.get(goal.zone), 1);
    const off = (z) => { const m = z.main; return Math.hypot(Math.max(m[0][0] - mine[0], 0, mine[0] - m[1][0]), Math.max(m[0][1] - mine[1], 0, mine[1] - m[1][1])); };
    const near = [...model.ground, ...['gate-chuldah-w', 'gate-chuldah-e'].map((id) => model.get(id)).filter(Boolean)].filter((z) => !seen.has(z.id) && (!AROUND.has(z.id) || now === z.id));
    near.map((z) => [off(z) - z.tier * 25 + (WIDE.has(z.id) ? 30 : 0), z]).sort((a, b) => a[0] - b[0]).slice(0, 30).forEach(([, z]) => add(z, 1));
    // (over a thin outline a name may lie, it has a rim of its own; over a wall not)
    const bars = new Float32Array(obstacles(ctx, model, { k, ...d, x0, x1, y0, y1 }).filter((o) => o[4]).flatMap((o) => [T.x(o[0]), T.y(o[3]), T.x(o[2]), T.y(o[1]), o[4] ? 1 : 0]));
    const px = T.x(pos.X), py = T.y(pos.Y), taken = [{ l: px - 12, r: px + 12, t: py - 14, b: py + 12, c: 3 }, ...stay.map((q) => ({ l: q.l, r: q.r, t: q.t, b: q.b, c: 7 }))];
    for (const o of bars0 || []) taken.push({ l: o.l + bx, r: o.r + bx, t: o.t + by, b: o.b + by, c: 3 });
    // (nothing beyond the box)
    taken.push({ l: -1e5, r: bx + 3, t: -1e5, b: 1e5, c: 0 }, { l: bx + W - 3, r: 1e5, t: -1e5, b: 1e5, c: 0 }, { l: -1e5, r: 1e5, t: -1e5, b: by + 2, c: 0 }, { l: -1e5, r: 1e5, t: by + H - 2, b: 1e5, c: 0 });
    if (!ring.hidden && ring.out) taken.push({ l: ring.x + bx - 13, r: ring.x + bx + 13, t: ring.y + by - 13, b: ring.y + by + 13, c: 1 });
    // the way ahead
    if (path) for (let i = 1; i < path.length; i++) {
      const ax = T.x(path[i - 1][0]), ay = T.y(path[i - 1][1]), ex = T.x(path[i][0]) - ax, ey = T.y(path[i][1]) - ay, n = Math.ceil(Math.hypot(ex, ey) / 9);
      for (let j = 0; j < n; j++) { const X = ax + (ex * j) / n, Y = ay + (ey * j) / n; if (X > bx && X < bx + W && Y > by && Y < by + H) taken.push({ l: X, r: X, t: Y, b: Y, c: 3 }); }
    }
    if (goal) { const gx = T.x(goal.X), gy = T.y(goal.Y); taken.push({ l: gx - 13, r: gx + 13, t: gy - 13, b: gy + 13, c: 3 }); }
    const open = (id, X, Y) => { const o = model.groundAt(X, Y); return !o || o === id || GROUND.has(o) || (id === 'mizbeach' && (FLOOR.has(o) || o === 'ezrat-kohanim')); };
    const p = labelPlacer(out, T, taken, LETTERS * Math.min(1.3, (+ctx.settings.get('textSize') || 100) / 100), { open, clearOf: open, bars, lead: LEADS });
    const next = () => {
      if (stay.length + p.placed.length < NAMES && p.next()) { job.unshift(next); return; }
      for (const q of s.names) if (!stay.includes(q)) for (const e of partsOf(q)) e.remove();
      const more = p.placed.map((q) => mark({ id: q.id, name: q.item.name, font: q.font, rot: q.rot, l: q.l, r: q.r, t: q.t, b: q.b, line: q.line, on: false }));
      s.names = [...stay, ...more];
      s.nm.append(...more.flatMap(partsOf));
      if (mode === 'near' && !s.names.length && wide > 0.65) wide *= 0.78;
      dirty = true;
    };
    job.unshift(next);
  }

  // ---------------- size ----------------
  function build() {
    model = app.mapModel();
    view = createView({
      el: stage, size: () => ({ W, H }), bounds, home: () => model.presets.courts.rect, least: 1, kMax: 20, reduced: () => app.reducedMotion(),
      onChange: () => { dirty = true; }, onTap: () => onTap(),
    });
    // a hand on it: it stays where it is put until the next stop
    stage.addEventListener('pointermove', () => { if (view.held) taken(); });
    stage.addEventListener('wheel', taken, { passive: true });
    new ResizeObserver(resize).observe(stage);
  }
  const taken = () => { mode = 'free'; glide = null; idle = 0; };
  function resize() {
    const w = stage.clientWidth, hh = stage.clientHeight;
    if (!on || !w || !hh || (w === W && hh === H)) return;
    W = w; H = hh; dpr = Math.min(2, devicePixelRatio || 1);
    while (W * H * dpr * dpr * (1 + 2 * MARGIN) ** 2 > 5e6 && dpr > 1) dpr = Math.max(1, dpr - 0.25);
    redo();
  }
  const blank = (s) => { s.k = 0; s.seen = s.named = false; s.names = []; s.cv.classList.remove('in'); s.nm.classList.remove('in'); s.nm.replaceChildren(); };
  /** every sheet is drawn again (another size, other colours) */
  function redo() {
    job = null;
    for (const s of [base, cur, spare]) blank(s);
    if (mode === 'free') mode = home();
    here = null;
    nameHere();
    measure();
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
      for (const s of [base, cur, spare]) { blank(s); s.cv.width = s.cv.height = 1; }
    },
    /** a stop is coming: g: { X, Y, look, zone, name }; walk: on foot */
    stop(g, { first = false, walk = false } = {}) {
      goal = g;
      ring.hidden = false;
      setPath(null);
      mode = walk ? 'near' : 'place';
      if (!on || !W) return;
      if (walk) { nameHere(); return; }          // (they go there on foot: it stays with them)
      const v = placeView(), s = view.state, near = Math.hypot(v.cx - s.cx, v.cy - s.cy) * v.k < Math.max(W, H) * 1.6;
      nameHere();
      to(v, first || !near ? 0 : MOVE); // (a far place is not flown to over bare ground: the map is simply there)
    },
    /** the stop is reached */
    arrive() { if (path) setPath(null); if (mode === 'near') { mode = 'place'; if (on && W) { nameHere(); to(placeView(), MOVE); } } ring.hidden = true; dirty = true; },
    /** a walk: with the visitor from its first step. path: site amot */
    walk(p) { setPath(p); ring.hidden = false; mode = 'near'; if (on && W) { readMe(); nameHere(); to(nearView(), ZOOM); } },
    route: (p) => { setPath(p); },
    /** no way and no stop: only with the visitor */
    roam() { goal = null; setPath(null); ring.hidden = true; if (mode !== 'free') mode = 'near'; if (on && W) nameHere(); dirty = stale = true; },
    /** the names, letters or colours changed */
    retheme() { clearMeasureCache(); if (on && W) redo(); },
    get stats() { return { ...stats, mode, on, W, H, k: view?.state.k || 0, cx: view?.state.cx, cy: view?.state.cy, here, names: (cur.named ? cur.names : []).filter((n) => n.on).map((n) => n.e.textContent), still: !glide && !job && cur.k > 0 }; },
    /** for the checks: where the visitor and the names stand, css px of the box */
    marks: () => { const v = view.state; return { W, H, me: [sx(pos.X, v), sy(pos.Y, v)], goal: ring.hidden ? null : [ring.x, ring.y, !!ring.out], covered: covers(cur, v), sharp: !!cur.named, names: [...stage.querySelectorAll('.mk-tmap__names.in .mk-mapname.in')].map((e) => { const r = e.getBoundingClientRect(), o = stage.getBoundingClientRect(); return { n: e.textContent, l: r.left - o.left, t: r.top - o.top, r: r.right - o.left, b: r.bottom - o.top }; }), bars: bars0 }; },
    tick(dt) {
      if (!on || !W) return;
      stats.frames++;
      const step = Math.min(dt, 0.1);
      if (glide) stepGlide(step); else view.step(step);
      const moved = readMe();
      if (moved && mode !== 'free' && (mode === 'near' || cur.names.length)) dirty = true;
      if ((slow += dt) > 0.4) {
        slow = 0; nameHere();
        if (!job && !glide && cur.names.some((q) => !q.on)) stale = true;      // (a name that had to give way: another place for it)
        if (mode === 'place' && !glide && ring.hidden && strayed()) { mode = 'near'; nameHere(); to(nearView(), ZOOM); }
      }
      // a hand let go of it: after a while it goes with a visitor who walks again
      if (mode === 'free') { if (view.held || view.gliding) idle = 0; else if ((idle += dt) > HOME && moved) { mode = home(); nameHere(); to(want(), ZOOM); } }
      if (mode === 'near' && !glide) follow(step);
      if (dirty) { dirty = false; lay(); } else if (moved) layMe(view.state);
      if (!job) prepare();
      if (job) run();
    },
  };
}
