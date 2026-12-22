// Zmanim (GRA seasonal hours) for one civil date at the Temple Mount, plus the Hebrew date.
// All times are minutes after local midnight, Israel Standard Time (UTC+2, no DST).
import { sunEventUTC, SITE_GEO } from './astro.js';

/** Solar depression angles used for each zman (degrees of geometric altitude). */
export const ZMAN_ANGLES = {
  alot: -16.1,      // "amud hashachar" ≈ 72 equinoctial minutes before sunrise in Jerusalem at the equinox
  sunrise: -0.833,  // sea-level visible sunrise: refraction 34' + solar semi-diameter 16'
  sunset: -0.833,
  tzeit: -8.5,      // three medium stars
};

/**
 * UTC ms of 00:00 UTC on a civil date (proleptic Gregorian). Date.UTC maps years 0–99 to 1900–1999, so the year is
 * set with setUTCFullYear (qa-r1-fix-env-render ENV-7). Day/month overflow rolls over as with Date.UTC.
 */
export function utcDayMs(y, m, d, h = 0) {
  const t = new Date(0);
  t.setUTCFullYear(y, m - 1, d);
  t.setUTCHours(h, 0, 0, 0);
  return t.getTime();
}

/** { y, m, d } of the civil date `days` after the given one (any year). */
export function addDays({ y, m, d }, days) {
  const t = new Date(utcDayMs(y, m, d + days));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

/** 'YYYY-MM-DD' with a 4-digit year */
export function formatDate({ y, m, d }) {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Local-midnight (IST) epoch in UTC ms for a civil date. */
export function localMidnightUTC({ y, m, d }, tz = SITE_GEO.tzMinutes) {
  return utcDayMs(y, m, d) - tz * 60000;
}

/**
 * Compute the zmanim for a date. Seasonal hours per the GRA: day = sunrise→sunset; night = sunset→sunrise.
 * Because the simulated clock wraps on a fixed date, the night is the complement of that date's day
 * (1440 − day length) so evening and pre-dawn hours join seamlessly across midnight (error < 1 min).
 */
export function computeZmanim(date, geo = SITE_GEO) {
  const dayUTC = utcDayMs(date.y, date.m, date.d);
  const tz = geo.tzMinutes;
  const ev = (alt, rising) => sunEventUTC(dayUTC, alt, rising, geo.lat, geo.lon) + tz;
  const sunrise = ev(ZMAN_ANGLES.sunrise, true);
  const sunset = ev(ZMAN_ANGLES.sunset, false);
  const alot = ev(ZMAN_ANGLES.alot, true);
  const tzeit = ev(ZMAN_ANGLES.tzeit, false);
  const shaahDay = (sunset - sunrise) / 12;
  const shaahNight = (1440 - (sunset - sunrise)) / 12;
  const at = (h) => sunrise + h * shaahDay;
  return {
    alot,
    sunrise,
    sofZmanShma: at(3),
    sofZmanTefillah: at(4),
    chatzot: at(6),
    minchaGedola: at(6.5),
    minchaKetana: at(9.5),
    plagHamincha: at(10.75),
    sunset,
    tzeit,
    midnight: (sunset + 6 * shaahNight) % 1440,
    shaahDay,
    shaahNight,
  };
}

// ---------------------------------------------------------------- Hebrew date (Intl, calendar 'hebrew')

const MONTH_NUM = { // biblical numbering (Nisan = 1); Adar I = 12, Adar II = 13 in leap years
  Nisan: 1, Iyar: 2, Sivan: 3, Tamuz: 4, Av: 5, Elul: 6, Tishri: 7, Heshvan: 8, Kislev: 9, Tevet: 10,
  Shevat: 11, Adar: 12, 'Adar I': 12, 'Adar II': 13,
};

const HEB_ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
const HEB_TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
const HEB_HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];

/** Hebrew numerals with geresh/gershayim (15 = ט״ו, 16 = ט״ז). */
export function gematria(n) {
  let s = HEB_HUNDREDS[Math.floor(n / 100) % 10];
  const r = n % 100;
  if (r === 15) s += 'טו';
  else if (r === 16) s += 'טז';
  else s += HEB_TENS[Math.floor(r / 10)] + HEB_ONES[r % 10];
  return s.length > 1 ? `${s.slice(0, -1)}״${s.slice(-1)}` : `${s}׳`;
}

/**
 * The occasions of a Hebrew date (docs/decisions/rosh-chodesh.md), beside the weekday's day type: 'rosh-chodesh' on the
 * 1st of a month only. While the court sanctified the month on sighting, Rosh Chodesh was one day — the 30th when it
 * was sanctified, else the 31st — and its musaf was offered on that day alone (Rambam Kiddush HaChodesh 3:5–6: witnesses
 * after minchah, "נוהגין אותו היום קדש ולמחר קדש ומקריבין מוסף למחר"); the fixed calendar's 30th of a full month (the
 * first of today's two days) is a month not sanctified on its 30th, so an ordinary day in the Mikdash. 1 Tishrei is
 * Rosh Hashana, not an ordinary Rosh Chodesh. The calendar is Intl's fixed 'hebrew' one.
 *
 * The festivals (docs/decisions/festivals.md) follow the Mikdash's own calendar in the Land: one day of each yom tov.
 * The day's own name comes first, then helper tags the schedule data (src/data/schedule-festivals.js) hangs its
 * changes on, the more general the later:
 *   'yom-tov'             a day on which work is forbidden as on a festival (not Yom Kippur, which has its own rules)
 *   'chol-hamoed'         an intermediate day; with 'chol-hamoed-pesach' | 'chol-hamoed-sukkot'
 *   'regel'               any day of the three pilgrim festivals, Shemini Atzeret included
 *   'eve-of-holy-day'     the civil date whose evening begins a yom tov or Yom Kippur (weekday fats are not burned on it)
 *   'erev-pesach-friday'  14 Nisan on a Friday: the afternoon service an hour earlier again (Pesachim 5:1)
 *   'simchat-beit-hashoeva' a day of chol hamoed Sukkot with the rejoicing on its evening ('sbh-evening'); 'sbh-night'
 *                         marks a date whose small hours are such a night. No rejoicing on the night of Shabbat or of
 *                         the first yom tov (Sukkah 5:1).
 * As with dayType, the tags belong to the civil date: its small hours are the night that began the evening before.
 */
export function occasionsOf(h) {
  if (!h || !h.day) return [];
  const { month: m, day: d } = h, wd = h.weekday;
  const out = [];
  if (m === 1 && d === 14) { out.push('erev-pesach'); if (wd === 5) out.push('erev-pesach-friday'); }
  if (m === 1 && d === 15) out.push('pesach', 'yom-tov', 'regel');
  if (m === 1 && d === 16) out.push('omer', 'chol-hamoed-pesach', 'chol-hamoed', 'regel');
  if (m === 1 && d >= 17 && d <= 20) out.push('chol-hamoed-pesach', 'chol-hamoed', 'regel');
  if (m === 1 && d === 21) out.push('pesach-last', 'yom-tov', 'regel');
  if (m === 3 && d === 6) out.push('shavuot', 'yom-tov', 'regel');
  if (m === 7 && d === 1) out.push('rosh-hashana', 'yom-tov');
  if (m === 7 && d === 9) out.push('erev-yom-kippur');
  if (m === 7 && d === 10) out.push('yom-kippur');
  if (m === 7 && d === 15) out.push('sukkot', 'yom-tov', 'regel');
  if (m === 7 && d >= 16 && d <= 20) {
    if (wd !== 5 && wd !== 6) out.push('simchat-beit-hashoeva');
    out.push('chol-hamoed-sukkot', 'chol-hamoed', 'regel');
  }
  if (m === 7 && d === 21) out.push('hoshana-rabba', 'chol-hamoed', 'regel');
  if (m === 7 && d === 22) out.push('shemini-atzeret', 'yom-tov', 'regel');
  if (m === 7 && d >= 15 && d <= 20 && wd !== 5) out.push('sbh-evening');
  if (m === 7 && d >= 16 && d <= 21 && wd !== 6) out.push('sbh-night');
  if ((m === 1 && (d === 14 || d === 20)) || (m === 3 && d === 5) || (m === 6 && d === 29) || (m === 7 && (d === 9 || d === 14 || d === 21))) out.push('eve-of-holy-day');
  if (d === 1 && m !== 7) out.push('rosh-chodesh');
  return out;
}

let fmtEn = null;
let fmtHe = null;

/** Hebrew calendar date of a civil date (the daytime of that date). */
export function hebrewDate({ y, m, d }) {
  try {
    fmtEn ||= new Intl.DateTimeFormat('en-u-ca-hebrew', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
    fmtHe ||= new Intl.DateTimeFormat('he-u-ca-hebrew', { timeZone: 'UTC', month: 'long' });
    const at = new Date(utcDayMs(y, m, d, 12));
    const parts = Object.fromEntries(fmtEn.formatToParts(at).filter((p) => p.type !== 'literal').map((p) => [p.type, p.value]));
    const day = parseInt(parts.day, 10);
    const year = parseInt(parts.year, 10);
    const monthName = parts.month;
    const monthHe = fmtHe.format(at);
    return {
      day, month: MONTH_NUM[monthName] ?? 0, monthName, year, weekday: at.getUTCDay(),
      he: `${gematria(day)} ב${monthHe} ${gematria(year % 1000)}`,
      en: `${day} ${monthName} ${year}`,
    };
  } catch {
    return { day: 0, month: 0, monthName: '', year: 0, he: '', en: '' };
  }
}
