// Beit Garmu's Friday (Shekalim 5:1; Menachot 11:1–2, 9; Rambam TuM 5:6–10), staged by chambers-daily. Each of the twelve loaves is of
// two tenths (Vayikra 24:5), kneaded by itself; its kneading and shaping are outside, its baking inside (Menachot 11:2); they are baked two
// by two; and the bread is kept to its form in moulds: one while it is dough, one in the oven, one when it comes out (Menachot 94a).
// Two men knead at tables in the hall's unsanctified half, one carries the moulds in, one bakes. The tables' places, the minutes ⚙.
import { landing } from '../../../people/contents.js';
import { LIFT, liftFor } from '../../../people/chamber-clips.js';
import { KNEAD } from '../../../people/clips.js';
import { atHand, reachStep, standFrom } from './bench.js';

const Z = 16, TOP = Z + 1.7, KT = Z + KNEAD.surface / 0.48, A = 0.48, H = 180;
/** the table that stands in the hall by day (the reckoning of the seals is done at it too) ⚙ */
export const HALL_TABLE = [214.0, 404.55];
/** the hours it stands there: the sleepers' mats lie in its place at night ⚙ */
export const BY_DAY = [5 * 60, 16.6 * 60];
// (the second a shorter one, clear of the ledge along the east wall)
const TABS = [{ c: HALL_TABLE }, { c: [216.5, 404.2] }];
for (const t of TABS) {
  t.bh = t.c === HALL_TABLE ? 272 : 22;           // the bin at the west of the one, behind the other's kneader
  t.at = [t.c[0], t.c[1] + 0.69 + 0.42, Z];
  t.dough = atHand(t.at, 207, 0, KNEAD.reach); t.mould = atHand(t.at, 144, 0, LIFT.z - 0.02);
  t.bin = atHand(t.at, t.bh, 0, 0.62); t.jug = atHand(t.at, 236, 0, 0.5);
  t.front = standFrom(t.mould, 0, 0, LIFT.z, Z);
}
const M_AT = 144;
// inside: the chamber's own table (world/courts/moked.js), the oven, a stand for what is baked
const L = [[216.83, 393.3], [217.83, 393.3]], L_AT = L.map((p) => standFrom(p, H, 0, LIFT.z, Z));
const OVEN = [[219.42, 395.85], [219.78, 395.85]], O_AT = standFrom([219.6, 395.85], 0, 0, LIFT.z, Z);
const STAND = [219.3, 392.95], F = [[218.86, 392.95], [219.74, 392.95]], F_AT = F.map((p) => standFrom(p, H, 0, LIFT.z, Z));
const DOOR = [[217.0, 400.6, Z], [217.0, 398.9, Z], [217.0, 396.0, Z]];
const LOAF = 10 / 24;                      // a loaf's height: ten fingers (amot)
const walk = (it, to, o = {}) => { const e = it.end; if (Math.hypot(e.X - to[0], e.Y - to[1]) * A > 0.03) it.walkTo([[e.X, e.Y, e.Z], ...(o.via || []), [to[0], to[1], Z]], o.v || 0.85, { round: 0.5, ...o }); };

