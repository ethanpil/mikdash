// The gates (report Part VIII §28 rows 5 and 13). Events served (choreo 'gates-opening'):
//   dishun-men    the two men of the inner clearing go ahead with the Teni, the Kuz and two keys; one opens the north
//                 wicket of the great gate and they pass through the ta into the Heichal (Tamid 3:6–7).
//   gates-blasts  three blasts on the silver trumpets for the opening of the gates (Sukkah 5:5; Bamidbar 10:8) — the
//                 gates of the Mount and of the Azarah swing open with them.
//   great-gate    the great gate of the Heichal opened from within; the slaughterer waits for its sound, heard as far
//                 as Yericho (Tamid 3:7–8).
//   nivreshet     Helena's golden lamp flashes at sunrise — the time to read the Shema (Yoma 37b).
// The closing: the schedule's 'locking-up' (Middot 1:9; Shekalim 5:1 — Ben Gever over the locking of the gates).
//
// Door amounts are a pure function of t ALL DAY (always: true): a jump to any hour shows every door right — shut from
// the locking until the opening, open in between, mid-swing during either. The order within each window and every
// minute offset are reconstruction; with no data the module runs on its own fixtures. Headline cues sit CUE_LEAD after
// their event's start (lib/cue.js), so the UI's jump-to-event plays through them.
import { within, since, span, wrap, clamp } from '../lib/core.js';
import { navRoute, straightRoute, headingTo } from '../lib/path.js';
import { doorAmount } from '../lib/world.js';
import { cueAt, crossed, CUE_LEAD } from '../lib/cue.js';
import { m2w } from '../../core/units.js';
import { stagedRetime } from '../lib/watch.js';
import { gates as inspectHooks } from './describe/dawn.js';
import { OPEN_ALL_NIGHT, COURT_SHUT } from '../../data/schedule-festivals.js';
import { leafShift, leavesOf, openTwo, shutTwo, openRound, shutRound, lockStep, ringPhase } from '../lib/leaf.js';
import { Bench, atHand } from './g4/bench.js';
import { addChamberPeople } from '../../people/chamber.js';

const SEED = 0x6761;
// the gates of the Mount that open each day — not Tadi: "טָדִי מִן הַצָּפוֹן, לֹא הָיָה מְשַׁמֵּשׁ כְּלוּם" (Middot 1:3; source-gaps #8),
// shut by day as by night (R. Eliezer ben Yaakov has the kohen who had an emission leave by it, Middot 1:9 — not staged)
const MOUNT = ['mount.gate.shushan', 'mount.gate.chuldah-e', 'mount.gate.chuldah-w', 'mount.gate.kiponus'];
// the seven gates of the Azarah (Middot 1:4)
const COURT = ['azarah.gate.nikanor', 'azarah.gate.mayim', 'azarah.gate.bechorot', 'azarah.gate.delek', 'azarah.gate.korban', 'azarah.gate.nitzotz', 'azarah.gate.moked'];
const GREAT = 'heichal.gate.great', WICKET = 'heichal.gate.wicket-n', TA_DOOR = 'heichal.ta.door-ne';
// Nothing opens by itself (lib/leaf.js): a man at a leaf's ring swings it, leaf after leaf. The Levite of each gate of the Mount and of
// the southern gates and Nikanor (night-watch.js); a kohen with the keys, from within, the three northern gates of the Azarah — as at
// night "the kohen locks from within and a Levite sleeps outside" (Middot 1:9): opened here (northKohen), shut by the locking kohen of
// g1/plan.js; the great gate by one of the two clearing men (Tamid 3:7), and in the evening by a kohen who leaves by the wicket ⚙.
const NORTH = ['azarah.gate.nitzotz', 'azarah.gate.korban', 'azarah.gate.moked'];
const KEEPER = { 'mount.gate.shushan': 'gate-shushan', 'mount.gate.chuldah-e': 'gate-chuldah-e', 'mount.gate.chuldah-w': 'gate-chuldah-w', 'mount.gate.kiponus': 'gate-kiponus',
  'azarah.gate.nikanor': 'gate-nikanor', 'azarah.gate.mayim': 'gate-mayim', 'azarah.gate.bechorot': 'gate-bechorot', 'azarah.gate.delek': 'gate-delek' };
const NORTH_CLOSE = { 'azarah.gate.nitzotz': 0.14, 'azarah.gate.korban': 0.34, 'azarah.gate.moked': 0.41 };   // of the locking window ⚙
const SWING = { mount: 0.6, court: 0.45, great: 0.2, wicket: 0.25 };  // minutes per swing where a builder gives no leaves to take hold of
const STAGGER = { mount: 0.15, court: 0.12 };                          // minutes between gates ⚙
// fractions of the locking window ⚙: the Levites of the night watch shut the Azarah's and the Mount's gates when they are
// at their posts (from tzeit, the watch's start: Rambam KhM 3:2 "שׁוֹעֲרִין לִפְתֹּחַ שַׁעֲרֵי הַמִּקְדָּשׁ וּלְהָגִיף דַּלְתוֹתָיו";
// source-gaps #1) — the great gate first, from within
const CLOSE_AT = { great: 0.0, court: [0.79, 0.02], mount: [0.87, 0.03] };
const WALK = 1.2;                    // m/s — the clearing men
const AHEAD = 1.5;                   // min: they reach the wicket this long before the great gate opens (Tamid 3:7) ⚙
const AT_WICKET = 0.45;              // min at the wicket: the key into the lock at arm's length ⚙
const CAPTION_RANGE = 260;           // m — the blasts and the great gate carry over the whole Mount (Tamid 3:8)
const NIV_LAG = 25;                  // min after nivreshet.t1 the flash may still first be seen (it needs the sun
                                     // clear of Har HaMishchah as seen from the Ulam — docs/decisions/build-heichal.md)
const GLINT_MIN = 0.75;              // heichal.nivreshet glint(sunDir, eye): ≥ this — a facet mirrors the sun to the eye

