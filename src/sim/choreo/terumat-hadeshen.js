// Terumat hadeshen and the new fire (Tamid 1:4–2:5; Yoma 22a, 33a, 37a; report Part IV §10.8, §12, lock #17).
//
// Events served (choreo 'terumat-hadeshen'):
//   muchni            the winner of the first lottery goes alone, without a lamp, by the light of the altar fire (Tamid
//                     1:4 — "no one goes in with him"), and works Ben Katin's wheel: the kiyor rises from its well with the
//                     creak heard as far as Yericho; his waiting brothers say "the time has come" (Tamid 1:4, 3:8).
//   terumat-hadeshen  he sanctifies hands and feet at the kiyor, takes the silver pan from its niche between the ramp and the
//                     altar on the ramp's west, goes up the east half, clears the coals aside and scoops from the inner,
//                     consumed ones, goes round the top to the right and down the west half, turns north along the east
//                     of the ramp about ten amot and heaps the coals three tefachim from it (Tamid 1:4; Zevachim 6:3).
//   clearing-altar    seeing him come down, his brothers run, sanctify at the kiyor, take the shovels and forks and go up;
//                     the limbs left from the evening are pushed to the sides of the altar (Tamid 2:1).
//   tapuach           the ashes are shovelled up onto the tapuach in the middle of the altar (Tamid 2:2), and the night's
//                     burnt-out logs broken down with the forks.
//   great-pile        logs are carried up on the shoulder and laid one by one; the winner arranges the great pile on the east,
//                     its face east (Tamid 2:3–4; Yoma 22a). Every log, board and shovelful comes from a hand at its own
//                     minute (g2/woodwork.js, world/altar/wood-live.js); ten more of the watch carry with the brothers ⚙.
//   second-pile       fig wood for the incense pile opposite the SW horn; the leftover limbs pushed back into the fire; the
//                     two logs (Yoma 22a, 33a); both piles lit; all go down to Lishkat HaGazit (Tamid 2:5). On Shabbat the
//                     leftover limb is Friday's: it stays at the side of the altar until Shabbat ends - the end of a weekday's
//                     tamid does not override Shabbat (Rambam TuM 1:7; Kesef Mishneh there in the name of the Ritva).
// The module is `always`: it owns the kiyor's state all day — sunk in its well from the locking of the court ⚙ until the
// muchni raises it — the two logs on the great pile (morning and afternoon, Yoma 2:5, 22a), the wood stack by the ramp
// and the shovels and forks kept with the service vessels west of the ramp. Every pose is a pure function of (t, date):
// one Script per figure, rebuilt per date.
import { Script, runScripts, FreeProps, movableCall, playerNear, win, walkMin, jit, headingOf, SPEED,
  since, within, wrap, smooth } from './g2/lib.js';
import { AMAH } from '../../core/units.js';
import { places, rampUp, rampDown, circuit } from './g2/places.js';
import { pmLogs, stackPoint, boardAt, boardFrom, layBoard, PM_H } from './g2/tamid.js';
import { GREAT, INCENSE, KEEP, LOADS, CARRY, Pile, woodStack, takeLoad, stations, layLoad, forkWork, mindFire, shovelful } from './g2/woodwork.js';
import { LET_GO } from '../lib/throw.js';
import { toolStand, toolRest, TOOL_H, isOut } from './g1/forks.js';
import { HUMAN_CLIPS } from '../../people/clips.js';
import { landing } from '../../people/contents.js';
import { cueAt, crossed, CUE_LEAD } from '../lib/cue.js';
import { rand } from '../lib/core.js';
import { followView, bearingTo } from '../lib/watch.js';
import { terumatHadeshen as inspectHooks } from './describe/dawn.js';

const SEED = 0x7468;
const NB = 8;                      // "his brothers" (Tamid 2:1) — the number is not given ⚙
const CARRIERS = [0, 1, 2, 3, 4, 6];   // carry logs (Tamid 2:3) once the ashes are up ⚙
const TENDERS = [5, 7];            // tend the fire: the leftover limbs back into it (Tamid 2:5) ⚙
// Forty-odd loads of four billets make the pile, one every WOOD_GAP minutes: more than his eight brothers can bring in the
// time, so more of the watch come out of Beit HaMoked for the wood ⚙ (Tamid 2:1 "his brothers saw … and came running")
const NW = 10, WOOD_GAP = 0.21;
const LIFT = 1.7;                  // minutes the muchni takes to raise or sink the kiyor ⚙
const TWO_LOGS_BURN = 90;          // minutes the two thin gizrin stay visible on the great pile ⚙
const COALS_GLOW = 40;             // minutes the heaped coals glow at Beit HaDeshen ⚙
const LIMBS_BURN = 60;             // minutes the evening's leftover limbs stay visible once back in the fire ⚙
const SHABBAT_LIMB_END = 40;       // Shabbat: Friday's limb lies at the side until nightfall, sunset + this ⚙ (then burned, unstaged)
const COALS_PEAK = 0.2;            // the heaped coals: a low red glow, small flickers (fx has no 'embers' kind yet) ⚙
const SHABBAT_INCENSE = 0.85;      // Shabbat: eight se'ah of coals in the incense pile, not five (Tamid 2:5) ⚙ level
const SHABBAT_INCENSE_EASE = 240;  // … burning down to the builder's level over the morning ⚙
const CAPTION_RANGE = 260;         // m — the muchni was heard as far as Yericho (Tamid 3:8)
const NEAR = 45;                   // m — spoken lines
const FIRES = { great: 'altar.maarachah.great', inner: 'altar.maarachah.great.inner', incense: 'altar.maarachah.incense', kiyum: 'altar.maarachah.kiyum' };
const FIRE_KEYS = Object.keys(FIRES);
const FIRE_DEFAULT = { great: 1, inner: 0.9, incense: 0.6, kiyum: 0.75 };   // as the altar builder lights them
/** the night's embers the clearer finds at the muchni ⚙ — altar-night's wants sink to them before this module's begin */
const C2 = (b) => [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2];
export const EMBERS = { great: 0.55, inner: 0.45 };
const COALS_FIRE = 'sim.g2.terumat-coals';
// the muchni's wheel as the operator's pose meets it (people's ctx.people.stations.windlass / windlassRaise): the
// kiyor's raise(f) turns the wheel to (1 − f)·drop/0.36 rad (world/altar/kiyor.js); the pose's phase is the station's
// phaseAt(angle) — these fallbacks repeat people's formulas when the people module is absent
const WINDLASS_FALLBACK = { phaseAt(a) { const p = (a - Math.PI / 12) / (Math.PI / 2); return p - Math.floor(p); } };
const WINDLASS_RAISE_FALLBACK = { phaseAt(a) { const p = (-Math.PI / 12 - a) / (Math.PI / 2); return p - Math.floor(p); } };
const DRUM_R = 0.36;               // amot: the rope drum the wheel turns (world/altar/kiyor.js)
// the tapuach (world: altar.tapuach grow(f), 1 = site.js's mound): the night's ash settles as it cools ⚙, and the morning's
// is raked up onto it (Tamid 2:2) — near 1 always (world-3-fix: its collider is the full mound)
const TAPUACH_LOW = 0.94;
// the evening's limb not consumed by dawn (Tamid 2:1), lying on the altar's fire (altar-night's LAST_LIMB; spelled out here,
// since altar-night imports this module); the forks lift it over the pile's edge in FORKED minutes ⚙
const LAST_LIMB = 'last-limb', FORKED = 0.07;
// how far before him the fork's prongs are (amot): on the pile (people's stoke), on the floor (stoke_low)
const HIGH_AT = 1.45 / AMAH, LOW_AT = 1.07 / AMAH, MID_AT = 1.3 / AMAH;
// the side "Go" watches the winner from: the head of the ramp (site amot) ⚙
const KEVESH_SIDE = [217, 296];

