// Learn: the dictionary, the places, the services, the people, the things, the offerings, and how the model was made; the
// Scholar level adds how to read the badges and the ladder of sanctity, where the sources differ, and the amah. Every
// entry opens its card. The choices are the research's locked decisions (the machloket register) as built in
// src/data/site.js, and the service choices in docs/decisions; each names the reading it does not follow.
import { h, he, fill } from '../dom.js';
import { ico } from '../console/icons.js';
import { sourcesEl } from '../console/card.js';
import { AMAH_STANDARDS, AMAH_KEY } from '../../core/units.js';
import { LADDER, LADDER_SOURCES } from '../data.js';
import { GROUPS } from '../map/model.js';
import { ROLE_NAMES } from '../console/describe.js';
import { clock } from '../format.js';
import { t, L, N, isHe, enProps } from '../i18n/index.js';
import { isSimple, placeName, placeOther, eventNames, eventName, eventText } from '../plain.js';
import { link } from './parts.js';

/** where the model had to choose: [topic, the reading followed, its sources, the other reading, its sources] */
const CHOICES = [
  ['The Heichal', 'T-shaped: the Ulam front 100 amot wide, the House behind it 70, as the plain Mishnah reads (with the Raavad and Tosafot Yom Tov).', ['Middot 4:7'],
    'The Rambam: a full square, 100 by 100.', ['Rambam BhB 4:3–5']],
  ['Its walls', 'Solid, with the 38 ta\'im as cells along them in three storeys (Rashi\'s reading).', ['Middot 4:3'],
    'The Rambam: walls one within another with open spaces between them.', ['Rambam BhB 4:4–5']],
  ['Between the Kodesh and the Kodesh HaKodashim', 'Two curtains an amah apart.', ['Yoma 51b', 'Rambam BhB 4:2'],
    'R\' Yosi: a single curtain.', ['Yoma 51b']],
  ['The altar\'s place', 'Most of it south of the Temple\'s axis, the north kept clear for slaughter (R\' Eliezer ben Yaakov).', ['Yoma 16a–17a'],
    'R\' Yehudah: centred on the axis.', ['Yoma 16a', 'Zevachim 58b']],
  ['The six chambers of the Azarah', 'Lishkat HaGazit with its two neighbours on the north, the salt, hides and rinsers on the south.', ['Yoma 19a', 'Rambam BhB 5:17'],
    'The printed Mishnah reverses the sides; Chanukat HaBayit and Ezrat Kohanim hold to it. The question is genuinely open.', ['Middot 5:3–4']],
  ['The gates of the Azarah', 'Seven: three north, three south, Nikanor in the east.', ['Middot 1:4–5', 'Rambam BhB 5:4'],
    'Abba Yosi ben Chanan: thirteen.', ['Middot 2:6', 'Shekalim 6:3']],
  ['The Chel', 'A terrace ten amot wide inside the soreg, climbed by twelve steps.', ['Middot 2:3'],
    'A reading of the Rambam: a chel ten amot high, a low wall.', ['Rambam BhB 5:3']],
  ['The Menorah', 'Its lamps in a row from east to west, following the rite of Tamid (with the Raavad).', ['Tamid 3:9', 'Tamid 6:1'],
    'The Rambam: lamps in a row from north to south.', ['Rambam BhB 3:12']],
  ['The Ulam steps', 'Twelve steps of half an amah, with treads of an amah and landings between.', ['Middot 3:6'],
    'The Rambam: treads of half an amah, like every other stair.', ['Rambam BhB 6:4']],
  ['The kalya orev', 'A continuous iron blade an amah high, "like a sword", along the parapet of the roof.', ['Rambam BhB 4:3'],
    'Rashi: iron plates set with spikes.', ['Rashi on Shabbat 90a']],
  ['The rings for slaughter', 'Twenty-four, in six rows of four.', ['Middot 3:5'],
    'The other reading in the Mishnah: four rows of six.', ['Middot 3:5']],
  ['Friday night', 'No weekday fats or limbs are put on the fire once Shabbat begins; what was not burned in time is only raised to the altar top (the Ritva).', ['Rambam TuM 1:7', 'Kesef Mishneh on Rambam TuM 1:7', 'Yoma 46a'],
    'Rav Chisda: the end of the tamid\'s service does override Shabbat. The halachah follows Rava.', ['Yoma 46a']],
];

/** every citation Learn shows outside the cards (the sources test checks that each one links) */
export const ABOUT_SOURCES = [...new Set(CHOICES.flatMap(([, , a, , b]) => [...a, ...b]).concat(['Pesachim 5:1', 'Kelim 1:6–9', 'Rambam BhB 7:12–22']))];

