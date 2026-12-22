// Do a man's feet carry him? The whole day in short bursts of frames (node-sim.mjs), each man who moves or turns put
// through the figures' own footwork (footwork.js, as system.js does), and the drift of the foot he stands on measured.
//   node src/people/dev/feet-check.mjs [--date 2026-12-22] [--from 0 --to 1440 --every 0.5] [--raw] (raw: without footwork.js)
import { Object3D } from 'three';
import { openSim } from './node-sim.mjs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; }, RAW = process.argv.includes('--raw'), WHO = arg('who', '');
const S = await openSim({ date: arg('date', '2026-12-22') });
const FW = await S.load('/src/people/footwork.js'), { PoseBuilder, LocalPose, blendPose } = await S.load('/src/people/pose.js'), { ARCHETYPES } = await S.load('/src/people/roles.js'), { getRig } = await S.load('/src/people/rig.js');
const FPS = 30, N = 14, SKIP = 4, SLIDE = 0.12, t0 = Date.now();
const men = new Map(), out = {};
let moving = 0, slid = 0, hard = 0, worst = 0;
for (let t = +arg('from', 0); t < +arg('to', 1440); t += +arg('every', 0.5)) {
  men.clear();
  for (let k = 0; k < N; k++) {
    S.at(t + k / FPS / 60);
    for (const f of S.figures()) {
      if (!f.arch || !ARCHETYPES[f.arch] || !f.C?.fn) continue;
      const id = `${f.owner}|${f.pool}|${f.i}`;
      let m = men.get(id);
      if (!m) { if (k) continue; men.set(id, (m = { a: { object3D: new Object3D(), scale: f.scale || 1 }, x: f.x, z: f.z, h: f.h, F: null })); }
      const o = m.a.object3D, d = Math.hypot(f.x - m.x, f.z - m.z), turn = Math.abs(((f.h - m.h + 540) % 360) - 180);
      if (d > 0.45) { m.gone = true; continue; }     // put elsewhere (he comes into the day there)
      if (m.gone) continue;
      o.position.set(f.x, f.y, f.z);
      // system.js: he turns at most so fast in plain sight
      const want = (-f.h * Math.PI) / 180, was = m.yaw ?? want, e = Math.atan2(Math.sin(want - was), Math.cos(want - was)), cap = (300 * Math.PI) / 180 / FPS;
      m.yaw = RAW ? want : was + Math.max(-cap, Math.min(cap, e)); o.rotation.y = m.yaw;
      const active = d > 1e-4 || turn > 0.05 || m.a._fw?.on || m.a.fade > 0 || (m.clip && m.clip !== f.clip); m.x = f.x; m.z = f.z; m.h = f.h;
      const loco = !!f.C.stride, run = f.clip.startsWith('run'), rig = getRig(ARCHETYPES[f.arch].rig), P = (rig._P ||= new PoseBuilder(rig));
      let ph = Number.isNaN(f.phase) ? 0.2 : f.phase;
      if (!RAW && loco) ph = FW.stridePhase(m.a, f.C.name ? f.C : Object.assign(f.C, { name: f.clip }), ph, f.stride, 1 / FPS);
      if (m.clip && m.clip !== f.clip) { m.a.fade = 1; m.pc = m.C; m.pp = m.ph; } else if (m.a.fade > 0) m.a.fade = Math.max(0, m.a.fade - 1 / FPS / 0.4);
      m.clip = f.clip; m.C = f.C; m.ph = ph;
      const step = !RAW && FW.watchFeet(m.a, loco, run, 1 / FPS);
      if (!active && !step) { m.F = null; continue; }
      // the change from one pose to the next is blended (system.js _crossfade), his feet as the blend has them
      P.reset(); f.C.fn(P, rig, ph);
      if (m.a.fade > 0) { const n = rig.n, [cur, was, bl] = (rig._LP ||= [0, 0, 0].map(() => new LocalPose(n))); cur.copy(P.lp); P.reset(); m.pc.fn(P, rig, m.pp); was.copy(P.lp); const x = m.a.fade; blendPose(bl, cur, was, x * x * (3 - 2 * x)); P.reset(); P.lp.copy(bl); P.touch?.(); }
      if (step) FW.placeFeet(m.a, P, rig, loco, 1 / FPS, ph);
      const c = Math.cos(o.rotation.y), s = Math.sin(o.rotation.y), sc = m.a.scale, F = [];
      for (const b of ['foot_l', 'foot_r', 'toe_l', 'toe_r']) { const w = P.world(rig.index[b]), v = w.p || P._wp[rig.index[b]]; F.push([o.position.x + (c * v.x + s * v.z) * sc, v.y * sc, o.position.z + (-s * v.x + c * v.z) * sc]); }
      if (m.F && k >= SKIP) {
        moving++;
        const both = [0, 1, 2, 3].map((q) => Math.hypot(F[q][0] - m.F[q][0], F[q][2] - m.F[q][2]) * FPS), low = Math.min(F[0][1], F[1][1]), lowT = Math.min(F[2][1], F[3][1]);
        // the foot he stands on: the one that keeps its place, of those on the floor (his heel, or the ball once the heel is up)
        const v = Math.min(...[0, 1, 2, 3].filter((q) => F[q][1] < (q < 2 ? low : lowT) + (step ? 0.1 : 0.03)).map((q) => both[q]));
        if (WHO && `${f.pool}|${f.i}` === WHO) console.log(k, f.clip, ph.toFixed(2), 'drift', both.map((x) => x.toFixed(2)).join(' '), 'high', F.map((x) => x[1].toFixed(3)).join(' '), 'fade', m.a.fade?.toFixed(2), m.a._fw && ['on', 'held', 'sk', 'r'].map((n) => `${n} ${typeof m.a._fw[n] === 'number' ? m.a._fw[n].toFixed(2) : m.a._fw[n]}`).join(' '));
        const kn = /kneel|prostrate|bathe|sit|lie|sleep/.test(f.clip);
        if (!run && !kn && v > SLIDE) { slid++; if (v > 0.3) hard++; worst = Math.max(worst, v); const K = `${f.owner}|${f.pool}|${f.clip}`, o2 = (out[K] ||= { n: 0, max: 0 }); o2.n++; if (v > o2.max) { o2.max = +v.toFixed(2); o2.t = +(t + k / FPS / 60).toFixed(4); o2.i = f.i; o2.at = [f.X, f.Y, f.Z].map((x) => +x.toFixed(1)).join(','); } }
      }
      m.F = F;
    }
  }
}
console.log(`${arg('date', '2026-12-22')}${RAW ? ' (raw)' : ''}: ${moving} frames of men who move, the bearing foot drifts more than ${SLIDE} m/s in ${slid} (${((100 * slid) / moving).toFixed(2)} %), over 0.3 m/s in ${hard}, worst ${worst.toFixed(2)} m/s; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
for (const [k, o] of Object.entries(out).sort((a, b) => b[1].n - a[1].n).slice(0, +arg('max', 25))) console.log(`   ${k} x${o.n} max ${o.max} t ${o.t} #${o.i} @${o.at}`);
process.exit(0);