export const FIXTURES = [
  {
    id: 'gates-opening',
    title: { en: 'The gates are opened', he: 'פתיחת השערים' },
    when: { start: { at: 'sunrise', offset: -15 }, end: { at: 'sunrise', offset: -1 } },
    timing: { confidence: 'ordering', note: 'Three blasts at the opening of the gates (Sukkah 5:5); the slaughter waits for the sound of the great gate (Tamid 3:7). Minutes are reconstruction.' },
    zone: 'nikanor',
    pos: { el: 'azarah.gate.nikanor', f: [0.5, 0.5, 0] },
    summary: 'The gates swing open; three blasts on the silver trumpets; the great gate of the Heichal is opened from within.',
    sources: ['Sukkah 5:5', 'Tamid 3:6–8'],
    sounds: ['trumpet-set', 'great-gate-open', 'gate-boom'],
    choreo: 'gates-opening',
    importance: 3,
    layer: 'ritual',
    fixture: true,
  },
  {
    id: 'gates-closing',
    title: { en: 'The gates are locked for the night', he: 'נעילת השערים' },
    when: { start: { at: 'tzeit', offset: -15 }, end: { at: 'tzeit', offset: 5 } },
    timing: { confidence: 'reconstruction', note: 'Middot 1:9 "when the time of locking came"; minutes are reconstruction.' },
    zone: 'beit-hamoked',
    pos: { el: 'azarah.moked.keys-slab', f: [0.5, 0.5, 1] },
    summary: 'The gates are shut and locked; the keys go back under the marble slab in Beit HaMoked.',
    sources: ['Middot 1:9', 'Shekalim 5:1'],
    sounds: ['gate-boom', 'keys'],
    choreo: 'gates-closing',
    importance: 1,
    layer: 'ritual',
    fixture: true,
  },
];

export default {
  id: 'gates-opening',
  // inspect hooks (console-design §6.2): who each figure is and what it is doing; no behaviour change
  describe: inspectHooks.describe,
  locate: inspectHooks.locate,
  aliases: ['gates-closing'],
  always: true,
  importance: 2,
  fixtures: FIXTURES,

  init(ctx, events, sim) {
    const doors = [];
    const add = (id, kind, k) => {
      const h = sim.door(id);
      if (!h.exists) return;
      const b = ctx.elOpt(id)?.box;
      const centre = b ? [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, b.min[2]] : null;
      doors.push({ id, kind, k, h, centre, pos: centre && [centre[0], centre[1], centre[2] + 4], tOpen: NaN, tClose: NaN });
    };
    MOUNT.forEach((id, k) => add(id, 'mount', k));
    COURT.forEach((id, k) => add(id, 'court', k));
    add(GREAT, 'great', 0);
    add(WICKET, 'wicket', 0);
    add(TA_DOOR, 'ta', 0);
    sim.setBounds([0, 0, -30], [505, 505, 60]);
    const nik = ctx.elOpt('azarah.gate.nikanor')?.box, gg = ctx.elOpt(GREAT)?.box;
    const nv = ctx.elOpt('heichal.ulam.nivreshet')?.box;
    const pts = clearingWay(ctx, sim);
    const state = {
      doors,
      trumpeters: sim.pool({ name: 'trumpeters', role: 'kohen', count: 2, seed: SEED + 2, importance: 2, prop: 'trumpet' }),
      clearing: sim.pool({ name: 'clearing-men', role: 'kohen', count: 2, seed: SEED + 3, importance: 2, scale: 1 }),
      opener: sim.pool({ name: 'great-gate-opener', role: 'kohen', count: 1, seed: SEED + 3, importance: 2, scale: 1 }),
      closer: sim.pool({ name: 'great-gate-closer', role: 'kohen', count: 1, seed: SEED + 5, importance: 2, scale: 1 }),
      north: sim.pool({ name: 'north-gates', role: 'kohen', count: 1, seed: SEED + 7, importance: 2, scale: 1 }),
      bench: new Bench(SEED),
      house: houseGates(ctx, doors, gg),
      // the trumpeters at the west end of Nikanor's passage, clear of the swinging leaves, facing the Mount ⚙
      blastAt: nik ? [nik.min[0] + 0.8, (nik.min[1] + nik.max[1]) / 2, nik.min[2]] : null,
      openerAt: gg ? [gg.min[0] - 4, (gg.min[1] + gg.max[1]) / 2, gg.min[2]] : null,
      // the clearing men's way: authored waypoints; their timeline uses its straight length (nav-independent), nav
      // only reshapes the line between the points once it is ready
      way: pts,
      walk: pts ? straightRoute(pts) : null,
      nominal: pts ? nominalOf(pts) : null,
      walkVer: null, walkBusy: false,
      niv: nv ? { world: m2w((nv.min[0] + nv.max[0]) / 2, (nv.min[1] + nv.max[1]) / 2, (nv.min[2] + nv.max[2]) / 2), node: ctx.movables?.get?.('heichal.nivreshet') || null } : null,
      nivPrev: false,
      plan: null, planGen: -1,
      fmt: (m) => ctx.time?.format?.(m) ?? '--',
      tmp: {}, tmp2: {},
    };
    if (pts) buildWalk(ctx, state);
    // the clearing men's row is listed until they are through the wicket into the ta (P.tGone), not the data's window:
    // its last half minute showed no one (gate-sim-data). The staging reads the data's window (tPlan).
    state.rt = stagedRetime(sim, ['dishun-men'], () => (state.plan && state.planGen === sim.generation && state.planDate === ctx.time?.dateString ? { 'dishun-men': state.plan.tGone - 0.35 } : null));
    return state;
  },

  update(ctx, state, t, dt, sim) {
    if (state.way && !state.walkBusy && (state.walkVer !== (ctx.physics?.version ?? 0) || (state.walk?.source.startsWith('straight') && ctx.nav?.isReady))) buildWalk(ctx, state);
    const P = plan(ctx, sim, state);
    if (!P) return;
    addChamberPeople(ctx);
    for (let i = 0; i < state.doors.length; i++) {
      const d = state.doors[i];
      const L = d.leaves;
      if (L) {
        for (let k = 0; k < L.n; k++) d.h.setLeaf(k, festivalAmount(d, P, t, L.amount(k, t)));
      } else if (d.kind === 'great') {
        const sw = SWING.great;
        d.h.setGroup('inner', doorAmount(t, d.tOpen, wrap(d.tClose + sw), sw));
        d.h.setGroup('outer', doorAmount(t, wrap(d.tOpen + sw), d.tClose, sw));
      } else d.h.set(festivalAmount(d, P, t, doorAmount(t, d.tOpen, d.tClose, SWING[d.kind])));
      doorCues(ctx, state, sim, d);
    }
    trumpeters(ctx, state, sim, t, P);
    clearingMen(ctx, state, sim, t, P);
    greatGateMen(ctx, state, sim, t, P);
    northKohen(ctx, state, sim, t, P);
    state.bench.update(ctx, t);
    nivreshet(ctx, state, sim, t, P);
  },

  dispose(ctx, state) { state.bench.dispose(); },

  debug(s) {
    const P = s.plan, f = s.fmt;
    const open = s.doors.filter((d) => d.h.amount > 0.5).length;
    return P ? `doors ${open}/${s.doors.length} open · blasts ${f(P.blast)} · great ${f(P.great)} · clearing ${f(P.tStart)}→wicket ${f(P.tArrive)} · locking ${f(P.close[0])}+${P.close[1].toFixed(0)} · walk ${s.walk?.source ?? 'pending'}` : 'no plan';
  },
};

