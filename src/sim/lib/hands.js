// What a man's hands do with a thing depends on the thing: a pan and the ladle are taken by their handles, a basin by its
// rim. The scripts say 'reach_down' / 'reach_table' (down by 0.4 of the clip, up again from 0.7; clips.js) and the
// changes of props; here both halves of the movement get the clip that fits what is set down or taken up between them.
import { baseProp } from '../../people/contents.js';

const SUFFIX = (n) => (!n ? '' : /^machtah/.test(n) ? '_pan' : /^kaf(_covered)?$/.test(n) ? '_kaf' : '');
const isReach = (st) => /^reach_(down|table)$/.test(st.pose || '');

/** steps: [{ pose, props: [right, left] }, …] in order; changes the pose names in place */
export function fitReaches(steps) {
  for (let i = 0; i < steps.length; i++) {
    if (!isReach(steps[i])) continue;
    // one movement: the run of reach steps from going down to coming up
    let j = i;
    const start = (st) => (Array.isArray(st.phase) ? st.phase[0] : st.phase ?? 0);
    while (j + 1 < steps.length && steps[j + 1].pose === steps[i].pose && start(steps[j + 1]) > 0.05) j++;
    let sfx = '';
    for (let q = i; q <= j && !sfx; q++) for (const p of steps[q].props || []) { sfx = SUFFIX(baseProp(p)); if (sfx) break; }
    if (sfx) for (let q = i; q <= j; q++) steps[q].pose += sfx;
    i = j;
  }
  return steps;
}

const AMAH_M = 0.48;
/**
 * Where a thing lies when a man at pos [X, Y, Z] facing heading (deg) sets it down or takes it up with reach_down or
 * reach_table: { at: [X, Y, Z], h } — a basin straight before him, a pan and the ladle with their handles to his hand.
 * z: the height it stands on (his own floor by default).
 */
export function restOf(prop, pos, heading, z = pos[2], table = false) {
  const s = SUFFIX(baseProp(prop)), fwd = (table ? 0.15 : 0) + (s === '_pan' ? 0.555 : s === '_kaf' ? 0.57 : 0.41), right = s ? 0.1 : 0;
  const a = (heading * Math.PI) / 180, sn = Math.sin(a), cs = Math.cos(a);
  return { at: [pos[0] + (sn * fwd + cs * right) / AMAH_M, pos[1] + (cs * fwd - sn * right) / AMAH_M, z], h: heading };
}
/** … and the other way: where he stands, at the same heading, for a thing that lies at `at` */
export function standFor(prop, at, heading, z = at[2], table = false) {
  const r = restOf(prop, [0, 0, 0], heading, 0, table).at;
  return [at[0] - r[0], at[1] - r[1], z];
}
