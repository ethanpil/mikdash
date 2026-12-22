// Validator for src/data/schedule.js against site.js and the zmanim (run: node tools/validate-schedule.mjs)
import { EVENTS, DAY_TYPES, eventsFor, OCCASIONS } from '../src/data/schedule.js';
import { SITE, zoneAtSite } from '../src/data/site.js';
import { computeZmanim, hebrewDate, occasionsOf } from '../src/time/zmanim.js';
import { OFFERING_TYPES, OFFERING_RULES, STATIONS, NESACHIM } from '../src/data/offerings.js';
import { ZONE_CONTENT, SANCTITY_SCALE } from '../src/data/zones-content.js';
import { GLOSSARY } from '../src/data/glossary.js';
import { DAY_CHANGES, FESTIVAL_ACTIONS, FESTIVAL_EVENTS } from '../src/data/schedule-festivals.js';
import { festivalDays } from './festival-days.mjs';

const errors = [], warns = [];
const err = (m) => errors.push(m), warn = (m) => warns.push(m);
const wrap = (t) => ((t % 1440) + 1440) % 1440;
const hm = (t) => `${String(Math.floor(wrap(Math.round(t)) / 60)).padStart(2, '0')}:${String(wrap(Math.round(t)) % 60).padStart(2, '0')}`;

// ---------------------------------------------------------------- tiny resolver mirroring ARCHITECTURE §6 (GRA)
function makeZ({ alot, sunrise, sunset, tzeit }) {
  const shaahDay = (sunset - sunrise) / 12, shaahNight = (1440 - (sunset - sunrise)) / 12;
  const chatzot = (sunrise + sunset) / 2;
  return { alot, sunrise, sunset, tzeit, chatzot, midnight: wrap(chatzot + 720), shaahDay, shaahNight };
}
function resolver(z) {
  return (spec) => {
    if (!spec || typeof spec !== 'object') return NaN;
    if (spec.at !== undefined) {
      if (!['alot', 'sunrise', 'chatzot', 'sunset', 'tzeit', 'midnight'].includes(spec.at)) return NaN;
      return wrap(z[spec.at] + (+spec.offset || 0));
    }
    if (spec.dayHour !== undefined) return wrap(z.sunrise + spec.dayHour * z.shaahDay);
    if (spec.nightHour !== undefined) return wrap(z.sunset + spec.nightHour * z.shaahNight);
    if (spec.clock !== undefined) { const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(spec.clock)); return m ? wrap(+m[1] * 60 + +m[2] + (+m[3] || 0) / 60) : NaN; }
    return NaN;
  };
}
const DEFAULT = makeZ({ alot: 4 * 60 + 42, sunrise: 5 * 60 + 56, sunset: 16 * 60 + 49, tzeit: 17 * 60 + 26 });
const DATES = ['2026-11-02', '2026-03-20', '2026-06-21', '2026-09-22', '2026-12-21', '2027-01-15', '2026-05-10'];
const zFor = (ds) => { const [y, m, d] = ds.split('-').map(Number); return makeZ(computeZmanim({ y, m, d })); };

