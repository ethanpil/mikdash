// node src/people/dev/touch-check.mjs [--date 2026-12-22] [--from min] [--to min] [--step s] [--only text] [--clip re] [--max n]
//                                     [--ok] [--json file]
// Do hands and tools touch what they work on? actions-check.mjs asks whether an action is staged; this asks whether it meets
// its thing. The day runs without a browser on the BUILT world (world-node.mjs: walls, tables, altar, laver, Menorah and all that
// moves), and every man whose pose works on something is measured at the moment of contact (WORK below):
//   gap       the working point (the tool's or the vessel's own surface, the palm, the finger, what a pour or a throw is aimed
//             at) is more than 3 cm from everything of the kind it works on; the number is the distance (m)
//   deep      … or more than 3 cm inside it
//   bare      a pose of work with a tool, and no tool in the hand
//   apart     two men who hand a thing over, or lift one together, whose hands do not meet (over 12 cm)
//   floating  a thing drawn as standing free, or laid by, that touches nothing (over 3 cm); `hangs` = it touches, but nothing is
//             under it (right for a carcass on its hook; read the list)
//   sunk      … or more than 3 cm inside what it stands on
//   stands    a man whose feet are more than 6 cm off every floor (above, or below it)
//   long      an act of over 20 s in one place at 1x in which nothing changes: not what he holds, not what lies or moves round
//             him, not the beast or the man before him (of a wheel: nothing but the wheel moves). Crafts that take their time (LASTS) are left out
//   missing   a thing or a pose that the people system does not know, or not for that figure: he stands empty-handed, or idle
//   not judged  poses that work on something this check cannot measure, with the reason: look at them
// Each line: what, by scene | pool | pose | thing: how often, the worst figure, then its minute, man and place (site amot).
// A clean list is no proof: a hand may touch the wrong thing. Look at the pictures too.
import { writeFileSync } from 'node:fs';
import { Vector3, Matrix4, Quaternion, Box3, BufferGeometry, BufferAttribute, Ray, Triangle } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { openSim } from './node-sim.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const has = (k) => process.argv.includes(`--${k}`);
const DATE = arg('date', '2026-12-22'), T0 = +arg('from', 0), T1 = +arg('to', 1440), STEP = +arg('step', 2) / 60, only = arg('only', ''), clipRe = arg('clip') && new RegExp(arg('clip'));
const TOL = 0.03, REACH = 1.2;

