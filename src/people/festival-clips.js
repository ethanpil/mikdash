// The poses of the festival scenes (docs/decisions/festivals.md "Pesach, the omer, Shavuot"). clips.js hands its helpers
// in and adds what comes back to the service clips; nothing here runs unless a scene asks for the pose.
//   row_hand_l / row_hand_r   the row of kohanim (Pesachim 5:6): each stands ROW.apart from the next, all facing the same way.
//               He turns to the man on that side, his right hand gives what it holds and his left takes what the other gives,
//               both at ROW.at; he turns back and passes it from his left hand to his right at ROW.over. So a full vessel goes
//               down the row by the right turn of one man and the left turn of the next, and the empty one comes back with it.
//   staff_bear / staff_flay   two men face to face, STAFF_PAIR.apart, a smooth thin staff on his shoulder and on his
//               fellow's (Pesachim 5:9): the first bears it on the right shoulder and draws the hide down with his left hand, the
//               second bears it on the left and works the knife with his right. The lamb hangs in the middle of the staff.
//   carry_two / carry_two_walk   a vessel or a loaf on both palms before him (the prop rides the right palm; its grip reaches
//               over the left), the palms where 'wave' has them at rest
//   wave_pair   tenufah with one thing on both palms: out and back, up and down (Menachot 61a), at an unhurried pace
//   carry_arms / carry_arms_walk / wave_arms   a load lying across both forearms (the two living lambs: Menachot 5:6)
//   bear_r / bear_l (+ _walk)  a pole along his way on the right / left shoulder, that hand on it (the golden table's poles)
//   take_handful the handful of the omer (Menachot 11a) from above its vessel's rim; the vessel on the left palm
//   lay_handful the handful let go over the vessel another holds (contents.js RELEASE.lay_handful)
//   tip_basket  a basket held by its rims, emptied forward (contents.js RELEASE.tip_basket)
//   light_low   a torch's head put to what lies on the floor (the fire under the pipe)
//   sift, beat, grind, turn_pipe, spread_grain   kneeling at work on the omer's barley (Menachot 10:4)
//   reap        stooped, a handful of stalks in the left hand, the sickle in the right drawn through it
import { Vector3 } from 'three';
import { TAU, smooth, clamp, lerp } from './util.js';
import { INSIDE } from './contents.js';

const V = (x, y, z) => new Vector3(x, y, z);
const sin = Math.sin, cos = Math.cos, D2R = Math.PI / 180;
const UP = V(0, 1, 0);

/** the row: metres between two men; the phase when both vessels change hands, and when he passes his own over */
export const ROW = { apart: 0.96, at: 0.5, over: 0.84, sec: 2.2 };
export const STAFF_PAIR = { apart: 1.22, side: 0.17, y: 1.405 };
/** where a load lies on the forearms (m, figure frame, scale 1) and how far the waving carries it (scenes place it) */
export const ARMS_LOAD = { y: 0.9, z: -0.4, fwd: 0.1, up: 0.11 };
/** the hand mill and the pierced pipe before a kneeling man (m) */
export const MILL = { z: -0.46, r: 0.1, y: 0.375 };
export const PIPE = { x: 0.1, y: 0.42, z: -0.5, r: 0.055 };
export const wavePhase = (ph) => ({ fwd: ph < 0.5 ? sin(ph * 2 * TAU) : 0, up: ph >= 0.5 ? sin((ph - 0.5) * 2 * TAU) : 0 });

