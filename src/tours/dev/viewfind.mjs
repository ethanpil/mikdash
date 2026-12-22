// Finds where to stand for a stop's action, so that the man who acts fills a third to three fifths of the picture's
// height, from the front or the side, both hands and what they hold in view, nothing and nobody in between.
//
//   node src/tours/dev/viewfind.mjs WORLD.bin tour:3,7 [tour …] [--date 2026-11-02] [--top 4] [--json trial.json]
//   node src/tours/dev/viewfind.mjs WORLD.bin --who "ketoret-morning/gazit#3" --t sunrise+64.3 [--len 20] [--day shabbat]
//   node src/tours/dev/viewfind.mjs WORLD.bin --jobs jobs.json   ([{ name, day?, t, len?, who | find | any: pose, near?, dist?, dz? }])
//
// WORLD.bin ("-": no walls, men alone): the built world as triangles, written once by `node tools/bake/export-soup.mjs WORLD.bin` (a browser; the gates
// stand open in it). --json writes the finds as trial stops for `tourcheck.mjs --at trial.json --sheet DIR`.
import fs from 'node:fs';
import { BufferAttribute, BufferGeometry, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { TOURS } from '../index.js';
import { A, EYE, begins, clockName, eyeOf, openStage, sight } from './stage.mjs';

/** the built world: { hits(a, b), floor(x, y, z), free(p) } in metres */
export function openWorld(file) {
  if (file === '-') return { hits: () => false, floor: (x, y, z) => y, free: () => true }; // (no world: men alone, on level ground)
  const b = fs.readFileSync(file), n = b.readUInt32LE(0), all = new Float32Array(b.buffer.slice(b.byteOffset + 4, b.byteOffset + 4 + n * 48));
  const pos = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) pos[i * 9 + k] = all[i * 12 + k];
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  const bvh = new MeshBVH(g, { indirect: true }), ray = new Ray();
  const cast = (o, d, far) => { ray.origin.copy(o); ray.direction.copy(d); const h = bvh.raycastFirst(ray, 2, 0, far); return h && h.distance <= far ? h.distance : null; };
  const down = new Vector3(0, -1, 0), v = new Vector3();
  return {
    cast,
    hits(a, q, spare = 0.12) { v.copy(q).sub(a); const L = v.length(); return cast(a, v.divideScalar(L), L - spare) != null; },
    floor(x, y, z) { const h = cast(new Vector3(x, y + 0.6, z), down, 1.4); return h == null ? null : y + 0.6 - h; },
    free(e, r = 0.35) { for (const dy of [0, -0.9]) for (let k = 0; k < 8; k++) if (cast(new Vector3(e.x, e.y + dy, e.z), new Vector3(Math.cos(k * Math.PI / 4), 0, Math.sin(k * Math.PI / 4)), r) != null) return false; return true; },
  };
}

/** the best places to see slot's figure from t0 for len seconds → [{ at, look, score, share, side, hands }] */
export function views(X, W, slot, t0, len, { dist = [2.5, 4.3], from = 0, dz = 0 } = {}) {
  const N = 7, at = [];
  for (let i = 0; i < N; i++) { X.at(t0 + (from + (len - from) * i / (N - 1)) / 60); const F = X.figures().map((f) => ({ ...f, slot: f.slot })), f = F.find((g) => g.slot === slot); if (f) at.push({ F, f, b: X.body(f), t: X.ctx.time.t }); }
  if (!at.length) return [];
  const mid = new Vector3(), m = new Vector3();
  let nh = 0;
  for (const s of at) { m.add(s.b.chest); for (const q of s.b.hands) { mid.add(q); nh++; } }
  m.divideScalar(at.length); if (nh) mid.divideScalar(nh); else mid.copy(m);
  const aim = m.clone().lerp(mid, 0.35); aim.y -= 0.12;
  const out = [];
  for (let a = 0; a < 360; a += 10) for (let d = dist[0]; d <= dist[1] + 0.01; d += 0.3) {
    const x = m.x + Math.sin(a * Math.PI / 180) * d, z = m.z - Math.cos(a * Math.PI / 180) * d;
    let y = null;
    for (const dy of [0, 0.5, -0.5, 1.2, -1.2]) { y = W.floor(x, at[0].f.y + dz * A + dy, z); if (y != null) break; }
    if (y == null) continue;
    const E = eyeOf({ at: [x / A, -z / A, y / A], look: [aim.x / A, -aim.z / A, aim.y / A] });
    if (!W.free(E.eye) || W.floor(x + 0.3, y, z) == null || W.floor(x - 0.3, y, z) == null || W.floor(x, y, z + 0.3) == null || W.floor(x, y, z - 0.3) == null) continue;
    let sc = 0, hands = 0, seen = 0, share = 0, side = 0, close = 0;
    for (const s of at) {
      X.ctx.time.t = s.t;
      const r = sight(X, E, s.f, s.F, (p, q) => W.hits(p, q));
      hands += r.hands; seen += r.seen ? 1 : 0; share += r.share; side += r.side;
      if (s.F.some((o) => o.slot !== slot && Math.hypot(o.x - E.eye.x, o.z - E.eye.z) < 0.9 && Math.abs(o.y - y) < 1.5)) close++;
    }
    const k = at.length, H = hands / (2 * k), V = seen / k, S = share / k, B = side / k;
    if (V < 0.7 || close > 1) continue;
    sc = H * 4 + V * 2 - Math.max(0, 0.38 - S) * 8 - Math.max(0, S - 0.56) * 8 - Math.max(0, B - 95) / 25 - Math.abs(B - 55) / 90 - close * 0.6;
    out.push({ at: [x / A, -z / A, y / A].map((q) => +q.toFixed(1)), look: [aim.x / A, -aim.z / A, aim.y / A].map((q) => +q.toFixed(1)), score: +sc.toFixed(2), share: Math.round(S * 100), side: Math.round(B), hands: Math.round(H * 100), seen: Math.round(V * 100), a, h: at[0].f.h, d: +(d / A).toFixed(1) });
  }
  return out.sort((p, q) => q.score - p.score);
}

