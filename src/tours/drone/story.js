// Who and what a stop is about, half second by half second, for the camera to follow. The people of the stop's event are
// asked where they will be (probe.js) and weighed: what a man does with his hands (his pose), what he holds, how near he
// is to the place the stop points at, whether the module says he is at that event. The one to follow is chosen over the
// whole stretch at once, so the view stays with a man through his work and passes to the next when the rite does.
//
//   tellStory(ctx, probe, stop, opts) -> generator; its return value is the story:
//     { kind: 'people' | 'thing' | 'place', n, step, focus, stand, tracks, lead: Int16Array(n), act: Uint8Array(n),
//       base, chest, work, head: Float64Array(3n), heading: Float64Array(n), group: { at, r, list }, radius, face }
//   A stop may help with  drone: { subject: 'pose:throw' | 'pool:name' | 'crowd' | 'thing' | 'place', side, dist, wide,
//     follow: 'pool#3' (this one man on his whole way, while he holds something: wood from the pile below to the fire) }.
import { m2w } from '../../core/units.js';
import { PT } from './probe.js';
import { samePose } from '../find.js';

const WORK = /^(throw|pour|sprinkle|slaughter|receive|semichah|kemitzah|melikah|salt|toss|lay_heavy|lay_wood|take_load|shoulder_load|scoop_shovel|cast_shovel|flay|wave|tend_lamp|sweep|stoke|blow_|play_|strike|knock|call|raise_hands|crank|windlass|lock|circle_lot|lift_mitre|kiddush|rinse|knead|wipe|prostrate|staff$)/;
const BUSY = /^(carry|lead|torch|point|hold_legs|kneel|bow|sing|eat|warm|drink|stand_hold|walk_hold)/;
const LOW = /^(prostrate|sleep|lie|sit|sit_floor|bound)/;
const REST = /^(sleep|lie|sit|sit_floor|bound)/;
const BATH = /bathing|breeches/;
const SEE = 26;         // metres round the focus in which the event's people count
const SWITCH = 2.4;     // what passing the view to another man costs, in half seconds of being the most interesting
const hyp = Math.hypot;

export const lying = (pose) => LOW.test(pose || '');

/** a point given as [X, Y, Z] amot or { el, f } → world */
export function pointOf(ctx, l) {
  if (Array.isArray(l)) return m2w(l[0], l[1], l[2] ?? 0);
  const b = l?.el ? (ctx.elOpt?.(l.el) || ctx.site?.elements?.[l.el])?.box : null;
  return b ? m2w(...[0, 1, 2].map((k) => b.min[k] + (b.max[k] - b.min[k]) * (l.f?.[k] ?? 0.5))) : null;
}
const boxOf = (ctx, id) => ctx.elOpt?.(id)?.box || null;

function weightOf(pose, prop) {
  const w = WORK.test(pose) ? 3 : BUSY.test(pose) ? 1.7 : REST.test(pose) ? 0.5 : /^(walk|run)/.test(pose) ? 1.2 : 0.7;
  return prop ? w * 1.25 : w;
}

