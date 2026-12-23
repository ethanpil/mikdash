// Shavuot (Vayikra 23:15–21; Menachot 5:6, 11; Rambam TuM 8) and the first fruits, which are brought from this day on
// (Bikkurim 1:3, 3:2–8; Rambam Bikkurim 3–4). docs/decisions/festivals.md "Pesach, the omer, Shavuot".
import { festivalModule, CourtCrowd } from '../festival/kit.js';
import { places } from '../g2/places.js';
import { places as songPlaces } from '../g3/places.js';
import { Script, ahead, headingOf, runScripts, evalScript, applyFigure, phaseFn, setLead, FreeProps, clipMin } from '../g2/lib.js';
import { buildMusaf } from '../g7/plan.js';
import { specOf } from '../g7/rounds.js';
import { createMusafStage } from '../g7/stage.js';
import { chuldahLine } from '../g4/mount.js';
import { addFestivalPeople } from '../../../people/festival.js';
import { ARMS_LOAD, wavePhase } from '../../../people/festival-clips.js';
import { WAVE_UNDER } from '../../../people/clips.js';
import { AMAH } from '../../../core/units.js';
import { Held, from } from './held.js';

const Z = 16, EY = 13.5;
const TEXT = {
  wave: { en: 'His hands beneath the two living lambs and the two loaves, he waves them: out and back, up and down (Menachot 5:6)', he: 'מֵבִיא שְׁנֵי כְבָשִׂים וּמַנִּיחַ שְׁתֵּי הַלֶּחֶם… וּמֵנִיף: מוֹלִיךְ וּמֵבִיא, מַעֲלֶה וּמוֹרִיד' },
  again: { en: 'The breast and the thigh of the lambs are laid with the two loaves, and all are waved once more (Rambam TuM 8:11)', he: 'וּמַנִּיחָן בְּצַד שְׁתֵּי הַלֶּחֶם… וּמְנִיפָן' },
  animals: { en: 'With the bread come a bull, two rams, seven lambs and a goat, besides the musaf of the day (Rambam TuM 8:1)', he: 'וְהִקְרַבְתֶּם עַל הַלֶּחֶם' },
  kg: { en: 'The High Priest takes one of the two loaves (Rambam TuM 8:11)', he: 'כֹּהֵן גָּדוֹל נוֹטֵל אַחַת מֵהֶן' },
  share: { en: 'The second loaf is shared among all the watches (Rambam TuM 8:11)', he: 'וְהַשְּׁנִיָּה מִתְחַלֶּקֶת לְכָל הַמִּשְׁמָרוֹת' },
  ox: { en: 'The ox goes before them, its horns overlaid with gold and a wreath of olive on its head, and the flute plays (Bikkurim 3:3)', he: 'וְהַשּׁוֹר הוֹלֵךְ לִפְנֵיהֶם, וְקַרְנָיו מְצֻפּוֹת זָהָב, וַעֲטֶרֶת שֶׁל זַיִת בְּרֹאשׁוֹ. הֶחָלִיל מַכֶּה לִפְנֵיהֶם' },
  peace: { en: 'The officers of the Temple come out to meet them (Bikkurim 3:3)', he: 'הַפַּחוֹת, הַסְּגָנִים וְהַגִּזְבָּרִים יוֹצְאִים לִקְרָאתָם' },
  shoulder: { en: 'At the Temple Mount each takes his basket on his own shoulder, even King Agrippa (Bikkurim 3:4)', he: 'אֲפִלּוּ אַגְרִפַּס הַמֶּלֶךְ נוֹטֵל הַסַּל עַל כְּתֵפוֹ וְנִכְנָס' },
  read: { en: '"I declare today to the Lord your God": he reads with the basket still on his shoulder (Bikkurim 3:6)', he: 'הִגַּדְתִּי הַיּוֹם לַה׳ אֱלֹהֶיךָ' },
  under: { en: 'He holds the basket by its rim, and the kohen puts his hand beneath it and waves it (Bikkurim 3:6)', he: 'מוֹרִיד הַסַּל מֵעַל כְּתֵפוֹ וְאוֹחֲזוֹ בִשְׂפָתָיו, וְכֹהֵן מַנִּיחַ יָדוֹ תַּחְתָּיו וּמְנִיפוֹ' },
  down: { en: 'They set the baskets beside the altar, bow down and go out (Bikkurim 3:6)', he: 'וּמַנִּיחוֹ בְּצַד הַמִּזְבֵּחַ, וְהִשְׁתַּחֲוָה וְיָצָא' },
};
const S16 = (t0, p, h, name) => Script.from(t0, p, h, name).exact();
const phaseAt = (t, t0, rate) => { const p = (t - t0) * 60 * rate; return p - Math.floor(p); };
/** evaluate and draw one script on one slot; the figure's state (X, Y, h, vis) */
function play(ctx, slot, script, t, out, fns, i) { evalScript(script, t, out, fns[i] ||= phaseFn(ctx, slot)); applyFigure(slot, out); return out; }

