// The six chambers of the Azarah (Middot 5:3–4; Yoma 19a, 25a; Rambam BhB 5:17; lock #7 — salt trio south,
// Gazit trio north): Lishkat HaGazit (a hewn-stone basilica half kodesh / half chol), Lishkat HaGolah (cistern and
// wheel), Lishkat HaEtz = Parhedrin (the Kohen Gadol's chamber, opening only to the chel), and Melach, Parvah (the KG's
// roof mikveh) and Medichin (its winding stair).
import { B, gridSolid, lathe, latheLocal } from './lib/geo.js';
import { shell, flight, spiral, lampStand, wallLamp } from './lib/parts.js';
import { classify, WALL_IN } from './masonry.js';
import { meshOf, Object3D, Group, Vector3, boxAt, finishLocal, mergeGeometries } from './lib/kit.js';
import { AMAH, m2w } from '../../core/units.js';
import { CylinderGeometry, TorusGeometry, TubeGeometry, CatmullRomCurve3, CircleGeometry, PlaneGeometry, SphereGeometry } from 'three';
import { WELL } from './well-plan.js';
import { Span, Coil } from '../rope.js';
import { Stream } from '../water-stream.js';
import { surface } from '../../people/contents.js';

export function buildChambers(C) {
  gazit(C);
  golah(C);
  etz(C);
  southTrio(C);
}