// ---------------------------------------------------------------------------------------------- what works on what
// re: the clip; at: the phases of contact (the best of them counts, for a pose that moves to and fro); by: what touches —
//   tool | tool_l (the thing in that hand, but for the hand's own width round the grip), thing (all that he sets down or takes
//   up), palm_r | palm_l | palms (each must touch), finger (the right forefinger), knuckles, lands (the place the vessel's name
//   gives) ; on: kinds of target — world (what is built), move (its moving parts), prop, held (in another man's hands), beast,
//   man, own (what he himself holds in the other hand); no: a pose this check cannot judge, and why
const WORK = [
  { re: /^slaughter/, at: [0, 0.25, 0.5, 0.75], by: 'tool', on: 'beast prop', tool: /knife/ },
  { re: /^water_beast/, at: [0.3, 0.6], by: 'tool', on: 'beast', tool: /./ },
  { re: /^receive/, at: [0.3], by: 'lands', on: 'beast prop', d: 0.05 },
  { re: /^hold_legs/, at: [0], by: 'palms', on: 'beast prop' },
  { re: /^semichah_parts/, at: [0.25], by: 'palms', on: 'held' },
  { re: /^semichah(?!_parts)/, at: [0.25], by: 'palms', on: 'beast' },
  { re: /^flay/, at: [0, 0.25, 0.5, 0.75], by: 'tool', on: 'prop beast', tool: /knife/ },
  { re: /^flay/, at: [0, 0.25, 0.5, 0.75], by: 'palm_l', on: 'prop beast' },
  { re: /^rinse/, at: [0, 0.5], by: 'palms', on: 'prop world' },
  { re: /^wipe/, at: [0, 0.25, 0.5, 0.75], by: 'tool|palm_r', on: 'prop world move own' },
  { re: /^salt/, at: [0.52], by: 'below', on: 'prop held', d: 0.12 },
  { re: /^sweep_pan|^spread_coals/, at: [0, 0.25, 0.5, 0.75], by: 'tool', on: 'prop world' },
  { re: /^pound$/, at: [0, 0.85], by: 'tool', on: 'world', tool: /pestle/ },
  { re: /^grind$/, at: [0, 0.5], by: 'tool', on: 'world', tool: /pestle/ },
  { re: /^sweep$/, at: [0, 0.25, 0.5, 0.75], by: 'tool', on: 'prop world', tool: /./ },
  { re: /^kindle_low/, at: [0.3, 0.5, 0.7], by: 'tool', on: 'prop world move fire', tool: /torch/ },
  { re: /^stoke_low/, at: [0, 0.5], by: 'tool', on: 'prop world move fire', tool: /./ },
  { re: /^stoke/, at: [0, 0.25, 0.5, 0.75], by: 'tool', on: 'prop world move fire', tool: /./ },
  { re: /^tend_lamp/, at: [0, 0.25, 0.5, 0.75], by: 'tool|palm_r', tip: true, on: 'world move prop' },
  { re: /^kindle/, at: [0.4, 0.5, 0.6], by: 'tool', tip: true, on: 'world move prop fire', tool: /./ },
  { re: /^daub_horn/, at: [0.56, 0.62, 0.7, 0.76], by: 'finger', on: 'world' },
  { re: /^sprinkle/, at: [0], by: 'finger', on: 'own' },
  { re: /^anoint/, at: [0.55], by: 'finger', on: 'man' },
  { re: /^melikah/, at: [0.5], by: 'palm_r', on: 'own' },
  { re: /^kemitzah|^stir/, at: [0.45], by: 'finger', on: 'own' },
  { re: /^shave$/, at: [0.06, 0.14, 0.31, 0.39, 0.56, 0.64, 0.81], by: 'tool', on: 'man', tool: /razor/ },
  { re: /^knead/, at: [0, 0.25, 0.5, 0.75], by: 'palm_r|palm_l', on: 'prop world move' },
  { re: /^crank|^windlass/, at: [0, 0.25, 0.5, 0.75], by: 'palm_r|palm_l', on: 'move', own: true, d: 0.05 },
  { re: /^lock/, at: [0.3], by: 'tool|palm_r', on: 'world move', d: 0.05 },
  { re: /^knock/, at: [0.12], by: 'palm_r', on: 'world move', d: 0.05 },
  { re: /^strike/, at: [0.5], by: 'tool', on: 'man prop', tool: /./ },
  { re: /^write/, at: [0.1, 0.3, 0.5], by: 'tool', on: 'prop world', tool: /./ },
  { re: /^scoop_shovel/, at: [0.3, 0.4, 0.5, 0.6], by: 'tool', on: 'world move prop fire', tool: /./ },
  { re: /^scoop_pan/, at: [0.55, 0.6, 0.66], by: 'tool', on: 'world prop fire', tool: /./ },
  { re: /^scoop_ash/, at: [0.2, 0.28], by: 'palms', on: 'world prop' },
  { re: /^fill_hands|^lay_low/, at: [0.4, 0.5], by: 'palms', on: 'world prop own', d: 0.06 },
  { re: /^pour(_low|_out|_high|_pan)?$|^let_fall|^throw|^lay_incense/, at: [0.5], by: 'lands', on: 'world move prop held beast fire' },
  { re: /^reach_/, at: [0.55], by: 'thing', on: 'world move prop held beast fire' },
  { re: /^(give|give_limbs?|give_out)$/, at: [0.6], by: 'mate', on: 'man' },
  { re: /^give_on_palm/, at: [0.5], by: 'mate', on: 'man' },
  { re: /^wave_under/, at: [0], by: 'mate', on: 'man', d: 0.12 },
  { re: /^lift_mitre/, at: [0.33], by: 'palm_r', on: 'man' },
  { re: /^sit(_|$)/, at: [0], by: 'seat', on: 'world move prop', d: 0.09 },
  { re: /^kiddush/, no: 'his hands are on his own feet (clip kiddush); is the water there?' },
  { re: /^blow_/, no: 'the mouthpiece is at his own lips by the clip; look at a head close up' },
  { re: /^play_/, no: 'his fingers are on his own strings by the clip (lyres.js), the cymbals on each other' },
  { re: /^(toss|toss_\w+|lay_wood\w*|cast_shovel)$/, no: "what leaves the hand is the altar's (wood-live.js, burning.js): actions-check `itself` and sim/dev/tests/altar-fire.js" },
  { re: /^take_load|^shoulder_load/, no: 'the load goes from the pile by the ramp to his shoulder: look' },
  { re: /^lead/, no: 'the rope from his hand to the halter is drawn by the people system' },
  { re: /^wave$/, no: 'judged from the man under him (wave_under)' },
  { re: /^(warm|bathe|eat|drink|circle_lot|wave_sudar|change_hands|give_palm|palm_out|cup_hands)/, no: 'nothing outside him to measure, or a fire at a distance' },
];
const LASTS = /^(sit|sit_floor|play_|sing|write|stand|lead$|carry|hold_[a-km-z]|hold_up|stoke_wait|warm|sleep|lie|prostrate|kneel|bow|raise_hands|circle_lot|point|staff|torch|cup_hands|blow_|call|palm_out|bathe|eat|kiddush|strike)/;

// ---------------------------------------------------------------------------------------------- the day
const S = await openSim({ date: DATE, world: true });
if (S.errors.length) console.log('the simulation reports:', S.errors.join('\n').slice(0, 2000));
const { PoseBuilder, poseToSkin } = await S.load('/src/people/pose.js');
const { PROPS, buildPropGeometry, inHands, propAttach, propTip } = await S.load('/src/people/props.js');
const { buildAnimalGeometry } = await S.load('/src/people/animals.js');
const { ANIMALS, ARCHETYPES } = await S.load('/src/people/roles.js');
const { buildHumanGeometry } = await S.load('/src/people/human.js');
const { clothCage, clothSkin } = await S.load('/src/people/cloth.js');
const { MAX_BONES } = await S.load('/src/people/rig.js');
const { SERVICE_CLIPS, SERVICE_RIGS, SERVICE_ANY, SERVICE_ALSO } = await S.load('/src/people/clips.js');
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), A = S.AMAH, C = S.ctx;

