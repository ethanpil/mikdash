// The omer (Vayikra 23:9–14; Menachot 10; Rambam TuM 7). The field is out of sight: what is staged is what is done in the
// court, in the night after the first day of Pesach (brought, beaten, parched, cooled in the wind, ground, sifted) and on
// the 16th (oil and frankincense, the waving, the handful, the eating). docs/decisions/festivals.md.
import { festivalModule, CourtCrowd, datedFires } from '../festival/kit.js';
import { places, rampUp, rampDown } from '../g2/places.js';
import { Script, runScripts, FreeProps, clipMin, ahead } from '../g2/lib.js';
import { landing } from '../../../people/contents.js';
import { addFestivalPeople } from '../../../people/festival.js';
import { MILL, PIPE } from '../../../people/festival-clips.js';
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
const MILL_MAN = { p: [240.6, 332.6, Z], h: 225 };
const MILL_AT = ahead(MILL_MAN.p, MILL_MAN.h, -MILL.z, 0, Z);
const SIFT = [[237.7, 333.6, 185], [235.6, 331.2, 130], [238.2, 324.0, 340]].map(([x, y, h]) => ({ p: [x, y, Z], h, bowl: ahead([x, y, Z], h, 0.46, 0, Z) }));
const GRIND = 0.42, TURN = 0.3, SIEVES = 13;

