// The work of the chambers (group G4). Events served (choreo 'chambers-daily'):
//   chavitin-bakers  in their chamber beside Nikanor (Middot 1:4) the bakers knead, shape and fry the Kohen Gadol's
//                    daily chavitin — a whole isaron measured, halved, twelve cakes on the griddle with oil (Menachot
//                    4:5; Rambam TuM 3:18–19); set to work as the dawn inspection reaches them (Tamid 1:3), the cakes
//                    out to the morning service before the limbs go to the ramp (Yoma 33a). Daily, Shabbat too
//                    (Menachot 11:3).
//   wood-chamber     the north-east chamber of Ezrat Nashim: kohanim with blemishes, in their own clothes (unfit to
//                    serve), pick over the altar wood; a log with a worm is unfit (Middot 2:5).
//   nazirites        a nazir at the end of his term (as many as private-offerings counts for the day — none on many
//                    days): in by Sha'ar HaKorban with a ewe lamb, a lamb and a ram and a basket of twenty loaves; he
//                    leans on each and slaughters it — the chatat first, then the olah, then the shelamim — and their
//                    blood, limbs and eimurim are offered (g4/sets.js, after G5's staging of an animal); then he is
//                    shaved in the nazirites' chamber, the south-east chamber of Ezrat Nashim (Rambam Nezirut 8:2–3;
//                    Middot 2:5); the ram's meat is cooked there and he casts his hair under the pot with some of its
//                    broth (Nazir 6:8); a kohen takes the cooked foreleg and a loaf and a wafer and, with the breast,
//                    the thigh and the eimurim, they are waved on his palms east of the altar (Nazir 6:9; Rambam MK
//                    9:9). Hearth 'courts.en.nazirites.hearth'.
//   golah-wheel      Lishkat HaGolah: the wheel over the cistern turned, the court's water drawn (Middot 5:4; Eruvin
//                    10:14 — Shabbat too). Movable 'wheel:azarah.chamber.golah' (spin).
//   parvah           Lishkat HaParvah: the hides of the most-holy offerings salted (Middot 5:3), salt fetched from
//                    Lishkat HaMelach next door.
//   beit-garmu       Friday: the house of Garmu bakes the showbread (Shekalim 5:1; Menachot 11:2, 11:9) — kneaded and
//                    shaped in Beit HaMoked's chol half, baked in the showbread chamber in its kodesh half (Middot 1:6).
//   seals-sale       by day, between the temidim: whoever needs libations pays Yochanan ben Pinchas and receives a seal
//                    ("kid", "male", "calf", "sinner" — the one his animal's libations need), gives it to Achiyah and
//                    receives the libations (Shekalim 5:3–4; Rambam KhM 7:10–12), at a desk in the west of Beit
//                    HaMoked's chol half ⚙; a kohen takes the wine at the kodesh line and sets it on the silver table
//                    west of the ramp (Shekalim 6:4 ⚙), where private-offerings' (and the nazir's and the metzora's)
//                    libation-bearers take it up. One buyer for each offering of the day whose libations G4/G5 stage.
//   seals            evening: Achiyah brings out the day's seals and Yochanan ben Pinchas pays coin for each
//                    (Shekalim 5:4), before the chamber of seals in Beit HaMoked (Tamid 3:3).
// Who comes from where: Israelites and the blemished kohanim in their own clothes up from the city over the Mount
// (g4/mount.js, booked in the day's G4 register); kohanim in the holy garments never cross the Mount — they come
// from inside the precinct (Beit HaMoked, the door of Pinchas' chamber: "the holy garments are not worn out into the
// city", Yechezkel 44:19). Fires and the wheel are pure functions of t; the module is `always` so that they are
// right after any jump (the nazirites' hearth burns only while a nazir's pot is on).
import { smooth, rand, within, since, wrap } from '../lib/core.js';
import { GIVE } from '../../people/clips.js';
import { landing } from '../../people/contents.js';
import { crossed } from '../lib/cue.js';
import { Itin, Troupe, Follower, daySeed, dayQuantile, tierCount, win, hm, observerNear, norm } from './g4/lib.js';
import { visit, arrive, leave, fitAt, mpOf, release, bestEntry, SPURS } from './g4/mount.js';
import { g4Book, planBefore } from './g4/book.js';
import { geoOf, scriptNazir, scriptWaving, placeSet, bookSet, SetCast, g5PlanOf, setsSource, entryBack, NAZIR_COMBOS } from './g4/sets.js';
import { OFFERING_TYPES } from '../../data/offerings.js';
import { w2m, AMAH } from '../../core/units.js';
import { chambers as inspectHooks } from './describe/courts.js';

const SEED = 0x6368;
const WHO = 'chambers-daily';
const CAPTION_RANGE = 25;
const NAZ_FIRE = 'courts.en.nazirites.hearth';
// the bakery's firebox under the griddle and the chambers' oil lamps (world-4: fires 'service', dark until the sim
// lights them — sim.fireWant)
const CHAV_FIRE = 'courts.chavitin.hearth';
const LAMPS = { chav: 'courts.chavitin.lamp', golah: 'courts.golah.lamp', parvah: 'courts.parvah.lamp', garmu: 'courts.moked.showbread.lamp' };
const WHEEL = 'wheel:azarah.chamber.golah';
// people's stations (src/people/clips.js, figure frame at scale 1): the Golah wheel's operator (CRANK) and a kneading
// surface (KNEAD); fallbacks repeat people's numbers when the people module is absent
const CRANK_FALLBACK = { stand: { eastOfWheel: 0.79, fromAxle: -1.6, heading: 270 }, phaseAt(a) { const s0 = (44 * Math.PI) / 180, p = (a - s0) / (Math.PI / 2); return p - Math.floor(p); } };
const KNEAD_FALLBACK = { surface: 0.78, reach: 0.42 };
const DOOR_CHEL = 'azarah.moked.door-chel';
// Pinchas' chamber door to Ezrat Yisrael (kohanim dressed by Pinchas haMalbish come out of it — Shekalim 5:1) ⚙
const PINCHAS = [[251.5, 341.5, 13.5], [246.6, 341.5, 13.5], [246.0, 337.0, 13.5]];
// the chavitin chamber (courts/nikanor.js): its door to Ezrat Yisrael at X 248, Y 317.5–321.5; hearth with the iron
// griddle along its south wall (X 250–253.5); kneading table X 254.5–258, Y 318.5–320.5, its top 1.7 amot up (0.82 m,
// people's KNEAD.surface 0.78): the kneader before its south edge, the dough KNEAD.reach ahead on it
const WAVE_RATE = 0.4;          // people's 'wave' / 'wave_under' cycles per second (one phase for the pair)
// the crank leg's phase is set per frame by the golah troupe's callback; a function here keeps the leg from being
// skipped as 'still'
const CRANK_PH = () => 0;
const CHAV = {
  door: [[246.2, 319.5, 13.5], [249.4, 319.5, 13.5]],
  knead: { at: [256.25, 318.5 - 0.2 / AMAH, 13.5], face: 0 }, tableTop: 13.5 + 1.7,
  griddle: { at: [252.9, 318.25, 13.5], face: 190 },
  measure: { at: [253.95, 319.6, 13.5], face: 90 },
};
// the wood store (courts/en.js woodStore): piles along the N and E walls, a low sorting pile, loose logs ⚙
const WOOD = {
  door: [[375, 352.5, 6], [375, 359.5, 6]],
  sit: { at: [369.4, 373.6, 6.2], face: 180 },              // on the low pile (top +1.2)
  kneel: { at: [376.6, 374.8, 6], face: 330 },                // north of the carriers' way ⚙
  pile: [377.8, 392.6, 6], floor: [372.4, 371.0, 6], floor2: [373.9, 369.9, 6], stack: [389.8, 372.6, 6], reject: [360.0, 363.0, 6],
};
// the nazirites' chamber (courts/en.js naziritesKitchen): a raised hearth bench along the east wall (X 389.1–392.1,
// top 1.4 above the floor) with three pots over fire-pits at Y 275, 282, 289; stone benches along the south wall
// (0.9 high) ⚙. Who tends a pot stands on the floor west of the hearth bench (X 388.3).
const NAZ = {
  door: [[375, 309, 6], [375, 302, 6]],
  pits: [[390.6, 275], [390.6, 282], [390.6, 289]],
  bench: [[385.6, 264.2], [382.2, 264.2], [365.0, 264.2]],
  tend: 388.3,
  fireZ: 7.48,
};
// the hearth's own fire is under the middle pot (courts.en.nazirites.hearth, 'day'); the other two pits are the
// builder's 'service' fires (world-4), wanted only while their pots cook
const NAZ_PIT_FIRES = ['courts.en.nazirites.hearth.0', null, 'courts.en.nazirites.hearth.2'];
// from the foot of the fifteen steps across Ezrat Nashim to the nazirites' chamber door (and back) ⚙
const STEP_FOOT = [278.6, 330.5, 6];
const TO_NAZ = [STEP_FOOT, [300, 324.5, 6], [360, 321, 6], [375, 309, 6], [375, 302, 6]];
// Lishkat HaGolah: the curb round the cistern mouth, the posts, the hand-wheel at X 95.1 (courts/chambers.js golah)
const GOLAH = {
  door: [[96.5, 377.5, 16], [93.0, 379.6, 16], [93.0, 382.6, 16]],
  wheel: { at: [96.35, 384.35, 16], face: 268 },
  curb: { at: [93.0, 382.95, 16], face: 0 },
  outside: [99.5, 378.0, 16],
};
// Lishkat HaParvah (hide racks at Y 265.5, 268.5, 271.5) and Lishkat HaMelach (salt bins along its south wall)
const PARVAH = {
  door: [[130.25, 279.5, 16], [130.25, 274.0, 16]],
  salters: [{ at: [126.2, 267.1, 16], face: 180 }, { at: [134.4, 269.9, 16], face: 0 }],
  rack: { at: [132.6, 273.4, 16], face: 180 },        // east of the doorway's line ⚙
  melach: [[118.0, 279.5, 16], [85.0, 279.5, 16], [85.0, 273.4, 16], [85.0, 268.6, 16]],
};
// Beit HaMoked: the showbread chamber (SE, kodesh) with its oven; the hall's chol half north of the kodesh line (Y 402):
// the kneading and the shaping there, the baking inside (Menachot 11:2 "their kneading and shaping outside, their baking
// inside"; Rambam TuM 5:7) — the chamber's own kneading table (world-4) is in the kodesh half, so it is not used for the
// kneading ⚙. The baker before the oven: world-4's anchor courts.moked.showbread.oven (facing its mouth)
const GARMU = {
  oven: { at: [219.6, 394.9, 16], face: 0 },
  door: [217.0, 399.2, 16],
  kneaders: [{ at: [213.6, 404.9, 16], face: 100 }, { at: [216.2, 405.6, 16], face: 260 }],
  shaper: { at: [218.4, 403.4, 16], face: 200 },
};
// from Pinchas' door over the duchan, north along Ezrat Kohanim and through the Moked gate into the hall ⚙
const TO_MOKED = [[251.5, 341.5, 13.5], [246.6, 341.5, 13.5], [245.0, 338.8, 13.5], [244.4, 337.6, 13.5], [241.6, 335.8, 16], [240.6, 352, 16], [240.6, 387.4, 16], [216, 387.6, 16], [210.75, 388.6, 16], [210.75, 395.5, 16]];
const SEALS = { door: [217.0, 405.2, 16], achiyah: { at: [213.7, 403.2, 16], face: 75 }, yochanan: { at: [215.5, 403.6, 16], face: 255 }, inside: [217.0, 408.2, 16] };
// The seals by day (Shekalim 5:4 — where the two sat is not recorded): a desk in the west of the hall's chol half
// (north of the kodesh line, Y 402), before the west rovadin — clear of the Friday baking in the east of the hall (GARMU),
// of the kohanim's way MOK_X–gate (X 210.75), the hearth (210.75, 407) and the NW chamber's door (204.5, 406.25) ⚙.
// Buyers come in by the moked spur (its end 214.5, 409), north of the hearth to the desk, and leave by its out way
// (207.5, 409). Achiyah's stock of libations stands on the lowest ledge of the west rovadin (top 16.5) ⚙; a kohen takes
// the wine at the kodesh line and carries it to the silver table west of the ramp ("on the silver one the service
// vessels", Shekalim 6:4 — the libations set there to wait is reconstruction), where the libation-bearers of
// private-offerings (g5/plan.js: N2, N2b) and of the G4 sets (g4/sets.js nesachim) take it up.
const SEAL_DAY = {
  // (the men who hand things to each other stand GIVE.apart, face to face: people's give, give_palm, give_on_palm)
  yochanan: { at: [205.2, 405.4, 16], face: 90 }, achiyah: { at: [205.2, 403.8, 16], face: 90 }, stock: { at: [204.3, 403.95, 16], face: 270 },
  buyY: [205.2 + GIVE.apart / AMAH, 405.4, 16], buyA: [205.2 + GIVE.apart / AMAH, 403.8, 16], hand: [207.4, 401.9 + GIVE.apart / 2 / AMAH, 16], kohen: [207.4, 401.9 - GIVE.apart / 2 / AMAH, 16],
  in: [[214.5, 409, 16], [213.2, 409.9, 16], [208.4, 409.9, 16], [207.0, 407.0, 16]], out: [[207.7, 405.6, 16], [207.5, 409, 16]],
  shelf: [['wine_jug', [203.25, 403.35, 16.5]], ['wine_jug', [203.25, 403.95, 16.5]], ['oil_flask', [203.25, 404.55, 16.5]], ['solet', [203.25, 405.2, 16.5]]],
  table: { stand: [206.9, 281.0, 16], face: 270, x: 205.5, z: 17.44, ys: [280.3, 280.85, 281.4, 281.95] },
};
// the seal each offering's libations need (Shekalim 5:3; Rambam KhM 7:11–12; Bartenura: a poor metzora's one lamb takes
// "kid", as the first tanna, the halachah)
export const SEAL_OF = {
  gedi: { en: '“kid” (gedi)', he: 'גדי', note: 'for the libations of the flock, large and small, male and female, except rams' },
  zachar: { en: '“male” (zachar)', he: 'זכר', note: 'for the libations of rams only' },
  egel: { en: '“calf” (egel)', he: 'עגל', note: 'for the libations of cattle, large and small, male and female' },
  chotei: { en: '“sinner” (chotei)', he: 'חוטא', note: 'for the libations of the three animals of a metzora' },
};
const LIB_TYPES = { olah: 'an olah', shelamim: 'a shelamim', todah: 'a todah (thanksgiving)' };
// the shaven nazir: the same man (the nazir pool's slot) with people's setShaven('head') from the moment the razor has
// done (Bamidbar 6:18; Nazir 6:8) — P.shaven windows, applied every update (a pure function of t)

