// Group G3 — sanctuary & song. One module serves all the group's choreo ids, so the same kohanim, Levites and people
// carry on from scene to scene without being swapped (src/sim/choreo/g3/*):
//   ketoret-morning   inner-clearing, coal-pan, magrefah, into-heichal, ketoret-morning     (Tamid 3:9, 5:4–7:1; Yoma 44a)
//   birkat-kohanim    birkat-kohanim                                                        (Tamid 7:2)
//   libation-song     libation, song-weekday | song-friday | song-shabbat, afternoon-song(-shabbat) (Tamid 7:3–4; Arachin 2)
//   menorah-lighting  ketoret-afternoon, menorah-lighting                                   (Yoma 14b–15a, 44a; Tamid 6:1)
//   maamad            maamad-morning, maamad-afternoon                                      (Taanit 4:2)
// It is `always` relevant: the Menorah's lamps are a function of the hour all day (lit from the evening lighting until
// the morning's cleaning; the western lamp always), as are the vessels left on the silver table and the magrefah.
//
// Determinism: every figure, vessel, fire, lamp and the gate curtain is a pure function of (t, date); the plan is built
// once per date (sim.generation). Sounds and captions go through cueAt; the libation concert is the audio's parts as
// separate cues at the staged moments (g3/plan.js spreadTimeline: the sections spread over the song's window), with the
// 'choir' loop carrying each section on, so what is seen and heard coincide. The ma'amad's prostrations (one crowd) are
// published on ctx.__g3.prost for other groups' figures in the courts (g3/plan.js peopleProstration).
import { places } from './g3/places.js';
import { runScripts, FreeProps, evalScript } from './g3/script.js';
import { POOLS, newDay, finish } from './g3/day.js';
import { windows, prostPhase, PROSTRATE_S, CUE_LEAD, BLESS_DOWN } from './g3/plan.js';
import { buildMorning, onStep } from './g3/morning.js';
import { buildAfternoon } from './g3/afternoon.js';
import { buildSongs } from './g3/song.js';
import { crossed, cueAt } from '../lib/cue.js';
import { within, since, wrap, clamp, smooth } from '../lib/core.js';
import { m2w, a as amot } from '../../core/units.js';
import { followView, lastNear, stagedRetime, siteOf } from '../lib/watch.js';
import { ketoret as inspectHooks } from './describe/sanctuary.js';

const SEED = 0x6730;
const CURTAIN = 'curtain:heichal.gate-curtain';
const PROPS = ['keys', 'trumpet', 'trumpet#1', 'coals_scattered', 'coal_bed', 'coal_bed_aside', 'incense_bed', 'teni', 'kuz', 'machtah_gold', 'kaf', 'kaf_covered', 'kaf_cover', 'bazach_open', 'magrefah', 'psachter', 'psachter_inverted', 'tongs', 'oil_flask', 'wicks', ...Array.from({ length: 7 }, (_, i) => `lamp_fill#${i}`)];
const CROWD_AREA = [{ min: [260, 263, 6], max: [395, 398, 7.5] }, { min: [244, 263, 13.5], max: [255, 398, 15] }];
const TEXT = {
  maamad: { en: 'The men of this week\'s ma\'amad stand in Ezrat Yisrael over the offering of all Israel — "how can a man\'s offering be brought and he not stand by it?" (Taanit 4:2)', he: 'אַנְשֵׁי מַעֲמָד' },
};

