// The omer (Vayikra 23:9–14; Menachot 10; Rambam TuM 7). The field is out of sight: what is staged is what is done in the
// court, in the night after the first day of Pesach (brought, beaten, parched, cooled in the wind, ground, sifted) and on
// the 16th (oil and frankincense, the waving, the handful, the eating). docs/decisions/festivals.md.
import { festivalModule, CourtCrowd, datedFires } from '../festival/kit.js';
import { places, rampUp, rampDown } from '../g2/places.js';
import { Script, runScripts, FreeProps, clipMin, ahead } from '../g2/lib.js';
import { landing } from '../../../people/contents.js';
import { addFestivalPeople } from '../../../people/festival.js';
import { MILL, PIPE } from '../../../people/festival-clips.js';
import { restOf, standFor } from '../../lib/hands.js';
import { Held } from './held.js';

const Z = 16, EY = 13.5;
const TEXT = {
  in: { en: 'Three se\'ah of barley, cut an hour ago by three men with three sickles, come in three baskets (Menachot 10:1)', he: 'שָׁלֹשׁ סְאִין, בִּשְׁלֹשָׁה אֲנָשִׁים, בְּשָׁלֹשׁ קֻפּוֹת, בְּשָׁלֹשׁ מַגָּלוֹת' },
  beat: { en: 'They beat it with soft reeds and stalks, so as not to crush it (Menachot 10:4)', he: 'בְּקָנִים וּבְקֻלְחוֹת חוֹבְטִים אוֹתוֹ, כְּדֵי שֶׁלֹּא יִתְמָעֵךְ' },
  fire: { en: 'It turns over the fire in a pipe full of holes, so that the fire has hold of all of it (Menachot 10:4)', he: 'נְתָנוּהוּ לָאַבּוּב, וְאַבּוּב הָיָה מְנֻקָּב, כְּדֵי שֶׁיְּהֵא הָאוּר שׁוֹלֵט בְּכֻלּוֹ' },
  wind: { en: 'They spread it out in the court, and the wind blows over it (Menachot 10:4)', he: 'שְׁטָחוּהוּ בָעֲזָרָה, וְהָרוּחַ מְנַשֶּׁבֶת בּוֹ' },
  mill: { en: 'They grind it coarsely, and take out of it a tenth sifted through thirteen sieves (Menachot 10:4)', he: 'נְתָנוּהוּ לְרֵחַיִם שֶׁל גָּרוֹסוֹת, וְהוֹצִיאוּ מִמֶּנּוּ עִשָּׂרוֹן שֶׁהוּא מְנֻפֶּה בִּשְׁלֹשׁ עֶשְׂרֵה נָפָה' },
  oil: { en: 'He puts its oil and its frankincense on it (Menachot 10:4)', he: 'נָתַן שַׁמְנוֹ וּלְבוֹנָתוֹ' },
  wave: { en: 'He waves it: out and back, up and down (Menachot 10:4; 5:6)', he: 'מוֹלִיךְ וּמֵבִיא, מַעֲלֶה וּמוֹרִיד' },
  handful: { en: 'He brings it near at the corner of the altar and takes a handful (Menachot 10:4)', he: 'הִגִּישׁ וְקָמַץ' },
  burn: { en: 'The handful is salted and burned on the altar. From now on the new grain may be eaten (Menachot 10:4–5)', he: 'וּמָלַח וְהִקְטִיר… מִשֶּׁקָּרַב הָעֹמֶר, הֻתַּר הֶחָדָשׁ' },
  eat: { en: 'What is left is eaten by the kohanim (Menachot 10:4)', he: 'וְהַשְּׁאָר נֶאֱכָל לַכֹּהֲנִים' },
};
const S16 = (t0, p, h, name) => Script.from(t0, p, h, name).exact();
const phaseAt = (t, t0, rate) => { const p = (t - t0) * 60 * rate; return p - Math.floor(p); };

