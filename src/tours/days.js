// The day a tour is shown on. A kind of day is 'weekday', 'friday' or 'shabbat' (such a day with no other occasion on it)
// or an occasion of ctx.time ('rosh-chodesh', 'pesach' …; src/time/zmanim.js: it belongs to the date's daytime, and an
// evening to the date before it). A tour has one (def.day, 'weekday' when it says nothing) and a stop may have another (the
// eve, the day after): it is then looked for beside the tour's own day.
import { createTime } from '../time/index.js';
import { addDays } from '../ui/format.js';

const PLAIN = new Set(['weekday', 'friday', 'shabbat']);
const NEAR = 16; // days either way in which a stop's other day may lie
const YEARS = 6; // occurrences looked at for one that does not fall on Shabbat

let probe = null; // a clock of our own to ask about dates without touching the scene's
const at = (date) => { probe ||= createTime(null, { t: '12:00', paused: true }); if (probe.dateString !== date) probe.setDate(date); return probe; };
export const isKind = (date, kind) => { const T = at(date); return PLAIN.has(kind) ? T.dayType === kind && !T.occasions.length : T.occasions.includes(kind); };

/** the first date of a kind from `date` on (that date included; a festival not on Shabbat), or null when the calendar does not know it */
export function onOrAfter(date, kind) {
  const festival = !PLAIN.has(kind);
  if (isKind(date, kind) && !(festival && at(date).dayType === 'shabbat')) return date;
  if (festival) return at(date).nextOccasion(kind, undefined, { notShabbat: true }) || null;
  for (let i = 1; i < 120; i++) { const d = addDays(date, i); if (isKind(d, kind)) return d; }
  return null;
}
/** the date of a kind nearest to `date`, within NEAR days; else the next one */
export function nearest(date, kind) {
  for (let i = 0; i <= NEAR; i++) for (const s of i ? [-1, 1] : [1]) { const d = addDays(date, s * i); if (isKind(d, kind)) return d; }
  return onOrAfter(date, kind);
}

/**
 * The dates of a tour: { date: the tour's own day, of: Map(kind → date), missing: [kinds the calendar does not know] }, or
 * null when its own day is unknown. from: the date shown now, kept when it will do. A festival is shown in the first year
 * in which none of the tour's days falls on Shabbat (its service would be another one), if there is one within YEARS.
 */
export function daysFor(from, kind = 'weekday', others = []) {
  const kinds = [...new Set(others)].filter((k) => k && k !== kind);
  let best = null, d = onOrAfter(from, kind);
  for (let i = 0; d && i < (PLAIN.has(kind) ? 1 : YEARS); i++) {
    const of = new Map([[kind, d]]), missing = [];
    for (const k of kinds) { const q = nearest(d, k); if (q) of.set(k, q); else missing.push(k); }
    const cost = [...of].filter(([k, q]) => !PLAIN.has(k) && at(q).dayType === 'shabbat').length;
    if (!best || cost < best.cost) best = { cost, date: d, of, missing };
    if (!cost) break;
    d = onOrAfter(addDays(d, 1), kind);
  }
  return best;
}
