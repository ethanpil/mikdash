// Yom Kippur's cast and the gestures its day is made of (docs/decisions/festivals.md "Yom Kippur"). One High Priest does
// the whole day's service (Yoma 3–7; Rambam Avodat Yom HaKippurim 1:2), so the day is one plan of timelines for him and
// for those who help him, built once a date by yk/morning.js, yk/service.js and yk/day.js into this cast.
//
// Site amot, absolute minutes (unwrapped near sunrise). ⚙ = staging.
import { Script, headingOf, setProps, walkPhaseFn, evalScript } from '../../g3/script.js';
import { setLead, ahead, landMin, evalScript as evalG2, phaseFn, applyFigure } from '../../g2/lib.js';
import { places as g2places } from '../../g2/places.js';
import { places as g3places } from '../../g3/places.js';
import { g6places } from '../../g6/common.js';
import { altarCorner, southernYesod, markItems, thrown } from '../../g2/blood.js';
import { SEEDS } from '../../g2/tamid.js';
import { SharedProps } from '../../g7/stage.js';
import { fitReaches, restOf } from '../../../lib/hands.js';
import { within, wrap } from '../../../lib/core.js';
import { HUMAN_CLIPS, GIVE } from '../../../../people/clips.js';
import { RELEASE, landing } from '../../../../people/contents.js';
import { AMAH } from '../../../../core/units.js';

export { Script, headingOf, landing, restOf, GIVE, ahead };
export const Z = 16, ZH = 22, S1 = 1 / 60;                 // the court's floor, the Heichal's; a second in minutes
export const WALK = 1.1, STAIR = 0.8, LED = 0.85;
export const PROST = 13 / 60;                              // one prostration (g3/plan.js PROSTRATE_S)

// The men: slots 0–7 are the morning tamid's own crew (g2/tamid.js: slaughterer, receiver, the six who hold the lamb),
// with their faces, because tamid-morning hands them over at the moment the lamb is bound.
export const M = { FIN: 0, BAS: 1, H: [2, 3, 4, 5, 6, 7], ROSH: 8, ISH: 9, STIR: 10, KAF: 11, PAN: 12, SHEET: [13, 14, 15, 16], T: [17, 18, 19, 20, 21, 22] };
const POOLS = {
  gold: { role: 'kohen_gadol', count: 1, seed: 0x6b67, importance: 5 },        // the same face as on every other day
  white: { role: 'kohen_gadol_white', count: 1, seed: 0x6b67, importance: 5 },
  segan: { role: 'segan', count: 1, seed: 0x7367, importance: 4 },
  men: { role: 'kohen', count: 23, seed: SEEDS.morning, importance: 3 },
  elders: { role: 'elder', count: 8, seed: 0x9322, importance: 3 },
  levites: { role: 'levi', count: 2, seed: 0x9323, importance: 2 },
  people: { role: 'israelite', count: 24, seed: 0x9324, importance: 1 },      // those who walk him home
  women: { role: 'woman', count: 4, seed: 0x9325, importance: 1 },
};
const BEASTS = { bull: ['bull', 3, 0x9330], goat: ['goat', 2, 0x9331], ram: ['ram', 3, 0x9332], lamb: ['lamb', 7, 0x9333], tamid: ['lamb', 2, SEEDS.lambs] };