export function bakeShowbread(bench, seed, a, b) {
  const B = bench.place([216, 400, Z]), lie = (n, p, z, h, t0, t1) => B.lie(n, p[0], p[1], z, h, t0, t1);
  const N = 6, P = (b - a - 48) / (N - 1), T = (i) => a + 1.5 + i * P, end = b + 1;
  const READY = 20, BAKE = 17;
  lie('short_table', TABS[1].c, Z, 0, ...BY_DAY); for (const t of TABS) lie('flour_bin', t.bin, Z, 0, ...BY_DAY);
  lie('loaf_stand', STAND, Z, 0, BY_DAY[0], 26 * 60);
  const ev = { up: [[], []], in: [[], []], back: [[], []], took: [[], []] };
  // (planned in this order: the carrier, whose minutes the others keep; then the kneaders and the baker)
  // ---------------------------------------------------------------- the kneaders
  const kneader = (it, tIn, k) => {
    const t = TABS[k], now = () => tIn + it.T, G = { min: 0.08 }, full = 'isaron:flour/1';
    let meas = a - 20, jug = a - 20;
    const mSpot = atHand(t.at, 118, 0, 0.56);
    for (let i = 0; i < N; i++) {
      const t0 = T(i) + 0.4 * k;
      if (t0 > now()) it.stand(t0 - now(), H, { at: t.at });
      // two tenths of flour from the bin, one after the other, on the board
      let m = tIn + reachStep(it, 'reach_table', 118, null, 'isaron', { ...G, at: t.at }); lie('isaron', mSpot, KT, 118, meas, m);
      let heap = 0;
      for (let q = 0; q < 2; q++) {
        reachStep(it, 'reach_down', t.bh, 'isaron', full, { min: 0.09 });
        it.stand(0.05, 207, { prop: full });
        it.stand(0.13, 207, { pose: 'pour_out', phase: (x) => x, turn: false, prop: landing('isaron:flour/1>0', t.dough[0], t.dough[1], KT + 0.03) });
        if (!q) heap = now() - 0.06;
      }
      it.stand(0.05, 118, { prop: 'isaron' });
      meas = tIn + reachStep(it, 'reach_table', 118, 'isaron', null, G);
      // water
      const J = 'kuz:water/0.8';
      m = tIn + reachStep(it, 'reach_table', 236, null, J, G); lie(J, t.jug, KT, 236, jug, m);
      it.stand(0.05, 207, { prop: J });
      it.stand(0.12, 207, { pose: 'pour', phase: (x) => x, turn: false, prop: landing('kuz:water/0.8>0.4', t.dough[0], t.dough[1], KT + 0.06) });
      it.stand(0.05, 236, { prop: J });
      jug = tIn + reachStep(it, 'reach_table', 236, J, null, G);
      const soft = now() + 3.4, till = T(i) + 0.4 * k + READY - 4.2;
      lie('dough_rough', t.dough, KT, 207, heap, soft);
      const work = (to, h) => { let n = 0; while (now() < to - 0.05) { const d = Math.min(to - now(), 1.5 + (n * 7 + i * 3 + k) % 5 * 0.35); it.stand(d, h, { pose: 'knead', phase: (x, u) => { const v = (u * 60) / 2.6; return v - Math.floor(v); }, turn: n === 0 }); if (now() < to - 0.4) it.stand(0.12, h, { turn: false }); n++; } };
      work(till, 207);
      // into the mould, and pressed to its form
      m = tIn + reachStep(it, liftFor(0.8), 207, null, 'dough'); lie('dough', t.dough, KT, 207, soft, m);
      m = tIn + reachStep(it, liftFor(0.8), M_AT, 'dough', null, { min: 0.06 });
      const form = m + 1.6;
      lie('mould', t.mould, KT, 0, i ? ev.back[k][i - 1] ?? a - 20 : a - 20, m); lie('mould', t.mould, KT, 0, m, form); lie('dough', t.mould, KT + 0.02, M_AT, m, form);
      work(now() + 3.2, M_AT);
      lie('mould_raw', t.mould, KT, 0, form, ev.up[k][i]);
    }
    // he goes with his measure and his jug
    it.stand(0.4, H);
    const g = tIn + reachStep(it, 'reach_table', 118, null, 'isaron', G); lie('isaron', mSpot, KT, 118, meas, g);
    it.stand(0.03, 160, { prop: 'isaron' }); it.stand(0.03, 200, { left: 'isaron', prop: null });
    const w = tIn + reachStep(it, 'reach_table', 236, [null, 'isaron'], ['kuz', 'isaron'], G); lie('kuz:water/0.8', t.jug, KT, 236, jug, w);
  };
  // ---------------------------------------------------------------- the carrier of the moulds
  const carrier = (it, tIn) => {
    const now = () => tIn + it.T, wait = [214.6, 401.3, Z], S = liftFor(0.8);
    for (let i = 0; i < N; i++) {
      for (const k of [0, 1]) {
        const t = TABS[k], t0 = T(i) + 0.4 * k + READY + 0.5 + 0.9 * k;
        walk(it, wait); if (t0 - 0.15 > now()) it.stand(t0 - 0.15 - now(), 20);
        walk(it, t.front);
        if (t0 > now()) it.stand(t0 - now(), 0);
        ev.up[k][i] = tIn + reachStep(it, S, 0, null, 'mould_raw');
        walk(it, L_AT[k], { pose: 'carry_walk', prop: 'mould_raw', via: DOOR });
        ev.in[k][i] = tIn + reachStep(it, S, H, 'mould_raw', null);
        walk(it, [217.0, 401.0], { via: [...DOOR].reverse() });
      }
      if (i === N - 1) break;                    // (the last two stay on the table inside)
      // when the loaves are in the oven he brings the moulds back
      const t1 = ev.in[1][i] + 1.7;
      for (const k of [0, 1]) {
        walk(it, wait); const w = t1 + 0.9 * k; if (w > now()) it.stand(w - now(), 150);
        walk(it, L_AT[k], { via: DOOR });
        ev.took[k][i] = tIn + reachStep(it, S, H, null, 'mould');
        walk(it, TABS[k].front, { pose: 'carry_walk', prop: 'mould', via: [...DOOR].reverse() });
        ev.back[k][i] = tIn + reachStep(it, S, 0, 'mould', null);
      }
    }
    walk(it, wait); it.stand(1, 0);
  };
  // ---------------------------------------------------------------- the baker
  const baker = (it, tIn) => {
    const now = () => tIn + it.T, S = liftFor(0.8), LOW = liftFor(0.155), rest = [218.9, 395.0, Z];
    let n = 0;
    for (let i = 0; i < N; i++) {
      const inAt = [];
      for (const k of [0, 1]) {
        const t0 = Math.max(ev.in[k][i] + 0.45, now());
        walk(it, rest); if (t0 > now()) it.stand(t0 - now(), 200);
        walk(it, L_AT[k]);
        const m = tIn + reachStep(it, S, H, null, 'loaf_raw');
        lie('mould_raw', L[k], TOP, 0, ev.in[k][i], m); lie('mould', L[k], TOP, 0, m, ev.took[k][i] ?? 26 * 60);
        walk(it, O_AT, { pose: 'carry_walk', prop: 'loaf_raw' });
        inAt[k] = tIn + reachStep(it, LOW, k ? 6 : -6, 'loaf_raw', null);
      }
      walk(it, rest);
      for (const k of [0, 1]) {
        const t0 = inAt[k] + BAKE; if (t0 > now()) it.stand(t0 - now(), 30);
        walk(it, O_AT);
        const m = tIn + reachStep(it, LOW, k ? 6 : -6, null, 'loaf_baked'); lie('loaf_raw', OVEN[k], Z + 0.32, 0, inAt[k], m);
        const f = F[k], y = 0.3 + (n >> 1) * LOAF * A; n++;
        walk(it, F_AT[k], { pose: 'carry_walk', prop: 'loaf_baked' });
        const d = tIn + reachStep(it, liftFor(y), H, 'loaf_baked', null);
        lie('loaf_baked', f, Z + y / A, 0, d, 26 * 60);        // (they stay by the oven until the Shabbat's exchange)
      }
      walk(it, rest);
    }
    it.stand(1.5, 200);
  };
  return { kneader, carrier, baker, tables: TABS, rest: [218.9, 395.0, Z], wait: [214.6, 401.3, Z], DOOR };
}