function planBrought(e) {
  const men = [], items = [];
  BEAT.forEach((B, i) => {
    const S = Script.from(e + 0.5 + i * 0.12, [264, 329 + i * 1.7, EY], 270, 'reaper'), H = { props: ['kuppah:ears/0.95', null] };
    const at = ahead(B.heap, B.h, -0.62, 0, Z);
    S.walk([[250, 329.6 + i, EY], [241.4 - i * 0.3, 329.4 + i * 0.5, Z], at], { speed: 0.72, pose: 'carry_shoulder_walk', zExact: false, ...H }).exact();
    S.until(e + 6 + i * 0.35, { pose: 'carry', heading: B.h, sway: 4, seed: i, ...H });
    const tip = S.now(), land = [B.heap[0], B.heap[1], Z + 0.1];
    S.act(clipMin('tip_basket'), { pose: 'tip_basket', phase: [0, 1], heading: B.h, props: [landing('kuppah:ears/0.95>0', ...land), null] });
    items.push({ name: 'ears_heap', show: [tip + clipMin('tip_basket') * 0.52, e + 26.2], keys: [{ t: tip, X: B.heap[0], Y: B.heap[1], Z, h: i * 70 }] });
    S.until(e + 9.2 + i * 0.2, { pose: 'carry', heading: B.h, props: ['kuppah', null] });
    S.walk([[241.4, 328 + i * 0.7, Z], [250, 330 + i, EY], [264, 330 + i, EY]], { speed: 0.95, pose: 'carry_walk', zExact: false, props: ['kuppah', null] });
    men.push(S);
  });
  return { men, items };
}
function planPrepared(e, S) {
  const T = { beat: [e + 1, e + 11], fire: [e + 12, e + 24.2], wind: [e + 25, e + 35], mill: [e + 36.2, e + 58] };
  const w = (t0, p) => S16(t0, p, 0, 'worker'), men = [], items = [];
  const kneel = (s, t, h, pose, rate, t0, props) => s.until(t, { pose, heading: h, phase: (q) => phaseAt(q, t0, rate), ...(props ? { props } : {}) });
  // the three who beat it; afterwards two of them spread it out and all three sift
  BEAT.forEach((B, i) => {
    const s = w(e - 13 + i * 0.1, [234.6, 336 + i * 1.6, Z]).walkAt(T.beat[0] - 0.2 + i * 0.05, [B.p], { speed: 0.9, wait: { pose: 'stand', heading: 150, sway: 6, seed: i } });
    s.once('kneel', { phase: [0, 0.35], heading: B.h });
    kneel(s, T.beat[1] + i * 0.1, B.h, 'beat', 0.75, T.beat[0] + i * 0.17 / 60 * 3, ['reeds', null]);
    // the reeds lie by him before and after
    const rd = ahead(B.p, B.h, -0.5, 0.34, Z);
    items.push({ name: 'reeds', show: [e - 12, T.beat[0] + i * 0.05], keys: [{ t: e, X: rd[0], Y: rd[1], Z: Z + 0.05, h: B.h }] }, { name: 'reeds', show: [T.beat[1] + i * 0.1, T.fire[0] + 4], keys: [{ t: e, X: rd[0], Y: rd[1], Z: Z + 0.05, h: B.h }] });
    s.until(s.now() + 0.9, { pose: 'stand', heading: B.h });
    const q = SIFT[i], sv = ahead(q.p, q.h, 0.42, 0.34, Z);
    items.push({ name: 'sieve', show: [e - 12, T.mill[0] + 1.02], keys: [{ t: e, X: sv[0], Y: sv[1], Z: Z + 0.01, h: 0 }] });
    if (i < 2) {
      const a = SPREAD[i];
      s.walkAt(T.wind[0], [[a.p[0] + (i ? -0.8 : 1), a.p[1] + (i ? -0.6 : 0.8), Z], a.p], { speed: 0.8, wait: { pose: 'stand', face: PIPE_AT, sway: 8, seed: i } });
      kneel(s, T.wind[1], a.h, 'spread_grain', 0.3, T.wind[0]);
    }
    if (i === 2) s.walk([[234.9, 330.4, Z]], { speed: 0.8 });
    s.walkAt(T.mill[0] + 0.9, [q.p], { speed: 0.8, wait: { pose: 'stand', face: FLOOR, sway: 6, seed: i } });
    kneel(s, T.mill[1], q.h, 'sift', 0.7, T.mill[0], [landing('sieve:meal/0.5>0.4', q.bowl[0], q.bowl[1], Z + 0.2), null]);
    s.until(e + 60, { pose: 'stand', heading: q.h });
    men.push(s);
  });
  // he who turns the pipe over the fire, and then the mill
  const P = w(e - 13, [243.2, 336.5, Z]).walkAt(T.fire[0] - 1.1, [[241.8, 327.4, Z], PIPE_MAN.p], { speed: 0.8, wait: { pose: 'stand', heading: 230, sway: 8, seed: 4 } });
  kneel(P, T.fire[1], PIPE_MAN.h, 'turn_pipe', TURN, T.fire[0]);
  P.until(T.mill[0] - 0.8, { pose: 'stand', heading: 280, sway: 6, seed: 4 });
  P.walkAt(T.mill[0], [[242, 329, Z], MILL_MAN.p], { speed: 0.8 });
  kneel(P, T.mill[1], MILL_MAN.h, 'grind', GRIND, T.mill[0]);
  P.until(e + 60, { pose: 'stand', heading: MILL_MAN.h });
  men.push(P);
  // he who fills: the pipe from a bowl, the floor from the pipe's bowl, the mill by handfuls
  const F = w(e - 13, [238.4, 340.6, Z]), fill = ahead(PIPE_AT, 350, -0.62, 0, Z);
  const fillAt = [PIPE_AT[0], PIPE_AT[1], Z + 1.05];
  F.walkAt(T.fire[0] - 0.55, [[242.2, 331, Z], [fill[0] + 1.2, fill[1] + 0.2, Z], fill], { speed: 0.85, pose: 'carry_walk', props: ['mizrak_silver:barley/0.9', null], wait: { pose: 'stand', heading: 150, sway: 7, seed: 5, props: ['mizrak_silver:barley/0.9', null] } });
  F.once('pour_out', { heading: 350, props: [landing('mizrak_silver:barley/0.9>0', ...fillAt), null] });
  F.until(T.fire[1] + 0.1, { pose: 'stand', heading: 340, sway: 4, seed: 6, props: ['mizrak_silver', null] });
  const pour = ahead(FLOOR, 285, -0.8, 0, Z);
  F.walk([[fill[0] - 1.6, fill[1] - 0.6, Z], pour], { speed: 0.8, pose: 'carry_walk', props: ['mizrak_silver:barley/0.9', null] });
  F.once('pour_out', { heading: 285, props: [landing('mizrak_silver:barley/0.9>0', FLOOR[0], FLOOR[1], Z), null] });
  F.until(T.mill[0] - 0.8, { pose: 'stand', heading: 300, sway: 8, seed: 5, props: ['mizrak_silver', null] });
  const byMill = ahead(MILL_AT, 40, -0.72, 0, Z);
  F.walkAt(T.mill[0] - 0.05, [[238.4, 329.6, Z], byMill], { speed: 0.8, pose: 'carry_walk', props: ['mizrak_silver:barley/0.9', null] });
  for (let i = 0; i < SIEVES; i++) {
    const tk = T.mill[0] + 0.4 + i * 1.6;
    F.until(tk, { pose: 'stand', heading: 40, sway: 3, seed: i, props: [`mizrak_silver:barley/${(0.9 - i * 0.065).toFixed(2)}`, null] });
    F.once('pour_out', { heading: 40, props: [landing(`mizrak_silver:barley/${(0.9 - i * 0.065).toFixed(2)}>${(0.835 - i * 0.065).toFixed(2)}`, MILL_AT[0], MILL_AT[1], Z + 0.62), null] });
  }
  F.until(e + 60, { pose: 'stand', heading: 40, props: ['mizrak_silver', null] });
  men.push(F);
  // two with torches: the work is by night
  const torch = [[233.9, 333.6, 120], [243.4, 324.2, 300]].map(([x, y, h], i) => w(e - 14 + i * 0.1, [234.4, 340 - i * 2, Z]).walk([[x, y, Z]], { speed: 0.9, pose: 'torch_walk', props: ['torch', null] }).until(e + 60, { pose: 'torch', heading: h, sway: 5, seed: i, props: ['torch', null] }));
  const still = (name, a, b, p, h = 0, dz = 0) => items.push({ name, show: [a, b], keys: [{ t: a, X: p[0], Y: p[1], Z: p[2] + dz, h }] });
  still('abuv_stand', e - 12, e + 34, PIPE_AT, PIPE_MAN.h);
  still('barley_spread', T.wind[0] - 0.1, T.wind[1] + 0.8, FLOOR, 20);
  still('mill_base', e - 12, e + 60, MILL_AT, 0);
  SIFT.forEach((q) => still(`omer_vessel`, T.mill[0] - 0.4, e + 60, q.bowl, 0));
  // the finer sieves waiting beside the sifters
  for (let i = 0; i < SIEVES - 3; i++) still('sieve', e - 12, T.mill[0] + 2 + i * 1.8, [234.5 + (i % 2) * 1.05, 328.4, Z + (i >> 1) * 0.17], i * 40);
  return { T, men, torch, items };
}