export default {
  id: 'ketoret-morning',
  // inspect hooks (console-design §6.2): who each figure is and what it is doing; no behaviour change
  describe: inspectHooks.describe,
  locate: inspectHooks.locate,
  aliases: ['birkat-kohanim', 'menorah-lighting', 'libation-song', 'maamad'],
  always: true,
  importance: 3,
  // shabbat-musaf publishes its concert for this module to stage (g6/musaf.js musafConcert), rosh-chodesh-musaf its own
  // (g7/concert.js rcConcert)
  claims: ['shabbat-musaf-song', 'rc-musaf-song'],

  init(ctx, events, sim) {
    const P = places(ctx);
    sim.setBounds([115, 262, 0], [292, 400, 40]);
    // the blessing's listed window is its raised hands: from its start (the kohanim on the steps) to the hands coming
    // down (morning.js); the staging keeps the data's window (qa-r1 SIM-3)
    sim.schedule?.retime?.('birkat-kohanim', (t0, t1) => [t0, since(t1, t0) > BLESS_DOWN ? wrap(t0 + BLESS_DOWN) : t1]);
    const pools = {};
    for (const [k, s] of Object.entries(POOLS)) pools[k] = sim.pool({ name: k, role: s.role, count: s.count, seed: s.seed, importance: s.importance, ...(s.scale ? { scale: s.scale } : {}) });
    // "Go" for the coal-pan follows the fire-pan man (gazit 4: from his niche up the ramp, at the incense pile, down to
    // the gold pan), watched from behind him, down the ramp (gate-sim-data: the kevesh stand faced an empty altar while
    // he was still at the ramp's foot behind it)
    try { sim.schedule?.liveView?.('coal-pan', followView(ctx, () => pools.gazit.slot(4), { from: 180 })); } catch (e) { console.warn('[sim] coal-pan live view failed', e); }
    // these rows are listed while their figures are still at their place: the staged end of each (its scripts sampled,
    // lib/watch.js lastNear), not the data's window — the incense men are out of the Heichal minutes before it closes
    // (gate-sim-data). The staging still reads the data's window (windows(): tPlan).
    const ends = { v: null, key: '' };
    const rt = stagedRetime(sim, STAGED, () => (ends.key === `${ctx.time?.dateString}|${sim.generation}` ? ends.v : null));
    const M = P.maamad, third = (M.y1 - M.y0) / 3;
    const band = (j, n) => sim.crowd({
      roles: { israelite: 6, elder: 1 }, count: n, region: { min: [M.x0, M.y0 + third * j], max: [M.x1, M.y0 + third * (j + 1)], z: M.Z },
      pose: 'stand', heading: 268, seed: SEED + 10 + j, layout: 'prostrate',
    });
    const stream = (h, j) => sim.crowd({ roles: 'israelite', count: 6, region: { min: [249, 328.7], max: [262, 332.3], z: P.EY }, pose: 'walk', heading: h, seed: SEED + 20 + j });
    const props = new FreeProps(ctx);
    props.ensure(PROPS);
    // the Menorah's lamps: their fx fires (build-heichal registers them 'service', the western one 'always')
    const lamps = [];
    for (let i = 0; i < P.heichal.nLamps; i++) lamps.push({ id: `heichal.menorah.lamp-${i}`, v: -1 });
    return {
      P, pools, props, lamps,
      crowds: [band(0, 10), band(1, 10), band(2, 10)], streamIn: stream(270, 0), streamOut: stream(90, 1),
      curtain: sim.door(CURTAIN),
      silverPan: ctx.movables?.get?.('altar.machtah') || null, panVis: null,
      incense: null, incenseV: 0, veil: null, veilV: -1,
      plan: null, planGen: -1, out: {}, fns: {}, choir: null, choirKey: '', hushKey: '', ends, rt,
      fmt: (m) => ctx.time?.format?.(m) ?? '--',
    };
  },

  update(ctx, state, t, dt, sim) {
    const D = plan(ctx, sim, state);
    if (!D) return;
    const S = state, P = S.P, fl = P.floorAt;
    for (const k of Object.keys(S.pools)) runScripts(ctx, S.pools[k], D.L[k], t, S.out, (S.fns[k] ||= []), fl);
    S.props.update(t);
    lamps(S, D, t, sim);
    fires(ctx, S, D, t, sim);
    silverPan(S, D, t);
    curtain(S, D, t);
    crowds(ctx, S, D, t, sim);
    audio(ctx, S, D, t, sim);
  },

  release(ctx, state) {
    state.hold?.lay(NaN, false);
    state.props.hideAll();
    stopChoir(state); state.choirKey = '';
  },

  dispose(ctx, state) {
    state.props.dispose();
    stopChoir(state);
    try { state.incense?.remove(); state.veil?.remove(); } catch { /* fx gone */ }
  },

  debug(s) {
    const D = s.plan;
    if (!D) return 'no plan';
    const f = s.fmt, W = D.W;
    const warn = Object.values(D.L).flat(2).flatMap((x) => x?.warn || []);
    const lib = (k) => D.libs.find((l) => l.key === k)?.T;
    const am = lib('am'), pm = lib('pm'), mu = lib('musaf');
    return `magrefah ${f(D.m.mg)} · prostrations ${D.prost.map(f).join(' ')}\n   libation am ${am ? `${f(am.L0)} pour ${f(am.cym[0])} end ${f(am.end)}` : '-'}${mu ? ` · musaf ${f(mu.L0)}–${f(mu.end)}` : ''} · pm ${pm ? `${f(pm.L0)}–${f(pm.end)}` : '-'} · ketoret ${f(W.K[0])} · lit ${D.lampLight.map((x) => (x === x ? f(x) : '·')).join(',')}${warn.length ? `\n   ⚠ ${warn.slice(0, 3).join(' · ')}` : ''}`;
  },
};