export default {
  id: 'terumat-hadeshen',
  // inspect hooks (console-design §6.2): who each figure is and what it is doing; no behaviour change
  describe: inspectHooks.describe,
  locate: inspectHooks.locate,
  always: true,
  importance: 3,

  init(ctx, events, sim) {
    const P = places(ctx);
    sim.setBounds([80, 266, 0], [245, 392, 40]);
    const state = {
      P,
      // the winner works the muchni's wheel: an operator at a fixture at scale 1 (people-4-fix), as in every G1 module
      winner: sim.pool({ name: 'winner', role: 'kohen', count: 1, seed: SEED, importance: 3, scale: 1 }),
      brothers: sim.pool({ name: 'brothers', role: 'kohen', count: NB, seed: SEED + 1, importance: 2 }),
      carriers: sim.pool({ name: 'wood-carriers', role: 'kohen', count: NW, seed: SEED + 3, importance: 2 }),
      lowerer: sim.pool({ name: 'kiyor-lowerer', role: 'kohen', count: 1, seed: SEED + 2, importance: 1, scale: 1 }),
      wicket: sim.door('azarah.gate.moked.pishpash'),
      props: new FreeProps(ctx),
      plan: null, planGen: -1,
      out: {}, fW: [], fB: [], fC: [], fL: [],
      coals: null, coalsLevel: 0,
      fmt: (m) => ctx.time?.format?.(m) ?? '--',
    };
    // the per-date plan now, behind the loader (it is rebuilt on a new date)
    try { plan(ctx, sim, state); } catch (e) { console.warn(`[sim] ${sim.id} plan at init failed`, e); }
    // "Go" follows the lone winner — at the kiyor, up the ramp, on the altar top, down to the ash place — watched from the
    // ramp's side (gate-sim-data: the data's stand saw him as a speck on the altar top)
    try { state.offView = sim.schedule?.liveView?.('terumat-hadeshen', followView(ctx, () => state.winner.slot(0), { from: (F) => bearingTo(F, KEVESH_SIDE) })); } catch (e) { console.warn('[sim] terumat live view failed', e); }
    return state;
  },

  update(ctx, state, t, dt, sim) {
    const P = plan(ctx, sim, state);
    if (!P) return;
    const S = state;
    runScripts(ctx, S.winner, [P.W], t, S.out, S.fW);
    runScripts(ctx, S.brothers, P.B, t, S.out, S.fB);
    runScripts(ctx, S.carriers, P.C, t, S.out, S.fC);
    runScripts(ctx, S.lowerer, [P.L], t, S.out, S.fL);
    S.props.update(t);
    // the kiyor on the muchni: sunk overnight, raised at dawn (Yoma 37a; Tamid 1:4)
    movableCall(ctx, S, 'altar.kiyor', 'raise', kiyorQ(P, t));
    taps(ctx, S, t);
    // the tapuach, higher by each shovelful as it lands (Tamid 2:2). The two piles' wood draws itself from the men's minutes,
    // which the plan has given it (world/altar/wood-live.js)
    movableCall(ctx, S, 'altar.tapuach', 'grow', Math.round(tapuachAt(P, t) * 1e4) / 1e4);
    // the silver pan in its niche (Tamid 1:4): out of it from his stoop until he puts it back ⚙
    movableCall(ctx, S, 'altar.machtah', 'visible', !within(t, P.panOut[0], P.panOut[1]));
    // the Moked's wicket open for those coming out (and the lowerer going in at the locking) ⚙
    let wk = 0;
    for (const [a, b] of P.wicket) if (within(t, a, b)) wk = Math.max(wk, smooth(0, 0.08, since(t, a)) * (1 - smooth(since(b, a) - 0.08, since(b, a), since(t, a))));
    if (wk > 0) S.wicket.set(wk);
    fires(P, t, sim);
    coals(ctx, S, P, t, sim);
    cues(ctx, S, P, sim);
  },

  /** the day's plan, for sim.planOf('terumat-hadeshen'): read by lotteries.js (W, B[i].tEnd — its men's arrival in the Gazit) */
  plan(ctx, state, sim) { return plan(ctx, sim, state); },

  debug(s) {
    const P = s.plan, f = s.fmt;
    if (!P) return 'no plan';
    const warn = [P.W, ...P.B, ...P.C, P.L].flatMap((x) => x?.warn || []);
    return `muchni ${f(P.tWheel)} · pan ${f(P.panOut[0])}–${f(P.panOut[1])} · pour ${f(P.tPour)} · run ${f(P.tRun)} · two logs ${f(P.twoLogs[0].t)} · wood ${f(P.wood[0])}–${f(P.wood[1])} · light ${f(P.tLight)} · props ${s.props.shown}/${s.props.count}${warn.length ? `\n   ⚠ ${warn.slice(0, 3).join(' · ')}` : ''}`;
  },
};

// ------------------------------------------------------------------------------------------------ the day's plan

function windows(ctx, sim) {
  const z = ctx.time?.zmanim;
  const alot = z?.alot ?? 280;
  const w = (id, a, b) => win(sim, id) || [wrap(alot + a), wrap(alot + b)];
  const lock = win(sim, 'locking-up');
  return {
    MU: w('muchni', -50, -47), TH: w('terumat-hadeshen', -47, -39), CL: w('clearing-altar', -39, -34), TP: w('tapuach', -34, -26),
    GP: w('great-pile', -26, -19), SP: w('second-pile', -19, -10),
    lock: lock ? lock[0] : wrap((z?.tzeit ?? 1050) - 15),
    pm: win(sim, 'afternoon-limbs'),
    torch: sim.event('torch-inspection')?.pos || sim.event('lamp-inspection-shabbat')?.pos || [238.5, 319.5, 16],
    midnight: z?.midnight ?? 1400,
  };
}

/** the water of the kiyor runs from each spigot while a man stoops under it with his hands on his feet (Zevachim 19b) */
function taps(ctx, S, t) {
  const tap = ctx.movables?.get?.('altar.kiyor')?.userData?.tap, K = S.P.kiyor.c;
  if (!tap) return;
  let on = 0;
  if (playerNear(ctx, K, 30)) for (const pool of [S.winner, S.brothers, S.carriers]) for (let i = 0; i < pool.count; i++) {
    const sl = pool.slot(i);
    if (sl._pose !== 'kiddush' || !sl.want) continue;
    const k = ((Math.round((Math.atan2(-sl.pos.z / AMAH - K[1], sl.pos.x / AMAH - K[0]) * 57.29578 - 15) / 30) % 12) + 12) % 12;
    on |= 1 << k;
    tap(k, (t % 60) * 60);
  }
  for (let k = 0, off = (S.taps || 0) & ~on; off; k++, off >>= 1) if (off & 1) tap(k, null);
  S.taps = on;
}

/** the kiyor's height as the movable is given it (quantised: the pose's phase is computed from the same value) */
const kiyorQ = (P, t) => Math.round(kiyorAt(P, t) * 1e4) / 1e4;

/** the kiyor's height: 1 up … 0 sunk; sunk from the locking until the muchni raises it ⚙ */
function kiyorAt(P, t) {
  if (within(t, P.tLower, P.tWheel)) return 1 - smooth(0, LIFT, since(t, P.tLower));
  if (within(t, P.tWheel, wrap(P.tWheel + LIFT))) return smooth(0, LIFT, since(t, P.tWheel));
  return 1;
}