// ---------------------------------------------------------------------------------------------- the two loaves
const WAVE_AT = [237.4, 333.4, Z], WAVE_H = 292;       // east of the altar, his face toward the Heichal ⚙
const LAMB = [{ z: -0.56 }, { z: -0.27 }];              // the two side by side across his forearms (m before him)
const DN = 0.045, UP = 0.035, BEND = 0.55, RISE = 0.04;
/** a beast on a man's arms: no shadow of its own under it (people's contact shadows) */
const aloft = (sl, on) => { if (sl.actor) sl.actor.aloft = on; };
const WAVE = 5 / 0.14 / 60;                             // five times out and back, up and down: 36 s
function planLoaves(e) {
  const T = { up: e + 2.1, w0: e + 3, w1: e + 3 + WAVE, off: e + 4.2, w2: e + 6.6, w3: e + 6.6 + WAVE };
  Object.assign(T, { on1: T.up + 0.3, off1: T.w1 + 0.2, on2: T.w2 - 0.4, off2: T.w3 + 0.25 });
  // he who waves: his arms beneath, first the lambs and the bread, then the bread with the breast and the thigh
  const W = S16(e + 0.7, [235.6, 306, Z], 0, 'waver').walkAt(e + 1.4, [[236.6, 326, Z], WAVE_AT]);
  W.until(T.up - 0.35, { pose: 'stand', heading: 20, sway: 8, seed: 5 });
  W.until(T.up, { pose: 'carry_arms', heading: WAVE_H });
  W.until(T.w0, { pose: 'carry_arms', heading: WAVE_H });
  W.until(T.w1, { pose: 'wave_arms', heading: WAVE_H, phase: (t) => phaseAt(t, T.w0, 0.14) });
  W.until(T.off, { pose: 'carry_arms', heading: WAVE_H });
  W.until(T.w2 - 0.7, { pose: 'stand', heading: 350, sway: 8, seed: 6 });
  W.until(T.w2, { pose: 'carry_arms', heading: WAVE_H });
  W.until(T.w3, { pose: 'wave_arms', heading: WAVE_H, phase: (t) => phaseAt(t, T.w2, 0.14) });
  W.until(T.off2 + 0.3, { pose: 'carry_arms', heading: WAVE_H });
  W.until(T.off2 + 0.8, { pose: 'stand', heading: 230, sway: 6, seed: 7 });
  W.walk([[236.6, 326, Z], [236, 300, Z]], { speed: 0.9 });
  // the two who lead the lambs, and set them on his arms
  const LT = [];      // LT: for each lamb, off its feet from … to, down again from … to
  const lead = [0, 1].map((i) => {
    const at = [WAVE_AT[0] - 1.1 + i * 2.7, WAVE_AT[1] + 3.4 - i * 0.7, Z];
    const L = S16(e + 0.85 + i * 0.12, [238.2, 372 + i * 2, Z], 180, 'lamb-lead').walk([[238.2 + i * 0.6, 345, Z], at], { speed: 0.72, pose: 'lead_walk' });
    // the lamb stands across before him: he bends, and comes up with it on his arms; steps up, and lays it on the other's; and so
    // back again, till it stands on its feet
    const lay = [WAVE_AT[0] + [-1.3, 0.35][i], WAVE_AT[1] + [2.1, 1.85][i], Z], face = { face: WAVE_AT }, up = T.up - 0.42;
    L.until(up - DN, { pose: 'lead', ...face }); L.act(DN, { pose: 'reach_down', phase: [0, BEND], ...face });
    LT.push([L.now(), L.now() + RISE]); L.act(RISE, { pose: 'carry_arms', ...face });
    L.until(T.up - 0.18, { pose: 'carry_arms', ...face }); L.walk([lay], { speed: 0.5, pose: 'carry_arms_walk' }); L.until(T.up + 0.03, { pose: 'carry_arms', ...face });
    L.walk([at], { speed: 0.4 }); L.until(T.off - 0.16, { pose: 'stand', ...face, sway: 5, seed: 20 + i });
    L.walk([lay], { speed: 0.5 }); L.until(T.off + 0.05, { pose: 'carry_arms', ...face });
    L.walk([at], { speed: 0.5, pose: 'carry_arms_walk' }); L.until(T.off + 0.3, { pose: 'carry_arms', ...face });
    LT[i].push(L.now(), L.now() + RISE); L.act(RISE, { pose: 'reach_down', phase: [0, BEND], ...face }); L.act(UP, { pose: 'reach_down', phase: [BEND, 1], ...face });
    L.walk([[238.4 + i * 0.7, 345, Z], [238.2, 374 + i * 2, Z]], { speed: 0.78, pose: 'lead_walk' });
    return L;
  });
  const lambs = [0, 1].map((i) => {
    const a = lead[i].steps[0], m = [WAVE_AT[0] - 1.1 + i * 2.7, WAVE_AT[1] + 3.4 - i * 0.7, Z], hm = headingOf(m[0], m[1], WAVE_AT[0], WAVE_AT[1]), end = ahead(m, hm, 0.42, 0, Z);
    const L = S16(lead[i].t0, [238.2, 373.7 + i * 2, Z], 180, 'lamb').walk([[238.2 + i * 0.6, 346.6, Z], end], { until: lead[i].t0 + a.u1, pose: 'walk_led' });
    L.until(LT[i][3] + 0.05, { pose: 'stand_led', heading: hm + 90 });
    L.walk([[238.4 + i * 0.7, 343.4, Z], [238.2, 372.3 + i * 2, Z]], { until: lead[i].now(), pose: 'walk_led' });
    return L;
  });
  // the bread, a loaf on each man's palms; laid on, taken off again, and laid on once more
  const bread = [0, 1].map((i) => {
    // they wait at his left, clear of the lambs' men, step up to lay the loaf on, and step back
    const at = [WAVE_AT[0] - 3.1 + i * 2.1, WAVE_AT[1] - 3.4 - i, Z], lay = [WAVE_AT[0] - 1.75 + i * 1.2, WAVE_AT[1] - 1.05 - i * 0.8, Z], LO = { props: ['shtei_halechem', null] };
    const B = S16(e + 0.9 + i * 0.1, [235 + i * 0.9, 296 - i * 2, Z], 0, 'bread').walk([[236.4 + i * 0.4, 312, Z], at], { speed: 0.85, pose: 'carry_two_walk', ...LO });
    const F = { face: WAVE_AT }, on = (t) => { B.walkAt(t - 0.02, [lay], { speed: 0.5, pose: 'carry_two_walk', ...LO, wait: { pose: 'carry_two', ...F, ...LO } }); B.until(t, { pose: 'carry_two', ...F, ...LO }); B.act(0.03, { pose: 'carry_two', ...F }); B.walk([at], { speed: 0.4 }); };
    const off = (t) => { B.walkAt(t - 0.02, [lay], { speed: 0.5, wait: { pose: 'stand', ...F, sway: 5, seed: 30 + i } }); B.until(t, { pose: 'carry_two', ...F }); B.act(0.03, { pose: 'carry_two', ...F, ...LO }); B.walk([at], { speed: 0.4, pose: 'carry_two_walk', ...LO }); };
    on(T.on1 + i * 0.12); off(T.off1 + i * 0.12); on(T.on2 + i * 0.12); off(T.off2 + i * 0.12);
    B.until(T.off2 + 0.35 + i * 0.12, { pose: 'carry_two', ...F, ...LO });
    B.walk([[236.8 + i, 316, Z], [236, 300 - i * 2, Z]], { speed: 0.9, pose: 'carry_two_walk', ...LO });
    return B;
  });
  // the breast and the thigh, brought from the north
  const parts = [0, 1].map((i) => {
    const at = [WAVE_AT[0] - 1.5 + i * 3.4, WAVE_AT[1] + 3 - i * 0.6, Z], lay = [WAVE_AT[0] + [-0.95, 0.4][i], WAVE_AT[1] + [1.5, 1.2][i], Z];
    const PR = { props: [i ? 'limb' : 'limb_chazeh', null] }, F = { face: WAVE_AT }, on = T.w2 - 0.16 + i * 0.08, off = T.w3 + 0.2;
    const B = S16(T.w2 - 1.1 + i * 0.1, [238.6, 372 + i * 2, Z], 180, 'parts').walk([[238.4 + i * 0.5, 346, Z], at], { speed: 0.95, pose: 'carry_walk', ...PR });
    const lays = (t, p, q) => { B.until(t - DN, { pose: p === PR ? 'carry' : 'stand', ...F, ...p }); B.act(DN, { pose: 'reach_table', phase: [0, BEND], ...F, ...p }); B.act(UP, { pose: 'reach_table', phase: [BEND, 1], ...F, ...q }); };
    // each steps up to lay it on the bread, steps back, and comes to take it off again
    B.walkAt(on - 0.09, [lay], { speed: 0.5, pose: 'carry_walk', ...PR, wait: { pose: 'carry', ...F, ...PR } }); lays(on, PR, {});
    B.walk([at], { speed: 0.4 }); B.walkAt(off - 0.09, [lay], { speed: 0.5, wait: { pose: 'stand', ...F, sway: 5, seed: 40 + i } }); lays(off, {}, PR);
    B.walk([at], { speed: 0.5, pose: 'carry_walk', ...PR }); B.until(T.off2 + 0.4, { pose: 'carry', ...F, ...PR });
    B.walk([[238.8 + i * 0.5, 346, Z], [238.6, 372, Z]], { speed: 0.95, pose: 'carry_walk', ...PR });
    return B;
  });
  return { T, LT, W, lead, lambs, bread, parts, kohanim: [W, ...lead, ...bread, ...parts] };
}

