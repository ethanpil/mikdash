// node src/world/dev/geo-check.mjs [--q low,high] [--only float,fight,wound,collide] [--max n] [--part altar]
// The built world's geometry, checked without a browser (people/dev/world-node.mjs: the app's own builders, some seconds):
//   float    a piece that touches nothing else: it hangs in the air (more than 1 cm from everything)
//   fight    two faces of different materials that look the same way in one plane (nearer than 2 mm) and overlap: they flicker
//   wound    a piece whose light comes from the wrong side (its normals point into it), or a closed piece wound inside out: it is drawn hollow
//   --who "X,Y,Z X,Y,Z"  instead: the source lines that made the faces lying at those points
//   collide  what stops a visitor, against what is drawn: rays at the knee, the hip and the eye through every place one can stand
// Site amot in the lists. A line is a place to look at, not a verdict: a rope hangs by a hook too thin to be found, say.
import { BufferAttribute, BufferGeometry, Matrix4, Ray, Vector3, DoubleSide } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { openSim } from '../../people/dev/node-sim.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const only = arg('only', 'float,fight,wound,collide').split(','), MAX = +arg('max', 40), PART = arg('part', '');
const A = 0.48, amot = (x, y, z) => `@${(x / A).toFixed(1)},${(-z / A).toFixed(1)},${(y / A).toFixed(2)}`;

