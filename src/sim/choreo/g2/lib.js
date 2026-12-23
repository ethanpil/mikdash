// Group G2 (dawn altar and both temidim) — shared staging toolkit for terumat-hadeshen, barkai, tamid-morning,
// tamid-afternoon and gazit-shema. Not a choreo module itself (the runtime loads only src/sim/choreo/*.js).
//
// A Script is one figure's day as a list of steps laid end to end from an absolute start minute: walks along authored
// waypoints (straight legs, deterministic from boot — no nav), and actions in place (a pose, a held or progressing
// phase, a heading or a point to face, props in each hand). Steps are timed by length and speed or stretched to end at
// an absolute minute (`until`), so a figure's whole morning is a pure function of the clock: evaluate(t) → where he
// stands, which way he faces, what he does and holds. Plans are rebuilt once per date (sim.generation).
//
// FreeProps are vessels, limbs, logs and carcass states standing free in the world (people.spawnProp), each with a
// visibility window and keyframed positions. The altar fires this group drives are shared wants (sim.fireWant).
import { LET_GO, burns, emptied } from '../../lib/throw.js';
import { SitePath } from '../../lib/path.js';
import { clamp, since, within, wrap, rand, smooth } from '../../lib/core.js';
import { m2w, AMAH } from '../../../core/units.js';
import { HUMAN_CLIPS } from '../../../people/clips.js';
import { RELEASE, landsAfter, baseProp } from '../../../people/contents.js';
import { dressSteps, handPose, isGesture, partPhase, standFor } from '../../lib/hands.js';

export const SPEED = { walk: 1.2, slow: 0.9, carry: 1.0, ramp: 0.85, run: 3.0, lamb: 0.8 };   // m/s ⚙
const DEG = 180 / Math.PI;
const TURN = 0.05;      // minutes over which a figure turns to the heading of its next action ⚙
const LOOK = 0.35;      // m ahead/behind on the path for a walking heading (rounds the corners) ⚙

const WORK = /^(flay|salt|rinse|hold_legs|receive|slaughter|water_beast)/;
const standPose = (walk) => (walk === 'walk' || walk === 'run' ? 'stand' : walk.replace(/_walk$/, ''));

export const headingOf = (X0, Y0, X1, Y1) => { const h = Math.atan2(X1 - X0, Y1 - Y0) * DEG; return h < 0 ? h + 360 : h; };
const angDiff = (a, b) => ((((b - a) % 360) + 540) % 360) - 180;
export const lerpH = (a, b, k) => { const h = a + angDiff(a, b) * k; return ((h % 360) + 360) % 360; };

// ------------------------------------------------------------------------------------------------ scripts

/**
 * One figure's timeline. Build with Script.from(t0, [X, Y, Z], heading) then chain walk / act / until / hold; every
 * step starts where the previous one ended. Times are absolute sim minutes; the script is evaluated with
 * since(t, t0), so it may run across midnight.
 */
