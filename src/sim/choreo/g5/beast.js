// What G5's and G4's animals have in common, on Tracks (track.js): the slaughter with its three men at the throat and the
// legs, the hanging and flaying, the innards rinsed, the cutting up with each part taken off the hook by the man who
// carries it. Every place comes from where the hands of the pose reach (g2/carcass.js, lib/hands.js restOf); what is laid
// down is a free prop until it is taken up again: push(name, [X, Y, Z], heading, t0) → the item, its t1 set when it goes.
import { SitePath } from '../../lib/path.js';
import { restOf, standFor } from '../../lib/hands.js';
import { landing } from '../../../people/contents.js';
import { clipMin } from '../g2/lib.js';
import { slayStand, receiveStand, holders, flayStand, FLAY, takeStand, TAKE, HUNG_H, FIRST } from '../g2/carcass.js';
import { GIVE } from '../../../people/clips.js';
import { one, part } from './track.js';

const AM = 0.48, D16 = 16;
/** a few steps along points, off the graph */
export function go(tr, pts, o = {}) {
  const P = [tr.p, ...pts].filter((p, i, L) => !i || Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) > 0.02);
  if (P.length < 2) return tr;
  const path = new SitePath(P);
  return tr.walkRoute({ path, near: new Uint8Array(P.length), length: path.length }, { speed: 0.8, pose: 'walk', ...o });
}
const lens = (a, pts) => pts.reduce(([d, q], p) => [d + Math.hypot(p[0] - q[0], p[1] - q[1]), p], [0, a])[0] * AM;
const REACH = clipMin('reach_table');
/** down to a table (or the floor, w 'reach_down') with what he holds, and up with what he holds then; returns the minute between */
export function reach(tr, h, had, has, w = 'reach_table') {
  const o = (P) => ({ prop: P?.[0] ?? null, prop2: P?.[1] ?? null });
  tr.holdFor(0.55 * REACH, { pose: w, ph: part(0, 0.55), h, ...o(had) });
  const t = tr.t;
  tr.holdFor(0.45 * REACH, { pose: w, ph: part(0.55, 1), h, ...o(has) });
  return t;
}
const holdPose = (P) => (P?.[1] ? 'carry_limbs' : P?.[0] ? 'carry' : 'stand');
const walkPose = (P) => (P?.[1] ? 'carry_limbs_walk' : P?.[0] ? 'carry_walk' : 'walk');

/** the places of the men round the bound beast */
export function stations(sp, bound) {
  const SL = slayStand(sp, bound, D16), RC = receiveStand(sp, bound, D16), [X, Y, h, pose] = holders(sp, bound)[0], hold = [X, Y, D16];
  const a = Math.atan2(X - SL.p[0], Y - SL.p[1]), d = GIVE.apart / AM;
  return { slay: SL, recv: RC, hold: { p: hold, h, pose }, give: [SL.p[0] + Math.sin(a) * d, SL.p[1] + Math.cos(a) * d, D16], recvIn: [RC.p[0] - 0.7, RC.p[1] - 0.7, D16], holdIn: [X + 1.1, Y + 0.9, D16] };
}
/**
 * Bound and slaughtered, all being at their places by t: `min` minutes in all, of which the knife's strokes and the blood
 * into the basin are the last half minute ⚙. A: the animal; K1 with the basin, K2 at the legs, slayer with the knife.
 */
export function shechitah(st, { A, K1, K2, slayer, t, min }) {
  const end = t + Math.max(min, 0.75), cut = end - 0.52;
  A.hold(end, { pose: 'bound', h: 180 });
  K2.hold(end, { pose: st.hold.pose, h: st.hold.h });
  K1.hold(end - 0.34, { pose: 'stand', h: st.recv.h, prop: 'mizrak_silver' });
  K1.hold(end, { pose: 'receive', ph: one(0, 0.28), h: st.recv.h, prop: landing('mizrak_silver:blood/0>0.8', ...st.slay.throat) });
  slayer.hold(cut, { pose: 'stand', h: st.slay.h, prop: 'knife' });
  slayer.hold(cut + 0.36, { pose: st.slay.pose, h: st.slay.h, prop: 'knife' });
  slayer.hold(end, { pose: 'stand', h: st.slay.h, prop: 'knife' });
  return end;
}

