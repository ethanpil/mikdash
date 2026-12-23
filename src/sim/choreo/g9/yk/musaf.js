// The musaf of Yom Kippur (Bamidbar 29:7–11; Vayikra 16:3–5; Yoma 7:3; Rambam Avodat Yom HaKippurim 4:1–2, 1:2): the bull and
// the seven lambs after the morning tamid, the goat and the two rams after the reading. Rosh Chodesh's plan (g7/plan.js) brings
// the animals, flays them and carries the parts; what only the High Priest may do today is done by him alone — the slaughter
// ("he cuts, and another completes it for him", Yoma 3:4), the blood, the parts thrown on the fire, the flour and the wine.
// The limbs of the bull that two or three men must carry are lifted onto the fire by them as he stands with them ⚙.
import { ANIMALS, CREWS, buildMusaf } from '../../g7/plan.js';
import { createMusafStage } from '../../g7/stage.js';
import { Z, S1, WALK, M, headingOf, once, give, across, facing, loopOf, slaughter, bloodOlah, pourBase, southernYesod, landing, AMAH } from './stage.js';
import { GIVE } from '../../../../people/clips.js';
import { markItems, thrown } from '../../g2/blood.js';
import { landMin } from '../../g2/lib.js';
import { dishLeft } from '../../../lib/hands.js';
import { LET_GO } from '../../../lib/throw.js';

const pick = (...keys) => keys.map((k) => ANIMALS.find((a) => a.key === k));
const RAM = pick('ram')[0];
const NAMES = { bullA: 'bull-crew', lambs: 'lamb-crews', goat: 'goat-crew', ram: 'ram-crew', ram2: 'ram2-crew' };
const VESSEL = 'mizrak_gold';

/** the blood of the goat of the musaf: with his finger on the four horns, the rest on the southern base (Zevachim 5:3; Rambam MK 5:7–10) */
function bloodHorns(C, K, a) {
  const P = C.g2, R = P.ramp, SOV = 22, rs = C.ctx.elOpt?.('altar.kevesh.ramp-sovev')?.params;
  const rsZ = (y) => (rs ? rs.from[2] + ((rs.to[2] - rs.from[2]) * (y - rs.from[1])) / (rs.to[1] - rs.from[1]) : SOV);
  const full = [null, `${VESSEL}:blood/0.8`], E = P.way.eastLine, k = (x, y) => [x, y, R.kevZ(y)];
  K.walk([[a.lane, 343.6, Z], [E, 340, Z], [E, 301, Z], [234.5, 297.5, Z], [228, 285, Z], [R.east, 274.3, Z], k(R.east, 282), k(223.6, 301.6)], { speed: WALK, props: [`${VESSEL}:blood/0.8`, null] });
  K.walk([[226.0, 302.5, rsZ(302.5)], [226.0, 306.3, SOV], [226.0, 307.0, SOV]], { speed: 0.8 });
  across(K, [full[1], null], full);
  const out = [];
  [[231.5, 307.0, 135], [231.5, 336.0, 45], [202.5, 336.0, 315], [202.5, 307.0, 225]].forEach(([X, Y, h], j) => {
    K.walk([[X, Y, SOV]], { speed: 0.95, props: full });
    const in_ = (h + 180) % 360, rad = (in_ * Math.PI) / 180, t = K.now();
    K.act(0.2, { pose: 'daub_horn', phase: [0, 1], heading: in_, props: full });
    C.marks(markItems([{ X: X + Math.sin(rad) * 0.69, Y: Y + Math.cos(rad) * 0.69, Z: 25.2, h }], false, t + 0.12, t + 600));
    out.push(t + 0.05); void j;
  });
  across(K, full, [full[1], null]);
  K.walk([[202.5, 336.0, SOV], [231.5, 336.0, SOV], [231.5, 307.0, SOV], [226.0, 307.0, SOV], [226.0, 306.3, SOV], [226.0, 302.5, rsZ(302.5)]], { speed: 1.1, props: [`${VESSEL}:blood/0.7`, null] });
  K.walk([k(223.6, 301.6), k(217, 297), k(R.west, 290), k(R.west, 276), [207.5, 274.4, Z], [203.6, 279.5, Z], [203.4, 296, Z]], { speed: 1.05 });
  const ys = southernYesod(P.altar, Z);
  K.walk([ys.stand], { speed: 0.8 });
  pourBase(C, K, VESSEL, 0.7, ys, 600);
  return out;
}

