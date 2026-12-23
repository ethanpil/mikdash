// Sukkot by day: the water from the Shiloach at the Water Gate and on the altar (Sukkah 4:9), the willow and the circuits (4:5–7).
// Texts, choices and what is reconstruction: docs/decisions/festivals.md "Sukkot".
import { Script, runScripts, FreeProps, ahead, clipMin, headingOf, win } from '../g2/lib.js';
import { SitePath } from '../../lib/path.js';
import { near } from '../../lib/core.js';
import { landing } from '../../../people/contents.js';
import { places } from '../g3/places.js';
import { D_SET } from '../g3/plan.js';
import { WINE_CUP, morningPour } from '../g3/song.js';
import { festivalModule, CourtCrowd } from '../festival/kit.js';
import { withLulav } from './four-kinds.js';
import { addSukkotPeople } from '../../../people/sukkot.js';
import { BRANCH } from '../../../people/sukkot-clips.js';
import { AMAH } from '../../../core/units.js';

const sec = (s) => s / 60, AZ = 16;
const TEXT = {
  gate: { en: 'They have reached the Water Gate: a long blast, a broken one and a long one (Sukkah 4:9)', he: 'הִגִּיעוּ לְשַׁעַר הַמַּיִם, תָּקְעוּ וְהֵרִיעוּ וְתָקְעוּ' },
  ramp: { en: 'He goes up the ramp and turns to his left: two silver bowls stand there (Sukkah 4:9)', he: 'עָלָה בַכֶּבֶשׁ וּפָנָה לִשְׂמֹאלוֹ, שְׁנֵי סְפָלִים שֶׁל כֶּסֶף הָיוּ שָׁם' },
  raise: { en: 'To the one who pours they say: "Raise your hand!" (Sukkah 4:9)', he: 'וְלַמְנַסֵּךְ אוֹמְרִים לוֹ: הַגְבַּהּ יָדֶךָ' },
  both: { en: 'The water runs into the western bowl and the wine into the eastern, and both empty at the same time (Sukkah 4:9)', he: 'מַעֲרָבִי שֶׁל מַיִם, מִזְרָחִי שֶׁל יַיִן; כְּדֵי שֶׁיְּהוּ שְׁנֵיהֶם כָּלִין בְּבַת אַחַת' },
  willow: { en: 'Willow branches of eleven amot, from Motza, are stood against the altar, their tops bent over it (Sukkah 4:5; 45a)', he: 'וְזוֹקְפִין אוֹתָן בְּצִדֵּי הַמִּזְבֵּחַ, וְרָאשֵׁיהֶן כְּפוּפִין עַל גַּבֵּי הַמִּזְבֵּחַ' },
  willowBlow: { en: 'A long blast, a broken one and a long one (Sukkah 4:5)', he: 'תָּקְעוּ וְהֵרִיעוּ וְתָקְעוּ' },
  round: { en: 'Once round the altar: "Please, Lord, save us! Please, Lord, give success!" (Sukkah 4:5)', he: 'בְּכָל יוֹם מַקִּיפִין אֶת הַמִּזְבֵּחַ פַּעַם אַחַת, וְאוֹמְרִים: אָנָּא ה׳ הוֹשִׁיעָה נָּא, אָנָּא ה׳ הַצְלִיחָה נָּא' },
  rounds: { en: 'On this day they go round the altar seven times (Sukkah 4:5)', he: 'וְאוֹתוֹ הַיּוֹם מַקִּיפִין אֶת הַמִּזְבֵּחַ שֶׁבַע פְּעָמִים' },
  beauty: { en: 'As they leave they say: "Beauty to you, altar! Beauty to you, altar!" (Sukkah 4:5)', he: 'בִּשְׁעַת פְּטִירָתָן מָה הֵן אוֹמְרִים? יֹפִי לָךְ מִזְבֵּחַ, יֹפִי לָךְ מִזְבֵּחַ' },
  children: { en: 'At once the children let go of their lulavim and eat their etrogim (Sukkah 4:7)', he: 'מִיָּד תִּינוֹקוֹת שׁוֹמְטִין אֶת לוּלְבֵיהֶן וְאוֹכְלִין אֶתְרוֹגֵיהֶן' },
};
/** the three blasts together (the audio's 'trumpet-set'), minutes */
const SET = sec(D_SET), LULAV = ['lulav', 'etrog'];
/** few figures and branches where the tier draws few */
const lean = (sim) => (sim.crowdScale ?? 1) < 0.5;