// ------------------------------------------------------------------------------------------------ Gazit
function gazit(C) {
  const e = C.el('azarah.chamber.gazit'), b = e.box, p = e.params;
  const Z = b.min[2], t = 1, top = b.max[2], ceil = top - 1;
  const split = p.dividingLine.x, cy = (b.min[1] + b.max[1]) / 2;
  const [dE, dW] = p.doors;
  // chamber doors 16 high under the 20-amah roof ⚙ (Middot 2:3's 20 × 10 needs a higher roof — asked of site-model);
  // a height given in site.js (doors[].z) wins
  const hDoor = dE.z ? dE.z[1] - dE.z[0] : 16;
  const doors = [
    B(dE.x - t - 0.01, dE.y[0], Z - 0.01, dE.x + 0.01, dE.y[1], Z + hDoor, { mat: 'marble_white' }),
    B(dW.x - 0.01, dW.y[0], Z - 0.01, dW.x + t + 0.01, dW.y[1], Z + hDoor, { mat: 'marble_white' }),
  ];
  // clerestory-height windows in the free south wall and the chol north wall ⚙ (chambers' windows unattested)
  const win = (x) => B(x - 1, b.min[1] - 0.01, Z + 12, x + 1, b.min[1] + t + 0.01, Z + 17, { mat: 'ashlar_plain' });
  doors.push(win(b.min[0] + 6), win(b.min[0] + 16), win(split + 7), win(split + 16));
  doors.push(B(b.min[0] + 6, b.max[1] - t - 0.01, Z + 12, b.min[0] + 8, b.max[1] + 0.01, Z + 17, { mat: 'ashlar_plain' }),
    B(b.min[0] + 14, b.max[1] - t - 0.01, Z + 12, b.min[0] + 16, b.max[1] + 0.01, Z + 17, { mat: 'ashlar_plain' }));
  // Tamid 5:3: niches where the kohanim laid their garments, "the uses of the vessels" written on them —
  // four per mishmar = 96, in two rows along the kodesh half's long walls (detail ≥ 1) ⚙
  if (C.d >= 1) {
    const n = 24, x0 = split + 0.4, dx = (b.max[0] - t - 0.4 - x0) / n;
    for (const [y, inward] of [[b.min[1] + t, -1], [b.max[1] - t, 1]]) for (const z0 of [Z + 1.6, Z + 3.0]) for (let i = 0; i < n; i++) {
      const x = x0 + dx * (i + 0.5);
      doors.push(B(x - dx * 0.36, inward < 0 ? y - 0.55 : y - 0.01, z0, x + dx * 0.36, inward < 0 ? y + 0.01 : y + 0.55, z0 + 1.05, { mat: 'ashlar_plain' }));
    }
  }
  shell(C, B(...b.min, ...b.max), { t, room: WALL_IN, ceil: 'ashlar_plain', floor: 'paving_azarah', top: 'roof_plaster', doors });
  // ---- the kodesh half: a basilica nave between two rows of marble columns carrying stone architraves (no wood in
  // the Azarah — Rambam BhB 1:9); the chol half: an open hall under cedar beams for the Sanhedrin ⚙
  const rows = [b.min[1] + t + 3.6, b.max[1] - t - 3.6];
  const colX = [split + 4, split + 10.5, split + 17];
  const colH = ceil - 1.6 - Z;
  for (const y of rows) for (const x of colX) C.column([x, y, Z], colH, 0.95);
  const arch = C.kit.m('marble_white', false, true);
  for (const y of rows) arch.box([split + 1.5, y - 0.7, ceil - 1.6], [b.max[0] - t, y + 0.7, ceil]);
  // cedar beams across the chol half (ends on the walls) and a marble beam on the kodesh line
  const cedar = C.kit.m('cedar', false, true);
  for (let x = b.min[0] + t + 1.5; x < split - 1; x += 2.6) cedar.box([x - 0.35, b.min[1] + t, ceil - 1.1], [x + 0.35, b.max[1] - t, ceil]);
  arch.box([split - 0.6, b.min[1] + t, ceil - 1.6], [split + 0.6, b.max[1] - t, ceil]);
  // rashei pispasin: projecting heads in the floor marking the line between kodesh and chol (Middot 1:6; lock #43)
  const ph = C.kit.m('marble_veined', false, true);
  for (let y = b.min[1] + t + 0.5; y < b.max[1] - t; y += 1) ph.box([split - 0.15, y - 0.15, Z], [split + 0.15, y + 0.15, Z + 0.07]);
  // ---- the Sanhedrin's semicircle "like half a round threshing floor, so they see one another" (Sanhedrin 4:3):
  // four stepped tiers of stone benches, open toward the chol door; ≥ 71 places at an amah each (EK's measure) ⚙.
  // Risers of one amah (tops 1, 2, 3, 4 above the floor) on treads of 1.1 (the last 1.05, to the side walls), so a man
  // seated on a bench (people's 'sit': a 1-amah seat) rests his feet on the bench below (world-4; were ½-amah rises)
  const [sx] = p.stations.sanhedrin;
  const cxy = [sx, cy];
  const rIn = [4.6, 5.7, 6.8, 7.9], rOut = Math.min(8.95, cy - b.min[1] - t - 0.05), tz = [1, 2, 3, 4];
  amphitheatre(C, cxy, Z, rIn, rOut, tz);
  // the nasi's seat at the apex, a little raised (+0.35) with a footstool of the same height before it, so his seat
  // too stands an amah over his feet; two scribes' desks before them (Sanhedrin 4:3) ⚙
  const seat = C.kit.m('marble_white', true, true);
  seat.box([sx + rIn[0] - 0.05, cy - 0.75, Z + tz[0]], [sx + rIn[0] + 0.7, cy + 0.75, Z + tz[0] + 0.35]);
  seat.box([sx + rIn[0] - 0.75, cy - 0.75, Z], [sx + rIn[0] - 0.05, cy + 0.75, Z + 0.35]);
  // the two scribes stand before them (Sanhedrin 4:3 "omdin lifneihem"): standing lecterns, sloped up toward the judges ⚙
  const wood = C.kit.m('cedar', true, true);
  for (const s of [-1, 1]) {
    const x = sx - 0.9, y = cy + s * 3;
    wood.box([x - 0.45, y - 0.35, Z], [x + 0.45, y + 0.35, Z + 0.15]);
    wood.box([x - 0.13, y - 0.13, Z + 0.15], [x + 0.13, y + 0.13, Z + 1.95]);
    wood.beam([x - 0.42, y, Z + 1.98], [x + 0.3, y, Z + 2.32], 1.0, 0.07);
    wood.box([x - 0.5, y - 0.5, Z + 1.9], [x - 0.42, y + 0.5, Z + 2.06]);
  }
  // lamps on stands at the column rows (the dawn lotteries were held before daylight — Tamid 1:2, 3:1)
  const lid = ['sw', 'se', 'nw', 'ne'];
  [[split + 1.8, rows[0] + 1.5], [b.max[0] - 3, rows[0] + 1.5], [split + 1.8, rows[1] - 1.5], [b.max[0] - 3, rows[1] - 1.5]]
    .forEach(([x, y], i) => lampStand(C, `courts.gazit.lamp-${lid[i]}`, x, y, Z, { schedule: 'night' }));
  // doors: cedar leaves (chamber doors ⚙)
  C.doorPair('azarah.chamber.gazit.east', 'cedarLeaf16', dE.y[0], dE.y[1], 'y', dE.x - 0.25, Z, [-1, 0], { open: 1, h: hDoor });
  C.doorPair('azarah.chamber.gazit.west', 'cedarLeaf16', dW.y[0], dW.y[1], 'y', dW.x + 0.25, Z, [1, 0], { open: 1, h: hDoor });
  // marble door-cases on the court (kodesh) and chel faces
  C.doorCase({ axis: 'x', at: b.max[0], out: 1, lo: dE.y[0], hi: dE.y[1], z0: Z, z1: Z + hDoor }, 0.8, 0.18);
  C.doorCase({ axis: 'x', at: b.min[0], out: -1, lo: dW.y[0], hi: dW.y[1], z0: Z, z1: Z + hDoor }, 0.8, 0.18);
  // the flight to the chel from the chol door (32 half-steps — EK I 202–215)
  const fl = C.el('azarah.chamber.gazit.flight');
  flight(C, { axis: 'x', head: b.min[0], dir: -1, c0: fl.box.min[1], c1: fl.box.max[1], steps: fl.params.steps, zTop: Z, underpass: fl.params.underpass });
  const [lx, ly] = p.stations.lottery;
  C.anchor('courts.gazit.lottery', [lx, ly, Z], 270, 'Lishkat HaGazit — the lottery (kodesh half)');
  C.anchor('courts.gazit.sanhedrin', [sx + rIn[0] + 0.35, cy, Z + tz[0] + 0.35], 270, 'Lishkat HaGazit — seat of the Sanhedrin (chol half)');
  // the benches as built, for the sim (sanhedrin.js GZ): centre [sx, cy], tiers' inner radii rIn, tops tz above Z
  C.anchor('courts.gazit.benches', [sx, cy, Z], 270, "Lishkat HaGazit — the Sanhedrin's benches (centre of the semicircle)", { rIn, rOut, tz, seat: tz[0] + 0.35, footstool: 0.35 });
  C.anchor('courts.chamber.gazit', [b.max[0] - 3, cy - 4, Z], 270, e.name.en);
  C.anchor('courts.gate.gazit.west', [b.min[0] - 2, cy, Z], 90, 'Lishkat HaGazit — the chol door');
}

/** stepped semicircular tiers about c (open toward −X), tops tz above floor Z */
function amphitheatre(C, c, Z, rIn, rOut, tz) {
  const m = C.kit.m('marble_white', true, true);
  const n = [16, 24, 32, 48][C.d] || 24;
  // profile in (r, z), outer polygon from the front-bottom up the steps to the back and down
  const prof = [[rIn[0], Z]];
  for (let k = 0; k < rIn.length; k++) {
    prof.push([rIn[k], Z + tz[k]]);
    prof.push([k + 1 < rIn.length ? rIn[k + 1] : rOut, Z + tz[k]]);
  }
  prof.push([rOut, Z]);
  const P = (r, z, a) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), z];
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI / 2 + (Math.PI * i) / n, a1 = -Math.PI / 2 + (Math.PI * (i + 1)) / n, am = (a0 + a1) / 2;
    for (let k = 0; k + 1 < prof.length; k++) {
      const [r0, z0] = prof[k], [r1, z1] = prof[k + 1];
      // segment normal in (r, z): rotate (dr, dz) by +90° (profile runs from the front up and back)
      const dr = r1 - r0, dz = z1 - z0;
      const nr = -dz, nz = dr;
      const hint = [Math.cos(am) * nr, Math.sin(am) * nr, nz];
      m.quadH(P(r0, z0, a0), P(r1, z1, a0), P(r1, z1, a1), P(r0, z0, a1), hint);
    }
  }
  // end caps on the diameter: both lie in the plane X = c[0] and face the open side (−X), so the hint is −X — poly()
  // projects on the hint's dominant axis, and a ±Y hint flattened them onto (X, Z), a line: no triangles (world-4-fix)
  for (const a of [-Math.PI / 2, Math.PI / 2]) m.poly(prof.map(([r, z]) => P(r, z, a)), [-1, 0, 0]);
}