export default {
  id: 'chambers-daily',
  // inspect hooks (console-design §6.2): who each figure is and what it is doing; no behaviour change
  describe: inspectHooks.describe,
  locate: inspectHooks.locate,
  planRank: 4,        // the boot's plan job (g4/book.js ORDER: last)
  always: true,
  lead: 12,
  lag: 12,
  importance: 1,

  init(ctx, events, sim) {
    sim.setBounds([60, 255, -30], [400, 420, 46]);
    const P = (name, role, count, seed, imp = 1, prop = null) => sim.pool({ name, role, count, seed: SEED + seed, importance: imp, prop });
    const state = {
      // the kneader works at a fixture whose geometry is in metres (people's KNEAD): scale 1 (people-4-fix)
      bakers: sim.pool({ name: 'chavitin-bakers', role: 'kohen', count: 3, seed: SEED + 1, importance: 1, scale: 1 }),
      wood: P('wood-sorters', 'kohen_offduty', 4, 2),
      // the nazirites at scale 1: the waving pair's hands meet at one scale (people-4-fix: WAVE_UNDER)
      nazir: sim.pool({ name: 'nazirites', role: 'nazir', count: 3, seed: SEED + 3, importance: 2, scale: 1 }),
      comp: P('nazir-companions', 'israelite', 6, 5, 2),
      setK: P('set-kohanim', 'kohen', 18, 6, 2),
      // the nazir's chatat is a ewe lamb (Bamidbar 6:14 — people's ewe), his olah a lamb, his shelamim a ram
      setLamb: sim.pool({ name: 'set-lambs', animal: 'lamb', count: 2, seed: SEED + 11, importance: 2 }),
      setEwe: sim.pool({ name: 'set-ewes', animal: 'ewe', count: 2, seed: SEED + 13, importance: 2 }),
      setRam: sim.pool({ name: 'set-rams', animal: 'ram', count: 2, seed: SEED + 12, importance: 2 }),
      // the operator of the Golah wheel (people's CRANK): scale 1
      golah: sim.pool({ name: 'golah-levites', role: 'levi', count: 2, seed: SEED + 7, importance: 1, scale: 1 }),
      parvah: P('hide-salters', 'kohen', 3, 8),
      garmu: P('beit-garmu', 'kohen', 4, 9),
      seals: P('seals', 'israelite', 2, 10),
      // by day: those who buy libations with a seal (over the Mount, one at a time at the desk) and the kohanim who take
      // the wine in to the silver table
      sealBuyers: P('seal-buyers', 'israelite', 5, 14),
      sealKohanim: P('seal-kohanim', 'kohen', 3, 15),
      nazLevel: 0,
      chav: null, chavLevel: 0,
      wheel: ctx.movables?.get?.(WHEEL) || null, wheelA: NaN,
      doorChel: sim.door(DOOR_CHEL),
      plan: null, planGen: -1, troupes: [],
      fmt: (m) => ctx.time?.format?.(m) ?? hm(m),
      free: [],
    };
    state.cast = new SetCast(ctx, { kohen: state.setK, lamb: state.setLamb, ewe: state.setEwe, ram: state.setRam, nazir: state.nazir, companion: state.comp });
    // the nazir's offerings as watchable rows ("Happening now", the map), under the nazirites' event
    try { state.offSource = ctx.schedule?.addSource?.(setsSource(ctx, 'g4-nazir', () => plan(ctx, state, sim)?.sets)); } catch (e) { console.warn('[sim:g4] source failed', e); }
    // the nazirites' listed window is the staged one: from the first party into the chamber to the last out of it; none
    // today — an empty window (qa-r2 SIM-R2-6: the chamber stood empty for hours of the data's window). Until this
    // date's plan is built (a new date is selected before it), the data's window ⚙
    try {
      sim.schedule?.retime?.('nazirites', (t0, t1, o) => {
        const P = state.plan;
        if (o?.nextDay || !P || state.planDate !== ctx.time?.dateString || !P.nazSpan) return [t0, t1];
        return P.nazSpan.none ? [t0, t0] : P.nazSpan.w;
      });
    } catch (e) { console.warn('[sim:g4] nazirites retime failed', e); }
    // the sale of the seals: listed from the officers' coming to the desk to their leaving it (the first and the last
    // buyer); none today (no libations staged) — an empty window. Until this date's plan is built, the data's window ⚙
    try {
      sim.schedule?.retime?.('seals-sale', (t0, t1, o) => {
        const P = state.plan;
        if (o?.nextDay || !P || state.planDate !== ctx.time?.dateString || !P.sealsDay) return [t0, t1];
        return P.sealsDay.span ? [wrap(P.sealsDay.span[0]), wrap(P.sealsDay.span[1])] : [t0, t0];
      });
    } catch (e) { console.warn('[sim:g4] seals-sale retime failed', e); }
    return state;
  },

  /** the day's plan (g4/book.js: after courts-daily and sanhedrin, before nikanor-stations) */
  plan(ctx, state, sim) { return plan(ctx, state, sim); },
  /** the same, as an iterator (the boot's plan job slices it) */
  planSteps(ctx, state, sim) { return planSteps(ctx, state, sim); },

  update(ctx, state, t, dt, sim) {
    const P = plan(ctx, state, sim);
    if (!P) return;
    P.tNow = t;
    for (const tr of state.troupes) tr.update(ctx, sim, t, tr.cb);
    state.cast.update(sim, t, dt);
    poseFree(ctx, state, P, t);
    // the nazir shaven from the razor on (people's setShaven('head') on the same figure, whoever poses the slot)
    for (let k = 0; k < state.nazir.count; k++) {
      let sh = false;
      for (const w of P.shaven) if (w[2] === k && within(t, w[0], w[1])) { sh = true; break; }
      const sl = state.nazir.slot(k);
      if (sl.actor || sh) sl.shaven(sh ? 'head' : false);
    }
    // fires (shared wants, sim.fireWant) and the wheel
    // the nazirites' pots: the middle one's fire is the builder's hearth — cold unless a set is cooking (this module is
    // `always`, so it always states that want) — the others the stand-ins (added at 0, wanted only while they burn)
    const naz = P.nazFire ? P.nazFire(t, 1) : 0;
    state.nazLevel = sim.fireWant(NAZ_FIRE, naz);
    for (const k of [0, 2]) {
      const v = P.nazFire ? P.nazFire(t, k) : 0;
      if (v > 0 && NAZ_PIT_FIRES[k]) sim.fireWant(NAZ_PIT_FIRES[k], v);
    }
    const ch = P.W.chav && within(t, P.W.chav[0] - 2, P.W.chav[1] + 1) ? smooth(P.W.chav[0] - 1, P.W.chav[0] + 3, t) * (1 - smooth(P.W.chav[1] - 25, P.W.chav[1] - 10, t)) * 0.8 : 0;
    state.chavLevel = ch;
    if (ch > 0) sim.fireWant(CHAV_FIRE, ch);
    // the chambers' lamps while their work goes on in the dark or in a closed room ⚙ (P.lamps: [id, t0, t1])
    for (const [id, a, b] of P.lamps) if (within(t, a, b)) sim.fireWant(id, smooth(0, 0.15, since(t, a)) * (1 - smooth(since(b, a) - 0.15, since(b, a), since(t, a))));
    const a = P.wheelAngle(t);
    if (!state.wheel) state.wheel = ctx.movables?.get?.(WHEEL) || null;
    if (state.wheel?.userData?.spin && !(Math.abs(a - state.wheelA) <= 1e-4)) { state.wheel.userData.spin(a); state.wheelA = a; }
    // Beit HaMoked's door to the chel opens for those who come and go by it
    let dw = 0;
    for (const x of P.chelPass) { const d = t - x; if (d > -0.15 && d < 0.2) dw = Math.max(dw, smooth(-0.15, -0.07, d) * (1 - smooth(0.12, 0.2, d))); }
    if (dw > 0) state.doorChel.set(dw);
    if (sim.crossing.ok) cues(ctx, state, sim, t, P);
  },

  release(ctx, state) {
    state.cast?.hide();
    for (const f of state.free) if (f?.on) { f.on = false; f.a.setVisible(false); }
  },

  dispose(ctx, state) { state.cast?.dispose(); for (const f of state.free) f?.a?.dispose?.(); },

  debug(s) {
    const P = s.plan;
    if (!P) return 'no plan';
    return `nazirites ${P.nNaz ?? 0} (${P.nazSource || '-'}): ${P.naz.map((n) => s.fmt(n.t0)).join(' ') || '-'} · wheel ${(s.wheelA / (2 * Math.PI)).toFixed(2)} turns · naz fire ${s.nazLevel.toFixed(2)} · chavitin fire ${s.chavLevel.toFixed(2)}${s.cast?.missing ? ` · ${s.cast.missing} set figures over the pools` : ''}`;
  },
};

