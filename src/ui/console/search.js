// Search: one field for everything — places, things, rites (live offerings too), offering types, roles, words, Learn,
// Help, settings and commands — in English, Hebrew or transliteration. The engine is src/search/
// (docs/decisions/console-travel.md), a lazy chunk loaded after 'firstFrame' (or on the first query); the interface adds
// its own documents (settings, commands, Learn, Help) and the modules'. The best match comes first ("Best match",
// Enter's default), then the kinds in groups; a row opens its card, which holds the buttons. ↑↓ choose, Enter opens,
// Ctrl/⌘+Enter goes there, Esc clears, then goes back. Every input event queries (60 ms debounce), during an IME
// composition too: Android keyboards compose every Latin and Hebrew word until a space.
import { h, fill, he, setText } from '../dom.js';
import { ico } from './icons.js';
import { commands, sectionCommands } from './commands.js';
import { clock, wrap } from '../format.js';
import { parseRef } from './describe.js';
import { w2m } from '../../core/units.js';
import { t, tn, L, N, isHe } from '../i18n/index.js';
import { isSimple, placeNames, placeName, eventNames } from '../plain.js';

const KINDS = {
  place: { label: N('Places'), icon: 'place' },
  thing: { label: N('Things'), icon: 'object' },
  rite: { label: N('Services and offerings'), icon: 'event' },
  offering: { label: N('Kinds of offering'), icon: 'offering' },
  role: { label: N('People'), icon: 'role' },
  word: { label: N('Words'), icon: 'word' },
  learn: { label: N('Learn'), icon: 'learn' },
  help: { label: N('Help'), icon: 'help' },
  setting: { label: N('Settings'), icon: 'settings' },
  command: { label: N('Do'), icon: 'command' },
};
const ORDER = ['place', 'rite', 'thing', 'offering', 'role', 'word', 'setting', 'learn', 'help', 'command'];
const SCOPES = [['all', N('All'), null], ['place', N('Places'), ['place']], ['rite', N('Services and offerings'), ['rite', 'offering']], ['role', N('People'), ['role']], ['thing', N('Things'), ['thing']], ['word', N('Words'), ['word']], ['setting', N('Settings'), ['setting']]];
const TRY = { en: ['altar', 'Menorah', 'incense', 'Levites', 'text size'], he: ['מזבח', 'מנורה', 'קטורת', 'לויים', 'ניקנור'] };
const PER_GROUP = 5;

// ---------------------------------------------------------------- the engine
/**
 * src/search/ (a lazy chunk), loaded in idle time after 'firstFrame' or on the first query. Sources added before it
 * loads are replayed into it. A query before it has loaded returns [] and starts the load; onReady(fn) re-runs it.
 */
export function createSearchEngine(app) {
  let real = null, loading = null;
  const recs = [];
  const ready = new Set();
  const eng = {
    get core() { return !!real; },
    add(src) {
      const rec = { src, off: null };
      recs.push(rec);
      if (real) { try { rec.off = real.add(src); } catch (e) { console.error('[ui] search add', e); } }
      return () => { try { rec.off?.(); } catch { /* ignore */ } recs.splice(recs.indexOf(rec), 1); };
    },
    addModule(def, m) {
      const s = def.search;
      return eng.add({ kind: s.kind, label: s.label, live: true, docs: () => app.modules.call(m, 'search.docs', s.docs, app.ctx) || [] });
    },
    query(q, opts) {
      if (!real) { eng.load(); return []; }
      try { return real.query(q, opts) || []; } catch (e) { console.error('[ui] search query', e); return []; }
    },
    load() {
      if (!loading) {
        loading = import('../../search/index.js').then((mod) => {
          real = mod.createSearch(app.ctx);
          for (const rec of recs) { try { rec.off = real.add(rec.src); } catch (e) { console.error('[ui] search add', e); } }
          for (const f of ready) { try { f(); } catch (e) { console.error('[ui] search ready', e); } }
        }).catch((e) => { loading = null; console.error('[ui] search engine failed to load', e); });
      }
      return loading;
    },
    /** fn() once the engine has loaded (the UI re-runs a query typed before it) */
    onReady(fn) { ready.add(fn); return () => ready.delete(fn); },
    normalize(q) { return real?.normalize?.(q) || null; },
  };
  return eng;
}