/**
 * The clearing men's way (Tamid 3:6–7): out of Lishkat HaGazit (the second lottery's view spot) along the north side
 * of the Ulam, up the Ulam steps from their north end, along the Ulam to the north wicket, then straight through it
 * into the ta. Waypoints from the site's boxes (the nav path, simplified) ⚙.
 */
function clearingWay(ctx, sim) {
  const wk = ctx.elOpt(WICKET)?.box;
  if (!wk) return null;
  const st = ctx.elOpt('altar.ulam-steps')?.box, ul = ctx.elOpt('heichal.ulam')?.box;
  const gz = sim.event('second-lottery')?.view?.at || [86, 376, 16];
  const Y = (wk.min[1] + wk.max[1]) / 2;
  const pts = [{ X: gz[0], Y: gz[1], Z: gz[2] ?? 16 }];
  if (st && ul) {
    pts.push({ X: st.min[0] - 1, Y: ul.max[1] + 6.5, Z: st.min[2] });
    pts.push({ X: st.max[0] - 0.5, Y: st.max[1], Z: st.min[2] });
    pts.push({ X: st.max[0] - 1.5, Y: st.max[1] - 2.5, Z: st.min[2] + 0.5 });
    pts.push({ X: ul.max[0] - 1.6, Y: st.max[1] - 1.4, Z: st.max[2] });
  }
  pts.push({ X: wk.max[0] + 1.2, Y, Z: wk.min[2], straight: true }, { X: wk.min[0] + 1, Y, Z: wk.min[2] });
  return pts;
}

/** straight lengths (m): to the wicket's front, and through it */
function nominalOf(pts) {
  const r = straightRoute(pts);
  const n = pts.length;
  return { approach: r.at[n - 2], inside: r.at[n - 1] - r.at[n - 2] };
}

function buildWalk(ctx, state) {
  state.walkBusy = true;
  const ver = ctx.physics?.version ?? 0;
  navRoute(ctx, state.way).then((r) => { state.walk = r; state.walkVer = ver; })
    .catch((e) => { state.walkVer = ver; console.error('[sim:gates] walk failed', e); })
    .finally(() => { state.walkBusy = false; });
}

// ------------------------------------------------------------------------------------------------ the plan