// ---------------------------------------------------------------------------------------------- in the night
// the place of the work, between the altar and the duchan ⚙: three heaps to beat, the fire, the open floor, the mill, the sifters
const HEAP = [[238.6, 331.2], [240.7, 330.0], [237.0, 329.6]];
const BEAT = HEAP.map(([x, y], i) => { const h = [205, 262, 120][i]; return { h, p: ahead([x, y, Z], h, -0.66, 0, Z), heap: [x, y, Z] }; });
const PIPE_MAN = { p: [240.9, 325.6, Z], h: 262 };        // (seen from the north, his face to the fire)
const PIPE_AT = ahead(PIPE_MAN.p, PIPE_MAN.h, -PIPE.z, PIPE.x - 0.36, Z);
const FLOOR = [236.9, 326.4, Z];
const SPREAD = [{ p: ahead(FLOOR, 200, -0.86, 0, Z), h: 200 }, { p: ahead(FLOOR, 330, -0.86, 0, Z), h: 330 }];
const MILL_MAN = { p: [242.3, 333.7, Z], h: 225 };
const MILL_AT = ahead(MILL_MAN.p, MILL_MAN.h, -MILL.z, 0, Z);
const SIFT = [[237.7, 333.6, 185], [235.6, 331.2, 130], [238.2, 324.0, 340]].map(([x, y, h]) => ({ p: [x, y, Z], h, bowl: ahead([x, y, Z], h, 0.46, 0, Z) }));
const GRIND = 0.42, TURN = 0.3, SIEVES = 13;
/** where they come in from and go back to: the northern side of the court */
const north = (i) => [237.6 + (i % 5) * 1.3, 391 - (i % 2), Z], VIA = [240, 346, Z];
const PIPE_HALF = 0.21;                          // m: from the pipe's middle to its mouth
const DN = 0.045, UP = 0.035, BEND = 0.55;
/** bends to a thing on the floor before him → the minute it changes places */
function bend(s, h, before, after, pose = 'reach_down') {
  s.act(DN, { pose, phase: [0, BEND], heading: h, ...(before ? { props: [before, null] } : {}) });
  const t = s.now();
  s.act(UP, { pose, phase: [BEND, 1], heading: h, ...(after ? { props: [after, null] } : {}) });
  return t;
}
/** the sieves, each finer than the last: four piles, and four for those that are done with ⚙ */
const pile = (k, y) => [233.4 + (k % 4) * 1.05, y, Z + 0.02 + (k >> 2) * 0.17];