// ---- the built world: one tree of all that stands still, one for each mesh that moves
const inv = new Matrix4(), box = new Box3(), P1 = V(), P2 = V(), hit = { point: V() };
const trisOf = (o, M) => {
  const g = o.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, out = new Float32Array(n * 3), v = V();
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i); if (M) v.applyMatrix4(M); v.toArray(out, i * 3); }
  return out;
};
const treeOf = (arr) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(arr, 3)); g.boundsTree = new MeshBVH(g); g.computeBoundingBox(); return g; };
const movers = new Set([...C.movables.values()].filter((o) => o?.isObject3D)), solid = [], moving = [];
S.world.updateMatrixWorld(true);
const nameOf = (o) => { for (; o; o = o.parent) for (const [k, m] of C.movables) if (m === o) return k; return null; };
S.world.traverse((o) => {
  if (!o.isMesh || !o.geometry?.attributes.position?.count) return;
  if (/burning:|licks|smoke|flame|contact/i.test(o.name) || o.material?.transparent && /water|glow/i.test(o.material.name)) return;
  let m = false; for (let a = o; a; a = a.parent) m ||= movers.has(a);
  if (m) moving.push({ o, name: nameOf(o) || o.name, g: null });
  else if (o.isInstancedMesh) { const M = new Matrix4(); for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, M); solid.push(trisOf(o, M.premultiply(o.matrixWorld))); } } else solid.push(trisOf(o, o.matrixWorld));
});
const WORLD = (() => { let n = 0; for (const a of solid) n += a.length; const all = new Float32Array(n); let k = 0; for (const a of solid) { all.set(a, k); k += a.length; } return treeOf(all); })();
for (const m of moving) if (m.o.isInstancedMesh) { const L = [], M = new Matrix4(); for (let k = 0; k < m.o.count; k++) { m.o.getMatrixAt(k, M); L.push(trisOf(m.o, M)); } const n = L.reduce((s, a) => s + a.length, 0), all = new Float32Array(n); let k = 0; for (const a of L) { all.set(a, k); k += a.length; } m.g = n ? treeOf(all) : null; } else m.g = treeOf(trisOf(m.o));

// ---- props, beasts and men as posed
const geos = new Map();
const propGeo = (name, cls, side) => {
  const k = `${name}|${cls}|${side}`; let g = geos.get(k);
  if (g === undefined) { try { g = treeOf(trisOf({ geometry: buildPropGeometry(name, cls, side, 0) })); } catch { g = null; } geos.set(k, g); }
  return g;
};
const PB = new Map(), skins = new Map(), bodies = new Map();
const poseOf = (f, ph) => { let p = PB.get(f.rig); if (!p) PB.set(f.rig, (p = new PoseBuilder(f.rig))); p.reset(); f.C.fn(p, f.rig, ph); return p; };
const phaseOf = (f) => (Number.isNaN(f.phase) ? 0 : f.C.loop ? ((f.phase % 1) + 1) % 1 : Math.min(1, Math.max(0, f.phase)));
const frameM = (f) => new Matrix4().compose(V(f.x, f.y, f.z), new Quaternion().setFromAxisAngle(V(0, 1, 0), (-f.h * Math.PI) / 180), V(f.scale, f.scale, f.scale));
/** a beast's or a man's surface in his own frame, as he is posed at this phase (kept: the same pose comes often) */
function body(f, ph) {
  const q = Math.round(ph * 24) / 24, k = `${f.arch}|${f.clip}|${q}`;
  if (bodies.has(k)) return bodies.get(k);
  let g = geos.get(`@${f.arch}`);
  if (!g) geos.set(`@${f.arch}`, (g = f.animal ? buildAnimalGeometry(ANIMALS[f.role] || ANIMALS[f.arch], f.rig, 1) : buildHumanGeometry(ARCHETYPES[f.arch].recipe, f.rig, 1)));
  const P = poseOf(f, q), M = new Float32Array(MAX_BONES * 12); if (!f.animal) clothCage(P, f.rig); poseToSkin(f.rig, P.lp, M, 0); if (!f.animal) clothSkin(f.rig, M, 0);
  const p = g.attributes.position.array, si = g.attributes.pIdx.array, sw = g.attributes.pW.array, ix = g.index.array, W = new Float32Array(p.length), out = new Float32Array(ix.length * 3);
  for (let i = 0; i < p.length / 3; i++) for (let w = 0; w < 4; w++) { const s = sw[i * 4 + w] / 255, o = si[i * 4 + w] * 12; if (s) for (let r = 0; r < 3; r++) W[i * 3 + r] += s * (M[o + r * 4] * p[i * 3] + M[o + r * 4 + 1] * p[i * 3 + 1] + M[o + r * 4 + 2] * p[i * 3 + 2] + M[o + r * 4 + 3]); }
  for (let i = 0; i < ix.length; i++) for (let r = 0; r < 3; r++) out[i * 3 + r] = W[ix[i] * 3 + r];
  const t = treeOf(out);
  bodies.set(k, t);
  return t;
}
/** what a man holds, each { name, g, M (its frame → world), side, grip (world) } */
const _in = [];
function holds(f, ph, a = f.prop, b = f.prop2) {
  const out = [];
  if (!a && !b || f.animal) return out;
  const P = poseOf(f, ph), W = [], F = frameM(f); poseToSkin(f.rig, P.lp, new Float32Array(MAX_BONES * 12), 0, W);
  const n = inHands(f.C.name ? f.C : { ...f.C, name: f.clip }, a, b, _in);
  for (let q = 0; q < n; q += 3) {
    const p = _in[q], side = _in[q + 1], cls = _in[q + 2], at = propAttach(p.name, cls, side, f.rig);
    if (!at) continue;
    const g = propGeo(p.name, at.cls === 'lyre' ? cls : at.cls, side); if (!g) continue;
    const r = f.rig.rest[at.bone], M = F.clone().multiply(W[at.bone]).multiply(new Matrix4().makeTranslation(at.x - r.x, at.y - r.y, at.z - r.z));
    out.push({ name: p.name, g, M, side, cls, grip: V().setFromMatrixPosition(M), p });
  }
  return out;
}
const freeM = (p) => new Matrix4().compose(V(p.X * A, p.Z * A, -p.Y * A), new Quaternion().setFromAxisAngle(V(0, 1, 0), (-(p.h || 0) * Math.PI) / 180), V(1, 1, 1));

