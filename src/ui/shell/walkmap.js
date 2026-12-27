// The small map of a walk outside a tour, on a phone (there the map itself closes when a walk begins): the tours' own small
// map (../map/inset.js), with the visitor from their first few steps, on a chosen way or by the thumb stick. It goes some
// seconds after they stand still, and it stays away from whatever else asks for the view. A tap opens the map itself.
import { h } from '../dom.js';
import { ico } from '../console/icons.js';
import { createInset } from '../map/inset.js';
import { zoneAtSite } from '../../data/site.js';
import { w2m } from '../../core/units.js';
import { t } from '../i18n/index.js';

const BEAT = 0.25;       // s between two looks at where they are
const STEPS = 4;         // m walked by hand before it comes: a step aside is not a walk
const WAY = 12;          // m: a way shorter than this needs no map
const STAY = 5;          // s it stays once they stand still
const LEAST = 104;       // px high: lower than this it says nothing
const LEAP = 25;         // m in one beat: put somewhere else, not walked

export function createWalkMap(app) {
  const { ctx } = app;
  const toMap = () => app.open('map', { from: 'nav' });
  const map = createInset(app, { onTap: toMap });
  const el = h('div.mk-tour__mapbox.mk-walkmap.mk-live', { role: 'group', 'aria-label': t('Map: where you are'), hidden: true }, map.el,
    h('button.mk-tmap__size', { type: 'button', 'aria-label': t('Larger map'), title: t('Larger map'), on: { click: toMap } }, h('span.mk-ib', ico('grow'))));
  let on = false, gone = 0, acc = 0, still = 0, walked = 0, last = null, key, ready = null;

  function show(v) {
    if (v === on) return;
    on = v;
    clearTimeout(gone);
    if (on) { el.hidden = false; el.classList.remove('is-away'); place(); map.show(); } else {
      el.classList.add('is-away');
      gone = setTimeout(() => { el.hidden = true; map.hide(); }, 420);
    }
  }
  /** under the place strip where that reaches into its corner, else beside it; and never down to the bar of the walk */
  function place() {
    if (!on) return;
    el.style.top = el.style.height = '';
    let room = Infinity;
    const a = app.placeEl?.getBoundingClientRect(), b = el.getBoundingClientRect();
    if (a?.height && a.right > b.left - 8 && a.left < b.right + 8 && a.bottom + 8 > b.top) el.style.top = `${Math.round(a.bottom + 8)}px`;
    const w = app.travel.bar.getBoundingClientRect(), c = el.getBoundingClientRect();
    if (w.height && w.left < c.right && w.right > c.left && c.bottom > w.top - 8) room = Math.round(w.top - 8 - c.top);
    if (room < Infinity) el.style.height = `${Math.max(LEAST, room)}px`;
    el.style.visibility = room < LEAST ? 'hidden' : '';          // (large letters on a phone held sideways: no room for it)
  }
  const ro = typeof ResizeObserver === 'function' && app.placeEl ? new ResizeObserver(place) : null;
  ro?.observe(app.placeEl);
  ro?.observe(app.travel.bar);

  /** the way they are on: the goal and the route; none: only with them */
  function follow(trip) {
    const k = trip ? trip.key : null;
    if (k === key) { if (trip) map.route(app.travel.routeSite()); return; }
    if (!trip) { key = null; map.roam(); return; }
    const to = trip.to, path = app.travel.routeSite();
    if (!to || !path) return;                          // (asked again: the way is not planned yet)
    key = k;
    let zone = null;
    try { zone = zoneAtSite(to[0], to[1], (to[2] || 0) + 0.4); } catch { /* a place without a name */ }
    map.stop({ X: to[0], Y: to[1], look: null, zone, name: trip.label || '' }, { walk: true });
    map.walk(path);
  }
  function look(dt) {
    const p = ctx.player?.position;
    if (!p) return;
    if (ready === null) { ready = false; app.afterSettle(() => { ready = true; }); }   // (nothing of it while the boot still compiles)
    const q = w2m(p), d = last ? Math.hypot(p.x - last[0], p.z - last[1]) : 0;
    last = [p.x, p.z];
    if (!Number.isFinite(q.X) || d > LEAP) { walked = 0; still = STAY; } else if (d > 0.08) { walked += d; still = 0; } else if ((still += dt) > STAY) walked = 0;
    const trip = app.travel.trip && app.travel.trip.way !== 'instant' ? app.travel.trip : null;
    const may = ready && app.layout.isSheet && ctx.settings.get('walkMap') && !app.tours.running && !app.menuOpen() && !app.welcomeOpen()
      && !app.showbar.active && ctx.player.mode !== 'fly' && !ctx.photo?.session;
    const go = trip ? on || trip.distance > WAY || walked > STEPS : walked > STEPS || (on && still < STAY);
    if (may && go) { follow(trip); show(true); } else { show(false); if (!trip) follow(null); }
  }

  return {
    el,
    /** for the checks */
    get state() { return { ...map.stats, on }; },
    marks: () => (on ? map.marks() : null),
    retheme() { map.retheme(); },
    relayout: place,
    tick(dt) {
      if ((acc += dt) >= BEAT) { const d = acc; acc = 0; look(d); }
      if (on) map.tick(dt);
    },
    dispose() { ro?.disconnect(); clearTimeout(gone); map.hide(); },
  };
}