function planBrought(e) {
  const men = [], items = [];
  // one after another: each comes in, tips his basket out on the floor and goes
  BEAT.forEach((B, i) => {
    const S = Script.from(e + [0.95, 3.2, 5.45][i], [264, 329 + i * 1.7, EY], 270, 'reaper'), H = { props: ['kuppah:ears/0.95', null] };
    const at = ahead(B.heap, B.h, -0.62, 0, Z), c = clipMin('tip_basket');
    S.walk([[250, 329.6 + i, EY], [241.4 - i * 0.3, 329.4 + i * 0.5, Z], at], { speed: 0.72, pose: 'carry_shoulder_walk', zExact: false, ...H }).exact();
    S.act(0.05, { pose: 'carry', heading: B.h, ...H });
    const tip = S.now(), t = tip + c * 0.52;
    S.act(c, { pose: 'tip_basket', phase: [0, 1], heading: B.h, props: [landing('kuppah:ears/0.95>0', B.heap[0], B.heap[1], Z + 0.1), null] });
    [[0, 0], [0.3, 0.12], [-0.12, -0.3]].forEach(([x, y], k) => items.push({ name: 'ears_heap', show: [t, e + 15], keys: [{ t: tip, X: B.heap[0] + x, Y: B.heap[1] + y, Z: Z - 0.16, h: i * 70 + k * 130 }, { t, X: B.heap[0] + x, Y: B.heap[1] + y, Z, h: i * 70 + k * 130, lerp: true, dur: c * 0.2 }] }));
    S.act(0.06, { pose: 'carry', heading: B.h, props: ['kuppah', null] });
    S.walk([[241.4, 328 + i * 0.7, Z], [250, 330 + i, EY], [264, 330 + i, EY]], { speed: 0.95, pose: 'carry_walk', zExact: false, props: ['kuppah', null] });
    men.push(S);
  });
  return { men, items };
}
function planPrepared(e) {
  const T = { beat: [e + 1, e + 10.2], fire: [e + 12, e + 24.2], wind: [e + 25.2, e + 34.6], mill: [e + 36.2, e + 58] };
  const w = (t0, p) => S16(t0, p, 180, 'worker'), men = [], items = [];
  const kneel = (s, t, h, pose, rate, t0, props) => s.until(t, { pose, heading: h, phase: (q) => phaseAt(q, t0, rate), ...(props ? { props } : {}) });
  const key = (t, p, z, h = 0, dur = 0) => ({ t, X: p[0], Y: p[1], Z: z, h, ...(dur ? { lerp: true, dur } : {}) });
  const still = (name, a, b, p, h = 0) => items.push({ name, show: [a, b], keys: [key(a, p, p[2], h)] });
  /** grain that comes up out of what is beaten or poured, and goes again as it is taken up */
  const grain = (name, p, h, up, dUp, down, dDown) => items.push({ name, show: [up, down + dDown], keys: [key(up, p, Z - 0.1, h), key(up, p, Z, h, dUp), key(down, p, Z - 0.1, h, dDown)] });
  const home = (s, i) => s.walk([VIA, north(i)], { speed: 0.95 });

  // the three who beat it; two of them spread it out, and all three sift
  const heapTaken = [];
  BEAT.forEach((B, i) => {
    const s = w(e - 0.4 + i * 0.05, north(i)).walkAt(T.beat[0] - 0.14 + i * 0.05, [[VIA[0] - i, VIA[1], Z], B.p], { speed: 0.95, wait: { pose: 'stand', heading: 180, sway: 6, seed: i } });
    // his reeds lie by him before and after
    const hr = B.h + 100, rd = restOf('reeds', B.p, hr, Z);
    s.act(0.05, { pose: 'stand', heading: hr });
    const t0 = bend(s, hr, null, 'reeds');
    s.once('kneel', { phase: [0, 0.35], heading: B.h, props: ['reeds', null] });
    kneel(s, T.beat[1] + i * 0.05, B.h, 'beat', 0.75, T.beat[0] + i * 0.009, ['reeds', null]);
    s.act(0.03, { pose: 'hold_up', heading: B.h, props: ['reeds', null] });
    const t1 = bend(s, hr, 'reeds', null);
    still('reeds', e - 0.5, t0, [rd.at[0], rd.at[1], Z + 0.05], hr); still('reeds', t1, e + 60, [rd.at[0], rd.at[1], Z + 0.05], hr);
    // what comes out of the ears lies under them; he sweeps it together with his hands
    s.once('kneel', { phase: [0, 0.35], heading: B.h });
    const g = s.now(); kneel(s, g + 0.25, B.h, 'spread_grain', 0.3, g);
    s.act(0.05, { pose: 'stand', heading: B.h });
    heapTaken.push(e + 10.95 + i * 0.16);
    if (i < 2) {
      const a = SPREAD[i];
      s.walkAt(T.wind[0], [[a.p[0] + (i ? -0.8 : 1), a.p[1] + (i ? -0.6 : 0.8), Z], a.p], { speed: 0.8, wait: { pose: 'stand', face: PIPE_AT, sway: 8, seed: i } });
      kneel(s, T.wind[1] + 0.5, a.h, 'spread_grain', 0.3, T.wind[0]);      // … and draw it together again
      s.act(0.05, { pose: 'stand', heading: a.h });
    } else s.walk([[234.9, 330.4, Z]], { speed: 0.8 });
    men.push(s);
  });
  // he who turns the pipe over the fire, and then the mill
  const P = w(e + 9.6, north(3)).walkAt(T.fire[0] - 0.12, [VIA, [242.6, 330, Z], [241.8, 327.4, Z], PIPE_MAN.p], { speed: 0.9, wait: { pose: 'stand', heading: 180, sway: 8, seed: 4 } });
  kneel(P, T.fire[1], PIPE_MAN.h, 'turn_pipe', TURN, T.fire[0]);
  P.until(T.mill[0] - 0.4, { pose: 'stand', face: FLOOR, sway: 6, seed: 4 });
  P.walkAt(T.mill[0], [[242, 329, Z], MILL_MAN.p], { speed: 0.8 });
  kneel(P, T.mill[1], MILL_MAN.h, 'grind', GRIND, T.mill[0]);
  home(P, 3); men.push(P);

  // he with the bowl: takes the grain up from the three heaps, fills the pipe, takes it from the pipe's mouth, pours it out
  // on the floor, takes it up from there, and fills the mill by handfuls
  const B0 = 'mizrak_silver:none', full = (a) => `mizrak_silver:barley/${a.toFixed(2)}`;
  const F = w(e + 9.8, north(4)), fill = ahead(PIPE_AT, 350, -0.62, 0, Z), fillAt = [PIPE_AT[0], PIPE_AT[1], Z + 1.05];
  let had = B0;
  BEAT.forEach((B, i) => {
    const h = B.h + 180, st = standFor('mizrak_silver', B.heap, h, Z);
    F.walkAt(heapTaken[i] - DN, i ? [st] : [VIA, st], { speed: 0.95, pose: 'carry_walk', props: [had, null], wait: { pose: 'stand', heading: 180, props: [had, null] } });
    const now = full(0.3 * (i + 1)), t = bend(F, h, had, now);
    had = now;
    grain('barley_heap', B.heap, i * 50, T.beat[0] + 1, T.beat[1] - T.beat[0] - 1, t - 0.02, 0.03);
  });
  F.walkAt(T.fire[0] - 0.3, [[242.2, 331, Z], [fill[0] + 1.2, fill[1] + 0.2, Z], fill], { speed: 0.95, pose: 'carry_walk', props: [had, null], wait: { pose: 'stand', heading: 150, props: [had, null] } });
  F.once('pour_out', { heading: 350, props: [landing('mizrak_silver:barley/0.90>0', ...fillAt), null] });
  const mouth = ahead(PIPE_MAN.p, PIPE_MAN.h, -PIPE.z, PIPE.x - 0.36 - PIPE_HALF, Z), low = ahead(mouth, 352, -0.47, -0.11, Z);
  F.until(T.fire[1] - 0.3, { pose: 'stand', heading: 340, sway: 4, seed: 6, props: [B0, null] });
  F.walkAt(T.fire[1], [low], { speed: 0.6, pose: 'carry_walk', props: [B0, null], wait: { pose: 'stand', heading: 340, props: [B0, null] } });
  F.act(0.3, { pose: 'receive', phase: [0, 1], heading: 352, props: [landing('mizrak_silver:barley/0>0.90', mouth[0], mouth[1], Z + PIPE.y / 0.48), null] });
  const pour = ahead(FLOOR, 285, -0.8, 0, Z);
  F.walk([[low[0] - 1.6, low[1] - 0.6, Z], pour], { speed: 0.9, pose: 'carry_walk', props: [full(0.9), null] });
  const out = F.now();
  F.once('pour_out', { heading: 285, props: [landing('mizrak_silver:barley/0.90>0', FLOOR[0], FLOOR[1], Z), null] });
  grain('barley_spread', FLOOR, 20, out + clipMin('pour_out') * 0.4, 0.12, T.wind[1], 0.5);
  F.until(T.wind[1] + 0.45, { pose: 'stand', heading: 300, sway: 8, seed: 5, props: [B0, null] });
  F.walkAt(T.wind[1] + 0.62, [standFor('mizrak_silver', FLOOR, 285, Z)], { speed: 0.6, pose: 'carry_walk', props: [B0, null], wait: { pose: 'stand', heading: 290, props: [B0, null] } });
  grain('barley_heap', FLOOR, 20, T.wind[1] + 0.1, 0.4, bend(F, 285, B0, full(0.9)) - 0.02, 0.03);
  const byMill = ahead(MILL_AT, 340, -0.72, 0, Z);
  F.walkAt(T.mill[0] - 0.05, [[238.4, 329.6, Z], byMill], { speed: 0.8, pose: 'carry_walk', props: [full(0.9), null], wait: { pose: 'stand', heading: 340, props: [full(0.9), null] } });
  for (let i = 0; i < SIEVES; i++) {
    const tk = T.mill[0] + 0.4 + i * 1.6, a = 0.9 - i * 0.065;
    F.until(tk, { pose: 'stand', heading: 340, sway: 3, seed: i, props: [full(a), null] });
    F.once('pour_out', { heading: 340, props: [landing(`${full(a)}>${(a - 0.065).toFixed(2)}`, MILL_AT[0], MILL_AT[1], Z + 0.62), null] });
  }
  F.until(T.mill[1], { pose: 'stand', heading: 340, props: ['mizrak_silver:barley/0.05', null] });
  F.walk([VIA, north(4)], { speed: 0.95, props: ['mizrak_silver:barley/0.05', null] }); men.push(F);

  // the thirteen sieves: each man takes the next one from the piles, meal from the mill, sifts it into the vessel before
  // him, and lays the sieve with those that are done with
  const YES = 328.4, DONE = 325.4, atMill = standFor('sieve', MILL_AT, 90, Z), given = [0, 0, 0];
  SIFT.forEach((q, i) => still('omer_vessel:none', T.mill[0] - 0.4, T.mill[0] + 1.2 + i * 1.4 + 3.2, q.bowl));
  for (let k = 0; k < SIEVES; k++) {
    const i = k % 3, s = men[i], q = SIFT[i], a = T.mill[0] + 0.9 + k * 1.37, up = pile(SIEVES - 1 - k, YES), dn = pile(k, DONE), N = ['sieve:none', null], M = ['sieve:meal/0.5', null];
    const t0 = (s.walkAt(a, [standFor('sieve', up, 0, Z)], { speed: 0.9, wait: { pose: 'stand', face: MILL_AT, sway: 6, seed: i } }), s.act(0.035, { pose: 'stand', heading: 0 }), bend(s, 0, null, N[0]));
    s.walk([atMill], { speed: 0.9, pose: 'carry_walk', props: N });
    bend(s, 90, N[0], M[0], 'reach_down_10');      // (under the stone's lip, over its base)
    s.walk([q.p], { speed: 0.9, pose: 'carry_walk', props: M });
    s.once('kneel', { phase: [0, 0.35], heading: q.h, props: M });
    const g = s.now(), end = Math.min(a + 3.35, T.mill[1] + 0.3);
    for (let c = 0; c < 6; c++) kneel(s, g + ((end - g) * (c + 1)) / 6, q.h, 'sift', 0.7, g, [`sieve:meal/${(0.5 - 0.09 * c).toFixed(2)}`, null]);
    s.walk([standFor('sieve', dn, 180, Z)], { speed: 0.9, pose: 'carry_walk', props: N });
    s.act(0.03, { pose: 'carry', heading: 180, props: N });
    const t1 = bend(s, 180, N[0], null);
    still('sieve:none', e - 0.5, t0, up, k * 40); still('sieve:none', t1, e + 60, dn, k * 40);
    given[i]++;
    still(`omer_vessel:meal/${(0.17 * given[i]).toFixed(2)}`, end, k + 3 < SIEVES ? Math.min(a + 3 * 1.37 + 3.35, T.mill[1] + 0.3) : e + 60, q.bowl);
  }
  for (let i = 0; i < 3; i++) home(men[i], i);
  // two with torches: the work is by night. One of them lights the fire
  const FIRE = T.fire[0] - 1.4, TC = { props: ['torch', null] };
  const torch = [[233.9, 335.4, 120], [242.9, 324.2, 300]].map(([x, y, h], i) => {
    const s = w(e - 14.4 + i * 0.1, north(i)).walk([VIA, [x, y, Z]], { speed: 0.9, pose: 'torch_walk', ...TC });
    if (i) {
      s.walkAt(FIRE - 0.05, [ahead(PIPE_AT, 300, -0.75, 0, Z)], { speed: 0.6, pose: 'torch_walk', ...TC, wait: { pose: 'torch', heading: h, sway: 5, seed: i, ...TC } });
      s.once('light_low', { heading: 300, ...TC });
      s.walk([[x, y, Z]], { speed: 0.6, pose: 'torch_walk', ...TC });
    }
    return s.until(T.mill[1] + 0.4, { pose: 'torch', heading: h, sway: 5, seed: i, ...TC }).walk([VIA, north(i)], { speed: 0.9, pose: 'torch_walk', ...TC });
  });
  still('abuv_stand', e - 0.5, e + 60, PIPE_AT, PIPE_MAN.h);
  still('mill_base', e - 0.5, e + 60, MILL_AT);
  return { T, men, torch, items, fire: FIRE + clipMin('light_low') * 0.42 };
}
/** the ears beaten down to straw, which stays on the floor */
const beaten = (it, e, T) => { const k = it.keys[1]; return { name: it.name, show: [e, e + 60], keys: [{ ...k, t: e, lerp: false }, { ...k, t: T.beat[0], Z: Z - 0.13, lerp: true, dur: T.beat[1] - T.beat[0] }] }; };

