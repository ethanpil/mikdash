// The moment of a stop whose action falls at another minute on every date. The people's own offerings are planned from
// the date (sim/choreo/g5/plan.js), so no fixed `t` can arrive just before a leaning of hands or a handful of flour.
// Such a stop says what to wait for:
//   find: { in: 'private-offerings', pose: 'semichah', type?: 'olah'|[…], species?: 'lamb', lead?: seconds before it (6),
//           near?: [X, Y, amot], up?: amot above the feet to look at (2) }
// and settle() gives it the exact `t` (that many seconds before the first such pose at or after the stop's own `t`) and
// `look` at the place. The rites of the afternoon run in plain minutes from the start of their event, while a seasonal
// hour is 47 minutes in winter and 71 in summer, so "d8.555" meets the throwing of the blood on one date only. There:
//   find: { event: 'tamid-afternoon', min: 3.13, lead?: 6 }     → t = the event's start + min minutes − lead seconds
//   (of: 0.04 adds that share of the event's length, for a scene that is stretched to its window)
// The morning lamb, the afternoon's and the lifting of the ashes keep one script per man (g2, g3): `who` names him,
//   find: { in: 'tamid-morning', who: 'receiver', pose: 'throw' }
// and the plan's own numbers stay right when the choreography is corrected.
// Where the man stands changes with the date, or his place is known from the plan alone, the visitor's own place follows him:
//   view: [60, 7]     → `at` 7 amot from him, 60° clockwise from where he faces (0: before him, 90: at his right hand), `look` at
//   his hands; dev/tourcheck.mjs checks that nothing stands between
// A module that plans captions but no open tracks (g4's chambers) is asked for one of those by the start of its key:
//   find: { in: 'chambers-daily', cue: 'naz-hair', lead?: 20, maybe?: true (on some dates there is none) }
// or for a moment of a list in its plan (the buyers of the libations):
//   find: { in: 'chambers-daily', moment: 'sealsDay.buyers.pay', lead: 4 }
//   (of: 'woman' takes only the entries that have this; legs: 'mourners' finds the place in the walks of that list)
// The moon stands elsewhere every month:   find: { sky: 'moon' }     → `look` towards it at the stop's own hour;
//   wait: 18, high: 8 lets the sky darken up to 18 minutes more while the moon keeps 8° of height
// The stop's own `t` is right for the first of November (dev/tourcheck.mjs) and is used when nothing is found.
import { moonPosition } from '../time/astro.js';
import { localMidnightUTC } from '../time/zmanim.js';

/** the scripts of a plan (one per man: { t0, name, steps }), as tracks of poses; read once per plan */
const read = new WeakMap();
function scripts(P) {
  if (!P || typeof P !== 'object') return [];
  let L = read.get(P);
  if (L) return L;
  read.set(P, (L = []));
  const seen = new Set();
  (function walk(o, depth) {
    if (!o || typeof o !== 'object' || depth > 4 || seen.has(o)) return;
    seen.add(o);
    if (Number.isFinite(o.t0) && Array.isArray(o.steps)) {
      L.push({ name: o.name, segs: o.steps.filter((s) => s.pose && s.pos).map((s) => ({ t0: o.t0 + s.u0, t1: o.t0 + s.u1, pose: s.pose, X: s.pos[0], Y: s.pos[1], Z: s.pos[2], h: s.h })) });
      return;
    }
    if (Array.isArray(o) && typeof o[0] === 'number') return;
    for (const k in o) if (k !== 'ctx' && k !== 'G') walk(o[k], depth + 1);
  }(P, 0));
  return L;
}

/** the pose asked for, or the same act at the height of another beast (semichah_ram, slaughter_low, hold_legs_lamb) */
export const samePose = (pose, what) => pose === what || /^(semichah|slaughter|hold_legs)$/.test(what) && !!pose?.startsWith(`${what}_`);

const list = (x) => (x == null ? null : Array.isArray(x) ? x : [x]);