// ---------------------------------------------------------------- contract
const ROLES = new Set('kohen kohen_gadol kohen_gadol_white segan levi levi_boy israelite woman elder sanhedrin guard_levi nazir child'.split(' '));
const CUES = new Set('trumpet-tekiah trumpet-teruah shofar-set gate-boom great-gate-open magrefah muchni knock barkai gevini shalom-call cymbal choir-psalm kinnor nevel chalil bells grinder-chant sheep doves crowd-prostrate footsteps keys'.split(' '));
const CONF = new Set(['explicit', 'ordering', 'reconstruction']);
const LAYERS = new Set(['halachic', 'ritual', 'aggadah']);
const DT = new Set([...DAY_TYPES, 'occasional']);
const ids = new Set();
const point = (spec) => {
  if (Array.isArray(spec)) return spec.length >= 2 && spec.every(Number.isFinite) ? [spec[0], spec[1], spec[2]] : null;
  if (spec && spec.el) {
    const e = SITE.elements[spec.el]; if (!e || !e.box) return null;
    const f = spec.f || [0.5, 0.5, 1];
    return [0, 1, 2].map((i) => e.box.min[i] + (e.box.max[i] - e.box.min[i]) * (f[i] ?? 0.5));
  }
  return null;
};
for (const e of EVENTS) {
  const tag = e.id || '(no id)';
  if (!e.id || ids.has(e.id)) err(`${tag}: missing or duplicate id`); ids.add(e.id);
  if (!e.title?.en || !e.title?.he) err(`${tag}: title en/he`);
  if (!Array.isArray(e.dayTypes) || !e.dayTypes.length || !e.dayTypes.every((d) => DT.has(d))) err(`${tag}: dayTypes ${e.dayTypes}`);
  for (const k of ['start', 'end']) if (!Number.isFinite(resolver(DEFAULT)(e.when?.[k]))) err(`${tag}: when.${k} does not resolve`);
  if (!CONF.has(e.timing?.confidence) || typeof e.timing?.note !== 'string' || !e.timing.note) err(`${tag}: timing`);
  if (!SITE.zones[e.zone]) err(`${tag}: zone ${e.zone} not in site.js`);
  if (!point(e.pos)) err(`${tag}: pos does not resolve`);
  if (!point(e.view?.at) || !Number.isFinite(e.view?.heading) || e.view.heading < 0 || e.view.heading >= 360) err(`${tag}: view`);
  if (typeof e.summary !== 'string' || e.summary.length < 20) err(`${tag}: summary`);
  if (typeof e.description !== 'string' || e.description.length < 80) err(`${tag}: description`);
  const paras = e.description.split('\n\n').length; if (paras > 3) err(`${tag}: ${paras} paragraphs`);
  if (!Array.isArray(e.participants) || !e.participants.every((p) => ROLES.has(p.role) && Number.isInteger(p.count) && p.count > 0)) err(`${tag}: participants`);
  if (!Array.isArray(e.sources) || !e.sources.length || !e.sources.every((s) => typeof s === 'string' && s)) err(`${tag}: sources`);
  if (!Array.isArray(e.sounds) || !e.sounds.every((s) => CUES.has(s))) err(`${tag}: sounds ${e.sounds}`);
  if (typeof e.choreo !== 'string' || !/^[a-z-]+$/.test(e.choreo)) err(`${tag}: choreo`);
  if (![1, 2, 3].includes(e.importance)) err(`${tag}: importance`);
  if (!LAYERS.has(e.layer)) err(`${tag}: layer`);
  if (e.offerings !== undefined && !(Array.isArray(e.offerings) && e.offerings.length && e.offerings.every((o) => OFFERING_TYPES[o]))) err(`${tag}: offerings ${e.offerings} (ids of OFFERING_TYPES in src/data/offerings.js)`);
  const extra = Object.keys(e).filter((k) => !['id', 'title', 'dayTypes', 'when', 'timing', 'zone', 'pos', 'view', 'summary', 'description', 'participants', 'sources', 'sounds', 'choreo', 'importance', 'layer', 'offerings', 'byDay', 'occasion', 'byOccasion', 'onWeekday'].includes(k));
  if (e.onWeekday !== undefined && !(Number.isInteger(e.onWeekday) && e.onWeekday >= 0 && e.onWeekday <= 4 && e.dayTypes?.join() === 'weekday')) err(`${tag}: onWeekday ${e.onWeekday} (0–4, with dayTypes ['weekday'])`);
  if (extra.length) err(`${tag}: unexpected keys ${extra}`);
  const BS2 = String.fromCharCode(10, 10);
  // byDay: { [dayType]: { summary?, description?, sounds? } } — that day type's own text (eventsFor returns it)
  if (e.byDay !== undefined) {
    for (const [d, o] of Object.entries(e.byDay || {})) {
      if (!e.dayTypes?.includes(d)) err(`${tag}: byDay.${d} is not one of its dayTypes`);
      // `when` only on an occasion's event (its Shabbat windows): an ordinary event's times are one per event
      const bad = Object.keys(o || {}).filter((k) => !['summary', 'description', 'sounds', ...(e.occasion ? ['when'] : [])].includes(k));
      if (bad.length || !Object.keys(o || {}).length) err(`${tag}: byDay.${d} keys ${bad.length ? bad : '(none)'}`);
      if (o.when) for (const k of ['start', 'end']) if (!Number.isFinite(resolver(DEFAULT)(o.when[k]))) err(`${tag}: byDay.${d}.when.${k} does not resolve`);
      if (o.summary !== undefined && (typeof o.summary !== 'string' || o.summary.length < 20)) err(`${tag}: byDay.${d}.summary`);
      if (o.description !== undefined && (typeof o.description !== 'string' || o.description.length < 80 || o.description.split(BS2).length > 3)) err(`${tag}: byDay.${d}.description`);
      if (o.sounds !== undefined && !(Array.isArray(o.sounds) && o.sounds.every((x) => CUES.has(x)))) err(`${tag}: byDay.${d}.sounds`);
    }
    for (const d of Object.keys(e.byDay || {})) { const c = eventsFor(d, { occasions: [].concat(e.occasion || []) }).find((x) => x.id === e.id); if (!c || (e.byDay[d].summary && c.summary !== e.byDay[d].summary)) err(`${tag}: eventsFor('${d}') does not give its byDay text`); }
  }
  // occasions (Rosh Chodesh): `occasion` names one of OCCASIONS; `byOccasion` overrides only what may change that day
  if (e.occasion !== undefined && ![].concat(e.occasion).every((o) => OCCASIONS.includes(o))) err(`${tag}: occasion ${e.occasion} (one of ${OCCASIONS})`);
  if (e.occasion !== undefined && e.byOccasion !== undefined) err(`${tag}: an occasion's own event has no byOccasion`);
  for (const [k, o] of Object.entries(e.byOccasion || {})) {
    if (!OCCASIONS.includes(k)) err(`${tag}: byOccasion.${k} is not an occasion`);
    const bad = Object.keys(o || {}).filter((x) => !['when', 'timing', 'summary', 'description', 'sounds'].includes(x));
    if (bad.length || !Object.keys(o || {}).length) err(`${tag}: byOccasion.${k} keys ${bad.length ? bad : '(none)'}`);
    if (o.when) for (const w of ['start', 'end']) if (!Number.isFinite(resolver(DEFAULT)(o.when[w]))) err(`${tag}: byOccasion.${k}.when.${w} does not resolve`);
    if (o.timing && (!CONF.has(o.timing.confidence) || !o.timing.note)) err(`${tag}: byOccasion.${k}.timing`);
    if (o.summary !== undefined && (typeof o.summary !== 'string' || o.summary.length < 20)) err(`${tag}: byOccasion.${k}.summary`);
    if (o.description !== undefined && (typeof o.description !== 'string' || o.description.length < 80 || o.description.split(BS2).length > 3)) err(`${tag}: byOccasion.${k}.description`);
    if (o.sounds !== undefined && !(Array.isArray(o.sounds) && o.sounds.every((x) => CUES.has(x)))) err(`${tag}: byOccasion.${k}.sounds`);
  }
}

// the festivals' changes to the ordinary events (schedule-festivals.js DAY_CHANGES): known tags, known ids, known keys
for (const [tag, c] of Object.entries(DAY_CHANGES)) {
  if (!OCCASIONS.includes(tag)) err(`DAY_CHANGES.${tag} is not an occasion`);
  for (const part of [c, c.weekday, c.friday, c.shabbat]) {
    if (!part) continue;
    for (const id of [...(part.hide || []), ...(part.show || []), ...Object.keys(part.set || {})]) if (!ids.has(id)) err(`DAY_CHANGES.${tag}: unknown event ${id}`);
    for (const [id, o] of Object.entries(part.set || {})) {
      const bad = Object.keys(o).filter((x) => !['when', 'timing', 'title', 'summary', 'description', 'participants', 'sources', 'sounds', 'offerings', 'byDay'].includes(x));
      if (bad.length) err(`DAY_CHANGES.${tag}.${id}: keys ${bad}`);
      if (o.title && !(o.title.en && o.title.he)) err(`DAY_CHANGES.${tag}.${id}: title en/he`);
      if (o.summary !== undefined && o.summary.length < 20) err(`DAY_CHANGES.${tag}.${id}: summary`);
      if (o.description !== undefined && (o.description.length < 80 || o.description.split('\n\n').length > 3)) err(`DAY_CHANGES.${tag}.${id}: description`);
      if (o.timing && (!CONF.has(o.timing.confidence) || !o.timing.note)) err(`DAY_CHANGES.${tag}.${id}: timing`);
      for (const w of [o.when, o.byDay?.shabbat?.when]) if (w) for (const k of ['start', 'end']) if (!Number.isFinite(resolver(DEFAULT)(w[k]))) err(`DAY_CHANGES.${tag}.${id}: when.${k}`);
    }
  }
}

