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

// ---------------------------------------------------------------- the event tables of docs/decisions/festivals.md
//   node tools/festival-days.mjs --doc     rewrites them between the markers (after any change of the festivals' data)
async function writeDoc() {
  const { readFileSync, writeFileSync } = await import('node:fs');
  const { computeZmanim } = await import('../src/time/zmanim.js');
  const { eventsFor, EVENTS } = await import('../src/data/schedule.js');
  const { FESTIVAL_ACTIONS, FESTIVAL_EVENTS } = await import('../src/data/schedule-festivals.js');
  const ours = new Set(FESTIVAL_EVENTS.map((e) => e.id));
  const wrap = (t) => ((t % 1440) + 1440) % 1440;
  const hm = (t) => { const m = Math.round(wrap(t)) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const resolver = (z) => (w) => {
    if (w.clock) { const [h, m, s = 0] = w.clock.split(':').map(Number); return h * 60 + m + s / 60; }
    if (Number.isFinite(w.dayHour)) return z.sunrise + w.dayHour * ((z.sunset - z.sunrise) / 12);
    if (Number.isFinite(w.nightHour)) return z.sunset + w.nightHour * (z.shaahNight ?? (1440 - (z.sunset - z.sunrise)) / 12);
    return (z[w.at] ?? NaN) + (w.offset || 0);
  };
  const at = (w) => (w.clock ? w.clock : Number.isFinite(w.dayHour) ? `dayhour ${+w.dayHour.toFixed(2)}` : `${w.at}${w.offset ? (w.offset > 0 ? '+' : '\u2212') + Math.abs(w.offset) : ''}`);
  const days = festivalDays(), L = [];
  for (const name of NAMED) {
    const D = days.find((d) => d.name === name && d.dt === 'weekday') || days.find((d) => d.name === name);
    const others = days.filter((d) => d.name === name && d !== D).map((d) => `${d.date} (${d.dt})`);
    const [y, m, dd] = D.date.split('-').map(Number), R = resolver(computeZmanim({ y, m, d: dd }));
    const list = eventsFor(D.dt, { occasions: D.occ, weekday: D.wd }).map((e) => ({ e, a: wrap(R(e.when.start)), b: wrap(R(e.when.end)) })).sort((p, q) => p.a - q.a);
    const plain = new Map(eventsFor(D.dt, { occasions: [], weekday: D.wd }).map((e) => [e.id, e]));
    L.push(`### \`${name}\` \u2014 ${D.hebrew.en}, shown on ${D.date} (${D.dt})`, '', `Tags: ${D.occ.map((o) => `\`${o}\``).join(', ')}. ${others.length ? `Checked also on ${others.join(', ')}.` : ''}`, '');
    L.push('| Time | Event | Where | Who | Visible action: begins (minutes after the start), lasts | Confidence | Sources | choreo |', '|---|---|---|---|---|---|---|---|');
    for (const { e, a, b } of list) {
      if (!ours.has(e.id)) continue;
      const acts = (FESTIVAL_ACTIONS[e.id] || []).map(([x, n, what]) => { const t = typeof x === 'number' ? a + x : R(x); return `**${hm(t)}** (+${+wrap(t - a).toFixed(1)}) ${what}, ${n} min`; });
      L.push(`| ${hm(a)}\u2013${hm(b)}<br>${at(e.when.start)} \u2026 ${at(e.when.end)} | \`${e.id}\`<br>${e.title.en} | \`${e.zone}\` | ${(e.participants || []).map((p) => `${p.count ? `${p.count} ` : ''}${p.role}`).join(', ')} | ${acts.join('<br>')} | ${e.timing.confidence} | ${e.sources.join('; ')} | \`${e.choreo}\` |`);
    }
    const off = [...plain.keys()].filter((id) => !list.some(({ e }) => e.id === id));
    const moved = list.filter(({ e }) => !ours.has(e.id) && plain.has(e.id) && plain.get(e.id) !== e);
    const more = list.filter(({ e }) => !ours.has(e.id) && !plain.has(e.id)).map(({ e, a }) => `\`${e.id}\` ${hm(a)}`);
    L.push('', `Ordinary events that do not run: ${off.length ? off.map((x) => `\`${x}\``).join(', ') : 'none'}.`);
    if (more.length) L.push('', `Brought in: ${more.join(', ')}.`);
    if (moved.length) L.push('', `Ordinary events with another time or text: ${moved.map(({ e, a, b }) => `\`${e.id}\` ${hm(a)}\u2013${hm(b)}`).join(', ')}.`);
    L.push('');
  }
  void EVENTS;
  const p = new URL('../docs/decisions/festivals.md', import.meta.url);
  const s = readFileSync(p, 'utf8'), A = '<!-- tables: node tools/festival-days.mjs --doc -->', B = '<!-- /tables -->';
  writeFileSync(p, `${s.slice(0, s.indexOf(A) + A.length)}\n\n${L.join('\n')}\n${s.slice(s.indexOf(B))}`);
}
if (process.argv[1]?.endsWith('festival-days.mjs')) {
  if (process.argv.includes('--doc')) await writeDoc();
  else for (const d of festivalDays()) console.log(d.date, d.dt.padEnd(8), d.hebrew.en.padEnd(18), d.occ.join(' '));
}
