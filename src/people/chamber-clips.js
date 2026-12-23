// The poses of the work in the chambers (chamber.js adds them once the first view stands). clips.js hands its helpers in.
//   draw_pail   the fellow of the wheelman at the well (world/courts/well-plan.js): his left hand takes the pail by its bail
//               as it hangs over the mouth and brings it in over the trough, his right goes under its base and tips it; he
//               gives it back to the rope. Phase = the seconds of TAKE / HOLD.end: the pail is placed by the same plan, so that
//               his hands are where it is. Scale 1.
//   reach_near, reach_fore, reach_two, reach_over   a cake (or two) laid on a table 1.7 amot high or taken from it, a basin far
//               over it: down by 0.38, the thing changes hands at 0.55 (sim/lib/hands.js), up from 0.68. LAY = where it lies.
//   lift_n      a thing taken up or set down on both palms, LIFT.y[n] over his floor; spread: a hide laid open on a table
//   slab_lift, slab_keys   the slab over the keys of the Azarah raised by its ring (0 → 1; back = laid down), the keys taken or hung
//               under it (SLAB)
//   pat         a lump of dough patted flat (LAY.x, LAY.near); break_bread: a cake parted at 0.5, a half in each hand
//   log_look, log_c_n, log_good_n, log_bad_n   the sorter of the wood on his seat: a billet turned over on his knees, taken from
//               the heap before him, laid on the good heap at his left or the wormy one at his right (SORT)
//   knead_high, knead_hide   dough kneaded, a hide rubbed with salt, on a table 1.7 amot high; reach_table_high: a jug there
//   torch_*     a torch taken from the floor, held into the fire until it catches, given from hand to hand (0.5), two of them
//               pushed into the mouth of a hearth; torch_2: one in each hand (TORCH)
//   pestle_take, pound, grind_pestle   the pestle that leans in the mortar taken in both hands (0.5; back = left leaning in it), brought down
//               on the spices, and led round in the bowl under his weight (PESTLE; one man, scale 1)
import { Vector3 } from 'three';
import { smooth } from './util.js';
import { WELL, HOLD, TAKE, wellAt, wellState, toMan } from '../world/courts/well-plan.js';
import { AMAH } from '../core/units.js';

const V = (x, y, z) => new Vector3(x, y, z);
const D2R = Math.PI / 180;

/** a flat thing laid on a table or taken from it, held under the palm: where it lies (m, figure frame) and the table's height */
export const LAY = { x: 0.05, near: 0.42, fore: 0.57, top: 0.816, thick: 0.013, two: 0.19, twoZ: 0.42, over: 0.7 };
/** the sorter's seat among his heaps (wood, Middot 2:5): each heap's middle in his frame (m; the logs lie across before him),
 *  the billets two on two as firewood_n has them: [along z, height of the billet's middle] */
export const SORT = { heap: { c: [0, -0.86], good: [-0.62, -0.62], bad: [0.6, -0.6] }, turn: { c: 0, good: 34, bad: -34 }, slot: [[-0.078, 0.071], [0.08, 0.074], [0.07, 0.205], [-0.074, 0.207]], lap: [0.02, 0.7, -0.28], grip: 0.16, top: 0.057 };

/** a thing lifted on both palms or set down: how far before him its middle is, and the heights it stands on (m) */
export const LIFT = { z: 0.5, x: 0.17, y: [0.03, 0.155, 0.28, 0.42, 0.58, 0.8, 1.05, 1.28] };
/** the lift for a height (m over his floor) */
export const liftFor = (y) => { let b = 0; LIFT.y.forEach((v, i) => { if (Math.abs(v - y) < Math.abs(LIFT.y[b] - y)) b = i; }); return `lift_${b}`; };

/** a pestle in its mortar on a table 1.7 amot high (courts/azarah.js MORTAR): z = the bowl's middle before him, y = the spices in it over
 *  his floor, held = where the left and the right hand close on it above its foot, lean = how it rests against the lip, its foot at `foot`
 *  (m; degrees) ⚙ */
export const PESTLE = { z: -0.456, y: 0.932, held: [0.235, 0.335], len: 0.44, r: 0.03, lean: 45, foot: [0.018, 0.018], up: 0.12, ring: 0.055 };

/** a seat (clip sit_down): how far before it his feet stand (m), and the minutes he takes to it */
export const SIT = { feet: 0.42, min: 0.037 };

/** the nazirites' chamber: the middle of a pot on its hearth stones, `pot` before the man at it (its near lip 0.48 before him, 1.18 over his
 *  floor); the seated man's head `head` before the one who shaves him; a thing on a bench or a low hearth `bench` / `low` before him */
export const NAZIR = { pot: 0.95, head: 0.56, bench: [0.1, 0.5], low: [0.1, 0.5], sink: 0.98 };

/** a torch (m, the man's frame: x to his right, y over the floor, z ahead): where its middle lies on the floor, its head to his left; his
 *  fist as he holds it into the fire and which way the shaft points; how he pushes two into a hearth's mouth, and how far; where one is given */
export const TORCH = { lie: [0.06, 0.036, 0.44], fire: [0.1, 0.76, 0.4], dip: [-0.12, -0.6, -0.79], feed: [0.1, 0.27, 0.6], push: 0.16, give: [1.2, 0.36] };

/**
 * The keys slab of Beit HaMoked (Middot 1:9; world/courts/moked.js keysSlab) before a man on his knees (m, his frame: z ahead, y over
 * the floor): the edge it turns on, the ring's and the near edge's distance from it, where the keys lie on their chain. He kneels
 * `kneel` amot before its middle. up(p) = how far it is raised (0–1, 1 = 80°) at the phase p of slab_lift.
 */
export const SLAB = { kneel: 0.65, pivot: 0.542, ring: 0.375, edge: 0.461, keys: [0.03, -0.11, -0.46], grip: 0.22, up: (p) => smooth(SLAB.grip, 1, p) };

/**
 * A man at the leaf of a gate (sim/lib/leaf.js): the ring in one fist, the other palm flat on the stile. The ring lies
 * `ahead` before him and `lat` to the side of that hand (m); the clip's phase = the ring's height over his feet, y[0]..y[1]: a
 * step under him lowers him, not his hand on the ring. leaf_r: the ring at his right.
 * leaf_wide_r, _l: farther to the side (`wide`), where he stands past the leaf's free edge.
 */