// ================================================================================================ the plan
const fresh = (ctx, state, sim) => state.plan && state.planGen === sim.generation && state.planDate === ctx.time?.dateString;
function plan(ctx, state, sim) {
  if (fresh(ctx, state, sim)) return state.plan;
  // not before the boot's plan job has built it (no figures meanwhile — runtime.js planRank, qa-r2 SIM-R2-12)
  if (sim.planNow && !sim.planNow()) return null;
  for (const _ of planSteps(ctx, state, sim));     // eslint-disable-line no-unused-vars
  return state.plan;
}
/** the plan as an iterator: a yield between its parts and between the nazirites' sets (the plan job slices it) */
function* planSteps(ctx, state, sim) {
  if (fresh(ctx, state, sim)) return;
  planBefore(ctx, sim, WHO);
  const book = g4Book(ctx, sim);
  book.dropOwner(WHO);
  const seed = daySeed(ctx, SEED);
  const W = {
    chav: win(sim, 'chavitin-bakers'), wood: win(sim, 'wood-chamber'), naz: winPlan(sim, 'nazirites'), golah: win(sim, 'golah-wheel'),
    parvah: win(sim, 'parvah'), garmu: win(sim, 'beit-garmu'), seals: win(sim, 'seals'), sealsDay: winPlan(sim, 'seals-sale'),
  };
  const P = { W, seed, naz: [], cues: [], chelPass: [], nazFire: null, wheelAngle: () => 0, sets: [], free: [], shaven: [], lamps: [], ctx };
  state.troupes = [];
  state.cast.reset();
  if (W.chav) chavitin(state, P, seed, sim);
  if (W.wood) wood(state, P, seed, sim, book);
  yield;
  if (W.naz) yield* nazirites(state, P, seed, sim, ctx, book);
  yield;
  if (W.golah) golah(state, P, seed, sim, book);
  if (W.parvah) parvah(state, P, seed, sim, ctx);
  if (W.garmu) garmu(state, P, seed, sim);
  if (W.seals || W.sealsDay) seals(state, P, seed, sim, book, ctx);
  for (const tr of state.troupes) tr.replan(sim.generation);
  state.plan = P;
  state.planGen = sim.generation;
  state.planDate = ctx.time?.dateString;
  if (W.sealsDay) { const ev = sim.event('seals-sale'); if (ev) ctx.schedule?.resolveEvent?.(ev); }
  // the nazirites' staged window (the retime in init), published now that this date's sets are placed
  if (W.naz) {
    P.nazSpan = P.naz.length ? { w: [wrap(Math.min(...P.naz.map((n) => n.span[0]))), wrap(Math.max(...P.naz.map((n) => n.span[1])))] } : { none: true };
    const ev = sim.event('nazirites');
    if (ev) ctx.schedule?.resolveEvent?.(ev);
  }
}

/** an event's window as the data gives it (its tPlan when a choreo retimes it — the nazirites' here) */
function winPlan(sim, id) {
  const e = sim.events.find((x) => x.id === id) || null;
  if (!e || !Number.isFinite(e.t0) || !Number.isFinite(e.t1)) return null;
  return e.tPlan ? [e.tPlan[0], e.tPlan[1]] : [e.t0, e.t1];
}

/** a visit from the city booked on the Mount, timed so that its it.mark falls on `target` */
const booked = (book, target, build) => { const r = fitAt(book, WHO, target, (mp) => { const it = new Itin(); it.mp = mp; build(it); it.done(); return it; }); return { t0: r.t0, T: r.it.T, it: r.it }; };

/** alternating work poses at a place until `min` is filled (seeded); poses: [[pose, prop, weight, phase?]] */
function workAt(it, min, at, face, poses, seed, key) {
  let left = min, n = 0;
  const wsum = poses.reduce((s, p) => s + p[2], 0);
  while (left > 0.05 && n < 2000) {
    let x = rand(seed, key, n) * wsum, p = poses[0];
    for (const q of poses) { x -= q[2]; if (x <= 0) { p = q; break; } }
    const d = Math.min(left, 0.7 + 2.6 * rand(seed, key, n, 'd'));
    const ph = p[3] && p[3].cycle ? ((c) => (q, u) => { const x = (u * 60) / c; return x - Math.floor(x); })(p[3].cycle) : p[3] ?? null;
    const h = face + (rand(seed, key, n, 'h') - 0.5) * 16;
    if (p[0] === 'pour' && d > 0.3) {
      // one pouring at a man's pace, then he stands with it
      const [name, what] = p[1].split(':');
      it.stand(0.1, h, { at, pose: 'pour', prop: p[4] ? landing(`${name}:${what}/0.8>0.65`, ...p[4]) : `${name}:${what}/0.8>0.65`, phase: (q) => q, turn: n === 0 });
      it.stand(d - 0.1, h, { at, pose: 'stand', prop: `${name}:${what}/0.65`, turn: false });
    } else it.stand(d, h, { at, pose: p[0], prop: p[1], phase: ph, turn: n === 0 });
    left -= d; n++;
  }
}

/** a route of G5's walking graph as Itin points */
const graphPts = (G, a, b, o) => G.route(a, b, o).path.points.map((p) => [p.X, p.Y, p.Z]);

// ------------------------------------------------------------------------------------------------ chavitin
function chavitin(state, P, seed, sim) {
  const [w0, w1] = P.W.chav;
  // Before dawn the Mount's gates are shut: the bakers are kohanim of the beit av who came into the court with the
  // inspection. They are in their dark chamber when the inspection's officer brings the torches in to set them to
  // work (torch-inspection, g1/plan.js — he stands just inside the door); their posts keep clear of him and of the
  // tamid's bearers, who take the flour, the chavitin and the wine from inside the chamber before the limbs go to the
  // ramp (g2/tamid.js — at X 251, Y 318.9–320.1) ⚙
  const insp = sim.event('torch-inspection');
  const tIn = insp && Number.isFinite(insp.t0) ? insp.t0 + 0.5 : w0 - 12;
  const limbs = sim.event('limbs-to-ramp');
  const tLay = Math.min(w1 - 20, (limbs && Number.isFinite(limbs.t0) ? limbs.t0 : w1 - 54) - 6);
  const posts = [CHAV.knead, CHAV.griddle, CHAV.measure];
  const out = [...CHAV.door].reverse().concat([...PINCHAS].reverse());
  const planFn = (k) => {
    const S = posts[k];
    const it = new Itin();
    it.stand(Math.max(0.5, w0 + 0.3 + 0.2 * k - tIn), S.face, { at: S.at, pose: 'stand' });      // waiting in the dark
    const t0w = it.T, min = Math.max(1, w1 - 0.6 - 0.3 * k - (tIn + t0w));
    // the dough worked at the kneading table (people's knead, the dough KNEAD.reach before him on the table — Menachot
    // 5:1–2: the chavitin of the Kohen Gadol, a matzah kneaded with warm water and oil)
    if (k === 0) workAt(it, min, S.at, S.face, [['knead', null, 4, { cycle: 2.6 }], ['stand', null, 1]], seed, 'kn');
    else if (k === 1) workAt(it, min, S.at, S.face, [['pour', 'oil_flask:oil', 2, null, [S.at[0] + Math.sin(S.face / 57.2958) * 0.9, S.at[1] + Math.cos(S.face / 57.2958) * 0.9, CHAV.tableTop]], ['kemitzah', 'chavitin', 2], ['stand', null, 1]], seed, 'gr');
    else {
      // the whole isaron measured and halved (Menachot 4:5: people's measure, the heaped isaron) — then the cakes from the
      // griddle to the table; the morning six laid ready on the table for the tamid's bearer
      const upto = Math.max(1, tLay - (tIn + it.T));
      workAt(it, Math.min(upto, 14), S.at, S.face, [['carry', 'measure', 2], ['kemitzah', 'measure', 1], ['stand', 'measure', 1]], seed, 'me');
      let n = 0;
      while (tIn + it.T < tLay - 2 && n < 200) {
        it.walkTo([S.at, [254.3, 318.0, 13.5]], 0.8, { prop: null });
        it.stand(0.35, 200, { pose: 'stand' });
        it.walkTo([[254.3, 318.0, 13.5], S.at], 0.8, { pose: 'carry_walk', prop: 'chavitin' });
        it.stand(0.4 + rand(seed, 'cw', n), S.face, { pose: 'carry', prop: 'chavitin' });
        it.stand(1.4 + 2 * rand(seed, 'cs', n), S.face, { pose: 'stand' });
        n++;
      }
      it.stand(Math.max(0.2, tLay - (tIn + it.T)), S.face, { pose: 'carry', prop: 'chavitin' });
      it.stand(0.3, S.face, { pose: 'bow', phase: (q) => q * 0.6 });       // laid on the table
      workAt(it, Math.max(0.5, w1 - 0.6 - 0.6 - (tIn + it.T)), S.at, S.face, [['stand', null, 2], ['kemitzah', 'chavitin', 1]], seed, 'm2');
    }
    it.walkTo([S.at, ...out], 1.05);
    it.done();
    return [{ t0: tIn, T: it.T, it }];
  };
  state.troupes.push(new Troupe(state.bakers, { plan: planFn, legs: (e) => e.it }));
  // the dough on the table while the kneader works it; the lamp lit from the inspection's torches (Tamid 1:3) ⚙
  const K = P.ctx.people?.stations?.knead || KNEAD_FALLBACK;
  const kn = CHAV.knead.at;
  P.free.push({ name: 'dough', t0: tIn + 0.4, t1: w1 - 1, at: [kn[0], kn[1] + K.reach / AMAH, CHAV.tableTop], h: 0 });
  P.lamps.push([LAMPS.chav, tIn + 0.2, w1]);
}