for (const q of arg('q', 'low').split(',')) {
  const t0 = Date.now(), untrace = arg('who', '') ? trace(arg('who', '').split(' ')) : null, S = await openSim({ world: true, q, detail: { low: 0, medium: 1, high: 2, ultra: 3 }[q] });
  if (untrace) { untrace(); break; }
  const root = S.world;
  root.updateMatrixWorld(true);
  // every drawn triangle, in world metres, with its mesh
  const pos = [], owner = [], meshes = [], back = new Map(), nv = new Vector3(), fa = new Vector3(), fb = new Vector3();
  const M = new Matrix4(), I = new Matrix4(), v = new Vector3();
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    for (let p = o; p; p = p.parent) if (!p.visible) return;
    const names = []; for (let p = o; p && p !== root; p = p.parent) if (p.name) names.push(p.name);
    const name = names.join(' < ');
    if (PART && !name.includes(PART)) return;
    const g = o.geometry, P = g.attributes.position, ix = g.index?.array, n = Math.min(ix ? ix.length : P.count, g.drawRange.start + g.drawRange.count);
    const mat = [].concat(o.material)[0], id = meshes.push({ name, mat: mat?.name || '?', two: mat?.side === DoubleSide, inst: o.isInstancedMesh }) - 1;
    for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
      M.copy(o.matrixWorld);
      if (o.isInstancedMesh) { o.getMatrixAt(k, I); M.multiply(I); }
      const flip = M.determinant() < 0;
      for (let i = g.drawRange.start; i + 2 < n; i += 3) {
        for (const c of flip ? [0, 2, 1] : [0, 1, 2]) { const j = ix ? ix[i + c] : i + c; v.fromBufferAttribute(P, j).applyMatrix4(M); pos.push(v.x, v.y, v.z); }
        // the light's normal against the way the face is wound
        const NN = g.attributes.normal, c0 = pos.length - 9;
        if (NN) {
          fa.set(pos[c0 + 3] - pos[c0], pos[c0 + 4] - pos[c0 + 1], pos[c0 + 5] - pos[c0 + 2]); fb.set(pos[c0 + 6] - pos[c0], pos[c0 + 7] - pos[c0 + 1], pos[c0 + 8] - pos[c0 + 2]); fa.cross(fb);
          if (fa.length() > 1e-5) { let d = 0; for (const c of [0, 1, 2]) { const j = ix ? ix[i + c] : i + c; d += Math.sign(nv.fromBufferAttribute(NN, j).transformDirection(M).dot(fa)); } if (d < 0) { const b = back.get(id) || { n: 0, s: 0, big: 0 }, ar = fa.length() / 2; b.n++; b.s += ar; if (ar > b.big) { b.big = ar; b.at = amot(pos[c0], pos[c0 + 1], pos[c0 + 2]); } back.set(id, b); } }
        }
        owner.push(id * 65536 + (o.isInstancedMesh ? k + 1 : 0));
      }
    }
  });
  const T = owner.length, F = new Float32Array(pos), meshOf = (t) => meshes[Math.floor(owner[t] / 65536)];
  console.log(`== ${q}: ${meshes.length} meshes, ${T} triangles, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(F, 3)); geo.setIndex(new BufferAttribute(Uint32Array.from({ length: T * 3 }, (_, i) => i), 1));
  const list = (title, rows) => { console.log(`${title}: ${rows.length}`); for (const r of rows.slice(0, MAX)) console.log('   ' + r); if (rows.length > MAX) console.log(`   … ${rows.length - MAX} more`); };

  // pieces: triangles joined by a shared corner (0.5 mm) within one mesh
  const parent = Int32Array.from({ length: T }, (_, i) => i), find = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
  const corner = new Map();
  for (let t = 0; t < T; t++) for (let c = 0; c < 3; c++) {
    const i = t * 9 + c * 3, k = `${owner[t]}|${Math.round(F[i] * 2000)}|${Math.round(F[i + 1] * 2000)}|${Math.round(F[i + 2] * 2000)}`, u = corner.get(k);
    if (u === undefined) corner.set(k, t); else { const a = find(u), b = find(t); if (a !== b) parent[b] = a; }
  }
  corner.clear();
  const pieces = new Map();
  for (let t = 0; t < T; t++) { const r = find(t); let p = pieces.get(r); if (!p) pieces.set(r, (p = [])); p.push(t); }
  console.log(`   ${pieces.size} pieces, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  const box = (ts) => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const t of ts) for (let i = t * 9; i < t * 9 + 9; i += 3) for (let c = 0; c < 3; c++) { const x = F[i + c]; if (x < b[c]) b[c] = x; if (x > b[c + 3]) b[c + 3] = x; } return b; };

  if (only.includes('wound')) {
    list('lit from behind (normals against the winding)', [...back].filter(([, b]) => b.s > 0.002).sort((a, b) => b[1].s - a[1].s).map(([id, b]) => `${b.s.toFixed(3)} m²  ${meshes[id].name} [${meshes[id].mat}] ${b.n} triangles, ${b.at}`));
    const rows = [];
    for (const ts of pieces.values()) {
      if (ts.length < 8 || meshOf(ts[0]).two) continue;
      // closed: every edge met the other way round by another triangle
      const E = new Map(); let vol = 0;
      const id = (i) => `${Math.round(F[i] * 2000)},${Math.round(F[i + 1] * 2000)},${Math.round(F[i + 2] * 2000)}`;
      for (const t of ts) {
        const a = t * 9, k = [id(a), id(a + 3), id(a + 6)];
        for (let c = 0; c < 3; c++) { const p = k[c], r = k[(c + 1) % 3]; if (p === r) continue; const e = p < r ? `${p}|${r}` : `${r}|${p}`; E.set(e, (E.get(e) || 0) + (p < r ? 1 : -1)); }
        const x = F[ts[0] * 9], y = F[ts[0] * 9 + 1], z = F[ts[0] * 9 + 2], A1 = [F[a] - x, F[a + 1] - y, F[a + 2] - z], B1 = [F[a + 3] - x, F[a + 4] - y, F[a + 5] - z], C1 = [F[a + 6] - x, F[a + 7] - y, F[a + 8] - z];
        vol += (A1[0] * (B1[1] * C1[2] - B1[2] * C1[1]) - A1[1] * (B1[0] * C1[2] - B1[2] * C1[0]) + A1[2] * (B1[0] * C1[1] - B1[1] * C1[0])) / 6;
      }
      let open = 0; for (const n of E.values()) if (n) open++;
      if (open > E.size * 0.02) continue;
      const b = box(ts), bb = (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]);
      if (vol < -1e-7 && vol < -bb * 0.02) rows.push(`${meshOf(ts[0]).name} [${meshOf(ts[0]).mat}] ${amot((b[0] + b[3]) / 2, b[1], (b[2] + b[5]) / 2)} ${ts.length} triangles, ${(b[3] - b[0]).toFixed(2)}×${(b[4] - b[1]).toFixed(2)}×${(b[5] - b[2]).toFixed(2)} m`);
    }
    list('wound', rows);
  }

  const bvh = only.some((k) => k !== 'wound') ? new MeshBVH(geo, { targetLeafSize: 8 }) : null, at = geo.index.array;
  if (only.includes('float')) {
    const rows = [], GAP = 0.01, tri = { a: new Vector3(), b: new Vector3(), c: new Vector3() }, p = new Vector3();
    for (const [r, ts] of pieces) {
      const b = box(ts), size = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
      if (size > 12) continue;
      // does any triangle of another piece come within the gap of one of its triangles?
      let touch = false;
      const inBox = bvh.shapecast({
        intersectsBounds: (bx) => bx.min.x <= b[3] + GAP && bx.max.x >= b[0] - GAP && bx.min.y <= b[4] + GAP && bx.max.y >= b[1] - GAP && bx.min.z <= b[5] + GAP && bx.max.z >= b[2] - GAP,
        intersectsTriangle: (T2, i) => {
          const t = Math.floor(at[i * 3] / 3);
          if (find(t) === r) return false;
          for (const u of ts) {
            const k = u * 9; tri.a.set(F[k], F[k + 1], F[k + 2]); tri.b.set(F[k + 3], F[k + 4], F[k + 5]); tri.c.set(F[k + 6], F[k + 7], F[k + 8]);
            const lo = (c) => Math.min(F[k + c], F[k + 3 + c], F[k + 6 + c]), hi = (c) => Math.max(F[k + c], F[k + 3 + c], F[k + 6 + c]);
            if (Math.min(T2.a.x, T2.b.x, T2.c.x) > hi(0) + GAP || Math.max(T2.a.x, T2.b.x, T2.c.x) < lo(0) - GAP || Math.min(T2.a.y, T2.b.y, T2.c.y) > hi(1) + GAP || Math.max(T2.a.y, T2.b.y, T2.c.y) < lo(1) - GAP
              || Math.min(T2.a.z, T2.b.z, T2.c.z) > hi(2) + GAP || Math.max(T2.a.z, T2.b.z, T2.c.z) < lo(2) - GAP) continue;
            if (T2.distanceToPoint(tri.a) < GAP || T2.distanceToPoint(tri.b) < GAP || T2.distanceToPoint(tri.c) < GAP || T2.intersectsTriangle(tri)) return (touch = true);
            for (const w of [T2.a, T2.b, T2.c]) { p.copy(w); if (dist(p, tri) < GAP) return (touch = true); }
          }
          return false;
        },
      });
      void inBox;
      if (!touch) {
        // how far down is the next thing?
        const h = bvh.raycastFirst(new Ray(new Vector3((b[0] + b[3]) / 2, b[1] - 1e-3, (b[2] + b[5]) / 2), new Vector3(0, -1, 0)), 2);
        rows.push([meshOf(ts[0]), `${amot((b[0] + b[3]) / 2, b[1], (b[2] + b[5]) / 2)} ${(b[3] - b[0]).toFixed(2)}×${(b[4] - b[1]).toFixed(2)}×${(b[5] - b[2]).toFixed(2)} m, ${h ? `${h.distance.toFixed(3)} m above ${meshOf(Math.floor(at[h.faceIndex * 3] / 3)).name.split(' < ')[0]}` : 'nothing under it'}`]);
      }
    }
    const by = new Map(); for (const [m, s] of rows) { const k = `${m.name} [${m.mat}]`; by.set(k, [...(by.get(k) || []), s]); }
    list(`float (${rows.length} pieces)`, [...by].sort((a, b) => b[1].length - a[1].length).map(([k, s]) => `${k} x${s.length}  ${s.slice(0, 3).join(' | ')}`));
  }

  if (only.includes('fight')) {
    const N = new Float32Array(T * 4), buckets = new Map();
    for (let t = 0; t < T; t++) {
      const i = t * 9, ux = F[i + 3] - F[i], uy = F[i + 4] - F[i + 1], uz = F[i + 5] - F[i + 2], wx = F[i + 6] - F[i], wy = F[i + 7] - F[i + 1], wz = F[i + 8] - F[i + 2];
      let x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx; const l = Math.hypot(x, y, z);
      if (l < 2e-4) continue;
      x /= l; y /= l; z /= l;
      const d = x * F[i] + y * F[i + 1] + z * F[i + 2];
      N.set([x, y, z, d], t * 4);
      const k = `${Math.round(x * 50)},${Math.round(y * 50)},${Math.round(z * 50)},${Math.floor(d / 0.02)}`;
      let b = buckets.get(k); if (!b) buckets.set(k, (b = [])); b.push(t);
    }
    const hits = new Map();
    const clip = (P, a, b, s) => { const o = []; for (let i = 0; i < P.length; i++) { const p = P[i], r = P[(i + 1) % P.length], dp = s * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])), dr = s * ((b[0] - a[0]) * (r[1] - a[1]) - (b[1] - a[1]) * (r[0] - a[0])); if (dp >= 0) o.push(p); if (dp * dr < 0) { const k = dp / (dp - dr); o.push([p[0] + (r[0] - p[0]) * k, p[1] + (r[1] - p[1]) * k]); } } return o; };
    const area = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - a[1] * b[0]; } return s / 2; };
    for (const ts of buckets.values()) {
      if (ts.length < 2) continue;
      const n = N.subarray(ts[0] * 4, ts[0] * 4 + 3), ax = Math.abs(n[0]) > 0.7 ? [1, 2] : Math.abs(n[1]) > 0.7 ? [0, 2] : [0, 1];
      const E = ts.map((t) => { const i = t * 9, P = [0, 3, 6].map((c) => [F[i + c + ax[0]], F[i + c + ax[1]]]); return { t, P, x0: Math.min(P[0][0], P[1][0], P[2][0]), x1: Math.max(P[0][0], P[1][0], P[2][0]), y0: Math.min(P[0][1], P[1][1], P[2][1]), y1: Math.max(P[0][1], P[1][1], P[2][1]) }; }).sort((a, b) => a.x0 - b.x0);
      for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length && E[j].x0 < E[i].x1 - 1e-3; j++) {
        const a = E[i], b = E[j];
        if (a.y0 > b.y1 - 1e-3 || a.y1 < b.y0 + 1e-3) continue;
        const ma = meshOf(a.t), mb = meshOf(b.t);
        if (ma.mat === mb.mat && ma.name === mb.name) continue;
        if (Math.abs(N[a.t * 4 + 3] - N[b.t * 4 + 3]) > 0.002) continue;
        const s = Math.sign(area(b.P)); let P = a.P; for (let c = 0; c < 3 && P.length > 2; c++) P = clip(P, b.P[c], b.P[(c + 1) % 3], s);
        const S2 = P.length > 2 ? Math.abs(area(P)) : 0;
        if (S2 < 1e-3) continue;
        // (nobody sees it: something stands within 5 cm of it)
        const cx = P.reduce((q, z) => q + z[0], 0) / P.length, cy = P.reduce((q, z) => q + z[1], 0) / P.length, k3 = [0, 1, 2].find((c) => !ax.includes(c)), hit = [0, 0, 0];
        hit[ax[0]] = cx; hit[ax[1]] = cy; hit[k3] = (N[a.t * 4 + 3] - N[a.t * 4 + ax[0]] * cx - N[a.t * 4 + ax[1]] * cy) / N[a.t * 4 + k3];
        const nn = new Vector3(N[a.t * 4], N[a.t * 4 + 1], N[a.t * 4 + 2]), free = bvh.raycastFirst(new Ray(new Vector3(...hit).addScaledVector(nn, 0.004), nn), 2);
        if (free && (free.distance < 0.05 || (!meshOf(Math.floor(at[free.faceIndex * 3] / 3)).two && free.face.normal.dot(nn) > 0.01))) continue; // (the back of a face: it lies inside something)
        const k = [`${ma.name} [${ma.mat}]`, `${mb.name} [${mb.mat}]`].sort().join('  ×  '), h = hits.get(k) || { s: 0, n: 0, big: 0 };
        h.s += S2; h.n++; if (S2 > h.big) { h.big = S2; h.at = amot(...hit); h.nor = [...N.subarray(a.t * 4, a.t * 4 + 3)].map((x) => x.toFixed(1)).join(','); h.gap = Math.abs(N[a.t * 4 + 3] - N[b.t * 4 + 3]); }
        hits.set(k, h);
      }
    }
    list('fight', [...hits].sort((a, b) => b[1].s - a[1].s).map(([k, h]) => `${h.s.toFixed(3)} m² in ${h.n}  ${k}  ${h.at} facing ${h.nor}, ${(h.gap * 1000).toFixed(1)} mm`));
  }

  if (only.includes('collide')) {
    const phys = S.ctx.physics;
    const soup = new MeshBVH(colliderGeo(S.ctx), { targetLeafSize: 8 });
    const tot = new Map(), rows = new Map(), o = new Vector3(), d = new Vector3(), ray = new Ray(); let n = 0, bad = 0; void phys;
    // the visitor's floors: the drawn upward faces, a point every 1.2 m
    const down = new Vector3(0, -1, 0);
    for (let X = -10; X <= 510; X += 3.1) for (let Y = -10; Y <= 510; Y += 3.1) for (const Z of [3, 9, 19, 26]) {
      ray.origin.set(X * A, Z * A, -Y * A); ray.direction.copy(down);
      const g = soup.raycastFirst(ray, 2); if (!g || g.distance > 4 || g.point.y > Z * A - 0.6) continue;
      for (const up of [0.45, 1, 1.6]) for (let a = 0; a < 8; a++) {
        o.set(X * A, g.point.y + up, -Y * A); d.set(Math.cos(a * Math.PI / 4 + 0.1), 0, Math.sin(a * Math.PI / 4 + 0.1));
        ray.origin.copy(o); ray.direction.copy(d); n++;
        const c = soup.raycastFirst(ray, 2)?.distance ?? 99, h = bvh.raycastFirst(ray, 2), w = h?.distance ?? 99;
        if (h && w < 6) { const k = meshOf(Math.floor(at[h.faceIndex * 3] / 3)), q = `${k.name.split(' < ').slice(0, 2).join(' < ')} [${k.mat}]`; tot.set(q, (tot.get(q) || 0) + 1); }
        if (Math.min(c, w) > 6 || Math.abs(c - w) < 0.12) continue;
        bad++;
        const m = h && w < c ? meshOf(Math.floor(at[h.faceIndex * 3] / 3)) : null, k = m ? `${m.name.split(' < ').slice(0, 2).join(' < ')} [${m.mat}]` : 'solid, not drawn';
        const r = rows.get(k) || { n: 0, at: [] }; r.n++; if (r.at.length < 4 && r.n % 7 === 1) r.at.push(`${amot(o.x + d.x * Math.min(c, w), o.y, o.z + d.z * Math.min(c, w))} (${Math.min(c, w).toFixed(1)} / ${Math.max(c, w).toFixed(1)} m)`); rows.set(k, r);
      }
    }
    console.log(`collide: ${bad} of ${n} rays differ by more than 12 cm`);
    list('  by thing', [...rows].sort((a, b) => b[1].n - a[1].n).map(([k, r]) => `x${r.n}${tot.get(k) ? ` of ${tot.get(k)}, drawn, not solid:` : ''} ${k}  ${r.at.join(' ')}`));
  }
  console.log(`   ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

/** who pushes a triangle that holds one of these points (site amot)? Every builder's triangles go through an array's push, 9 numbers at a time */
function trace(points) {
  const P = points.map((s) => { const [X, Y, Z] = s.split(',').map(Number); return { s, p: new Vector3(X * A, Z * A, -Y * A), who: new Map() }; });
  const push = Array.prototype.push, t = { a: new Vector3(), b: new Vector3(), c: new Vector3() };
  let busy = false;
  const look = (v) => {
    for (const q of P) {
      if (Math.min(v[0], v[3], v[6]) > q.p.x + 0.01 || Math.max(v[0], v[3], v[6]) < q.p.x - 0.01 || Math.min(v[1], v[4], v[7]) > q.p.y + 0.01 || Math.max(v[1], v[4], v[7]) < q.p.y - 0.01 || Math.min(v[2], v[5], v[8]) > q.p.z + 0.01 || Math.max(v[2], v[5], v[8]) < q.p.z - 0.01) continue;
      t.a.set(v[0], v[1], v[2]); t.b.set(v[3], v[4], v[5]); t.c.set(v[6], v[7], v[8]);
      if (dist(q.p, t) > 0.01) continue;
      const n = new Vector3().subVectors(t.b, t.a).cross(new Vector3().subVectors(t.c, t.a)).normalize(), at = new Error().stack.split('\n').slice(3).filter((l) => /src\/world\//.test(l) && !/geo-check|\/geo\.js|kit\.js|geom\.js/.test(l)).slice(0, 3).map((l) => l.replace(/.*src\/world\//, '').replace(/\)$/, '')).join(' < ');
      const k = `${[n.x, -n.z, n.y].map((x) => x.toFixed(1)).join(',')}  ${at}`; q.who.set(k, (q.who.get(k) || 0) + 1);
    }
  };
  Error.stackTraceLimit = 30;
  Array.prototype.push = function (...v) { if (v.length === 9 && !busy && typeof v[0] === 'number' && typeof v[8] === 'number') { busy = true; look(v); busy = false; } return push.apply(this, v); };
  const get = Object.getOwnPropertyDescriptor(Array.prototype, 'push');
  // three's own shapes (boxes, extrusions) come to a batch whole
  globalThis.__geoAdd = (g) => { if (busy) return; busy = true; const Q = g.attributes.position, ix = g.index?.array, n = ix ? ix.length : Q.count, v = new Array(9); for (let i = 0; i + 2 < n; i += 3) { for (let c = 0; c < 3; c++) { const j = ix ? ix[i + c] : i + c; v[c * 3] = Q.getX(j); v[c * 3 + 1] = Q.getY(j); v[c * 3 + 2] = Q.getZ(j); } look(v); } busy = false; };
  void get;
  return () => { Array.prototype.push = push; for (const q of P) { console.log(`@${q.s}`); for (const [k, n] of q.who) console.log(`   faces ${k}  x${n}`); } };
}

/** distance from a point to a triangle */
function dist(p, t) {
  const ab = new Vector3().subVectors(t.b, t.a), ac = new Vector3().subVectors(t.c, t.a), ap = new Vector3().subVectors(p, t.a), n = ab.clone().cross(ac), l = n.length();
  if (l < 1e-9) return Math.min(p.distanceTo(t.a), p.distanceTo(t.b), p.distanceTo(t.c));
  n.divideScalar(l);
  const h = ap.dot(n), d00 = ab.dot(ab), d01 = ab.dot(ac), d11 = ac.dot(ac), d20 = ap.dot(ab), d21 = ap.dot(ac), D = d00 * d11 - d01 * d01, v = (d11 * d20 - d01 * d21) / D, w = (d00 * d21 - d01 * d20) / D;
  if (v >= 0 && w >= 0 && v + w <= 1) return Math.abs(h);
  const seg = (a, b) => { const e = new Vector3().subVectors(b, a), k = Math.max(0, Math.min(1, new Vector3().subVectors(p, a).dot(e) / Math.max(1e-12, e.lengthSq()))); return p.distanceTo(e.multiplyScalar(k).add(a)); };
  return Math.min(seg(t.a, t.b), seg(t.b, t.c), seg(t.c, t.a));
}

/** ctx.colliders as one soup, world metres (as player/physics.js reads them) */
function colliderGeo(ctx) {
  const out = [], v = new Vector3(), M = new Matrix4(); globalThis.__tags = [];
  for (const c of ctx.colliders || []) {
    const obj = c?.geometry || c?.mesh || c?.object || c, one = (g, m) => { const P = g.attributes.position, ix = g.index?.array, n = ix ? ix.length : P.count; for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, ix ? ix[i] : i); if (m) v.applyMatrix4(m); out.push(v.x, v.y, v.z); } };
    if (obj.isBufferGeometry) one(obj, null);
    else obj.traverse?.((o) => { if (o.isMesh) { o.updateWorldMatrix(true, false); for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) { M.copy(o.matrixWorld); if (o.isInstancedMesh) { const I = new Matrix4(); o.getMatrixAt(k, I); M.multiply(I); } one(o.geometry, M); } } });
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(out), 3)); g.setIndex(new BufferAttribute(Uint32Array.from({ length: out.length / 3 }, (_, i) => i), 1));
  return g;
}
process.exit(0);