// ---------------------------------------------------------------- durations on every date (wrap past midnight allowed)
// times(z, list): each event's window by its own `when` — the list is EVENTS, or a day's eventsFor copies (a Rosh
// Chodesh day's byOccasion / byDay windows)
const times = (z, list = EVENTS) => { const r = resolver(z); const m = {}; for (const e of list) m[e.id] = { t0: r(e.when.start), t1: r(e.when.end) }; return m; };
// the day lists checked below: every day type, as an ordinary day and as Rosh Chodesh
const RC = { occasions: ['rosh-chodesh'] };
const DAY_LISTS = DAY_TYPES.flatMap((dt) => [{ dt, occ: '', list: eventsFor(dt) }, { dt, occ: 'rosh-chodesh', list: eventsFor(dt, RC) }]);
// the festivals, each on its own real date (one for every day type it can fall on), with that date's tags and zmanim
const FEST = festivalDays().map((d) => ({ ...d, list: eventsFor(d.dt, { occasions: d.occ, weekday: d.wd }) }));
for (const { date, dt, name, list } of FEST) {
  const T = times(zFor(date), list);
  for (const e of list) { const { t0, t1 } = T[e.id], dur = wrap(t1 - t0); if (!(dur > 0 && dur <= 15 * 60)) err(`${date} ${name} ${dt} ${e.id}: duration ${dur.toFixed(1)} min (${hm(t0)}→${hm(t1)})`); }
}
for (const ds of DATES) {
  for (const { dt, occ, list } of [{ dt: '', occ: '', list: EVENTS }, ...DAY_LISTS.filter((d) => d.occ)]) {
    const T = times(zFor(ds), list);
    for (const e of list) {
      const { t0, t1 } = T[e.id], dur = wrap(t1 - t0);
      if (!(dur > 0 && dur <= 15 * 60)) err(`${ds}${occ ? ` ${dt} ${occ}` : ''} ${e.id}: duration ${dur.toFixed(1)} min (${hm(t0)}→${hm(t1)})`);
    }
  }
}

// ---------------------------------------------------------------- ordering (sources' sequence) on every date
// [a, b]: a ends no later than b starts (minutes measured forward from a's start, so night chains work)
const SEQ = [
  ['moked-night', 'memuneh-knock'], ['dawn-immersion', 'memuneh-knock'], ['gevini', 'memuneh-knock'], ['memuneh-knock', 'first-lottery'],
  ['first-lottery', 'torch-inspection'], ['first-lottery', 'lamp-inspection-shabbat'], ['torch-inspection', 'muchni'],
  ['torch-inspection', 'chavitin-bakers'], ['muchni', 'terumat-hadeshen'], ['terumat-hadeshen', 'clearing-altar'], ['fats-burning', 'clearing-altar'],
  ['clearing-altar', 'tapuach'], ['tapuach', 'great-pile'], ['great-pile', 'second-pile'], ['second-pile', 'second-lottery'],
  ['second-lottery', 'barkai'], ['barkai', 'lamb-brought'], ['barkai', 'vessels'], ['lamb-brought', 'lamb-watered'], ['vessels', 'lamb-watered'],
  ['vessels', 'dishun-men'], ['lamb-watered', 'tamid-slaughter'], ['dishun-men', 'great-gate'], ['gates-blasts', 'great-gate'],
  ['great-gate', 'tamid-slaughter'], ['great-gate', 'inner-clearing'], ['inner-clearing', 'tamid-blood'], ['tamid-slaughter', 'tamid-blood'],
  ['tamid-blood', 'flaying'], ['flaying', 'limbs-to-ramp'], ['limbs-to-ramp', 'gazit-shema'], ['gazit-shema', 'third-fourth-lottery'],
  ['third-fourth-lottery', 'coal-pan'], ['coal-pan', 'magrefah'], ['magrefah', 'into-heichal'], ['into-heichal', 'ketoret-morning'],
  ['ketoret-morning', 'birkat-kohanim'], ['birkat-kohanim', 'limbs-up'], ['limbs-up', 'libation'], ['chavitin-bakers', 'libation'],
  ['libation', 'song-weekday'], ['libation', 'song-friday'], ['libation', 'song-shabbat'],
  ['song-shabbat', 'shabbat-musaf'], ['shabbat-musaf', 'showbread-swap'], ['showbread-swap', 'bazichin'], ['bazichin', 'showbread-divided'],
  // Shabbat between the services: the bread is not eaten before the frankincense burns (Rambam TuM 4:10); the Kohen
  // Gadol's loaves are shown until the incoming watch gathers for the lottery (staging); the altar's tending is shown
  // after the bazichin and before the afternoon crew takes the altar
  ['bazichin', 'showbread-eaten'], ['showbread-divided', 'showbread-eaten'], ['showbread-eaten', 'afternoon-lottery-shabbat'],
  ['bazichin', 'shabbat-altar-day'], ['shabbat-altar-day', 'tamid-afternoon'],
  ['song-weekday', 'sanhedrin'], ['song-weekday', 'private-offerings'], ['showbread-divided', 'afternoon-lottery-shabbat'],
  ['sanhedrin', 'tamid-afternoon'], ['private-offerings', 'tamid-afternoon'], ['kayitz-hamizbeach', 'tamid-afternoon'], ['court-in-chel', 'tamid-afternoon'],
  ['afternoon-lottery', 'tamid-afternoon'], ['afternoon-lottery-shabbat', 'tamid-afternoon'], ['tamid-afternoon', 'afternoon-flaying'],
  ['afternoon-flaying', 'ketoret-afternoon'], ['ketoret-afternoon', 'menorah-lighting'], ['menorah-lighting', 'afternoon-limbs'],
  ['afternoon-limbs', 'afternoon-song'], ['afternoon-limbs', 'afternoon-song-shabbat'], ['afternoon-song', 'friday-blasts-work'],
  ['friday-blasts-work', 'friday-blasts-holy'], ['friday-blasts-holy', 'locking-up'], ['afternoon-song', 'locking-up'],
  ['afternoon-song', 'seals'], ['seals', 'friday-blasts-work'], ['seals', 'locking-up'], ['song-weekday', 'kodashim-meal'], ['kodashim-meal', 'tamid-afternoon'],
  ['locking-up', 'moked-night'],
  // Rosh Chodesh (checked on its own day lists): the musaf after the tamid's song (Rambam TuM 7:1), on Shabbat after the
  // Shabbat musaf (Zevachim 10:1); its song after its rites; the individuals' offerings and the showbread after it
  ['song-weekday', 'rc-musaf-slaughter'], ['song-friday', 'rc-musaf-slaughter'], ['shabbat-musaf', 'rc-musaf-slaughter'],
  ['shabbat-musaf', 'rc-musaf-flaying'], ['shabbat-musaf', 'rc-goat-chatat'], ['shabbat-musaf', 'rc-musaf-limbs'],
  ['rc-musaf-slaughter', 'rc-musaf-song'], ['rc-goat-chatat', 'rc-musaf-song'], ['rc-musaf-flaying', 'rc-musaf-song'], ['rc-musaf-limbs', 'rc-musaf-song'],
  ...['private-offerings', 'notar-burning', 'altar-blood', 'private-flaying', 'bird-offerings', 'meal-offerings', 'nikanor-purifications', 'altar-limbs', 'tenufah', 'metzora', 'showbread-swap']
    .map((id) => ['rc-musaf-song', id]),
  // individuals' offerings (src/data/offerings.js): after the morning song, before the afternoon tamid; the evening after it
  ...['private-flaying', 'altar-blood', 'altar-limbs', 'bird-offerings', 'meal-offerings', 'tenufah', 'nikanor-purifications', 'notar-burning']
    .flatMap((id) => [['song-weekday', id], ['song-friday', id], [id, 'tamid-afternoon']]),
  ['afternoon-song', 'evening-altar'], ['afternoon-song', 'friday-last-fats'], ['afternoon-song', 'kodashim-meal-night'],
  ['afternoon-song-shabbat', 'shabbat-evening-altar'], ['evening-altar', 'late-turning'], ['shabbat-evening-altar', 'late-turning'],
  ['night-turning', 'clearing-altar'], ['scouring', 'late-turning'],
];
// [a, b]: a starts no later than b starts (within 12 h)
const SEQ_START = [['locking-up', 'night-watch'], ['night-watch', 'ish-har-habayit'], ['fats-burning', 'locking-up'], ['maamad-morning', 'tamid-slaughter'], ['gate-levites', 'tamid-slaughter']];
const byId = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
for (const [a, b] of SEQ) if (!byId[a] || !byId[b]) err(`SEQ names unknown event ${a} / ${b}`);
// a pair is checked on the ordinary windows when both run on some ordinary day, else on the Rosh Chodesh day lists
// (its windows there, a pair whose events are not on one day list is not a pair)
const RC_ONLY = (id) => !!byId[id]?.occasion;
// events wholly inside another's window
const INSIDE = [['scouring', 'kodashim-meal-night'], ['late-turning', 'fats-burning'], ['night-turning', 'fats-burning'], ['sleeping-guard', 'ish-har-habayit'], ['mesibah-keri', 'moked-night'], ['magrefah', 'maamad-morning'], ['tamid-slaughter', 'maamad-morning'],
  ['impure-east-gate', 'maamad-morning'], ['tamid-afternoon', 'maamad-afternoon'], ['afternoon-song', 'maamad-afternoon']];
