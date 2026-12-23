// Group G7 (Rosh Chodesh) — the musaf of the new moon as one per-date plan of Scripts and free props (Bamidbar
// 28:11–15; Rambam Temidin uMusafin 6:3, 7:1–2; Yoma 2:5–7; Zevachim 5:3–4; Tamid 4:2–3). Not a choreo module itself
// (the runtime loads only src/sim/choreo/*.js): rosh-chodesh-musaf.js runs it. Pure function of (date, its zmanim,
// the events' windows): no ctx.audio, no import.meta (Node can build it — src/sim/dev/tests/rosh-chodesh.js).
//
//   brought    eleven animals up the flight of Sha'ar HaKorban (Middot 1:5, as the Shabbat musaf ⚙), each led by the
//              man who will flay it, before the window: two bulls, a ram, seven lambs and a goat, in the verse's order
//              (Bamidbar 28:11, 15), to their rings — the bulls in the last row, the ram and the goat in the east
//              column, the lambs in the second and third rows ⚙; the lanes between the ring columns (x 209, 217, 225)
//   slaughter  three slaughterers, each with his receiver, at once ⚙ (not recorded), in the verse's order: bulls, ram,
//              lambs, then the goat. Bound as the tamid, head south, face west (Tamid 4:1); two kneel to hold a lamb, three
//              a ram, four a bull ⚙. An olah's blood thrown at the NE and SW corners below the red line, the rest on the
//              southern yesod (Zevachim 5:4); the goat's put with the finger on the four horns from the sovev, SE → NE →
//              NW → SW, the rest on the southern yesod (Zevachim 5:3; Rambam MK 5:7, 5:10)
//   flaying    lambs, ram and goat hung from a hook of the dwarf pillars by the man who led them (Tamid 4:2), the ram from
//              the middle row as G5 hangs it; the bulls flayed on the pavement where they fell, two men kneeling at each ⚙
//              (a bull does not clear the pavement from a hook — site.js altar.nanasin): the bound figure, then the people
//              props bull_flaying, bull_dressed on its spread hide (hide_bull), as the lamb's hung states
//   the file   each animal's carriers (Yoma 2:5–7: a bull 24, the ram 11, a lamb 8 — the tamid's nine without the
//              chavitin ⚙) come for their parts as they are cut, stand in a row with them, then go together (Tamid 4:3);
//              a bull's limbs given to two or three men are carried whole by them side by side (Rambam MK 6:18–19 — bullFile),
//              by the west of the court and the south of the altar to the ramp, up its east half (Zevachim 6:3), to the
//              walk of the kohanim's feet on the east side between the horns, where the parts are laid "to make it known
//              that it is Rosh Chodesh" (Rambam TuM 6:3), salted there and thrown on the great pile ⚙ (when, not
//              recorded); one procession on the east side at a time. Bulls last (their flaying is longest) ⚙
//   flour      the minchah of the nesachim, thrown on the fire after the limbs; wine poured at the SW horn, up the west
//              half "and back on his heels" (Zevachim 6:3), one man after another ⚙; the last bull's last jug is laid on
//              the lower ramp (as the tamid's wine — Tamid 4:3) for libation-song's pourer, whose pour starts the song
//   goat       its fats (eimurim_goat) up after the olot's limbs (Zevachim 10:2: "the limbs of an olah before the fats of a
//              chatat"); its meat left hanging for the kohanim's meal (Zevachim 5:3 — not staged)
// The same plan stages any festival's musaf (buildMusaf(ctx, sim, spec); docs/decisions/festivals.md "The musaf"): spec
// names the windows' events, the animals (a selection of ANIMALS), when the round starts and where the limbs are laid —
// 'horns' (Rosh Chodesh alone) or 'ramp', the lower half of the ramp on its east side (Rambam TuM 6:3), from where the
// same men take them up to the fire ⚙.
// ⚙ = staging (docs/decisions/rosh-chodesh.md). Absolute minutes, unwrapped near sunrise; wrapped at the end.
import { Script, SPEED, jit, walkMin, headingOf, landMin, clipMin } from '../g2/lib.js';
import { places, rampDown } from '../g2/places.js';
import { CARRIERS_FALLBACK, leftIn } from '../g2/tamid.js';
import { altarCorner, southernYesod, markItems, thrown } from '../g2/blood.js';
import { hungItems, flayStand, FLAY as AT_FLAY, takeStand, TAKE, slayStand, receiveStand, holders } from '../g2/carcass.js';
import { restOf } from '../../lib/hands.js';
import { landing } from '../../../people/contents.js';
import { places as g3places } from '../g3/places.js';
import { WINE_CUP } from '../g3/song.js';
import { AMAH } from '../../../core/units.js';

export const Z = 16;

/** the eleven animals in the verse's order; ring (site amot), hook pillar (lamb/ram/goat), team, crew pool & first slot */
export const ANIMALS = [
  { key: 'bullA', kind: 'bull', pool: 'bulls', slot: 0, ring: [213, 367.5], lane: 209, team: 0, crew: 'bullA' },
  { key: 'bullB', kind: 'bull', pool: 'bulls', slot: 1, ring: [221, 367.5], lane: 225, team: 1, crew: 'bullB' },
  { key: 'ram', kind: 'ram', pool: 'ram', slot: 0, ring: [229, 363.5], lane: 225, team: 2, crew: 'ram', pillar: 6 },
  { key: 'L1', kind: 'lamb', pool: 'lambs', slot: 0, ring: [205, 351.5], lane: 209, team: 0, crew: 'lambs', c0: 0, pillar: 0 },
  { key: 'L2', kind: 'lamb', pool: 'lambs', slot: 1, ring: [213, 351.5], lane: 217, team: 1, crew: 'lambs', c0: 8, pillar: 2 },
  { key: 'L3', kind: 'lamb', pool: 'lambs', slot: 2, ring: [221, 351.5], lane: 217, team: 2, crew: 'lambs', c0: 16, pillar: 4 },
  { key: 'L4', kind: 'lamb', pool: 'lambs', slot: 3, ring: [229, 351.5], lane: 225, team: 0, crew: 'lambs', c0: 24, pillar: 7 },
  { key: 'L5', kind: 'lamb', pool: 'lambs', slot: 4, ring: [205, 355.5], lane: 209, team: 1, crew: 'lambs', c0: 32, pillar: 1 },
  { key: 'L6', kind: 'lamb', pool: 'lambs', slot: 5, ring: [213, 355.5], lane: 217, team: 2, crew: 'lambs', c0: 40, pillar: 3 },
  { key: 'L7', kind: 'lamb', pool: 'lambs', slot: 6, ring: [221, 355.5], lane: 225, team: 0, crew: 'lambs', c0: 48, pillar: 5 },
  { key: 'goat', kind: 'goat', pool: 'goat', slot: 0, ring: [229, 359.5], lane: 225, team: 2, crew: 'goat', pillar: 0 },
];
/** the eighth lamb of 16 Nisan, that comes with the omer (Vayikra 23:12): the free ring, the second lamb's hook after it */
export const L8 = { key: 'L8', kind: 'lamb', pool: 'lambs', slot: 7, ring: [229, 355.5], lane: 225, team: 1, crew: 'lambs', c0: 56, pillar: 2 };
/** the processions to the altar, in order (bulls last: their flaying is longest ⚙) */
export const PROCESSIONS = ['L1', 'L2', 'L3', 'ram', 'L4', 'L5', 'L6', 'L7', 'bullA', 'bullB'];
/** crew pools and their sizes (Yoma 2:5–7); 'teams' = three slaughterers and three receivers; 'goat' = its flayer and holder */
export const CREWS = { bullA: 24, bullB: 24, ram: 11, lambs: 56, goat: 2, teams: 6 };

const L = (right, left, role, part, o = {}) => ({ right, left, pose: role === 'limb' ? 'carry_limbs' : 'carry', role, part, ...o });
const CF = CARRIERS_FALLBACK;
const flesh = (q) => L(CF[q].right, CF[q].left, 'limb', ['head and right leg', 'forelegs', 'tail and left leg', 'breast and neck', 'flanks'][q]);
// the ram's flesh as the lamb's five, its parts at the ram's size (people props `<part>_ram`; Yoma 2:6)
const ramPart = (n) => (n ? `${n}_ram` : n);
const ramFlesh = (q) => ({ ...flesh(q), right: ramPart(CF[q].right), left: ramPart(CF[q].left) });
// a bull's part on both palms (people clips carry_heavy; props bull_*); `with` = the crew index of the man who holds it,
// for the second and third men of a limb that is carried whole by two or three (Rambam MK 6:18–19)
const H = (prop, role, part, o = {}) => L(prop, null, role, part, { pose: 'carry_heavy', ...o });
/** each carrier's hands, in the Mishnah's order (Yoma 2:5–7; Tamid 4:3) */
export const CARRY = {
  lamb: [flesh(0), flesh(1), flesh(2), flesh(3), flesh(4), L('entrails_bazach', null, 'innards', 'innards'), L('solet', null, 'flour', 'flour'), L('wine_jug', null, 'wine', 'wine')],
  ram: [ramFlesh(0), ramFlesh(1), ramFlesh(2), ramFlesh(3), ramFlesh(4), L('entrails_bazach', null, 'innards', 'innards'), L('entrails_bazach', null, 'innards', 'innards'),
    L('solet', null, 'flour', 'flour'), L('solet', null, 'flour', 'flour'), L('wine_jug', null, 'wine', 'wine'), L('wine_jug', null, 'wine', 'wine')],
  bull: [H('bull_head', 'limb', 'head'), H('bull_leg', 'limb', 'right leg'), H(null, 'limb', 'right leg', { with: 1 }),
    H('bull_oketz', 'limb', 'tail'), H(null, 'limb', 'tail', { with: 3 }), H('bull_leg', 'limb', 'left leg'), H(null, 'limb', 'left leg', { with: 5 }),
    H('bull_chazeh', 'limb', 'breast'), H('bull_neck', 'limb', 'neck'), H(null, 'limb', 'neck', { with: 8 }), H(null, 'limb', 'neck', { with: 8 }),
    H('bull_foreleg', 'limb', 'foreleg'), H('bull_foreleg', 'limb', 'foreleg'), H('bull_dofen', 'limb', 'flank'), H('bull_dofen', 'limb', 'flank'),
    H('entrails_bull', 'innards', 'innards'), H('entrails_bull1', 'innards', 'innards'), H('entrails_bull1', 'innards', 'innards'),
    L('solet', null, 'flour', 'flour'), L('solet', null, 'flour', 'flour'), L('solet', null, 'flour', 'flour'),
    L('wine_jug', null, 'wine', 'wine'), L('wine_jug', null, 'wine', 'wine'), L('wine_jug', null, 'wine', 'wine')],
};
/** the men of a bull's part HEAVY_PAIR m apart (people/clips.js HEAVY.pair), side by side across the load */
export const HEAVY_PAIR = 0.634;
/** a bull's carried parts as groups: { lead (crew index; he holds the prop), members [lead, …], dx [amot left of the
 *  group's centre — facing his way], ext (max |dx|), c (the lead's CARRY entry) } — a pair's partner to the lead's left,
 *  the neck's lead in the middle of three */