/** the one man who does it all, for buildMusaf's `solo`; K: his timeline, F the man with the knife, B the man with the basin */
function soloOf(C, K, F, B) {
  const P = C.g2, A = P.altar, R = P.ramp, ZT = A.ZT, G3 = C.g3.altar, { N } = loopOf(P), x = R.mid;
  const pileX = A.great.max[0] + 0.85;
  let last = null;
  const lane = (S, a, dx, speed) => {
    const l0 = last ? last.lane : a.lane;
    if (last) S.walk([[l0 + dx, S.cur[1], Z], [l0 + dx, 344.6, Z]], { speed });
    S.walk([[a.lane + dx, last ? 344.6 : 344.2, Z], [a.lane + dx, a.spot[1] - 1.6, Z]], { speed });
  };
  const S = {
    kg: K,
    slay(a, min) {
      const wait = [a.lane + 0.2, a.spot[1] - 4.0, Z];
      lane(F, a, 0.5, 1); lane(B, a, -0.7, 1);
      if (last) {
        K.walk([N.SW, N.AS, N.AN, N.NW, [a.lane + 0.2, 343.6, Z], wait], { speed: 1.25 });
        B.walk([facing(wait, 320)], { speed: 0.9 });
        give(K, B, null, [VESSEL, null]);
      } else K.walk([[a.lane + 0.2, 343.6, Z], wait], { speed: 1 });
      const q = slaughter(C, { K, F, B, pos: a.spot, kind: a.kind, at: min, vessel: VESSEL, fh: a.kind === 'ram' ? 100 : 60 });
      let blood, end;
      if (a.kind === 'goat') { K.walk([[a.lane, K.cur[1], Z]], { speed: 1 }); blood = bloodHorns(C, K, a); end = K.now(); }
      else { K.walk([[a.lane - 0.4, K.cur[1], Z], [a.lane - 0.4, 344, Z]], { speed: 1.1 }); const b = bloodOlah(C, K, VESSEL, 0.8, { gone: 600 }); blood = [b.ne, b.sw]; }
      last = a;
      return { cut: q.cut, blood, end };
    },
    /** the last of the blood done: the basin given over, up the middle of the ramp (Yoma 4:5) to the great pile; when he is there */
    up(free = -Infinity) {
      const at = facing(K.cur, 250);
      B.walk([[last.lane - 0.7, 344.2, Z], N.NW, N.AS, N.SW, at], { speed: 1.35 });
      F.walk([[last.lane + 0.5, 344.6, Z], [last.lane + 0.5, 376, Z], [200, 386.4, Z], [181, 387, Z], [156, 385.8, Z], [99.2, 378, Z], P.gazit.door, P.gazit.inside]);
      K.until(Math.max(K.now(), B.now()), { pose: 'stand', face: at });
      give(K, B, null, [VESSEL, null]);
      B.walk([[200.4, 302, Z], N.SW, N.AS, N.AN, [197.5, 346, Z], [181, 384.5, Z], [156, 383.6, Z], P.gazit.door, P.gazit.inside]);
      const y = (v) => [x, v, R.kevZ(v)];
      if (Number.isFinite(free)) K.until(Math.max(K.now(), free - 1.2), { pose: 'stand', heading: 40, sway: 10, seed: 5 });
      K.walk([[203.4, 296, Z], [203.4, 279.5, Z], [207.5, 274.2, Z], [x, R.foot - 1, Z], y(R.foot + 0.6), y(R.head - 0.8), [x, R.head + 0.6, ZT], [x + 6, A.wk.S + 0.4, ZT], [pileX, A.great.min[1] - 0.4, ZT]], { speed: 1.05 });
      return Math.max(K.now(), Number.isFinite(free) ? free : -Infinity);
    },
    near(t) { K.walk([[pileX - 0.2, 326.6, ZT]], { speed: 0.9 }); K.until(Math.max(K.now(), t), { pose: 'stand', heading: 80 }); },
    wait(t) { K.until(Math.max(K.now(), t), { pose: 'stand', heading: 60, sway: 24, seed: 6 }); },
    take(s, props, pose, t0) {
      // GIVE.apart from him, aslant between the pile and the walk: hand to hand, as at the tamid (Tamid 7:3)
      const off = Math.sqrt(Math.max(0, (GIVE.apart / AMAH) ** 2 - (s.cur[0] - pileX) ** 2)), yS = s.cur[1] - off;
      const at = [pileX, yS > A.great.min[1] - 0.6 ? yS : s.cur[1] + off, ZT];
      K.walk([[pileX, K.cur[1], ZT], at], { speed: 0.8 });
      const t = Math.max(t0, K.now() + 0.03, s.now());
      s.until(t, { pose, face: at, props, zExact: true });
      K.until(t, { pose: 'stand', face: s.cur });
      const limb = pose === 'carry_limbs';
      once(s, 'give', { face: at, from: 0, to: GIVE.at, props, zExact: true });
      once(K, 'give', { face: s.cur, from: 0, to: GIVE.at });
      once(s, 'give', { face: at, from: GIVE.at, to: 1, zExact: true });
      once(K, 'give', { face: s.cur, from: GIVE.at, to: 1, props });
      const h = headingOf(at[0], at[1], 224, Math.min(325, Math.max(318.4, at[1])));
      K.act(0.05, { pose, heading: h });
      const a = K.now();
      once(K, 'toss', { heading: h, turn: 0, from: 0, to: LET_GO, props });
      (K.thrown ||= []).push({ t: K.now(), at: K.cur.slice(), h, pose: 'toss', props });     // the fire's from here on (lib/throw.js)
      once(K, 'toss', { heading: h, turn: 0, from: LET_GO, to: 1, props: limb || !dishLeft(props[0]) ? null : [dishLeft(props[0]), null] });
      // the empty dish goes back to the man who brought it
      const dish = limb ? null : dishLeft(props[0]);
      s.left = dish ? [dish, null] : null;
      if (dish) {
        K.act(0.025, { pose: 'carry', face: s.cur, props: s.left });
        s.until(K.now(), { pose: 'stand', face: at, zExact: true });
        K.act(0.02, { pose: 'give', phase: [0.2, 0.6], face: s.cur, props: s.left });
        s.act(0.02, { pose: 'give', phase: [0.2, 0.6], face: at, zExact: true });
        K.act(0.012, { pose: 'give', phase: [0.6, 0.9], face: s.cur, props: null });
        s.act(0.012, { pose: 'give', phase: [0.6, 0.9], face: at, props: s.left, zExact: true });
      }
      return a + 0.1;
    },
    wine(s, t0) {
      const C3 = G3.cupsC, sec = (v) => v * S1;
      K.walk([[pileX, A.wk.S + 0.4, ZT], [x + 6, A.wk.S + 0.3, ZT], [209, A.wk.S + 0.6, ZT], [206.4, 310.6, ZT], G3.pourAt], { speed: 1.05 });
      const t = Math.max(t0, K.now(), s.now());
      s.until(t, { pose: 'stand', face: G3.pourAt, props: ['wine_jug:wine/0.9', null], zExact: true });
      K.until(t, { pose: 'stand', face: s.cur });
      s.act(0.6 / 15, { pose: 'give', phase: [0, 0.6], face: G3.pourAt, props: ['wine_jug:wine/0.9', null], zExact: true });
      K.act(0.6 / 15, { pose: 'give', phase: [0, 0.6], face: s.cur });
      s.act(0.4 / 15, { pose: 'give', phase: [0.6, 1], face: G3.pourAt, zExact: true });
      K.act(0.4 / 15, { pose: 'give', phase: [0.6, 1], face: s.cur, props: ['wine_jug:wine/0.9', null] });
      K.walk([G3.pourStand], { speed: 0.5 });
      const p = K.now();
      K.act(sec(2.2), { pose: 'pour_low', phase: [0, 0.3], heading: 180, props: [landing('wine_jug:wine/0.9>0', C3[0], C3[1], C3[2]), null] });
      K.act(sec(1.8), { pose: 'pour_low', phase: [0.3, 0.5], heading: 180 });
      K.act(sec(1.4), { pose: 'pour_low', phase: [0.5, 0.62], heading: 180 });
      K.act(sec(1.8), { pose: 'pour_low', phase: [0.62, 1], heading: 180 });
      K.act(0.01, { pose: 'stand', heading: 180, props: ['wine_jug', null] });
      K.walk([G3.pourAt], { speed: 0.6 });
      K.act(0.02, { pose: 'stand', face: s.cur, props: ['wine_jug', null] });
      s.until(K.now(), { pose: 'stand', face: G3.pourAt, zExact: true });
      K.act(0.6 / 15, { pose: 'give', phase: [0, 0.6], face: s.cur });
      s.act(0.6 / 15, { pose: 'give', phase: [0, 0.6], face: G3.pourAt, zExact: true });
      K.act(0.4 / 15, { pose: 'give', phase: [0.6, 1], face: s.cur, props: null });
      s.act(0.4 / 15, { pose: 'give', phase: [0.6, 1], face: G3.pourAt, props: ['wine_jug', null], zExact: true });
      return p;
    },
    /** down the middle of the ramp */
    down() { const y = (v) => [x, v, R.kevZ(v)]; K.walk([[x, A.wk.S + 0.2, ZT], [x, R.head + 0.6, ZT], y(R.head - 0.8), y(R.foot + 0.6), [x, R.foot - 1.2, Z]], { speed: 1 }); },
  };
  return S;
}