// ------------------------------------------------------------------------------------------------ Golah
// "the Golah chamber — there the cistern stood with the wheel placed on it, and from there they supplied water to the
// whole Azarah" (Middot 5:4).
function golah(C) {
  const e = C.el('azarah.chamber.golah'), b = e.box, p = e.params;
  const Z = b.min[2], t = 1;
  const dr = p.door, zD = dr.z ? dr.z[1] : Z + 8;                // height from site.js (door.z) when given
  shell(C, B(...b.min, ...b.max), { t, room: 'ashlar_plain', floor: 'paving_azarah', top: 'roof_plaster',
    doors: [B(dr.x[0], b.min[1] - 0.01, Z - 0.01, dr.x[1], b.min[1] + t + 0.01, zD, { mat: 'marble_white' })] });
  // the leaf opens out and lies back by the wall: inward it would strike the well's curb, 2 amot from the door
  C.doorSingle('azarah.chamber.golah', 'cedarSmall4x8', [dr.x[0], b.min[1] - 0.12, Z], [1, 0], [-1, -0.2], dr.x[1] - dr.x[0], zD - Z, { open: 1, maxAngle: 168 * Math.PI / 180 });
  C.doorCase({ axis: 'y', at: b.min[1], out: -1, lo: dr.x[0], hi: dr.x[1], z0: Z, z1: zD }, 0.6, 0.16);
  // the cistern: plastered pit under the floor, mouth 3 × 3 with a stone curb (the sizes: well-plan.js)
  const cb = p.cistern.box, { cx, cy: cyy, mouth, curb, waterZ, trough: tr } = WELL;
  // carved out of the court's fill: the cistern chamber and its mouth through the pavement
  C.floorHoles.push(B(cx - mouth, cyy - mouth, cb.max[2] - 0.01, cx + mouth, cyy + mouth, Z + 0.01, { room: 'ashlar_plain' }));
  C.floorHoles.push(B(cb.min[0], cb.min[1], cb.min[2], cb.max[0], cb.max[1], cb.max[2], { room: 'plaster', floor: 'plaster', ceil: 'ashlar_plain' }));
  C.kit.m('water', false, false).box([cb.min[0], cb.min[1], waterZ], [cb.max[0], cb.max[1], waterZ], 'Z');
  // the curb (a raised stone collar round the mouth; narrower on the north, where the pail is taken in)
  C.kit.solid(gridSolid([B(cx - mouth - curb.w, cyy - mouth - curb.w, Z, cx + mouth + curb.w, cyy + mouth + curb.north, Z + curb.h, { top: 'marble_white', side: 'marble_white' })],
    [B(cx - mouth, cyy - mouth, Z - 0.1, cx + mouth, cyy + mouth, Z + curb.h + 0.1, { room: 'marble_white' })], classify), true, true);
  // the trough that takes the pail's water, and the open runnel from it along the walls, out under the south wall to the
  // court ("from there they supplied water to the whole Azarah") ⚙ form
  const { min: t0, max: t1, wall: tw, floor: tf, out } = tr, X = b.min[0] + t, yr = t1[1] - 0.45;
  C.kit.solid(gridSolid([B(...t0, ...t1, { top: 'marble_white', side: 'ashlar_plain' })], [B(t0[0] + tw, t0[1] + tw, Z + tf, t1[0] - tw, t1[1] - tw, t1[2] + 0.1, { room: 'marble_white', floor: 'marble_white' }),
    B(t0[0] - 0.1, yr - 0.09, out - 0.01, t0[0] + tw + 0.1, yr + 0.09, out + 0.22, { room: 'marble_white', floor: 'marble_white' })], classify), true, true);
  const rz = Z + 0.62, rb = [B(X, yr - 0.26, Z, t0[0], yr + 0.26, rz, { top: 'ashlar_plain', side: 'ashlar_plain' }), B(X, b.min[1] + t, Z, X + 0.52, yr + 0.26, rz, { top: 'ashlar_plain', side: 'ashlar_plain' })];
  C.kit.solid(gridSolid(rb, [B(X + 0.13, yr - 0.13, rz - 0.2, t0[0] - 0.02, yr + 0.13, rz + 0.1, { room: 'plaster', floor: 'plaster' }), B(X + 0.13, b.min[1] + t - 0.01, rz - 0.2, X + 0.39, yr + 0.13, rz + 0.1, { room: 'plaster', floor: 'plaster' })], classify), true, false);
  const run = C.kit.m('water', false, false);
  run.box([X + 0.13, yr - 0.13, rz - 0.12], [t0[0] - 0.02, yr + 0.13, rz - 0.12], 'Z'); run.box([X + 0.13, b.min[1] + t, rz - 0.12], [X + 0.39, yr - 0.13, rz - 0.12], 'Z');
  // ---- the wheel (galgal): two posts from the floor carry an axle along X over the mouth: a rope drum and a large hand-wheel ⚙ form
  const az = WELL.axleZ;
  const postX = [cx - mouth - 1.2, cx + mouth + 1.2];
  const posts = C.kit.m('cedar_v', true, true), sills = C.kit.m('cedar_v', false, true);
  for (const x of postX) {
    posts.box([x - 0.3, cyy - 0.3, Z], [x + 0.3, cyy + 0.3, az + 0.5]);
    // (the braces on the north: the wheelman stands by the east post's south side)
    sills.beam([x, cyy + 1.55, Z + 0.02], [x, cyy + 0.1, az - 0.9], 0.25, 0.25);
  }
  const A = AMAH, seg = [14, 20, 28, 36][C.d] ?? 20;
  const own = (g) => { const q = g.index ? g.toNonIndexed() : g; q.userData.mkUV = true; return q; };      // (toNonIndexed drops userData)
  // turned timber: the grain runs along it (u in metres), a whole number of the wood's rows goes round, no seam
  const log = (r, len, n = seg) => {
    const g = new CylinderGeometry(r * A, r * A, len * A, n, 1).rotateZ(Math.PI / 2), uv = g.attributes.uv, nr = g.attributes.normal, ps = g.attributes.position, rows = Math.max(1, Math.round((2 * Math.PI * r * A) / 0.5)) * 0.5;
    for (let i = 0; i < uv.count; i++) if (Math.abs(nr.getX(i)) > 0.5) uv.setXY(i, ps.getY(i), ps.getZ(i)); else uv.setXY(i, ps.getX(i), uv.getX(i) * rows);
    return own(g);
  };
  const parts = [log(0.16, postX[1] - postX[0] + 0.8, 10), log(WELL.drum.r, 2 * WELL.drum.half)];
  // flanges keep the rope on the drum
  for (const s of [-1, 1]) parts.push(log(WELL.drum.r + 0.16, 0.1).translate(s * (WELL.drum.half + 0.05) * A, 0, 0));
  const R = 2.1, wx = postX[1] - cx - 0.6;
  const rim = new TorusGeometry(R * A, 0.13 * A, 7, C.d >= 2 ? 40 : 26), ru = rim.attributes.uv;
  for (let i = 0; i < ru.count; i++) ru.setXY(i, ru.getX(i) * 6, ru.getY(i) * 0.5);        // (the grain round the rim)
  parts.push(own(rim).rotateY(Math.PI / 2).translate(wx * A, 0, 0));
  const bar = (r0, r1, w) => {                                             // a spoke: the grain along it
    const g = boxAt(-w * A, r0 * A, -w * A, w * A, r1 * A, w * A), uv = g.attributes.uv, ps = g.attributes.position, nr = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getY(i), Math.abs(nr.getX(i)) > 0.5 ? ps.getZ(i) : ps.getX(i));
    return own(g);
  };
  for (let i = 0; i < 8; i++) {
    parts.push(bar(-R, R, 0.08).rotateX((i * Math.PI) / 8).translate(wx * A, 0, 0));
    parts.push(bar(R - 0.1, R + 0.55, 0.06).rotateX((i * Math.PI) / 4).translate(wx * A, 0, 0));      // hand-spokes beyond the rim
  }
  const wheel = meshOf(C.kit, finishLocal(parts), 'cedar', 'courts:golah-wheel');
  const pivot = new Object3D();
  pivot.name = 'wheel:azarah.chamber.golah';
  pivot.position.copy(m2w(cx, cyy, az));
  pivot.add(wheel);
  wheel.matrixAutoUpdate = true;
  const well = wellTackle(C, wheel);
  pivot.userData = { kind: 'wheel', id: 'azarah.chamber.golah', axis: 'site X (world x)', angle: 0,
    spin(a) { pivot.userData.angle = a; wheel.rotation.x = a; return a; }, draw: well.draw };
  C.kit.group.add(pivot);
  C.ctx.movables.set(pivot.name, pivot);
  // an oil lamp on a bracket on the west wall, for the draws before dawn (fire 'service', dark until the sim lights it) ⚙
  wallLamp(C, 'courts.golah.lamp', b.min[0] + t, cyy - 2, Z + 4.4, [1, 0], { schedule: 'service', intensity: 0 });
  C.anchor('courts.chamber.golah', [cx, b.min[1] + t + 0.8, Z], 0, e.name.en);
}