// ---------------------------------------------------------------------------------------------- the sharing
const SHARERS = 16;
/** the second loaf lies on its bearer's palms and grows shorter as it is given out: LOAF = its length left (props.js shtei_halechem, _2 … _4 ⚙) */
function planShare(e) {
  const at = [240, 301, Z], step = 0.32, T0 = e + 3.1, g = clipMin('give');
  const ST = { props: ['shtei_halechem', null] };
  // the High Priest comes first, and the first loaf is laid on his palms
  const Gp = [at[0] + 0.3, at[1] + 4.2, Z], face1 = 180, Ap = ahead(Gp, 180, 0.78, 0, Z);
  const G = S16(e + 0.7, [240.6, 324, Z], 180, 'kohen-gadol').walk([Gp], { speed: 0.8 });
  const A = S16(e + 0.5, [236.8, 320, Z], 180, 'loaf-1').walk([[237.6, 304, Z], Ap], { speed: 0.85, pose: 'carry_two_walk', ...ST });
  const tG = e + 1.95;
  A.until(tG, { pose: 'carry_two', heading: 0, ...ST }).act(0.09, { pose: 'carry_two', heading: 0 }).walk([[238.4, 303.4, Z], [236.6, 322, Z]], { speed: 0.9 });
  G.until(tG - 0.06, { pose: 'stand', heading: face1 }).until(tG, { pose: 'carry_two', heading: face1 }).act(0.06, { pose: 'carry_two', heading: face1, ...ST }).act(0.1, { pose: 'carry_two', heading: face1, ...ST }).walk([[241, 312, Z], [240.6, 332, Z]], { speed: 0.75, pose: 'carry_two_walk', ...ST });
  // the second on another's palms; one who stands before him breaks a piece from it for each man in turn
  const Bp = [at[0] - 0.4, at[1] - 1.6, Z], Dp = ahead(Bp, 60, 0.8, 0, Z);
  const B = S16(e + 0.9, [235.8, 322, Z], 180, 'loaf-2').walk([[237, 306, Z], Bp], { speed: 0.85, pose: 'carry_two_walk', ...ST });
  const D = S16(e + 1.6, [238.4, 316, Z], 180, 'sharer').walk([[238.8, 306, Z], Dp], { speed: 0.9 });
  const spots = [ahead(Dp, 150, 0.86, 0, Z), ahead(Dp, 330, 0.86, 0, Z)];
  const men = Array.from({ length: SHARERS }, (_, i) => {
    const side = i % 2, r = i >> 1, tk = T0 + i * step, home = [at[0] + 0.9 + (r % 2) * 0.9 - (side ? 0.4 : 0), side ? at[1] + 1.8 + r * 1.05 : at[1] - 3.8 - r * 1.05, Z], spot = spots[side], M = S16(e + 1.3 + i * 0.04, [241.6 - (i % 2) * 0.8, side ? 326 : 279, Z], side ? 180 : 0, 'watch');
    M.walk([home], { speed: 0.95 }).walkAt(tk - 0.06, [spot], { speed: 0.9, wait: { pose: 'stand', face: at, sway: 8, seed: i } });
    M.act(g * 0.6, { pose: 'give', phase: [0, 0.6], face: Dp }); M.act(g * 0.4, { pose: 'give', phase: [0.6, 1], face: Dp, props: ['loaf_piece', null] });
    const eat = side ? [at[0] - 3.4 - (r % 2) * 1.6, at[1] + 3.4 + (r % 4) * 1.6, Z] : [at[0] - 6.2 - (r % 2) * 1.6, at[1] - 5 - (r % 4) * 1.6, Z];      // (clear of the hearth)
    M.walk([[spot[0] - 0.9, spot[1] + (side ? 1 : -0.4), Z], ...(side ? [] : [[234.4, at[1] - 2.4, Z]]), eat], { speed: 0.9, props: ['loaf_piece', null] });
    const V = { pose: 'eat', face: [Bp[0] - 2, Bp[1]] }, L = { props: ['loaf_piece', null] };
    M.until(M.now() + 1.4, { ...V, ...L }); M.act(0.035, { ...V, phase: [0, 0.42], ...L }).act(0.048, { ...V, phase: [0.42, 1] });      // (the last of it)
    M.walk([[234.6, eat[1], Z], [235, side ? 328 : 277, Z]], { speed: 0.9 });
    return M;
  });
  for (let i = 0; i < SHARERS; i++) {
    const tk = T0 + i * step, F = [spots[i % 2][0], spots[i % 2][1]], P = { props: ['loaf_piece', null] };
    D.until(tk - 0.09 - g, { pose: 'stand', heading: 240 });
    D.act(g * 0.6, { pose: 'give', phase: [0, 0.6], heading: 240 }).act(g * 0.4, { pose: 'give', phase: [0.6, 1], heading: 240, ...P });
    D.until(tk - 0.06, { pose: 'stand', face: F, ...P });
    D.act(g * 0.6, { pose: 'give', phase: [0, 0.6], face: F, ...P }); D.act(g * 0.4, { pose: 'give', phase: [0.6, 1], face: F });
    // (short steps where it grows shorter: he keeps it before him, he does not bend to it)
    const H = { pose: 'carry_two', heading: 60, props: [LOAF[(i * 4 / SHARERS) | 0], null] };
    B.until(tk - 0.155, H).until(tk - 0.095, H); if (i < SHARERS - 1) B.act(0.06, { ...H, props: [LOAF[((i + 1) * 4 / SHARERS) | 0], null] });
  }
  B.act(0.06, { pose: 'carry_two', heading: 60 }).act(0.3, { pose: 'stand', heading: 60 }).walk([[237, 306, Z], [236, 322, Z]], { speed: 0.9 });
  D.act(0.2, { pose: 'stand', heading: 240 }).walk([[238.8, 306, Z], [238, 320, Z]], { speed: 0.9 });
  return { kg: [G], men: [A, B, D, ...men], e };
}
const LOAF = ['shtei_halechem', 'shtei_halechem_3', 'shtei_halechem_2', 'shtei_halechem_1'];