const seqCheck = (ds, T, pairs, tag = '') => {
  for (const [a, b] of pairs) {
    if (!T[a] || !T[b]) continue;
    const A = T[a], B = T[b];
    // a ends ≤ b starts, measured forward from a.start (≤ 20 h ahead)
    const aEnd = wrap(A.t1 - A.t0), bStart = wrap(B.t0 - A.t0);
    if (!(aEnd <= bStart + 1e-6 && bStart < 20 * 60)) err(`${ds}${tag}: ${a} (${hm(A.t0)}–${hm(A.t1)}) should end before ${b} starts (${hm(B.t0)})`);
  }
};
// the festivals' own order (docs/decisions/festivals.md)
const chain = (...l) => l.slice(1).map((b, i) => [l[i], b]);
const FEST_SEQ = [
  ...chain('fest-hallel', 'fest-musaf-slaughter', 'fest-musaf-song'), ['fest-musaf-goat', 'fest-musaf-song'], ['fest-musaf-flaying', 'fest-musaf-song'], ['fest-musaf-limbs', 'fest-musaf-song'],
  ['shabbat-musaf', 'fest-hallel'], ['shabbat-musaf', 'fest-musaf-slaughter'], ['rc-musaf-limbs', 'fest-musaf-slaughter'], ['fest-musaf-song', 'private-offerings'], ['fest-musaf-song', 'showbread-swap'], ['gates-opened', 'fest-court-fills'],
  ...chain('song-weekday', 'fest-hallel'), ...chain('song-friday', 'fest-hallel'), ...chain('song-shabbat', 'fest-hallel'),
  ...chain('ep-two-loaves', 'afternoon-lottery', 'tamid-afternoon', 'ketoret-afternoon', 'menorah-lighting', 'afternoon-limbs', 'afternoon-song', 'ep-group-1', 'ep-group-2', 'ep-group-3', 'ep-washing', 'locking-up'), ['ep-going-out', 'locking-up'],
  ...chain('omer-brought', 'omer-prepared'), ...chain('fest-musaf-song', 'omer-waving', 'omer-handful', 'tamid-afternoon'),
  ...chain('fest-musaf-song', 'shavuot-loaves', 'shavuot-bread-animals', 'shavuot-loaves-divided', 'private-offerings', 'tamid-afternoon'), ...chain('shavuot-bikkurim', 'shavuot-bikkurim-court', 'tamid-afternoon'),
  ...chain('rh-new-moon', 'rc-musaf-slaughter', 'rh-shofar', 'tamid-afternoon'), ['fest-musaf-song', 'rh-shofar'],
  ...chain('yk-animals-pass', 'yk-oath', 'yk-vigil'),
  ...chain('yk-vigil-late', 'barkai', 'yk-immersion-1', 'great-gate', 'yk-tamid', 'yk-incense-morning', 'yk-tamid-altar', 'libation', 'song-weekday', 'yk-musaf', 'yk-immersion-2', 'yk-confession-1', 'yk-lots', 'yk-confession-2', 'yk-coals',
    'yk-incense-inside', 'yk-bull-blood', 'yk-goat-slaughter', 'yk-blood-inside', 'yk-scapegoat', 'yk-goat-way', 'yk-signal', 'yk-reading', 'yk-immersion-3', 'yk-rams', 'yk-rams-altar', 'yk-tamid-afternoon', 'yk-immersion-4', 'yk-pan-out',
    'yk-immersion-5', 'yk-incense-afternoon', 'afternoon-song', 'yk-going-home', 'locking-up'), ...chain('yk-scapegoat', 'yk-emurim', 'yk-bodies-out', 'yk-reading'), ['yk-incense-afternoon', 'afternoon-song-shabbat'],
  ...chain('sukkot-water-gate', 'sukkot-water-pouring', 'fest-hallel'), ...chain('fest-musaf-song', 'sukkot-aravah', 'private-offerings'), ...chain('fest-musaf-song', 'hoshana-circuits', 'private-offerings'),
  ...chain('afternoon-song', 'sbh-lighting', 'sbh-dancing'), ...chain('sbh-dancing-late', 'sbh-cockcrow', 'sukkot-water-gate'),
];
for (const [a, b] of FEST_SEQ) if (!byId[a] || !byId[b]) err(`FEST_SEQ names unknown event ${a} / ${b}`);
for (const { date, dt, name, list } of FEST) {
  const T = times(zFor(date), list);
  // (where the ashes are lifted just after midnight, Gevini's call at cockcrow comes after the first lottery, not before it)
  seqCheck(date, T, [...SEQ, ...FEST_SEQ].filter(([a]) => a !== 'gevini' || wrap(T['memuneh-knock'].t0) > 120), ` ${dt} ${name}`);
  for (const [a, b] of INSIDE) {
    const A = T[a], B = T[b];
    if (!A || !B) continue;
    const s = wrap(A.t0 - B.t0), e2 = wrap(A.t1 - B.t0), len = wrap(B.t1 - B.t0);
    if (!(s <= len && e2 <= len && s <= e2)) err(`${date} ${name}: ${a} (${hm(A.t0)}–${hm(A.t1)}) not inside ${b} (${hm(B.t0)}–${hm(B.t1)})`);
  }
}
for (const ds of DATES) {
  const T = times(zFor(ds));
  seqCheck(ds, T, SEQ.filter(([a, b]) => byId[a] && byId[b] && !RC_ONLY(a) && !RC_ONLY(b)));
  // every pair again on each Rosh Chodesh day list, with that day's windows (only pairs of events both on the list)
  for (const { dt, occ, list } of DAY_LISTS) if (occ) seqCheck(ds, times(zFor(ds), list), SEQ, ` ${dt} ${occ}`);
  for (const [a, b] of SEQ_START) { const A = T[a], B = T[b]; if (wrap(B.t0 - A.t0) > 12 * 60) err(`${ds}: ${a} (${hm(A.t0)}) should start before ${b} (${hm(B.t0)})`); }
  for (const [a, b] of INSIDE) {
    const A = T[a], B = T[b];
    const s = wrap(A.t0 - B.t0), e2 = wrap(A.t1 - B.t0), len = wrap(B.t1 - B.t0);
    if (!(s <= len && e2 <= len && s <= e2)) err(`${ds}: ${a} (${hm(A.t0)}–${hm(A.t1)}) not inside ${b} (${hm(B.t0)}–${hm(B.t1)})`);
  }
}

