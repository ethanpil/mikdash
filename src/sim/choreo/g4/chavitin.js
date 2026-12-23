// The chamber of the chavitin makers (Middot 1:4), staged by chambers-daily: the Kohen Gadol's griddle-cakes from the measure to the
// dish. The order is the sources': an isaron of flour is brought whole and halved (Menachot 4:5; Rambam Ma'aseh HaKorbanot 13:2),
// oil is mixed with it and it is scalded with hot water (ibid. 13:2; Menachot 52b–53a), twelve cakes are made of it, six of each half
// (ibid. 13:3), they are baked on the griddle with the rest of the oil (Vayikra 6:14), and each is broken in two: a half of
// every one for the morning, a half for the evening (Menachot 6:4 [75b]; Rambam 13:4). Which hand does what, the vessels and the minutes ⚙.
import { landing } from '../../../people/contents.js';
import { LAY, LIFT } from '../../../people/chamber-clips.js';
import { KNEAD } from '../../../people/clips.js';
import { reachStep, atHand, standFrom } from './bench.js';
import { rand } from '../../lib/core.js';

const Z = 13.5, TOP = Z + 1.7, IRON = Z + 1.6 + 0.085;
const A = 0.48;
// the kneader at the table's south side, the griddle man between the hearth and the table, the third man at its north side
const K0 = [256.25, 318.08, Z], M0 = [256.2, 320.93, Z];
const KN = 38;                                   // the kneader turned to his dough, at his right
const at2 = (p, h, far) => atHand(p, h, LAY.x, far ? LAY.fore : LAY.near);
const DOUGH = atHand(K0, KN, 0, KNEAD.reach), ROUND = at2(K0, 0, false), RAW = at2(K0, 315, true);
const G_RAW = standFrom(RAW, 20, LAY.x, LAY.fore, Z);                          // where the griddle man takes a raw cake
// six cakes on the iron, in two rows (the griddle: X 251.75, Y 316.5, r 1.05)
const IRONS = [[251.78, 317.1], [252.11, 316.8], [251.45, 317.1], [251.78, 316.77], [252.11, 317.12], [251.45, 316.79]];
const ironFar = (s) => s % 2 === 1;
const G_IRON = IRONS.map((p, s) => standFrom(p, 180, LAY.x, ironFar(s) ? LAY.fore : LAY.near, Z));
// twelve places along the table's west end for the cakes as they come off
const DONE = Array.from({ length: 12 }, (_, i) => [i % 2 ? 254.80 : 255.12, 318.74 + 0.295 * (i >> 1)]);
const doneFar = (i) => i % 2 === 0;
const G_DONE = DONE.map((p, i) => standFrom(p, 90, LAY.x, doneFar(i) ? LAY.fore : LAY.near, Z));
const FLASK = [253.05, 316.8], G_FLASK = standFrom(FLASK, 180, 0, 0.56, Z);
// the third man's vessels, and the two dishes: at his right the morning's halves, at his left the evening's
const BOWL = [atHand(M0, 160, 0, 0.6), atHand(M0, 205, 0, 0.6)], MEAS = atHand(M0, 180, 0, 0.56);
const OIL2 = atHand(M0, 128, 0, 0.52), WATER = atHand(M0, 240, 0, 0.54), HAND = [256.25, 319.5];
const D0 = M0, FAR = atHand(M0, 180, 0, LAY.over), DISH = [atHand(D0, 180, LAY.two, LAY.twoZ), atHand(D0, 180, -LAY.two, LAY.twoZ)];
const D1H = Math.asin(LAY.two / LIFT.z) * 57.29578, D1 = standFrom(DISH[0], 180 + D1H, 0, LIFT.z, Z), NEST = [255.2, 322.93], NEST_AT = standFrom(NEST, 0, 0, LIFT.z, Z);
const K_BOWL = atHand(K0, 52, 0, 0.56);
const HALF = Array.from({ length: 12 }, (_, i) => { const a = i * 1.0472 + (i > 5 ? 0.5 : 0), r = i % 6 ? 0.075 : 0.02; return [Math.cos(a) * r / A, Math.sin(a) * r / A, 0.012 + (i > 5 ? 0.026 : 0)]; });
const walk = (it, to, o) => { const e = it.end; if (Math.hypot(e.X - to[0], e.Y - to[1]) * A > 0.02) it.walkTo([[e.X, e.Y, e.Z], to], o?.v || 0.75, o || {}); };