// ------------------------------------------------------------------------------------------------ the plan

function plan(ctx, sim, state) {
  if (state.plan && state.planGen === sim.generation) return state.plan;
  const P = state.P;
  const W = windows(ctx, sim);
  const D = newDay(W);
  try {
    // Yom Kippur: the ashes, the lamps and the incense are the High Priest's own (g9/yk/heichal.js); the wine and the song stay here
    const alone = !!ctx.time?.occasions?.includes('yom-kippur');
    D.m = alone ? { alone, mg: W.LB[0] - 7.5, after: [] } : buildMorning(ctx, P, W, D);
    D.a = alone ? null : buildAfternoon(ctx, P, W, D, D.m);
    D.s = buildSongs(ctx, P, W, D, D.m, sim);
    if (alone) ctx.__ykHeichal?.(D);
    finish(D);
  } catch (e) {
    console.error('[sim:g3] plan failed', e);
    state.plan = null; state.planGen = sim.generation;
    return null;
  }
  D.curtain.sort((a, b) => a.t - b.t);
  D.prost.sort((a, b) => a - b);
  D.cues.sort((a, b) => a.t - b.t);
  // what lies on the golden altar: the coals heaped and levelled, alive until well after the incense, then their ash, until
  // it is cleared the next morning (Tamid 3:9, 6:2)
  const C = P.heichal.goldC, bed = (m) => `coal_bed:${m}`, q5 = (x) => (Math.round(x * 20) / 20).toFixed(2);
  const on = D.coals.map((c) => c.on), clear = D.ash;
  (D.props.coal_bed = []); (D.props.coal_bed_aside = []);
  D.coals.forEach((c, i) => {
    const next = i + 1 < on.length ? on[i + 1] : clear[1] + 1440;
    D.props.coal_bed.push({ t0: c.on, t1: Math.min(next, c.burn + 22), at: C, h: 0, c: (m) => bed(`coals/${q5(m < 0.03 ? 0.05 + 0.5 * (m / 0.03) : 0.55 + 0.45 * clamp((m - 0.04) / (c.spread - c.on - 0.04)))}`) });
    // (on Yom Kippur its ash is pushed aside for the seven sprinklings: Yoma 59a; g9/yk/service.js)
    const aside = D.ashAside > c.burn + 22 && D.ashAside < next ? D.ashAside : next;
    if (aside < next) D.props.coal_bed_aside.push({ t0: aside, t1: next, at: [C[0] - 0.13, C[1] + 0.13, C[2]], h: 315, c: () => 'coal_bed_aside:ash/0.50' });
    if (next > c.burn + 22) D.props.coal_bed.push({ t0: c.burn + 22, t1: aside, at: C, h: 0, c: (m) => { const t = c.burn + 22 + m - (i + 1 < on.length ? 0 : 1440); return bed(`ash/${q5(i + 1 < on.length || t < clear[0] ? 0.5 : clear[2](t))}`); } });
  });
  lampWindows(P.heichal, D);
  // the vessels' days: wrapped so the free props' windows read on the cyclic clock
  for (const name of PROPS) state.props.setWindows(name, (D.props[name] || []).map((w) => ({ t0: wrap(w.t0), t1: wrap(w.t1), at: w.at, h: w.h, c: w.c })));
  D.crowdWins = [
    // on Shabbat the people stay for the musaf's song and its prostrations ⚙
    { w: [W.MM[0], Math.max(W.MM[1], D.s.musaf ? D.s.musaf.end + 1 : W.MM[1])], key: 'am' }, { w: W.MA, key: 'pm' },
  ];
  ctx.__g3 = { gen: sim.generation, prost: D.prost.map(wrap) };
  state.plan = D;
  state.planGen = sim.generation;
  stagedEnds(ctx, sim, state, D);
  return D;
}