export class Script {
  static from(t0, pos, heading = 0, name = '') {
    const s = new Script();
    s.t0 = t0; s.name = name;
    s.cur = [pos[0], pos[1], pos[2] ?? 16];
    s.h = heading;
    s.u = 0;            // minutes since t0 at the end of the last step
    s.dist = 0;         // metres walked so far (keeps the stride phase continuous across walks)
    s.steps = [];
    s.warn = [];
    s.exactZ = false;   // exact(): place on the authored Z (no floor query) unless a step says otherwise
    return s;
  }
  /**
   * Steps from here on stand at their authored Z by default (pass zExact: false on a leg over stairs). For flat
   * pavement, the ramp (kevZ) and the altar top: no physics query per frame, and no snapping onto a higher collider
   * passed overhead (a table top, the nanasin's cedar blocks, a roof) as placeNear can.
   */
  exact(b = true) { this.exactZ = !!b; return this; }
  /**
   * The avnet from the next step on: false once the man's avodah is done (it is sha'atnez, worn only in the avodah —
   * Rambam Klei HaMikdash 8:11), true as he goes back to it; undefined = his pool's own (qa-r2 SIM-R2-1).
   */
  avnet(on) { this.av = on === undefined ? undefined : !!on; return this; }
  get tEnd() { return this.t0 + this.u; }
  /** absolute time of the end of the script so far */
  now() { return this.t0 + this.u; }
  _push(st) {
    st.u0 = this.u; st.u1 = this.u + Math.max(0, st.d);
    st.hIn = this.h;
    st.av = this.av;
    this.u = st.u1;
    this.steps.push(st);
    return this;
  }
  /**
   * Walk from the current position through points [[X,Y,Z], ...]. opts: speed (m/s) | until (absolute minute to
   * arrive), pose ('walk' | 'run' | 'carry_walk' | 'carry_shoulder_walk' | 'carry_limbs_walk' | 'lead_walk' |
   * 'torch_walk'), props [right, left], back (walks facing backwards — not used for kohanim).
   */
  walk(points, opts = {}) {
    const pts = [this.cur, ...points.map((p) => [p[0], p[1], p[2] ?? this.cur[2]])];
    const path = new SitePath(pts);
    const L = path.length;
    let d;
    if (Number.isFinite(opts.until)) {
      d = opts.until - this.now();
      if (d < 0.02) { this.warn.push(`walk ${this.name}@${pts[1]} late ${d.toFixed(2)}`); d = Math.max(0.02, L / (SPEED.run * 60)); }
    } else d = L / ((opts.speed || SPEED.walk) * 60);
    const st = { kind: 'walk', d, path, pts, L, pose: opts.pose || 'walk', props: opts.props || null, dist0: this.dist, zx: !!(opts.zExact ?? this.exactZ) };
    this.dist += L;
    const last = pts[pts.length - 1], prev = pts[pts.length - 2];
    this._push(st);
    this.cur = [last[0], last[1], last[2]];
    if (L > 1e-6) this.h = headingOf(prev[0], prev[1], last[0], last[1]);
    st.hOut = this.h;
    return this;
  }
  /** walk so as to arrive at an absolute minute */
  walkBy(tArrive, points, opts = {}) { return this.walk(points, { ...opts, until: tArrive }); }
  /**
   * Wait where he is (opts.wait: the act's options) until it is time to walk `points` at an ordinary pace
   * (opts.speed), arriving at tArrive — instead of stretching the whole walk into a crawl.
   */
  walkAt(tArrive, points, opts = {}) {
    const go = tArrive - walkMin(this.cur, points, opts.speed || SPEED.walk);
    if (go > this.now() + 0.01) this.until(go, opts.wait || { pose: 'stand', heading: this.h });
    return this.walk(points, { ...opts, until: tArrive });
  }
  /**
   * An action in place for `min` minutes. opts: pose, phase (number held | [a, b] progress over the step | null = the
   * people system animates it), heading | face [X, Y], props [right, left], sway (deg of idle turning).
   * A hand going down to a thing (a part of a bow, a reach) at `at` | `face` [X, Y, Z] = where the thing lies: he stands
   * where his hand meets it (_meet), wherever the way there was drawn to.
   */
  act(min, opts = {}) {
    let h = this.h;
    if (opts.at && Number.isFinite(opts.heading)) h = opts.heading;
    else if (opts.at || opts.face) h = headingOf(this.cur[0], this.cur[1], (opts.at || opts.face)[0], (opts.at || opts.face)[1]);
    else if (Number.isFinite(opts.heading)) h = opts.heading;
    // thrown on the fire: his hands are empty from the moment it leaves them (lib/throw.js)
    if (opts.pose === 'toss' && opts.phase?.[0] === 0 && opts.phase[1] === 1 && opts.props?.some(burns)) {
      const { face, ...o } = opts, half = (a, b, props) => this.act(min * (b - a), { ...o, heading: h, phase: [a, b], props });
      half(0, LET_GO, opts.props);
      (this.thrown ||= []).push({ t: this.now(), at: this.cur.slice(), h, pose: 'toss', props: opts.props });
      return half(LET_GO, 1, opts.props.map(emptied));
    }
    // he turns to a thing before his hands go to it
    if ((WORK.test(opts.pose) || isGesture(handPose(opts.pose || '', opts.phase, 2))) && !(Array.isArray(opts.phase) && opts.phase[0] > 0.02)) this._turn(h);
    const st = { kind: 'act', d: min, pos: this.cur.slice(), pose: handPose(opts.pose || 'stand', opts.phase, opts.table ? 2 : ((opts.at || opts.face)?.[2] ?? NaN) - this.cur[2]), phase: opts.phase ?? null, h, ...(opts.table !== undefined && { table: opts.table }), props: opts.props || null,
      sway: opts.sway ?? 0, seed: opts.seed ?? 0, turn: opts.turn ?? TURN, zx: !!(opts.zExact ?? this.exactZ), slab: opts.slab };
    this._push(st);
    this.h = h;
    st.hOut = h;
    const to = opts.at || opts.face;
    if (to?.length > 2 && Array.isArray(opts.phase) && opts.phase[0] > 0.45 && /^reach_/.test(st.pose)) this._meet(to, st);
    return this;
  }
  /** the turn to the heading of a gesture, out of the time of what came before it (or a step of its own when that is short) */
  _turn(h) {
    const D = Math.abs(angDiff(this.h, h)), p = this.steps[this.steps.length - 1];
    if (D < 12 || !p || p.kind === 'hide') return;
    const d = 0.008 + 0.00018 * D, T = { kind: 'act', d, pos: this.cur.slice(), pose: p.kind === 'walk' ? standPose(p.pose) : p.pose, phase: null, h, props: p.props, sway: 0, seed: 0, turn: d, zx: p.zx };
    if (p.kind === 'act') { if (p.d < 2 * d || isGesture(p.pose) || p.phase != null) { if (!/^(stand|carry)/.test(p.pose)) T.pose = standPose(p.props ? 'carry_walk' : 'walk'); } else { p.d -= d; p.u1 -= d; this.u -= d; } } else if (p.d > 6 * d) { p.d -= d; p.u1 -= d; this.u -= d; }
    this._push(T);
    this.h = T.hOut = h;
  }
  /**
   * He comes up from a thing at `to` (site amot): the whole stop is moved so that it lies where this very hand reaches
   * (lib/hands.js standFor), before a table square to its edge. The minutes stay; the walk here ends at the new place.
   */
  _meet(to, st) {
    const L = this.steps, prev = L[L.length - 2];
    if (!prev || prev.kind !== 'act') return;
    const a = (prev.props || []).filter(Boolean).map(baseProp), b = (st.props || []).filter(Boolean).map(baseProp), less = (x, y) => { const q = [...y]; return x.filter((n) => { const k = q.indexOf(n); if (k >= 0) q.splice(k, 1); return k < 0; }); };
    const what = less(b, a)[0] || less(a, b)[0];
    if (!what) return;
    const table = to[2] - st.pos[2] > 1;
    let h = st.h;
    if (table) { const q = Math.round(h / 90) * 90; if (Math.abs(q - h) < 44) h = q % 360; }
    const p = standFor(what, to, h, st.pos[2], table), far = Math.hypot(p[0] - st.pos[0], p[1] - st.pos[1]);
    if (far > 2.6) { this.warn.push(`meet ${this.name} ${what} is ${far.toFixed(1)} amot off`); return; }
    let i = L.length - 1;
    while (i >= 0 && L[i].kind === 'act' && L[i].pos[0] === st.pos[0] && L[i].pos[1] === st.pos[1]) i--;
    const w = L[i], old = st.pos;
    if (!w || w.kind !== 'walk') return;
    for (let j = i + 1; j < L.length; j++) if (L[j].pos === old || L[j].pos[0] === old[0]) L[j].pos = p.slice();
    for (const q of [prev, st]) q.h = q.hOut = h;
    st.hIn = h; this.h = h;
    w.pts[w.pts.length - 1] = p.slice();
    this.dist -= w.L;
    w.path = new SitePath(w.pts); w.L = w.path.length; this.dist += w.L;
    const n = w.pts.length; if (w.L > 1e-6) w.hOut = headingOf(w.pts[n - 2][0], w.pts[n - 2][1], p[0], p[1]);
    if (L[i + 1]) L[i + 1].hIn = w.hOut;
    this.cur = p.slice();
  }
  /**
   * One gesture at the pace a man makes it: the clip's own seconds (never a throw stretched over half a minute).
   * opts as act; phase [a, b] = a part of it; tempo 0.8 = a little slower.
   */
  once(pose, opts = {}) {
    const ph = opts.phase || [0, 1];
    return this.act(clipMin(pose) * Math.abs(ph[1] - ph[0]) / (opts.tempo || 1), { ...opts, pose, phase: ph });
  }
  /** an action held until an absolute minute (absorbs the slack in a timeline) */
  until(tAbs, opts = {}) {
    const d = tAbs - this.now();
    if (d < -1e-6) this.warn.push(`until ${this.name} late ${d.toFixed(2)} (${opts.pose || 'stand'})`);
    return this.act(Math.max(0, d), opts);
  }
  /** out of sight (inside a chamber, away) until an absolute minute, then on again from `pos` */
  hide(tAbs, pos, heading) {
    const d = tAbs - this.now();
    if (d < -1e-6) this.warn.push(`hide ${this.name} late ${d.toFixed(2)}`);
    const st = { kind: 'hide', d: Math.max(0, d), pos: this.cur.slice() };
    this._push(st);
    if (pos) this.cur = [pos[0], pos[1], pos[2] ?? this.cur[2]];
    if (Number.isFinite(heading)) this.h = heading;
    st.hOut = this.h;
    return this;
  }
  /** shift the position without walking (a step up onto a ledge; kneeling forward) over `min` minutes; back: he goes backward */
  shift(to, min, opts = {}) {
    const st = { kind: 'shift', d: min, a: this.cur.slice(), b: [to[0], to[1], to[2] ?? this.cur[2]], pose: opts.pose || 'walk', phase: opts.phase ?? null,
      props: opts.props || null, h: Number.isFinite(opts.heading) ? opts.heading : this.h, dist0: this.dist, back: !!opts.back, zx: !!(opts.zExact ?? this.exactZ) };
    const L = Math.hypot(st.b[0] - st.a[0], st.b[1] - st.a[1]) * AMAH;
    st.L = L;
    this.dist += L;
    this._push(st);
    this.cur = st.b.slice();
    this.h = st.h;
    st.hOut = st.h;
    return this;
  }
}