export class Cast {
  constructor(ctx, sim) {
    this.ctx = ctx; this.sim = sim;
    this.g2 = g2places(ctx); this.g3 = g3places(ctx); this.g6 = g6places(ctx);
    this.pools = {}; this.beasts = {}; this.fns = {};
    for (const [k, s] of Object.entries(POOLS)) this.pools[k] = sim.pool({ name: `yk-${k}`, ...s });
    // (the two goats alike in look and in height: Yoma 6:1; the bulls at scale 1: their flayed carcass, a free prop, takes the figure's place exactly)
    for (const [k, [animal, count, seed]] of Object.entries(BEASTS)) this.beasts[k] = sim.pool({ name: `yk-${k}`, animal, count, seed, importance: 3, ...(k === 'bull' ? { scale: 1 } : k === 'goat' ? { scale: 1, coat: 0 } : {}) });
    this.props = new SharedProps(ctx);
    this.out = {};
    this.begin();
  }
  begin() { this.L = {}; this.items = []; this.leads = []; this.cues = []; this.prost = []; this.warn = []; this.gangs = []; }
  /** a figure's timeline; several of one slot must not overlap */
  put(pool, slot, S) { const k = `${pool}:${slot}`; (this.L[k] ||= { pool, slot, list: [] }).list.push(S); return S; }
  start(pool, slot, t0, pos, h = 0, props = null) { return this.put(pool, slot, Script.from(t0, pos, h, `${pool}${slot}`, props)); }
  /** a timeline of the tamid's or the musaf's own kind (g2/lib.js Script), seen only from `from` to `to` */
  other(pool, slot, S, from = S.t0, to = S.tEnd) { return this.put(pool, slot, { g2: S, t0: from, to, now: () => to, steps: [], warn: S.warn }); }
  /** a thing lying free from t0 to t1; its name may say what it holds */
  prop(name, t0, t1, at, h = 0) { const it = { name, show: [t0, t1], keys: [{ t: t0, X: at[0], Y: at[1], Z: at[2], h }] }; this.items.push(it); return it; }
  marks(list) { this.items.push(...list); }
  lead(t0, t1, beast, bs, pool, slot) { this.leads.push({ t0, t1, beast, bs, pool, slot }); }
  cue(key, t, at, text, o = {}) { this.cues.push({ key, t, at, text, ...o }); }
  /**
   * Men with a beast between them on poles (Zevachim 12:6): S the middle's own timeline (Script, 'stand' and 'carry' steps), men
   * [[slot, metres ahead, metres to the right]], beast [kind, slot], prop the poles. It is lifted over the first 0.12 minutes. flip: it lies head to the rear.
   */
  gang(o) { this.gangs.push(o); return o; }
  /** the whole court falls on its face at these minutes */
  fall(...ts) { this.prost.push(...ts); }
  /** every timeline of the day (for what they throw on the fire) */
  lines() { return Object.values(this.L).flatMap((k) => k.list.map((q) => q.g2 || q)); }
  finish() {
    for (const { pool, slot, list } of Object.values(this.L)) {
      list.sort((a, b) => a.t0 - b.t0);
      list.forEach((S, i) => {
        fitReaches(S.steps);
        this.warn.push(...S.warn);
        const n = list[i + 1];
        if (n && S.now() > n.t0 + 0.01) this.warn.push(`${pool}${slot} at ${n.t0.toFixed(1)} is still busy until ${S.now().toFixed(1)}`);
      });
    }
    for (const it of this.items) { it.t0 = it.show[0]; it.show = it.show.map(wrap); it.keys = it.keys.map((k) => ({ ...k, t: wrap(k.t) })); }
    this.props.setPlan(this.items);
    this.prost.sort((a, b) => a - b);
  }
  run(t) {
    const { ctx, out } = this, floor = this.g3.floorAt;
    for (const [key, { pool, slot, list }] of Object.entries(this.L)) {
      const beast = this.beasts[pool];
      const s = (beast || this.pools[pool]).slot(slot);
      const fn = this.fns[key] || (this.fns[key] = walkPhaseFn(ctx, s));
      for (let j = 0; j < list.length; j++) {
        const q = list[j];
        if (q.g2) {
          if (!within(t, wrap(q.t0), wrap(q.to))) continue;
          evalG2(q.g2, t, out, (q.fn ||= phaseFn(ctx, s)));
          if (!out.vis) continue;
          if (beast) s.place(out.X, out.Y, out.Z).heading(out.h).pose(out.pose, out.ph).show(true); else applyFigure(s, out);
          break;
        }
        evalScript(list[j], t, out, fn, beast ? null : floor);
        if (!out.vis) continue;
        s.place(out.X, out.Y, beast ? (out.pose === 'bound' ? out.Z : floor(out.X, out.Y, out.Z)) : out.Z).heading(out.h).pose(out.pose, out.ph);
        if (!beast) setProps(s, out.pr, out.pl); else if (s.actor) s.actor.aloft = false;
        s.show(true);
        break;
      }
    }
    for (const g of this.gangs) this._gang(g, t);
    for (const l of this.leads) l.on = within(t, wrap(l.t0), wrap(l.t1));
    for (const [k, p] of Object.entries(this.beasts)) for (let i = 0; i < p.count; i++) {
      const s = p.slots[i];
      if (!s?.want) continue;
      const l = this.leads.find((q) => q.on && q.beast === k && q.bs === i);
      setLead(s, l ? this.pools[l.pool].slot(l.slot) : null);
    }
    this.props.update(t);
  }
}

