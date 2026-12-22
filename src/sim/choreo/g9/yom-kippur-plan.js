// Yom Kippur's plan: every timeline of the day, built once a date (docs/decisions/festivals.md "Yom Kippur"; the order is the
// Rambam's, Avodat Yom HaKippurim 4:1–2). The parts: yk/roof.js the immersions, yk/tamid.js the two temidim, yk/heichal.js the daily
// incense and the lamps, yk/musaf.js the musaf and the rams, yk/service.js the service of the day, yk/out.js what goes out of the
// court, the waiting and the reading, yk/eve.js the day before and the night.
import { Z, M, WALK, loopOf, reach } from './yk/stage.js';
import { windows } from '../g3/plan.js';
import { chuldahLine } from '../g4/mount.js';
import { mayimImmersion, parvahImmersion } from './yk/roof.js';
import { buildYkTamid } from './yk/tamid.js';
import { buildHeichal } from './yk/heichal.js';
import { buildYkMusaf } from './yk/musaf.js';
import { buildService } from './yk/service.js';
import { goatWay, bodiesOut, signal, reading } from './yk/out.js';
import { buildVigil } from './yk/eve.js';
export { buildEve } from './yk/eve.js';

const H12 = (t, base) => base + ((((t - base) % 1440) + 2160) % 1440) - 720;
/** T(id): the minute an event begins today, unwrapped near sunrise */
export const minutesOf = (C, sim) => { const sr = C.ctx.time.zmanim.sunrise; return (id) => { const e = sim.event(id); return e ? H12(e.t0, sr + 360) : NaN; }; };