/** the day's moments from the schedule (by event id), fixtures, or fallbacks on the zmanim — once per date */
function plan(ctx, sim, state) {
  if (state.plan && state.planGen === sim.generation) return state.plan;
  const B = baseTimes(ctx, sim);
  if (!B) return null;
  const { blast, close, great, greatEnd, blastsEv } = B;
  const z = ctx.time?.zmanim;
  const ev = (id) => { const e = sim.event(id); return e && Number.isFinite(e.t0) ? e : null; };
  const gen = sim.eventsOf('gates-opening').find((e) => e.id === 'gates-opening' && Number.isFinite(e.t0));
  const sunrise = z?.sunrise;
  const dishunEv = ev('dishun-men'), nivEv = ev('nivreshet');
  const dishun = dishunEv ? (dishunEv.tPlan ? [dishunEv.tPlan[0], dishunEv.tPlan[1]] : [dishunEv.t0, dishunEv.t1]) : gen ? [gen.t0, wrap(gen.t0 + 0.6 * (span(gen.t0, gen.t1) || 1))] : [wrap(great - 10), great];
  const niv = nivEv ? [wrap(nivEv.t0 + CUE_LEAD), wrap(nivEv.t1 + NIV_LAG)] : (gen && Number.isFinite(sunrise) ? [wrap(sunrise + CUE_LEAD), wrap(sunrise + 30)] : null);
  // the clearing men: one continuous walk — they reach the wicket AHEAD before the great gate opens; before that they
  // stand ready at the Gazit with their vessels from the start of their event
  const N = state.nominal;
  const HW = state.house?.wicketIn, wickAt = HW ? leavesOf(HW, 5)[1] + 0.03 : AT_WICKET;      // the wicket open: his fellow follows him
  const walkMin = N ? N.approach / WALK / 60 : 1, inMin = N ? N.inside / WALK / 60 : 0.05;
  const tArrive = wrap(great - AHEAD), tStart = wrap(tArrive - walkMin), tGone = wrap(tArrive + (HW ? HW.len : AT_WICKET + inMin));
  const tReady = within(tStart, dishun[0], tGone) ? dishun[0] : tStart;
  const P = {
    blast, blastEnd: blastsEv ? blastsEv.t1 : wrap(blast + 2), great, greatEnd, dishun, tReady, tStart, tArrive, tGone, walkMin, inMin,
    wicket: wrap(tArrive + 0.25), wickAt, niv, close,
    // on the eve of Pesach the court's gates are shut on each group (Pesachim 5:5)
    shuts: Object.entries(COURT_SHUT).map(([id, [a, b]]) => { const e = ev(id); return e && [wrap(e.t0 + a), wrap(e.t0 + b)]; }).filter(Boolean),
    keyBlasts: `blasts:${Math.round(blast * 10)}`, keyNiv: niv ? `nivreshet:${Math.round(niv[0])}` : '',
  };
  // the men at the leaves, and each leaf as far open as its man has it (lib/leaf.js)
  const KS = keeperShifts(ctx), NS = northShift(ctx), HS = state.house;
  const at = (S, k, t, first) => ({ S, k, t0: wrap(t - (first ? leavesOf(S, k)[0] : 0)) });
  P.kuzIn = span(tArrive, wrap(B.greatEv0 - 0.22));
  P.north = NS && { S: NS.open, t0: northStart(NS, B), z: 16 };
  if (HS) {
    P.wicketIn = { S: HS.wicketIn, t0: tArrive };
    P.greatIn = { S: HS.open, t0: wrap(great - HS.open.leaf0) };
    const g0 = wrap(close[0] + CLOSE_AT.great * close[1] - HS.shut.leaf0);
    P.greatOut = { S: HS.shut, t0: g0, walk: wrap(g0 - walkMin), end: wrap(g0 + HS.shut.len) };
    const h = (n) => wrap(P.greatIn.t0 + n), S = HS.open;
    state.bench.reset();
    state.bench.place(HS.teni).lie('teni', HS.teni[0], HS.teni[1], HS.teni[2], HS.teniH, h(S.endOf('reach_down', 0)), h(S.endOf('reach_down', 2)));
  }
  const pair = (n, o, c) => {
    const gap = span(o.t0, c.t0), end = (q) => wrap(q.t0 + Math.max(...q.S.segs.filter((g) => g.kind === 'leaf' && g.i >= q.k && g.i < q.k + n).map((g) => g.t1)) / 60);
    return { n, amount: (k, t) => { const a = since(t, o.t0); return a < gap ? o.S.amount(o.k + k, a) : c.S.amount(c.k + k, a - gap); }, openEnd: end(o), shutEnd: end(c), first: wrap(o.t0 + Math.min(...o.S.segs.filter((g) => g.kind === 'leaf' && g.i >= o.k && g.i < o.k + n).map((g) => g.t0)) / 60) };
  };
  // per door: its times and cue keys, computed once here (no per-frame strings)
  const [c0, cLen] = close;
  for (const d of state.doors) {
    d.openEve = staysOpen(ctx, d.id, 'evening'); d.openNight = staysOpen(ctx, d.id, 'night');
    d.leaves = null;
    if (d.kind === 'mount' || d.kind === 'court') {
      const T = doorTimes(B, d.kind, d.k, d.id, NS); d.tOpen = T[0]; d.tClose = T[1]; d.tShutCue = wrap(d.tClose + SWING[d.kind]);
      const n = NORTH.indexOf(d.id), K = KS[d.id];
      if (n >= 0 && NS) d.leaves = pair(2, at(NS.open, 2 * n, d.tOpen, true), at(NS.shut[n], 2 * n, d.tClose, true));
      else if (K) d.leaves = pair(2, at(K.open, 0, d.tOpen, true), at(K.shut, 0, d.tClose, true));
      if (d.leaves) d.tShutCue = d.leaves.shutEnd; d.keyOpen = `open:${d.id}:${Math.round(d.tOpen * 10)}`; d.keyShut = `shut:${d.id}:${Math.round(d.tClose * 10)}`; continue;
    }
    // (its great sound is the outer pair's, the one that is seen from the court: its first leaf's first movement)
    if (d.kind === 'great') { d.tOpen = d.tHeard = great; d.tClose = wrap(c0 + CLOSE_AT.great * cLen); d.tShutCue = wrap(d.tClose + 2 * SWING.great); if (HS) { d.leaves = pair(4, { ...P.greatIn, k: 0 }, { ...P.greatOut, k: 0 }); d.tShutCue = d.leaves.shutEnd; for (let u = 0; u < 4; u += 0.01) if (d.leaves.amount(0, wrap(great + u)) > 1e-3) { d.tHeard = wrap(great + u); break; } } }
    else if (d.kind === 'wicket') { d.tOpen = P.wicket; d.tClose = wrap(c0 + CLOSE_AT.great * cLen + 2 * SWING.great + 0.2); d.tKeysCue = wrap(d.tOpen - 0.15); if (HS) { d.leaves = pair(1, { ...P.wicketIn, k: 5 }, { ...P.greatOut, k: 5 }); d.tOpen = d.leaves.first; d.tKeysCue = wrap(tArrive + 0.02); } }
    else if (d.kind === 'ta') { d.tOpen = P.wicket; d.tClose = wrap(c0); d.tShutCue = NaN; if (HS) d.leaves = pair(1, { ...P.wicketIn, k: 4 }, { ...P.greatOut, k: 4 }); }
    else {
      const c = CLOSE_AT[d.kind];
      d.tOpen = wrap(d.kind === 'mount' ? blast + STAGGER.mount * d.k : blast + 0.2 + STAGGER.court * d.k);
      d.tClose = wrap(c0 + (c[0] + c[1] * d.k) * cLen);
      d.tShutCue = wrap(d.tClose + SWING[d.kind]);
    }
    d.keyOpen = `open:${d.id}:${Math.round(d.tOpen * 10)}`;
    d.keyShut = `shut:${d.id}:${Math.round(d.tClose * 10)}`;
  }
  state.plan = P;
  state.planGen = sim.generation;
  state.planDate = ctx.time?.dateString;
  state.rt?.apply();
  return P;
}

/**
 * The day's base moments, from the schedule (by event id), the module's fixtures, or the zmanim: the blasts at the
 * opening, the great gate, the locking window [start, length]. Pure function of the date (night-watch reads it too).
 */
