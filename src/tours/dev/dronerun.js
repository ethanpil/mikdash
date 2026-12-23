// (in the page, for dronecheck.mjs) flies the drone at one stop with a clock of its own, without drawing but for a few
// pictures, and measures the flight: is the one it follows seen, does it keep off walls and people, how fast it goes.
import { m2w } from '/src/core/units.js';
import { createDrone } from '/src/tours/drone.js';
import { settle } from '/src/tours/find.js';
import { daysFor } from '/src/tours/days.js';
import { PT } from '/src/tours/drone/probe.js';

const hyp = Math.hypot, DEG = Math.PI / 180;
let drone = null, ts = 0;
const app = { ctx: null, layout: { free: { l: 0, r: 0, t: 0, b: 0 } }, still: false, reducedMotion: () => app.still };

export async function fly(ctx, { stop, day, from, secs = 22, fps = 12, shots = [], free = null, still = false, zoom = 1 }) {
  const T = ctx.time, E = ctx.engine, P = ctx.player;
  ctx.renderer.setAnimationLoop(null);
  app.ctx = ctx; app.still = still; app.layout.free = free || { l: 0, r: 0, t: 0, b: 0 };
  if (!drone) { drone = createDrone(app); ts = performance.now() + 1e5; }
  drone.stop();
  if (day) { const d = daysFor(from || T.dateString, day, [])?.date; if (d && d !== T.dateString) T.setDate(d); }
  T.pause(false); T.setSpeed(globalThis.__speed || 1);
  const st = settle(ctx, stop), t0 = T.resolve(st.t);
  T.set(t0);
  E.drawing = false;
  const tick = (dt) => { ts += dt * 1000; E.tick(ts); };
  P.setMode('walk');
  const ev = st.event ? ctx.schedule.byId(st.event) : null;
  tick(0.001); tick(0.001);
  const view = st.at ? { at: st.at } : ev ? { at: ctx.schedule.viewOf?.(ev)?.at || ev.view?.at } : null;
  if (view?.at) P.teleport(view);
  if (st.heading != null) P.setLook(st.heading, 0);
  T.pause(true);
  for (let i = 0; i < 3; i++) tick(0.02);
  T.pause(false); T.set(t0);
  tick(0.001);
  drone.zoom = zoom;
  const ready = drone.start(stop, st, { veiled: true });
  let wait = 0;
  T.pause(true);
  T.pause(false);
  while (!drone.debug.cur && drone.debug.job && wait < 400) { tick(1e-4); wait++; if (!(wait % 40)) await new Promise((r) => { setTimeout(r, 0); }); }
  void ready;
  const D = drone.debug, S0 = D.cur?.story, out = { t0: T.format(t0), date: T.dateString, kind: S0?.kind, lead: [], n: 0, seen: 0, head: 0, hand: 0, frame: 0, inside: 0, gap: 9, body: 9, v: 0, w: 0, cuts: 0, shots: [], waits: wait, why: [] };
  const cam = ctx.camera, pts = new Float64Array(PT), last = { x: 0, y: 0, z: 0, q: cam.quaternion.clone(), has: false };
  const N = Math.round(secs * fps), at = new Set(shots.map((x) => Math.round(x * fps)));
  let lead = null;
  for (let i = 0; i <= N; i++) {
    if (at.has(i)) {
      E.drawing = true;
      tick(1 / fps);
      E.drawing = false;
      const png = await globalThis.__snap();
      out.shots.push({ s: i / fps, png });
    } else tick(1 / fps);
    if (!(i % 24)) await new Promise((r) => { setTimeout(r, 0); });
    const C = D.cur;
    if (!C) continue;
    const S = C.story, k = Math.max(0, Math.min(S.n - 1, Math.round(D.s / S.step))), p = cam.position;
    // the flight itself
    const dt = 1 / fps, j = Math.min(C.plan.m - 1, Math.floor(D.s / C.plan.dt)), cut = C.plan.cut[j] || C.plan.cut[Math.max(0, j - 1)] || C.plan.cut[Math.min(C.plan.m - 1, j + 1)] || (last.C && last.C !== C); // (a new plan may begin with a cut)
    last.C = C;
    if (last.has) {
      const v = hyp(p.x - last.x, p.y - last.y, p.z - last.z) / dt, a = 2 * Math.acos(Math.min(1, Math.abs(cam.quaternion.dot(last.q)))) / DEG / dt;
      if (cut && (v > 12 || a > 90)) out.cuts++; else { if (v > out.v) { out.v = v; out.vAt = i / fps; } if (a > out.w) { out.w = a; out.wAt = i / fps; } }
    }
    last.x = p.x; last.y = p.y; last.z = p.z; last.q.copy(cam.quaternion); last.has = true;
    if (globalThis.__trace && i / fps >= __trace[0] && i / fps <= __trace[1]) { const q = 3 * j, r = 3 * k, f = (A, o) => [A[o], A[o + 1], A[o + 2]].map((x) => x.toFixed(2)).join(','); (out.trace ||= []).push(`${(i / fps).toFixed(2)} s ${D.s.toFixed(2)} j ${j}${C.plan.cut[j] ? 'C' : ''} cam ${p.toArray().map((x) => x.toFixed(2)).join(',')} plan ${f(C.plan.pos, q)} aim ${f(C.plan.aim, q)} ${S.lead ? `lead ${S.tracks[S.lead[k]]?.key} chest ${f(S.chest, r)} acts ${S.act[k]}` : ''}`); }
    const g = D.sight.gap(p.x, p.y, p.z);
    out.gap = Math.min(out.gap, g);
    if (ctx.physics.insideAt(p.x, p.y, p.z) || g < 0.05) { out.inside++; out.insideAt ??= i / fps; }
    out.n++;
    const see = (x, y, z, self) => {
      if (!D.sight.clear(p.x, p.y, p.z, x, y, z, 0.15)) return 'wall';
      const dx = x - p.x, dy = y - p.y, dz = z - p.z, L2 = dx * dx + dz * dz || 1e-9;
      for (const e of ctx.schedule.runtime.entries) {
        if (!e.relevant) continue;
        for (const pool of e.pools) for (const q of pool.slots) {
          if (!q.want || q === self || !q.placed) continue;
          const u = ((q.pos.x - p.x) * dx + (q.pos.z - p.z) * dz) / L2;
          if (u <= 0.02 || u >= 0.97 || (p.x + dx * u - q.pos.x) ** 2 + (p.z + dz * u - q.pos.z) ** 2 > 0.0484) continue;
          const hh = p.y + dy * u - q.pos.y;
          if (hh > 0 && hh < (pool.spec?.animal ? Math.min(1.1, 0.8 * (q.actor?.height || 0.9)) : /^(sleep|lie|prostrate|sit|bow)/.test(q._pose || '') ? 0.7 : 1.68)) return 'body';
        }
      }
      return '';
    };
    for (const e of ctx.schedule.runtime.entries) if (e.relevant) for (const pool of e.pools) for (const q of pool.slots) if (q.want && q.placed) { const hh = Math.max(0, q.pos.y - p.y, p.y - q.pos.y - 1.75), d = hyp(q.pos.x - p.x, q.pos.z - p.z, hh); if (d < out.body) out.body = d; }
    const inFrame = (x, y, z) => { const v = p.clone().set(x, y, z).project(cam), F = app.layout.free; return v.z < 1 && v.x > -1 + (2 * F.l) / innerWidth - 0.02 && v.x < 1 - (2 * F.r) / innerWidth + 0.02 && v.y > -1 + (2 * F.b) / innerHeight - 0.02 && v.y < 1 - (2 * F.t) / innerHeight + 0.02; };
    if (S.kind === 'people') {
      const tr = S.tracks[S.lead[k]], sl = tr?.slot;
      if (tr && tr.key !== lead) { lead = tr.key; out.lead.push(`${(i / fps).toFixed(1)}s ${tr.pool}#${sl.index}:${tr.pose[k]}`); }
      if (!sl?.want) { out.n--; continue; }
      D.probe.points(sl, sl.actor, pts);
      const a = see(pts[3], pts[4], pts[5], sl), r = see(pts[6], pts[7], pts[8], sl), l = see(pts[9], pts[10], pts[11], sl), b = r && l ? r : '';
      const f = inFrame(pts[3], pts[4], pts[5]);
      if (!a) out.head++; if (!b) out.hand++; if (f) out.frame++;
      if (!a && !b && f) out.seen++; else out.why.push(`${(i / fps).toFixed(1)}${a ? `h:${a}` : ''}${b ? `m:${b}` : ''}${f ? '' : 'out'}`);
    } else {
      const F = S.focus, a = D.sight.clear(p.x, p.y, p.z, F.x, F.y, F.z, Math.max(0.6, S.radius * 0.5)), f = inFrame(F.x, F.y, F.z);
      if (a) { out.head++; out.hand++; } if (f) out.frame++;
      if (a && f) out.seen++; else out.why.push(`${(i / fps).toFixed(1)}${a ? '' : 'hid'}${f ? '' : 'out'}`);
    }
  }
  out.stats = { ...D.stats };
  D.stats.sliceMax = 0; D.stats.sliceFly = 0; D.stats.ms = 0; D.stats.plans = 0;
  // whom it could have followed: the best of each pool
  const by = new Map();
  for (const t of S0?.tracks || []) { let m = 0, k = 0; t.I.forEach((v, i) => { if (v > m) { m = v; k = i; } }); const o = by.get(t.pool); if (!o || o.m < m) by.set(t.pool, { m, s: `${t.pool}#${t.slot.index} ${t.pose[k]} ${m.toFixed(2)}${t.match > 1 ? '!' : t.match < 1 ? '-' : ''}` }); }
  out.who = [...by.values()].sort((a, b) => b.m - a.m).slice(0, 9).map((x) => x.s);
  drone.stop();
  P.setMode('walk');
  E.drawing = true;
  return out;
}
export const debug = () => drone?.debug;
void m2w;