/** the poles and those under them */
Cast.prototype._gang = function gang(g, t) {
  const { out, ctx } = this, floor = this.g3.floorAt;
  g.a ||= ctx.people?.spawnProp?.(g.prop) || null;
  g.fn ||= g.men.map(([slot]) => walkPhaseFn(ctx, this.pools.men.slot(slot)));
  evalScript(g.S, t, out, null, floor);
  const vis = out.vis;
  if (g.vis !== vis) { g.vis = vis; g.a?.setVisible(vis); }
  if (!vis) return;
  const u = ((t - g.S.t0) % 1440 + 1440) % 1440, end = g.S.u - u, k = Math.min(1, u / 0.12, Math.max(0, end / 0.12)), up = k * k * (3 - 2 * k), { X, Y, h } = out;
  const walking = out.pose !== 'stand', metres = walking ? (g.S.steps[out.k].dist0 + ((u - g.S.steps[out.k].u0) / g.S.steps[out.k].d) * g.S.steps[out.k].L) : 0;
  g.men.forEach(([slot, fwd, right], i) => {
    const p = ahead([X, Y, out.Z], h, fwd, right, out.Z), s = this.pools.men.slot(slot);
    s.place(p[0], p[1], floor(p[0], p[1], g.z ? g.z(p[1], out.Z) : out.Z)).heading(h);
    s.pose(walking ? 'carry_shoulder_walk' : up > 0.4 ? 'carry_shoulder' : 'stand', walking ? g.fn[i]('carry_shoulder_walk', metres) : undefined);
    setProps(s, null, null);
    s.show(true);
  });
  const b = this.beasts[g.beast[0]].slot(g.beast[1]), z = g.z ? g.z(Y, out.Z) : out.Z;
  b.place(X, Y, z + (up * g.lift) / AMAH).heading(g.flip ? h + 180 : h).pose('bound', 0).show(true);
  if (b.actor) b.actor.aloft = up * g.lift > 0.08;
  g.a?.setSite(X, Y, z - (1 - up) * 0.9); g.a?.setHeading(h);
};

// ------------------------------------------------------------------------------------------------ gestures
export const clipMin = (pose) => S1 / HUMAN_CLIPS[pose].rate;
/** a one-shot (or part of it) at its own pace */
export const once = (S, pose, o = {}) => { const a = o.from ?? 0, b = o.to ?? 1; return S.act(((b - a) * clipMin(pose)) / (o.tempo || 1), { ...o, pose, phase: [a, b] }); };
/** the thing in his one hand passed across before him to the other: from, to = his hands [right, left] before and after */
export function across(S, from, to, o = {}) {
  const f = to[0] ? [1, 0.5, 0] : [0, 0.5, 1];
  S.act(PASS, { ...o, pose: 'change_hands', phase: [f[0], f[1]], props: from });
  return S.act(PASS, { ...o, turn: 0, pose: 'change_hands', phase: [f[1], f[2]], props: to });
}
const PASS = 0.014;
/** something set down (props: what stays in his hands) or taken up, at the floor or a table; returns when it changes hands */
export function reach(S, props, { table = false, ...o } = {}) {
  const pose = table ? 'reach_table' : 'reach_down';
  once(S, pose, { ...o, from: 0, to: 0.5, props: undefined });
  const t = S.now();
  once(S, pose, { ...o, turn: 0, from: 0.5, to: 1, props });
  return t;
}
/**
 * Hand to hand: A gives what is in his right hand, B takes it in his. Both must already stand GIVE.apart apart. pa, pb: their hands
 * afterwards. Returns the moment it changes hands.
 */
