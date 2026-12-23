// The wood and the ashes of the altar as work (Tamid 2:2–5): who takes which load from the pile by the ramp, where he
// stands with it at the ma'arachah, which log he lays at which second, which stroke of a fork brings one of the night's
// down, and how each shovelful of ash gets onto the tapuach. terumat-hadeshen.js writes the men's day with these; what
// they plan goes to the altar's own drawing (world/altar/wood-live.js), so that nothing is seen there which no hand put.
//
// The sources give the order and the wood, not the numbers: how many loads, how many men, and that about a third of the
// night's wood lies on, charred, as the foot of the new pile, are reconstruction ⚙.
import { HUMAN_CLIPS, WOOD, SHOVEL, WOOD_GO, SHOVEL_GO, LOAD, LOAD_AT } from '../../../people/clips.js';
import { GREAT, INCENSE } from '../../../world/altar/woodpile-laid.js';
import { takeDown, BuildUp, outermost } from '../../../world/altar/wood-plan.js';
import { ahead, headingOf, clipMin, SPEED, jit, wrap } from './lib.js';
import { AMAH } from '../../../core/units.js';
import { rand } from '../../lib/core.js';

export const PER_LOAD = 4;                              // billets on a shoulder ⚙ (about 8 kg each)
const KEEP = { great: 100, incense: 8 };                // of the night's, charred, left lying as the new pile's foot ⚙
const FLY = 0.42 / 60;
/** loads a pile wants */
export const LOADS = { great: (GREAT.length - KEEP.great) / PER_LOAD, incense: (INCENSE.length - KEEP.incense) / PER_LOAD };

// ------------------------------------------------------------------------------------------------ the pile by the ramp

/**
 * The wood east of the ramp's foot (⚙ place): loads as a man takes them, each billets of fig, walnut and oil-wood (Tamid
 * 2:3), four layers in columns two deep; the fine fig wood for the second pile (Tamid 2:5) at the north end. In the order
 * in which they are taken: from the top, the row toward the ramp first.
 */
export function woodStack(P, seed) {
  const Z = P.Z, X0 = 230.7, out = [], n = LOADS.great, cols = Math.ceil(n / 8), Y0 = P.ramp.foot - 1.7, wood = [], tall = [0, 0.3, 0.6, 0.9];
  for (let row = 0; row < 2; row++) for (let layer = 3; layer >= 0; layer--) for (let c = 0; c < cols; c++) wood.push({ row, z: layer * 0.29, c });
  const fig = Array.from({ length: LOADS.incense }, (_, q) => ({ row: 0, z: (LOADS.incense - 1 - q) * 0.2, c: cols }));
  for (const [list, name] of [[wood.slice(-n), 'firewood_4'], [fig, 'figwood_4']]) for (const s of list) {
    const j = out.length, X = X0 + s.row * 0.68 + jit(seed, 0.05, 'wx', j), Y = Y0 + 1.72 * s.c + jit(seed, 0.07, 'wy', j);
    const layer = tall.reduce((q, z, i) => (Math.abs(z - s.z) < Math.abs(tall[q] - s.z) ? i : q), 0);
    out.push({ name, layer, X, Y, Z: Z + s.z / AMAH, h: jit(seed, 3, 'wh', j), stand: [X - LOAD_AT / AMAH, Y, Z], pick: null });
  }
  return out;
}

/** he takes a load up from the stack and onto his shoulder; from when on it is his */
export function takeLoad(s, st) {
  const min = clipMin('take_load_0'), pose = `take_load_${st.layer}`;
  s.act(min * LOAD.take, { pose, phase: [0, LOAD.take], heading: 90, turn: 0.02 });
  st.pick = s.now();
  s.act(min * (1 - LOAD.take), { pose, phase: [LOAD.take, 1], heading: 90, props: [st.name, null] });
  s.once('shoulder_load', { heading: 90, props: [st.name, null] });
  return s;
}
export const CARRY = { pose: 'carry_load_walk', speed: SPEED.carry };

// ------------------------------------------------------------------------------------------------ laying

/** where a man stands to lay wood on the great pile: before its face, and at its two ends (Tamid 2:4: its face east) ⚙ (its
 *  north-east corner is left open: from there a visitor sees the men before the face, lit by the fire) */
