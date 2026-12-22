// The moment of a stop whose action falls at another minute on every date. The people's own offerings are planned from
// the date (sim/choreo/g5/plan.js), so no fixed `t` can arrive just before a leaning of hands or a handful of flour.
// Such a stop says what to wait for:
//   find: { in: 'private-offerings', pose: 'semichah', type?: 'olah'|[…], species?: 'lamb', lead?: seconds before it (6),
//           near?: [X, Y, amot], up?: amot above the feet to look at (2) }
// and settle() gives it the exact `t` (that many seconds before the first such pose at or after the stop's own `t`) and
// `look` at the place. The rites of the afternoon run in plain minutes from the start of their event, while a seasonal
// hour is 47 minutes in winter and 71 in summer, so "d8.555" meets the throwing of the blood on one date only. There:
//   find: { event: 'tamid-afternoon', min: 3.13, lead?: 6 }     → t = the event's start + min minutes − lead seconds
// A module that plans captions but no open tracks (g4's chambers) is asked for one of those by the start of its key:
//   find: { in: 'chambers-daily', cue: 'naz-hair', lead?: 20 }
// The stop's own `t` is right for the first of November (dev/tourcheck.mjs) and is used when nothing is found.
const list = (x) => (x == null ? null : Array.isArray(x) ? x : [x]);

/** the first planned pose that a find asks for at or after minute t → { t0, t1, at: [X, Y, Z] } | null */
export function nextPose(ctx, f, t) {
  let P = null;
  try { P = ctx.schedule?.runtime?.planOf?.(f.in); } catch { P = null; }
  if (f.cue) {
    const q = (P?.cues || []).filter((c) => String(c.key).startsWith(f.cue) && c.at >= t).sort((a, b) => a.at - b.at)[0];
    return q ? { t0: q.at, t1: q.at, at: q.pos || null } : null;
  }
  const tracks = P?.tracks || P?.sets?.flatMap((s) => s.tracks || []) || [];
  const poses = list(f.pose), types = list(f.type), kinds = list(f.species);
  let best = null;
  for (const tr of tracks) {
    if (tr.slot === -1 && P.tracks) continue; // (no figure is free for it: nobody is seen doing it)
    if (types && !types.includes(tr.inst?.type)) continue;
    if (kinds && !kinds.includes(tr.inst?.species)) continue;
    for (const s of tr.segs || []) {
      if (s.t0 < t || (best && s.t0 >= best.t0)) continue;
      if (!poses.includes(s.pose) || s.X === undefined) continue;
      if (f.near && Math.hypot(s.X - f.near[0], s.Y - f.near[1]) > f.near[2]) continue;
      best = { t0: s.t0, t1: s.t1, at: [s.X, s.Y, s.Z], type: tr.inst?.type, species: tr.inst?.species };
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
    return Number.isFinite(e?.t0) ? { ...stop, t: e.t0 + f.min - lead, found: { t0: e.t0 + f.min } } : stop;
  }
  const t = ctx.time.resolve(stop.t), m = nextPose(ctx, f, t + lead);
  if (!m) return stop;
  return { ...stop, t: m.t0 - lead, look: stop.look || (m.at && [m.at[0], m.at[1], m.at[2] + (f.up ?? 2)]), found: m };
}