export function give(A, B, pa, pb, t = 0) {
  const t0 = Math.max(A.now(), B.now(), t);
  A.until(t0, { pose: 'stand', face: B.cur }); B.until(t0, { pose: 'stand', face: A.cur });
  for (const [S, o, p] of [[A, B, pa], [B, A, pb]]) {
    once(S, 'give', { face: o.cur, from: 0, to: GIVE.at });
    once(S, 'give', { face: o.cur, turn: 0, from: GIVE.at, to: 1, props: p });
  }
  return t0 + GIVE.at * clipMin('give');
}
/** where a man stands who gives to one at pos, in the direction h from him */
export const facing = (pos, h) => ahead(pos, h, GIVE.apart, 0, pos[2]);
export const fallDown = (S, t, h) => { S.until(t, { pose: 'stand', heading: h }); return S.act(PROST, { pose: 'prostrate', phase: [0, 1], heading: h }); };

// ------------------------------------------------------------------------------------------------ the ways
/** the walk round the altar on the pavement, counted from the ramp's foot: west side, north strip, east line ⚙ */
export function loopOf(P) {
  const ax = P.apronX;
  const N = { RF: [217, 273.6, Z], T1: [207.5, 274.2, Z], T2: [203.4, 279.5, Z], T3: [203.4, 296, Z], T4: [200.4, 302, Z], SW: [199.6, 309.2, Z], AS: [ax, 321, Z], AN: [ax, 341, Z], NW: [ax + 0.6, 343.4, Z], N1: [219, 343.4, Z],
    NE: [234, 343.4, Z], E1: [236.5, 340, Z], E2: [236.5, 301, Z], E3: [234.5, 297.5, Z], E4: [231, 280, Z] };
  const keys = Object.keys(N), n = keys.length;
  const L = (a, b) => Math.hypot(N[a][0] - N[b][0], N[a][1] - N[b][1]);
  /** the points from node a to node b, the shorter way round (or 'cw' by the west and north, 'ccw' by the east) */
  const go = (a, b, dir) => {
    const run = (step) => { const pts = [N[a]]; let i = keys.indexOf(a), d = 0; while (keys[i] !== b) { const j = (i + step + n) % n; d += L(keys[i], keys[j]); i = j; pts.push(N[keys[i]]); } return { pts, d }; };
    const x = run(1), y = run(-1);
    return (dir === 'cw' ? x : dir === 'ccw' ? y : x.d <= y.d ? x : y).pts;
  };
  return { N, go };
}

/** up the middle of the ramp and down it: today in the middle, in his honour (Yoma 4:5) */
export const rampWay = (P, down = false, x = P.ramp.mid) => {
  const r = P.ramp, up = [[x, r.foot - 1, Z], [x, r.foot + 0.6, r.kevZ(r.foot + 0.6)], [x, r.head - 0.6, r.kevZ(r.head - 0.6)], [x, r.head + 0.7, P.altar.ZT]];
  return down ? up.reverse() : up;
};

// ------------------------------------------------------------------------------------------------ an offering
// the throat of an animal bound on its left… its head and legs to the west, by kind: [west, south, up] of the body's middle (amot),
// from the people rigs' 'bound' (src/people/animals.js)
const THROAT = { lamb: [0.86, 0.92, 0.5], ram: [1.02, 1.14, 0.55], goat: [1.06, 0.85, 0.45], bull: [1.22, 1.9, 0.85] };
// the slaughterer east of the neck, leaning over it (Tamid 4:1), by kind: [east, south] of the throat
const CUTTER = { lamb: [2.0, -0.45], ram: [2.15, -0.3], goat: [2.1, -0.4], bull: [2.9, 0.35] };
const KNEEL = {
  lamb: [[1.05, 1.45, 215], [-0.75, 1.2, 140]], goat: [[1.05, 1.45, 215], [-0.75, 1.2, 140]], ram: [[1.3, 1.8, 215], [-0.95, 1.5, 140]],
  bull: [[2.75, 1.8, 250], [-2.45, 1.8, 110], [2.75, 0.1, 250], [-2.6, 0.2, 110]],
};
/**
 * An animal lies bound at pos (its body's middle, head to the south, face to the west) and is slaughtered: he cuts, another
 * completes it, he receives the blood himself (Yoma 3:4). He comes empty-handed to where the finisher gives him the knife.
 *   K the High Priest; F the finisher (with the knife); B the man with the basin (vessel in his right hand)
 *   beast: Script of the animal; hold: the Scripts of those who hold it
 * Returns { cut, got }; K has the vessel full in his right hand.
 */
