// What stands in the way of a camera: walls (the collision mesh), door leaves and curtains (drawn, but not in that mesh),
// flames and their smoke, the holy vessels, and the Holy of Holies.
//
//   createSight(ctx) -> {
//     refresh(near, r)            read the doors, curtains and fires round a world point (or several) again (they move)
//     from(stand)                 where the visitor stands: a forbidden place he is in is open to the camera
//     survey(center, r)           generator: what is drawn near by but is no wall (racks, jars, benches, the wheel)
//     clear(ax, ay, az, bx, by, bz, slack = 0.12)   nothing solid between two world points (but the last `slack` metres)
//     gap(x, y, z)                metres to the nearest wall, floor, leaf or curtain, at most GAP
//     swept(x, y, z)              within the reach of a door's leaf
//     free(x, y, z)         a place a camera may be: open air, not over a flame, not a forbidden place
//     smoke(ax, ay, az, bx, by, bz)   the view passes through a column of smoke
//     roomAt(x, y, z)             the roofed room of a point (env/interiors.js volume) or null
//   }
import { Box3, BufferAttribute, BufferGeometry, Matrix4, Ray, Vector3, DoubleSide } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { zoneGeometry } from '../../data/site.js';
import { m2w } from '../../core/units.js';

export const GAP = 0.9;
const FLAT = /leaf|leaves|curtains|drape|parochet/i, NOT = /vine/i;
const FIRE_R = { pyre: 3.2, hearth: 1.5, brazier: 1.0, torch: 0.7, lamp: 0.45 };
const VESSELS = ['heichal.menorah', 'heichal.shulchan', 'heichal.mizbach-hazahav'];
const BINS = 14;
const CRUMB = 5e-4;     // square metres: triangles smaller than this (hooks, rings) hide nobody