// ---------------------------------------------------------------------------------------------- the first fruits on the Mount
const COMPANY = 6, COMPANIES = 3, BRINGERS = COMPANY * COMPANIES;
const BASKETS = ['bikkurim_willow', 'bikkurim_willow', 'bikkurim_silver', 'bikkurim_willow', 'bikkurim_gold', 'bikkurim_willow', 'bikkurim_willow', 'bikkurim_willow'];
const MOUTH = 335;                                      // the eastern of the two southern passages: in by the right
const STAND = (n) => { const r = n % 6, c = Math.floor(n / 6); return [429.5 + c * 2.7, 318.5 + r * 2.3, 0]; };
function planMount(e) {
  const way = [[MOUTH, 82, 0], [352, 112, 0], [432, 236, 0], [434, 300, 0]], men = [];
  const out = { men, e };
  for (let n = 0; n < BRINGERS; n++) {
    const c = Math.floor(n / COMPANY), r = n % COMPANY, side = (r % 2 ? 1 : -1) * 1.15, t0 = e + 0.7 + c * 3.4 + (r >> 1) * 0.055 + (r % 2) * 0.012, b = BASKETS[n % BASKETS.length];
    const S = Script.from(t0, [MOUTH + side * 0.7, 60, -4], 0, 'bringer');
    const q = STAND(n), bare = [null, null], H = { props: [b, null] };
    void bare;
    // before the Mount another may carry it for him: he comes with it in his two arms (Bikkurim 3:4)
    S.walk([[MOUTH + side * 0.7, 72, 0], ...way.map(([x, y]) => [x + side * 0.8, y - side * 0.6, 0]), [q[0] + 1.5, q[1] - 2, 0], q], { speed: 0.78, pose: 'carry_walk', zExact: false, ...H });
    S.until(e + 17 + n * 0.16, { pose: 'carry', heading: 270, sway: 6, seed: n, ...H });
    S.act(0.5, { pose: 'carry_shoulder', heading: 270, ...H });
    // and in, by the twelve steps, with it on his shoulder
    S.walkAt(e + 19.4 + n * 0.3, [[420, 328 + (n % 2) * 4, 0], [408.5, 328.4 + (n % 2) * 4, 0]], { speed: 0.95, pose: 'carry_shoulder_walk', wait: { pose: 'carry_shoulder', heading: 270, ...H }, ...H });
    S.walk([[399.6, 328.4 + (n % 2) * 4, 6], [340, 328.6 + (n % 2) * 3.8, 6]], { speed: 0.95, pose: 'carry_shoulder_walk', zExact: false, ...H });
    men.push(S);
  }
  // the ox before them, a man at its halter, the flute at its side
  const Lp = [[MOUTH, 82, 0], [352, 112, 0], [432, 236, 0], [434, 303, 0], [426.6, 316.4, 0]], t0 = e + 0.45;
  out.driver = Script.from(t0, [MOUTH, 64, -4], 0, 'driver').walk([[MOUTH, 72, 0], ...Lp], { speed: 0.78, pose: 'lead_walk', zExact: false });
  const tA = out.driver.now();
  out.driver.until(e + 27.5, { pose: 'lead', heading: 300, sway: 8, seed: 3 });
  out.ox = Script.from(t0 + 0.055, [MOUTH, 63, -4], 0, 'ox').walk([[MOUTH, 72, 0], ...Lp.slice(0, -1), [428.9, 312.6, 0]], { until: tA + 0.03, pose: 'walk_led', zExact: false });
  out.ox.until(e + 27.5, { pose: 'stand_led', heading: 318, sway: 4, seed: 9 });
  out.flute = Script.from(t0 - 0.03, [MOUTH + 1.4, 66, -4], 0, 'flute').walk([[MOUTH + 1.4, 72, 0], ...Lp.map(([x, y]) => [x + 2.4, y + 0.6, 0]).slice(0, -1), [423.4, 319.5, 0]], { until: tA - 0.05, pose: 'walk', zExact: false, props: ['chalil', null] });
  out.flute.until(e + 27.5, { pose: 'play_chalil', heading: 200, props: ['chalil', null] });
  out.playing = [tA - 0.05, e + 27];
  // the officers come out to meet them: the rank of the one who comes is as the rank of those who enter (Bikkurim 3:3)
  out.officers = [0, 1, 2].map((i) => {
    const O = Script.from(e + 13 + i * 0.05, [380, 329 + i * 1.5, 6], 90, 'officer').walk([[399.6, 329 + i * 1.5, 6], [408.5, 329 + i * 1.5, 0], [420.8, 324.4 + i * 2.6, 0]], { speed: 1.05, zExact: false });
    O.until(e + 17.4, { pose: i ? 'stand' : 'raise_hands_low', heading: 95, sway: 4, seed: i });
    O.until(e + 19 + i * 0.1, { pose: 'stand', heading: 95, sway: 8, seed: i + 7 });
    O.walk([[408.5, 326.4 + i * 1.3, 0], [399.6, 326.4 + i * 1.3, 6], [370, 326 + i * 1.3, 6]], { speed: 1.0, zExact: false });
    return O;
  });
  return out;
}