export function slaughter(C, { K, F, B, beast, hold = [], pos, kind, at, vessel = 'mizrak_gold', fill = 0.8, fh = 60 }) {
  const th = THROAT[kind], ct = CUTTER[kind];
  const neck = [pos[0] - th[0], pos[1] - th[1], Z + th[2]];
  const kAt = [neck[0] + ct[0], neck[1] - ct[1], Z], fAt = facing(kAt, fh), recvH = 62;
  const rAt = ahead([neck[0] - 0.36, neck[1] - 0.2, Z], recvH + 180, 0.44, 0, Z), bAt = facing(rAt, 215);
  const south = [neck[0] + 0.9, neck[1] - 2.3, Z];
  F.walk([fAt], { speed: 0.9, props: ['knife', null] });
  B.walk([[south[0] - 0.4, south[1] - 1.0, Z], bAt], { speed: 0.9 });
  K.walk([kAt], { speed: 0.9 });
  const g0 = at - 0.16;
  give(F, K, null, ['knife', null], g0);
  const cut = Math.max(at, K.now() + 0.02);
  const h = headingOf(kAt[0], kAt[1], neck[0], neck[1]);
  K.until(cut, { pose: 'stand', heading: h });
  K.act(9 * S1, { pose: 'slaughter', heading: h });
  hold.forEach((S, i) => {
    const q = KNEEL[kind][i % KNEEL[kind].length];
    S.walk([[pos[0] + q[0] * 1.6, pos[1] + q[1] * 1.3, Z], [pos[0] + q[0], pos[1] + q[1], Z]], { speed: 0.9, props: null });
    S.act(0.12, { pose: 'stand', heading: q[2] });
    S.until(cut + 0.75, { pose: 'hold_legs', heading: q[2] });
    S.act(0.1, { pose: 'stand', heading: q[2] });
  });
  // the knife back to the finisher, who completes it while the blood is received ("another completed the slaughter for him")
  give(K, F, null, ['knife', null]);
  F.shift([kAt[0] + 0.5, kAt[1] + 0.5, Z], 0.05, { pose: 'stand', heading: h });
  F.act(9 * S1, { pose: 'slaughter', heading: h });
  F.act(0.05, { pose: 'stand', heading: h });
  K.walk([[kAt[0] - 0.2, south[1], Z], south, rAt], { speed: 1.2 });
  give(B, K, null, [vessel, null]);
  K.act(0.05, { pose: 'receive', phase: 0, heading: recvH });
  K.act(14 * S1, { pose: 'receive', phase: [0, 1], heading: recvH, props: [landing(`${vessel}:blood/0>${fill}`, neck[0], neck[1], neck[2]), null] });
  const got = K.now();
  K.act(0.02, { pose: 'stand', heading: recvH, props: [`${vessel}:blood/${fill}`, null] });
  K.walk([[south[0] - 1.2, south[1], Z]], { speed: 0.9 });
  if (beast) {
    beast.until(cut - 0.75, { pose: beast.idle || 'stand_led', heading: 180 });
    beast.act(0.12, { pose: 'struggle', heading: 180 });
    beast.until(cut - 0.05, { pose: 'bound', heading: 180 });
    beast.until(cut + 0.5, { pose: 'struggle', heading: 180 });
  }
  return { cut, got, neck };
}