/** a one-shot clip's own length (min) */
export const clipMin = (pose) => 1 / (HUMAN_CLIPS[pose].rate * 60);
/** minutes from the start of a gesture until what it casts or pours leaves the vessel, and until it lands D m away */
export const releaseMin = (pose) => RELEASE[pose].at[0] * clipMin(pose);
export const landMin = (pose, D) => landsAfter(pose, HUMAN_CLIPS[pose].rate, D) / 60;
/** the site point `fwd` and `right` metres from [X, Y] for a man facing `h`, at height Z (amot) */
export const ahead = (p, h, fwd, right, Z) => {
  const a = h / DEG, f = fwd / AMAH, q = right / AMAH;
  return [p[0] + Math.sin(a) * f + Math.cos(a) * q, p[1] + Math.cos(a) * f - Math.sin(a) * q, Z ?? p[2]];
};

/** the whole script dressed for what the hands do (lib/hands.js dressSteps), once it is written */
function fitScript(S) {
  const steps = [];
  dressSteps(S.steps.map((st) => ({ d: st.d, still: st.kind === 'act', pose: st.pose, slab: st.slab, h: st.kind === 'act' ? st.h : null, pos: st.kind === 'act' ? st.pos : null, r: st.props?.[0], l: st.props?.[1], table: st.table,
    phase: Array.isArray(st.phase) && st.kind === 'act' ? st.phase : null, hide: st.kind === 'hide' }))).forEach((parts, i) => {
    const st = S.steps[i];
    let u0 = st.u0;
    parts.forEach((u, q) => {
      const n = parts.length === 1 ? st : { ...st, d: u.d, u0, u1: u0 + u.d, ...(q ? { hIn: st.h } : {}) };
      u0 += u.d;
      n.pose = u.pose;
      if (partPhase(u, 0) !== null) n.play = u;
      if ((u.r || null) !== (st.props?.[0] || null) || (u.l || null) !== (st.props?.[1] || null)) n.props = [u.r, u.l];
      steps.push(n);
    });
  });
  S.steps = steps;
  S._fit = steps.length;
}

