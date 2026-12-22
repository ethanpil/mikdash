// Yom Kippur's plan: every timeline of the day, built once a date (docs/decisions/festivals.md "Yom Kippur").
import { Z } from './yk/stage.js';
import { buildService } from './yk/service.js';

const H12 = (t, base) => base + ((((t - base) % 1440) + 2160) % 1440) - 720;
/** T(id): the minute an event begins today, unwrapped near sunrise */
export const minutesOf = (C, sim) => { const sr = C.ctx.time.zmanim.sunrise; return (id) => { const e = sim.event(id); return e ? H12(e.t0, sr + 360) : NaN; }; };

export function buildDay(C, sim) {
  const T = minutesOf(C, sim), P3 = C.g3, res = {};
  const med = P3.doors.medichin, out = P3.doors.medichinOut;
  // from the second immersion on: in white
  const K = C.start('white', 0, T('yk-immersion-2') + 7.2, [med[0], med[1] + 0.6, Z], 0);
  K.walk([out, ...P3.way.medichinOut.slice(1)], { speed: 1 });
  Object.assign(res, buildService(C, T, K));
  res.court = [T('yk-people') + 2, T('yk-rams-altar') + 40];
  return res;
}
export const buildEve = null;