/** an olah's blood: cast at the north-east corner and at the south-west, the rest on the southern base (Zevachim 5:4) */
export function bloodOlah(C, K, vessel, full, { gone = 720 } = {}) {
  const A = C.g2.altar, P = C.g2, ne = altarCorner(A, 'ne', Z), sw = altarCorner(A, 'sw', Z), ys = southernYesod(A, Z);
  const lv = [full, full * 0.7, full * 0.4, 0].map((x) => +x.toFixed(2));
  const cast = (c, i) => {
    const u = K.now();
    once(K, 'throw', { face: c.face, props: [thrown(vessel, lv[i], lv[i + 1], c.at), null] });
    C.marks(markItems(c.marks, false, u + landMin('throw', 0.8), u + gone));
    K.act(2 * S1, { pose: 'stand', face: c.face, props: [`${vessel}:blood/${lv[i + 1]}`, null] });
    return u;
  };
  K.walk([[ne.stand[0] - 0.5, 343.4, Z], ne.stand], { speed: WALK });
  K.act(0.04, { pose: 'stand', face: ne.face });
  const a = cast(ne, 0);
  K.walk([[A.yesod.max[0] - 1, A.yesod.max[1] + 1.7, Z], [P.apronX, A.yesod.max[1] + 0.8, Z], [P.apronX, 321, Z], [199.6, 309.2, Z], sw.stand], { speed: WALK });
  K.act(0.04, { pose: 'stand', face: sw.face });
  const b = cast(sw, 1);
  K.walk([ys.stand], { speed: 0.8 });
  const p = pourBase(C, K, vessel, lv[2], ys, gone);
  return { ne: a, sw: b, pour: p };
}
/** what is left, on a base of the altar: he stands before it already */
export function pourBase(C, K, vessel, full, spot, gone = 720) {
  K.act(0.05, { pose: 'stand', face: spot.at });
  const p = K.now();
  once(K, 'pour_out', { face: spot.at, props: [thrown(vessel, full, 0, spot.at), null] });
  C.marks(markItems(spot.marks, true, p + landMin('pour_out'), p + gone));
  K.act(0.02, { pose: 'stand', face: spot.at, props: [vessel, null] });
  return p;
}
export { altarCorner, southernYesod, RELEASE, AMAH };

/** a led animal behind its leader: the leader's points, the last drawn back by `back` amot */
export function behind(pts, back = 1.6) {
  const n = pts.length, a = pts[n - 2], b = pts[n - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [...pts.slice(0, n - 1), [b[0] - ((b[0] - a[0]) / L) * back, b[1] - ((b[1] - a[1]) / L) * back, b[2]]];
}
/** up the flight of Sha'ar HaKorban into the court, and east along the passage under the north wall ⚙ (as the musaf's) */
export function korbanWay(C, dx = 0) {
  const k = C.g6.korban, x = k.x + 0.6 + dx;
  return [[x, k.mount[1], k.mount[2]], [x, k.foot[1], k.foot[2]], [x, k.head[1], k.head[2]], [x, k.passage[1], Z], [x, k.inside[1], Z], [k.inside[0] + 1, 389.4, Z], [182, 387.6, Z]];
}
/** an animal led in: the leader (a Script already at the way's first point) and the beast; the beast ends at `spot` facing h */
export function bringIn(C, leader, lp, ls, kind, bs, pts, spot, h, back = 1.5) {
  const t0 = leader.now(), p0 = [leader.cur[0], leader.cur[1] + back, leader.cur[2]];
  const B = C.start(kind, bs, t0, p0, 180);
  B.idle = 'stand_led';
  leader.walk(pts, { speed: LED, pose: 'lead_walk', props: null });
  B.until(t0 + (back * AMAH) / (LED * 60), { pose: 'stand_led' });
  B.walk(behind(pts, back), { speed: LED, pose: 'walk_led' });
  B.walk([spot], { speed: 0.5, pose: 'walk_led' });
  B.act(0.1, { pose: 'stand_led', heading: h });
  C.lead(t0, t0, kind, bs, lp, ls);
  return { B, rope: C.leads[C.leads.length - 1] };
}