/** the first planned pose that a find asks for at or after minute t → { t0, t1, at: [X, Y, Z] } | null */
export function nextPose(ctx, f, t) {
  let P = null;
  try { P = ctx.schedule?.runtime?.planOf?.(f.in); } catch { P = null; }
  if (f.cue) {
    // (g4 writes a cue as { at: minute, pos }, the night's plan (g1) as { t: minute, at: place })
    const min = (c) => (Number.isFinite(c.t) ? c.t : c.at);
    const q = (P?.cues || []).filter((c) => String(c.key).startsWith(f.cue) && min(c) >= t).sort((a, b) => min(a) - min(b))[0];
    return q ? { t0: min(q), t1: min(q), at: q.pos || (Array.isArray(q.at) ? q.at : null) } : null;
  }
  if (f.moment) {
    const keys = f.moment.split('.'), k = keys.pop();
    const e = (keys.reduce((o, x) => o?.[x], P) || []).filter((x) => (!f.of || x[f.of]) && x[k] >= t).sort((p, q) => p[k] - q[k])[0];
    if (!e) return null;
    // (where he stands then: the standing leg of one of the walks in `legs` that begins at this moment)
    const g = f.legs && (P[f.legs] || []).flatMap((m) => m.it.legs.filter((l) => l.pose && Math.abs(m.t0 + l.t0 - e[k]) < 1e-3))[0];
    return { t0: e[k], t1: e[k], at: g ? [g.X, g.Y, g.Z] : null, h: g?.h };
  }
  const tracks = P?.tracks || P?.sets?.flatMap((s) => s.tracks || []) || scripts(P);
  const poses = list(f.pose), types = list(f.type), kinds = list(f.species);
  let best = null;
  for (const tr of tracks) {
    if (tr.slot === -1 && P.tracks) continue; // (no figure is free for it: nobody is seen doing it)
    if (f.who && !String(tr.name ?? tr.role).startsWith(f.who)) continue;
    if (types && !types.includes(tr.inst?.type)) continue;
    if (kinds && !kinds.includes(tr.inst?.species)) continue;
    for (const s of tr.segs || []) {
      if (s.t0 < t || (best && s.t0 >= best.t0)) continue;
      if (!poses.some((p) => samePose(s.pose, p)) || s.X === undefined) continue;
      if (f.near && Math.hypot(s.X - f.near[0], s.Y - f.near[1]) > f.near[2]) continue;
      best = { t0: s.t0, t1: s.t1, at: [s.X, s.Y, s.Z], h: s.h, type: tr.inst?.type, species: tr.inst?.species };
    }
  }
  return best;
}

/** the stop as it is on the date that ctx.time shows (call it after the date is set) */
export function settle(ctx, stop) {
  // a new date's plans (who comes, with what, when) are made in slices between frames: finish them now, under the veil,
  // or the courts are empty for the first seconds and there is nothing to find
  ctx.schedule?.runtime?.plans?.flush?.();
  const f = stop?.find;
  if (!f) return stop;
  const lead = (f.lead ?? 6) / 60;
  if (f.event) {
    const e = ctx.schedule?.byId?.(f.event);
    if (!Number.isFinite(e?.t0)) return stop;
    const m = e.t0 + f.min + (f.of || 0) * (((e.t1 - e.t0) % 1440 + 1440) % 1440);
    return { ...stop, t: m - lead, found: { t0: m } };
  }
  let t = ctx.time.resolve(stop.t);
  if (f.sky === 'moon') {
    const T = ctx.time, moon = (x) => moonPosition(localMidnightUTC(T.date, T.geo.tzMinutes) + x * 60000, T.geo.lat, T.geo.lon);
    for (let k = 0; k < (f.wait || 0) && moon(t + 1).altitude >= (f.high ?? 8); k++) t++;
    const m = moon(t), z = m.azimuth * Math.PI / 180, [x, y, h] = stop.at;
    return { ...stop, t, look: [x + 300 * Math.sin(z), y + 300 * Math.cos(z), h + 3 + 300 * Math.tan(m.altitude * Math.PI / 180)], found: { t0: t } };
  }
  const m = nextPose(ctx, f, t + lead);
  if (!m) return stop;
  if (f.view && m.at && Number.isFinite(m.h)) {
    const [turn, far] = f.view, a = (m.h + turn) * Math.PI / 180, b = m.h * Math.PI / 180, [x, y, z] = m.at;
    return { ...stop, t: m.t0 - lead, at: [x + far * Math.sin(a), y + far * Math.cos(a), z], look: [x + 0.7 * Math.sin(b), y + 0.7 * Math.cos(b), z + (f.up ?? 2.3)], found: m };
  }
  return { ...stop, t: m.t0 - lead, look: stop.look || (m.at && [m.at[0], m.at[1], m.at[2] + (f.up ?? 2)]), found: m };
}
