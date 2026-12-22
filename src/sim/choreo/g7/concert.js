// Group G7 (Rosh Chodesh) — the per-date plan cache and the musaf's concert for libation-song (G3), as g6/musaf.js
// publishes the Shabbat musaf's (musafConcert). The song for the Rosh Chodesh musaf is not recorded (docs/decisions/
// rosh-chodesh.md): RC_SONG is the stand-in the audio sings, Psalm 81 — "Blow the shofar at the new moon" (v. 4).
import { buildMusaf, RC_SPEC } from './plan.js';
import { g6places, concertClock } from '../g6/common.js';
import { clamp } from '../../lib/core.js';
import { AMAH } from '../../../core/units.js';

/** the audio's song id for the Rosh Chodesh musaf's concert (src/audio/songs.js) — reconstruction ⚙ */
export const RC_SONG = 'psalm-81';

/** the plan for the current date (g7/plan.js buildRC), cached on the runtime's generation; null when the day has
 *  no new moon's musaf (Rosh Chodesh, and Rosh Hashana, where it goes before the day's own and has no song of its own) */
export function rcPlan(ctx, sim) {
  const gen = sim.generation;
  const c = ctx.__g7rc;
  if (c && c.gen === gen) return c.plan;
  let plan = null;
  try { plan = buildMusaf(ctx, sim, ctx.time?.roshChodesh ? RC_SPEC : { ...RC_SPEC, wine: false }); } catch (e) { console.warn('[sim] g7 Rosh Chodesh plan failed', e); plan = null; }
  ctx.__g7rc = { gen, plan, concert: undefined };
  return plan;
}

/**
 * For libation-song: the Rosh Chodesh musaf's concert in the shape of g6/musaf.js musafConcert — L0 (the first set on the
 * table of the fats), tPour (the cymbal: the pour of the last jug), t1 (the song window's end), walkS, table, benArza,
 * pourAt, wine { at, laid, pick } (the jug the plan leaves on the lower ramp), song (the audio's id). null when not
 * Rosh Chodesh. On Shabbat it is the only musaf song of the day: Rosh Chodesh's displaces Shabbat's (Rambam TuM 6:10).
 */
export function rcConcert(ctx, sim) {
  const P = rcPlan(ctx, sim);
  if (!P || !P.win.song) return null;
  const c = ctx.__g7rc;
  if (c.concert === undefined) c.concert = concertOf(ctx, sim, P, { song: RC_SONG, event: 'rc-musaf-song' });
  return c.concert;
}

/** the concert at the last jug of a musaf's plan P (g7/plan.js) — Rosh Chodesh's, a festival's (g7/festival.js) */
export function concertOf(ctx, sim, P, { song, event }) {
  let out = null;
  try {
    const G = g6places(ctx), fats = G.fats, du = G.duchan;
    const table = [(fats.min[0] + fats.max[0]) / 2, (fats.min[1] + fats.max[1]) / 2, fats.max[2] + 3];
    const benArza = [(du.min[0] + du.max[0]) / 2, (du.min[1] + du.max[1]) / 2, du.max[2] + 3];
    // the trumpeters' way from the table round the ramp's foot to Ben Arza, as g6/musaf.js reckons it for the audio
    const way = [[fats.max[0] + 1.0, fats.min[1] + 0.45, 16], [206.3, 274.3, 16], [231.2, 273.2, 16], [236.6, 300, 16], [240.4, 322, 16], [du.min[0] - 0.8, benArza[1] - 1.3, 16]];
    let len = 0;
    for (let i = 1; i < way.length; i++) len += Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]) * AMAH;
    const walkS = clamp(len / 1.7, 4, 25);
    const A = concertClock(ctx, { song, style: 'mishnah', walk: walkS });
    if (A && P.wine?.at) {
      const tPour = P.t.tPour;
      const L0 = tPour - A.pour / 60;
      out = {
        generation: sim.generation, event, claimed: true,
        L0, tPour, t1: P.win.song ? P.win.song[1] : tPour + 12, walkS, table, benArza, pourAt: P.at.sw,
        wine: { at: P.wine.at, laid: P.wine.laid, pick: P.wine.pick }, song: A.song, title: A.title,
      };
    }
  } catch (e) { console.warn(`[sim] g7 ${event} concert failed`, e); out = null; }
  return out;
}