// the promised actions (FESTIVAL_ACTIONS): every festival event has one, and it falls inside the event on every date
for (const e of FESTIVAL_EVENTS) if (!FESTIVAL_ACTIONS[e.id]) err(`${e.id}: no FESTIVAL_ACTIONS entry (when does the thing to see begin?)`);
for (const { date, list } of FEST) {
  const R = resolver(zFor(date)), T = times(zFor(date), list);
  for (const e of list) for (const [a, lasts] of FESTIVAL_ACTIONS[e.id] || []) {
    const after = typeof a === 'number' ? a : wrap(R(a) - T[e.id].t0), len = wrap(T[e.id].t1 - T[e.id].t0);
    if (!(after >= 0 && lasts > 0 && after + lasts <= len + 0.05)) err(`${date} ${e.id}: action at +${after.toFixed(1)} for ${lasts} min is outside the event (${len.toFixed(1)} min)`);
  }
}

// ---------------------------------------------------------------- crews: one group of people cannot be in two places at once
// (allowed when the two events share a zone or a choreography module, i.e. one staging)
const CREW = {
  memuneh: ['memuneh-knock', 'first-lottery', 'torch-inspection', 'lamp-inspection-shabbat', 'second-lottery', 'gazit-shema', 'third-fourth-lottery', 'ketoret-morning'],
  'first-winner': ['dawn-immersion', 'first-lottery', 'terumat-hadeshen', 'clearing-altar', 'tapuach', 'great-pile', 'second-pile', 'second-lottery'],
  'altar-company': ['torch-inspection', 'lamp-inspection-shabbat', 'clearing-altar', 'tapuach', 'great-pile', 'second-pile', 'second-lottery'],
  'chavitin-bakers': ['chavitin-bakers'],
  slaughterer: ['lamb-watered', 'tamid-slaughter', 'gazit-shema', 'third-fourth-lottery', 'birkat-kohanim'],
  thrower: ['tamid-slaughter', 'tamid-blood', 'gazit-shema', 'third-fourth-lottery', 'birkat-kohanim'],
  'dishun-men': ['second-lottery', 'dishun-men', 'great-gate', 'inner-clearing', 'gazit-shema', 'third-fourth-lottery', 'into-heichal', 'ketoret-morning', 'birkat-kohanim'],
  nine: ['second-lottery', 'lamb-watered', 'tamid-slaughter', 'flaying', 'limbs-to-ramp', 'gazit-shema', 'third-fourth-lottery', 'birkat-kohanim', 'limbs-up'],
  'incense-man': ['third-fourth-lottery', 'coal-pan', 'ketoret-morning', 'birkat-kohanim'],
  'pan-man': ['coal-pan', 'into-heichal', 'birkat-kohanim'],
  trumpeters: ['gates-blasts', 'libation', 'song-weekday', 'song-friday', 'song-shabbat', 'shabbat-musaf', 'rc-musaf-song', 'fest-musaf-song', 'sukkot-water-gate', 'sukkot-aravah', 'hoshana-circuits', 'rh-shofar', 'ep-group-1', 'ep-group-2', 'ep-group-3', 'sbh-cockcrow', 'afternoon-song', 'afternoon-song-shabbat', 'friday-blasts-work', 'friday-blasts-holy'],
  segan: ['limbs-up', 'libation', 'afternoon-song', 'afternoon-song-shabbat'],
  'kohen-gadol': ['ketoret-morning', 'birkat-kohanim', 'limbs-up', 'showbread-eaten'],
  choir: ['song-weekday', 'song-friday', 'song-shabbat', 'shabbat-musaf', 'rc-musaf-song', 'fest-musaf-song', 'fest-hallel', 'ep-group-1', 'ep-group-2', 'ep-group-3', 'shavuot-bikkurim-court', 'afternoon-song', 'afternoon-song-shabbat'],
  // the one man of Yom Kippur
  'kohen-gadol-yk': EVENTS.filter((e) => e.choreo === 'yom-kippur' && (e.participants || []).some((p) => p.role.startsWith('kohen_gadol'))).map((e) => e.id),
  maamad: ['maamad-morning', 'maamad-afternoon'],
  sanhedrin: ['sanhedrin', 'court-in-chel'],
  'ish-har-habayit': ['ish-har-habayit', 'sleeping-guard'],
  'locking-kohen': ['locking-up', 'moked-night'],
  'moked-sleepers': ['moked-night', 'memuneh-knock'],
  // on Shabbat the outgoing watch offers the morning tamid and the musafim (Sukkah 56b), Rosh Chodesh's too
  'outgoing-mishmar': ['shabbat-musaf', 'rc-musaf-slaughter', 'rc-musaf-limbs', 'showbread-swap', 'showbread-divided'],
  // the Rosh Chodesh musaf's men are not in the individuals' stream that day (it waits for the musaf)
  'rc-musaf': ['rc-musaf-slaughter', 'rc-goat-chatat', 'rc-musaf-flaying', 'rc-musaf-limbs', 'private-offerings', 'altar-blood', 'altar-limbs'],
  'incoming-mishmar': ['bazichin', 'showbread-divided', 'afternoon-lottery-shabbat', 'tamid-afternoon', 'afternoon-flaying', 'afternoon-limbs', 'afternoon-song-shabbat'],
  'seal-officers': ['seals'],
  'afternoon-crew': ['afternoon-lottery', 'tamid-afternoon', 'afternoon-flaying', 'afternoon-limbs', 'afternoon-song'],
  'afternoon-incense': ['afternoon-lottery', 'ketoret-afternoon'],
  'menorah-man': ['into-heichal', 'menorah-lighting'],
};
for (const [crew, list] of Object.entries(CREW)) for (const id of list) if (!byId[id]) err(`CREW ${crew}: unknown ${id}`);
for (const ds of DATES) {
  for (const { dt, occ, list, date } of ds === DATES[0] ? [...DAY_LISTS, ...FEST.map((f) => ({ ...f, occ: f.name }))] : DAY_LISTS) {
    const T = times(zFor(date || ds), list);
    const on = new Set(list.map((e) => e.id));
    for (const [crew, list] of Object.entries(CREW)) {
      const L = list.filter((id) => on.has(id));
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const A = byId[L[i]], B = byId[L[j]], a = T[A.id], b = T[B.id];
        const la = wrap(a.t1 - a.t0), lb = wrap(b.t1 - b.t0), d = wrap(b.t0 - a.t0);
        const overlap = d < la || wrap(a.t0 - b.t0) < lb;
        if (overlap && A.zone !== B.zone && A.choreo !== B.choreo) err(`${ds} ${dt}${occ ? ` ${occ}` : ''} crew ${crew}: ${A.id} (${A.zone} ${hm(a.t0)}–${hm(a.t1)}) overlaps ${B.id} (${B.zone} ${hm(b.t0)}–${hm(b.t1)})`);
      }
    }
  }
}

