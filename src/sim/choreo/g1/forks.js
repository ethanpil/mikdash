// The shovels and forks of the altar lie in one row with the service vessels west of the ramp (Tamid 2:1; Shekalim 6:4) ⚙
// place, between the way past the tables and the open channel: heads to the west, each taken up by a man who stands north of it, facing south.
// The men of the morning (terumat-hadeshen) and those who tend the fire in the evening and at night (altar-night) take
// them from the same places: which forks are out at a minute is kept here, so that none lies there while it is in a hand.
import { restOf } from '../../lib/hands.js';

export const TOOLS = 9;                    // eight brothers and the one who leads them ⚙; the odd ones and the last are forks
const X = 202.75, Y = 278.2, STEP = 1.25, Z = 16;
export const toolStand = (i) => [X, Y + STEP * i, Z];
export const toolRest = (i, name) => restOf(name, [X, Y + STEP * i, Z + 0.02], 180).at;
export const TOOL_H = 180;
/** the fork the k-th of the evening's and the night's men takes (0–3) */
export const nightFork = (k) => 1 + 2 * k;

const out = new Map();                     // tool index → [[minute taken, minute laid back], …] of the day's clock
export function clearOut() { out.clear(); }
export function takenOut(i, a, b) { if (!out.has(i)) out.set(i, []); out.get(i).push([a, b]); }
export function isOut(i, t) {
  const L = out.get(i);
  if (L) for (let q = 0; q < L.length; q++) { const a = L[q][0], b = L[q][1]; if (a <= b ? t >= a && t < b : t >= a || t < b) return true; }
  return false;
}