/** he comes to the slain beast, lifts it and carries it to its hook, and hangs it: returns [lifted, hung] */
export function toHook(G, K, A, sp, slain, bound, hook, fh, speed) {
  go(K, [[bound[0] + 1.6, bound[1] + 1.2, D16], [bound[0] + 0.95, bound[1] - 0.1, D16]]);
  const lift = clipMin('lift_lamb');
  let t;
  K.holdFor(lift, { pose: 'lift_lamb', ph: part(1, 0), h: 270 });
  t = K.t;
  A.hold(t, { pose: 'bound', h: 180 });
  const F = flayStand(hook, D16, fh);
  K.holdFor(lift, { pose: 'lift_lamb', ph: part(0, 1), h: 270, prop: slain });
  K.walk(G, F, { speed, pose: 'carry_lamb_walk', prop: slain });
  K.holdFor(0.04, { pose: 'carry_lamb', h: FLAY.h + fh, prop: slain });
  const hung = K.t;
  K.holdFor(0.08, { pose: 'flay', h: FLAY.h + fh });       // the hock over the hook, his hands on it
  return [t, hung];
}

/**
 * Flayed from K's now over dF minutes: the head cut off when he has come down to the breast (Tamid 4:2), then the hide
 * drawn off and laid by. hang(name, t0) → item for the hook; on(name, at, h, t0) → item elsewhere. olah: the head goes to
 * the table (its carrier takes it from there). Returns { flayed, head, hide, hung: the last item }.
 */
export function flaying(K, { sp, dF, hook, fh, first, hang, on, hide, headTo, dressed, olah }) {
  const F = flayStand(hook, D16, fh), h = FLAY.h + fh, k = /goat/.test(sp) ? '_goat' : sp === 'ram' ? '_ram' : '', t0 = K.t, KN = { prop: 'knife' }, out = {};
  const cut = (tt, d) => K.hold(tt, { pose: 'flay', h: h + d, ...KN });
  let last = first;
  const next = (name) => { last.t1 = K.t; last = hang(name, K.t); };
  cut(t0 + 0.14 * dF, 0);
  next(FIRST[sp][1]);
  cut(t0 + 0.5 * dF, 3);
  // the head: into his left hand, to the table
  if (headTo) {
    next(`carcass_headless${k}`);
    K.holdFor(0.03, { pose: 'carry_limbs', h, prop: 'knife', prop2: 'limb_head' });
    go(K, [headTo.stand], { pose: 'carry_limbs_walk', prop: 'knife', prop2: 'limb_head' });
    K.holdFor(0.55 * REACH, { pose: 'reach_table_limbs', ph: part(0, 0.55), h: 180, prop: 'knife', prop2: 'limb_head' });
    out.head = on('limb_head', restOf('limb_head', headTo.stand, 180, headTo.Z, true, -1).at, 180, K.t);
    K.holdFor(0.45 * REACH, { pose: 'reach_table_limbs', ph: part(0.55, 1), h: 180, prop: 'knife' });
    go(K, [F], KN);
  }
  cut(Math.max(K.t + 0.3, t0 + 0.72 * dF), -4);
  next(olah ? `carcass_bare${k}` : dressed);
  if (hide) out.hide = on(hide.name, hide.at, hide.h, K.t);
  cut(Math.max(K.t + 0.2, t0 + dF), 2);
  out.flayed = K.t; out.hung = last;
  return out;
}

/**
 * The innards on the marble table (Tamid 4:2 "they rinse it three times at the least on the marble tables"): the dish set
 * down, they are drawn out of it onto the marble; three times water poured over them out of the bowl that stands there
 * and both hands at work in them; then back into the dish. T: { x, y, z } the table's middle (x) and its north edge (y).
 */