export function buildDay(C, sim) {
  const T = minutesOf(C, sim), P2 = C.g2, P3 = C.g3, R = P2.ramp, { N } = loopOf(P2), W = windows(C.ctx, sim), res = { sheets: { mayim: [], parvah: [] } };
  const apron = [P2.apronX, 321, Z], ringSide = [217, 343.9, Z], gazit = P3.doors.gazit;
  const gateIn = [[210.75, 262.5, Z], [208.4, 268.4, Z], [205.6, 274.4, Z], [203.4, 279.5, Z], [203.4, 296, Z], [200.4, 302, Z], N.SW, N.AS, N.AN, N.NW];
  const toMedichin = [...[...P3.way.medichinOut].reverse()];

  Object.assign(res, buildVigil(C, sim));
  // ---- before dawn: the first immersion; down to the court in gold
  res.sheets.mayim.push(mayimImmersion(C, T('yk-immersion-1')).sheet);
  let K = C.start('gold', 0, T('yk-tamid') - 5.6, [210.75, 257, Z], 0);
  K.walk([...gateIn, ringSide], { speed: WALK });
  // ---- the morning tamid, the incense and the lamps, the limbs
  const inAt = T('yk-incense-morning') + 0.4, wineAt = W.LB[0];
  const am = buildYkTamid(C, sim, 'morning', K, { up: T('yk-tamid-altar') + 4.9, wine: wineAt, wineUntil: wineAt + 0.5 });
  K.walk([[200.4, 306, Z], N.SW, apron], { speed: 1 });
  K.until(inAt, { pose: 'stand', heading: 60, sway: 6, seed: 1 });
  if (K.now() > inAt + 0.01) C.warn.push(`into the Heichal ${(K.now() - inAt).toFixed(1)} late`);
  const pmIn = T('yk-incense-afternoon');
  res.heichal = buildHeichal(C, sim, { am: inAt, pm: pmIn });
  C.warn.push(...res.heichal.warn);
  const amOut = res.heichal.am[1], up = am.up[0];
  K = C.start('gold', 0, amOut, apron, 0);
  K.walk([[P2.apronX, 339, Z]], { speed: 0.8 });
  K.until(up, { pose: 'stand', heading: 90, sway: 10, seed: 2 });
  // (the wine, the song: ketoret-morning's own, g3/song.js; he goes out by the Gazit)

  // ---- the musaf: the bull and the seven lambs
  const t2 = T('yk-musaf');
  K = C.start('gold', 0, t2 - 3, gazit, 90);
  K.walk([[99.2, 377, Z], [156, 383.6, Z], [181, 384.5, Z], [197.5, 346, Z], [205, 343.8, Z]], { speed: WALK });
  const two = (t0) => [C.start('men', M.FIN, t0, gazit, 90, ['knife', null]), C.start('men', M.BAS, t0 - 0.1, gazit, 90, ['mizrak_gold', null])].map((S, i) => S.walk([[99.2, 377, Z], [156, 383.6, Z], [181, 384.5, Z], [197.5, 346 + i, Z], [206 + i, 345 + i, Z]], { speed: WALK }));
  { const [F, B] = two(t2 - 2.6); res.musaf = buildYkMusaf(C, sim, 'am', K, { F, B, until: T('yk-confession-1') - 14 }); }
  res.musaf.solo.down();
  K.walk([[207.5, 274.4, Z], [203.4, 279.5, Z], [196, 279.4, Z], ...toMedichin.slice(2)], { speed: 1.2 });
  let q = parvahImmersion(C, T('yk-immersion-2'), 10, K, 'white');
  res.sheets.parvah.push(q.sheet);

  // ---- the service of the day, in white
  Object.assign(res, buildService(C, T, q.K));
  K = q.K;
  res.way = goatWay(C, res.away);
  const bodies = bodiesOut(C, T('yk-bodies-out'), res.bullLies, res.goatLies);
  res.out = bodies;
  const tw = T('yk-signal') + 36;
  res.signal = signal(C, T('yk-signal'), tw);
  C.prop('zehorit', T('yk-lots') + 7, tw + 2, res.signal.wool, 90);
  C.prop('zehorit_white', tw + 2, T('yk-going-home') + 60, res.signal.wool, 90);

  // ---- he waits with the segan until they tell him, and goes to read in the women's court
  const tr = T('yk-reading');
  K.walk([[196, 344.6, Z], N.NW, N.N1, N.NE, [237, 338, Z]], { speed: 0.8 });
  K.until(tr - 3.1, { pose: 'stand', heading: 90, sway: 12, seed: 3 });
  K.walk([[240.4, 331, Z], [246.8, 329.8, 13.5], [256, 330.5, 13.5], [269.6, 330.5, 13.5], [277.8, 330.5, 6], [299.4, 330.5, 6]], { speed: 0.9 });
  res.reading = reading(C, K, tr);
  K.walk([[290, 329.6, 6], [277.6, 329.6, 6], [269.6, 330, 13.5], [256, 330.5, 13.5], [246.8, 329.8, 13.5], [240.4, 329, Z], [236.5, 322, Z], N.E2, N.E3, [231, 280, Z], [226, 273.4, Z], [207.5, 273.6, Z], [196, 278.6, Z], ...toMedichin.slice(2)], { speed: 1.25 });
  q = parvahImmersion(C, T('yk-immersion-3'), 10, K, 'gold');
  res.sheets.parvah.push(q.sheet);

  // ---- in gold again: the goat of the musaf, his ram, the people's ram; their parts and the inner parts on the fire
  K = q.K;
  const t3 = T('yk-rams'), t4 = T('yk-rams-altar');
  K.walk([[199, 309.2, Z], N.AS, N.AN, N.NW, [205, 343.8, Z]], { speed: 1 });
  { const [F, B] = two(t3 - 2.6); res.rams = buildYkMusaf(C, sim, 'rams', K, { F, B, free: t4 + 1.4, until: T('yk-going-home') }); }
  // the parts of the bull and the goat of the inner service, that have stood on the table since the morning
  const D = C.start('men', M.KAF, res.rams.end - 2.4, [221, 370.4, Z], 0), solo = res.rams.solo;
  D.walk([[219, 371.6, Z]], { speed: 0.8 });
  const got = reach(D, ['entrails_bazach', null], { table: true, face: [219.4, 373.3] });
  res.dish.show[1] = got; res.dishUntil = got;
  D.walk([[225, 371.4, Z], [225, 345, Z], N.NE, N.E1, N.E2, N.E3, [231, 280, Z], [R.east, R.foot - 1.2, Z], [R.east, R.foot + 0.6, R.kevZ(R.foot + 0.6)], [R.east, R.head - 0.8, R.kevZ(R.head - 0.8)], [R.east, R.head + 0.6, P2.altar.ZT], [P2.altar.wk.E, P2.altar.wk.S, P2.altar.ZT], [P2.altar.wk.E - 0.2, 321, P2.altar.ZT]], { speed: 1.05 });
  res.emurim = solo.take(D, ['entrails_bazach', null], 'carry', D.now());
  D.act(0.05, { pose: 'stand', heading: 180, props: D.left });
  D.walk([[P2.altar.wk.E, P2.altar.wk.S, P2.altar.ZT], [R.east, R.head + 0.6, P2.altar.ZT], [R.east, R.head - 0.8, R.kevZ(R.head - 0.8)], [R.east, R.foot + 0.6, R.kevZ(R.foot + 0.6)], [R.east, R.foot - 1.2, Z], N.E4, N.E3, N.E2, N.E1, N.NE, [234, 378, Z]]);
  solo.down();
  // to his chamber to rest until the afternoon ⚙
  const etz = [[207.5, 274.2, Z], [203.4, 279.5, Z], [203.4, 296, Z], [200.4, 302, Z], N.SW, N.AS, N.AN, [197.5, 346, Z], [181, 384.5, Z], [156, 383.6, Z], [99.2, 377, Z], gazit];
  K.walk(etz, { speed: 1 });

  // ---- the afternoon: the tamid, then white for the ladle and the pan, then gold for the incense and the lamps
  const t5 = T('yk-tamid-afternoon');
  K = C.start('gold', 0, t5 - 4, gazit, 90);
  K.walk([[99.2, 377, Z], [156, 383.6, Z], [181, 384.5, Z], [197.5, 346, Z], [209.8, 343.9, Z]], { speed: WALK });
  const lib = W.AS[0];
  const pm = buildYkTamid(C, sim, 'afternoon', K, { up: t5 + 21, wineUntil: lib + 0.5, W: { slaughter: [t5, t5 + 2.5], blood: [t5 + 3, t5 + 6.5], flay: [t5 + 6.2, t5 + 15.1], carry: [t5 + 15.4, t5 + 19.8] } });
  K.walk([[200.4, 306, Z], N.SW, apron, [P2.apronX, 338.8, Z]], { speed: 1 });
  K.until(pm.up[0], { pose: 'stand', heading: 90, sway: 10, seed: 4 });
  const t6 = T('yk-immersion-4');
  K = C.start('gold', 0, pm.up[1] + 0.01, [P2.apronX, 321.3, Z], 180);
  K.walk([N.SW, [195.8, 301, Z], ...toMedichin.slice(2)], { speed: 1.25 });
  q = parvahImmersion(C, t6, 6.4, K, 'white');
  res.sheets.parvah.push(q.sheet);
  K = q.K;
  // "he went in to bring out the ladle and the pan" (Yoma 7:4)
  res.panOut = panOut(C, K, T('yk-pan-out'), res);
  const t7 = T('yk-immersion-5');
  K.walk([N.AS, N.SW, [195.8, 301, Z], ...toMedichin.slice(2)], { speed: 1.25 });
  q = parvahImmersion(C, t7, 6, K, 'gold');
  res.sheets.parvah.push(q.sheet);
  K = q.K;
  K.walk([N.SW, apron], { speed: 1.1 });
  if (K.now() > pmIn) C.warn.push(`the afternoon's incense ${(K.now() - pmIn).toFixed(1)} late`); else K.until(pmIn, { pose: 'stand', heading: 200 });
  K = C.start('gold', 0, res.heichal.pm[1], apron, 180);
  const upAt = lib - 0.05;
  K.walk([N.SW, [200.4, 302, Z], [203.4, 296, Z], [203.4, 279.5, Z], [207.5, 274.2, Z], [R.mid, R.foot - 1.2, Z], [R.mid, R.foot + 0.6, R.kevZ(R.foot + 0.6)], [R.mid, R.head - 0.8, R.kevZ(R.head - 0.8)], [R.mid, R.head + 0.7, P2.altar.ZT], P3.altar.pourAt], { speed: 1.25 });
  if (K.now() > upAt) C.warn.push(`the afternoon's wine ${(K.now() - upAt).toFixed(1)} late`); else K.until(upAt, { pose: 'stand', heading: 225 });
  goingHome(C, T('yk-going-home'));
  res.court = [T('yk-people') + 2, T('yk-going-home') + 3];
  // the goat's ramp stands from the morning until the goat has gone and the people with it ⚙
  res.ramp = [T('yk-people') + 2, T('yk-going-home') - 60];
  res.crowds = { bull: [T('yk-confession-1') - 8, T('yk-scapegoat') + 9], ramp: [T('yk-scapegoat') - 10, res.way.end + 6], east: [T('yk-signal') - 4, tw + 8], reading: [tr - 8, tr + 30] };
  return res;
}