/**
 * The rope, the pail and the water of the well, all placed from one state (well-plan.js wellAt): the coils on the drum (they
 * turn with it), the free rope, the pail on its bail, what is in it, what runs out of it, and the trough's level. rest = the
 * wheel's angle when the pail is at its lowest. draw(o, rest, s, near): near false leaves it all out (nobody can see it).
 */
function wellTackle(C, wheel) {
  const { ctx, kit } = C, A = AMAH, W = WELL, mats = ctx.mats, hi = C.d >= 2, COP = kit.mat('copper_worn', 'copper');
  const g = new Group(); g.name = 'courts:golah-well'; g.visible = false; g.matrixAutoUpdate = false;
  const span = new Span(mats.get('rope'), 'courts:well-rope', { length: (W.SPIN * W.R + 5) * A, r: W.rope.r * A, sides: hi ? 9 : 6, step: hi ? 0.04 : 0.06 });
  let coil = null;
  const mesh = (geo, key, name) => { const m = meshOf(kit, geo, key, name); m.castShadow = false; g.add(m); return m; };
  // the pail: staves, their hoops, the bail with the rope's knot on it (its own frame: the base's middle, y up; the bail's: its grip)
  const { h, r, base, bail } = W.pail, n = hi ? 20 : 14, at = (q) => base + (r - base) * q, th = 0.045;
  let staves = latheLocal([[0, 0], [base, 0], [r, h], [r - th, h], [at(0.09) - th, 0.05], [0, 0.05]], n);
  { const uv = staves.attributes.uv, m = staves.parameters.points.length, ps = staves.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getY(i), Math.floor(i / m) / n); staves = staves.toNonIndexed(); staves.userData.mkUV = true; }
  const pail = mesh(finishLocal([staves]), 'oak_milah', 'courts:well-pail');
  const hoops = mesh(finishLocal([0.12, 0.86].map((q) => new TorusGeometry((at(q) + 0.008) * A, 0.016 * A, 5, n).scale(1, 1, 2).rotateX(Math.PI / 2).translate(0, q * h * A, 0))), COP, 'courts:well-hoops');
  const arc = [-90, -60, -30, 0, 30, 60, 90].map((d) => new Vector3(0, (-bail + bail * Math.cos((d * Math.PI) / 180)) * A, r * Math.sin((d * Math.PI) / 180) * A));
  const handle = mesh(finishLocal([new TubeGeometry(new CatmullRomCurve3(arc), 14, 0.02 * A, 5)]), COP, 'courts:well-bail');
  const knot = mesh(finishLocal([new TorusGeometry(0.05 * A, W.rope.r * A, 6, 12).scale(1, 1.25, 1).translate(0, 0.035 * A, 0), new CylinderGeometry(0.058 * A, 0.052 * A, 0.16 * A, 8).translate(0, 0.17 * A, 0)]), 'rope', 'courts:well-knot');
  const water = mesh(new CircleGeometry(1, hi ? 24 : 14).rotateX(-Math.PI / 2), 'water', 'courts:well-pail-water'), t = W.trough;
  const level = mesh(new PlaneGeometry((t.max[0] - t.min[0] - 2 * t.wall) * A, (t.max[1] - t.min[1] - 2 * t.wall) * A).rotateX(-Math.PI / 2), 'water', 'courts:well-trough-water');
  const pour = new Stream(mats.get('water'), 'courts:well-pour', { rings: 10, sides: 8 }), spout = new Stream(mats.get('water'), 'courts:well-spout', { rings: 6, sides: 6 });
  // drops from its wet outside
  const nd = hi ? 9 : 6, drops = mesh(mergeGeometries(Array.from({ length: nd }, () => new SphereGeometry(1, 5, 4)), false), 'water', 'courts:well-drops');
  const unit = drops.geometry.attributes.position.array.slice(), per = unit.length / nd;
  drops.frustumCulled = false; drops.matrix.identity();
  g.add(span.mesh, pour.mesh, spout.mesh);
  kit.group.add(g);
  const I = { inside: [[at(0.09) - th, 0.05], [r - th, h]].map(([a, b]) => [a * A, b * A]) }, V = { liquid: true };
  level.matrix.makeTranslation(((t.min[0] + t.max[0]) / 2) * A, 0, (-(t.max[1] + t.min[1]) / 2) * A);
  const place = (m, x, y, z, q) => { const c = Math.cos(q), s = Math.sin(q); m.matrix.set(c, -s, 0, x, s, c, 0, y, 0, 0, 1, z, 0, 0, 0, 1); m.matrixWorldNeedsUpdate = true; };
  const yr = (t.max[1] - 0.45) * A;
  return { draw(o, rest, s, near) {
    g.visible = near;
    if (!coil) {                                                           // (rest is known when a man first works it)
      coil = new Coil(mats.get('rope'), 'courts:well-coil', { R: W.R * A, r: W.rope.r * A, pitch: W.rope.pitch * A, max: W.rope.dead + W.SPIN + 0.3, sides: hi ? 8 : 5, seg: hi ? 40 : 26,
        x0: (W.x0 - W.cx) * A - (W.rope.pitch * A * W.rope.dead) / (2 * Math.PI), phi: (u) => -Math.PI / 2 - rest + W.rope.dead - u });
      wheel.add(coil.mesh);
    }
    coil.mesh.visible = near;
    if (!near) return;
    coil.set(W.rope.dead + o.a);
    const x = o.P[0] * A, y = o.P[2] * A, z = -o.P[1] * A, q = (o.tilt * Math.PI) / 180, sn = Math.sin(q), cs = Math.cos(q);
    span.set(x, y + 0.2 * A, z, o.T[0] * A, o.T[2] * A, -o.T[1] * A);
    place(handle, x, y, z, 0); place(knot, x, y, z, 0);
    const bx = x + sn * h * A, by = y - bail * A - cs * h * A;
    place(pail, bx, by, z, q); place(hoops, bx, by, z, q);
    water.visible = o.tilt < 40 && surface(pail.matrix, I, V, o.fill, water.matrix.elements); water.matrixWorldNeedsUpdate = true;
    level.matrix.elements[13] = (W.Z + t.floor + o.trough) * A; level.matrixWorldNeedsUpdate = true;
    // over the lip: a broad sheet that draws together
    if (o.pour) { const lx = x - cs * (r - th) * A, ly = y - bail * A - sn * (r - th) * A; pour.set(lx, ly, z, -0.75, 0.05, (W.Z + t.floor + o.trough) * A, 0.022, 0.075, 1, 0, s); } else pour.mesh.visible = false;
    const flow = Math.min(1, Math.max(0.12, (o.trough - 0.13) / t.rise));
    spout.set((t.min[0] + 0.04) * A, (t.out + 0.05) * A, -yr, -0.3, 0, (W.Z + 0.5) * A, 0.012 + 0.012 * flow, 0.02 + 0.02 * flow, 1, 0, s);
    // the drops: each lets go of the base in its turn and falls
    drops.visible = o.drip > 0.02 && !o.pour;
    if (drops.visible) {
      const P = drops.geometry.attributes.position;
      for (let i = 0; i < nd; i++) {
        const T = 0.75 + 0.11 * i, k = (s + i * 0.37) % T, a = i * 2.4, fall = 4.9 * k * k, py = by - fall - 0.01, big = i / nd < o.drip && py > W.waterZ * A ? 0.0042 : 0, L = big * (1 + 4 * Math.min(1, k * 2));
        const px = bx + Math.cos(a) * base * A, pz = z + Math.sin(a) * base * A;
        for (let j = i * per; j < (i + 1) * per; j += 3) { P.array[j] = px + unit[j] * big; P.array[j + 1] = py + unit[j + 1] * L; P.array[j + 2] = pz + unit[j + 2] * big; }
      }
      P.needsUpdate = true;
    }
  } };
}

