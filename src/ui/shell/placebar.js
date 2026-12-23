// The strip at the top: where you are (in the interface's language, the Hebrew name beside the English one) and what
// time of day it is in words, with the rite that names the hour. A click opens Explore. Crossing into a part that only
// priests entered adds one more line for a few seconds (Settings can turn it off); a module may add one button there.
import { h, he, setText } from '../dom.js';
import { RESTRICTED_RUNG, LADDER } from '../data.js';
import { t, L } from '../i18n/index.js';
import { placeName, placeOther, partOfDay, headline, isSimple } from '../plain.js';
import { accessLead } from '../format.js';
import { speedControl } from './speed.js';

const DWELL = 700, NOTE_MS = 9000, NOTE_REPEAT = 120000;

export function createPlaceBar(app) {
  const { ctx, data } = app;
  const name = h('span.mk-place__name');
  const other = he('', 'mk-place__he');
  // one row beside the speed, always: where the rite's name does not fit it wraps out of the line and out of sight (Explore
  // and Now have it), never cut or on a second row
  const hour = h('span'), rite = h('span');
  const when = h('span.mk-place__when', hour, rite);
  const btn = h('button.mk-place__b', { type: 'button', on: { click: () => app.open('explore') } },
    h('span.mk-place__l1', name, other), when);
  const note = h('p.mk-place__note', { hidden: true });
  const mod = h('button.mk-btn.mk-place__mod', { type: 'button', hidden: true });
  const speed = speedControl({ get: () => app.rate(), set: (r) => app.setRate(r), pause: true, cls: '.mk-place__speed' });
  const el = h('header.mk-place', { 'aria-label': t('Where you are') }, h('div.mk-place__row.mk-live', btn, speed.btn), h('div.mk-live', speed.row), note, mod);
  const live = h('div.sr-only', { 'aria-live': 'polite' });
  const log = [];
  let zone = null, pend = null, last = '', noteT = 0, prevRung = null, flash = null, acc = 1;
  const noted = new Map(); // place -> when its note was last shown

  function say(s) { setText(live, ''); requestAnimationFrame(() => setText(live, s)); }
  function showNote(text) {
    setText(note, text);
    note.hidden = !text;
    clearTimeout(noteT);
    if (text) noteT = setTimeout(() => { note.hidden = true; mod.hidden = true; }, NOTE_MS);
  }
  /** a place has been entered (and stayed in for a moment) */
  function entered(id, first) {
    const r = data.rung(id), up = prevRung === null || r > prevRung;
    prevRung = r;
    if (first) return;
    let text = '';
    const now = performance.now();
    // (a chamber that is half unconsecrated is not closed to everyone: no note)
    if (r >= RESTRICTED_RUNG && up && !data.split(id) && ctx.settings.get('restrictedNotices') !== false && now - (noted.get(id) ?? -1e9) > NOTE_REPEAT) {
      noted.set(id, now);
      text = isSimple(app) ? (id === 'kodesh-hakodashim' ? t('Only the High Priest came here, on Yom Kippur. You are looking in as a visitor.') : t('Only priests came this far. You are looking in as a visitor.'))
        : accessLead(data.zone(id)?.access) || LADDER[r].rule;
    }
    showNote(text);
    say(`${t('You are at: {name}', { name: placeName(app, id) })}${text ? `. ${text}` : ''}`);
    log.push({ zone: id, note: !!text, text: placeName(app, id), t: ctx.time?.t ?? null });
    if (log.length > 20) log.shift();
    const m = app.modules.banner?.(id);
    mod.hidden = !m?.action;
    if (m?.action) { mod.textContent = app.modules.t(m.action.label) || t('More'); mod.onclick = () => { try { m.action.run(); } catch (e) { console.error('[ui] module place action', e); } }; }
  }
  function paint() {
    const id = zone;
    const n = flash ? L(flash) : placeName(app, id) || t('Outside the Temple');
    const o = flash ? '' : placeOther(app, id);
    const ev = headline(app), part = partOfDay(ctx.time);
    const w = [part, ev ? app.eventName(ev) : ''].filter(Boolean).join(' · ');
    const k = `${n}|${o}|${w}`;
    if (k === last) return;
    last = k;
    setText(name, n);
    setText(other, o);
    other.hidden = !o;
    setText(hour, part);
    setText(rite, w.slice(part.length));
    btn.title = w;
    btn.setAttribute('aria-label', `${n}. ${w}. ${t('About this place')}`);
  }
  return {
    el, live,
    /** ctx.ui.banner(zoneId | { en, he }): the name shows here for a few seconds */
    show(z) {
      const f = typeof z === 'string' ? (data.zone(z) ? { en: placeName(app, z), he: placeName(app, z) } : null) : z;
      if (!f) return;
      flash = f;
      paint();
      say(L(f));
      setTimeout(() => { flash = null; paint(); }, 5000);
    },
    get list() { return log.slice(); },
    get note() { return note.hidden ? '' : note.textContent; },
    /** the speed's choices, open or not */
    speed,
    refresh() { last = ''; paint(); },
    tick(dt) {
      acc += dt;
      if (acc < 0.25) return;
      acc = 0;
      speed.paint();
      const id = data.currentZoneId();
      // a place counts after a moment in it: a step over a line and back names nothing
      if (id !== zone) {
        const now = performance.now();
        if (zone === null) { zone = id; entered(id, true); } else if (pend?.id !== id) pend = { id, at: now };
        else if (now - pend.at >= DWELL) { zone = id; pend = null; entered(id, false); }
      } else pend = null;
      paint();
    },
  };
}