export function* tellStory(ctx, probe, stop, { t0, speed = 1, n = 45, step = 0.5, stand, heading = 0, wasLead = null, inside = null }) { // inside(x, y, z): is that point in a door or a wall?
  const R = ctx.schedule?.runtime, ev = stop.event ? ctx.schedule?.byId?.(stop.event) : null, hint = stop.drone || {};
  const near = (e, p, r) => { for (const q of e.pools) for (const s of q.slots) if (s.want && s.placed && hyp(s.pos.x - p.x, s.pos.z - p.z) < r && Math.abs(s.pos.y - p.y) < 7) return true; return false; };
  // ---- where to look
  let focus = pointOf(ctx, hint.look || stop.look);
  const evAt = ev ? ctx.schedule.positionOf?.(ev) : null;
  // (the moon: the stop gives a point on the way to it; it stays where it is however far the camera goes)
  if (focus && stop.find?.sky) { const e = stand.clone(); e.y += 1.62; focus.sub(e).multiplyScalar(1500 / focus.length()).add(e); }
  if (!focus && evAt) { focus = evAt.clone(); focus.y += 1.2; }
  if (!focus) { focus = stand.clone(); focus.x += Math.sin(heading * Math.PI / 180) * 8; focus.z -= Math.cos(heading * Math.PI / 180) * 8; focus.y += 1.5; }
  const story = { kind: 'place', n, step, focus, stand: stand.clone(), t0, speed, radius: 3, face: null, tracks: [], hint };
  const far = hyp(focus.x - stand.x, focus.z - stand.z);
  const door = /^door:(.+)$/.exec(stop.act || '')?.[1];
  if (hint.subject === 'thing' || door) {
    const b = boxOf(ctx, door) || boxOf(ctx, stop.look?.el);
    if (b) {
      const a = m2w(...b.min), c = m2w(...b.max);
      focus = story.focus = a.clone().add(c).multiplyScalar(0.5);
      story.radius = Math.max(1, Math.min(12, 0.5 * hyp(Math.min(Math.abs(c.x - a.x), Math.abs(c.z - a.z)) < 3 ? Math.max(Math.abs(c.x - a.x), Math.abs(c.z - a.z)) : 6, c.y - a.y)));
      story.kind = 'thing';
      return story;
    }
  }
  if ((!ev && (!stop.find || stop.find.sky)) || hint.subject === 'place' || !R) { story.radius = Math.max(1.5, far * 0.22); return story; }

  // ---- whose people: the event's own module, and any other that has someone at work there
  const own = [stop.find?.in, ev?.choreo].map((id) => id && R.choreo(id)).find(Boolean) || null;
  const entries = [];
  if (own) entries.push(own);
  // (where the event's people stand, when the stop does not point: the event's place, or the stop's own `look`)
  for (const e of R.entries) if (e !== own && e.relevant && e.inited && !e.failed && e.pools.length && near(e, focus, 12)) entries.push(e);
  entries.length = Math.min(entries.length, 4);
  yield;

  // (the stop waits for what the crowd does: the crowd is the subject)
  if (/^cue:crowd/.test(stop.act || '')) { crowdsOf(ctx, entries, story); return story; }
  if (hint.subject === 'crowd') { crowdsOf(ctx, R.entries.filter((e) => e.relevant && e.inited && !e.failed), story); return story; }

  // ---- where they will be
  const reg = new Map(), tracks = story.tracks;
  const P = new Float64Array(PT);
  for (let k = 0; k < n; k++) {
    const t = (t0 + (k * step * speed) / 60 + 1440) % 1440;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      // (the others' people are asked at every second step and stand still between: they matter less)
      if (i && k % 2 && n > 1) continue;
      probe.read(e, t, (s, q, real) => {
        if (hyp(s.pos.x - focus.x, s.pos.z - focus.z) > SEE + 14 || Math.abs(s.pos.y - focus.y) > 14) return;
        // (a man at the bath is not followed)
        if (BATH.test(s.actor?.role || s.pool.spec?.role || '')) return;
        const key = e.id + '/' + q;
        let tr = reg.get(key);
        if (!tr) {
          reg.set(key, tr = { key, e, own: e === own, slot: s, animal: !!s.pool.spec?.animal, pool: s.pool.name, at: new Float64Array(n * PT), on: new Uint8Array(n), pose: new Array(n).fill(''), prop: new Array(n).fill(null), I: new Float64Array(n), ev: 1 });
          tracks.push(tr);
        }
        probe.points(s, real, P);
        tr.at.set(P, k * PT);
        tr.on[k] = 1; tr.pose[k] = s._pose || 'stand'; tr.prop[k] = s._prop || (s._p2 ? 'x' : null);
        if (i && k + 1 < n) { tr.at.set(P, (k + 1) * PT); tr.on[k + 1] = 1; tr.pose[k + 1] = tr.pose[k]; tr.prop[k + 1] = tr.prop[k]; }
      });
      yield;
    }
  }
  if (!tracks.length) { crowdsOf(ctx, entries, story); return story; }

  // ---- how much each is worth watching
  const actPose = /^pose:(.+)$/.exec(stop.act || '')?.[1] || null, doesAct = (p) => samePose(p, actPose) || p === `${actPose}_x`, want = /^(pose|pool):(.+)$/.exec(hint.subject || '');
  let known = 0; // how many the module puts at this very event
  for (const tr of tracks) {
    // is he at this very event? (the module's own account of its people, as Inspect reads it)
    tr.match = 1;
    const fn = tr.e.mod.describe;
    if (typeof fn === 'function' && ev && tr.own) {
      const spec = tr.slot.pool.spec || {};
      const s = tr.slot;
      try {
        const d = fn(ctx, tr.e.state, { kind: spec.animal ? 'animal' : 'person', poolName: tr.pool, index: s.index, slot: s, role: spec.animal ? undefined : s.actor?.role || spec.role, animal: spec.animal || undefined }, ctx.time.t, tr.e.sim);
        if (d?.eventId) { tr.match = d.eventId === ev.id ? 1.5 : 0.6; if (d.eventId === ev.id) known++; }
      } catch { /* the module does not say */ }
    }
  }
  for (const tr of tracks) {
    // (a chamber's men, once they are known, are not passed over for those who walk by outside)
    const match = tr.match < 1 && known ? 0.15 : tr.match;
    let acts = false;
    if (actPose) for (let k = 0; k < n; k++) if (tr.on[k] && doesAct(tr.pose[k])) { acts = true; break; }
    let hidden = null;
    for (let k = 0; k < n; k++) {
      if (!tr.on[k]) continue;
      const o = k * PT, d = hyp(tr.at[o] - focus.x, tr.at[o + 2] - focus.z, (tr.at[o + 1] + 1.2 - focus.y) * 1.5);
      let w = weightOf(tr.pose[k], tr.prop[k]) * match * (tr.own ? 1 : 0.45) * (0.05 + Math.exp(-((d / 9) ** 2)));
      if (tr.animal) w *= 0.3; // (the man who tends it shows both)
      if (acts) w *= doesAct(tr.pose[k]) ? 3 : 1.7;
      if (want && (want[1] === 'pose' ? tr.pose[k] === want[2] : tr.pool === want[2])) w *= 5;
      if (hint.follow === `${tr.pool}#${tr.slot.index}` && (tr.prop[k] || WORK.test(tr.pose[k]))) w = 30;
      if (wasLead === tr.key && k < 6) w *= 1.5;
      // (whoever waits within a door leaf cannot be shown)
      if (inside && w > 0.4) { if (!(k % 2) || hidden === null) hidden = inside(tr.at[o + 3], tr.at[o + 4], tr.at[o + 5]); if (hidden) w *= 0.1; }
      tr.I[k] = w;
    }
    yield;
  }
  // (only somebody far off who has nothing to do with it: the place itself)
  if (!tracks.some((tr) => tr.I.some((x) => x > 0.2))) { story.tracks = []; crowdsOf(ctx, entries, story); return story; }
  // (the event's own people are a crowd there, and no single man of theirs: not somebody else's man in the next room)
  if (!want && own && !tracks.some((tr) => tr.own && tr.I.some((x) => x > 0.2)) && own.crowds.some((c) => c.want && c.pos && hyp(c.pos.x - story.focus.x, c.pos.z - story.focus.z) < 16)) { story.tracks = []; crowdsOf(ctx, [own], story); return story; }
  choose(story);
  gather(story);
  if (!story.any) crowdsOf(ctx, entries, story);
  return story;
}