const _q = {}, _q2 = {};
/**
 * The figure at time t → out { vis, X, Y, Z, h, pose, ph (number | undefined), pr, pl, k (step index) }.
 * phaseFor(pose, metres) gives the stride-matched phase for walking poses.
 */
export function evalScript(S, t, out, phaseFor) {
  out.vis = false;
  if (!S || !S.steps.length) return out;
  if (S._fit !== S.steps.length) fitScript(S);
  let u = since(t, S.t0);
  const total = S.u;
  if (u > total + 1e-9) return out;              // gone (or a time before the start)
  const steps = S.steps;
  let lo = 0, hi = steps.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (steps[m].u0 <= u) lo = m; else hi = m - 1; }
  const st = steps[lo];
  if (st.kind === 'hide') return out;
  const k = st.d > 1e-9 ? clamp((u - st.u0) / st.d) : 1;
  out.vis = true; out.k = lo; out.kk = k; out.zx = !!st.zx; out.av = st.av;
  out.pr = st.props ? st.props[0] ?? null : null;
  out.pl = st.props ? st.props[1] ?? null : null;
  if (st.kind === 'walk') {
    const d = k * st.L;
    const p = st.path.sample(d, _q);
    out.X = p.X; out.Y = p.Y; out.Z = p.Z;
    if (st.L > 2 * LOOK) {
      const a = st.path.sample(Math.max(0, d - LOOK), _q2);
      const ax = a.X, ay = a.Y;
      const b = st.path.sample(Math.min(st.L, d + LOOK), _q2);
      out.h = headingOf(ax, ay, b.X, b.Y);
    } else out.h = st.hOut;
    // turn from the previous heading over the first metre
    if (d < 1) out.h = lerpH(st.hIn, out.h, smooth(0, 1, d));
    out.pose = st.pose;
    out.ph = phaseFor ? phaseFor(st.pose, st.dist0 + d) : undefined;
    return out;
  }
  if (st.kind === 'shift') {
    out.X = st.a[0] + (st.b[0] - st.a[0]) * k; out.Y = st.a[1] + (st.b[1] - st.a[1]) * k; out.Z = st.a[2] + (st.b[2] - st.a[2]) * k;
    out.h = st.h;
    out.pose = st.pose;
    out.ph = st.phase != null ? phaseOf(st.phase, k, u - st.u0, t) : (phaseFor && /walk|run/.test(st.pose) ? phaseFor(st.pose, st.dist0 + (st.back ? 1 - k : k) * st.L) : undefined);
    return out;
  }
  // act
  out.X = st.pos[0]; out.Y = st.pos[1]; out.Z = st.pos[2];
  let h = st.h;
  if (st.sway) h += st.sway * swayAt(st.seed, t);
  const el = u - st.u0;
  out.h = st.turn > 0 && el < st.turn ? lerpH(st.hIn, h, smooth(0, st.turn, el)) : ((h % 360) + 360) % 360;
  out.pose = st.pose;
  out.ph = st.play ? partPhase(st.play, el) : phaseOf(st.phase, k, el, t);
  return out;
}