/** in white, for the last time into the Holy of Holies: the pan and the ladle that stood there since the morning */
function panOut(C, K, t0, res) { return res.fetch(K, t0); }

/** in his own clothes, the people round him, out by the women's court, over the Mount and down through the Chuldah gate (Yoma 7:4) ⚙ way */
function goingHome(C, t0) {
  const way = (dy, dx) => [[392, 330.5 + dy, 6], [400, 330.5 + dy, 6], [407, 330.5 + dy, 0], [424 + dx, 329 + dy * 1.1, 0], [432 + dx, 306, 0], [424 + dx, 262 + dx, 0], [372, 246 + dx, 0], [337 + dx, 240 + dx, 0], [333 + dx, 224, 0], ...chuldahLine(333 + dx, false)];
  const E = C.start('elders', 0, t0 + 1.2, [386, 330.5, 6], 90, ['staff', null]);
  E.walk(way(0, 0), { speed: 0.85, pose: 'staff_walk' });
  for (let i = 0; i < 24; i++) {
    const row = Math.floor(i / 4), side = [-2.9, -1.4, 1.4, 2.9][i % 4], ahead = row < 2 ? 1 : 0, t = t0 + 1.2 + (ahead ? -0.05 - 0.05 * row : 0.03 + 0.055 * (row - 2)) + 0.012 * (i % 4);
    const woman = row >= 4 && i % 2 === 0, S = C.start(woman ? 'women' : 'people', woman ? (row - 4) * 2 + (i % 4) / 2 : i, t, [386, 330.5 + side * 0.9, 6], 90);
    S.walk(way(side, side * 0.7), { speed: 0.85 });
  }
}
