// The altar through the evening and the night (report Part VIII §28 row 1; Rambam MK 4:2–3, TuM 1:6–7; Tamid 2:1;
// Zevachim 9:6; Berachot 1:1; Megillah 2:6). Events served (choreo 'altar-night'):
//   fats-burning           the great pile burns all night with the day's limbs and fats; the fire alone when no one tends it.
//   evening-altar          (weekday) four kohanim from the end of the afternoon service until midnight: the last limbs and
//                          fats carried up the ramp's east half from where they lie salted on its lower west half
//                          (Tamid 4:3) and laid on the fire; the pile tended with forks; a log now and then ⚙; a limb that
//                          springs off is put back before midnight (Zevachim 9:6).
//   friday-last-fats       (Friday) the same, until sunset only: the end of a weekday's offerings does not override
//                          Shabbat (Rambam TuM 1:7 with the Kesef Mishneh; Yoma 46a); they go in to sleep and the pile is
//                          left to burn by itself through Friday night.
//   shabbat-evening-altar  (Shabbat) three kohanim put Shabbat's own limbs and fats on the fire before sunset and arrange
//                          them (Rambam MK 4:3); after it they only tend them, until midnight.
//   late-turning           after midnight nothing new goes on; one kohen turns what lies there now and then (TuM 1:6).
//   night-turning          the same in the small hours (not on Shabbat's: Friday night is left alone); he goes in to
//                          immerse before the officer comes (moked-night picks him up at the Moked's wicket).
//   shabbat-altar-day      (Shabbat, between the services) the morning tamid's and the musaf's limbs burn on the great
//                          pile in their day (Rambam MK 4:3); now and then one or two kohanim come out of Beit HaMoked,
//                          take forks and tend the pile (Tamid 2:1; TuM 1:6) ⚙ — who did so by day is not recorded.
// The kohanim are in the four white garments, barefoot (on duty). The crew's men go to sleep in Beit HaMoked (the shared
// plan, g1/plan.js); every pose is a pure function of (t, date). The great pile's fire is a shared want (sim.fireWant):
// this module's level in its night window, sinking before dawn to the embers terumat-hadeshen finds at the muchni (its
// first level, EMBERS), so the two windows of wants meet; by day on Shabbat only the flare of the tending.
import { nightPlan, LEFT } from './g1/plan.js';
import { makePools, stage, runCues, windowAmount, FreeProps } from './g1/stage.js';
import { EMBERS } from './terumat-hadeshen.js';
import { within, since, clamp, smooth, upperBound, wrap, span } from '../lib/core.js';
import { CUE_LEAD } from '../lib/cue.js';
import { altarNight as inspectHooks } from './describe/dawn.js';

const FIRES = { great: 'altar.maarachah.great', inner: 'altar.maarachah.great.inner' };
const INNER_DEFAULT = 0.9;                         // the inner pile as the altar builder lights it (altar/fire.js)
/** the limb still unconsumed at dawn, as the altar's fire knows it: terumat-hadeshen draws it aside (Tamid 2:1) */
export const LAST_LIMB = 'last-limb';
const TEXT = {
  limbsUp: { en: 'The last of the day\'s limbs and fats go up the ramp and onto the great pile; the kohanim tend it with forks (Rambam MK 4:2; Tamid 2:1)', he: 'מַעֲלִין אֵבָרִים וּפְדָרִים לַמַּעֲרָכָה' },
  spring: { en: 'A limb has sprung off the fire: before midnight it is put back (Zevachim 9:6)', he: 'אֵבָרִים שֶׁפָּקְעוּ מֵעַל גַּבֵּי הַמִּזְבֵּחַ, קֹדֶם לַחֲצוֹת — יַחֲזִיר' },
  midnight: { en: 'Midnight: nothing more is put on the fire; what lies on it is turned until the morning (Rambam MK 4:2; TuM 1:6)', he: 'אֵין מַקְטִירִין אַחַר חֲצוֹת, אֲבָל מְהַפְּכִין' },
  fridaySunset: { en: 'Sunset on Friday: the day\'s fats may not go on the fire on Shabbat. The pile burns by itself through the night (Rambam TuM 1:7)', he: 'אֵין סוֹף עוֹלַת חֹל קָרֵב בְּשַׁבָּת' },
  shabbatSunset: { en: 'Shabbat\'s own limbs and fats are on the fire, put there in their time (Rambam MK 4:3); after Shabbat they are tended until midnight', he: 'אֵין מְאַחֲרִין אוֹתָן לְמוֹצָאֵי שַׁבָּת' },
};