export function festivalClips({ stance, armHang, fist, openHand, walkBody, breathe, glance, keyKneel, palmUp }) {
  const RIM = INSIDE.mizrak_gold.inside.at(-1)[0] - 0.004;       // a mizrak's axis from the fist at its rim
  const GRIP = { curl: 46, icurl: 40, thumb: 48 };
  const hold = (r) => { const k = r.dims.H / 1.67; return V(0.165 * k, r.dims.H * 0.605, -0.3 * k); };   // = clips.js holdAt
  const HF = V(-0.25, 0, -1).normalize();
  const fingersFor = (s, d) => (s === 'r' ? new Vector3().crossVectors(d, UP) : new Vector3().crossVectors(UP, d));   // palm d, thumb up

  function rowHand(sg) {                       // sg −1: to the man on his left, +1: on his right
    const fwd = V(sg, 0, 0), rgt = V(0, 0, sg);
    const dR = fwd.clone().sub(rgt).normalize(), dL = fwd.clone().add(rgt).normalize();
    return {
      frames: 44, loop: false, rate: 1 / ROW.sec, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const k = r.dims.H / 1.67;
        const e = smooth(0.02, 0.4, ph) * (1 - smooth(0.58, 0.84, ph)), t = -sg * e;
        stance(P, r, { px: sg * 0.06 * k * e, pz: -0.02 * e, py: 26 * t, sy: 18 * t, cy: 26 * t, ny: 5 * t, hy: 4 * t, lean: -3 * e, head: -7 * e - 3, lz: -sg * -0.05 * k * e, rz: -sg * 0.05 * k * e });
        const y = 1.08 * k, mx = sg * (ROW.apart / 2), mz = -0.25 * k;
        const give = V(mx, y, mz).addScaledVector(rgt, 0.12), take = V(mx, y, mz).addScaledVector(rgt, -0.12);
        const rest = hold(r), c0 = rest.clone().add(new Vector3().crossVectors(UP, HF).normalize().multiplyScalar(RIM)); // the vessel's axis at rest
        // the right hand: out with what it gives, back empty, to its place on the rim as the left brings the other
        const eR = smooth(0.04, 0.4, ph) * (1 - smooth(0.55, 0.78, ph));
        const dr = V(-1, 0, 0.25).lerp(dR, eR).normalize();
        const cR = rest.clone().lerp(give.clone().addScaledVector(dR, -RIM), eR);
        const openR = smooth(ROW.at, 0.54, ph) * (1 - smooth(0.79, 0.84, ph));
        fist(P, r, 'r', cR, UP, eR > 0 ? fingersFor('r', dr) : HF, { ...GRIP, curl: 46 - 30 * openR, icurl: 40 - 28 * openR, elbow: [0.45, -1, 0.35] });
        // the left: up from his side, open, closes on what is given, carries it before him and lets go
        const up = smooth(0.06, 0.4, ph), back = smooth(0.56, 0.82, ph), down = smooth(0.87, 1, ph);
        const dl0 = V(1, 0, 0.25).normalize(), dl = dL.clone().lerp(dl0, back).normalize();
        const side = V(-0.215 * k, 0.83 * k, -0.06 * k);
        const c = side.clone().lerp(take.clone().addScaledVector(dL, -RIM), up).lerp(c0.clone().addScaledVector(dl0, -RIM), back).lerp(side, down);
        const openL = 1 - smooth(0.46, ROW.at, ph) * (1 - smooth(0.85, 0.89, ph));
        const hang = Math.min(up, 1 - down);
        fist(P, r, 'l', c, V(0, 1, -0.9 * (1 - hang)), fingersFor('l', dl).lerp(V(0, -1, -0.25), 1 - hang), { ...GRIP, curl: 46 - 26 * openL * hang, icurl: 40 - 26 * openL * hang, elbow: [0.45, -1, 0.35] });
      },
    };
  }

  const bearArms = (P, r, s) => {              // the staff on the shoulder of side s, that hand on it before the shoulder
    const sg = s === 'r' ? 1 : -1;
    fist(P, r, s, V(sg * STAFF_PAIR.side, STAFF_PAIR.y + 0.004, -0.2), V(0, 0, 1), V(-0.2 * sg, 1, 0), { curl: 82, icurl: 78, thumb: 46, elbow: [0.5, -1, -0.35] });
  };
  const kneelWork = (P, r, lean = -14, head = -18) => {
    keyKneel(P, r);
    P.rot('spine', lean, 0, 0); P.rot('chest', lean * 0.6, 0, 0); P.rot('neck', 4, 0, 0); P.rot('head', head, 0, 0);
  };
  const twoPalms = (P, r, f, u, k = r.dims.H / 1.67) => {
    for (const [s, sg] of [['r', 1], ['l', -1]]) {
      const h = palmUp(s);
      openHand(P, s, V(sg * 0.13 * k, r.dims.H * 0.62 + u, -0.3 * k - f), h.thumb, h.fingers, { curl: 24, elbow: [0.6, -1, 0.5] });
    }
  };
  const underLoad = (P, r, f, u) => {          // the forearms level under a load, the hands up over its far edge
    const k = r.dims.H / 1.67;
    for (const [s, sg] of [['r', 1], ['l', -1]]) {
      openHand(P, s, V(sg * 0.17 * k, (ARMS_LOAD.y - 0.03 + u) * k, (ARMS_LOAD.z - 0.12 - f) * k), V(sg * 0.9, 0.5, 0), V(-0.1 * sg, 0.45, -1), { curl: 40, icurl: 34, thumb: 16, elbow: [0.55, -1, 0.35] });
    }
  };

  return {
    row_hand_l: rowHand(-1),
    row_hand_r: rowHand(1),
    staff_bear: {
      frames: 32, loop: true, rate: 0.3, 
      fn(P, r, ph) {
        const w = 0.5 + 0.5 * sin(ph * TAU), k = r.dims.H / 1.67;
        stance(P, r, { lean: -2, chest: -1, neck: -5, head: -11 - 3 * w, cy: -6, lz: -0.05 * k, rz: 0.05 * k });
        bearArms(P, r, 'r');
        openHand(P, 'l', V(0.02 * k, (1.07 - 0.13 * w) * k, -0.42 * k), V(0.4, 0.8, -0.3), V(0.7, -0.4, -1), { curl: 66, icurl: 60, thumb: 36, elbow: [0.6, -1, 0.3] });
        breathe(P, ph);
      },
    },
    staff_flay: {
      frames: 32, loop: true, rate: 0.35, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const c = sin(ph * TAU), k = r.dims.H / 1.67;
        stance(P, r, { lean: -2, chest: -1, neck: -5, head: -12 + 3 * c, cy: 6, lz: 0.05 * k, rz: -0.05 * k });
        bearArms(P, r, 'l');
        fist(P, r, 'r', V((-0.03 + 0.03 * c) * k, (0.98 - 0.07 * c) * k, -0.4 * k), V(-0.35, 0.35, -1), V(-1, -0.4, 0.1), { elbow: [0.7, -1, 0.3] });
        breathe(P, ph);
      },
    },
    ...Object.fromEntries(['r', 'l'].flatMap((s) => { const o = s === 'r' ? 'l' : 'r'; return [
      [`bear_${s}`, { frames: 16, loop: true, rate: 0.2, fn(P, r, ph) { stance(P, r, { head: -3 }); armHang(P, o); bearArms(P, r, s); breathe(P, ph, 0.7); } }],
      [`bear_${s}_walk`, { frames: 32, loop: true, stride: 'stride', fn(P, r, ph) { walkBody(P, r, ph); bearArms(P, r, s); } }],
    ]; })),
    carry_two: {
      frames: 32, loop: true, rate: 0.12, grip: 'palm', hand: 'r',
      fn(P, r, ph) { stance(P, r, { lean: 1, head: -6, hy: glance(ph, 0.5, 6) }); twoPalms(P, r, 0, 0.003 * sin(ph * TAU * 2)); breathe(P, ph * 2); },
    },
    carry_two_walk: {
      frames: 32, loop: true, stride: 'stride', grip: 'palm', hand: 'r',
      fn(P, r, ph) { walkBody(P, r, ph, { noArms: true }); P.rot('chest', 0.5, -2 * cos(TAU * ph), 0); twoPalms(P, r, 0, 0.005 * cos(2 * TAU * ph)); },
    },
    wave_pair: {
      frames: 40, loop: true, rate: 0.16, grip: 'palm', hand: 'r',
      fn(P, r, ph) {
        const { fwd, up } = wavePhase(ph);
        stance(P, r, { lean: -3 - 5 * fwd, chest: -2, head: -5 + 7 * up, rz: 0.05, lz: -0.05 });
        twoPalms(P, r, 0.13 * fwd, 0.17 * up);
      },
    },
    carry_arms: {
      frames: 16, loop: true, rate: 0.2,
      fn(P, r, ph) { stance(P, r, { lean: 4, chest: 2, head: -6 }); underLoad(P, r, 0, 0); breathe(P, ph, 0.6); },
    },
    carry_arms_walk: {
      frames: 32, loop: true, stride: 'stride',
      fn(P, r, ph) { walkBody(P, r, ph, { noArms: true }); P.rot('chest', 2, -2 * cos(TAU * ph), 0); underLoad(P, r, 0, 0.004 * cos(2 * TAU * ph)); },
    },
    wave_arms: {
      frames: 40, loop: true, rate: 0.14,
      fn(P, r, ph) {
        const { fwd, up } = wavePhase(ph);
        stance(P, r, { lean: 4 - 5 * fwd, chest: 2 + 2 * up, head: -6, dy: -0.02 + 0.015 * up, rz: 0.07, lz: -0.05 });
        underLoad(P, r, ARMS_LOAD.fwd * fwd, ARMS_LOAD.up * up);
      },
    },
    take_handful: {     // kemitzah out of the omer's vessel, which is deeper than a dish: the hand comes down from above its rim
      frames: 32, loop: false, rate: 0.3, grip: 'palm', hand: 'l',
      fn(P, r, ph) {
        const k = r.dims.H / 1.67, dip = smooth(0.12, 0.4, ph) * (1 - smooth(0.66, 0.95, ph)), shut = smooth(0.42, 0.62, ph);
        stance(P, r, { lean: -8, chest: -4, head: -16 });
        const h = palmUp('l');
        openHand(P, 'l', V(-0.06 * k, r.dims.H * 0.56, -0.3 * k), h.thumb, h.fingers, { curl: 30, elbow: [0.6, -1, 0.5] });
        openHand(P, 'r', V(0.02 * k, r.dims.H * (0.735 - 0.045 * dip), -0.31 * k), V(-1, 0, -0.1), V(0, -0.95, -0.3), { curl: 24 + 66 * shut, icurl: 20 + 60 * shut, thumb: 22 + 18 * shut, elbow: [0.8, -0.5, 0.3] });
        breathe(P, ph);
      },
    },
    lay_handful: {      // the handful just taken (kemitzah), the hand opened over the vessel his fellow holds before him; his own on the left palm
      frames: 32, loop: false, rate: 0.3, grip: 'palm', hand: 'l',
      fn(P, r, ph) {
        const k = r.dims.H / 1.67, out = smooth(0.06, 0.42, ph) * (1 - smooth(0.72, 1, ph)), open = smooth(0.5, 0.62, ph);
        stance(P, r, { lean: -8 - 4 * out, chest: -4 - 3 * out, head: -16 });
        const h = palmUp('l');
        openHand(P, 'l', V(-0.06 * k, r.dims.H * 0.56, -0.3 * k), h.thumb, h.fingers, { curl: 30, elbow: [0.6, -1, 0.5] });
        openHand(P, 'r', V((0.02 - 0.06 * out) * k, r.dims.H * 0.735, (-0.31 - 0.17 * out) * k), V(-1, 0, -0.1), V(0, -0.95 + 0.3 * out, -0.3 - 0.4 * out), { curl: 90 - 70 * open, icurl: 80 - 66 * open, thumb: 40 - 20 * open, elbow: [0.6, -1, 0.3] });
        breathe(P, ph);
      },
    },
    tip_basket: {
      frames: 48, loop: false, rate: 1 / 6, grip: 'rims', hand: 'r',
      fn(P, r, ph) {
        const k = r.dims.H / 1.67, e = smooth(0, 0.25, ph) * (1 - smooth(0.8, 1, ph)), a = 98 * D2R * smooth(0.28, 0.5, ph) * (1 - smooth(0.7, 0.84, ph));
        stance(P, r, { lean: -10 * e, chest: -7 * e, pp: -8 * e, dy: -0.05 * k * e, pz: 0.05 * k * e, head: -10 * e - 4 });
        for (const [s, sg] of [['r', 1], ['l', -1]]) {
          fist(P, r, s, V(sg * 0.205, 0.98 * k + 0.1 * Math.sin(a) * k, (-0.34 - 0.1 * e) * k), V(0, 0.05 * cos(a) - sin(a), -cos(a)), V(-sg, -0.7 * cos(a), 0.7 * sin(a)), { elbow: [0.8, -1, 0.3], curl: 78 });
        }
      },
    },
    sift: {
      frames: 40, loop: true, rate: 0.7, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const s2 = sin(ph * TAU * 2), k = r.dims.H / 1.67;
        kneelWork(P, r, -12 + sin(ph * TAU), -20);
        P.rot('chest', -7, 2.5 * s2, 0);
        for (const [s, sg] of [['r', 1], ['l', -1]]) {
          fist(P, r, s, V((sg * SIEVE_R + 0.035 * s2) * k, (0.5 + 0.008 * cos(ph * TAU * 2)) * k, -0.46 * k), V(0, 1, 0), V(-0.15 * sg, 0, -1), { ...GRIP, curl: 58, elbow: [0.8, -0.7, 0.3] });
        }
      },
    },
    beat: {
      frames: 32, loop: true, rate: 0.75, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const k = r.dims.H / 1.67, up = smooth(0.1, 0.55, ph) * (1 - smooth(0.66, 0.84, ph)), a = (100 * up - 12) * D2R;
        kneelWork(P, r, -20 + 12 * up, -14);
        fist(P, r, 'r', V(0.17 * k, (0.3 + 0.45 * up) * k, (-0.42 + 0.1 * up) * k), V(-0.05, sin(a), -cos(a)), V(-0.6, -cos(a), -sin(a)), { elbow: [0.7, -0.6, 0.5] });
        openHand(P, 'l', V(-0.16 * k, 0.5 * k, -0.2 * k), V(0, 0.2, -1), V(0, -1, -0.35), { curl: 22, elbow: [0.5, -0.5, 1] });
      },
    },
    pour_into: {                               // a jug or bowl tipped into a vessel another man holds before him (its rim ≈ 1.13 m)
      frames: 40, loop: false, rate: 1 / 5, grip: 'pour', hand: 'r',
      fn(P, r, ph) {
        const k = r.dims.H / 1.67, D = Math.PI / 180;
        const up = smooth(0, 0.28, ph) * (1 - smooth(0.78, 1, ph)), a = 74 * D * smooth(0.32, 0.5, ph) * (1 - smooth(0.62, 0.76, ph));
        stance(P, r, { lean: -4 * up, chest: -3 * up, neck: 2 * up, head: -10 * up });
        fist(P, r, 'r', V(0.17 * k, r.dims.H * 0.58, -0.28 * k).lerp(V(0.06 * k, 1.46 * k, -0.47 * k), up), V(0, -sin(a), -cos(a)), V(0.12, -cos(a), sin(a)), { elbow: [0.9, -0.5, 0.3] });
        armHang(P, 'l', { flex: 6 + 6 * up, elbow: 16 + 8 * up });
      },
    },
    grind: {
      frames: 32, loop: true, rate: 0.55,
      fn(P, r, ph) {
        const k = r.dims.H / 1.67, a = ph * TAU, x = MILL.r * cos(a), z = MILL.z + MILL.r * sin(a);
        kneelWork(P, r, -25 + 6 * sin(a), -8);
        P.rot('chest', -10, -5 * cos(a), 0);
        fist(P, r, 'r', V(x * k, (MILL.y + 0.045) * k, z * k), UP, V(-0.6, 0, -1), { elbow: [0.8, -0.5, 0.4] });
        fist(P, r, 'l', V(x * k, (MILL.y + 0.1) * k, z * k), UP, V(0.6, 0, -1), { elbow: [0.8, -0.5, 0.4] });
      },
    },
    light_low: { // he bends, and holds the torch's head into what is laid on the floor before him
      frames: 48, loop: false, rate: 1 / 5, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const d = r.dims, k = d.H / 1.67, dn = smooth(0, 0.34, ph) * (1 - smooth(0.7, 1, ph)), w = sin(ph * TAU * 3) * dn;
        stance(P, r, { dy: -0.3 * k * dn, pz: 0.18 * k * dn, pp: -32 * dn, lean: -24 * dn, chest: -8 * dn, neck: 20 * dn, head: -14 * dn, rz: -0.06 * k * dn, lz: 0.07 * k * dn });
        armHang(P, 'l', { elbow: 20 });
        fist(P, r, 'r', V(0.24 * k, d.H * 0.66, -0.2 * k).lerp(V((0.12 + 0.015 * w) * k, 0.46 * k, -0.44 * k), dn), V(0.1, 1, -0.1).lerp(V(-0.12, -0.62, -0.8), dn).normalize(), V(-1, 0.1, -0.25), { elbow: [0.7, -0.8, 0.3] });
      },
    },
    turn_pipe: {
      frames: 32, loop: true, rate: 0.35,
      fn(P, r, ph) {
        const k = r.dims.H / 1.67, a = ph * TAU;
        kneelWork(P, r, -10, -20);
        fist(P, r, 'r', V(PIPE.x * k, (PIPE.y + PIPE.r * cos(a)) * k, (PIPE.z + PIPE.r * sin(a)) * k), V(-1, 0, 0), V(0, -0.3, -1), { elbow: [0.8, -0.7, 0.4] });
        openHand(P, 'l', V(-0.14 * k, 0.5 * k, -0.2 * k), V(0, 0.2, -1), V(0, -1, -0.35), { curl: 22, elbow: [0.5, -0.5, 1] });
      },
    },
    spread_grain: {
      frames: 40, loop: true, rate: 0.3,
      fn(P, r, ph) {
        const k = r.dims.H / 1.67, s1 = sin(ph * TAU), c1 = cos(ph * TAU);
        kneelWork(P, r, -26 - 5 * c1, -14);
        P.rot('pelvis', -16, 0, 0);
        for (const [s, sg] of [['r', 1], ['l', -1]]) openHand(P, s, V((sg * 0.15 + 0.1 * s1) * k, (0.1 + 0.03 * Math.max(0, c1)) * k, (-0.56 - 0.1 * c1) * k), V(-sg, 0.1, 0.1), V(0.15 * s1, -0.35, -1), { curl: 16, icurl: 12, elbow: [0.7, -0.2, 0.5] });
      },
    },
    reap: {
      frames: 48, loop: true, rate: 0.3, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const k = r.dims.H / 1.67, reach = smooth(0, 0.25, ph) * (1 - smooth(0.72, 1, ph)), cut = smooth(0.36, 0.6, ph) * (1 - smooth(0.72, 0.95, ph));
        stance(P, r, { dy: -0.12 * k, pz: 0.16 * k, pp: -34, lean: -24 - 4 * reach, chest: -14, cy: 8 - 14 * cut, neck: 6, head: -10, lz: -0.14 * k, rz: 0.12 * k });
        openHand(P, 'l', V(-0.1 * k, (0.58 + 0.05 * reach) * k, (-0.42 - 0.12 * reach) * k), V(0.5, 1, 0), V(0.8, 0, -1), { curl: lerp(30, 78, smooth(0.2, 0.3, ph) * (1 - smooth(0.92, 1, ph))), icurl: 60, thumb: 40, elbow: [0.7, -0.8, 0.4] });
        fist(P, r, 'r', V((0.26 - 0.14 * cut) * k, (0.4 + 0.05 * (1 - reach)) * k, (-0.5 - 0.06 * reach + 0.2 * cut) * k), V(-0.2, 0.25, -1), V(-1, 0, 0.2 + 0.5 * cut), { elbow: [0.8, -0.8, 0.4] });
        void clamp;
      },
    },
  };
}
export const SIEVE_R = 0.235;