function plan(ctx, sim, state) {
  if (state.plan && state.planGen === sim.generation) return state.plan;
  const W = windows(ctx, sim);
  const P = state.P;
  // unwrapped minutes from the muchni: every morning time below is base + offset
  const b = W.MU[0];
  const at = (x) => b + since(x, b);
  const MU = [b, at(W.MU[1])], TH = [at(W.TH[0]), at(W.TH[1])], CL = [at(W.CL[0]), at(W.CL[1])];
  const TP = [at(W.TP[0]), at(W.TP[1])], GP = [at(W.GP[0]), at(W.GP[1])], SP = [at(W.SP[0]), at(W.SP[1])];
  const Z = P.Z, A = P.altar, R = P.ramp, K = P.kiyor;
  const ZT = A.ZT;
  const shabbat = ctx.time?.dayType === 'shabbat';
  const tap = A.tap.center;
  const tWheel = MU[0] + CUE_LEAD;        // the creak: the event's headline moment (CUE_LEAD after its start)
  const tools = toolSpots();
  const stack = woodStack(P, SEED);
  const limbs = leftoverLimbs(A);
  const limbKeys = limbs.map(() => []);              // where the forks move it (world/altar/burning.js aside)
  const limbBack = limbs.map(() => null);

  // the ways (authored, along open pavement)
  const G = W.torch;
  // south of the ramp, west of the tables, round the north end of the amah's open channel (places.js way.westUp)
  const southRoute = [[G[0] - 3.5, 300, Z], [231.2, 273.2, Z], [206.3, 273.4, Z], ...P.way.westUp.slice(1, 5)];
  // into the muchni's frame from its open south side, between the trestles ⚙
  const intoFrame = [[196.4, 309.0, Z], [192.4, 308.7, Z], K.wheelStand];
  const outOfFrame = [[K.raiseStand[0] + 0.1, 314.9, Z]];
  // the wheel's angle and the operators' phases (ctx.people.stations — the wheel ↔ pose coupling)
  const drop = ctx.movables?.get?.('altar.kiyor')?.userData?.dropAmot ?? 4.8;
  const ST = ctx.people?.stations || {};
  const WL = ST.windlass?.phaseAt ? ST.windlass : WINDLASS_FALLBACK, WR = ST.windlassRaise?.phaseAt ? ST.windlassRaise : WINDLASS_RAISE_FALLBACK;
  const wheelAngle = (t) => ((1 - kiyorQ(state.plan, t)) * drop) / DRUM_R;
  const raisePhase = (t) => WR.phaseAt(wheelAngle(t)), lowerPhase = (t) => WL.phaseAt(wheelAngle(t));
  const footE = (x = R.east) => [x, R.foot - 1.2, Z];
  /** from a spot on the top to the head of the ramp's west half, going round to the right (Zevachim 6:3) */
  const toHeadW = (from) => {
    if (from[1] >= A.tap.center[1] + 3.5) return [[from[0], A.wk.N, ZT], [A.wk.W, A.wk.N, ZT], [A.wk.W, A.wk.S, ZT], [R.west, A.wk.S, ZT]];
    if (from[0] < 214) return [[208.5, from[1], ZT], [208.5, A.wk.S, ZT], [R.west, A.wk.S, ZT]];
    return [[from[0], A.wk.S, ZT], [R.west, A.wk.S, ZT]];
  };

  // ---------------------------------------------------------------------------------------------- the winner
  const groupSpot = (i) => [G[0] - 1.6 + (i >= 4 ? 1.7 : 0) + jit(SEED, 0.35, 'gx', i), G[1] - 3.2 + (i % 4) * 1.35 + jit(SEED, 0.3, 'gy', i), Z];
  const tGo = MU[0] - 0.6;               // the brothers' warning, then he goes alone (Tamid 1:4)
  const w = Script.from(MU[0] - 0.8, [G[0] - 2.4, G[1] - 0.6, Z], 270, 'winner').exact();
  w.until(tGo, { pose: 'stand', heading: 270 });
  // into the frame from its open south side; ducking under the axle (2.6 amot up) to the north of it, where he pulls the
  // north rim down hand over hand: the kiyor rises (people's windlass_raise, its phase from the wheel's angle) ⚙ side
  const [ua, ub] = K.underAxle;
  w.walkBy(tWheel - 0.2, [...southRoute, intoFrame[0], intoFrame[1], ua]);
  // the axle's underside is 1.17 m up: people's 'bow' keeps the head at 1.25 m (through the axle), so he stoops with
  // bent knees, a hand on his knee (pour_low's stoop, the jug's tilt not reached before phase 0.32: head 0.96 m), and
  // shuffles through; people have no stooped walk yet (requested) ⚙
  w.act(0.035, { pose: 'pour_low', phase: [0, 0.29], heading: 0 });
  w.shift(ub, 0.06, { pose: 'pour_low', phase: 0.3, heading: 0 });
  w.act(0.035, { pose: 'pour_low', phase: [0.78, 1], heading: 0 });
  w.shift(K.raiseStand, 0.03, { heading: 90 });
  w.until(tWheel, { pose: 'stand', heading: 90 });
  w.until(tWheel + LIFT, { pose: 'windlass_raise', phase: raisePhase, heading: 90 });
  w.until(TH[0], { pose: 'stand', heading: 75 });
  // the kiyor: right hand on the right foot, left on the left, under the spigot (Zevachim 19b)
  w.walk([...outOfFrame, K.east], { speed: SPEED.slow });
  sanctify(w, K.eastHeading, 0.6);
  // the pan's niche: up onto the small yesod ramp's level run, stoop for the pan in the pocket below it ⚙
  w.walk([[194.6, 315.6, Z], [196.4, 309.0, Z], [200.3, 306.4, Z], [200.3, 302.6, Z], P.pan.floor], { speed: SPEED.slow });
  w.shift(P.pan.ledge, 0.05, { pose: 'walk', heading: 0 });
  w.act(0.1, { pose: 'bow', phase: [0, 0.4], heading: 0 });
  const tPanUp = w.now() + 0.06;
  w.act(0.12, { pose: 'bow', phase: 0.45, heading: 0 });
  const PAN = ['machtah_silver', null];
  w.act(0.08, { pose: 'bow', phase: [0.7, 1], heading: 0, props: PAN });
  w.shift(P.pan.floor, 0.05, { pose: 'walk', heading: 180, props: PAN });
  // to the ramp's foot and up its east half — up on the right (Zevachim 6:3); the pan by its handle
  w.walk([[203.8, 297.5, Z], [203.8, 279, Z], [206.3, 274.3, Z], footE(), [R.east, R.foot, R.z(R.foot)]], { speed: SPEED.slow, props: PAN });
  w.walk(rampUp(P), { speed: SPEED.ramp, props: PAN });
  const scoopAt = [A.great.min[0] + 3.2, A.great.min[1] - 1.2, ZT];
  w.walk([[R.east + 2.6, A.wk.S, ZT], scoopAt], { speed: SPEED.slow, props: PAN });
  // back from the end: the pour three tefachim from the ramp ends just before he is "seen coming down"
  const POUR = 0.35, tPourEnd = TH[1] - 0.05;
  const round = [[A.wk.E, scoopAt[1], ZT], ...circuit(P, 'se', 'sw').slice(1), [R.west, A.wk.S, ZT]];
  const down = rampDown(P);
  const east = [[P.deshen.stand[0], R.foot - 1.2, Z], P.deshen.stand];
  const tLeave = tPourEnd - POUR - 0.15 - walkMin(scoopAt, round, SPEED.slow) - walkMin(round[round.length - 1], down, SPEED.ramp) - walkMin(down[down.length - 1], east, SPEED.slow);
  // "he cleared the coals this way and that, and scooped from the inner, consumed ones" (Tamid 1:4)
  const scoopMin = 1 / (HUMAN_CLIPS.scoop_pan.rate * 60);
  for (const pass of [0, 1]) { void pass; w.act(0.48 * scoopMin, { pose: 'scoop_pan', phase: [0, 0.48], heading: 0, props: PAN }); }
  w.act(0.84 * scoopMin, { pose: 'scoop_pan', phase: [0.16, 1], heading: 0, props: [`${PAN[0]}:coals/0>0.85`, null] });
  const FULL = [`${PAN[0]}:coals/0.85`, null];
  w.until(tLeave, { pose: 'stand', heading: 0, props: FULL });
  w.walk(round, { speed: SPEED.slow, props: FULL });
  w.walk(down, { speed: SPEED.ramp, props: FULL });
  // "he reached the pavement, turned his face to the north, went along the east of the ramp about ten amot"
  w.walk(east, { speed: SPEED.slow, props: FULL });
  w.act(0.15, { pose: 'stand', heading: 270, props: FULL });
  // stooped over the place, the pan tipped over its lip (people's pour_low)
  const tPour = w.now() + POUR * 0.5, dc = P.deshen.c;
  w.act(POUR, { pose: 'pour_low', phase: [0, 1], heading: 255, props: [landing(`${PAN[0]}:coals/0.85>0`, dc[0], dc[1], dc[2] + 0.1), null] });
  // the pan back to its niche ⚙ (the Mishnah does not say), then his fork from the vessels and up with his brothers
  w.walk([[P.deshen.stand[0], R.foot - 1.6, Z], ...P.way.westUp.slice(0, 3), P.pan.floor], { speed: SPEED.walk, props: PAN });
  w.shift(P.pan.ledge, 0.05, { pose: 'walk', heading: 0, props: PAN });
  w.act(0.1, { pose: 'bow', phase: [0, 0.4], heading: 0, props: PAN });
  const tPanBack = w.now() + 0.05;
  w.act(0.1, { pose: 'bow', phase: 0.45, heading: 0 });
  w.act(0.08, { pose: 'bow', phase: [0.7, 1], heading: 0 });
  w.shift(P.pan.floor, 0.05, { pose: 'walk', heading: 180 });
  const wTool = tools[NB];
  pickTool(w, wTool);
  const WT = [wTool.name, null];
  w.walk([[203.8, 279, Z], [206.3, 274.3, Z], footE(), [R.east, R.foot, R.z(R.foot)]], { speed: SPEED.walk, props: WT });
  w.walk(rampUp(P), { speed: SPEED.ramp, props: WT });
  w.walk([[A.wk.E, A.wk.S, ZT], A.greatFace], { speed: SPEED.walk, props: WT });
  // the night's logs broken down with the fork; then the pile itself as the logs come: its face east, the inner ends
  // touching the tapuach, gaps for the kindling (Tamid 2:4) — he who won the clearing arranges it (Yoma 22a)
  const strokes = [], RAKE = { from: CL[1] - 0.2, to: TP[0] + 0.72 * (TP[1] - TP[0]) };
  forkWork(w, GP[0] - 0.4, strokes, { heading: 270, props: WT }, RAKE);
  w.shift([A.greatFace[0] - 0.7, A.greatFace[1], ZT], 0.03, { heading: 270, props: WT });

  // ---------------------------------------------------------------------------------------------- the brothers
  const tRun = CL[0];
  // waiting on the north walkway, facing the fire ⚙
  const waitSpot = (n) => [207.2 + 2.5 * n, A.wk.N - 0.2, ZT];
  const B = [], men = [], casts = [], figStrokes = [], SHOVELS = [0, 2, 4, 6];
  const topAt = (X, Y) => ctx.movables?.get?.('altar.tapuach')?.userData?.heightAt?.(X, Y);
  const wicketPass = [];
  // the leftover limbs go back when the new pile stands (Tamid 2:5) ⚙
  const tLimbs = SP[1] - 4.9;
  for (let i = 0; i < NB; i++) {
    // brothers 0–3 come with the winner from the torch inspection (G1 hands them over here at muchni.t0 − 0.8); the
    // others come out of Beit HaMoked through the wicket as the clearing nears ⚙
    let s;
    if (i < 4) s = Script.from(MU[0] - 0.8, groupSpot(i), 270, `brother${i}`).exact();
    else {
      const t0 = CL[0] - 3.6 + 0.3 * (i - 4);
      s = Script.from(t0, P.moked.wicketIn, 180, `brother${i}`).exact();
      s.walk([P.moked.wicket, P.moked.wicketOut, [213.1, 386.6, Z], [P.way.eastLine, 385.4, Z], [P.way.eastLine, 345, Z], groupSpot(i)], { speed: SPEED.walk });
      wicketPass.push([t0 - 0.1, t0 + 0.25]);
    }
    s.until(tRun + jit(SEED, 0.05, 'rn', i) + 0.06, { pose: 'stand', heading: 270, sway: 10, seed: SEED + 31 * i });
    // they ran and came; they hurried and sanctified (Tamid 2:1)
    const kSpot = K.spots[i];
    const westSide = kSpot[0] < K.c[0];
    const route = [[G[0] - 3.5 + jit(SEED, 0.6, 'rx', i), 300, Z], [231.2, 273.2 + jit(SEED, 0.4, 'ry', i), Z], [206.3, 273.4 + jit(SEED, 0.4, 'rz', i), Z],
      ...P.way.westUp.slice(1, 5), ...(westSide ? [[196.0, 308.8, Z], [184.2, 308.9, Z], [184.0, kSpot[1], Z]] : [[196.4, 309.0, Z], [195.4, 315.7, Z]]), kSpot];
    void westSide;
    s.walk(route, { speed: SPEED.run, pose: 'run' });
    sanctify(s, K.spotHeadings[i], 0.7 + 0.3 * rand(SEED, 'sc', i));
    // the shovels and the forks, kept with the service vessels west of the ramp ⚙
    const tool = tools[i];
    s.walk([...(westSide ? [[184.0, kSpot[1], Z], [184.2, 308.9, Z], [196.0, 308.8, Z]] : [[195.4, 315.7, Z], [196.4, 309.0, Z]]), ...P.way.westDown.slice(1, 4)], { speed: 1.8 });
    pickTool(s, tool);
    const TOOL = [tool.name, null];
    const ux = R.east + jit(SEED, 0.6, 'ux', i);
    s.walk([[203.8, 279, Z], [206.3, 274.3, Z], footE(ux), [ux, R.foot, R.z(R.foot)]], { speed: 1.8, props: TOOL });
    s.walk(rampUp(P, ux), { speed: 1.2, props: TOOL });
    const fork = tool.name === 'fork';
    if (fork) {
      // the limbs and fats not consumed since evening pushed to the sides of the altar (Tamid 2:1)
      const l = limbs[(i - 1) / 2];
      if (l) {
        s.walk([[A.wk.E, A.wk.S, ZT], [A.wk.E, A.wk.N, ZT], l.stand], { speed: SPEED.walk, props: TOOL });
        s.act(0.15, { pose: 'stoke', heading: l.h, props: TOOL });
        // hooked over the pile's edge as he steps back, then drawn after him to the altar's side
        limbKeys[(i - 1) / 2].push({ t: s.now(), ...l.foot, dur: FORKED });
        s.shift(l.step, FORKED, { pose: 'stoke_low_walk', heading: l.h, props: TOOL, back: true });
        const dDraw = Math.hypot(l.behind[0] - l.step[0], l.behind[1] - l.step[1]) * AMAH / 0.4 / 60;
        limbKeys[(i - 1) / 2].push({ t: s.now(), ...l.edge, dur: dDraw });
        s.shift(l.behind, dDraw, { pose: 'stoke_low_walk', heading: l.h, props: TOOL, back: true });
        s.act(0.06, { pose: 'stoke_low', heading: l.h, props: TOOL });
        s.until(CL[1], { pose: 'stand', heading: l.h, sway: 6, seed: SEED + 7 * i, props: TOOL });
        // … then the night's incense pile taken down to its lowest pieces
        s.walk([[s.cur[0], A.wk.N - 0.4, ZT], [A.wk.W, A.wk.N, ZT], [A.wk.W, A.wk.S, ZT], [A.incenseAt[0], A.wk.S, ZT], [C2(A.incense)[0] + MID_AT, C2(A.incense)[1], ZT]], { speed: SPEED.walk, props: TOOL });
        forkWork(s, TP[1] - 0.8, figStrokes, { pose: 'stoke_mid', face: C2(A.incense), props: TOOL });
      } else {
        // the others at the great pile: what is left of the night's logs broken down with the forks, the embers spread ⚙
        const [f, h] = [[[A.great.min[0] + 3.6, A.great.min[1] - 1.8, ZT], 0], [[A.great.min[0] + 3.6, A.great.max[1] + 1.8, ZT], 180], [[A.greatFace[0] - 0.2, A.great.max[1] - 1.2, ZT], 270]][(i - 3) / 2];
        s.walk([[A.wk.E, A.wk.S, ZT], ...(f[1] > A.great.max[1] ? [[A.wk.E, f[1], ZT]] : f[1] < A.great.min[1] ? [[f[0], A.wk.S, ZT]] : []), f], { speed: SPEED.walk, props: TOOL });
        forkWork(s, CARRIERS.includes(i) ? TP[1] - 0.55 : TP[1] - 0.2, strokes, { heading: h, props: TOOL }, RAKE);
      }
    } else {
      // the ashes up onto the tapuach (Tamid 2:2), shovelful by shovelful: two men at each end of the bed's edge, the one
      // turning from it to the mound, the other going to and fro behind him ⚙
      const n = SHOVELS.indexOf(i), side = n % 2 ? 1 : -1, far = n > 1, yc = tap[1], at = (x, d) => [x, yc + side * d, ZT];
      const scoop = far ? { at: at(221.7, 7.3), h: side < 0 ? 8 : 172 } : { at: at(218.8, 6.3), h: side < 0 ? 48 : 132 }, cast = far ? at(215.4, 7.4) : at(218.8, 6.3);
      const by = far ? [at(219, 8.9)] : [];
      s.walk([...(side < 0 ? [[s.cur[0], A.wk.S + 2.4, ZT]] : [[A.wk.E, A.wk.S, ZT], [A.wk.E, A.wk.N - 2, ZT]]), scoop.at], { speed: SPEED.walk, props: TOOL });
      s.until(CL[1] - 0.6 + 0.09 * n, { pose: 'hold_shovel', heading: scoop.h, props: TOOL });
      const tEnd = TP[1] - 0.5 - 0.16 * n;
      while (s.now() < tEnd) {
        shovelful(s, { at: scoop.at, h: scoop.h }, { at: cast, via: by }, A.tap, casts, SEED, topAt);
        if (far) s.walk([...by, scoop.at], { speed: SPEED.walk, pose: 'hold_shovel_walk', props: TOOL });
      }
    }
    if (CARRIERS.includes(i)) {
      // his tool laid back with the vessels, west of the ramp; then to the wood with the others (Tamid 2:3)
      s.walk(toHeadW(s.cur), { speed: SPEED.walk, props: TOOL });
      s.walk(rampDown(P, R.west + jit(SEED, 0.5, 'dx', i)), { speed: 1.1, props: TOOL });
      s.walk([[206.3, 274.3, Z], [203.8, 279, Z], tool.stand], { speed: SPEED.walk, props: TOOL });
      dropTool(s, tool);
      s.walk([[203.8, 279, Z], [206.3, 274.3, Z]], { speed: SPEED.walk });
      men.push({ s, c: men.length, brother: i });
    } else {
      // the tenders: the evening's limbs pushed back into the fire with the forks (Tamid 2:5)
      const n = TENDERS.indexOf(i);
      // while the wood goes up they mind the fire that is never let out and the small pile's embers, clear of the carriers ⚙
      s.walk([...pathOnTop(A, s.cur, [208.5, A.wk.N, ZT]), [208.5, 321, ZT], n ? [C2(A.incense)[0] + MID_AT, C2(A.incense)[1] + 0.4, ZT] : [C2(A.kiyum)[0], C2(A.kiyum)[1] + MID_AT, ZT]], { speed: SPEED.walk, props: TOOL });
      mindFire(s, n ? SP[0] - 0.4 : SP[0] + 1.2, { pose: 'stoke_mid', face: C2(n ? A.incense : A.kiyum), props: TOOL }, SEED + 5 + n);
      s.walk([[208.5, 321, ZT], [208.5, A.wk.N, ZT], waitSpot(6 + n)], { speed: SPEED.walk, props: TOOL });
      s.until(tLimbs + n * 0.6, { pose: 'stand', face: tap, sway: 8, seed: SEED + 17 * n, props: TOOL });
      // not on Shabbat: the limb is Friday's, and the end of a weekday's tamid does not override Shabbat - it stays at the
      // side of the altar until Shabbat is out (Rambam TuM 1:7; Kesef Mishneh in the name of the Ritva)
      for (let j = n; !shabbat && j < limbs.length; j += TENDERS.length) {
        const l = limbs[j];
        s.walk([...pathOnTop(A, s.cur, l.behind), l.behind], { speed: SPEED.walk, props: TOOL });
        s.act(0.04, { pose: 'stand', heading: l.h, props: TOOL });
        s.act(0.1, { pose: 'stoke_low', heading: l.h, props: TOOL });
        // the push: he walks behind it as it slides back to the pile's foot ⚙, then it is lifted over the edge
        const t0 = s.now(), dPush = Math.hypot(l.behind[0] - l.step[0], l.behind[1] - l.step[1]) * AMAH / 0.45 / 60;
        limbKeys[j].push({ t: t0, ...l.foot, dur: dPush });
        s.shift(l.step, dPush, { pose: 'stoke_low_walk', heading: l.h, props: TOOL });
        limbBack[j] = s.now();
        limbKeys[j].push({ t: s.now(), rest: true, dur: FORKED });
        s.shift(l.stand, FORKED, { pose: 'stoke_low_walk', heading: l.h, props: TOOL });
        s.act(0.12, { pose: 'stoke', heading: l.h, props: TOOL });
      }
      s.walk([...pathOnTop(A, s.cur, waitSpot(6 + n)), waitSpot(6 + n)], { speed: SPEED.walk, props: TOOL });
    }
    B.push(s);
  }

  // ---------------------------------------------------------------------------------------------- the wood (Tamid 2:3–5)
  const greatPile = new Pile(GREAT, strokes, KEEP.great, true), figPile = new Pile(INCENSE, figStrokes, KEEP.incense);
  const tWood = GP[0] - 0.35;                          // the first load off the stack: on the pile as its time begins
  const C = [];
  for (let c = 0; c < NW; c++) {
    // out of Beit HaMoked one after another, sanctified at the kiyor, to the wood by the ramp ⚙
    const t0 = tWood - 3.75 + 0.1 * c, q = c % K.spots.length, at = K.spots[q], west = at[0] < K.c[0];
    const s = Script.from(t0, P.moked.wicketIn, 180, `carrier${c}`).exact();
    s.walk([P.moked.wicket, P.moked.wicketOut, [P.moked.wicketOut[0], 378.5, Z], [P.moked.wicketOut[0] - 0.2, 371, Z], [205, 346, Z], [P.apronX, 340.2, Z], [P.apronX, 321, Z],
      ...(west ? [[199.6, 309.2, Z], [196.0, 308.8, Z], [184.2, 308.9, Z], [184.0, at[1], Z]] : []), at], { speed: 1.7 });
    sanctify(s, K.spotHeadings[q], 0.5);
    s.walk([...(west ? [[184.0, at[1], Z], [184.2, 308.9, Z], [196.0, 308.8, Z]] : [[195.4, 315.7, Z], [196.4, 309.0, Z]]), ...P.way.westDown.slice(1, 4), [203.8, 279, Z], [206.3, 274.3, Z]], { speed: 1.6 });
    C.push(s); men.push({ s, c: men.length, brother: null });
  }
  wicketPass.push([C[0].t0 - 0.1, C[NW - 1].t0 + 0.25]);
  {
    // who is free takes the next load; each waits west of the stack, off the way to the ramp ⚙
    const yard = (m) => [[R.box.max[0] + 0.4 + 1.25 * (m.c % 3), 272.2 - 1.3 * Math.floor(m.c / 3), Z]];
    for (const m of men) m.s.walk([[R.west + 2.5, R.foot - 2.1, Z], ...yard(m)], { speed: SPEED.walk });
    const S8 = stations(A), incAt = [[A.incenseAt[0] - 0.2, A.incense.min[1] + 0.6, ZT], [A.incenseAt[0] - 0.5, A.incense.max[1] + 0.6, ZT]];
    let tNext = tWood;
    stack.forEach((st, j) => {
      const fig = j >= LOADS.great, to = (m) => m.s.now() + walkMin(m.s.cur, [st.stand], SPEED.walk);
      const m = men.reduce((a, b) => (to(b) < to(a) - 1e-6 ? b : a)), s = m.s;
      s.walkAt(Math.max(tNext, to(m)), [st.stand], { speed: SPEED.walk, wait: { pose: 'stand', face: [st.X, st.Y], sway: 8, seed: SEED + 13 * m.c } });
      tNext = s.now() + WOOD_GAP;
      takeLoad(s, st);
      const LOG = [st.name, null], lx = R.east + jit(SEED, 0.45, 'lx', j), go = { ...CARRY, props: LOG };
      s.walk([footE(lx), [lx, R.foot, R.z(R.foot)]], go);
      s.walk(rampUp(P, lx), { ...go, speed: SPEED.ramp });
      if (fig) {
        // "they chose fine fig wood from there for the second pile, for the incense" (Tamid 2:5)
        const at = incAt[(j - LOADS.great) % 2];
        s.walk([[A.wk.E, A.wk.S, ZT], ...circuit(P, 'ne', 'sw'), [at[0], A.wk.S, ZT], at], go);
        layLoad(s, figPile, st.name);
        s.walk([[208.9, A.wk.S, ZT], [R.west, A.wk.S, ZT]], { speed: SPEED.walk });
      } else {
        // to the end or the face of the pile where his wood is wanted next and nobody stands
        const eta = s.now() + 0.12, S1 = S8.map((q) => ({ q, v: greatPile.up.cost(eta, q.at) + (q.busy > eta ? 60 + 40 * (q.busy - eta) : 0) + ({ E1: -0.6, E2: -1.8 }[q.id] || 0) })).sort((a, b) => a.v - b.v)[0].q;
        const [x, y] = S1.at, yN = A.great.max[1] + 5, way = { S: [], E: [[A.wk.E, A.wk.S, ZT], [A.wk.E, y, ZT]], N: [[A.wk.E, A.wk.S, ZT], [A.wk.E, yN, ZT], [x, yN, ZT]] }[S1.in];
        s.walk([...way, S1.at], go);
        layLoad(s, greatPile, st.name);
        S1.busy = s.now() + 0.03;
        // on round the altar to the right and down the west half (Zevachim 6:3)
        const E = A.wk.E + 0.3;
        s.walk([...(S1.in === 'S' ? [[x, A.great.min[1] - 3.4, ZT], [E, A.great.min[1] - 3.4, ZT], [E, yN, ZT]] : S1.in === 'E' ? [[E, y + 0.8, ZT], [E, yN, ZT]] : [[x, yN, ZT], [x - 3.5, yN + 0.6, ZT]]),
          ...(S1.in === 'N' ? [[A.wk.W, yN + 1.2, ZT]] : [[E, A.wk.N, ZT], [A.wk.W, A.wk.N, ZT]]), [A.wk.W, A.wk.S, ZT], [R.west, A.wk.S, ZT]], { speed: SPEED.walk });
      }
      m.trips = (m.trips || 0) + 1;
      // the last loads up: his brothers stay above till all go down; the rest go back to Beit HaMoked
      const more = stack.length - 1 - j >= men.length;
      m.up = !more && m.brother != null;
      if (m.up) return;
      s.walk(rampDown(P, R.west + jit(SEED, 0.5, 'dw', j)), { speed: 1.15 });
      s.walk([[R.west + 2.5, R.foot - 2.1, Z], ...yard(m)], { speed: SPEED.walk });
    });
    for (const m of men) {
      const s = m.s;
      if (m.brother != null) {
        if (m.up) s.walk([[A.wk.W, A.wk.S, ZT], [A.wk.W, A.wk.N, ZT], waitSpot(CARRIERS.indexOf(m.brother))], { speed: SPEED.walk });
        continue;
      }
      s.walk([[R.west + 1.5, R.foot - 2.3, Z], [206.3, 274.3, Z], ...P.way.westUp.slice(1), [P.apronX, 321, Z], [P.apronX, 340.2, Z], [205, 346, Z], [P.moked.wicketOut[0] - 0.2, 371, Z], [P.moked.wicketOut[0], 378.5, Z], P.moked.wicketOut, P.moked.wicket, P.moked.wicketIn], { speed: SPEED.walk });
      wicketPass.push([s.tEnd - 0.35, s.tEnd + 0.05]);
    }
  }
  const tBuilt = Math.max(greatPile.lays.at(-1)?.t ?? GP[1], figPile.lays.at(-1)?.t ?? GP[1]);

  // ---- the winner: the two logs (Moshe's measure, an amah square and thin — Zevachim 62b; Yoma 2:5, 22a, 33a)
  // after the second pile (Yoma 33a: the great pile, the second pile, the two logs): he goes for them while its wood comes up
  mindFire(w, tBuilt - 2.35, { heading: 270, sway: 8, seed: SEED + 7, props: WT }, SEED + 7);
  w.walk([[A.wk.E + 0.3, A.wk.N, ZT], [A.wk.W, A.wk.N, ZT], [A.wk.W, A.wk.S, ZT], [R.west, A.wk.S, ZT]], { speed: SPEED.walk, props: WT });
  w.walk(rampDown(P), { speed: 1.1, props: WT });
  w.walk([[206.3, 274.3, Z], [203.8, 279, Z], wTool.stand], { speed: SPEED.walk, props: WT });
  dropTool(w, wTool);
  const bd = stackPoint(0), bdStand = [bd[0] - 1.3, bd[1], Z];
  w.walk([[203.8, 279, Z], [206.3, 274.3, Z], [R.west + 2.5, R.foot - 1.7, Z], [R.box.max[0] + 1.2, R.foot - 1.6, Z], bdStand], { speed: SPEED.walk });
  w.act(0.05, { pose: 'bow', phase: [0, 0.45], face: bd });
  const tBoards = w.now();
  const TWO = ['log_2', null];
  w.act(0.05, { pose: 'bow', phase: [0.6, 1], face: bd, props: TWO });
  w.walk([[R.box.max[0] + 1.2, R.foot - 1.6, Z], footE(), [R.east, R.foot, R.z(R.foot)]], { speed: SPEED.walk, pose: 'carry_shoulder_walk', props: TWO });
  w.walk(rampUp(P), { speed: SPEED.ramp, pose: 'carry_shoulder_walk', props: TWO });
  w.walk([[A.wk.E, A.wk.S, ZT], [A.wk.E, A.greatFace[1] + 0.6, ZT], boardAt(A)], { speed: SPEED.slow, pose: 'carry_shoulder_walk', props: TWO });
  w.until(Math.max(w.now() + 0.03, tBuilt + 0.05), { pose: 'carry_shoulder', heading: 285, props: TWO });
  const tTwo = layBoard(w, TWO);
  const boards = [0, 1].map((k) => ({ k, ...tTwo, burn: TWO_LOGS_BURN, dry: 1.5 }));
  w.once('toss', { phase: [LET_GO, 1], heading: 285 });
  // fire for the kindling from the third pile, kept burning for that (R' Yosi, Yoma 45a; lock #17) ⚙
  // (a brand by its end from the top of the low pile, 1 amah: people's reach_low 0.55 m before him)
  const LOW = 0.55 / AMAH, brandAt = [A.kiyum.max[0] - 0.5 + LOW, A.kiyum.min[1] + 1.1, ZT];
  const BRAND = ['torch', null];
  // before the wood, an arm and the brand from it: three places along the east face
  const kindleAt = [-1.5, 0, 1.5].map((y) => [A.great.max[0] + 0.86 / AMAH, A.greatFace[1] + y, ZT]);
  w.walk([[A.wk.E, A.wk.S, ZT], [brandAt[0], A.wk.S, ZT], brandAt], { speed: SPEED.walk });
  w.once('reach_low', { phase: [0, 0.55], heading: 270 });
  w.once('reach_low', { phase: [0.55, 1], heading: 270, props: BRAND });
  w.walk([[brandAt[0], A.wk.S, ZT], [A.wk.E, A.wk.S, ZT], A.greatFace, kindleAt[0]], { speed: SPEED.walk, pose: 'torch_walk', props: BRAND });
  // "they lit both piles" (Tamid 2:5) — the kindling in the gaps between the logs (Tamid 2:4)
  const tLight = Math.max(w.now() + 0.15, SP[1] - 3.0);
  w.until(tLight, { pose: 'torch', heading: 270, props: BRAND });
  kindleAt.forEach((p, i) => {
    if (i) w.walk([p], { speed: SPEED.slow, pose: 'torch_walk', props: BRAND });
    w.act(0.02, { pose: 'torch', heading: 270, props: BRAND });
    w.once('kindle_low', { heading: 270, props: BRAND });
  });
  // the brand itself left among the kindling
  w.once('toss', { phase: [0, 0.5], heading: 270, props: BRAND });
  w.once('toss', { phase: [0.5, 1], heading: 270 });
  // the incense pile lit at the same time by the second tender
  {
    const s = B[TENDERS[1]];
    const tool = tools[TENDERS[1]];
    s.until(tLight - 1.0, { pose: 'stand', face: tap, props: [tool.name, null] });
    const bAt = [A.kiyum.min[0] + 0.5 - LOW, A.kiyum.min[1] + 1.4, ZT];
    s.walk([[A.wk.W, A.wk.N, ZT], [A.wk.W, bAt[1], ZT], bAt], { speed: SPEED.walk, props: [tool.name, null] });
    s.act(0.015, { pose: 'change_hands', phase: [0, 0.5], heading: 90, props: [tool.name, null] });
    s.act(0.015, { pose: 'change_hands', phase: [0.5, 1], heading: 90, props: [null, tool.name] });
    s.once('reach_low', { phase: [0, 0.55], heading: 90, props: [null, tool.name] });
    s.once('reach_low', { phase: [0.55, 1], heading: 90, props: ['torch', tool.name] });
    const kA = [A.incense.max[0] + (0.73 / AMAH) * Math.SQRT1_2, A.incense.max[1] + (0.73 / AMAH) * Math.SQRT1_2, ZT];
    s.walk([kA], { speed: SPEED.slow, pose: 'torch_walk', props: ['torch', tool.name] });
    s.until(tLight, { pose: 'torch', heading: 225, props: ['torch', tool.name] });
    s.once('kindle_low', { heading: 225, props: ['torch', tool.name] });
    s.act(0.05, { pose: 'torch', heading: 225, props: ['torch', tool.name] });
    s.once('kindle_low', { heading: 222, props: ['torch', tool.name] });
    s.once('toss', { phase: [0, 0.5], heading: 225, props: ['torch', tool.name] });
    s.once('toss', { phase: [0.5, 1], heading: 225, props: [null, tool.name] });
    s.act(0.025, { pose: 'change_hands', phase: [1, 0.5], heading: 225, props: [null, tool.name] });
    s.act(0.025, { pose: 'change_hands', phase: [0.5, 0], heading: 225, props: [tool.name, null] });
  }
  // all go down and come to Lishkat HaGazit (Tamid 2:5)
  const tDown = SP[1] - 1.75;
  const toGazit = (s, k, tool) => {
    s.until(tDown + k * 0.12, { pose: 'stand', face: tap, sway: 7, seed: SEED + 91 * k, props: tool ? [tool.name, null] : null });
    s.walk(toHeadW(s.cur), { speed: SPEED.walk, props: tool ? [tool.name, null] : null });
    s.walk(rampDown(P, R.west + jit(SEED, 0.6, 'gx', k)), { speed: 1.15, props: tool ? [tool.name, null] : null });
    if (tool) {
      s.walk([[206.3, 274.3, Z], [203.8, 279, Z], tool.stand], { speed: SPEED.walk, props: [tool.name, null] });
      dropTool(s, tool);
      s.walk([[203.8, tool.stand[1], Z], ...P.way.westUp.slice(2)], { speed: SPEED.walk });
    } else s.walk([[206.3, 274.3, Z], ...P.way.westUp.slice(1)], { speed: SPEED.walk });
    s.walk([[P.apronX, 321, Z], ...[...P.way.gazitToNW].reverse(), P.gazit.door, P.gazit.inside], { speed: SPEED.walk });
  };
  toGazit(w, 0, null);
  for (let i = 0; i < NB; i++) toGazit(B[i], i + 1, TENDERS.includes(i) ? tools[i] : null);

  // ---------------------------------------------------------------------------------------------- the lowering (evening)
  const L0 = W.lock;
  // the one who sinks it at the locking: out of Beit HaMoked by the wicket and back in ⚙
  const mk = P.moked;
  // he lowers it from the axle's south side: the south rim pulled down hand over hand (people's windlass, its phase from
  // the wheel's angle as the kiyor sinks)
  const toWheel = [mk.wicket, mk.wicketOut, [mk.wicketOut[0], 378.5, Z], [mk.wicketOut[0] - 0.2, 371, Z], [205, 346, Z], [P.apronX, 340.2, Z], [P.apronX, 321, Z], [199.6, 309.2, Z], intoFrame[0], intoFrame[1], K.lowerStand];
  const lo = Script.from(L0 - 0.15 - walkMin(mk.wicketIn, toWheel), mk.wicketIn, 180, 'lowerer').exact();
  wicketPass.push([lo.t0 - 0.05, lo.t0 + 0.3]);
  lo.walk(toWheel, { speed: SPEED.walk });
  lo.until(L0, { pose: 'stand', heading: 90 });
  lo.until(L0 + LIFT, { pose: 'windlass', phase: lowerPhase, heading: 90 });
  lo.act(0.05, { pose: 'stand', heading: 90 });
  lo.walk([...[...toWheel].reverse().slice(1), mk.wicketIn], { speed: SPEED.walk });
  wicketPass.push([lo.tEnd - 0.35, lo.tEnd + 0.05]);

  // ---------------------------------------------------------------------------------------------- free props
  const items = [];
  const ready = W.midnight;          // the wood is ready by the ramp from midnight ⚙
  const pm = pmLogs(W.pm);
  for (const st of stack) items.push({ name: st.name, show: [ready, wrap(st.pick ?? SP[1])], keys: [{ t: ready, X: st.X, Y: st.Y, Z: st.Z, h: st.h }] });
  // the four gizrin beside it: the morning's two on one of the afternoon's (Yoma 2:5) ⚙ place
  const board = (name, p, z, end, h) => items.push({ name, show: [ready, end], keys: [{ t: ready, X: p[0], Y: p[1], Z: z, h }] });
  board('log', stackPoint(0), Z, pm ? pm.pick[0] : wrap(SP[1] + 600), 87);
  board('log', stackPoint(1), Z, pm ? pm.pick[1] : wrap(SP[1] + 600), 92);
  board('log_2', stackPoint(0), Z + 0.075, wrap(tBoards), 93);
  for (const tool of tools) {
    const rest = tool.drop ?? SP[1] + 2;
    items.push({ name: tool.name, unless: tool.name === 'fork' ? (t) => isOut(tool.i, t) : null, show: [wrap(rest), wrap(tool.pick ?? MU[0])], keys: [{ t: wrap(rest), X: tool.at[0], Y: tool.at[1], Z: tool.at[2], h: tool.h }] });
  }
  const limbEnd = shabbat ? (ctx.time?.zmanim?.sunset ?? 1020) + SHABBAT_LIMB_END : null;
  // the limb: lying on the fire since the evening, drawn to the altar's side, put back to burn away
  const lk = limbKeys[0].map((k) => ({ ...k, t: wrap(k.t) })).sort((x, y) => x.t - y.t);
  ctx.altarFire?.aside(LAST_LIMB, lk.length ? { off: lk[0].t, on: limbBack[0] == null ? null : wrap(limbBack[0]), end: limbEnd != null ? wrap(limbEnd) : wrap((limbBack[0] ?? SP[1]) + LIMBS_BURN), keys: lk } : null);
  state.props.setPlan(items);

  // what the men's hands do to the two piles, the mound and the boards, for the altar's drawing (world/altar/wood-live.js)
  const node = (id, fn, v) => ctx.movables?.get?.(id)?.userData?.[fn]?.(v);
  const base = CL[1] - 1.5, pilePlans = { great: greatPile.plan(base, tLight), incense: figPile.plan(base, tLight) };
  if (pm) for (const k of [0, 1]) boards.push({ k, t: pm.lay[k], ...boardFrom(boardAt(A, k), PM_H[k]), burn: TWO_LOGS_BURN, dry: 1.5 });
  node('altar.maarachah.great.pile', 'plan', pilePlans.great);
  node('altar.maarachah.incense.pile', 'plan', pilePlans.incense);
  node('altar.two-logs', 'lay', boards.map((q) => ({ ...q, t: wrap(q.t) })));
  casts.sort((x, y) => x.t - y.t);
  node('altar.ash-cast', 'cast', casts);
  // the tapuach: settling through the night from sunset, higher by every shovelful of the morning ⚙
  const tap2 = { settle0: ctx.time?.zmanim?.sunset ?? 1020, heap: casts.map((c) => c.t + 0.5 / 60) };
  const out = {
    W: w, B, C, L: lo, MU, TH, CL, TP, GP, SP, tap: tap2, piles: pilePlans, casts, boards, stack,
    wood: [wrap(greatPile.lays[0]?.t), wrap(figPile.lays.at(-1)?.t)], base: b, shabbat,
    tWheel: wrap(tWheel), tLower: wrap(L0), tPour: wrap(tPour), tRun: wrap(tRun), tLight: wrap(tLight), tGo: wrap(tGo),
    panOut: [wrap(tPanUp), wrap(tPanBack)],
    wicket: joined(wicketPass).map(([a, b]) => [wrap(a), wrap(b)]),
    twoLogs: boards,
    coals: [wrap(tPour), wrap(tPour + COALS_GLOW)],
    fireWin: [wrap(MU[0] - 0.5), wrap(SP[1] + 0.5)],
    fireKeys: fireKeys(MU[0] - 0.5, CL, TP, GP, SP, tLight, shabbat),
    // Shabbat: the bigger incense pile burns down to the builder's level after the window (Tamid 2:5) ⚙
    incenseExt: shabbat ? [wrap(SP[1] + 0.5), wrap(SP[1] + 0.5 + SHABBAT_INCENSE_EASE)] : null,
    keys: { muchni: `muchni:${Math.round(tWheel * 10)}`, lower: `lower:${Math.round(L0 * 10)}`, warn: `warn:${Math.round(tGo * 10)}`, pour: `pour:${Math.round(tPour * 10)}`,
      run: `run:${Math.round(CL[0] * 10)}`, light: `light:${Math.round(tLight * 10)}` },
    G,
  };
  state.plan = out;
  state.planGen = sim.generation;
  return out;
}

