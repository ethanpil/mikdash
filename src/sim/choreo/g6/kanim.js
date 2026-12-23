// The showbread's half-reeds and their props (Menachot 11:6; Rambam BhB 3:13–15, TuM 5:11): "from the eve of Shabbat he goes in,
// draws them out and lays them along the table", and "on the first day of the week he puts them back between the loaves".
// One kohen's whole work, act by act, and what is where at each minute: temple-duties moves the man, shabbat-showbread the
// Shulchan's own parts (the movable's kanim()). ⚙ that a layer's reeds are drawn in one pull, from the north; that they
// lie on the floor beneath the table; and that the four snifin are set aside beyond its ends meanwhile, out of the way of
// the stacks on Shabbat.
import { Script, SPEED, walkMin, ahead } from '../g2/lib.js';
import { places } from '../g2/places.js';
import { snifAside } from '../../../world/heichal/vessels.js';
import { g6places, ZH } from './common.js';

const REEDS = 'kanim_layer', BUNDLE = 'kanim_bundle', SNIF = 'snif';
const REACH = 0.495 / 0.48;          // from the table's north edge: the reeds' ends in his hand (people reed_pull_*)
const PROP = [0.24, 0.2];            // a snif in his right fist: metres before him, to his right (people hold_jug)
const at = (P, h) => { const p = ahead(P, h, -PROP[0], -PROP[1]); return [p[0], p[1], ZH]; };

/** the rite of the event `out` (true: taken out; false: put back) from minute t0; { script, steps: [[t, { in, laid, props, held }], …] } */
export function kanimPlan(ctx, out, t0) {
  const G = places(ctx), gz = G.gazit, H = g6places(ctx).heichal, b = H.sh, name = out ? 'kanim-out' : 'kanim-in';
  const stackX = [H.sxW, H.sxE], yN = b.max[1], yS = b.min[1], stand = (s) => [stackX[s], yN + REACH, ZH];
  const first = out ? 1 : 0, into = [gz.door, ...G.way.gazitToNW, ...H.stepsN(335.5), H.gateE, H.gateW, ...H.toNorth];
  const post = (s, k) => [stackX[s], k ? yS - 0.085 : yN + 0.085, ZH];
  const state = out ? { in: 10, laid: 0, props: 4, held: 0 } : { in: 0, laid: 10, props: 0, held: 0 }, steps = [], mark = (t, d) => { Object.assign(state, d); steps.push([t, { ...state }]); };
  const go = out ? [...into, stand(first)] : [...into, [b.min[0] - 1.6, yN + 1.3, ZH]];
  const S = Script.from(t0 - walkMin(gz.inside, go, SPEED.walk) - 0.03, gz.inside, 90, name);
  S.walk(go, { speed: SPEED.walk });
  const reeds = (s) => {
    S.walk([stand(s)], { speed: SPEED.slow });
    if (!out) lay(false);
    for (let q = 0; q < 5; q++) {
      const i = out ? 5 - q : q + 1, pose = `reed_pull_${i}`, left = (n) => (n > 0 ? BUNDLE : null);
      if (out) {
        S.once(pose, { heading: 180, phase: [0, 0.35], props: [null, left(q)] });
        mark(S.now(), { in: state.in - 1 });
        S.once(pose, { heading: 180, phase: [0.35, 1], props: [REEDS, left(q)] });
      } else {
        S.once(pose, { heading: 180, phase: [1, 0.35], props: [REEDS, left(4 - q)] });
        mark(S.now(), { in: state.in + 1 });
        S.once(pose, { heading: 180, phase: [0.35, 0], props: [null, left(4 - q)] });
      }
    }
    if (out) lay(true);
  };
  const lay = (down) => {
    S.once('reeds_lay', { heading: 180, phase: [0, 0.52], props: down ? [null, BUNDLE] : null });
    mark(S.now(), { laid: state.laid + (down ? 5 : -5) });
    S.once('reeds_lay', { heading: 180, phase: [0.52, 1], props: down ? null : [null, BUNDLE] });
  };
  // the props, the far one of each stack first when they are taken away; round the table's ends, clear of those already there
  const snif = (s, k) => {
    const h = k ? 0 : 180, P = post(s, k), Q = [...snifAside(b, s, k), ZH], [a, z] = out ? [P, Q] : [Q, P], w = s ? b.max[0] + 1.9 : b.min[0] - 1.9;
    const near = (y) => [Math.abs(S.cur[0] - w) < 3 ? w : S.cur[0], y, ZH], y0 = S.cur[1] > (yN + yS) / 2 ? yN + 1.5 : yS - 1.5, y1 = k ? yS - 1.5 : yN + 1.5;
    S.walk([...(y0 === y1 ? [] : [near(y0), [w, y0, ZH], [w, y1, ZH]]), at(a, h)], { speed: SPEED.walk });
    S.act(0.018, { pose: 'hold_jug', heading: h });
    mark(S.now(), { props: state.props + (out ? -1 : 0), held: 1 });
    S.act(0.008, { pose: 'hold_jug', heading: h, props: [SNIF, null] });
    S.shift(at(z, h), 0.035, { pose: 'walk', heading: h, props: [SNIF, null] });
    S.act(0.008, { pose: 'hold_jug', heading: h, props: [SNIF, null] });
    mark(S.now(), { props: state.props + (out ? 0 : 1), held: 0 });
    S.act(0.012, { pose: 'hold_jug', heading: h });
  };
  const props = out ? [[1, 1], [1, 0], [0, 1], [0, 0]] : [[0, 0], [0, 1], [1, 0], [1, 1]];
  if (out) { reeds(1); reeds(0); }
  for (const [s, k] of props) snif(s, k);
  if (!out) { S.walk([[b.max[0] + 1.9, yS - 1.5, ZH], [b.max[0] + 1.9, yN + 1.5, ZH]], { speed: SPEED.walk }); reeds(0); reeds(1); }
  S.walk([[S.cur[0] + 0.3, yN + 1.6, ZH]], { speed: SPEED.slow });
  S.act(0.08, { pose: 'stand', face: H.shC });
  S.walk([...into].reverse().concat([gz.inside]), { speed: SPEED.walk });
  return { script: S, steps };
}
/** the parts of the Shulchan at minute t of the plan, or null outside its hours */
export function kanimAt(plan, t) {
  if (!plan) return null;
  let v = null;
  for (const [u, s] of plan.steps) if (t >= u) v = s;
  return v;
}
/** the plan of today's event (Friday's or Sunday's), cached per runtime generation; null on other days */
export function kanimToday(ctx, sim) {
  const c = ctx.__g6kanim;
  if (c && c.key === sim.generation) return c.plan;
  let plan = null;
  for (const id of ['kanim-out', 'kanim-in']) {
    const e = ctx.schedule?.byId?.(id), on = id === 'kanim-out' ? ctx.time?.dayType === 'friday' : ctx.time?.dayType === 'weekday' && ctx.time?.weekday === 0;
    if (!on || !e || !Number.isFinite(e.t0)) continue;
    try { plan = { id, t0: (e.tPlan || [e.t0])[0], ...kanimPlan(ctx, id === 'kanim-out', (e.tPlan || [e.t0])[0] + 0.05) }; } catch (err) { console.warn('[sim] kanim plan failed', err); }
  }
  ctx.__g6kanim = { key: sim.generation, plan };
  return plan;
}
