// ONE card renderer for every subject: a person, an animal, an object, a place, a rite, an offering type, a word, a
// role. In order: the title; NOW, live at 4 Hz; the buttons ("Take me there", "Walk there", the map, module actions); the
// text (why, what, who: a lead sentence with "more"); the type's sections (the first open, the rest closed); the sources.
// The Simple level leads with the plain text (src/data/plain.js), leaves out measures, confidence and the finer
// controls, and closes every section; the Scholar level shows all of it.
import { h, he, setText, clear } from '../dom.js';
import { ico } from './icons.js';
import { parseSources } from '../sources.js';
import { sentences, clock } from '../format.js';
import { t, tn, L, isHe, enProps, N } from '../i18n/index.js';
import { isSimple, eventNames, eventText, placeNames, placeText } from '../plain.js';
import { duration } from './eventrow.js';
import { parseRef, refStr } from './describe.js';

const TYPE = {
  person: N('Person'), animal: N('Animal'), object: N('Object'), place: N('Place'), event: N('Service'), offering: N('Offering'), term: N('Word'),
  role: N('Role'), crowd: N('People'), fire: N('Fire'),
};
const CONF = {
  explicit: [N('Sourced'), 'mk-badge--gold'],
  ordering: [N('Order sourced · minutes reconstructed'), ''],
  reconstruction: [N('Reconstruction'), 'mk-badge--recon'],
};
const CONF_EVENT = { explicit: N('Time sourced'), ordering: N('Order sourced · minutes reconstructed'), reconstruction: N('Time reconstructed') };

/** a list of citations as Sefaria links (plain text where no link is certain) */
export function sourcesEl(list) {
  const items = parseSources(list);
  if (!items.length) return null;
  return h('div.mk-srcs', items.map((s) => (s.url
    ? h('a.mk-src', { href: s.url, target: '_blank', rel: 'noopener noreferrer', title: t('Open {name} on Sefaria (new tab)', { name: s.text }), lang: 'en', dir: 'auto' }, s.text, ico('ext'))
    : h('span.mk-src', { lang: 'en', dir: 'auto' }, s.text))));
}

const tx = L;
/** props for prose that has no Hebrew, in the Hebrew interface */
const lg = (o) => (typeof o === 'object' && o?.he ? {} : enProps());
const en = (o) => (o == null ? '' : typeof o === 'string' ? o : (o.en ?? ''));

/** a heading the describers write in English ("Happening here · 3"): the dictionary holds it with its number as {n} */
const heading = (o) => {
  if (typeof o === 'string') return o;
  if (o?.he && isHe()) return o.he;
  const s = en(o), n = /\d+/.exec(s)?.[0];
  return n === undefined ? t(s) : t(s.replace(n, '{n}'), { n });
};

const LONG_JUMP = 60; // min: beyond this a clock jump is said on the button
/**
 * A see-in-action in one verb, with its timing under it: "Take me there" / "now"; "See: young kohanim on watch" / "moves
 * the clock to ≈17:26". The inspect core's action id ends in the kind of moment. → { main, sub, mode, long }
 */
