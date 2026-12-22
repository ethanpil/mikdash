// The line of the hour on a tour's card: "Sunrise (6:35am today)". The name says what the hour is called in the Temple's
// day, from the stop's own time (stop.t) on the day that is shown. The time in brackets is the same hour (the same zman
// and minutes from it, or the same seasonal hour) on the visitor's own today in Jerusalem: this project's sun
// calculation at the Temple's place, written in Israel's civil time with its summer time. stop.when replaces the name only.
import { createTime } from '../time/index.js';
import { localMidnightUTC } from '../time/zmanim.js';
import { t, L, N, isHe } from '../ui/i18n/index.js';

const DAY = [N('First hour of the day'), N('Second hour of the day'), N('Third hour of the day'), N('Fourth hour of the day'), N('Fifth hour of the day'), N('Sixth hour of the day'),
  N('Seventh hour of the day'), N('Eighth hour of the day'), N('Ninth hour of the day'), N('Tenth hour of the day'), N('Eleventh hour of the day'), N('Last hour of the day')];
const NIGHT = [N('First hour of the night'), N('Second hour of the night'), N('Third hour of the night'), N('Fourth hour of the night'), N('Fifth hour of the night'), N('Sixth hour of the night'),
  N('Seventh hour of the night'), N('Eighth hour of the night'), N('Ninth hour of the night'), N('Tenth hour of the night'), N('Eleventh hour of the night'), N('Last hour of the night')];
/** the half hours the sources name: the afternoon offering's (Pesachim 5:1) and the two times of minchah */
const HALF = { 6: N('Six and a half hours into the day'), 7: N('Seven and a half hours into the day'), 8: N('Eight and a half hours into the day'), 9: N('Nine and a half hours into the day') };

/** what minute m (after midnight) of a day with these zmanim is called: the English key of its name, or '' */
export function hourKey(m, z) {
  if (!z || !Number.isFinite(m)) return '';
  const off = (a) => ((m - a + 2160) % 1440) - 720; // minutes after a (negative: before it)
  const within = (a, lo, hi) => off(a) >= lo && off(a) <= hi;
  if (within(z.sunrise, -4, 4)) return N('Sunrise');
  if (within(z.sunrise, -22, -4)) return N('Just before sunrise');
  if (within(z.sunrise, 4, 15)) return N('Just after sunrise');
  if (within(z.alot, -10, 10)) return N('Dawn');
  if (within(z.alot, -95, -10)) return N('Before dawn');
  if (off(z.alot) > 0 && off(z.sunrise) < 0 && off(z.sunrise) > -200) return N('First light');
  if (within(z.sunset, -4, 4)) return N('Sunset');
  if (within(z.sunset, -20, -4)) return N('Just before sunset');
  if (within(z.tzeit, -5, 8)) return N('Nightfall');
  if (off(z.sunset) > 0 && off(z.tzeit) < 0 && off(z.sunset) < 200) return N('Dusk');
  if (within(z.chatzot, -7, 7)) return N('The middle of the day');
  if (within(z.midnight, -10, 10)) return N('Midnight');
  const day = m >= z.sunrise && m < z.sunset;
  const h = day ? (m - z.sunrise) / z.shaahDay : (((m - z.sunset) % 1440) + 1440) % 1440 / z.shaahNight;
  if (day && Math.abs(h - Math.floor(h) - 0.5) < 0.03 && HALF[Math.floor(h)]) return HALF[Math.floor(h)];
  return (day ? DAY : NIGHT)[Math.min(11, Math.floor(h + 0.01))]; // (0.01: "three hours" worked out as 2.9999)
}

/** the civil date in Jerusalem at an instant, 'YYYY-MM-DD' */
export function jerusalemDate(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

let clock = null; // a clock of our own that stands on the visitor's today
/** when the time spec falls today in Jerusalem → "6:35am", in Hebrew "6:35"; '' when it cannot be said */
export function todayTime(spec, now = new Date()) {
  try {
    const date = jerusalemDate(now);
    if (clock?.dateString !== date) clock = createTime(null, { date, t: '12:00', paused: true });
    const m = clock.resolve(spec);
    if (!Number.isFinite(m)) return '';
    const at = new Date(localMidnightUTC(clock.date) + Math.round(m) * 60000);
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', hour: 'numeric', minute: '2-digit', ...(isHe() ? { hourCycle: 'h23' } : { hour12: true }) }).formatToParts(at).map((x) => [x.type, x.value]));
    return `${isHe() && p.hour !== '00' ? String(+p.hour) : p.hour}:${p.minute}${isHe() ? '' : p.dayPeriod.toLowerCase()}`;
  } catch { return ''; } // (a browser without the zone's data: the name alone)
}

/** the line of a stop, on the day that ctx.time shows */
export function hourLine(stop, time, now) {
  const name = stop.when ? L(stop.when) : t(hourKey(time?.resolve(stop.t), time?.zmanim));
  const today = stop.t == null ? '' : todayTime(stop.t, now);
  return name && today ? t('{hour} ({time} today)', { hour: name, time: today }) : name;
}