// ------------------------------------------------------------------------------------------------ the water
const GATE_X = 210.75, SILL = 262;                     // the Water Gate's middle; where he stands under its lintel
const stairZ = (y) => Math.max(0, Math.min(16, y - 242));   // the flight of the gate, a line through its treads
/** the people who came up with him, on the steps behind him: they stop there ⚙ */
const UP = Array.from({ length: 10 }, (_, i) => { const r = i >> 1, x = (i % 2 ? 1 : -1) * (1.5 + 1.1 * ((i * 7) % 3) / 2); return [GATE_X + x, 256.4 - 2.3 * r - (i % 2) * 0.5]; });

function planGate(k, ev, S) {
  const P = S.P, e = ev.t0, T = { e }, blast = T.blast = e + 1.05, on = blast + SET + sec(1);
  // the flask
  const pour = k.sim.events.find((x) => x.id === 'sukkot-water-pouring'), up = pour ? pour.t0 + 0.95 : e + 8;
  const from = [GATE_X, 243.5, stairZ(243.5)], F = ['flask:water/0.9', null];
  const M = Script.from(e + 0.42, from, 0, 'flask');
  M.walkBy(e + 1.0, [[GATE_X, 258, 16], [GATE_X, SILL, 16]], { pose: 'flask_walk', props: F, zExact: false });
  M.until(on, { pose: 'flask_hold', heading: 0, props: F });
  const wait = [P.ramp.west, P.ramp.foot - 2.6, AZ];
  M.exact().walk([[GATE_X, 266, AZ], [212, 270, AZ], wait], { speed: 0.9, pose: 'flask_walk', props: F });
  T.foot = M.now();
  const flask = S.scripts = [M];
  if (pour) { M.until(up, { pose: 'flask_hold', heading: 0, props: F, sway: 2 }); planPour(k, S, M, T); } else M.hide(M.now() + 0.01);
  // two kohanim with trumpets inside the gate, one on either side, their faces to him
  T.trumpets = [-1, 1].map((s) => {
    const p = [GATE_X + s * 3.6, 266.2 + (s > 0 ? 0.3 : 0), AZ], w = headingOf(p[0], p[1], GATE_X, 259), props = ['trumpet', null];
    const Q = Script.from(e - 1.6, [P.ramp.west + s * 1.4, 273.6 - s, AZ], 180, 'trumpet').exact();
    Q.walk([p], { props }).until(blast, { pose: 'stand', heading: w, props }).until(blast + SET - sec(0.5), { pose: 'blow_trumpet', heading: w, props });
    Q.until(on + 0.12, { pose: 'stand', heading: w, props }).walk([[GATE_X + s * 5.4, 271.5, AZ], [203.4, 279.5 - s, AZ], [196, 279 - s, AZ], ...[...P.way.medichinOut].reverse(), P.doors.medichin], { speed: 1.1, props });
    return Q.hide(Q.now() + 0.01);
  });
  // the people behind him with their lulavim; they go down again
  const n = lean(k.sim) ? 5 : UP.length;
  T.people = UP.slice(0, n).map(([x, y], i) => {
    const lag = (258 - y) * AMAH * 1.18, Q = Script.from(e + 0.42 + sec(lag * 0.2), [x, 243.4 - (i >> 1) * 0.5, stairZ(243.4)], 0, 'with');
    Q.walkBy(e + 1.0 + sec(1 + i * 0.25), [[x, y, stairZ(y)]], { pose: 'lulav_walk', props: LULAV, zExact: false });
    Q.until(on + 1.2 + (n - i) * 0.05, { pose: 'lulav_hold', heading: headingOf(x, y, GATE_X, 264), props: LULAV });
    Q.walk([[x, 243.6, stairZ(243.6)]], { pose: 'lulav_walk', props: LULAV, zExact: false, speed: 0.8 });
    return Q.hide(Q.now() + 0.01);
  });
  T.flask = flask;
  return T;
}
/** the water man goes on: up the ramp, to the left, the pouring with the tamid's wine, down on his heel (Sukkah 48b) */
function planPour(k, S, M, T) {
  const P = S.P, A = P.altar, R = P.ramp, C = A.cupsC, L = win(k.sim, 'libation'), at = S.waterStand, F = ['flask:water/0.9', null];
  const t = T.pour = L ? morningPour(L[0], L[1]) : M.now() + 2.6;                 // the cymbal: the wine leaves the jug
  T.up = M.now();
  M.walk([[R.west, R.foot + 0.6, AZ], [R.west, R.head - 0.8, A.ZT], [R.west, R.head + 0.8, A.ZT], [A.wk.W + 1.6, A.wk.S + 1.2, A.ZT], at], { speed: 0.92, pose: 'flask_walk', props: F });
  const h = headingOf(at[0], at[1], C[0] - WINE_CUP, C[1]), d = clipMin('pour_high'), rel = d * 0.36;
  M.until(t - rel, { pose: 'flask_hold', heading: h, props: F });
  T.raise = t - rel;
  M.act(d, { pose: 'pour_high', phase: [0, 1], heading: h, props: [landing('flask:water/0.9>0', C[0] - WINE_CUP, C[1], C[2] - 0.2), null] });
  M.until(Math.max(t + 0.95, M.now() + 0.02), { pose: 'flask_hold', heading: h, props: ['flask:none', null] });
  M.walk([[A.wk.W + 1.6, A.wk.S + 1.2, A.ZT], [R.west, R.head + 0.8, A.ZT], [R.west, R.head - 0.8, A.ZT], [R.west, R.foot + 0.6, AZ], [R.west, R.foot - 1.4, AZ], [207.5, 275.4, AZ], [203.4, 279.5, AZ], [196, 279, AZ],
    ...[...P.way.medichinOut].reverse(), P.doors.medichin], { speed: 1.0, pose: 'flask_walk', props: ['flask:none', null] });
  M.hide(M.now() + 0.01);
}
/** the Shabbat of the middle days: filled on Friday into a golden barrel and left in a chamber (Sukkah 4:10); from there it comes ⚙ which */
function planShabbat(k, ev, S) {
  const P = S.P, M = Script.from(ev.t0 - 1.2, P.doors.medichin, 0, 'flask').exact(), T = { e: ev.t0, shabbat: true }, F = ['flask:water/0.9', null];
  M.walkBy(ev.t0 + 0.7, [...P.way.medichinOut.slice(0, 2), [196, 279, AZ], [203.4, 279.5, AZ], [207.5, 275.4, AZ], [P.ramp.west, P.ramp.foot - 2.6, AZ]], { pose: 'flask_walk', props: F });
  M.until(ev.t0 + 0.95, { pose: 'flask_hold', heading: 0, props: F });
  planPour(k, S, M, T);
  T.flask = [M];
  return T;
}

