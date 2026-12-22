#!/usr/bin/env node
// Checks the hour on a tour's card and the choice of a tour's day, without a browser: node src/tours/dev/hours-test.mjs
import { createTime } from '../../time/index.js';
import { hourKey, hourLine, todayTime, jerusalemDate } from '../hours.js';
import { daysFor, isKind } from '../days.js';
import { setLang } from '../../ui/i18n/index.js';

let bad = 0;
const is = (name, got, want) => { const ok = want instanceof RegExp ? want.test(got) : got === want; if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${got}${ok ? '' : `  (wanted ${want})`}`); };
const T = createTime(null, { date: '2026-11-02', t: '12:00', paused: true });
const name = (spec) => hourKey(T.resolve(spec), T.zmanim);
for (const [spec, want] of [['alot-66', 'Before dawn'], ['alot-43', 'Before dawn'], ['alot+8', 'Dawn'], ['alot+30', 'First light'], ['sunrise-19', 'Just before sunrise'], ['sunrise-4.6', 'Just before sunrise'], ['sunrise', 'Sunrise'],
  ['sunrise+3.05', 'Sunrise'], ['sunrise+10', 'Just after sunrise'], ['sunrise+63.9', 'Second hour of the day'], ['sunrise+94', 'Second hour of the day'], ['d0', 'Sunrise'], ['d2.2', 'Third hour of the day'], ['d3', 'Fourth hour of the day'], ['d5', 'Sixth hour of the day'],
  ['chatzot', 'The middle of the day'], ['d6', 'The middle of the day'], ['d8.5', 'Eight and a half hours into the day'], ['d9.5', 'Nine and a half hours into the day'], ['d9.32', 'Tenth hour of the day'], ['d11.5', 'Last hour of the day'], ['sunset-10', 'Just before sunset'],
  ['sunset', 'Sunset'], ['sunset+15', 'Dusk'], ['tzeit', 'Nightfall'], ['tzeit+90', 'Second hour of the night'], ['midnight', 'Midnight'], ['n6', 'Midnight'], ['n8.2', 'Ninth hour of the night'], [{ dayHour: 3 }, 'Fourth hour of the day'], [{ at: 'sunrise', offset: 64 }, 'Second hour of the day']]) is(JSON.stringify(spec), name(spec), want);

// the sun in Jerusalem within two minutes of the hour angle worked out by hand (noon 11:39 at 35.235° E less the equation
// of time; cos H = (sin −0.833° − sin φ sin δ) / (cos φ cos δ)): the solstices, and the days round both changes of the
// clock (2027: Friday 26 March 02:00, Sunday 31 October 02:00)
const on = (iso) => new Date(iso);
is('winter sunrise', todayTime('sunrise', on('2026-12-22T10:00:00Z')), /^6:3[3-7]am$/);
is('winter sunset', todayTime('sunset', on('2026-12-22T10:00:00Z')), /^4:(39|4[0-2])pm$/);
is('summer sunrise', todayTime('sunrise', on('2027-06-21T10:00:00Z')), /^5:3[2-6]am$/);
is('summer sunset', todayTime('sunset', on('2027-06-21T10:00:00Z')), /^7:4[5-9]pm$/);
is('the day before summer time', todayTime('sunrise', on('2027-03-25T10:00:00Z')), /^5:3[5-9]am$/);
is('the first day of summer time', todayTime('sunrise', on('2027-03-26T10:00:00Z')), /^6:3[4-8]am$/);
is('that night, before the clock moves', todayTime('00:30', on('2027-03-26T10:00:00Z')), '12:30am');
is('that night, after it moved', todayTime('02:30', on('2027-03-26T10:00:00Z')), '3:30am');
is('the last day of summer time', todayTime('sunrise', on('2027-10-30T10:00:00Z')), /^6:5[1-5]am$/);
is('the first day of winter time', todayTime('sunrise', on('2027-10-31T10:00:00Z')), /^5:5[2-6]am$/);
is('noon follows the summer clock', todayTime('chatzot', on('2027-06-21T10:00:00Z')), /^12:4\dpm$/);
// the visitor's own zone does not matter, only the date in Jerusalem
is('late evening in New York is tomorrow in Jerusalem', jerusalemDate(on('2026-12-23T02:30:00Z')), '2026-12-23');
is('just before midnight in Jerusalem', jerusalemDate(on('2026-12-22T21:59:00Z')), '2026-12-22');
is('just after midnight in Jerusalem', jerusalemDate(on('2026-12-22T22:01:00Z')), '2026-12-23');
is('after midnight in summer', jerusalemDate(on('2027-06-21T21:30:00Z')), '2027-06-22');
is('hours after midnight', todayTime('n8', on('2026-12-22T10:00:00Z')), /^1:5\dam$|^2:\d\dam$/);
is('nothing to say', todayTime('nonsense', on('2026-12-22T10:00:00Z')), '');
is('the line', hourLine({ t: 'sunrise' }, T, on('2026-12-22T10:00:00Z')), /^Sunrise \(6:3\dam today\)$/);
is('a name of its own', hourLine({ t: 'n2', when: { en: 'All night long', he: 'כל הלילה' } }, T, on('2026-12-22T10:00:00Z')), /^All night long \(\d+:\d\dpm today\)$/);
await setLang('he');
is('Hebrew', hourLine({ t: 'sunrise' }, T, on('2026-12-22T10:00:00Z')), /^הנץ החמה \(6:3\d היום\)$/);
is('Hebrew afternoon', hourLine({ t: 'd9.5' }, T, on('2026-12-22T10:00:00Z')), /^תשע שעות ומחצה ביום \(14:3\d היום\)$/);
await setLang('en');

// the days
const D = (from, kind, others) => { const r = daysFor(from, kind, others); return r ? `${r.date}${[...r.of].slice(1).map(([k, d]) => ` ${k}=${d}`).join('')}${r.missing.length ? ` missing ${r.missing}` : ''}` : 'none'; };
is('a weekday stays', D('2026-11-02', 'weekday'), '2026-11-02');
is('from Friday, the next Sunday', D('2026-11-06', 'weekday'), '2026-11-08');
is('Rosh Chodesh is no ordinary weekday', String(isKind('2026-11-11', 'weekday')), 'false');
is('Shabbat with its eve', D('2026-11-02', 'shabbat', ['friday', 'shabbat']), '2026-11-07 friday=2026-11-06');
is('Shabbat stays on its Shabbat', D('2026-11-07', 'shabbat', ['friday']), '2026-11-07 friday=2026-11-06');
is('Rosh Chodesh, not on Shabbat', D('2026-11-02', 'rosh-chodesh'), '2026-11-11');
is('a day the calendar does not know', D('2026-11-02', 'no-such-day'), 'none');
is('a stop on an unknown day', D('2026-11-02', 'weekday', ['no-such-day']), '2026-11-02 missing no-such-day');
console.log(bad ? `${bad} FAILED` : 'all passed');
process.exit(bad ? 1 : 0);