// ------------------------------------------------------------------------------------------------ the wood store
function wood(state, P, seed, sim, book) {
  const [w0, w1] = P.W.wood;
  const n = tierCount(sim, 4, 3, 0.75);
  const eps = [];
  for (let k = 0; k < 4; k++) {
    if (k >= n) { eps.push([]); continue; }
    const tA = w0 + 0.5 * k, tL = w1 - 0.4 * k;
    eps.push([booked(book, tA, (it) => visit(it, {
      gate: 'ce', spur: 'en', v: 1.2,
      build: (it) => {
        const inWay = [[393, 332, 6], [378, 344, 6], ...WOOD.door];
        if (k === 0) {
          it.walkTo([...inWay, [369.4, 372.4, 6]], 1.1);
          it.mark = it.T;
          // sits on the low pile turning a log over, looking for worms (Middot 2:5) ⚙
          it.stand(0.05, 180);
          it.stand(Math.max(1, tL - tA - 0.2), WOOD.sit.face, { pose: 'sit', prop: 'gizrin_branch', at: [WOOD.sit.at[0], WOOD.sit.at[1], WOOD.sit.at[2] - 1.0 + 1.2], ease: 0.012 });
          it.stand(0.1, 180, { at: [369.4, 372.4, 6], ease: 0.012 });
          it.walkTo([[369.4, 372.4, 6], ...[...inWay].reverse().slice(0, -1), [393, 329, 6]], 1.1);
        } else if (k === 1) {
          it.walkTo([...inWay, WOOD.kneel.at], 1.1);
          it.mark = it.T;
          const at = WOOD.kneel.at;
          let left = tL - tA, m = 0;
          while (left > 0.3 && m < 400) {
            const d = Math.min(left, 2 + 3 * rand(seed, 'wk', m));
            it.stand(d, WOOD.kneel.face, { pose: 'kneel', prop: 'gizrin_branch', at, phase: (q, u) => (u < 0.12 ? (u / 0.12) * 0.5 : u > d - 0.12 ? 0.5 + ((u - d + 0.12) / 0.12) * 0.5 : 0.5), turn: m === 0 });
            left -= d;
            if (left > 0.4 && rand(seed, 'wt', m) < 0.25) {
              // a wormy log: unfit for the altar — thrown aside onto the reject heap
              it.stand(0.25, 220, { pose: 'toss', phase: (q) => q, prop: 'gizrin_branch', at });
              left -= 0.25;
            } else if (left > 0.2) { it.stand(0.15, WOOD.kneel.face, { at }); left -= 0.15; }
            m++;
          }
          it.walkTo([at, ...[...inWay].reverse().slice(0, -1), [393, 329, 6]], 1.1);
        } else {
          // carriers: from the piles to the sorting floor (k 2) and the sorted logs to the east stacks (k 3)
          // (the second takes the sorted logs from the floor's far end, not where the first lays them down)
          const [from, to] = k === 2 ? [WOOD.pile, WOOD.floor] : [WOOD.floor2, WOOD.stack];
          it.walkTo([...inWay, from], 1.1);
          it.mark = it.T;
          let left = tL - tA, m = 0;
          while (left > 0.6 && m < 400) {
            const t0 = it.T;
            it.stand(0.18, 0, { pose: 'kneel', phase: (q) => q, at: from });
            it.walkTo([from, to], 0.9, { pose: 'carry_shoulder_walk', prop: 'gizrin_branch' });
            it.stand(0.18, 0, { pose: 'kneel', phase: (q) => q, prop: 'gizrin_branch', at: to });
            it.walkTo([to, from], 1.0);
            it.stand(0.3 + rand(seed, 'wc', k, m) * 1.5, 0, { at: from });
            left -= it.T - t0; m++;
          }
          it.walkTo([from, ...[...inWay].reverse().slice(0, -1), [393, 329, 6]], 1.1);
        }
      },
    }))]);
  }
  state.troupes.push(new Troupe(state.wood, { plan: (k) => eps[k], legs: (e) => e.it }));
}

// ------------------------------------------------------------------------------------------------ nazirites
/**
 * The day's nazirites: as many as private-offerings counted (its one day quantile — CLAUDE.md), none on many days;
 * without G5, this module's own draw from offerings.js. Each set: the party up from the city over the Mount to Sha'ar
 * HaKorban's flight (the nazir leading the ram, a companion the two lambs, another the basket), the animals in the
 * court (g4/sets.js scriptNazir, at rings and hooks G5 does not use, kept clear of its bookings), the shaving and the
 * cooking in the chamber, the waving in the court (scriptWaving), home by the circuit.
 */
function* nazirites(state, P, seed, sim, ctx, book) {
  const [w0, w1] = P.W.naz;
  const G = geoOf(ctx);
  const P5 = g5PlanOf(ctx, sim);
  const f = OFFERING_TYPES.nazir.frequency;
  const n = P5 ? (P5.counts?.nazir ?? 0) : Math.round(f.lo + dayQuantile(ctx) * (f.hi - f.lo));
  P.nNaz = n;
  P.nazSource = P5 ? 'private-offerings' : 'own draw';
  if (!n) return;
  const fires = [];
  const ep = { nazir: [[], [], []], comp: Array.from({ length: 6 }, () => []), lamb: [[], []], ewe: [[], []], ram: [[], []] };
  const span = Math.max(0, w1 - w0 - 175);
  const back = entryBack();
  for (let i = 0; i < Math.min(3, n); i++) {
    if (i > 0) yield;
    const target = w0 + 8 + span * ((i + 0.1 + 0.8 * rand(seed, 'nz', i)) / Math.min(3, n));
    // the court: the earliest placement (of a few ways to lay it out) from the target on
    const pl = placeSet(NAZIR_COMBOS.map((combo) => (F) => scriptNazir(G, i, seed, combo, back, F)), target, book, P5, G, { maxShift: 150, step: 3 });
    if (!pl) continue;
    const B = pl.B, sy = B.sync, tA = B.s;
    if (tA + 140 > w1 + 40) continue;
    bookSet(B, book, P5, pl.hot, WHO, pl.H, pl.own);
    // ---- the party up from the city to the foot of the Korban gate's flight, the animals on their ropes behind
    const gate = bestEntry('korban');
    // the animals walk where their leaders walked: their lines in the lanes are checked and booked with the leader's
    // (g4/mount.js lags — a booked shadow alone could run into a walker booked before)
    const arrive3 = (target2, pose, prop, prev, lags) => booked(book, target2, (it) => { arrive(it, { gate, spur: 'korban', cls: 0, pose, prop, prev, lags }); it.mark = it.T; });
    const eO = arrive3(tA, 'lead_walk', null, null, [sy.lagR]);
    const eC1 = arrive3(tA + sy.dtC1, 'lead_walk', null, eO.it.cols, sy.lagL);
    const eC2 = arrive3(tA + sy.dtC2, 'carry_shoulder_walk', 'sal_matzot', eC1.it.cols);
    const k3 = i % 3, k2 = i % 2, kR = i % 2;
    ep.nazir[k3].push(eO);
    ep.comp[2 * k3].push(eC1);
    ep.comp[2 * k3 + 1].push(eC2);
    const lead = (pool, k) => () => pool.slot(k).actor || null;
    ep.ram[kR].push({ t0: eO.t0, T: eO.T, it: new Follower(eO.it, sy.lagR), leader: lead(state.nazir, k3) });
    // the ewe (the chatat) and the lamb (the olah) on C1's rope
    ep.ewe[k2].push({ t0: eC1.t0, T: eC1.T, it: new Follower(eC1.it, sy.lagL[0]), leader: lead(state.comp, 2 * k3) });
    ep.lamb[k2].push({ t0: eC1.t0, T: eC1.T, it: new Follower(eC1.it, sy.lagL[1]), leader: lead(state.comp, 2 * k3) });
    // ---- the court (tracks on the same figures)
    const forced = new Map();
    for (const tr of B.tracks) {
      if (tr.role === 'O') forced.set(tr, k3);
      else if (tr.role === 'C1') forced.set(tr, 2 * k3);
      else if (tr.role === 'C2') forced.set(tr, 2 * k3 + 1);
      else if (tr.role === 'AR') forced.set(tr, kR);
      else if (tr.role === 'AC') forced.set(tr, k2);
      else if (tr.role === 'AO') forced.set(tr, k2);
    }
    state.cast.assign(B, forced);
    // ---- the chamber
    const ch = chamber(state, P, seed, sim, ctx, book, G, P5, B, i, k3, ep);
    if (!ch) continue;
    fires.push([...ch.fire, k3]);
    P.naz.push({ t0: tA, set: B, wave: ch.wave, span: ch.span });
    P.sets.push(B);
    if (ch.wave) P.sets.push(ch.wave);
  }
  P.naz.sort((a, b) => a.t0 - b.t0);
  P.nazFire = (t, pit) => {
    let v = 0;
    for (const [a, b, k] of fires) if (k === pit && within(t, a - 1, b + 1)) v = Math.max(v, smooth(a - 1, a + 1, t) * (1 - smooth(b - 3, b, t)) * 0.75);
    return v;
  };
  const leadCb = (k, slot, s, e) => { const L = e.leader?.() || null; if (slot._lead !== L) { slot._lead = L; slot.actor?.setLead?.(L); } };
  // the waving's phase from its clock start: the kohen's wave_under beneath (g4/sets.js scriptWaving) shares it
  const waveCb = (k, slot, s, e) => { if (s.pose === 'wave' && Number.isFinite(e.tW)) { const x = (P.tNow - e.tW) * 60 * WAVE_RATE; s.phase = x - Math.floor(x); } };
  state.troupes.push(Object.assign(new Troupe(state.nazir, { plan: (k) => ep.nazir[k], legs: (e) => e.it }), { cb: waveCb }));
  state.troupes.push(new Troupe(state.comp, { plan: (k) => ep.comp[k], legs: (e) => e.it }));
  state.troupes.push(Object.assign(new Troupe(state.setLamb, { plan: (k) => ep.lamb[k], legs: (e) => e.it }), { cb: leadCb }));
  state.troupes.push(Object.assign(new Troupe(state.setEwe, { plan: (k) => ep.ewe[k], legs: (e) => e.it }), { cb: leadCb }));
  state.troupes.push(Object.assign(new Troupe(state.setRam, { plan: (k) => ep.ram[k], legs: (e) => e.it }), { cb: leadCb }));
}

/**
 * The nazir's party from the foot of the fifteen steps on: the shaving in the chamber (C2 shaves him), the ram's meat
 * into the pot (C1, who lights the fire), the hair with some broth under the pot, the cooked foreleg taken by a kohen
 * and carried up with the nazir to the waving, back down, and home with the meat and the loaves by the circuit.
 * Returns { fire: [t0, t1], wave } (the placed waving set).
 */