/** what stands at the Menorah all day but while a man has it: the wick and the oil in each lamp, the tools on the stone's second step */
function lampWindows(H, D) {
  const DAY = 1440, q = (x) => (Math.round(clamp(x) * 20) / 20).toFixed(2);
  for (let i = 0; i < H.nLamps; i++) {
    const F = D.lampFill[i], light = D.lampLight[i], w = { at: H.bowl(i), h: H.lampDir(i) < 0 ? 270 : 90 };
    // the oil of the night: full from the pouring to the lighting, then burnt down slowly till it is dressed
    if (!F || !(F.in > F.out)) { (D.props[`lamp_fill#${i}`] = []).push({ ...w, t0: 0, t1: DAY - 1e-3, c: 'lamp_fill:oil/0.6' }); continue; }
    const burn = Number.isFinite(light) ? light : F.in + 600, end = F.out + DAY;
    (D.props[`lamp_fill#${i}`] = []).push({ ...w, t0: F.in, t1: end, c: (m) => { const t = F.in + m; return `lamp_fill:oil/${q(t < F.pour[1] ? 0.9 * clamp((t - F.pour[0]) / (F.pour[1] - F.pour[0])) : t < burn ? 0.9 : 0.9 - (0.65 * (t - burn)) / (end - burn))}`; } });
  }
  for (const name of ['tongs', 'oil_flask', 'wicks']) {
    const held = D.stepTools.filter((x) => x[0] === name).sort((a, b) => a[1] - b[1]), W = (D.props[name] = []), c = name === 'oil_flask' ? 'oil_flask:oil/0.90' : null, at = onStep(H, name), h = 180;
    if (!held.length) W.push({ t0: 0, t1: DAY - 1e-3, at, h, c });
    held.forEach((x, k) => W.push({ t0: x[2], t1: k + 1 < held.length ? held[k + 1][1] : held[0][1] + DAY, at, h, c }));
  }
}

// the rows retimed to their staged end (init: stagedRetime)
const STAGED = ['inner-clearing', 'into-heichal', 'ketoret-morning', 'ketoret-afternoon', 'menorah-lighting'];
function stagedEnds(ctx, sim, state, D) {
  if (!state.ends) return;
  const scripts = Object.values(D.L).flat(2);
  const fl = state.P.floorAt;
  const evalAt = (S, t, o) => evalScript(S, t, o, null, fl);
  const v = {};
  for (const id of STAGED) {
    const ev = sim.event(id);
    const at = ev && sim.schedule?.positionOf?.(ev);
    if (!at || !Number.isFinite(ev.t0)) continue;
    const w = ev.tPlan || [ev.t0, ev.t1];
    v[id] = lastNear(evalAt, scripts, w[0], w[1], siteOf(at));
  }
  state.ends.v = v;
  state.ends.key = `${ctx.time?.dateString}|${sim.generation}`;
  state.rt.apply();
}