// ------------------------------------------------------------------------------------------------ the willow
/** where the branches stand: the altar's base is a whole amah wide along the north and the west only (Middot 3:1), and there they stand on it (Sukkah 45a) */
function stands(few) {
  const N = [], W = [];
  const n = few ? 7 : 12, w = few ? 6 : 10;
  for (let i = 0; i < n; i++) N.push({ at: [203.6 + (27.2 * i) / (n - 1), 337.5 + 0.27], h: 180, foot: [0, -1] });
  for (let i = 0; i < w; i++) W.push({ at: [201 - 0.27, 333.2 - (24.4 * i) / (w - 1)], h: 90, foot: [1, 0] });
  return { N, W };
}
/** the way round, from the east side, always to the right (Zevachim 62b: "every turning is to the right"): amot */
const RING = [[236.5, 316], [236.5, 337.5], [233.5, 341.2], [203, 341.2], [200.1, 339], [200.1, 309.4], [200.3, 302], [203.2, 296], [203.4, 279.5], [207.5, 274], [226.5, 274], [230.5, 282], [231.4, 300], [234.6, 304.5], [236.5, 316]].map(([x, y]) => [x, y, AZ]);
const ring = new SitePath(RING), GAP = 1.75, V_ROUND = 0.8;   // m between two men; m/s

