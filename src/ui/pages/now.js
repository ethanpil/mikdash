// Now: what is happening and what comes next, in plain words, each with one button, "Take me there"; then today's order
// and the moments of the day. Its pages: Today's order (the main rites by the clock), Pick a moment.
import { h, setText } from '../dom.js';
import { t, tn, L } from '../i18n/index.js';
import { eventRow, eventRows } from '../console/eventrow.js';
import { ico } from '../console/icons.js';
import { partOfDay, isSimple } from '../plain.js';
import { clock, seasonal, hebrewAt, civilDate, occasionName } from '../format.js';
import { MOMENTS } from '../../tours/moments.js';
import { link, links, block, picture } from './parts.js';
import { tourGroups, stopsFold } from './explore.js';

const FEW = 3, NEXT = 2;

export function nowSection(app) {
  const { ctx, data } = app;
  return {
    id: 'now', builtin: true,
    section: {
      id: 'now', label: { en: 'Now', he: 'עכשיו' }, icon: 'time', order: 20,
      mount(el) {
        const head = h('p.mk-now__when');
        const backBtn = h('button.mk-btn', { type: 'button', hidden: true, on: { click: () => ctx.inspect?.back?.() } }, ico('back'), h('span', t('Take me back to where I was')));
        const nowBox = h('div.mk-evs');
        const more = h('button.mk-btn', { type: 'button', on: { click: () => { all = !all; key = ''; paint(); } } });
        const nextBox = h('div.mk-evs');
        const nextSec = block(t('Next'), nextBox);
        el.append(head, backBtn, block(t('Happening now'), nowBox, more), nextSec, links(
          link('time', t('Pick a moment'), t('Every service of the day and the year'), () => app.open('moments', { from: 'nav' })),
          link('event', t('Today’s order'), t('The main services, from morning to night'), () => app.open('order', { from: 'nav' }))));
        let all = false, key = '', rows = [];
        const open = new Set();
        const imp = (e) => e.importance || 1;
        function paint() {
          const at = ctx.time?.t;
          const festival = occasionName(ctx.time);
          setText(head, [festival ? t(festival) : '', partOfDay(ctx.time), isSimple(app) ? '' : `≈ ${clock(at)}`].filter(Boolean).join(' · '));
          backBtn.hidden = !ctx.inspect?.canBack || !app.showbar.showBack?.();
          const act = data.active(at);
          // the main rite first; the people's offerings after the day's own rites
          act.sort((a, b) => (!!a.dynamic - !!b.dynamic) || imp(b) - imp(a) || (data.times(b)?.t0 ?? 0) - (data.times(a)?.t0 ?? 0));
          const next = data.upcoming(at, 30).filter((e) => !e.dynamic && (!isSimple(app) || imp(e) >= 2)).slice(0, NEXT);
          const k = `${all}|${act.map((e) => e.id).join()}|${next.map((e) => e.id).join()}`;
          if (k !== key) {
            key = k;
            const rs = eventRows(app, act, { open });
            const shown = all ? rs : rs.slice(0, FEW);
            nowBox.replaceChildren(...(shown.length ? shown.map((r) => r.el) : [h('p.mk-empty', t('Nothing in the order of the day at this hour. The fire burns on the altar.'))]));
            more.hidden = rs.length <= FEW;
            more.replaceChildren(h('span', all ? t('Show fewer') : tn(rs.length, 'Show all', 'Show all {n}')));
            more.setAttribute('aria-expanded', all ? 'true' : 'false');
            const nx = next.map((e) => eventRow(app, e));
            nextBox.replaceChildren(...nx.map((r) => r.el));
            nextSec.hidden = !nx.length;
            rows = [...shown, ...nx];
          }
          for (const r of rows) r.update(at);
        }
        ctx.bus.on('time:date', () => { key = ''; });
        ctx.bus.on('settings:change', (e) => { if (e?.key === 'aggadah') key = ''; });
        return { show(o = {}) { if (o.all) all = true; key = ''; paint(); }, hide() {}, update: paint };
      },
    },
  };
}

export function orderSection(app) {
  const { ctx, data } = app;
  return {
    id: 'order', builtin: true,
    section: {
      id: 'order', label: { en: 'Today’s order', he: 'סדר היום' }, icon: 'event', order: 110, page: true, fullDetent: true,
      mount(el) {
        const day = h('p.mk-p.mk-muted');
        const box = h('ol.mk-order');
        el.append(day, box);
        let key = '', rows = [];
        function paint() {
          const hd = ctx.time ? hebrewAt(ctx.time, ctx.time.t) : null;
          setText(day, [ctx.time ? L({ en: civilDate(ctx.time), he: hd?.he }) : '', L({ en: hd?.en }), occasionName(ctx.time) ? t(occasionName(ctx.time)) : ''].filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 3).join(' · '));
          const list = data.events().filter((e) => !e.dynamic && data.dayOk(e) && data.layerOk(e) && data.times(e) && (e.importance || 1) >= (isSimple(app) ? 3 : 2))
            .sort((a, b) => data.times(a).t0 - data.times(b).t0);
          const k = `${ctx.time?.dateString}|${list.map((e) => e.id).join()}`;
          if (k !== key) {
            key = k;
            let part = '';
            const kids = [];
            rows = list.map((e) => {
              const p = partOfDay(ctx.time, data.times(e).t0);
              if (p !== part) { part = p; kids.push(h('li.mk-order__h', h('h3.mk-h', p))); }
              const r = eventRow(app, e, { clock: true });
              kids.push(h('li', r.el));
              return r;
            });
            box.replaceChildren(...kids);
          }
          for (const r of rows) r.update();
        }
        return {
          show(o = {}) { key = ''; paint(); if (!o.back) requestAnimationFrame(() => box.querySelector('.is-active')?.scrollIntoView({ block: 'center' })); },
          hide() {}, update: paint,
        };
      },
    },
  };
}

export function momentsSection(app) {
  const { ctx } = app;
  return {
    id: 'moments', builtin: true,
    section: {
      id: 'moments', label: { en: 'Pick a moment', he: 'בחירת רגע' }, icon: 'time', order: 111, page: true, fullDetent: true,
      mount(el) {
        el.append(h('p.mk-p.mk-muted', t('Each one takes you to the right place at the right time.')),
          h('h3.mk-h', t('Favourites')),
          h('div.mk-moments', MOMENTS.map((m) => h('button.mk-moment', { type: 'button', 'data-moment': m.id, on: { click: () => app.goMoment(m.id) } },
            picture(`moment-${m.id}`), h('span.mk-moment__b', h('span.mk-moment__t', L(m.title)), h('span.mk-moment__s', L(m.text)))))),
          // every moment of every tour: the visitor stands in it with its card, and is not taken on
          ...tourGroups().map(([label, , list]) => block(t(label), h('div.mk-folds', list.map((r) => stopsFold(app, r, [h('span.mk-stopsfold__t', L(r.title)), h('span.mk-stopsfold__n', tn(r.stops, 'One moment', '{n} moments'))], { auto: false }))))),
          links(link('cal', t('Choose exact time'), ' ', () => app.open('time', { from: 'nav' }))));
        const sub = el.querySelector('.mk-links .mk-link__s');
        const paint = () => {
          const i = ctx.time?.zmanim ? seasonal(ctx.time, ctx.time.t) : null;
          if (sub) setText(sub, i ? t('The clock, the date and the hours of the day. Now ≈ {time}', { time: clock(ctx.time.t) }) : '');
        };
        return { show: paint, hide() {}, update: paint };
      },
    },
  };
}