const PICKABLE = new Set(['fixture', 'gate', 'chamber', 'curtain', 'stair', 'ramp', 'opening']);

/** [id, title, icon, words that find it, one line, shown only at the Scholar level] */
export const LEARN_SECTIONS = [
  ['words', N('Dictionary'), 'word', ['glossary', 'terms', 'words', 'hebrew'], N('What the special words mean')],
  ['places', N('Places'), 'place', ['zones', 'courts', 'chambers', 'gates'], N('Every court, room and gate')],
  ['rites', N('Services of the day'), 'event', ['service', 'schedule', 'rites', 'order of the day'], N('What was done, and when')],
  ['people', N('People'), 'person', ['roles', 'kohanim', 'levites', 'who'], N('Who served, and who came')],
  ['things', N('Things'), 'object', ['objects', 'vessels', 'gates', 'elements'], N('The vessels, the doors, the curtains')],
  ['offerings', N('Offerings'), 'offering', ['korbanot', 'sacrifices', 'olah', 'chatat'], N('What people brought, and why')],
  ['method', N('How this was made'), 'learn', ['sources', 'method', 'reconstruction'], N('Which books it follows')],
  ['how', N('How to read the cards'), 'help', ['badges', 'confidence', 'sanctity', 'ladder', 'rungs'], N('The badges, and the ladder of sanctity'), true],
  ['choices', N('Where the sources differ'), 'learn', ['machloket', 'disputes', 'readings', 'choices'], N('The reading shown, and the other one'), true],
  ['amah', N('The amah'), 'learn', ['cubit', 'measure', 'length', 'chazon ish', 'naeh', 'feinstein'], N('The unit every measure is given in'), true],
];

const P = (...c) => h('p.mk-p', enProps(), ...c);
const firstLetter = (x) => String(x || '').split(' — ')[0];
const badge = (cls, text) => h('span', { class: `mk-badge ${cls}` }, text);