function baseTimes(ctx, sim) {
  const z = ctx.time?.zmanim;
  const ev = (id) => { const e = sim.event(id); return e && Number.isFinite(e.t0) ? e : null; };
  const gen = sim.eventsOf?.('gates-opening')?.find((e) => e.id === 'gates-opening' && Number.isFinite(e.t0));
  const genAt = (f) => (gen ? wrap(gen.t0 + f * (span(gen.t0, gen.t1) || 1)) : NaN);
  const blastsEv = ev('gates-blasts'), greatEv = ev('great-gate');
  let blast = blastsEv ? wrap(blastsEv.t0 + CUE_LEAD) : genAt(0.55);
  if (!Number.isFinite(blast)) blast = wrap(z?.sunrise - 7);
  let great = greatEv ? wrap(greatEv.t0 + CUE_LEAD) : genAt(0.8);
  if (!Number.isFinite(great)) great = wrap(blast + 2.3);
  const greatEnd = greatEv ? greatEv.t1 : wrap(great + 3.5);
  // the locking: the schedule's 'locking-up', else our 'gates-closing', else before the night watch, else at tzeit
  const lock = sim.schedule.byId('locking-up') || sim.schedule.events.find((e) => e.choreo === 'locking-up')
    || sim.eventsOf?.('gates-closing')?.find((e) => Number.isFinite(e.t0));
  let close = lock && Number.isFinite(lock.t0) ? [lock.t0, Math.max(1, span(lock.t0, lock.t1))] : null;
  if (!close) {
    const nw = sim.schedule.events.find((e) => e.choreo === 'night-watch' && Number.isFinite(e.t0));
    const end = nw ? nw.t0 : z?.tzeit;
    close = Number.isFinite(end) ? [wrap(end - 15), 20] : null;
  }
  if (!close || !Number.isFinite(blast)) return null;
  return { blast, great, greatEnd, close, blastsEv, greatEv0: greatEv ? greatEv.t0 : wrap(great - 0.5) };
}
/** [tOpen, tClose] of a Mount ('mount', k = its index in MOUNT) or Azarah ('court', COURT) gate */
function doorTimes(B, kind, k, id, NS) {
  const c = CLOSE_AT[kind], n = NORTH.indexOf(id);
  if (n >= 0 && NS) return [wrap(northStart(NS, B) + leavesOf(NS.open, 2 * n)[0]), wrap(B.close[0] + NORTH_CLOSE[id] * B.close[1])];
  return [wrap(kind === 'mount' ? B.blast + STAGGER.mount * k : B.blast + 0.2 + STAGGER.court * k), wrap(B.close[0] + (c[0] + c[1] * k) * B.close[1])];
}
/**
 * For night-watch (its Levites at the gates open them at dawn and shut them at the locking — Rambam KhM 3:2; Middot
 * 1:1): element id → { tOpen, tClose, swing (min), openEve, openNight (a
 * festival night: not shut, not opened) } of every Mount and Azarah gate this module swings. {} without a plan.
 */
export function gateTimes(ctx, sim) {
  const B = baseTimes(ctx, sim);
  const out = {};
  if (!B) return out;
  const KS = keeperShifts(ctx), NS = northShift(ctx);
  const add = (kind) => (id, k) => {
    const T = doorTimes(B, kind, k, id, NS), K = KS[id], n = NORTH.indexOf(id), o = { tOpen: T[0], tClose: T[1], swing: SWING[kind], openEve: staysOpen(ctx, id, 'evening'), openNight: staysOpen(ctx, id, 'night') };
    o.openEnd = wrap(T[0] + SWING[kind]);
    if (K) { const [a, b] = leavesOf(K.open, 0); o.keeper = { open: K.open, shut: K.shut, tOpen: wrap(T[0] - a), tShut: wrap(T[1] - leavesOf(K.shut, 0)[0]), z: K.z }; o.openEnd = wrap(T[0] + b - a); }
    if (n >= 0 && NS) { const [a, b] = leavesOf(NS.open, 2 * n); o.within = { shut: NS.shut[n], from: NS.wait[n], tShut: wrap(T[1] - leavesOf(NS.shut[n], 2 * n)[0]) }; o.openEnd = wrap(T[0] + b - a); }
    out[id] = o;
  };
  MOUNT.forEach(add('mount'));
  COURT.forEach(add('court'));
  return out;
}

// ------------------------------------------------------------------------------------------------ the men at the leaves
const swingsOf = (ctx, id) => ctx.movables?.get?.(`door:${id}`)?.userData?.swing || null;
const PART = { inner: 0.42, outer: 0.6 };          // how far a leaf is drawn before he goes round it ⚙
const SHIFTS = new WeakMap();
const shiftsOf = (ctx) => { let c = SHIFTS.get(ctx); if (!c) SHIFTS.set(ctx, (c = {})); return c; };
/** the floor under a man at a gate at the head of a flight (site's steps ½ × ½ amah): his tread, his weight on the ball of the foot */
function flightZ(ctx, id, z0) {
  const f = ctx.elOpt(`${id}.flight`), h = f?.params?.head;
  if (!h) return () => z0;
  const g = Math.sign(h[1] - f.params.foot[1]);
  return (X, Y) => { const q = ((h[1] - Y) * g) / 0.5 + 0.5; if (q <= 0) return h[2]; const n = Math.floor(q), e = clamp((q - n - 0.85) / 0.15); return h[2] - 0.5 * (n + e); };
}
/** gate → { open, shut (lib/leaf.js), z } of the Levite who keeps it (Middot 1:1; night-watch.js moves him) */
function keeperShifts(ctx) {
  const c = shiftsOf(ctx);
  if (c.keep) return c.keep;
  const out = {}, posts = ctx.elOpt('mount.watch-posts')?.params?.posts || [];
  let all = true;
  for (const [id, post] of Object.entries(KEEPER)) {
    const sw = swingsOf(ctx, id), p = posts.find((q) => q.id === post)?.pos;
    if (!sw || !p) { all = false; continue; }
    const side = (p[0] - sw[0].hinge[0]) * sw[0].into[0] + (p[1] - sw[0].hinge[1]) * sw[0].into[1] > 0 ? 1 : -1;
    const mid = [sw[0].hinge[0] + sw[0].along[0] * sw[0].w, sw[0].hinge[1] + sw[0].along[1] * sw[0].w], h = headingTo(p[0], p[1], mid[0], mid[1]);
    const from = [p[0], p[1], h], home = ['go', p[0], p[1], h];
    // (in the passages under the Mount the leaves fold against the passage's own walls: he goes round each)
    const deep = p[2] < -1 && side > 0, mouth = ['via', mid[0] + sw[0].into[0] * 3.4, mid[1] + sw[0].into[1] * 3.4];
    const op = deep ? [...openRound(sw, 0, PART.outer), mouth, ...openRound(sw, 1, PART.outer), mouth] : openTwo(0, side);
    const cl = deep ? [mouth, ...shutRound(sw, 1, PART.outer), mouth, ...shutRound(sw, 0, PART.outer)] : shutTwo(0, side);
    out[id] = { open: leafShift(sw, from, [...op, home]), shut: leafShift(sw, from, [...cl, home]), z: flightZ(ctx, id, p[2]) };
  }
  if (all) c.keep = out;
  return out;
}
/**
 * The three northern gates from within (Middot 1:9): opened in one round by a kohen with the keys, out of Lishkat HaGazit and back to it
 * (Nitzotz, Korban, the Moked) ⚙; shut one by one by the locking kohen from where he waits (g1/plan.js).
 */
