// What a man's hands do with a thing depends on the thing: a pan and the ladle are taken by their handles, a basin by its
// rim. The scripts say 'reach_down' / 'reach_table' (down by 0.4 of the clip, up again from 0.7; clips.js) and the
// changes of props; here both halves of the movement get the clip that fits what is set down or taken up between them.
import { baseProp, RELEASE } from '../../people/contents.js';
import { HUMAN_CLIPS } from '../../people/clips.js';
import { clamp } from './core.js';

const LIMB = /^(limb|entrails|eimurim|solet$|chavitin$)/, LONG = /^(log|gizrin|branch|fork|magrefah|torch|shovel)/;
const SUFFIX = (n, m) => (LIMB.test(n || m || '') ? (n && m ? '_limbs' : '_limb') : /^machtah/.test(n || '') ? '_pan' : /^kaf(_covered)?$/.test(n || '') ? '_kaf' : '');
const isReach = (st) => /^(reach_(down|table)|give)$/.test(st.pose || '');
/** a part of a bow is no bow: it is a man bending to set down or take up (a whole one, [0, 1] or left to itself, is) */
const PART = (ph) => typeof ph === 'number' || (Array.isArray(ph) && Math.abs(ph[1] - ph[0]) < 0.75);
/** the pose of a step as staged: tz = the height (amot above his own floor) of what he reaches for, when it is known */
export const handPose = (pose, phase, tz) => (pose === 'bow' && PART(phase) ? (tz > 1 ? 'reach_table' : 'reach_down') : pose);

/**
 * The phase of a gesture of the hands staged over dMin minutes, elMin into them, for a phase range [a, b]: never slower than
 * a man makes it. What he casts or pours leaves his hand at the same moment as if the step had been stretched evenly; he
 * waits before it and stands on after it.
 */
const GESTURE = new Set(['throw', 'toss', 'toss_limb', 'toss_dish', 'pour', 'pour_low', 'pour_out', 'pour_pan', 'strike', 'lay_heavy', 'toss_heavy', 'give', 'give_limb', 'give_limbs', 'give_out', ...['down', 'table'].flatMap((w) => ['', '_pan', '_kaf', '_limb', '_limbs'].map((s) => `reach_${w}${s}`))]);
export function gesturePhase(pose, a, b, elMin, dMin) {
  const even = a + (b - a) * (dMin > 1e-9 ? clamp(elMin / dMin) : 1);
  if (!GESTURE.has(pose)) return even;
  const own = Math.abs(b - a) / (HUMAN_CLIPS[pose].rate * 60) * 1.12;
  if (!(dMin > own * 1.05)) return even;
  const r = RELEASE[pose]?.at[0] ?? (pose[0] === 'r' ? 0.55 : 0.5), f = clamp((r - a) / (b - a || 1));
  return a + (b - a) * clamp((elMin - f * (dMin - own)) / own);
}

/**
 * The same for an itinerary whose phases are functions (g1/util.js Track, g4/lib.js Itin): `at(leg, k)` = the leg's own
 * phase a fraction k through it, `min(leg)` its minutes, `held(leg)` its [right, left]; `play(leg, f)` takes the function
 * (minutes into the leg) → phase that replaces it. Changes the legs in place.
 */
export function fitLegs(legs, { at, min, held, play }) {
  const steps = [];
  for (const g of legs) {
    let pose = g.pose, phase = null;
    if (typeof g.phase === 'function' && /^(bow|give|reach_(down|table))$/.test(pose || '')) {
      const a = at(g, 0), b = at(g, 1), d = min(g);
      phase = [a, b];
      pose = handPose(pose, phase, g.table ? 2 : 0);
      if (pose !== 'bow') play(g, (m) => gesturePhase(g.pose, a, b, m, d));
    }
    steps.push({ g, pose, phase, props: held(g) });
  }
  fitReaches(steps);
  for (const s of steps) s.g.pose = s.pose;
  return legs;
}

/** steps: [{ pose, props: [right, left] }, …] in order; changes the pose names in place */
export function fitReaches(steps) {
  for (let i = 0; i < steps.length; i++) {
    if (!isReach(steps[i])) continue;
    // one movement: the run of reach steps from going down to coming up
    let j = i;
    const start = (st) => (Array.isArray(st.phase) ? st.phase[0] : st.phase ?? 0);
    while (j + 1 < steps.length && steps[j + 1].pose === steps[i].pose && start(steps[j + 1]) > 0.05) j++;
    let sfx = '';
    for (let q = i; q <= j && !sfx; q++) { const p = steps[q].props; if (p) sfx = SUFFIX(baseProp(p[0]), baseProp(p[1])); }
    if (steps[i].pose === 'give' && !/^_limb/.test(sfx)) sfx = '';
    if (sfx) for (let q = i; q <= j; q++) steps[q].pose += sfx;
    i = j;
  }
  return steps;
}

const AMAH_M = 0.48;
/**
 * Where a thing lies when a man at pos [X, Y, Z] facing heading (deg) sets it down or takes it up with reach_down or
 * reach_table: { at: [X, Y, Z], h } — a basin straight before him, a pan and the ladle with their handles to his hand.
 * z: the height it stands on (his own floor by default). side: 1 / -1 = the one of two limbs in his right / left hand.
 */
export function restOf(prop, pos, heading, z = pos[2], table = false, side = 0) {
  const s = SUFFIX(baseProp(prop)), fwd = (table ? 0.15 : 0) + (s === '_pan' ? 0.555 : s === '_kaf' ? 0.57 : s === '_limb' ? 0.47 : 0.41), right = side ? 0.17 * side : s === '_pan' || s === '_kaf' ? 0.1 : 0;
  const a = (heading * Math.PI) / 180, sn = Math.sin(a), cs = Math.cos(a);
  return { at: [pos[0] + (sn * fwd + cs * right) / AMAH_M, pos[1] + (cs * fwd - sn * right) / AMAH_M, z], h: heading };
}
/** … and the other way: where he stands, at the same heading, for a thing that lies at `at` */
export function standFor(prop, at, heading, z = at[2], table = false) {
  const r = restOf(prop, [0, 0, 0], heading, 0, table).at;
  return [at[0] - r[0], at[1] - r[1], z];
}
