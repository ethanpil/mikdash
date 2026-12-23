// Explore: the place you stand in as a picture card with two or three plain sentences ("Read more" opens its full
// card), then the ways on: the moments, the places to go, the people and things near you. Its pages: Places to go, Near you.
// Tours: all of them with their pictures, how to see them, and each one's stops.
import { h, he, setText } from '../dom.js';
import { t, tn, L, isHe, enProps, N } from '../i18n/index.js';
import { placeName, placeNames, placeOther, placeText, MAIN_PLACES, isSimple } from '../plain.js';
import { eventRow } from '../console/eventrow.js';
import { sentences } from '../format.js';
import { TOURS } from '../../tours/index.js';
import { link, links, block, picture } from './parts.js';
import { ico } from '../console/icons.js';

/** the plain text of a place, else the first two sentences of its full one */
export function shortText(app, id) {
  const p = placeText(id);
  if (p) return p;
  const z = app.data.zone(id);
  const s = sentences((z?.description || '').split(/\n\s*\n/)[0]).slice(0, 2).join(' ');
  return s ? { en: s } : null;
}
const para = (o) => (o ? h('p.mk-p', isHe() && !o.he ? enProps() : {}, L(o)) : null);

export function exploreSection(app) {
  const { ctx, data } = app;
  return {
    id: 'explore', builtin: true,
    section: {
      id: 'explore', label: { en: 'Explore', he: 'לגלות' }, icon: 'compass', order: 10,
      mount(el) {
        const here = h('div.mk-here');
        const evBox = h('div.mk-evs');
        const nearSub = h('span');
        const near = link('person', t('People and things near you'), nearSub, () => app.open('nearby', { from: 'nav' }));
        el.append(here, evBox, links(
          link('time', t('Pick a moment'), t('Every service of the day and the year'), () => app.open('moments', { from: 'nav' })),
          link('place', t('Places to go'), t('The altar, the Sanctuary, the courts and more'), () => app.open('places', { from: 'nav' })),
          near));
        let zone = null, evId = null, row = null, acc = 1;
        function paint(force) {
          const id = data.currentZoneId();
          if (id !== zone || force) {
            zone = id;
            const n = placeNames(app, id);
            here.replaceChildren(...[picture(id, 'mk-here__pic'), h('div.mk-here__b',
              h('p.mk-here__k', t('You are here')),
              h('h3.mk-here__t', isHe() && !n.he ? enProps() : {}, placeName(app, id) || t('Outside the Temple'), placeOther(app, id) ? [' ', he(placeOther(app, id), 'mk-here__he')] : null),
              para(shortText(app, id)),
              data.zone(id) ? h('button.mk-btn', { type: 'button', on: { click: () => app.card(`zone:${zone}`) } }, ico('learn'), h('span', t('Read more')), h('span.sr-only', `: ${placeName(app, id)}`)) : null)].filter(Boolean));
          }
          // the main rite going on in this place, if any
          const list = data.at(zone, ctx.time?.t, { dynamic: false });
          const ev = [...list].sort((a, b) => (b.importance || 1) - (a.importance || 1))[0] || null;
          if ((ev?.id || null) !== evId || force) {
            evId = ev?.id || null;
            row = ev ? eventRow(app, ev, { place: false }) : null;
            evBox.replaceChildren(...(row ? [h('h3.mk-h', t('Happening here')), row.el] : []));
          }
          row?.update();
          if ((acc += 0.25) >= 2) {
            acc = 0;
            let n2 = 0;
            try { n2 = ctx.inspect?.nearby?.(15, { limit: Infinity })?.length || 0; } catch { n2 = 0; }
            near.hidden = !ctx.inspect?.nearby;
            setText(nearSub, n2 ? tn(n2, 'One within a few steps', '{n} within a few steps') : t('No one just here'));
          }
        }
        return { show() { acc = 2; paint(true); }, hide() {}, update: () => paint(false) };
      },
    },
  };
}