// ---- the nearest surface: { d, in (it lies inside it), who }
const tri = new Triangle(), nrm = V();
function nearTo(T, p, best) {
  // T: { g, M, who }; best.d is the limit
  inv.copy(T.M).invert(); P1.copy(p).applyMatrix4(inv);
  const s = T.s || (T.s = V().setFromMatrixScale(T.M).x || 1);
  if (T.g.boundingBox.distanceToPoint(P1) * s > best.d) return;
  const h = T.g.boundsTree.closestPointToPoint(P1, hit, 0, best.d / s + 1e-6);
  if (!h || h.distance * s >= best.d) return;
  best.d = h.distance * s; best.who = T.who; best.T = T;
  const ps = T.g.attributes.position, ix = T.g.index, i = h.faceIndex * 3, at = (k) => (ix ? ix.getX(i + k) : i + k);
  tri.a.fromBufferAttribute(ps, at(0)); tri.b.fromBufferAttribute(ps, at(1)); tri.c.fromBufferAttribute(ps, at(2)); tri.getNormal(nrm);
  best.in = nrm.dot(P2.copy(P1).sub(h.point)) < 0 && h.distance > 1e-4 && insideOf(T.g, P1);
}
const ray = new Ray(), DIRS = [V(0.31, 0.9, 0.29).normalize(), V(-0.7, 0.2, 0.68).normalize(), V(0.5, -0.6, -0.62).normalize()];
/** inside a closed surface: most of three rays cross it an odd number of times */
function insideOf(g, p) {
  let odd = 0;
  for (const d of DIRS) { ray.origin.copy(p); ray.direction.copy(d); const n = g.boundsTree.raycast(ray, 2).length; odd += n & 1; }
  return odd >= 2;
}
const ONE = new Matrix4();

// ---- what is there now, by kind
function around(now, f, on) {
  const L = [], near = (x, z, r) => Math.hypot(x - f.x, z - f.z) < r;
  if (/world/.test(on)) L.push({ g: WORLD, M: ONE, who: 'the building', s: 1 });
  if (/move/.test(on)) for (const m of moving) {
    if (!m.g) continue;
    m.o.updateWorldMatrix(true, false); box.copy(m.g.boundingBox).applyMatrix4(m.o.matrixWorld);
    if (box.distanceToPoint(P1.set(f.x, f.y + 0.9, f.z)) < 2.2) L.push({ g: m.g, M: m.o.matrixWorld, who: m.name });
  }
  if (/prop/.test(on)) for (const p of now.props) if (near(p.X * A, -p.Y * A, 3.2)) { const g = propGeo(p.name, 'free', 'r'); if (g) L.push({ g, M: freeM(p), who: p.name, prop: p }); }
  if (/prop/.test(on) && f.laid) { const n = f.laid.name.split(':')[0], g = propGeo(n, 'free', 'r'); if (g) L.push({ g, M: freeM({ X: f.laid.at[0], Y: f.laid.at[1], Z: f.laid.at[2], h: f.laid.h }), who: `${n} (laid by)`, laid: true }); }
  for (const o of now.figs) {
    if (o.slot === f.slot || !near(o.x, o.z, 2.8)) continue;
    if (o.animal ? /beast/.test(on) : /\bman/.test(on)) L.push({ g: body(o, phaseOf(o)), M: frameM(o), who: o.animal ? o.role : `the ${o.role}` });
    if (/held/.test(on) && !o.animal) for (const h of holds(o, phaseOf(o))) L.push({ g: h.g, M: h.M, who: `${h.name} (his mate's)` });
  }
  if (/fire/.test(on) && f.Y > 300 && f.Z > 20) for (const it of now.fire || (now.fire = C.altarFire.list(now.t))) if (near(it.X * A, -it.Y * A, 4)) L.push({ ball: V(it.X * A, it.Z * A, -it.Y * A), r: 0.14 * it.size, who: `${it.name} on the fire` });
  return L;
}
function nearest(pts, T, limit = REACH) {
  const best = { d: limit, in: false, who: 'nothing' };
  let deep = 0, deepWho = '';
  for (const p of pts) for (const t of T) {
    if (t.ball) { const d = Math.max(0, t.ball.distanceTo(p) - t.r); if (d < best.d) { best.d = d; best.who = t.who; best.in = false; } continue; }
    const b = { d: limit, in: false, who: '' };
    nearTo(t, p, b);
    if (b.d < best.d) { best.d = b.d; best.who = b.who; best.in = b.in; best.T = t; }
    if (b.in && b.d > deep && b.d < 0.4) { deep = b.d; deepWho = b.who; }
  }
  best.deep = deep; best.deepWho = deepWho;
  return best;
}
const handPts = (f, ph, s) => {
  // the palm's and the fingers' own surface: the hand is about 2.6 cm thick
  const P = poseOf(f, ph), F = frameM(f), w = P.world(P.i(`hand_${s}`)), k = f.rig.dims.handS || 1, o = [];
  for (const q of [[0, -0.05, 0], [0, -0.075, 0], [0, -0.09, 0]]) o.push(V(...q).multiplyScalar(k).applyQuaternion(w.q).add(w.p));
  for (const b of ['fing2', 'idx2']) { const t = P.world(P.i(`${b}_${s}`)); for (const y of [-0.012, -0.03]) o.push(V(0, y * k, 0).applyQuaternion(t.q).add(t.p)); }
  { const t = P.world(P.i(`thb_${s}`)); o.push(V(0, -0.045 * k, 0).applyQuaternion(t.q).add(t.p)); }
  return o.map((v) => v.applyMatrix4(F));
};
const HAND = 0.013;
const verts = (h, keep) => { const p = h.g.attributes.position, n = p.count, step = Math.max(1, Math.floor(n / 420)), out = []; for (let i = 0; i < n; i += step) { const v = V().fromBufferAttribute(p, i).applyMatrix4(h.M); if (keep(v)) out.push(v); } return out; };

