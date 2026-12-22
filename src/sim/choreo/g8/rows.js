// The rows of kohanim (Pesachim 5:5–6; Rambam KP 1:14): one row all with silver bowls and one all with gold. The receiver
// gives a full bowl to the man at the head of the row and takes an empty one from him; so it goes from hand to hand, the
// full ones down and the empty ones back, and the man by the altar casts it once at the base. A pure function of the clock:
// every full bowl is a wave that runs down the row, a man each ROW.sec seconds (people/festival-clips.js row_hand_l / _r).
import { ROW } from '../../../people/festival-clips.js';
import { AMAH } from '../../../core/units.js';
import { landing } from '../../../people/contents.js';
import { setProps, clipMin, landMin } from '../g2/lib.js';
import { markItems } from '../g2/blood.js';

const TAU = ROW.sec / 60, HALF = TAU / 2;
const APART = ROW.apart / AMAH;
export const FULL = 0.72;

export class BowlRow {
  /** x: the row's line; y0: the last man's place, by the altar; n: men; all face east. vessel: 'mizrak_silver' | 'mizrak_gold';
   *  base: [Y, Z] of the altar's base where it is cast */
  constructor(pool, first, { x, y0, n, vessel, base, seed = 0 }) {
    Object.assign(this, { pool, first, x, y0, n, vessel, base, seed, waves: [], marks: [] });
    this.full = `${vessel}:blood/${FULL}`;
    this.casts = [-0.7, 0.25, 0.9, -0.2, 0.55].map((d) => landing(`${vessel}:blood/${FULL}>0`, x + d, base[0], base[1]));
  }
  /** where the man who brings the full bowl stands to give it to the head of the row */
  get head() { return [this.x, this.y0 + this.n * APART, 16]; }
  place(i) { return [this.x, this.y0 + (this.n - 1 - i) * APART, 16]; }
  /** the minutes a full bowl comes to the head of the row, in order, at least 9 seconds apart */
  setWaves(list) { this.waves = [...list].sort((a, b) => a - b); return this; }
  castAt(w) { return w + (this.n - 1) * TAU + HALF + 0.022; }
  /** what the casts leave on the base (FreeProps items): the first few stay, the rest fall on them */
  items(tEnd) {
    return this.waves.slice(0, 5).flatMap((w, k) => markItems([{ X: this.x + [-0.7, 0.25, 0.9, -0.2, 0.55][k], Y: this.base[0] - 0.1, Z: this.base[1] + 0.012, h: 180 + k * 40 }], true, this.castAt(w) + landMin('throw', 1.4), tEnd));
  }
  update(t) {
    for (let i = 0; i < this.n; i++) {
      const slot = this.pool.slot(this.first + i), p = this.place(i), last = i === this.n - 1;
      slot.show().place(p[0], p[1], p[2]).scale(1);
      let h = 90, pose = 'hold_bowl', ph, r = this.vessel, l = null;
      for (let k = 0; k < this.waves.length; k++) {
        const ex = this.waves[k] + i * TAU, u = t - ex;
        if (u < -HALF) break;                                     // (waves come in order)
        if (u < HALF) {                                           // from the man on his left
          ph = u / TAU + 0.5; pose = 'row_hand_l';
          const mine = ph < ROW.at ? this.vessel : ph < ROW.over ? null : this.full;
          r = mine; l = ph >= ROW.at && ph < ROW.over ? this.full : null;
          break;
        }
        if (!last && u < HALF + TAU) {                            // to the man on his right
          ph = (u - TAU) / TAU + 0.5; pose = 'row_hand_r';
          r = ph < ROW.at ? this.full : ph < ROW.over ? null : this.vessel;
          l = ph >= ROW.at && ph < ROW.over ? this.vessel : null;
          break;
        }
        if (last && u < HALF + 0.075 + clipMin('throw')) {        // by the altar: he turns to it, casts, and turns back
          const v = u - HALF, T = clipMin('throw'), turn = 0.022;
          if (v < turn) { h = 90 + 90 * ease(v / turn); r = this.full; }
          else if (v < turn + T) { h = 180; pose = 'throw'; ph = (v - turn) / T; r = this.casts[k % this.casts.length]; }
          else h = 180 - 90 * ease((v - turn - T) / 0.053);
          break;
        }
      }
      slot.heading(h).pose(pose, ph);
      setProps(slot, r, l);
    }
  }
}
const ease = (k) => { const q = Math.min(1, Math.max(0, k)); return q * q * (3 - 2 * q); };
export { APART as ROW_APART, TAU as ROW_TAU, HALF as ROW_HALF };
