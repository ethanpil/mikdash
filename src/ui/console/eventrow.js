// The one event row, used wherever rites are listed: the title in plain words, the place, "now" or "in 14 minutes", and
// one button, "Take me there" (the inspect core's Show me: it goes to the place and, for another hour, sets the clock).
// A click on the row opens its card. The Scholar level adds the Hebrew title, the clock hours and "Walk there".
// Individuals' offerings in progress collapse into one row per stage.
import { h, he, setText } from '../dom.js';
import { ico } from './icons.js';
import { clock, wrap } from '../format.js';
import { t, tn, isHe, enProps } from '../i18n/index.js';
import { isSimple, eventNames, eventName, placeName } from '../plain.js';

/** what a group of individuals' offerings is doing now, by its parent event (the stream's stages in g5/plan.js) */
const STAGES = {
  'private-offerings': (n) => tn(n, 'One person’s offering, by the altar', '{n} people’s offerings, by the altar'),
  'altar-blood': (n) => tn(n, 'One offering at the corners of the altar', '{n} offerings at the corners of the altar'),
  'private-flaying': (n) => tn(n, 'One offering being prepared', '{n} offerings being prepared'),
  tenufah: (n) => tn(n, 'One offering being waved', '{n} offerings being waved'),
  'altar-limbs': (n) => tn(n, 'One offering going up on the altar', '{n} offerings going up on the altar'),
  'bird-offerings': (n) => tn(n, 'One offering of doves', '{n} offerings of doves'),
  'meal-offerings': (n) => tn(n, 'One offering of flour', '{n} offerings of flour'),
  'kayitz-hamizbeach': (n) => tn(n, 'One extra offering for the altar', '{n} extra offerings for the altar'),
  'notar-burning': (n) => tn(n, 'Yesterday’s leftovers being burned', 'Yesterday’s leftovers being burned'),
  'kodashim-meal': (n) => tn(n, 'Priests eating their share', 'Priests eating their share'),
  'bikkurim-late': (n) => tn(n, 'One bringing of first fruits', '{n} bringings of first fruits'),
  nazirites: (n) => tn(n, 'One Nazirite’s offerings', '{n} Nazirites’ offerings'),
  metzora: (n) => tn(n, 'A healed person’s offerings', '{n} healed people’s offerings'),
  'entry-circuit': (n) => tn(n, 'One person on the way round the Mount', '{n} people on the way round the Mount'), // not offerings (g4/watch.js)
};
export const stageTitle = (pid, n) => (STAGES[pid] ? STAGES[pid](n) : tn(n, 'One person’s offering', '{n} people’s offerings'));

/** "14 minutes" / "2 hours" / "2 h 05" */
export function duration(min) {
  const m = Math.max(1, Math.round(min));
  if (m < 60) return tn(m, '1 minute', '{n} minutes');
  const hrs = Math.floor(m / 60), r = m % 60;
  return r < 5 ? tn(hrs, '1 hour', '{n} hours') : t('{h} h {m} min', { h: hrs, m: r });
}
export const relTime = (ev, times, now) => (times ? t('in {time}', { time: duration(wrap(times.t0 - now)) }) : '');

/** the Show me action of an event (from the inspect core's card), or null */
export function showAction(app, ref) {
  const ins = app.ctx.inspect;
  if (!ins?.describe || !ins.seeInAction) return null;
  try {
    const c = ins.describe(ref);
    const acts = (c?.actions || []).filter((a) => a.kind === 'see-in-action');
    return acts.find((a) => a.primary) || acts[0] || null;
  } catch { return null; }
}

/**
 * Show me for a subject: its primary see-in-action. When the inspect core's describer is still loading (its cards are
 * placeholders without actions), wait for it once. fallback(): run when there is nothing to show (e.g. walk there).
 */
export async function runShow(app, ref, fallback = null) {
  const ins = app.ctx.inspect;
  let a = showAction(app, ref);
  if (!a && ins?.ready && !ins.describer) {
    try { ins.load?.(); await ins.ready; } catch { /* keep null */ }
    a = showAction(app, ref);
  }
  if (a) return app.travel.runAction(a);
  return fallback?.() ?? null;
}