// ---------------------------------------------------------------------------------------------- on the day
const WAVER = [238, 334.4, Z], WH = 285;
const CORNER = [203.2, 303.9, Z], EATERS = 10;
function planWave(e) {
  const V = (f, c = 'meal') => ({ props: [`omer_vessel:${c}/${f}`, null] });
  const W = S16(e - 1.2, [235.4, 318, Z], 0, 'waver').walk([[236.4, 327, Z], WAVER], { speed: 0.75, pose: 'carry_two_walk', ...V(0.62) });
  W.until(e + 4.45, { pose: 'carry_two', heading: WH, ...V(0.62) });
  W.until(e + 4.5 + 5 / 0.16 / 60, { pose: 'wave_pair', heading: WH, phase: (t) => phaseAt(t, e + 4.5, 0.16), ...V(0.7) });
  W.act(0.15, { pose: 'carry_two', heading: WH, ...V(0.7) });
  // and to the south-west corner, round the altar by the south
  W.walk([[236.6, 322, Z], [236, 300, Z], [231, 272.4, Z], [206.6, 272.4, Z], [202.6, 280, Z], CORNER], { speed: 0.95, pose: 'carry_two_walk', ...V(0.7) });
  W.until(e + 7.1, { pose: 'carry_two', heading: 25, ...V(0.7) });          // (the next event takes him on from here)
  const vat = ahead(WAVER, WH, 0.34, 0, Z + 2.25);
  const helper = (t0, start, h, prop, to, tPour, seed) => {
    const at = ahead(vat, h, -0.6, 0, Z), s = S16(t0, start, h, 'helper').walkAt(tPour - 0.3, [ahead(at, h, -0.9, 0.2, Z), at], { speed: 0.8, pose: 'carry_walk', props: [prop, null], wait: { pose: 'stand', heading: h, props: [prop, null] } });
    s.until(tPour, { pose: 'stand', heading: h, props: [prop, null] });
    s.once('pour_into', { heading: h, tempo: 0.8, props: [landing(to, vat[0], vat[1], vat[2]), null] });
    const left = to.split('>')[1] === '0' ? `${prop.split(':')[0]}:none` : prop.split('/')[0] + '/' + to.split('>')[1];
    s.until(tPour + 0.9, { pose: 'stand', heading: h, props: [left, null] });
    s.walk([ahead(at, h, -2.2, 0.9, Z)], { speed: 0.7, pose: 'walk', props: [left, null] });
    s.until(e + 5.6, { pose: 'stand', face: WAVER, sway: 6, seed, props: [left, null] }).walk([[start[0], start[1], Z]], { speed: 0.9, props: [left, null] });
    return s;
  };
  const A = helper(e - 0.6, [240.8, 322, Z], 345, 'kuz:oil/0.7', 'kuz:oil/0.7>0.1', e + 2.4, 1);
  const B = helper(e - 0.6, [234.4, 345, Z], 178, 'mizrak_silver:levonah/0.5', 'mizrak_silver:levonah/0.5>0', e + 3.3, 2);
  const C = S16(e - 0.8, [233.8, 322, Z], 20, 'looks-on').walk([[235, 331.4, Z]], { speed: 0.8 }).until(e + 5.7, { pose: 'stand', face: WAVER, sway: 5, seed: 3 }).walk([[234.4, 318, Z]], { speed: 0.9 });
  return { men: [W, A, B, C] };
}
function planHandful(e, P) {
  const V = 'omer_vessel:meal/0.7', K = S16(e, CORNER, 25, 'waver');
  K.until(e + 0.6, { pose: 'carry_two', heading: 25, props: [V, null] });
  const back = [CORNER[0] - 0.7, CORNER[1] - 3.4, Z];
  K.walk([back], { speed: 0.6, pose: 'carry_two_walk', props: [V, null] });
  K.once('take_handful', { tempo: 0.6, heading: 60, props: [V, null] });
  const opens = K.now() + clipMin('lay_handful') * 0.6;
  K.once('lay_handful', { heading: 60, props: [V, null] });         // into the vessel the other holds before him (Zevachim 6:1)
  const t1 = K.now(), tray = [back[0] + 1.9, back[1] - 0.2, Z];
  // his fellow holds the vessel it is put in, and carries it up: salted on the altar's top (Menachot 21b), then on the fire
  const L = S16(e - 0.6, [206, 279.4, Z], 330, 'second').walkAt(e + 0.6, [[204.6, 292, Z], [back[0] + 1.6, back[1] + 0.9, Z]], { speed: 0.8, props: ['mizrak_gold:none', null], wait: { pose: 'stand', heading: 330, props: ['mizrak_gold:none', null] } });
  L.until(opens, { pose: 'stand', face: back, props: ['mizrak_gold:none', null] });
  L.until(t1 + 0.02, { pose: 'stand', face: back, props: ['mizrak_gold:meal/0.3', null] });
  void tray;
  const H = 'mizrak_gold:meal/0.3', R = P.ramp, top = [P.altar.greatFace[0], 320.6, P.altar.ZT];
  L.walk([[205, 281, Z], [208, 272.8, Z], [R.east, 273, Z], ...rampUp(P), [P.altar.wk.E, P.altar.wk.S + 0.4, P.altar.ZT], top], { speed: 1.25, pose: 'walk', props: [H, null] });
  const st = L.now();
  L.until(st + 0.5, { pose: 'stand', heading: 200, props: [H, null] });
  const fire = [P.altar.great.max[0] - 1.2, 320.6, P.altar.ZT + 1.6];
  L.once('throw', { heading: 270, props: [landing('mizrak_gold:meal/0.3>0', ...fire), null] });
  const cast = L.now();
  L.until(cast + 0.5, { pose: 'stand', heading: 270, props: ['mizrak_gold:none', null] });
  L.walk([[P.altar.wk.E, P.altar.wk.S + 1, P.altar.ZT], [R.west, R.head + 0.8, P.altar.ZT], ...rampDown(P)], { speed: 1.05, props: ['mizrak_gold:none', null] }).walk([[206, 268, Z]], { speed: 0.9, props: ['mizrak_gold:none', null] });
  // the one with the salt, waiting on the top
  const N = S16(e - 0.5, [R.east, 280, R.kevZ(280)], 0, 'salt').walk([...rampUp(P).slice(1), [P.altar.wk.E, P.altar.wk.S + 0.6, P.altar.ZT], [top[0], top[1] - 1.5, top[2]]], { speed: 0.8, props: [null, 'salt'], zExact: true });
  N.until(st + 0.08, { pose: 'stand', heading: 340, sway: 4, props: [null, 'salt'] });
  N.act(0.3, { pose: 'salt', face: top, props: [null, 'salt'] }).until(cast + 0.8, { pose: 'stand', heading: 330, props: [null, 'salt'] });
  N.walk([[P.altar.wk.E, P.altar.wk.S + 0.8, P.altar.ZT], [R.west, R.head + 0.8, P.altar.ZT], ...rampDown(P)], { speed: 0.95, props: [null, 'salt'] });
  // what is left is taken away and baked (out of sight ⚙), and the kohanim eat it in the court
  K.act(0.2, { pose: 'carry_two', heading: 60, props: [V, null] });
  K.walk([[202.7, 290, Z], [203.4, 275, Z], [206, 268.6, Z]], { speed: 0.85, pose: 'carry_two_walk', props: [V, null] });
  const eaters = Array.from({ length: EATERS }, (_, i) => {
    const p = [197.4 + (i % 5) * 1.75 + (i > 4 ? 0.8 : 0), 288.6 - (i > 4 ? 2.6 : 0) - ((i % 5) - 2) ** 2 * -0.2, Z], c = [201, 291, Z];
    const S = S16(e + 4.4 + i * 0.07, [206 + (i % 3), 270 - (i % 2), Z], 300, 'eater').walk([[203.4, 275 + (i % 2), Z], p], { speed: 0.9, props: ['matzah_piece', null] });
    S.until(e + 5.5 + i * 0.05, { pose: 'stand', face: c, sway: 9, seed: i, props: ['matzah_piece', null] });
    S.until(e + 11.3 + i * 0.05, { pose: 'eat', face: c, props: ['matzah_piece', null] });
    S.act(0.035, { pose: 'eat', phase: [0, 0.42], face: c, props: ['matzah_piece', null] }).act(0.048, { pose: 'eat', phase: [0.42, 1], face: c });      // (the last of it)
    S.walk([[204, 274, Z], [207 + (i % 3), 268.8, Z]], { speed: 0.9 });
    return S;
  });
  return { men: [K, L, N], eaters, cast, t1 };
}