/** sanctifying hands and feet at the kiyor under a spigot: "he places his right hand on his right foot and his left
 *  hand on his left foot and sanctifies", standing (Zevachim 19b — people's 'kiddush', the water rubbed over them) */
function sanctify(s, heading, min = 0.55) {
  // turned into his stance standing, then down: he stands 50° off the radial (g2/places.js KID), not crouched as he turns
  s.act(0.06, { pose: 'stand', heading });
  s.act(Math.max(0.25, min) - 0.06, { pose: 'kiddush', phase: { cycle: 1 / 0.35 }, heading });
  s.act(0.05, { pose: 'stand', heading });
}

function pickTool(s, tool) {
  s.walk([tool.stand], { speed: SPEED.walk });
  s.act(0.1, { pose: 'bow', phase: [0, 0.45], heading: 180 });
  tool.pick = s.now();
  s.act(0.08, { pose: 'bow', phase: [0.7, 1], heading: 180, props: [tool.name, null] });
}

function dropTool(s, tool) {
  s.act(0.1, { pose: 'bow', phase: [0, 0.45], heading: 180, props: [tool.name, null] });
  tool.drop = s.now();
  s.act(0.08, { pose: 'bow', phase: [0.7, 1], heading: 180 });
}

/** the shovels and forks where they are kept (g1/forks.js, with those the night's men take) */
function toolSpots() {
  return Array.from({ length: NB + 1 }, (_, i) => {
    const name = i === NB || i % 2 === 1 ? 'fork' : 'magrefah';
    return { i, name, at: toolRest(i, name), h: TOOL_H + jit(SEED, 3, 'th', i), stand: toolStand(i), pick: null, drop: null };
  });
}