function planWillow(k, ev, S, rounds) {
  const e = ev.t0, P = S.P, few = lean(k.sim), { N, W } = stands(few), T = { e, props: [], men: [] };
  const d = clipMin('branch_set'), GATE = [161.5, 396.6, AZ], way = [[166, 390, AZ], [181, 384.5, AZ], [197.5, 346, AZ]];
  const carry = (st, i) => (i % 2 ? 'willow_tall_b' : 'willow_tall');
  const setDown = (st, i, S0) => { // at S0's now: the branch from his hands to its place
    const t = S0.now(), name = carry(st, i), a = ahead([...st.at, AZ], st.h, BRANCH.ahead, 0.02, AZ + BRANCH.up / AMAH);
    S0.act(d * 0.7, { pose: 'branch_set', phase: [0, 0.7], heading: st.h, props: [name, null] }).act(d * 0.3, { pose: 'branch_set', phase: [0.7, 1], heading: st.h, props: null });
    T.props.push({ name, show: [t + d * 0.7, S.until], keys: [{ t: t + d * 0.7, X: a[0], Y: a[1], Z: a[2], h: st.h }] });
  };
  const file = [...W.map((st) => ({ st, w: true })).reverse(), ...N.map((st) => ({ st })).reverse()].sort((a, b) => (b.w ? 1 : 0) - (a.w ? 1 : 0));
  // the north side begins when the west side stands: the first man goes to the far end, the last to the near one, a little
  // after the rest; at the same moments with few men or many
  const north = (j) => 34 + (2.6 * 11 * j) / (N.length - 1) + (j === N.length - 1 ? 4 : 0);
  file.forEach(({ st, w }, i) => {
    const M = Script.from(e + 0.1 + sec(w ? 2.6 * i : north(i - W.length)), GATE, 200, 'willow').exact(), pr = [carry(st, i), null], o = { pose: 'branch_walk', props: pr, speed: 0.95 };
    if (w) M.walk([...way, [199.7, 341.2, AZ], [199.7, st.at[1], AZ]], o); else M.walk([...way, [201.2, 341.2, AZ], [st.at[0], 341.2, AZ]], o);
    M.act(sec(1.1), { pose: 'branch_hold', heading: st.h, props: pr });
    M.walk([[st.at[0], st.at[1], AZ]], { ...o, speed: 0.6 });
    setDown(st, i, M);
    T.men.push({ M, st, w, i });
  });
  T.stood = Math.max(...T.men.map((q) => q.M.now()));
  // out again: the last of the west side first; the north side by a lane of its own
  for (const { M, st, w, i } of T.men) {
    const back = [[196.4, 347, AZ], [179.8, 385.6, AZ], [164.8, 391, AZ], [160.8, 396.6, AZ]];
    if (w) { M.until(T.stood + sec(2.4 * (W.length - 1 - i)), { pose: 'stand', heading: 90 }); M.walk([[199.9, st.at[1] + 0.4, AZ], [199.7, 341.5, AZ], ...back], { speed: 1.15 }); }
    else M.act(sec(3), { pose: 'stand', heading: 180 }).walk([[st.at[0] - 0.3, 343.4, AZ], [200.6, 343.4, AZ], ...back], { speed: 1.15 });
    M.hide(M.now() + 0.01);
  }
  T.scripts = T.men.map((q) => q.M);
  // two trumpets on the east side
  T.blast = e + (rounds > 1 ? 4.2 : 5.2);
  T.trumpets = [0, 1].map((j) => {
    const p = [240.2, 322.6 - 1.9 * j, AZ], Q = Script.from(e - 1, [240.2, 312 - 1.9 * j, AZ], 0, 'trumpet').exact(), props = ['trumpet', null];
    const t1 = e + (rounds > 1 ? 20 : 11);
    return Q.walk([p], { props }).until(T.blast, { pose: 'stand', heading: 270, props }).until(T.blast + SET - sec(0.5), { pose: 'blow_trumpet', heading: 270, props }).until(t1, { pose: 'stand', heading: 270, sway: 6, seed: j, props }).walk([[240.2, 306 - j, AZ]], { props }).hide(t1 + 0.6);
  });
  // the circuits
  const n = few ? 6 : 10, t0 = e + (rounds > 1 ? 5 : 6), D = ring.length * rounds;
  T.go = { n, t0, D, v: V_ROUND * 60, t1: t0 + D / (V_ROUND * 60) };
  return T;
}
const _p = {}, _a = {}, _b = {};
/** the men who go round: each keeps his place in the file; before and after it they stand where they began and end */
function rounds(k, S, T, m) {
  const G = T.go, t = m + T.e, u = Math.max(0, Math.min(G.D, (t - G.t0) * G.v)), L = ring.length;
  for (let i = 0; i < G.n; i++) {
    const s = S.round.slot(i), d = u - i * GAP + G.n * GAP * 0.5 + L, at = ((d % L) + L) % L, moving = t > G.t0 && t < G.t1;
    ring.sample(at, _p); ring.sample((at + L - 0.4) % L, _a); ring.sample((at + 0.4) % L, _b);
    s.show().place(_p.X, _p.Y, AZ);
    if (moving) s.heading(headingOf(_a.X, _a.Y, _b.X, _b.Y)).pose('lulav_walk', k.ctx.people.util.phaseFor(s.ensure(), 'lulav_walk', d));
    else s.heading(270).pose('lulav_hold');
    s._sr === LULAV[0] || (s.ensure().setProps(...LULAV), (s._sr = LULAV[0]));
  }
}
const KIDS = [[247.2, 351.6], [248.6, 352.9], [247.0, 354.3], [249.2, 350.4], [248.9, 355.4], [250.3, 353.7]];
function planKids(k, ev) {
  const t = ev.t0 + 20, items = [], men = KIDS.map(([x, y], i) => {
    const h = 262 + 9 * Math.sin(i * 5), at = [x, y, 13.5], M = Script.from(ev.t0 - 1, at, h, 'kid').exact(), t1 = t + 0.12 + 0.11 * i, dn = clipMin('reach_down');
    M.until(t1, { pose: 'lulav_hold', props: ['lulav_small', 'etrog'], sway: 14, seed: i });
    M.act(dn * 0.55, { pose: 'reach_down', phase: [0, 0.55], props: ['lulav_small', 'etrog'] }).act(dn * 0.45, { pose: 'reach_down', phase: [0.55, 1], props: [null, 'etrog'] });
    const q = ahead(at, h, 0.36, 0.12);
    items.push({ name: 'lulav_small', show: [t1 + dn * 0.55, ev.t0 + 27], keys: [{ t: t1, X: q[0], Y: q[1], Z: 13.5, h: h + 60 * (i % 3) }] });
    M.act(0.7, { pose: 'eat', props: ['etrog', null] }).until(ev.t0 + 26.9, { pose: 'eat', props: ['etrog_eaten', null], sway: 10, seed: i + 9 });
    return M;
  });
  return { men, items, t };
}