/** phase spec: null → undefined (animated by people); number → held; [a, b] → a..b over the step; { cycle: s, off } → loop;
 *  a function of the clock t (minutes) → its value (a pose driven by a fixture: the muchni's wheel) */
function phaseOf(spec, k, elMin, t) {
  if (spec == null) return undefined;
  if (typeof spec === 'number') return spec;
  if (typeof spec === 'function') return spec(t);
  if (Array.isArray(spec)) return spec[0] + (spec[1] - spec[0]) * k;
  if (spec.cycle) { const p = (elMin * 60) / spec.cycle + (spec.off || 0); return p - Math.floor(p); }
  return undefined;
}

/** slow idle turning in [-1, 1] (two seeded sines; t in minutes) */
function swayAt(seed, t) {
  const a = rand(seed, 'sa') * 6.283, b = rand(seed, 'sb') * 6.283, p = 2.5 + 2 * rand(seed, 'sp');
  return 0.65 * Math.sin((t / p) * 6.283 + a) + 0.35 * Math.sin((t / (p * 1.7)) * 6.283 + b);
}

// ------------------------------------------------------------------------------------------------ applying to figures

/** the stride-matched phase for a slot's actor (feet planted); falls back to a nominal stride */
export function phaseFn(ctx, slot) {
  const f = ctx.people?.util?.phaseFor;
  return (pose, metres) => {
    if (f && slot.actor) return f(slot.actor, pose, Math.max(0, metres));
    const p = Math.max(0, metres) / (pose === 'run' ? 2.4 : 1.45);
    return p - Math.floor(p);
  };
}

