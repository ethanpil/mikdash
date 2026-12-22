// The festival dates the data tools check: for every named occasion and every day type it can fall on in the fixed
// calendar, the first such date after `from` — [{ date, dt, occ, name }], occ the date's own tags (time/zmanim.js
// occasionsOf). Used by validate-schedule.mjs and coverage.mjs; node tools/festival-days.mjs prints them.
import { hebrewDate, occasionsOf } from '../src/time/zmanim.js';

export const NAMED = ['erev-pesach', 'pesach', 'omer', 'chol-hamoed-pesach', 'pesach-last', 'shavuot', 'rosh-hashana', 'erev-yom-kippur', 'yom-kippur', 'sukkot', 'simchat-beit-hashoeva', 'chol-hamoed-sukkot', 'hoshana-rabba', 'shemini-atzeret'];
export const dayOfDate = (date) => {
  const [y, m, d] = date.split('-').map(Number), wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { date, wd, dt: wd === 5 ? 'friday' : wd === 6 ? 'shabbat' : 'weekday', occ: occasionsOf(hebrewDate({ y, m, d })), hebrew: hebrewDate({ y, m, d }) };
};
export const shiftDate = (ds, n) => { const [y, m, d] = ds.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
export function festivalDays(from = '2026-11-02', years = 14) {
  const seen = new Map();
  for (let i = 1; i < years * 366; i++) {
    const D = dayOfDate(shiftDate(from, i));
    const name = NAMED.find((k) => D.occ.includes(k));
    if (!name) continue;
    const k = `${name}|${D.dt}`;
    if (!seen.has(k)) seen.set(k, { ...D, name });
  }
  return [...seen.values()].sort((a, b) => NAMED.indexOf(a.name) - NAMED.indexOf(b.name) || (a.dt < b.dt ? 1 : -1));
}
if (process.argv[1]?.endsWith('festival-days.mjs')) for (const d of festivalDays()) console.log(d.date, d.dt.padEnd(8), d.hebrew.en.padEnd(18), d.occ.join(' '));