function northShift(ctx) {
  const c = shiftsOf(ctx);
  if (c.north) return c.north;
  const S = NORTH.map((id) => swingsOf(ctx, id));
  if (S.some((q) => !q || q.length < 2)) return null;
  const sw = S.flat(), X = S.map((q) => q[0].hinge[0] + q[0].w), G = [[86, 376], [100, 386]];
  const mb = ctx.el('azarah.gate.moked').box;
  const open = leafShift(sw, [G[0][0], G[0][1], 60], [
    ['via', X[0] - 2, 388], ['via', X[0], 393.5], lockStep(S[0], 1, 1), ...openTwo(0, 1), ['via', X[0], 395.5], ['via', X[0], 389.5],
    ['via', X[1] - 4, 391.5], lockStep(S[1], 1, 1), ...openTwo(2, 1), ['via', X[1] + 3, 392.5], ['via', 196, 385.5],
    ['via', X[2] - 1, mb.min[1] - 4], lockStep(S[2], -1, 1), ...openTwo(4, -1), ['via', X[2], mb.min[1] - 3], ['via', 196, 385.5], ['via', 104, 386.5], ['go', ...G[0], 240]]);
  const wait = [[X[0], 394.6, 0], [X[1], 396.2, 15], [X[2] + 0.55, mb.max[1] + 2, 200]];
  const shut = S.map((q, n) => leafShift(sw, wait[n], n === 2
    // (the corner chambers stand close beside the Moked gate: its leaves lie against their walls)
    ? [...shutRound(sw, 5, PART.outer), ['via', X[2], mb.max[1] + 1.2], ...shutRound(sw, 4, PART.outer), lockStep(q, 1, 1)]
    : [...shutTwo(2 * n, 1), lockStep(q, 1, 1)]));
  return (c.north = { open, shut, wait });
}
const northStart = (NS, B) => wrap(B.blast + 0.2 - leavesOf(NS.open, 0)[0]);
/** the great gate, the ta's door and the wicket (leaves 0–1 outer, 2–3 inner, 4 the ta's, 5 the wicket's) and the men's shifts there */
function houseGates(ctx, doors, gg) {
  const g = swingsOf(ctx, GREAT), w = swingsOf(ctx, WICKET), ta = swingsOf(ctx, TA_DOOR), wb = ctx.elOpt(WICKET)?.box, tb = ctx.elOpt(TA_DOOR)?.box;
  if (!g || g.length < 4 || !w || !ta || !gg || !wb || !tb) return null;
  const sw = [...g, ta[0], w[0]], ax = (gg.min[1] + gg.max[1]) / 2, Z = gg.min[2], wy = (wb.min[1] + wb.max[1]) / 2, tx = (tb.min[0] + tb.max[0]) / 2;
  const front = [wb.max[0] + 1.2, wy], inTa = [wb.min[0] - 1.6, wy + 0.6], house = [tx, tb.min[1] - 0.6], T = [150.2, 329.2], tH = 215, inWait = [tx + 2.2, tb.max[1] + 3.2, 200];
  const wk = [w[0]], down = 1.5, turn = 0.9;
  // the man of the Kuz and the keys opens the wicket and the ta's door before his fellow (Tamid 3:7)
  const wicketIn = leafShift(sw, [front[0], front[1], 270], [lockStep(wk, -1, 1), ['leaf', 5, 0, 1, -1], ['via', wb.min[0] + 0.5, wy + 0.4], ['via', ...inTa], ['via', tx + 0.8, tb.max[1] + 2.6], ['leaf', 4, 0, 1, 1], ['via', tx - 1.6, tb.max[1] + 2.4], ['go', tx - 2.6, tb.max[1] + 2.2, 90]], 1, true);
  const give = (a, b) => [['act', 'change_hands', turn / 2, b, 0, 0.5], ['act', 'change_hands', turn / 2, b, 0.5, 1]];
  const inner = lockStep([g[2]], 1, 1), post = [gg.min[0] - 4, ax];
  const follow = leafShift(sw, [wb.min[0] + 1, wy, 270], [['go', ...inWait]]);
  const open = leafShift(sw, inWait, [['via', tx, tb.max[1] + 1], ['via', ...house], ['go', ...T, tH], ['act', 'reach_down', down / 2, [null, 'keys'], 0, 0.5], ['act', 'reach_down', down / 2, null, 0.5, 1],
    ...give(null, ['keys', null]), ['via', post[0], ax - 0.5], inner, ...openRound(sw, 2, PART.inner), ['via', gg.min[0] - 2.5, ax], ...openRound(sw, 3, PART.inner), ['via', gg.min[0] - 2.2, ax],
    ...openRound(sw, 0, PART.outer), ['via', gg.max[0] - 3, ax - 0.5], ...openRound(sw, 1, PART.outer), ['via', gg.min[0] - 1, ax], ['go', ...T, tH],
    ...give(null, [null, 'keys']), ['act', 'reach_down', down / 2, ['teni', 'keys'], 0, 0.5], ['act', 'reach_down', down / 2, null, 0.5, 1], ['go', ...post, 90]]);
  // evening: in by the great gate, its leaves shut from within, out by the ta and the wicket, which he locks behind him ⚙
  const shut = leafShift(sw, [front[0] + 1.5, wy - 1, 180], [['via', gg.max[0] + 3, ax + 2], ['via', gg.max[0] - 1, ax],
    ...shutRound(sw, 0, PART.outer), ['via', gg.max[0] - 4.2, ax], ...shutRound(sw, 1, PART.outer), ['via', gg.min[0] - 2, ax],
    ...shutRound(sw, 2, PART.inner), ['via', gg.min[0] - 3.4, ax], ...shutRound(sw, 3, PART.inner), inner, ['via', house[0], house[1] - 1], ['via', tx, tb.max[1] + 1.4], ['via', tx - 1, tb.max[1] + 2.6],
    ['leaf', 4, 1, 0, 1], ['via', ...inTa], ['via', front[0] - 1, wy + 0.4], ['via', front[0] + 0.6, wy], ['leaf', 5, 1, 0, -1], lockStep(wk, -1, 1)]);
  const p = atHand(T, tH, 0.11, 0.41);
  return { sw, open, shut, wicketIn, follow, Z, teni: [p[0], p[1], Z], teniH: tH, front };
}
const _man = {};
/** a slot moved by a shift m minutes in: z(X, Y) his floor; hold: [right, left] when the act names none */
export function manAt(ctx, slot, S, m, z, hold = null) {
  const o = S.man(m, _man), Z = typeof z === 'function' ? z(o.X, o.Y) : z;
  slot.placeNear(o.X, o.Y, Z).heading(o.h);
  const h = o.held || hold;
  if (h) slot.props(h[0], h[1]);
  slot.pose(o.pose, o.pose === 'walk' ? walkPhase(ctx, slot, o.m) : Number.isFinite(o.ring) ? ringPhase(o.ring, Z, 1) : o.ph).show();
  return o;
}
const KUZ_KEYS = ['keys', 'kuz'], BEHIND = 2.6, WITH_TENI = ['teni', 'keys'], KEYS = ['keys', null];
function greatGateMen(ctx, state, sim, t, P) {
  const HS = state.house;
  if (!HS) {
    if (state.openerAt && within(t, wrap(P.great - 0.6), P.greatEnd)) { const [X, Y, Z] = state.openerAt; state.opener.slot(0).placeNear(X, Y, Z).heading(90).pose('stand').props('teni', 'keys').show(); }
    return;
  }
  const a = P.greatIn;
  if (within(t, a.t0, P.greatEnd)) manAt(ctx, state.opener.slot(0), a.S, since(t, a.t0), HS.Z, WITH_TENI);
  const c = P.greatOut, W = state.walk;
  const s = state.closer;
  if (within(t, c.t0, c.end)) manAt(ctx, s.slot(0), c.S, since(t, c.t0), HS.Z, KEYS);
  else if (W && (within(t, c.walk, c.t0) || within(t, c.end, wrap(c.end + P.walkMin)))) {
    // up from Lishkat HaGazit by the clearing men's way, and back by it
    const L = W.at[W.at.length - 2], out = !within(t, c.walk, c.t0), k = clamp((out ? since(t, c.end) : since(t, c.walk)) / P.walkMin), q = W.path.sample((out ? 1 - k : k) * L, state.tmp), g = s.slot(0);
    g.placeNear(q.X, q.Y, Number.isFinite(q.Z) ? q.Z : 22).heading(out ? (q.heading + 180) % 360 : q.heading).props('keys', null).pose('walk', walkPhase(ctx, g, k * L)).show();
  }
}
function northKohen(ctx, state, sim, t, P) {
  const N = P.north;
  if (N && within(t, N.t0, wrap(N.t0 + N.S.len))) manAt(ctx, state.north.slot(0), N.S, since(t, N.t0), N.z, KEYS);
}