// ---------------------------------------------------------------- places: zones of pos and view, walkable views
const E = SITE.elements;
function solidBoxes(e) {
  const p = e.params || {};
  const bx = (x0, y0, z0, x1, y1, z1) => ({ min: [x0, y0, z0], max: [x1, y1, z1] });
  if (p.groundPiece) return [p.groundPiece, ...(p.flying || []).map((f) => bx(e.box.min[0], f.y[0], f.undersideZ, e.box.max[0], f.y[1], Math.max(...f.topZ)))];
  if (Array.isArray(p.pieces)) return p.pieces;
  if (Array.isArray(p.segments)) return p.segments.map((s) => (s.min ? s : s.box)).filter((b) => b && b.min);
  if (Array.isArray(p.cells)) return p.cells.map((c) => c.box);
  if (Array.isArray(p.pillars)) { const h = (p.section ?? 1) / 2; return p.pillars.map(([x, y, z]) => bx(x - h, y - h, z, x + h, y + h, z + (p.shaftH ?? 0) + 1)); }
  if (Array.isArray(p.tables)) return p.tables;
  return e.box ? [e.box] : [];
}
const inBox = (q, b, eps = 0) => q[0] > b.min[0] + eps && q[0] < b.max[0] - eps && q[1] > b.min[1] + eps && q[1] < b.max[1] - eps && q[2] > b.min[2] && q[2] < b.max[2];
const SKIP_EL = new Set(['mount.soreg', 'mount.soreg.breaches', 'azarah.amah-channel', 'altar.rings', 'altar.chut-hasikra', 'altar.shitin', 'altar.libation-cups', 'mount.watch-posts',
  'azarah.stations', 'azarah.achsadra-route', 'heichal.even-shetiyah', 'heichal.lul-west', 'altar.maarachah-area', 'altar.walkway', 'heichal.ulam.chains', 'heichal.ulam.vine', 'heichal.ulam.nivreshet']);