function chamber(state, P, seed, sim, ctx, book, G, P5, B, i, k3, ep) {
  const sy = B.sync, tA = B.s;
  const pit = NAZ.pits[k3], bench = NAZ.bench[k3];
  // the pot on its pit (the hearth's value for the cue's place); the places in front of it on the floor: C1 tending it,
  // the nazir at it with his hair, a step back while the kohen takes the foreleg
  const potAt = [pit[0], pit[1], 6];
  const tendC1 = [NAZ.tend, pit[1] - 1.0, 6], atPotN = [NAZ.tend, pit[1] + 0.6, 6], backN = [NAZ.tend - 1.0, pit[1] + 1.7, 6];
  const benchAt = [bench[0], bench[1] + 1.25, 6];
  const sitAt = [bench[0], bench[1] + 0.45, 6.9 - 1.0];
  const basketAt = [bench[0] - 1.1, bench[1] - 0.2, 6.9];
  const r = (k) => rand(seed, 'nzc', i, k);
  // ---- C1 with the meat: to the pot, the meat in, the fire lit
  const c1 = new Itin();
  c1.walkTo([sy.pMeatFoot, ...TO_NAZ.slice(1), [NAZ.tend - 2.0, pit[1] - 1.0, 6], tendC1], 1.0, { pose: 'carry_shoulder_walk', prop: 'lamb_carcass' });
  c1.stand(1.0, 90, { pose: 'pour', prop: 'lamb_carcass' });          // the meat into the pot on the pit
  const tPot = tA + sy.tMeatFoot + c1.T;               // the meat in the pot
  c1.stand(1.4, 90, { pose: 'stoke', prop: null });
  const tCooked = tPot + 24 + 6 * r(1);                  // ⚙ the foreleg boiled (compressed)
  // ---- the nazir: to the bench, shaved, the hair to the pot
  const nz = new Itin();
  nz.walkTo([sy.pNazirOut, ...TO_NAZ.slice(1), [benchAt[0], benchAt[1] + 1.2, 6], benchAt], 1.05);
  nz.stand(0.12, 0, {});
  const tSit = tA + sy.tNazirFoot + nz.T;
  const shave = 18 + 8 * r(2);                           // offerings.js giluach: 15–30 min
  nz.stand(shave, 0, { pose: 'sit', at: sitAt, ease: 0.045 });
  nz.done();
  const tShaved = tSit + shave;
  ep.nazir[k3].push({ t0: tA + sy.tNazirFoot, T: nz.T, it: nz });
  // C2: sets the basket of matzot down on the bench (people's sal_matzot: ten challot and ten rekikin, Menachot 7:2,
  // 76b) and shaves his head with a razor (the ta'ar, Bamidbar 6:5, 6:18 — people's razor) ⚙ who shaves
  const c2 = new Itin();
  c2.walkTo([sy.pC2Foot, ...TO_NAZ.slice(1), [bench[0] - 1.1, bench[1] + 1.6, 6]], 1.0, { pose: 'carry_shoulder_walk', prop: 'sal_matzot' });
  c2.stand(0.3, 180, { pose: 'kneel', phase: (q) => q, prop: 'sal_matzot' });
  const tBasket = tA + sy.tC2Foot + c2.T;
  c2.walkTo([[bench[0] - 1.1, bench[1] + 1.6, 6], [bench[0] + 0.3, bench[1] + 2.4, 6]], 0.8);
  c2.stand(Math.max(0.5, tShaved - (tA + sy.tC2Foot + c2.T)), 180, { pose: 'semichah_high', prop: 'razor' });
  c2.stand(0.3, 180, {});
  // the shaven man: the hair and some broth under the pot once the pot has cooked a while (Nazir 6:8; Rambam Nezirut 8:2)
  const sh = new Itin();
  sh.stand(0.12, 0, { at: sitAt, pose: 'sit' });
  sh.stand(0.15, 0, { at: benchAt, ease: 0.012 });
  const tHair = Math.max(tShaved + 1.2, tPot + 6);
  sh.stand(Math.max(0.1, tHair - (tShaved + sh.T) - 0.6), 0, { pose: 'stand' });
  sh.walkTo([benchAt, [NAZ.tend - 2.2, pit[1] + 0.6, 6], atPotN], 0.9, { pose: 'carry_walk', prop: 'bowl:water/0.4' });
  const tToss0 = tShaved + sh.T;
  sh.stand(0.4, 90, { pose: 'pour', phase: (q) => q, prop: landing('bowl:water/0.4>0', potAt[0] - 1, potAt[1], 6.4) });
  sh.stand(0.3, 90, { pose: 'toss', phase: (q) => q, prop: 'bowl' });
  P.cues.push({ key: `naz-hair:${Math.round(tA)}`, at: tToss0 + 0.55, pos: potAt,
    text: { en: 'The nazir takes some of the broth, puts it on his hair, and casts the hair into the fire under the pot of his peace-offering (Nazir 6:8; Rambam Nezirut 8:2)', he: 'וְנוֹטֵל מִן הָרֹטֶב וְנוֹתֵן עַל הַשֵּׂעָר וּמְשַׁלֵּחַ תַּחַת הַדּוּד' } });
  // ---- the waving: a kohen comes down for the cooked foreleg and a loaf and a wafer, and up with him to the court
  const wPl = placeSet((F) => scriptWaving(G, i, seed, sy, { potAt, basketAt }, F), tCooked, book, P5, G, { maxShift: 40 });
  let tUp = tCooked, tW = NaN, tBack = NaN, wave = null;
  if (wPl) {
    wave = wPl.B;
    bookSet(wave, book, P5, wPl.hot, WHO, wPl.H, wPl.own);
    state.cast.assign(wave, new Map());
    sy.onTable.forEach((p, q) => { p.t1 = wave.s + wave.sync.tTable[q]; });     // (taken from the marble table for the waving)
    tUp = wave.s + wave.sync.tTake;               // the kohen has the foreleg and the loaves: they go up
    tW = wave.s + wave.sync.tW;
    tBack = tW + wave.sync.dur;
  }
  // the shaven man waits by the pot (a step back while the kohen takes the foreleg), then goes up behind the kohen
  sh.stand(Math.max(0.2, tUp - 0.9 - (tShaved + sh.T)), 80, { pose: 'stand' });
  sh.walkTo([atPotN, backN], 0.6);
  sh.stand(Math.max(0.1, tUp - (tShaved + sh.T)), 80, { pose: 'stand' });
  if (wave) {
    const up = [backN, ...[...TO_NAZ].reverse().slice(1), ...graphPts(G, STEP_FOOT, wave.sync.ownerIn, { to: 'E_M' }).slice(1), wave.sync.owner];
    const upIt = new Itin(); upIt.walkTo(up, 1.0);
    // a pace behind the kohen, arriving as the waving begins
    const tG = wave.s + wave.sync.tGive;
    sh.stand(Math.max(0.05, tG - 0.05 - upIt.T - (tShaved + sh.T)), 80, { pose: 'stand' });
    sh.walkTo(up, 1.0);
    // the foreleg, the loaf and the wafer laid on his palms (g4/sets.js scriptWaving's give, on the same minute)
    sh.stand(Math.max(0.01, tG - (tShaved + sh.T)), 270, { pose: 'stand' });
    sh.stand(0.045, 270, { pose: 'give_limbs', phase: (q) => q * GIVE.at });
    sh.stand(0.035, 270, { pose: 'give_limbs', phase: (q) => GIVE.at + q * (1 - GIVE.at), prop: 'limb_foreleg', left: 'chavitin' });
    sh.stand(Math.max(0.01, tW - (tShaved + sh.T)), 270, { pose: 'carry_limbs', prop: 'limb_foreleg', left: 'chavitin' });
    sh.stand(wave.sync.dur, 270, { pose: 'wave', prop: 'limb_foreleg', left: 'chavitin', phase: (q, u) => { const x = (u * 60) * WAVE_RATE; return x - Math.floor(x); } });
    P.cues.push({ key: `naz-wave:${Math.round(tW)}`, at: tW + 0.3, pos: wave.sync.owner,
      text: { en: 'The kohen puts the cooked foreleg, a loaf and a wafer on the nazir\'s palms with the breast, the thigh and the eimurim, his own hands beneath, and waves them; now the nazir may drink wine (Nazir 6:9; Rambam MK 9:9)', he: 'וְנוֹתֵן עַל כַּפֵּי הַנָּזִיר וּמְנִיפָן' } });
    // given back into the kohen's hands: they are his (Bamidbar 6:20)
    sh.stand(0.06, 270, { pose: 'carry_limbs', prop: 'limb_foreleg', left: 'chavitin' });
    sh.stand(0.045, 270, { pose: 'give_limbs', phase: (q) => q * GIVE.at, prop: 'limb_foreleg', left: 'chavitin' });
    sh.stand(0.035, 270, { pose: 'give_limbs', phase: (q) => GIVE.at + q * (1 - GIVE.at) });
    sh.stand(0.2, 270, {});
    // back down to his chamber
    const down = [wave.sync.owner, wave.sync.ownerIn, ...graphPts(G, wave.sync.ownerIn, STEP_FOOT, { from: 'E_M' }).slice(1), ...TO_NAZ.slice(1), backN];
    sh.walkTo(down, 1.05);
  }
  const tHome = tShaved + sh.T + 0.6;                  // all three set off with the meat and the loaves
  // ---- home: C1 with the cooked meat, C2 with the basket, the nazir, by the en spur and the circuit
  const home = (it, pose, prop, from, prev) => {
    it.walkTo([from, ...[...TO_NAZ].reverse().slice(1, -1), [393, 329, 6]], 1.0, { pose, prop });
    leave(it, { spur: 'en', cls: 0, pose, prop, prev });
  };
  // C1 tends the pot till they go; the meat to take home in an earthenware pot of the period's Jerusalem ware (people's
  // clay_pot) ⚙ vessel
  c1.stand(Math.max(0.5, tHome - (tA + sy.tMeatFoot + c1.T)), 90, { pose: 'stand' });
  c1.stand(0.5, 90, { pose: 'kneel', phase: (q) => q, prop: 'clay_pot' });
  c2.walkTo([[bench[0] + 0.3, bench[1] + 2.4, 6], [bench[0] + 1.6, bench[1] + 2.4, 6]], 0.8);
  c2.stand(Math.max(0.3, tHome - 0.2 - (tA + sy.tC2Foot + c2.T)), 180, { pose: 'stand' });
  c2.stand(0.3, 180, { pose: 'kneel', phase: (q) => 1 - q, prop: 'sal_matzot' });
  // the three go out one behind another, booked on the Mount from their clock start
  const goHome = (it, t0It, pose, prop, prev) => {
    it.mp = mpOf(book, t0It, WHO);
    home(it, pose, prop, [it.end.X, it.end.Y, it.end.Z], prev);
    it.done();
  };
  goHome(sh, tShaved, 'walk', null, null);
  goHome(c1, tA + sy.tMeatFoot, 'carry_walk', 'clay_pot', sh.cols);
  goHome(c2, tA + sy.tC2Foot, 'carry_shoulder_walk', 'sal_matzot', c1.cols);
  // the same man, shaven (the nazir's slot from the bench on; people's setShaven('head') — P.shaven)
  ep.nazir[k3].push({ t0: tShaved, T: sh.T, it: sh, tW });
  P.shaven.push([tShaved, tShaved + sh.T + 0.05, k3]);
  ep.comp[2 * k3].push({ t0: tA + sy.tMeatFoot, T: c1.T, it: c1 });
  ep.comp[2 * k3 + 1].push({ t0: tA + sy.tC2Foot, T: c2.T, it: c2 });
  // the basket on the bench while he is shaved (a free prop)
  P.free.push({ name: 'sal_matzot', t0: tBasket + 0.15, t1: tHome - 0.2, at: basketAt, h: 0 });
  // the chamber in use: from the first of the party across Ezrat Nashim to it until all three have left it (the
  // nazirites' listed window — qa-r2 SIM-R2-6)
  const span = [tA + Math.min(sy.tMeatFoot, sy.tNazirFoot, sy.tC2Foot), tHome + 0.8];
  return { fire: [tPot - 0.6, tHome + 0.5], wave, span };
}

/** free props of the day's plan (P.free: { name, t0, t1, at, h }): the basket on the bench, the dough on the table —
 *  one lazily spawned actor per item, shown in its window */
function poseFree(ctx, state, P, t) {
  for (let i = 0; i < P.free.length; i++) {
    const b = P.free[i];
    const want = within(t, b.t0, b.t1);
    let f = state.free[i];
    if (f && f.name !== b.name) { f.a?.dispose?.(); f = state.free[i] = undefined; }
    if (want && f === undefined) {
      let a = null;
      try { a = ctx.people?.spawnProp?.(b.name, { seed: SEED + i }) || null; a?.setVisible?.(false); } catch { a = null; }
      f = state.free[i] = a ? { a, on: false, key: '', name: b.name } : null;
    }
    if (!f) continue;
    if (want) {
      const key = `${b.at.join(',')},${b.h}`;
      if (f.key !== key) { f.key = key; f.a.setSite(b.at[0], b.at[1], b.at[2]); f.a.setHeading(b.h || 0); }
      if (!f.on) { f.on = true; f.a.setVisible(true); }
    } else if (f.on) { f.on = false; f.a.setVisible(false); }
  }
  for (let i = P.free.length; i < state.free.length; i++) { const f = state.free[i]; if (f?.on) { f.on = false; f.a.setVisible(false); } }
}