/** is the gate open through the night that begins ('evening') or ends ('night') on this date (the water-drawing rejoicing)? */
const staysOpen = (ctx, id, half) => OPEN_ALL_NIGHT.includes(id) && !!ctx.time?.occasions?.includes(`sbh-${half}`);
/** a gate's amount on a festival: open all night, or the court's gates shut on a group of the Pesach (data: the festivals') */
function festivalAmount(d, P, t, v) {
  if (t >= 720 ? d.openEve : d.openNight) return 1;
  if (d.kind === 'court') for (let i = 0; i < P.shuts.length; i++) v = Math.min(v, 1 - doorAmount(t, P.shuts[i][0], P.shuts[i][1], SWING.court));
  return v;
}

function doorCues(ctx, state, sim, d) {
  const pos = d.pos;
  if (!pos || d.kind === 'ta') return;
  if (d.kind === 'court' && state.plan.shuts.length) {
    for (const [a, b] of state.plan.shuts) for (const x of [wrap(a + SWING.court), b]) if (crossed(state, x)) cueAt(state, `group:${d.id}:${Math.round(x * 10)}`, x, () => sim.sound('gate-boom', pos));
  }
  if (d.kind === 'great') {
    if (crossed(state, d.tHeard)) {
      cueAt(state, d.keyOpen, d.tHeard, () => {
        sim.sound('great-gate-open', pos);
        if (near(ctx, d.centre, CAPTION_RANGE)) sim.caption({ en: 'The great gate of the Heichal is opened from within: the slaughterer waits for its sound, heard as far as Yericho (Tamid 3:7–8)', he: 'קוֹל שַׁעַר הַגָּדוֹל שֶׁנִּפְתָּח' }, { id: 'great-gate-open', duration: 7 });
      });
    }
    if (crossed(state, d.tShutCue)) cueAt(state, d.keyShut, d.tShutCue, () => sim.sound('gate-boom', pos));
    return;
  }
  if (d.kind === 'wicket') {
    if (crossed(state, d.tKeysCue)) cueAt(state, d.keyOpen, d.tKeysCue, () => sim.sound('keys', pos));
    return;
  }
  if (!d.openNight && crossed(state, d.tOpen)) cueAt(state, d.keyOpen, d.tOpen, () => sim.sound('gate-boom', pos));
  if (!d.openEve && crossed(state, d.tShutCue)) cueAt(state, d.keyShut, d.tShutCue, () => sim.sound('gate-boom', pos));
}