export function showWords(a, card, kind, time, simple = false) {
  const what0 = en(a.what);
  const short = (s) => { const i = s.indexOf(': '); return i >= 8 ? s.slice(0, i) : s; };
  const what = !isHe() && what0 && what0 !== 'this' && !(kind === 'event' && what0 === en(card?.title)) ? short(what0).replace(/^(The|A|An) /, (m) => m.toLowerCase()) : '';
  let main = kind === 'event' || simple ? t('Take me there') : what ? t('See: {what}', { what }) : t('See it happen');
  const m = String(a.id || '').split(':').pop();
  let gap = null;
  if (time && Number.isFinite(a.t) && Number.isFinite(time.t)) {
    const days = a.date && time.dateString && a.date !== time.dateString ? Math.round((Date.parse(a.date) - Date.parse(time.dateString)) / 864e5) : 0;
    gap = days * 1440 + a.t - time.t;
  }
  const at = Number.isFinite(a.t) ? `≈ ${clock(a.t)}` : '';
  const long = a.mode === 'jump' && gap != null && Math.abs(gap) > LONG_JUMP;
  let sub = '';
  if (m === 'now' || a.mode === 'now') sub = t('Happening now');
  else if (m === 'start') { main = t('From the start'); sub = t('from {time}', { time: at }); }
  else if (m === 'warp') sub = gap != null && gap >= 1 ? t('begins in {time}', { time: duration(gap) }) : t('begins in a moment');
  else if (m === 'tomorrow') sub = t('tomorrow, {time}', { time: at });
  else if (gap != null && at) sub = gap >= 0 ? t('moves the time to {time}', { time: at }) : t('turns the time back to {time}', { time: at });
  else sub = at;
  if (m === 'another') main = t('See another one');
  return { main, sub, mode: m, long };
}

/** a lead sentence, with the rest behind "more ›" */
function leadMore(text, lead) {
  const full = tx(text);
  if (!full) return null;
  const ss = sentences(full);
  const first = tx(lead) || ss.slice(0, ss[0]?.length < 40 ? 2 : 1).join(' ');
  const rest = full.slice(first.length).trim();
  const restEl = h('span.mk-card__rest', { hidden: true }, ` ${rest}`);
  const more = rest ? h('button.mk-linkbtn.mk-card__more', {
    type: 'button', 'aria-expanded': 'false',
    on: { click: () => { const on = restEl.hidden; restEl.hidden = !on; more.setAttribute('aria-expanded', on ? 'true' : 'false'); setText(more.firstChild, on ? t('Less') : t('Read more')); } },
  }, h('span', t('Read more'))) : null;
  return h('p.mk-card__p', lg(text), first, restEl, more ? ' ' : null, more);
}
const paras = (text) => String(tx(text)).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => h('p.mk-card__p', lg(text), p));

/** a block's citations as one "n sources ›" chip that opens them in place (the card's Sources list holds them all) */
function sourcesChip(list) {
  const n = parseSources(list).length;
  if (!n) return null;
  const box = h('div.mk-card__blksrc', { hidden: true });
  const btn = h('button.mk-chip3.mk-chip3--btn.mk-card__srcchip', {
    type: 'button', 'aria-expanded': 'false',
    on: { click: () => { const on = box.hidden; if (on && !box.childNodes.length) box.append(sourcesEl(list)); box.hidden = !on; btn.setAttribute('aria-expanded', on ? 'true' : 'false'); } },
  }, t('{n} sources', { n }));
  return h('div.mk-card__blksrcs', btn, box);
}

/** HOLDING: each prop a chip that opens what it is for, in place (no hover on touch; read by screen readers) */
function holdingEl(list) {
  const what = h('p.mk-card__p.mk-card__holdwhat', { hidden: true, 'aria-live': 'polite' });
  let openI = -1;
  const chips = list.map((p, i) => {
    const has = !!tx(p.what);
    if (!has) return h('span.mk-chip3', tx(p.title));
    const b = h('button.mk-chip3.mk-chip3--btn', {
      type: 'button', 'aria-expanded': 'false',
      on: {
        click: () => {
          const on = openI !== i;
          for (const c of chips) c.setAttribute?.('aria-expanded', 'false');
          openI = on ? i : -1;
          b.setAttribute('aria-expanded', on ? 'true' : 'false');
          what.hidden = !on;
          if (on) what.replaceChildren(h('b', `${tx(p.title)}: `), h('span', lg(p.what), tx(p.what)));
        },
      },
    }, tx(p.title));
    return b;
  });
  return h('div.mk-card__blk', h('h4.mk-card__k', t('Holding')), h('div.mk-chips', chips), what);
}

