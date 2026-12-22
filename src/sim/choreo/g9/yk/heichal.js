// Yom Kippur in the Heichal, morning and afternoon (Yoma 3:4–5, 7:4; Rambam Avodat Yom HaKippurim 1:2, 4:1–2): what on other days
// four different kohanim do — the ashes of the golden altar, the lamps, the coals, the incense — the High Priest does himself,
// in golden garments. The vessels, the smoke and the lamps are ketoret-morning's, so his timelines are written into that
// module's day (g3/day.js) and shown by it: merge(D) from its plan. ⚙ = staging.
import { Script, headingOf } from '../../g3/script.js';
import { upSteps, intoKodesh, outOfKodesh } from '../../g3/places.js';
import { newDay, add, win, SRV } from '../../g3/day.js';
import { windows, PROSTRATE_S } from '../../g3/plan.js';
import { heapCoals, incenseService, scoopCoals, stoopPour, setDown, takeUp, filling } from '../../g3/morning.js';
import { HUMAN_CLIPS } from '../../../../people/clips.js';
import { clamp } from '../../../lib/core.js';
import { restOf } from '../../../lib/hands.js';
import { give, facing, once } from './stage.js';

const WALK = 1.1, PR = PROSTRATE_S / 60;

/** times and places the day needs: { am: [t0, t1], pm: [t0, t1], at: [X, Y, Z], merge(D) } */
export function buildHeichal(C, sim, o) {
  const P = C.g3, W = windows(C.ctx, sim), D = newDay(W), H = P.heichal, A = P.altar, R = A.ramp, AZ = P.AZ, HE = P.HE, steps = P.steps, topX = steps.top.X;
  const apron = [P.apronX, 321, AZ], mid = (R.west + R.east) / 2, all = [];
  const hG = headingOf(A.ledge[0], A.ledge[1], A.goldOnLedge[0], A.goldOnLedge[1]);
  const kev = (y) => 16 + ((y - R.foot) * (A.ZT - 16)) / (R.head - R.foot);
  const at = { gazit: P.doors.gazit, med: P.doors.medichin };
  const table = (k) => [A.silver.max[0] + 0.7, A.onSilver(k)[1], AZ];
  const kg = (t, pos, h, props) => { const S = Script.from(t, pos, h, 'kg-heichal', props); all.push(S); add(D, 'kg', 0, S); return S; };
  const man = (i, t, pos, h, name) => { const S = Script.from(t, pos, h, name); all.push(S); add(D, 'servers', i, S); return S; };
  const inTo = (y, end) => [...upSteps(P, 322.6 + (y - 329) * 0.8, 328.6), ...intoKodesh(P, y), end];
  const outBy = (yh, y) => [[150, yh, HE], ...outOfKodesh(P, y), [steps.foot, y, AZ]];
  const home = [P.way.apronN, ...[...P.way.gazitToApron].reverse().slice(1), at.gazit];

  /** the coals from the outer altar into the golden pan on the ledge (Tamid 5:5), up and down the middle of the ramp today (Yoma 4:5) */
  const coals = (S, goldFrom) => {
    S.walk([P.way.sw, [200.6, 302.6, AZ], A.belowLedge], { speed: WALK });
    S.shift(A.ledge, 0.05, { heading: 0 });
    const out = takeUp(S, ['machtah_silver', null], { heading: 0 });
    S.shift(A.belowLedge, 0.05);
    const up = [[mid, R.foot - 1.2, AZ], [mid, R.foot + 0.6, kev(R.foot + 0.6)], [mid, R.head - 0.8, kev(R.head - 0.8)], [mid, R.head + 0.8, A.ZT]];
    S.walk([[203.4, 296.0, AZ], [203.4, 279.5, AZ], [207.5, 274.6, AZ], ...up], { speed: 1.15 });
    S.walk([[208, A.wk.S + 0.3, A.ZT], A.scoopAt], { speed: 1 });
    S.act(0.04, { pose: 'stand', heading: 90 });
    scoopCoals(S, 90);
    S.walk([[208, A.wk.S + 0.3, A.ZT], ...[...up].reverse(), [207.5, 274.6, AZ], [203.4, 279.5, AZ], [203.4, 296.0, AZ], A.belowLedge], { speed: WALK });
    S.shift(A.ledge, 0.05, { heading: 270 });
    const { pour, full } = stoopPour(S, A);
    const back = setDown(S, { heading: 0 });
    const got = takeUp(S, ['machtah_gold:coals/0.8', null], { heading: hG });
    S.shift(A.belowLedge, 0.05, { pose: 'stand' });
    win(D, 'machtah_gold', goldFrom, got, A.goldOnLedge, hG, filling(goldFrom, pour, full));
    D.silverOut.push([out, back]);
    S.walk([[200.6, 302.6, AZ], P.way.sw, apron], { speed: WALK });
  };
  /** the coals heaped, the pan given away, the ladle taken, the incense burned; back at the steps' foot, the ladle given back */
  const incense = (S, tMin, paneTo) => {
    const iAt = H.goldEast, fAt = [H.goldEast[0] + 0.4, H.goldEast[1] + 2.26, HE], gAt = facing(iAt, 112);
    const F = man(SRV.F2, tMin - 5.2, P.doors.medichin, 0, 'F-yk');
    F.walk([P.doors.medichinOut, [184.5, 277.5, AZ], [203.4, 279.5, AZ], [207.0, 283.6, AZ], table(3)], { speed: 1.2 });
    const kTaken = takeUp(F, ['kaf_covered', null], { pose: 'reach_table', heading: 270 });
    F.walk([[207.0, 283.6, AZ], [203.4, 284.5, AZ], [203.6, 296, AZ], [202.8, 301, AZ], [201.4, 309, AZ], [202.2, 319.6, AZ]], { speed: 1 });
    const G = man(SRV.P2, tMin - 3, at.gazit, 90, 'G-yk');
    G.walk([...P.way.gazitToApron, [202.2, 323.4, AZ]], { speed: 1.2 });
    const go = Math.max(S.now(), F.now() - 0.1);
    F.until(go + 0.12, { pose: 'stand', face: apron }); G.until(go + 0.2, { pose: 'stand', face: apron });
    S.until(go, { pose: 'stand', heading: 270 });
    S.walk(inTo(330.5, iAt), { speed: 1 });
    F.walk(inTo(332, fAt), { speed: 1 });
    G.walk(inTo(329, gAt), { speed: 1 });
    S.act(0.03, { pose: 'stand', heading: 270 });
    const heap = heapCoals(S, H, D);
    give(S, G, null, ['machtah_gold', null]);
    G.walk(outBy(329, 323.4), { speed: WALK });
    G.walk([[200.4, 309.4, AZ], [201.4, 302.6, AZ], A.belowLedge], { speed: WALK });
    G.shift(A.ledge, 0.05, { heading: hG });
    const pDown = setDown(G, { heading: hG });
    G.shift(A.belowLedge, 0.05);
    G.walk([[201.4, 302.6, AZ], P.way.sw, P.way.apronS, ...home], { speed: WALK });
    win(D, 'machtah_gold', pDown, paneTo, A.goldOnLedge, hG);
    // the ladle, hand to hand
    const near = facing(iAt, headingOf(iAt[0], iAt[1], fAt[0], fAt[1]));
    F.walk([near], { speed: 0.6 });
    give(F, S, null, ['kaf_covered', null]);
    F.walk([fAt], { speed: 0.6, back: true });
    const t = S.now(), inc = incenseService(S, F, { give: t, pour: t + 0.3, warn: t + 0.42, burn: t + 1.05 }, H, D, { iAt, fAt, HE });
    F.walk(outBy(331.6, 325), { speed: WALK });
    F.walk([[202.4, 322.6, AZ]]);
    return { F, burn: inc.burn, heap, kTaken };
  };
  /** the curtain of the great gate is let fall while he is alone with the incense, and gathered as he comes out (Tamid 6:3) ⚙ */
  const alone = (a, b) => D.curtain.push({ t: a, f: 1 }, { t: a + 0.15, f: 0 }, { t: b - 0.12, f: 0 }, { t: b, f: 1 });
  const leave = (S, F, k0, until) => {
    // out, his face still to the holy place at the last steps ⚙; the ladle back to the silver table
    S.walk(outBy(329.6, 322.4), { speed: 1 });
    F.until(Math.max(F.now(), S.now() - 0.1), { pose: 'stand', face: apron });
    S.walk([facing(F.cur, headingOf(F.cur[0], F.cur[1], apron[0], apron[1]))], { speed: 0.6 });
    give(S, F, null, ['kaf_covered', null]);
    F.walk([[201.4, 309, AZ], [202.8, 301, AZ], [203.6, 296, AZ], [203.4, 284.5, AZ], [207.0, 283.6, AZ], table(3)], { speed: 1 });
    const kDown = setDown(F, { pose: 'reach_table', heading: 270 });
    F.walk([[207.0, 283.6, AZ], [203.4, 279.5, AZ], [184.5, 277.5, AZ], P.doors.medichinOut, at.med]);
    win(D, 'kaf_covered', kDown, until, A.onSilver(3), 270); void k0;
    S.walk([apron], { speed: 0.8 });
  };

  // ------------------------------------------------------------------------------------------------ the two who opened the great gate go out
  { const O = Script.from(W.IC[0], H.opener, 90, 'opener-yk', ['keys', null]); O.walk([...outBy(331, 336.4).slice(1), ...home], { speed: WALK }); add(D, 'clearing', 0, O); all.push(O);
    const O2 = Script.from(W.IC[0] - 0.2, H.taIn, 180, 'opener2-yk'); O2.walk([[152.8, 334, HE], ...outBy(331, 337.6).slice(1), ...home], { speed: WALK }); add(D, 'clearing', 1, O2); all.push(O2); }

  // ------------------------------------------------------------------------------------------------ morning
  const early = W.sr - 14, night = W.LK[0];
  const T0 = Script.from(o.am - 1.6, [204.4, 338.8, AZ], 200, 'teni-yk', ['teni', null]); all.push(T0); add(D, 'servers', SRV.M, T0);
  T0.walk([[203.4, 328, AZ], facing(apron, 60)], { speed: 0.9 });
  const S = kg(o.am, apron, 60, null);
  give(T0, S, null, ['teni', null]);
  T0.walk([[203.2, 326, AZ]], { speed: 0.8 });
  S.walk(inTo(330.5, [H.goldEast[0] + 1, 330.6, HE]), { speed: 1 });
  S.walk([H.ashStand], { speed: 0.8 });
  // the ashes of the golden altar into the Teni with his hands (Tamid 3:9)
  const tDown = setDown(S, { heading: 215 });
  S.act(0.03, { pose: 'stand', heading: 270 });
  const SC = 9, ash0 = S.now(), one = 1 / (HUMAN_CLIPS.scoop_ash.rate * 60);
  for (let q = 0; q < SC; q++) {
    once(S, 'scoop_ash', { heading: 270, from: 0, to: 0.3, turn: 0 });
    once(S, 'scoop_ash', { heading: 270, from: 0.3, to: 1, turn: 0, props: ['handful:ash/0.85>0', null] });
    S.act(0.004, { pose: 'stand', heading: 270, props: null });
  }
  const ash1 = S.now(), kth = (t) => clamp(Math.floor((t - ash0) / (one + 0.004) + 0.36) / SC);
  D.ash = [ash0, ash1, (t) => 0.5 * (1 - kth(t))];
  // the lamps: the old wicks and oil out, new ones in; the western lamp is left burning (Tamid 3:9, 6:1)
  S.walk([[133.4, 327.6, HE], H.stoneFoot], { speed: 0.9 });
  S.shift(H.stoneTop, 0.07, { heading: 180 });
  const kuz = takeUp(S, [null, 'kuz'], { heading: 60 });
  for (const i of [6, 5, 4, 3, 2, 0]) {
    const L = H.lamp(i);
    S.act(0.05, { pose: 'stand', face: L });
    S.act(0.25, { pose: 'tend_lamp', phase: { cycle: 1 / 0.3, off: i * 0.17 }, face: L });
    D.lampOut[i] = S.now() - 0.1;
  }
  const kuz2 = setDown(S, { heading: 60 });
  win(D, 'kuz', early, kuz, H.kuzAt, 60); win(D, 'kuz', kuz2, night, H.kuzAt, 60);
  S.shift(H.stoneFoot, 0.07, { heading: 0 });
  S.walk([[133.6, 327.6, HE], [140, 329, HE], ...outBy(329.4, 324).slice(1), apron], { speed: WALK });
  const tCoal = S.now();
  coals(S, early);
  // the Teni taken out while he is at the altar
  T0.until(tCoal - 0.4, { pose: 'stand', heading: 250, sway: 8, seed: 3 });
  T0.walk(inTo(330.9, H.ashStand), { speed: WALK });
  const tUp = takeUp(T0, ['teni:ash/0.70', null], { heading: 215 });
  win(D, 'teni', tDown, tUp, H.teniAt, 215, (m) => `teni:ash/${(0.7 * kth(tDown + m)).toFixed(2)}`);
  T0.walk([...outBy(331, 337.6), ...home], { speed: WALK });
  const tInc = S.now();
  const am = incense(S, tInc, o.pm + 0.1);
  win(D, 'kaf_covered', early, am.kTaken, A.onSilver(3), 270);
  S.walk([[138, 330.2, HE]], { speed: 0.8 });
  alone(am.burn - 0.35, S.now() + 0.25);
  leave(S, am.F, 0, o.pm + 1);
  D.prost.push(S.now() - 0.2);
  D.hush.push([am.burn - 0.5, S.now()]);
  const amEnd = S.now();

  // ------------------------------------------------------------------------------------------------ afternoon: the incense and the lamps lit (Yoma 7:4)
  const S2 = kg(o.pm, apron, 180, null);
  coals(S2, NaN);
  { const w = D.props.machtah_gold, last = w.pop(), prev = w[w.length - 1];               // the pan has stood on the ledge since the morning
    prev.t1 = o.pm + 0.1; last.t0 = o.pm + 0.1; last.c = null; w.push(last); }
  const pm = incense(S2, S2.now(), night);
  D.props.kaf_covered.at(-1).t1 = pm.kTaken;
  S2.walk([[138, 330.2, HE]], { speed: 0.8 });
  // the ladle set by, the lamps lit from the western one
  const lay = [138, 329.6, HE], rk = restOf('kaf_covered', lay, 200);
  S2.walk([lay], { speed: 0.8 });
  const k1 = setDown(S2, { heading: 200 });
  S2.walk([[134, 327.6, HE], H.stoneFoot], { speed: 1 });
  S2.shift(H.stoneTop, 0.07, { heading: 180 });
  const nm = H.nerMaaravi, order = [];
  S2.act(0.05, { pose: 'stand', face: H.lamp(nm) });
  S2.act(0.12, { pose: 'tend_lamp', phase: { cycle: 1 / 0.3 }, face: H.lamp(nm), props: ['taper', null] });
  for (let d = 1; d < H.nLamps; d++) { if (nm - d >= 0) order.push(nm - d); if (nm + d < H.nLamps) order.push(nm + d); }
  for (const i of order) {
    S2.act(0.04, { pose: 'stand', face: H.lamp(i) });
    S2.act(0.18, { pose: 'tend_lamp', phase: { cycle: 1 / 0.3 }, face: H.lamp(i) });
    D.lampLight[i] = S2.now() - 0.08;
  }
  S2.act(0.05, { pose: 'stand', heading: 0, props: null });
  S2.shift(H.stoneFoot, 0.07, { heading: 0 });
  S2.walk([[134, 327.8, HE], lay], { speed: 1 });
  const k2 = takeUp(S2, ['kaf_covered', null], { heading: 200 });
  win(D, 'kaf_covered', k1, k2, rk.at, rk.h);
  S2.walk([[138.6, 330.4, HE]], { speed: 0.8 });
  alone(pm.burn - 0.35, pm.burn + 1.2);
  S2.act(PR, { pose: 'prostrate', phase: [0, 1], heading: 270 });
  leave(S2, pm.F, 0, night);
  D.prost.push(S2.now() - 0.2);
  const cue = (key, t, pos, range, en, he) => D.cues.push({ key: `yk-${key}:${Math.round(t * 10)}`, t, at: pos, range, id: `yk-${key}`, caption: { en, he } });
  cue('ash', ash0 + 0.05, H.goldEast, 30, 'Today no lot was cast for this. The High Priest himself clears the ashes of the golden altar (Rambam AYK 1:2)', 'עֲבוֹדַת הַיּוֹם כֻּלָּהּ כְּשֵׁרָה בּוֹ');
  cue('burn', am.burn, H.goldEast, 32, 'The incense of the morning on the golden altar', 'קְטֹרֶת שֶׁל שַׁחַר');
  cue('light', D.lampLight[order[0]], H.goldEast, 32, 'In golden garments again, he lights the lamps (Yoma 7:4)', 'נִכְנַס לְהַקְטִיר קְטֹרֶת שֶׁל בֵּין הָעַרְבַּיִם וּלְהֵיטִיב אֶת הַנֵּרוֹת');

  return {
    D, all, am: [o.am, amEnd], pm: [o.pm, S2.now()], apron, burn: am.burn, burnPm: pm.burn, lamps: [Math.min(...order.map((i) => D.lampLight[i])), Math.max(...order.map((i) => D.lampLight[i]))],
    warn: all.flatMap((s) => s.warn),
    /** into the day that ketoret-morning is planning */
    merge(into) {
      for (const [k, list] of Object.entries(D.L)) list.forEach((x, i) => into.L[k][i].push(...x));
      for (const [k, w] of Object.entries(D.props)) (into.props[k] ||= []).push(...w);
      for (const k of ['coals', 'incense', 'silverOut', 'cues', 'prost', 'hush', 'curtain']) into[k].push(...D[k]);
      into.lampOut = D.lampOut; into.lampLight = D.lampLight; into.ash = D.ash;
    },
  };
}