export function bullGroups(spec = CARRY.bull) {
  const G = HEAVY_PAIR / AMAH, gs = [];
  spec.forEach((c, ci) => {
    if (c.role !== 'limb' && c.role !== 'innards') return;
    if (Number.isFinite(c.with)) { gs.find((g) => g.lead === c.with)?.members.push(ci); return; }
    gs.push({ lead: ci, members: [ci], c });
  });
  for (const g of gs) {
    const n = g.members.length;
    g.dx = n === 1 ? [0] : n === 2 ? [-G / 2, G / 2] : [0, G, -G];
    g.ext = Math.max(...g.dx.map(Math.abs));
  }
  return gs;
}
/** holders at the binding (crew indices) by kind ⚙ */
const HOLD = { lamb: [0, 1], ram: [0, 1, 2], bull: [0, 1, 2, 3], goat: [0, 1] };
/** half the body's length (amot): the animal lies north of its ring, the neck at it */
const HALF = { lamb: 1.05, goat: 1.05, ram: 1.25, bull: 2.4 };
/** minutes from the hanging (the bull's fall) before its parts can be handed out ⚙ (G5: a bull 25–45 min, others 10–20,
 *  one man; here two to a bull and the cutting as the tamid's) */
const FLAY = { lamb: 5.0, ram: 6.0, goat: 4.0, bull: 19 };
/** what is carried of a slain beast, by kind (people props) */
const SLAIN = { lamb: 'lamb_slain', ram: 'ram_slain', goat: 'goat_slain' };
const KN = [null, 'knife'], KNR = ['knife', null], MZ = [null, 'mizrak_gold'], MZR = ['mizrak_gold', null];
const SP = { ...SPEED, file: 0.95 };

/** an event's window [t0, t1] unwrapped near `base` (the data's tPlan when retimed), or null */
function evWin(sim, id, base) {
  const e = sim.event?.(id);
  if (!e || !Number.isFinite(e.t0)) return null;
  const w = e.tPlan || [e.t0, e.t1];
  const t0 = Number.isFinite(base) ? base + ((w[0] - base + 2160) % 1440) - 720 : w[0];
  return [t0, t0 + ((w[1] - w[0] + 1440) % 1440)];
}

/** Rosh Chodesh's musaf (Bamidbar 28:11–15) */
export const RC_SPEC = {
  ev: { slaughter: 'rc-musaf-slaughter', goat: 'rc-goat-chatat', flaying: 'rc-musaf-flaying', limbs: 'rc-musaf-limbs', song: 'rc-musaf-song' },
  animals: ANIMALS, crews: CREWS, procs: PROCESSIONS, lay: 'horns',
};
export const buildRC = (ctx, sim) => buildMusaf(ctx, sim, RC_SPEC);
/** the minutes of the cuts after a round's start, in the verse's order (each waits for its team's receiver) ⚙ */
const CUTS = [['bullA', 1.6], ['bullB', 2.6], ['ram', 3.6], ['L1', 5.2], ['L2', 6.2], ['L3', 7.2], ['L4', 8.6], ['L5', 9.6], ['L6', 10.6], ['L7', 12.0], ['L8', 13.0], ['goat', 13.6]];

/**
 * One round of a musaf on the current date, or null when its event does not run today. spec: { ev (event ids),
 * animals, crews, procs, lay: 'horns' | 'ramp', at? (minutes after the slaughter's window opens at which the round
 * starts), free? (absolute minute from which the altar's top is free: the round before), until? (absolute minute its last
 * hides and carcass are gone), wine? (false: no jug left for the song — not the last round), solo? (Yom Kippur: the one
 * man who does the whole service, g9/yk/musaf.js — slay(a) → { cut, blood } in place of the teams; take(S, props, pose, t)
 * → the minute he throws what S hands him; wine(S, t) → the minute he pours; near(t): he stands by the pile) }. Returns
 * { M0, win: { slaughter, goat, flaying, limbs, song }, scripts: { [crew]: Script[] }, animals: { [pool]: Script[] },
 * leads: [[t0, t1, animalPool, slot, crewPool, crewSlot]], items, t, at, procs, wine: { at, laid, pick }, warn }.
 */