/**
 * One part of the musaf: key 'am' (the bull, the seven lambs) or 'rams' (the goat, his ram, the people's ram). K is his timeline,
 * already in the court; o: { t0, free (when the parts may go up), F, B } — F, B the timelines of the two with him. Returns the plan.
 */
export function buildYkMusaf(C, sim, key, K, o) {
  const { ctx } = C, am = key === 'am';
  const solo = soloOf(C, K, o.F, o.B);
  const ev = { slaughter: am ? 'yk-musaf' : 'yk-rams', limbs: am ? 'yk-musaf' : 'yk-rams-altar' };
  const spec = am
    ? { ev, animals: pick('bullA', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'), crews: { bullA: CREWS.bullA, lambs: CREWS.lambs }, procs: ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'bullA'],
      cuts: [['bullA', 1.2], ['L1', 2], ['L2', 3], ['L3', 4], ['L4', 5], ['L5', 6], ['L6', 7], ['L7', 8]] }
    : { ev, animals: [pick('goat')[0], RAM, { ...RAM, key: 'ram2', slot: 1, crew: 'ram2', ring: [213, 363.5], lane: 209, pillar: 2 }], crews: { goat: CREWS.goat, ram: CREWS.ram, ram2: CREWS.ram }, procs: ['ram', 'ram2'],
      cuts: [['goat', 1.4], ['ram', 9], ['ram2', 16]] };
  const P = buildMusaf(ctx, sim, { ...spec, lay: 'ramp', solo, wine: false, free: o.free, until: o.until });
  C.warn.push(...P.warn.map((w) => `${key}: ${w}`));
  P.solo = solo;
  return P;
}
export const musafStage = (ctx, sim, key) => createMusafStage(ctx, sim, { prefix: `yk-${key}`, names: NAMES, seed: key === 'am' ? 0x7e00 : 0x7e40 });
export { M, AMAH, landMin, thrown };