const willowPart = (n) => ({
  lead: 1.5, lag: n > 1 ? 4 : 3,
  init: (k) => {
    const { ctx, sim } = k, few = lean(sim);
    return {
      P: places(ctx), out: {}, f: { men: [], tr: [], kid: [] },
      men: sim.pool({ name: `willow-${n}`, role: 'kohen', count: few ? 13 : 22, seed: 0x9310, importance: 3, scale: 1 }),
      tr: sim.pool({ name: `willow-trumpets-${n}`, role: 'kohen', count: 2, seed: 0x9340, importance: 3 }),
      round: sim.pool({ name: `willow-round-${n}`, role: 'kohen', count: few ? 6 : 10, seed: 0x9350, importance: 3 }),
      people: ['israelSouth', 'israelNorth'].map((a, i) => new CourtCrowd(sim, a, { count: 44, seed: 60 + i, roles: { israelite: 6, elder: 1 } })),
      ...(n > 1 ? { kids: sim.pool({ name: 'etrog-children', role: 'child', count: KIDS.length, seed: 0x9360, importance: 3 }), kidProps: new FreeProps(ctx) } : {}),
    };
  },
  plan: (k, ev, S) => {
    S.until = k.z.sunset;
    const T = planWillow(k, ev, S, n);
    k.own.branches.setPlan(T.props); k.own.stood = [T.props.length ? ev.t0 : NaN, S.until];
    if (n > 1) { T.kids = planKids(k, ev); S.kidProps.setPlan(T.kids.items); }
    return T;
  },
  update(k, m, S, ev) {
    const { ctx, t, say } = k, T = S.plan, B = [220, 337, 20];
    if (!T) return;
    runScripts(ctx, S.men, T.scripts, t, S.out, S.f.men);
    runScripts(ctx, S.tr, T.trumpets, t, S.out, S.f.tr);
    if (t < T.go.t1 + 0.9) rounds(k, S, T, m);
    withLulav(ctx, S.people);
    if (n > 1) { runScripts(ctx, S.kids, T.kids.men, t, S.out, S.f.kid); S.kidProps.update(t); }
    say(`suk-willow-${n}`, ev.t0 + 1, B, TEXT.willow, { id: 'suk-willow', dur: 10, range: 70 });
    say(`suk-willow-blow-${n}`, T.blast, [240, 321, 18], TEXT.willowBlow, { id: 'suk-willow-blow', dur: 7, range: 90, sound: ['trumpet-set', [240, 321, 19]] });
    say(`suk-round-${n}`, T.go.t0 + 0.05, [236, 330, 18], n > 1 ? TEXT.rounds : TEXT.round, { id: 'suk-round', dur: 11, range: 90 });
    if (n > 1) {
      say('suk-ana', T.go.t0 + 2.1, [236, 330, 18], TEXT.round, { id: 'suk-round', dur: 10, range: 90 });
      say('suk-beauty', T.go.t1 + 0.05, [236, 325, 18], TEXT.beauty, { id: 'suk-beauty', dur: 10, range: 90 });
      say('suk-children', T.kids.t + 0.15, [248, 353, 14], TEXT.children, { id: 'suk-children', dur: 10, range: 60 });
    }
  },
  hide: (k, S) => S.kidProps?.hideAll(),
});