// ------------------------------------------------------------------------------------- Etz / Parhedrin
function etz(C) {
  const e = C.el('azarah.chamber.etz'), b = e.box, dr = e.params.door;
  const Z = b.min[2], t = 1, hDoor = dr.z ? dr.z[1] - dr.z[0] : 16;
  shell(C, B(...b.min, ...b.max), { t, room: 'plaster', ceil: 'cedar', floor: 'paving_azarah', top: 'roof_plaster',
    doors: [B(dr.x[0], b.max[1] - t - 0.01, Z - 0.01, dr.x[1], b.max[1] + 0.01, Z + hDoor, { mat: 'marble_white' })] });
  // leaves hung half an amah inside the chel face, clear of the mezuzah in the outer tefach of the doorway
  C.doorPair('azarah.chamber.etz', 'cedarLeaf16', dr.x[0], dr.x[1], 'x', b.max[1] - 0.5, Z, [0, -1], { open: 0, h: hDoor });
  C.doorCase({ axis: 'y', at: b.max[1], out: 1, lo: dr.x[0], hi: dr.x[1], z0: Z, z1: Z + hDoor }, 0.8, 0.18);
  const fl = C.el('azarah.chamber.etz.flight');
  flight(C, { axis: 'y', head: b.max[1], dir: 1, c0: fl.box.min[0], c1: fl.box.max[0], steps: fl.params.steps, zTop: Z, underpass: fl.params.underpass });
  // the only chamber with a mezuzah (Yoma 10a): on the right doorpost of one entering from the chel (the west jamb), in
  // the doorway's outer tefach (Menachot 33b), from the start of the upper third (Menachot 33a); a slim case proud of
  // the jamb face
  if (C.d >= 1) C.kit.m('cedar', false, false).box([dr.x[0], b.max[1] - 0.15, Z + hDoor * 2 / 3], [dr.x[0] + 0.08, b.max[1] - 0.04, Z + hDoor * 2 / 3 + 0.38]);
  // a dwelling: bed, table, chest, a lamp, a shelf and pegs ⚙ — the bed north-south (Rambam BhB 7:9 from Berachot 5b:
  // one sleeps only between north and south)
  const wood = C.kit.m('cedar', true, true), lin = C.kit.m('linen_white', false, true);
  wood.box([b.min[0] + t + 0.5, b.min[1] + t + 0.5, Z], [b.min[0] + t + 2.5, b.min[1] + t + 4.5, Z + 1.0]);
  lin.box([b.min[0] + t + 0.6, b.min[1] + t + 0.6, Z + 1.0], [b.min[0] + t + 2.4, b.min[1] + t + 4.4, Z + 1.25]);
  if (C.d >= 1) {
    // a shelf with two jugs on the east wall; pegs with a linen mantle on the west wall
    const xe = b.max[0] - t, xw = b.min[0] + t, shelfZ = Z + 3.6;
    wood.box([xe - 0.6, b.min[1] + t + 3.5, shelfZ], [xe, b.min[1] + t + 6.5, shelfZ + 0.12]);
    for (const y of [b.min[1] + t + 3.8, b.min[1] + t + 6.2]) C.kit.m('cedar', false, true).box([xe - 0.45, y - 0.06, shelfZ - 0.5], [xe, y + 0.06, shelfZ]);
    const jug = [[0, 0], [0.16, 0], [0.22, 0.1], [0.26, 0.35], [0.2, 0.58], [0.09, 0.7], [0.08, 0.86], [0.12, 0.9], [0, 0.88]];
    for (const y of [b.min[1] + t + 4.3, b.min[1] + t + 5.4]) C.kit.geo(lathe(jug, [xe - 0.3, y, shelfZ + 0.12], 10), C.kit.mat('terracotta', 'terrain_soil'), { collide: false });
    const peg = C.kit.m('cedar', false, true);
    for (const y of [b.min[1] + t + 6, b.min[1] + t + 7.2, b.min[1] + t + 8.4]) peg.beam([xw, y, Z + 4.4], [xw + 0.45, y, Z + 4.55], 0.1, 0.1);
    lin.box([xw + 0.12, b.min[1] + t + 5.5, Z + 2.4], [xw + 0.3, b.min[1] + t + 6.5, Z + 4.5]);
  }
  wood.box([b.min[0] + 12, b.min[1] + t + 3, Z], [b.min[0] + 16, b.min[1] + t + 5, Z + 1.6]);
  wood.box([b.max[0] - t - 4, b.min[1] + t + 0.3, Z], [b.max[0] - t - 1, b.min[1] + t + 1.8, Z + 1.4]);
  lampStand(C, 'courts.etz.lamp', b.min[0] + 10.5, b.min[1] + t + 1.5, Z, { schedule: 'night' });
  C.anchor('courts.chamber.etz', [(dr.x[0] + dr.x[1]) / 2, b.max[1] - t - 2, Z], 180, e.name.en);
  C.anchor('courts.gate.etz', [(dr.x[0] + dr.x[1]) / 2, b.max[1] + 2, Z], 180, 'Lishkat Parhedrin — its door to the chel');
}