/**
 * card: the Card data (describe). opts: { now: false (no NOW line), typeText (a line over the title), extraSections,
 * augment(card) -> card (re-applied when fresh data arrives) }
 * returns { el, update(t), card, focus(), openSources(), section(id) }. A placeholder card (card.loading: the inspect
 * core's describer still loading) rebuilds itself when the real one arrives.
 */
export function renderCard(app, card, opts = {}) {
  const wrap = h('div.mk-cardwrap');
  let inner = buildCard(app, opts.augment ? opts.augment(card) : card, opts);
  wrap.append(inner.el);
  return {
    el: wrap,
    update(t) {
      inner.update(t);
      const f = inner.fresh;
      if (f) { inner = buildCard(app, opts.augment ? opts.augment(f) : f, opts); wrap.replaceChildren(inner.el); }
    },
    get card() { return inner.card; },
    focus() { inner.focus(); },
    openSources() { inner.openSources(); },
    section(id) { return inner.section(id); },
  };
}

function buildCard(app, card, opts = {}) {
  const { ctx } = app;
  const kind = card.kind || parseRef(card.ref)?.kind;
  const ref = refStr(parseRef(card.ref));
  const titleId = `mk-card-${Math.random().toString(36).slice(2, 8)}`;

  // ---------------- head ----------------
  const simple = isSimple(app);
  const id0 = parseRef(card.ref)?.id;
  const ev0 = kind === 'event' ? card.event || app.findEvent(id0) : null;
  const names = kind === 'place' ? placeNames(app, id0) : ev0 ? eventNames(app, ev0) : { en: en(card.title) || ref, he: card.title?.he };
  const plain = kind === 'place' ? (simple ? placeText(id0) : null) : ev0 && simple ? eventText(app, ev0) : null;
  const typeChip = opts.typeText ? h('p.mk-card__type', opts.typeText) : null;
  const titleEl = h('h3.mk-card__title', { id: titleId, tabindex: '-1' },
    h('span.mk-card__en', isHe() && !names.he ? enProps() : {}, L(names) || ref),
    !isHe() && names.he ? [' ', he(names.he, 'mk-card__he')] : null);
  const subText = simple ? null : [TYPE[kind] ? t(TYPE[kind]) : '', card.translit, en(card.subtitle)].filter(Boolean).join(' · ');
  const sub = subText ? h('p.mk-card__sub', enProps(), subText) : null;
  const lead = plain ? h('p.mk-card__lead', lg(plain), tx(plain)) : null;

  // ---------------- now ----------------
  const nowTxt = h('span.mk-card__nowtxt');
  const nowBar = h('i.mk-card__nowbar');
  const nowEl = h('div.mk-card__now', { hidden: true }, nowTxt, h('span.mk-card__nowtrack', nowBar));

  // ---------------- why / what / who ----------------
  const block = (k, label) => {
    const b = card[k];
    if (!b || !tx(b.text)) return null;
    return h(`div.mk-card__blk.mk-card__${k}`, h('h4.mk-card__k', label), leadMore(b.text), b.sources?.length && !simple ? sourcesChip(b.sources) : null);
  };
  const whatLabel = kind === 'term' ? t('Meaning') : kind === 'offering' ? t('What it is') : kind === 'place' ? t('About') : t('What it is for');
  const blocks = plain ? [] : [block('why', t('Why')), block('what', whatLabel), block('who', t('Who'))];

  const holding = card.holding?.length ? holdingEl(card.holding) : null;
  const measures = card.measures?.length && !simple ? h('div.mk-card__blk', h('h4.mk-card__k', t('Measures')),
    h('dl.mk-card__meas', card.measures.flatMap((m) => [h('dt', heading(m.label)), h('dd', t('{a} amot ≈ {m} m', { a: m.amot, m: m.m }), m.confidence && m.confidence !== 'explicit' && m.confidence !== 'derived' && m.confidence !== 'locked' ? h('span.mk-badge.mk-badge--recon', t(CONF[m.confidence]?.[0] || m.confidence)) : null)]))) : null;

  // ---------------- sections ----------------
  const live = []; // { update(t) } of live parts
  const secEls = [];
  // the plain text leads: what it was drawn from (the full text and the fields above) moves into the sections
  const covered = plain ? ['why', 'what', 'who'].filter((k) => tx(card[k]?.text)).map((k) => ({ id: k, title: { why: t('Why'), what: whatLabel, who: t('Who') }[k], text: card[k].text })) : [];
  const own = (card.sections || []).filter((x) => !(simple && ['timing', 'freq', 'levels'].includes(x.id)) && !(plain && x.id === 'summary'));
  const allSections = [...(opts.extraSections || []), ...covered, ...own, ...app.modules.cardSections(card)];
  allSections.forEach((s) => {
    const body = h('div.mk-card__secbody');
    if (s.mount) { try { const r = s.mount(body); if (r?.update) live.push(r); } catch (e) { console.error('[ui] card section', e); } }
    if (s.lead && s.text) body.append(leadMore(s.text, s.lead));
    else if (s.text) body.append(...paras(s.text));
    if (s.items?.length) {
      body.append(h('ul.mk-list.mk-card__items', s.items.map((it) => {
        const txt = typeof it === 'string' ? it : tx(it.text) || tx(it.title);
        const r = it.ref ? (typeof it.ref === 'string' ? it.ref : refStr(it.ref)) : null;
        return h('li', lg(it.text || it.title || it), r ? h('button.mk-linkbtn', { type: 'button', on: { click: () => app.card(r) } }, txt) : txt, it.sources?.length && !simple ? sourcesEl(it.sources) : null);
      })));
    }
    if (s.refs?.length) {
      body.append(h('div.mk-chips', s.refs.map((r0) => {
        const r = typeof r0 === 'string' ? r0 : refStr(r0.ref ? parseRef(r0.ref) : r0);
        return h('button.mk-chip3.mk-chip3--btn', { type: 'button', on: { click: () => app.card(r) } }, app.titleOf(r) || r);
      })));
    }
    if (s.sources?.length && !simple) body.append(sourcesEl(s.sources));
    if (!body.childNodes.length) return;
    const title = heading(s.title);
    if (!title) { secEls.push(h('div.mk-card__sec', { 'data-sec': s.id || '' }, body)); return; }
    const d = h('details.mk-card__sec', { 'data-sec': s.id || '' }, h('summary.mk-card__sech', title), body);
    if (s.open || (!simple && !secEls.length)) d.open = true;
    secEls.push(d);
  });
  const related = card.related?.length ? h('div.mk-card__blk', h('h4.mk-card__k', t('Related')),
    h('div.mk-chips', card.related.map((r) => h('button.mk-chip3.mk-chip3--btn', { type: 'button', on: { click: () => app.card(r.ref) } }, /^(zone|event)/.test(refStr(parseRef(r.ref))) ? app.titleOf(r.ref) : tx(r.title))))) : null;

  // ---------------- sources + confidence ----------------
  const srcs = card.sources?.length ? sourcesEl(card.sources) : null;
  const n = parseSources(card.sources || []).length;
  let srcList = null, srcBtn = null;
  if (srcs) {
    srcList = h('div.mk-card__srclist', { hidden: !opts.sourcesOpen }, srcs);
    srcBtn = h('button.mk-linkbtn.mk-card__srcbtn', {
      type: 'button', 'aria-expanded': opts.sourcesOpen ? 'true' : 'false',
      on: { click: () => { const on = srcList.hidden; srcList.hidden = !on; srcBtn.setAttribute('aria-expanded', on ? 'true' : 'false'); } },
    }, tn(n, '1 source', '{n} sources'));
  }
  const confTxt = kind === 'event' ? CONF_EVENT[card.confidence] : CONF[card.confidence]?.[0];
  const conf = confTxt && !simple ? h(`span.mk-badge.${CONF[card.confidence]?.[1] || 'x'}`, { title: card.confidenceNote || '' }, t(confTxt)) : null;
  const foot = srcBtn || conf ? h('div.mk-card__foot', srcBtn, conf) : null;

  // ---------------- actions ----------------
  const acts = h('div.mk-card__acts');
  function buildActions(c) {
    clear(acts);
    const list = [...(c.actions || [])];
    const order = { 'see-in-action': 0, go: 1, follow: 2, time: 3, map: 4, learn: 5 };
    list.sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9));
    let shown = 0, primary = false;
    for (const a of list) {
      const run = () => app.travel.runAction(a, c);
      if (a.kind === 'see-in-action') {
        if (!ctx.inspect?.seeInAction || shown >= (simple ? 1 : 2)) continue;
        shown++;
        const s = showWords(a, c, kind, ctx.time, simple);
        const gold = !primary;
        primary = true;
        acts.append(h(`button.mk-btn.mk-btn--two${gold ? '.mk-btn--primary' : ''}`, { type: 'button', 'data-act': 'show', 'data-when': s.mode, on: { click: run } },
          ico(kind === 'event' ? 'go' : 'show'), h('span.mk-btn__two', h('span.mk-btn__main', s.main), s.sub ? h('span.mk-btn__sub', s.sub) : null)));
      } else if (a.kind === 'follow') {
        if (!ctx.inspect?.follow) continue;
        acts.append(h('button.mk-btn', { type: 'button', 'data-act': 'follow', on: { click: run } }, ico('follow'), h('span', t('Follow'))));
      } else if (a.kind === 'go') {
        // (a rite's "Take me there" already goes there: the walk is the Scholar level's second way)
        if (kind === 'event' && simple && primary) continue;
        acts.append(app.travel.control((how) => app.travel.runAction(a, c, how), { primary: !primary, both: kind === 'place' }));
        primary = true;
      } else if (a.kind === 'time') {
        if (!simple) acts.append(h('button.mk-btn', { type: 'button', 'data-act': 'time', on: { click: () => { run(); update(); } } }, ico('time'), h('span', t('Set the time to its start'))));
      } else if (a.kind === 'map') {
        acts.append(h('button.mk-btn', { type: 'button', 'data-act': 'map', on: { click: run } }, ico('map'), h('span', t('On the map'))));
      } else if (a.kind === 'learn' && !simple) {
        acts.append(h('button.mk-btn', { type: 'button', 'data-act': 'learn', on: { click: run } }, ico('learn'), h('span', t('Learn'))));
      }
    }
    for (const a of app.modules.cardActions(c)) {
      acts.append(h('button.mk-btn', { type: 'button', 'data-act': `module-${a.id}`, on: { click: () => { try { a.run(); } catch (e) { console.error('[ui] module action', e); } } } }, a.icon ? ico(a.icon) : null, h('span', tx(a.label))));
    }
    acts.hidden = !acts.childNodes.length;
    actKey = actionsKey(c);
  }
  /** what the see-in-action buttons say and do: when it changes (the moment passed, a step ended) the row is rebuilt */
  const actionsKey = (c) => (c.actions || []).filter((a) => a.kind === 'see-in-action').map((a) => `${a.id}|${a.mode}|${tx(a.label)}|${a.mode === 'now' ? '' : Math.round((a.t ?? 0) * 10)}|${a.date || ''}`).join(';');
  let actKey = '', actAt = 0;
  buildActions(card);

  const el = h(`article.mk-card.mk-card--${kind || 'x'}`, { 'aria-labelledby': titleId, 'data-ref': ref },
    typeChip, titleEl, sub, nowEl, lead, acts, ...blocks, holding, measures, ...secEls, related, foot, srcList);

  // ---------------- live NOW ----------------
  let cur = card, lastNow = '', lastP = null, fresh = null;
  function paintNow(now) {
    // a rite says when in the row's own words; the other subjects what they are doing
    const ev = ev0;
    let s = ev || kind === 'place' ? '' : tx(now?.text);
    if (s && isHe() && !now.text.he && /^(Now ·|In |Starting now|Earlier today)/.test(s)) { // (the moment of its rite: said in the page's language)
      const r = app.data.times(ctx.schedule?.byId?.(now.eventId)), at = ctx.time?.t;
      if (r) s = /^Now/.test(s) ? t('Now · {time} left', { time: duration((r.t1 - at + 1440) % 1440) }) : `≈ ${clock(r.t0)}–${clock(r.t1)}`;
    }
    if (kind === 'place') {
      const top = app.data.at(id0, ctx.time?.t, { dynamic: false }).sort((a, b) => (b.importance || 1) - (a.importance || 1))[0];
      s = top ? `${t('Now')}: ${app.eventName(top)}` : t('Quiet here just now');
      nowEl.classList.toggle('is-quiet', !top); // (a plain line, no bar)
    }
    if (ev) {
      const r = app.data.times(ev), at = ctx.time?.t;
      if (r) s = app.data.isActive(ev, at) ? (simple ? t('Happening now') : t('Now · {time} left', { time: duration((r.t1 - at + 1440) % 1440) })) : simple ? t('in {time}', { time: duration((r.t0 - at + 1440) % 1440) }) : `≈ ${clock(r.t0)}–${clock(r.t1)}`;
    }
    if (s !== lastNow) { lastNow = s; setText(nowTxt, s); nowEl.hidden = !s; }
    const p = kind !== 'place' && Number.isFinite(now?.progress) && now.progress > 0 ? `scaleX(${Math.min(1, now.progress).toFixed(3)})` : '';
    if (p !== lastP) { lastP = p; nowBar.style.transform = p || 'scaleX(0)'; nowBar.parentElement.hidden = !p; }
  }
  if (opts.now !== false) paintNow(card.now);
  let descAt = -1e9;
  function update(t = ctx.time?.t) {
    try {
      // a card without its NOW line (Here) re-describes only for its action labels: at most once a second
      const now0 = performance.now();
      if (opts.now === false && !card.loading && now0 - descAt < 1000) { for (const l of live) { try { l.update(t); } catch { /* ignore */ } } return; }
      descAt = now0;
      const c = app.describe(card.ref, t);
      if (c && card.loading && !c.loading) fresh = c;
      else if (c) {
        cur = c;
        if (opts.now !== false) paintNow(c.now);
        // the label always says what will happen: rebuild the action row (≤ 1 Hz) when its moments change, keeping
        // keyboard focus on the same action
        const now = performance.now();
        if (now - actAt >= 1000) {
          actAt = now;
          if (actionsKey(c) !== actKey) {
            const f = acts.contains(document.activeElement) ? document.activeElement.closest('[data-act]')?.dataset.act : null;
            // the fresh actions, plus those of kinds only the card as built had (Here adds its own Go)
            const fresh = [...(c.actions || [])];
            for (const a of card.actions || []) if (!fresh.some((x) => x.kind === a.kind)) fresh.push(a);
            buildActions({ ...c, actions: fresh });
            if (f) acts.querySelector(`[data-act="${f}"]`)?.focus({ preventScroll: true });
          }
        }
      }
    } catch { /* keep the last */ }
    for (const l of live) { try { l.update(t); } catch { /* ignore */ } }
  }

  return {
    el, update,
    get fresh() { return fresh; },
    get card() { return cur; },
    focus() { titleEl.focus({ preventScroll: true }); },
    openSources() { if (srcList) { srcList.hidden = false; srcBtn.setAttribute('aria-expanded', 'true'); } },
    section(id) { return el.querySelector(`[data-sec="${CSS.escape(id)}"]`); },
  };
}