// ------------------------------------------------------------------------------------------------ the Golah wheel
function golah(state, P, seed, sim, book) {
  const [w0, w1] = P.W.golah;
  // the operator at people's CRANK station: east of the wheel's plane facing it, south of the axle (the hub up to his
  // right); the wheel's plane 2.1 amot east of the cistern's centre (courts/chambers.js golah) — read off the movable
  const CR = P.ctx.people?.stations?.crank || CRANK_FALLBACK;
  const wn = P.ctx.movables?.get?.(WHEEL);
  const hub = wn ? w2m(wn.position) : { X: 93.0, Y: 386.0 };
  const crankAt = [hub.X + 2.1 + CR.stand.eastOfWheel, hub.Y + CR.stand.fromAxle, 16];
  // one draw every CYCLE minutes: the bucket raised (the drum winds its rope — ≈ 3.75 turns for the 13 amot from the
  // water to the curb), emptied, lowered again ⚙
  const CYCLE = 6, RAISE = [0.3, 2.6], LOWER = [3.7, 4.8];
  // (a whole number of his pulls, and at rest a spoke in his two hands: he begins and ends with both on it)
  const TURNS = 15 * (Math.PI / 2), REST = (CR.spin0 ?? 0.768) + 0.2 * (Math.PI / 2);
  const t0 = w0 + 3, t1 = w1 - 3;
  const nCyc = Math.max(0, Math.floor((t1 - t0) / CYCLE));
  P.wheelAngle = (t) => {
    if (!within(t, t0, t0 + nCyc * CYCLE)) return REST;
    const u = since(t, t0) % CYCLE;
    if (u < RAISE[0]) return REST;
    if (u < RAISE[1]) return REST + TURNS * smooth(RAISE[0], RAISE[1], u);
    if (u < LOWER[0]) return REST + TURNS;
    if (u < LOWER[1]) return REST + TURNS * (1 - smooth(LOWER[0], LOWER[1], u));
    return REST;
  };
  for (let c = 0; c < nCyc; c++) P.cues.push({ key: `golah:${Math.round((t0 + c * CYCLE) * 10)}`, at: t0 + c * CYCLE + RAISE[0] + 0.05, pos: [93, 386, 18], sound: 'muchni', range: 22 });
  // the two Levites: in by Sha'ar HaNitzotz from the north side of the Mount (report §61 ⚙ who turned it)
  const eps = [0, 1].map((k) => [booked(book, w0 + 0.3 * k, (it) => visit(it, {
    gate: 'ce', spur: 'nitzotz', v: 1.2,
    build: (it) => {
      const S = k === 0 ? { at: crankAt, face: CR.stand.heading } : GOLAH.curb;
      it.walkTo([[114.5, 396, 16], [104, 382, 16], ...GOLAH.door, ...(k === 0 ? [[crankAt[0], crankAt[1] - 1.2, 16]] : []), S.at], 1.05);
      it.mark = it.T;
      // until the first cycle, at the post; then every cycle laid against its own start (no drift)
      it.stand(Math.max(0.2, t0 - (w0 + 0.3 * k)), S.face, { pose: 'stand' });
      const cyc0 = it.T;
      const at = (c, x) => cyc0 + c * CYCLE + x;      // minutes into the itinerary of cycle c's moment x
      for (let c = 0; c < nCyc; c++) {
        if (k === 0) {
          // hand over hand on the spokes as the bucket comes up (people's crank, its phase from the wheel's angle — set
          // per frame by the troupe's callback), holding the loaded wheel while the bucket is emptied, letting it run
          // back hand over hand (the clip played backwards with the angle)
          it.stand(at(c, RAISE[0]) - it.T, S.face, { pose: 'stand' });
          it.stand(at(c, LOWER[1]) - it.T, S.face, { pose: 'crank', phase: CRANK_PH });
          it.stand(at(c + 1, 0) - it.T, S.face, { pose: 'stand' });
        } else {
          it.stand(at(c, RAISE[1]) - it.T, S.face, { pose: 'stand' });
          it.stand(0.3, S.face, { pose: 'carry', prop: 'bowl:water/0.85' });      // the bucket at the curb ⚙ prop
          it.stand(0.1, S.face, { pose: 'pour', phase: (q) => q, prop: landing('bowl:water/0.85>0', S.at[0] + 0.25, S.at[1] + 0.75, 17), turn: false });   // into the jar
          it.stand(0.2, S.face, { pose: 'stand', prop: 'bowl', turn: false });
          it.stand(0.3, S.face, { pose: 'stand', prop: 'wine_jug:water/0.8', turn: false });
          // out of the door with the jar to the court and back (the water for the court's needs) ⚙
          it.walkTo([S.at, [93.0, 379.6, 16], GOLAH.outside], 0.9, { pose: 'carry_walk', prop: 'wine_jug:water/0.8' });
          it.stand(0.12, 140, { pose: 'pour_low', phase: (q) => q, prop: landing('wine_jug:water/0.8>0', GOLAH.outside[0] + 0.6, GOLAH.outside[1] - 0.8, 16) });      // over the pavement, to rinse it
          it.walkTo([GOLAH.outside, [93.0, 379.6, 16], S.at], 1.0, { prop: 'wine_jug:none' });
          it.stand(Math.max(0.05, at(c + 1, 0) - it.T), S.face, { pose: 'stand' });
        }
      }
      it.stand(Math.max(0.2, w1 - (t0 + nCyc * CYCLE)), S.face, { pose: 'stand' });
      it.walkTo([S.at, ...[...GOLAH.door].reverse(), [104, 382, 16], [110, 396, 16]], 1.05);
    },
  }))]);
  // the crank's phase on the wheel's angle at this very t (people's CRANK.phaseAt), whatever the booking's rounding
  const cb = (k, slot, s) => { if (s.pose === 'crank') s.phase = CR.phaseAt(P.wheelAngle(P.tNow)); };
  state.troupes.push(Object.assign(new Troupe(state.golah, { plan: (k) => eps[k], legs: (e) => e.it }), { cb }));
  // the lamp for the draws before full light ⚙
  const sr = P.ctx.time?.zmanim?.sunrise ?? 356;
  if (w0 < sr + 30) P.lamps.push([LAMPS.golah, w0, Math.min(w1, sr + 30)]);
}

// ------------------------------------------------------------------------------------------------ the Parvah
// The salters are kohanim in the holy garments: they come out of Beit HaMoked (where the kohanim on duty come and go —
// private-offerings' MOK_X) across the court on its walking graph to the Parvah, never over the Mount ⚙
function parvah(state, P, seed, sim, ctx) {
  const [w0, w1] = P.W.parvah;
  P.lamps.push([LAMPS.parvah, w0, w1]);            // the salting in the closed chamber, by its lamp ⚙
  const G = geoOf(ctx);
  const inWay = graphPts(G, 'MOK_X', 'S_PAR', {});
  const outWay = graphPts(G, 'S_PAR', 'MOK_X', {});
  const planFn = (k) => {
    const it = new Itin();
    if (k < 2) {
      const S = PARVAH.salters[k];
      it.walkTo([...inWay, ...PARVAH.door.slice(1), S.at], 1.15);
      it.mark = it.T;
      workAt(it, w1 - w0 - 0.4 * k, S.at, S.face, [['salt', 'salt', 4], ['stand', 'salt', 2]], seed, `pv${k}`);
      it.walkTo([S.at, ...[...PARVAH.door].reverse(), ...outWay.slice(1)], 1.15);
    } else {
      // to and fro: salt from Lishkat HaMelach next door; a fresh hide thrown over a rack ⚙
      it.walkTo([...inWay, ...PARVAH.door.slice(1), PARVAH.rack.at], 1.15);
      it.mark = it.T;
      let left = w1 - w0 - 1, n = 0;
      while (left > 4 && n < 200) {
        const t0 = it.T;
        it.walkTo([PARVAH.rack.at, ...[...PARVAH.door].reverse(), ...PARVAH.melach], 1.0);
        it.stand(0.4, 180, { pose: 'kneel', phase: (q) => q });
        it.walkTo([...[...PARVAH.melach].reverse(), ...PARVAH.door, PARVAH.rack.at], 0.9, { pose: 'carry_walk', prop: 'salt' });
        it.stand(0.5, 180, { pose: 'salt', prop: 'salt' });
        it.stand(0.3, 180, { pose: 'raise_hands', prop: 'hide' });
        it.stand(1.5 + 4 * rand(seed, 'pr', n), 180, { pose: 'salt', prop: 'salt' });
        left -= it.T - t0; n++;
      }
      if (left > 0.2) it.stand(left, 180, { pose: 'stand' });
      it.walkTo([PARVAH.rack.at, ...[...PARVAH.door].reverse(), ...outWay.slice(1)], 1.15);
    }
    it.done();
    return [{ t0: w0 + 0.4 * k - it.mark, T: it.T, it }];
  };
  state.troupes.push(new Troupe(state.parvah, { plan: planFn, legs: (e) => e.it }));
}

// ------------------------------------------------------------------------------------------------ Beit Garmu
function garmu(state, P, seed, sim) {
  const [w0, w1] = P.W.garmu;
  // the twelve loaves, kneaded one by one and baked two by two (Menachot 11:1): kneaded and shaped in the hall's chol
  // half, baked in the showbread chamber's oven. Kohanim in the holy garments: they come out of Pinchas' chamber and
  // through the court and the Moked gate into the hall, never over the Mount ⚙
  const posts = [GARMU.oven, GARMU.kneaders[0], GARMU.kneaders[1], GARMU.shaper];
  P.lamps.push([LAMPS.garmu, w0, w1]);             // "a lamp in the bakery" (world-4): lit for the Friday baking ⚙
  const planFn = (k) => {
    const S = posts[k];
    const it = new Itin();
    const via = k === 0 ? [[214.0, 400.0, 16], GARMU.door, [217.0, 396.2, 16], [217.6, 395.0, 16]] : k === 3 ? [[214.6, 402.6, 16]] : [[212.2, 402.8, 16]];
    it.walkTo([...TO_MOKED, ...via, S.at], 1.15);
    it.mark = it.T;
    const min = w1 - w0 - 0.5 * k;
    if (k === 0) workAt(it, min, S.at, S.face, [['stoke', 'fork', 2], ['stand', 'fork', 1]], seed, 'ov');
    else if (k < 3) {
      it.stand(0.25, S.face, { pose: 'kneel', phase: (q) => q * 0.5 });
      it.stand(Math.max(0.5, min - 0.5), S.face, { pose: 'kneel', phase: (q, u) => 0.5 + 0.02 * Math.sin(u * 380) * Math.max(0, Math.sin(u * 19)) ** 0.5, prop: 'bowl:flour/0.6' });
      it.stand(0.25, S.face, { pose: 'kneel', phase: (q) => 0.5 + q * 0.5 });
    } else {
      // the shaper (north of the kodesh line: shaping is outside, Menachot 11:2) takes each dough from the kneaders into
      // the mould and to the oven's door ⚙
      let left = min, n = 0;
      while (left > 1.5 && n < 300) {
        const t0 = it.T;
        const kn = GARMU.kneaders[n % 2].at;
        it.walkTo([S.at, [kn[0] + (n % 2 ? -0.9 : 0.9), kn[1] - 0.6, 16]], 0.9, { prop: 'bowl' });
        it.stand(0.4, n % 2 ? 80 : 280, { pose: 'carry', prop: 'bowl' });
        it.walkTo([[kn[0] + (n % 2 ? -0.9 : 0.9), kn[1] - 0.6, 16], S.at], 0.85, { pose: 'carry_walk', prop: 'bowl:flour/0.5' });
        it.stand(0.5, S.face, { pose: 'kemitzah', prop: 'bowl:flour/0.5' });
        it.walkTo([S.at, [217.4, 400.4, 16]], 0.8, { pose: 'carry_walk', prop: 'bowl:flour/0.5' });
        it.stand(0.3, 180, { pose: 'carry', prop: 'bowl:flour/0.5' });
        it.walkTo([[217.4, 400.4, 16], S.at], 0.85, { prop: 'bowl' });
        it.stand(1.0 + 2.2 * rand(seed, 'sh', n), S.face, { pose: 'stand', prop: 'bowl' });
        left -= it.T - t0; n++;
      }
      if (left > 0.1) it.stand(left, S.face);
    }
    it.walkTo([S.at, ...[...via].reverse(), ...[...TO_MOKED].reverse()], 1.15);
    it.done();
    return [{ t0: w0 + 0.4 * k - it.mark, T: it.T, it }];
  };
  state.troupes.push(new Troupe(state.garmu, { plan: planFn, legs: (e) => e.it }));
}