/** right / left props through Actor.setProps (change-cached on the slot) */
export function setProps(slot, r, l) {
  r = r || null; l = l || null;
  if (slot._sr === r && slot._sl === l && slot.actor) return slot;
  slot._sr = r; slot._sl = l;                              // as named, with what the vessels hold (people/contents.js)
  slot._g2r = baseProp(r); slot._g2l = baseProp(l);
  const a = slot.ensure();
  if (a.setProps) a.setProps(r, l); else a.setProp(r, 'right');
  slot._prop = slot._g2r; slot._hand = 'right';
  return slot;
}

/** pose a pooled human from a script output (placeNear keeps stairs, ramps and the altar top on their floors) */
export function applyFigure(slot, st) {
  if (!st.vis) return false;
  if (st.zx) slot.place(st.X, st.Y, st.Z); else slot.placeNear(st.X, st.Y, st.Z);
  slot.heading(st.h).pose(st.pose, st.ph);
  setProps(slot, st.pr, st.pl);
  slot.avnet(st.av);
  slot.show();
  return true;
}

/** a script per slot: evaluate and apply; returns how many are shown */
export function runScripts(ctx, pool, scripts, t, out, fns) {
  let n = 0;
  for (let i = 0; i < scripts.length; i++) {
    const S = scripts[i];
    if (!S) continue;
    const slot = pool.slot(i);
    if (!fns[i]) fns[i] = phaseFn(ctx, slot);
    evalScript(S, t, out, fns[i]);
    if (applyFigure(slot, out)) n++;
  }
  return n;
}

/** animal lead rope (cached): lamb.setLead(human actor) */
export function setLead(animalSlot, humanSlot) {
  const h = humanSlot ? humanSlot.ensure() : null;
  if (animalSlot._g2lead === h && animalSlot.actor) return;
  animalSlot._g2lead = h;
  animalSlot.ensure().setLead?.(h, 'right');
}

// ------------------------------------------------------------------------------------------------ free props

/**
 * Free-standing props (people.spawnProp): spawned hidden at init. Each item: { name, show: [t0, t1] (absolute minutes,
 * cyclic), keys: [{ t, X, Y, Z, h, lerp? }] (position from the last key at or before t; `lerp` on a key eases from the
 * previous one) }. update(t) shows and places them; hideAll() on release.
 */
export class FreeProps {
  constructor(ctx) { this.ctx = ctx; this.items = []; this.byName = new Map(); }
  /** reserve a prop actor of this name (reused across plans) */
  get(name, i) {
    let list = this.byName.get(name);
    if (!list) { list = []; this.byName.set(name, list); }
    while (list.length <= i) {
      let a = null;
      try { a = this.ctx.people?.spawnProp?.(name, { seed: 0x6732 + list.length }) || null; } catch { a = null; }
      a?.setVisible(false);
      list.push({ a, vis: false, X: NaN, Y: NaN, Z: NaN, h: NaN });
    }
    return list[i];
  }
  /** replace the plan: items [{ name, show, keys, unless? (t) → true while it is not there }] */
  setPlan(items) {
    const count = new Map();
    this.items = items.map((it) => {
      const i = count.get(it.name) || 0;
      count.set(it.name, i + 1);
      return { ...it, slot: this.get(it.name, i) };
    });
    for (const [name, list] of this.byName) {
      for (let i = count.get(name) || 0; i < list.length; i++) this._vis(list[i], false);
    }
  }
  update(t) {
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i], s = it.slot;
      if (!s.a) continue;
      const on = (it.show ? within(t, it.show[0], it.show[1]) : true) && !it.unless?.(t);
      if (on) {
        const k = keyAt(it.keys, t, it.show ? it.show[0] : it.keys[0].t);
        if (k) this._place(s, k);
      }
      this._vis(s, on);
    }
  }
  hideAll() { for (const list of this.byName.values()) for (const s of list) this._vis(s, false); }
  _vis(s, on) { if (s.a && s.vis !== on) { s.vis = on; s.a.setVisible(on); } }
  _place(s, k) {
    // NaN-safe change cache (a fresh prop has no position yet)
    if (!(Math.abs(s.X - k.X) <= 1e-4 && Math.abs(s.Y - k.Y) <= 1e-4 && Math.abs(s.Z - k.Z) <= 1e-4)) {
      s.X = k.X; s.Y = k.Y; s.Z = k.Z;
      s.a.setSite(k.X, k.Y, k.Z);
    }
    if (!(Math.abs(s.h - k.h) <= 1e-4)) { s.h = k.h; s.a.setHeading(k.h); }
  }
  get count() { return this.items.length; }
  get shown() { let n = 0; for (const it of this.items) if (it.slot.vis) n++; return n; }
}

