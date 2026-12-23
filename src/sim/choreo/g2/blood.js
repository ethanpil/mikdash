// The blood on the altar: where the man stands, what he aims at and what is left there. Shared by every offering's
// staging (the temidim, the musaf, the individuals' offerings). Not a choreo module itself.
//
// An olah, asham and shelamim: "two gifts that are four", at the north-east corner and at the south-west, thrown from the
// vessel at the corner so that it lies on both its faces, below the red line; the rest poured on the southern base
// (Tamid 4:1; Zevachim 5:4–5; Middot 3:1). The base is cut away at the south-east, so those two corners are used (Zevachim
// 53b). At the south-west two holes in the base "like two thin nostrils" take the blood down to the channel (Middot 3:2).
import { landing } from '../../../people/contents.js';
import { headingOf } from './lib.js';

const OUT = 2.1;       // how far out from the wall's corner he stands, each way (amot): a throw of ≈ 0.8 m ⚙
const HIGH = 2.45;     // the blood's height on the wall over the court (amot): below the red line at 5 ⚙

/** corner 'ne' | 'sw' | 'nw' | 'se' of the altar's body (30 × 30, on the yesod) → { stand, h, face, at, marks } */
export function altarCorner(A, which, Z = 16) {
  const y = A.yesod, E = which.includes('e'), N = which.includes('n');
  const cx = E ? y.max[0] - 1 : y.min[0] + 1, cy = N ? y.max[1] - 1 : y.min[1] + 1, sx = E ? 1 : -1, sy = N ? 1 : -1;
  const stand = [cx + OUT * sx, cy + OUT * sy, Z];
  const at = [cx, cy, Z + HIGH];
  return {
    stand, at, face: [cx, cy], h: headingOf(stand[0], stand[1], cx, cy),
    // (a wall mark faces its own +z: heading + 180)
    marks: [{ X: cx + 0.012 * sx, Y: cy - 0.5 * sy, Z: at[2], h: E ? 270 : 90 }, { X: cx - 0.5 * sx, Y: cy + 0.012 * sy, Z: at[2] - 0.06, h: N ? 180 : 0 }],
  };
}

/** the southern base at the south-west, where the rest is poured: he stands south-west of it, facing north-east (stand: clear of the
 *  low run of the ramp's branch along the altar's south face, which is as high as the base) */
export function southernYesod(A, Z = 16) {
  const y = A.yesod, X = y.min[0] + 0.95, Y = y.min[1] + 0.45;
  return { at: [X, Y, Z + 1], stand: [y.min[0] - 0.62, Y - 0.6, Z], marks: [{ X, Y, Z: Z + 1.012, h: 60 }] };
}

/** free props (FreeProps items) for a mark left from tLand on: it stays the day long, until the altar is whitened */
export const markItems = (marks, floor, tLand, tEnd, what = 'blood') => marks.map((m) => ({ name: `_mark_${what}_${floor ? 'floor' : 'wall'}`, show: [tLand, tEnd], keys: [{ t: tLand, ...m }] }));

/** a vessel's prop string thrown at a corner: 'mizrak_silver:blood/0.8>0.5@…' */
export const thrown = (vessel, f0, f1, at, what = 'blood') => landing(`${vessel}:${what}/${f0}>${f1}`, at[0], at[1], at[2]);