// ---------------------------------------------------------------------------------------------- the checks
const F = {}, OK = {}, done = new Set();
const flag = (kind, key, now, f, v, extra) => { const o = (F[kind] ||= {})[key] ||= { n: 0, max: -1 }; o.n++; if (v > o.max) Object.assign(o, { max: +v.toFixed(3), t: +now.t.toFixed(3), i: f?.i ?? '-', at: f ? [f.X, f.Y, f.Z].map((x) => +x.toFixed(1)) : null, extra }); };
const what = (f) => `${f.owner}|${f.pool}|${f.clip}|${[f.prop?.str || f.prop?.name, f.prop2?.str || f.prop2?.name].filter(Boolean).map((n) => n.replace(/@.*/, '').replace(/\/[\d.>]+/, '')).join('+')}`;
const mate = (now, f) => now.figs.filter((o) => o.slot !== f.slot && !o.animal && Math.hypot(o.x - f.x, o.z - f.z) < 1.9 && Math.abs(o.y - f.y) < 0.8);

function judge(now, f, w) {
  const key = what(f), res = [];
  for (const by of w.by.split('|')) {
    let best = null;
    for (const ph of w.at) {
      let pts = null, list = [], lim = REACH, T = null, off = 0, r = null;
      if (by === 'tool' || by === 'tool_l') {
        const h = holds(f, ph).find((q) => q.side === (by === 'tool' ? 'r' : 'l')) || (w.by === 'tool' ? holds(f, ph)[0] : null);
        if (!h || (w.tool && !w.tool.test(h.name))) { if (w.by === 'tool' && w.tool) return [{ kind: 'bare', v: 1, extra: h ? `he holds ${h.name}` : 'his hand is empty' }]; break; }
        const tip = w.tip && propTip(h.name, h.cls, h.side);       // (a taper works with its flame's end, not with its shaft)
        pts = tip ? [tip.clone().applyMatrix4(h.M)] : verts(h, (v) => v.distanceTo(h.grip) > 0.08 * f.scale); if (!pts.length) pts = verts(h, () => true);
      } else if (by === 'thing') {
        // what he sets down or takes up: what he holds before 0.55, or after it
        list = holds(f, ph); if (!list.length && f.next) list = holds({ ...f, prop: f.next.prop, prop2: f.next.prop2 }, ph);
        if (!list.length) return [{ kind: 'none' }];
        T ||= around(now, f, w.on);
        for (const h of list) {
          const o = nearest(verts(h, () => true), T.filter((t) => !(t.who?.startsWith(h.name) && t.prop)));
          if (!r || o.d > r.d) r = { ...o, name: h.name };
        }
      } else if (by === 'palms') { T = around(now, f, w.on); const l = nearest(handPts(f, ph, 'l'), T), q = nearest(handPts(f, ph, 'r'), T); r = l.d > q.d ? l : q; r.deep = Math.max(l.deep, q.deep); off = HAND; } else if (by === 'palm_r' || by === 'palm_l') { pts = handPts(f, ph, by.slice(-1)); off = HAND; } else if (by === 'finger') { const P = poseOf(f, ph), t = P.world(P.i('idx2_r')); pts = [V(0, -0.02, 0).applyQuaternion(t.q).add(t.p).applyMatrix4(frameM(f)), V(0, -0.044 * (f.rig.dims.handS || 1), 0).applyQuaternion(t.q).add(t.p).applyMatrix4(frameM(f))]; off = 0.008; } else if (by === 'lands') {
        const to = [f.prop, f.prop2].find((p) => p?.to)?.to;
        if (!to) return [{ kind: 'none' }];
        pts = [to.clone()];
      } else if (by === 'below') {
        const P = poseOf(f, ph), t = P.world(P.i('hand_r')), q = V(0, -0.08, 0).applyQuaternion(t.q).add(t.p); q.z -= 0.16; q.applyMatrix4(frameM(f));
        // the grains fall in a fan: is there something of the kind under it?
        T = around(now, f, w.on); const c = []; for (let y = 0; y < 1.5; y += 0.05) for (const [dx, dz] of [[0, 0], [0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1]]) c.push(V(q.x + dx, q.y - y, q.z + dz));
        r = nearest(c, T); r.deep = 0;
        // … or a table, a heap, a ledge of the building: anything above his own floor
        const y = q.y - down([{ g: WORLD, M: ONE }], q); if (r.d > w.d && y > f.y + 0.2 && y < q.y) r = { d: 0, deep: 0, who: 'the building' };
      } else if (by === 'seat') { const P = poseOf(f, ph), p = P.worldPos('pelvis'); p.y -= 0.1; p.applyMatrix4(frameM(f)); r = nearest([p, p.clone().add(V(0, -0.04, 0)), p.clone().add(V(0, 0.04, 0))], around(now, f, w.on)); r.deep = 0; } else if (by === 'mate') {
        const M = mate(now, f); let d = REACH;
        const mine = [...handPts(f, ph, 'r'), ...handPts(f, ph, 'l'), ...holds(f, ph).flatMap((h) => verts(h, () => true))];
        for (const o of M) if (/give|wave|palm|hold_legs|stand|reach|semichah_parts/.test(o.clip)) { const q = o.C.loop ? phaseOf(o) : /^give_on/.test(o.clip) ? 0.5 : 0.6, his = [...handPts(o, /^wave/.test(o.clip) ? ph : q, 'r'), ...handPts(o, /^wave/.test(o.clip) ? ph : q, 'l'), ...holds(o, q).flatMap((h) => verts(h, () => true))]; for (const a of mine) for (const b of his) d = Math.min(d, a.distanceTo(b)); }
        return d > (w.d || 0.12) ? [{ kind: 'apart', v: d, extra: M.length ? '' : 'nobody stands before him' }] : [{ kind: 'ok' }];
      }
      if (!r) {
        T = by === 'own' ? [] : around(now, f, w.on);
        if (/own/.test(w.on)) for (const h of holds(f, ph)) if (by !== 'tool' || h.side === 'l') T.push({ g: h.g, M: h.M, who: h.name });
        r = nearest(pts, T, lim);
      }
      r.d = Math.max(0, r.d - off);
      if (!best || r.d < best.d) best = r;
    }
    if (best) res.push(best);
  }
  if (!res.length) return [{ kind: 'none' }];
  const b = res.reduce((x, y) => (y.d < x.d ? y : x)), out = [];
  void key;
  if (b.d > (w.d || TOL)) out.push({ kind: 'gap', v: b.d, extra: `nearest: ${b.who}${b.name ? ` (${b.name})` : ''}` });
  else if (b.deep > TOL && w.by !== 'lands') out.push({ kind: 'deep', v: b.deep, extra: `in ${b.deepWho}${b.name ? ` (${b.name})` : ''}` });
  return out.length ? out : [{ kind: 'ok' }];
}