/** the tapuach's size at t (world grow(f)): settled to TAPUACH_LOW from the evening to the morning ⚙; the ash raked up
 *  onto it again through the tapuach event (Tamid 2:2) */
function tapuachAt(P, t) {
  const T = P.tap, b = P.base, u = b + since(t, b);
  if (u < b + 600) {
    let n = 0;
    while (n < T.heap.length && T.heap[n] <= u) n++;
    return T.heap.length ? TAPUACH_LOW + (1 - TAPUACH_LOW) * n / T.heap.length : 1;
  }
  const len = wrap(b - T.settle0), e = since(t, T.settle0);       // overnight: from sunset to the muchni
  return e < len ? 1 - (1 - TAPUACH_LOW) * smooth(0, len, e) : 1;
}

/** the evening's limbs not consumed: on the pile, pushed to the sides, pushed back (Tamid 2:1, 2:5) ⚙ */
function leftoverLimbs(A) {
  const g = A.great, ZT = A.ZT + 0.04;
  const gx = (g.min[0] + g.max[0]) / 2, gy = (g.min[1] + g.max[1]) / 2;
  // the one limb still on the fire at dawn: altar-night's last (g1/places.js onPile[4]) ⚙
  const L = [{ pile: [gx - 1.6, gy + 2.2], edge: [gx - 2.0, A.wk.N - LOW_AT], dir: [0, 1] }];
  return L.map((l, j) => {
    // he stands across the limb from the pile, facing the fire: at the fork's reach from it on the pile (stand), at the
    // pile's foot (step) and at the altar's side (behind)
    const [dx, dy] = l.dir, h = headingOf(0, 0, -dx, -dy), foot = [l.pile[0], g.max[1] + 0.9], at = (p, d) => [p[0] + dx * d, p[1] + dy * d, ZT - 0.04];
    return {
      h, pile: { X: l.pile[0], Y: l.pile[1] },
      foot: { X: foot[0], Y: foot[1], h: 90 * j + 15 }, edge: { X: l.edge[0], Y: l.edge[1], h: 90 * j + 15 },
      stand: at(l.pile, HIGH_AT), step: at(foot, LOW_AT), behind: at(l.edge, LOW_AT),
    };
  });
}