/** the one to follow at each step: the best way through the whole stretch, a change of man costing SWITCH */
function choose(S) {
  const { n } = S;
  // (the thirty best at any moment are enough)
  const T = S.tracks.map((tr, i) => [Math.max(...tr.I), i]).sort((a, b) => b[0] - a[0]).slice(0, 30).map((x) => x[1]);
  const m = T.length, cost = new Float64Array(m), next = new Float64Array(m), from = new Int16Array(n * m);
  S.lead = new Int16Array(n).fill(-1);
  for (let k = 0; k < n; k++) {
    let top = 1e-9, bi = 0;
    for (let j = 0; j < m; j++) { top = Math.max(top, S.tracks[T[j]].I[k]); if (cost[j] < cost[bi]) bi = j; }
    for (let j = 0; j < m; j++) {
      const stay = cost[j], move = cost[bi] + SWITCH;
      from[k * m + j] = stay <= move ? j : bi;
      next[j] = Math.min(stay, move) + 1 - S.tracks[T[j]].I[k] / top + (S.tracks[T[j]].on[k] ? 0 : 1.5);
    }
    cost.set(next);
  }
  let j = 0;
  for (let q = 1; q < m; q++) if (cost[q] < cost[j]) j = q;
  for (let k = n - 1; k >= 0; k--) { const tr = S.tracks[T[j]]; S.lead[k] = tr.on[k] ? T[j] : -1; j = from[k * m + j]; }
  // (a gap: the man is not there yet, or gone: the nearest moment he is)
  S.any = S.lead.some((x) => x >= 0);
  for (let k = 1; k < n; k++) if (S.lead[k] < 0) S.lead[k] = S.lead[k - 1];
  for (let k = n - 2; k >= 0; k--) if (S.lead[k] < 0) S.lead[k] = S.lead[k + 1];
}

