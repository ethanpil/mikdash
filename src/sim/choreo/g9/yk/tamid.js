// The two temidim of Yom Kippur (Yoma 3:4; Rambam Avodat Yom HaKippurim 1:2, 2:1, 4:1): the men, the lamb, the flaying and the way to
// the ramp are the ordinary tamid's (g2/tamid.js), but the High Priest slaughters, receives and throws the blood, and puts every
// part on the fire, going up the middle of the ramp (Yoma 4:5). In the morning tamid-morning shows the men and the lamb until it
// is bound; from that moment they are shown here, with the same faces.
import { buildTamid, cfgFor, tamidWindows, kohenGadol, pileItems, SEEDS } from '../../g2/tamid.js';
import { evalScript } from '../../g2/lib.js';
import { Z, M, facing, give, slaughter, bloodOlah, loopOf } from './stage.js';

const at = (S, t) => { const o = evalScript(S, t, {}, null); return { p: [o.X, o.Y, o.Z], h: o.h, props: [o.pr, o.pl] }; };
/** the crew's slots in the men's pool: the slaughterer, the receiver, the six, the flour, the chavitin, the wine */
const FETCH = [M.T[0], M.T[1]];

/**
 * kind 'morning' | 'afternoon'; K the High Priest's timeline, standing in the court; o: { up: minute he starts for the ramp, W? the
 * windows of the afternoon, wineUntil }. K's own timeline ends when he has given the basin back; his way to the altar and up is
 * another (kohenGadol). Returns { cut, blood, bloodEnd, up: [t0, t1], M }.
 */
export function buildYkTamid(C, sim, kind, K, o) {
  const { ctx } = C, P = C.g2, am = kind === 'morning', Wall = tamidWindows(ctx, sim), { N } = loopOf(P);
  const W = { ...(am ? Wall.m : Wall.a), ...(o.W || {}) }, seen = am ? 0 : 1;
  const T = buildTamid(ctx, P, { ...cfgFor(kind, ctx, P, Wall), W, after: 'wait', ...(am ? {} : { seed: SEEDS.afternoon }) }), t = T.t, crew = T.crew;
  const from = am ? t.bind : -Infinity, show = (slot, S, a, b) => { const x = Math.max(a, S.t0); if (b > x) C.other('men', slot, S, x, b); };

  // ---- his part: the knife given to him, the cut, the blood in the silver basin
  const s0 = at(crew[0], t.bind), r0 = at(crew[1], t.bind);
  const F = C.start('men', M.FIN, t.bind, s0.p, s0.h, s0.props), B = C.start('men', M.BAS, t.bind, r0.p, r0.h, r0.props);
  const q = slaughter(C, { K, F, B, pos: T.lambSpot, kind: 'lamb', at: t.tCut, vessel: 'mizrak_silver' });
  const b = bloodOlah(C, K, 'mizrak_silver', 0.8);
  // the finisher back beside the lamb as the slaughterer of every day, who hands the knife on and carries the lamb to the hook
  const back = Math.max(t.knifeHand - 0.05, F.now() + 0.05), sp = at(crew[0], back);
  F.walk([sp.p], { speed: 0.8 });
  F.until(back, { pose: 'stand', heading: sp.h, props: sp.props });
  show(M.FIN, crew[0], back, crew[0].tEnd);
  // the basin back to the marble table
  const put = T.use.mizrak_silver[0][1], hand = Math.max(K.now(), B.now());
  const by = facing(K.cur, 250);
  B.walk([[T.lambSpot[0] - 4, 343.8, Z], N.NW, N.AS, N.SW, by], { speed: 1.3 });
  K.until(Math.max(hand, B.now()), { pose: 'stand', face: by });
  give(K, B, null, ['mizrak_silver', null]);
  const rs = crew[1].steps.find((x) => x.kind === 'act' && crew[1].t0 + x.u0 >= put - 0.2), VT = [rs.pos[0], rs.pos[1], Z];
  B.walk([[200.4, 302, Z], N.SW, N.AS, [P.apronX, 338, Z], [205, 345.5, Z], [205, 376.2, Z], VT], { speed: 1.25 });
  const later = Math.max(B.now() + 0.05, t.hidePick - 0.4);
  B.until(later, { pose: 'stand', heading: 180, sway: 8, seed: 4, props: null });
  T.use.mizrak_silver[0][1] = B.now();
  show(M.BAS, crew[1], later, crew[1].tEnd);

  // ---- the others, the lamb
  for (let i = 2; i < crew.length; i++) if (crew[i]) o.tail?.(i, crew[i]);
  // up the middle of the ramp: the parts handed to him one by one, and he throws them (Tamid 7:3; Yoma 4:5)
  const bear = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => crew[T.slotOf(k)]);
  const u0 = o.up, u1 = am ? o.wine : u0 + 14;
  const G = kohenGadol(P, T, bear, [u0, u1], null, { n: 8, gap: 0.78, mid: true, down: !am });
  for (const s of bear) s.walk([[P.ramp.west, P.ramp.foot - 2.2, Z], ...P.way.westUp, [P.apronX, 321, Z], ...[...P.way.gazitToNW].reverse(), P.gazit.door, P.gazit.inside], { speed: 1.2 });
  crew[10]?.walk([...P.way.westUp, [P.apronX, 321, Z], ...[...P.way.gazitToNW].reverse(), P.gazit.door, P.gazit.inside], { speed: 1.2 });
  for (let i = 2; i < crew.length; i++) if (crew[i]) show(i, crew[i], from, crew[i].tEnd);
  C.other('gold', 0, G.kg); C.other('segan', 0, G.segan);
  if (am) C.other('tamid', 0, T.lamb, t.bind, T.lamb.tEnd);
  else {
    C.other('tamid', 1, T.lamb, T.lamb.t0, T.lamb.tEnd);
    T.fetch.forEach((s, k) => show(FETCH[k], s, s.t0, s.tEnd));
    for (const [a, z, who] of T.leads) C.lead(a, z, 'tamid', 1, 'men', who === 'fetch' ? FETCH[0] : M.FIN);
  }
  for (const s of [...crew, T.lamb, G.kg, G.segan]) if (s) C.warn.push(...s.warn.map((w) => `tamid ${kind}: ${w}`));

  // ---- what lies about: on the hook, the table, the ramp; then on the fire
  for (const it of T.items) {
    if (it.show && !Number.isFinite(it.show[1])) it.show[1] = it.part === 8 ? o.wineUntil : it.part != null ? G.up.picks[it.part] ?? u0 + 6 : it.show[0] + 60;
    if (it.show) C.items.push({ ...it, show: [it.show[0], it.show[1]] });
  }
  for (const it of pileItems(P, T, G.up.tossAt, 240, seen)) C.items.push(it);
  return { cut: q.cut, blood: [b.ne, b.sw, b.pour], bloodEnd: K.now(), up: [u0, G.kg.tEnd], T, G };
}
