// The kohen in the nazirites' chamber (Nazir 6:9): the cooked foreleg from palm to palm (chambers-daily.js: the nazir's companion has
// it out of the pot by the returned minute), then a loaf and a wafer from the basket on the table onto his other palm.
import { SitePath } from '../../lib/path.js';
import { part } from '../g5/track.js';
import { GIVE } from '../../../people/clips.js';

/** K: his track, standing at giveK (GIVE.apart before the companion, facing him); atTable: his place at the table → the minute they meet */
export function fetchForeleg(K, { giveK, atTable }) {
  const LEG = { prop: 'limb_foreleg' }, BOTH = { prop: 'limb_foreleg', prop2: 'chavitin' };
  K.holdFor(0.12, { pose: 'stand', h: 90 });
  const t = K.t, path = new SitePath([giveK, [giveK[0] - 0.6, atTable[1] + 1.6, 6], atTable]);
  K.holdFor(0.045, { pose: 'give_limb', ph: part(0, GIVE.at), h: 90 });
  K.holdFor(0.035, { pose: 'give_limb', ph: part(GIVE.at, 1), h: 90, ...LEG });
  K.walkRoute({ path, near: new Uint8Array(3), length: path.length }, { speed: 0.8, pose: 'carry_limb_walk', ...LEG });
  K.holdFor(0.05, { pose: 'carry_limb', h: 180, ...LEG });
  K.holdFor(0.03, { pose: 'reach_table', ph: part(0, 0.55), h: 180, ...LEG });
  K.holdFor(0.025, { pose: 'reach_table', ph: part(0.55, 1), h: 180, ...BOTH });
  K.holdFor(0.05, { pose: 'carry_limbs', h: 180, ...BOTH });
  return t;
}