const down = (T, p, up = 0.02) => {
  // the first surface under p: how far down (m), or null
  let d = Infinity;
  for (const t of T) {
    if (t.ball) continue;
    inv.copy(t.M).invert(); ray.origin.copy(p); ray.origin.y += up; ray.direction.set(0, -1, 0); ray.applyMatrix4(inv);
    const h = t.g.boundsTree.raycastFirst(ray, 2); if (h) d = Math.min(d, V().copy(h.point).applyMatrix4(t.M).distanceTo(P2.set(p.x, p.y + up, p.z)) - up);
  }
  return d;
};
function judgeProp(now, p, laidBy) {
  const g = propGeo(p.name, 'free', 'r'); if (!g) return;
  const M = freeM(p), h = { g, M }, f = { slot: null, x: p.X * A, y: p.Z * A, z: -p.Y * A, X: p.X, Y: p.Y, Z: p.Z, i: laidBy ? laidBy.i : '-' };
  const T = around(now, f, 'world move prop held beast man fire').filter((t) => !t.prop || (t.prop !== p && !(t.prop.X === p.X && t.prop.Y === p.Y && t.prop.Z === p.Z && t.prop.name === p.name)));
  const vs = verts(h, () => true), key = `${p.name}${laidBy ? `|laid by ${laidBy.owner}|${laidBy.pool}` : ''}|${p.X.toFixed(1)},${p.Y.toFixed(1)},${p.Z.toFixed(2)}`;
  const n = nearest(vs, T, 0.6);
  if (n.d > TOL) return flag('floating', key, now, f, n.d, `nearest: ${n.who}`);
  let y0 = Infinity; for (const v of vs) y0 = Math.min(y0, v.y);
  let gap = Infinity; for (const v of vs) if (v.y < y0 + 0.03) gap = Math.min(gap, down(T, v, 0.05) - 0);
  // what stands in something: its lowest points are under a surface that carries it
  let sunk = 0; for (const v of vs) if (v.y < y0 + 0.02) { const b = nearest([v], T.filter((t) => t.g === WORLD || t.who?.includes('.')), 0.4); if (b.in && b.d > sunk) sunk = b.d; }
  if (sunk > TOL) flag('sunk', key, now, f, sunk, n.who); else if (gap > TOL) flag('hangs', key, now, f, Math.min(gap, 9), `touches ${n.who}`);
}
function judgeFeet(now, f) {
  const T = [{ g: WORLD, M: ONE }, ...around(now, f, 'move')], p = V(f.x, f.y, f.z);
  const d = Math.min(...[[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]].map(([a, b]) => { const u = down(T, V(p.x + a, p.y, p.z + b), 0.5); return Math.abs(u) < Math.abs(9) ? Math.abs(u) : 9; }));
  if (d > 0.06) flag('stands', `${f.owner}|${f.pool}`, now, f, Math.min(d, 9), f.clip);
}