/** the lead's points and the people round him, step by step */
function gather(S) {
  const { n } = S;
  S.kind = 'people';
  S.head = new Float64Array(3 * n); S.work = new Float64Array(3 * n); S.chest = new Float64Array(3 * n); S.group = new Float64Array(4 * n);
  S.heading = new Float64Array(n); S.act = new Uint8Array(n); S.low = new Uint8Array(n); S.mates = new Array(n);
  if (!S.any) return;
  for (let k = 0; k < n; k++) {
    const tr = S.tracks[S.lead[k]];
    let q = k;
    if (!tr.on[k]) { for (let d = 1; d < n; d++) { if (tr.on[k - d]) { q = k - d; break; } if (tr.on[k + d]) { q = k + d; break; } } }
    const A = tr.at, o = q * PT, i = 3 * k, H = A[o + 13];
    S.heading[k] = A[o + 12];
    for (let c = 0; c < 3; c++) {
      S.head[i + c] = A[o + 3 + c];
      S.work[i + c] = (A[o + 6 + c] + A[o + 9 + c]) / 2;
      S.chest[i + c] = c === 1 ? Math.min(A[o + 1] + 0.72 * H, A[o + 4]) : (A[o + c] + A[o + 3 + c]) / 2;
    }
    if (!tr.animal && Math.max(A[o + 7], A[o + 10]) > Math.min(A[o + 7], A[o + 10]) + 0.35) { const u = A[o + 7] > A[o + 10] ? 6 : 9; for (let c = 0; c < 3; c++) S.work[i + c] = A[o + u + c]; }
    S.act[k] = WORK.test(tr.pose[q]) ? 1 : 0;
    S.low[k] = LOW.test(tr.pose[q]) ? 1 : 0;
    // those who do the same beside him: a row of men blessing, the singers, a circle at the lot
    let x = A[o], y = A[o + 1], z = A[o + 2], m = 1;
    const lw = tr.I[q] || 1, mates = [];
    for (let j = 0; j < S.tracks.length; j++) {
      const t = S.tracks[j];
      if (t === tr || !t.on[k] || t.I[k] < 0.55 * lw) continue;
      const p = k * PT, d = hyp(t.at[p] - A[o], t.at[p + 2] - A[o + 2]);
      if (d > 9 || Math.abs(t.at[p + 1] - A[o + 1]) > 3) continue;
      if (d > 3.2 && t.pose[k] !== tr.pose[q]) continue;
      mates.push(j); x += t.at[p]; y += t.at[p + 1]; z += t.at[p + 2]; m++;
    }
    x /= m; y /= m; z /= m;
    let r = hyp(A[o] - x, A[o + 2] - z);
    for (const j of mates) r = Math.max(r, hyp(S.tracks[j].at[k * PT] - x, S.tracks[j].at[k * PT + 2] - z));
    S.group[4 * k] = x; S.group[4 * k + 1] = y + (S.low[k] ? 0.5 : 1.15); S.group[4 * k + 2] = z; S.group[4 * k + 3] = r + 0.5;
    S.mates[k] = mates;
  }
}

/** no single men there: a crowd, or the place itself */
function crowdsOf(ctx, entries, S) {
  let best = null, bd = 25;
  for (const e of entries) for (const c of e.crowds) { if (!c.want || !c.pos) continue; const d = hyp(c.pos.x - S.focus.x, c.pos.z - S.focus.z); if (d < bd) { bd = d; best = c; } }
  S.kind = 'thing';
  const far = hyp(S.focus.x - S.stand.x, S.focus.z - S.stand.z);
  S.radius = Math.max(1.5, Math.min(8, far * 0.35));
  if (!best) return;
  S.focus = best.pos.clone(); S.focus.y += 1.2;
  const r = best.spec?.region;
  S.radius = r?.min ? Math.min(7, 0.24 * hyp(r.max[0] - r.min[0], r.max[1] - r.min[1]) + 0.8) : 4;
}