// ---------------------------------------------------------------------------------------------- the first fruits in the court
const READERS = 8;
/** the line west of the ramp where they stand, and where each basket is set down beside the altar (south of the SW corner) ⚙ */
const LINE = (i) => [(i > 3 ? 195.4 : 203.4) + (i % 4) * (i > 3 ? 0.9 : 1), 291.6 + (i % 4) * 2.7, Z];      // (either side of the amah's channel, X 198.5–199.5)
const DOWN = (i) => [201.5 + (i % 4) * 1.4, 302.5 - (i >> 2) * 1.3, Z];
function planCourt(e) {
  const men = [], koh = [0, 1, 2].map((j) => S16(e + 0.05 + j * 0.06, [262, 331 + (j % 2) * 1.4, EY], 270, 'waver')    // (they come in before them)
    .walk([[250, 330.5, EY], [239.5, 327, Z], [237.6, 303, Z], [234.6, 296, Z], [231, 272.8, Z], [212 + j * 1.3, 272.4, Z]], { speed: 1.15, zExact: false })), items = [];
  const D = WAVE_UNDER.partner / AMAH;
  for (let i = 0; i < READERS; i++) {
    const b = BASKETS[i % BASKETS.length], H = { props: [b, null] }, q = LINE(i), T = e + 5 + i * 1.9, S = Script.from(e + 0.2 + i * 0.16, [262, 329 + (i % 2) * 3, EY], 270, 'reader');
    S.walk([[250, 329.5 + (i % 2) * 2, EY], [239.5, 327, Z], [237.6, 303, Z], [234.6, 296, Z], [231, 273.6 - (i % 2) * 1.2, Z], [207.2, 272.4 - (i % 2), Z]], { speed: 1.1, pose: 'carry_shoulder_walk', zExact: false, ...H });
    S.walk([[i > 3 ? 196.4 : 203.2, 276.4, Z], [q[0], q[1] - 0.6, Z], q], { speed: 0.9, pose: 'carry_shoulder_walk', zExact: true, ...H });
    S.until(T + 0.75, { pose: 'carry_shoulder', heading: 340, sway: 3, seed: i, ...H });
    S.until(T + 0.9, { pose: 'carry', heading: 270, ...H });
    S.until(T + 1.5, { pose: 'wave_basket', heading: 270, phase: (t) => phaseAt(t, T + 0.9, 0.4), ...H });
    S.until(e + 22 + i * 0.12, { pose: 'carry', heading: 335, sway: 3, seed: i, ...H });
    const d = DOWN(i), st = [d[0], d[1] - 0.86, Z];
    S.walk([[(q[0] + st[0]) / 2, 300 - (i % 2) * 0.4, Z], st], { speed: 0.8, pose: 'carry_walk', zExact: true, ...H });
    // he bends with it in both hands till it stands on the floor
    const c = ahead(S.cur, 0, 0.32, 0, Z + 0.92 / AMAH), t0 = S.now();
    items.push({ name: b, show: [t0, e + 31], keys: [{ t: t0, X: c[0], Y: c[1], Z: c[2], h: 0 }, { t: t0, X: d[0], Y: d[1], Z: Z + 0.01, h: 0, lerp: true, dur: DN }] });
    S.act(DN, { pose: 'reach_down', phase: [0, BEND], heading: 0 }).act(UP, { pose: 'reach_down', phase: [BEND, 1], heading: 0 });
    const row = [q[0] + (i > 3 ? -1.5 : 0.4), 285 + (i % 4) * 4.2, Z];
    S.walk([row], { speed: 0.9, zExact: true });
    S.until(Math.max(S.now() + 0.05, e + 24.4), { pose: 'stand', heading: 300 });
    S.once('prostrate', { heading: 300 });
    S.act(0.1 + (i % 4) * 0.09 + (i >> 2) * 0.05, { pose: 'stand', heading: 180 });
    S.walk([[207, 273, Z], [231, 270.6, Z], [237, 298, Z], [239.5, 324, Z], [250, 330, EY], [264, 330.5, EY]], { speed: 1.15, zExact: false });
    men.push(S);
    // the kohen: his palms beneath the basket, face to face, in one movement with him
    const K = koh[i % 3], kp = [q[0] - D, q[1], Z];
    K.walkAt(T + 0.8, [[kp[0] - 1.4, kp[1] - 1.2, Z], kp], { speed: 0.8, wait: { pose: 'stand', heading: 60, sway: 6, seed: i } });
    K.until(T + 0.9, { pose: 'stand', heading: 90 });
    K.until(T + 1.5, { pose: 'wave_under', heading: 90, phase: (t) => phaseAt(t, T + 0.9, 0.4) });
    K.walk([[kp[0] - 1.6, kp[1] - 0.8, Z]], { speed: 0.6 });
  }
  for (const K of koh) K.act(0.4, { pose: 'stand', heading: 60 }).walk([[207, 273, Z], [231, 270.6, Z], [237, 298, Z], [239.5, 324, Z], [250, 330, EY], [264, 330.5, EY]], { speed: 1.1, zExact: false });
  return { men, koh, items, e };
}
const SONG = [34.6, 39.6, 49.8];                          // Psalm 30 as the audio sings it, its three parts (s)