// ---- an act that goes on with nothing to show for it
const runs = new Map();
const sigOf = (now, f) => {
  let s = `${f.prop?.str || f.prop?.name}+${f.prop2?.str || f.prop2?.name}`;
  for (const p of now.props) if (Math.hypot(p.X - f.X, p.Y - f.Y) < 5) s += `;${p.name}${p.raw || ''}${p.X.toFixed(1)}${p.Y.toFixed(1)}${p.Z.toFixed(1)}`;
  for (const o of now.figs) if (o.slot !== f.slot && Math.hypot(o.X - f.X, o.Y - f.Y) < 3.2) s += `;${o.clip}${o.prop?.str || ''}${o.animal ? '' : o.prop2?.str || ''}`;
  // (a wheel that turns is what he does, not what comes of it: a bucket, a laver must move)
  const turns = /^(crank|windlass)/.test(f.clip);
  for (const m of now.moved) if (Math.hypot(m.x - f.x, m.z - f.z) < 3 && !(turns && /^wheel/.test(m.name))) s += `;${m.s}`;
  return s;
};
function longActs(now) {
  const seen = new Set();
  for (const f of now.figs) {
    if (f.animal || LASTS.test(f.clip) || f.C.stride || !WORK.some((w) => w.re.test(f.clip)) && !/^(hold_legs|flay|knead|crank)/.test(f.clip)) continue;
    seen.add(f.slot);
    const s = sigOf(now, f), r = runs.get(f.slot);
    if (!r || r.clip !== f.clip || Math.hypot(r.X - f.X, r.Y - f.Y) > 0.6 || r.s !== s) { if (r) endRun(r, now); runs.set(f.slot, { clip: f.clip, X: f.X, Y: f.Y, s, t: now.t, f: { ...f } }); }
  }
  for (const [k, r] of runs) if (!seen.has(k)) { endRun(r, now); runs.delete(k); }
}
const endRun = (r, now) => { const d = (now.t - r.t) * 60; if (d > 20) flag('long', what(r.f), { t: r.t }, r.f, d, 's'); };