export function learnSection(app) {
  const { ctx, data } = app;
  app.learnDocs = () => LEARN_SECTIONS.map(([id, title, , kw]) => ({ id: `learn:${id}`, kind: 'learn', title: { en: title, he: t(title) }, keywords: kw, subtitle: { en: t('Learn') } }));
  return {
    id: 'learn', builtin: true,
    section: {
      id: 'learn', label: { en: 'Learn', he: 'לימוד' }, icon: 'learn', order: 115, page: true, fullDetent: true,
      mount(el) {
        let cur = null;
        const index = h('div.mk-links', LEARN_SECTIONS.filter(([, , , , , scholar]) => !scholar || !isSimple(app))
          .map(([id, title, icon, , sub]) => link(icon, t(title), t(sub), () => go(id), { 'data-learn': id })));
        const page = h('div.mk-learn', { hidden: true });
        el.append(index, page);

        const list = (items) => h('div.mk-near__g', items);
        const entry = (ref, title, heT, sub) => h('button.mk-near__b', { type: 'button', on: { click: () => app.card(ref) } },
          h('span.mk-near__t', isHe() && heT ? firstLetter(heT) : h('span', enProps(), title), !isHe() && heT ? [' ', he(firstLetter(heT), 'mk-near__he')] : null), sub ? h('span.mk-near__d', enProps(), sub) : null);

        const builders = {
          places() {
            const model = app.mapModel();
            return GROUPS.map((g) => h('section.mk-sec', h('h4.mk-h', t(g.label)), list(model.list.filter((z) => z.group === g.id).sort((a, b) => a.order - b.order)
              .map((z) => entry(`zone:${z.id}`, placeName(app, z.id), isHe() ? data.zone(z.id)?.name?.he : placeOther(app, z.id))))));
          },
          rites() {
            const evs = data.events().filter((e) => data.dayOk(e) && data.layerOk(e)).map((e) => ({ e, r: data.times(e) })).sort((a, b) => (a.r?.t0 ?? 9999) - (b.r?.t0 ?? 9999));
            const out = [h('section.mk-sec', h('h4.mk-h', t('Today')), list(evs.map(({ e, r }) => entry(`event:${e.id}`, eventNames(app, e).en, isHe() || !isSimple(app) ? e.title?.he : null, r ? `≈ ${clock(r.t0)}` : ''))))];
            const ef = app.content.eventsFor;
            if (ef) {
              const today = ctx.time?.dayType;
              for (const [dt, label] of [['weekday', t('On an ordinary day')], ['friday', t('On Friday')], ['shabbat', t('On Shabbat')]]) {
                if (dt === today) continue;
                let l = [];
                try { l = ef(dt) || []; } catch { l = []; }
                const ids = new Set(evs.map(({ e }) => e.id));
                const only = l.filter((e) => !ids.has(e.id) && (!e.dayTypes || !e.dayTypes.includes('occasional')));
                if (!only.length) continue;
                out.push(h('section.mk-sec', h('h4.mk-h', label),
                  h('ul.mk-list', only.map((e) => { const x = eventText(app, e); return h('li', h('b', eventName(app, e)), x ? h('span.mk-list__s', isHe() && !x.he ? enProps() : {}, ` ${L(x)}`) : null); }))));
              }
            }
            return out;
          },
          people() {
            const ids = Object.keys(app.content.rolesInfo || ROLE_NAMES);
            return [list(ids.map((id) => { const c = app.describe(`role:${id}`); return entry(`role:${id}`, c?.title?.en || ROLE_NAMES[id]?.[0] || id, c?.title?.he); }))];
          },
          things() {
            const O = app.content.objects;
            const els = Object.values(ctx.site?.elements || {}).filter((e) => (O ? O[e.id] : PICKABLE.has(e.kind)) && e.name?.en);
            const byKind = new Map();
            for (const e of els) { if (!byKind.has(e.kind)) byKind.set(e.kind, []); byKind.get(e.kind).push(e); }
            const KL = { fixture: N('Vessels and fixtures'), gate: N('Gates'), chamber: N('Rooms'), curtain: N('Curtains'), stair: N('Stairs'), ramp: N('Ramps'), opening: N('Openings') };
            return [...byKind.entries()].map(([k, l]) => h('section.mk-sec', h('h4.mk-h', t(KL[k] || k)),
              list(l.sort((a, b) => a.name.en.localeCompare(b.name.en)).map((e) => entry(`el:${e.id}`, e.name.en, e.name.he)))));
          },
          offerings() {
            const O = app.content.offerings || {};
            return [list(Object.values(O).map((o) => entry(`offering:${o.id}`, o.names?.en || o.id, o.names?.he)))];
          },
          words() {
            const G = app.content.glossary || {};
            let by = isHe() ? 'he' : 'en';
            const box = h('div');
            const seg = h('div.mk-seg', { role: 'group', 'aria-label': t('Order') },
              h('button', { type: 'button', 'aria-pressed': by === 'en' ? 'true' : 'false', on: { click: (e) => { by = 'en'; mark(e); paint(); } } }, 'A–Z'),
              h('button', { type: 'button', 'aria-pressed': by === 'he' ? 'true' : 'false', on: { click: (e) => { by = 'he'; mark(e); paint(); } } }, 'א–ת'));
            const mark = (e) => { for (const b of seg.children) b.setAttribute('aria-pressed', b === e.currentTarget ? 'true' : 'false'); };
            const paint = () => {
              const keys = Object.keys(G).sort((a, b) => (by === 'he' ? String(G[a].he).localeCompare(String(G[b].he), 'he') : String(G[a].translit || a).localeCompare(String(G[b].translit || b), 'en', { sensitivity: 'base' })));
              box.replaceChildren(list(keys.map((k) => entry(`term:${k}`, G[k].translit || k, G[k].he, G[k].en.split(/[.:;]/)[0]))));
            };
            paint();
            return [seg, box];
          },
          how() {
            return [
              h('section.mk-sec', enProps(), h('h4.mk-h', 'The badges'),
                h('dl.mk-defs',
                  h('dt', badge('mk-badge--gold', 'Time sourced')), h('dd', 'The sources fix when it happens: the afternoon tamid is slaughtered at eight and a half hours.', sourcesEl(['Pesachim 5:1'])),
                  h('dt', badge('', 'Order sourced · minutes reconstructed')), h('dd', 'The sources give its place in the order of the service; its clock minutes are fitted to the day\'s hours.'),
                  h('dt', badge('mk-badge--recon', 'Time reconstructed')), h('dd', 'The sources do not say when; the time is the model\'s estimate.'),
                  h('dt', badge('mk-badge--gold', 'Sourced')), h('dd', 'A place, thing or measure the sources give.'),
                  h('dt', badge('mk-badge--recon', 'Reconstruction')), h('dd', 'Where the sources are silent the model fills in modestly, and says so.'))),
              h('section.mk-sec', enProps(), h('h4.mk-h', 'The ladder of sanctity'),
                P('Places sit on the ladder of the ten sanctities, each within the last. You may walk anywhere as an observer; the place you enter is named at the top of the screen.'),
                h('ol.mk-ladderlist', LADDER.map((R) => h('li', h('b', R.en), ' ', he(R.he), h('span.mk-list__s', ` ${R.rule}${R.src ? ` (${R.src})` : ''}`)))),
                sourcesEl(LADDER_SOURCES)),
              h('section.mk-sec', enProps(), h('h4.mk-h', 'The hours'),
                P('Time is told in seasonal hours (sha\'ot zmaniyot); clock times carry ≈ because the Mishnah counts hours, not minutes. ',
                  h('button.mk-linkbtn', { type: 'button', on: { click: () => app.open('time', { from: 'nav', section: 'hours' }) } }, 'How the hours are counted'))),
            ];
          },
          method() {
            return [
              P('Only traditional Jewish sources are authorities here: Tanakh; the Mishnah (Middot, Tamid, Yoma, Shekalim, Kelim, Zevachim, Menachot and more) and the Talmud; the Rambam\'s Mishneh Torah (Hilchot Beit HaBechirah, Klei HaMikdash, Temidin uMusafin, Ma\'aseh HaKorbanot); the classic commentators (Rashi, the Raavad, Bartenura, Tosafot Yom Tov, the Kesef Mishneh); and Ezrat Kohanim for the placement of the courts on the Mount. No non-traditional or Christian reconstruction is used, and no modern drawing is taken as evidence.'),
              P('Every dimension is built from named numbers with their sources and checked against the Mishnah\'s own sums: the 500 amot of the Mount, the 187 by 135 of the Azarah, the 100 of the Heichal. Where the sources are silent (the footprint of some chambers, faces, the melodies of the Levites\' song, the minutes of the clock) the model fills in modestly and says so. Every place and event lists its sources, linked to the texts on Sefaria.'),
              P('People are never invented individuals: a figure is a role ("a kohen of the morning crew"), and a card shows only what the sources say of that role and that rite.'),
            ];
          },
          choices() {
            return [
              P('Where the authorities disagree, the model follows one reading, chosen in the research\'s locked decisions. The other reading stays legitimate.'),
              h('div.mk-choices', enProps(), CHOICES.map(([topic, chosen, a, other, b]) => h('div.mk-choice',
                h('h4.mk-choice__t', topic),
                h('p.mk-choice__p', h('span.mk-choice__k', 'Shown'), chosen), sourcesEl(a),
                h('p.mk-choice__p.mk-choice__alt', h('span.mk-choice__k', 'Or'), other), sourcesEl(b)))),
            ];
          },
          amah() {
            return [
              P('Every measure is in amot; the building amah is six tefachim. The sources give no metric length, so three accepted standards are offered (Settings, Picture and measures):'),
              h('ul.mk-list', enProps(), Object.entries(AMAH_STANDARDS).map(([k, v]) => h('li', k === AMAH_KEY ? h('b', v.label) : v.label,
                ` — Har HaBayit's 500 amot ≈ ${Math.round(500 * v.meters)} m${k === AMAH_KEY ? ' (in use)' : ''}`))),
            ];
          },
        };

        async function go(id, { focus = true } = {}) {
          const meta = LEARN_SECTIONS.find(([k]) => k === id);
          if (!meta) { home(); return; }
          cur = id;
          index.hidden = true;
          page.hidden = false;
          const title = h('h3.mk-learn__title', { tabindex: '-1', id: `mk-learn-${id}` }, t(meta[1]));
          fill(page, h('button.mk-btn.mk-learn__back', { type: 'button', on: { click: () => home(true) } }, ico('prev'), h('span', t('All of Learn'))), title, h('div.mk-learn__body', h('p.mk-muted', t('One moment…'))));
          if (['people', 'offerings', 'words', 'rites', 'things'].includes(id)) await app.content.load();
          if (cur !== id) return;
          let parts = [];
          try { parts = builders[id](); } catch (e) { console.error('[ui] learn', id, e); parts = [h('p.mk-empty', t('This part could not be shown.'))]; }
          page.querySelector('.mk-learn__body').replaceChildren(...parts);
          el.scrollTop = 0;
          if (focus) title.focus({ preventScroll: true });
        }
        function home(focus = false) {
          cur = null;
          page.hidden = true;
          page.replaceChildren();
          index.hidden = false;
          if (focus) index.querySelector('button')?.focus({ preventScroll: true });
        }
        return {
          show(opts = {}) {
            const id = opts.section || opts.state?.cur;
            if (id && id !== cur) go(id, { focus: opts.focus !== false && !opts.back });
          },
          hide() {},
          state: () => ({ cur }),
          onEscape() { if (cur) { home(true); return true; } return false; },
        };
      },
    },
  };
}
