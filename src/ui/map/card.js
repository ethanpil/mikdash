// The place chosen on the map: its name, one line on what is going on there now (or what comes next), and the ways to
// go: "Walk there", "Go now", or to the exact spot tapped; "Read more" opens the place's own card.
import { h, he, setText } from '../dom.js';
import { ico } from '../console/icons.js';
import { t } from '../i18n/index.js';
import { placeName, placeOther } from '../plain.js';
import { clock } from '../format.js';

const LEVELS = { upper: () => t('upstairs'), roof: () => t('on the roof'), below: () => t('underground') };

/** opts: { model, onClose(), onGo(id, how), onSpot(spot, how), onInfo(id), onSelect(id), onEvent(ev) } */
export function createCard(app, opts) {
  const { ctx, data } = app;
  const { model } = opts;
  const name = h('h3.mk-mapcard__t', { tabindex: '-1' });
  const now = h('p.mk-mapcard__now');
  const go = h('div.mk-mapcard__acts');
  const also = h('div.mk-mapcard__also');
  const close = h('button.mk-panel__btn.mk-mapcard__x', { type: 'button', 'aria-label': t('Close'), on: { click: () => opts.onClose() } }, ico('close'));
  const el = h('section.mk-mapcard', { 'aria-label': t('The place you chose'), hidden: true }, h('div.mk-mapcard__head', name, close), now, go, also);

  let cur = null, spot = null;
  function render() {
    const z = data.zone(cur) || {}, m = model.get(cur), other = placeOther(app, cur);
    const lvl = m?.stacked ? LEVELS[m.level]?.() : '';
    name.replaceChildren(...[placeName(app, cur), other ? he(other, 'mk-mapcard__he') : null, lvl ? h('span.mk-muted', ` (${lvl})`) : null].flatMap((x) => (x ? [x, ' '] : [])));
    const info = h('button.mk-btn', { type: 'button', on: { click: () => opts.onInfo(cur) } }, ico('learn'), h('span', t('Read more')));
    if (z.stand === null) go.replaceChildren(h('p.mk-p.mk-muted', t('There is nowhere to stand in this place. It is seen from around it.')), info);
    else go.replaceChildren(app.travel.control((how) => (spot ? opts.onSpot(spot, how) : opts.onGo(cur, how))), info);
    // another storey at the same spot: the roof, a room above, a passage below
    const others = model.otherLevels(cur).slice(0, 3);
    also.replaceChildren(...others.map((id) => h('button.mk-chip', { type: 'button', on: { click: () => opts.onSelect(id) } }, placeName(app, id))));
    also.hidden = !others.length;
    update();
  }
  /** several acts at one spot: a row for each, opening its own card */
  function list(evs) {
    cur = null; spot = null;
    name.replaceChildren(t('Happening here now'));
    now.hidden = true;
    go.replaceChildren(...evs.slice(0, 8).map((ev) => h('button.mk-btn.mk-mapcard__ev', { type: 'button', on: { click: () => opts.onEvent(ev) } }, h('span', app.eventName(ev)))));
    also.hidden = true;
    el.hidden = false;
  }
  function update() {
    if (!cur) return;
    now.hidden = false;
    const at = ctx.time?.t;
    const act = data.at(cur, at, { dynamic: true });
    const top = [...act].sort((a, b) => (!!a.dynamic - !!b.dynamic) || (b.importance || 1) - (a.importance || 1))[0];
    const next = top ? null : data.upcoming(at, 40).find((ev) => ev.zone === cur || ev.zones?.includes?.(cur));
    now.classList.toggle('is-live', !!top);
    setText(now, top ? `${t('Now')}: ${app.eventName(top)}` : next ? `${t('Next')}, ≈ ${clock(data.times(next).t0)}: ${app.eventName(next)}` : t('Quiet here just now'));
  }
  return {
    el,
    get id() { return cur; },
    list,
    show(id, { spot: sp = null } = {}) { cur = id; spot = sp; el.hidden = false; render(); },
    hide() { cur = null; spot = null; el.hidden = true; },
    update,
    summary: () => (cur ? `${placeName(app, cur)}. ${now.textContent}` : ''),
  };
}