// ---------------------------------------------------------------------------------------------- the round of the day
const t00 = Date.now();
let samples = 0, acts = 0, last = null;
const keyFig = (f) => `${f.owner}|${f.pool}|${f.i}|${f.clip}|${f.prop?.str || f.prop?.name}|${f.prop2?.str || f.prop2?.name}|${f.X.toFixed(1)}|${f.Y.toFixed(1)}|${Math.round(f.h / 5)}`;
const pend = [];      // reaches whose hand is still empty: judged when it is seen what they take up
for (let t = T0; t < T1; t += STEP) {
  S.at(t);
  const now = { t, figs: S.figures(), props: S.props(), moved: [], fire: null };
  for (const f of now.figs) f.laid = f.a.laid;
  for (const m of moving) { m.o.updateWorldMatrix(true, false); const e = m.o.matrixWorld.elements, s = `${e[0].toFixed(2)}${e[5].toFixed(2)}${e[10].toFixed(2)}${e[12].toFixed(2)}${e[13].toFixed(2)}${e[14].toFixed(2)}${m.o.visible}`; if (m.s0 && m.s0 !== s || m.live) { m.live = true; if (m.g) { box.copy(m.g.boundingBox).applyMatrix4(m.o.matrixWorld); box.getCenter(P1); now.moved.push({ x: P1.x, z: P1.z, s, name: m.name }); } } m.s0 = s; }
  for (const p of now.props) if (!PROPS[p.name] && !done.has(`no ${p.name}`)) { done.add(`no ${p.name}`); flag('missing', p.name, now, null, 0, 'no such thing'); }
  for (const f of now.figs) {
    for (const p of [f.prop, f.prop2]) if (p && !PROPS[p.name] && !done.has(`no ${p.name}`)) { done.add(`no ${p.name}`); flag('missing', p.name, now, f, 0, `no such thing (in the hand of ${f.owner})`); }
    if (!f.animal && !done.has(`no ${f.arch} ${f.a.pose}`)) {
      done.add(`no ${f.arch} ${f.a.pose}`); const rig = ARCHETYPES[f.arch].rig;
      if (f.clip === 'stand' && !/^stand/.test(f.a.pose || 'stand')) flag('missing', `${f.a.pose} (${f.owner})`, now, f, 0, 'no such pose');
      else if (!SERVICE_RIGS.has(rig) && SERVICE_CLIPS[f.clip] && !SERVICE_ANY.has(f.clip) && !SERVICE_ALSO[rig]?.has(f.clip)) flag('missing', `${f.a.pose} (${f.owner})`, now, f, 0, `not baked for a ${rig}`);
    }
    samples++;
    if (f.animal || (only && !`${f.owner}|${f.pool}`.includes(only)) || (clipRe && !clipRe.test(f.clip))) continue;
    const W = WORK.filter((w) => w.re.test(f.clip)), k = keyFig(f);
    if (!f.C.stride && !done.has(`feet${f.owner}|${f.pool}|${f.X.toFixed(1)}|${f.Y.toFixed(1)}|${f.Z.toFixed(1)}`)) { done.add(`feet${f.owner}|${f.pool}|${f.X.toFixed(1)}|${f.Y.toFixed(1)}|${f.Z.toFixed(1)}`); judgeFeet(now, f); }
    if (f.laid && !done.has(`laid${JSON.stringify(f.laid)}`)) { done.add(`laid${JSON.stringify(f.laid)}`); judgeProp(now, { name: f.laid.name.split(':')[0], X: f.laid.at[0], Y: f.laid.at[1], Z: f.laid.at[2], h: f.laid.h }, f); }
    for (const w of W) {
      if (w.no) { flag('not judged', `${f.clip}: ${w.no}`, now, f, 0, f.owner); continue; }
      const kk = `${k}|${WORK.indexOf(w)}`;
      if (done.has(kk)) continue;
      if (/^reach/.test(f.clip) && !f.prop && !f.prop2) { pend.push({ now, f: { ...f }, w, kk }); continue; }
      done.add(kk); acts++;
      for (const r of judge(now, f, w)) if (r.kind === 'ok') OK[what(f)] = (OK[what(f)] || 0) + 1; else if (r.kind === 'none') flag('not judged', `${f.clip}: ${w.by === 'lands' ? 'the script names no place where it lands' : 'nothing seen in his hands before or after'}`, now, f, 0, `${f.owner}|${f.pool}`); else flag(r.kind, what(f), now, f, r.v, r.extra);
    }
  }
  // a hand that came up with something: judged where it was taken
  for (let i = pend.length - 1; i >= 0; i--) {
    const q = pend[i], g = now.figs.find((o) => o.slot === q.f.slot);
    if (g && (g.prop || g.prop2) && t - q.now.t < 0.12) { q.f.next = { prop: g.prop, prop2: g.prop2 }; done.add(q.kk); if (!done.has(`${q.kk}|${g.prop?.name}`)) { done.add(`${q.kk}|${g.prop?.name}`); acts++; const f2 = { ...q.f, prop: g.prop, prop2: g.prop2 }; for (const r of judge(q.now, f2, q.w)) if (r.kind === 'ok') OK[what(f2)] = (OK[what(f2)] || 0) + 1; else if (r.kind !== 'none') flag(r.kind, what(f2), q.now, f2, r.v, r.extra); } } else if (g && t - q.now.t < 0.12 && /^reach/.test(g.clip)) continue;
    pend.splice(i, 1);
  }
  if (!only && !clipRe || has('props')) for (const p of now.props) { const k = `${p.name}|${p.X.toFixed(2)}|${p.Y.toFixed(2)}|${p.Z.toFixed(2)}|${Math.round(p.h)}`; if (!done.has(k)) { done.add(k); judgeProp(now, p); } }
  if (!clipRe) longActs(only ? { ...now, figs: now.figs.filter((f) => f.animal || `${f.owner}|${f.pool}`.includes(only)) } : now);
  last = now;
}
for (const r of runs.values()) endRun(r, last);

console.log(`${DATE} ${C.time.dayType} ${C.time.occasions}: ${samples} figure samples, ${acts} acts measured, ${((Date.now() - t00) / 1000).toFixed(0)} s`);
for (const k of ['gap', 'deep', 'bare', 'apart', 'floating', 'sunk', 'hangs', 'stands', 'long', 'missing', 'not judged']) {
  const L = Object.entries(F[k] || {}).sort((a, b) => b[1].max - a[1].max);
  console.log(`${k.padEnd(10)} ${L.length} kinds, ${L.reduce((s, x) => s + x[1].n, 0)} times`);
  for (const [n, o] of L.slice(0, +arg('max', 60))) console.log(`   ${n}  x${o.n}${k === 'not judged' ? '' : `  ${o.max}`}  t ${o.t} #${o.i} @${o.at}  ${o.extra || ''}`);
}
if (has('ok')) { console.log('touches:'); for (const [k, n] of Object.entries(OK).sort()) console.log(`   ${k}  x${n}`); } else console.log(`touches    ${Object.keys(OK).length} kinds (--ok lists them)`);
if (arg('json')) writeFileSync(arg('json'), JSON.stringify({ F, OK }));
await S.close(); process.exit(0);