export function stations(A) {
  const g = A.great, S = g.min[1] - 1.2, N = g.max[1] + 1.2, x = g.min[0];
  return [
    { id: 'E1', at: [g.max[0] + 1.2, g.min[1] + 1.7], in: 'E' }, { id: 'E2', at: [g.max[0] + 1.2, g.max[1] - 1.7], in: 'E' },
    { id: 'S1', at: [x + 4.4, S], in: 'S' }, { id: 'S2', at: [x + 1.6, S - 0.1], in: 'S' }, { id: 'S3', at: [x - 0.8, S + 0.1], in: 'S' },
    { id: 'N2', at: [x + 1.9, N + 0.1], in: 'N' }, { id: 'N3', at: [x - 0.8, N - 0.1], in: 'N' },
  ].map((s) => ({ ...s, at: [...s.at, A.ZT], busy: -Infinity }));
}

/** one pile's wood: its laying (BuildUp) and the plan for its drawing */
export class Pile {
  constructor(recs, strokes, keep, night = false) {
    const D = takeDown(recs, strokes.slice().sort((a, b) => a.t - b.t).slice(0, recs.length - keep));
    this.recs = recs; this.keep = D.keep; this.off = D.off;
    this.last = night ? shoulderLogs(NIGHT_AT) : [];
    this.up = new BuildUp(recs, D.keep, { fly: FLY, last: this.last });
    this.lays = [];
  }
  /** for the altar: every minute on the day's clock (wood-live.js plan) */
  plan(base, light) {
    return { base: wrap(base), light: wrap(light), keep: this.keep, last: this.last, off: this.off.map((o) => ({ i: o.i, t: wrap(o.t) })), lays: this.lays.map((l) => ({ ...l, t: wrap(l.t) })) };
  }
}

/** the logs at the pile's shoulder before its face: they burn away in the evening, and the night's are laid in their place ⚙
 *  (north of the limbs, which are cast on from the south and rest on the logs there: g1/places.js onPile) */
const shoulderLogs = (at) => outermost(GREAT, 4, (r) => r[0] > at[0] - 5.4 && r[1] > at[1] - 0.6 && r[1] < at[1] + 3);
const NIGHT_AT = [229.4, 321.5];                        // = places.js greatFace
/** the night's two logs of one man standing at `at`: the n-th and the next → [{ pose, h, from, x }] */
export function nightLays(at, n) {
  const last = shoulderLogs(NIGHT_AT);
  return [0, 1].map((q) => layWay(at, GREAT[last[(n + q) % last.length]]));
}
/** how a man at `at` lays the log r: the pose, the way he faces, and where his hand lets it go */
function layWay(at, r) {
  const h = headingOf(at[0], at[1], r[0], r[1]), a = h / 57.29578, [c, d] = flat(r);
  const pose = Math.abs(Math.sin(a) * c + Math.cos(a) * d) > 0.7 ? 'lay_wood' : 'lay_wood_x', [f, q, up] = WOOD_GO[pose];
  return { pose, h, from: ahead(at, h, f, q, at[2] + up / AMAH), x: pose === 'lay_wood_x' };
}
const flat = (r) => [Math.cos(r[3]), Math.sin(r[3])];
/** the load on his left shoulder laid log by log, each where it is to lie: he turns to the place, lets it down before him */
export function layLoad(s, pile, name, n = PER_LOAD) {
  const kind = name.replace(/_\d$/, ''), one = kind === 'figwood' ? 'billet_fig' : 'billet', min = clipMin('lay_wood');
  for (let k = n; k > 0; k--) {
    // (when what is wanted next lies on a log still in another's hand, he waits for it)
    let wait = 0;
    while (wait < 0.6 && pile.up.best(s.now() + wait + WOOD.go * min, s.cur) < 0) wait += 0.02;
    if (wait) s.act(wait, { pose: 'carry_load', props: [null, `${kind}_${k}`] });
    const at = s.cur, t = s.now() + WOOD.go * min, i = pile.up.take(t, at);
    if (i < 0) { s.warn.push(`no place for a log ${name}@${at.map((x) => x.toFixed(1))}`); return; }
    const { pose, h, from, x } = layWay(at, pile.recs[i]);
    const rest = k > 1 ? `${kind}_${k - 1}` : null, o = { pose, heading: h, turn: 0.012 };
    s.act(min * WOOD.take, { ...o, phase: [0, WOOD.take], props: [null, `${kind}_${k}`] });
    s.act(min * (WOOD.go - WOOD.take), { ...o, phase: [WOOD.take, WOOD.go], props: [one, rest] });
    pile.lays.push({ i, t: s.now(), from, h, x, who: s.name });
    s.act(min * (1 - WOOD.go), { ...o, phase: [WOOD.go, 1], props: [null, rest] });
  }
}

