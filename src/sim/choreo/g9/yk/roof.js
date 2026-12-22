// The five immersions of Yom Kippur (Yoma 3:3–6, 7:3–4; Rambam Avodat Yom HaKippurim 2:2–3): what may be seen of them. A linen sheet
// is drawn on its poles between him and the people, those who serve him stand at its ends; he goes behind it in one set of garments
// and comes out in the other, and washes his hands and feet from a golden jug (Yoma 4:5). He himself is never shown there. ⚙ = staging.
import { Z, M, GIVE, facing, landing, once } from './stage.js';

const RZ = 36;                                             // the roofs' floor (site azarah.mikveh.mayim-roof, chamber.parvah)
/** the garments held in to him behind the sheet, and out of the man's hands */
function reachIn(S, h) {
  once(S, 'give', { heading: h, from: 0, to: GIVE.at });
  once(S, 'give', { heading: h, turn: 0, from: GIVE.at, to: 1, props: null });
}
/** he washes his hands and feet as the water runs on them from the golden jug (Yoma 4:5) */
function wash(K, J, h) {
  const at = K.cur;
  J.until(Math.max(J.now(), K.now()), { pose: 'stand', face: at });
  K.until(J.now(), { pose: 'stand', heading: h });
  J.act(0.24, { pose: 'pour_out', phase: [0, 0.5], face: at, props: [landing('kuz:water/0.9>0', at[0], at[1], at[2] + 0.4), null] });
  J.act(0.1, { pose: 'pour_out', phase: [0.5, 1], face: at, props: [landing('kuz:water/0.9>0', at[0], at[1], at[2] + 0.4), null] });
  K.until(J.now(), { pose: 'kiddush', phase: { cycle: 2.9 }, heading: h });
  K.act(0.05, { pose: 'stand', heading: h });
}

/**
 * On the roof of Beit HaParvah. A: his timeline before (or null), ends at the door of the Medichin chamber; next: starts his next one
 * (pool). t0 the event's start, L how long it is. Returns { K: his next timeline, in the court before the door, sheet: [t0, t1] }.
 */
export function parvahImmersion(C, t0, L, A, next) {
  const f = L / 10, P3 = C.g3, med = P3.doors.medichin, stair = [149.5, 268.6, RZ], front = [138.6, 273.5, RZ], behind = [136.6, 270.6, RZ], u = (m) => t0 + m * f;
  const pool = next === 'white' ? 'gold' : 'white';
  if (A) { A.walk([[P3.doors.medichinOut[0], P3.doors.medichinOut[1] + 0.6, Z], med], { speed: 1.2 }); if (A.now() > u(1)) C.warn.push(`${pool} at the Medichin door ${(A.now() - u(1)).toFixed(1)} late`); }
  // the two at the ends of the sheet, the one with the garments, the one with the jug
  const [a, b, g, j] = M.SHEET.map((s, i) => C.start('men', s, u(-1.6) - 0.05 * i, [stair[0] + 0.6 * i, stair[1], RZ], 270, i === 2 ? ['folded_garments', null] : i === 3 ? ['kuz:water/0.9', null] : null));
  a.walk([[140, 273.4, RZ], [123.6, 273.6, RZ]], { speed: 1 }); a.until(u(9), { pose: 'stand', heading: 40, sway: 8, seed: 1 });
  b.walk([[141, 273.4, RZ], [136.4, 273.7, RZ]], { speed: 1 }); b.until(u(9), { pose: 'stand', heading: 330, sway: 8, seed: 2 });
  g.walk([[142, 271.8, RZ], [138.4, 270.4, RZ]], { speed: 0.9 }); g.until(u(5.1), { pose: 'stand', heading: 60 }); reachIn(g, 60);
  g.walk([[143.6, 270.4, RZ]], { speed: 0.8 }); g.until(u(8.6), { pose: 'stand', heading: 290 });
  j.walk([[142.4, 274, RZ], facing(front, 80)], { speed: 0.9 });
  const O = C.start(pool, 0, Math.max(u(0.6), (A?.now() ?? -Infinity) + 0.3), stair, 270);
  O.walk([[141, 272.9, RZ], front], { speed: 1 });
  O.until(Math.max(O.now(), u(1.7)), { pose: 'stand', heading: 0 });
  O.walk([behind], { speed: 0.8 });
  const N = C.start(next, 0, u(5.4), behind, 30);
  N.walk([front], { speed: 0.7 });
  wash(N, j, 0);
  N.walk([[141, 272.6, RZ], stair], { speed: 1.1 });
  for (const S of [j, g, b, a]) S.walk([[141.5, 272.6, RZ], stair], { speed: 1 });
  const K = C.start(next, 0, Math.max(N.now() + 0.25, u(7.2)), [med[0], med[1] + 0.6, Z], 0);
  K.walk([P3.doors.medichinOut, ...P3.way.medichinOut.slice(1)], { speed: 1.1 });
  return { K, sheet: [u(1.2), u(6)] };
}

/** the first, on the roof of the Water Gate, before dawn: the pool's walls are higher than a man, he goes up into it and out of sight */
export function mayimImmersion(C, t0) {
  const u = (m) => t0 + m, foot = [216.9, 261.9, RZ], top = [216.95, 259.2, RZ + 3.3], in_ = [218.8, 259.6, RZ + 3.5];
  const west = [208.6, 261.9, RZ], out = [214.2, 261.4, RZ];
  const O = C.start('white', 0, u(0.6), west, 90), g = C.start('men', M.SHEET[0], u(-1), west, 90, ['folded_garments', null]), j = C.start('men', M.SHEET[1], u(-1.1), west, 90, ['kuz:water/0.9', null]);
  const a = C.start('men', M.SHEET[2], u(-1.3), west, 90), b = C.start('men', M.SHEET[3], u(-1.2), west, 90);
  a.walk([[215.2, 262.3, RZ]]); a.until(u(8.4), { pose: 'stand', heading: 270, sway: 6, seed: 1 });
  b.walk([[222.6, 262.0, RZ]]); b.until(u(8.4), { pose: 'stand', heading: 280, sway: 6, seed: 2 });
  g.walk([[214.9, 260.2, RZ]], { speed: 0.9 }); g.until(u(4), { pose: 'stand', heading: 60 });
  reachIn(g, 60); g.until(u(8.4), { pose: 'stand', heading: 60 });
  j.walk([facing(out, 210)], { speed: 0.9 });
  O.walk([[213, 262, RZ]], { speed: 0.8 }); O.until(u(1.8), { pose: 'stand', heading: 90 });
  O.walk([[215.8, 261.9, RZ], foot, top, in_], { speed: 0.7 });
  const N = C.start('gold', 0, u(6.6), in_, 280);
  N.walk([top, foot, [215.6, 261.5, RZ], out], { speed: 0.7 });
  N.act(0.6, { pose: 'stand', heading: 270 });
  wash(N, j, 270);
  N.act(0.8, { pose: 'stand', heading: 275, sway: 6, seed: 3 });
  // he goes first, they after him one by one
  const go = N.now();
  [N, a, j, g, b].forEach((S, i) => { S.until(Math.max(S.now(), go + 0.045 * i), { pose: 'stand' }); S.walk([west], { speed: 0.9 }); });

  return { sheet: [u(1), u(7)], end: N.now(), seen: u(7.4) };
}
