// The innards rinsed at a marble table (Tamid 4:2 "they rinse it three times at the least on the marble tables"), shared by
// the temidim and the Shabbat musaf. Not a choreo module itself.
import { ahead, clipMin } from './lib.js';
import { restOf, standFor } from '../../lib/hands.js';
import { landing } from '../../../people/contents.js';

/**
 * Script `s` comes with the innards in their dish by `way` to the table (C: the middle of its top, stand: before it on its
 * north, facing it): the dish set down, the innards drawn out of it onto the marble, and then three times water from the
 * bowl that stands there over them, and rubbed with both hands (people's 'rinse') ⚙ the water stood ready there; the dish
 * filled and taken up again. o.items: the free props' list; o.until: when the rubbing ends; o.jug: the minutes the bowl
 * stands there. Returns the minutes the innards lie on the table.
 */
export function rinseInnards(s, { C, stand, way, items, until, jug }) {
  const IN = ['entrails_bazach', null], Z = stand[2], jugAt = [C[0] - 0.85, C[1] + 0.3, C[2]];
  const by = [stand[0] + 0.62, stand[1], Z], dish = restOf('entrails_bazach', by, 180, C[2], true).at, spread = ahead(stand, 180, 0.42, 0, C[2]), js = standFor('bowl', jugAt, 180, Z, true);
  const put = (name, a, b, q) => items.push({ name, show: [a, b], keys: [{ t: a, X: q[0], Y: q[1], Z: q[2], h: 0 }] });
  const half = clipMin('reach_table');
  const down = (props) => { s.act(0.55 * half, { pose: 'reach_table', phase: [0, 0.55], heading: 180, props }); return s.now(); };
  const up = (props) => s.act(0.45 * half, { pose: 'reach_table', phase: [0.55, 1], heading: 180, props });
  s.walk([...way, by], { speed: 0.9, pose: 'carry_walk', props: IN });
  const a0 = down(IN);
  up(null);
  const a1 = down(null);
  up(null);
  const WATER = [0.9, 0.62, 0.34, 0.06];
  let stood = jug[0];
  for (let q = 0; q < 3; q++) {
    const w = `bowl:water/${WATER[q]}`, e = `bowl:water/${WATER[q + 1]}`;
    s.walk([js], { speed: 0.6 });
    const got = down(null);
    put(w, stood, got, jugAt);
    up([w, null]);
    s.walk([stand], { speed: 0.6, pose: 'carry_walk', props: [w, null] });
    s.once('pour', { heading: 180, props: [landing(`${w}>${WATER[q + 1]}`, spread[0], spread[1], spread[2] + 0.1), null] });
    s.walk([js], { speed: 0.6, pose: 'carry_walk', props: [e, null] });
    stood = down([e, null]);
    up(null);
    s.walk([stand], { speed: 0.6 });
    s.until(a1 + ((until - a1) / 3) * (q + 1), { pose: 'rinse', phase: { cycle: 2 }, heading: 180 });
  }
  put(`bowl:water/${WATER[3]}`, stood, jug[1], jugAt);
  s.walk([by], { speed: 0.6 });
  const b1 = down(null);
  put('entrails_bazach', a0, a1, dish); put('entrails', a1, b1, spread); put('entrails_bazach_empty', a1, b1, dish);
  up(IN);
  return [a1, b1];
}