// ---------------------------------------------------------------- the UI's own documents
export function addUiSources(app, eng) {
  // settings (live: the subtitle is the current value)
  eng.add({
    kind: 'setting', label: { en: 'Settings', he: t('Settings') }, live: true,
    docs: () => app.settingDocs?.() || [],
  });
  // commands (live: only those that apply now), with the modules'
  eng.add({
    kind: 'command', label: { en: 'Commands', he: t('Do') }, live: true,
    docs: () => [...commands().filter((c) => !c.when || c.when(app)), ...sectionCommands(app), ...app.modules.commands()].map((c) => ({
      id: `cmd:${c.id}`, kind: 'command', title: c.title, keywords: c.keywords || [], subtitle: c.key ? { en: c.key } : undefined,
    })),
  });
  eng.add({ kind: 'learn', label: { en: 'Learn', he: t('Learn') }, docs: () => app.learnDocs?.() || [] });
  eng.add({ kind: 'help', label: { en: 'Help', he: t('Help') }, docs: () => app.helpDocs?.() || [] });
}

// ---------------------------------------------------------------- the UI
export function createSearchUI(app) {
  const { ctx } = app;
  const eng = app.searchEngine;
  const uid = `mk-s${Math.random().toString(36).slice(2, 7)}`;
  const input = h('input.mk-search__input', {
    type: 'search', placeholder: t('A place, a person, a word…'), autocomplete: 'off', spellcheck: false, dir: 'auto', enterkeyhint: 'search',
    role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': `${uid}-list`, 'aria-label': t('Search'),
    'aria-keyshortcuts': '/ Control+K',
  });
  const clearBtn = h('button.mk-search__clear', { type: 'button', 'aria-label': t('Clear the search'), hidden: true, on: { click: () => { setQuery(''); input.focus(); } } }, ico('close'));
  const field = h('div.mk-search', ico('search'), input, clearBtn);

  const scopes = h('div.mk-search__scopes', { role: 'group', 'aria-label': t('Show') });
  const count = h('div.sr-only', { 'aria-live': 'polite' });
  const list = h('div.mk-search__list', { id: `${uid}-list`, role: 'listbox', 'aria-label': t('Results') });
  const empty = h('div.mk-search__empty');
  const view = h('div.mk-searchview', scopes, list, empty, count);

  let scope = 'all', results = [], active = -1, composing = false, debounceT = 0, expanded = new Set(), lastQ = '', base = null;
  const rows = []; // { el, doc }

  // ---------------- recent ----------------
  const recent = () => { try { return JSON.parse(localStorage.getItem('mikdash.recent') || '[]'); } catch { return []; } };
  const remember = (doc) => {
    try {
      const l = recent().filter((r) => r.id !== doc.id);
      l.unshift({ id: doc.id, kind: doc.kind, title: doc.title });
      localStorage.setItem('mikdash.recent', JSON.stringify(l.slice(0, 8)));
    } catch { /* ignore */ }
  };

  // ---------------- query ----------------
  /** the section the search was opened over (its scope gets the ×1.5 boost; over the Map it is filtered to Places) */
  const sectionScope = () => (base === 'map' ? 'place' : base === 'settings' || base === 'listen' ? 'setting' : null);
  function run() {
    const q = input.value.trim();
    lastQ = q;
    clearBtn.hidden = !q;
    if (!q) { results = []; render(); return; }
    const p = ctx.player?.position;
    const boostKind = sectionScope();
    const opts = { limit: 80, boost: { kinds: boostKind ? { [boostKind]: 1.5 } : {}, zone: app.data.currentZoneId() } };
    if (p) { const s = w2m(p); opts.boost.near = [s.X, s.Y]; }
    results = eng.query(q, opts);
    render();
  }
  function setQuery(q) { input.value = q; run(); }
  // a query typed before the engine loaded runs again once it has
  eng.onReady(() => { if (input.value.trim()) run(); });

  const groupOf = (kind) => (KINDS[kind] ? kind : 'command');
  const head = (s) => String(s || '').split(' — ')[0];
  /** a result's names at the reading level: places and rites have plain ones */
  function namesOf(doc) {
    const ref = parseRef(doc.id);
    if (ref?.kind === 'zone') return placeNames(app, ref.id);
    if (ref?.kind === 'event') { const ev = app.findEvent(ref.id); if (ev) return eventNames(app, ev); }
    return { en: doc.title?.en || doc.id, he: doc.title?.he };
  }
  function render() {
    rows.length = 0;
    active = -1;
    input.removeAttribute('aria-activedescendant');
    const q = input.value.trim();
    empty.hidden = !!q;
    list.hidden = !q;
    scopes.hidden = !q;
    input.setAttribute('aria-expanded', q ? 'true' : 'false');
    if (!q) { renderEmpty(); setText(count, ''); return; }
    const byKind = new Map();
    for (const r of results) { const k = groupOf(r.doc.kind); if (!byKind.has(k)) byKind.set(k, []); byKind.get(k).push(r); }
    const avail = SCOPES.filter(([id, , kinds]) => id === 'all' || id === scope || kinds.some((k) => byKind.has(k)));
    scopes.hidden = avail.length < 3;
    fill(scopes, avail.map(([id, label]) => h('button.mk-chip', { type: 'button', 'aria-pressed': scope === id ? 'true' : 'false', on: { click: () => { scope = id; render(); } } }, t(label))));
    const kinds = SCOPES.find(([id]) => id === scope)?.[2] || null;
    const groups = ORDER.filter((k) => byKind.has(k) && (!kinds || kinds.includes(k)));
    list.replaceChildren();
    // the best match of all (the engine ranks by match tier, then score) leads, above the groups, and is Enter's default:
    // a weak rite match must not open before an exact role or setting because rites are grouped first
    const best = groups.length > 1 ? results.find((r) => groups.includes(groupOf(r.doc.kind))) : null;
    if (best) list.append(group(t('Best match'), [row(best.doc)]));
    for (const k of groups) {
      const all = byKind.get(k).filter((r) => r !== best);
      if (!all.length) continue;
      const lim = scope === 'all' && !expanded.has(k) ? PER_GROUP : 999;
      const g = group(t(KINDS[k].label), all.slice(0, lim).map((r) => row(r.doc)));
      if (all.length > lim) g.append(h('button.mk-btn', { type: 'button', on: { click: () => { expanded.add(k); render(); } } }, t('Show {n} more', { n: all.length - lim })));
      list.append(g);
    }
    if (!groups.length) list.append(h('p.mk-empty', eng.core ? t('Nothing found for “{q}”. Try another word, in English or in Hebrew.', { q }) : t('One moment…')));
    setText(count, tn(results.length, 'One result', '{n} results'));
  }
  const group = (name, els) => h('div.mk-sgroup', { role: 'group', 'aria-label': name }, h('div.mk-h', { role: 'presentation' }, name), els);

  function subtitleOf(doc) {
    const ref = parseRef(doc.id);
    if (doc.kind === 'command') return '';
    if (doc.kind === 'rite' && ref?.kind === 'event') {
      const ev = app.findEvent(ref.id);
      const r = ev && app.data.times(ev);
      if (r) {
        const at = ctx.time?.t;
        const when = app.data.isActive(ev, at) ? tn(Math.max(1, Math.round(wrap(r.t1 - at))), 'now, one more minute', 'now, {n} more minutes') : `≈ ${clock(r.t0)}`;
        return [placeName(app, ev.zone), when].filter(Boolean).join(' · ');
      }
    }
    if (isHe() || isSimple(app)) return typeof doc.subtitle === 'object' ? doc.subtitle?.he && isHe() ? doc.subtitle.he : ref?.kind === 'zone' || isHe() ? '' : doc.subtitle?.en || '' : '';
    return L(doc.subtitle);
  }

  function row(doc) {
    const kind = groupOf(doc.kind);
    const n = namesOf(doc), sub = subtitleOf(doc);
    const el = h('div.mk-sres', { role: 'option', id: `${uid}-o${rows.length}`, 'aria-selected': 'false', 'data-id': doc.id, on: { click: () => open(doc) } },
      h('span.mk-link__ico', ico(KINDS[kind]?.icon || 'command')),
      h('span.mk-link__txt',
        h('span.mk-link__t', isHe() && !n.he ? { lang: 'en', dir: 'ltr' } : {}, head(L(n)), !isHe() && n.he && kind !== 'command' && kind !== 'setting' && kind !== 'help' && kind !== 'learn' ? [' ', he(head(n.he), 'mk-sres__he')] : null),
        sub ? h('span.mk-link__s', sub) : null));
    el.addEventListener('pointerenter', () => mark(rows.findIndex((r) => r.el === el), false));
    rows.push({ el, doc });
    return el;
  }

  function renderEmpty() {
    const rec = recent();
    const again = (r) => { const n = namesOf(r); return h('button.mk-link', { type: 'button', on: { click: () => open(r) } }, h('span.mk-link__ico', ico(KINDS[groupOf(r.kind)]?.icon || 'search')), h('span.mk-link__txt', h('span.mk-link__t', head(L(n))))); };
    fill(empty,
      h('div.mk-sgroup', h('div.mk-h', t('Try one of these')), h('div.mk-chips', (TRY[isHe() ? 'he' : 'en']).map((q) => h('button.mk-chip', { type: 'button', on: { click: () => { setQuery(q); input.focus(); } } }, q)))),
      rec.length ? h('div.mk-sgroup', h('div.mk-h', t('Looked for before')), h('div.mk-links', rec.slice(0, 5).map(again))) : null);
  }

  // ---------------- choose ----------------
  function mark(i, scroll = true) {
    if (i < 0 || i >= rows.length) return;
    active = i;
    rows.forEach((r, k) => r.el.setAttribute('aria-selected', k === i ? 'true' : 'false'));
    input.setAttribute('aria-activedescendant', rows[i].el.id);
    if (scroll) rows[i].el.scrollIntoView({ block: 'nearest' });
  }
  /** open a result: its card, its page, or run it; go = Ctrl/⌘+Enter */
  function open(doc, { go = false } = {}) {
    remember(doc);
    const ref = parseRef(doc.id);
    if (!ref) return;
    const kind = ref.kind;
    if (kind === 'cmd') {
      const c = [...commands(), ...sectionCommands(app), ...app.modules.commands()].find((x) => x.id === ref.id);
      try { c?.run(c.module ? c.module.api : app); } catch (e) { console.error('[ui] command', e); }
      app.announce?.(L(c?.title));
      return;
    }
    if (kind === 'setting') { app.openSetting?.(ref.id); return; }
    if (kind === 'learn') { app.open('learn', { section: ref.id, from: 'nav' }); return; }
    if (kind === 'help') { app.open('help', { topic: ref.id, from: 'nav' }); return; }
    if (go) {
      input.blur();
      if (kind === 'zone') { app.travel.goZone(ref.id); return; }
      if (kind === 'event') { const ev = app.findEvent(ref.id); if (ev) { app.travel.goEvent(ev); return; } }
      const c = app.describe(doc.id);
      const g = c?.actions?.find((a) => a.kind === 'go');
      if (g) { app.travel.runAction(g, c); return; }
    }
    // a place searched over the Map: back to the Map, the place selected on the plan (it is the map's own search)
    if (kind === 'zone' && base === 'map' && app.mapPanel) {
      app.back?.();
      try { app.mapPanel().selectPlace(ref.id); } catch (e) { console.error('[ui] map select', e); }
      return;
    }
    app.card(doc.id);
  }

  // ---------------- input events ----------------
  input.addEventListener('compositionstart', () => { composing = true; });
  input.addEventListener('compositionend', () => { composing = false; schedule(); });
  // live during a composition too (only Enter waits for it)
  input.addEventListener('input', () => schedule());
  // a click into a field holding an earlier query selects it, so typing replaces it
  input.addEventListener('pointerdown', () => { if (document.activeElement !== input && input.value) requestAnimationFrame(() => input.select()); });
  // the next time the panel opens the field is empty (the earlier query is under "Looked for before")
  ctx.bus.on('ui:menu', (e) => {
    if (!e || e.open || !input.value) return;
    input.value = '';
    expanded.clear();
    results = [];
    lastQ = '';
    clearBtn.hidden = true;
    render();
  });
  function schedule() { clearTimeout(debounceT); debounceT = setTimeout(run, 60); }
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); mark(Math.min(rows.length - 1, active + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); mark(Math.max(0, active - 1)); }
    else if (e.key === 'PageDown') { e.preventDefault(); mark(Math.min(rows.length - 1, active + 6)); }
    else if (e.key === 'PageUp') { e.preventDefault(); mark(Math.max(0, active - 6)); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (composing || e.isComposing) return;
      clearTimeout(debounceT);
      if (input.value.trim() !== lastQ) run();
      const r = rows[active >= 0 ? active : 0];
      if (r) open(r.doc, { go: e.ctrlKey || e.metaKey });
    } else if (e.key === 'Escape' && input.value) { e.preventDefault(); e.stopPropagation(); setQuery(''); } // the next one goes back
  });

  return {
    field, input, view,
    focus(q) {
      if (q != null) setQuery(q);
      input.focus({ preventScroll: true });
      if (q == null) input.select();
      if (!input.value) render();
    },
    render: () => { if (input.value.trim()) run(); else render(); },
    get results() { return results.slice(); },
    get query() { return input.value; },
    setScope(s) { scope = s || 'all'; },
    /** a search begins over a section (base): its scope follows it (Places over the Map) unless one is given */
    begin(sectionId, s = null) { base = sectionId || null; scope = s || (base === 'map' ? 'place' : 'all'); },
  };
}