export default festivalModule({
  importance: 3,
  bounds: [[150, 60, 0], [445, 426, 30]],
  init: ({ ctx }) => { addFestivalPeople(ctx); return {}; },
  parts: {
    'shavuot-loaves': {
      lead: 1, lag: 2,
      init: ({ ctx, sim }) => ({
        kohanim: sim.pool({ name: 'loaves-kohanim', role: 'kohen', count: 7, seed: 0x9501, importance: 3, scale: 1 }),
        lambs: sim.pool({ name: 'loaves-lambs', animal: 'lamb', count: 2, seed: 0x9511, importance: 3, scale: 0.82 }),
        held: new Held(ctx, ['shtei_halechem', 'shtei_halechem', 'limb_chazeh', 'limb']),
        people: [new CourtCrowd(sim, 'israelNorth', { count: 40, seed: 81 }), new CourtCrowd(sim, 'israelSouth', { count: 30, seed: 82 })], out: {}, o2: {}, fk: [], fl: [],
      }),
      plan: (k, ev) => planLoaves(ev.t0),
      update({ ctx, t, say }, m, S, ev) {
        const P = S.plan, T = P.T, o = S.out;
        for (const c of S.people) c.show('stand');
        runScripts(ctx, S.kohanim, P.kohanim, t, o, S.fk);
        // where a load on his forearms is now
        const first = t < T.off, on = t >= T.up && t < T.off, w = t >= T.w0 && t < T.w1 ? T.w0 : t >= T.w2 && t < T.w3 ? T.w2 : null;
        const { fwd, up } = w == null ? { fwd: 0, up: 0 } : wavePhase(phaseAt(t, w, 0.14));
        const at = (z, y, x = 0) => from(WAVE_AT, WAVE_H, -z + ARMS_LOAD.fwd * fwd, x, y + ARMS_LOAD.up * up);
        P.lambs.forEach((s, i) => {
          const sl = S.lambs.slot(i);
          if (on) { const p = at(LAMB[i].z, ARMS_LOAD.y); sl.show().place(...p).heading(WAVE_H + 90).pose('bound', 0.3 * i); setLead(sl, null); aloft(sl, true); return; }
          const L = P.LT[i];
          if (t >= L[0] && t < L[3]) {            // on the arms of the man who led it, and between them and the floor
            const l = evalScript(P.lead[i], t, S.o2, S.fk[1 + i] ||= phaseFn(ctx, S.kohanim.slot(1 + i))), a = from([l.X, l.Y, l.Z], l.h, -ARMS_LOAD.z, 0, ARMS_LOAD.y), h = l.h + 90;
            const f = t < L[1] ? (t - L[0]) / (L[1] - L[0]) : t > L[2] ? 1 - (t - L[2]) / (L[3] - L[2]) : 1, k = f * f * (3 - 2 * f);
            sl.show().place(a[0], a[1], l.Z + (a[2] - l.Z) * k).heading(h).pose(f > 0.25 ? 'bound' : 'stand_led', f > 0.25 ? 0.3 * i : undefined); setLead(sl, null); aloft(sl, true); return;
          }
          aloft(sl, false);
          const q = play(ctx, sl, s, t, S.o2, S.fl, i);
          setLead(sl, q.vis ? S.kohanim.slot(1 + i) : null);
        });
        const H = S.held.begin();
        for (let i = 0; i < 2; i++) {
          const laid = first ? t >= T.on1 + i * 0.12 && t < T.off1 + i * 0.12 : t >= T.on2 + i * 0.12 && t < T.off2 + i * 0.12;
          if (!laid) continue;
          H.put(i, ...(first ? at(LAMB[i].z, ARMS_LOAD.y + 0.205) : at(LAMB[i].z - 0.03, ARMS_LOAD.y - 0.005)), WAVE_H);
        }
        if (!first) for (let i = 0; i < 2; i++) if (t > T.w2 - 0.16 + i * 0.08 && t < T.w3 + 0.2) H.put(2 + i, ...at(LAMB[i].z - 0.02, ARMS_LOAD.y + 0.075, i ? 0.02 : 0), WAVE_H + 90);
        H.end();
        say('shv-wave', T.w0 + 0.02, WAVE_AT, TEXT.wave, { id: 'shv-loaves', dur: 11, range: 60, sound: ['sheep', null, { kind: 'lamb' }] });
        say('shv-again', T.w2 + 0.02, WAVE_AT, TEXT.again, { id: 'shv-loaves', dur: 10, range: 60 });
      },
      hide: (k, S) => S.held.hide(),
    },
    'shavuot-bread-animals': {
      lead: 9, lag: 6,
      init: ({ ctx, sim }) => ({ stage: createMusafStage(ctx, sim, { prefix: 'shb', names: { teams: 'slaughterers', bullA: 'bull-a', bullB: 'bull-b', ram: 'ram-crew', lambs: 'lamb-crews', goat: 'goat-crew' }, seed: 0x7e80 }) }),
      plan: ({ ctx, sim }, ev, S) => {
        const spec = specOf({ bulls: 1, rams: 1, lambs: 7, goats: 1 });
        let P = null;
        try { P = buildMusaf(ctx, sim, { ...spec, ev: { slaughter: 'shavuot-bread-animals' }, wine: false, until: ev.t0 + 46 }); } catch (e) { console.warn('[sim] g8 bread animals', e); }
        S.stage.setPlan(P);
        return P;
      },
      update({ t, say }, m, S, ev) { S.stage.update(t); say('shv-animals', ev.t0 + 1, [219, 359, Z], TEXT.animals, { id: 'shv-animals', dur: 9, range: 70, sound: ['sheep', null, { kind: 'ram' }] }); },
      hide: (k, S) => S.stage.hideAll(),
    },
    'shavuot-loaves-divided': {
      lead: 1, lag: 0,
      init: ({ sim }) => ({
        men: sim.pool({ name: 'loaves-shared', role: 'kohen', count: SHARERS + 3, seed: 0x9521, importance: 2, avnet: false, scale: 1 }),
        kg: sim.pool({ name: 'loaves-kg', role: 'kohen_gadol', count: 1, seed: 0x6b67, importance: 3, scale: 1 }), out: {}, fm: [], fg: [],
      }),
      plan: (k, ev) => planShare(ev.t0),
      update({ ctx, t, say }, m, S, ev) {
        runScripts(ctx, S.men, S.plan.men, t, S.out, S.fm); runScripts(ctx, S.kg, S.plan.kg, t, S.out, S.fg);
        say('shv-kg', ev.t0 + 1.8, [240, 301, Z], TEXT.kg, { id: 'shv-share', dur: 8, range: 50 });
        say('shv-share', ev.t0 + 3.2, [240, 301, Z], TEXT.share, { id: 'shv-share', dur: 8, range: 50 });
      },
    },
    'shavuot-bikkurim': {
      lead: 0, lag: 6,
      init: ({ sim }) => ({
        men: sim.pool({ name: 'bikkurim-men', role: 'israelite', count: BRINGERS, seed: 0x9541, importance: 3 }),
        ox: sim.pool({ name: 'bikkurim-ox', animal: 'bull_crowned', count: 1, seed: 0x9561, importance: 3, scale: 0.94 }),
        lead: sim.pool({ name: 'bikkurim-driver', role: 'israelite', count: 1, seed: 0x9571, importance: 3 }),
        flute: sim.pool({ name: 'bikkurim-flute', role: 'israelite', count: 1, seed: 0x9581, importance: 3 }),
        officers: sim.pool({ name: 'bikkurim-officers', role: 'kohen', count: 3, seed: 0x9591, importance: 2, avnet: false }),
        kin: new CourtCrowd(sim, { min: [437.5, 316], max: [447, 336], z: 0, heading: 268 }, { count: 22, roles: { woman: 3, child: 1.4, israelite: 1.6 }, seed: 83, room: false }),
        out: {}, fm: [], fo: [], fd: [], ff: [], fof: [],
      }),
      plan: (k, ev) => planMount(ev.t0),
      update({ ctx, t, say }, m, S, ev) {
        const P = S.plan, e = ev.t0;
        runScripts(ctx, S.men, P.men, t, S.out, S.fm);
        play(ctx, S.lead.slot(0), P.driver, t, S.out, S.fd, 0);
        const fl = play(ctx, S.flute.slot(0), P.flute, t, S.out, S.ff, 0);
        const wf = fl.vis && t < P.playing[0];
        const ox = play(ctx, S.ox.slot(0), P.ox, t, S.out, S.fo, 0);
        setLead(S.ox.slot(0), ox.vis ? S.lead.slot(0) : null);
        runScripts(ctx, S.officers, P.officers, t, S.out, S.fof);
        if (m > 12.4 && m < 30) S.kin.show('stand');       // the women and children who came with them ⚙
        say('bik-ox', e + 2, [434, 280, 0], TEXT.ox, { id: 'bik', dur: 11, range: 130 });
        say('bik-peace', e + 14.2, [424, 326, 0], TEXT.peace, { id: 'bik', dur: 8, range: 60 });
        say('bik-shoulder', e + 17.2, [430, 326, 0], TEXT.shoulder, { id: 'bik', dur: 9, range: 60 });
        for (let i = 0; i < 118; i++) { const tc = e + 0.9 + i * 0.22, at = fluteAt(P, tc); say(`bik-flute-${i}`, tc, at, null, { sound: ['chalil', at] }); }
        void wf;
      },
    },
    'shavuot-bikkurim-court': {
      lead: 0, lag: 3,
      init: ({ ctx, sim }) => ({
        D: songPlaces(ctx), P: places(ctx), free: new FreeProps(ctx),
        men: sim.pool({ name: 'bikkurim-readers', role: 'israelite', count: READERS, seed: 0x9541, importance: 3, scale: 1 }),
        koh: sim.pool({ name: 'bikkurim-wavers', role: 'kohen', count: 3, seed: 0x95a1, importance: 3, scale: 1 }),
        levites: sim.pool({ name: 'bikkurim-levites', role: 'levi', count: 12, seed: 0x95b1, importance: 2 }),
        people: new CourtCrowd(sim, 'israelSouth', { count: 24, seed: 84 }), out: {}, fm: [], fk: [],
      }),
      plan: (k, ev, S) => { const P = planCourt(ev.t0); S.free.setPlan(P.items); return P; },
      update({ ctx, t, say }, m, S, ev) {
        const P = S.plan, e = ev.t0, D = S.D.duchan, song = m > 0.95 && m < 1 + SONG.reduce((a, b) => a + b, 0) / 60;
        runScripts(ctx, S.men, P.men, t, S.out, S.fm);
        runScripts(ctx, S.koh, P.koh, t, S.out, S.fk);
        S.free.update(t);
        S.people.show('stand');
        if (m < 6) for (let i = 0; i < 12; i++) S.levites.slot(i).show().place(D.X, 330.5 + (i - 5.5) * 2.1 + (i < 6 ? -1.2 : 1.2), S.D.duchanZ(D.X)).heading(270).pose(song ? 'sing' : 'stand');
        let ts = e + 1;
        SONG.forEach((d, i) => { say(`bikc-song-${i}`, ts, [243, 330, 16], null, { sound: ['choir-psalm', [243, 330, 17], { song: 'bikkurim', section: i }] }); ts += d / 60; });
        say('bikc-read', e + 5.05, [203, 293, Z], TEXT.read, { id: 'bikc', dur: 9, range: 60 });
        say('bikc-under', e + 7.7, [203, 296, Z], TEXT.under, { id: 'bikc', dur: 10, range: 60 });
        say('bikc-down', e + 22.1, [204, 302, Z], TEXT.down, { id: 'bikc', dur: 9, range: 60 });
      },
      hide: (k, S) => S.free.hideAll(),
    },
  },
});
/** where the flute is heard from at minute t */
const _f = {};
function fluteAt(P, t) { evalScript(P.flute, t, _f); return _f.vis ? [_f.X, _f.Y, (_f.Z || 0) + 3] : [424, 320, 3]; }
