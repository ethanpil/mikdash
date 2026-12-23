// The evening's reckoning (Shekalim 5:4): "in the evening they come to one another, and Achiyah brings out the seals and receives coin
// against them"; what is over goes to the Temple, what is short Yochanan ben Pinchas pays from his own. By day Yochanan took the coin and
// gave the seals, Achiyah took the seals and gave the libations: so now seal by seal goes back to the one and its price to the other.
// They stand at a table in the hall's unsanctified half; the bowls, the table and the minutes ⚙.
import { LAY } from '../../../people/chamber-clips.js';
import { KNEAD } from '../../../people/clips.js';
import { atHand, reachStep, standFrom } from './bench.js';
import { rand } from '../../lib/core.js';
import { BY_DAY, HALL_TABLE } from './garmu.js';

const Z = 16, TOP = Z + KNEAD.surface / 0.48, C = HALL_TABLE;
// Achiyah at the north side facing south, Yochanan over against him, a little to the side: what the one lays near himself the other
// reaches over the middle, and the other way about
const A = { at: atHand(C, 180, -LAY.x, -(LAY.near + LAY.fore) / 2).concat(Z), h: 180 };
const SEAL_AT = atHand(A.at, 180, LAY.x, LAY.near), COIN_AT = atHand(A.at, 180, LAY.x, LAY.fore);
const Y = { at: standFrom(COIN_AT, 0, LAY.x, LAY.near, Z), h: 0 };
const SIDE = 44, own = (p, s) => atHand(p.at, p.h + s * SIDE, 0, 0.56);
const BOWLS = { aSeals: own(A, 1), aCoins: own(A, -1), yCoins: own(Y, 1), ySeals: own(Y, -1) };
const walk = (it, pts, o = {}) => it.walkTo([[it.end.X, it.end.Y, Z], ...pts], 0.9, o);
const CHAMBER = [[216.2, 405.75, Z], [217.0, 405.6, Z], [217.84, 407.58, Z]];     // the chamber of the seals (Tamid 3:3)
const LEDGE = 270, L_SEALS = atHand(CHAMBER[2], LEDGE + 24, 0, 0.55), L_COINS = atHand(CHAMBER[2], LEDGE - 24, 0, 0.55);      // the ledge in it (courts/moked.js)

