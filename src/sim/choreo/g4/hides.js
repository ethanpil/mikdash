// Lishkat HaParvah (Middot 5:3: "there they would salt the hides of the offerings"), staged by chambers-daily. Two men each at a table:
// a hide is taken from the fresh ones, laid open with the flesh side up, salted from end to end and rubbed, salted again, folded and laid
// on the salted ones; a third goes to Lishkat HaMelach beside it and keeps their salt filled up. The stages and the minutes ⚙.
import { landing } from '../../../people/contents.js';
import { LAY, LIFT, liftFor } from '../../../people/chamber-clips.js';
import { atHand, reachStep } from './bench.js';
import { restOf } from '../../lib/hands.js';

const Z = 16, TOP = Z + 1.7, A = 0.48, HIDE = 0.062;
/** the tables (world/courts/chambers.js hides builds them): the middle of each */
export const TABLES = [[123.6, 271.75], [136.9, 271.75]];
const N = 14;                                // hides a man salts in the day ⚙

const RECEIVE = [128.89, 131.61].map((x) => [x, 270.7]);
/**
 * The hides as they are brought from the flaying (private-offerings, the nazirites' sets), each laid on those that came before it on
 * the two tables in the middle; they wait there their turn. tracks: the bearers' (g5/track.js)
 */
/** where a hide lies that is laid down from x on k others, its bearer facing south (lift_5) */
export const onHeap = (x, k) => ({ at: [x, 271.75 - LIFT.z / A, TOP - 0.042 + (k * HIDE) / A], h: 180 + 6 * Math.sin(k * 2.3 + x) });
/** how many of them have been laid from x by the minute t */
export const heapOf = (tracks, x, t) => tracks.reduce((n, tr) => n + tr.segs.filter((s) => s.pose === 'lift_5_2' && /^hide/.test(s.prop || '') && Math.abs(s.X - x) < 0.1 && s.t1 < t).length, 0);
export function hidesBrought(bench, tracks) {
  const B = bench.place([130.25, 271, Z]), n = new Map(), come = [];
  for (const c of RECEIVE) B.lie('work_table', c[0], c[1], Z, 0, 0, 1439.99);          // (a window is shorter than a day: core.js within)
  for (const tr of tracks) for (const s of tr.segs) if (s.pose === 'lift_5_2' && /^hide/.test(s.prop || '')) come.push([s.t1, s.X, s.prop]);
  come.sort((a, b) => a[0] - b[0]);
  for (const [t, x, name] of come) { const k = n.get(x) || 0; n.set(x, k + 1); const o = onHeap(x, k); B.lie(name, ...o.at, o.h, t, 25 * 60); }
}

/** m = 1: the west table, -1: the east one, its mirror */
function station(k) {
  const m = k ? -1 : 1, [tx, ty] = TABLES[k], at = [tx, ty - 0.7 - 0.62, Z], H = (h) => (m > 0 ? h : 360 - h);
  const P = (dx, dy) => [tx + m * dx, ty + dy];
  // the fresh hides on the side of the door, the salted by the wall and north of the table
  return { k, m, at, H, basin: P(1.42, 0.35), bowlAt: P(1.35, -0.82), hb: H(64.5), side: m * 0.3, table: atHand(at, 0, 0, LAY.near + 0.03),
    fresh: [{ p: P(2.1, -1.35), st: [tx + m * 1.05, at[1], Z], h: H(90) }, { p: P(3.2, -1.35), st: [tx + m * 2.15, at[1], Z], h: H(90) }],
    done: [{ p: P(-1.45, -1.35), st: [tx - m * 0.4, at[1], Z], h: H(270) }, { p: P(-0.5, 1.55), st: [tx + m * 0.55, ty + 1.55, Z], h: H(270), via: [[tx + m * 2.1, at[1], Z], [tx + m * 2.1, ty + 1.55, Z]] }] };
}
const walk = (it, to, o = {}) => { const e = it.end; if (Math.hypot(e.X - to[0], e.Y - to[1]) * A > 0.03) it.walkTo([[e.X, e.Y, e.Z], ...(o.via || []), to], o.v || 0.8, { round: 0.5, ...o }); };

