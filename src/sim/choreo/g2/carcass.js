// The beast on the hook, shared by every offering that is cut up there (the temidim, the musafim): what hangs at each
// moment, and where the men stand to it. Not a choreo module itself.
//
// Tamid 4:2–3: hung by the hock, flayed down to the breast; there the head is cut off and given to its winner, then the
// lower legs; the flaying is finished; the heart is torn and its blood let out; the fore legs, the right leg; it is opened
// and the innards given; the breast, the right flank, the neck, the left flank with the spine, the tail part, the left leg.
// Each part that a winner has taken is gone from what hangs (props.js carcassHungBody `cut`).
import { AMAH } from '../../../core/units.js';
import { ahead } from './lib.js';

const FIRST = { ewe: ['ewe_hung', 'carcass_flaying_ewe'], she_goat: ['she_goat_hung', 'carcass_flaying_she_goat'], lamb: ['lamb_hung', 'carcass_flaying'], ram: ['ram_hung', 'carcass_flaying_ram'], goat: ['goat_hung', 'carcass_flaying_goat'] };
/** the legs of the hung beast to the south-west: the flayer at its south, the takers at its west have them out of their way ⚙ */
const HUNG_H = 225;

/** free props (FreeProps items) on the hook at `at` over the minutes `c` of one cutting-up (a stage left out is skipped) */
export function hungItems(kind, at, c) {
  const k = /goat/.test(kind) ? '_goat' : kind === 'ram' ? '_ram' : '', [hung, flaying] = FIRST[kind] || FIRST.lamb;
  const L = [[hung, c.hang], [flaying, c.hang + 0.4 * (c.head - c.hang)], [`carcass_headless${k}`, c.head], [`carcass_bare${k}`, c.hide], [`carcass_cut1${k}`, c.forelegs], [`carcass_cut2${k}`, c.rleg],
    [`carcass_cut3${k}`, c.breast], [`carcass_cut4${k}`, c.rflank], [`carcass_cut5${k}`, c.neck], [`carcass_cut6${k}`, c.lflank], [`carcass_cut7${k}`, c.tail]].filter((x) => Number.isFinite(x[1]));
  return L.map(([name, t], i) => ({ name, show: [t, L[i + 1]?.[1] ?? c.lleg], keys: [{ t, X: at[0], Y: at[1], Z: at[2], h: HUNG_H }] }));
}

/** the flayer: his knife and his left hand on it, at its south-south-east; the pillar is behind it, the takers at its west ⚙ */
export const FLAY = { h: 340, d: 0.53 };
export const flayStand = (hook, Z) => ahead([hook[0], hook[1], Z], FLAY.h, -FLAY.d, 0);
/** the man who takes a part as it is cut: his palm(s) under it (reach_table_limb(s)); side −1: into his left hand, he holds one already */
export const TAKE = { h: 78, d: 0.66 };
export const takeStand = (hook, Z, side = 0) => ahead([hook[0], hook[1], Z], TAKE.h, -TAKE.d, side ? -0.17 * side : 0.04);

/** two kneel and hold the bound beast (hold_legs), both palms on it: metres [east, north] of its place and the way they
 *  face, as it lies with its head to the south — one over its hindquarters from the north, one over its flank from the
 *  west; its throat, and the side of the slaughterer on its east, stay free (measured: touch-check.mjs) */
const HOLD = [[0, 0.7, 200], [-0.65, 0.4, 110]];
export const holdStand = (spot, i, Z = spot[2], k = 1) => [spot[0] + (HOLD[i][0] * k) / AMAH, spot[1] + (HOLD[i][1] * k) / AMAH, Z];
export const holdHeading = (i) => HOLD[i][2];
