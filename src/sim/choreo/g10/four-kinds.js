// The lulav and etrog in the people's hands (Vayikra 23:40; Sukkah 3). In Jerusalem a man left his house with his lulav,
// prayed with it and kept it in his hand all day (Sukkah 41b; Rambam Lulav 7:24): the festival's crowds hold it from the
// moment they come. Not on the Shabbat of the middle days (Sukkah 4:2), nor on Shemini Atzeret.
import { addSukkotPeople } from '../../../people/sukkot.js';

const DAYS = ['sukkot', 'chol-hamoed-sukkot', 'hoshana-rabba'];
export function lulavDay(ctx) {
  const o = ctx.time.occasions || [];
  return DAYS.some((d) => o.includes(d)) && (o.includes('sukkot') || ctx.time.dayType !== 'shabbat');
}
/** where in the Hallel they wave, minutes from its beginning, and for how long: "Give thanks" at the head of the psalm (118), "Please, Lord,
 *  save us", "Give thanks" at its end (Sukkah 3:9). The minutes follow from the song's length ⚙ */
export const WAVES = [[7.1, 0.4], [8.35, 0.4], [9.35, 0.4]];
const WAVE_S = 12, TAKE = [-0.62, 0.05];            // the ma'amad take theirs up from the ground (Sukkah 41b: he lays it down to read and to bless) ⚙

/** the crowds with the four kinds: held upright, or waved. m: minutes into the Hallel, or null */
export function withLulav(ctx, crowds, m = null) {
  if (!lulavDay(ctx)) return false;
  addSukkotPeople(ctx);
  const w = m == null ? null : WAVES.find(([a, d]) => m >= a && m < a + d);
  for (const c of crowds) {
    c.c.props('lulav', 'etrog');
    if (w) c.show('lulav_wave', (((m - w[0]) * 60) / WAVE_S) % 1); else c.show('lulav_hold');
  }
  return true;
}

/** the men of the ma'amad stand in the northern strip through the Hallel: they hold and wave with the others. Kept on
 *  ketoret-morning's state, whose crowds they are; null on every other day. t0: the Hallel's beginning */
export function maamadLulav(ctx, t0) {
  const K = ctx.schedule?.runtime?.choreo?.('ketoret-morning')?.state;
  if (!K) return;
  if (lulavDay(ctx)) addSukkotPeople(ctx);
  K.hold = (t) => {
    const m = ((((t - t0) % 1440) + 1440 + 720) % 1440) - 720;
    if (m < TAKE[0] || m > 60 || !lulavDay(ctx)) return null;
    const u = (m - TAKE[0]) / TAKE[1];
    if (u < 1) return { pose: 'reach_down', phase: u, props: u < 0.5 ? null : ['lulav', 'etrog'] };
    const w = WAVES.find(([a, d]) => m >= a && m < a + d);
    return w ? { pose: 'lulav_wave', phase: (((m - w[0]) * 60) / WAVE_S) % 1, props: ['lulav', 'etrog'] } : { pose: 'lulav_hold', props: ['lulav', 'etrog'] };
  };
}