/** a way across the altar top between two spots that keeps off the piles and the tapuach (along the walkway) ⚙ */
function pathOnTop(A, from, to) {
  const ZT = A.ZT;
  const north = (p) => p[1] > A.tap.center[1];
  if (north(from) === north(to)) return [[from[0], north(from) ? A.wk.N : A.wk.S, ZT], [to[0], north(to) ? A.wk.N : A.wk.S, ZT]];
  // across: by the east walkway
  return [[from[0], north(from) ? A.wk.N : A.wk.S, ZT], [A.wk.E, north(from) ? A.wk.N : A.wk.S, ZT], [A.wk.E, north(to) ? A.wk.N : A.wk.S, ZT], [to[0], north(to) ? A.wk.N : A.wk.S, ZT]];
}

// ------------------------------------------------------------------------------------------------ fires, coals, cues

/**
 * The fire's strength through the morning (keys on the clock unwrapped from the window's start, a0 = muchni.t0 − 0.5): the
 * night's embers, raked down, the new piles lit ⚙. Each curve starts at a0 from the level the fire has there — the
 * embers altar-night's wants sink to (EMBERS), the builder's levels of the two small piles — so nothing jumps.
 */
function fireKeys(a0, CL, TP, GP, SP, tLight, shabbat) {
  return {
    great: [[a0, EMBERS.great], [CL[0], EMBERS.great], [CL[1], 0.4], [TP[1], 0.3], [GP[1], 0.35], [tLight + 0.2, 0.35], [tLight + 1.4, 1]],
    inner: [[a0, EMBERS.inner], [CL[0], EMBERS.inner], [CL[1], 0.3], [TP[1], 0.22], [GP[1], 0.3], [tLight + 0.2, 0.3], [tLight + 1.4, 0.9]],
    // five se'ah of coals; on Shabbat eight, for the two bowls of frankincense (Tamid 2:5)
    incense: [[a0, FIRE_DEFAULT.incense], [CL[0], 0.25], [GP[1], 0.2], [tLight + 0.2, 0.2], [tLight + 1.4, shabbat ? SHABBAT_INCENSE : 0.6]],
    kiyum: [[a0, FIRE_DEFAULT.kiyum], [CL[0], 0.7], [SP[1], 0.75]],
  };
}

