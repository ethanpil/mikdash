// The bar shown while the inspect core's director takes you to a moment ("Take me there"): what is coming, the change of
// time in words, progress, Skip and Cancel. After arrival a chip offers the way back to where and when you were, for 30 s;
// until the next trip or show, or for 10 minutes, the Now panel offers it too (showBack).
import { h, setText } from '../dom.js';
import { ico } from './icons.js';
import { clock, wrap } from '../format.js';
import { t, tn, isHe } from '../i18n/index.js';
import { partOfDay } from '../plain.js';

const CHIP_MS = 30000;
const BACK_MS = 600000;

/** a Show me on another day: 'Tomorrow' / 'Yesterday' for one day either way; otherwise the weekday and date
 * ("Wednesday 4 Nov") */
export function dayText(fromDate, toDate) {
  const d0 = Date.parse(`${fromDate}T12:00:00Z`), d1 = Date.parse(`${toDate}T12:00:00Z`);
  if (!Number.isFinite(d0) || !Number.isFinite(d1)) return t('Another day');
  const n = Math.round((d1 - d0) / 864e5);
  if (n === 1) return t('Tomorrow');
  if (n === -1) return t('Yesterday');
  return new Date(d1).toLocaleDateString(isHe() ? 'he-IL' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function createShowBar(app) {
  const { ctx } = app;
  const title = h('span.mk-show__title');
  const mode = h('span.mk-show__mode');
  const fill = h('i.mk-show__fill');
  const track = h('span.mk-show__track', fill);
  const skip = h('button.mk-btn', { type: 'button', on: { click: () => ctx.inspect?.show?.skip?.() } }, ico('skip'), h('span', t('Skip')));
  const cancel = h('button.mk-btn', { type: 'button', on: { click: () => ctx.inspect?.show?.cancel?.() } }, ico('close'), h('span', t('Cancel')));
  const bar = h('div.mk-hud.mk-showbar.mk-live', { hidden: true, role: 'group', 'aria-label': t('On the way') },
    h('div.mk-show__line', title, mode), track, h('div.mk-hud__acts', skip, cancel));
  const chipTxt = h('span.mk-showchip__t');
  const chip = h('div.mk-hud.mk-showchip.mk-live', { hidden: true },
    chipTxt, h('div.mk-hud__acts', h('button.mk-btn', { type: 'button', on: { click: () => { chip.hidden = true; ctx.inspect?.back?.(); } } }, ico('back'), h('span', t('Take me back')))));
  const veilTxt = h('div.mk-veiltxt', { 'aria-hidden': 'true' }, h('span.mk-veiltxt__t'));
  const live = h('div.sr-only', { 'aria-live': 'polite' });

  let phase = null, backUntil = 0, chipTimer = 0, lastLabel = '';
  const active = () => phase && !['done', 'cancelled', 'failed', 'showing'].includes(phase);

  /** the change of time in words: "20 minutes later" · "Early morning, ≈ 06:12" */
  function modeText(s) {
    if (!s) return '';
    const from = s.from || {}, to = s.target || {};
    const at = `${partOfDay(ctx.time, to.t)}, ≈ ${clock(to.t)}`;
    if (to.date && from.date && to.date !== from.date) return `${dayText(from.date, to.date)} · ${at}`;
    if (s.mode === 'warp') { const m = Math.max(1, Math.round(wrap((to.t ?? 0) - (from.t ?? 0)))); return tn(m, 'One minute later', '{n} minutes later'); }
    return s.mode === 'jump' ? at : '';
  }
  /** what the show is of: a rite by its name at the reading level, else the inspect core's label */
  const nameOf = (e, s) => app.eventName(app.findEvent(s?.action?.eventId)) || app.labelOf(e) || app.labelOf(s);

  ctx.bus.on('inspect:show', (e) => {
    const s = ctx.inspect?.show;
    const prev = phase;
    phase = e?.phase || s?.phase || null;
    const label = nameOf(e, s);
    if (label) lastLabel = label;
    if (phase === 'showing') {
      bar.hidden = true;
      backUntil = performance.now() + BACK_MS;
      setText(chipTxt, lastLabel);
      chip.hidden = !ctx.inspect?.canBack;
      clearTimeout(chipTimer);
      chipTimer = setTimeout(() => { chip.hidden = true; }, CHIP_MS);
      say(t('Here it is: {name}', { name: lastLabel }));
    } else if (phase === 'done' || phase === 'cancelled' || phase === 'failed') {
      bar.hidden = true;
      if (phase !== 'done') { chip.hidden = true; }
      if (phase === 'failed') app.toast(t('That moment could not be shown'));
    } else if (phase) {
      bar.hidden = false;
      chip.hidden = true;
      setText(title, label || t('On the way'));
      setText(mode, modeText(s));
      skip.hidden = !(s?.mode === 'warp' && typeof s.skip === 'function');
      if (prev !== phase && phase === 'warping') say(`${modeText(s)}: ${label}`);
      if (prev !== phase && phase === 'jumping') say(`${modeText(s)}: ${label}`);
    }
    app.root.classList.toggle('mk-showing', !!active());
    veil(phase === 'jumping' || phase === 'placing', s);
    paintProgress(e?.progress ?? s?.progress);
  });
  function paintProgress(p) {
    const ind = !Number.isFinite(p);
    track.classList.toggle('is-ind', ind);
    if (!ind) fill.style.transform = `scaleX(${Math.max(0, Math.min(1, p)).toFixed(3)})`;
  }
  function veil(on, s) {
    veilTxt.classList.toggle('on', on);
    if (on) {
      const newDay = s?.target?.date && s?.from?.date && s.target.date !== s.from.date;
      veilTxt.querySelector('.mk-veiltxt__t').textContent = newDay ? t('Preparing that day…') : (lastLabel || '');
    }
  }
  const say = (v) => { setText(live, ''); requestAnimationFrame(() => setText(live, v)); };
  // a new trip ends the Back chip's life
  ctx.bus.on('travel:start', () => { backUntil = 0; chip.hidden = true; });

  let acc = 0;
  return {
    bar, chip, veilTxt, live,
    get active() { return !!active(); },
    get phase() { return phase; },
    /** is the Back chip offered (header clock block, wake row)? */
    showBack: () => !!ctx.inspect?.canBack && performance.now() < backUntil && !app.travel?.trip,
    noteTrip() { backUntil = 0; chip.hidden = true; },
    tick(dt) {
      if (!active()) return;
      acc += dt;
      if (acc < 0.25) return;
      acc = 0;
      const s = ctx.inspect?.show;
      if (s) { paintProgress(s.progress); const m = modeText(s); if (m && mode.textContent !== m) setText(mode, m); }
    },
  };
}