export function createSight(ctx) {
  const ray = new Ray(), hit = { point: new Vector3(), distance: 0, faceIndex: 0 }, v = new Vector3(), m = new Matrix4();
  let meshes = null, guest = null, hinges = [], boxes = [], fires = [];
  const holy = [], shut = [];
  const site = (b, pad, top) => { const a = m2w(...b.min), c = m2w(...b.max); return new Box3().setFromPoints([a, c]).expandByVector(v.set(pad, top, pad)); };
  for (const id of VESSELS) { const b = ctx.elOpt?.(id)?.box; if (b) holy.push(site(b, 0.35, 0.9)); }
  for (const [lo, hi] of zoneGeometry('kodesh-hakodashim')?.boxes || []) shut.push(site({ min: lo, max: hi }, 0.05, 0.05));

  /** the boxes of a leaf's or a curtain's cloth, in its own frame (a gathered curtain is two bundles with a gap between) */
  function partsOf(g) {
    const p = g.attributes.position;
    if (!p) return [];
    if (g.userData._parts?.ver === p.version) return g.userData._parts.list;
    if (!g.boundingBox) g.computeBoundingBox();
    const B = g.boundingBox, dx = B.max.x - B.min.x, dz = B.max.z - B.min.z, ax = dx >= dz ? 'x' : 'z', w = Math.max(dx, dz);
    const bins = Array.from({ length: BINS }, () => new Box3());
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); bins[Math.min(BINS - 1, Math.floor(((v[ax] - B.min[ax]) / (w || 1)) * BINS))].expandByPoint(v); }
    // (neighbours meet half way: the cloth goes on between the last fold of one and the first of the next)
    for (let i = 1; i < BINS; i++) { const a = bins[i - 1], b = bins[i]; if (!a.isEmpty() && !b.isEmpty() && b.min[ax] > a.max[ax]) a.max[ax] = b.min[ax] = (a.max[ax] + b.min[ax]) / 2; }
    // (a wide flat leaf has no vertices in its middle: only cloth, which has many, is cut up)
    const list = p.count > 400 ? bins.filter((b) => !b.isEmpty()) : [B.clone()];
    g.userData._parts = { ver: p.version, list };
    return list;
  }
  function gather() {
    meshes = [];
    ctx.scene.traverse((o) => { if (o.isMesh && FLAT.test(o.name) && !NOT.test(o.name)) meshes.push(o); });
    ctx.movables?.forEach?.((o, id) => { if (/^(door|curtain):/.test(id)) o.traverse?.((c) => { if (c.isMesh && !meshes.includes(c)) meshes.push(c); }); });
  }
  /** the forbidden place the stop itself stands in, if any (Yom Kippur's incense): there, and only then, the camera may be too */
  function from(p) { guest = shut.find((b) => inBox(b, p.x, p.y + 1, p.z)) || null; }
  const nearest = (list, x, z) => { let d = Infinity; for (const p of list) d = Math.min(d, Math.hypot(x - p.x, z - p.z)); return d; };
  function refresh(by, r = 45, set = false) { // set: the hour has just been set, and nothing is drawn yet
    if (!meshes?.length) gather();
    boxes = []; hinges = [];
    const list = [].concat(by || []);
    for (const o of meshes) {
      if (!o.visible || !o.geometry) continue;
      if (set) o.updateWorldMatrix(true, false);
      const parts = partsOf(o.geometry);
      for (let i = 0, n = o.isInstancedMesh ? o.count : 1; i < n; i++) {
        if (o.isInstancedMesh) { m.fromArray(o.instanceMatrix.array, 16 * i); m.premultiply(o.matrixWorld); } else m.copy(o.matrixWorld);
        const e = m.elements;
        if (by && nearest(list, e[12], e[14]) > r) continue;
        if (Math.abs(m.determinant()) < 1e-9) continue;
        const inv = m.clone().invert().elements;
        for (const b of parts) boxes.push({ inv, a: b.min, b: b.max });
        // (a door turns about its own origin)
        if (/lea[fv]/i.test(o.name) && parts.length === 1) { const w = Math.max(Math.abs(parts[0].min.x), Math.abs(parts[0].max.x), Math.abs(parts[0].min.z), Math.abs(parts[0].max.z)), k = Math.hypot(e[0], e[2]); if (w * k < 6) hinges.push({ x: e[12], y: e[13], z: e[14], r: w * k + 0.3, h: parts[0].max.y * e[5] }); }
      }
    }
    fires = [];
    for (const f of ctx.fx?.list?.() || []) {
      if (!(f.intensity > 0.02) || (by && nearest(list, f.pos.x, f.pos.z) > r + 20)) continue;
      const R = FIRE_R[f.kind] ?? 0.6;
      if (R > 0) fires.push({ x: f.pos.x, y: f.pos.y, z: f.pos.z, r: R, smoke: f.kind === 'pyre' });
    }
  }
  // Furniture is drawn but is no collider: its triangles near the subject in a small tree of their own
  let near = null, nearAt = null, nearR = 0, nearDay = '', things = null;
  const M = new Matrix4(); // (survey's own: it pauses in the middle of a mesh, and refresh() may run meanwhile)
  const solid = (o) => o.isMesh && !o.isSkinnedMesh && !FLAT.test(o.name) && !/water|vine|flame/i.test(o.name) && !o.material?.transparent;
  /** what stands only on some dates (festival/kit.js datedSet) hangs under the scene itself; one that men carry about is theirs */
  const dated = () => ctx.scene.children.filter((g) => g.userData.dated && g.visible && !g.userData.moves);
  const today = () => `${ctx.time.dateString}|${dated().map((g) => g.id)}`;
  function* survey(c, R) {
    if (nearAt && Math.hypot(c.x - nearAt.x, c.y - nearAt.y, c.z - nearAt.z) < nearR - R + 3.5 && nearDay === today()) return;
    if (!things) { things = []; const w = ctx.scene.getObjectByName('world'); for (const g of w?.children || []) if (g.name !== 'terrain') g.traverse((o) => { if (solid(o)) things.push(o); }); }
    const day = today(), sets = [];
    for (const g of dated()) g.traverse((o) => { if (solid(o)) sets.push(o); });
    const out = [], a = new Vector3(), b = new Vector3(), d = new Vector3(), box = new Box3(), R2 = R * R;
    let done = 0;
    for (const o of [...sets, ...things]) {
      const tall = sets.includes(o), most = tall ? Math.max(R, 45) : R; // (its posts and ladders are long triangles, and no collider: those that reach in count too)
      const g = o.geometry, p = g?.attributes.position, ix = g?.index;
      if (!p || !o.visible || !o.parent?.visible) continue;
      if (!g.boundingBox) g.computeBoundingBox();
      for (let i = 0, n = o.isInstancedMesh ? o.count : 1; i < n; i++) {
        if (o.isInstancedMesh) { M.fromArray(o.instanceMatrix.array, 16 * i); M.premultiply(o.matrixWorld); } else M.copy(o.matrixWorld);
        box.copy(g.boundingBox).applyMatrix4(M);
        if (box.distanceToPoint(c) > most) continue;
        const k = ix ? ix.count : p.count;
        for (let t = 0; t + 2 < k; t += 3) {
          if (!(++done % 3000)) yield;
          a.fromBufferAttribute(p, ix ? ix.getX(t) : t).applyMatrix4(M);
          if (!tall && a.distanceToSquared(c) > R2 * 2.2) continue;
          b.fromBufferAttribute(p, ix ? ix.getX(t + 1) : t + 1).applyMatrix4(M);
          d.fromBufferAttribute(p, ix ? ix.getX(t + 2) : t + 2).applyMatrix4(M);
          if (tall) { box.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(d); if (box.distanceToPoint(c) > most) continue; }
          const mx = tall ? 0 : (a.x + b.x + d.x) / 3 - c.x, my = tall ? 0 : (a.y + b.y + d.y) / 3 - c.y, mz = tall ? 0 : (a.z + b.z + d.z) / 3 - c.z;
          if (mx * mx + my * my + mz * mz > R2) continue;
          const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, wx = d.x - a.x, wy = d.y - a.y, wz = d.z - a.z;
          if (0.5 * Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) < CRUMB) continue;
          out.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z);
        }
      }
    }
    yield;
    near = null;
    if (out.length) { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(out), 3)); near = new MeshBVH(g); }
    nearAt = { x: c.x, y: c.y, z: c.z }; nearR = R; nearDay = day;
    yield;
  }
  /** does the segment cross one of the boxes? */
  function crosses(ax, ay, az, bx, by, bz) {
    for (let i = 0; i < boxes.length; i++) {
      const q = boxes[i], e = q.inv, lo = q.a, hi = q.b;
      let t0 = 0, t1 = 1;
      for (let k = 0; k < 3; k++) {
        const o = e[k] * ax + e[4 + k] * ay + e[8 + k] * az + e[12 + k], d = e[k] * (bx - ax) + e[4 + k] * (by - ay) + e[8 + k] * (bz - az);
        const l = k === 0 ? lo.x : k === 1 ? lo.y : lo.z, h = k === 0 ? hi.x : k === 1 ? hi.y : hi.z;
        if (Math.abs(d) < 1e-9) { if (o < l || o > h) { t0 = 2; break; } continue; }
        const p = (l - o) / d, s = (h - o) / d;
        t0 = Math.max(t0, Math.min(p, s)); t1 = Math.min(t1, Math.max(p, s));
        if (t0 > t1) break;
      }
      if (t0 <= t1) return true;
    }
    return false;
  }
  function clear(ax, ay, az, bx, by, bz, slack = 0.12) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz);
    if (L < slack + 0.02) return true;
    const k = (L - slack) / L;
    if (boxes.length && crosses(ax, ay, az, ax + dx * k, ay + dy * k, az + dz * k)) return false;
    const bvh = ctx.physics?.bvh;
    if (!bvh) return true;
    if (near) { ray.origin.set(ax, ay, az); ray.direction.set(dx / L, dy / L, dz / L); if (near.raycastFirst(ray, DoubleSide, 0.01, L - slack)) return false; }
    ray.origin.set(ax, ay, az); ray.direction.set(dx / L, dy / L, dz / L);
    return !bvh.raycastFirst(ray, DoubleSide, 0.01, L - slack);
  }
  function gap(x, y, z) {
    const bvh = ctx.physics?.bvh;
    let d = GAP;
    if (bvh) { v.set(x, y, z); const h = bvh.closestPointToPoint(v, hit, 0, GAP); if (h) d = Math.min(d, h.distance); }
    if (near) { v.set(x, y, z); const h = near.closestPointToPoint(v, hit, 0, d); if (h) d = Math.min(d, h.distance); }
    for (let i = 0; i < boxes.length; i++) {
      const q = boxes[i], e = q.inv, lo = q.a, hi = q.b;
      const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
      const D = Math.hypot(Math.max(lo.x - X, 0, X - hi.x), Math.max(lo.y - Y, 0, Y - hi.y), Math.max(lo.z - Z, 0, Z - hi.z));
      if (D < d) d = D;
    }
    return d;
  }
  /** the way out of a wall, a leaf or a thing: the unit vector along which there is more room, into out; → the room there is */
  const H = 0.06;
  function away(x, y, z, out) {
    const d = gap(x, y, z);
    out.x = out.y = out.z = 0;
    if (d >= GAP) return d;
    let X = gap(x + H, y, z) - gap(x - H, y, z), Y = gap(x, y + H, z) - gap(x, y - H, z), Z = gap(x, y, z + H) - gap(x, y, z - H);
    const l = Math.hypot(X, Y, Z);
    if (l < 1e-5) { Y = 1; X = Z = 0; } else { X /= l; Y /= l; Z /= l; }
    out.x = X; out.y = Y; out.z = Z;
    return d;
  }
  /** in a door's leaf or a curtain, or against it */
  function inLeaf(x, y, z, m = 0.05) {
    for (let i = 0; i < boxes.length; i++) {
      const q = boxes[i], e = q.inv, lo = q.a, hi = q.b;
      const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
      if (X > lo.x - m && X < hi.x + m && Y > lo.y - m && Y < hi.y + m && Z > lo.z - m && Z < hi.z + m) return true;
    }
    return false;
  }
  /** within the reach of a door's leaf */
  function swept(x, y, z) {
    for (let i = 0; i < hinges.length; i++) { const h = hinges[i]; if (y > h.y - 0.3 && y < h.y + h.h + 0.3 && (x - h.x) ** 2 + (z - h.z) ** 2 < h.r * h.r) return true; }
    return false;
  }
  const inBox = (b, x, y, z) => x > b.min.x && x < b.max.x && y > b.min.y && y < b.max.y && z > b.min.z && z < b.max.z;
  function free(x, y, z) {
    for (let i = 0; i < shut.length; i++) if (shut[i] !== guest && inBox(shut[i], x, y, z)) return false;
    for (let i = 0; i < holy.length; i++) if (inBox(holy[i], x, y, z)) return false;
    for (let i = 0; i < fires.length; i++) { const f = fires[i]; if (y > f.y - 1 && y < f.y + (f.smoke ? 60 : 2.2) && Math.hypot(x - f.x, z - f.z) < f.r) return false; }
    return !ctx.physics?.insideAt?.(x, y, z);
  }
  /** how deep the segment runs through the columns over the great fires, 0 … 1 */
  function smoke(ax, ay, az, bx, by, bz) {
    let n = 0;
    for (let i = 0; i < fires.length; i++) {
      const f = fires[i];
      if (!f.smoke) continue;
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9, t = Math.min(1, Math.max(0, ((f.x - ax) * dx + (f.z - az) * dz) / L2));
      if (ay + (by - ay) * t < f.y - 0.5) continue;
      const D = Math.hypot(ax + dx * t - f.x, az + dz * t - f.z);
      if (t < 0.97) n = Math.max(n, 1 - D / 1.6);
    }
    return Math.max(0, n);
  }
  const at = { V: 1, vol: null, s: 0 }, q = new Vector3();
  const roomAt = (x, y, z) => { const I = ctx.env?.interiors; if (!I?.at) return null; I.at(q.set(x, y, z), at); return at.vol && at.s > 0.5 ? at.vol : null; };
  return { refresh, from, survey, /** what stands on this date only has come or gone since the survey */ get stale() { return !!nearAt && nearDay !== today(); }, clear, gap, away, free, swept, inLeaf, smoke, roomAt, get boxes() { return boxes; }, get fires() { return fires; }, open: (id) => ctx.movables?.get?.(id)?.userData?.openAmount };
}