export const LEAF_HOLD = { ahead: 0.42, lat: 0.17, y: [0.8, 1.5], palm: [-0.03, 0.2], one: 0.06, wide: 0.3 };

export function chamberClips({ bladeL, stance, fist, openHand, palmUp, breathe, keySit, keyKneel, armHang, walkBody, kneadAt }) {
  // a thing set down or taken up at the height y (m; as people's reach_down: down by 0.38, it changes hands at 0.55, up from 0.68)
  const reachClip = (y, dy, pp, ln, ch, pz, z) => ({
    frames: 32, loop: false, rate: 1 / 4, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, e = smooth(0, 0.38, ph) * (1 - smooth(0.68, 0.98, ph));
      stance(P, r, { noLegs: true, dy: dy * k * e, pz: pz * k * e, pp: pp * e, lean: ln * e, chest: ch * e, cy: 6 * e, neck: 8 * e, head: -6 * e });
      for (const [s, g] of [['r', 1], ['l', -1]]) { const w = r.dims.hipX * 1.02 + 0.012; P.leg(s, V(g * (w + 0.05 * e * (dy < -0.2) * k), r.dims.ankleY, -0.03 * e * k), { yaw: 7, knee: [g * 0.35 * e, 0.3 * e, -1] }); }
      fist(P, r, 'r', V(0.2 * k, 0.8 * k, -0.12 * k).lerp(V(0.1 * k, y * k, z * k), e), V(0, 1, -0.04), V(-0.25, 0, -1), { curl: 70, icurl: 66, thumb: 34, elbow: [0.6, -0.6, 0.5] });
      armHang(P, 'l', { flex: 6 + 34 * e, elbow: 16 + 26 * e });
    },
  });
  const down = (ph, a = 0.38, b = 0.68) => smooth(0, a, ph) * (1 - smooth(b, 0.98, ph));
  // ---- a flat thing under the right palm: 'near' / 'fore' = how far before him it lies
  const lay = (far) => ({
    frames: 28, loop: false, rate: 1 / 2.6, grip: 'palm', hand: 'r',
    fn(P, r, ph) {
      const e = down(ph), q = far ? 1 : 0.55;
      stance(P, r, { pz: 0.05 * q * e, pp: -14 * q * e, lean: -15 * q * e - 2, chest: -8 * q * e, cy: 5 * e, neck: 5 * e, head: -14 * e - 4, rz: 0.02, lz: -0.02 });
      const c = V(0.17, 1.0, -0.27).lerp(V(LAY.x, LAY.top + LAY.thick, far ? -LAY.fore : -LAY.near), e);
      c.y += 0.05 * Math.sin(Math.PI * e) * (1 - e);
      fist(P, r, 'r', c, V(1, 0.3, -0.1).lerp(V(-1, 0.05, -0.12), e), V(-0.1, 0.1, -1).lerp(V(-0.12, -0.06, -1), e), { curl: 22 - 8 * e, icurl: 14 - 6 * e, thumb: 16, elbow: [0.6, -0.9, 0.4] });
      openHand(P, 'l', V(-0.17, 0.92, -0.2).lerp(V(-0.22, LAY.top + 0.05, -0.27), e), V(1, 0.15, -0.3), V(0.15, -0.25, -1), { curl: 22, icurl: 14, thumb: 14, elbow: [0.6, -0.9, 0.5] });
    },
  });
  // ---- two halves laid at once on two dishes side by side
  const layTwo = {
    frames: 28, loop: false, rate: 1 / 2.6, grip: 'pair', pairGrip: 'palm',
    fn(P, r, ph) {
      const e = down(ph);
      stance(P, r, { pz: 0.03 * e, pp: -9 * e, lean: -10 * e - 2, chest: -6 * e, neck: 4 * e, head: -14 * e - 4 });
      for (const [s, g] of [['r', 1], ['l', -1]]) fist(P, r, s, V(g * 0.1, 1.06, -0.28).lerp(V(g * LAY.two, LAY.top + LAY.thick + 0.012, -LAY.twoZ), e), V(g, 0.3, -0.1).lerp(V(-g, 0.05, -0.1), e), V(-g * 0.2, 0.1, -1).lerp(V(0, -0.06, -1), e), { curl: 24 - 8 * e, icurl: 16 - 6 * e, thumb: 16, elbow: [0.6, -0.9, 0.4] });
    },
  };
  // ---- a cake broken in two before him: phase 0.5 = it parts
  const breakBread = {
    frames: 24, loop: false, rate: 1 / 1.6, grip: 'pair', pairGrip: 'palm',
    fn(P, r, ph) {
      const w = smooth(0.2, 0.5, ph), o = smooth(0.5, 0.75, ph), g0 = 0.034 + 0.066 * o;
      stance(P, r, { lean: -3, chest: -3, head: -20 });
      for (const [s, g] of [['r', 1], ['l', -1]]) fist(P, r, s, V(g * g0, 1.06, -0.28), V(g, 0.3 + 0.7 * w * (1 - o), -0.1), V(-g * 0.35, 0.1, -1), { curl: 34, icurl: 22, thumb: 34, elbow: [0.6, -0.9, 0.3] });
    },
  };
  // ---- a lump patted flat into a round cake, hand beside hand, turned a little between
  const pat = {
    frames: 24, loop: true, rate: 0.8,
    fn(P, r, ph) {
      const a = smooth(0.05, 0.2, ph) * (1 - smooth(0.24, 0.42, ph)), b = smooth(0.55, 0.7, ph) * (1 - smooth(0.74, 0.92, ph)), t = Math.sin(ph * 2 * Math.PI);
      stance(P, r, { pp: -5, lean: -13 - 2 * (a + b), chest: -7, head: -16, neck: 3 });
      for (const [s, g, q] of [['r', 1, a], ['l', -1, b]]) fist(P, r, s, V(LAY.x + g * (0.034 + 0.01 * t * g), LAY.top + 0.05 - 0.03 * q, -LAY.near + 0.012), V(-g, 0.06, -0.12), V(-g * 0.12, -0.12, -1), { curl: 12, icurl: 8, thumb: 12, elbow: [0.75, -0.7, 0.4] });
      breathe(P, ph);
    },
  };
  // ---- a basin set down far over a wide table, or taken from there
  const over = {
    frames: 32, loop: false, rate: 1 / 4, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const e = down(ph);
      stance(P, r, { pz: 0.07 * e, pp: -22 * e, lean: -22 * e, chest: -10 * e, cy: 8 * e, neck: 10 * e, head: -12 * e });
      fist(P, r, 'r', V(0.2, 0.93, -0.27).lerp(V(0.1, LAY.top + 0.045, -LAY.over), e), V(0, 1, -0.04), V(-0.25, 0, -1), { curl: 70, icurl: 66, thumb: 34, elbow: [0.6, -0.6, 0.5] });
      openHand(P, 'l', V(-0.2, 0.86, -0.12).lerp(V(-0.2, LAY.top + 0.055, -0.3), e), V(1, 0.1, -0.3), V(0.1, -0.35, -1), { curl: 14, icurl: 10, thumb: 12, elbow: [0.7, -0.7, 0.5] });
    },
  };
  // ---- the wood: sitting, a billet across before him, the right fist on it, the left hand under or along it
  const logArms = (P, r, c, roll, slide = 0, onTop = 0, turn = 0) => {
    const t = turn * D2R, ax = V(-Math.cos(t), 0, Math.sin(t)), f = V(0, -Math.sin(roll), -Math.cos(roll)).applyAxisAngle(V(0, 1, 0), t);
    // (the billet's axis lies `top` below the fist's middle, the prop's own grip: props.js billet)
    fist(P, r, 'r', c.clone().addScaledVector(ax, -SORT.grip).addScaledVector(new Vector3().crossVectors(f, ax).normalize(), SORT.top), ax, f, { curl: 60, icurl: 46, thumb: 26, elbow: [0.8, -0.8, 0.2] });
    const u = onTop > 0.5 ? 1 : -1, l = c.clone().addScaledVector(ax, 0.13 + slide).add(V(0, u * 0.074, 0));
    fist(P, r, 'l', l, u > 0 ? V(0.6, 0, -0.6) : V(-0.9, 0.1, -0.4), u > 0 ? V(0.2, -0.05, -1) : V(0.3, 0, -1), { curl: 26, icurl: 20, thumb: 20, elbow: [0.8, -0.8, 0.2] });
  };
  const toLog = (where, q) => ({
    frames: 22, loop: false, rate: 1 / 3, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const e = down(ph, 0.42, 0.62), [hx, hz] = SORT.heap[where], [dz, y] = SORT.slot[q], T = SORT.turn[where], low = smooth(0.35, 0.05, y) * 6;
      const s = Math.sin(T * D2R), c0 = Math.cos(T * D2R);
      keySit(P, r);
      P.rot('pelvis', -16 * e, T * 0.18 * e, 0); P.rot('spine', 4 - (36 + low) * e, T * 0.36 * e, 0); P.rot('chest', -2 - 20 * e, T * 0.36 * e, 0); P.rot('neck', 4 + 6 * e, T * 0.05 * e, 0); P.rot('head', -14 - 4 * e, T * 0.05 * e, 0);
      const c = V(...SORT.lap).lerp(V(hx + dz * s, y, hz + dz * c0), e); c.y += 0.12 * Math.sin(Math.PI * e);
      logArms(P, r, c, 0.5, 0, 0.6 * e + 0.2, T * e);
    },
  });
  const look = {
    frames: 72, loop: true, rate: 1 / 9, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const w = ph * 2 * Math.PI, near = smooth(0.5, 0.62, ph) * (1 - smooth(0.78, 0.9, ph));
      keySit(P, r);
      P.rot('spine', 2 - 5 * near, 0, 0); P.rot('chest', -4 - 6 * near, 0, 0); P.rot('head', -22 - 6 * near, 6 * Math.sin(w), 0);
      logArms(P, r, V(SORT.lap[0], SORT.lap[1] + 0.05 * near, SORT.lap[2]), 0.5 + 0.75 * Math.sin(w), 0.05 * Math.sin(2 * w), 0);
      breathe(P, (ph * 3) % 1);
    },
  };
  const logs = { log_look: look };
  for (const w of ['c', 'good']) for (let q = 0; q < 4; q++) logs[`log_${w}_${q}`] = toLog(w, q);
  for (let q = 0; q < 2; q++) logs[`log_bad_${q}`] = toLog('bad', q);
  // ---- both palms under a thing: from before his chest (the hands of 'carry') down to where it stands and up
  const lift = (y) => ({
    frames: 22, loop: false, rate: 1 / 2.4, grip: 'palm', hand: 'r',
    fn(P, r, ph) {
      const e = down(ph, 0.42, 0.62), low = Math.max(0, Math.min(1, (0.95 - y) / 0.92)), hi = Math.max(0, y - 0.95);
      stance(P, r, { noLegs: true, dy: -0.52 * low * low * e, pz: 0.19 * low * e, pp: -34 * low * e, lean: -3 - 22 * low * e, chest: -3 - 14 * low * e, head: -8 + 10 * hi * e, neck: 6 * low * e });
      for (const [s, g] of [['r', 1], ['l', -1]]) { const w = r.dims.hipX * 1.02 + 0.012; P.leg(s, V(g * (w + 0.05 * e * low), r.dims.ankleY, -0.03 * e), { yaw: 7, knee: [g * (0.2 + 0.35 * low) * e, 0.3 * e, -1] }); }
      for (const [s, g] of [['r', 1], ['l', -1]]) fist(P, r, s, V(g * 0.15, 0.975, -0.27).lerp(V(g * LIFT.x, y + 0.004, -LIFT.z + 0.02), e), V(g, 0.12, 0), V(-g * 0.35 * (1 - e), 0.05 - 0.14 * e, -1), { curl: 14, icurl: 10, thumb: 20, elbow: [0.55, -1, 0.5] });
    },
  });
  // ---- a hide or a cloth laid open on a table: the hands go out from its middle, first across, then away from him
  const spread = {
    frames: 32, loop: false, rate: 1 / 3.2,
    fn(P, r, ph) {
      const a = smooth(0.08, 0.42, ph), b = smooth(0.5, 0.86, ph), out = smooth(0.9, 1, ph), e = smooth(0, 0.08, ph) * (1 - out);
      stance(P, r, { pp: -7 * e - 6 * b * e, lean: -12 * e - 6 * b * e, chest: -7 * e, head: -14, neck: 3 });
      for (const [s, g] of [['r', 1], ['l', -1]]) fist(P, r, s, V(g * 0.2, 0.95, -0.24).lerp(V(g * (0.08 + 0.3 * a - 0.08 * b), LAY.top + 0.02 + 0.05 * Math.sin(Math.PI * a) * (1 - b), -0.36 - 0.2 * b), e), V(-g, 0.06, -0.1), V(g * 0.2, -0.14, -1), { curl: 20, icurl: 14, thumb: 20, elbow: [0.8, -0.8, 0.3] });
    },
  };
  // ---- the slab over the keys: raised by its ring, then by its edge, and tipped up on its far side; phase 1 = it stands at 80°
  const slabAt = (d, a, n = 0) => V(0, d * Math.sin(a) + n * Math.cos(a), -(SLAB.pivot - d * Math.cos(a) + n * Math.sin(a)));
  const bend = (P, r, e, dip = 0) => {
    keyKneel(P, r);
    P.addOff('pelvis', 0, 0, 0.03 * e - 0.02);
    P.rot('pelvis', -44 * e - 8 * dip, 0, 0); P.rot('spine', -32 * e - 10 * dip, 0, 0); P.rot('chest', -22 * e - 6 * dip, 0, -12 * dip); P.rot('neck', 14 * e, 0, 0); P.rot('head', -6 + 10 * e, 0, 0);
    for (const s of ['l', 'r']) P.rot(`thigh_${s}`, -2 + 44 * e + 8 * dip, 0, 0);
  };
  const onEdge = (P, r, s, g, a, k) => fist(P, r, s, slabAt(SLAB.edge + 0.018, a).add(V(g * 0.12, 0, 0)).lerp(V(g * 0.13, 0.42, -0.2), 1 - k), V(g, 0.1, 0), V(0, Math.cos(a) * 0.2 + 0.5, -Math.sin(a) - 0.3), { curl: 58, icurl: 50, thumb: 30, elbow: [0.8, -0.5, 0.6] });
  const slabLift = {
    frames: 40, loop: false, rate: 1 / 5,
    fn(P, r, ph) {
      const a = 80 * D2R * SLAB.up(ph), go = smooth(0, SLAB.grip - 0.03, ph), up = a / (80 * D2R), low = go * (1 - 0.62 * up);
      bend(P, r, low);
      const l = smooth(0.2, 0.36, up), q = smooth(0.42, 0.62, up);
      onEdge(P, r, 'l', -1, a, l);
      const ring = slabAt(SLAB.ring, a, 0.035).add(V(0.0, 0, 0)), edge = slabAt(SLAB.edge + 0.018, a).add(V(0.12, 0, 0)), c = V(0.13, 0.42, -0.2).lerp(ring, go).lerp(edge, q);
      fist(P, r, 'r', c, V(1, 0, 0), V(0, Math.sin(a) * 0.4 - 0.75 * (1 - q) * go + 0.4 * q, -0.5), { curl: 66, icurl: 62, thumb: 34, elbow: [0.8, -0.3, 0.6] });
    },
  };
  // ---- the keys taken from their chain in the seat under it, or hung on it again: 0.5 = they change hands; his left holds the slab
  const slabKeys = {
    frames: 32, loop: false, rate: 1 / 3.4, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const e = down(ph, 0.42, 0.58), a = 80 * D2R;
      bend(P, r, 0.38 + 0.62 * e, e);
      onEdge(P, r, 'l', -1, a, 1);
      fist(P, r, 'r', slabAt(SLAB.edge + 0.018, a).add(V(0.12, 0, 0)).lerp(V(0.14, 0.36, -0.24), smooth(0, 0.2, ph) * (1 - smooth(0.8, 1, ph))).lerp(V(...SLAB.keys), e), V(0.3, 0.1, 1), V(0, -1, -0.3), { curl: 40 + 30 * smooth(0.4, 0.5, ph), icurl: 40 + 26 * smooth(0.4, 0.5, ph), thumb: 30, elbow: [0.7, -0.2, 0.6] });
    },
  };
  // ---- a bowl pushed into a heap on the floor and lifted full (0.5: it is full)
  const scoop = {
    frames: 32, loop: false, rate: 1 / 4.5, grip: 'pour', hand: 'r',
    fn(P, r, ph) {
      const e = down(ph, 0.36, 0.6), dig = smooth(0.24, 0.36, ph) * (1 - smooth(0.44, 0.56, ph)), a = 52 * D2R * dig;
      stance(P, r, { noLegs: true, dy: -0.36 * e, pz: 0.16 * e, pp: -30 * e, lean: -26 * e, chest: -10 * e, neck: 8 * e, head: -8 * e });
      for (const [s, g] of [['r', 1], ['l', -1]]) P.leg(s, V(g * (r.dims.hipX * 1.02 + 0.05 * e), r.dims.ankleY, -0.03 * e), { yaw: 7, knee: [g * 0.35 * e, 0.3 * e, -1] });
      fist(P, r, 'r', V(0.17, 0.96, -0.3).lerp(V(0.08, 0.42 + 0.08 * dig, -0.36 - 0.1 * smooth(0.3, 0.46, ph)), e), V(0, -Math.sin(a), -Math.cos(a)), V(0.12, -Math.cos(a), Math.sin(a)), { elbow: [0.7, -0.6, 0.5] });
      openHand(P, 'l', V(-0.2, 0.88, -0.1).lerp(V(-0.16, 0.56, -0.3), e), V(1, 0.1, -0.3), V(0.1, -0.5, -1), { curl: 22, icurl: 16, thumb: 12, elbow: [0.7, -0.7, 0.5] });
    },
  };
  // ---- a gate's leaf drawn or pushed by its ring (his feet are the footwork's: people/footwork.js)
  const leaf = (g, wide = false) => ({
    frames: 12, loop: false, rate: 1,
    fn(P, r, ph) {
      const L = LEAF_HOLD, y = L.y[0] + (L.y[1] - L.y[0]) * ph, near = g > 0 ? 'r' : 'l', far = g > 0 ? 'l' : 'r';
      stance(P, r, { pp: -3, lean: -6, chest: -3, cy: (wide ? -14 : -6) * g, head: -4, rz: g * -0.05, lz: g * 0.05 });
      fist(P, r, near, V(g * (wide ? L.wide : L.lat), y, -L.ahead), V(-g, 0.08, -0.1), V(0, -0.45, -1), { curl: 78, icurl: 74, thumb: 40, elbow: [0.6, -1, 0.3] });
      openHand(P, far, V(g * (wide ? 0.19 : L.palm[0]), y + L.palm[1] - 0.09, -L.ahead + 0.075), V(g, 0.25, 0), V(0, 1, -0.22), { curl: 8, icurl: 6, thumb: 14, elbow: [0.7, -0.9, 0.3] });
    },
  });
  // (a wicket's one leaf by one hand, the key in it; the other hand has its own thing to carry)
  const leafOne = {
    frames: 12, loop: false, rate: 1, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const L = LEAF_HOLD, y = L.y[0] + (L.y[1] - L.y[0]) * ph;
      stance(P, r, { pp: -2, lean: -4, chest: -2, cy: 6, head: -4, rz: -0.05, lz: 0.05 });
      fist(P, r, 'r', V(L.one, y, -L.ahead), V(-1, 0.08, -0.1), V(0, -0.45, -1), { curl: 78, icurl: 74, thumb: 40, elbow: [0.6, -1, 0.3] });
      fist(P, r, 'l', V(-0.25, 0.86, -0.12), V(0.1, 0.3, -1), V(0.1, -1, -0.2), { curl: 70, icurl: 64, thumb: 36, elbow: [0.7, -0.6, 0.8] });
    },
  };
  // ---- torches (TORCH): the shaft along the fist's axis, the head over the thumb
  const T = TORCH, mid = (a, b, k) => a.clone().lerp(b, k).normalize();
  const upArm = (P, r, s, k = 1) => { const d = r.dims, q = d.H / 1.67, g = s === 'r' ? 1 : -1; fist(P, r, s, V(g * 0.24 * q, d.H * 0.72, -0.34 * q), V(g * 0.05, 1, -0.12), V(g * -0.6, 0, -1), { elbow: [0.1, -1, 0.15] }); };
  const HANG = [V(0.225, 0.78, -0.06), V(-0.25, 0, -1), V(-0.1, -1, -0.1)], UP = [0.24, 0.72, -0.34];
  const crouch = (P, r, e, o) => {
    const k = r.dims.H / 1.67;
    stance(P, r, { noLegs: true, dy: o.dy * k * e, pz: o.pz * k * e, pp: o.pp * e, lean: o.ln * e, chest: o.ch * e, neck: 8 * e, head: -6 * e });
    for (const [s, sg] of [['r', 1], ['l', -1]]) { const w = r.dims.hipX * 1.02 + 0.012; P.leg(s, V(sg * (w + 0.05 * e * (o.dy < -0.2 ? 1 : 0) * k), r.dims.ankleY, -0.03 * e * k), { yaw: 7, knee: [sg * 0.35 * e, 0.3 * e, -1] }); }
  };
  const FIST = { curl: 80, icurl: 76, thumb: 40 }, OPEN = { curl: 24, icurl: 18, thumb: 12 };
  const torches = {
    torch_2: { frames: 16, loop: true, rate: 0.15, grip: 'pair', fn(P, r, ph) { stance(P, r, { hy: 3 * Math.sin(ph * Math.PI * 2) }); upArm(P, r, 'r'); upArm(P, r, 'l'); breathe(P, ph); } },
    torch_walk_2: { frames: 32, loop: true, stride: 'stride', grip: 'pair', fn(P, r, ph) { walkBody(P, r, ph); upArm(P, r, 'r'); upArm(P, r, 'l'); } },
    torch_take: {
      frames: 32, loop: false, rate: 1 / 4, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const k = r.dims.H / 1.67, e = smooth(0, 0.4, ph) * (1 - smooth(0.62, 0.98, ph)), up = ph > 0.55, U = V(UP[0] * k, UP[1] * r.dims.H, UP[2] * k), at = V(T.lie[0], T.lie[1], -T.lie[2]);
        crouch(P, r, e, { dy: -0.55, pz: 0.2, pp: -38, ln: -34, ch: -22 });
        const from = up ? [U, V(0.05, 1, -0.12), V(-0.6, 0, -1)] : [V(HANG[0].x * k, HANG[0].y * k, HANG[0].z * k), HANG[1], HANG[2]];
        const g = up ? 1 : smooth(0.4, 0.52, ph);
        fist(P, r, 'r', from[0].lerp(at, e), mid(from[1], V(-1, 0, -0.05), e), mid(from[2], V(-0.05, -0.75, -0.7), e), { curl: OPEN.curl + (FIST.curl - OPEN.curl) * g, icurl: OPEN.icurl + (FIST.icurl - OPEN.icurl) * g, thumb: 12 + 28 * g, elbow: [0.5, -0.8, 0.35] });
        armHang(P, 'l', { flex: 6 + 34 * e, elbow: 16 + 26 * e });
      },
    },
    torch_light: {
      frames: 32, loop: false, rate: 1 / 6, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const k = r.dims.H / 1.67, e = smooth(0, 0.28, ph) * (1 - smooth(0.74, 1, ph));
        stance(P, r, { pp: -12 * e, lean: -12 * e, chest: -5 * e, cy: 8 * e, neck: 2 * e, head: -8 * e, pz: 0.08 * e * k, lz: 0.05 * e, rz: -0.05 * e });
        fist(P, r, 'r', V(UP[0] * k, UP[1] * r.dims.H, UP[2] * k).lerp(V(T.fire[0], T.fire[1], -T.fire[2]), e), mid(V(0.05, 1, -0.12), V(...T.dip), e), mid(V(-0.6, 0, -1), V(-0.8, -0.45, 0.35), e), { ...FIST, elbow: [0.5, -0.9, 0.35] });
        armHang(P, 'l', { flex: 4 + 6 * e, elbow: 14 + 12 * e });
      },
    },
    torch_feed: {
      frames: 32, loop: false, rate: 1 / 5, grip: 'pair',
      fn(P, r, ph) {
        const k = r.dims.H / 1.67, e = smooth(0, 0.36, ph) * (1 - smooth(0.68, 1, ph)), up = ph > 0.55, push = smooth(0.36, 0.52, ph);
        crouch(P, r, e, { dy: -0.5, pz: 0.16, pp: -36, ln: -30, ch: -18 });
        for (const [s, g] of [['r', 1], ['l', -1]]) {
          const from = up ? [V(g * HANG[0].x * k, HANG[0].y * k, HANG[0].z * k), V(g * -0.25, 0, -1), V(g * -0.1, -1, -0.1)] : [V(g * UP[0] * k, UP[1] * r.dims.H, UP[2] * k), V(g * 0.05, 1, -0.12), V(g * -0.6, 0, -1)];
          fist(P, r, s, from[0].lerp(V(g * T.feed[0], T.feed[1], -T.feed[2] + T.push * (1 - push)), e), mid(from[1], V(g * -0.06, -0.04, -1), e), mid(from[2], V(g * -0.55, -0.8, 0), e), { ...(up ? { curl: 30, icurl: 24, thumb: 14 } : FIST), elbow: [0.6, -0.8, 0.35] });
        }
      },
    },
  };
  // one torch alone: the left hand on his knee as he bends
  torches.torch_feed_1 = { ...torches.torch_feed, grip: 'fist', hand: 'r', fn(P, r, ph) { torches.torch_feed.fn(P, r, ph); const e = smooth(0, 0.36, ph) * (1 - smooth(0.68, 1, ph)); armHang(P, 'l', { flex: 6 + 34 * e, elbow: 16 + 30 * e }); } };
  // ---- at a pot whose lip stands before his waist (NAZIR): the ram's meat let down into it off both arms; a cup dipped in the broth;
  // a piece taken out on the right palm (each changes at 0.5)
  const atPot = (P, r, e) => stance(P, r, { pz: 0.07 * e, pp: -11 * e, lean: -13 * e, chest: -6 * e, neck: 5 * e, head: -10 * e, lz: -0.03 * e, rz: 0.02 * e });
  const way = (pts, ph) => { let i = 0; while (i < pts.length - 2 && ph > pts[i + 1][0]) i++; const [a, p] = pts[i], [b, q] = pts[i + 1]; return V(...p).lerp(V(...q), smooth(a, b, ph)); };
  const nazir = {
    pot_in: {
      frames: 40, loop: false, rate: 1 / 5, grip: 'pair', pairGrip: 'palm',
      fn(P, r, ph) {
        const e = smooth(0, 0.36, ph) * (1 - smooth(0.66, 1, ph)), c = way([[0, [0.17, 1.2, -0.27]], [0.26, [0.17, 1.3, -0.46]], [0.5, [0.17, 1.2, -0.72]], [0.7, [0.19, 1.29, -0.46]], [1, [0.225, 0.8, -0.06]]], ph), o = smooth(0.7, 1, ph);
        atPot(P, r, e);
        for (const [s, g] of [['r', 1], ['l', -1]]) openHand(P, s, V(c.x * g, c.y, c.z), V(g, 0.12, 0).lerp(V(-0.25 * g, 0, -1), o), V(-0.2 * g, 0, -1).lerp(V(-0.1 * g, -1, -0.1), o), { curl: 28, elbow: [0.6, -0.8, 0.5] });
      },
    },
    pot_dip: {
      frames: 32, loop: false, rate: 1 / 4.5, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const e = smooth(0, 0.34, ph) * (1 - smooth(0.68, 1, ph)), c = way([[0, [0.2, 0.86, -0.2]], [0.28, [0.1, 1.31, -0.5]], [0.48, [0.06, 1.13, -0.7]], [0.56, [0.06, 1.13, -0.7]], [0.74, [0.1, 1.32, -0.5]], [1, [0.2, 0.86, -0.2]]], ph);
        atPot(P, r, e);
        fist(P, r, 'r', c, V(0, 1, -0.04), V(-0.25, 0, -1), { curl: 70, icurl: 66, thumb: 34, elbow: [0.6, -0.5, 0.5] });
        armHang(P, 'l', { flex: 4 + 6 * e, elbow: 14 + 10 * e });
      },
    },
    pot_take: {
      frames: 32, loop: false, rate: 1 / 4.5, grip: 'palm', hand: 'r',
      fn(P, r, ph) {
        const e = smooth(0, 0.34, ph) * (1 - smooth(0.68, 1, ph)), q = smooth(0.4, 0.54, ph), c = way([[0, [0.22, 0.8, -0.08]], [0.28, [0.1, 1.33, -0.5]], [0.5, [0.05, 1.14, -0.7]], [0.74, [0.08, 1.33, -0.5]], [1, [0.1, 1.0, -0.26]]], ph);
        atPot(P, r, e);
        openHand(P, 'r', c, V(-0.8, 0.1, -0.4).lerp(V(0.95, 0.25, -0.2), q), V(-0.2, -0.75, -0.7).lerp(V(-0.4, 0.05, -1), q), { curl: 24, icurl: 18, thumb: 16, elbow: [0.6, -0.8, 0.45] });
        armHang(P, 'l', { flex: 4 + 6 * e, elbow: 14 + 10 * e });
      },
    },
    // what lies on a bench or a low hearth before him: a small thing between the fingers and thumb, a bowl by its rim
    reach_bench: reachClip(0.56, -0.2, -24, -24, -13, 0.12, -0.5), reach_hearth: reachClip(0.305, -0.4, -31, -28, -17, 0.17, -0.5),
    // a piece let down off the right palm at that height
    reach_hearth_limb: {
      frames: 32, loop: false, rate: 1 / 4, grip: 'palm', hand: 'r',
      fn(P, r, ph) {
        const e = smooth(0, 0.38, ph) * (1 - smooth(0.68, 0.98, ph)), c = V(0.1, 1.0, -0.26).lerp(V(0.22, 0.8, -0.08), smooth(0.6, 0.9, ph)).lerp(V(0.1, 0.46, -0.47), e);
        stance(P, r, { noLegs: true, dy: -0.34 * e, pz: 0.17 * e, pp: -30 * e, lean: -26 * e, chest: -15 * e, cy: 6 * e, neck: 8 * e, head: -6 * e });
        for (const [s, g] of [['r', 1], ['l', -1]]) P.leg(s, V(g * (r.dims.hipX * 1.02 + 0.012 + 0.05 * e), r.dims.ankleY, -0.03 * e), { yaw: 7, knee: [g * 0.35 * e, 0.3 * e, -1] });
        const o = smooth(0.42, 0.55, ph);
        openHand(P, 'r', c, V(0.95, 0.25, -0.2).lerp(V(0.75, -0.2, -0.5), o), V(-0.4, 0.05, -1).lerp(V(-0.35, -0.55, -0.8), o), { curl: 24, icurl: 18, thumb: 16, elbow: [0.6, -0.8, 0.45] });
        armHang(P, 'l', { flex: 6 + 34 * e, elbow: 16 + 26 * e });
      },
    },
    // the seated man's head shaved: the blade laid across the scalp and drawn from the brow back, over the crown and down the side
    // nearer him, the left hand steadying the head (NAZIR.head)
    shave: {
      frames: 64, loop: true, rate: 1 / 6.4, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const n = 4, i = Math.min(n - 1, Math.floor(ph * n)), u = ph * n - i, s = smooth(0.12, 0.68, u), off = Math.sin(Math.PI * smooth(0.68, 1.1, u)) * (u > 0.68 ? 1 : 0), b = u > 0.68 ? 1 - smooth(0.68, 1, u) : s;
        const side = [0, 0.42, 0.8, 0.42][i], nx = [0.42, 0.8, 0.42, 0][i], a = u > 0.68 ? side + (nx - side) * smooth(0.68, 1, u) : side, q = 0.85 - 1.5 * b;      // a: down the side; q: brow → nape
        stance(P, r, { pz: 0.05, pp: -9, lean: -15, chest: -6, cy: 4, neck: 6, head: -22 + 3 * Math.sin(ph * 6.283), rz: 0.02, lz: -0.04 });
        const C = V(-0.045, 1.245, -NAZIR.head - 0.02), R = 0.108 + 0.05 * off, N = V(Math.sin(a) * Math.cos(q), Math.cos(a) * Math.cos(q), 0.98 * Math.sin(q)), T = V(-Math.cos(a), Math.sin(a), 0);
        const at = C.clone().addScaledVector(N, R).addScaledVector(T, -0.085).addScaledVector(N, 0.052);
        fist(P, r, 'r', at, T.clone().addScaledVector(N, -0.38), V(-0.1, -0.45, -1), { curl: 66, icurl: 58, thumb: 30, elbow: [0.9, -0.5, 0.4] });
        openHand(P, 'l', V(-0.155, 1.245, -0.47), V(0.5, 0.75, 0.2), V(0.1, -0.05, -1), { curl: 16, icurl: 12, thumb: 14, elbow: [0.8, -0.8, 0.4] });
      },
    },
  };
  // given and taken over the middle between two men 0.72 m apart: _give, _get, _get_l (the other torch in his right hand)
  for (const [name, gives, s] of [['torch_give', true, 'r'], ['torch_get', false, 'r'], ['torch_get_l', false, 'l']]) torches[name] = {
    frames: 24, loop: false, rate: 1 / 2, grip: s === 'l' ? 'pair' : 'fist', ...(s === 'l' ? {} : { hand: 'r' }),
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, g = s === 'r' ? 1 : -1, has = gives ? ph < 0.5 : ph >= 0.5, e = smooth(0, 0.44, ph) * (1 - smooth(0.56, 1, ph));
      stance(P, r, { lean: -4 * e, chest: -2 * e, cy: 8 * g * e, head: -6 * e });
      const from = has ? [V(g * UP[0] * k, UP[1] * r.dims.H, UP[2] * k), V(g * 0.05, 1, -0.12), V(g * -0.6, 0, -1)] : [V(g * HANG[0].x * k, HANG[0].y * k, HANG[0].z * k), V(g * -0.25, 0, -1), V(g * -0.1, -1, -0.1)];
      const c = has ? 1 : smooth(0.36, 0.48, gives ? 1 - ph : ph);
      fist(P, r, s, from[0].lerp(V(0, T.give[0] + (gives ? 0.05 : -0.05) * (has ? 0 : 1), -T.give[1]), e), mid(from[1], V(g * 0.04, 1, 0), e), mid(from[2], V(g * -0.35, 0, -1), e), { curl: 24 + 56 * c, icurl: 18 + 58 * c, thumb: 12 + 28 * c, elbow: [0.3, -1, 0.2] });
      if (s === 'l') upArm(P, r, 'r'); else armHang(P, 'l');
    },
  };
  // ---- down onto a seat an amah high (0 → 1; back: up from it). His place is the seat's, as in 'sit'; his feet stand SIT.feet before it
  const sitDown = {
    frames: 24, loop: false, rate: 1 / 2.2,
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67, thigh = r.rest[r.index.thigh_r].y - r.rest[r.index.shin_r].y, L = SIT.feet;
      const hipY = 0.46 * Math.min(1, k * 1.05) + 0.085 * k, down = smooth(0.12, 0.96, ph), back = smooth(0.04, 0.86, ph), b = Math.sin(Math.PI * smooth(0, 1, ph)), pz = -L * (1 - back);
      stance(P, r, { noLegs: true, dy: (hipY - r.rest[r.index.thigh_r].y) * down, pz, pp: -12 * b, lean: -22 * b + 4 * down, chest: -8 * b, neck: 4 * b, head: 6 * b - 4 * down });
      const fx = d.hipX * 1.02 + 0.012 + (d.hipX * 0.13 + 0.008) * down;
      for (const [s, g] of [['l', -1], ['r', 1]]) P.leg(s, V(g * fx, d.ankleY, -L + (L - thigh * 0.98) * down), { yaw: 6, knee: [0.1 * g * b, 0.6 * down, -1] });
      const y = r.rest[r.index.thigh_r].y + (hipY - r.rest[r.index.thigh_r].y) * down;
      for (const [s, g] of [['l', -1], ['r', 1]]) openHand(P, s, V(g * 0.225 * k, 0.47 * d.H, pz - 0.05 * k).lerp(V(g * 0.13 * k, y + 0.06, pz - 0.24 * k), smooth(0.1, 0.8, ph)), V(g * -0.25 * (1 - down), 0.15 * down, -1), V(0, -1, -0.12 - 0.38 * down), { curl: 26, elbow: [0.5, -0.6, 1] });
    },
  };
  const lift5 = lift(LIFT.y[5]);      // (_2: a knife in his left hand, the thing on the right palm alone)
  // ---- the pestle in both hands: its foot at (x, y, z), its shaft leaning lx, lz (degrees; lz toward him); g = how far the hands are on it
  const onPestle = (P, r, x, y, z, lx, lz, g, press) => {
    const A = V(Math.tan(lx * D2R), 1, Math.tan(lz * D2R)).normalize(), F = V(x, y, z), up = Math.max(0, y - PESTLE.y) / PESTLE.up;
    stance(P, r, { dy: -0.012 * press, pz: 0.02, pp: -4, lean: (-9 - 5 * press) * g, chest: (-5 - 3 * press + 2 * up) * g, neck: -4 * g, head: -15 * g, lz: -0.05, rz: 0.06, lx: -0.03, rx: 0.02 });
    for (const [s, sg, i] of [['l', -1, 0], ['r', 1, 1]]) {
      const c = V(sg * 0.215, 0.83, -0.06).lerp(F.clone().addScaledVector(A, PESTLE.held[i]), g);
      fist(P, r, s, c, V(-sg * 0.35, 0, -0.95).lerp(A, g), V(sg * 0.1, -1, -0.15).lerp(V(-sg * 0.55, -0.1, -0.85), g), { curl: 26 + 58 * smooth(0.9, 1, g), icurl: 20 + 60 * smooth(0.9, 1, g), thumb: 10 + 32 * smooth(0.9, 1, g), elbow: [sg * 0.9, -0.7, 0.35] });
    }
  };
  const pestle = {
    pestle_take: { frames: 24, loop: false, rate: 1 / 2.4, grip: 'fist', hand: 'r', fn(P, r, ph) {
      const g = smooth(0.04, 0.42, ph), e = smooth(0.55, 0.96, ph);
      onPestle(P, r, 0, PESTLE.y + PESTLE.foot[1] * (1 - e), PESTLE.z + PESTLE.foot[0] * (1 - e), 0, PESTLE.lean + (4 - PESTLE.lean) * e, g, 0);
    } },
    pound: { frames: 24, loop: true, rate: 0.85, grip: 'fist', hand: 'r', fn(P, r, ph) {
      const up = smooth(0.08, 0.6, ph) * (1 - Math.min(1, Math.max(0, (ph - 0.64) / 0.14)) ** 2);
      onPestle(P, r, 0, PESTLE.y + PESTLE.up * up, PESTLE.z, 0, 4, 1, smooth(0.66, 0.8, ph) * (1 - smooth(0.88, 1, ph)));
    } },
    grind_pestle: { frames: 24, loop: true, rate: 0.7, grip: 'fist', hand: 'r', fn(P, r, ph) {
      const a = ph * Math.PI * 2, x = PESTLE.ring * Math.sin(a), z = PESTLE.ring * Math.cos(a);
      onPestle(P, r, x, PESTLE.y + 0.004, PESTLE.z + z, -x * 150, 4 - z * 150, 1, 0.7);
    } },
  };
  const basic = { ...pestle, ...torches, ...nazir, sit_down: sitDown, knead_high: kneadAt(LAY.top + 0.012), knead_hide: kneadAt(LAY.top + 0.06), reach_table_high: reachClip(0.94, -0.02, -10, -13, -6, 0.05, -0.55), leaf_one: leafOne, leaf_r: leaf(1), leaf_l: leaf(-1), leaf_wide_r: leaf(1, true), leaf_wide_l: leaf(-1, true), slab_lift: slabLift, slab_keys: slabKeys, spread, scoop_heap: scoop, ...Object.fromEntries(LIFT.y.map((y, i) => [`lift_${i}`, lift(y)])), lift_5_2: { ...lift(LIFT.y[5]), fn(P, r, ph) { lift5.fn(P, r, ph); bladeL(P, r); } }, reach_near: lay(false), reach_fore: lay(true), reach_two: layTwo, reach_over: over, break_bread: breakBread, pat, ...logs };
  const o = wellState(), P0 = V(), N = V(), E = V();
  toMan([0, 1, 0], N, true); toMan([1, 0, 0], E, true);
  const side = (s) => V((s === 'r' ? 1 : -1) * 0.215, 0.83, -0.06);
  return {
    ...basic,
    draw_pail: {
      frames: 100, loop: false, rate: 1 / HOLD.end,
      fn(P, r, ph) {
        const h = ph * HOLD.end;
        wellAt(TAKE[0] + Math.min(HOLD.end - 1e-3, Math.max(1e-3, h)), o);
        const p = toMan(o.P, P0), q = o.tilt * D2R;
        const reach = smooth(0.15, HOLD.grab, h) * (1 - smooth(HOLD.go, HOLD.end, h));
        const under = smooth(HOLD.right[0], HOLD.right[1], h) * (1 - smooth(HOLD.leave[0], HOLD.leave[1], h));
        // he turns with it: toward the mouth for it, to the trough with it
        const turn = reach * (p.x < 0 ? 26 * Math.min(1, -p.x / 0.6) : -30 * Math.min(1, p.x / 0.3));
        const out = reach * smooth(0.25, 0.6, -p.x), low = under * (1 - smooth(0.5, 1.5, q));
        stance(P, r, { px: -0.05 * out + 0.03 * under, pz: -0.03 * reach + 0.06 * low, pp: -10 * low, dy: -0.012 * reach - 0.05 * low, py: turn * 0.35, sy: turn * 0.3, cy: turn * 0.4, lean: -9 * out - 16 * low, chest: -5 * out - 8 * low,
          ny: turn * 0.15, hy: turn * 0.35, neck: -3 * reach, head: -14 * reach - 4 * low, lz: -0.05, rz: 0.05, lx: -0.03, rx: 0.02 });
        // the left hand on the bail beside the rope's knot
        const g = p.clone().addScaledVector(N, 0.058); g.y -= 0.022;
        const c = side('l').lerp(g, reach);
        const shut = smooth(HOLD.grab - 0.3, HOLD.grab, h) * (1 - smooth(HOLD.go, HOLD.go + 0.25, h));
        const th = V(0.35, 0, -0.95).lerp(N.clone().add(V(0, 0.25, 0)), reach), fg = V(-0.1, -1, -0.15).lerp(V(-0.35, -0.55, -0.8), reach);
        fist(P, r, 'l', c, th, fg, { curl: 26 + 60 * shut, icurl: 20 + 60 * shut, thumb: 10 + 34 * shut, elbow: [0.6, -1, 0.35] });
        // the right under the base, near its rim
        const W = WELL.pail, sn = Math.sin(q), cs = Math.cos(q);
        const b = p.clone().addScaledVector(E, (sn * W.h) * AMAH); b.y -= (W.bail + cs * W.h) * AMAH;
        const n = E.clone().multiplyScalar(-sn); n.y += cs;                    // up the pail's axis, away from the palm
        const e = E.clone().multiplyScalar(cs); e.y += sn;                     // the side of the base toward him, as it turns up
        const f = e.clone().multiplyScalar(-1);
        const w = b.clone().addScaledVector(e, 0.05 + 0.085).addScaledVector(n, -0.03);
        const cR = side('r').lerp(w, under), fR = V(0.1, -1, -0.15).lerp(f, under), tR = V(-0.35, 0, -0.95).lerp(new Vector3().crossVectors(f, n), under);
        openHand(P, 'r', cR, tR, fR, { curl: 26 - 8 * under, icurl: 20 - 8 * under, thumb: 14, elbow: [0.7, -1, 0.35] });
      },
    },
  };
}