// ------------------------------------------------------------------------------------------- south trio
function southTrio(C) {
  const Z = C.datums.azarah, t = 1;
  const med = C.el('azarah.chamber.medichin'), mes = med.params.mesibah.box;
  // the winding stair sized so a person passes (r 1.9 — a little past the site's 4 × 4 box) ⚙
  const sr = 1.9, sc = [mes.min[0] + 1 + sr + 0.05, mes.min[1] + 1 + sr + 0.05];
  for (const k of ['melach', 'parvah', 'medichin']) {
    const e = C.el(`azarah.chamber.${k}`), b = e.box;
    // the door as site.js records it (params.door.x / .z), else the as-built rule (10 wide where the chamber allows)
    const dr = e.params.door;
    const w = dr?.x ? dr.x[1] - dr.x[0] : Math.min(10, b.max[0] - b.min[0] - 6);
    const dx = dr?.x ? (dr.x[0] + dr.x[1]) / 2 : k === 'medichin' ? b.max[0] - t - 1 - w / 2 : (b.min[0] + b.max[0]) / 2;
    const holes = k === 'medichin' ? [B(sc[0] - sr, sc[1] - sr, b.max[2] - 1.01, sc[0] + sr, sc[1] + sr, b.max[2] + 0.01, { mat: 'ashlar_plain' })] : [];
    const hDoor = e.params.door?.z ? e.params.door.z[1] - e.params.door.z[0] : 16;   // 16 unless site.js gives it
    shell(C, B(...b.min, ...b.max), { t, room: 'ashlar_plain', floor: 'paving_azarah', top: 'paving_azarah',
      doors: [B(dx - w / 2, b.max[1] - t - 0.01, Z - 0.01, dx + w / 2, b.max[1] + 0.01, Z + hDoor, { mat: 'marble_white' })], holes });
    C.doorPair(`azarah.chamber.${k}`, w >= 10 ? 'cedarLeaf16' : 'cedarLeaf16n', dx - w / 2, dx + w / 2, 'x', b.max[1] - 0.25, Z, [0, -1], { open: 1, h: hDoor });
    C.doorCase({ axis: 'y', at: b.max[1], out: 1, lo: dx - w / 2, hi: dx + w / 2, z0: Z, z1: Z + hDoor }, 0.8, 0.18);
    C.anchor(`courts.chamber.${k}`, [dx, b.max[1] - t - 3, Z], 180, e.name.en);
    const r = { min: [b.min[0] + t, b.min[1] + t, Z], max: [b.max[0] - t, b.max[1] - t, b.max[2] - t] };
    if (k === 'melach') saltStore(C, r);
    if (k === 'parvah') {
      hides(C, r);
      // an oil lamp on a bracket on the east wall by the door, for the salting before the court's light (fire 'service') ⚙
      wallLamp(C, 'courts.parvah.lamp', r.max[0], r.max[1] - 1.2, Z + 4.4, [-1, 0], { schedule: 'service', intensity: 0 });
    }
    if (k === 'medichin') rinsers(C, r, { max: [sc[0] + sr + 0.2] });
  }
  // Middot 5:3: "from it a winding stair goes up to the roof of the Parvah"
  spiral(C, { c: sc, r1: sr - 0.05, z0: Z, z1: med.box.max[2], perTurn: 13, a0: 0, mat: 'steps_stone', topRect: [sc[0] - sr, sc[1] - sr, sc[0] + sr, sc[1] + sr] });
  // ---- the Parvah roof: the KG's Yom Kippur Beit HaTevilah, in kodesh (Yoma 31a; Middot 5:3); parapets round the roofs
  const pv = C.el('azarah.chamber.parvah'), pb = pv.box, wz = pv.params.roofMikveh.waterSurfaceZ, zr = pb.max[2];
  const mx0 = pb.min[0] + 5, mx1 = pb.max[0] - 5, my0 = pb.min[1] + 3, my1 = pb.max[1] - 3.5;
  const tank = B(mx0, my0, zr, mx1, my1, wz + 0.5, { top: 'ashlar_plain', side: 'ashlar_plain' });
  const tin = { min: [mx0 + 0.5, my0 + 0.5], max: [mx1 - 0.5, my1 - 0.5] };
  const wet = [];
  for (let c = 0; c < 5; c++) wet.push(B(tin.min[0] + 0.6 * c, tin.min[1], zr + 3 - 0.5 * c - (Math.abs(zr + 3 - 0.5 * c - wz) < 0.01 ? 0.04 : 0), tin.min[0] + 0.6 * (c + 1), tin.max[1], wz + 1, { room: 'plaster', floor: 'plaster' }));
  wet.push(B(tin.min[0] + 3, tin.min[1], zr, tin.max[0], tin.max[1], wz + 1, { room: 'plaster', floor: 'plaster' }));
  const outer = [];
  for (let j = 1; j <= 7; j++) outer.push(B(mx0 - 0.5 * (8 - j), my0 + 1, zr, mx0, my1 - 1, zr + 0.5 * j, { top: 'ashlar_plain', side: 'ashlar_plain' }));
  C.kit.solid(gridSolid([tank, ...outer], wet, classify), true, true);
  C.kit.m('water', false, false).box([tin.min[0], tin.min[1], wz], [tin.max[0], tin.max[1], wz], 'Z');
  // roof parapets of the Parvah–Medichin block (north, east, west edges)
  const x0 = pb.min[0], x1 = med.box.max[0], y1 = pb.max[1];
  const par = C.kit.m('ashlar_plain', true, true);
  par.box([x0, y1 - 0.4, zr], [x1, y1, zr + 2]);
  par.box([x0, pb.min[1], zr], [x0 + 0.4, y1 - 0.4, zr + 2]);
  par.box([x1 - 0.4, pb.min[1], zr], [x1, y1 - 0.4, zr + 2]);
  // the linen sheet spread between him and the people (Yoma 3:4) on poles along the north side: a movable,
  // 'curtain:azarah.chamber.parvah.screen', rolled to its poles except for his Yom Kippur immersions
  const pole = C.kit.m('cedar_v', false, true);
  for (const x of [mx0 - 3, mx1 + 0.5]) pole.box([x - 0.12, my1 + 0.6, zr], [x + 0.12, my1 + 0.84, zr + 5]);
  C.screen('azarah.chamber.parvah.screen', [mx0 - 3, my1 + 0.72, zr + 0.5], [1, 0], mx1 + 0.5 - (mx0 - 3), 4.3, "The Kohen Gadol's linen sheet (Parvah roof)");
  C.anchor('courts.parvah.roof-mikveh', [mx1 + 1.5, (my0 + my1) / 2, zr], 270, 'The Kohen Gadol\'s Beit HaTevilah on the Parvah roof');
}