/** → { salter(it, tIn, k, end), carrier(it, tIn, end), stand(k), fill } : a = the minute the work begins, b = its end */
export function saltHides(bench, a, b) {
  const B = bench.place([130.25, 271, Z]);
  const lie = (n, p, z, h, t0, t1) => B.lie(n, p[0], p[1], z, h, t0, t1);
  const S = [station(0), station(1)], each = (b - a - 3) / N, last = b + 40;
  const fills = [];
  for (let t = a + 2.5; t < b - 8; t += each / 2) fills.push({ t, k: fills.length & 1 });
  const spotOf = (i) => [i < N / 2 ? 0 : 1, i % (N / 2)];
  const salter = (it, tIn, k) => {
    const s = S[k], now = () => tIn + it.T, L = 0.05, H0 = 0;
    const till = (t, h = H0) => { if (t > now() + 1e-3) it.stand(t - now(), h); };
    for (let i = 0; i < N; i++) {
      const T = a + 1.5 + i * each + 0.63 * k;            // (the two do not keep step with each other)
      if (T < now() - 0.3) continue;
      till(T);
      // from the top of the fresh ones
      const [f, q] = spotOf(i), F = s.fresh[f], y = (N / 2 - 1 - q) * HIDE;
      walk(it, F.st);
      const t1 = tIn + reachStep(it, liftFor(y), F.h, null, 'hide', { min: L });
      lie('hide', F.p, Z + y / A, F.h + 7 * Math.sin(i * 1.7), a - 60, t1);
      walk(it, s.at, { pose: 'carry_walk', prop: 'hide' });
      const t2 = tIn + reachStep(it, liftFor(0.8), H0, 'hide', null, { min: L, at: s.at });
      const mid = now() + 0.03, open = now() + 0.09;
      it.stand(0.055, H0, { pose: 'spread', phase: (x) => x, turn: false }); it.stand(0.055, H0, { pose: 'spread', phase: (x) => x, turn: false });
      const at0 = atHand(s.at, H0, 0, LIFT.z);
      lie('hide', at0, TOP, 0, t2, mid); lie('hide_turned', s.table, TOP, 0, mid, open);
      // salted: along it and back, then rubbed with the palms; five times over
      let from = open;
      const shift = (d) => [s.at[0] + d, s.at[1], Z];
      const room = (each - (now() - T) - 1.7) / 5;
      for (let r = 0; r < 5; r++) {
        const t0 = now();
        const hb = s.hb, bowl = 'salt';
        walk(it, shift(s.side));
        const up = tIn + reachStep(it, 'reach_table', hb, null, bowl, { min: 0.08 });
        ev(s, r === 0 && i === 0 ? a - 60 : s.bowl, up, lie);
        it.stand(0.03, hb, { pose: 'change_hands', phase: (x) => 0.5 * x, prop: bowl, turn: false }); it.stand(0.03, hb, { pose: 'change_hands', phase: (x) => 0.5 + 0.5 * x, prop: null, left: bowl, turn: false });
        const strew = Math.max(0.35, Math.min(1.1, room * 0.55 / 3));
        for (const d of r & 1 ? [0.5, 0, -0.5] : [-0.5, 0, 0.5]) {
          walk(it, shift(d), { v: 0.5, prop: null, left: bowl });
          it.stand(strew, H0 + (d ? -12 * d : 0), { pose: 'salt', phase: (x, u) => { const v = u * 60 * 0.5; return v - Math.floor(v); }, prop: null, left: bowl });
        }
        const more = now() - strew * 1.5;
        lie(`hide_open_${r}`, s.table, TOP, 0, from, more); from = more;
        walk(it, shift(s.side), { v: 0.5, prop: null, left: bowl });
        it.stand(0.03, hb, { pose: 'change_hands', phase: (x) => 0.5 * x, prop: null, left: bowl }); it.stand(0.03, hb, { pose: 'change_hands', phase: (x) => 0.5 + 0.5 * x, prop: bowl, turn: false });
        s.bowl = tIn + reachStep(it, 'reach_table', hb, bowl, null, { min: 0.08 });
        const rub = Math.max(0.3, (room - (now() - t0) - 0.25) / 2);
        for (const d of [-0.35, 0.35]) {
          walk(it, shift(d), { v: 0.5 });
          it.stand(Math.min(rub, 1.3), H0, { pose: 'knead_hide', phase: (x, u) => { const v = (u * 60) / 2.2; return v - Math.floor(v); } });
        }
        walk(it, shift(0), { v: 0.5 });
        if (room - (now() - t0) > 0.02) it.stand(room - (now() - t0), H0);
      }
      // folded over, twice, and laid on the salted ones
      const g = now() + 0.03, g2 = now() + 0.085;
      it.stand(0.055, H0, { pose: 'spread', phase: (x) => 1 - x, turn: false }); it.stand(0.055, H0, { pose: 'spread', phase: (x) => 1 - x, turn: false });
      lie('hide_open_5', s.table, TOP, 0, from, g);
      const t3 = tIn + reachStep(it, liftFor(0.8), H0, null, 'hide', { min: L });
      lie('hide_turned_salt', s.table, TOP, 0, g, g2); lie('hide', at0, TOP, 0, g2, t3);
      const D = s.done[f], yd = q * HIDE;
      walk(it, D.st, { pose: 'carry_walk', prop: 'hide', via: D.via });
      const t4 = tIn + reachStep(it, liftFor(yd), D.h, 'hide', null, { min: L });
      lie('hide', D.p, Z + yd / A, D.h + 8 * Math.sin(i * 2.1), t4, last);
      walk(it, s.at, { via: D.via ? [...D.via].reverse() : null });
    }
    lie('salt', s.bowlAt, TOP, 0, s.bowl, last);
  };
  const ev = (s, t0, t1, lie) => lie('salt', s.bowlAt, TOP, 0, t0, t1);
  // ---- the third: salt from the heaps in Lishkat HaMelach (its floor: world/courts/chambers.js saltStore) into the basins
  const carrier = (it, tIn, end, melach, door, wait) => {
    const now = () => tIn + it.T, V = 'mixing_bowl';
    let lvl = [a - 60, a - 60], put = a - 60;      // his own basin stands on the floor before him while he waits
    const rest = restOf(V, wait.at, wait.h).at;
    const back = [...melach].reverse(), out = (from) => [[from[0], from[1], Z], ...[...door].reverse(), ...melach];
    for (const f of fills) {
      const s = S[f.k], n = [s.basin[0], s.basin[1] + 0.6 / A, Z];
      const e = it.end, t0 = f.t - 2.6;
      if (now() > t0 + 0.4) continue;
      if (t0 - 0.09 > now()) it.stand(t0 - 0.09 - now(), wait.h);
      lie(V, rest, Z, wait.h, put, tIn + reachStep(it, 'reach_down', wait.h, null, V, { min: 0.09 }));
      it.walkTo(out([e.X, e.Y]), 1.1, { prop: V });
      it.stand(0.05, 180, { prop: V });
      it.stand(0.09, 180, { pose: 'scoop_heap', phase: (x) => 0.5 * x, prop: V, turn: false });
      it.stand(0.06, 180, { pose: 'scoop_heap', phase: (x) => 0.5 + 0.5 * x, prop: `${V}:salt/0.8`, turn: false });
      it.walkTo([...back, ...door, n], 1.0, { pose: 'carry_walk', prop: `${V}:salt/0.8` });
      if (f.t > now()) it.stand(f.t - now(), 180, { pose: 'carry', prop: `${V}:salt/0.8` });
      it.stand(0.13, 180, { pose: 'pour_out', phase: (x) => x, prop: landing(`${V}:salt/0.8>0`, s.basin[0], s.basin[1], TOP + 0.09) });
      const t = now() - 0.06;
      lie(`${V}:salt/0.35`, s.basin, TOP, 0, Number.isFinite(lvl[f.k]) ? lvl[f.k] + (lvl[f.k] > a ? each / 2 : 0) : a - 60, t);
      lie(`${V}:salt/0.85`, s.basin, TOP, 0, t, t + each / 2);
      lvl[f.k] = t;
      it.walkTo([n, wait.at], 0.9, { prop: V });
      put = tIn + reachStep(it, 'reach_down', wait.h, V, null, { min: 0.09 });
    }
    for (const q of [0, 1]) lie(`${V}:salt/0.35`, S[q].basin, TOP, 0, lvl[q] + (lvl[q] > a ? each / 2 : 0), last);
    lie(V, rest, Z, wait.h, put, last);
    if (end > now()) it.stand(end - now(), wait.h);
  };
  return { salter, carrier, S };
}