/** minutes into an itinerary (from `from`) at which it crosses Y 413 (the door to the chel) */
function doorCross(it, from) {
  const s = {};
  let prev = null;
  for (let u = from; u <= it.T; u += 0.01) { it.sample(u, s); if (prev != null && (prev - 413) * (s.Y - 413) <= 0) return u - from; prev = s.Y; }
  return 0;
}

// ------------------------------------------------------------------------------------------------ the seals
function seals(state, P, seed, sim, book, ctx) {
  const eps = [[], []];
  // ---- by day: the sale (sealsDay below), the two officers at their desk through it
  if (P.W.sealsDay) {
    const day = sealsDay(state, P, seed, sim, book, ctx);
    if (day) { eps[0].push(day.achiyah); eps[1].push(day.yochanan); }
  }
  // ---- the evening reckoning
  if (P.W.seals) {
    const [w0, w1] = P.W.seals;
    [0, 1].forEach((k) => {
      const S = k === 0 ? SEALS.achiyah : SEALS.yochanan;
      let passIn = 0, passOut = 0;
      const e = booked(book, w0 + 0.5 + 0.3 * k, (it) => visit(it, {
        gate: 'ce', spur: 'moked', v: 1.15,
        build: (it) => {
          passIn = it.T - 0.05;
          it.walkTo([[214.5, 409, 16], [S.at[0], S.at[1] + 1.4, 16], S.at], 1.0);
          it.mark = it.T;
          const min = w1 - w0 - 1.2 - 0.3 * k;
          if (k === 0) {
            // Achiyah brings out the seals from the chamber (Tamid 3:3 — the chamber of seals) ⚙
            it.stand(0.4, S.face);
            it.walkTo([S.at, SEALS.door, SEALS.inside], 0.8);
            it.stand(0.7, 20, { pose: 'stand' });
            it.walkTo([SEALS.inside, SEALS.door, S.at], 0.8, { prop: 'bowl:coins/0.5', pose: 'carry_walk' });
            workAt(it, Math.max(1, min - 2.6), S.at, S.face, [['carry', 'bowl:coins/0.5', 4], ['stand', 'bowl:coins/0.5', 1]], seed, 'ac');
          } else {
            // Yochanan counts out coin for each seal; a surplus to the Temple, a shortfall from his own (Shekalim 5:4) —
            // people's coins, on his open palm and in his fist
            it.stand(0.3, S.face, { at: S.at });
            workAt(it, min - 0.6, S.at, S.face, [['carry_limbs', 'coins', 3], ['kemitzah', 'coins', 2], ['stand', 'coins', 1]], seed, 'yo');
            it.stand(0.3, S.face, { at: S.at });
          }
          passOut = it.T;
          it.walkTo([S.at, [S.at[0] - 1.2, S.at[1] + 2.2, 16], [207.5, 409, 16]], 1.0);
        },
      }));
      P.chelPass.push(e.t0 + passIn, e.t0 + passOut + doorCross(e.it, passOut));
      // (the day's episode ends long before: the sale stops with the private offerings, dayHour 8.3)
      if (!eps[k].length || eps[k][eps[k].length - 1].t0 + eps[k][eps[k].length - 1].T < e.t0) eps[k].push(e);
    });
    P.cues.push({ key: `seals:${Math.round(w0)}`, at: w0 + 4, pos: SEALS.door,
      text: { en: 'In the evening Achiyah brings out the day\'s seals and receives coin to match from Yochanan ben Pinchas; a surplus goes to the Temple, a shortfall Yochanan pays from his own house (Shekalim 5:4)', he: 'וְלָעֶרֶב בָּאִין זֶה אֵצֶל זֶה' } });
  }
  state.troupes.push(new Troupe(state.seals, { plan: (k) => eps[k], legs: (e) => e.it }));
}

/**
 * The libations of the day's offerings that the sim stages, each with the moment its wine-bearer takes the wine up at
 * the silver table (his first leg with the jug): private-offerings' olot, shelamim and todot (Menachot 9:6; Rambam MK
 * 2:2 — not the chatat, asham, firstling or tithe; the kayitz olot are the public's, bought from the libations' own
 * surplus, Rambam KhM 7:13: no seal), the nazir's set (his olah lamb and his ram) and the metzora's (his three lambs).
 * → [{ key, tPick, jugs, seals: [SEAL_OF ids], what: { en } }]
 */
export function libationDeliveries(P5, sets) {
  const out = [];
  const pickOf = (tr) => { const g = tr.segs.find((x) => /^wine_jug(:|$)/.test(x.prop || '')); return g ? g.t0 : NaN; };
  if (P5?.ok) {
    for (const inst of P5.insts || []) {
      if (!LIB_TYPES[inst.type] || inst.job?.kayitz || inst.kayitz) continue;
      const picks = inst.tracks.filter((tr) => /^N2b?$/.test(tr.role) && tr.slot >= 0).map(pickOf).filter(Number.isFinite);
      if (!picks.length) continue;
      const sp = inst.species === 'goat' ? 'a goat' : inst.species === 'ram' ? 'a ram' : 'a lamb';
      const mother = inst.job?.set === 'yoledet' ? ' — a mother\'s, after childbirth' : '';
      out.push({ key: inst.id, tPick: Math.min(...picks), picks: picks.sort((x, y) => x - y), jugs: picks.length, seals: [inst.species === 'ram' ? 'zachar' : 'gedi'], what: { en: `${LIB_TYPES[inst.type]}, ${sp}${mother}` } });
    }
  }
  for (const B of sets || []) {
    if (B.type !== 'nazir' && B.type !== 'metzora') continue;
    const picks = B.tracks.filter((tr) => /N2$/.test(tr.role)).map(pickOf).filter(Number.isFinite);
    if (!picks.length) continue;
    out.push(B.type === 'nazir'
      ? { key: `set:nazir:${B.role}`, tPick: Math.min(...picks), jugs: 1, seals: ['gedi', 'zachar'], what: { en: 'a nazir\'s olah (a lamb) and his ram' } }
      : { key: `set:metzora:${B.role}`, tPick: Math.min(...picks), jugs: 1, seals: ['chotei'], what: { en: 'a healed metzora\'s three lambs' } });
  }
  for (const d of out) { d.sealText = d.seals.map((k) => SEAL_OF[k].en).join(' and '); d.sealNote = d.seals.map((k) => SEAL_OF[k].note).join('; '); }
  return out.sort((a, b) => a.tPick - b.tPick);
}

/**
 * The sale of the seals by day (Shekalim 5:4; Rambam KhM 7:12): for each libation the sim stages (libationDeliveries),
 * one man over the Mount into Beit HaMoked's chol half, at Yochanan's desk (the money held out, the seal received), at
 * Achiyah's (the seal held out, the wine received), at the kodesh line where a kohen takes it; the kohen carries it to
 * the silver table, where it waits until its bearer takes it up. One buyer at the desks at a time ⚙. Returns the two
 * officers' day episodes { achiyah, yochanan } (null when nothing is sold today).
 */
