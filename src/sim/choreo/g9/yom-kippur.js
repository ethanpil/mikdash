// Yom Kippur (Vayikra 16; Yoma 1–8; Rambam Avodat Yom HaKippurim). One High Priest does the whole of the day, so the module
// plans it as one (g9/yom-kippur-plan.js) and shows it whenever the clock is in it; the people stand and fall with him. On other dates
// it does nothing.
import { CourtCrowd } from '../festival/kit.js';
import { say } from '../g6/common.js';
import { prostPhase } from '../g3/plan.js';
import { layThrown } from '../../lib/throw.js';
import { smooth, within, wrap, since } from '../../lib/core.js';
import { AMAH } from '../../../core/units.js';
import { Cast, PROST } from './yk/stage.js';
import { buildDay, buildEve } from './yom-kippur-plan.js';
import { musafStage } from './yk/musaf.js';
import { goatRamp, crowdsOut } from './yk/out.js';

const KOHANIM = [
  { min: [233.6, 351], max: [241.4, 384], z: 16, heading: 262 },
  { min: [233.6, 266], max: [241.4, 293], z: 16, heading: 292 },
];

export default {
  importance: 5,
  always: true,
  init(ctx, events, sim) {
    sim.setBounds([60, 250, 0], [510, 430, 40]);
    const C = new Cast(ctx, sim);
    return {
      C, stages: null, ramp: null, out: null, gen: -1, plan: null, smoke: [], veil: null, veilKey: -1, cur: {},
      sheets: { mayim: sim.door('curtain:azarah.mikveh.mayim-roof.screen'), parvah: sim.door('curtain:azarah.chamber.parvah.screen') },
      people: [
        new CourtCrowd(sim, 'israelNorth', { count: 60, seed: 90 }), new CourtCrowd(sim, 'israelSouth', { count: 60, seed: 91 }),
        ...KOHANIM.map((a, i) => new CourtCrowd(sim, a, { count: 34, seed: 92 + i, roles: { kohen: 1 } })),
        new CourtCrowd(sim, 'womenWest', { count: 50, seed: 95, roles: { israelite: 3, woman: 3, child: 0.5 } }),
      ],
    };
  },
  update(ctx, S, t, dt, sim) {
    if (S.gen !== sim.generation) {
      S.gen = sim.generation;
      const occ = ctx.time.occasions || [];
      S.C.begin();
      S.plan = null;
      try {
        if (occ.includes('yom-kippur')) S.plan = buildDay(S.C, sim, ctx);
        else if (occ.includes('erev-yom-kippur') && buildEve) S.plan = buildEve(S.C, sim, ctx);
      } catch (e) { console.error('[sim:yom-kippur] plan failed', e); S.C.begin(); S.plan = null; }
      S.C.finish();
      layThrown(ctx, 'yom-kippur', S.C.lines());
      const he = S.plan?.heichal;
      ctx.__ykHeichal = he ? (D) => { he.merge(D); D.ashAside = S.plan?.ashAside; } : null;           // its incense and lamps are shown by ketoret-morning, whose they are
      const km = ctx.schedule?.runtime?.choreo?.('ketoret-morning')?.state;
      if (km && (S.plan?.heichal || S.had)) km.planGen = -1;
      S.had = !!he;
      // the musaf's animals and their men, the goat's ramp, the people outside the court: made with the first Yom Kippur
      if (S.plan?.musaf) {
        S.stages ||= { musaf: musafStage(ctx, sim, 'am'), rams: musafStage(ctx, sim, 'rams') };
        S.ramp ||= goatRamp(ctx);
        S.out ||= crowdsOut(sim);
      }
      for (const [k, st] of Object.entries(S.stages || {})) st.setPlan(S.plan?.[k] || null);
    }
    if (!S.plan) { hide(ctx, S, t); return; }
    const C = S.C, P = S.plan;
    C.run(t);
    for (const [slot, where, a, b] of P.wool || []) { const s = C.beasts.goat.slot(slot); if (s.want) s.actor?.setWool?.(within(t, wrap(a), wrap(b)) ? where : null); }
    for (const [k, w] of Object.entries(P.sheets || {})) {
      let v = 1;
      for (const [a, b] of w) { const m = since(t, wrap(a)), L = b - a; if (m < L + 0.4) v = Math.min(v, 1 - smooth(0, 0.3, m) * (1 - smooth(L, L + 0.4, m))); }
      S.sheets[k]?.set?.(v);
    }
    smoke(ctx, S, t, P.smoke || []);
    let ph = NaN;
    for (const p of C.prost) { ph = prostPhase(t, p, PROST); if (ph === ph) break; }
    if (P.court && within(t, wrap(P.court[0]), wrap(P.court[1]))) S.people.forEach((c) => (ph === ph ? c.show('prostrate', ph) : c.show('stand')));
    for (const st of Object.values(S.stages || {})) st.update(t);
    S.ramp?.show(!!P.ramp && within(t, wrap(P.ramp[0]), wrap(P.ramp[1])));
    for (const [k, w] of Object.entries(P.crowds || {})) if (within(t, wrap(w[0]), wrap(w[1]))) S.out[k].forEach((c) => (k === 'bull' && ph === ph ? c.show('prostrate', ph) : c.show('stand')));
    for (const c of C.cues) say(ctx, S, sim, c.key, wrap(c.t), c.at, c.text, { id: 'yom-kippur', dur: c.dur, range: c.range, sound: c.sound || null });
  },
  release(ctx, S) { hide(ctx, S, 0); },
  debug: (S) => (S.plan ? `${S.C.warn.length} warnings ${S.C.warn.slice(0, 4).join('; ')}` : 'idle'),
};