/** two kohanim with the silver trumpets around the blasts (Sukkah 5:5; Bamidbar 10:8) */
function trumpeters(ctx, state, sim, t, P) {
  const at = state.blastAt;
  if (at && within(t, wrap(P.blast - 1.5), wrap(P.blastEnd + 0.8))) {
    const blowing = within(t, P.blast, wrap(P.blast + 0.6));
    for (let k = 0; k < 2; k++) {
      state.trumpeters.slot(k).placeNear(at[0], at[1] + (k ? 1.6 : -1.6), at[2]).heading(90)
        .prop('trumpet', 'right').pose(blowing ? 'blow_trumpet' : 'stand').show();
    }
  }
  if (!crossed(state, P.blast)) return;
  cueAt(state, P.keyBlasts, P.blast, () => {
    if (ctx.audio?.tekiahSet) { try { ctx.audio.tekiahSet(at ? [at[0], at[1], at[2] + 3] : undefined); } catch (e) { console.warn('[sim] tekiahSet failed', e); } }
    if (near(ctx, at, CAPTION_RANGE)) sim.caption({ en: 'Teki\'ah — teru\'ah — teki\'ah: three blasts for the opening of the gates (Sukkah 5:5)', he: 'תְּקִיעָה תְּרוּעָה תְּקִיעָה' }, { id: 'gates-blasts', duration: 6 });
  });
}

/**
 * The two clearing men (Tamid 3:6–7): ready at the Gazit with their vessels from the start of their event, then one
 * walk — to the north wicket, the key, through it into the ta — timed so they reach the wicket AHEAD minutes before
 * the great gate opens. The timeline uses the waypoints' straight length; the walked path (nav when ready) is
 * stretched over it.
 */
function clearingMen(ctx, state, sim, t, P) {
  const W = state.walk;
  if (!W || !within(t, P.tReady, state.house ? P.greatIn.t0 : P.tGone)) return;
  const n = W.at.length, dFront = W.at[n - 2], dIn = W.at[n - 1], HS = state.house;
  if (HS && within(t, P.tArrive, P.greatIn.t0)) {
    // the wicket: one opens it with his key and goes in; his fellow with the Teni waits behind him and follows (Tamid 3:7)
    const s = since(t, P.tArrive), b = state.clearing.slot(1);
    if (s < P.kuzIn) manAt(ctx, state.clearing.slot(0), HS.wicketIn, s, HS.Z, KUZ_KEYS);     // (then the morning's work has him: g3/morning.js)
    const u = Math.max(0, s - P.wickAt) * 60 * WALK, q = W.path.offset(clamp(dFront - BEHIND + u, 0, dIn), -0.45, 0, state.tmp2);
    const e = (dFront - BEHIND + u - dIn) / WALK / 60;
    if (e > 0) manAt(ctx, b, HS.follow, e, HS.Z, WITH_TENI);
    else b.placeNear(q.X, q.Y, Number.isFinite(q.Z) ? q.Z : 22).heading(q.heading).props('teni', 'keys').pose(u > 0 ? 'walk' : 'stand', u > 0 ? walkPhase(ctx, b, dFront - BEHIND + u) : undefined).show();
    return;
  }
  let d = 0, pose = 'stand';
  if (within(t, P.tStart, P.tGone)) {
    const s = since(t, P.tStart);
    if (s < P.walkMin) { d = (s / P.walkMin) * dFront; pose = 'walk'; }
    else if (s < P.walkMin + AT_WICKET) d = dFront;                                   // the key in the wicket
    else { d = dFront + clamp((s - P.walkMin - AT_WICKET) / P.inMin) * (dIn - dFront); pose = 'walk'; }
  }
  for (let k = 0; k < 2; k++) {
    const a = state.clearing.slot(k);
    const q = W.path.offset(clamp(d - k * BEHIND, 0, W.path.length), k ? -0.45 : 0.45, 0, k ? state.tmp2 : state.tmp);
    const phase = pose === 'walk' ? walkPhase(ctx, a, d - k * BEHIND) : undefined;
    a.placeNear(q.X, q.Y, Number.isFinite(q.Z) ? q.Z : 22).heading(q.heading)
      // four vessels in their hands: the Teni, the Kuz and two keys (Tamid 3:6)
      .props(k === 0 ? 'keys' : 'teni', k === 0 ? 'kuz' : 'keys')
      .pose(pose, phase).show();
  }
}

/**
 * Helena's nivreshet (Yoma 37b): the caption when, in continuous play inside the event's window (+ NIV_LAG), the
 * flash first becomes visible to the observer — the sun clear of the eastern horizon profile as seen from the
 * nivreshet, and a facet mirroring it toward the eye (the builder's glint(sunDir, eye), a physical reflection with no
 * added glow — build-heichal, Part VIII §32). Never on a jump; once a day.
 */
function nivreshet(ctx, state, sim, t, P) {
  if (!state.niv || !P.niv || !within(t, P.niv[0], P.niv[1])) { state.nivPrev = false; return; }
  const on = flashSeen(ctx, state.niv);
  const tc = wrap(t - 1e-6);   // a moment inside this update's crossing interval (t itself is its closed end)
  if (on && !state.nivPrev && crossed(state, tc)) {
    cueAt(state, P.keyNiv, tc, () => sim.caption({ en: 'The sun clears the Mount of Olives: sparks flash from Helena\'s golden nivreshet over the entrance of the Heichal — the time to read the Shema (Yoma 37b)', he: 'נִבְרֶשֶׁת שֶׁל זָהָב' }, { id: 'nivreshet', duration: 7 }));
  }
  state.nivPrev = on;
}

function flashSeen(ctx, N) {
  const sun = ctx.time?.sun, eye = ctx.camera?.position;
  if (!sun?.dir || !eye) return false;
  if (Math.hypot(eye.x - N.world.x, eye.z - N.world.z) > CAPTION_RANGE) return false;
  const hz = typeof ctx.env?.horizonElevation === 'function' ? ctx.env.horizonElevation(sun.azimuth, N.world.y) : 0;
  if (!(sun.altitude > hz)) return false;
  const g = N.node?.userData?.glint;
  return typeof g === 'function' ? g(sun.dir, eye) >= GLINT_MIN : true;
}

function walkPhase(ctx, slot, meters) {
  const f = ctx.people?.util?.phaseFor;
  if (f && slot.actor) return f(slot.actor, 'walk', Math.max(0, meters));
  const p = Math.max(0, meters) / 1.45;
  return p - Math.floor(p);
}

function near(ctx, sitePos, range) {
  const p = ctx.player?.position;
  if (!p || !sitePos) return false;
  const w = m2w(sitePos[0], sitePos[1], sitePos[2] ?? 0);
  return Math.hypot(p.x - w.x, p.z - w.z) < range;
}