export function rinse(K, T, IN, on, min = 0) {
  const stand = [T.x, T.y + 0.52, D16], by = [T.x + 0.58, T.y + 0.52, D16], jug = [T.x - 0.95, T.y - 0.45, T.z], js = standFor('bowl', jug, 180, D16, true);
  const spread = restOf('entrails', [stand[0], stand[1] + 0.35, D16], 180, T.z, true).at, dish = restOf('entrails_bazach', by, 180, T.z, true).at;
  const full = [0.9, 0.62, 0.34, 0.06], P = (n) => ({ prop: n });
  let bowl = on(`bowl:water/${full[0]}`, jug, 0, K.t - 1.5);
  go(K, [by], { pose: walkPose(IN), prop: IN[0], prop2: IN[1] });
  const A = on(IN[0], dish, 0, reach(K, 180, IN, null));
  A.t1 = reach(K, 180, null, null);
  const inn = on('entrails', spread, 0, A.t1), empty = on(`${IN[0]}_empty`, dish, 0, A.t1);
  for (let q = 0; q < 3; q++) {
    const w = `bowl:water/${full[q]}`, e = `bowl:water/${full[q + 1]}`;
    go(K, [js]);
    bowl.t1 = reach(K, 180, null, [w]);
    go(K, [stand], { pose: 'carry_walk', ...P(w) });
    K.holdFor(clipMin('pour'), { pose: 'pour', ph: one(), h: 180, ...P(landing(`${w}>${full[q + 1]}`, spread[0], spread[1], spread[2] + 0.1)) });
    go(K, [js], { pose: 'carry_walk', ...P(e) });
    bowl = on(e, jug, 0, reach(K, 180, [e], null));
    go(K, [stand]);
    K.holdFor(Math.max(0.35, min / 3 - 0.3), { pose: 'rinse', h: 180 });
  }
  bowl.t1 = K.t + 4;
  go(K, [by]);
  inn.t1 = empty.t1 = reach(K, 180, null, IN);
  return K.t;
}

/**
 * The flayed beast cut up (Tamid 4:2–3): `cutter` at it with his knife, each carrier taking his part off the hook as it is
 * cut, both hands under it, and waiting with it till all have theirs (Yoma 2:5–7: what each carries). C[k] with parts[k] =
 * [right, left]; they stand in rows south of the pillar, clear of the way to the hook. The head lies on the table (head).
 * Returns the minute they all are ready; hang as in flaying (last: the item that hangs now).
 */
export function cutUp(C, cutter, t0, { sp, hook, fh, last, hang, on, head, T }) {
  const k = /goat/.test(sp) ? '_goat' : sp === 'ram' ? '_ram' : '', S = 0.15, px = fh === 90 ? hook[0] + 0.9 : fh === 270 ? hook[0] - 0.9 : hook[0], py = fh ? hook[1] - 0.9 : hook[1];
  const via = fh === 90 ? [[hook[0] - 2.9, hook[1] - 1.6, D16], [hook[0] - 2.9, hook[1] + 1.4, D16]] : fh === 270 ? [] : [[hook[0] - 2.9, hook[1] - 1.3, D16]];
  const has = C.map((_, i) => (i ? null : ['limb_head', null]));
  // a part: who, what he then holds, the hook after it ('' = the same)
  const L = [[1, ['limb_foreleg', 'limb_foreleg'], 'cut1'], [0, ['limb_head', 'limb'], 'cut2'], [5, ['entrails_bazach', null], ''], ...(C[6] ? [[6, ['entrails_bazach', null], '']] : []),
    [3, ['limb_chazeh', null], 'cut3'], [4, ['limb_dofen', null], 'cut4'], [3, ['limb_chazeh', 'limb_gerah'], 'cut5'], [4, ['limb_dofen', 'limb_dofen_l'], 'cut6'], [2, ['limb_oketz', null], 'cut7'], [2, ['limb_oketz', 'limb'], null]];
  // to his place and from it by the open side of the rows, not through the men who stand in them
  const lane = (i) => { const a = at(i); return fh ? [] : i % 2 ? [[px - 3.1, a[1] + 0.6, D16], [a[0], a[1] + 0.6, D16]] : [[px - 3.1, a[1], D16]]; };
  const at = (i) => waitAt([px, py], i), O = (P) => ({ prop: P?.[0] ?? null, prop2: P?.[1] ?? null });
  let t = t0 + 0.35;
  const TH = TAKE.h + fh;
  L.forEach(([i, want, after], n) => {
    const c = C[i], had = has[i], again = L[n - 1]?.[0] === i, s = takeStand(hook, D16, had && had[0] === want[0] ? -1 : 0, fh), w = after === 'cut6' || after === 'cut7' || after === null ? `reach_hook_limb${want[1] ? 's' : ''}` : 'reach_table';
    const inRow = Math.hypot(c.p[0] - at(i)[0], c.p[1] - at(i)[1]) < 0.3, pts = again ? [s] : [...(inRow ? lane(i).reverse() : []), ...via, s];
    const go0 = t - 0.55 * REACH - lens(c.p, pts) / 0.8 / 60;
    if (go0 > c.t) c.hold(go0, { pose: holdPose(had), h: again ? TH : c.waitH ?? 0, ...O(had) });
    go(c, pts, { pose: walkPose(had), ...O(had) });
    const got = reach(c, TH, had, want, w);
    has[i] = want;
    if (after !== '') { last.t1 = got; if (after) last = hang(`carcass_${after}${k}`, got); }
    if (L[n + 1]?.[0] !== i) go(c, [...[...via].reverse(), ...lane(i), at(i)], { pose: walkPose(want), ...O(want) });
    t = Math.max(got + S, t + S);
  });
  cutter.hold(t - S + 0.1, { pose: 'flay', h: FLAY.h + fh, prop: 'knife' });
  // the innards rinsed while the rest is cut and carried
  if (T) { rinse(C[5], T, has[5], on); go(C[5], [[T.x + 1.0, T.y + 2.0, D16], at(5)], { pose: 'carry_walk', ...O(has[5]) }); }
  const ready = Math.max(...C.map((c) => c.t));
  return { ready, last, has };
}
/** where carrier i waits, in rows south of the pillar at [px, py] */
export const waitAt = ([px, py], i) => [px - 1.95 + (i % 2) * 1.4, py - 2.7 - 1.2 * Math.floor(i / 2), D16];
export const headStand = (T) => [T.x + 0.2, T.y + 0.9, D16];