function hide(ctx, S, t) {
  S.C.props.hideAll();
  S.ramp?.show(false);
  for (const st of Object.values(S.stages || {})) st.hideAll();
  smoke(ctx, S, t, []);
}

/** the incense in the Holy of Holies: a staff to the beams, then over the whole house, until it is full (Yoma 53a) */
function smoke(ctx, S, t, list) {
  const fx = ctx.fx;
  if (!fx?.smokeColumn) return;
  let on = null, inc = 0, a = 0;
  for (const e of list) { const m = since(t, wrap(e.t0)), L = e.t1 - e.t0; if (m < L) { on = e; a = m; inc = smooth(0, 0.3, m) * (1 - smooth(e.full - e.t0 + 4, L, m)); } }
  inc = Math.round(inc * 50) / 50;
  if (inc > 0 && !S.column) {
    S.column = fx.smokeColumn({ pos: on.at, height: (61 - on.at[2]) * AMAH, width: 0.4, density: 0.95, kind: 'incense', rise: 0.6, spread: 1.6, diss: 0.07 });
    S.colV = -1;
    // one veil for the world: the Heichal's gives it over (ketoret-morning makes its own again when it needs it)
    const km = ctx.schedule?.runtime?.choreo?.('ketoret-morning')?.state;
    if (km) { km.veil = null; km.veilV = -1; }
    S.veil = fx.smokeVeil?.({ min: [96, 320.5, 22], max: [116.4, 340.5, 62], from: [on.at[0], on.at[1], on.at[2] + 2] }) || null;
  }
  if (S.column && inc !== S.colV) { S.colV = inc; if (inc <= 0) { S.column.remove(); S.column = null; S.veil?.remove(); S.veil = null; S.veilKey = -1; } else S.column.setIntensity(inc); }
  if (!S.veil || !on) return;
  const f = on.full - on.t0, L = on.t1 - on.t0, k = smooth(0.2, f, a) * (1 - smooth(f + 4, L, a)), key = Math.round(k * 200);
  if (key === S.veilKey) return;
  S.veilKey = key;
  S.veil.set(0.34 * k, 2 + 14 * k, 0.6 + 18 * k);
}
