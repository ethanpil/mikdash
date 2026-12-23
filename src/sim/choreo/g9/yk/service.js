// The service of the day (Vayikra 16; Yoma 3:8–6:7; Rambam Avodat Yom HaKippurim 4:1–2): the High Priest in white linen, from the
// first confession over his bull until its parts are set aside. T(id) = the minute an event begins
// (data/schedule-festivals.js); the actions fall on the minutes FESTIVAL_ACTIONS promises. ⚙ = staging.
import { Script, Z, ZH, S1, WALK, M, headingOf, once, reach, give, across, facing, loopOf, rampWay, slaughter, pourBase, bringIn, korbanWay, restOf, standFor, landing, ahead, clipMin, altarCorner, PROST, fallDown } from './stage.js';
import { upSteps, intoKodesh, outOfKodesh } from '../../g3/places.js';
import { markItems, thrown } from '../../g2/blood.js';
import { landMin } from '../../g2/lib.js';
import { RELEASE } from '../../../../people/contents.js';

export const BULL = [189, 347, Z];                         // between the Ulam and the altar, north of the steps ⚙
export const GOATS = { name: [239.6, 343.8, Z], away: [239.6, 346.2, Z] };   // the right of the High Priest, facing east, and his left
const PAN = 'machtah_gold_yk';
const TEXT = {
  bull1: { en: '"Please, the Name! I have done wrong, I have rebelled, I have sinned before You, I and my house. Please, by the Name, atone!" (Yoma 3:8)', he: 'אָנָּא הַשֵּׁם, עָוִיתִי פָּשַׁעְתִּי חָטָאתִי לְפָנֶיךָ אֲנִי וּבֵיתִי. אָנָּא בַשֵּׁם, כַּפֶּר נָא' },
  bull2: { en: '"I have done wrong, I have rebelled, I have sinned before You, I and my house and the sons of Aharon, Your holy people" (Yoma 4:2)', he: 'עָוִיתִי פָּשַׁעְתִּי חָטָאתִי לְפָנֶיךָ אֲנִי וּבֵיתִי וּבְנֵי אַהֲרֹן עַם קְדוֹשֶׁךָ' },
  goat: { en: '"Please, the Name! Your people, the house of Israel, have done wrong, have rebelled, have sinned before You" (Yoma 6:2)', he: 'אָנָּא הַשֵּׁם, עָווּ פָּשְׁעוּ חָטְאוּ לְפָנֶיךָ עַמְּךָ בֵּית יִשְׂרָאֵל' },
  answer: { en: '"Blessed be the Name of the glory of His kingdom for ever and ever" (Yoma 3:8; 6:2)', he: 'בָּרוּךְ שֵׁם כְּבוֹד מַלְכוּתוֹ לְעוֹלָם וָעֶד' },
  right: { en: '"My lord High Priest, raise your right hand!" The lot for the Name came up in it (Yoma 4:1)', he: 'אִישִׁי כֹּהֵן גָּדוֹל, הַגְבֵּהַּ יְמִינְךָ' },
  chatat: { en: '"To the Lord, a sin offering!" (Yoma 4:1)', he: 'לַה\' חַטָּאת' },
  count: { en: '"One. One and one. One and two. One and three. One and four. One and five. One and six. One and seven" (Yoma 5:3)', he: 'אַחַת, אַחַת וְאַחַת, אַחַת וּשְׁתַּיִם, אַחַת וְשָׁלֹשׁ, אַחַת וְאַרְבַּע, אַחַת וְחָמֵשׁ, אַחַת וָשֵׁשׁ, אַחַת וָשֶׁבַע' },
  rain: { en: 'He prays a short prayer in the outer house, and does not make it long, so as not to frighten Israel (Yoma 5:1)', he: 'וּמִתְפַּלֵּל תְּפִלָּה קְצָרָה בַּבַּיִת הַחִיצוֹן, וְלֹא הָיָה מַאֲרִיךְ בִּתְפִלָּתוֹ, שֶׁלֹּא לְהַבְעִית אֶת יִשְׂרָאֵל' },
};

/** the way in from the court to the stone, and the parts of it (Yoma 5:1) ⚙ between the altar and the Menorah */
function innerWay(C) {
  const P = C.g3, top = [181.6, 330.5, ZH];
  return {
    top,
    steps: upSteps(P, 330.5).slice(0, 2),
    kodesh: [[176, 330.5, ZH], ...intoKodesh(P, 329.4), [138.2, 328.6, ZH], [133.4, 327.5, ZH], [127, 327.2, ZH], [122.4, 324.6, ZH]],
    // the outer curtain is hooked back on the south, the inner on the north: he walks between them northward
    between: [[118.4, 321.7, ZH], [116.2, 321.7, ZH], [116.2, 339.3, ZH]],
    inside: [[115, 339.4, ZH], [112.6, 337.6, ZH]],
    out: outOfKodesh(P, 330.5),
  };
}

/**
 * K: his script in white (at the Medichin's door from the end of the second immersion). Returns the smokes and what the module draws
 * outside the figures.
 */