if (process.argv[1]?.endsWith('viewfind.mjs')) {
  const args = process.argv.slice(2), opt = {}, ids = [];
  for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i]; else ids.push(args[i]);
  const W = openWorld(ids.shift()), X = await openStage(opt.date), T = X.ctx.time, trial = [], top = +(opt.top || 4);
  const show = (name, slot, t0, len, base, how) => {
    const L = views(X, W, slot, t0, len, how), keep = [];
    for (const v of L) { if (keep.every((k) => Math.abs(((v.a - k.a + 540) % 360) - 180) >= 30)) keep.push(v); if (keep.length >= top) break; }
    console.log(`${name}: ${L.length} places`);
    keep.forEach((v) => { console.log(`   at [${v.at.join(', ')}] look [${v.look.join(', ')}]  height ${v.share} %  side ${v.side}  from ${Math.round((v.a - (v.h ?? 0) + 720) % 360)}  hands ${v.hands} %  seen ${v.seen} %  score ${v.score}`); trial.push({ ...base, at: v.at, look: v.look, title: { en: `${name} ${v.at} (${v.share}%, ${v.side})`, he: '' } }); });
  };
  if (opt.jobs) {
    // [{ name, day, t, len, who: 'owner/pool#i' } or { …, find: { in, pose, … } }]: many men in one start
    for (const j of JSON.parse(fs.readFileSync(opt.jobs, 'utf8'))) {
      await X.toKind(j.day || 'weekday');
      let t0 = T.resolve(j.t || '0');
      if (j.find) { const s = X.settle({ t: j.t || 'sunrise', find: { lead: 0, ...j.find } }); if (!s.found?.t0) { console.log(`${j.name}: ${JSON.stringify(j.find)} finds nothing`); continue; } t0 = s.found.t0; }
      X.go(t0 + 0.02);
      if (j.any) { // every man in this pose near a place: who can be seen best
        const all = X.figures().filter((g) => g.pose === j.any && (!j.near || Math.hypot(g.x / A - j.near[0], -g.z / A - j.near[1]) < j.near[2])).map((g) => ({ g, v: views(X, W, g.slot, t0 + 0.02, j.len || 8, j)[0] })).filter((q) => q.v).sort((a, b) => b.v.score - a.v.score);
        console.log(`${j.name}: ${all.length} in ${j.any}`);
        for (const { g, v } of all.slice(0, top)) console.log(`   ${g.owner}/${g.pool}#${g.i} h${Math.round(g.h)}  at [${v.at.join(', ')}] look [${v.look.join(', ')}]  height ${v.share} %  side ${v.side}  hands ${v.hands} %  seen ${v.seen} %  score ${v.score}`);
        continue;
      }
      const p = j.find && X.settle({ t: j.t || 'sunrise', find: { lead: 0, ...j.find } }).found?.at;
      const f = X.figures().filter((g) => (p ? Math.hypot(g.x / A - p[0], -g.z / A - p[1]) < 0.8 : `${g.owner}/${g.pool}#${g.i}` === j.who))[0];
      if (!f) { console.log(`${j.name}: ${j.who || 'the man'} is not there at ${clockName(X, t0)}`); continue; }
      show(`${j.name} (${f.owner}/${f.pool}#${f.i} ${f.pose} h${Math.round(f.h)}, ${clockName(X, t0)})`, f.slot, t0, j.len || 8, { t: j.t || t0, day: j.day }, j);
    }
  } else if (opt.who) {
    await X.toKind(opt.day || 'weekday');
    const t0 = T.resolve(opt.t); X.go(t0);
    const f = X.figures().find((g) => `${g.owner}/${g.pool}#${g.i}` === opt.who);
    if (!f) throw new Error(`${opt.who} is not there`);
    show(opt.who, f.slot, t0, +(opt.len || 12), { t: opt.t, day: opt.day });
  } else for (const id of ids) {
    const [tour, pick] = id.split(':'), def = TOURS.find((d) => d.id === tour), stops = (await def.load()).default;
    for (let i = 0; i < stops.length; i++) {
      if (pick && !pick.split(',').includes(String(i + 1))) continue;
      const day = stops[i].day || def.day || 'weekday';
      await X.toKind(day);
      const s = X.settle(stops[i]), t = T.resolve(s.t);
      if (!s.act?.startsWith('pose:') || !s.at) { console.log(`${tour} ${i + 1}: ${s.act || 'no action'}${s.at ? '' : ', no place of its own'}`); continue; }
      const b = begins(X, s.act, t - 0.2, eyeOf({ ...s, pitch: s.pitch }), 120);
      if (b.t0 == null) { console.log(`${tour} ${i + 1}: ${s.act} not found`); continue; }
      show(`${tour} ${i + 1}`, b.who, b.t0, Math.min(14, Math.max(4, b.len)), { event: s.event, t: b.t0 - 0.05, day, stay: s.stay, act: s.act });
    }
  }
  if (opt.json) fs.writeFileSync(opt.json, JSON.stringify(trial));
  await X.close(); process.exit(0);
}