const _k = { X: 0, Y: 0, Z: 0, h: 0 };
/** keyframes [{ t, X, Y, Z, h, lerp, dur }] → the pose at t (keys ordered by time since `base`) */
function keyAt(keys, t, base) {
  if (!keys?.length) return null;
  const u = since(t, base);
  let i = 0;
  for (let j = 0; j < keys.length; j++) if (since(keys[j].t, base) <= u) i = j;
  const k = keys[i];
  if (k.lerp && i > 0 && k.dur > 0) {
    const p = keys[i - 1];
    const f = smooth(0, k.dur, u - since(k.t, base));
    _k.X = p.X + (k.X - p.X) * f; _k.Y = p.Y + (k.Y - p.Y) * f; _k.Z = p.Z + (k.Z - p.Z) * f; _k.h = lerpH(p.h, k.h, f);
    return _k;
  }
  // before the first key's time inside the window: the first key
  return k;
}

// ------------------------------------------------------------------------------------------------ movables

/** a movable's userData call, change-cached on the holder */
export function movableCall(ctx, holder, id, fn, v) {
  const node = ctx.movables?.get?.(id);
  if (!node) return;
  const key = `${id}:${fn}`;
  if (holder[key] === v) return;
  holder[key] = v;
  if (fn === 'visible') node.visible = !!v;
  else node.userData?.[fn]?.(v);
}

// ------------------------------------------------------------------------------------------------ misc

/** the player within `range` metres (plan distance) of a site point */
export function playerNear(ctx, p, range) {
  const pp = ctx.player?.position;
  if (!pp || !p) return false;
  const w = m2w(p[0], p[1], p[2] ?? 16);
  return Math.hypot(pp.x - w.x, pp.z - w.z) < range;
}

/** the window [t0, t1] of a schedule event by id (null when it does not run today) */
export function win(sim, id) {
  const e = sim.event(id);
  // (an event a module retimes keeps the data's window as tPlan: the staging reads that — gate-sim-data)
  return e && Number.isFinite(e.t0) ? (e.tPlan ? [e.tPlan[0], e.tPlan[1]] : [e.t0, e.t1]) : null;
}

/** minutes a walk takes over points from `from` */
export function walkMin(from, points, speed = SPEED.walk) {
  let L = 0, p = from;
  for (const q of points) { L += Math.hypot(q[0] - p[0], q[1] - p[1]) * AMAH; p = q; }
  return L / (speed * 60);
}

/**
 * The pool seed whose slot i is slot (k + i) of a pool seeded `base` (sim/lib/actors.js: a slot's face is
 * (seed × 7919 + i × 104729) mod 2³²; 7919 is odd, so it has an inverse mod 2³²). Lets a small pool continue men from
 * the middle of another module's pool — e.g. lotteries' Gazit men 11–18, who won the fourth lottery.
 */
export function seedFrom(base, k) {
  const M = 1n << 32n;
  let [r0, r1, s0, s1] = [M, 7919n, 0n, 1n];
  while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; }
  const inv = ((s0 % M) + M) % M;
  const target = (BigInt(base) * 7919n + BigInt(k) * 104729n) % M;
  return Number((target * inv) % M);
}

/** seeded jitter in [-a, a] */
export const jit = (seed, a, k0, k1) => (rand(seed, k0, k1) * 2 - 1) * a;

export { since, within, wrap, clamp, smooth };