function curveAt(keys, u) {
  if (u <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (u <= keys[i][0]) {
      const [a, va] = keys[i - 1], [b, vb] = keys[i];
      return va + (vb - va) * smooth(a, b, u);
    }
  }
  return keys[keys.length - 1][1];
}

/** this module's fire wants (sim.fireWant): the four piles through its window; on Shabbat the incense pile after it */
function fires(P, t, sim) {
  if (within(t, P.fireWin[0], P.fireWin[1])) {
    // the keys' clock, unwrapped from the window's start (it begins half a minute before the muchni)
    const a0 = P.MU[0] - 0.5, u = a0 + since(t, a0);
    for (let i = 0; i < FIRE_KEYS.length; i++) sim.fireWant(FIRES[FIRE_KEYS[i]], curveAt(P.fireKeys[FIRE_KEYS[i]], u));
    return;
  }
  // Shabbat: the eight se'ah of the incense pile burn down slowly to the builder's level
  const X = P.incenseExt;
  if (X && within(t, X[0], X[1])) {
    sim.fireWant(FIRES.incense, FIRE_DEFAULT.incense + (SHABBAT_INCENSE - FIRE_DEFAULT.incense) * (1 - smooth(0, SHABBAT_INCENSE_EASE, since(t, X[0]))));
  }
}

