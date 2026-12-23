// Beit Avtinas compounds the incense (group G4; choreo 'beit-avtinas', event 'avtinas-compounding'). The event is
// 'occasional' — reference only, never on the daily clock (schedule.js: how often the incense was compounded is not
// given) — so this module stages it only if a date ever makes it active.
//   In their upper room over the Water Gate (Tamid 1:1; report lock #20) the house of Avtinas grinds and blends the
//   spices; as the grinder pounds he says "Grind it fine — fine, grind it", for the voice is good for the spices
//   (Keritot 6b). They come up the gatehouse's winding stair to the roof terrace and along it to the room's door.
import { rand } from '../lib/core.js';
import { crossed } from '../lib/cue.js';
import { PESTLE } from '../../people/chamber-clips.js';
import { AMAH } from '../../core/units.js';
import { Bench } from './g4/bench.js';
import { Itin, Troupe, daySeed, win, hm, observerNear } from './g4/lib.js';
import { addChamberPeople } from '../../people/chamber.js';
import { avtinas as inspectHooks } from './describe/courts.js';

const SEED = 0x6176;
// azarah.beit-avtinas: X 195.75–215.75, Y 258–263, floor +36; worktable along the south wall with four stone mortars,
// a stone bench along the north wall, the door at the east end (courts/azarah.js) ⚙
const STAIR_HEAD = [223.0, 261.6, 36];
const WAY = [STAIR_HEAD, [221.6, 261.7, 36], [216.6, 261.7, 36], [214.2, 261.6, 36]];
const POSTS = [
  { at: [198.75, 260.05, 36], face: 180, poses: ['pound', 'pound', 'pound', 'grind_pestle'] },   // pounding at a mortar
  { at: [205.95, 260.05, 36], face: 180, poses: ['grind_pestle', 'pound', 'grind_pestle', 'pound'] },
  { at: [202.0, 261.34, 35.9 + 0.0], face: 180, sit: true },          // sorting on the bench
];

export default {
  id: 'beit-avtinas',
  // inspect hooks (console-design §6.2): who each figure is and what it is doing; no behaviour change
  describe: inspectHooks.describe,
  locate: inspectHooks.locate,
  lead: 6,
  lag: 6,
  importance: 1,

  init(ctx, events, sim) {
    sim.setBounds([190, 250, 30], [230, 270, 48]);
    return { pool: sim.pool({ name: 'avtinas', role: 'kohen', count: 3, seed: SEED, importance: 1, prop: null, scale: 1 }), bench: new Bench(SEED), plan: null, planGen: -1, troupes: [], fmt: (m) => ctx.time?.format?.(m) ?? hm(m) };
  },

  update(ctx, state, t, dt, sim) {
    if (state.planGen !== sim.generation) {
      addChamberPeople(ctx);
      const W = win(sim, 'avtinas-compounding');
      const seed = daySeed(ctx, SEED);
      state.plan = { W, chants: [] };
      state.bench.reset();
      state.troupes = [];
      if (W) {
        const [w0, w1] = W, B = state.bench.place([205, 260.5, 36]), TAKE = 0.04;
        const planFn = (k) => {
          const S = POSTS[k];
          const it = new Itin();
          it.walkTo([...WAY, [S.at[0] + 1.2, 261.6, 36], [S.at[0], S.sit ? 261.6 : S.at[1], 36]], 1.0);
          const mark = it.T;
          let n = 0;
          if (S.sit) it.stand(Math.max(1, w1 - w0 - 0.5 * k), S.face, { pose: 'sit', at: [S.at[0], S.at[1], 35.9], ease: 0.012, prop: 'bowl' });
          else { // the pestle leans in the mortar until he takes it and after he has done
            const F = PESTLE.foot, lies = [S.at[0], S.at[1] + (PESTLE.z + F[0]) / AMAH, 36 + (PESTLE.y + F[1]) / AMAH], tIn = w0 + 0.6 * k - mark;
            const reach = (a, b, p, q) => { it.stand(TAKE * 0.5, S.face, { pose: 'pestle_take', phase: (x) => p + (0.5 - p) * x, prop: a, at: S.at, turn: false }); const m = tIn + it.T; it.stand(TAKE * 0.5, S.face, { pose: 'pestle_take', phase: (x) => 0.5 + (q - 0.5) * x, prop: b, at: S.at, turn: false }); return m; };
            it.stand(0.03, S.face, { pose: 'stand', at: S.at });
            B.lie('pestle', ...lies, S.face, 0, reach(null, 'pestle', 0, 1));
            const end = w1 - 0.5 * k - TAKE;
            while (tIn + it.T < end - 0.05) it.stand(Math.min(end - tIn - it.T, 0.6 + 1.6 * rand(seed, 'd', k, n)), S.face, { pose: S.poses[n++ % S.poses.length], prop: 'pestle', at: S.at, turn: false });
            B.lie('pestle', ...lies, S.face, reach('pestle', null, 1, 0), 1439.99);
          }
          it.walkTo([[S.at[0], S.sit ? 261.6 : S.at[1], 36], [S.at[0] + 1.2, 261.6, 36], ...[...WAY].reverse()], 1.0);
          it.done();
          return [{ t0: w0 + 0.6 * k - mark, T: it.T, it }];
        };
        state.troupes.push(new Troupe(state.pool, { plan: planFn, legs: (e) => e.it }));
        // the grinder's chant every few minutes while they pound (Keritot 6b)
        for (let c = w0 + 4; c < w1 - 2; c += 3 + 3 * rand(seed, 'c', Math.round(c))) state.plan.chants.push({ at: c, key: `chant:${Math.round(c * 10)}` });
      }
      for (const tr of state.troupes) tr.replan(sim.generation);
      state.planGen = sim.generation;
    }
    for (const tr of state.troupes) tr.update(ctx, sim, t);
    state.bench.update(ctx, t);
    if (!sim.crossing.ok) return;
    for (const c of state.plan.chants) {
      if (!crossed(state, c.at)) continue;
      sim.cueAt(c.key, c.at, () => {
        if (!observerNear(ctx, [204, 260.5, 36], 30)) return;
        sim.sound('grinder-chant', [199, 260, 37]);
        sim.caption({ en: '"Grind it fine — fine, grind it": the voice is good for the spices (Keritot 6b)', he: 'הָדֵק הֵיטֵב, הֵיטֵב הָדֵק' }, { id: 'avtinas', duration: 5 });
      });
    }
  },

  release(ctx, state) { state.bench.hide(); },
  dispose(ctx, state) { state.bench.dispose(); },

  debug(s) { return s.plan?.W ? `${s.fmt(s.plan.W[0])}–${s.fmt(s.plan.W[1])}` : 'not today (occasional)'; },
};