// the solid elements (walls minus their openings/voids/cutouts, fixtures, slabs) with their holes, built once
const SOLIDS = Object.values(E)
  .filter((e) => e.box && !SKIP_EL.has(e.id) && !e.id.startsWith('context.') && !['zone', 'floor', 'opening', 'gate', 'curtain', 'stair', 'ramp', 'chamber'].includes(e.kind))
  .map((e) => ({
    id: e.id, boxes: solidBoxes(e),
    holes: ['openings', 'voids', 'replacedBy', 'alsoPierces'].flatMap((k) => [].concat(e.params?.[k] ?? [])).map((id) => E[id]?.box).filter(Boolean)
      .concat((e.params?.cutouts || []).map((c) => c.box)),
  }));
const solidAt = (p) => SOLIDS.find((s) => s.boxes.some((b) => inBox(p, b, 0.01)) && !s.holes.some((h) => inBox(p, { min: h.min, max: h.max }, -0.01)))?.id || null;
function hits(q) {
  // body column: feet + 0.3 … head (≈ +3.3 amot) — any solid element
  const out = [];
  for (const dz of [0.3, 1.5, 3.2]) { const id = solidAt([q[0], q[1], q[2] + dz]); if (id) out.push(id); }
  return [...new Set(out)];
}
const chambersAt = (q) => Object.values(E).filter((e) => e.kind === 'chamber' && e.box && inBox([q[0], q[1], q[2] + 1], e.box)).map((e) => e.id);
function expectedFloor(X, Y, zone) {
  if (zone === 'kevesh') return 16 + Math.max(0, Math.min(32, Y - 275.5)) * 9 / 32;
  if (zone === 'fifteen-steps') {
    // the semicircular flight (site.js en.steps15): the tread under a plan point, by its radius from the gate
    const p = E['en.steps15']?.params;
    if (p?.stepRadii) {
      const r = Math.hypot(X - p.center[0], Y - p.center[1]);
      if (r <= p.landingRadius) return p.stepRadii[p.stepRadii.length - 1].topZ;
      const s = [...p.stepRadii].reverse().find((st) => r <= st.rOuter);
      return s ? s.topZ : p.center[2];
    }
  }
  return SITE.zones[zone]?.floorZ;
}
// The eye ray (qa-r1 DATA-2): from the eye (≈ 1.6 m over the stand) along the view's heading, pitched down as the
// player arrives (ARRIVAL.pitch −4°), solid fabric within SIGHT_MIN amot (≈ 4 m) means the view faces a wall (warning).
// Chambers are hollow in site.js: entering one from outside counts as meeting its wall, unless it is the event's own
// place, the room holding the event (a view into it through its door). Door leaves are not in site.js (a shut gate or wicket reads as open
// here) — the Go-instant shots are the check for those.
const EYE = 3.3, SIGHT_MIN = 8, SIGHT_PITCH = -4;
function sightHit(v, heading, at) {
  const h = (heading * Math.PI) / 180, dz = Math.tan((SIGHT_PITCH * Math.PI) / 180);
  const eye = [v[0], v[1], v[2] + EYE];
  const inside = new Set(Object.values(E).filter((e) => e.kind === 'chamber' && e.box && inBox(eye, e.box)).map((e) => e.id));
  for (let d = 0.5; d <= SIGHT_MIN; d += 0.25) {
    const p = [eye[0] + Math.sin(h) * d, eye[1] + Math.cos(h) * d, eye[2] + dz * d];
    const s = solidAt(p);
    if (s) return { d, id: s };
    const ch = Object.values(E).find((e) => e.kind === 'chamber' && e.box && !inside.has(e.id) && inBox(p, e.box) && !inBox([at[0], at[1], at[2] + 0.5], e.box));
    if (ch) return { d, id: ch.id };
  }
  return null;
}
const viewRows = [];
for (const e of EVENTS) {
  const p = point(e.pos), v = point(e.view.at);
  const pz = zoneAtSite(p[0], p[1], p[2] + 0.5);
  if (pz !== e.zone) warn(`${e.id}: pos zone is ${pz}, event zone ${e.zone}`);
  if (!Number.isFinite(v[2])) { err(`${e.id}: view has no Z`); continue; }
  const vz = zoneAtSite(v[0], v[1], v[2] + 0.5);
  if (!vz || vz === 'outside') err(`${e.id}: view in zone ${vz}`);
  const fz = expectedFloor(v[0], v[1], vz);
  if (!Number.isFinite(fz) || Math.abs(fz - v[2]) > 0.6) err(`${e.id}: view Z ${v[2]} vs floor ${fz} of zone ${vz}`);
  const h = hits(v); if (h.length) err(`${e.id}: view inside solid ${h}`);
  // the soreg as built: its thin zone strips (the element box is only the envelope of its path)
  for (const [mn, mx] of SITE.zones.soreg.boxes) if (inBox([v[0], v[1], v[2] + 0.3], { min: mn, max: mx })) err(`${e.id}: view inside the soreg`);
  const ROOMS = { 'beit-hamoked': 'azarah.moked.hall', gazit: 'azarah.chamber.gazit', 'beit-avtinas': 'azarah.beit-avtinas',
    'beit-hatevilah': 'azarah.underground.beit-hatevilah', 'en-chamber-wood': 'en.chamber.wood', 'en-chamber-nazirites': 'en.chamber.nazirites',
    'lishkat-chavitin': 'azarah.chamber.chavitin', 'etz-parhedrin': 'azarah.chamber.etz' };
  const ch = chambersAt(v).filter((c) => c !== ROOMS[vz]); if (ch.length) warn(`${e.id}: view inside chamber ${ch}`);
  // not when the fabric met is the event's own element (the muchni seen at the kiyor)
  const sh = sightHit(v, e.view.heading, p);
  if (sh && !(e.pos?.el && sh.id.startsWith(e.pos.el))) warn(`${e.id}: view faces ${sh.id} ${(sh.d * 0.48).toFixed(1)} m ahead (heading ${e.view.heading}) — check it with a shot`);
  const dist = Math.hypot(p[0] - v[0], p[1] - v[1]);
  viewRows.push(`${e.id.padEnd(26)} pos ${pz.padEnd(22)} view ${String(vz).padEnd(22)} d=${dist.toFixed(1)}`);
}
// zone stands (zones-content.js header): inside their own zone; a standHeading only with a stand, and the eye ray lint
for (const [id, z] of Object.entries(ZONE_CONTENT)) {
  if (Array.isArray(z.stand) && zoneAtSite(z.stand[0], z.stand[1], z.stand[2] + 0.4) !== id) err(`zone ${id}: stand ${z.stand} is in zone ${zoneAtSite(z.stand[0], z.stand[1], z.stand[2] + 0.4)}`);
  if (z.standHeading === undefined) continue;
  if (!Array.isArray(z.stand)) err(`zone ${id}: standHeading without a stand`);
  else if (!(Number.isFinite(z.standHeading) && z.standHeading >= 0 && z.standHeading < 360)) err(`zone ${id}: standHeading ${z.standHeading} is not a compass heading`);
  else { const sh = sightHit(z.stand, z.standHeading, z.stand); if (sh) warn(`zone ${id}: stand faces ${sh.id} ${(sh.d * 0.48).toFixed(1)} m ahead (heading ${z.standHeading})`); }
}