/** the heaped coals glowing on the pavement east of the ramp (Tamid 1:4) — this module's own small fire (added at 0) */
function coals(ctx, S, P, t, sim) {
  let v = 0;
  if (within(t, P.coals[0], P.coals[1])) {
    const e = since(t, P.coals[0]);
    v = COALS_PEAK * smooth(0, 0.15, e) * (1 - smooth(0.15 * COALS_GLOW, COALS_GLOW, e));
  }
  S.coalsLevel = v;
  if (!(v > 0)) return;
  if (!S.coals && ctx.fx?.add) {
    const c = S.P.deshen.c;
    // a small hearth kept low: the coal bed glows, its tongues stay a few centimetres high ('embers' requested from fx)
    try { S.coals = ctx.fx.add({ id: COALS_FIRE, kind: 'hearth', pos: [c[0] - 0.2, c[1], c[2] + 0.5], size: 0.32, intensity: 0, schedule: 'always', smoke: true, light: false }); } catch { S.coals = null; }
  }
  sim.fireWant(COALS_FIRE, v);
}

function cues(ctx, S, P, sim) {
  const K = S.P.kiyor, A = S.P.altar;
  const say = (key, tc, text, at, range, id, dur = 6) => {
    if (!crossed(S, tc)) return;
    cueAt(S, key, tc, () => { if (playerNear(ctx, at, range)) sim.caption(text, { id, duration: dur }); });
  };
  if (crossed(S, P.tWheel)) {
    cueAt(S, P.keys.muchni, P.tWheel, () => {
      sim.sound('muchni', [K.c[0], K.axleY, 18]);
      if (playerNear(ctx, K.c, CAPTION_RANGE)) {
        sim.caption({ en: 'The wood of Ben Katin\'s muchni sounds as the kiyor rises from its well — the waiting kohanim say: "The time has come!" (Tamid 1:4; heard as far as Yericho, Tamid 3:8)', he: 'הִגִּיעַ עֵת' }, { id: 'muchni', duration: 7 });
      }
    });
  }
  if (crossed(S, P.tLower)) cueAt(S, P.keys.lower, P.tLower, () => sim.sound('muchni', [K.c[0], K.axleY, 18], { gain: 0.8 }));
  say(P.keys.warn, P.tGo, { en: '"Take care not to touch the vessel until you have sanctified your hands and feet at the kiyor — the pan is in the corner between the ramp and the altar, west of the ramp." No one goes with him, and he carries no lamp (Tamid 1:4)', he: 'הִזָּהֵר שֶׁמָּא תִגַּע בַּכְּלִי עַד שֶׁתְּקַדֵּשׁ יָדֶיךָ וְרַגְלֶיךָ מִן הַכִּיּוֹר' }, P.G, NEAR, 'terumat-warning', 8);
  say(P.keys.pour, P.tPour, { en: 'He heaps the coals on the pavement three tefachim from the ramp — where the birds\' crops and the ashes of the inner altar and the Menorah are put (Tamid 1:4)', he: 'צָבַר אֶת הַגֶּחָלִים עַל גַּבֵּי הָרִצְפָּה' }, S.P.deshen.c, NEAR, 'terumat-pour');
  const tR = wrap(P.CL[0] + CUE_LEAD);
  if (crossed(S, tR)) {
    cueAt(S, P.keys.run, tR, () => {
      sim.sound('footsteps', [P.G[0] - 4, 300, 16], { steps: 16, pace: 3 });
      if (playerNear(ctx, A.tap.center, 70)) sim.caption({ en: 'Seeing him come down, his brothers run: they hurry to sanctify at the kiyor, take the shovels and the forks and go up to the top of the altar (Tamid 2:1)', he: 'רָאוּהוּ אֶחָיו שֶׁיָּרַד, וְהֵם רָצוּ וּבָאוּ' }, { id: 'clearing-altar', duration: 7 });
    });
  }
  // on Shabbat the leftover limb is Friday's and stays at the side (Rambam TuM 1:7 — plan above)
  say(P.keys.light, P.tLight, P.shabbat
    ? { en: 'Both piles are lit, with eight se\'ah of coals in the incense pile for the two bowls of frankincense (Tamid 2:5). Friday\'s leftover limb stays at the side of the altar: the end of a weekday\'s tamid does not override Shabbat (Rambam TuM 1:7)', he: 'הִצִּיתוּ שְׁתֵּי הַמַּעֲרָכוֹת בָּאֵשׁ' }
    : { en: 'Both piles are lit; the evening\'s limbs are back in the fire — then they go down to Lishkat HaGazit (Tamid 2:5)', he: 'הִצִּיתוּ שְׁתֵּי הַמַּעֲרָכוֹת בָּאֵשׁ' },
  A.tap.center, 70, 'second-pile', P.shabbat ? 8 : 6);
}

/** a door's minutes, sorted: held open between men who come within a minute of each other */
function joined(ws, gap = 1) {
  const out = [];
  for (const [a, b] of [...ws].sort((p, q) => p[0] - q[0])) { const l = out[out.length - 1]; if (l && a - l[1] < gap) l[1] = Math.max(l[1], b); else out.push([a, b]); }
  return out;
}