function sealsDay(state, P, seed, sim, book, ctx) {
  const [w0] = P.W.sealsDay;
  const D = SEAL_DAY;
  const G = geoOf(ctx);
  const P5 = g5PlanOf(ctx, sim);
  const n4 = sim.planOf?.('nikanor-stations');
  const dels = libationDeliveries(P5, [...P.sets, ...(n4?.sets || [])]);
  P.sealsDay = { n: 0, of: dels.length, buyers: [], dropped: 0 };
  if (!dels.length) return null;
  const jugProps = (d) => ({ prop: 'wine_jug', left: d.jugs > 1 ? 'wine_jug' : null });

  // ---- hand to hand (people's give, give_palm, give_on_palm: face to face, GIVE.apart between them). Both men's steps have
  // the same minutes, so that a thing leaves the one's hand as the other's closes on it
  const LIFT = 0.04, COME = 0.03, PASS = 0.027, BACK = 0.03, GO = GIVE.at / (0.25 * 60), OFF_HAND = (1 - GIVE.at) / (0.25 * 60), CHANGE = 0.06;
  /** the open palm held out for `gap` minutes: `a` lies on it until the other's hand has been there, then `b` */
  const palm = (it, h, a, b, first = true, last = true) => {
    if (first) it.stand(LIFT, h, { pose: 'give_palm', phase: (q) => 0.15 * q, prop: a });
    it.stand(COME + PASS, h, { pose: 'give_palm', phase: (q) => 0.15 + 0.25 * q, prop: a });
    it.stand(PASS, h, { pose: 'give_palm', phase: (q) => 0.4 + 0.1 * q, prop: b });
    if (last) it.stand(BACK, h, { pose: 'give_palm', phase: (q) => 0.85 + 0.15 * q, prop: b });
  };
  /** the other man's hand over that palm: `mine` before it is there (the coin, the seal), `got` after; hand 'l' | 'r' */
  const onPalm = (it, h, mine, got, hand = 'r', first = true, last = true, other = null) => {
    const o = (n) => (hand === 'r' ? { pose: 'give_on_palm', prop: n, left: other } : { pose: 'give_on_palm_l', prop: other, left: n });
    it.stand((first ? LIFT : 0) + COME, h, hand === 'r' ? { pose: 'stand', prop: mine, left: other } : { pose: 'stand', prop: other, left: mine });
    it.stand(PASS, h, { ...o(mine), phase: (q) => 0.5 * q });
    it.stand(PASS, h, { ...o(got), phase: (q) => 0.5 + 0.5 * q });
    if (last) it.stand(BACK, h, { ...(hand === 'r' ? { prop: got, left: other } : { prop: other, left: got }), pose: 'stand' });
  };
  /** the jugs, one after the other, from right hand to right hand */
  const passJugs = (it, h, n, giving) => {
    for (let j = 0; j < n; j++) {
      const left = n - j, J = 'wine_jug', had = giving ? { prop: J, left: left > 1 ? J : null } : { prop: null, left: j ? J : null }, has = giving ? { prop: null, left: left > 1 ? J : null } : { prop: J, left: j ? J : null };
      if (j) it.stand(CHANGE, h, { pose: 'stand', ...had });      // (his other one, or the first, passed across: lib/hands.js)
      it.stand(GO, h, { pose: 'give', phase: (q) => GIVE.at * q, ...had });
      it.stand(OFF_HAND, h, { pose: 'give', phase: (q) => GIVE.at + (1 - GIVE.at) * q, ...has });
    }
  };
  const passT = (n) => n * (GO + OFF_HAND) + (n - 1) * CHANGE, TURN_TO = 0.05, FETCH = 0.27;

  // ---- the buyer inside the hall, from the spur's end to the kodesh line and out to the spur's way out (minute 0 at
  // the spur's end); `marks` collects the moments of his exchanges, relative to it.mark (his arrival at the kodesh line)
  const inside = (it, d, marks) => {
    const t0 = it.T;
    const jp = jugProps(d);
    it.walkTo([...D.in, D.buyY], 1.1);
    it.stand(0.1, 270);
    const pay = it.T;
    palm(it, 270, 'coins', null, true, false);                                // the money held out on his palm, and taken
    palm(it, 270, null, 'seal', false, true);                                 // the seal put into his hand
    it.stand(0.06, 270, { prop: 'seal' });                                    // his hand closed on it
    it.walkTo([D.buyY, D.buyA], 0.8, { prop: 'seal' });
    it.stand(0.06, 270, { prop: 'seal' });
    const give = it.T;
    palm(it, 270, 'seal', null);                                              // the seal held out to Achiyah, and taken
    it.stand(FETCH, 270);                                                     // he waits for what he bought
    const take = it.T;
    passJugs(it, 270, d.jugs, false);                                         // the wine received
    it.walkTo([D.buyA, D.hand], 0.8, { pose: 'carry_walk', ...jp });
    it.mark = it.T;
    it.stand(TURN_TO, 180, { pose: 'carry', ...jp });                         // to the kohen across the line
    passJugs(it, 180, d.jugs, true);
    it.stand(0.06, 180);
    it.walkTo([D.hand, ...D.out], 1.05);
    if (marks) Object.assign(marks, { in: t0 - it.mark, pay: pay - it.mark, give: give - it.mark, take: take - it.mark, out: it.T - it.mark });
    return it;
  };
  const OFFS = [1, 2].map((jugs) => { const o = {}; inside(new Itin(), { jugs }, o); return o; }), offOf = (d) => OFFS[d.jugs > 1 ? 1 : 0];
  // the kohen's walk to the silver table and back (the G5 graph, as its libation-bearers walk it)
  const toTable = [D.kohen, ...graphPts(G, 'MOK_X', D.table.stand, { to: 'K_FW' }).slice(1)];
  const back = graphPts(G, D.table.stand, 'MOK_X', { from: 'K_FW' });
  const walkMin = (pts, v) => { const it = new Itin(); it.walkTo(pts, v); return it.T; };
  const MX = G.N?.MOK_X ? [G.N.MOK_X.X, G.N.MOK_X.Y, G.N.MOK_X.Z] : [210.75, 404.5, 16];   // where G5's kohanim come and go
  const tTable = walkMin(toTable, 1.05), tFromX = walkMin([MX, D.kohen], 1.0);

  // ---- when: the latest first, each one's wine on the table a few minutes before its bearer takes it, and one buyer
  // at the desks at a time (an earlier one goes earlier) ⚙
  const order = [...dels].sort((a, b) => b.tPick - a.tPick);
  let nextIn = Infinity;
  for (const d of order) {
    const lead = 1.5 + 6.5 * rand(seed, 'seal-lead', d.key);
    const OFF = offOf(d), has = TURN_TO + passT(d.jugs);
    let mark = d.tPick - lead - (has + tTable + 0.12);
    mark = Math.min(mark, nextIn - 0.12 - OFF.out);
    if (mark + OFF.in < w0 - 20) { d.skip = true; P.sealsDay.dropped++; continue; }
    d.mark = mark;
    d.tSet = mark + has + tTable + 0.12;
    nextIn = mark + OFF.in;
  }
  const live = dels.filter((d) => !d.skip).sort((a, b) => a.mark - b.mark);
  if (!live.length) return null;

  // ---- the buyers: over the Mount, booked in the G4 register, his arrival at the kodesh line on d.mark
  const gate = bestEntry('moked');
  const bEps = Array.from({ length: state.sealBuyers.count }, () => []);
  const freeSlot = (list, a, b) => list.findIndex((L) => !L.some((e) => a < e.t0 + e.T + 0.05 && b > e.t0 - 0.05));
  const kEps = Array.from({ length: state.sealKohanim.count }, () => []);
  for (const d of live) {
    let passIn = 0, passOut = 0;
    const e = booked(book, d.mark, (it) => visit(it, {
      gate, spur: 'moked', v: 1.15,
      build: (it) => { passIn = it.T - 0.05; inside(it, d); passOut = it.T; },
    }));
    // the kohen: from where G5's kohanim come and go in the hall to the line, the wine taken, to the silver table and
    // back (his own figure: who took the libations in is not recorded ⚙)
    const kT0 = d.mark - 0.05 - tFromX;
    const jp = jugProps(d);
    const it = new Itin();
    it.walkTo([MX, D.kohen], 1.0);
    it.stand(d.mark + TURN_TO - (kT0 + it.T), 0);
    passJugs(it, 0, d.jugs, false);
    it.walkTo(toTable, 1.05, { pose: 'carry_walk', ...jp });
    it.stand(0.12, D.table.face, { pose: 'carry', ...jp });
    const tDown = kT0 + it.T;
    it.stand(0.1, D.table.face);
    it.walkTo(back, 1.2);
    it.done();
    const kb = freeSlot(kEps, kT0, kT0 + it.T);
    const bb = freeSlot(bEps, e.t0, e.t0 + e.T);
    if (bb < 0 || kb < 0) { release(e.it.mp); d.skip = true; P.sealsDay.dropped++; continue; }
    e.d = d;
    bEps[bb].push(e);
    P.chelPass.push(e.t0 + passIn, e.t0 + passOut + doorCross(e.it, passOut));
    kEps[kb].push({ t0: kT0, T: it.T, it, d });
    d.tSet = tDown;
    P.sealsDay.n++;
    P.sealsDay.buyers.push({ key: d.key, mark: d.mark, pay: d.mark + offOf(d).pay, give: d.mark + offOf(d).give, take: d.mark + offOf(d).take, tSet: d.tSet, tPick: d.tPick, seals: d.seals });
  }
  const sold = live.filter((d) => !d.skip);
  if (!sold.length) return null;
  // the wine waiting on the silver table (four places along it; a ram's two jugs side by side) until its bearer
  const ys = D.table.ys, busyTo = ys.map(() => -Infinity);
  for (const d of [...sold].sort((a, b) => a.tSet - b.tSet)) {
    let j = -1;
    for (let i = 0; i + d.jugs <= ys.length && j < 0; i++) { let ok = true; for (let q = 0; q < d.jugs; q++) if (busyTo[i + q] > d.tSet) ok = false; if (ok) j = i; }
    if (j < 0) continue;
    for (let q = 0; q < d.jugs; q++) { busyTo[j + q] = (d.picks?.[q] ?? d.tPick) + 0.1; P.free.push({ name: 'wine_jug', t0: d.tSet, t1: d.picks?.[q] ?? d.tPick, at: [D.table.x, ys[j + q], D.table.z], h: 90 }); }
  }
  state.troupes.push(new Troupe(state.sealBuyers, { plan: (k) => bEps[k], legs: (e) => e.it }));
  state.troupes.push(new Troupe(state.sealKohanim, { plan: (k) => kEps[k], legs: (e) => e.it }));

  // ---- the two officers: at the desk from before the first buyer to after the last, answering each one ⚙
  const first = sold[0].mark + offOf(sold[0]).in - 3, last = sold[sold.length - 1].mark + offOf(sold[sold.length - 1]).out + 1.5;
  for (const [name, at] of D.shelf) P.free.push({ name, t0: first, t1: last, at, h: 90 });
  const officer = (k) => {
    const S = k === 0 ? D.achiyah : D.yochanan;
    let passIn = 0, passOut = 0;
    const e = booked(book, first + 0.3 * k, (it) => visit(it, {
      gate, spur: 'moked', v: 1.1,
      build: (it) => {
        passIn = it.T - 0.05;
        it.walkTo([...D.in, [S.at[0] + 1.3, S.at[1], 16], S.at], 1.0);
        it.mark = it.T;
        const abs0 = first + 0.3 * k - it.mark;              // clock minute of it.T = 0
        const until = (t, h, o) => { const dt = t - (abs0 + it.T); if (dt > 0.005) it.stand(dt, h, o); };
        for (const d of sold) {
          const OFF = offOf(d), jp = jugProps(d);
          if (k === 1) {
            // Yochanan: the seal ready in his left hand, he takes the money off the buyer's palm and puts the seal onto it
            // (Shekalim 5:4); the money put away before the next one ⚙
            until(d.mark + OFF.pay - 0.3, S.face);
            until(d.mark + OFF.pay, S.face, { left: 'seal' });
            onPalm(it, S.face, null, 'coins', 'r', true, false, 'seal');
            onPalm(it, S.face, 'seal', null, 'l', false, true, 'coins');
            it.stand(0.15, S.face, { prop: 'coins' });
          } else {
            // Achiyah: the seal taken, he turns to the ledge, takes one of the libations and gives it for the seal (5:4) ⚙
            until(d.mark + OFF.give, S.face);
            onPalm(it, S.face, null, 'seal');
            it.walkTo([S.at, D.stock.at], 0.7);
            it.stand(0.2, D.stock.face);                                // (time to take it off the ledge)
            it.walkTo([D.stock.at, S.at], 0.7, { pose: 'carry_walk', ...jp });
            until(d.mark + OFF.take, S.face, { pose: 'carry', ...jp });
            passJugs(it, S.face, d.jugs, true);
          }
        }
        until(last, S.face);
        passOut = it.T;
        it.walkTo([S.at, [207.7, S.at[1] + 0.2, 16], ...D.out.slice(-1)], 1.0);
      },
    }));
    P.chelPass.push(e.t0 + passIn, e.t0 + passOut + doorCross(e.it, passOut));
    e.day = true;
    return e;
  };
  P.sealsDay.span = [first, last];
  return { achiyah: officer(0), yochanan: officer(1) };
}

// ------------------------------------------------------------------------------------------------ cues
function cues(ctx, state, sim, t, P) {
  for (const c of P.cues) {
    if (!crossed(state, c.at)) continue;
    sim.cueAt(c.key, c.at, () => {
      if (!observerNear(ctx, c.pos, c.range ?? CAPTION_RANGE)) return;
      if (c.sound) sim.sound(c.sound, c.pos, { gain: 0.7 });
      if (c.text) sim.caption(c.text, { id: 'chambers', duration: 7 });
    });
  }
  // the sets' own cues: the leanings' words, the bleat at the binding, the libation
  for (const B of P.sets) for (const c of B.cues) {
    if (!crossed(state, c.t)) continue;
    sim.cueAt(`set:${B.role}:${c.key || c.id}:${Math.round(c.t * 10)}`, c.t, () => {
      if (!observerNear(ctx, c.pos, c.kind === 'sound' ? 60 : (c.range || 30))) return;
      if (c.kind === 'sound') sim.sound(c.id, c.pos, c.opts);
      else sim.caption(c.text, { id: 'chambers', duration: 6 });
    });
  }
}

export { norm, release, SPURS, CAPTION_RANGE };