export default {
  id: 'altar-night',
  // inspect hooks (console-design §6.2): who each figure is and what it is doing; no behaviour change
  describe: inspectHooks.describe,
  locate: inspectHooks.locate,
  lead: 2.5,        // the evening crew come out of Beit HaMoked 2.3 min before evening-altar (g1/plan.js CREW_LEAD)
  lag: 3,
  importance: 2,

  init(ctx, events, sim) {
    sim.setBounds([195, 268, 14], [245, 345, 32]);
    return {
      pools: makePools(sim, ['young:k'], 2, { 'young:k': { prop: 'fork' } }),
      wicket: sim.door('azarah.gate.moked.pishpash'),
      props: new FreeProps(ctx),
      plan: null, cues: [], fireWin: null,
      fmt: (m) => ctx.time?.format?.(m) ?? '--',
      n: 0, level: NaN,
    };
  },

  update(ctx, state, t, dt, sim) {
    const P = nightPlan(ctx, sim);
    if (state.plan !== P) prepare(ctx, state, P, sim);
    state.n = stage(ctx, sim, state.pools, P, 'altar', t);
    state.props.update(t);
    const a = windowAmount(t, P.altar.wicket, 0.2);
    if (a > 0) state.wicket.set(a);
    fire(state, P, t, sim);
    runCues(ctx, sim, state, state.cues, 'altar');
  },

  release(ctx, state) {
    state.props.hide();
    state.level = NaN;
  },

  debug(s) {
    const P = s.plan, f = s.fmt;
    if (!P) return 'no plan';
    const T = P.T, A = P.altar;
    return `figures ${s.n} · eve ${T.eve ? `${T.eve.id} ${f(T.eve.t0)}–${f(T.eve.t1)} crew ${P.crew.length}` : '-'} · carries ${A.carries?.length ?? 0} wood ${A.woods?.length ?? 0} · late ${T.late ? f(T.late[0]) : '-'} · night ${T.nightTurn ? 'yes' : 'no'}${A.day ? ` · Shabbat day ${A.day.visits.length} visits` : ''} · fire ${Number.isFinite(s.level) ? s.level.toFixed(2) : '-'}`;
  },
};

function prepare(ctx, state, P, sim) {
  state.plan = P;
  const A = P.altar, T = P.T, ap = P.A;
  // free props: the limbs lying salted on the ramp until carried up; on the fire from the toss until burnt ⚙; and, in
  // the small hours, what still lies on the fire from the evening (none left by the time terumat-hadeshen clears it)
  const mu = sim.schedule.byId('muchni');
  const items = [];
  for (const s of A.stack) items.push({ name: s.name, at: s.at, h: s.h, show: [s.from, s.until ?? s.from] });
  // on the fire (world/altar/burning.js, ctx.altarFire): each where it settles on the logs, from the throw until it is ash.
  // The evening's last three are still there after midnight (LEFT: Tamid 2:1 "the limbs and fats not consumed since
  // evening"), turned with the fork (TuM 1:6), consumed one by one through the small hours ⚙; the last is terumat-
  // hadeshen's at dawn. The small hours show the evening before as this evening goes
  const small = T.nightTurn || P.T.fats, wake = Number.isFinite(mu?.t0) && mu.t0 < 720 ? mu.t0 : 300;
  const burnOf = (p) => (p.persist ? (p.persist < LEFT.length ? Math.min(wake - 2, 80 * p.persist + (T.nightTurn ? 60 : 0)) : wake + 110) + 1440 - p.t : undefined);
  const laid = A.pile.map((p, i) => ({ name: p.name, t: p.t, from: p.from, h: p.h, near: p.near, burn: burnOf(p), seed: 0x6a00 + i, night: true, persist: p.persist, tag: p.persist === LEFT.length ? `${LAST_LIMB}~` : undefined }));
  const kept = laid.filter((p) => p.persist);
  // each visit turns one of them, in turn
  A.turns.slice().sort((a, b) => a - b).forEach((t, i) => { if (kept.length) (kept[i % kept.length].turns ||= []).push(t >= 720 ? t : t + 1440); });
  const eve = small ? laid.map((p) => ({ ...p, t: p.t - 1440, turns: p.turns?.map((q) => q - 1440), tag: p.persist === LEFT.length ? LAST_LIMB : undefined })) : [];
  ctx.altarFire?.lay('night', [...laid, ...eve]);
  // the evening's wood, each log from the hand that lays it (world/altar/wood-live.js)
  ctx.movables?.get?.('altar.maarachah.great.pile')?.userData?.night?.(A.wood || []);
  state.props.set(items);
  // the fire's window: from sunset (fats-burning) until terumat-hadeshen's wants begin (muchni.t0 − 0.5); in its last
  // minutes (from `back`) the pile sinks to the embers that module starts from ⚙
  const fw = P.fire?.window;
  state.fireWin = fw ? {
    w: [fw[0], Number.isFinite(mu?.t0) ? wrap(mu.t0 - 0.5) : fw[1]],
    back: Number.isFinite(mu?.t0) ? wrap(mu.t0 - 9) : wrap(fw[1] - 8),
  } : null;
  // captions
  const c = [];
  const near = [ap.gx, ap.gy, ap.Zt];
  if (A.tosses?.length && T.eve) c.push({ key: `altar-up:${Math.round(T.eve.t0 * 10)}`, t: Math.max(A.tosses[0], T.eve.t0 + CUE_LEAD), caption: TEXT.limbsUp, at: near, range: 60, owner: 'altar' });
  if (A.spring) c.push({ key: `altar-spring:${Math.round(A.spring.t * 10)}`, t: A.spring.tPick, caption: TEXT.spring, at: near, range: 60, owner: 'altar' });
  if (T.late) c.push({ key: `altar-midnight:${Math.round(T.late[0] * 10)}`, t: T.late[0] + CUE_LEAD, caption: TEXT.midnight, at: near, range: 70, owner: 'altar' });
  if (T.eve?.friday) c.push({ key: `altar-friday:${Math.round(T.eve.t1 * 10)}`, t: T.eve.t1 + 0.3, caption: TEXT.fridaySunset, at: near, range: 70, owner: 'altar' });
  if (T.eve && T.eve.n === 3 && Number.isFinite(T.sunset)) c.push({ key: `altar-shabbat:${Math.round(T.sunset * 10)}`, t: T.sunset + 0.3, caption: TEXT.shabbatSunset, at: near, range: 70, owner: 'altar' });
  state.cues = c;
}