/**
 * The limbs laid down in a row on the ramp's lower west half and salted (Tamid 4:3; Rambam MK 6:4: every part is salted
 * before it goes up): the men stand east of the row, the first to come farthest up; the one who salts goes along its
 * west side and salts each; then each takes his up again. lay(name, at, h, t0, copy) → item. Returns the minute salted.
 */
export function saltRow(G, C, pairs, salter, lay, arrive) {
  const n = C.length, dy = n > 6 ? 1.2 : 1.3, X = 215.7, y = (k) => 276.3 + dy * (n - 1 - k), O = (P) => ({ prop: P[0], prop2: P[1] });
  // which one of its kind it is (two dishes of an ox's innards, two legs): each is a thing of its own
  const copy = (name, k, q) => { let m = 0; pairs.slice(0, k + 1).forEach((P, i) => P.forEach((x, j) => { if (x === name && (i < k || j < q)) m++; })); return m; };
  const items = [], last = Math.max(...C.map((c, k) => {
    const st = [X, y(k), G.kevZ(y(k))], P = pairs[k];
    c.walk(G, st, { speed: 0.9, pose: walkPose(P), ...O(P), to: 'K_FW' });
    const t = reach(c, 270, P, null, 'reach_down');
    P.forEach((name, q) => { if (name) { const at = restOf(name, st, 270, st[2], false, P[1] ? (q ? -1 : 1) : 0); items.push([k, lay(name, at.at, at.h, t, copy(name, k, q))]); } });
    return c.t;
  }));
  const S = (k) => [X - 1.95, y(k), G.kevZ(y(k))], salt = { prop: 'salt', hand: 'left' };
  arrive(salter, S(n - 1), last - 0.15, salt);
  salter.hold(last, { pose: 'stand', h: 90, ...salt });
  for (let k = n - 1; k >= 0; k--) { go(salter, [S(k)], salt); salter.holdFor(0.1, { pose: 'salt', h: 90, ...salt }); }
  const end = salter.t;
  C.forEach((c, k) => {
    c.hold(end + 0.03 * k, { pose: 'stand', h: 270 });
    const up = reach(c, 270, null, pairs[k], 'reach_down');
    for (const [i, it] of items) if (i === k) it.t1 = up;
  });
  return end;
}