// ------------------------------------------------------------------------------------------------ the world

/**
 * The Menorah's lamps: lit from the evening lighting until the morning's cleaning; the western lamp always. Shared fire
 * wants (sim.fireWant): this module is `always`, so every lamp's level is stated in every update.
 */
function lamps(S, D, t, sim) {
  const nm = S.P.heichal.nerMaaravi;
  for (let i = 0; i < S.lamps.length; i++) {
    const L = S.lamps[i];
    const out = D.lampOut[i], light = D.lampLight[i];
    let v = 1;
    if (i !== nm && out === out && light === light) v = within(t, wrap(light), wrap(out)) ? 1 : 0;
    L.v = sim.fireWant(L.id, v);
  }
}

/**
 * The smoke that has reached the ceiling spreads under it (Yoma 53a: up like a staff to the beams, then over the house):
 * a thin layer that widens and deepens over the minutes after the kindling and then clears, a function of sim time ⚙.
 */
function veil(fx, S, D, t) {
  if (!fx.smokeVeil) return;
  let depth = 0, spread = 0, deep = 0;
  for (const e of D.incense) {
    const a = since(t, wrap(e.t0));
    if (!(a < 60)) continue;
    depth = Math.max(depth, smooth(0.4, 4, a) * (1 - smooth(14, 60, a)));
    spread = Math.max(spread, smooth(0.3, 7, a));
    deep = Math.max(deep, smooth(0.6, 10, a));
  }
  const key = Math.round(depth * 400) + 401 * Math.round(spread * 100 + 101 * Math.round(deep * 100));
  if (key === S.veilV) return;
  const H = S.P.heichal;
  if (!S.veil) {
    if (depth <= 0) return;
    try { S.veil = fx.smokeVeil({ min: H.kod.min, max: H.kod.max, from: [H.goldC[0], H.goldC[1], H.goldC[2] + 2] }); } catch { return; }
  }
  S.veilV = key;
  S.veil.set(0.2 * depth, 1.5 + 15 * spread, 0.4 + 2.4 * deep);
}

/** the incense's smoke (the coals in the pans and on the altar are the vessels' own contents: people/contents.js) */
function fires(ctx, S, D, t, sim) {
  const fx = ctx.fx;
  if (!fx?.add) return;
  const H = S.P.heichal;
  // the incense column: rising straight from the golden altar (Yoma 38a; Avot 5:5)
  let inc = 0;
  for (const e of D.incense) {
    const a = since(t, wrap(e.t0)), L = e.t1 - e.t0;
    if (a < L) { inc = Math.max(inc, smooth(0, 0.25, a) * (1 - smooth(3, L, a))); }
  }
  inc = Math.round(inc * 100) / 100;
  if (inc > 0 && !S.incense && fx.smokeColumn) {
    // half a maneh with maaleh ashan: a full, straight staff up to the ceiling (Yoma 38a, 53a; Keritot 6a); 0.35 m at the
    // altar, 0.8 m at the top ⚙. fx lights it by its room's share of the sky, so one density serves every tier
    const foot = [H.goldC[0], H.goldC[1], H.goldC[2] + 0.08];
    try { S.incense = fx.smokeColumn({ pos: foot, height: amot(H.kod.max[2] - foot[2]), width: 0.35, density: 0.85, kind: 'incense', rise: 0.6, spread: 1.3, diss: 0.07 }); } catch { S.incense = null; }
    S.incenseV = -1;
  }
  veil(fx, S, D, t);
  if (S.incense && inc !== S.incenseV) {
    S.incenseV = inc;
    if (inc <= 0) { try { S.incense.remove(); } catch { /* */ } S.incense = null; } else S.incense.setIntensity(inc);
  }
}