export default festivalModule({
  importance: 3,
  bounds: [[195, 264, 13], [262, 345, 28]],
  init: ({ ctx }) => { addFestivalPeople(ctx); return {}; },
  parts: {
    'omer-brought': {
      lead: 0, lag: 0,
      init: ({ ctx, sim }) => ({ free: new FreeProps(ctx), men: sim.pool({ name: 'omer-reapers', role: 'israelite', count: 3, seed: 0x9601, importance: 3, scale: 1 }), kin: new CourtCrowd(sim, { min: [246.4, 322], max: [252, 339], z: EY, heading: 270 }, { count: 20, roles: { israelite: 5, elder: 1 }, seed: 91, room: false }), out: {}, f: [] }),
      plan: (k, ev, S) => { const P = planBrought(ev.t0); S.free.setPlan(P.items); return P; },
      update({ ctx, t, say }, m, S, ev) {
        runScripts(ctx, S.men, S.plan.men, t, S.out, S.f); S.free.update(t);
        if (m > 4) S.kin.show('stand');
        say('omer-in', ev.t0 + 1.4, [246, 330, EY], TEXT.in, { id: 'omer', dur: 9, range: 60 });
      },
      hide: (k, S) => S.free.hideAll(),
    },
    'omer-prepared': {
      lead: 15, lag: 0,
      init: ({ ctx, sim }) => ({
        men: sim.pool({ name: 'omer-workers', role: 'kohen', count: 5, seed: 0x9611, importance: 3, avnet: false, scale: 1 }),
        torch: sim.pool({ name: 'omer-torches', role: 'kohen', count: 2, seed: 0x9621, importance: 3, avnet: false, prop: 'torch' }),
        free: new FreeProps(ctx), held: new Held(ctx, ['abuv', 'mill_top']), out: {}, f: [], f2: [],
        fires: datedFires(ctx, [{ id: 'omer.fire', kind: 'hearth', pos: [PIPE_AT[0], PIPE_AT[1], Z + 0.1], size: 0.5 }]),
      }),
      plan: (k, ev, S) => {
        const P = planPrepared(ev.t0), B = planBrought(ev.t0 - 15);
        S.free.setPlan([...P.items, ...B.items.map((q) => beaten(q, ev.t0, P.T))]);
        return P;
      },
      update({ ctx, sim, t, say }, m, S, ev) {
        const P = S.plan, T = P.T;
        runScripts(ctx, S.men, P.men, t, S.out, S.f); runScripts(ctx, S.torch, P.torch, t, S.out, S.f2);
        S.free.update(t);
        const H = S.held.begin();
        // the pipe goes round with his hand, the upper stone with both of the miller's
        if (m > -0.5) H.put(0, PIPE_AT[0], PIPE_AT[1], Z + PIPE.y / 0.48, PIPE_MAN.h, (t > T.fire[0] && t < T.fire[1] ? phaseAt(t, T.fire[0], TURN) : 0) * Math.PI * 2);
        const g = t > T.mill[0] && t < T.mill[1] ? phaseAt(t, T.mill[0], GRIND) : 0.1;
        if (m > -0.5) H.put(1, MILL_AT[0], MILL_AT[1], Z + 0.2 / 0.48, MILL_MAN.h + g * 360);
        H.end();
        const f = t > P.fire && m < 26 ? Math.min(1, 0.25 + (t - P.fire) / 0.6, (26 - m) / 1.4) : 0;
        S.fires.show(f > 0); if (f > 0) sim.fireWant('omer.fire', 0.8 * f);
        const at = [238.6, 330, Z];
        say('omer-beat', T.beat[0] + 0.1, at, TEXT.beat, { id: 'omer', dur: 9, range: 60 });
        say('omer-fire', T.fire[0] + 0.1, at, TEXT.fire, { id: 'omer', dur: 10, range: 60 });
        say('omer-wind', T.wind[0], at, TEXT.wind, { id: 'omer', dur: 8, range: 60 });
        say('omer-mill', T.mill[0] + 0.1, at, TEXT.mill, { id: 'omer', dur: 11, range: 60 });
      },
      hide: (k, S) => { S.free.hideAll(); S.held.hide(); S.fires.show(false); },
    },
    'omer-waving': {
      lead: 1, lag: 0,
      init: ({ sim }) => ({ men: sim.pool({ name: 'omer-wavers', role: 'kohen', count: 4, seed: 0x9631, importance: 3, scale: 1 }), out: {}, f: [],
        people: [new CourtCrowd(sim, 'israelNorth', { count: 34, seed: 92 }), new CourtCrowd(sim, 'israelSouth', { count: 26, seed: 93 })] }),
      plan: (k, ev) => planWave(ev.t0),
      update({ ctx, t, say }, m, S, ev) {
        for (const c of S.people) c.show('stand');
        runScripts(ctx, S.men, S.plan.men, t, S.out, S.f);
        say('omer-oil', ev.t0 + 1.9, WAVER, TEXT.oil, { id: 'omer-w', dur: 8, range: 60 });
        say('omer-wave', ev.t0 + 4.55, WAVER, TEXT.wave, { id: 'omer-w', dur: 9, range: 60 });
      },
    },
    'omer-handful': {
      lead: 0, lag: 1.5,
      init: ({ ctx, sim }) => ({ P: places(ctx), men: sim.pool({ name: 'omer-handful', role: 'kohen', count: 3, seed: 0x9631, importance: 3, scale: 1 }), eat: sim.pool({ name: 'omer-eaters', role: 'kohen', count: EATERS, seed: 0x9651, importance: 2, avnet: false }), out: {}, f: [], fe: [] }),
      plan: (k, ev, S) => planHandful(ev.t0, S.P),
      update({ ctx, t, say }, m, S, ev) {
        const P = S.plan;
        runScripts(ctx, S.men, P.men, t, S.out, S.f); runScripts(ctx, S.eat, P.eaters, t, S.out, S.fe);
        say('omer-handful', ev.t0 + 0.3, CORNER, TEXT.handful, { id: 'omer-h', dur: 8, range: 60 });
        say('omer-burn', P.cast - 0.1, [228, 321, 25], TEXT.burn, { id: 'omer-h', dur: 10, range: 80 });
        say('omer-eat', ev.t0 + 5.6, [201, 290, Z], TEXT.eat, { id: 'omer-h', dur: 7, range: 60 });
      },
    },
  },
});
