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
const WAVE_S = 12;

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