/** the silver pan out of its niche while the fire-pan man has it (by day; terumat-hadeshen drives it at dawn) */
function silverPan(S, D, t) {
  const n = S.silverPan;
  if (!n) return;
  const W = D.W;
  if (!within(t, wrap(W.IC[0]), wrap(W.LK[0]))) return;
  let out = false;
  for (const w of D.silverOut) if (since(t, wrap(w[0])) < w[1] - w[0]) { out = true; break; }
  if (S.panVis !== !out) { S.panVis = !out; n.visible = !out; }
}

/** the gate curtain's wanted amount from the plan's keyframes (eased; outside them: no want) */
function curtain(S, D, t) {
  const K = D.curtain;
  if (!K.length || !S.curtain.exists) return;
  for (let i = 0; i < K.length - 1; i++) {
    const a = K[i], b = K[i + 1];
    if (b.t - a.t > 60) continue;
    const d = since(t, wrap(a.t)), L = b.t - a.t;
    if (d <= L) { S.curtain.set(a.f + (b.f - a.f) * smooth(0, 1, L > 0 ? d / L : 1)); return; }
  }
}

// ------------------------------------------------------------------------------------------------ the people

// each band of the ma'amad goes down a moment after the one before it (not in lockstep) ⚙, min
const BAND_LAG = [0, 0.55 / 60, 1.2 / 60];
// the bands' prostration phase in steps of 1/240 (≈ 0.05 s of a 13-s prostration): fewer crowd re-poses per frame
const PH_Q = 240;

function crowds(ctx, S, D, t, sim) {
  const pd = PROSTRATE_S / 60;
  let there = false;
  for (const { w } of D.crowdWins) {
    const t0 = w[0], t1 = w[1];
    for (let j = 0; j < S.crowds.length; j++) {
      const c = S.crowds[j];
      if (!within(t, wrap(t0 - 3 + 1.2 * j), wrap(t1 + 0.4 + 1.2 * j))) continue;
      c.show(true); there = true;
      let ph = NaN;
      for (let i = 0; i < D.prost.length; i++) { const p = prostPhase(t, D.prost[i] + BAND_LAG[j], pd); if (p === p) { ph = p; break; } }
      const H = S.hold && ph !== ph ? S.hold.now(t) : null; // (Sukkot: the lulav and the etrog in their hands, g10/four-kinds.js)
      if (S.hold) c.props(H?.props?.[0] || null, H?.props?.[1] || null);
      if (ph === ph) c.pose('prostrate', Math.round(ph * PH_Q) / PH_Q); else if (H) c.pose(H.pose, H.phase); else c.pose('stand');
    }
    if (within(t, wrap(t0 - 4), wrap(t0 + 0.4))) { S.streamIn.show(true); S.streamIn.pose('walk'); }
    if (within(t, wrap(t1 + 0.1), wrap(t1 + 3.6))) { S.streamOut.show(true); S.streamOut.pose('walk'); }
    if (crossed(S, t0 + CUE_LEAD)) {
      cueAt(S, `maamad:${Math.round(t0 * 10)}`, t0 + CUE_LEAD, () => { if (near(ctx, [250, 360, 13.5], 45)) sim.caption(TEXT.maamad, { id: 'maamad', duration: 7 }); });
    }
  }
  S.hold?.lay(t, there);
}

// ------------------------------------------------------------------------------------------------ sound and captions