const TOUR_GROUPS = [['day', N('Hours of the day'), 'sun'], ['special', N('Special days'), 'cal'], ['topic', N('Themes'), 'show']];
/** the tours in their groups: [heading, icon, tours] */
export const tourGroups = () => TOUR_GROUPS.map(([g, label, icon]) => [label, icon, TOURS.filter((r) => (TOUR_GROUPS.some(([x]) => x === r.group) ? r.group : 'topic') === g)]).filter(([, , list]) => list.length);
/** a tour's stops behind one press, each a button that goes straight to it. o: what is handed to the tour (engine.js start) */
export function stopsFold(app, r, label, o = {}) {
  const list = h('ol.mk-stops');
  const fold = h('details.mk-stopsfold', h('summary', label), list);
  let asked = false;
  fold.addEventListener('toggle', async () => {
    if (!fold.open || asked) return;
    asked = true;
    try {
      const stops = (await r.load()).default;
      list.replaceChildren(...stops.map((s, i) => h('li', h('button.mk-stop', { type: 'button', on: { click: () => app.startTour(r.id, { ...o, at: s }) } },
        h('span.mk-stop__n', String(i + 1)), h('span.mk-stop__t', L(s.title))))));
    } catch (e) { asked = false; console.error('[ui] stops', e); fold.open = false; app.toast(t('The tour could not be loaded. Check the connection and try again.')); }
  });
  return fold;
}
export function toursSection(app) {
  const S = app.settings;
  return {
    id: 'tours', builtin: true,
    section: {
      id: 'tours', label: { en: 'Tours', he: 'סיורים' }, icon: 'tour', order: 15, fullDetent: true,
      mount(el) {
        // the picture and the words start the tour; under them its stops, to begin at any of them
        const card = (r, icon) => h('article.mk-tourcard',
          h('button.mk-tourcard__go', { type: 'button', 'data-tour': r.id, on: { click: () => app.startTour(r.id) } },
            picture(`tour-${r.id}`, 'mk-tourcard__pic') || h('span.mk-tourcard__pic.mk-tourrow__none', ico(icon)),
            h('span.mk-tourrow__b', h('span.mk-tourrow__t', L(r.title)), h('span.mk-tourrow__l', L(r.lead)),
              h('span.mk-tourrow__m', ico('play'), h('span', tn(r.minutes, 'Start: about one minute', 'Start: about {n} minutes'))))),
          stopsFold(app, r, tn(r.stops, 'One stop', '{n} stops')));
        const how = [[false, 'person', t('Standing there')], [true, 'drone', t('Drone view')]].map(([v, icon, label]) => h('button', { type: 'button', 'data-drone': String(v), on: { click: () => { S.set('tourDrone', v); paint(); } } }, ico(icon), h('span', label)));
        const groups = tourGroups(), secs = groups.map(([label, icon, list]) => block(t(label), h('div.mk-tourcards', list.map((r) => card(r, icon)))));
        const paint = () => { for (const b of how) b.setAttribute('aria-pressed', String(b.dataset.drone === String(!!S.get('tourDrone')))); };
        el.append(h('p.mk-p.mk-muted', t('Each tour takes you from place to place and explains what you see. Pause, look round or leave whenever you like.')),
          h('div.mk-tourhow', h('span.mk-set__label', t('How do you want to see it?')), h('div.mk-seg', { role: 'group', 'aria-label': t('How do you want to see it?') }, how)),
          h('div.mk-chips', groups.map(([label], i) => h('button.mk-chip', { type: 'button', on: { click: () => { const g = secs[i]; g.scrollIntoView({ block: 'start', behavior: app.reducedMotion() ? 'auto' : 'smooth' }); g.querySelector('button')?.focus({ preventScroll: true }); } } }, t(label)))),
          ...secs);
        paint();
        return { show: paint, hide() {} };
      },
    },
  };
}

export function placesSection(app) {
  const { data } = app;
  return {
    id: 'places', builtin: true,
    section: {
      id: 'places', label: { en: 'Places to go', he: 'לאן ללכת' }, icon: 'place', order: 101, page: true, fullDetent: true,
      mount(el) {
        const row = (id) => h('article.mk-placerow', { 'data-zone': id }, picture(id, 'mk-placerow__pic'),
          h('div.mk-placerow__b',
            h('h3.mk-placerow__t', h('button.mk-linkbtn', { type: 'button', on: { click: () => app.card(`zone:${id}`) } }, placeName(app, id)), placeOther(app, id) ? [' ', he(placeOther(app, id), 'mk-placerow__he')] : null),
            app.travel.control((how) => app.travel.goZone(id, how))));
        el.append(h('div.mk-cards', MAIN_PLACES.filter((id) => data.zone(id)).map(row)),
          block(t('Things to see'), h('div.mk-near__g', app.mapThings().filter((x) => x.list).map((x) => h('button.mk-near__b', { type: 'button', on: { click: () => app.card(x.ref) } }, h('span.mk-near__t', t(x.en)))))),
          links(link('map', t('See them on the map'), null, () => app.open('map', { from: 'nav' })), link('learn', t('Every place in the Temple'), null, () => app.open('learn', { section: 'places', from: 'nav' }))));
        return { show() {}, hide() {} };
      },
    },
  };
}

const GROUPS = [['person', N('People')], ['animal', N('Animals')], ['object', N('Things')]];
export function nearbySection(app) {
  const { ctx } = app;
  return {
    id: 'nearby', builtin: true,
    section: {
      id: 'nearby', label: { en: 'Near you', he: 'לידך' }, icon: 'person', order: 102, page: true, fullDetent: true,
      mount(el) {
        const list = h('div.mk-near');
        el.append(h('p.mk-p.mk-muted', t('Everyone and everything within 15 metres. Choose one to read about it.')), list);
        let key = '', acc = 1;
        const where = (i) => {
          const m = t('{n} m', { n: Math.max(1, Math.round(i.distance)) });
          return !isHe() && !isSimple(app) && i.bearing?.en ? i.bearing.en : m;
        };
        function paint(force) {
          if (!force && (acc += 0.25) < 1) return;
          acc = 0;
          let items = [];
          try { items = ctx.inspect?.nearby?.(15, { limit: Infinity }) || []; } catch { items = []; }
          const k = items.map((i) => `${i.ref}|${Math.round(i.distance)}`).join(';');
          if (k === key && !force) return;
          key = k;
          const focused = list.contains(document.activeElement) ? document.activeElement.dataset.ref : null;
          const row = (i) => h('button.mk-near__b', { type: 'button', 'data-ref': i.ref, on: { click: () => app.card(i.ref) } },
            h('span.mk-near__t', app.labelOf(i)), h('span.mk-near__d', where(i)));
          list.replaceChildren(...(items.length ? GROUPS.map(([kind, label]) => {
            const g = items.filter((i) => (GROUPS.some(([x]) => x === i.kind) ? i.kind : 'object') === kind);
            return g.length ? block(t(label), h('div.mk-near__g', g.map(row))) : null;
          }).filter(Boolean) : [h('p.mk-empty', t('No one and nothing within 15 metres. Walk on a little, or see what is happening now.'))]));
          if (focused) [...list.querySelectorAll('.mk-near__b')].find((b) => b.dataset.ref === focused)?.focus({ preventScroll: true });
        }
        return { show() { paint(true); }, hide() {}, update: () => paint(false) };
      },
    },
  };
}