function saltStore(C, r) {
  // heaps of salt in bins (Middot 5:3: salt for the korbanot)
  const z = r.min[2], stone = C.kit.m('ashlar_plain', true, true);
  for (let i = 0; i < 3; i++) {
    const x0 = r.min[0] + 0.5 + i * 6;
    stone.box([x0, r.min[1], z], [x0 + 5, r.min[1] + 0.4, z + 1.2]);
    C.kit.geo(lathe([[0, 0], [2.0, 0], [1.4, 0.6], [0.5, 1.15], [0, 1.25]], [x0 + 2.5, r.min[1] + 2.4, z], C.d >= 2 ? 18 : 10), 'plaster', { collide: true });
  }
}
function hides(C, r) {
  // racks with the hides of kodashim being salted (Middot 5:3): each hide hangs over a pole in two flaps, its outline a
  // flayed hide with leg flaps ⚙
  const z = r.min[2], wood = C.kit.m('cedar', false, true), hide = C.kit.m(C.kit.mat('leather', 'olive_wood'), false, true);
  let s = 5;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
  const nu = C.d >= 2 ? 34 : 22, nv = C.d >= 2 ? 12 : 7;
  // hung by its backbone: along the pole from the neck to the tail's stub; down each side the belly's edge with the flaps
  // of a foreleg and a hind leg; slack folds that open downward, the drying edge curling out. A sheet with two faces.
  const flap = (x0, y, zr, side, sc, long) => {
    const k = [rnd(), rnd(), rnd(), rnd()], W = 2.15 * sc, P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, edge = 0.035 * Math.sin(u * 17 + k[0] * 9) + 0.02 * Math.sin(u * 37 + k[1] * 7);
      const len = sc * long * (1.5 + edge + 0.42 * bump(Math.abs(u - 0.2 - 0.04 * k[2]) ** 1.6, 0, 0.045) + 0.5 * bump(Math.abs(u - 0.8 - 0.04 * k[3]) ** 1.6, 0, 0.05) - 0.3 * bump(u, 0, 0.07) - 0.34 * bump(u, 1, 0.06));
      const waist = 1 - 0.13 * Math.sin(Math.PI * Math.min(1, v * 1.25)) + 0.1 * v * v;      // drawn in under the pole, wider at the legs
      const fold = v * (0.09 * Math.sin(u * 7.5 + k[0] * 6.3) + 0.03 * Math.sin(u * 19 + k[2] * 6.3));
      const round = 0.115 * Math.min(1, v * 9), curl = 0.2 * Math.max(0, v - 0.82) * (1 + Math.sin(u * 15 + k[1] * 6));
      P.push([x0 + W * (0.5 + (u - 0.5) * waist), y + side * (round + fold * 0.8 + 0.04 * v + curl), zr + 0.012 - 0.03 * Math.min(1, v * 9) - v * len]);
    }
    const at = (i, j) => P[Math.min(nv, Math.max(0, j)) * (nu + 1) + Math.min(nu, Math.max(0, i))];
    const N = P.map((_, q) => {
      const i = q % (nu + 1), j = Math.floor(q / (nu + 1)), a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1);
      const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
      const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = (Math.hypot(...n) || 1) * (n[1] * side < 0 ? -1 : 1);
      return n.map((x) => x / l);
    });
    const neg = (n) => [-n[0], -n[1], -n[2]], inn = (p, n) => [p[0] - n[0] * 0.012, p[1] - n[1] * 0.012, p[2] - n[2] * 0.012];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const q = [j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i];
      const T = side < 0 ? [[0, 2, 1], [0, 3, 2]] : [[0, 1, 2], [0, 2, 3]];
      for (const [a, b, c] of T) {
        const [A, B2, D] = [q[a], q[b], q[c]];
        hide.triN(P[A], P[B2], P[D], N[A], N[B2], N[D]);
        hide.triN(inn(P[A], N[A]), inn(P[D], N[D]), inn(P[B2], N[B2]), neg(N[A]), neg(N[D]), neg(N[B2]));
      }
    }
  };
  // two tables for the salting, before the racks (their men and what lies on them: sim/choreo/g4/hides.js TABLES) ⚙
  const top = C.kit.m('cedar', true, true), leg = C.kit.m('cedar_v', true, true);
  for (const x of [123.6, 136.9]) {
    top.box([x - 1.75, 270.9, z + 1.58], [x + 1.75, 272.6, z + 1.7]);
    for (const sx of [-1.55, 1.55]) for (const y of [271.05, 272.45]) leg.box([x + sx - 0.09, y - 0.09, z], [x + sx + 0.09, y + 0.09, z + 1.58]);
  }
  for (let i = 0; i < 2; i++) {
    const y = r.min[1] + 1.5 + i * 3, zr = z + 3.4;
    wood.box([r.min[0] + 1, y - 0.1, z + 3.2], [r.max[0] - 1, y + 0.1, zr]);
    for (const x of [r.min[0] + 1, r.max[0] - 1.2]) wood.box([x, y - 0.1, z], [x + 0.2, y + 0.1, zr]);
    C.kit.block([r.min[0] + 1, y - 0.3, z], [r.max[0] - 1, y + 0.3, zr]);
    for (let k = 0; k < 6; k++) {
      const x0 = r.min[0] + 2 + k * 2.6, sc = 0.85 + rnd() * 0.25;
      flap(x0, y, zr, 1, sc, 1); flap(x0, y, zr, -1, sc, 0.8 + rnd() * 0.15);
    }
  }
}
function rinsers(C, r, mes) {
  // marble tables and a stone trough with running water for rinsing the innards (Middot 5:3) ⚙
  const z = r.min[2];
  const m = C.kit.m('marble_white', true, true);
  m.box([mes.max[0] + 0.5, r.min[1] + 1, z], [r.max[0] - 0.5, r.min[1] + 2.6, z + 1.6]);
  m.box([mes.max[0] + 0.5, r.min[1] + 5.5, z], [r.max[0] - 0.5, r.min[1] + 7, z + 1.6]);
  const trough = gridSolid([B(r.min[0] + 0.2, r.max[1] - 1.8, z, mes.max[0] - 0.2, r.max[1] - 0.2, z + 1.2, { top: 'marble_white', side: 'marble_white' })],
    [B(r.min[0] + 0.5, r.max[1] - 1.5, z + 0.4, mes.max[0] - 0.5, r.max[1] - 0.5, z + 1.3, { room: 'marble_white' })], classify);
  C.kit.solid(trough, true, true);
  C.kit.m('water', false, false).box([r.min[0] + 0.5, r.max[1] - 1.5, z + 1.0], [mes.max[0] - 0.5, r.max[1] - 0.5, z + 1.0], 'Z');
}