export default festivalModule({
  importance: 3,
  always: true,                                    // the branches stay against the altar till evening
  bounds: [[158, 242, 0], [256, 400, 30]],
  init({ ctx, sim }) {
    addSukkotPeople(ctx);
    return { branches: new FreeProps(ctx), stood: null };
  },
  update({ ctx, t }, own) {
    if (own.date !== ctx.time.dateString) { own.date = ctx.time.dateString; own.stood = null; own.branches.hideAll(); }
    if (own.stood) { if (near(t, own.stood[0], own.stood[1], 0, 1)) own.branches.update(t); else own.branches.hideAll(); }
  },
  release: (k, own) => own.branches.hideAll(),
  parts: {
    'sukkot-water-gate': {
      lead: 2, lag: 8,
      init: ({ ctx, sim }) => ({
        P: places(ctx), waterStand: [203.68, 308.98, 25], out: {}, f: [[], [], []],
        man: sim.pool({ name: 'water-flask', role: 'kohen', count: 1, seed: 0x9300, importance: 3 }),
        tr: sim.pool({ name: 'water-trumpets', role: 'kohen', count: 2, seed: 0x9302, importance: 3 }),
        people: sim.pool({ name: 'water-people', role: 'israelite', count: lean(sim) ? 5 : UP.length, seed: 0x9304, importance: 1 }),
      }),
      plan: planGate,
      update({ ctx, t, say }, m, S, ev) {
        const T = S.plan;
        runScripts(ctx, S.man, T.flask, t, S.out, S.f[0]);
        runScripts(ctx, S.tr, T.trumpets, t, S.out, S.f[1]);
        runScripts(ctx, S.people, T.people, t, S.out, S.f[2]);
        say('suk-gate', T.blast, [GATE_X, 263, 17], TEXT.gate, { id: 'suk-gate', dur: 9, range: 70, sound: ['trumpet-set', [GATE_X, 266, 19]] });
      },
    },
    'sukkot-water-pouring': {
      lead: 2, lag: 4,
      init: ({ ctx, sim }) => ({ P: places(ctx), waterStand: [203.68, 308.98, 25], out: {}, f: [], man: sim.pool({ name: 'water-shabbat', role: 'kohen', count: 1, seed: 0x9300, importance: 3 }) }),
      // on every other day he is the man who came in by the gate
      plan: (k, ev, S) => (k.sim.events.some((x) => x.id === 'sukkot-water-gate') ? null : planShabbat(k, ev, S)),
      update(k, m, S, ev) {
        const { ctx, t, say } = k, T = S.plan || k.parts['sukkot-water-gate'].plan;
        if (S.plan) runScripts(ctx, S.man, T.flask, t, S.out, S.f);
        if (!T) return;
        say('suk-ramp', T.up + 0.2, [210, 292, 20], TEXT.ramp, { id: 'suk-ramp', dur: 9, range: 70 });
        say('suk-raise', T.raise - sec(1), [204, 308, 26], TEXT.raise, { id: 'suk-raise', dur: 6, range: 90 });
        say('suk-both', T.pour + sec(5), [204, 308, 26], TEXT.both, { id: 'suk-both', dur: 10, range: 90 });
      },
    },
    'sukkot-aravah': willowPart(1),
    'hoshana-circuits': willowPart(7),
  },
});