function audio(ctx, S, D, t, sim) {
  if (sim.forced) rehush(ctx, S, D, t);
  choir(ctx, S, D, t);
  const c = sim.crossing;
  if (!c.ok) return;
  for (const q of D.cues) {
    if (!crossed(S, q.t)) continue;
    cueAt(S, q.key, q.t, () => {
      if (q.sound) {
        const [id, pos, opts] = q.sound;
        if (q.crowd) sim.sound(id, null, { area: CROWD_AREA, people: 150, ...(opts || {}) });
        else sim.sound(id, pos, opts);
      }
      if (q.caption && near(ctx, q.at, q.range)) sim.caption(q.caption, { id: q.id || 'g3', duration: Math.min(8, 3 + q.caption.en.length / 45) });
    });
  }
  // the hush: the crowd falls silent at the magrefah (and the afternoon's withdrawal) until the prostration
  for (const h of D.hush) {
    if (crossed(S, h[0])) cueAt(S, `hush:${Math.round(h[0] * 10)}`, h[0], () => hush(ctx, h[1] - h[0]));
  }
  // the concerts: each part as its moment passes — the sections are spread over the song's window (g3/plan.js
  // spreadTimeline), so ctx.audio.libation's back-to-back order is not used; the 'choir' loop carries each section on
  for (const L of D.libs) {
    const T = L.T, k = Math.round(T.L0 * 10);
    for (let s = 0; s < 3; s++) {
      if (crossed(S, T.sets[s])) cueAt(S, `lib-set:${L.key}:${s}:${k}`, T.sets[s], () => sim.sound('trumpet-set', s === 0 ? L.at.table : L.at.benArza));
      if (crossed(S, T.prost[s])) cueAt(S, `lib-prost:${L.key}:${s}:${k}`, T.prost[s], () => sim.sound('crowd-prostrate', null, { area: CROWD_AREA, people: 150 }));
      if (crossed(S, T.ch[s][0])) cueAt(S, `lib-song:${L.key}:${s}:${k}`, T.ch[s][0], () => sim.sound('choir-psalm', L.at.duchan, { section: s, style: T.style, psalm: T.psalm, ...(L.audio.caption === false ? { caption: false } : {}) }));
    }
    for (let j = 0; j < T.cym.length; j++) if (crossed(S, T.cym[j])) cueAt(S, `lib-cym:${L.key}:${j}:${k}`, T.cym[j], () => sim.sound('cymbal', L.at.benArza));
  }
}

/**
 * The 'choir' loop of the section being sung, after its choir-psalm cue's opening verses (T.loop): a level, like the
 * hush, so it also sounds after a jump into a section; off while paused or above 8× (the sections pass in seconds) ⚙
 */
function choir(ctx, S, D, t) {
  const A = ctx.audio;
  if (!A?.loop) return;
  const tm = ctx.time;
  const speed = tm?.paused ? 0 : (tm?.speed ?? 1);
  let L = null, s = -1;
  if (speed > 0 && speed <= 8) {
    for (let i = 0; i < D.libs.length && !L; i++) {
      const lp = D.libs[i].T.loop;
      if (!lp) continue;
      for (let j = 0; j < 3; j++) {
        const w = lp[j];
        if (w && since(t, wrap(w[0])) < w[1] - w[0]) { L = D.libs[i]; s = j; break; }
      }
    }
  }
  const key = L ? `${S.planGen}:${L.key}:${s}` : '';
  if (key === S.choirKey) return;
  S.choirKey = key;
  stopChoir(S);
  if (!L) return;
  try { S.choir = A.loop('choir', L.at.duchan, { section: s, psalm: L.T.psalm, style: L.T.style }) || null; } catch { S.choir = null; }
}
function stopChoir(S) {
  if (S.choir) { try { S.choir.stop(2); } catch { /* audio gone */ } }
  S.choir = null;
}

function hush(ctx, minutes) {
  const amb = ctx.audio?.ambience;
  if (!amb?.hush) return;
  const speed = Math.max(0.05, ctx.time?.speed ?? 1);
  try { amb.hush((minutes * 60) / speed + 4); } catch { /* audio off */ }
}

/** after a jump into a hush window the silence holds for what remains of it (a level, not a cue) */
function rehush(ctx, S, D, t) {
  for (const h of D.hush) {
    const d = since(t, wrap(h[0])), L = h[1] - h[0];
    if (d < L) { hush(ctx, L - d); return; }
  }
}

function near(ctx, at, range) {
  const p = ctx.player?.position;
  if (!p || !at) return false;
  const w = m2w(at[0], at[1], at[2] ?? 0);
  return Math.hypot(p.x - w.x, p.z - w.z) < range;
}