/** → [Achiyah's, Yochanan's]: it's from their coming in; they are at the table from a on and done by b */
export function reckon(bench, seed, a, b) {
  const B = bench.place([214, 404.5, Z]), lie = (n, p, h, t0, t1, z = TOP) => B.lie(n, p[0], p[1], z, h, t0, t1);
  const first = a + 0.6, each = 0.62, N = Math.max(4, Math.floor((b - 1.4 - first) / each));
  const G = { min: 0.055 }, ev = { bowlA: 0, bowlY: 0, cTake: [], sealIn: [], sealOut: [], coinIn: [], coinOut: [], cUp: [], sDown: [] };
  const level = (i) => Math.min(5, Math.floor((i / N) * 6)), Yl = (i) => `bowl:coins/${(0.8 - 0.09 * level(i)).toFixed(2)}`, Al = (i) => `bowl:coins/${(0.15 + 0.11 * level(i)).toFixed(2)}`;
  const start = (i) => first + i * each + 0.12 * (rand(seed, 'sl', i) - 0.5);
  const achiyah = (it, tIn) => {
    const now = () => tIn + it.T, till = (t, h) => { if (t > now() + 1e-3) it.stand(t - now(), h); };
    // the seals he took in by the day, from the chamber (an empty bowl for the coin stands on the table)
    walk(it, CHAMBER.slice(0, 2)); walk(it, CHAMBER.slice(2)); it.stand(0.03, LEDGE + 24);
    ev.takeS = tIn + reachStep(it, 'reach_table', LEDGE + 24, null, 'seal_bowl', G);
    walk(it, [...CHAMBER].reverse().slice(1).concat([A.at]), { prop: 'seal_bowl' });
    ev.bowlA = tIn + reachStep(it, 'reach_table', A.h + SIDE, 'seal_bowl', null, G);
    for (let i = 0; i < N; i++) {
      till(start(i), A.h);
      reachStep(it, 'reach_table', A.h + SIDE, null, 'seal', G);
      ev.sealIn[i] = tIn + reachStep(it, 'reach_near', A.h, 'seal', null, G);
      till(start(i) + 0.37, A.h);
      ev.coinOut[i] = tIn + reachStep(it, 'reach_fore', A.h, null, 'coins', G);
      ev.cUp[i] = tIn + reachStep(it, 'reach_table', A.h - SIDE, 'coins', null, G);
    }
    till(b - 1, A.h);
    ev.endA = tIn + reachStep(it, 'reach_table', A.h - SIDE, null, Al(N), G);
    walk(it, [CHAMBER[0], CHAMBER[1]], { prop: Al(N) }); walk(it, [CHAMBER[2]], { prop: Al(N) });
    ev.stored = tIn + reachStep(it, 'reach_table', LEDGE - 24, Al(N), null, G); it.stand(0.1, LEDGE);
    walk(it, [CHAMBER[1], CHAMBER[0], [214.6, 406.3, Z]]);
  };
  const yochanan = (it, tIn) => {
    const now = () => tIn + it.T, till = (t, h) => { if (t > now() + 1e-3) it.stand(t - now(), h); };
    ev.bowlY = tIn + reachStep(it, 'reach_table', Y.h + SIDE, Yl(0), null, { ...G, at: Y.at });
    for (let i = 0; i < N; i++) {
      till(start(i) + 0.13, Y.h);
      const u = tIn + reachStep(it, 'reach_table', Y.h + SIDE, null, 'coins', G); ev.cTake[i] = u;
      ev.coinIn[i] = tIn + reachStep(it, 'reach_near', Y.h, 'coins', null, G);
      till(start(i) + 0.4, Y.h);
      ev.sealOut[i] = tIn + reachStep(it, 'reach_fore', Y.h, null, 'seal', G);
      ev.sDown[i] = tIn + reachStep(it, 'reach_table', Y.h - SIDE, 'seal', null, G);
    }
    till(b - 0.7, Y.h);
    ev.endY = tIn + reachStep(it, 'reach_table', Y.h - SIDE, null, 'seal_bowl', G);
  };
  // what stands and lies on the table
  const finish = () => {
    lie('seal_bowl', L_SEALS, 0, BY_DAY[0], ev.takeS); lie(Al(N), L_COINS, 0, ev.stored, BY_DAY[1] + 60);
    for (let i = 0; i < N; i++) { lie('seal', SEAL_AT, 40 * i, ev.sealIn[i], ev.sealOut[i]); lie('coin_pile', COIN_AT, 70 * i, ev.coinIn[i], ev.coinOut[i]); }
    lie('seal_bowl', BOWLS.aSeals, 0, ev.bowlA, ev.sealIn[N - 1] - 0.06); lie('bowl', BOWLS.aSeals, 0, ev.sealIn[N - 1] - 0.06, BY_DAY[1]);
    lie('bowl', BOWLS.ySeals, 0, BY_DAY[0], ev.sDown[0]);        // (an empty bowl that is left on the table)
    lie('seal_bowl', BOWLS.ySeals, 0, ev.sDown[0], ev.endY);
    lie('bowl', BOWLS.aCoins, 0, BY_DAY[0], ev.cUp[0]);
    const run = (name, p, at, t0, t1) => { let from = t0; for (let i = 0; i < N; i++) { const next = i < N - 1 ? name(i + 1) : null; if (next !== name(i)) { const to = i < N - 1 ? at[i + 1] : t1; lie(name(i), p, 0, from, to); from = to; } } };
    run(Yl, BOWLS.yCoins, ev.cTake, ev.bowlY, BY_DAY[1]); run(Al, BOWLS.aCoins, ev.cUp, ev.cUp[0], ev.endA);
  };
  return { achiyah, yochanan, finish, A, Y, coins: Yl(0) };
}