export function buildService(C, T, K) {
  const P2 = C.g2, P3 = C.g3, { N, go } = loopOf(P2), W = innerWay(C);
  const res = { smoke: [], curtain: [] };
  const t0 = T('yk-confession-1'), t1 = T('yk-lots'), t2 = T('yk-confession-2'), t3 = T('yk-coals'), t4 = T('yk-incense-inside'),
    t5 = T('yk-bull-blood'), t6 = T('yk-goat-slaughter'), t7 = T('yk-blood-inside'), t8 = T('yk-scapegoat'), t9 = T('yk-emurim'), t10 = T('yk-bodies-out');

  // ---- the bull, brought before he comes; the goats after it
  const kw = korbanWay(C), bLead = C.start('men', M.H[0], t0 - 11, kw[0], 180);
  const bull = bringIn(C, bLead, 'men', M.H[0], 'bull', 0, [...kw, [186.4, 380, Z], [188.4, 356, Z], [187.6, 344.6, Z]], BULL, 180, 2.9);
  bLead.walk([[186.6, 343.2, Z]], { speed: 0.6 });
  bLead.until(t2 + 4.0, { pose: 'lead', face: [BULL[0], BULL[1] - 1.5] });
  bull.rope.t1 = t2 + 4.0;
  const hold = [bLead];
  for (let i = 1; i < 4; i++) {
    const S = C.start('men', M.H[i], t0 - 9, [182, 387.6 + i * 0.8, Z], 180), q = [[186.4, 348.6, Z], [191.6, 349.4, Z], [186.6, 351, Z]][i - 1];
    S.walk([[186.2 + i * 0.8, 380, Z], [185.6 + (i === 2 ? 6.4 : 0), 356, Z], q]);
    S.until(t2 + 4.0, { pose: 'stand', face: BULL });
    hold.push(S);
  }
  const goatWay = (dx) => [...korbanWay(C, dx).slice(0, -1), [233.6 + dx, 386.4, Z], [236.6 + dx * 0.4, 372, Z]];
  const lead = {}, goat = {};
  for (const [k, slot, bs, dx, t] of [['name', M.H[4], 0, 0, t1 - 8.2], ['away', M.T[0], 1, 0.7, t1 - 8.6]]) {
    const at = GOATS[k], w = goatWay(dx), S = lead[k] = C.start('men', slot, t, w[0], 180);
    const b = goat[k] = bringIn(C, S, 'men', slot, 'goat', bs, [...w, [237 + dx * 0.4, 352, Z], [237.6, at[1], Z]], at, 270, 1.4);
    S.walk([[238, at[1] + (k === 'name' ? -1.7 : 1.7), Z], [239.3, at[1] + (k === 'name' ? -1.6 : 1.6), Z]], { speed: 0.6 });
    b.S = S;
  }
  const wool = [];                                          // [goat slot, 'head' | 'neck', from, to]
  res.wool = wool;

  // ---- the first confession (Yoma 3:8): the bull's head to the south; he stands in the east, his face to the west
  const kHead = [BULL[0] + 1.05, BULL[1] - 2.3, Z];
  const confess = (at, h, pose, t, text, S = K) => {
    S.until(t, { pose: 'stand', heading: h });
    S.until(t + 3.4, { pose, heading: h, phase: { cycle: 4 } });
    C.fall(t + 1.5, t + 2.6);
    C.cue(`confess-${Math.round(t)}`, t + 0.15, at, text, { dur: 12, range: 60 });
    C.cue(`answer-${Math.round(t)}`, t + 1.5, at, TEXT.answer, { dur: 8, range: 120, sound: ['crowd-prostrate', [249, 330, 14]] });
  };
  K.walk([...go('AS', 'AN'), [196, 344, Z], [191.6, 345.2, Z], kHead], { speed: WALK });
  confess(kHead, 270, 'semichah_high', t0 + 1, TEXT.bull1);
  K.act(0.25, { pose: 'stand', heading: 270 });

  // ---- the lots (Yoma 3:9; 4:1–2): east of the altar's north; the segan at his right, the head of the father's house at his left
  const kLots = [237.15, 345, Z];
  C.prop('kalpi', t0 - 30, t8 + 40, [238.15, 345, Z], 90);
  K.walk([[194, 345, Z], N.NW, N.N1, N.NE, kLots], { speed: WALK });
  K.until(t1 + 0.95, { pose: 'stand', heading: 90 });
  // he shakes the box and lifts them both at once
  const up = reach(K, ['lot', 'lot'], { table: true, heading: 90 });
  void up;
  K.act(1.0, { pose: 'raise_hands_low', heading: 90 });
  C.cue('right', K.now() - 0.8, kLots, TEXT.right, { dur: 9, range: 40 });
  // and sets them on the two goats
  const headAt = (g) => [g[0] - 1.3, g[1], Z + 1.84];
  // his right hand over the place, a forearm and more before him
  const over = (q, h) => ahead([q[0], q[1], Z], h + 180, 0.59, 0.1, Z);
  // the right-hand goat with what came up in the right hand (Yoma 4:1); the other lot then into his right hand
  K.walk([over(headAt(GOATS.name), 90)], { speed: 0.5 });
  const lA = reach(K, [null, 'lot'], { high: true, heading: 90 });
  across(K, [null, 'lot'], ['lot', null], { heading: 90 });
  K.walk([over(headAt(GOATS.away), 90)], { speed: 0.5 });
  const lB = reach(K, null, { high: true, heading: 90 });
  C.prop('lot', lA, t1 + 3.5, headAt(GOATS.name), 90);
  C.prop('lot', lB, t1 + 3.5, headAt(GOATS.away), 90);
  K.walk([kLots], { speed: 0.6 });
  C.cue('chatat', lB + 0.15, kLots, TEXT.chatat, { dur: 7, range: 60 });
  C.fall(lB + 0.45);
  C.cue('answer-lots', lB + 0.45, kLots, TEXT.answer, { dur: 8, range: 120, sound: ['crowd-prostrate', [249, 330, 14]] });
  K.until(t1 + 3.55, { pose: 'stand', heading: 90 });
  // the strand of crimson wool on the head of the one, and at the neck of the other
  const tie = (at, h, pose, slot, where, till) => {
    K.walk([over(at, h)], { speed: 0.5 });
    once(K, pose, { heading: h, turn: 0.022, from: 0, to: 0.4 });
    const w = K.now();
    K.act(0.2, { pose, phase: (m) => 0.5 + 0.06 * Math.sin(m * 40), heading: h, turn: 0 });
    wool.push([slot, where, w + 0.1, till]);
    once(K, pose, { heading: h, turn: 0, from: 0.55, to: 1 });
  };
  tie(headAt(GOATS.away), 90, 'reach_high', 1, 'head', t8 + 60);
  // the neck from beside its muzzle
  tie([GOATS.name[0] - 1.0, GOATS.name[1]], 45, 'reach_table', 0, 'neck', t10 + 20);
  // the goat for the Name led to the place of slaughter; the other stands until it is sent
  const gSpot = [219, 345.6, Z];
  {
    const S = lead.name, at = S.now(), g = goat.name.B;
    S.until(t1 + 5, { pose: 'lead', face: GOATS.name }); g.until(t1 + 5, { pose: 'stand_led', heading: 270 });
    const pts = [[236.4, 344.2, Z], [231, 343.6, Z], [222, 343.4, Z]];
    S.walk(pts, { speed: 0.7, pose: 'lead_walk' }); g.act(0.05, { pose: 'stand_led' });
    g.walk([[236.4, 344.2, Z], [231, 343.7, Z], gSpot], { speed: 0.7, pose: 'walk_led' }); g.act(0.1, { pose: 'stand_led', heading: 180 });
    S.walk([[217.6, 343.4, Z]], { speed: 0.6 });
    S.until(t6 + 0.1, { pose: 'lead', face: gSpot });
    goat.name.rope.t0 = at - 9; goat.name.rope.t1 = t6 + 0.2;
  }
  {
    const S = lead.away, g = goat.away.B;
    S.until(t8 + 0.2, { pose: 'lead', face: GOATS.away }); g.until(t8 + 7.35, { pose: 'stand_led', heading: 270 });
  }

  // ---- the second confession, and the bull (Yoma 4:2–3)
  K.walk([[234, 344.4, Z], N.N1, N.NW, [194, 345, Z], kHead], { speed: WALK });
  confess(kHead, 270, 'semichah_high', t2 + 1, TEXT.bull2);
  const F = C.start('men', M.FIN, t2 - 1.5, [198.6, 351.5, Z], 270, ['knife', null]), B = C.start('men', M.BAS, t2 - 1.5, [199.4, 344.6, Z], 270, ['mizrak_gold', null]);
  F.until(t2 + 4.3, { pose: 'stand', face: BULL }); B.until(t2 + 4.3, { pose: 'stand', face: BULL });
  slaughter(C, { K, F, B, beast: bull.B, hold, pos: BULL, kind: 'bull', at: t2 + 5, vessel: 'mizrak_gold', fill: 0.85 });
  // it lies there until its parts are taken (Yoma 6:7)
  bull.B.until(t10 + 0.4, { pose: 'bound', heading: 180, phase: 0 });
  for (const S of hold) { S.act(0.2, { pose: 'stand' }); S.walk([[184 + hold.indexOf(S) * 0.9, 356 + hold.indexOf(S), Z], [182.4 + hold.indexOf(S) * 0.8, 372, Z]]); S.until(S.now() + 0.4, { pose: 'stand' }); }
  F.walk([[197.6, 349, Z]]); F.until(F.now() + 1, { pose: 'stand', face: BULL });
  B.walk([[197.8, 352.5, Z]]); B.until(B.now() + 1, { pose: 'stand', face: BULL });

  // he gives the blood to one who will stir it on the fourth terrace, so that it does not congeal
  const stirAt = [181.9, 326.4, ZH], sMeet = [197.4, 342.6, Z];
  const Q = C.start('men', M.STIR, t2 + 2, [199.8, 339.5, Z], 0);
  Q.until(t2 + 5.4, { pose: 'stand', face: BULL });
  Q.walk([sMeet], { speed: 0.9 });
  K.walk([[190.4, 342.3, Z], facing(sMeet, headingOf(sMeet[0], sMeet[1], 190, 342.4))], { speed: WALK });
  give(K, Q, null, ['mizrak_gold:blood/0.85', null]);
  Q.walk([[200.9, 341, Z], [200.6, 329.4, Z], ...upSteps(P3, 327.2).slice(0, 2), stirAt], { speed: 0.8 });
  Q.act(0.05, { pose: 'stand', heading: 90 });
  across(Q, ['mizrak_gold:blood/0.85', null], [null, 'mizrak_gold:blood/0.85']);

  // ---- the coals from the altar, with the gold pan (Yoma 4:3–5), up and down the middle of the ramp
  const pMeet = [215.4, 273.4, Z], pan = C.start('men', M.PAN, t3 - 6, [207.6, 283.5, Z], 180, [PAN, null]);
  pan.walk([[207.4, 276, Z], pMeet]);
  K.walk([...go('AN', 'T1'), facing(pMeet, headingOf(pMeet[0], pMeet[1], 212.5, 273.8))], { speed: 1.25 });
  give(pan, K, null, [PAN, null]);
  pan.walk([[207.5, 274.6, Z], [203.4, 279.5, Z], [203.4, 296, Z]]); pan.until(pan.now() + 0.5, { pose: 'stand' });
  const sc = P3.altar.scoopAt, ip = P3.altar.incPile;
  K.walk([[215.6, 273.6, Z], ...rampWay(P2), [209.6, 309.6, 25], [205.4, 309.1, 25], sc], { speed: 1.15 });
  K.until(Math.max(K.now(), t3 + 0.3), { pose: 'stand', face: [ip.min[0] + 1, (ip.min[1] + ip.max[1]) / 2] });
  once(K, 'scoop_pan', { from: 0, to: 0.48 });
  once(K, 'scoop_pan', { from: 0.16, to: 1, props: [`${PAN}:coals/0>0.85`, null] });
  K.act(0.03, { pose: 'stand', props: [`${PAN}:coals/0.85`, null] });
  K.walk([[205.4, 309.1, 25], [209.6, 309.6, 25], ...rampWay(P2, true), ...go('T1', 'AS'), [200.6, 326, Z], [200.6, 330.5, Z], ...W.steps, W.top], { speed: 1.2 });

  // ---- the two handfuls (Yoma 5:1; 47b): the ladle and a vessel full of incense are brought out to him
  const hs = 180, panR = restOf(PAN, W.top, 90), incR = restOf('bowl', W.top, 340), kafR = restOf('kaf', W.top, 200);
  const kaf = C.start('men', M.KAF, t3 - 5, [170, 336.4, ZH], 90, ['bowl:incense/0.95', 'kaf']);
  void hs;
  // (from the place where he will stand himself, so that each lies as he will take it)
  kaf.walk([[176.4, 334.4, ZH], [179.4, 331.4, ZH], W.top]);
  const iDown = reach(kaf, [null, 'kaf'], { heading: 340 });
  kaf.act(0.02, { pose: 'stand', props: ['kaf', null] });
  const kDown = reach(kaf, null, { heading: 200 });
  kaf.walk([[179.4, 331.4, ZH], [176.6, 334.6, ZH]]);
  const pDown = reach(K, null, { heading: 90 });
  K.until(Math.max(K.now(), t3 + 2.5), { pose: 'stand', heading: 340 });
  let u = K.now();
  once(K, 'fill_hands', { heading: 340, from: 0, to: 0.3, props: null });
  const tFull = K.now();
  C.prop('bowl:incense/0.95', iDown, tFull, incR.at, 0);
  once(K, 'fill_hands', { heading: 340, turn: 0, from: 0.3, to: 1, props: ['handful:incense/0>0.95', null] });
  K.act(0.05, { pose: 'cup_hands', heading: 200, props: ['handful:incense/0.95', null] });
  const L = clipMin('lay_low'), quick = 1.7;
  u = K.now();
  once(K, 'lay_low', { heading: 200, tempo: quick, props: [landing('handful:incense/0.95>0', kafR.at[0], kafR.at[1], ZH + 0.12), null] });
  const f0 = u + (RELEASE.lay_low.at[0] * L) / quick, f1 = u + (RELEASE.lay_low.at[1] * L) / quick;
  C.prop('kaf', kDown, f0, kafR.at, kafR.h);
  for (let i = 0; i < 6; i++) C.prop(`kaf:incense/${(0.15 * (i + 0.5)).toFixed(2)}`, f0 + ((f1 - f0) * i) / 6, f0 + ((f1 - f0) * (i + 1)) / 6, kafR.at, kafR.h);
  K.until(Math.max(K.now(), t4 - 0.3), { pose: 'stand', heading: 200, props: null });
  const kUp = reach(K, ['kaf:incense/0.9', null], { heading: 200 });
  C.prop('kaf:incense/0.9', f1, kUp, kafR.at, kafR.h);
  K.act(0.06, { pose: 'hold_pan_2', heading: 90, props: [null, 'kaf:incense/0.9'] });
  const pUp = reach(K, [`${PAN}:coals/0.85`, 'kaf:incense/0.9'], { heading: 90 });
  C.prop(`${PAN}:coals/0.85`, pDown, pUp, panR.at, panR.h);
  { // the kohen takes the vessel of incense away
    kaf.until(t3 + 4.0, { pose: 'stand', heading: 90 });
    kaf.walk([standFor('bowl', incR.at, 180)]);
    const g = reach(kaf, ['bowl:incense/0.4', null], { heading: 180 });
    C.prop('bowl:incense/0.4', tFull, g, incR.at, 0);      // (what his hands have left in it)
    kaf.walk([[176.4, 335.4, ZH], [170, 338, ZH]]);
  }

  // ---- into the Holy of Holies with the incense (Yoma 5:1)
  const stone = C.ctx.elOpt?.('heichal.even-shetiyah')?.box || { min: [97, 329, 22], max: [99, 332, 22.125] };
  const sZ = stone.max[2], pr = restOf(PAN, [0, 0, 0], 270).at, kIn = [98.15 - pr[0], 330.5 - pr[1], ZH];
  const enter = (speed = 1) => { K.walk([...W.kodesh], { speed }); const a = K.now(); K.walk(W.between, { speed: 0.85 * speed }); const b = K.now(); return [a, b]; };
  // out by the way he went in, backwards, his face to the holy place
  const leave = () => {
    K.walk([[112.6, 337.6, ZH], [115, 339.4, ZH], [116.2, 339.3, ZH]], { speed: 0.55, back: true });
    K.walk([[116.2, 321.7, ZH], [118.4, 321.7, ZH]], { speed: 0.6 });
  };
  enter(0.95);
  K.walk([...W.inside, [102, 332.4, ZH], kIn], { speed: 0.75 });
  K.act(0.05, { pose: 'stand', heading: 270 });
  const onStone = reach(K, [null, 'kaf:incense/0.9'], { heading: 270 });
  const panAt = restOf(PAN, kIn, 270, sZ).at;
  const kR = restOf('kaf', kIn, 350, ZH);
  K.act(0.05, { pose: 'stand', heading: 350, props: ['kaf:incense/0.9', null] });
  const kd = reach(K, null, { heading: 350 });
  // from the ladle into his two hands, "the hardest work in the Temple" (Yoma 47b, 49b)
  once(K, 'fill_hands', { heading: 350, from: 0, to: 0.3, tempo: 0.8 });
  const full = K.now();
  once(K, 'fill_hands', { heading: 350, turn: 0, from: 0.3, to: 1, tempo: 0.8, props: ['handful:incense/0>0.95', null] });
  C.prop('kaf:incense/0.9', kd, full + 0.05, kR.at, kR.h); C.prop('kaf:incense/0.4', full + 0.05, full + 0.08, kR.at, kR.h);
  K.until(Math.max(K.now() + 0.05, t4 + 1.9), { pose: 'cup_hands', heading: 270, props: ['handful:incense/0.95', null] });
  const lay = K.now();
  once(K, 'lay_low', { heading: 270, props: [landing('handful:incense/0.95>0', panAt[0], panAt[1], sZ + 0.16), null] });
  const burn = lay + RELEASE.lay_low.at[0] * L, laid = lay + RELEASE.lay_low.at[1] * L;
  C.prop(`${PAN}:coals/0.85`, onStone, burn + (laid - burn) * 0.55, panAt, 270);
  C.prop(`${PAN}:incense/0.9`, burn + (laid - burn) * 0.55, burn + 24, panAt, 270);
  const paOut = T('yk-pan-out');
  // the ladle and the pan stay until the end of the day (Yoma 7:4)
  const left = [C.prop(PAN, burn + 24, paOut + 1.6, panAt, 270), C.prop('kaf', full + 0.08, paOut + 2.0, kR.at, kR.h)];
  // "he went in to bring out the ladle and the pan" (Yoma 7:4), late in the day: k2 his timeline then, from the court
  res.fetch = (k2, t) => {
    const was = K;
    K = k2;
    K.walk([N.SW, N.AS, [200.6, 326, Z], [200.6, 330.5, Z], ...W.steps, W.top], { speed: 1.25 });
    if (K.now() > t + 0.6) C.warn.push(`to bring out the pan ${(K.now() - t).toFixed(1)} late`);
    K.until(t, { pose: 'stand', heading: 270 });
    enter(1.15);
    K.walk([...W.inside, [102, 332.4, ZH], kIn], { speed: 0.9 });
    K.act(0.05, { pose: 'stand', heading: 350 });
    left[1].show[1] = reach(K, ['kaf', null], { heading: 350 });
    K.act(0.05, { pose: 'hold_pan_l', heading: 270, props: [null, 'kaf'] });
    left[0].show[1] = reach(K, [PAN, 'kaf'], { heading: 270 });
    leave();
    K.walk([[123, 327.6, ZH], [137, 329.4, ZH], [144, 330.3, ZH], ...W.out.slice(0, 3), W.top, ...[...W.steps].reverse()], { speed: 1.2 });
    // two take them from him beyond the steps, north of the altar's corner
    const foot = [200.6, 343.6, Z], a = C.start('men', M.PAN, K.now() - 2, [199, 352, Z], 180), b = C.start('men', M.STIR, K.now() - 2, [204.4, 351, Z], 180);
    a.walk([facing(foot, 350)]); b.walk([facing(foot, 60)]);
    K.walk([[200.6, 332, Z], [200.6, 341.4, Z], foot], { speed: 1 });
    give(K, a, [null, 'kaf'], [PAN, null]);
    K.act(0.04, { pose: 'stand', props: ['kaf', null] });
    give(K, b, null, ['kaf', null]);
    a.walk([[186, 384, Z]]); b.walk([[187, 384, Z]]);
    const end = K.now();
    K = was;
    return { taken: left[0].show[1], end };
  };
  res.smoke.push({ t0: burn, full: burn + 3.2, t1: t7 + 12, at: [panAt[0], panAt[1], sZ + 0.2] });
  res.pan = { at: panAt, kaf: kR, stand: kIn };
  K.until(t4 + 5.6, { pose: 'stand', heading: 270, props: null });
  leave();
  K.walk([[123, 327.6, ZH], [125.6, 330.5, ZH]], { speed: 0.9 });
  C.cue('rain', K.now() + 0.1, [125, 330.5, ZH], TEXT.rain, { dur: 9, range: 40 });
  K.act(0.9, { pose: 'raise_hands_low', heading: 270 });
  K.walk([[137, 329.4, ZH], [144, 330.3, ZH], ...W.out.slice(0, 3), W.top], { speed: 1.1 });

  // ---- the blood of the bull inside (Yoma 5:3)
  const kSp = [100.6, 330.5, ZH], sprinkleAt = [98.6, 330.5, ZH + 0.15];
  const TAKE = 1 / HZ_SPR;
  const strew = (vessel, f, n, h, at, o = {}) => {        // n flicks of the finger, the bowl in his left hand
    const full = `${vessel}:blood/${f}`;
    K.act(0.03, { pose: 'stand', heading: h });
    if (!o.held) across(K, [full, null], [null, full]);
    const s0 = K.now();
// one up, seven down (Yoma 5:3–4): the first drop lands farther from him than the seven; two marks are those two places
    const up = o.marks?.length > 1 ? 1 : 0, one = (k, m) => K.act(k * TAKE * S1, { pose: 'sprinkle', phase: { cycle: TAKE }, heading: h, props: [null, landing(`${vessel}:blood/${f}>${(f - 0.02).toFixed(2)}`, m.X, m.Y, m.Z)] });
    if (up) one(1, o.marks[0]);
    one(n - up, o.marks ? o.marks[up] : { X: o.land[0], Y: o.land[1], Z: o.land[2] });
    if (o.cue) C.cue(o.cue, s0, at, TEXT.count, { dur: 12, range: 40 });
    if (o.marks) C.marks(markItems(o.marks, o.floor !== false, s0 + 0.03, s0 + 600));
    return s0;
  };
  const stands = { bull: [121.4, 335.2, ZH], goat: [121.4, 326.2, ZH] };
  for (const s of Object.values(stands)) C.prop('gold_stand', t0 - 60, T('yk-pan-out') + 60, s, 0);
  const TOP = ZH + 0.748 / 0.48;      // where a basin's foot is, held by the stand's ring (people/yk-props.js gold_stand)
  const standBy = (s) => [s[0] + 0.52 / 0.48, s[1], ZH];
  const put = (vessel, s, f) => { K.walk([standBy(s)], { speed: 0.8 }); K.act(0.04, { pose: 'stand', heading: 270, props: [f ? `${vessel}:blood/${f}` : vessel, null] }); return reach(K, null, { table: true, heading: 270 }); };
  const take = (vessel, s, f) => { K.walk([standBy(s)], { speed: 0.8 }); return reach(K, [f ? `${vessel}:blood/${f}` : vessel, null], { table: true, heading: 270 }); };
  const rest = (vessel, f, a, b, s) => C.prop(f ? `${vessel}_set:blood/${f}` : `${vessel}_set`, a, b, [s[0], s[1], TOP], 0);

  const kBy = facing(stirAt, 0);
  K.walk([kBy], { speed: 0.8 });
  Q.until(Math.max(K.now(), t5 - 0.1), { pose: 'stir', phase: { cycle: 1.8 }, heading: 90 });
  across(Q, [null, 'mizrak_gold:blood/0.85'], ['mizrak_gold:blood/0.85', null], { face: kBy });
  Q.act(0.03, { pose: 'stand', face: kBy });
  give(Q, K, null, ['mizrak_gold:blood/0.85', null], t5 - 0.1);
  Q.walk([...upSteps(P3, 327.2).slice(0, 2).reverse(), [200.6, 336, Z], [198.6, 344.6, Z]], { speed: 0.9 }); Q.until(Q.now() + 0.4, { pose: 'stand' });
  enter(1.05);
  K.walk([...W.inside, [103.4, 332.4, ZH], kSp], { speed: 0.9 });
  const mk = (x, y, z, h = 0) => ({ X: x, Y: y, Z: z + 0.012, h });
  strew('mizrak_gold', 0.8, 8, 270, kSp, { cue: 'count-1', marks: [mk(98.6, 330.6, ZH, 20), mk(99.3, 330.4, ZH, 60)] });
  across(K, [null, 'mizrak_gold:blood/0.75'], ['mizrak_gold:blood/0.75', null]);
  K.act(0.03, { pose: 'stand', heading: 270 });
  leave();
  const d1 = put('mizrak_gold', stands.bull, 0.75);
  K.walk([[137, 329.4, ZH], [144, 330.3, ZH], ...W.out.slice(0, 3), W.top, ...[...W.steps].reverse(), [200.6, 334, Z], N.AN, N.NW, N.N1], { speed: 1.2 });

  // ---- the goat for the Name (Yoma 5:4)
  {
    const F2 = C.start('men', M.FIN, t6 - 3, [224.6, 350, Z], 200, ['knife', null]), B2 = C.start('men', M.BAS, t6 - 3, [214.4, 342.9, Z], 90, ['mizrak_silver', null]);
    const h2 = C.start('men', M.H[5], t6 - 3, [222.4, 347.6, Z], 250);
    F2.until(t6 + 0.3, { pose: 'stand', face: gSpot }); B2.until(t6 + 0.3, { pose: 'stand', face: gSpot }); h2.until(t6 + 0.1, { pose: 'stand', face: gSpot });
    slaughter(C, { K, F: F2, B: B2, beast: goat.name.B, hold: [lead.name, h2], pos: gSpot, kind: 'goat', at: t6 + 1, vessel: 'mizrak_silver', fill: 0.8 });
    B2.walk([[212, 343.6, Z]]); B2.until(B2.now() + 0.5, { pose: 'stand' });
    F2.walk([[226, 344.6, Z]]); F2.until(F2.now() + 0.5, { pose: 'stand' });
    // it is carried to where the bull lies (Yoma 6:7 "he came to the bull and the goat that are to be burned") ⚙
    const g1 = t7 + 4, gTo = [192.6, 354, Z];
    goat.name.B.until(g1, { pose: 'bound', heading: 180, phase: 0 });
    const way = [[218.8, 344.45, Z], [218.1, 343.5, Z], [217.15, 342.8, Z], [216, 342.6, Z], [208, 342.7, Z], [206, 343.2, Z], [204.4, 344.2, Z], [199.6, 347.5, Z], gTo],      // (round the corners: the poles swing with the turn)
      G = Script.from(g1, gSpot, 180, 'goat');
    G.act(0.14, { pose: 'stand', heading: 180 }); G.walk(way, { speed: 0.8, pose: 'carry' }); G.act(0.14, { pose: 'stand' });
    C.gang({ S: G, men: [[M.H[4], 1.25, -0.17], [M.H[5], -1.25, -0.17]], beast: ['goat', 0], prop: 'litter_goat', lift: 0.42 });
    lead.name.until(g1 - 0.5, { pose: 'stand', face: gSpot }); h2.until(g1 - 0.5, { pose: 'stand', face: gSpot });
    lead.name.walkBy(g1, [[gSpot[0] - 1.6, gSpot[1] - 2.6, Z], ahead(gSpot, 180, 1.25, -0.17, Z)]); h2.walkBy(g1, [ahead(gSpot, 180, -1.25, -0.17, Z)]);
    const g2 = G.now();
    goat.name.B2 = C.start('goat', 0, g2, gTo, G.h);
    goat.name.B2.until(t10 + 1.4, { pose: 'bound', phase: 0 });
    res.goatLies = gTo;
  }
  K.walk([...go('N1', 'AN'), [200.6, 334, Z], ...W.steps, W.top], { speed: 1.25 });
  enter(1.1);
  K.walk([...W.inside, [103.4, 332.4, ZH], kSp], { speed: 0.95 });
  strew('mizrak_silver', 0.75, 8, 270, kSp, { cue: 'count-2', marks: [mk(98.5, 330.2, ZH, 80), mk(99.2, 330.1, ZH, 110)] });
  across(K, [null, 'mizrak_silver:blood/0.7'], ['mizrak_silver:blood/0.7', null]);
  K.act(0.03, { pose: 'stand', heading: 270 });
  leave();
  // ---- toward the curtain, first the bull's and then the goat's; then the two are mixed (Yoma 5:4)
  const d2 = put('mizrak_silver', stands.goat, 0.7);
  const u1 = take('mizrak_gold', stands.bull, 0.75);
  rest('mizrak_gold', 0.75, d1, u1, stands.bull);
  const cur = [119.4, 330.5, ZH];      // (before the curtain, at x 117: the drops fall to the floor short of it and do not touch it)
  K.walk([cur], { speed: 0.8 });
  K.until(Math.max(K.now(), t7 + 3), { pose: 'stand', heading: 270 });
  strew('mizrak_gold', 0.7, 8, 270, cur, { cue: 'count-3', marks: [mk(117.6, 330.3, ZH, 20), mk(118.1, 330.6, ZH, 70)] });
  across(K, [null, 'mizrak_gold:blood/0.65'], ['mizrak_gold:blood/0.65', null]);
  const d3 = put('mizrak_gold', stands.bull, 0.65);
  const u2 = take('mizrak_silver', stands.goat, 0.7);
  rest('mizrak_silver', 0.7, d2, u2, stands.goat);
  K.walk([cur], { speed: 0.8 });
  strew('mizrak_silver', 0.65, 8, 270, cur, { marks: [mk(117.65, 330.8, ZH, 130), mk(118.15, 330.4, ZH, 100)] });
  across(K, [null, 'mizrak_silver:blood/0.6'], ['mizrak_silver:blood/0.6', null]);
  const d4 = put('mizrak_silver', stands.goat, 0.6);
  const u3 = take('mizrak_gold', stands.bull, 0.65);
  rest('mizrak_gold', 0.65, d3, u3, stands.bull);
  K.walk([[standBy(stands.goat)[0] - 0.15, stands.goat[1] + 0.05, ZH]], { speed: 0.8 });
  K.act(0.05, { pose: 'stand', heading: 270 });
  const px = K.now();
  once(K, 'pour', { heading: 270, props: [thrown('mizrak_gold', 0.65, 0, [stands.goat[0], stands.goat[1], TOP + 0.2]), null] });
  K.act(0.02, { pose: 'stand', heading: 270, props: ['mizrak_gold', null] });
  const mixed = px + RELEASE.pour.at[1] * clipMin('pour');
  const d5 = put('mizrak_gold', stands.bull, 0);
  rest('mizrak_gold', 0, d5, t8 + 300, stands.bull);
  const u4 = take('mizrak_silver', stands.goat, 0.85);
  rest('mizrak_silver', 0.6, d4, mixed, stands.goat); rest('mizrak_silver', 0.85, mixed, u4, stands.goat);

  // ---- the golden altar (Yoma 5:5–6): from the north-east horn round to the south-east, then seven on its clean top
  const gA = P3.heichal.gold, hc = [(gA.min[0] + gA.max[0]) / 2, (gA.min[1] + gA.max[1]) / 2];
  const IN = (gA.max[0] - gA.min[0]) / 2 - 0.065;          // (the horns' own middle: world/heichal/vessels.js)
  const horn = (sx, sy) => { const x = hc[0] + sx * IN, y = hc[1] + sy * IN, h = headingOf(sx, sy, 0, 0); return { at: [x, y, gA.max[2]], stand: ahead([x, y, ZH], h + 180, 0.49, 0, ZH), h }; };
  const ways = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => horn(a, b));
  K.walk([[124.5, 332, ZH], [128, 333.6, ZH], [133.6, 333.6, ZH], ways[0].stand], { speed: 0.9 });
  K.until(Math.max(K.now(), t7 + 6.37), { pose: 'stand', heading: ways[0].h });
  across(K, ['mizrak_silver:blood/0.85', null], [null, 'mizrak_silver:blood/0.85']);
  ways.forEach((q, i) => {
    if (i) { const a = ways[i - 1].stand; K.walk([[(a[0] + q.stand[0]) / 2 + (i === 2 ? -0.25 : i === 1 || i === 3 ? 0 : 0.25), (a[1] + q.stand[1]) / 2 + (i === 1 ? 0.25 : i === 3 ? -0.25 : 0), ZH], q.stand], { speed: 0.6 }); }
    const s0 = K.now();
    K.act(0.2, { pose: 'daub_horn_low', phase: [0, 1], heading: q.h, props: [null, 'mizrak_silver:blood/0.8'] });
    C.items.push({ name: '_mark_blood_dab', show: [s0 + 0.11, s0 + 480], keys: [{ t: s0, X: q.at[0] - 0.066 * Math.sin((q.h * Math.PI) / 180), Y: q.at[1] - 0.066 * Math.cos((q.h * Math.PI) / 180), Z: q.at[2] - 0.1, h: (q.h + 180) % 360 }] });
  });
  // "seven times on its clean place" (Yoma 5:6): he pushes the ash aside until the gold is bared (Yoma 59a), and sprinkles there
  K.walk([ahead([hc[0], hc[1], ZH], 135, 0.6, 0, ZH)], { speed: 0.6 });
  const pa = K.now(), gTop = P3.heichal.goldC[2], bare = [hc[0] + 0.17, hc[1] - 0.17, gTop + 0.004];
  once(K, 'part_ash', { heading: 315, props: [null, 'mizrak_silver:blood/0.75'] });
  res.ashAside = pa + 0.5 * clipMin('part_ash');
  C.items.push({ name: '_mark_blood_drops', show: [K.now() + 0.06, K.now() + 480], keys: [{ t: pa, X: bare[0], Y: bare[1], Z: bare[2], h: 0 }] });
  strew('mizrak_silver', 0.75, 7, 315, [hc[0], hc[1], ZH], { held: true, land: bare });
  across(K, [null, 'mizrak_silver:blood/0.7'], ['mizrak_silver:blood/0.7', null]);
  K.act(0.03, { pose: 'stand', heading: 90 });

  // ---- what is left, on the western base of the outer altar
  const yb = P2.altar.yesod, west = { at: [yb.min[0] + 0.4, 322.6, Z + 1], marks: [{ X: yb.min[0] + 0.45, Y: 322.6, Z: Z + 1.012, h: 60 }] };
  K.walk([[139, 329.4, ZH], [144, 330.3, ZH], ...W.out.slice(0, 3), W.top, ...[...W.steps].reverse().map((p) => [p[0], 325, p[2]]), [200.0, 322.6, Z]], { speed: 1.2 });
  K.until(Math.max(K.now(), t7 + 9.2), { pose: 'stand', face: west.at });
  pourBase(C, K, 'mizrak_silver', 0.7, west, 480);

  // ---- the goat that is sent away (Yoma 6:2): the confession of all Israel
  const B3 = C.start('men', M.BAS, t7 + 8, [198.6, 341.4, Z], 180), hb = [199.0, 336.6, Z];
  B3.walk([hb]);
  K.walk([facing(hb, 170)], { speed: 0.9 });
  give(K, B3, null, ['mizrak_silver', null]);
  B3.walk([[198.8, 343.6, Z], [194, 353, Z]]); B3.until(B3.now() + 0.3, { pose: 'stand' });
  const ga = GOATS.away, kG = [ga[0] - 1.25 + 0.8, ga[1] + 0.67, Z];
  K.walk([...go('AN', 'N1'), [231, 343.8, Z], [236.6, 349.4, Z], [238.4, 349, Z], kG], { speed: WALK });
  confess(kG, 230, 'semichah_goat', t8 + 1, TEXT.goat);
  C.prost.splice(-2, 2, t8 + 3, t8 + 3.9);
  K.walk([[237.4, 349, Z], [236.4, 347, Z]], { speed: 0.8 });
  // handed to the man who was made ready the day before
  K.until(t8 + 7, { pose: 'stand', face: ga });
  K.act(0.5, { pose: 'point', heading: 95 });
  const S = lead.away, g = goat.away.B;
  S.until(t8 + 7.3, { pose: 'lead', face: ga });
  res.away = { S, g, rope: goat.away.rope, at: t8 + 7.35 };
  K.until(t9 - 2.2, { pose: 'stand', heading: 90 });

  // ---- the parts for the altar (Yoma 6:7): kneeling at the bull, then the goat
  const E1 = [BULL[0] + 1.35, BULL[1] - 0.2, Z], dishAt = facing([BULL[0] + 2.3, BULL[1] + 2.6, Z], 60);
  const dish = C.start('men', M.KAF, t9 - 2, [198.6, 353, Z], 240, ['bazach', null]);
  dish.walk([dishAt], { speed: 0.9 });
  K.walk([[232, 343.8, Z], N.N1, N.NW, [194.6, 346.4, Z], E1], { speed: WALK });
  const Fk = C.start('men', M.FIN, t9 - 2, [198, 347, Z], 270, ['knife', null]), fk = facing(E1, 90);
  Fk.walk([fk], { speed: 0.9 });
  give(Fk, K, null, ['knife', null]);
  K.until(Math.max(K.now(), t9 + 0.8), { pose: 'stand', heading: 270 });
  K.until(t9 + 5.2, { pose: 'flay_kneel', phase: { cycle: 2.9 }, heading: 270 });
  // the knife goes back before he lifts the fats: they fill both his hands. Its bearer takes it round to the goat ⚙
  give(K, Fk, null, ['knife', null]);
  reach(K, ['eimurim', null], { heading: 270 });
  const kd1 = facing(dishAt, headingOf(dishAt[0], dishAt[1], E1[0], E1[1]));
  K.walk([kd1], { speed: 0.7 });
  give(K, dish, null, ['entrails_bazach', null]);
  const gl = res.goatLies, E2 = [gl[0] + 1.33, gl[1] - 0.05, Z];
  dish.walk([[gl[0] + 3.4, gl[1] - 1.6, Z]], { speed: 0.8 });
  Fk.walk([[196.4, 348.2, Z], [198, 352, Z], [197, 355.6, Z], facing(E2, 30)], { speed: 0.9 });
  K.walk([[E2[0] + 0.6, E2[1] - 2, Z], E2], { speed: 0.8 });
  give(Fk, K, null, ['knife', null]);
  // (the goat lies lower than the bull: the blade at the height of its belly)
  K.until(t9 + 9.6, { pose: 'slaughter_goat', phase: { cycle: 2.9 }, heading: 270 });
  give(K, Fk, null, ['knife', null]);
  reach(K, ['eimurim_goat', null], { heading: 270 });
  dish.until(K.now(), { pose: 'stand', face: E2 });
  K.walk([facing(dish.cur, headingOf(dish.cur[0], dish.cur[1], E2[0], E2[1]))], { speed: 0.6 });
  give(K, dish, null, ['entrails_bazach', null]);
  dish.walk([[199.4, 352, Z], N.NW, N.N1, [221, 372, Z]], { speed: 1 });
  const dD = reach(dish, null, { table: true, face: [219, 373.4] });
  res.bullLies = BULL;
  res.dish = C.prop('entrails_bazach', dD, T('yk-rams-altar') + 66, [219.4, 373.3, Z + 1.5], 90);
  Fk.walk([[196.4, 356, Z], [198, 353.6, Z]]); Fk.until(t9 + 11, { pose: 'stand', face: BULL });
  K.act(0.1, { pose: 'stand', heading: 90 });

  // the segan at his right hand
  const sg = C.start('segan', 0, t0 - 3, [197, 340.6, Z], 270);
  const sBull = [196.4, 346.4, Z];                            // behind him: he falls on his face there with all the others
  const sFalls = (a, b, h) => { fallDown(sg, a, h); fallDown(sg, b, h); };
  sg.walk([sBull], { speed: 0.9 });
  sFalls(t0 + 2.5, t0 + 3.6, 262);
  sg.until(t0 + 6.6, { pose: 'stand', face: kHead });
  sg.walk([[194, 343.4, Z], N.NW, N.N1, [234, 342.4, Z], [236.9, 342.3, Z]], { speed: WALK });
  sg.until(t1 + 8.8, { pose: 'stand', heading: 80 });
  sg.walk([[232, 342.8, Z], N.N1, N.NW, [197, 344, Z], sBull], { speed: WALK });
  sFalls(t2 + 2.5, t2 + 3.6, 262);
  sg.until(t2 + 4.2, { pose: 'stand', face: kHead });
  sg.walk([[195.8, 341.4, Z]], { speed: 0.9 });
  sg.until(t8 - 4, { pose: 'stand', heading: 200, sway: 14, seed: 3 });
  sg.walk([[199, 343.4, Z], N.NW, N.N1, [234, 343.2, Z], [236.6, 343.6, Z]], { speed: 1 });
  sFalls(t8 + 3, t8 + 3.9, 30);
  sg.until(t8 + 10, { pose: 'stand', face: ga });
  sg.walk([[232, 342.8, Z], N.N1, N.NW, [195, 345, Z]], { speed: WALK });
  sg.until(t9 + 11, { pose: 'stand', face: BULL });
  // the head of the father's house
  const rb = C.start('men', M.ROSH, t1 - 4, [221, 344.2, Z], 90);
  rb.walk([[232, 344.6, Z], [235.6, 348.4, Z], [236.9, 347.7, Z]], { speed: 0.9 });
  rb.until(t1 + 9, { pose: 'stand', heading: 100 });
  rb.walk([[233, 346, Z], [221, 343.8, Z]]); rb.until(rb.now() + 0.5, { pose: 'stand' });
  res.end = K.now();
  return res;
}
const HZ_SPR = 0.42;                                       // the count is spoken with each (Yoma 5:3) ⚙