/**
 * The great pile's fire, this module's wants (sim.fireWant; fx eases toward them): full with the evening's work, a flare
 * as a limb or a log goes on; lower in the small hours as what lies on it burns down, lower still on Friday night when no
 * one tends it ⚙; in the last minutes before the muchni it sinks to the embers terumat-hadeshen's wants start from. On
 * Shabbat by day (shabbat-altar-day) only the flare as the pile is stirred: the builder's level otherwise.
 */
function fire(state, P, t, sim) {
  state.level = NaN;
  const W = state.fireWin;
  if (W && within(t, W.w[0], W.w[1])) {
    const T = P.T, quiet = P.fire.quiet;
    let base = 1;
    // after midnight (and in the small hours) the fire sinks as what lies on it burns down ⚙
    const mid = Number.isFinite(T.midnight) ? T.midnight : 1400;
    if (t >= mid || t < 720) base = 1 - (quiet ? 0.3 : 0.16) * smooth(0, 150, since(t, mid));
    const flare = flareAt(P.fire.tosses, t, 0.22);
    const v = clamp(base + flare, 0, 1.25);
    let great = clamp(v), inner = clamp(v * INNER_DEFAULT + flare * 0.5);
    // the clearing is near: down to the embers the clearer finds (terumat-hadeshen's first level)
    if (within(t, W.back, W.w[1])) {
      const k = smooth(0, span(W.back, W.w[1]), since(t, W.back));
      great += (EMBERS.great - great) * k;
      inner += (EMBERS.inner - inner) * k;
    }
    state.level = great;
    sim.fireWant(FIRES.great, great);
    sim.fireWant(FIRES.inner, inner);
    return;
  }
  const D = P.altar.day;
  if (D && within(t, D.window[0], D.window[1])) {
    const flare = flareAt(D.tosses, t, 0.14);
    state.level = 1 + flare;
    if (flare > 0.002) sim.fireWant(FIRES.inner, clamp(INNER_DEFAULT + flare * 0.5));
  }
}

/** the flare as a limb, a log or a stirring goes in at tosses[] (sorted minutes): `peak`, decaying over ~1.2 min ⚙ */
function flareAt(ts, t, peak) {
  let flare = 0;
  for (let i = Math.max(0, upperBound(ts, t) - 3); i < ts.length && ts[i] <= t; i++) {
    const e = t - ts[i];
    if (e >= 0 && e < 4) flare = Math.max(flare, peak * Math.exp(-e / 1.2));
  }
  return flare;
}