/** the day's plan of it: w0 = the bakers set to work, tPick = the morning half fetched → { K, G, M: scripts(it, tIn), bench } */
export function bakeChavitin(bench, seed, w0, tPick) {
  const f = Math.max(0.6, Math.min(1.15, (tPick - w0) / 149)), R = (m) => w0 + m * f;       // the plan's minute m, in the day's minutes
  const B = bench.place([254, 319, Z]);
  const lie = (n, p, z, h, a, b) => B.lie(n, p[0], p[1], z, h, a, b);
  // each half: measured and mixed (mix), kneaded from, its first cake shaped
  const HALVES = [{ give: 10, knead: 12, shape: 31 }, { give: 46, knead: 48, shape: 67 }], EACH = 2.5;
  const rawAt = [], takenRaw = [], ev = {};
  // ---------------------------------------------------------------- the kneader
  const kneader = (it, tIn) => {
    const now = () => tIn + it.T, till = (t, h, o = {}) => { if (t > now() + 1e-3) it.stand(t - now(), h, { at: K0, ...o }); };
    let raw = 0;
    HALVES.forEach((H, q) => {
      till(R(H.give) + 0.35, 0);
      const bowl = 'mixing_bowl:batter/0.8';
      const tk = tIn + reachStep(it, 'reach_over', 0, null, bowl);
      ev[`bowlTaken${q}`] = tk;
      it.stand(0.09, KN, { prop: bowl });
      it.stand(0.13, KN, { pose: 'pour_out', phase: (k) => k, prop: landing('mixing_bowl:batter/0.8>0', DOUGH[0], DOUGH[1], TOP + 0.05), turn: false });
      const heap = now() - 0.06;
      it.stand(0.06, 52, { prop: 'mixing_bowl' });
      // (the second is set in the first)
      { const m = tIn + reachStep(it, 'reach_table', 52, 'mixing_bowl', null, { min: 0.08 }); lie('mixing_bowl', K_BOWL, TOP + q * 0.05, 52, m, tPick + 6); }
      // rubbed and pounded (Menachot 6:5 [76a]: "three hundred rubbings and five hundred poundings" in all meal offerings)
      let n = 0;
      const smoothAt = now() + 3.2 * f;
      lie('dough_rough', DOUGH, TOP, KN, heap, smoothAt);
      while (now() < R(H.shape) - 0.3) {
        const d = Math.min(R(H.shape) - 0.2 - now(), 1.6 + 1.8 * rand(seed, 'kn', q, n));
        it.stand(d, KN, { pose: 'knead_high', phase: (k, u) => { const x = (u * 60) / 2.6; return x - Math.floor(x); }, turn: n === 0 });
        if (now() < R(H.shape) - 0.6) it.stand(0.1 + 0.12 * rand(seed, 'kr', q, n), KN, { pose: 'stand', turn: false });
        n++;
      }
      let from = smoothAt;
      for (let c = 0; c < 6; c++) {
        till(R(H.shape + EACH * c), KN);
        // a sixth taken from the dough, patted flat before him, laid at his left for the griddle
        const t1 = tIn + reachStep(it, 'reach_near', KN, null, 'dough_lump');
        lie(`dough_${6 - c}`, DOUGH, TOP, KN, from, t1); from = t1;
        if (c === 5) from = Infinity;
        const t2 = tIn + reachStep(it, 'reach_near', 0, 'dough_lump', null, { min: 0.06 });
        const flat = now() + 0.45 * f;
        it.stand(Math.max(0.5, 1.15 * f), 0, { pose: 'pat', phase: (k, u) => { const x = u * 60 * 0.8; return x - Math.floor(x); }, turn: false });
        const t3 = tIn + reachStep(it, 'reach_near', 0, null, 'cake_raw');
        lie('dough_lump', ROUND, TOP, 0, t2, flat); lie('cake_raw', ROUND, TOP, 0, flat, t3);
        it.stand(0.05, 315, { pose: 'carry', prop: 'cake_raw' });
        rawAt[raw++] = tIn + reachStep(it, 'reach_fore', 315, 'cake_raw', null);
      }
    });
    it.stand(1.5, 0);
    return it;
  };
  // ---------------------------------------------------------------- the griddle
  const griddle = (it, tIn) => {
    const now = () => tIn + it.T, H = 180;
    const HEARTH = [251.95, 317.97, Z], bake = 4.2 * f;
    const jobs = rawAt.map((t, i) => ({ i, k: 'raw', t: t + 0.06 })), laid = [], oil0 = w0;
    let flask = oil0, done = 0;
    let guard = 0;
    while (jobs.length && guard++ < 200) {
      jobs.sort((a, b) => a.t - b.t);
      const j = jobs.shift(), s = j.i % 6;
      const wait = j.t - now() - (j.k === 'raw' ? 0.1 : 0.05);
      if (wait > 0.25) { walk(it, j.k === 'raw' && wait < 0.8 ? G_RAW : HEARTH); if (j.t - 0.05 > now()) it.stand(j.t - 0.05 - now(), j.k === 'raw' && wait < 0.8 ? 20 : H + 8 * (rand(seed, 'gh', j.i, j.k) - 0.5)); }
      const pose = ironFar(s) ? 'reach_fore' : 'reach_near';
      if (j.k === 'raw') {
        walk(it, G_RAW);
        const a = tIn + reachStep(it, 'reach_fore', 20, null, 'cake_raw');
        takenRaw[j.i] = a; lie('cake_raw', RAW, TOP, 0, rawAt[j.i], a);
        walk(it, G_IRON[s], { pose: 'carry_walk', prop: 'cake_raw' });
        laid[j.i] = tIn + reachStep(it, pose, H, 'cake_raw', null);
        // oil on it from the flask that stands on the hearth
        walk(it, G_FLASK);
        const o = tIn + reachStep(it, 'reach_table_high', H, null, 'oil_flask:oil/0.8', { min: 0.07 });
        lie('oil_flask:oil/0.8', FLASK, Z + 1.6, H, flask, o);
        const S = [IRONS[s][0] - 0.05, G_IRON[s][1], Z];
        walk(it, S, { prop: 'oil_flask:oil/0.8' });
        it.stand(0.1, H, { pose: 'pour', phase: (k) => k, prop: landing('oil_flask:oil/0.8>0.7', IRONS[s][0], IRONS[s][1], IRON + 0.03) });
        walk(it, G_FLASK, { prop: 'oil_flask:oil/0.8' });
        flask = tIn + reachStep(it, 'reach_table_high', H, 'oil_flask:oil/0.8', null, { min: 0.07 });
        jobs.push({ i: j.i, k: 'turn', t: laid[j.i] + bake });
      } else if (j.k === 'turn') {
        walk(it, G_IRON[s]);
        const a = tIn + reachStep(it, pose, H, null, 'cake');
        lie('cake_raw', IRONS[s], IRON, 0, laid[j.i], a);
        laid[j.i] = tIn + reachStep(it, pose, H, 'cake', null);
        jobs.push({ i: j.i, k: 'off', t: laid[j.i] + bake });
      } else {
        walk(it, G_IRON[s]);
        const a = tIn + reachStep(it, pose, H, null, 'cake');
        lie('cake', IRONS[s], IRON, 40, laid[j.i], a);
        const d = done++;
        it.walkTo([[G_IRON[s][0], G_IRON[s][1], Z], [253.75, 318.35, Z], G_DONE[d]], 0.75, { pose: 'carry_walk', prop: 'cake', round: 0.4 });
        ev[`done${d}`] = tIn + reachStep(it, doneFar(d) ? 'reach_fore' : 'reach_near', 90, 'cake', null);
        if (jobs.length) it.walkTo([[...G_DONE[d]], [253.75, 318.35, Z], HEARTH], 0.8, { round: 0.4 });
      }
    }
    lie('oil_flask:oil/0.8', FLASK, Z + 1.6, H, flask, tPick + 6);
    it.stand(1, 180);
    return it;
  };
  // ---------------------------------------------------------------- the measure, the mixing, and at the end the halving
  const mixer = (it, tIn) => {
    const now = () => tIn + it.T, till = (t, h, o = {}) => { if (t > now() + 1e-3) it.stand(t - now(), h, { at: M0, ...o }); };
    const G = { min: 0.08 };
    till(R(0.6), 180);
    const full = 'isaron:flour/1';
    let a = tIn + reachStep(it, 'reach_table_high', 180, null, full, { ...G, at: M0 });
    lie(full, MEAS, TOP, 180, tIn - 3, a);
    it.stand(0.35, 180, { pose: 'stand', prop: full });
    // halved: the one half into the one bowl, the other into the other
    const bowls = [160, 205].map((h, q) => {
      it.stand(0.06, h, { prop: q ? 'isaron:flour/0.5' : full });
      it.stand(0.15, h, { pose: 'pour_out', phase: (k) => k, turn: false, prop: landing(q ? 'isaron:flour/0.5>0' : 'isaron:flour/1>0.5', BOWL[q][0], BOWL[q][1], TOP + 0.08) });
      const m = now() - 0.07; lie('mixing_bowl', BOWL[q], TOP, 0, tIn - 3, m); return m;
    });
    it.stand(0.06, 180, { prop: 'isaron' });
    a = tIn + reachStep(it, 'reach_table_high', 180, 'isaron', null, G);
    const meas = a;
    const oilName = 'oil_flask:oil/0.9', jug = 'kuz:water/0.8';
    let oil = tIn - 3, wat = tIn - 3, bowl = bowls;
    HALVES.forEach((H, q) => {
      till(R(H.give - 7.6), 180);
      const h = [160, 205][q], b = BOWL[q];
      // oil, then hot water from the jug
      let m = tIn + reachStep(it, 'reach_table_high', 128, null, oilName, G); lie(oilName, OIL2, TOP, 128, oil, m);
      it.stand(0.05, h, { prop: oilName });
      it.stand(0.12, h, { pose: 'pour', phase: (k) => k, turn: false, prop: landing('oil_flask:oil/0.9>0.5', b[0], b[1], TOP + 0.07) });
      it.stand(0.05, 128, { prop: oilName });
      oil = tIn + reachStep(it, 'reach_table_high', 128, oilName, null, G);
      m = tIn + reachStep(it, 'reach_table_high', 240, null, jug, G); lie(jug, WATER, TOP, 240, wat, m);
      it.stand(0.05, h, { prop: jug });
      it.stand(0.12, h, { pose: 'pour', phase: (k) => k, turn: false, prop: landing('kuz:water/0.8>0.4', b[0], b[1], TOP + 0.07) });
      const wet = now() - 0.06;
      it.stand(0.05, 240, { prop: jug });
      wat = tIn + reachStep(it, 'reach_table_high', 240, jug, null, G);
      lie('mixing_bowl:flour/0.6', b, TOP, 0, bowl[q], wet);
      // mixed with his hand, the bowl held to him
      m = tIn + reachStep(it, 'reach_table', h, null, 'mixing_bowl:batter/0.8', G); lie('mixing_bowl:batter/0.8', b, TOP, h, wet, m);
      it.stand(Math.max(1, R(H.give) - 0.12 - now()), 180, { pose: 'stir', phase: (k, u) => { const x = u * 60 * 0.55; return x - Math.floor(x); }, prop: null, hand: 'left', left: 'mixing_bowl:batter/0.8' });
      it.stand(0.06, 180, { prop: 'mixing_bowl:batter/0.8' });
      m = tIn + reachStep(it, 'reach_over', 180, 'mixing_bowl:batter/0.8', null, G);
      ev[`bowlGiven${q}`] = m;
    });
    lie(oilName, OIL2, TOP, 128, oil, tPick + 6); lie(jug, WATER, TOP, 240, wat, tPick + 6);
    // the measure put out of the way, over the table, when the last bowl has gone
    till(R(HALVES[1].give) + 4, 180);
    a = tIn + reachStep(it, 'reach_table_high', 180, null, 'isaron', G); lie('isaron', MEAS, TOP, 180, meas, a);
    it.stand(0.05, 180, { prop: 'isaron' });
    a = tIn + reachStep(it, 'reach_over', 180, 'isaron', null, G); lie('isaron', FAR, TOP, 180, a, tPick + 6);
    // the twelve broken in two: a half of each for the morning on the one dish, a half for the evening on the other
    const start = Math.max(R(128), (ev.done11 || 0) + 0.5), room = tPick - 1.5 - start, each = Math.max(0.4, Math.min(1.1, room / 12));
    till(start, 180);
    // two dishes, which stood one in the other on the shelf-table by the north wall
    walk(it, NEST_AT, { v: 0.9 });
    const took = tIn + reachStep(it, 'lift_5', 0, null, 'dish_pair', { min: 0.05 });
    lie('small_table', NEST, Z, 0, tIn - 3, tPick + 8); lie('dish_pair', NEST, TOP - 0.042, 0, tIn - 3, took);
    walk(it, D1, { pose: 'carry_walk', prop: 'dish_pair', v: 0.9 });
    // the lower one set down, then the upper beside it
    const set0 = tIn + reachStep(it, 'lift_5', 180 + D1H, 'dish_pair', 'dish', { min: 0.06 });
    const set1 = tIn + reachStep(it, 'lift_5', 180 - D1H, 'dish', null, { min: 0.06 });
    lie('dish', DISH[0], TOP, 0, set0, tPick + 0.15); lie('dish', DISH[1], TOP, 0, set1, tPick + 8);
    const round = [253.85, 320.95, Z];
    for (let i = 0; i < 12; i++) {
      const t0 = now(), d = 11 - i;
      const p = it.end; it.walkTo([[p.X, p.Y, Z], round, G_DONE[d]], 1.0, { round: 0.6 });
      const m = tIn + reachStep(it, doneFar(d) ? 'reach_fore' : 'reach_near', 90, null, 'cake'); lie('cake', DONE[d], TOP, 70, ev[`done${d}`], m);
      const at = [D0[0] + HALF[i][0], D0[1] + HALF[i][1] * 0.5, Z];
      it.walkTo([[...G_DONE[d]], round, at], 0.9, { pose: 'carry_walk', prop: 'cake', round: 0.6 });
      it.stand(0.02, 180, { pose: 'break_bread', phase: (k) => 0.5 * k, prop: 'cake', at });
      it.stand(0.02, 180, { pose: 'break_bread', phase: (k) => 0.5 + 0.5 * k, prop: 'cake_half', left: 'cake_half', turn: false });
      const u = tIn + reachStep(it, 'reach_two', 180, ['cake_half', 'cake_half'], [null, null]);
      for (const q of [0, 1]) lie('cake_half', [DISH[q][0] + HALF[i][0], DISH[q][1] + HALF[i][1] * 0.5], TOP + HALF[i][2], 60 * i, u, q ? tPick + 8 : tPick + 0.15);
      const w = t0 + each - now(); if (w > 0.03) it.stand(w, 180, { turn: false });
    }
    till(tPick + 2.5, 200, { at: [it.end.X, it.end.Y, Z] });
    return it;
  };
  // what waits on the table for the bearers of the tamid beside the cakes: its flour and its wine (they come for them at tPick)
  lie('solet', [257.6, 319.35], TOP, 90, tIn0(w0), tPick); lie('wine_jug:wine/0.85', [257.65, 319.95], TOP, 90, tIn0(w0), tPick + 0.3);
  return { kneader, griddle, mixer, end: () => { for (const q of [0, 1]) lie('mixing_bowl:batter/0.8', HAND, TOP, 0, ev[`bowlGiven${q}`], ev[`bowlTaken${q}`]); }, posts: { K: K0, G: [253.6, 318.55, Z], M: M0 } };
}
const tIn0 = (w0) => w0 - 14;