// ---------------------------------------------------------------------------------------------- on the day
const WAVER = [238, 334.4, Z], WH = 285;
const CORNER = [203.2, 303.9, Z], EATERS = 10;
function planWave(e) {
  const V = (f, c = 'meal') => ({ props: [`omer_vessel:${c}/${f}`, null] });
  const W = S16(e - 1.2, [235.4, 318, Z], 0, 'waver').walk([[236.4, 327, Z], WAVER], { speed: 0.75, pose: 'carry_two_walk', ...V(0.62) });
  W.until(e + 6.95, { pose: 'carry_two', heading: WH, ...V(0.62) });
  W.until(e + 9.1, { pose: 'wave_pair', heading: WH, phase: (t) => phaseAt(t, e + 7, 0.16), ...V(0.7) });
  W.until(e + 10.6, { pose: 'carry_two', heading: WH, ...V(0.7) });
  // and to the south-west corner, round the altar by the south
  W.walkAt(e + 14.6, [[236.6, 322, Z], [236, 300, Z], [231, 272.4, Z], [206.6, 272.4, Z], [202.6, 280, Z], CORNER], { speed: 0.95, pose: 'carry_two_walk', ...V(0.7), wait: { pose: 'carry_two', heading: WH, ...V(0.7) } });
  const vat = ahead(WAVER, WH, 0.34, 0, Z + 2.25);
  const helper = (t0, start, h, prop, to, tPour, seed) => {
    const at = ahead(vat, h, -0.6, 0, Z), s = S16(t0, start, h, 'helper').walkAt(tPour - 0.3, [ahead(at, h, -0.9, 0.2, Z), at], { speed: 0.8, pose: 'carry_walk', props: [prop, null], wait: { pose: 'stand', heading: h, props: [prop, null] } });
    s.until(tPour, { pose: 'stand', heading: h, props: [prop, null] });
    s.once('pour_high', { heading: h, tempo: 0.8, props: [landing(to, vat[0], vat[1], vat[2]), null] });
    const left = to.split('>')[1] === '0' ? `${prop.split(':')[0]}:none` : prop.split('/')[0] + '/' + to.split('>')[1];
    s.until(tPour + 0.9, { pose: 'stand', heading: h, props: [left, null] });
    s.walk([ahead(at, h, -2.2, 0.9, Z)], { speed: 0.7, pose: 'walk', props: [left, null] });
    s.until(e + 11, { pose: 'stand', face: WAVER, sway: 6, seed, props: [left, null] }).walk([[start[0], start[1], Z]], { speed: 0.9, props: [left, null] });
    return s;
  };
  const A = helper(e - 0.6, [240.8, 322, Z], 345, 'kuz:oil/0.7', 'kuz:oil/0.7>0.1', e + 2.4, 1);
  const B = helper(e - 0.6, [234.4, 345, Z], 178, 'mizrak_silver:levonah/0.5', 'mizrak_silver:levonah/0.5>0', e + 4.5, 2);
  const C = S16(e - 0.8, [233.8, 322, Z], 20, 'looks-on').walk([[235, 331.4, Z]], { speed: 0.8 }).until(e + 10.8, { pose: 'stand', face: WAVER, sway: 5, seed: 3 }).walk([[234.4, 318, Z]], { speed: 0.9 });
  return { men: [W, A, B, C] };
}
function planHandful(e, P) {
  const V = 'omer_vessel:meal/0.7', K = S16(e - 0.9, [202.4, 279, Z], 0, 'waver');
  K.walk([[202.7, 292, Z], CORNER], { speed: 0.75, pose: 'carry_two_walk', props: [V, null] });
  K.until(e + 1.9, { pose: 'carry_two', heading: 25, props: [V, null] });
  const back = [CORNER[0] - 0.7, CORNER[1] - 3.4, Z];
  K.walk([back], { speed: 0.6, pose: 'carry_two_walk', props: [V, null] });
  K.once('kemitzah', { phase: [0, 0.85], tempo: 0.6, heading: 60, props: [null, V] });
  const opens = K.now() + clipMin('lay_handful') * 0.6;
  K.once('lay_handful', { heading: 60, props: [null, V] });         // into the vessel the other holds before him (Zevachim 6:1)
  const t1 = K.now(), tray = [back[0] + 1.9, back[1] - 0.2, Z];
  // his fellow holds the vessel it is put in, and carries it up: salted on the altar's top (Menachot 21b), then on the fire
  const L = S16(e - 0.6, [206, 279.4, Z], 330, 'second').walkAt(e + 1.9, [[204.6, 292, Z], [back[0] + 1.6, back[1] + 0.9, Z]], { speed: 0.8, props: ['mizrak_gold:none', null], wait: { pose: 'stand', heading: 330, props: ['mizrak_gold:none', null] } });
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
  // what is left: carried to the kohanim, and eaten in the court
  K.until(e + 6.6, { pose: 'carry_two', heading: 180, props: [V, null] });
  const tray0 = [199.6, 292.4, Z];
  K.walk([tray0], { speed: 0.7, pose: 'carry_two_walk', props: [V, null] }).until(e + 18, { pose: 'carry_two', heading: 180, props: [V, null] });
  const eaters = Array.from({ length: EATERS }, (_, i) => {
    const p = [197.4 + (i % 5) * 1.75 + (i > 4 ? 0.8 : 0), 288.6 - (i > 4 ? 2.6 : 0) - ((i % 5) - 2) ** 2 * -0.2, Z], c = [201, 291, Z];
    const S = S16(e + 5 + i * 0.07, [206 + (i % 3), 270 - (i % 2), Z], 300, 'eater').walk([[203.4, 275 + (i % 2), Z], p], { speed: 0.9 });
    S.until(e + 8 + i * 0.12, { pose: 'stand', face: c, sway: 9, seed: i });
    S.until(e + 16.6 + i * 0.05, { pose: 'eat', face: c, props: ['bread_piece', null] });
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
      plan: (k, ev, S) => { const P = planBrought(ev.t0); S.free.setPlan(P.items.map((q) => ({ ...q, show: [q.show[0], ev.t0 + 15] }))); return P; },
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
        const P = planPrepared(ev.t0, S), B = planBrought(ev.t0 - 15);
        S.free.setPlan([...P.items, ...B.items.map((q) => ({ ...q, show: [ev.t0, ev.t0 + 11.4] }))]);
        return P;
      },
      update({ ctx, sim, t, say }, m, S, ev) {
        const P = S.plan, T = P.T;
        runScripts(ctx, S.men, P.men, t, S.out, S.f); runScripts(ctx, S.torch, P.torch, t, S.out, S.f2);
        S.free.update(t);
        const H = S.held.begin();
        // the pipe goes round with his hand, the upper stone with both of the miller's
        if (m > -12 && m < 34) H.put(0, PIPE_AT[0], PIPE_AT[1], Z + PIPE.y / 0.48, PIPE_MAN.h, (t > T.fire[0] && t < T.fire[1] ? phaseAt(t, T.fire[0], TURN) : 0) * Math.PI * 2);
        const g = t > T.mill[0] && t < T.mill[1] ? phaseAt(t, T.mill[0], GRIND) : 0.1;
        if (m > -12) H.put(1, MILL_AT[0], MILL_AT[1], Z + 0.2 / 0.48, MILL_MAN.h + g * 360);
        H.end();
        const f = m > 10.4 && m < 26 ? Math.min(1, (m - 10.4) / 1.2, (26 - m) / 1.4) : 0;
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
        say('omer-wave', ev.t0 + 7.05, WAVER, TEXT.wave, { id: 'omer-w', dur: 9, range: 60 });
      },
    },
    'omer-handful': {
      lead: 0, lag: 1.5,
      init: ({ ctx, sim }) => ({ P: places(ctx), men: sim.pool({ name: 'omer-handful', role: 'kohen', count: 3, seed: 0x9641, importance: 3, scale: 1 }), eat: sim.pool({ name: 'omer-eaters', role: 'kohen', count: EATERS, seed: 0x9651, importance: 2, avnet: false }), out: {}, f: [], fe: [] }),
      plan: (k, ev, S) => planHandful(ev.t0, S.P),
      update({ ctx, t, say }, m, S, ev) {
        const P = S.plan;
        runScripts(ctx, S.men, P.men, t, S.out, S.f); runScripts(ctx, S.eat, P.eaters, t, S.out, S.fe);
        say('omer-handful', ev.t0 + 1, CORNER, TEXT.handful, { id: 'omer-h', dur: 8, range: 60 });
        say('omer-burn', P.cast - 0.1, [228, 321, 25], TEXT.burn, { id: 'omer-h', dur: 10, range: 80 });
        say('omer-eat', ev.t0 + 8.1, [201, 290, Z], TEXT.eat, { id: 'omer-h', dur: 7, range: 60 });
      },
    },
  },
});