// ---------------------------------------------------------------- offering stations (src/data/offerings.js)
for (const [id, st] of Object.entries(STATIONS)) {
  if (!SITE.zones[st.zone]) err(`station ${id}: zone ${st.zone} not in site.js`);
  if (st.el && !SITE.elements[st.el]) err(`station ${id}: element ${st.el} not in site.js`);
  const p = st.at || (st.el && st.f ? point({ el: st.el, f: st.f }) : null);
  if (p && st.zone !== 'outside') { const zz = zoneAtSite(p[0], p[1], p[2] + 0.5); if (zz !== st.zone) warn(`station ${id}: point in zone ${zz}, stated ${st.zone}`); }
}
for (const t of Object.values(OFFERING_TYPES)) for (const s of t.steps || []) for (const a of [].concat(s.at || [])) if (!STATIONS[a]) err(`offering ${t.id} step ${s.id}: unknown station ${a}`);
// frequency: the sets' yields name real types, and each component's remainder after the sets is ≥ 0 with lo ≤ hi
{
  const F = OFFERING_RULES.frequency;
  for (const s of F.sets) {
    const y = OFFERING_TYPES[s]?.frequency?.yields;
    if (!y) { err(`frequency: set ${s} has no frequency.yields`); continue; }
    for (const c of Object.keys(y)) if (!OFFERING_TYPES[c]?.frequency || F.sets.includes(c)) err(`frequency: set ${s} yields unknown or composite type ${c}`);
  }
  for (const [id, [lo, hi]] of Object.entries(F.alone)) if (!(lo >= 0 && hi >= lo)) err(`frequency: ${id} alone [${lo}, ${hi}] — the sets bring more than the type's total`);
}

// ---------------------------------------------------------------- what the public reads cites what it can open
// The research report is not published with the site: a "Report §58" or "lock #7" in a description or a sources list
// is a dead reference (qa-r1 DATA-1). Cite the primary source or commentator the claim rests on, or say
// 'Reconstruction (model)'. Internal references belong in code comments only.
const DEAD_REF = /\breport\b[^.;)\]]*§|\blocks?\s*[#§]\s*\d|§\s*\d|\breport\s+(?:lock|register)\b|\bthe report(?:'s)?\b/i;
function scanText(tag, v, depth = 0) {
  if (depth > 6 || v == null) return;
  if (typeof v === 'string') { if (DEAD_REF.test(v)) err(`${tag}: internal report reference in public text: "${v.match(DEAD_REF)[0]}"`); return; }
  if (Array.isArray(v)) { v.forEach((x, i) => scanText(`${tag}[${i}]`, x, depth + 1)); return; }
  if (typeof v === 'object') for (const [k, x] of Object.entries(v)) scanText(`${tag}.${k}`, x, depth + 1);
}
for (const e of EVENTS) scanText(`event ${e.id}`, e);
for (const [id, z] of Object.entries(ZONE_CONTENT)) scanText(`zone ${id}`, z);
scanText('SANCTITY_SCALE', SANCTITY_SCALE);
for (const [id, t] of Object.entries(OFFERING_TYPES)) scanText(`offering ${id}`, t);
scanText('STATIONS', STATIONS); scanText('NESACHIM', NESACHIM);
for (const [id, g] of Object.entries(GLOSSARY)) scanText(`glossary ${id}`, g);

// ---------------------------------------------------------------- report
const T0 = times(DEFAULT);
console.log(`EVENTS ${EVENTS.length}; weekday ${eventsFor('weekday').length}, friday ${eventsFor('friday').length}, shabbat ${eventsFor('shabbat').length}, occasional ${eventsFor('occasional').length}; Rosh Chodesh: weekday ${eventsFor('weekday', RC).length}, friday ${eventsFor('friday', RC).length}, shabbat ${eventsFor('shabbat', RC).length}`);
// the calendar: the next Rosh Chodesh dates the model stages (time/zmanim.js occasionsOf), from the default date
{
  const out = [];
  for (let i = 0, d = new Date(Date.UTC(2026, 10, 2)); out.length < 4 && i < 200; i++, d.setUTCDate(d.getUTCDate() + 1)) {
    const c = { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
    if (occasionsOf(hebrewDate(c)).includes('rosh-chodesh')) out.push(`${d.toISOString().slice(0, 10)} (${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]}, ${hebrewDate(c).en})`);
  }
  console.log(`Rosh Chodesh after 2026-11-02: ${out.join(', ')}`);
  console.log(`festival days checked: ${FEST.map((f) => `${f.name} ${f.date} ${f.dt} (${f.list.length} events)`).join(', ')}`);
}
console.log(`choreo ids (${new Set(EVENTS.map((e) => e.choreo)).size}): ${[...new Set(EVENTS.map((e) => e.choreo))].join(', ')}`);
console.log('\n-- default date 2026-11-02 (alot 04:42, sunrise 05:56, sunset 16:49, tzeit 17:26):');
for (const e of EVENTS.filter((e) => !e.occasion).sort((a, b) => wrap(T0[a.id].t0 - 12 * 60) - wrap(T0[b.id].t0 - 12 * 60)))
  console.log(`${hm(T0[e.id].t0)}–${hm(T0[e.id].t1)}  ${e.id.padEnd(26)} [${e.dayTypes.join(',')}] ${e.timing.confidence}`);
if (process.argv.includes('--views')) console.log('\n' + viewRows.join('\n'));
console.log(`\nwarnings (${warns.length}):\n  ${warns.join('\n  ')}`);
console.log(`errors (${errors.length}):\n  ${errors.join('\n  ')}`);
process.exitCode = errors.length ? 1 : 0;