/** opts: { place = true (name the place), clock (the hour instead of "in 14 minutes"), text } → { el, update(t), ev } */
export function eventRow(app, ev, opts = {}) {
  const { ctx, data } = app;
  const simple = isSimple(app);
  const names = eventNames(app, ev);
  const title = eventName(app, ev);
  const zoneName = opts.place === false ? '' : placeName(app, ev.zone);
  const relEl = h('span.mk-row__rel');
  const prog = h('i.mk-row__prog', { 'aria-hidden': 'true' });
  const sub = ev.dynamic && ev.summary && !simple ? h('span.mk-row__sum', enProps(), ev.summary) : null;
  const hit = h('button.mk-row__hit', { type: 'button', on: { click: () => app.card(`event:${ev.id}`) } },
    h('span.mk-row__title', isHe() && !names.he ? enProps() : {}, title),
    !simple && !isHe() && names.he && !ev.dynamic ? he(names.he, 'mk-row__he') : null, sub,
    h('span.mk-row__meta', relEl, zoneName ? h('span.mk-row__place', zoneName) : null,
      ev.layer === 'aggadah' ? h('span.mk-badge', t('A tradition of the Sages')) : null),
    h('span.sr-only', `. ${t('More about it')}`));
  const show = h('button.mk-btn.mk-btn--primary.mk-row__show', {
    type: 'button', 'data-act': 'show', on: { click: () => runShow(app, `event:${ev.id}`, () => app.travel.goEvent(ev)) },
  }, ico('go'), h('span', t('Take me there')), h('span.sr-only', `: ${title}`));
  const go = simple ? null : h('button.mk-btn', { type: 'button', 'data-act': 'go', on: { click: () => app.travel.goEvent(ev) } }, ico('walk'), h('span', t('Walk there')));
  const el = h('article.mk-row', { 'data-ev': ev.id }, hit, h('div.mk-row__acts', show, go), prog);
  function update(now = ctx.time?.t) {
    const r = data.times(ev);
    if (!r) { setText(relEl, ''); return; }
    const active = data.isActive(ev, now);
    el.classList.toggle('is-active', active);
    prog.style.transform = active ? `scaleX(${data.progress(ev, now).toFixed(3)})` : 'scaleX(0)';
    const at = `≈ ${clock(r.t0)}`;
    if (active) setText(relEl, simple ? t('Now') : t('Now · {time} left', { time: duration(wrap(r.t1 - now)) }));
    else setText(relEl, opts.clock ? at : simple ? relTime(ev, r, now) : `${relTime(ev, r, now)} · ${at}`);
  }
  update();
  return { el, update, ev };
}

/**
 * A stage's individual offerings as one row: "7 people's offerings …" and "Take me there" (to one of them), opening to a
 * row per offering. opts: { key, title, open, onToggle(open) } → { el, update(t) }
 */
export function dynGroup(app, items, opts = {}) {
  const { ctx } = app;
  const moreId = `mk-dyn-${String(opts.key || 'g').replace(/[^\w-]/g, '')}-${Math.random().toString(36).slice(2, 6)}`;
  const first = () => items.find((e) => app.data.isActive(e, ctx.time?.t)) || items[0];
  const title = opts.title || stageTitle(opts.key, items.length);
  const hit = h('button.mk-row__hit.mk-dyn__hit', { type: 'button', 'aria-expanded': opts.open ? 'true' : 'false', 'aria-controls': moreId },
    h('span.mk-row__title', title), h('span.mk-row__meta', h('span.mk-row__rel', t('Now')), h('span.mk-dyn__more', t('Show each one'), ico('down'))));
  const showOne = h('button.mk-btn.mk-btn--primary.mk-row__show', {
    type: 'button', 'data-act': 'show',
    on: { click: () => { const ev = first(); if (ev) runShow(app, `event:${ev.id}`, () => app.travel.goEvent(ev)); } },
  }, ico('go'), h('span', t('Take me there')), h('span.sr-only', `: ${title}`));
  const list = h('div.mk-dyn__list', { id: moreId });
  const el = h('article.mk-row.mk-dyn.is-active', { 'data-dyn': opts.key || '' }, hit, h('div.mk-row__acts', showOne), list);
  let rows = null;
  const setOpen = (on) => {
    el.classList.toggle('is-open', on);
    hit.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on && !rows) { rows = items.map((ev) => eventRow(app, ev, { place: false })); list.append(...rows.map((r) => r.el)); }
  };
  setOpen(!!opts.open);
  hit.addEventListener('click', () => { const on = !el.classList.contains('is-open'); setOpen(on); opts.onToggle?.(on); });
  return { el, update(now = ctx.time?.t) { if (rows && el.classList.contains('is-open')) for (const r of rows) r.update(now); }, ev: null };
}

/** the rows of a list of events: the day's rites, then each stage's individual offerings as one row */
export function eventRows(app, list, { place = true, max = 99, key = '', open = null } = {}) {
  const { stat, groups } = app.data.group(list);
  const rows = stat.slice(0, max).map((ev) => eventRow(app, ev, { place }));
  for (const [pid, items] of groups) {
    if (rows.length >= max) break;
    const k = `${key}${pid}`;
    rows.push(dynGroup(app, items, { key: k, title: stageTitle(pid, items.length), open: open?.has(k), onToggle: (on) => (on ? open?.add(k) : open?.delete(k)) }));
  }
  return rows;
}