// ------------------------------------------------------------------------------------------------ forks and shovels

const STROKE = 1 / HUMAN_CLIPS.stoke.rate / 60;         // minutes
/** a man works at the pile with his fork until tEnd; every `every`-th stroke, at its reach, breaks one log down */
export function forkWork(s, tEnd, strokes, o, { every = 2, from = -Infinity, to = Infinity } = {}) {
  const t0 = s.now(), at = s.cur;
  for (let k = 0; ; k++) {
    const t = t0 + STROKE * (0.25 + every * k);
    if (t > Math.min(to, tEnd - 0.02)) break;
    if (t >= from) strokes.push({ t, at });
  }
  return s.until(tEnd, { pose: 'stoke', ...o, phase: { cycle: STROKE * 60 } });
}

/** he minds a fire until tEnd: some strokes with the fork, then he stands by and watches it, and again ⚙ */
export function mindFire(s, tEnd, o, seed) {
  for (let k = 0; s.now() < tEnd - 1e-6; k++) {
    s.until(Math.min(tEnd, s.now() + STROKE * (3 + Math.floor(3 * rand(seed, 'mf', k)))), { pose: 'stoke', ...o, phase: { cycle: STROKE * 60 } });
    if (s.now() < tEnd - 1e-6) s.until(Math.min(tEnd, s.now() + 0.25 + 0.35 * rand(seed, 'mw', k)), { ...o, pose: 'stand', phase: undefined });
  }
  return s;
}

/**
 * One shovelful (Tamid 2:2, "they began to bring the ashes up onto the tapuach"): pushed under the ash at the edge of the
 * great pile's bed, carried level, cast up on the mound. scoop: { at, h }, cast: { at, via }; tap = P.altar.tap. Noted in `casts`.
 */
export function shovelful(s, scoop, cast, tap, casts, seed, topAt) {
  const M = ['magrefah', null], F = ['magrefah_ash', null], sc = clipMin('scoop_shovel'), cs = clipMin('cast_shovel'), k = casts.length;
  const go = (to, props, via = []) => { if (Math.hypot(to[0] - s.cur[0], to[1] - s.cur[1]) > 0.1) s.walk([...via, to], { speed: SPEED.slow, pose: 'hold_shovel_walk', props }); };
  go(scoop.at, M);
  const h = scoop.h + jit(seed, 9, 'sh', k);
  s.act(sc * SHOVEL.take, { pose: 'scoop_shovel', phase: [0, SHOVEL.take], heading: h, turn: 0.018, props: M });
  s.act(sc * (1 - SHOVEL.take), { pose: 'scoop_shovel', phase: [SHOVEL.take, 1], heading: h, props: F });
  go(cast.at, F, cast.via);
  const r = tap.radius * (0.2 + 0.5 * rand(seed, 'cr', k)), a = Math.atan2(s.cur[1] - tap.center[1], s.cur[0] - tap.center[0]) + jit(seed, 0.7, 'ca', k);
  const X = tap.center[0] + Math.cos(a) * r, Y = tap.center[1] + Math.sin(a) * r, ch = headingOf(s.cur[0], s.cur[1], X, Y);
  s.act(0.012, { pose: 'hold_shovel', heading: ch, turn: 0.012, props: F });
  s.act(cs * SHOVEL.go, { pose: 'cast_shovel', phase: [0, SHOVEL.go], heading: ch, props: F });
  casts.push({ t: s.now(), from: ahead(s.cur, ch, SHOVEL_GO[0], SHOVEL_GO[1], s.cur[2] + SHOVEL_GO[2] / AMAH), to: [X, Y, topAt?.(X, Y) ?? tap.center[2] + tap.height * (1 - r / tap.radius)], who: s.name });
  s.act(cs * (1 - SHOVEL.go), { pose: 'cast_shovel', phase: [SHOVEL.go, 1], heading: ch, props: M });
  s.act(0.015 + 0.03 * rand(seed, 'cw', k), { pose: 'hold_shovel', heading: ch, props: M });
  return s;
}
export { GREAT, INCENSE, KEEP };
