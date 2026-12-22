// What a place or a rite is called, and said of, at the reading level in use (src/data/plain.js for Simple; the data's
// own names and texts for Scholar), in the interface's language.
import { PLAIN_PLACES, PLAIN_EVENTS } from '../data/plain.js';
import { L, isHe, t } from './i18n/index.js';

export const isSimple = (app) => app.ctx.settings.get('level') !== 'scholar';
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const head = (s) => String(s || '').split(' — ')[0];
const gloss = (s) => { const i = String(s || '').indexOf(' — '); return i > 0 ? s.slice(i + 3) : ''; };

/** a place's name as { en, he } at the reading level */
export function placeNames(app, id) {
  const n = app.data.zone(id)?.name || {};
  const p = isSimple(app) ? PLAIN_PLACES[id]?.name : null;
  if (p) return p;
  // "Lishkat HaParvah — the hide chamber": the English half in Simple, the name in Scholar
  const en = isSimple(app) ? cap(gloss(n.en)) || head(n.en) : head(n.en);
  return { en: en || id, he: head(n.he) || undefined };
}
export const placeName = (app, id) => (id ? L(placeNames(app, id)) : '');
/** the name in the other language, shown beside it ('' in Hebrew: a Hebrew reader needs no English beside it) */
export const placeOther = (app, id) => (isHe() ? '' : placeNames(app, id).he || '');
/** two or three plain sentences about a place as { en, he? }, or null */
export const placeText = (id) => PLAIN_PLACES[id]?.text || null;
/** the places Explore lists first, in the order of a walk */
export const MAIN_PLACES = Object.entries(PLAIN_PLACES).filter(([, p]) => p.main).sort((a, b) => a[1].main - b[1].main).map(([id]) => id);

/** the point (site amot) a place's best view turns to, or null */
export function placeView(ctx, id) {
  const l = PLAIN_PLACES[id]?.look;
  if (!l) return null;
  if (Array.isArray(l)) return l;
  const b = (ctx.elOpt?.(l.el) || ctx.site?.elements?.[l.el])?.box;
  return b ? [0, 1, 2].map((i) => b.min[i] + (b.max[i] - b.min[i]) * l.f[i]) : null;
}

/** a rite's title as { en, he } at the reading level (an individual's offering is named by its type) */
export function eventNames(app, ev) {
  if (!ev) return { en: '' };
  if (ev.dynamic) {
    const n = ev.typeName?.en ? ev.typeName : ev.title;
    return { en: n?.en || ev.id, he: n?.he };
  }
  const p = isSimple(app) ? PLAIN_EVENTS[ev.id]?.name : null;
  return { en: p || ev.title?.en || ev.id, he: ev.title?.he };
}
export const eventName = (app, ev) => L(eventNames(app, ev));
/** one or two plain sentences on a rite as { en, he? }: the plain text, else its own summary */
export function eventText(app, ev) {
  if (!ev) return null;
  return (isSimple(app) && PLAIN_EVENTS[ev.id]?.text) || (ev.summary ? { en: ev.summary } : null);
}

// ------------------------------------------------------------------ the hour in words
/** the part of the day in words: "Before dawn", "Early morning", "Evening" … */
export function partOfDay(time, m = time?.t) {
  const z = time?.zmanim;
  if (!z || !Number.isFinite(m)) return '';
  const day = (m - z.sunrise) / z.shaahDay;
  if (m < z.alot - 150) return t('Night');
  if (m < z.alot) return t('Before dawn');
  if (m < z.sunrise) return t('Dawn');
  if (day < 2.5) return t('Early morning');
  if (day < 5) return t('Morning');
  if (day < 7) return t('Midday');
  if (day < 9.5) return t('Afternoon');
  if (m < z.sunset) return t('Late afternoon');
  if (m < z.tzeit) return t('Nightfall');
  if (m < z.tzeit + 180) return t('Evening');
  return t('Night');
}
/** the rite that names the hour: the most important one going on, the one that began last among equals */
export function headline(app, m = app.ctx.time?.t) {
  const list = app.data.active(m, { dynamic: false }).filter((e) => !e.dynamic && e.layer !== 'aggadah');
  let best = null, bt = 0;
  for (const e of list) {
    const r = app.data.times(e);
    const since = r ? ((m - r.t0) % 1440 + 1440) % 1440 : 1e9;
    if (!best || (e.importance || 1) > (best.importance || 1) || ((e.importance || 1) === (best.importance || 1) && since < bt)) { best = e; bt = since; }
  }
  return best;
}