export function buildMusaf(ctx, sim, spec) {
  const zm = ctx.time?.zmanim || {};
  const sr = zm.sunrise ?? 356;
  const EV = spec.ev, onRamp = spec.lay === 'ramp', solo = spec.solo || null;
  const W = evWin(sim, EV.slaughter, sr);
  if (!W) return null;
  const win = {
    slaughter: W, goat: evWin(sim, EV.goat, sr), flaying: evWin(sim, EV.flaying, sr),
    limbs: evWin(sim, EV.limbs, sr), song: evWin(sim, EV.song, sr),
  };
  const M0 = W[0] + (spec.at || 0);
  const lastProc = spec.procs[spec.procs.length - 1];
  // when the round's hides and its goat's carcass are cleared
  const until = spec.until ?? (win.limbs ? win.limbs[1] : NaN);
  const m = (u) => M0 + u;
  const P = places(ctx), A = P.altar, R = P.ramp, ZT = A.ZT, gz = P.gazit;
  const wk = A.wk;
  const warn = [];
  const items = [];
  const t = { cut: {}, hang: {}, row: {}, rowEnd: {}, top: {}, toss: {}, pour: [], blood: {} };
  const scripts = Object.fromEntries(Object.entries(spec.crews).map(([k, n]) => [k, Array.from({ length: n }, () => null)]));
  const animals = {};
  for (const a of spec.animals) (animals[a.pool] ||= [])[a.slot] = null;
  const leads = [];

  // ---------------------------------------------------------------------------------------------- places
  const kb = ctx.elOpt?.('azarah.gate.korban')?.box || { min: [156.5, 398, 16], max: [166.5, 403, 36] };
  const kf = ctx.elOpt?.('azarah.gate.korban.flight')?.params || { head: [161.5, 403, 16], foot: [161.5, 419, 0] };
  const kx = (kb.min[0] + kb.max[0]) / 2;
  const KB = {
    mount: [kx + 0.6, kf.foot[1] + 3.2, kf.foot[2]], foot: [kx + 0.6, kf.foot[1] - 0.4, kf.foot[2] + 0.2],
    head: [kx + 0.6, kf.head[1] + 0.4, kf.head[2] - 0.2], passage: [kx + 0.6, (kb.min[1] + kb.max[1]) / 2, Z], inside: [kx + 0.6, kb.min[1] - 1.6, Z],
  };
  const NP = 386.4;
  const Y_FILE = 273.4, Y_WINE = 271.8, Y_HOME = 269.4;                                     // the passage north of the nanasin (as g2/tamid.js)
  const north = [gz.door, ...P.way.gazitToNW.slice(0, 3)];             // the Gazit's door → north of the Ulam block
  const back = [...[...north].reverse(), gz.inside];
  // the way home keeps 2–3 amot north of the way out, under Beit HaMoked's wall (the north passage is ~5½ amot wide) ⚙
  const backN = [[181, 386.6, Z], [156, 385.8, Z], [gz.door[0] + 10, gz.door[1] + 2.6, Z], [gz.door[0] + 0.4, gz.door[1] + 1.2, Z], gz.inside];
  // where the blood is thrown from and what is left there (g2/blood.js); the silver cups at the SW horn (as g6/musaf.js)
  const cNE = altarCorner(A, 'ne', Z), cSW = altarCorner(A, 'sw', Z), YS = southernYesod(A, Z), ne = cNE.stand, swC = cSW.stand;
  const G3 = g3places(ctx).altar, cup = [G3.cupsC[0] + WINE_CUP, G3.cupsC[1], G3.cupsC[2]], swAt = G3.pourStand;
  const rampFootE = (j = 0) => [R.east + j, R.foot - 1.2, Z];
  const upEast = (x) => [[x, R.foot + 0.6, R.kevZ(R.foot + 0.6)], [x, R.head - 0.8, R.kevZ(R.head - 0.8)], [x, R.head + 0.6, ZT]];
  const upWest = (x) => [[x, R.foot + 0.6, R.kevZ(R.foot + 0.6)], [x, R.head - 0.8, R.kevZ(R.head - 0.8)], [x, R.head + 0.6, ZT]];
  // west of the court to the south of the altar and the ramp's foot (the apron; g2 westUp reversed round the tables)
  const toRamp = (y0) => [[P.apronX, y0, Z], [P.apronX, 321, Z], ...P.way.westDown, [212.0, Y_FILE, Z]];
  // south of the ramp: the files east to its foot, the wine men west to theirs, the men going home east (≥ 1.4 amot apart)
  // back from the ramp's west foot: south of the ramp, up the east of the court, west along the north passage ⚙
  const home = (x) => [[x, Y_HOME, Z], [P.way.eastLine, Y_HOME, Z], ...[...P.way.eastBend].reverse(), [P.way.eastLine, 372.5, Z],
    [234.5, 378.8, Z], [232.4, NP + 2.2, Z], [200, NP + 2.2, Z], ...backN];
  const exitTop = (x0) => [[wk.E, wk.N, ZT], [wk.W, wk.N, ZT], [wk.W, wk.S, ZT], [R.west + 1.6, wk.S, ZT], ...rampDown(P, R.west + 1.6 + x0)];

  // ---------------------------------------------------------------------------------------------- the animals' places
  const AN = spec.animals.map((a) => {
    const hook = Number.isFinite(a.pillar) ? P.slaughter.hook(a.pillar).slice() : null;
    if (hook && a.kind === 'ram') hook[2] += 0.3;            // from the middle row, as G5 hangs it (site.js hookRowsZ)
    const h = HALF[a.kind];
    const spot = [a.ring[0] + 0.15, a.ring[1] + h, Z];
    // the binding: one holds its legs, the others lay their palms on it from the west (Tamid 4:1 as G2 ⚙; g2/carcass.js)
    const H = holders(a.kind, spot), more = a.kind === 'bull' ? [[spot[0] - 2.12, spot[1] + 1.6, 95, 'hold_legs'], [spot[0] + 2.4, spot[1] + 2.4, 235, 'stand']] : a.kind === 'ram' ? [[spot[0] - 1.6, spot[1] + 1.9, 140, 'stand']] : [];
    const tb = hook ? P.slaughter.tables[a.pillar] : null;
    return {
      ...a, hook, spot,
      SL: slayStand(a.kind, spot, Z), RS: receiveStand(a.kind, spot, Z),
      hold: [H[0], a.kind === 'bull' ? [spot[0] - 2.12, spot[1] + 0.4, ...H[1].slice(2)] : H[1], ...more],
      sStand: slayStand(a.kind, spot, Z).p,                          // the slaughterer east of the neck, facing west
      rStand: receiveStand(a.kind, spot, Z).p,                       // the receiver at its throat
      hookStand: hook ? flayStand(hook, Z) : null,
      // the marble table south of its hook: its top, and the place before it for his knife and for the head
      table: tb ? { z: tb.max[2], knife: [(tb.min[0] + tb.max[0]) / 2 + 0.85, tb.max[1] + 0.54, Z], head: [(tb.min[0] + tb.max[0]) / 2 - 0.2, tb.max[1] + 0.66, Z] } : null,
      gap: hook ? hook[0] - 2 : null,
    };
  });
  const byKey = Object.fromEntries(AN.map((a) => [a.key, a]));
  // the walking lanes between the ring columns (205, 213, 221, 229) and outside them ⚙
  const laneNear = (x) => [201, 209, 217, 225, 233].reduce((b, l) => (Math.abs(l - x) < Math.abs(b - x) ? l : b), 201);
  const throwers = [];             // the Scripts that throw on the pile (lib/throw.js layThrown)
  const crewOf = (a, c) => scripts[a.crew][(a.c0 || 0) + c];
  const setCrew = (a, c, s) => { scripts[a.crew][(a.c0 || 0) + c] = s; };

  // ---------------------------------------------------------------------------------------------- brought (Middot 1:5 ⚙)
  // one after another up the flight, each led by its first carrier (who will flay it), down its lane to its ring
  const animalScript = {};
  AN.forEach((a, i) => {
    const t0 = m(-8.4 + 0.62 * i);
    const x = KB.mount[0] + (i % 2 ? 0.7 : -0.7);
    const up = [[x, KB.foot[1] + 1.2, KB.foot[2]], [x, KB.foot[1], KB.foot[2]], [x, KB.head[1], KB.head[2]], [x, KB.passage[1], Z], [x, KB.inside[1], Z]];
    const route = [[KB.inside[0] + 1, 389.4, Z], [182, 387.6, Z], [200, NP, Z], [a.lane, NP, Z], [a.lane, 382.0, Z], [a.lane, 376.0, Z], [a.lane, a.spot[1] + 0.4, Z], [a.spot[0] + (a.lane < a.spot[0] ? -1.2 : 1.2), a.spot[1] + 0.2, Z]];
    const leader = Script.from(t0, [x, KB.mount[1], KB.mount[2]], 180, `${a.key}-leader`);
    leader.walk([...up, ...route], { speed: SPEED.lamb, pose: 'lead_walk', props: null });
    const lb = Script.from(t0 + 0.02, [x, KB.mount[1] + (a.kind === 'bull' ? 3.0 : 1.6), KB.mount[2]], 180, a.key);
    lb.walk(behind([...up, ...route], a.kind === 'bull' ? 2.6 : 1.4), { speed: SPEED.lamb, pose: 'walk_led' });
    // (a lamb round the man who has led it, who stands north of its way)
    lb.walk([...(a.kind === 'lamb' ? [[a.spot[0] + 0.95, a.spot[1] - 0.45, Z]] : []), a.spot], { speed: 0.4, pose: 'walk_led' });
    a.arrive = lb.now();
    leads.push([t0, NaN, a.pool, a.slot, a.crew, a.c0 || 0]);
    leader.walk([[a.spot[0] + (a.lane < a.spot[0] ? -1.2 : 1.2) * 1.6, a.spot[1] + 0.9, Z]], { speed: 0.5, pose: 'lead_walk' });
    a.lead = leads[leads.length - 1];
    setCrew(a, 0, leader);
    animalScript[a.key] = lb;
  });

  // ---------------------------------------------------------------------------------------------- the teams
  // three slaughterers and three receivers out of the Gazit to their first rings; the cuts in the verse's order, each
  // team's next when its receiver is back from the corners ⚙
  const order = (spec.cuts || CUTS).filter(([k]) => byKey[k]);
  const S = [0, 1, 2].map((k) => Script.from(m(-2.4 + 0.3 * k), gz.inside, 90, `slaughterer${k}`));
  const Rv = [0, 1, 2].map((k) => Script.from(m(-2.25 + 0.3 * k), gz.inside, 90, `receiver${k}`));
  if (!solo) for (let k = 0; k < 3; k++) {
    S[k].walk([...north, [200, NP - 1.4 - 0.5 * k, Z]], { speed: SPEED.walk, props: KN });
    Rv[k].walk([...north, [199.4, NP - 2.2 - 0.5 * k, Z]], { speed: SPEED.walk, props: MZ });
  }
  const ready = [m(0), m(0), m(0)];         // when each team's receiver can be at its next ring
  for (const [key, u] of order) {
    const a = byKey[key];
    if (solo) {
      const q = solo.slay(a, Math.max(m(u), a.arrive + 0.6));
      t.cut[key] = q.cut; t.blood[key] = q.blood; a.bind = q.cut - 0.75;
      if (a.kind === 'goat') t.goatBloodEnd = q.end;
      continue;
    }
    const k = a.team, s = S[k], r = Rv[k];
    // to the ring: from the Gazit by the passage north of the nanasin and down the animal's lane; between rings by the
    // nearest lane, the strip north of the altar and the next lane — never across a ring column ⚙
    const viaS = s.cur[1] > 374 ? [[a.lane + 0.6, NP - 0.8, Z], [a.lane + 0.6, 376, Z], [a.lane + 0.6, a.sStand[1], Z]]
      : [[laneNear(s.cur[0]), s.cur[1], Z], [laneNear(s.cur[0]), 344.2, Z], [a.lane + 0.6, 344.2, Z], [a.lane + 0.6, a.sStand[1], Z]];
    s.walk([...viaS, a.sStand], { speed: SPEED.walk, props: KN });
    const viaR = r.cur[1] > 374 ? [[a.lane - 0.6, NP - 0.8, Z], [a.lane - 0.6, 376, Z], [a.lane - 0.6, a.rStand[1], Z]]
      : [[a.lane - 0.6, 343.6, Z], [a.lane - 0.6, a.rStand[1], Z]];
    r.walk([...viaR, a.rStand], { speed: SPEED.walk, props: MZ });
    const tCut = Math.max(m(u), s.now() + 0.6, r.now() + 0.2, ready[k], a.arrive + 0.6);
    if (tCut > m(u) + 0.8) warn.push(`${key} cut late ${(tCut - m(u)).toFixed(1)}`);
    t.cut[key] = tCut;
    const tBind = tCut - 0.55;
    // the binding: holders (the animal's crew) kneel north of it
    a.bind = tBind;
    s.until(tCut - 0.18, { pose: 'stand', face: a.spot, props: KNR, sway: 6, seed: 0x7a00 + k });
    s.act(0.68, { pose: a.SL.pose, heading: a.SL.h, props: KNR });
    s.act(0.2, { pose: 'stand', heading: 270, props: KNR });
    // the blood: received at the neck, then the corners (olah) or the horns (the goat)
    r.until(tCut - 0.12, { pose: 'stand', face: a.spot, props: MZR });
    r.until(tCut + 0.12, { pose: 'receive', phase: 0, heading: a.RS.h, props: MZR });
    r.act(16 / 60, { pose: 'receive', phase: [0, 1], heading: a.RS.h, props: [landing('mizrak_gold:blood/0>0.8', ...a.SL.throat), null] });
    if (a.kind !== 'goat') {
      const full = (f) => [`mizrak_gold:blood/${f}`, null];
      const cast = (c, f0, f1) => {
        const u = r.now(), tl = u + landMin('throw', 0.8);
        r.once('throw', { face: c.face, props: [thrown('mizrak_gold', f0, f1, c.at), null] });
        items.push(...markItems(c.marks, false, tl, u + 720));
        r.act(2.2 / 60, { pose: 'stand', face: c.face, props: full(f1) });
        return tl;
      };
      r.walk([[a.rStand[0] - 0.3, a.rStand[1] - 1.0, Z], [a.lane - 0.6, a.rStand[1] - 1.0, Z], [a.lane - 0.6, 343.6, Z], [ne[0] + 0.4, ne[1] + 1.2, Z], ne], { speed: SPEED.walk, props: full(0.8) });
      r.act(0.05, { pose: 'stand', face: cNE.face, props: full(0.8) });
      t.blood[key] = [cast(cNE, 0.8, 0.55)];
      r.walk([[A.yesod.max[0] - 1, A.yesod.max[1] + 1.7, Z], [P.apronX, A.yesod.max[1] + 0.8, Z], [P.apronX, 321, Z], [199.7, 309.4, Z], swC], { speed: SPEED.walk, props: full(0.55) });
      r.act(0.05, { pose: 'stand', face: cSW.face, props: full(0.55) });
      t.blood[key].push(cast(cSW, 0.55, 0.3));
      r.walk([YS.stand], { speed: 0.7, props: full(0.3) });
      const uP = r.now() + landMin('pour_out');
      r.once('pour_out', { face: YS.at, props: [thrown('mizrak_gold', 0.3, 0, YS.at), null] });
      items.push(...markItems(YS.marks, true, uP, uP + 720));
      r.act(0.05, { pose: 'stand', face: YS.at, props: MZ });      // (the bowl to his left hand)
      r.walk([[199.7, 309.4, Z], [P.apronX, 321, Z], [P.apronX, 340.0, Z], [P.apronX + 1.2, 343.6, Z]], { speed: SPEED.walk, props: MZ });
    } else {
      // up the ramp's east half, right onto the sovev by its small ramp, the four horns with the finger, the rest on
      // the southern yesod (Zevachim 5:3; Rambam MK 5:7–10; the nodes as g5/geo.js)
      const SOV = 22;
      const rs = ctx.elOpt?.('altar.kevesh.ramp-sovev')?.params;
      const rsZ = (y) => (rs ? rs.from[2] + ((rs.to[2] - rs.from[2]) * (y - rs.from[1])) / (rs.to[1] - rs.from[1]) : SOV);
      const horns = [[231.5, 307.0, 315], [231.5, 336.0, 225], [202.5, 336.0, 135], [202.5, 307.0, 45]];      // (his face to the horn)
      r.walk([[a.lane - 0.6, a.rStand[1], Z], [a.lane - 0.6, 343.6, Z], [P.way.eastLine, 340, Z], [P.way.eastLine, 301, Z], [234.5, 297.5, Z], [228, 285, Z], [R.east, 274.3, Z], [R.east, 282, R.kevZ(282)], [223.6, 301.6, R.kevZ(301.6)]],
        { speed: SPEED.walk, props: ['mizrak_gold:blood/0.8', null] });
      r.walk([[226.0, 302.5, rsZ(302.5)], [226.0, 306.3, SOV], [226.0, 307.0, SOV]], { speed: 0.8, props: MZR, zExact: true });
      r.act(0.05, { pose: 'stand', heading: 90, props: [null, 'mizrak_gold:blood/0.75'], zExact: true });      // (the bowl to his left hand: his right gives the blood)
      t.blood.goat = [];
      horns.forEach(([X, Y, h], j) => {
        r.walk([[X, Y, SOV]], { speed: 0.9, props: [null, 'mizrak_gold:blood/0.75'], zExact: true });
        t.blood.goat.push(r.now() + 0.05);
        r.act(0.22, { pose: 'daub_horn', phase: [0, 1], heading: h, props: [null, 'mizrak_gold:blood/0.75'], zExact: true });
        void j;
      });
      // back round to the SE corner (the sovev is walked to the right — the way back the same ledge) and down
      r.walk([[202.5, 336.0, SOV], [231.5, 336.0, SOV], [231.5, 307.0, SOV], [226.0, 307.0, SOV], [226.0, 306.3, SOV], [226.0, 302.5, rsZ(302.5)]], { speed: 1.0, props: [null, 'mizrak_gold:blood/0.75'], zExact: true });
      r.walk([[223.6, 301.6, R.kevZ(301.6)], [217, 300, R.kevZ(300)], [213, 296, R.kevZ(296)], [210.6, 292.4, R.kevZ(292.4)], [208.0, 292.7, 20.6], [208.0, 303.4, 17.05], [202.6, 304.6, 17.0]], { speed: 0.9, props: [null, 'mizrak_gold:blood/0.7'] });
      r.act(0.05, { pose: 'stand', heading: 0, props: ['mizrak_gold:blood/0.7', null] });
      const pAt = [r.cur[0], r.cur[1] + 1.35, 17], uG = r.now() + landMin('pour_out');
      t.blood.goat.push(uG);
      r.once('pour_out', { heading: 0, props: [thrown('mizrak_gold', 0.7, 0, pAt), null] });
      items.push(...markItems([{ X: pAt[0], Y: pAt[1], Z: 17.012, h: 20 }], true, uG, uG + 720));
      t.goatBloodEnd = r.now();
      r.act(0.05, { pose: 'stand', heading: 0, props: MZ });
      r.walk([[200.6, 302, Z], [P.apronX, 321, Z], [P.apronX, 340, Z], [P.apronX + 1.2, 343.6, Z]], { speed: SPEED.walk, props: MZ });
    }
    ready[k] = r.now();
  }
  if (!solo) for (let k = 0; k < 3; k++) {
    S[k].walk([[laneNear(S[k].cur[0]), S[k].cur[1], Z], [laneNear(S[k].cur[0]), 376, Z], [laneNear(S[k].cur[0]), NP + 2.2, Z], [200, NP + 2.2, Z], ...backN], { speed: SPEED.walk, props: KN });
    Rv[k].walk([[199.4, 350, Z], [199.4, NP + 2.2, Z], ...backN], { speed: SPEED.walk, props: MZ });
    scripts.teams[2 * k] = S[k];
    scripts.teams[2 * k + 1] = Rv[k];
  }

  // ---------------------------------------------------------------------------------------------- holders, the animals
  for (const a of AN) {
    const hs = HOLD[a.kind];
    a.lead[1] = a.bind + 0.1;
    for (let j = 0; j < hs.length; j++) {
      const c = hs[j], h = a.hold[j];
      let s = crewOf(a, c);
      if (!s) {
        s = Script.from(a.bind - 1.6 - 0.1 * j, gz.inside, 90, `${a.key}-holder${c}`);
        s.walk([...north, [a.lane + (j % 2 ? -0.6 : 0.6), NP - 0.6, Z], [a.lane + (j % 2 ? -0.6 : 0.6), 376, Z], [a.lane + (j % 2 ? -0.6 : 0.6), h[1] + 1.4, Z], [h[0], h[1], Z]], { speed: SPEED.walk });
        setCrew(a, c, s);
      } else s.walk([[h[0], h[1], Z]], { speed: SPEED.slow, pose: 'lead_walk' });
      s.until(a.bind + 0.06, { pose: c === 0 ? 'lead' : 'stand', face: a.spot, sway: 6, seed: 0x7a20 + c });   // (down on it as it is laid)
      s.act(0.29, { pose: h[3], heading: h[2] });
      s.until(t.cut[a.key] + 0.6, { pose: h[3], heading: h[2] });
      s.act(0.15, { pose: 'stand', heading: h[2] });
    }
    // the goat's holder is not a carrier: back in ⚙
    if (a.kind === 'goat') crewOf(a, 1).walk([[a.lane + 0.6, a.hold[1][1], Z], [a.lane + 0.6, 376, Z], [a.lane + 0.6, NP + 2.2, Z], [200, NP + 2.2, Z], ...backN], { speed: SPEED.walk });
    const lb = animalScript[a.key];
    lb.until(a.bind + 0.02, { pose: 'stand_led', heading: 180, sway: 10, seed: 0x7a40 + a.slot });
    lb.act(0.13, { pose: 'struggle', heading: 180 });
    lb.until(t.cut[a.key] - 0.2, { pose: 'bound', heading: 180 });
    lb.until(t.cut[a.key] + 0.35, { pose: 'struggle', heading: 180 });
  }

  // ---------------------------------------------------------------------------------------------- hung and flayed
  /** down to the marble table with what he holds and up with what he holds then: the minute between */
  const atTable = (x, had, has) => { x.once('reach_table', { phase: [0, 0.55], heading: 180, props: had }); const u = x.now(); x.once('reach_table', { phase: [0.55, 1], heading: 180, props: has }); return u; };
  /** what a man at `at`, facing south, laid on the table (or will take from it) over [t0, t1] */
  const lies = (name, at, z, t0, t1) => { const q = restOf(name, at, 180, z, true), it = { name, show: [t0, t1], keys: [{ t: t0, X: q.at[0], Y: q.at[1], Z: q.at[2], h: q.h }] }; items.push(it); return it; };
  /** the flaying to the minute it is dressed, the head laid on the table on the way (Tamid 4:2) */
  const flayed = (x, a, F, until) => {
    x.until(a.flay0 + 0.3 * F, { pose: 'flay', heading: AT_FLAY.h, props: KNR });
    a.tHead = x.now();
    const HD = [a.kind === 'ram' ? 'limb_head_ram' : 'limb_head', null], both = ['knife', HD[0]];
    x.walk([[a.hook[0] + 0.9, a.hook[1] - 2.6, Z], a.table.head], { speed: SPEED.slow, pose: 'carry_limbs_walk', props: both });
    const u = atTable(x, both, KNR);
    a.head = lies(HD[0], a.table.head, a.table.z, u, NaN);
    x.walk([[a.hook[0] + 0.9, a.hook[1] - 2.6, Z], a.hookStand], { speed: SPEED.walk, props: KNR });
    for (let q = 0; q < 4; q++) x.until(a.flay0 + F * (0.45 + 0.1 * q), { pose: 'flay', heading: AT_FLAY.h + (q % 2 ? -4 : 3), props: KNR });
    x.until(until, { pose: 'flay', heading: AT_FLAY.h, props: KNR });
  };
  for (const a of AN) {
    const lb = animalScript[a.key];
    const s0 = crewOf(a, 0);
    if (a.kind === 'bull') {
      // flayed where it fell: its first two carriers kneel at its back with knives ⚙; the bound figure gives way to the
      // flayed carcass (people props bull_flaying → bull_dressed on its spread hide, hide_bull) as the lamb's hung states
      a.flay0 = t.cut[a.key] + 1.0;
      const F = FLAY.bull, at0 = [{ t: a.flay0, X: a.spot[0], Y: a.spot[1], Z, h: 180 }];
      lb.until(a.flay0 + 0.14 * F, { pose: 'bound', phase: 0, heading: 180 });
      items.push({ name: 'bull_flaying', show: [a.flay0 + 0.14 * F, a.flay0 + 0.72 * F], keys: at0 });
      a.dressed = { name: 'bull_dressed', show: [a.flay0 + 0.72 * F, NaN], keys: at0 };
      items.push(a.dressed, { name: 'hide_bull', show: [a.flay0 + 0.72 * F, Number.isFinite(until) ? until : a.flay0 + 50], keys: at0 });
      for (let c = 0; c < 2; c++) {
        const s = crewOf(a, c);
        const at = [a.spot[0] - 2.0, a.spot[1] + (c ? 1.1 : -0.9), Z];      // both on its west side; the parts are given east
        // each his knife from the marble table north of the bull, where they lay ready ⚙
        const tb = P.slaughter.tables[a.key === 'bullB' ? 4 : 2], kn = [(tb.min[0] + tb.max[0]) / 2 + (c ? 0.2 : -0.75), tb.max[1] + 0.54, Z];
        if (c) s.until(s.now() + 0.05, { pose: 'stand', face: a.spot });     // one behind the other to the table
        s.walk([[at[0] - 0.8 + 0.5 * c, a.spot[1] + 2.6, Z], [kn[0] - 1.6, tb.max[1] + 1.2, Z], kn], { speed: SPEED.walk });
        lies('knife', kn, tb.max[2], m(-8), atTable(s, null, KNR));
        s.walk([[kn[0] - 1.6, tb.max[1] + 1.2, Z], [at[0] - 0.8 + 0.5 * c, a.spot[1] + 2.6, Z], at], { speed: SPEED.walk, props: KNR });
        s.act(0.2, { pose: 'stand', face: a.spot, props: KNR });
        a[`flayer${c}`] = s;
        a[`flayAt${c}`] = at;
      }
      continue;
    }
    // lifted and carried north up the lane to its hook (as g6/musaf.js) ⚙
    s0.until(t.cut[a.key] + 0.75, { pose: 'stand', face: a.spot });
    // lifted into both arms, hung by the hock, his knife then up from the marble table where it lay ready (g2/tamid.js) ⚙
    const IN = [SLAIN[a.kind], null], big = a.kind === 'ram' ? 1.1 : 0.95;
    s0.walk([[a.spot[0] + big, a.spot[1] + 1.3, Z], [a.spot[0] + big, a.spot[1] - 0.1, Z]], { speed: SPEED.slow });
    s0.once('lift_lamb', { phase: [1, 0], heading: 270 });
    const tLift = s0.now();
    s0.once('lift_lamb', { phase: [0, 1], heading: 270, props: IN });
    s0.walk([[a.lane, a.spot[1] + 1.6, Z], [a.lane, 376.0, Z], [a.gap, 377.2, Z], [a.hook[0] - 0.4, a.hook[1] - 2.6, Z], a.hookStand], { speed: 0.75, pose: 'carry_lamb_walk', props: IN });
    s0.act(0.04, { pose: 'carry_lamb', heading: AT_FLAY.h, props: IN });
    const tHang = s0.now();
    s0.act(0.07, { pose: 'flay', heading: AT_FLAY.h });
    lb.until(tLift, { pose: 'bound', phase: 0, heading: 180 });         // (then in his arms, then on the hook)
    s0.walk([[a.hook[0] + 0.9, a.hook[1] - 2.6, Z], a.table.knife], { speed: SPEED.walk });
    a.knife = [m(-8), atTable(s0, null, KNR)];
    lies('knife', a.table.knife, a.table.z, ...a.knife);
    s0.walk([[a.hook[0] + 0.9, a.hook[1] - 2.6, Z], a.hookStand], { speed: SPEED.walk, props: KNR });
    t.hang[a.key] = tHang;
    a.flay0 = tHang;
    a.flayer0 = s0;
  }
  // the goat on the first lamb's hook: that lamb's parts must be gone first
  if (byKey.goat && byKey.L1 && t.hang.goat < t.hang.L1 + FLAY.lamb + 1.5) warn.push('goat hung before L1 is cut down?');

  // ---------------------------------------------------------------------------------------------- the processions
  // one at a time on the east side of the altar's top: a procession's file reaches the top when the last one's flour
  // men have thrown theirs and gone (eastFree); the wine men up the west half when its men have come down (Zevachim 6:3)
  let eastFree = solo ? solo.up(spec.free) : spec.free ?? -Infinity, swFree = eastFree;
  const procs = [];
  const walkTo = (pts, sp) => walkMin(pts[0], pts.slice(1), sp);
  // the lower half of the ramp, its east side: where a file lays its parts (the first the highest), then takes them up ⚙
  const RAMP_LAY = 1.6;                                 // minutes a file spends there
  const layY = (i) => R.halfY - 1.2 - 1.25 * i;
  // ---------------------------------------------------------------------------------------------- a bull's file
  // (people props bull_*, clips carry_heavy / lay_heavy / toss_heavy; docs/decisions/rosh-chodesh.md "Bull-scale props")
  // Each part goes to its group: one man, or two or three side by side carrying the limb whole between them (Yoma 2:7;
  // Rambam MK 6:18–19 "not its pieces into pieces"). A group's way is one Script of its centre (follow[]: rosh-chodesh-
  // musaf.js places its men across it, HEAVY_PAIR apart, the part on the lead's right palm); each man's own Script brings
  // him to his place at the take and home after the toss, and is hidden while the group carries. The takes alternate
  // between two points on the bull's east side; the row stands south of the bulls' rings facing east, the head of the
  // file at its east end; the file goes east of the altar (two abreast do not pass between the yesod and the amah's
  // channel, 1½ amot), south of it and up the ramp's east half ⚙.
  const follow = [];
  const XE = P.way.eastLine + 2.5;                      // east of the men going home up the east line
  const leftOf = (h) => { const r = (h * Math.PI) / 180; return [-Math.cos(r), Math.sin(r)]; };
  const off = (c, h, dx) => { const [lx, ly] = leftOf(h); return [c[0] + dx * lx, c[1] + dx * ly, c[2] ?? Z]; };
  function bullFile(a, carry, key) {
    const gs = bullGroups(carry), ng = gs.length;
    const tpS = [a.spot[0] + 2.7, a.spot[1] - 1.9, Z], tpN = [a.spot[0] + 2.7, a.spot[1] + 1.6, Z];
    const tp = (g) => (g % 2 ? tpN : tpS);
    const hT = (g) => headingOf(tp(g)[0], tp(g)[1], a.spot[0], a.spot[1]);
    const laneX = a.spot[0] + 4.2;
    // the row south of the rings, facing east, and the line south of it the groups walk to their places; groups apart by
    // their reach (a turning group sweeps its ext)
    const rowY = a.ring[1] - 2.6, yW = rowY - 4.6;
    const gapTo = (g) => gs[g].ext + gs[g + 1].ext + 1.15;
    const rowX = [tpS[0] - gs[0].ext - 2.4];              // west of the way down from the takes
    for (let g = 1; g < ng; g++) rowX[g] = rowX[g - 1] - gapTo(g - 1);
    const slotY = [wk.N - 1.6 - gs[0].ext];
    for (let g = 1; g < ng; g++) slotY[g] = slotY[g - 1] - gapTo(g - 1);
    const yF = R.foot - 0.5;
    const toFoot = [[XE, rowY, Z], [XE, 303.0, Z], [231.2, 303.0, Z], [231.2, yF, Z], [R.east, yF, Z]];
    const onTop = (g) => [[wk.E - gs[g].ext, wk.S + gs[g].ext, ZT], [wk.E - 0.2 - gs[g].ext, slotY[g], ZT]];
    const layG = (g) => { const y = R.halfY - 1.6 - 2.1 * (g >> 1); return [g % 2 ? R.mid + 1.9 : R.mid + 5.9, y, R.kevZ(y)]; };
    const LAY_X = wk.E - 0.4;                            // the lead faces east here: his part goes on the walk's outer half
    // timing: the takes by twos, the south one then the north one behind it, the row pushed so the file reaches the top when the east walk is free
    const AFTER = (g) => 0.48 * (g >> 1) + 0.12 * (g % 2), takeDur = AFTER(ng - 1) + 0.61;
    const toTop = walkTo([[rowX[0], rowY, Z], ...toFoot, ...upEast(R.east), ...onTop(0)], SP.file) + 0.2 + (onRamp ? RAMP_LAY + 0.4 : 0);
    const row0 = Math.max(a.flay0 + FLAY.bull, eastFree - takeDur - toTop + 0.2);
    t.row[key] = row0;
    const tw = (g) => row0 + AFTER(g);
    const rowEnd = tw(ng - 1) + 0.45;
    t.rowEnd[key] = rowEnd;
    a.dressed.show[1] = tw(ng - 1);
    // the centres: take, row, file, the top
    const C = gs.map((gr, g) => Script.from(tw(g), tp(g), hT(g), `${key}-g${g}`));
    const tTop = [];
    gs.forEach((gr, g) => {
      const s = C[g], props = [gr.c.right, null], h0 = hT(g);
      s.act(0.1, { pose: 'lay_heavy', phase: [1, 0.5], heading: h0 });           // down to it …
      s.act(0.12, { pose: 'lay_heavy', phase: [0.5, 0], heading: h0, props });   // … and up with it
      // straight down: the group at the south one has gone when the one at the north one comes past
      const via = [[tpS[0], yW, Z]];
      s.walk([...via, [rowX[g], yW, Z], [rowX[g], rowY, Z]], { speed: SPEED.slow, pose: 'carry_heavy_walk', props });
      s.until(rowEnd + 0.03 * g, { pose: 'carry_heavy', heading: 90, props, sway: 2, seed: 0x7b20 + g });
      s.walk(toFoot, { speed: SP.file, pose: 'carry_heavy_walk', props });
      if (onRamp) { s.walk([[layG(g)[0], yF, Z], [layG(g)[0], R.foot + 0.6, R.kevZ(R.foot + 0.6)], layG(g)], { speed: SP.ramp, pose: 'carry_heavy_walk', props }); return; }
      s.walk(upEast(R.east + jit(0x7b31, 0.15, key, g)), { speed: SP.ramp, pose: 'carry_heavy_walk', props });
      s.walk(onTop(g), { speed: SP.ramp, pose: 'carry_heavy_walk', props, zExact: true });
      tTop.push(s.now());
    });
    if (onRamp) {
      // in two columns on the ramp's lower half, laid before them, then taken up again two by two, the highest first
      const tl = C.map((s, g) => { s.act(0.12, { pose: 'lay_heavy', phase: [0, 0.5], heading: 0, props: [gs[g].c.right, null] }); const x = s.now(); s.act(0.12, { pose: 'lay_heavy', phase: [0.5, 1], heading: 0 }); return x; });
      const all = Math.max(...tl) + 0.5;
      t.lay = t.lay || {}; t.lay[key] = [Math.min(...tl), all];
      C.forEach((s, g) => {
        const props = [gs[g].c.right, null], at = layG(g);
        s.until(all + 0.07 * g, { pose: 'stand', heading: 0, sway: 3, seed: 0x7b58 + g });
        s.act(0.12, { pose: 'lay_heavy', phase: [1, 0.5], heading: 0 });
        const la = off(at, 0, gs[g].dx[0]), y = la[1] + 1.08;
        items.push({ name: props[0], show: [tl[g], s.now()], keys: [{ t: tl[g], X: la[0], Y: y, Z: R.kevZ(y) + 0.05, h: 0 }], part: [key, g] });
        s.act(0.12, { pose: 'lay_heavy', phase: [0.5, 0], heading: 0, props });
        s.walk(upEast(at[0] + (R.east - at[0]) * 0.4).slice(1), { speed: SP.ramp, pose: 'carry_heavy_walk', props });
        s.walk(onTop(g), { speed: SP.ramp, pose: 'carry_heavy_walk', props, zExact: true });
        tTop.push(s.now());
      });
    }
    // laid between the horns on the walk's outer half, a breath for all to see, then picked up and thrown on the pile
    const allLaid = Math.max(...tTop) + 0.45;
    const tToss0 = allLaid + 0.5;
    t.top[key] = [Math.min(...tTop), allLaid];
    const tossAt = [];
    gs.forEach((gr, g) => {
      const s = C[g], props = [gr.c.right, null];
      if (onRamp) {
        if (solo && !g) solo.near(tToss0 - 0.2);
        s.until(tToss0 + 0.1 * g - 0.18, { pose: 'carry_heavy', face: [224, 321.5], props, sway: 2, seed: 0x7b50 + g, zExact: true });
        s.act(0.18, { pose: 'toss_heavy', phase: [0, 0.55], face: [224, 321.5], props, zExact: true });
        tossAt.push(s.now());
        (s.thrown ||= []).push({ t: s.now(), at: s.cur.slice(), h: s.h, pose: 'toss_heavy', props: [props[0], null] });
        throwers.push(s);
        s.act(0.14, { pose: 'toss_heavy', phase: [0.55, 1], face: [224, 321.5], zExact: true });
        return;
      }
      s.act(0.06, { pose: 'carry_heavy', heading: 90, props, zExact: true });
      s.shift([LAY_X, s.cur[1], ZT], 0.04, { pose: 'carry_heavy_walk', heading: 90, props, zExact: true });
      s.act(0.15, { pose: 'lay_heavy', phase: [0, 0.5], heading: 90, props, zExact: true });
      const tl = s.now();
      s.act(0.12, { pose: 'lay_heavy', phase: [0.5, 1], heading: 90, zExact: true });
      const tToss = tToss0 + 0.1 * g;
      s.until(tToss - 0.42, { pose: 'stand', heading: 90, sway: 3, seed: 0x7b50 + g, zExact: true });
      s.act(0.12, { pose: 'lay_heavy', phase: [1, 0.5], heading: 90, zExact: true });
      const tPick = s.now();
      // the part's frame is its lead's: 1.08 amot before him at the floor (people HEAVY; lay_heavy at 0.5)
      const la = off(s.cur, 90, gr.dx[0]);
      items.push({ name: props[0], show: [tl, tPick], keys: [{ t: tl, X: la[0] + 1.08, Y: la[1], Z: ZT + 0.02, h: 90 }], part: [key, g] });
      s.act(0.12, { pose: 'lay_heavy', phase: [0.5, 0], heading: 90, props, zExact: true });
      s.act(0.07, { pose: 'carry_heavy', face: [224, 321.5], props, zExact: true });
      s.act(0.18, { pose: 'toss_heavy', phase: [0, 0.55], face: [224, 321.5], props, zExact: true });
      tossAt.push(s.now());
      (s.thrown ||= []).push({ t: s.now(), at: s.cur.slice(), h: s.h, pose: 'toss_heavy', props: [props[0], null] });
      throwers.push(s);
      s.act(0.14, { pose: 'toss_heavy', phase: [0.55, 1], face: [224, 321.5], zExact: true });
    });
    t.toss[key] = [Math.min(...tossAt), Math.max(...tossAt)];
    // the men: to their places at the take, hidden while the group carries, home after the toss
    let lastDown = -Infinity, nf = 0;
    gs.forEach((gr, g) => {
      const c = C[g], h0 = hT(g), tEnd = c.now();
      follow.push({ crew: a.crew, slots: gr.members.map((ci) => (a.c0 || 0) + ci), dx: gr.dx, script: c, t0: tw(g), t1: tEnd });
      gr.members.forEach((ci, m) => {
        nf++;
        const side = off(tp(g), h0, gr.dx[m]);
        let s = crewOf(a, ci);
        if (ci < 2) {
          // the flayers: kneeling at its back until each goes round its head to his take
          const way = [[a.spot[0] - 2.4, a.spot[1] - 4.0, Z], [laneX, a.spot[1] - 4.0, Z], [laneX, side[1], Z], side];
          const go = tw(g) - walkTo([s.cur, ...way], SPEED.slow) - 0.05;
          s.until(go, { pose: 'flay_kneel', face: a.spot, props: KNR, sway: 3, seed: 0x7b00 + ci });
          s.walk(way, { speed: SPEED.slow, props: KNR });
        } else {
          // out of the Gazit (a holder first back into it), by the north passage and down the lane east of the bull
          if (s) s.walk([[laneNear(s.cur[0]), s.cur[1], Z], [laneNear(s.cur[0]), NP + 2.2, Z], [200, NP + 2.2, Z], ...backN], { speed: SPEED.walk });
          const lx = laneX - 1.65;      // between the pillars and clear of the lambs' rows
          const approach = [...north, [200, NP, Z], [lx, NP, Z], [lx, a.spot[1] + 4.5, Z], [laneX, side[1], Z], side];
          // a group's men leave the Gazit one after another (≈ 2.5 m apart on the way), the later ones wait at the take
          const go = tw(g) - walkTo([gz.inside, ...approach], SPEED.walk) - 0.05 - 0.035 * m;
          if (s) {
            if (s.now() > go - 0.1) warn.push(`${key} carrier ${ci} late from holding ${(s.now() - go).toFixed(2)}`);
            s.hide(Math.max(go, s.now() + 0.05), gz.inside, 90);
          } else s = Script.from(go, gz.inside, 90, `${key}-c${ci}`);
          s.walk(approach, { speed: SPEED.walk });
          setCrew(a, ci, s);
        }
        s.until(tw(g), { pose: 'stand', heading: h0, props: ci < 2 ? KNR : null });
        s.hide(tEnd, off(c.cur, c.h, gr.dx[m]), c.h);
        if (m) s.act(0.04 * m, { pose: 'stand', heading: c.h, zExact: true });   // the partners go down after him, not abreast
        s.walk(exitTop(jit(0x7b60, 0.3, key, ci)), { speed: SPEED.walk });
        s.walk(home(R.west + 1.6 + jit(0x7b61, 0.3, key, ci)), { speed: SPEED.walk });
        lastDown = Math.max(lastDown, s.now());
      });
    });
    for (const s of C) warn.push(...s.warn);
    if (solo) solo.wait(Math.max(...tossAt) + 0.2);
    return { nf, lastDown };
  }

  for (const key of spec.procs) {
    const a = byKey[key];
    const carry = CARRY[a.kind];
    const n = carry.length;
    const isBull = a.kind === 'bull';
    // a bull's parts go by groups (bullFile above); the lamb's, the ram's: each carrier his own, two take points
    const { nf, lastDown: down0 } = isBull ? bullFile(a, carry, key) : (() => {
      // take points (two, alternating) and the row (Tamid 4:3: "they stood in a row with the limbs in their hands")
      const beside = [a.hook[0] - 2.6, a.hook[1] - 1.1, Z];
      const rowY = a.hook[1] - 3.45;
      const rowX0 = a.hook[0] + 0.4;
      const flesh = carry.map((c, i) => [c, i]).filter(([c]) => c.role === 'limb' || c.role === 'innards');
      const nf = flesh.length;
      const rowAt = (i) => [rowX0 - 1.2 * (nf - 1 - i), rowY, Z];     // the head of the file stands farthest west
      const fromRowToTop = [...toRamp(rowY), rampFootE(), ...upEast(R.east)];
      // the earliest the parts can be handed out, then pushed so the file reaches the top after eastFree
      const ready = a.flay0 + FLAY[a.kind];
      const PAIR = clipMin('reach_table'), RANK = nf > 6 ? [3, 2, 6, 4, 5, 0, 1] : [2, 1, 5, 3, 4, 0];
      // a man after the other at the hook, each once the place is free: who takes two parts, one after the other, needs it longer
      const OFF = RANK.map((r) => RANK.reduce((d, q, j) => d + (j < nf && q > 0 && q <= r ? (j > 1 && j < 5 ? 0.215 : 0.13) : 0), 0)), LAST = Math.max(...OFF.slice(0, nf));
      const takeDur = LAST + 0.52;
      const toTop = walkTo([rowAt(0), ...fromRowToTop], SP.file) + 0.2 + (onRamp ? RAMP_LAY : 0);
      let row0 = Math.max(ready, eastFree - takeDur - toTop + 0.2);
      // the parts come off in the order it is cut up (Tamid 4:2–3): the innards, the fore legs, the right leg (with the head,
      // which its winner has from the table), the breast and neck, the flanks, the tail part and left leg
      const tw = (i) => row0 + OFF[i];
      t.row[key] = row0;
      // the flayer until then; the carcass loses each part as it is taken
      const F = FLAY[a.kind];
      flayed(a.flayer0, a, F, tw(0) - 0.42);
      // the carriers: each takes his part in turn and goes to the row; then all go together
      const takes = [], first = [], second = [];
      flesh.forEach(([c, ci], i) => {
        let s = crewOf(a, ci);
        const tp = takeStand(a.hook, Z), props = [c.right, c.left], PZ = c.pose === 'carry' ? 'carry_walk' : 'carry_limbs_walk';
        const HIGH = i === 4 || i === 2, REACH = c.pose === 'carry' ? 'reach_table_limb' : HIGH ? 'reach_hook_limbs' : 'reach_table_limbs', two = i > 1 && i < 5, tp2 = takeStand(a.hook, Z, -1), side = walkMin(tp, [tp2], SPEED.slow), dt = 0.55 * PAIR + (two ? PAIR + side : 0);
        if (!s || ci > 0) {
          // out of the Gazit (or back from holding, which ends in the Gazit), by the north passage and the lane east
          // of the pillar
          if (s) s.walk([[laneNear(s.cur[0]), s.cur[1], Z], [laneNear(s.cur[0]), NP + 2.2, Z], [200, NP + 2.2, Z], ...backN], { speed: SPEED.walk });
          const laneX = a.hook[0] - 2;
          // (he waits his turn a few steps off, not at the shoulder of the man at the hook)
          const turn = [laneX, 384.6, Z], last = [[laneX, 382.6, Z], beside, tp], approach = [...north, [200, NP, Z], [laneX, NP, Z], turn], step = walkTo([turn, ...last], SPEED.walk);
          const go = tw(i) - dt - step - walkTo([gz.inside, ...approach], SPEED.walk) - 0.05;
          if (s) {
            if (s.now() > go - 0.1) warn.push(`${key} carrier ${ci} late from holding ${(s.now() - go).toFixed(2)}`);
            s.hide(Math.max(go, s.now() + 0.05), gz.inside, 90);
          } else s = Script.from(go, gz.inside, 90, `${key}-c${ci}`);
          s.walk(approach, { speed: SPEED.walk });
          s.until(tw(i) - dt - step - 0.004, { pose: 'stand', heading: 170 });
          s.walk(last, { speed: SPEED.walk });
          setCrew(a, ci, s);
        } else {
          // the flayer is its first carrier: his knife laid by, the head taken up from the table, then to the hook for the leg
          s.walk([[a.hook[0] + 0.9, a.hook[1] - 2.6, Z], a.table.knife], { speed: SPEED.slow, props: KNR });
          lies('knife', a.table.knife, a.table.z, atTable(s, KNR, null), row0 + 12);
          s.walk([a.table.head], { speed: SPEED.slow });
          a.head.show[1] = atTable(s, null, [c.right, null]);
          const w0 = [a.hook[0] - 0.6, a.hook[1] - 2.6, Z];
          s.walk([w0], { speed: SPEED.slow, pose: 'carry_walk', props: [c.right, null] });
          s.until(tw(i) - dt - walkTo([w0, beside, tp], SPEED.slow) - 0.004, { pose: 'carry', heading: 0, props: [c.right, null] });
          s.walk([beside, tp], { speed: SPEED.slow, pose: 'carry_walk', props: [c.right, null] });
        }
        const had = ci < 1 ? [c.right, null] : null;
        s.until(tw(i) - dt, { pose: had ? 'carry' : 'stand', heading: TAKE.h, props: had });
        if (two) {
          // the one part with the right hand, then the other with the left
          s.once(REACH.slice(0, -1), { phase: [0, 0.55], heading: TAKE.h });
          first[i] = s.now();
          s.once(REACH.slice(0, -1), { phase: [0.55, 1], heading: TAKE.h, props: [c.right, null] });
          s.walk([tp2], { speed: SPEED.slow, pose: 'carry_walk', props: [c.right, null] });
        }
        s.once(REACH, { phase: [0, 0.55], heading: TAKE.h, props: two ? [c.right, null] : had });
        second[i] = s.now();
        s.once(REACH, { phase: [0.55, 1], heading: TAKE.h, props });
        // off south to the row, behind those who stand in it
        s.walk([beside, [a.hook[0] - 2.6, rowY - 1.3, Z], [rowAt(i)[0], rowY - 1.3, Z], rowAt(i)], { speed: SPEED.slow, pose: PZ, props });
        takes.push(s);
      });
      // … and the hook without it from the moment a hand has it
      const cuts = { hang: a.flay0, head: a.tHead, hide: a.flay0 + 0.72 * F, forelegs: second[1], rleg: second[0], breast: first[3], rflank: first[4], neck: second[3], lflank: second[4], tail: first[2], lleg: second[2] };
      items.push(...hungItems(a.kind, a.hook, cuts));
      const rowEnd = row0 + LAST + 0.35;
      t.rowEnd[key] = rowEnd;
      // the file: head first, 0.02 min apart (≈ 1.3 m) to the ramp, up its east half, along the south and east walk
      const tTop = [];
      const file = flesh.map(([c, ci], i) => {
        void ci;
        const s = takes[i];
        const props = [c.right, c.left];
        const wp = c.pose === 'carry' ? 'carry_walk' : 'carry_limbs_walk';
        s.until(rowEnd + 0.03 * i, { pose: c.pose, heading: 270, props, sway: 3, seed: 0x7b20 + i });
        s.walk([...toRamp(rowY), rampFootE(jit(0x7b30, 0.3, key, i))], { speed: SP.file, pose: wp, props });
        if (onRamp) s.walk([[R.east, R.foot + 0.6, R.kevZ(R.foot + 0.6)], [R.east, layY(i), R.kevZ(layY(i))]], { speed: SP.ramp, pose: wp, props });
        return { s, props, wp };
      });
      if (onRamp) {
        // laid on the ramp before each man, a breath with all of them there, then taken up again, the highest first
        const tl0 = file.map(({ s, props }) => { s.once('reach_down', { phase: [0, 0.55], heading: 90, props }); const x = s.now(); s.once('reach_down', { phase: [0.55, 1], heading: 90 }); return x; });
        const all = Math.max(...tl0) + 0.5;
        t.lay = t.lay || {}; t.lay[key] = [Math.min(...tl0), all];
        file.forEach(({ s, props }, i) => {
          s.until(all + 0.05 * i, { pose: 'stand', heading: 90, sway: 4, seed: 0x7b48 + i });
          s.once('reach_down', { phase: [0, 0.55], heading: 90 });
          const names = props.filter(Boolean), tk = s.now();
          names.forEach((nm, j) => { const [X, y] = restOf(nm, s.cur, 90, 0, false, names.length > 1 ? (j ? -1 : 1) : 0).at;
            items.push({ name: nm, show: [tl0[i], tk], keys: [{ t: tl0[i], X, Y: y, Z: R.kevZ(y) + 0.02, h: 90 + jit(0x7b41, 5, key, i * 2 + j) }], part: [key, i] }); });
          s.once('reach_down', { phase: [0.55, 1], heading: 90, props });
        });
      }
      flesh.forEach(([c, ci], i) => {
        void c; void ci;
        const { s, props, wp } = file[i];
        if (onRamp) s.walk(upEast(R.east + jit(0x7b31, 0.25, key, i)).slice(1), { speed: SP.ramp, pose: wp, props });
        else s.walk(upEast(R.east + jit(0x7b31, 0.25, key, i)), { speed: SP.ramp, pose: wp, props });
        const slotY = wk.N - 1.6 - 1.12 * i;
        s.walk([[wk.E, wk.S, ZT], [wk.E - 0.2, slotY, ZT]], { speed: SP.ramp, pose: wp, props, zExact: true });
        tTop.push(s.now());
      });
      // laid between the horns (east of them, on the walk's outer half ⚙), a breath for all to see, salted, then thrown on
      // the great pile, the northernmost first, each going on round to the right and down the west half
      const allLaid = Math.max(...tTop) + 0.25;
      const tToss0 = allLaid + 0.45;
      t.top[key] = [Math.min(...tTop), allLaid];
      const tossAt = [];
      flesh.forEach(([c, ci], i) => {
        const s = takes[i];
        const slotY = wk.N - 1.6 - 1.12 * i;
        if (solo) {
          tossAt.push(solo.take(s, [c.right, c.left], c.pose, tToss0));
          s.act(0.08, { pose: 'stand', heading: 0, zExact: true, props: s.left || null });
          s.walk(exitTop(jit(0x7b60, 0.3, key, i)), { speed: SPEED.walk, props: s.left || null });
          s.walk(home(R.west + 1.6 + jit(0x7b61, 0.3, key, i)), { speed: SPEED.walk, props: s.left || null });
          return;
        }
        if (onRamp) {
          s.until(tToss0 - 0.3 + 0.07 * i, { pose: c.pose, face: [224, 321.5], props: [c.right, c.left], sway: 3, seed: 0x7b50 + i, zExact: true });
          s.once('toss', { face: [224, 321.5], props: [c.right, c.left], zExact: true });
          throwers.push(s);
          tossAt.push(s.now());
          const left = leftIn(c);
          s.act(0.08, { pose: 'stand', heading: 0, zExact: true, props: left });
          s.walk(exitTop(jit(0x7b60, 0.3, key, i)), { speed: SPEED.walk, props: left });
          s.walk(home(R.west + 1.6 + jit(0x7b61, 0.3, key, i)), { speed: SPEED.walk, props: left });
          return;
        }
        s.once('reach_down', { phase: [0, 0.55], heading: 90, props: [c.right, c.left], zExact: true });
        const tl = s.now();
        s.once('reach_down', { phase: [0.55, 1], heading: 90, zExact: true });
        const names = [c.right, c.left].filter(Boolean);
        const tToss = tToss0 + 0.07 * i;
        s.until(tToss - 0.2, { pose: 'stand', heading: 90, sway: 4, seed: 0x7b50 + i, zExact: true });
        s.once('reach_down', { phase: [0, 0.55], heading: 90, zExact: true });
        const tk = s.now();
        names.forEach((nm, j) => { const [X, Y] = restOf(nm, s.cur, 90, 0, false, names.length > 1 ? (j ? -1 : 1) : 0).at;
          items.push({ name: nm, show: [tl, tk], keys: [{ t: tl, X, Y, Z: ZT + 0.02, h: 90 + jit(0x7b40, 5, key, i * 2 + j) }], part: [key, i] }); });
        s.once('reach_down', { phase: [0.55, 1], heading: 90, props: [c.right, c.left], zExact: true });
        s.once('toss', { face: [224, 321.5], props: [c.right, c.left], zExact: true });
        throwers.push(s);
        tossAt.push(s.now());
        const left = leftIn(c);
        s.act(0.08, { pose: 'stand', heading: 0, zExact: true, props: left });
        s.walk(exitTop(jit(0x7b60, 0.3, key, i)), { speed: SPEED.walk, props: left });
        s.walk(home(R.west + 1.6 + jit(0x7b61, 0.3, key, i)), { speed: SPEED.walk, props: left });
      });
      t.toss[key] = [Math.min(...tossAt), Math.max(...tossAt)];
      return { nf, lastDown: Math.max(...takes.map((s) => s.now())) };
    })();
    let lastDown = down0;
    // the flour men: from the chavitin makers' chamber by Nikanor (as g6/musaf.js ⚙) behind the file, up the east half;
    // they wait at the south-east corner until the limbs are on the fire, then throw the flour on the pile
    const fl = carry.map((c, i) => [c, i]).filter(([c]) => c.role === 'flour');
    let tFlourEnd = t.toss[key][1];
    fl.forEach(([c, ci], j) => {
      const tArr = t.top[key][1] + 0.3 + 0.12 * j;
      const from = [251, 319.5 - 0.6 * j, 13.5];
      const pts = [[246, 319.5, 13.5], [240.5, 320 + 0.4 * j, Z], [P.way.eastLine, 301, Z], ...P.way.eastBend.slice(1), [231.2, Y_FILE + 0.3 * j, Z], rampFootE(0.4), ...upEast(R.east + 0.3), [wk.E - 1.6 - 1.1 * j, wk.S, ZT]];
      const s = Script.from(tArr - walkMin(from, pts, SPEED.carry) - 0.1, from, 270, `${key}-flour${j}`);
      s.walk(pts, { speed: SPEED.carry, pose: 'carry_walk', props: ['solet', null] });
      const yF = 318.4 + 2.2 * (fl.length - 1 - j);      // the first the farthest north: none passes another
      s.until(t.toss[key][1] + 0.25 + 0.1 * j, { pose: 'carry', heading: 0, props: ['solet', null], zExact: true });
      s.walk([[wk.E - 0.2, wk.S + 0.4, ZT], [wk.E - 0.2, yF, ZT]], { speed: SPEED.ramp, pose: 'carry_walk', props: ['solet', null], zExact: true });
      if (solo) solo.take(s, ['solet', null], 'carry', s.now());
      else {
        s.act(0.08, { pose: 'carry', heading: 270, props: ['solet', null], zExact: true });
        s.once('toss', { heading: 270, props: ['solet', null], zExact: true });
        throwers.push(s);
        s.left = leftIn({ right: 'solet' });
      }
      tFlourEnd = Math.max(tFlourEnd, s.now());
      s.act(0.08, { pose: 'stand', heading: 0, zExact: true, props: s.left || null });
      s.walk(exitTop(0.2 * j), { speed: SPEED.walk, props: s.left || null });
      lastDown = Math.max(lastDown, s.now());
      s.walk(home(R.west + 1.6 + 0.2 * j), { speed: SPEED.walk, props: s.left || null });
      setCrew(a, ci, s);
    });
    // the east walk is free when the last flour man has turned the NE corner
    eastFree = tFlourEnd + 0.6;
    // the wine: up the west half to the silver cups at the SW horn and poured, one after another; the last bull's last
    // jug is left on the lower ramp for the song's pourer (libation-song)
    const wn = carry.map((c, i) => [c, i]).filter(([c]) => c.role === 'wine');
    wn.forEach(([c, ci], j) => {
      const last = spec.wine !== false && key === lastProc && j === wn.length - 1;
      const from = [251, 320.4 + 0.5 * j, 13.5];
      const wait = [R.west - 1.6 - 1.1 * j, R.foot - 2.6, Z];
      const pts = [[246, 320.4, 13.5], [240.5, 320.8, Z], [P.way.eastLine - 0.4, 301, Z], ...P.way.eastBend.slice(1), [231.2, Y_WINE + 0.3 * j, Z], [R.west + 2, Y_WINE, Z], wait];
      // the west half's west lane, while the file's men come down its east lane (8 amot to a half; Zevachim 6:3 ⚙)
      // (a bull's many men first past the SW horn, where he will stand and pour)
      const tUp = Math.max(isBull && !solo ? tFlourEnd : t.top[key][0] + 0.2, swFree) + 0.05;
      const s = Script.from(tUp - walkMin(from, pts, SPEED.carry) - 0.8 - 0.2 * j, from, 270, `${key}-wine${j}`);
      s.walk(pts, { speed: SPEED.carry, pose: 'carry_walk', props: ['wine_jug', null] });
      setCrew(a, ci, s);
      if (last) {
        // as the tamid's ninth: laid on the lower half of the ramp, its west side (Tamid 4:3), then back in ⚙
        const y = R.halfY - 4.2;
        const px = (R.box.min[0] + R.mid) / 2 + 0.7, q = restOf('wine_jug', [px, y, 0], 270).at, at = [q[0], q[1], R.kevZ(q[1]) + 0.02];
        s.until(tUp, { pose: 'carry', heading: 0, props: ['wine_jug', null] });
        s.walk([[px, R.foot + 0.4, R.kevZ(R.foot + 0.4)], [px, y, R.kevZ(y)]], { speed: SPEED.ramp, pose: 'carry_walk', props: ['wine_jug', null] });
        s.once('reach_down', { phase: [0, 0.55], heading: 270, props: ['wine_jug', null] });
        const tl = s.now();
        s.once('reach_down', { phase: [0.55, 1], heading: 270 });
        s.walk([[at[0] + 1.1, R.foot - 0.4, Z], ...home(at[0] + 1.1)], { speed: SPEED.walk });
        const item = { name: 'wine_jug', show: [tl, NaN], keys: [{ t: tl, X: at[0], Y: at[1], Z: at[2], h: 90 }], wine: true };
        items.push(item);
        t.wineLaid = tl;
        t.wineAt = at;
        return;
      }
      const start = Math.max(tUp, swFree);
      s.until(start, { pose: 'carry', heading: 0, props: ['wine_jug', null] });
      const upW = [...upWest(R.west - 1.7), [wk.W + (solo ? 3.4 : 1.6), wk.S + 0.5, ZT], solo ? [wk.W + 2.67, wk.S + 0.3, ZT] : swAt];
      s.walk(upW, { speed: SPEED.ramp, pose: 'carry_walk', props: ['wine_jug', null] });
      if (solo) t.pour.push(solo.wine(s, tFlourEnd));
      else {
        s.act(0.1, { pose: 'carry', heading: 180, props: ['wine_jug', null], zExact: true });
        t.pour.push(s.now() + 4 / 60);
        // bent over the wine's cup (as the tamid's: g3/song.js bendAndPour) ⚙ seconds
        [[2.2, 0, 0.3], [1.8, 0.3, 0.5], [1.4, 0.5, 0.62], [2, 0.62, 1]].forEach(([d, a0, b0], q) => s.act(d / 60, { pose: 'pour_low', phase: [a0, b0], heading: 180, zExact: true, ...(q ? {} : { props: [landing('wine_jug:wine/0.9>0', ...cup), null] }) }));
        s.act(0.05, { pose: 'stand', heading: 180, props: ['wine_jug:none', null], zExact: true });
      }
      const JUG = [solo ? 'wine_jug' : 'wine_jug:none', null];
      // back on his heels (Zevachim 6:3): the way he came, facing the altar ⚙ — walked
      s.walk([...upW].reverse().slice(1), { speed: SPEED.ramp, props: JUG });
      swFree = s.now() + 0.05;
      s.walk([[R.west - 1.7, R.foot - 1.2, Z], ...home(R.west - 1.7)], { speed: SPEED.walk, props: JUG });
    });
    procs.push({ key, kind: a.kind, n, flesh: nf, flour: fl.length, wine: wn.length, row: t.row[key], rowEnd: t.rowEnd[key], top: t.top[key], toss: t.toss[key], eastFree, lay: t.lay?.[key] });
  }

  // ---------------------------------------------------------------------------------------------- the goat's fats
  if (byKey.goat) {
    const a = byKey.goat;
    const s = a.flayer0;
    const F = FLAY.goat;
    items.push(...hungItems('goat', a.hook, { hang: a.flay0, head: a.flay0 + 0.3 * F, hide: a.flay0 + 0.72 * F, lleg: NaN }));
    a.dressed = items[items.length - 1];
    flayed(s, a, F, a.flay0 + F * 0.8);
    a.head.show[1] = Number.isFinite(until) ? until : s.now() + 8;
    // the fats up after the olot's limbs (Zevachim 10:2), by the same way; the meat stays on the hook to be eaten
    const pts = [[a.hook[0] + 1.0, a.hook[1] - 2.6, Z], [a.hook[0] + 1.0, 377.6, Z], [P.apronX, 377.6, Z], ...toRamp(377.6).slice(1), rampFootE(), ...upEast(R.east), [wk.E, wk.S, ZT], [wk.E - 0.2, 320.5, ZT]];
    const go = Math.max(eastFree, s.now() + 0.3);
    const tAt = go + walkMin(s.cur, pts, SPEED.carry);
    // its fats drawn out and laid in their basin on the table, his knife beside them, until then ⚙
    s.until(s.now() + 0.6, { pose: 'flay', heading: AT_FLAY.h, props: KNR });
    s.walk([[a.hook[0] + 0.9, a.hook[1] - 2.6, Z], a.table.knife], { speed: SPEED.slow, props: KNR });
    const uK = atTable(s, KNR, null), EI = ['eimurim_goat', null];
    lies('knife', a.table.knife, a.table.z, uK, Number.isFinite(until) ? until : uK + 20);
    s.walk([[a.hook[0] + 0.9, a.hook[1] - 2.6, Z], a.hookStand], { speed: SPEED.slow });
    s.once('reach_table_limb', { phase: [0, 0.55], heading: AT_FLAY.h });
    s.once('reach_table_limb', { phase: [0.55, 1], heading: AT_FLAY.h, props: EI });
    s.until(go, { pose: 'carry', heading: 180, props: EI, sway: 4, seed: 0x7a91 });
    s.walkBy(tAt, pts, { pose: 'carry_walk', props: ['eimurim_goat', null], zExact: false });
    if (solo) t.goatFats = solo.take(s, ['eimurim_goat', null], 'carry', s.now());
    else {
      s.act(0.1, { pose: 'carry', heading: 270, props: ['eimurim_goat', null], zExact: true });
      s.once('toss', { heading: 270, props: ['eimurim_goat', null], zExact: true });
      t.goatFats = s.thrown[s.thrown.length - 1].t;
      throwers.push(s);
      s.left = leftIn({ right: 'eimurim_goat' });
    }
    s.act(0.08, { pose: 'stand', heading: 0, zExact: true, props: s.left || null });
    s.walk(exitTop(0), { speed: SPEED.walk, props: s.left || null });
    s.walk(home(R.west + 1.6), { speed: SPEED.walk, props: s.left || null });
    a.dressed.show[1] = Number.isFinite(until) ? until : s.now() + 8;
    eastFree = Math.max(eastFree, t.goatFats + 0.6);
  }

  // ---------------------------------------------------------------------------------------------- the song's wine
  // libation-song's pourer takes the jug from the ramp (its musaf session: wine.pick) at the song's window
  const songW = win.song || [eastFree + 1, eastFree + 13];
  t.pickW = Math.max(songW[0] + 0.5, (t.pour.length ? Math.max(...t.pour) : 0) + 1.0, eastFree + 0.4);
  if (spec.wine !== false && t.pickW > songW[0] + 3) warn.push(`song's wine late ${(t.pickW - songW[0]).toFixed(1)}`);
  t.tPour = t.pickW + 0.9;
  if (spec.wine === false) { t.pickW = NaN; t.tPour = NaN; }
  for (const it of items) if (it.wine) it.show[1] = t.pickW;
  if (win.limbs && spec.wine !== false && eastFree > win.limbs[1] + 0.5) warn.push(`limbs run past their window ${(eastFree - win.limbs[1]).toFixed(1)}`);

  // the animals' scripts into their pools
  for (const a of AN) {
    animals[a.pool][a.slot] = animalScript[a.key];
    if (a.kind === 'bull') a.lead[1] = a.bind + 0.1;
  }
  // every slot of every crew has a script
  for (const [k, list] of Object.entries(scripts)) list.forEach((s, i) => { if (!s) warn.push(`${k}[${i}] has no script`); });
  for (const list of [...Object.values(scripts), ...Object.values(animals)]) for (const s of list) if (s) warn.push(...s.warn);

  // wrap for the cyclic clock
  for (const it of items) { it.show = it.show.map((x) => wrap(Number.isFinite(x) ? x : (win.limbs?.[1] ?? M0 + 50))); it.keys = it.keys.map((k) => ({ ...k, t: wrap(k.t) })); }
  return {
    M0, win, scripts, animals, items, warn, t, procs, AN, end: eastFree, throwers,
    // a bull's groups: the centre's Script and the men placed across it while they carry (rosh-chodesh-musaf.js)
    follow: follow.map((f) => ({ ...f, t0: wrap(f.t0), t1: wrap(f.t1) })),
    leads: leads.map(([a0, b0, pool, slot, crew, cs]) => [wrap(a0), wrap(Number.isFinite(b0) ? b0 : a0 + 1), pool, slot, crew, cs]),
    wine: { at: t.wineAt, laid: t.wineLaid, pick: t.pickW },
    at: { gate: KB.inside, rings: [221, 359.5, Z], hooks: [217, 381.0, Z], ramp: [217, 290, 20], walk: [wk.E, 321.5, ZT], sw: swAt, ne, swC, horns: [231.5, 307, 22], duchan: [243, 330.5, 16] },
  };
}

/** a led animal walking behind its leader: the leader's points with the last one drawn back `back` amot */
function behind(pts, back = 1.6) {
  const n = pts.length;
  const a = pts[n - 2], b = pts[n - 1];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [...pts.slice(0, n - 1), [b[0] - ((b[0] - a[0]) / L) * back, b[1] - ((b[1] - a[1]) / L) * back, b[2]]];
}
const wrap = (t) => ((t % 1440) + 1440) % 1440;
