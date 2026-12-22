// The lulav and etrog in the people's hands (Vayikra 23:40; Sukkah 3). In Jerusalem a man left his house with his lulav,
// prayed with it and kept it in his hand all day (Sukkah 41b; Rambam Lulav 7:24): the festival's crowds hold it from the
// moment they come. Not on the Shabbat of the middle days (Sukkah 4:2), nor on Shemini Atzeret.
import { addSukkotPeople } from '../../../people/sukkot.js';
import { FreeProps } from '../g2/lib.js';
import { AMAH } from '../../../core/units.js';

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

/** the men of the ma'amad stand in the northern strip through the Hallel: their lulavim lie before them till they take them up,
 *  then they hold and wave with the others. Kept on ketoret-morning's state, whose crowds they are; null on every other day.
 *  t0: the Hallel's beginning. Asked for by simchat-beit-hashoeva.js, the one module that runs the whole of these days */
export function maamadLulav(ctx, t0) {
  const K = ctx.schedule?.runtime?.choreo?.('ketoret-morning')?.state;
  if (!K) return;
  K.hold?.lay(NaN, false);
  if (!lulavDay(ctx)) { K.hold = null; return; }
  addSukkotPeople(ctx);
  const at = (t) => ((((t - t0) % 1440) + 1440 + 720) % 1440) - 720, laid = (K.laid ||= new FreeProps(ctx)), n = [];
  const plan = () => {                                  // (the bands may be thinned: what is drawn has its own before it)
    const items = [];
    for (const { crowd: c } of K.crowds) for (let i = 0; c && i < c.count; i++) {
      const h = (-c.yaw[i] * 180) / Math.PI, a = (h * Math.PI) / 180, p = [c.bx[i] / AMAH, -c.bz[i] / AMAH, 13.5];
      // a little wider than his hands come down, clear of him when he lies on his face
      const put = (name, side, h) => items.push({ name, show: null, keys: [{ t: 0, X: p[0] + (Math.sin(a) * 0.41 + Math.cos(a) * side) / AMAH, Y: p[1] + (Math.cos(a) * 0.41 - Math.sin(a) * side) / AMAH, Z: 13.5, h }] });
      put('lulav', 0.33, h + 90); put('etrog', -0.33, h);
    }
    laid.setPlan(items);
  };
  K.hold = {
    lay(t, on) {
      const m = at(t);
      if (!(on && lulavDay(ctx) && m > -60 && m < TAKE[0] + TAKE[1] / 2)) { laid.hideAll(); return; }
      let same = true; K.crowds.forEach((c, i) => { const k = c.crowd?.count ?? 0; if (n[i] !== k) { n[i] = k; same = false; } });
      if (!same) plan();
      laid.update(t);
    },
    now(t) {
      const m = at(t);
      if (m < TAKE[0] || m > 60 || !lulavDay(ctx)) return null;
      const u = (m - TAKE[0]) / TAKE[1];
      if (u < 1) return { pose: 'reach_down', phase: u, props: u < 0.5 ? null : ['lulav', 'etrog'] };
      const w = WAVES.find(([a, d]) => m >= a && m < a + d);
      return w ? { pose: 'lulav_wave', phase: (((m - w[0]) * 60) / WAVE_S) % 1, props: ['lulav', 'etrog'] } : { pose: 'lulav_hold', props: ['lulav', 'etrog'] };
    },
  };
}
