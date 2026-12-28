// Human pose library. Each clip is a pure function of a phase (0..1) so the simulation can drive it
// deterministically from sim time; clips are baked once per rig into the animation atlas.
//
//   loop clips  : phase wraps (cycles: stand/breathing, walk, run, playing, swaying …)
//   one-shots   : 0 → 0.3 go down / act, 0.3 → 0.7 hold, 0.7 → 1 return (prostrate, bow, kneel)
//                 or 0 → 1 a single action (pour, throw)
//
// Research notes (see docs/decisions/people.md): prostration is FULL LENGTH — arms and legs spread flat,
// face down (Shevuot 16b; report §35.2); Birkat Kohanim in the Mikdash: hands raised ABOVE the head
// (Tamid 7:2; Sotah 38a), the Kohen Gadol not above the Tzitz (stam, report lock #37) → 'raise_hands_low';
// trumpets are raised (Tamid 7:3).
import { Vector3, Quaternion, Matrix4 } from 'three';
import { PoseBuilder, blendPose } from './pose.js';
import { TAU, smooth, clamp, lerp } from './util.js';
import { AMAH } from '../core/units.js';
import { LAMP } from '../world/heichal/menorah-form.js';
import { LYRES, lyreRot, stringAt } from './lyres.js';
import { slaughterClips } from './slaughter-clips.js';

const sin = Math.sin, cos = Math.cos, abs = Math.abs;
const V = (x, y, z) => new Vector3(x, y, z);

// ------------------------------------------------------------------------------------------- helpers
function stance(P, r, o = {}) {
  const d = r.dims;
  const elder = d.style === 'elder';
  P.off('pelvis', o.px || 0, (o.dy || 0) - (elder ? 0.018 : 0.006), o.pz || 0);
  P.rot('pelvis', o.pp || 0, o.py || 0, o.pr || 0);
  P.rot('spine', (o.lean || 0) + (elder ? -5 : -0.5), o.sy || 0, o.sr || 0);
  P.rot('chest', (o.chest || 0) + (elder ? -7 : 0.5), o.cy || 0, o.cr || 0);
  P.rot('neck', (o.neck ?? 0) + (elder ? 9 : 2.5), o.ny || 0, 0);
  P.rot('head', (o.head ?? 0) + (elder ? 2 : -2.5), o.hy || 0, o.hr || 0);
  if (!o.noLegs) {
    const fx = d.hipX * 1.02 + 0.012;
    const fz = o.fz || 0;
    P.leg('l', V(-fx + (o.lx || 0), d.ankleY, fz + (o.lz || 0)), { yaw: 7 });
    P.leg('r', V(fx + (o.rx || 0), d.ankleY, fz + (o.rz || 0)), { yaw: 7 });
  }
}

/**
 * Relaxed arm: the rig's rest splay (9°, see rig.js) is taken back so the arm hangs just clear of the hips and
 * the garments over them — the hand close to the thigh, not held out in an A-pose.
 */
function hangAdduction(r) {
  if (r._hangAdd != null) return r._hangAdd;
  const d = r.dims, k = d.H / 1.67;
  const sh = r.rest[r.index.uarm_r], wr = r.rest[r.index.hand_r];
  const armL = sh.distanceTo(wr);
  const clear = d.hips[0] * 1.06 + 0.014 + 0.03 * k; // hip half-width + tunic + forearm radius
  const out = Math.asin(clamp((clear - d.shX) / armL, -0.2, 0.35)) * 180 / Math.PI;
  r._hangAdd = 9 - out;
  return r._hangAdd;
}
function armHang(P, s, k = {}) {
  const sg = s === 'l' ? -1 : 1;
  P.rot(`clav_${s}`, 0, 0, (k.shrug || 0) * sg);
  P.rot(`uarm_${s}`, k.flex ?? 4, (k.twist || 0) * sg, -(k.add ?? hangAdduction(P.rig)) * sg);
  P.rot(`farm_${s}`, k.elbow ?? 10, (k.ftwist ?? 12) * sg, 0);
  P.rot(`hand_${s}`, k.wrist ?? 4, 0, (k.dev ?? 0) * sg);
  // a relaxed hand: the fingers held together in a soft cascade (index least, little finger most — the cascade
  // across the three is modelled in the mesh), the thumb alongside the index
  P.fingers(s, k.curl ?? 30, k.icurl ?? 22, k.thumb ?? 4);
}

function breathe(P, ph, a = 1) {
  const b = sin(ph * TAU);
  P.add('chest', 0.8 * b * a, 0, 0);
  P.add('clav_l', 0, 0, -0.6 * b * a);
  P.add('clav_r', 0, 0, 0.6 * b * a);
  P.add('neck', -0.4 * b * a, 0, 0);
}

/** a glance in a standing loop (lifelike-people): the head turns `deg` (yaw) over ≈ 5 % of the loop, holds for ≈ 9 %
 *  and comes back over ≈ 6 %, centred on phase `at` (wrapping) — once in a 16–20 s loop: ≈ 0.8 s in, 1.5 s held */
function glance(ph, at, deg) {
  let d = ph - at;
  d -= Math.round(d);
  return deg * smooth(-0.1, -0.05, d) * (1 - smooth(0.04, 0.1, d));
}

/** a seated figure awake (lifelike-people r2): a breath every 3 s (six a loop of 18 s) and once a loop a glance of
 *  `deg` (head 55 %, neck 45 %) at phase `at`, added on the key pose; the hands rest where the key pose put them */
function sitIdle(P, ph, at, deg) {
  const g = glance(ph, at, deg);
  P.add('neck', 0, 0.45 * g, 0);
  P.add('head', 0, 0.55 * g + 1.5 * sin(ph * TAU * 2 + 0.7), 0);
  breathe(P, ph * 6);
}

// grip offset of the fist centre from the wrist, hand-local (right; mirror x for left)
export function gripOffset(r, s) {
  const k = r.dims.handS || 1;
  return V((s === 'l' ? 1 : -1) * 0.012 * k, -0.072 * k, -0.006 * k);
}

/** hand world rotation from thumb & finger directions (model space) */
const _bm = new Matrix4();
function handQ(thumb, fingers) {
  const t = thumb.clone().normalize();
  const Z = t.clone().negate();
  const Y = fingers.clone().addScaledVector(t, -fingers.dot(t)).normalize().negate();
  const X = new Vector3().crossVectors(Y, Z);
  return new Quaternion().setFromRotationMatrix(_bm.makeBasis(X, Y, Z));
}

/** Place a fist (the grip centre) at `center` (model space) with given thumb/finger directions. */
function fist(P, r, s, center, thumb, fingers, o = {}) {
  const q = handQ(thumb, fingers);
  const wrist = center.clone().sub(gripOffset(r, s).applyQuaternion(q));
  P.arm(s, wrist, { elbow: o.elbow, handQ: q });
  P.fingers(s, o.curl ?? 85, o.icurl ?? (o.curl ?? 80), o.thumb ?? 40);
  return q;
}

/** open hand: wrist at `wrist`, palm/thumb directions given */
function openHand(P, s, wrist, thumb, fingers, o = {}) {
  P.arm(s, wrist, { elbow: o.elbow, elbowWorld: o.elbowWorld, handQ: handQ(thumb, fingers) });
  P.fingers(s, o.curl ?? 12, o.icurl ?? 8, o.thumb ?? 10, o.spread ?? 0);
}

// head/face reference points (model space, rest)
const lips = (r) => V(0, r.rest[r.index.head].y + 0.03 * r.dims.headS, -0.105 * r.dims.headS);

// ------------------------------------------------------------------------------------------- the lyres (lyres.js)
const _lm = new Matrix4();
/** a point of the instrument (its own frame) on the figure as now posed (model space); dir: a direction instead */
function onLyre(P, r, L, p, dir = false) {
  const k = r.dims.H / 1.67, w = P.world(P.i('chest')), c = r.rest[P.i('chest')];
  const v = p.clone().applyMatrix4(_lm.copy(L._rot || (L._rot = lyreRot(L))));
  if (!dir) v.add(V(L.at[0] * k - c.x, L.at[1] * k - c.y, L.at[2] * k - c.z));
  v.applyQuaternion(w.q);
  return dir ? v : v.add(w.p);
}
/** the hand placed so that the pad of its index finger is at `tip` (all model space), the fingers bent as given */
function tipHand(P, r, s, tip, thumb, fingers, o) {
  const hs = r.dims.handS, sg = s === 'l' ? -1 : 1, q = handQ(thumb, fingers), b = P.i(`idx2_${s}`);
  const local = V(sg * 0.157 * 0.045 * hs, -0.988 * 0.045 * hs, 0);
  const wrist = tip.clone();
  P.fingers(s, o.curl, o.icurl, o.thumb ?? 14, o.spread ?? 0);
  for (let n = 0; n < 3; n++) {
    P.arm(s, wrist, { elbow: o.elbow, handQ: q });
    const w = P.world(b);
    wrist.add(tip.clone().sub(local.clone().applyQuaternion(w.q).add(w.p)));
  }
  P.arm(s, wrist, { elbow: o.elbow, handQ: q });
}
/** the left arm round the instrument, its hand behind the strings: damp 0..1 = the fingertips laid on them */
function lyreLeft(P, r, L, i, u, damp) {
  const at = L.strings > i && i === Math.floor(i) ? stringAt(L, i, u) : stringAt(L, Math.floor(i), u).lerp(stringAt(L, Math.ceil(i), u), i - Math.floor(i));
  at.z += 0.009 + 0.016 * (1 - damp);
  tipHand(P, r, 'l', onLyre(P, r, L, at), onLyre(P, r, L, V(-0.25, 1, 0.25), true), onLyre(P, r, L, V(0.9, 0.3, -0.3), true), { curl: 20 - 8 * damp, icurl: 16 - 8 * damp, thumb: 8, spread: 6, elbow: [0.6, -1, 0.25] });
}
function lyreRest(P, r, L, walking = false) {
  lyreLeft(P, r, L, L.strings >> 1, 0.52, 1);
  if (!walking) { // the right hand steadies the chest's near corner from below
    openHand(P, 'r', onLyre(P, r, L, V(0.2, 0.03, 0.0)), V(0.2, 0.7, -1), V(-1, 0.05, -0.25), { curl: 40, icurl: 34, thumb: 26, elbow: [0.5, -1, 0.4] });
  }
}
/**
 * One turn of the clip = L.plucks, evenly spaced (the scripts give the phase from the melody's own notes): the right index
 * comes to its string from in front, bears on it, draws it a little toward the thumb and lets go at lyres.js pluckPhase(k),
 * lifts and goes on; the left hand behind the strings stops those that have rung. He sways with it a little, his eyes now
 * on the strings, now lifted.
 */
function playLyre(P, r, ph, L) {
  const n = L.plucks.length, w = sin(ph * TAU), w2 = sin(ph * TAU * 2);
  stance(P, r, { px: 0.007 * w, pr: -0.8 * w, sr: 1.1 * w, cy: 3 + 0.8 * w2, lean: -1.5, hy: -10 + 5 * w, hr: 1.8 * w, head: -9 + 6 * (0.5 + 0.5 * cos(ph * TAU + 0.6)) });
  breathe(P, ph * 2, 1.3);
  const q = ph * n, k = Math.floor(q) % n, f = q - Math.floor(q);
  const [i0, u0] = L.plucks[(k + n - 1) % n], [i1, u1] = L.plucks[k];
  const a = stringAt(L, i0, u0), b = stringAt(L, i1, u1);
  // f 0 … 0.34 over to the string in front of the others; to 0.44 onto it; to 0.55 drawing it aside; let go; to 1 lifted
  const e = smooth(0, 0.34, f), off = smooth(0.56, 0.72, f);
  const t = a.lerp(b, e);
  t.x += 0.007 * smooth(0.44, 0.55, f) * (1 - off) + 0.018 * (off + 1 - e);
  t.z -= 0.006 + 0.022 * Math.max(1 - smooth(0.2, 0.42, f), off);
  tipHand(P, r, 'r', onLyre(P, r, L, t), onLyre(P, r, L, V(0.15, 1, -0.1), true), onLyre(P, r, L, V(-0.78, -0.2, 0.6), true),
    { curl: 46 + 8 * sin(ph * TAU * 3), icurl: 30 + 16 * smooth(0.44, 0.6, f) * (1 - smooth(0.7, 1, f)), thumb: 22, elbow: [1, -0.6, -0.1] });
  const c = [2, 4, 3], g = Math.floor(q / 2) % (n / 2), h = (q / 2) % 1, L0 = c[g % 3], L1 = c[((g + 1) % (n / 2)) % 3];
  lyreLeft(P, r, L, L0 + (L1 - L0) * smooth(0.55, 0.9, h), 0.5, 1 - smooth(0.4, 0.55, h) * (1 - smooth(0.9, 1, h)));
}

// ------------------------------------------------------------------------------------------- locomotion
function feetCycle(P, r, ph, o) {
  const d = r.dims;
  const L = o.L, sF = o.stanceF;
  const halfW = d.hipX * 0.92;
  const a = d.ankleY, heelB = 0.05 * d.H / 1.67, ball = d.footLen * 0.55;
  for (const [s, sg, off] of [['r', 1, 0], ['l', -1, 0.5]]) {
    const u = (ph + off) % 1;
    let y, z, pitch, toe = 0;
    if (u < sF) {
      const k = u / sF;
      const zFlat = -L * sF / 2 + k * L * sF;
      pitch = o.heelStrike * (1 - smooth(0, 0.2, k)) - o.toeOff * smooth(0.55, 1, k);
      const th = pitch * Math.PI / 180;
      if (pitch >= 0) { // pivot at the heel
        y = a * cos(th) + heelB * sin(th);
        z = zFlat + heelB + a * sin(th) - heelB * cos(th);
      } else {          // pivot at the ball
        y = a * cos(th) - ball * sin(th);
        z = zFlat - ball + a * sin(th) + ball * cos(th);
        toe = -pitch * 0.9;
      }
    } else {
      const k = (u - sF) / (1 - sF);
      const e = (1 - cos(Math.PI * k)) / 2;
      z = L * sF / 2 - e * L * sF + (o.kick || 0) * sin(Math.PI * clamp(k * 1.3)) ;
      pitch = -o.toeOff * (1 - smooth(0, 0.4, k)) + o.heelStrike * smooth(0.55, 1, k);
      y = a + o.lift * sin(Math.PI * k) * (1 - 0.25 * k) + 0.03 * (1 - smooth(0, 0.3, k));
      toe = o.toeOff * 0.5 * (1 - smooth(0, 0.3, k));
    }
    P.leg(s, V(sg * halfW, y, z), { pitch, yaw: 4, toe });
  }
}

function walkBody(P, r, ph, o = {}) {
  const d = r.dims;
  const elder = d.style === 'elder';
  const run = !!o.run;
  const sw = cos(TAU * ph);
  const bobA = run ? 0.035 : 0.013, base = run ? -0.07 : -0.024;
  P.off('pelvis', (run ? 0.006 : 0.013) * sin(TAU * (ph - 0.05)),
    base + bobA * cos(2 * TAU * (ph - (run ? 0.18 : 0.3))) - (elder ? 0.02 : 0), 0);
  P.rot('pelvis', run ? -6 : -1.5, (run ? 8 : 5) * sw, (run ? 2 : 3) * sin(TAU * (ph - 0.05)));
  P.rot('spine', (run ? -10 : -2) + (elder ? -5 : 0), -(run ? 6 : 3) * sw, -1.5 * sin(TAU * (ph - 0.05)));
  P.rot('chest', (run ? -4 : 0) + (elder ? -7 : 0), -(run ? 7 : 3.5) * sw, -0.8 * sin(TAU * (ph - 0.05)));
  P.rot('neck', (run ? 8 : 3) + (elder ? 9 : 0), 2 * sw, 0);
  P.rot('head', (run ? 4 : -2) + 1.2 * cos(2 * TAU * (ph - 0.3)), 2.5 * sw, 0);
  if (!o.noArms) {
    const A = run ? 34 : (o.armSwing ?? 13);
    for (const [s, sg] of [['r', 1], ['l', -1]]) {
      const f = -sg * sw; // +1 = this arm forward
      P.rot(`clav_${s}`, 0, 0, 0);
      P.rot(`uarm_${s}`, 3 + A * f, 0, -(run ? 8 : hangAdduction(r) - 1) * sg);
      P.rot(`farm_${s}`, (run ? 78 : 12) + (run ? 12 : 9) * Math.max(0, f), 6 * sg, 0);
      P.rot(`hand_${s}`, 0, 0, 0);
      P.fingers(s, run ? 70 : 36, run ? 60 : 28, 16);
    }
  }
  feetCycle(P, r, ph, run
    ? { L: d.runStride, stanceF: 0.36, lift: 0.17, heelStrike: 8, toeOff: 38, kick: 0.12 }
    : { L: d.stride, stanceF: 0.6, lift: 0.07, heelStrike: 14, toeOff: 30 });
}

// ------------------------------------------------------------------------------------------- arm layers
function carryArms(P, r, ph) {
  const d = r.dims, y = d.H * 0.585, z = -0.27 * d.H / 1.67;
  const w = 0.135 * d.H / 1.67;
  openHand(P, 'r', V(w, y, z + 0.02), V(-0.2, 0.55, -1), V(-0.6, -0.15, -0.55), { curl: 30, elbow: [0.6, -0.6, 0.6] });
  openHand(P, 'l', V(-w, y, z + 0.02), V(0.2, 0.55, -1), V(0.6, -0.15, -0.55), { curl: 30, elbow: [0.6, -0.6, 0.6] });
}

function shoulderArms(P, r, ph, walking) {
  const d = r.dims, k = d.H / 1.67;
  // right hand steadies the load on the right shoulder
  openHand(P, 'r', V(0.17 * k, d.H * 0.93, -0.02 * k), V(-0.2, 0.3, -1), V(-0.3, 1, 0.1), { curl: 35, elbow: [0.4, -1, -0.5] });
  if (!walking) armHang(P, 'l', {});
}

function torchArm(P, r, ph) {
  const d = r.dims, k = d.H / 1.67;
  fist(P, r, 'r', V(0.24 * k, d.H * 0.72, -0.34 * k), V(0.05, 1, -0.12), V(-0.6, 0, -1), { elbow: [0.1, -1, 0.15] });      // (the elbow at his side: held out, it came through the mantle)
}

// ------------------------------------------------------------------------------------------- key poses
function keyStand(P, r) { stance(P, r); armHang(P, 'l'); armHang(P, 'r'); }

function keyKneel(P, r) {
  const d = r.dims;
  const thigh = r.rest[r.index.thigh_r].y - r.rest[r.index.shin_r].y;
  const hipY = 0.07 + thigh;
  P.off('pelvis', 0, hipY - r.rest[r.index.thigh_r].y, 0.02);
  P.rot('pelvis', 0, 0, 0);
  P.rot('spine', 1, 0, 0); P.rot('chest', 0, 0, 0); P.rot('neck', 3, 0, 0); P.rot('head', -6, 0, 0);
  for (const s of ['l', 'r']) {
    P.rot(`thigh_${s}`, -2, 0, 0);
    P.rot(`shin_${s}`, -90, 0, 0);
    P.rot(`foot_${s}`, -72, 0, 0);
    P.rot(`toe_${s}`, 0, 0, 0);
  }
  // hands resting on the thighs
  const k = d.H / 1.67;
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    openHand(P, s, V(sg * 0.13 * k, hipY - 0.06, -0.20 * k), V(0, 0.2, -1), V(0, -1, -0.35), { curl: 22, elbow: [0.4, -0.5, 1] });
  }
}

function keyBowDown(P, r) {
  const k = r.dims.H / 1.67;
  stance(P, r, { pz: 0.07 * k, dy: -0.01, pp: -22, lean: -22, chest: -18, neck: -6, head: -14 });
  for (const s of ['r', 'l']) armHang(P, s, { flex: 58, elbow: 14, add: 3 });
}

function keyHandsDown(P, r) { // kneeling, hands to the floor in front (on the way into full prostration)
  const d = r.dims, k = d.H / 1.67;
  const thigh = r.rest[r.index.thigh_r].y - r.rest[r.index.shin_r].y;
  const hipY = 0.07 + thigh * 0.93;
  P.off('pelvis', 0, hipY - r.rest[r.index.thigh_r].y, -0.05 * k);
  P.rot('pelvis', -38, 0, 0);
  P.rot('spine', -22, 0, 0); P.rot('chest', -14, 0, 0); P.rot('neck', 14, 0, 0); P.rot('head', -12, 0, 0);
  for (const s of ['l', 'r']) {
    P.rot(`thigh_${s}`, 20, 0, 0);
    P.rot(`shin_${s}`, -100, 0, 0);
    P.rot(`foot_${s}`, -60, 0, 0);
  }
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    openHand(P, s, V(sg * 0.24 * k, 0.07, -0.62 * k), V(-sg * 0.6, 0, -1), V(0, -0.3, -1), { curl: 6, elbow: [0.8, 0.4, 0.4] });
  }
}

function keyFlat(P, r) { // full-length hishtachavayah: face down, arms & legs spread (Shevuot 16b)
  const d = r.dims, k = d.H / 1.67;
  const lift = d.chest[1] + 0.035 * k;
  P.root(0, lift, 0.32 * k, -90, 0, 0);
  P.off('pelvis', 0, 0, 0);
  P.rot('pelvis', 0, 0, 0);
  P.rot('spine', 2, 0, 0); P.rot('chest', 2, 0, 0); P.rot('neck', 10, 0, 0); P.rot('head', 6, 0, 0);
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    P.rot(`clav_${s}`, 0, 0, 14 * sg);
    P.rot(`uarm_${s}`, 168, 0, 34 * sg);
    P.rot(`farm_${s}`, 6, 0, 0);
    P.rot(`hand_${s}`, 0, 80 * sg, 0);
    P.fingers(s, 6, 4, 8, 6);
    // the legs rest on the floor (thighs, knees and the tops of the feet down), a little apart: the hips flex
    // toward the floor from the chest-supported pelvis and the knees take it back (the robe lies on them — cloth.js)
    P.rot(`thigh_${s}`, 12.5, 0, 5 * sg);
    P.rot(`shin_${s}`, -12, 0, 0);
    P.rot(`foot_${s}`, -66, 0, 0);
    P.rot(`toe_${s}`, 10, 0, 0);
  }
}

function keySit(P, r) {
  const d = r.dims, k = d.H / 1.67;
  const seat = 0.46 * Math.min(1, k * 1.05);
  const hipY = seat + 0.085 * k;
  P.off('pelvis', 0, hipY - r.rest[r.index.thigh_r].y, 0);
  P.rot('pelvis', 0, 0, 0);
  P.rot('spine', 4, 0, 0); P.rot('chest', -2, 0, 0); P.rot('neck', 4, 0, 0); P.rot('head', -6, 0, 0);
  const fx = d.hipX * 1.15 + 0.02;
  const thigh = r.rest[r.index.thigh_r].y - r.rest[r.index.shin_r].y;
  P.leg('l', V(-fx, d.ankleY, -thigh * 0.98), { yaw: 6, knee: [0, 0.6, -1] });
  P.leg('r', V(fx, d.ankleY, -thigh * 0.98), { yaw: 6, knee: [0, 0.6, -1] });
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    openHand(P, s, V(sg * 0.13 * k, hipY + 0.06, -0.24 * k), V(0, 0.15, -1), V(0, -1, -0.5), { curl: 26, elbow: [0.5, -0.6, 1] });
  }
}

/** evaluate keyed one-shot: keys = [[t, fn], ...] (t ascending), eased blend between neighbours */
function keyed(keys) {
  return (P, r, ph) => {
    let i = 0;
    while (i < keys.length - 2 && ph > keys[i + 1][0]) i++;
    const [t0, f0] = keys[i], [t1, f1] = keys[i + 1];
    const k = smooth(0, 1, clamp((ph - t0) / Math.max(1e-6, t1 - t0)));
    if (k <= 0 || f0 === f1) { P.reset(); f0(P, r, ph); return; }
    if (k >= 1) { P.reset(); f1(P, r, ph); return; }
    const A = _aux(r, 0), B = _aux(r, 1);
    A.reset(); f0(A, r, ph);
    B.reset(); f1(B, r, ph);
    blendPose(P.lp, A.lp, B.lp, k);
  };
}
const _auxCache = new Map();
function _aux(r, n) {
  const key = `${r.key || r.type}:${n}`;
  if (!_auxCache.has(key)) _auxCache.set(key, new PoseBuilder(r));
  return _auxCache.get(key);
}

// ------------------------------------------------------------------------------------------- the clips
// frames = baked samples; loop; rate = natural cycles/second when auto-advanced; grip = prop attachment class
/** both hands on the head, between the horns (Yoma 36a; Rambam MK 3:14), the crown of it `y` m over the floor, half a metre
 *  before him: a lamb's, a goat's, a ram's; the lower the head, the deeper he bends. One hand behind the other along the head, which
 *  points 40° to his right (he faces 230, the beast west) */
function semichahOn(y) {
  const b = Math.min(1, Math.max(0, (1.12 - y) / 0.46));
  return {
    frames: 16, loop: true, rate: 0.25,
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67, press = 0.5 + 0.5 * sin(ph * TAU);
      stance(P, r, { dy: -0.04 * k * b, pz: 0.08 * k * b, pp: -14 * b, lean: -6 - 14 * b - 2 * press, chest: -4 - 6 * b, head: -6 - 8 * b, lz: -0.06, rz: 0.1 });
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        const h = palmDown(s);
        openHand(P, s, V(sg * 0.032 * k, y - 0.01 * press + (sg > 0 ? 0 : 0.012), (-0.5 - sg * 0.038) * k), h.thumb, h.fingers, { curl: 14, icurl: 8, thumb: 6, elbow: [0.8, -0.6, 0.4] });
      }
      breathe(P, ph, 1.4);
    },
  };
}
export const HUMAN_CLIPS = {
  // lifelike-people: two of the old 8 s sway-and-breath cycles per loop, and once a loop a glance (glance())
  stand: {
    frames: 48, loop: true, rate: 0.0625,
    fn(P, r, ph) {
      const w = sin(ph * TAU * 2), g = glance(ph, 0.62, -13);
      stance(P, r, { px: 0.009 * w, pr: -1.1 * w, sr: 0.7 * w, cr: 0.5 * w, hy: 2.2 * sin(ph * TAU * 2 + 1.3) + g, ny: 0.45 * g, hr: 0.8 * w });
      armHang(P, 'l'); armHang(P, 'r');
      breathe(P, ph * 4);
    },
  },
  walk: {
    frames: 32, loop: true, stride: 'stride',
    fn(P, r, ph) { walkBody(P, r, ph); },
  },
  run: {
    frames: 24, loop: true, stride: 'runStride',
    fn(P, r, ph) { walkBody(P, r, ph, { run: true }); },
  },
  carry: {
    frames: 16, loop: true, rate: 0.2, grip: 'tray',
    fn(P, r, ph) { stance(P, r, { lean: 1.5 }); carryArms(P, r, ph); breathe(P, ph); },
  },
  carry_walk: {
    frames: 32, loop: true, stride: 'stride', grip: 'tray',
    fn(P, r, ph) { walkBody(P, r, ph, { noArms: true }); carryArms(P, r, ph); },
  },
  carry_shoulder: {
    frames: 16, loop: true, rate: 0.2, grip: 'shoulder',
    fn(P, r, ph) { stance(P, r, { cr: -2, hr: 3 }); shoulderArms(P, r, ph, false); breathe(P, ph); },
  },
  carry_shoulder_walk: {
    frames: 32, loop: true, stride: 'stride', grip: 'shoulder',
    fn(P, r, ph) {
      walkBody(P, r, ph);
      shoulderArms(P, r, ph, true);
    },
  },
  torch: {
    frames: 16, loop: true, rate: 0.15, grip: 'fist', hand: 'r',
    fn(P, r, ph) { stance(P, r, { hy: 3 * sin(ph * TAU) }); armHang(P, 'l'); torchArm(P, r, ph); breathe(P, ph); },
  },
  torch_walk: {
    frames: 32, loop: true, stride: 'stride', grip: 'fist', hand: 'r',
    fn(P, r, ph) { walkBody(P, r, ph); torchArm(P, r, ph); },
  },
  prostrate: {
    frames: 64, loop: false, rate: 1 / 9,
    fn: keyed([[0, keyStand], [0.1, keyKneel], [0.19, keyHandsDown], [0.3, keyFlat], [0.7, keyFlat], [0.81, keyHandsDown], [0.9, keyKneel], [1, keyStand]]),
  },
  bow: {
    frames: 32, loop: false, rate: 1 / 4,
    fn: keyed([[0, keyStand], [0.3, keyBowDown], [0.7, keyBowDown], [1, keyStand]]),
  },
  kneel: {
    frames: 40, loop: false, rate: 1 / 6,
    fn: keyed([[0, keyStand], [0.3, keyKneel], [0.7, keyKneel], [1, keyStand]]),
  },
  sing: {
    frames: 24, loop: true, rate: 0.3,
    fn(P, r, ph) {
      const w = sin(ph * TAU);
      stance(P, r, { px: 0.012 * w, pr: -1.5 * w, sr: 1.4 * w, cr: 1.0 * w, hr: -3 * w, head: 4, neck: -3 });
      for (const [s, sg] of [['r', 1], ['l', -1]]) armHang(P, s, { flex: 14, elbow: 34, add: 2, ftwist: 30 });
      breathe(P, ph * 2, 1.6);
    },
  },
  play_kinnor: { frames: 64, loop: true, rate: 1 / 4.4, grip: 'lyre', fn: (P, r, ph) => playLyre(P, r, ph, LYRES.kinnor) },   // lyres.js
  play_nevel: { frames: 60, loop: true, rate: 1 / 5, grip: 'lyre', fn: (P, r, ph) => playLyre(P, r, ph, LYRES.nevel) },
  play_cymbal: { // Ben Arza's single cymbal (pair of plates) — clash at phase 0.5
    frames: 32, loop: true, rate: 0.5, grip: 'pair',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const open = ph < 0.5 ? smooth(0.05, 0.42, ph) * (1 - smooth(0.44, 0.5, ph)) : smooth(0.5, 0.7, ph) * 0.6 * (1 - smooth(0.75, 1, ph));
      const lift = smooth(0.0, 0.4, ph) * (1 - smooth(0.6, 1, ph));
      stance(P, r, { lean: -2 * lift, head: -4, neck: -2 });
      const gap = 0.045 + 0.24 * open;
      const y = d.H * (0.64 + 0.1 * lift), z = -0.33 * k;
      fist(P, r, 'r', V(gap * k, y, z), V(0, 1, -0.15), V(0, 0, -1), { elbow: [0.6, -1, 0.3] });
      fist(P, r, 'l', V(-gap * k, y, z), V(0, 1, -0.15), V(0, 0, -1), { elbow: [0.6, -1, 0.3] });
    },
  },
  blow_trumpet: {
    frames: 16, loop: true, rate: 0.25, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      stance(P, r, { lean: 2.5, chest: 3, neck: -6, head: 10 });
      const L = lips(r);
      const el = 24 * Math.PI / 180;
      const dir = V(0, sin(el), -cos(el));
      // head pitch moves the lips: approximate by lifting slightly
      const mp = L.clone().add(V(0, 0.012, 0.006));
      fist(P, r, 'r', mp.clone().addScaledVector(dir, 0.1 * k), dir.clone().negate(), V(-1, -0.3, 0), { elbow: [0.35, -1, 0.1] });
      fist(P, r, 'l', mp.clone().addScaledVector(dir, 0.27 * k).add(V(0, -0.012, 0)), dir.clone().negate(), V(1, -0.3, 0), { elbow: [0.35, -1, 0.05] });
      breathe(P, ph, 1.8);
    },
  },
  blow_shofar: {
    frames: 16, loop: true, rate: 0.25, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      stance(P, r, { lean: 2, neck: -5, head: 9, hy: -4 });
      const mp = lips(r).add(V(0.012, 0.01, 0.0));
      const dir = V(0.42, 0.22, -0.88).normalize();
      // fingers wrap from below so the horn's curve sweeps upward
      fist(P, r, 'r', mp.clone().addScaledVector(dir, 0.085 * k), dir.clone().negate(), V(0.45, 1, 0.25), { elbow: [0.4, -1, 0.1] });
      armHang(P, 'l', { flex: 30, elbow: 70, add: 8, ftwist: 40 });
      breathe(P, ph, 1.8);
    },
  },
  play_chalil: { // the reed pipe held down and away from the lips, the hands one below the other (Arachin 2:3)
    frames: 32, loop: true, rate: 0.25, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, sway = Math.sin(ph * 2 * Math.PI);
      stance(P, r, { lean: 2 + 1.2 * sway, chest: 2, neck: 2, head: 5 + 1.5 * sway });
      const mp = lips(r).add(V(0, -0.004, 0.0));
      const el = -46 * Math.PI / 180, dir = V(0, sin(el), -cos(el));
      fist(P, r, 'r', mp.clone().addScaledVector(dir, 0.115 * k), dir.clone().negate(), V(-1, -0.3, 0), { elbow: [0.5, -1, 0.1] });
      fist(P, r, 'l', mp.clone().addScaledVector(dir, 0.25 * k), dir.clone().negate(), V(1, -0.3, 0), { elbow: [0.5, -1, 0.05] });
      breathe(P, ph, 1.8);
    },
  },
  raise_hands: { // Birkat Kohanim in the Mikdash: hands above the head (Tamid 7:2)
    frames: 16, loop: true, rate: 0.2,
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      stance(P, r, { head: 2, neck: -2 });
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        openHand(P, s, V(sg * 0.15 * k, d.H * 1.075, -0.15 * k), V(-sg, 0.15, 0.05), V(sg * 0.08, 1, -0.1),
          { curl: 4, icurl: 2, thumb: 0, spread: 9, elbow: [1, -0.5, 0.2] });
      }
      breathe(P, ph);
    },
  },
  raise_hands_low: { // the Kohen Gadol does not raise his hands above the Tzitz (Sotah 7:6, stam): the fingertips,
    // not the wrists, stay at the plate (about 0.955 H)
    frames: 16, loop: true, rate: 0.2,
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      stance(P, r, { head: 2 });
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        openHand(P, s, V(sg * 0.23 * k, d.H * 0.845, -0.14 * k), V(-sg, 0.15, 0.05), V(sg * 0.1, 1, -0.15),
          { curl: 4, icurl: 2, thumb: 0, spread: 9, elbow: [1, -0.8, 0.2] });
      }
      breathe(P, ph);
    },
  },
  pour: {
    frames: 32, loop: false, rate: 1 / 4, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const up = smooth(0, 0.3, ph) * (1 - smooth(0.78, 1, ph));
      const tilt = smooth(0.32, 0.5, ph) * (1 - smooth(0.66, 0.8, ph));
      stance(P, r, { lean: -6 * up, chest: -4 * up, head: -8 * up });
      const a = tilt * 100 * Math.PI / 180;
      fist(P, r, 'r', V(0.17 * k, d.H * (0.56 + 0.12 * up), -(0.2 + 0.16 * up) * k), V(-sin(a) * 0.9, cos(a), -0.15), V(0, 0, -1), { elbow: [0.7, -1, 0.3] });
      armHang(P, 'l', { flex: 8 + 20 * up, elbow: 20 + 30 * up });
    },
  },
  throw: { // zerikah: the blood cast from the mizrak at the altar's corner, underarm: the vessel drawn back level beside
    // the hip, swung forward and stopped short with its mouth tipped to the altar — the blood leaves over the far lip
    // (contents.js RELEASE.throw) — then brought back level
    frames: 40, loop: false, rate: 1 / 2.5, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const back = smooth(0.04, 0.34, ph) * (1 - smooth(0.36, 0.46, ph));
      const fwd = smooth(0.36, 0.48, ph) * (1 - smooth(0.62, 0.95, ph));
      const tip = smooth(0.42, 0.49, ph) * (1 - smooth(0.58, 0.8, ph));
      const step = smooth(0.02, 0.2, ph) * (1 - smooth(0.8, 1, ph));
      stance(P, r, { lean: -3 * step - 9 * fwd + 3 * back, dy: -0.025 * k * fwd, pz: (0.03 * back - 0.05 * fwd) * k, cy: -12 * back + 9 * fwd, py: -5 * back + 4 * fwd, head: -4 - 3 * fwd, neck: -4, lz: -0.11 * k * step, rz: 0.08 * k * step });
      const c = holdAt(P, r).lerp(V(0.27 * k, d.H * 0.56, -0.12 * k), back).lerp(V(0.17 * k, d.H * 0.6, -0.56 * k), fwd);
      const a = (62 * tip - 6 * back) * D2R;
      fist(P, r, 'r', c, V(-0.04, cos(a), -sin(a)), V(-0.12, -sin(a), -cos(a)), { ...HOLD_GRIP, elbow: [0.5, -1, 0.5] });
      armHang(P, 'l', { flex: 8 + 14 * fwd - 6 * back, elbow: 18 + 10 * fwd });
    },
  },
  sprinkle: { // dip the finger, flick "like one who whips" — bowl in the left hand
    frames: 24, loop: true, rate: 0.7, grip: 'fist', hand: 'l',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      stance(P, r, { lean: -4, head: -6 });
      fist(P, r, 'l', V(-0.1 * k, d.H * 0.6, -0.34 * k), V(0, 1, -0.2), V(1, 0, -0.4), { elbow: [0.5, -1, 0.4] });
      const dip = 1 - smooth(0.15, 0.4, ph) * (1 - smooth(0.85, 1, ph));
      const flick = smooth(0.4, 0.55, ph) * (1 - smooth(0.6, 0.85, ph));
      openHand(P, 'r', V((-0.0 + 0.12 * (1 - dip)) * k, d.H * (0.715 + 0.03 * (1 - dip) - 0.08 * flick), (-0.2 - 0.17 * (1 - dip) - 0.1 * flick) * k),
        V(-0.5, 0.2, -1), V(-0.2, -1, -0.6 - flick), { curl: 75, icurl: 5, thumb: 40, elbow: [0.6, -1, 0.3] });
    },
  },
  // the blood of a sin-offering given with the finger on the altar's horn (Vayikra 4:25; Zevachim 5:3): he dips the right
  // forefinger in the basin his left hand holds, takes the drop off on its rim, lifts it to the horn before him and draws
  // it down the edge. The horn from the sovev: 1.44–1.92 m above his feet, a forearm before him
  daub_horn: {      // (the basin at his left side: the altar's corner comes between his hands)
    frames: 40, loop: false, rate: 0.125, grip: 'fist', hand: 'l',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67, bell = (a, b, c, e) => smooth(a, b, ph) * (1 - smooth(c, e, ph));
      const dip = bell(0.04, 0.14, 0.32, 0.42), in_ = bell(0.12, 0.2, 0.22, 0.28), rim = bell(0.24, 0.28, 0.3, 0.34), up = bell(0.34, 0.5, 0.8, 0.94), down = smooth(0.54, 0.78, ph);
      stance(P, r, { lean: -4 - 3 * dip - 5 * up, chest: -2 * up, head: -6 - 16 * dip + 16 * up });
      fist(P, r, 'l', V(-0.225 * k, d.H * 0.6, -0.27 * k), V(0, 1, -0.2), V(1, 0, -0.4), { elbow: [0.5, -1, 0.4] });
      const R0 = V(0.2 * k, d.H * 0.53, -0.13 * k), D = V(-0.125 * k, d.H * (0.765 - 0.045 * in_), (-0.125 - 0.1 * rim) * k), H = V(0.05 * k, d.H * (0.945 - 0.07 * down), -0.31 * k);
      const w = R0.clone().lerp(D, dip).lerp(H, up);
      const thumb = V(-0.2, 0, -1).lerp(V(-0.5, 0.2, -1), dip).lerp(V(-1, 0.15, 0.1), up).normalize(), dir = V(-0.05, -1, -0.15).lerp(V(-0.25, -1, -0.3), dip).lerp(V(-0.1, 0.75, -0.7), up).normalize();
      openHand(P, 'r', w, thumb, dir, { curl: 30 + 45 * Math.max(dip, up), icurl: 8, thumb: 35, elbow: [0.6, -1, 0.3 + 0.4 * up] });
    },
  },
  part_ash: { // the ash on the golden altar's top pushed away from him with the edge of his hand, till the gold is bared (Yoma 59a); the basin in his left
    frames: 32, loop: false, rate: 0.3, grip: 'fist', hand: 'l',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67, on = smooth(0, 0.22, ph) * (1 - smooth(0.8, 1, ph)), q = 0.5 - 0.5 * Math.cos(clamp((ph - 0.2) / 0.6) * TAU * 2), far = smooth(0.2, 0.75, ph) * 0.6 + 0.4 * q;
      stance(P, r, { lean: -4 - 30 * on, chest: -14 * on, pz: 0.05 * k * on, head: -6 - 10 * on });
      fist(P, r, 'l', V(-0.12 * k, d.H * 0.6, -0.34 * k), V(0, 1, -0.2), V(1, 0, -0.4), { elbow: [0.5, -1, 0.4] });
      openHand(P, 'r', V(0.2 * k, d.H * 0.53, -0.13 * k).lerp(V((0.1 - 0.07 * Math.sin(ph * 14)) * k, 0.755 * k, (-0.37 - 0.13 * far) * k), on), V(-0.2, 0, -1).lerp(V(-0.3, 1, 0), on).normalize(), V(-0.05, -1, -0.15).lerp(V(-0.45, -0.5, -0.8), on).normalize(), { curl: 14, icurl: 10, thumb: 20, elbow: [0.6, -1, 0.3 + 0.3 * on] });
    },
  },
  daub_horn_low: {      // … on a horn at the height of his hip: the golden altar's (Shemot 30:10; Yoma 5:5)
    frames: 40, loop: false, rate: 0.125, grip: 'fist', hand: 'l',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67, bell = (a, b, c, e) => smooth(a, b, ph) * (1 - smooth(c, e, ph));
      const dip = bell(0.04, 0.14, 0.32, 0.42), in_ = bell(0.12, 0.2, 0.22, 0.28), rim = bell(0.24, 0.28, 0.3, 0.34), up = bell(0.34, 0.5, 0.8, 0.94), down = smooth(0.54, 0.78, ph);
      stance(P, r, { lean: -4 - 3 * dip - 16 * up, chest: -7 * up, head: -6 - 16 * dip + 2 * up });
      fist(P, r, 'l', V(-0.1 * k, d.H * 0.6, -0.36 * k), V(0, 1, -0.2), V(1, 0, -0.4), { elbow: [0.5, -1, 0.4] });
      const R0 = V(0.2 * k, d.H * 0.53, -0.13 * k), D = V(0.0, d.H * (0.765 - 0.045 * in_), (-0.215 - 0.1 * rim) * k), H = V(0.05 * k, d.H * (0.478 - 0.035 * down), -0.33 * k);
      const w = R0.clone().lerp(D, dip).lerp(H, up);
      const thumb = V(-0.2, 0, -1).lerp(V(-0.5, 0.2, -1), dip).lerp(V(-1, 0.15, 0.1), up).normalize(), dir = V(-0.05, -1, -0.15).lerp(V(-0.25, -1, -0.3), dip).lerp(V(-0.05, -0.45, -0.9), up).normalize();
      openHand(P, 'r', w, thumb, dir, { curl: 30 + 45 * Math.max(dip, up), icurl: 8, thumb: 35, elbow: [0.6, -1, 0.3 + 0.4 * up] });
    },
  },
  sleep: { // on the side, knees drawn up (the young kohanim slept on the Moked floor, Tamid 1:1)
    // lifelike-people r2: 36 frames (was 12: four samples a breath drew it as a zig-zag) and a deeper breath
    frames: 36, loop: true, rate: 0.08, grip: 'pillow_side',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      P.root(0, d.chest[0] * 0.95, 0, 0, 0, -90);
      P.rot('pelvis', 0, 0, 0);
      P.rot('spine', -8, 0, 0); P.rot('chest', -8, 0, 0); P.rot('neck', -6, 0, -8); P.rot('head', -8, 0, -6);
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        P.rot(`thigh_${s}`, 62 + (s === 'l' ? 8 : 0), 0, 0);
        P.rot(`shin_${s}`, -88, 0, 0);
        P.rot(`foot_${s}`, -25, 0, 0);
      }
      breathe(P, ph * 3, 2);   // asleep: a slow, deep breath (≈ 4.2 s)
      // the arms rest on the floor in front of him (model space while lying on the right side: +y up off the floor,
      // +x toward the head, −z his front): the lower (right) arm comes forward from under the body, its hand palm down
      // before the face; the upper (left) arm has fallen forward over it, the hand on the floor before the chest. (They
      // were held out at shoulder height — 0.4 m up in the air, the lower one under the floor — and the cover hung
      // from them as a wall round the head.)
      const sR = P.worldPos('uarm_r'), sL = P.worldPos('uarm_l');
      openHand(P, 'r', V(sR.x + 0.13 * k, 0.04 * k, sR.z - 0.25 * k), V(-0.85, 0, -0.5), V(0.5, 0, -0.85),
        { curl: 34, icurl: 26, thumb: 14, elbow: [-0.4, 0.3, -0.6], elbowWorld: true });
      openHand(P, 'l', V(sL.x - 0.05 * k, 0.05 * k, sL.z - 0.36 * k), V(0.6, 0, 0.8), V(0.8, -0.05, -0.6),
        { curl: 30, icurl: 22, thumb: 12, elbow: [0, -1, -0.3], elbowWorld: true });
    },
  },
  lie: { // on the back, the hands resting on the belly and the elbows by the sides: ≈ 0.47 m across the elbows, so
    // the elders fit the 1-amah rovadin (Tamid 1:1) — the arms at the sides made the figure ≈ 0.7 m wide
    frames: 36, loop: true, rate: 0.08, grip: 'pillow_back',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const lift = d.chest[1] + 0.01;
      P.root(0, lift, 0, 90, 0, 0);
      P.rot('neck', -10, 0, 0); P.rot('head', -6, 8, 0);
      // the right knee a little drawn up, its heel on the floor (qa-r1: under the mantle a knee, not a flat slab, tells the
      // eye where the body is)
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        if (s === 'r') { P.rot('thigh_r', 21, 0, 3); P.rot('shin_r', -40, 0, 0); P.rot('foot_r', -5, 0, 2); }
        else { P.rot(`thigh_${s}`, 8, 0, 2 * sg); P.rot(`shin_${s}`, -14, 0, 0); P.rot(`foot_${s}`, -25, 0, 2 * sg); }
      }
      breathe(P, ph * 3, 2);   // asleep: a slow, deep breath (≈ 4.2 s)
      // model space while lying: +y up off the floor, +z toward the head. The wrists over the flanks on the belly's
      // top, palms down, fingers toward the navel, thumbs toward the chest; the right hand a little higher
      const yB = lift + d.waist[1] + 0.046 * k, zB = r.rest[r.index.spine].y;
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        const w = V(sg * 0.118 * k, yB, zB + (s === 'r' ? 0.02 : -0.055) * k);
        openHand(P, s, w, V(-sg * 0.3, 0.05, 0.85), V(-sg * 0.85, -0.38, -0.3), { curl: 30, icurl: 22, thumb: 14, elbow: [0.24, -0.5, 0.8] });
      }
    },
  },
  // lifelike-people r2: an 18 s loop, a breath every 3 s (awake), once a loop a glance of 12° and back (sitIdle)
  sit: { // on a seat ≈ 1 amah high; origin = floor point under the seat
    frames: 48, loop: true, rate: 1 / 18,
    fn(P, r, ph) { keySit(P, r); sitIdle(P, ph, 0.55, 12); },
  },
  slaughter: { // shechitah: bent over the animal, knife drawn to and fro (holachah / hava'ah)
    frames: 24, loop: true, rate: 0.8, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      stance(P, r, { dy: -0.16 * k, pz: 0.12 * k, pp: -30, lean: -24, chest: -12, neck: 2, head: -14, lz: -0.05, rz: 0.08 });
      const s = sin(ph * TAU);
      fist(P, r, 'r', V((0.04 + 0.08 * s) * k, 0.36 * k, -0.52 * k), V(-1, -0.1, -0.15), V(0, -1, 0.1), { elbow: [0.9, -0.2, 0.3] });
      openHand(P, 'l', V(-0.2 * k, 0.32 * k, -0.5 * k), V(0.5, 0, -1), V(0, -1, -0.4), { curl: 50, elbow: [0.9, -0.2, 0.3] });
    },
  },
  sweep: { // raking with the magrefah (two hands on the long handle)
    frames: 24, loop: true, rate: 0.5, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const s = sin(ph * TAU);
      stance(P, r, { lean: -8 - 4 * s, chest: -4, cy: 8, py: 5, head: -12, lz: -0.12, rz: 0.1 });
      const ax = V(-0.28, -0.62, -0.73).normalize();
      const top = V(0.15 * k, d.H * (0.6 + 0.02 * s), (-0.1 - 0.12 * s) * k);
      fist(P, r, 'r', top, ax.clone().negate(), V(-1, 0, 0.3), { elbow: [0.6, -1, 0.3] });
      fist(P, r, 'l', top.clone().addScaledVector(ax, 0.42 * k), ax.clone().negate(), V(1, 0, -0.3), { elbow: [0.6, -1, 0.3] });
    },
  },
  circle_lot: { // the lottery: hand put forward, fingers out (Yoma 2:1 — never the thumb)
    frames: 24, loop: false, rate: 1 / 3, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const up = smooth(0.05, 0.3, ph) * (1 - smooth(0.75, 0.95, ph));
      stance(P, r, { head: -6 * up });
      armHang(P, 'l');
      const y = d.H * (0.52 + 0.17 * up), z = -(0.12 + 0.24 * up) * k;
      P.arm('r', V(0.2 * k - 0.05 * up, y, z), { elbow: [0.5, -1, 0.5] });
      P.aimHand('r', [0, 0.3 + 0.7 * up, -1], [0, -1 + up, -0.3 - up], true);
      P.fingers('r', 85, 85 - 82 * up, 70);
    },
  },
  point: {
    frames: 16, loop: true, rate: 0.12,
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      stance(P, r, { cy: -5, hy: -4 });
      armHang(P, 'l');
      P.arm('r', V(0.3 * k, d.H * 0.86, -0.62 * k), { elbow: [0.5, -1, 0.2] });
      P.aimHand('r', [-0.2, 0.6, -0.4], [0.3, 0.25, -1], true);
      P.fingers('r', 88, 0, 50);
      breathe(P, ph * 2);
    },
  },
};

// ------------------------------------------------------------------------------------------- offering poses
// For the sim's individual offerings and the tamid (docs/decisions/people-realism.md):
//   semichah — the owner leans both hands on the animal's head "with all his strength" (Menachot 9:8; Yoma 36a);
//   hold_legs — the limb-winners hold the bound tamid (Tamid 4:1; Rambam Temidin 1:10 — held by hand);
//   receive — kabbalah: the blood caught in the mizrak under the throat;
//   flay — at the hook, knife in the right hand, the left drawing the hide down (Tamid 4:2);
//   carry_limbs(_walk) — a limb on each open palm as Tamid 4:3 lists them (setProps(right, left));
//   lead(_walk) — leading an animal on a rope (Tamid 3:5 "he draws it"; animal.setLead(actor));
//   wave — tenufah: the portions on the palms moved to and fro, up and down (Menachot 61a);
//   kemitzah — the handful of a meal offering taken with three fingers closed over the palm (Menachot 11a);
//   melikah — the bird held in the left hand, its nape nipped with the right thumbnail (Vayikra 1:15; Zevachim 64b);
//   stoke — turning the limbs on the pyre with the fork (Tamid 1:4; 2:5 — all night);
//   toss — laying a limb onto the fire; salt — salting the limbs on the ramp (Tamid 4:3).
const palmUp = (s) => ({ thumb: V(s === 'r' ? 1 : -1, 0.25, -0.05), fingers: V(s === 'r' ? -0.05 : 0.05, 0.12, -1) });
const palmDown = (s) => ({ thumb: V(s === 'r' ? -1 : 1, 0.1, -0.15), fingers: V(0, -0.35, -1) });

function carryLimbsArms(P, r, ph, lift = 0) {
  const d = r.dims, k = d.H / 1.67;
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    const h = palmUp(s);
    openHand(P, s, V(sg * 0.2 * k, d.H * 0.6 + lift, -0.24 * k), h.thumb, h.fingers, { curl: 28, icurl: 22, thumb: 14, elbow: [0.5, -1, 0.6] });
  }
}

function carryLimbArms(P, r, lift = 0) {
  const d = r.dims, k = d.H / 1.67, hr = palmUp('r');
  openHand(P, 'r', V(0.12 * k, d.H * 0.6 + lift, -0.25 * k), hr.thumb, V(-0.25, 0.1, -1), { curl: 26, icurl: 20, thumb: 14, elbow: [0.5, -1, 0.6] });
  openHand(P, 'l', V(-0.13 * k, d.H * 0.592 + lift, -0.37 * k), V(-0.5, 0.2, -0.9), V(1, 0.05, -0.42), { curl: 22, icurl: 18, thumb: 16, elbow: [0.7, -1, 0.4] });
}
function tossArms(P, r, ph, one, dish) {
  const d = r.dims, k = d.H / 1.67;
  const dip = smooth(0, 0.22, ph) * (1 - smooth(0.24, 0.42, ph)), up = smooth(0.24, 0.52, ph) * (1 - smooth(0.66, 1, ph));
  stance(P, r, { dy: (-0.05 * dip + 0.012 * up) * k, pz: (0.04 * dip - 0.03 * up) * k, lean: 1 - 6 * dip - 9 * up, chest: -5 * up, neck: -2, head: -5 - 4 * up, lz: -0.09 * up * k, rz: 0.02 * up * k });
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    const h = palmUp(s), w = one ? (s === 'r' ? 0.12 : -0.1) : sg * 0.19;
    openHand(P, s, V(w * k, d.H * (0.6 - 0.07 * dip + 0.09 * up), -((one && s === 'l' ? 0.32 : 0.24) - 0.05 * dip + 0.27 * up) * k), h.thumb, h.fingers.clone().add(V(one && s === 'l' ? 0.6 * (1 - up) : 0, (dish ? -0.95 : 0.75) * up, 0)),
      { curl: 26 - 20 * up, icurl: 20 - 16 * up, thumb: 14 + 10 * up, elbow: [0.6, -1, 0.5] });
  }
}

function leadArm(P, r, back) {
  const d = r.dims, k = d.H / 1.67;
  fist(P, r, 'r', V(0.22 * k, d.H * (back ? 0.5 : 0.53), (back ? 0.06 : -0.16) * k), V(0.15, 0.4, back ? 0.9 : -0.9), V(-1, -0.2, 0), { elbow: [0.4, -1, back ? -0.2 : 0.4], curl: 88 });
}

export const OFFERING_CLIPS = {
  semichah: semichahOn(0.775), semichah_goat: semichahOn(0.875), semichah_ram: semichahOn(0.905),
  semichah_high: { // on a bull's head
    frames: 16, loop: true, rate: 0.25,
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const press = 0.5 + 0.5 * sin(ph * TAU);
      stance(P, r, { lean: -6 - 2 * press, chest: -4, head: -6, lz: -0.08, rz: 0.12 });
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        const h = palmDown(s);
        openHand(P, s, V(sg * 0.07 * k, 1.12 - 0.01 * press, -0.46 * k), h.thumb, h.fingers, { curl: 14, icurl: 8, thumb: 6, elbow: [0.9, -0.5, 0.3] });
      }
      breathe(P, ph, 1.4);
    },
  },
  hold_legs: {
    frames: 16, loop: true, rate: 0.3,
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      keyKneel(P, r);
      P.rot('spine', -16, 0, 0); P.rot('chest', -14, 0, 0); P.rot('neck', 6, 0, 0); P.rot('head', -16, 0, 0);
      const tug = 0.01 * sin(ph * TAU * 2);
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        const h = palmDown(s);
        openHand(P, s, V(sg * 0.1 * k, 0.24 + tug, -0.5 * k), h.thumb, V(0, -0.8, -0.6), { curl: 70, icurl: 66, thumb: 40, elbow: [0.8, -0.3, 0.5] });
      }
    },
  },
  receive: { // kabbalah: down on his knees beside the bound animal, the basin in the right hand under its neck, a palm's width
    // off the floor (it has no foot to stand on: Pesachim 64a), the left hand steadying it from below
    frames: 16, loop: true, rate: 0.3, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const b = 0.003 * sin(ph * TAU);
      keyKneel(P, r);
      P.rot('pelvis', -22, 0, 0);
      P.rot('spine', -24, 0, 0); P.rot('chest', -18, -5, 0); P.rot('neck', 2, 0, 0); P.rot('head', -4, 0, 0);
      for (const [s, sg] of [['l', -1], ['r', 1]]) { P.rot(`thigh_${s}`, 21, 0, 4 * sg); P.rot(`shin_${s}`, -90, 0, 0); P.rot(`foot_${s}`, -70, 0, 0); }
      fist(P, r, 'r', V(0.11 * k, 0.165 * k + b, -0.47 * k), V(0, 1, -0.03), V(-0.25, 0, -1), { ...HOLD_GRIP, elbow: [0.9, 0.1, 0.5] });
      openHand(P, 'l', V(-0.12 * k, 0.115 * k + b, -0.35 * k), V(-0.5, 0.15, -0.6), V(0.8, -0.1, -0.7), { curl: 24, icurl: 18, elbow: [0.8, -0.1, 0.4] });
    },
  },
  water_beast: { // the gold cup held to the lamb's muzzle (Tamid 3:4): on his knees before it, the rim ≈ 0.55 m up, his left under it
    frames: 16, loop: false, rate: 1 / 30, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67, b = 0.003 * sin(ph * TAU * 6), tip = 14 * D2R * smooth(0.3, 0.9, ph);
      keyKneel(P, r);
      P.rot('pelvis', -6, 0, 0); P.rot('spine', -9, 0, 0); P.rot('chest', -7, -4, 0); P.rot('head', -14, 0, 0);
      for (const [s, sg] of [['l', -1], ['r', 1]]) P.rot(`thigh_${s}`, 5, 0, 4 * sg);
      fist(P, r, 'r', V(0.11 * k, 0.393 * k + b, -0.5 * k), V(0, 1, -0.03 - tip), V(-0.25, 0, -1), { ...HOLD_GRIP, elbow: [0.9, -0.3, 0.5] });
      openHand(P, 'l', V(-0.07 * k, 0.36 * k + b, -0.38 * k), V(-0.5, 0.15, -0.6), V(0.8, -0.1, -0.7), { curl: 24, icurl: 18, elbow: [0.8, -0.4, 0.4] });
    },
  },
  flay: {
    frames: 32, loop: true, rate: 0.35, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const cut = sin(ph * TAU), pull = 0.5 + 0.5 * sin(ph * TAU + 1.2);
      stance(P, r, { lean: -6, chest: -4, head: -10 + 4 * cut, lz: -0.06, rz: 0.06, cy: 6 * cut });
      fist(P, r, 'r', V(0.06 * k, d.H * (0.6 - 0.05 * cut), -0.33 * k), V(-0.2, 0.3, -1), V(-1, -0.3, 0), { elbow: [0.7, -1, 0.3] });
      openHand(P, 'l', V(-0.1 * k, d.H * (0.64 - 0.04 * pull), -(0.3 + 0.03 * pull) * k), V(1, 0.2, -0.3), V(0, -0.6, -1), { curl: 62, icurl: 55, thumb: 35, elbow: [0.7, -1, 0.3] });
    },
  },
  carry_limbs: {
    frames: 16, loop: true, rate: 0.2, grip: 'pair', pairGrip: 'palm',
    fn(P, r, ph) { stance(P, r, { lean: 1 }); carryLimbsArms(P, r, ph); breathe(P, ph); },
  },
  carry_limbs_walk: {
    frames: 32, loop: true, stride: 'stride', grip: 'pair', pairGrip: 'palm',
    fn(P, r, ph) { walkBody(P, r, ph, { noArms: true }); carryLimbsArms(P, r, ph, 0.006 * cos(2 * TAU * ph)); },
  },
  // lifelike-people: the man waiting with his animal on the lead sways and breathes as 'stand' does (the lead hand is
  // an IK target, so it stays put on the rope) and once a loop looks down to his right, along the lead, and back
  lead: {
    frames: 48, loop: true, rate: 0.0625, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const w = sin(ph * TAU * 2), g = glance(ph, 0.45, 1);
      stance(P, r, {
        cy: -4, px: 0.007 * w, pr: -0.9 * w, sr: 0.6 * w, hr: 0.6 * w,
        hy: 2 * sin(ph * TAU * 2 + 1.3) - 10 * g, ny: -4 * g, head: -11 * g, neck: 2.5 - 4 * g,
      });
      armHang(P, 'l'); leadArm(P, r, false); breathe(P, ph * 4);
    },
  },
  lead_walk: {
    frames: 32, loop: true, stride: 'stride', grip: 'fist', hand: 'r',
    fn(P, r, ph) { walkBody(P, r, ph); leadArm(P, r, true); },
  },
  wave: {
    frames: 32, loop: true, rate: 0.4, grip: 'pair', pairGrip: 'palm',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      // to and fro (molich u'mevi), then up and down (ma'aleh u'morid)
      const fwd = ph < 0.5 ? sin(ph * 2 * TAU) : 0, up = ph >= 0.5 ? sin((ph - 0.5) * 2 * TAU) : 0;
      stance(P, r, { lean: -3 - 3 * fwd, chest: -2 });
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        const h = palmUp(s);
        openHand(P, s, V(sg * 0.13 * k, d.H * (0.62 + 0.05 * up), -(0.3 + 0.09 * fwd) * k), h.thumb, h.fingers, { curl: 24, elbow: [0.6, -1, 0.5] });
      }
    },
  },
  kemitzah: {
    frames: 32, loop: true, rate: 0.3, grip: 'palm', hand: 'l',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const dip = smooth(0.1, 0.35, ph) * (1 - smooth(0.6, 0.85, ph));
      stance(P, r, { lean: -8, chest: -4, head: -16 });
      const h = palmUp('l');
      openHand(P, 'l', V(-0.06 * k, d.H * 0.56, -0.3 * k), h.thumb, h.fingers, { curl: 30, elbow: [0.6, -1, 0.5] });
      const hd = palmDown('r');
      openHand(P, 'r', V(0.02 * k, d.H * (0.66 - 0.05 * dip), -0.31 * k), hd.thumb, V(0, -0.9, -0.4), { curl: 20 + 70 * smooth(0.3, 0.5, ph) * (1 - smooth(0.9, 1, ph)), icurl: 15, thumb: 20, elbow: [0.6, -1, 0.4] });
    },
  },
  melikah: {
    frames: 24, loop: true, rate: 0.3, grip: 'palm', hand: 'l',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const nip = smooth(0.3, 0.45, ph) * (1 - smooth(0.75, 0.9, ph));
      stance(P, r, { lean: -6, chest: -4, head: -14 });
      const h = palmUp('l');
      openHand(P, 'l', V(-0.06 * k, d.H * 0.62, -0.3 * k), h.thumb, h.fingers, { curl: 45, elbow: [0.6, -1, 0.5] });
      openHand(P, 'r', V(0.01 * k, d.H * (0.67 - 0.012 * nip), -0.34 * k), V(-0.4, 0.2, -1), V(0.2, -1, -0.3), { curl: 70, icurl: 45, thumb: 30 + 30 * nip, elbow: [0.6, -1, 0.4] });
    },
  },
  stoke: {
    frames: 24, loop: true, rate: 0.35, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const s = sin(ph * TAU);
      stance(P, r, { lean: -7 - 3 * s, chest: -4, cy: 10, py: 4, head: -8, lz: -0.14, rz: 0.12 });
      const ax = V(-0.12, -0.32, -0.94).normalize();
      const top = V(0.14 * k, d.H * (0.62 + 0.02 * s), (-0.115 - 0.085 * s) * k);
      fist(P, r, 'r', top, ax.clone().negate(), V(-1, 0, 0.2), { elbow: [0.6, -1, 0.3] });
      fist(P, r, 'l', top.clone().addScaledVector(ax, 0.27 * k), ax.clone().negate(), V(1, 0.1, -0.1), { elbow: [0.6, -1, 0.3] });
    },
  },
  carry_limb: { // one part on the right palm before him, its far end on the left hand (the innards' dish, a quarter alone)
    frames: 16, loop: true, rate: 0.2, grip: 'palm', hand: 'r',
    fn(P, r, ph) { stance(P, r, { lean: 1 }); carryLimbArms(P, r); breathe(P, ph); },
  },
  carry_limb_walk: {
    frames: 32, loop: true, stride: 'stride', grip: 'palm', hand: 'r',
    fn(P, r, ph) { walkBody(P, r, ph, { noArms: true }); carryLimbArms(P, r, 0.006 * cos(2 * TAU * ph)); },
  },
  // "zorkan" (Tamid 7:3): a short throw onto the pile. He sinks a little with the weight, swings it up and forward off his
  // palms, lets go at 0.5 and follows it with his hands
  toss: { frames: 32, loop: false, rate: 1 / 1.6, grip: 'pair', pairGrip: 'palm', fn: (P, r, ph) => tossArms(P, r, ph, false) },
  toss_limb: { frames: 32, loop: false, rate: 1 / 1.6, grip: 'palm', hand: 'r', fn: (P, r, ph) => tossArms(P, r, ph, true) },
  toss_dish: { frames: 32, loop: false, rate: 1 / 1.6, grip: 'palm', hand: 'r', fn: (P, r, ph) => tossArms(P, r, ph, true, true) },   // cast out of the dish, which stays in his hands
  salt: {
    frames: 24, loop: true, rate: 0.6, grip: 'pair', pairGrip: 'palm',   // the bowl on the left palm; what the right fingers fling: 'pinch'
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      stance(P, r, { lean: -6, head: -10 });
      const h = palmUp('l');
      openHand(P, 'l', V(-0.08 * k, d.H * 0.58, -0.27 * k), h.thumb, h.fingers, { curl: 30, elbow: [0.6, -1, 0.5] });
      const take = 1 - smooth(0.15, 0.4, ph) * (1 - smooth(0.85, 1, ph));
      const fling = smooth(0.45, 0.55, ph) * (1 - smooth(0.6, 0.85, ph));
      openHand(P, 'r', V((-0.03 + 0.12 * (1 - take)) * k, d.H * (0.62 + 0.04 * (1 - take)), (-0.28 - 0.1 * fling) * k),
        V(-0.5, 0.2, -1), V(-0.2, -1, -0.6 - fling), { curl: 70 - 50 * fling, icurl: 60 - 50 * fling, thumb: 40, elbow: [0.6, -1, 0.3] });
    },
  },
};
Object.assign(HUMAN_CLIPS, OFFERING_CLIPS);

// ------------------------------------------------------------------------------------------- night, Moked and service poses
// (docs/decisions/people-3.md) — the stations they assume are given in metres in the figure's frame (faces −z, +x its
// right, origin on the floor between the feet) at scale 1; the sim places the figure so the station meets the fixture
// and gives it setScale(1) (an actor's seeded size scales the pose about its feet — people-4-fix).
//   sit_floor  on the floor, sitting back on the heels, hands on the thighs ("he came and sat beside his brothers",
//              Tamid 1:1)
//   call       the crier, the hands on either side of the mouth like a funnel, chin up (Gevini, Yoma 20b)
//   knock      three raps with the knuckles of the closed right fist on a door 0.47 m ahead, then a pause (Tamid 1:2
//              "the officer knocks")
//   lift_mitre the officer lifts the migba'at off the head of a man 0.5 m ahead (Yoma 25a): reach 0–0.25, grasp at
//              MITRE_GRASP, raise to 0.65, then held at the chest
//   lock       a key turned in a lock at chest height, the door face 0.5 m ahead: turned 90° over 0.15–0.45, held,
//              turned back over 0.65–0.95 (Middot 1:9)
//   staff / staff_walk / strike   the Ish Har HaBayit's staff; "he struck him with his staff" (Middot 1:2): raised by
//              0.35, down by 0.5 so the tip lands on a man lying ≈ 1.32 m ahead (STAFF.strike.tip), held to 0.7, back
//              to the staff stance by 1
//   windlass   both hands hand-over-hand on the pegs of Ben Katin's muchni wheel (Tamid 1:4; Yoma 37a): WINDLASS gives
//              the hub and peg geometry and the wheel angle <-> phase coupling; lowering the kiyor (the south rim, on
//              his right, pulled down). windlass_raise: the same operator mirrored onto the north side of the axle,
//              pulling the north rim down — raising the kiyor (WINDLASS_RAISE)
//   kiddush    stooped, right hand on the right foot and left on the left under the spigot (Zevachim 19b; standing —
//              "sheirut is standing")
//   rinse      rinsing the innards on a marble table 1½ amot high (Tamid 4:2; Rambam BhB 5:14)
//   carry_lamb / carry_lamb_walk  the slaughtered lamb across the forearms, its back to the carrier's chest
//   pour_low   bent to pour (Tamid 7:3 "he bent to pour"; 5:5 the coals emptied into the gold pan): down by 0.28, the
//              vessel tipped forward 78° over 0.32–0.5, held, righted by 0.76, up by 1; the fist ≈ 0.45 m above the
//              floor and 0.5 m ahead at the bottom (grip class 'pour': pans and jugs tip over their front lip)
//   wave_sudar the segan waving the cloth overhead, the arc kept out to his right so the hanging cloth clears his
//              head (Tamid 7:3 "the segan waved the sudarin")
//   carry_log / carry_log_walk  a log or bundle of wood on the right shoulder, the right hand holding its front end
//              (the props gizrin_branch and branch_bundle switch carry_shoulder(_walk) to these — Tamid 2:3)
//   tend_lamp  dressing / lighting a Menorah lamp: the taper's tip at the lamp's mouth ≈ 0.84 m above his feet and
//              0.45 m ahead (on the stone's top step, Tamid 3:9) — taper in the right hand, a second prop (the kuz) left
//   warm       warming the hands at a fire ≈ 0.6 m ahead (Tamid 1:1 "he warmed himself before the fire")
//   bathe      immersion: down into a deep crouch 0–0.3, under 0.3–0.6, up by 0.9 (Tamid 1:1–2; Yoma 3:3)
//   stand_hold / walk_hold  a full vessel by its handle in the right fist (the kaf and its cover, Tamid 7:2): that arm
//              steady and the fingers closed, the vessel level (props choose these through PROPS[name].poses)
export const MITRE_GRASP = 0.33;
// the staff (reconstruction) and its grip below the top; strike.tip: where the staff's tip lands at the blow (figure
// frame, k = 1; scales with the figure) — the top of a man lying on his back ≈ 0.2 m above the floor, 1.32 m ahead
export const STAFF = { len: 1.25, grip: 0.1, strike: { tip: [0.08, 0.2, -1.32], phase: 0.5 } };
/**
 * The muchni wheel as the operator sees it (world/altar/kiyor.js: rim r 1.7 amot, axle 2.6 amot up, 8 pegs on the
 * west face, one at the top when the wheel's rotation.x is 0; rotation.x > 0 = the south rim going down = the kiyor
 * sinking). The operator faces the peg (west) face, heading 90, 1.146 amot west of the wheel plane and 1.5625 amot
 * SOUTH of the axle line: the hub 0.75 m to his left. Each hand pulls a peg from 30° to −15° (0° = right of the hub,
 * 90° up); the wheel turns π/2 per pose cycle. His fists meet the pegs when wheel angle = spin0 + phase·π/2, i.e.
 * phase = phaseAt(angle) = ((angle − spin0) / (π/2)) mod 1 — drive the pose from the wheel (or the wheel from the pose).
 * The hub is in metres at scale 1: give the operator setScale(1) (people-4-fix), as for WINDLASS_RAISE and CRANK.
 */
export const WINDLASS = {
  hub: [-0.75, 1.248, -0.55], radius: 0.816, pegOut: 0.17, pegStep: Math.PI / 4,
  stroke: [30, -15],
  side: 'south', dir: 1, spin0: Math.PI / 12, perCycle: Math.PI / 2,
  stand: { westOfWheel: 1.146, fromAxle: -1.5625, heading: 90 },   // amot (fromAxle: + north, − south)
  phaseAt(angle) { const p = (angle - Math.PI / 12) / (Math.PI / 2); return p - Math.floor(p); },
};
/**
 * windlass_raise: the operator mirrored onto the NORTH side of the axle line (1.5625 amot north, same distance west of
 * the wheel, heading 90): the hub 0.75 m to his right, his hands pull the north rim down, the wheel's angle falls —
 * the kiyor rises (kiyor.userData.raise(f) sets rotation.x = (1 − f)·drop/0.36, so raising turns it negative). Drive
 * the pose from the raising: phase = phaseAt(wheel angle) = ((spin0 − angle) / (π/2)) mod 1.
 */
export const WINDLASS_RAISE = {
  hub: [0.75, 1.248, -0.55], radius: 0.816, pegOut: 0.17, pegStep: Math.PI / 4,
  stroke: [30, -15],                                    // 0° = LEFT of the hub (north), 90° up
  side: 'north', dir: -1, spin0: -Math.PI / 12, perCycle: Math.PI / 2,
  stand: { westOfWheel: 1.146, fromAxle: 1.5625, heading: 90 },
  phaseAt(angle) { const p = (-Math.PI / 12 - angle) / (Math.PI / 2); return p - Math.floor(p); },
};
const D2R = Math.PI / 180;

/** world (model) position of a point given in the head bone's frame */
function headPt(P, x, y, z) { const w = P.world(P.i('head')); return V(x, y, z).applyQuaternion(w.q).add(w.p); }
function headDir(P, x, y, z) { return V(x, y, z).applyQuaternion(P.world(P.i('head')).q); }

function keySitFloor(P, r) {
  const d = r.dims, k = d.H / 1.67;
  // sitting back on the heels: knees on the floor ahead, shins along the floor, the seat resting on the heels
  const thigh = r.rest[r.index.thigh_r].y - r.rest[r.index.shin_r].y;
  const hipY = 0.19 * k;
  const drop = Math.asin(clamp((hipY - 0.06 * k) / thigh, 0, 0.9)) * 180 / Math.PI;   // the thigh slopes down to the knee
  P.off('pelvis', 0, hipY - r.rest[r.index.thigh_r].y, 0.1 * k);
  P.rot('pelvis', 6, 0, 0);
  P.rot('spine', -6, 0, 0); P.rot('chest', -4, 0, 0); P.rot('neck', 6, 0, 0); P.rot('head', -8, 0, 0);
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    P.rot(`thigh_${s}`, 90 - drop - 6, 0, 3 * sg);
    P.rot(`shin_${s}`, -(180 - drop - 6), 0, 0);
    P.rot(`foot_${s}`, -72, 0, 0);
    P.rot(`toe_${s}`, 0, 0, 0);
  }
  // hands resting on the thighs half-way to the knees, the arms hanging close to the body (a mantle stays over them)
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    openHand(P, s, V(sg * 0.13 * k, hipY + 0.07 * k, -0.11 * k), V(-sg * 0.15, 0.25, -1), V(0, -1, -0.45), { curl: 26, icurl: 18, elbow: [0.3, -0.5, 1] });
  }
}

function staffHold(P, r, o = {}) {
  const d = r.dims, k = d.H / 1.67;
  const below = STAFF.len - STAFF.grip;
  // the staff's foot planted 0.44 m ahead; the fist above it on the staff
  const foot = V(0.3 * k, 0, -0.44 * k);
  const top = V(0.25 * k, 0, (o.z ?? -0.16) * k);
  const dz = top.z - foot.z, dx = top.x - foot.x;
  top.y = Math.sqrt(Math.max(0.2, below * below - dz * dz - dx * dx));
  const axis = top.clone().sub(foot).normalize();           // the thumb points up the staff
  return { center: top, thumb: axis, fingers: V(-0.2, 0, -1) };
}

/** the fist at the blow: the staff's tip on STAFF.strike.tip, the fist ≈ 0.46 H up and the staff along the thumb */
function staffHit(r) {
  const d = r.dims, k = d.H / 1.67, below = STAFF.len - STAFF.grip;
  const [tx, ty, tz] = STAFF.strike.tip;
  const T = V(tx * k, ty * k, tz * k);
  const c = V(0.15 * k, d.H * 0.46, 0);
  const dx = c.x - T.x, dy = c.y - T.y;
  c.z = T.z + Math.sqrt(Math.max(0.05, below * below - dx * dx - dy * dy));
  const thumb = c.clone().sub(T).normalize();
  const fingers = V(0, 1, 0).addScaledVector(thumb, -thumb.y).normalize();   // ⟂ the staff, pointing up
  return { center: c, thumb, fingers };
}

/** the right fist on the staff: held planted (o.t = 0), raised (≈ 0.5) or down on the target (1) */
function staffArm(P, r, t) {
  const d = r.dims, k = d.H / 1.67;
  const hold = staffHold(P, r);
  const raised = { center: V(0.27 * k, d.H * 1.03, 0.04 * k), thumb: V(0, -0.55, -0.83), fingers: V(0, 0.83, -0.55) };
  const hit = staffHit(r);
  const lerpK = (a, b, u) => ({ center: a.center.clone().lerp(b.center, u), thumb: a.thumb.clone().lerp(b.thumb, u).normalize(), fingers: a.fingers.clone().lerp(b.fingers, u).normalize() });
  const st = t < 0.5 ? lerpK(hold, raised, smooth(0, 0.5, t)) : lerpK(raised, hit, smooth(0.5, 1, t));
  fist(P, r, 'r', st.center, st.thumb, st.fingers, { elbow: [0.7, -1, 0.3] });
}

/** windlass: the grip point of a peg at angle th (rad) on the operator's side of the wheel (m = −1: mirrored) */
function pegAt(W, th, out = 0, m = 1) {
  const [hx, hy, hz] = W.hub, R = W.radius + 0.02 * out;
  return V(hx + m * R * Math.cos(th), hy + R * Math.sin(th), hz + W.pegOut + 0.09 * out);
}

/**
 * Hand over hand on the pegs (m = 1: south of the axle, the hub on his left, pulling the south rim down; m = −1: the
 * mirror image north of it, pulling the north rim down). The lead hand (right, or left mirrored) pulls a peg through
 * the stroke over phase 0–0.5 while the other returns clear of the pegs, then they swap.
 */
function windlassPose(P, r, ph, W, m) {
  const [a0, a1] = W.stroke.map((x) => x * D2R);
  const lead = m > 0 ? 'r' : 'l', other = m > 0 ? 'l' : 'r';
  let pull = 0;
  const g = {};
  for (const [s, off] of [[lead, 0], [other, 0.5]]) {
    const u = (ph + off) % 1;
    let th, out = 0, curl = 84;
    if (u < 0.5) { const q = u / 0.5; th = lerp(a0, a1, q); pull = Math.max(pull, Math.sin(Math.PI * q)); } else {
      const q = smooth(0, 1, (u - 0.5) / 0.5);
      th = lerp(a1, a0, q); out = Math.sin(Math.PI * q); curl = 84 - 64 * Math.sin(Math.PI * Math.min(1, q * 1.15));
    }
    g[s] = { c: pegAt(W, th, out, m), th, curl, role: s === lead ? 'lead' : 'other' };
  }
  const k = r.dims.H / 1.67;
  const lz = m > 0 ? 0.08 * k : -0.06 * k, rz = m > 0 ? -0.06 * k : 0.08 * k;
  stance(P, r, { dy: -0.03 * k * pull, lean: -4 - 5 * pull, chest: -2 - 2 * pull, cy: 8 * m, py: 5 * m, head: -2, lz, rz, rx: m > 0 ? 0.03 * k : 0, lx: m > 0 ? 0 : -0.03 * k });
  for (const s of ['r', 'l']) {
    const h = g[s];
    // the fist on the peg from outside the rim: fingers outward along the radius, thumb toward the wheel
    fist(P, r, s, h.c, V(0, 0, -1), V(m * Math.cos(h.th), Math.sin(h.th), 0), { elbow: h.role === 'lead' ? [0.8, -1, 0.2] : [0.3, -1, 0.4] });
    P.fingers(s, h.curl, h.curl * 0.92, 35 + 0.3 * (h.curl - 20));
  }
}

/** a load on the right shoulder (carry_log): the right palm up under its front end, ahead of the shoulder */
function logArm(P, r) {
  const k = r.dims.H / 1.67;
  const I = r.index, cw = P.world(I.clav_r);
  // the shoulder anchor of props.js propAttach('shoulder') in the posed clavicle's frame
  const a = V(r.dims.shX * 0.86, r.rest[I.uarm_r].y + 0.072 * k, 0.03 * k).sub(r.rest[I.clav_r]).applyQuaternion(cw.q).add(cw.p);
  const w = a.clone().add(V(0.03 * k, -0.05 * k, -0.19 * k));
  openHand(P, 'r', w, V(-0.9, 0.15, -0.35), V(-0.2, 0.55, -0.8), { curl: 72, icurl: 64, thumb: 34, elbow: [0.25, -1, -0.3] });
}

function keyBatheDown(P, r) {
  const d = r.dims, k = d.H / 1.67;
  const thighY = r.rest[r.index.thigh_r].y;
  P.off('pelvis', 0, 0.27 * k - thighY, 0.17 * k);
  P.rot('pelvis', -30, 0, 0); P.rot('spine', -22, 0, 0); P.rot('chest', -14, 0, 0); P.rot('neck', -10, 0, 0); P.rot('head', -24, 0, 0);
  for (const [s, sg] of [['r', 1], ['l', -1]]) P.leg(s, V(sg * 0.14 * k, d.ankleY + 0.035 * k, 0.02 * k), { pitch: -22, knee: [sg * 0.25, 0.3, -1] });
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    const kn = P.worldPos(`shin_${s}`);
    openHand(P, s, kn.add(V(-sg * 0.03 * k, -0.04 * k, -0.06 * k)), V(-sg * 0.4, 0.2, -0.9), V(0, -1, -0.15), { curl: 40, elbow: [0.6, -0.4, 0.6] });
  }
}
function keyBatheStand(P, r) {
  stance(P, r, { head: -6 });
  // arms drawn in against the cold: hands crossed on the chest
  const d = r.dims, k = d.H / 1.67;
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    openHand(P, s, V(-sg * 0.06 * k, d.H * 0.72, -0.15 * k), V(0, 1, -0.2), V(-sg * 0.9, 0.25, -0.2), { curl: 35, elbow: [0.4, -1, 0.3] });
  }
}

/**
 * A lamp's wick as the man at the Menorah has it before him (m, scale 1): f from the middle of his feet, y above the stone's top
 * step (three steps of a tefach: site.js heichal.menorah params.stone; the lamps' rims are the Menorah's 18 tefachim).
 */
export const LAMP_AT = { f: 0.5, y: ((LAMP.base + LAMP.h + 0.05 - 3) * AMAH) / 6 };
const TAPER_TIP = 0.252, TONGS_TIP = 0.17, WICK_TIP = 0.085;     // from the fist's middle to the working end (props.js)
const KUZ_AT = [-0.112, 1.057, -0.33];                          // the mouth of the kuz in his left hand (kuzArm)
function kuzArm(P, r) { fist(P, r, 'l', V(-0.2, 0.985, -0.339), V(0, 1, 0), V(0.1, 0, -1), { elbow: [0.5, -1, 0.4] }); }

export const SERVICE_CLIPS = {
  sit_floor: {
    frames: 48, loop: true, rate: 1 / 18,
    fn(P, r, ph) { keySitFloor(P, r); sitIdle(P, ph, 0.3, -11); },
  },
  call: {
    frames: 24, loop: true, rate: 0.2,
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67, hs = d.headS;
      const shout = smooth(0.06, 0.18, ph) * (1 - smooth(0.72, 0.92, ph));
      stance(P, r, { lean: 2 + 2 * shout, chest: 2 + 3 * shout, neck: -3, head: 6 + 4 * shout });
      breathe(P, ph, 1 + 1.5 * shout);
      // the hands on either side of the mouth, a funnel opening forward: the heels of the hands beside the chin, the
      // fingers up along the cheeks and a little forward, the thumb sides at the face, the palms toward each other. The
      // forearms stand and the elbows are down before the ribs, so the wide sleeves hang from them (with level hands the
      // elbows had to go up beside the shoulders and the sleeves lay before the face like a tray). The rig has no jaw bone
      // (36 bones = MAX_BONES): the hands hide the corners of the mouth.
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        const w = headPt(P, sg * 0.09 * hs, -0.12 * hs, -0.125 * hs);
        openHand(P, s, w, V(-sg * 0.45, 0.2, 1), V(-sg * 0.22, 1, -0.12), { curl: 24, icurl: 16, thumb: 12, elbow: [0.8, -1, -0.1] });
      }
    },
  },
  knock: {
    frames: 24, loop: true, rate: 0.5, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      let rap = 0;
      for (const c of [0.12, 0.26, 0.4]) rap = Math.max(rap, Math.exp(-(((ph - c) / 0.04) ** 2)));
      stance(P, r, { lean: -1, head: -2, hy: 3 });
      armHang(P, 'l');
      // knuckles forward: the door face 0.47 m ahead; an empty fist — all four fingers rolled tight into the palm (the
      // index as far as the others: half-curled it met the thumb's tip in an 'O', as if round a rod), the thumb folded
      // across the middle phalanges of the index and middle fingers, the proximal knuckles presented to the door
      fist(P, r, 'r', V(0.13 * k, d.H * 0.8, (-0.37 - 0.065 * rap) * k), V(-1, 0.1, 0.1), V(0, 0.15, -1), { elbow: [0.6, -1, 0.2] });
      P.fingers('r', 108, 110, 30);
      P.rot('thb_r', -18, 0, -33);   // the thumb across the middle phalanges (solved against the curled fingers' positions)
      breathe(P, ph);
    },
  },
  lift_mitre: {
    frames: 32, loop: false, rate: 1 / 3.5, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const reach = smooth(0, 0.25, ph);
      const lift = smooth(0.4, 0.62, ph);
      const lower = smooth(0.72, 0.98, ph);
      // the officer turns his shoulders ≈ 15° to his left as he reaches (pelvis, spine and chest share it, the head turns
      // back to the crown): the crown straight ahead then lies to the right of his body's line, so the right arm rises
      // beside his face, not across it
      const turn = reach * (1 - lower);
      stance(P, r, { lean: -6 * reach * (1 - lift) + 3 * lift * (1 - lower), head: 4 * lift - 3, py: 4 * turn, sy: 5 * turn, cy: 6 * turn, hy: -11 * turn, rz: -0.04 * k * turn });
      armHang(P, 'l');
      // the crown of the other man's migba'at 0.5 m ahead, ≈ 1.68 m up
      const rest = V(0.2 * k, d.H * 0.5, -0.06 * k);
      const crown = V(0.05 * k, 1.69, -0.5 * k);
      const high = V(0.24 * k, d.H * 1.08, -0.42 * k);
      const chest = V(0.16 * k, d.H * 0.66, -0.3 * k);
      let c = rest.clone().lerp(crown, reach);
      c.lerp(high, lift);
      c.lerp(chest, lower);
      // palm down onto the crown, fingers forward, thumb in
      fist(P, r, 'r', c, V(-1, 0.05, -0.15), V(0, -0.3, -1), { elbow: [0.6, -1, 0.3] });
      const grip = smooth(0.24, MITRE_GRASP, ph);
      P.fingers('r', lerp(14, 82, grip), lerp(10, 76, grip), lerp(8, 40, grip));
    },
  },
  lock: {
    frames: 24, loop: true, rate: 0.35, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const a = 90 * D2R * smooth(0.15, 0.45, ph) * (1 - smooth(0.65, 0.95, ph));
      stance(P, r, { lean: -3, head: -10, cy: -4 });
      armHang(P, 'l');
      // the key's shaft runs on from the fingers into the lock; the turn rolls the hand about it
      fist(P, r, 'r', V(0.06 * k, d.H * 0.68, -0.31 * k), V(Math.sin(a), Math.cos(a), 0.05), V(0, 0, -1), { elbow: [0.7, -1, 0.4] });
      breathe(P, ph);
    },
  },
  staff: {
    frames: 16, loop: true, rate: 0.12, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      stance(P, r, { hy: 2 * sin(ph * TAU) });
      armHang(P, 'l');
      const h = staffHold(P, r);
      fist(P, r, 'r', h.center, h.thumb, h.fingers, { elbow: [0.6, -1, 0.3] });
      breathe(P, ph * 2);
    },
  },
  staff_walk: {
    frames: 32, loop: true, stride: 'stride', grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      walkBody(P, r, ph, { noArms: true });
      armHang(P, 'l', { flex: 4 + 10 * cos(TAU * ph) });
      // the staff is planted with the left foot (ph 0.5) and stays put on the ground while the body passes over it,
      // then swings forward clear of the floor
      const below = STAFF.len - STAFF.grip, stride = d.stride;
      const u = (ph + 0.5) % 1;
      let fz, fy;
      if (u < 0.5) { fz = -0.42 * k + u * stride; fy = 0; } else { const s2 = (u - 0.5) / 0.5; fz = -0.42 * k + 0.5 * stride * (1 - smooth(0, 1, s2)); fy = 0.07 * Math.sin(Math.PI * s2); }
      const foot = V(0.3 * k, fy, fz);
      const hz = -0.12 * k + (fz + 0.11 * k) * 0.3;
      const dz = hz - fz, dx = -0.05 * k;
      const top = V(foot.x + dx, fy + Math.sqrt(Math.max(0.2, below * below - dz * dz - dx * dx)), hz);
      fist(P, r, 'r', top, top.clone().sub(foot).normalize(), V(-0.2, 0, -1), { elbow: [0.6, -1, 0.3] });
    },
  },
  strike: {
    frames: 40, loop: false, rate: 1 / 1.6, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67;
      const up = smooth(0.05, 0.35, ph), down = smooth(0.38, 0.5, ph), back = smooth(0.72, 1, ph);
      const t = back > 0 ? 1 - back : up * 0.5 + down * 0.5;
      const hitW = t > 0.5 ? (t - 0.5) * 2 : 0;
      stance(P, r, { dy: -0.03 * k * hitW, lean: 3 * (t < 0.5 ? t * 2 : 1 - hitW) - 20 * hitW, chest: -8 * hitW, cy: 10 * (t < 0.5 ? t * 2 : 1) - 14 * hitW, head: -14 * hitW, rz: 0.06 * k * hitW, lz: -0.06 * k * hitW });
      armHang(P, 'l', { flex: 10 + 14 * hitW, elbow: 24 });
      if (back > 0) {
        // back to the staff stance: from the strike pose toward the planted hold
        const h = staffHold(P, r);
        const hit = staffHit(r);
        const u = smooth(0, 1, back);
        fist(P, r, 'r', hit.center.lerp(h.center, u), hit.thumb.lerp(h.thumb, u).normalize(), hit.fingers.lerp(h.fingers, u).normalize(), { elbow: [0.7, -1, 0.3] });
      } else staffArm(P, r, t);
    },
  },
  windlass: {
    frames: 32, loop: true, rate: 0.3,
    fn(P, r, ph) { windlassPose(P, r, ph, WINDLASS, 1); },
  },
  windlass_raise: {
    frames: 32, loop: true, rate: 0.3,
    fn(P, r, ph) { windlassPose(P, r, ph, WINDLASS_RAISE, -1); },
  },
  carry_log: {
    frames: 16, loop: true, rate: 0.2, grip: 'shoulder',
    fn(P, r, ph) { stance(P, r, { cr: -2, hr: -4, hy: -3 }); armHang(P, 'l'); logArm(P, r); breathe(P, ph); },
  },
  carry_log_walk: {
    frames: 32, loop: true, stride: 'stride', grip: 'shoulder',
    fn(P, r, ph) { walkBody(P, r, ph); P.add('head', 0, -3, -4); logArm(P, r); },
  },
  kiddush: {
    frames: 16, loop: true, rate: 0.35,
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const rub = sin(ph * TAU);
      stance(P, r, { noLegs: true, dy: -0.34 * k, pz: 0.2 * k, pp: -56, lean: -30, chest: -16, neck: 26, head: -4 });
      for (const [s, sg] of [['r', 1], ['l', -1]]) P.leg(s, V(sg * 0.12 * k, d.ankleY, 0), { knee: [sg * 0.3, 0, -1] });
      // right hand on the right foot and left on the left (Zevachim 19b): palms on the insteps, fingers toward the toes
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        openHand(P, s, V(sg * 0.118 * k, 0.142 * k + 0.004 * rub * sg, (-0.03 - 0.006 * rub * sg) * k), V(-sg, 0.1, -0.1), V(0, -0.5, -0.86),
          { curl: 16, icurl: 10, thumb: 6, elbow: [0.6, 0.2, 0.8] });
      }
    },
  },
  rinse: {
    frames: 24, loop: true, rate: 0.5,
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const rub = sin(ph * TAU);
      stance(P, r, { dy: -0.03 * k, pz: 0.03 * k, pp: -6, lean: -18, chest: -8, head: -16, lz: 0.02 * k, rz: -0.02 * k });
      // the table top 1½ amot (0.72 m) high, its edge ≈ 0.25 m ahead: the hands work the innards on it
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        openHand(P, s, V(sg * 0.12 * k, 0.8 + 0.008 * Math.abs(rub), (-0.4 - 0.05 * rub * sg) * k), V(-sg, 0.05, -0.12), V(sg * 0.1, -0.55, -0.83),
          { curl: 50, icurl: 40, thumb: 30, elbow: [0.7, -0.6, 0.5] });
      }
    },
  },
  carry_lamb: {
    frames: 16, loop: true, rate: 0.2, grip: 'tray',
    fn(P, r, ph) { stance(P, r, { lean: 2, chest: 0, neck: -2, head: -8 }); carryLambArms(P, r, ph); breathe(P, ph); },
  },
  // the lamb lifted from the floor before him: down on bent knees, the back straight, his arms under it, and up
  lift_lamb: {
    frames: 32, loop: false, rate: 1 / 2.4, grip: 'tray',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, e = 1 - smooth(0.05, 0.95, ph), i = P.i('chest');
      stance(P, r, { lean: 2, chest: 0, neck: -2, head: -8 });
      const p0 = P.world(i).p.clone(), q0 = P.world(i).q.clone().invert();
      stance(P, r, { noLegs: true, dy: -0.6 * k * e, pz: 0.16 * k * e, pp: -14 * e, lean: 2 - 12 * e, chest: -6 * e, neck: -2 + 8 * e, head: -8 - 6 * e });
      for (const [s, sg] of [['r', 1], ['l', -1]]) P.leg(s, V(sg * (r.dims.hipX * 1.02 + 0.012 + 0.09 * e * k), r.dims.ankleY + 0.03 * e, 0.02 * e * k), { yaw: 7 + 14 * e, pitch: -12 * e, knee: [sg * 0.7 * e, 0.3 * e, -1] });
      const c = P.world(i), q = c.q.clone().multiply(q0), p1 = c.p.clone();
      carryLambArms(P, r, ph, 0, (v) => v.sub(p0).applyQuaternion(q).add(p1));
    },
  },
  carry_lamb_walk: {
    frames: 32, loop: true, stride: 'stride', grip: 'tray',
    fn(P, r, ph) { walkBody(P, r, ph, { noArms: true }); P.add('spine', 4, 0, 0); carryLambArms(P, r, ph, 0.006 * cos(2 * TAU * ph)); },
  },
  pour_low: {
    frames: 40, loop: false, rate: 1 / 5, grip: 'pour', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const down = smooth(0, 0.28, ph) * (1 - smooth(0.78, 1, ph));
      const tilt = smooth(0.32, 0.5, ph) * (1 - smooth(0.62, 0.76, ph));
      stance(P, r, { dy: -0.3 * k * down, pz: 0.18 * k * down, pp: -32 * down, lean: -24 * down, chest: -8 * down, neck: 20 * down, head: -14 * down, rz: -0.06 * k * down, lz: 0.07 * k * down });
      // the right fist from the chest down to ≈ 0.38 m above the floor, 0.5 m ahead; the vessel tips forward over its lip
      const c = V(0.17 * k, d.H * 0.58, -0.3 * k).lerp(V(0.13 * k, 0.44 * k, -0.5 * k), down);
      const a = 78 * D2R * tilt;
      fist(P, r, 'r', c, V(0, -Math.sin(a), -Math.cos(a)), V(0.12, -Math.cos(a), Math.sin(a)), { elbow: [0.7, -0.6, 0.5] });
      // the left hand on the left knee, steadying the bend: the heel of the hand on the thigh just above the knee, palm
      // down on it, fingers over the kneecap
      if (down > 0.05) {
        const kn = P.worldPos('shin_l'), hip = P.worldPos('thigh_l');
        const ax = hip.clone().sub(kn).normalize();                        // along the thigh, toward the hip
        const up = V(0, 1, 0).addScaledVector(ax, -ax.y).normalize();       // the thigh's top
        const f = ax.clone().negate().addScaledVector(up, -0.35).normalize();
        const t = f.clone().cross(up).normalize();                           // left hand: palm = −(t × f) = −up
        const hk = kn.clone().addScaledVector(ax, 0.1 * k).addScaledVector(up, 0.072 * k);
        const free = V(-0.17 * k, d.H * 0.5, -0.05 * k);
        openHand(P, 'l', free.lerp(hk, smooth(0.05, 0.9, down)), t, f, { curl: 34, icurl: 26, thumb: 18, elbow: [0.7, -0.2, 0.5] });
      } else armHang(P, 'l');
    },
  },
  wave_sudar: {
    frames: 24, loop: true, rate: 0.6, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const s = sin(ph * TAU);
      stance(P, r, { lean: 2, head: 5, cy: -4 * s, hr: -2 * s });
      // the left fist low at his side, thumb up, so a second cloth (setProps) hangs down from it
      fist(P, r, 'l', V(-0.21 * k, d.H * 0.5, -0.1 * k), V(0.05, 1, 0.12), V(0.1, 0, -1), { elbow: [0.4, -1, 0.5] });
      // the cloth swung high from over his right shoulder out to the side and back (a signal seen across the court):
      // the fist stays ≥ 0.3 m right of the head and a little forward, so the 0.54 m drape never passes his face
      const c = V((0.42 + 0.12 * s) * k, d.H * (1.1 + 0.025 * cos(2 * ph * TAU)) - 0.03 * k * Math.max(0, s), -0.14 * k);
      fist(P, r, 'r', c, V(-0.3 * s - 0.25, 1, -0.1), V(0.15, 0.1, -1), { elbow: [0.7, -0.5, 0.3] });
    },
  },
  // the Menorah's lamps, dressed and lit (Tamid 3:9, 6:1). He stands on the stone with the wick straight before him, half
  // a metre from the middle of his feet (g3/places.js lampStand); all three clips come to that one point, LAMP_AT, in
  // metres at scale 1 (these men are pooled at scale 1). One lamp, one gesture.
  tend_lamp: {      // the burning taper brought to the wick, held to it until it has caught, and taken away
    frames: 40, loop: false, rate: 1 / 2.8, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67, on = smooth(0, 0.3, ph) * (1 - smooth(0.74, 1, ph)), mid = Math.sin(Math.PI * on);
      stance(P, r, { lean: -4 - 4 * on, chest: -2 - 2 * on, neck: -4, head: -10 - 5 * on });
      const dir = V(-0.05, 0.75, -0.8).lerp(V(-0.3, -0.16, -0.94), on).normalize();
      const tip = V(0.12, LAMP_AT.y + 0.05, -0.4).lerp(V(0, LAMP_AT.y, -LAMP_AT.f), on);
      tip.y += 0.03 * mid;
      fist(P, r, 'r', tip.addScaledVector(dir, -TAPER_TIP), dir, V(-0.9, 0.25, 0.3), { elbow: [0.75, -0.9, 0.25] });
      armHang(P, 'l', { flex: 12, elbow: 30 });
    },
  },
  lamp_pick: {      // the old wick, and what is left in the lamp with it, out with the tongs and into the kuz in his left hand
    frames: 56, loop: false, rate: 1 / 4.4, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const on = smooth(0, 0.2, ph) * (1 - smooth(0.44, 0.58, ph)), over = smooth(0.46, 0.66, ph) * (1 - smooth(0.82, 1, ph)), in_ = smooth(0.64, 0.72, ph) * (1 - smooth(0.78, 0.84, ph)), work = smooth(0.2, 0.24, ph) * (1 - smooth(0.36, 0.42, ph));
      stance(P, r, { lean: -4 - 4 * on, chest: -2 - 2 * on, neck: -4, head: -11 - 4 * on - 5 * over, hy: 9 * over, ny: 4 * over });
      const m = KUZ_AT, dir = V(-0.1, -0.35, -0.9).lerp(V(-0.35, -0.5, -0.8), on).lerp(V(-0.55, -0.82, -0.12), over).normalize();
      const tip = V(0.1, LAMP_AT.y + 0.02, -0.38).lerp(V(0.012 * sin(ph * 30) * work, LAMP_AT.y - 0.012 * work, -LAMP_AT.f + 0.012 * cos(ph * 30) * work), on);
      tip.lerp(V(m[0], m[1] + 0.035 - 0.05 * in_, m[2]), over);
      tip.y += 0.07 * Math.sin(Math.PI * smooth(0.42, 0.64, ph));
      fist(P, r, 'r', tip.addScaledVector(dir, -TONGS_TIP), dir, V(-0.9, 0.3, 0.2), { elbow: [0.75, -0.8, 0.3] });
      kuzArm(P, r);
    },
  },
  lamp_fill: {      // the new wick laid in the lamp's mouth with the left hand, and the oil poured on it from the flask in the right
    frames: 60, loop: false, rate: 1 / 5.2, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, lay = smooth(0.02, 0.18, ph) * (1 - smooth(0.3, 0.44, ph)), up = smooth(0.3, 0.48, ph) * (1 - smooth(0.82, 1, ph)), a = 98 * D2R * smooth(0.44, 0.56, ph) * (1 - smooth(0.74, 0.84, ph));
      stance(P, r, { lean: -4 - 4 * Math.max(lay, up), chest: -2 - 2 * Math.max(lay, up), neck: -4, head: -14 });
      // the fingers with the wick to the mouth of the lamp
      const dl = V(0.15, 0.5, -0.85).lerp(V(0.34, -0.3, -0.9), lay).normalize();
      fist(P, r, 'l', V(-0.17, 1.02, -0.27).lerp(V(0, LAMP_AT.y + 0.004, -LAMP_AT.f).addScaledVector(dl, -WICK_TIP), lay), dl, V(0.9, 0.2, 0.3), { elbow: [0.7, -0.9, 0.3] });
      // the flask by its neck, tipped over the bowl
      const c = V(0.19 * k, 1.03, -0.24).lerp(V(0.045, LAMP_AT.y + 0.1, -LAMP_AT.f + 0.01), up);
      fist(P, r, 'r', c, V(-sin(a), cos(a), -0.12 * sin(a)), V(-0.35 * (1 - up), 0.1, -1), { elbow: [0.6 + 0.3 * up, -1 + 0.5 * up, 0.35] });
    },
  },
  warm: {
    frames: 24, loop: true, rate: 0.15,
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const rub = Math.max(0, sin(ph * TAU)) ** 2;
      stance(P, r, { lean: -4, head: -10, dy: -0.01 });
      // palms to the fire, now and then rubbed together
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        const x = lerp(0.13, 0.035, rub) * sg * k;
        openHand(P, s, V(x, d.H * 0.57, -0.32 * k), V(-sg, 0.05 + 0.3 * rub, 0), V(-sg * 0.1 * rub, 0.6 - 0.3 * rub, -0.8), { curl: 14, icurl: 8, thumb: 10, elbow: [0.6, -0.7, 0.4] });
      }
      breathe(P, ph * 2);
    },
  },
  bathe: {
    frames: 40, loop: false, rate: 1 / 5,
    fn: keyed([[0, keyBatheStand], [0.3, keyBatheDown], [0.6, keyBatheDown], [0.9, keyBatheStand], [1, keyBatheStand]]),
  },
  // a full vessel held by its handle in the right hand (the kaf and its cover, Tamid 7:2): that hand closed on the
  // handle and the arm carried steady, so the vessel stays level (the prop's fist grip is set for this hang); props
  // choose these for stand / walk through PROPS[name].poses
  stand_hold: {
    frames: 48, loop: true, rate: 0.0625, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const w = sin(ph * TAU * 2), g = glance(ph, 0.35, 12);
      stance(P, r, { px: 0.009 * w, pr: -1.1 * w, sr: 0.7 * w, cr: 0.5 * w, hy: 2.2 * sin(ph * TAU * 2 + 1.3) + g, ny: 0.45 * g, hr: 0.8 * w });
      armHang(P, 'l'); armHang(P, 'r', HOLD_ARM);
      breathe(P, ph * 4);
    },
  },
  walk_hold: {
    frames: 32, loop: true, stride: 'stride', grip: 'fist', hand: 'r',
    fn(P, r, ph) { walkBody(P, r, ph); armHang(P, 'r', { ...HOLD_ARM, flex: 4 + 1.5 * cos(TAU * ph) }); },
  },
};
// ---- vessels in the hand (docs/decisions/actions-real.md). A vessel that holds something is carried before the body,
// between waist and chest, its rim level through the stride, and that arm does not swing; props choose these for stand
// and walk (PROPS[name].poses). '<clip>_2': one in each hand; '<clip>_l': in the left hand alone.
//   hold_bowl   a basin by its rim: the hand at its right side, thumb over the rim, fingers round the outside (the mizrak
//               and the bowls; receiving and carrying are the right hand's: Zevachim 2:1, Rambam Bi'at HaMikdash 5:18)
//   hold_jug    a jug by its handle, upright, before the hip
//   hold_pan    a coal-pan by its handle, level, its pan ahead of him
//   hold_tool   keys: a quiet fist at the side
//   hold_blade  a knife or razor low before the hip, its point ahead and down
//   hold_up     a trumpet (its bell down along the thigh), a pipe, a taper, a cloth: the fist before the waist, thumb up
//   hold_over   a fork or shovel over the shoulder, its head up behind him
//   hold_palm   a small thing on the open palm (salt, coins)
const HOLD_GRIP = { curl: 46, icurl: 40, thumb: 48 };
/** the fist at a basin's rim (model space) */
function holdAt(P, r) { const k = r.dims.H / 1.67; return V(0.165 * k, r.dims.H * 0.605, -0.3 * k); }
const HOLD_ARMS = {
  hold_bowl(P, r, s, sg, w, both) {
    const c = holdAt(P, r); c.x = (c.x + (both ? 0.05 : 0)) * sg; c.y += 0.004 * w;
    fist(P, r, s, c, V(0, 1, 0), V(-0.25 * sg, 0, -1), { ...HOLD_GRIP, elbow: [0.45, -1, 0.35] });
  },
  hold_jug(P, r, s, sg, w) {
    const k = r.dims.H / 1.67;
    fist(P, r, s, V(0.2 * k * sg, r.dims.H * 0.575 + 0.004 * w, -0.24 * k), V(0, 1, 0), V(-0.35 * sg, 0, -1), { elbow: [0.4, -1, 0.35] });
  },
  hold_pan(P, r, s, sg, w) {
    const k = r.dims.H / 1.67;
    fist(P, r, s, V(0.21 * k * sg, r.dims.H * 0.52 + 0.004 * w, -0.16 * k), V(0.04 * sg, 0, -1), V(0, -1, 0), { elbow: [0.35, -1, 0.6] });
  },
  hold_blade(P, r, s, sg, w) {
    const k = r.dims.H / 1.67;
    fist(P, r, s, V(0.225 * k * sg, r.dims.H * 0.53 + 0.003 * w, -0.17 * k), V(0.1 * sg, -0.35, -1), V(-0.45 * sg, -1, 0.2), { elbow: [0.4, -1, 0.5] });
  },
  hold_up(P, r, s, sg, w) {
    const k = r.dims.H / 1.67;
    fist(P, r, s, V(0.19 * k * sg, r.dims.H * 0.61 + 0.004 * w, -0.22 * k), V(0.06 * sg, 1, 0.34), V(-0.6 * sg, 0.25, -0.75), { elbow: [0.4, -1, 0.35] });
  },
  hold_over(P, r, s, sg, w) {
    const k = r.dims.H / 1.67;
    fist(P, r, s, V(0.175 * k * sg, r.dims.H * 0.735 + 0.004 * w, -0.27 * k), V(0, -0.72, -0.7), V(-0.35 * sg, 0.7, -0.62), { elbow: [0.35, -1, 0.2] });
  },
  hold_palm(P, r, s, sg, w) {
    const k = r.dims.H / 1.67, h = palmUp(s);
    openHand(P, s, V(0.17 * k * sg, r.dims.H * 0.595 + 0.004 * w, -0.24 * k), h.thumb, V(-0.3 * sg, 0.1, -1), { curl: 30, icurl: 24, thumb: 16, elbow: [0.5, -1, 0.6] });
  },
  hold_tool(P, r, s, sg) { armHang(P, s, { flex: 6, elbow: 22, wrist: 8, curl: 84, icurl: 78, thumb: 42 }); },
};
for (const [name, arm] of Object.entries(HOLD_ARMS)) {
  const grip = name === 'hold_palm' ? 'palm' : 'fist';
  for (const [sfx, sides] of [['', 'r'], ['_l', 'l'], ['_2', 'rl']]) {
    const grips = { grip, hand: sfx === '_l' ? 'l' : 'r' };
    SERVICE_CLIPS[name + sfx] = {
      frames: 48, loop: true, rate: 0.0625, ...grips,
      fn(P, r, ph) {
        const w = sin(ph * TAU * 2), g = glance(ph, 0.35, 11);
        stance(P, r, { px: 0.008 * w, pr: -1 * w, sr: 0.7 * w, cr: 0.4 * w, hy: 2 * sin(ph * TAU * 2 + 1.3) + g, ny: 0.45 * g, hr: 0.8 * w, head: -3 });
        for (const s of ['r', 'l']) if (sides.includes(s)) arm(P, r, s, s === 'r' ? 1 : -1, w, sides === 'rl'); else armHang(P, s);
        breathe(P, ph * 4);
      },
    };
    SERVICE_CLIPS[`${name}_walk${sfx}`] = {
      frames: 32, loop: true, stride: 'stride', ...grips,
      fn(P, r, ph) { walkBody(P, r, ph); for (const s of sides) arm(P, r, s, s === 'r' ? 1 : -1, cos(2 * TAU * (ph - 0.3)), sides === 'rl'); },
    };
  }
}
// a hide hung over his right shoulder, his hand on what hangs before it; and the knife he flayed it with in his left (_2)
for (const [n, base] of [['carry_hide', 'stand_hold'], ['carry_hide_walk', 'walk']]) {
  const c = HUMAN_CLIPS[base] || SERVICE_CLIPS[base], arm = (P, r) => { const k = r.dims.H / 1.67; fist(P, r, 'r', V(0.17 * k, 1.17 * k, -0.17 * k), V(0, 1, -0.1), V(-0.6, 0.1, -0.8), { curl: 52, icurl: 46, thumb: 30, elbow: [0.7, -0.8, 0.1] }); };
  const clip = SERVICE_CLIPS[n] = { ...c, grip: 'shoulder', hand: 'r', fn(P, r, ph) { c.fn(P, r, ph); arm(P, r); } };
  SERVICE_CLIPS[`${n}_2`] = { ...clip, fn(P, r, ph) { clip.fn(P, r, ph); HOLD_ARMS.hold_blade(P, r, 'l', -1, 0); } };
}
// a trumpet, a pipe or the cymbals in the hands of men who run to their places, or bow
for (const [sfx, sides] of [['', 'r'], ['_2', 'rl']]) {
  const arms = (P, r) => { for (const s of sides) HOLD_ARMS.hold_up(P, r, s, s === 'r' ? 1 : -1, 0); };
  SERVICE_CLIPS[`run_up${sfx}`] = { frames: 24, loop: true, stride: 'runStride', grip: 'fist', hand: 'r', fn(P, r, ph) { walkBody(P, r, ph, { run: true }); arms(P, r); } };
  SERVICE_CLIPS[`bow_up${sfx}`] = { frames: 32, loop: false, rate: 1 / 4, grip: 'fist', hand: 'r', fn(P, r, ph) { HUMAN_CLIPS.bow.fn(P, r, ph); arms(P, r); } };
}
// a vessel emptied forward over its lip at the height of a low ledge (≈ 0.5 m: the altar's base), without crouching
SERVICE_CLIPS.pour_out = {
  frames: 40, loop: false, rate: 1 / 5, grip: 'pour', hand: 'r',
  fn(P, r, ph) {
    const k = r.dims.H / 1.67;
    const down = smooth(0, 0.28, ph) * (1 - smooth(0.78, 1, ph)), tilt = smooth(0.32, 0.5, ph) * (1 - smooth(0.62, 0.76, ph));
    stance(P, r, { dy: -0.05 * k * down, pz: 0.07 * k * down, pp: -14 * down, lean: -14 * down, chest: -8 * down, neck: 2 * down, head: -14 * down, rz: -0.05 * k * down, lz: 0.05 * k * down });
    const a = 74 * D2R * tilt;
    fist(P, r, 'r', V(0.17 * k, r.dims.H * 0.58, -0.28 * k).lerp(V(0.1 * k, 0.83 * k, -0.52 * k), down), V(0, -sin(a), -cos(a)), V(0.12, -cos(a), sin(a)), { elbow: [0.7, -0.6, 0.5] });
    armHang(P, 'l', { flex: 6 + 26 * down, elbow: 16 + 18 * down });
  },
};
// ---- the incense (Tamid 5:5–6:3; Rambam Temidin uMusafin 3:4–9). The golden altar's top is two amot up (≈ 0.96 m), its
// middle ≈ 0.55 m ahead of him.
/** both palms side by side, cupped: c = the middle of the two (model space); part = the gap opened between them (m) */
function cupArms(P, r, c, part = 0, tilt = 0.3) {
  const k = r.dims.H / 1.67;
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    openHand(P, s, V(c.x + sg * (0.044 + part) * k, c.y, c.z + 0.075 * k), V(sg, tilt, -0.12), V(-0.12 * sg, 0.12, -1), { curl: 26, icurl: 20, thumb: 18, elbow: [0.5, -1, 0.35] });
  }
}
/** drop_coins: the moment the coins leave the hand */
export const COINS_FALL = 0.48;
const CUP = (r) => { const k = r.dims.H / 1.67; return V(0, r.dims.H * 0.6, -0.33 * k); };
Object.assign(SERVICE_CLIPS, {
  // the handful of a meal-offering put into the vessel another holds before him (Zevachim 6:1): his right hand, closed on
  // it, goes out over the bowl, turns down and opens; the vessel with the rest stays on his left palm
  let_fall_2: {
    frames: 40, loop: false, rate: 1 / 5, grip: 'palm', hand: 'r', grip2: 'palm',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67, out = smooth(0, 0.28, ph) * (1 - smooth(0.8, 1, ph)), open = smooth(0.38, 0.56, ph) * (1 - smooth(0.84, 1, ph));
      stance(P, r, { lean: -8 - 3 * out, chest: -4, head: -16 + 6 * out });
      const h = palmUp('l'), hd = palmDown('r');
      openHand(P, 'l', V(-0.06 * k, d.H * 0.56, -0.3 * k), h.thumb, h.fingers, { curl: 30, elbow: [0.6, -1, 0.5] });
      openHand(P, 'r', V(0.02 * k, d.H * 0.66, -0.31 * k).lerp(V(0.05 * k, d.H * 0.725, -0.56 * k), out), hd.thumb, V(0, -0.9, -0.4).lerp(V(0, -0.45, -0.9), out), { curl: 90 - 62 * open, icurl: 85 - 65 * open, thumb: 45 - 25 * open, elbow: [0.6, -1, 0.4] });
    },
  },
  cup_hands: { // "he gives it to him into his two hands" (Tamid 6:3): held together, full, his eyes on them
    frames: 32, loop: true, rate: 0.12, grip: 'palm', hand: 'r',
    fn(P, r, ph) { stance(P, r, { lean: -3, chest: -2, neck: -4, head: -12 }); cupArms(P, r, CUP(r)); breathe(P, ph * 2); },
  },
  lay_incense: { // cast on the fire gently, "as one sifts fine flour", from the far side toward himself, until it is
    // spread over all of it (Rambam 3:8; Tamid 6:3): six slow passes from side to side, the palms a little apart
    frames: 72, loop: false, rate: 1 / 16, grip: 'palm', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67;
      const reach = smooth(0, 0.1, ph) * (1 - smooth(0.88, 0.99, ph)), q = clamp((ph - 0.1) / 0.76);
      const open = smooth(0.08, 0.13, ph) * (1 - smooth(0.86, 0.92, ph)), far = 1 - q;
      stance(P, r, { lean: (-13 - 9 * far) * reach - 2, chest: (-6 - 5 * far) * reach, pz: (0.03 - 0.05 * far) * k * reach, neck: -4, head: -14, cy: 5 * reach * sin(q * 6 * TAU) });
      const c = CUP(r).lerp(V(0.1 * k * sin(q * 6 * TAU), 0.935 * k + 0.008 * k * sin(q * 24 * TAU) * open, -(0.46 + 0.19 * far) * k), reach);
      cupArms(P, r, c, 0.012 * open, 0.3 + 0.35 * open);
    },
  },
  pour_pan: { // the coals turned out of the pan over its front, onto the altar's top ("he heaped the coals on the altar")
    frames: 40, loop: false, rate: 1 / 5, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, up = smooth(0, 0.26, ph) * (1 - smooth(0.78, 1, ph)), a = 58 * D2R * smooth(0.3, 0.46, ph) * (1 - smooth(0.62, 0.76, ph));
      stance(P, r, { lean: -13 * up, chest: -6 * up, neck: -4, head: -12 * up - 3 });
      fist(P, r, 'r', V(0.21 * k, r.dims.H * 0.52, -0.16 * k).lerp(V(0.13 * k, (0.96 + 0.14 * Math.sin(a)) * k, -0.27 * k), up), V(0, -sin(a), -cos(a)), V(-0.35 * up, -cos(a), sin(a)), { elbow: [0.6 + 0.8 * up, -1 + 0.75 * up, 0.5 - 0.4 * up] });
      armHang(P, 'l', { flex: 8 + 12 * up, elbow: 20 + 20 * up });
    },
  },
  spread_coals: { // "and levelled them with the rim of the pan" (Tamid 6:2)
    frames: 32, loop: true, rate: 0.4, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, a = 24 * D2R;
      stance(P, r, { lean: -16, chest: -8, neck: -4, head: -16, cy: 4 * sin(ph * TAU) });
      fist(P, r, 'r', V((0.05 + 0.09 * sin(ph * TAU)) * k, (0.955 + 0.008 * cos(ph * 2 * TAU)) * k, (-0.23 - 0.07 * sin(ph * TAU * 2)) * k), V(0, -sin(a), -cos(a)), V(0, -cos(a), sin(a)), { elbow: [0.6, -1, 0.5] });
      armHang(P, 'l', { flex: 16, elbow: 34 });
    },
  },
  scoop_ash: { // "he scoops with his hands" the ashes off the golden altar into the basket on the floor before him (Tamid
    // 3:9; Rambam 3:4): both hands gather over its top, then down to the basket by his left foot, and open
    frames: 56, loop: false, rate: 1 / 7, grip: 'palm', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67;
      const on = smooth(0, 0.16, ph) * (1 - smooth(0.36, 0.52, ph)), low = smooth(0.4, 0.58, ph) * (1 - smooth(0.76, 0.97, ph));
      const gather = smooth(0.16, 0.3, ph), drop = smooth(0.62, 0.68, ph) * (1 - smooth(0.76, 0.86, ph));
      stance(P, r, { dy: -0.42 * k * low, pz: 0.22 * k * low, pp: -18 * low, lean: -16 * on - 14 * low, chest: -8 * on - 10 * low, cy: 14 * low, neck: -3 + 6 * low, head: -14 * on - 8 * low, rz: 0.05 * k * low, lz: -0.05 * k * low });
      const c = CUP(r).lerp(V(0, 0.715 * k, -0.57 * k), on).lerp(V(-0.26 * k, 0.4 * k, -0.33 * k), low);
      cupArms(P, r, c, (0.09 * on * (1 - gather)) + 0.05 * drop, 0.3 - 1.1 * on * (1 - gather) - 1.2 * drop);
    },
  },
});
// ---- a thing set down or taken up. The phases are the bow's (down by 0.4, there until 0.7, up again), so a script changes
// hands at 0.4–0.7: reach_down to the floor (or a low step), reach_table to a table or ledge about 1.5–2 amot high,
// reach_high to the head of a standing goat (Yoma 4:1)
// '_small': a knife, a cup, a torch, a folded hide: held near its underside, so the hand goes down to the slab with it;
// '_brand': a torch, its burning end put to the floor before him;
// '_body': a whole carcass, 0.19 m thick under the hands; '_cage': by the ring on its top, 0.2 m over its floor; '_pan': a pan by its handle, the hand over it; '_kaf': the ladle, whose handle rises 19° from the level
for (const [name, y, dy, pp, ln, ch, pz, z] of [['reach_down', 0.115, -0.53, -36, -32, -20, 0.2, -0.4], ['reach_table', 0.86, -0.04, -12, -16, -8, 0.05, -0.55], ['reach_low', 0.395, -0.32, -26, -26, -14, 0.12, -0.55],
  // (what hangs below his hand: so many cm higher, so that it is its underside that comes to the floor; props.js `poses`)
  ['reach_pot', 0.555, -0.16, -24, -24, -13, 0.1, -0.62],                 // … into the cauldron on the hearth
  ['reach_high', 0.92, -0.01, -6, -12, -6, 0.03, -0.55],
  ['reach_down_6', 0.17, -0.49, -36, -32, -20, 0.2, -0.4], ['reach_down_10', 0.215, -0.47, -36, -31, -18, 0.2, -0.4], ['reach_down_20', 0.31, -0.42, -34, -28, -16, 0.18, -0.42]]) {
  for (const sfx of /\d$|pot|high/.test(name) ? [''] : name === 'reach_low' ? ['', '_pan', '_kaf', '_cage', '_body'] : ['', '_pan', '_kaf', '_cage', '_body', '_small', '_brand']) {
    SERVICE_CLIPS[name + sfx] = {
      frames: 32, loop: false, rate: 1 / 4, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const k = r.dims.H / 1.67, e = smooth(0, 0.38, ph) * (1 - smooth(0.68, 0.98, ph));
        stance(P, r, { noLegs: true, dy: dy * k * e, pz: pz * k * e, pp: pp * e, lean: ln * e, chest: ch * e, cy: 6 * e, neck: 8 * e, head: -6 * e });
        for (const [s, sg] of [['r', 1], ['l', -1]]) { const w = r.dims.hipX * 1.02 + 0.012; P.leg(s, V(sg * (w + 0.05 * e * (dy < -0.2) * k), r.dims.ankleY, -0.03 * e * k), { yaw: 7, knee: [sg * 0.35 * e, 0.3 * e, -1] }); }
        const a = sfx === '_kaf' ? -19 * D2R : 0;
        const by = sfx && sfx !== '_cage' && sfx !== '_body' && sfx !== '_small' && sfx !== '_brand', from = !by ? holdAt(P, r).lerp(V(0.2 * k, 0.8 * k, -0.12 * k), 0.35) : V(0.21 * k, (sfx === '_kaf' ? 0.47 : 0.52) * r.dims.H, -0.14 * k);
        const at = V(0.1 * k, (y + (sfx === '_kaf' ? -0.044 : sfx === '_cage' ? 0.1 : sfx === '_body' ? 0.19 : sfx === '_small' ? -0.085 : sfx === '_brand' ? -0.05 : sfx ? -0.045 : 0)) * k, (z + (by ? 0.06 : 0)) * k);
        if (sfx === '_brand') fist(P, r, 'r', from.lerp(at, e), V(0, 1, -0.04).lerp(V(0, -0.05, -1), smooth(0, 0.8, e)), V(-0.25, 0, -1).lerp(V(0, -1, 0.05), smooth(0, 0.8, e)), { elbow: [0.6, -0.6, 0.5] });
        else fist(P, r, 'r', from.lerp(at, e), by ? V(0, -sin(a), -cos(a)) : V(0, 1, -0.04), by ? V(0, -cos(a), sin(a)) : V(-0.25, 0, -1), { ...(by ? {} : HOLD_GRIP), elbow: [0.6, -0.6, 0.5] });
        // (bent to the floor: his left forearm drawn up, or a bowl or ladle he has in it goes into the floor)
        const low = dy < -0.4 ? 1 : 0;
        armHang(P, 'l', { flex: 6 + (34 - 10 * low) * e, elbow: 16 + (26 + 44 * low) * e });
      },
    };
  }
}
// the fork on what lies on the altar's floor before him (1.1 m ahead), and walking with it there: a limb drawn aside or
// pushed back (Tamid 2:1, 2:5)
const forkLow = (P, r, y, z, down = 0.7) => {
  const k = r.dims.H / 1.67, ax = V(-0.14, -down, -Math.sqrt(0.98 - down * down)).normalize(), top = V(0.15 * k, y * k, z * k);
  fist(P, r, 'r', top, ax.clone().negate(), V(-1, 0, 0.1), { elbow: [0.6, -1, 0.5] });
  fist(P, r, 'l', top.clone().addScaledVector(ax, 0.3 * k), ax.clone().negate(), V(1, 0.1, -0.1), { elbow: [0.6, -1, 0.3] });
};
SERVICE_CLIPS.stoke_low = { frames: 24, loop: true, rate: 0.4, grip: 'fist', hand: 'r', fn(P, r, ph) { const s = sin(ph * TAU); stance(P, r, { lean: -14 - s, chest: -9, cy: 8, head: -6, lz: -0.14, rz: 0.12 }); forkLow(P, r, 1.08 + 0.008 * s, -0.06); } };
// on a low pile (1 amah), 1.3 m before him
SERVICE_CLIPS.stoke_mid = { frames: 24, loop: true, rate: 0.35, grip: 'fist', hand: 'r', fn(P, r, ph) { const s = sin(ph * TAU); stance(P, r, { lean: -8 - 2 * s, chest: -5, cy: 7, py: 3, head: -7, lz: -0.14, rz: 0.12 }); forkLow(P, r, 1.04 + 0.015 * s, -0.06 - 0.08 * s, 0.47); } };
SERVICE_CLIPS.stoke_low_walk = { frames: 32, loop: true, stride: 'stride', grip: 'fist', hand: 'r', fn(P, r, ph) { walkBody(P, r, ph, { noArms: true }); P.add('spine', -11, 0, 0); P.add('chest', -9, 6, 0); P.add('head', -4, 0, 0); forkLow(P, r, 1.09, -0.07); } };
// "they lit both piles" (Tamid 2:5): the burning brand put in among the wood, half an amah over the altar's top, and moved
// along there while it takes ⚙ (its burning end 0.385 m from his fist: props.js torch)
SERVICE_CLIPS.kindle_low = {
  frames: 48, loop: false, rate: 1 / 9, grip: 'fist', hand: 'r',
  fn(P, r, ph) {
    const d = r.dims, k = d.H / 1.67, e = smooth(0, 0.2, ph) * (1 - smooth(0.82, 1, ph)), s = sin(ph * TAU * 3) * e;
    stance(P, r, { noLegs: true, dy: -0.2 * k * e, pz: 0.09 * k * e, pp: -20 * e, lean: -20 * e, chest: -11 * e, cy: 6 * e, neck: 6 * e, head: -8 * e });
    for (const [q, sg] of [['r', 1], ['l', -1]]) P.leg(q, V(sg * (d.hipX * 1.02 + 0.012), d.ankleY, (sg > 0 ? -0.1 : 0.08) * e * k), { yaw: 7, knee: [sg * 0.3 * e, 0.3 * e, -1] });
    const ax = V(0.05, 1, -0.12).lerp(V(-0.12, -0.42, -0.9), e).normalize(), tip = V((0.02 + 0.05 * s) * k, 0.46 * k, (-0.98 - 0.03 * s) * k);
    const at = V(0.24 * k, d.H * 0.72, -0.34 * k).lerp(tip.addScaledVector(ax, -0.385), e);
    fist(P, r, 'r', at, ax, V(-0.6, 0.3 * e, -1 + 0.6 * e), { elbow: [0.4, -1, 0.35] });
    armHang(P, 'l', { flex: 4 + 24 * e, elbow: 14 + 22 * e });
  },
};
// ---- at the stone of the Menorah: both hands down to its second step, a tefach under his feet, where the vessels of the lamps stand
// (Tamid 3:9; Rambam BhB 3:11). step_tools: the tongs lying to his right, the kuz to his left; step_oil: the flask to his right, the new
// wicks to his left. The phases are reach_down's; the feet of what stands there from the middle of his feet: STEP_AT (m, scale 1)
export const STEP_AT = { tongs: [0.17, -0.42], kuz: [-0.112, -0.429], oil_flask: [0.17, -0.42], wicks: [-0.17, -0.42] };
for (const oil of [false, true]) SERVICE_CLIPS[oil ? 'step_oil' : 'step_tools'] = {
  frames: 32, loop: false, rate: 1 / 3.6, grip: 'fist', hand: 'r',
  fn(P, r, ph) {
    const k = r.dims.H / 1.67, D = -AMAH / 6, e = smooth(0, 0.38, ph) * (1 - smooth(0.68, 0.98, ph)), lie = V(0, -0.1, -1), up = V(0, 1, -0.02);
    stance(P, r, { noLegs: true, dy: -0.55 * k * e, pz: 0.2 * k * e, pp: -38 * e, lean: -34 * e, chest: -22 * e, neck: 8 * e, head: -6 * e });
    for (const [s, sg] of [['r', 1], ['l', -1]]) { const w = r.dims.hipX * 1.02 + 0.012; P.leg(s, V(sg * (w + 0.05 * e * k), r.dims.ankleY, -0.03 * e * k), { yaw: 7, knee: [sg * 0.35 * e, 0.3 * e, -1] }); }
    fist(P, r, 'r', V(0.18, 1.02, -0.24).lerp(V(0.17, D + (oil ? 0.11 : 0.02), -0.42), e), oil ? up : V(0, 0.75, -0.66).lerp(lie, e), V(-0.25, 0, -1).lerp(oil ? V(-0.4, 0, -1) : V(0, -1, 0.1), e), { elbow: [0.6, -0.6, 0.5] });
    fist(P, r, 'l', V(-0.2, 0.985, -0.3).lerp(V(oil ? -0.17 : -0.2, D + (oil ? 0.02 : 0.16), -0.42), e), oil ? V(0, 0.75, -0.66).lerp(lie, e) : up, V(0.1, 0, -1).lerp(oil ? V(0, -1, 0.1) : V(0.1, 0, -1), e), { elbow: [0.6, -0.6, 0.5] });
  },
};
// ---- Yom Kippur's own (Yoma 5:1; Rambam Avodat Yom HaKippurim 4:1). fill_hands: both hands gather a full double handful from a vessel
// or a ladle standing on the floor, and lift it. lay_low: the double handful laid on the coals of a pan that stands on
// the floor before him, sifted from the far side toward himself. Both bend from the hips over the vessel.
for (const [name, y, z, slow] of [['fill_hands', 0.15, -0.42, 1 / 7], ['lay_low', 0.22, -0.5, 1 / 16]]) SERVICE_CLIPS[name] = {
  frames: 64, loop: false, rate: slow, grip: 'palm', hand: 'r',
  fn(P, r, ph) {
    const k = r.dims.H / 1.67, lay = name === 'lay_low', e = smooth(0, lay ? 0.12 : 0.26, ph) * (1 - smooth(lay ? 0.88 : 0.7, 0.99, ph));
    const q = clamp((ph - 0.12) / 0.74), work = lay ? smooth(0.1, 0.15, ph) * (1 - smooth(0.86, 0.9, ph)) : smooth(0.24, 0.32, ph) * (1 - smooth(0.5, 0.66, ph));
    stance(P, r, { noLegs: true, dy: -0.52 * k * e, pz: 0.2 * k * e, pp: -36 * e, lean: -32 * e, chest: -19 * e, neck: 8 * e - 4, head: -8 * e - 6 });
    for (const [s, sg] of [['r', 1], ['l', -1]]) P.leg(s, V(sg * (r.dims.hipX * 1.02 + 0.012 + 0.05 * e * k), r.dims.ankleY, -0.03 * e * k), { yaw: 7, knee: [sg * 0.35 * e, 0.3 * e, -1] });
    const c = CUP(r).lerp(V((lay ? 0.05 * sin(q * 6 * TAU) : 0) * k, y * k, (z + (lay ? -0.05 + 0.1 * q : 0)) * k), e);
    cupArms(P, r, c, lay ? 0.012 * work : 0.06 * work, lay ? 0.3 + 0.35 * work : 0.3 - 0.5 * work);
  },
};
SERVICE_CLIPS.stir = { // "he gave it to one who stirred it, so that it would not congeal" (Yoma 4:3): the bowl in his left hand, his right going round in it
  frames: 24, loop: true, rate: 0.55, grip: 'fist', hand: 'l',
  fn(P, r, ph) {
    const d = r.dims, k = d.H / 1.67, a = ph * TAU;
    stance(P, r, { lean: -5, chest: -3, head: -16 });
    fist(P, r, 'l', V(-0.06 * k, d.H * 0.58, -0.25 * k), V(0, 1, -0.2), V(1, 0, -0.4), { elbow: [0.5, -1, 0.4] });
    openHand(P, 'r', V((0.045 + 0.028 * cos(a)) * k, d.H * 0.655, (-0.3 + 0.028 * sin(a)) * k), V(-0.5, 0.2, -1), V(-0.25, -1, -0.35), { curl: 60, icurl: 10, thumb: 34, elbow: [0.6, -0.8, 0.3] });
    breathe(P, ph);
  },
};
// '_tool': a long shovel or fork, which lies across before him, its head to his right: the fist over the end of its shaft,
// and up over his shoulder (hold_over); '_tool_by': down from his shoulder, laid by, and up with his hand empty
for (const by of [false, true]) for (const [name, y, dy, pp, ln, ch, pz, z] of [['reach_down', 0.05, -0.55, -38, -34, -22, 0.2, -0.36], ['reach_table', 0.8, -0.06, -14, -18, -9, 0.05, -0.5]]) {
  SERVICE_CLIPS[`${name}_tool${by ? '_by' : ''}`] = {
    frames: 32, loop: false, rate: 1 / 4, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, e = smooth(0, 0.38, ph) * (1 - smooth(0.68, 0.98, ph)), d = smooth(0, 0.8, e);
      stance(P, r, { noLegs: true, dy: dy * k * e, pz: pz * k * e, pp: pp * e, lean: ln * e, chest: ch * e, cy: 6 * e, neck: 8 * e, head: -6 * e });
      for (const [s, sg] of [['r', 1], ['l', -1]]) { const w = r.dims.hipX * 1.02 + 0.012; P.leg(s, V(sg * (w + 0.05 * e * (dy < -0.2) * k), r.dims.ankleY, -0.03 * e * k), { yaw: 7, knee: [sg * 0.35 * e, 0.3 * e, -1] }); }
      // his hand empty at his side at one end of it, at his shoulder with the shaft at the other
      const bare = by ? ph > 0.55 : ph < 0.55, at = V(0.1 * k, y * k, z * k);
      if (bare) fist(P, r, 'r', V(0.215 * k, r.dims.H * 0.46, -0.05 * k).lerp(at, e), V(-0.25, 0, -1).lerp(V(-1, 0, -0.05), d), V(-0.15, -1, 0).lerp(V(0, -0.45, -1), d), { curl: 44 + 41 * e, icurl: 38 + 42 * e, thumb: 26 + 14 * e, elbow: [0.45, -0.8, 0.35] });
      else fist(P, r, 'r', V(0.175 * k, r.dims.H * 0.735, -0.27 * k).lerp(at, e), V(0, -0.72, -0.7).lerp(V(-1, 0, -0.05), d), V(-0.35, 0.7, -0.62).lerp(V(0, -0.45, -1), d), { elbow: [0.45, -0.8, 0.35] });
      armHang(P, 'l', { flex: 6 + 34 * e, elbow: 16 + 26 * e });
    },
  };
}
// '_limbs': one on each palm, the hands worked under them; '_limb': one on both (the carrier's grips, Tamid 4:3);
// reach_low: to a hearth's stones (≈ 0.28 m); reach_hook: to what hangs before his breast on the hook
for (const [name, y, dy, pp, ln, ch, pz, z] of [['reach_down', 0.075, -0.55, -38, -34, -22, 0.2, -0.36], ['reach_table', 0.765, -0.06, -15, -19, -10, 0.05, -0.5], ['reach_low', 0.355, -0.34, -27, -27, -15, 0.12, -0.5], ['reach_hook', 1.05, 0, -3, -7, -4, 0, -0.5]]) {
  for (const one of [false, true]) SERVICE_CLIPS[name + (one ? '_limb' : '_limbs')] = {
    frames: 32, loop: false, rate: 1 / 4, grip: one ? 'palm' : 'pair', ...(one ? { hand: 'r' } : { pairGrip: 'palm' }),
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, e = smooth(0, 0.38, ph) * (1 - smooth(0.68, 0.98, ph));
      stance(P, r, { noLegs: true, dy: dy * k * e, pz: pz * k * e, pp: pp * e, lean: 1 + ln * e, chest: ch * e, neck: 8 * e, head: -6 * e });
      for (const [s, sg] of [['r', 1], ['l', -1]]) { const w = r.dims.hipX * 1.02 + 0.012; P.leg(s, V(sg * (w + 0.05 * e * (dy < -0.2) * k), r.dims.ankleY, -0.03 * e * k), { yaw: 7, knee: [sg * 0.35 * e, 0.3 * e, -1] }); }
      if (one) {
        openHand(P, 'r', V(0.12 * k, 0.6 * r.dims.H, -0.25 * k).lerp(V(0.06 * k, y * k, z * k), e), palmUp('r').thumb, V(-0.25, 0.1 - 0.3 * e, -1), { curl: 26 - 10 * e, icurl: 20 - 8 * e, thumb: 14, elbow: [0.5, -1, 0.6] });
        openHand(P, 'l', V(-0.13 * k, 0.592 * r.dims.H, -0.37 * k).lerp(V(-0.15 * k, y * k, (z - 0.1) * k), e), V(-0.5, 0.2, -0.9), V(1, 0.05 - 0.2 * e, -0.42), { curl: 22 - 8 * e, icurl: 18 - 8 * e, thumb: 16, elbow: [0.7, -1, 0.4] });
      } else for (const [s, sg] of [['r', 1], ['l', -1]]) {
        const h = palmUp(s);
        openHand(P, s, V(sg * 0.2 * k, 0.6 * r.dims.H, -0.24 * k).lerp(V(sg * 0.17 * k, y * k, z * k), e), h.thumb, h.fingers.clone().add(V(0, -0.25 * e, 0)), { curl: 28 - 12 * e, icurl: 22 - 12 * e, thumb: 14, elbow: [0.5, -1, 0.6] });
      }
    },
  };
}
// the oil or the blood in the palm of his left hand (Negaim 14:8–10; Vayikra 14:14–18; Rambam Mechusrei Kapparah 4:2):
// palm_out — held out for it; sprinkle_palm — the right forefinger dipped in it and flicked, once for every sprinkling;
// anoint_* — dipped, then put on the ear, the thumb and the toe of the man before him, and what is left on his head
const inPalm = (P, r, up = 0) => openHand(P, 'l', V(-0.1 * r.dims.H / 1.67, r.dims.H * (0.62 + up), -0.31 * r.dims.H / 1.67), palmUp('l').thumb, V(0.25, 0.1, -1), { curl: 34, icurl: 26, thumb: 18, elbow: [0.5, -1, 0.5] });
// the right wrist over that palm, the finger down in it
const overPalm = (r, d) => V(0.0, r.dims.H * (0.755 - 0.04 * d), -0.33 * r.dims.H / 1.67);
const DIP = [V(-0.6, 0.15, -0.9), V(-0.3, -1, -0.3)], POINT = { curl: 78, icurl: 6, thumb: 40, elbow: [0.6, -1, 0.3] };
SERVICE_CLIPS.palm_out = {
  frames: 32, loop: false, rate: 1 / 8, grip: 'palm', hand: 'l',
  fn(P, r, ph) { const k = r.dims.H / 1.67; stance(P, r, { lean: -3, neck: -4, head: -12 }); inPalm(P, r, 0.012 * sin(ph * Math.PI)); armHang(P, 'r', { flex: 10, elbow: 26 }); breathe(P, ph * 2 * k); },
};
SERVICE_CLIPS.sprinkle_palm = {
  frames: 32, loop: true, rate: 0.055, grip: 'palm', hand: 'l',
  fn(P, r, ph) {
    const k = r.dims.H / 1.67, dip = 1 - smooth(0.18, 0.45, ph) * (1 - smooth(0.8, 1, ph)), d = smooth(0, 0.06, ph) * (1 - smooth(0.08, 0.16, ph)), flick = smooth(0.46, 0.56, ph) * (1 - smooth(0.62, 0.82, ph));
    stance(P, r, { lean: -3 - 3 * flick, neck: -4, head: -5 - 9 * dip });
    inPalm(P, r);
    openHand(P, 'r', V(0.17 * k, r.dims.H * 0.76, -0.3 * k).lerp(V(0.13 * k, r.dims.H * 0.7, -0.5 * k), flick).lerp(overPalm(r, d), dip), V(-0.6, 0.4, -0.7).lerp(DIP[0], dip).normalize(), V(-0.1, 0.3 - 0.75 * flick, -1).lerp(DIP[1], dip).normalize(), POINT);
  },
};
for (const [name, x, y, z, low, fx, fy] of [['ear', -0.055, 0.893, -0.5, 0, 0.12, 0.2], ['hand', -0.26, 0.84, -0.44, 0.05, -0.1, -0.15], ['foot', -0.02, 0.105, -0.55, 1, -0.05, -0.8], ['head', -0.02, 1.03, -0.53, 0, 0, -0.05]]) SERVICE_CLIPS[`anoint_${name}`] = {
  frames: 40, loop: false, rate: 1 / 9, grip: 'palm', hand: 'l',
  fn(P, r, ph) {
    const k = r.dims.H / 1.67, dip = smooth(0.02, 0.14, ph) * (1 - smooth(0.24, 0.36, ph)), d = smooth(0.12, 0.18, ph) * (1 - smooth(0.2, 0.26, ph)), e = smooth(0.26, 0.5, ph) * (1 - smooth(0.76, 0.98, ph)), rub = e * sin(clamp((ph - 0.5) / 0.26) * TAU) * 0.012 * k, b = low * e;
    stance(P, r, { noLegs: low > 0.5, dy: -0.53 * k * (low > 0.5 ? b : 0), pz: 0.2 * k * (low > 0.5 ? b : 0), pp: -36 * (low > 0.5 ? b : 0), lean: -3 - (name === 'ear' ? 9 : 4) * e - 28 * (low > 0.5 ? b : 0), chest: -2 * e - 18 * (low > 0.5 ? b : 0), neck: -3, head: -4 - 9 * dip - (low ? 4 * e : 0) });
    if (low > 0.5) for (const [s, sg] of [['r', 1], ['l', -1]]) P.leg(s, V(sg * (r.dims.hipX * 1.02 + 0.012 + 0.05 * b * k), r.dims.ankleY, -0.03 * b * k), { yaw: 7, knee: [sg * 0.35 * b, 0.3 * b, -1] });
    if (low > 0.5) openHand(P, 'l', V(-0.1 * k, r.dims.H * 0.62, -0.31 * k).lerp(V(-0.2 * k, 0.5 * k, -0.42 * k), b), palmUp('l').thumb, V(0.25, 0.1, -1), { curl: 34, icurl: 26, thumb: 18, elbow: [0.5, -0.8, 0.5] }); else inPalm(P, r);
    openHand(P, 'r', V(0.2 * k, r.dims.H * 0.53, -0.13 * k).lerp(overPalm(r, d), dip).lerp(V(x * k + rub, y * r.dims.H, z * k), e), V(-0.3, 0, -1).lerp(DIP[0], dip).lerp(V(-1, 0.3, 0.1), e).normalize(), V(-0.05, -1, -0.15).lerp(DIP[1], dip).lerp(V(fx, fy, -0.9), e).normalize(), name === 'head' ? { curl: 14 + 50 * dip, icurl: 8, thumb: 20, elbow: [0.6, -0.9, 0.3] } : { ...POINT, curl: 30 + 48 * Math.max(dip, e) });
  },
};
// a scribe at his standing desk (Sanhedrin 4:3; the desk as built, courts/chambers.js: its slope rises away from him): line
// after line from right to left, the reed dipped at the end of each; the left hand holds the sheet down ⚙ manner
export const DESK = { z: -0.475, y: 1.052, tilt: 25.3 };
const onDesk = (u, v, up = 0) => { const a = DESK.tilt * D2R; return V(u, DESK.y + v * sin(a) + up * cos(a), DESK.z - v * cos(a) + up * sin(a)); };
SERVICE_CLIPS.write = {
  frames: 72, loop: true, rate: 1 / 13, grip: 'fist', hand: 'r',
  fn(P, r, ph) {
    const k = r.dims.H / 1.67, dip = smooth(0.78, 0.85, ph) * (1 - smooth(0.92, 0.99, ph)), down = dip * (0.5 - 0.5 * cos(clamp((ph - 0.84) / 0.09) * TAU));
    // word by word: a short run of the pen, a lift between
    const q = clamp(ph / 0.77), word = q * 7, n = Math.min(6, Math.floor(word)), f = word - n, lift = q < 1 ? smooth(0.82, 0.9, f) * (1 - smooth(0.94, 1, f)) : 0;
    // (at the line's end to the ink, and from there to the head of the next line)
    const x0 = 0.125 - 0.25 * ((n + smooth(0, 1, clamp(f / 0.95)) * 0.4 + f * 0.6) / 7), x = ph > 0.885 ? 0.125 : x0, jig = (1 - lift) * (1 - dip) * (q < 1 ? 1 : 0);
    const tip = onDesk(x, 0.0195 + 0.0035 * jig * sin(ph * 26 * TAU), 0.001 + 0.007 * lift).lerp(onDesk(0.2, 0.06, 0.05 - 0.032 * down), dip);
    if (dip > 0) tip.y += 0.035 * sin(Math.PI * dip) * (1 - down);
    stance(P, r, { lean: -7, chest: -6, neck: -8, head: -16 + 2 * dip, cy: -2 - 3 * dip, hy: 5 - ((x0 + (0.125 - x0) * smooth(0.8, 0.97, ph)) / 0.125) * 4 - 6 * dip });
    openHand(P, 'l', onDesk(-0.17, -0.05, 0.035), V(0.75, 0.25, -0.6), V(0.35, 0.28, -1), { curl: 10, icurl: 8, thumb: 12, elbow: [0.8, -0.8, 0.3] });
    tipHand(P, r, 'r', tip.add(V(0.007 * k, 0.03 * k, 0.012 * k)), V(-0.75, 0.5, -0.25), V(-0.55, -0.55, -0.62), { curl: 62, icurl: 44, thumb: 34, elbow: [0.9, -0.7, 0.3] });
  },
};
SERVICE_CLIPS.scoop_pan = { // coals taken from the fire (Tamid 5:5): bent to it, he clears them "this way and that" with the
  // pan's rim, thrusts it under, lifts it level and full
  frames: 56, loop: false, rate: 1 / 8, grip: 'fist', hand: 'r',
  fn(P, r, ph) {
    const k = r.dims.H / 1.67, e = smooth(0, 0.16, ph) * (1 - smooth(0.76, 0.98, ph));
    const clear = smooth(0.14, 0.2, ph) * (1 - smooth(0.46, 0.52, ph)), th = smooth(0.52, 0.64, ph) * (1 - smooth(0.68, 0.78, ph));
    stance(P, r, { noLegs: true, dy: -0.36 * k * e, pz: 0.14 * k * e, pp: -30 * e, lean: -26 * e, chest: -16 * e, cy: 5 * e + 6 * clear * sin((ph - 0.14) * 3 * TAU / 0.36), neck: 8 * e, head: -8 * e });
    for (const [s, sg] of [['r', 1], ['l', -1]]) P.leg(s, V(sg * (r.dims.hipX * 1.02 + 0.012 + 0.03 * e * k), r.dims.ankleY, sg * 0.07 * e * k), { yaw: 7, knee: [sg * 0.35 * e, 0.3 * e, -1] });
    const a = (20 * clear + 14 * th * (1 - smooth(0.62, 0.68, ph)) - 6 * smooth(0.66, 0.72, ph) * e) * D2R;
    fist(P, r, 'r', V(0.21 * k, r.dims.H * 0.52, -0.16 * k).lerp(V((0.1 + 0.11 * clear * sin((ph - 0.14) * 3 * TAU / 0.36)) * k, (0.42 + 0.1 * clear + 0.09 * smooth(0.64, 0.74, ph)) * k, (-0.38 - 0.13 * th) * k), e), V(0, -sin(a), -cos(a)), V(0, -cos(a), sin(a)), { elbow: [0.6, -0.8, 0.5] });
    armHang(P, 'l', { flex: 6 + 30 * e, elbow: 16 + 26 * e });
  },
};
SERVICE_CLIPS.sweep_pan = { // the scattered coals pushed along the floor before the pan's rim (Tamid 5:5 "he swept them into the channel")
  frames: 32, loop: true, rate: 0.45, grip: 'fist', hand: 'r',
  fn(P, r, ph) {
    const k = r.dims.H / 1.67, w = ph * TAU;
    stance(P, r, { noLegs: true, dy: -0.4 * k, pz: 0.15 * k, pp: -31, lean: -28, chest: -17, cy: 6 + 5 * sin(w), neck: 8, head: -8 });
    for (const [s, sg] of [['r', 1], ['l', -1]]) P.leg(s, V(sg * (r.dims.hipX * 1.02 + 0.04 * k), r.dims.ankleY, sg * 0.07 * k), { yaw: 7, knee: [sg * 0.35, 0.3, -1] });
    const a = 17 * D2R, push = 0.5 + 0.5 * sin(w);
    fist(P, r, 'r', V((0.13 + 0.05 * cos(w)) * k, (0.17 + 0.02 * (1 - push)) * k, (-0.36 - 0.1 * push) * k), V(0, -sin(a), -cos(a)), V(0, -cos(a), sin(a)), { elbow: [0.6, -0.8, 0.5] });
    armHang(P, 'l', { flex: 38, elbow: 42 });
  },
};
for (const [name, L] of Object.entries(LYRES)) {
  SERVICE_CLIPS[`hold_${name}`] = { frames: 48, loop: true, rate: 0.0625, grip: 'lyre', fn(P, r, ph) {
    const w = sin(ph * TAU * 2), g = glance(ph, 0.4, 10);
    stance(P, r, { px: 0.007 * w, pr: -0.9 * w, sr: 0.7 * w, hy: g, ny: 0.4 * g, head: -2 }); breathe(P, ph * 4); lyreRest(P, r, L);
  } };
  SERVICE_CLIPS[`run_${name}`] = { frames: 24, loop: true, stride: 'runStride', grip: 'lyre', fn(P, r, ph) { walkBody(P, r, ph, { run: true }); lyreRest(P, r, L); } };
  SERVICE_CLIPS[`bow_${name}`] = { frames: 32, loop: false, rate: 1 / 4, grip: 'lyre', fn(P, r, ph) { HUMAN_CLIPS.bow.fn(P, r, ph); lyreRest(P, r, L); } };
  SERVICE_CLIPS[`hold_${name}_walk`] = { frames: 32, loop: true, stride: 'stride', grip: 'lyre', fn(P, r, ph) { walkBody(P, r, ph); lyreRest(P, r, L, true); } };
}
// ---- one man hands a thing to another. They stand GIVE.apart (m) face to face; the giver's hand opens and the other's
// closes at GIVE.at of the clip, over the middle between them
//   give      from the right hand (or the taker's half: his right hand comes out empty and closes on it)
//   give_palm     a small thing held out on the open right palm, GIVE.palm before him: up by 0.15 of the clip, down from 0.85
//   give_on_palm  the other man's right hand (_l: his left) comes over that palm, is on it at 0.5 — takes what lies there or
//                 lays something on it — and goes back to his side. The two meet at GIVE.apart too
//   give_out  with the left hand, out of the ladle he holds by its handle in the right (GIVE.out: the dish is taken up)
export const GIVE = { apart: 1.1, at: 0.6, out: 0.27, palm: [0, 1.0, -0.55] };
Object.assign(SERVICE_CLIPS, {
  // a thing from his right hand into his left before him, at the middle of the clip; played back, from the left to the right
  change_hands: {
    frames: 24, loop: false, rate: 1 / 1.6, grip: 'fist',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, hold = holdAt(P, r), meet = V(0, r.dims.H * 0.62, -0.31 * k), a = smooth(0, 0.5, ph), b = smooth(0.5, 1, ph), low = V(0.215 * k, r.dims.H * 0.46, -0.05 * k);
      stance(P, r, { neck: -4, head: -9 * (a - b), cy: 4 * a - 8 * b + 4 * b });
      for (const [s, sg, w] of [['r', 1, 1 - b], ['l', -1, a]]) {
        // w: how far this hand is in it (1 = holding); the bare one hangs at his side
        const mine = s === 'r' ? 1 - a : b, c = V(low.x * sg, low.y, low.z).lerp(V(meet.x + 0.02 * sg, meet.y, meet.z), Math.min(1, w)).lerp(V(hold.x * sg, hold.y, hold.z), Math.min(w, mine));
        fist(P, r, s, c, V(-0.25 * sg, 0, -1).lerp(V(0, 1, 0), w), V(-0.15 * sg, -1, 0).lerp(V(-0.25 * sg, 0, -1), w), { ...HOLD_GRIP, elbow: [0.45, -1, 0.35] });
      }
    },
  },
  give: {
    frames: 40, loop: false, rate: 1 / 4, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, e = smooth(0.18, 0.5, ph) * (1 - smooth(0.66, 0.95, ph));
      stance(P, r, { lean: -7 * e, chest: -3 * e, cy: 7 * e, py: 3 * e, neck: -3, head: -5 * e, lz: -0.04 * k * e, rz: 0.04 * k * e });
      fist(P, r, 'r', holdAt(P, r).lerp(V(0.07 * k, 1.1 * k, -0.5 * k), e), V(0, 1, 0), V(-0.25 - 0.5 * e, 0, -1 + 0.2 * e), { ...HOLD_GRIP, curl: HOLD_GRIP.curl - 14 * Math.max(0, 1 - abs(ph - GIVE.at) / 0.05), elbow: [0.45, -1, 0.35] });
      armHang(P, 'l', { flex: 6 + 6 * e, elbow: 16 });
    },
  },
  give_palm: {
    frames: 40, loop: false, rate: 1 / 6, grip: 'palm', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, e = smooth(0, 0.15, ph) * (1 - smooth(0.85, 1, ph)), f = V(-0.45, 0.06, -1).normalize(), [x, y, z] = GIVE.palm;
      stance(P, r, { lean: -5 * e, chest: -2 * e, cy: 5 * e, neck: -3, head: -10 * e, lz: -0.03 * k * e, rz: 0.03 * k * e });
      openHand(P, 'r', V(0.23 * k, 0.88 * k, -0.12 * k).lerp(V(x * k, y * k, z * k).addScaledVector(f, -0.085 * k), e), V(1, 0.3 * e, -0.45), f.clone().lerp(V(-0.1, -0.7, -0.7), 1 - e), { curl: 26, icurl: 18, thumb: 14, elbow: [0.5, -1, 0.5] });
      armHang(P, 'l', { flex: 4 * e, elbow: 14 });
      breathe(P, ph);
    },
  },
  ...Object.fromEntries(['r', 'l'].map((s) => [s === 'r' ? 'give_on_palm' : 'give_on_palm_l', {
    frames: 40, loop: false, rate: 1 / 3.2, grip: 'fist', hand: s,
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, sg = s === 'r' ? 1 : -1, e = smooth(0, 0.42, ph) * (1 - smooth(0.6, 1, ph)), on = smooth(0.34, 0.5, ph) * (1 - smooth(0.53, 0.66, ph)), [x, y] = GIVE.palm, z = GIVE.palm[2] * k;
      stance(P, r, { lean: -6 * e, chest: -3 * e, cy: 7 * sg * e, neck: -3, head: -11 * e, lz: -0.03 * k * e, rz: 0.03 * k * e });
      // the hand comes from above, the back up, the fingers down onto the palm; what it holds lies between thumb and fingers
      const c = V(0.25 * sg * k, 0.8 * k, -0.06 * k).lerp(V(x * k, (y + 0.12 - 0.057 * on) * k, z), e), d = V(0, -1, -0.12).lerp(V(-0.3 * sg, -0.55, -0.8), e);
      fist(P, r, s, c, V(0, 0, -1).lerp(V(-1 * sg, 0.1, 0.25), e), d, { curl: 80 - 34 * on, icurl: 76 - 40 * on, thumb: 44 - 14 * on, elbow: [0.5, -1, 0.35] });
      armHang(P, s === 'r' ? 'l' : 'r', { flex: 5 * e, elbow: 15 });
    },
  }])),
  give_out: {
    frames: 48, loop: false, rate: 1 / 4, grip: 'fist',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, dip = smooth(0, 0.24, ph) * (1 - smooth(0.3, 0.46, ph)), e = smooth(0.32, 0.52, ph) * (1 - smooth(0.66, 0.95, ph)), mid = smooth(0.26, 0.4, ph) * (1 - smooth(0.7, 1, ph));
      stance(P, r, { lean: -5 * e - 6 * dip, chest: -3 * e - 3 * dip, cy: 9 * dip - 8 * e, neck: -3, head: -10 * dip - 4 * e, hy: -14 * dip });
      armHang(P, 'r', { curl: 84, icurl: 80, thumb: 42 });
      const c0 = V(-0.2 * k, 0.86 * k, -0.08 * k), low = holdAt(P, r); low.x *= -1;
      fist(P, r, 'l', c0.lerp(low, mid).lerp(V(0.13 * k, 0.83 * k, -0.3 * k), dip).lerp(V(-0.07 * k, 1.1 * k, -0.5 * k), e), V(0, 1, 0), V(0.25 + 0.5 * e, 0, -1 + 0.2 * e), { ...HOLD_GRIP, elbow: [0.45, -1, 0.35] });
    },
  },
});
// the parts of an offering from palm to palm (Tamid 7:3 "the first reached him the head and the leg"): '_limbs' two, '_limb' one
for (const one of [false, true]) SERVICE_CLIPS[one ? 'give_limb' : 'give_limbs'] = {
  frames: 40, loop: false, rate: 1 / 4, grip: one ? 'palm' : 'pair', ...(one ? { hand: 'r' } : { pairGrip: 'palm' }),
  fn(P, r, ph) {
    const d = r.dims, k = d.H / 1.67, e = smooth(0.14, 0.5, ph) * (1 - smooth(0.68, 0.97, ph)), let0 = Math.max(0, 1 - abs(ph - GIVE.at) / 0.08);
    stance(P, r, { lean: 1 - 9 * e, chest: -4 * e, neck: -2, head: -7 * e, lz: -0.05 * k * e, rz: 0.03 * k * e });
    for (const [s, sg] of [['r', 1], ['l', -1]]) {
      const h = palmUp(s), l = one && s === 'l';
      openHand(P, s, V(sg * (one ? (l ? 0.13 : 0.1) : 0.2) * k, d.H * (0.6 + 0.012 * e) - 0.02 * let0 * k, -((l ? 0.35 : 0.24) + 0.2 * e) * k), l ? V(-0.5, 0.2, -0.9) : h.thumb, l ? V(1, 0.05, -0.6 - e) : h.fingers, { curl: 26 - 12 * let0, icurl: 20 - 10 * let0, thumb: 14, elbow: [0.6, -1, 0.5] });
    }
  },
};
// his two hands laid on the parts another holds out to him (give_limbs at GIVE.at, GIVE.apart from him; Tamid 7:3)
SERVICE_CLIPS.semichah_parts = {
  frames: 16, loop: true, rate: 0.25,
  fn(P, r, ph) {
    const d = r.dims, k = d.H / 1.67, press = 0.5 + 0.5 * sin(ph * TAU);
    stance(P, r, { lean: -10 - 2 * press, chest: -5, head: -9, lz: -0.08 * k, rz: 0.12 * k });
    for (const [s, sg] of [['r', 1], ['l', -1]]) {
      const h = palmDown(s);
      openHand(P, s, V(sg * 0.2 * k, d.H * 0.655 - 0.008 * press, -0.57 * k), h.thumb, h.fingers, { curl: 18, icurl: 12, thumb: 8, elbow: [0.9, -0.5, 0.3] });
    }
    breathe(P, ph, 1.4);
  },
};
Object.assign(HUMAN_CLIPS, SERVICE_CLIPS);
// the steady arm of stand_hold / walk_hold: the stand's hang (the vessel grips are levelled for it), fingers closed
const HOLD_ARM = { curl: 84, icurl: 80, thumb: 42 };

function carryLambArms(P, r, ph, lift = 0, to = (v) => v) {
  const d = r.dims, k = d.H / 1.67;
  // cradled: the elbows at the sides bent ≈ 90°, the forearms run forward under the barrel (the right under the rump,
  // the left under the chest), sloping a little down to the hands, palms up, fingers curled round the far flank; the
  // lamb's back lies against his belly (a 25–30 kg yearling is not held out on straight arms)
  const y = d.H * 0.54 + lift;
  openHand(P, 'r', to(V(0.155 * k, y, -0.2 * k)), V(0.75, 0.2, -0.6), V(-0.45, 0.1, -0.9), { curl: 50, icurl: 42, thumb: 18, elbow: [0.35, -1, 0.55] });
  openHand(P, 'l', to(V(-0.155 * k, y + 0.01, -0.2 * k)), V(-0.75, 0.2, -0.6), V(0.45, 0.1, -0.9), { curl: 50, icurl: 42, thumb: 18, elbow: [0.35, -1, 0.55] });
}
// ------------------------------------------------------------------------------------------- pose variants (qa-r1)
// A crowd or a row of kohanim in one pose must not be clones: some poses are baked in a few variants ('<pose>~k'), and
// each figure keeps one (system.js variantOf: an actor by its seed, a crowd member by its own offset). CLIP_VARIANTS
// lists how many there are beside the base clip. The variants are small, natural differences of stance and gesture —
// how a man stands at rest, how far apart he lifts his hands — never a different act.
// The animals' 'stand' and 'stand_halter' have three variants each too (animal-clips.js IDLE); a rig without a
// variant falls back to the base clip.
export const CLIP_VARIANTS = { stand: 3, raise_hands: 3, stand_halter: 3, walk: 3 };

/** a variant of 'stand': weight on one leg (the other foot a little forward and out), the head turned and tilted, arms
 *  a touch bent or hanging further back; o: { w (weight shift −1…1), foot: [x, z], head: [pitch, yaw, roll], arm } */
function standVariant(o) {
  return {
    frames: 48, loop: true, rate: (o.rate ?? 0.12) / 2,
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, w = sin(ph * TAU * 2), sh = o.w;
      const fx = o.foot[0] * k, fz = o.foot[1] * k;
      // the leg that does not bear the weight steps a little forward and out (its side is −sign(w))
      const side = sh > 0 ? { lx: -fx, lz: fz } : { rx: fx, rz: fz };
      const g = glance(ph, o.glance[0], o.glance[1]);
      stance(P, r, {
        px: 0.022 * sh * k + 0.007 * w, pr: -3.2 * sh - 0.9 * w, sr: 1.6 * sh + 0.6 * w, cr: 0.8 * sh + 0.4 * w,
        head: o.head[0] + o.glance[2] * Math.abs(g) / Math.abs(o.glance[1]), hy: o.head[1] + 2.4 * sin(ph * TAU * 2 + 1.3) + g,
        ny: 0.45 * g, hr: o.head[2] + 0.8 * w, neck: o.neck ?? 2.5, ...side,
      });
      armHang(P, 'l', o.arm?.l || {}); armHang(P, 'r', o.arm?.r || {});
      breathe(P, ph * 4);
    },
  };
}
// glance: [phase, head yaw (deg, + to his left), head pitch during it]; each turns toward the side he is not already
// facing, so the glance reads as looking across at something and back, never a turn away from his own place
HUMAN_CLIPS['stand~1'] = standVariant({ w: 1, foot: [0.025, -0.07], head: [-1, 9, 2.5], glance: [0.3, -15, 1], arm: { r: { elbow: 16, flex: 6 } } });
HUMAN_CLIPS['stand~2'] = standVariant({ w: -0.8, foot: [0.03, -0.05], head: [3.5, -11, -1.5], neck: 4, glance: [0.8, 14, -2], arm: { l: { elbow: 22, flex: 2, ftwist: 30 } } });
HUMAN_CLIPS['stand~3'] = standVariant({ w: 0.35, foot: [0.04, 0.03], head: [-4.5, 4, -2.5], neck: 0.5, rate: 0.1, glance: [0.48, 12, 3], arm: { l: { flex: -2, elbow: 14 }, r: { flex: -3, elbow: 12 } } });

/** a variant of 'walk' (lifelike-people r3): the same walk (hips, legs, feet, arm swing and stride untouched) with the
 *  head carried a little differently, so a stream of walkers is not one figure copied: o = { head: [pitch (− down),
 *  yaw, roll] }, the neck taking a share. Constant over the cycle, so the seam is the base walk's. */
function walkVariant(o) {
  const hp = o.head[0], hy = o.head[1], hr = o.head[2];
  return {
    frames: 32, loop: true, stride: 'stride',
    fn(P, r, ph) {
      walkBody(P, r, ph);
      P.add('neck', 0.3 * hp, 0.4 * hy, 0);
      P.add('head', 0.7 * hp, 0.6 * hy, hr);
    },
  };
}
HUMAN_CLIPS['walk~1'] = walkVariant({ head: [-5, 0, 0] });      // eyes a little down on the way ahead
HUMAN_CLIPS['walk~2'] = walkVariant({ head: [-1, 5, 1.5] });    // looking a little to one side
HUMAN_CLIPS['walk~3'] = walkVariant({ head: [3, -3.5, -1] });   // chin up, a touch to the other side

/** a variant of 'raise_hands' (Birkat Kohanim in the Mikdash, hands above the head — Tamid 7:2): o = { x, y, z (the
 *  wrists: half spread, height in H, forward), spread (fingers), out (palms turned outward), head [pitch, yaw, roll],
 *  lift (the right hand a little higher than the left) } */
function raiseVariant(o) {
  return {
    frames: 16, loop: true, rate: 0.2,
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      stance(P, r, { head: o.head[0], neck: -2, hy: o.head[1], hr: o.head[2] });
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        const lift = sg > 0 ? o.lift : -o.lift;
        openHand(P, s, V(sg * o.x * k, d.H * (o.y + lift), -o.z * k), V(-sg, 0.15, 0.05 + o.out), V(sg * (0.08 + o.out * 0.5), 1, -0.1),
          { curl: o.curl ?? 4, icurl: 2, thumb: o.thumb ?? 0, spread: o.spread, elbow: [1, -0.5, 0.2] });
      }
      breathe(P, ph);
    },
  };
}
SERVICE_CLIPS['raise_hands~1'] = raiseVariant({ x: 0.19, y: 1.06, z: 0.19, spread: 13, out: 0.12, head: [5, 3, 2], lift: 0.006, thumb: 6 });
SERVICE_CLIPS['raise_hands~2'] = raiseVariant({ x: 0.125, y: 1.09, z: 0.12, spread: 6, out: -0.05, head: [-3, -2, -1.5], lift: -0.008, curl: 8 });
SERVICE_CLIPS['raise_hands~3'] = raiseVariant({ x: 0.165, y: 1.08, z: 0.17, spread: 11, out: 0.2, head: [1, 5, 0], lift: 0.012, thumb: 3 });

Object.assign(HUMAN_CLIPS, SERVICE_CLIPS);

// ------------------------------------------------------------------------------------------- people-4 poses
// (docs/decisions/people-4.md) — figure frame as above: metres, −z ahead, +x his right, origin on the floor.
//   eat         a piece raised to the mouth and bitten, lowered, chewed (the showbread eaten standing in the court,
//               Rambam MK 10:3; Sukkah 5:8): rest 0–0.1, up by 0.3, at the mouth 0.3–0.46 (the bite pulls away at
//               ≈ 0.42), down by 0.64, chewing to 1. Right hand, grip 'palm' (bread_piece), the left arm at rest
//   eat_bowl    the same out of a bowl by its rim in the left hand (bowl_piece, bowl_piece_walk: held so)
//   scour       on his knees: a pot in the basin before him (its mouth 0.46 m ahead, 0.2 m up) held by its rim, the cloth round within it
//   knead       kneading dough in a trough or on a table whose working surface is KNEAD.surface high, KNEAD.reach
//               ahead: the heels of both hands push the dough forward and down (0–0.45), fold it back (0.45–0.75),
//               press (0.75–1) — the meal offerings and the showbread (Menachot 5:1–2; Beit Garmu, Yoma 38a)
//   crank       hand over hand on the hand-spokes of the Golah wheel (Middot 5:4; courts/chambers.js golah): CRANK
//               gives the hub, the spokes' grip radius and the wheel angle <-> phase coupling (the wheel turns
//               π/2 per cycle, a spoke a half cycle)
//   wave_under  tenufah: the kohen's palms up beneath the owner's hands, moving with them (Menachot 61b "the kohen
//               puts his hand beneath the owner's and waves"; Rambam MK 9:6). The owner faces him WAVE_UNDER.partner
//               metres away in 'wave' (or 'wave' with the bikkurim basket — wave_basket); give both the SAME phase
//   wave_basket the owner holding the bikkurim basket by its rims and waving it (Bikkurim 3:6 "he holds it by its
//               rims and the kohen puts his hand beneath it and waves it"): the basket's bottom follows the path of
//               the palms in 'wave', so the kohen's wave_under meets it. The basket chooses it for 'wave'
//               (PROPS.basket.poses); grip class 'rims'
//   carry_slain / carry_slain_walk  a slaughtered lamb or kid across the shoulders behind the neck, its legs held
//               before the chest (the right fist the hind legs, the left the fore legs); the slain carcasses choose
//               these for carry_shoulder(_walk) (grip 'shoulder')
/** the working surface the knead pose assumes (m): its top KNEAD.surface above the floor, the dough KNEAD.reach ahead
 *  (at scale 1: give the kneader setScale(1), or scale the surface with him); the 'dough' prop lies there */
export const KNEAD = { surface: 0.78, reach: 0.42 };
/** the kneading pose over a surface `top` metres high */
const kneadAt = (top) => ({
  frames: 24, loop: true, rate: 0.5,
  fn(P, r, ph) {
    const d = r.dims, k = d.H / 1.67;
    const push = smooth(0.02, 0.42, ph) * (1 - smooth(0.46, 0.72, ph));   // forward and down with the heels
    const fold = smooth(0.46, 0.6, ph) * (1 - smooth(0.68, 0.8, ph));     // the fingers draw the far edge back
    const press = smooth(0.78, 0.9, ph) * (1 - smooth(0.94, 1, ph));
    stance(P, r, { dy: -0.02 * k, pz: 0.03 * k, pp: -8, lean: -14 - 8 * push, chest: -6 - 3 * push, head: -16, lz: 0.03 * k, rz: -0.03 * k });
    const z0 = -KNEAD.reach * k;
    for (const [s, sg] of [['r', 1], ['l', -1]]) {
      const h = palmDown(s);
      const w = V(sg * (0.1 - 0.015 * push) * k, top + 0.06 - 0.028 * push - 0.018 * press + 0.025 * fold, z0 + (0.08 - 0.13 * push + 0.04 * fold) * k);
      openHand(P, s, w, h.thumb, V(-sg * 0.08, -0.5 - 0.35 * fold, -1), { curl: 18 + 62 * fold, icurl: 14 + 58 * fold, thumb: 16 + 20 * fold, elbow: [0.7, -0.7, 0.4] });
    }
    breathe(P, ph);
  },
});
/** the eat pose: the bite at the lips at phase ≈ 0.36–0.42 */
export const EAT = { bite: [0.3, 0.46], reach: 0.062 };   // reach: the piece's edge beyond the fist's centre (m)
/** a loose fist holding a piece between thumb and fingers (the eat clip) */
function openFist(P, r, c, thumb, fingers) { fist(P, r, 'r', c, thumb, fingers, { elbow: [0.35, -1, 0.2], curl: 64, icurl: 56, thumb: 34 }); }
/**
 * The Golah wheel seen by its operator (courts/chambers.js golah: hand-wheel r 2.1 amot on an axle 5.2 amot above the
 * chamber floor, 8 hand-spokes out to r 2.65; the axle along site X, the wheel in the YZ plane at X = cistern + 2.1).
 * The operator stands east of the wheel, facing it (heading 270), stand.eastOfWheel amot from its plane and
 * stand.fromAxle amot from the axle line (− = south: the hub up to his right). A spoke at wheel angle φ (rotation.x of
 * 'wheel:azarah.chamber.golah' + i·π/4; φ = 0 straight up, growing toward the south = his left) is at
 * hub + r·(−sin φ, cos φ, 0) in his frame; his left hand holds it at r = grips[0] (outer), his right at grips[1], one
 * beside the other. A spoke is pulled from stroke[0] to stroke[1] (degrees of φ, the spokes on his side going down: the
 * angle grows — the direction chambers-daily turns it to raise the bucket) in half a cycle, the hands taking turns to
 * take the next at the top, a change of spoke lasting `move` of the cycle; phase = phaseAt(rotation) = ((rotation − spin0) / perCycle) mod 1.
 * The hub is in metres at scale 1: give the operator setScale(1) (a levi's seeded ±5 % moves his fists 7–9 cm).
 */
export const CRANK = (() => {
  const A = AMAH;
  const st = { eastOfWheel: 0.79, fromAxle: -1.6, heading: 270 };
  const stroke = [134, 179];
  const spin0 = ((stroke[0] % 45) * Math.PI) / 180;
  return {
    hub: [-st.fromAxle * A, 5.2 * A, -st.eastOfWheel * A], grips: [2.53 * A, 2.325 * A], move: 0.11, curl: 66, spokes: 8, stroke, spin0, perCycle: Math.PI / 2,
    stand: st,
    phaseAt(angle) { const p = (angle - spin0) / (Math.PI / 2); return p - Math.floor(p); },
  };
})();
/** tenufah together (wave + wave_under, the same phase): the owner and the kohen face each other partner metres apart
 *  (origin to origin, ≈ 1.55 amot); the kohen's palms drop metres below the owner's hands (under their backs).
 *  Made at scale 1: the two must share ONE scale s — kohen.setScale(owner.scale) and partner·s apart, or both
 *  setScale(1) — else his palms land in or a hand's breadth below the owner's (±5 % seeded sizes: up to ±11 cm) */
export const WAVE_UNDER = { partner: 0.74, drop: 0.036 };
/** the owner's palms in 'wave' (owner frame): wrist, and the palm's centre on it */
function waveHands(r, ph) {
  const d = r.dims, k = d.H / 1.67;
  const fwd = ph < 0.5 ? sin(ph * 2 * TAU) : 0, up = ph >= 0.5 ? sin((ph - 0.5) * 2 * TAU) : 0;
  const out = {};
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    const w = V(sg * 0.13 * k, d.H * (0.62 + 0.05 * up), -(0.3 + 0.09 * fwd) * k);
    const f = palmUp(s).fingers.clone().normalize();
    out[s] = { w, c: w.clone().addScaledVector(f, 0.075 * k) };
  }
  return { fwd, up, ...out };
}
/** the bikkurim basket held by its rims (wave_basket): the right fist's orientation (thumb along the rim, forward;
 *  fingers in and down over it) — props.js seats the basket's 'rims' grip with it */
export const RIMS_HAND = { thumb: V(0, 0.05, -1), fingers: V(-1, -0.7, 0), rimR: 0.196, rimY: 0.16, out: 0.006 };

/** the slain lamb across the shoulders: the fists before the chest (figure frame, k = 1) — props.js aims the legs here */
export const SLAIN_HANDS = { r: [0.105, 0.74, -0.16], l: [-0.105, 0.745, -0.16] };   // y in units of H
function slainArms(P, r, lift = 0) {
  const d = r.dims, k = d.H / 1.67;
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    const [x, y, z] = SLAIN_HANDS[s];
    // a vertical grip on the legs held against the chest: palm toward the chest, thumb up
    fist(P, r, s, V(x * k, d.H * y + lift, z * k), V(0, 1, 0.3), V(-sg, 0, -0.25), { elbow: [0.5, -1, 0.2], curl: 88 });
  }
}

function stackArms(P, r, lift = 0) {
  const d = r.dims, k = d.H / 1.67;
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    const h = palmUp(s);
    openHand(P, s, V(sg * 0.15 * k, d.H * 0.56 + lift, -0.34 * k), h.thumb, h.fingers, { curl: 26, icurl: 20, thumb: 14, elbow: [0.5, -1, 0.7] });
  }
}

// ---- the showbread's change (Menachot 11:7). STACK (m, scale 1, from the middle of his feet): the stack's middle in his arms
// and as it stands on the table's edge (z), and pushed home (push), its foot on the table (y)
export const STACK = { z: -0.46, push: -0.6, y: 0.604, under: 0.42, face: 0.55, home: 0.8, down: 0.338 }, BOWL_HIGH = { x: 0.06, y: 1.627, z: -0.42 }, REED_Z = -0.5;
/** arms under a stack → its near wall's foot (w) → pushed forward (u) */
function stackHands(P, r, low, w, u) {
  const k = r.dims.H / 1.67;
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    const h = palmUp(s), a = V(sg * 0.15 * k, r.dims.H * 0.56 - low, -0.34 * k), b = V(sg * 0.15 * k, 0.635 * k, (-0.215 - 0.14 * u) * k);
    openHand(P, s, a.lerp(b, w), h.thumb.lerp(V(-sg, 0.35, 0), w), h.fingers.lerp(V(0, 1, -0.2), w), { curl: 26 - 14 * w, icurl: 20 - 12 * w, thumb: 14, elbow: [0.5 + 0.3 * w, -1 + 0.5 * w, 0.7] });
  }
}
Object.assign(SERVICE_CLIPS, {
  // set down on the table's edge, the knees bent and the back straight, so that it stays level; the hands drawn from under
  // it (0.42–0.55) and it is pushed home by the foot of its near wall (to 0.8). Backwards: drawn out and taken up
  stack_set: { frames: 48, loop: false, rate: 1 / 5, grip: 'tray', fn(P, r, ph) {
    const k = r.dims.H / 1.67, e = smooth(0, 0.4, ph) * (1 - smooth(0.82, 1, ph)), w = smooth(0.42, 0.55, ph), u = clamp((ph - 0.55) / 0.25), off = smooth(0.82, 1, ph), low = STACK.down * k * e;
    stance(P, r, { noLegs: true, dy: -low, pz: 0.05 * k * e, pp: -5 * w * e, lean: 3 * (1 - e) - 13 * w * e, chest: 1 * (1 - e) - 5 * w * e, hy: 9 * (1 - w), head: -3 - 8 * w * e });
    for (const [s, sg] of [['r', 1], ['l', -1]]) P.leg(s, V(sg * (r.dims.hipX * 1.02 + 0.012 + 0.05 * e * k), r.dims.ankleY, -0.02 * e * k), { yaw: 7 + 12 * e, knee: [sg * 0.75 * e, 0.3 * e, -1] });
    if (off < 1) stackHands(P, r, low, w, u);
    if (off > 0) for (const [s, sg] of [['r', 1], ['l', -1]]) {   // the arms brought back as he rises
      const h = palmDown(s);
      openHand(P, s, V(sg * 0.15 * k, 0.635 * k, -0.355 * k).lerp(V(sg * 0.25 * k, 0.82 * k, -0.1 * k), off), V(-sg, 0.35, 0).lerp(V(-sg * 0.4, 0.1, -1), off), V(0, 1, -0.2).lerp(V(0, -1, -0.12), off), { curl: 12 + 10 * off, icurl: 8 + 8 * off, elbow: [0.8 - 0.4 * off, -0.5, 0.7] });
    }
  } },
  // a small dish to the top of a man's reach: into the top loaf's trough by its open end; up first, then in
  bowl_high: { frames: 40, loop: false, rate: 1 / 3.4, grip: 'fist', hand: 'r', fn(P, r, ph) {
    const k = r.dims.H / 1.67, up = smooth(0, 0.3, ph) * (1 - smooth(0.72, 1, ph)), to = smooth(0.2, 0.44, ph) * (1 - smooth(0.58, 0.82, ph)), h = holdAt(P, r);
    stance(P, r, { lean: 2 * up - 5 * to, chest: 3 * up - 2 * to, cy: 8 * to, neck: 2 * up, head: 12 * up });
    const c = V(lerp(h.x, (BOWL_HIGH.x + 0.056) * k, up), lerp(h.y, BOWL_HIGH.y * k + 0.03 + 0.05 * k * (up - to), up), h.z + (-0.03 * up) * k);
    c.z = lerp(c.z, (BOWL_HIGH.z - 0.014) * k, to);
    fist(P, r, 'r', c, V(0, 1, 0), V(-0.25, 0, -1), { ...HOLD_GRIP, elbow: [0.6, -0.8, 0.2] });
    armHang(P, 'l', { flex: 6, elbow: 16 });
  } },
  // "as warm as when it was set down" (Yoma 21a): his palm on the near loaf's wall
  touch_loaf: { frames: 24, loop: false, rate: 1 / 5, grip: 'palm', hand: 'r', fn(P, r, ph) {
    const k = r.dims.H / 1.67, e = smooth(0, 0.22, ph) * (1 - smooth(0.8, 1, ph));
    stance(P, r, { lean: -3 * e, neck: -3, head: -6 * e, hy: -4 * e });
    armHang(P, 'l', {});
    openHand(P, 'r', V(0.24 * k, 0.8 * k, -0.06 * k).lerp(V(0.07 * k, 1.06 * k, -0.365 * k), e), V(-0.4, 0.1, -1).lerp(V(-1, 0.2, 0), e), V(0, -1, -0.12).lerp(V(0, 1, -0.12), e), { curl: 20 - 14 * e, icurl: 16 - 12 * e, elbow: [0.6, -1, 0.5] });
  } },
  // a stack's reeds and those he has drawn already laid on the floor beneath the table, along it: both fists low, side by side
  reeds_lay: { frames: 32, loop: false, rate: 1 / 3.6, grip: 'fist', hand: 'r', fn(P, r, ph) {
    const k = r.dims.H / 1.67, e = smooth(0, 0.4, ph) * (1 - smooth(0.66, 0.98, ph));
    stance(P, r, { noLegs: true, dy: -0.56 * k * e, pz: 0.2 * k * e, pp: -40 * e, lean: -36 * e, chest: -23 * e, neck: 8 * e, head: -6 * e });
    for (const [s, sg] of [['r', 1], ['l', -1]]) {
      P.leg(s, V(sg * (r.dims.hipX * 1.02 + 0.012 + 0.05 * e * k), r.dims.ankleY, -0.03 * e * k), { yaw: 7, knee: [sg * 0.35 * e, 0.3 * e, -1] });
      fist(P, r, s, V(sg * 0.2 * k, 1.0 * k, -0.24 * k).lerp(V(sg * 0.19 * k, 0.045 * k, -0.47 * k), e), V(0, 1, 0).lerp(V(-sg, 0.02, 0), e), V(-0.3 * sg, 0, -1).lerp(V(0, -1, -0.15), e), { elbow: [0.6, -0.6, 0.5] });
    }
  } },
});
// the reeds of one layer (i = 1 … 5 from below) drawn out toward him, past his right side, and put to those in his left hand
for (let i = 1; i < 6; i++) SERVICE_CLIPS[`reed_pull_${i}`] = { frames: 28, loop: false, rate: 1 / 2.6, grip: 'fist', hand: 'r', fn(P, r, ph) {
  const k = r.dims.H / 1.67, y = 0.6 + (0.2 * i - 0.013), e = smooth(0, 0.3, ph) * (1 - smooth(0.74, 1, ph)), u = smooth(0.4, 0.72, ph), low = Math.max(0, 1.05 - y);
  stance(P, r, { dy: -0.3 * low * e, pz: 0.06 * low * e, lean: (-4 - 34 * low) * e * (1 - 0.5 * u), chest: (-2 - 10 * low) * e, cy: 10 * e * (1 - 2 * u), neck: -2, head: (i > 3 ? 6 : -8) * e });
  // (from and to the bundle in his left hand)
  fist(P, r, 'r', V(-0.13 * k, 1.1 * k, -0.27 * k).lerp(V((0.06 + 0.2 * u) * k, y * k, (REED_Z + 0.4 * u) * k), e), V(0, 1, -0.2).lerp(V(0, 0.02, -1), e), V(-0.3, 0, -1).lerp(V(-1, -0.2, 0), e), { elbow: [1, -0.5, 0.5] });
  fist(P, r, 'l', V(-0.21 * k, 1.0 * k - 0.15 * low * e, -0.24 * k), V(0, 1, 0), V(0.3, 0, -1), { elbow: [0.6, -0.8, 0.5] });
} };

/** eat; eat_bowl: the same out of a bowl held in the left hand, each piece taken up from it */
const eating = (bowl) => ({
    frames: 32, loop: true, rate: 0.2, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67, hs = d.headS;
      const up = smooth(0.1, 0.3, ph) * (1 - smooth(0.46, 0.64, ph));
      const bite = smooth(0.36, 0.42, ph) * (1 - smooth(0.44, 0.5, ph));
      // chewing: small nods of the head (the rig has no jaw bone)
      const chew = ph > 0.44 ? Math.max(0, sin((ph - 0.44) * TAU * 6)) * (1 - smooth(0.92, 1, ph)) : 0;
      stance(P, r, { lean: -1.5 * up, neck: 3 * up, head: -6 * up + 1.6 * chew - 2.5 * bite, hy: 2.5 * sin(ph * TAU) * (1 - up), hr: -2 * up });
      breathe(P, ph);
      if (bowl) HOLD_ARMS.hold_bowl(P, r, 'l', -1, 0.6 * sin(ph * TAU)); else armHang(P, 'l', { flex: 6, elbow: 14 });
      // the lips' front (head bone frame) after the stance
      const M = headPt(P, 0.004 * hs, 0.012 * hs, -0.112 * hs);
      // the piece held between the thumb and the curled fingers, its broken edge out of the top of the fist (the fist's
      // axis, props.js bread_piece 'fist'): at rest before the belly, the axis up; at the mouth the axis tipped back to
      // the lips, the knuckles forward, the edge between the lips; the bite pulls it a little down and away
      const t0 = V(0.05, 1, -0.1).normalize(), f0 = V(-0.35, 0, -1).normalize();
      const t1 = V(-0.12, 0.72, 0.68).normalize(), f1 = V(-0.4, 0.25, -0.85).normalize();
      const c0 = bowl ? V(-0.045 * k, d.H * 0.605 + 0.055 * k, -0.27 * k) : V(0.11 * k, d.H * 0.575, -0.23 * k);
      const c1 = M.clone().addScaledVector(t1, -EAT.reach * k).add(V(0.006, -0.008 * bite, -0.012 - 0.018 * bite));
      openFist(P, r, c0.lerp(c1, up), t0.lerp(t1, up).normalize(), f0.lerp(f1, up).normalize());
    },
});
// the bowl in his left hand and the piece he eats with it in his right, standing and walking (eat_bowl's own rest)
function bowlAndPiece(P, r, w) {
  const d = r.dims, k = d.H / 1.67;
  HOLD_ARMS.hold_bowl(P, r, 'l', -1, w);
  openFist(P, r, V(-0.045 * k, d.H * 0.605 + 0.055 * k + 0.003 * w, -0.27 * k), V(0.05, 1, -0.1).normalize(), V(-0.35, 0, -1).normalize());
}
export const PEOPLE4_CLIPS = {
  bowl_piece: {
    frames: 48, loop: true, rate: 0.0625, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const w = sin(ph * TAU * 2), g = glance(ph, 0.35, 11);
      stance(P, r, { px: 0.008 * w, pr: -1 * w, sr: 0.7 * w, cr: 0.4 * w, hy: 2 * sin(ph * TAU * 2 + 1.3) + g, ny: 0.45 * g, hr: 0.8 * w, head: -3 });
      bowlAndPiece(P, r, w); breathe(P, ph * 4);
    },
  },
  bowl_piece_walk: { frames: 32, loop: true, stride: 'stride', grip: 'fist', hand: 'r', fn(P, r, ph) { walkBody(P, r, ph); bowlAndPiece(P, r, cos(2 * TAU * (ph - 0.3))); } },
  eat: eating(false),
  eat_bowl: eating(true),
  drop_coins: { // into the narrow mouth of a chest (a shofar) before him: the fist over it, and it opens at COINS_FALL
    frames: 40, loop: false, rate: 1 / 5, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, up = smooth(0, 0.34, ph) * (1 - smooth(0.7, 1, ph)), open = smooth(COINS_FALL - 0.04, COINS_FALL + 0.08, ph) * (1 - smooth(0.74, 0.95, ph));
      stance(P, r, { lean: -3 - 5 * up, chest: -3 * up, neck: -4, head: -8 - 10 * up });
      fist(P, r, 'r', V(0.15 * k, 0.99 * k, -0.24 * k).lerp(V(0.02 * k, 1.21, -0.375), up), V(-1, 0, -0.1), V(0, -0.35 - 0.65 * up, -1 + 0.8 * up), { curl: 84 - 50 * open, icurl: 80 - 52 * open, thumb: 44 - 26 * open, elbow: [0.8, -0.8, 0.3] });
      armHang(P, 'l');
    },
  },
  stir_pot: { // the flesh-fork going round in the cauldron on the hearth before him
    frames: 24, loop: true, rate: 0.4, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, w = ph * TAU, c = cos(w), s = sin(w), at = V((0.1 + 0.035 * c) * k, (1.08 + 0.008 * s) * k, (-0.36 + 0.03 * s) * k), tip = V(0.06 * c, 0.47, -0.65 + 0.055 * s);
      stance(P, r, { lean: -7, chest: -4, neck: -4, head: -20, cy: 2 * c });
      fist(P, r, 'r', at.clone(), at.sub(tip).normalize(), V(-1, -0.1, 0.1), { elbow: [0.7, -0.8, 0.4] });
      armHang(P, 'l', { flex: 10, elbow: 26 }); breathe(P, ph);
    },
  },
  scour: {
    frames: 24, loop: true, rate: 0.9, grip: 'palm', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, w = ph * TAU, c = cos(w), s = sin(w);
      keyKneel(P, r);
      P.rot('pelvis', -24, 0, 0); P.rot('spine', -21, -3 + 2 * c, 0); P.rot('chest', -16 + 1.5 * s, -4 + 3 * c, 0); P.rot('neck', 4, 0, 0); P.rot('head', -10, 4, 0);
      for (const [q, sg] of [['l', -1], ['r', 1]]) { P.rot(`thigh_${q}`, 22, 0, 4 * sg); P.rot(`shin_${q}`, -90, 0, 0); P.rot(`foot_${q}`, -70, 0, 0); }
      openHand(P, 'r', V((0.03 + 0.035 * c) * k, 0.2 * k, (-0.43 + 0.035 * s) * k), V(-0.9, 0.2, -0.3), V(-0.1, -0.92, -0.38), { curl: 30, icurl: 26, thumb: 24, elbow: [0.9, 0.3, 0.4] });
      openHand(P, 'l', V(-0.12 * k, 0.235 * k, -0.4 * k), V(0.55, 0.2, -0.8), V(0.55, -0.75, -0.35), { curl: 46, icurl: 40, thumb: 30, elbow: [0.9, 0.2, 0.4] });
    },
  },
  knead: kneadAt(KNEAD.surface),
  crank: {
    frames: 48, loop: true, rate: 0.25,
    fn(P, r, ph) {
      const W = CRANK, [hx, hy, hz] = W.hub;
      const [a0, a1] = W.stroke.map((x) => x * D2R);
      const k = r.dims.H / 1.67;
      const g = {};
      // each half cycle one spoke comes down from stroke[0] to stroke[1]. The left hand takes the first and the right the
      // second, each from the top to the bottom; between, a hand goes up at once to the spoke the other is pulling and
      // helps it down, then on to the next one at the top: one hand is always closed on a spoke, mostly both
      const spoke = (u) => a0 + (a1 - a0) * (u * 2);
      for (const [s, off, R] of [['l', 0, W.grips[0]], ['r', 0.5, W.grips[1]]]) {
        const u = (ph + off) % 1, T = W.move, e = 0.475;
        let a, out = 0;
        if (u < e) a = spoke(u);
        else if (u < 0.5 + T) { const q = smooth(0, 1, (u - e) / (0.5 + T - e)); a = lerp(spoke(e), spoke(T), q); out = Math.sin(Math.PI * q); }
        else if (u < 1 - T) a = spoke(u - 0.5);
        else { const q = smooth(0, 1, (u - 1 + T) / T); a = lerp(spoke(0.5 - T), a0, q); out = Math.sin(Math.PI * q); }
        const rad = V(-Math.sin(a), Math.cos(a), 0);                    // hub → spoke, in his frame
        g[s] = { rad, out, curl: W.curl - (W.curl - 22) * Math.min(1, 1.6 * out), c: V(hx, hy, hz).addScaledVector(rad, R).add(V(s === 'l' ? -0.008 : 0.008, 0, 0.006 + 0.11 * out)) };
      }
      // he leans in, and his body follows the hands down toward the stroke's lower end on his right (the hub is up to his
      // right): the hips shift right, the shoulders turn right and drop on that side; most for the left hand, which has
      // to cross his body
      const x0 = -Math.sin(a0), x1 = -Math.sin(a1), low = smooth(0, 1, (0.52 * g.l.rad.x + 0.48 * g.r.rad.x - x0) / (x1 - x0)), pull = Math.sin(Math.PI * low);
      stance(P, r, { px: (0.057 + 0.14 * low) * k, dy: -0.03 * k * low, lean: -12 - 4 * pull, chest: -3, pr: -3 * low, sr: -4 * low, cr: -6 * low, cy: -16 - 36 * low, sy: -6 * low, py: -4 - 4 * low, head: 10 - 8 * low, hy: -4 + 10 * low, lz: -0.05 * k, rz: 0.06 * k, lx: 0.03 * k, rx: 0.12 * k });
      for (const s of ['l', 'r']) {
        const h = g[s];
        // the fist round the spoke: its axis along the spoke (the thumb toward the hub), the fingers over it from in front
        fist(P, r, s, h.c, h.rad.clone().negate(), V(0, -0.15, -1), { elbow: s === 'l' ? [0.6, -1, 0.1] : [0.5, -1, 0.3] });
        P.fingers(s, h.curl, h.curl * 0.92, 30 + 0.3 * (h.curl - 20));
      }
    },
  },
  wave_under: {
    frames: 32, loop: true, rate: 0.4,
    fn(P, r, ph) {
      const k = r.dims.H / 1.67;
      const o = waveHands(r, ph);
      const D = WAVE_UNDER.partner;
      // he leans back a little as the owner's hands come toward him, follows them out again
      stance(P, r, { lean: -4 + 2.5 * o.fwd, chest: -2, head: -10 });
      for (const [s, so] of [['r', 'l'], ['l', 'r']]) {        // the owner's left hand is on his right
        const c = o[so].c;
        // the owner's palm centre in his frame (facing each other), dropped under the back of the owner's hand
        const pc = V(-c.x, c.y - WAVE_UNDER.drop, -D - c.z);
        const h = palmUp(s);
        const f = h.fingers.clone().normalize();
        openHand(P, s, pc.addScaledVector(f, -0.075 * k), h.thumb, h.fingers, { curl: 22, icurl: 16, thumb: 12, elbow: [0.6, -1, 0.5] });
      }
      breathe(P, ph);
    },
  },
  wave_basket: {
    frames: 32, loop: true, rate: 0.4, grip: 'rims', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67;
      const o = waveHands(r, ph);
      stance(P, r, { lean: -3 - 3 * o.fwd, chest: -2 });
      // the basket's bottom where the palms would be in 'wave', a little lower (the kohen's palms meet it there)
      const bottom = o.r.c.clone().lerp(o.l.c, 0.5).add(V(0, -0.02 * k, 0));
      const RH = RIMS_HAND;
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        const c = bottom.clone().add(V(sg * (RH.rimR + RH.out), RH.rimY, 0));
        fist(P, r, s, c, RH.thumb, V(sg * RH.fingers.x, RH.fingers.y, RH.fingers.z), { elbow: [0.8, -1, 0.3], curl: 78 });
      }
    },
  },
  // the showbread's stack (props.js showbread_stack / showbread_half choose these for carry / carry_walk): held out on
  // the forearms, palms up under its floor, leaning back a little against the weight, the head turned to see past it
  carry_stack: {
    frames: 16, loop: true, rate: 0.2, grip: 'tray',
    fn(P, r, ph) { stance(P, r, { lean: 3, chest: 1, hy: 9, head: -3 }); stackArms(P, r); breathe(P, ph); },
  },
  carry_stack_walk: {
    frames: 32, loop: true, stride: 'stride', grip: 'tray',
    fn(P, r, ph) { walkBody(P, r, ph, { noArms: true }); P.add('spine', 3, 0, 0); P.add('head', -3, 9, 0); stackArms(P, r, 0.005 * cos(2 * TAU * ph)); },
  },
  carry_slain: {
    frames: 16, loop: true, rate: 0.2, grip: 'shoulder',
    fn(P, r, ph) { stance(P, r, { lean: -4, chest: -2, neck: 8, head: -4 }); slainArms(P, r); breathe(P, ph); },
  },
  carry_slain_walk: {
    frames: 32, loop: true, stride: 'stride', grip: 'shoulder',
    fn(P, r, ph) { walkBody(P, r, ph, { noArms: true }); P.add('spine', -4, 0, 0); P.add('neck', 8, 0, 0); P.add('head', -4, 0, 0); slainArms(P, r, 0.006 * cos(2 * TAU * ph)); },
  },
};
Object.assign(SERVICE_CLIPS, PEOPLE4_CLIPS);
Object.assign(HUMAN_CLIPS, PEOPLE4_CLIPS);

// ------------------------------------------------------------------------------------------- bull-props (heavy loads)
// A bull's parts are carried across both open palms in front, forearms level at the waist, close to the body (a calf's
// head or a hind leg weighs tens of kilograms). The limbs the Mishnah gives to two or three men are carried WHOLE by them
// together, side by side — "why is the large limb of an ox not divided? 'he shall cut it into its pieces' — not its
// pieces into pieces" (Rambam Ma'aseh HaKorbanot 6:18–19; Tosafot Yom Tov on Yoma 2:7): every man of a group stands in
// the same clip at the same phase, HEAVY.pair apart, and the load rides the RIGHT palm of one of them (props.js
// heavyGrip: level in carry_heavy), reaching over his partners' palms (docs/decisions/rosh-chodesh.md "Bull-scale props").
//   carry_heavy / carry_heavy_walk  the load on both palms (grip 'palm', right hand); walking, the shoulders kept square
//               to it (the walk's chest twist taken out) so a load 1 m long does not swing across a partner's hands
//   lay_heavy  one-shot: 0 → 0.4 down into a crouch, the load lowered to the floor before him; 0.4 → 0.6 held there; →
//               1 up again, the hands empty (the props are dropped at 0.5; played 1 → 0 it picks the load up)
//   toss_heavy one-shot: the load heaved forward and up from the waist onto the pile, let go at ≈ 0.55 (drop the props
//               there), arms back down by 1
//   flay_kneel kneeling on both knees beside a carcass on the pavement, the knife in the right hand working at ≈ 0.35 m,
//               the left drawing the hide back (a bull is flayed where it fell — g7/plan.js)
//   wipe       leaning over the altar's yesod, a folded cloth under the right palm wiped in broad rounds on the wall
//               ≈ 0.72 m ahead at chest height, the left palm braced on the wall (Middot 3:4 "they whiten it with a cloth")
/** the heavy carry at scale 1 (m, figure frame): palms ±x at height y, z ahead; partners `pair` apart (sim: g7/plan.js) */
export const HEAVY = { x: 0.2, y: 0.98, z: -0.3, pair: 0.634, thumb: [1, 0.15, 0], fingers: [0, 0.1, -1] };
function heavyArms(P, r, lift = 0, o = {}) {
  const k = r.dims.H / 1.67;
  const y = (o.y ?? HEAVY.y) * k + lift, z = (o.z ?? HEAVY.z) * k;
  for (const [s, sg] of [['r', 1], ['l', -1]]) {
    // the wrist a hand's breadth behind the palm's middle: the palm under the load at (±x, y, z)
    openHand(P, s, V(sg * HEAVY.x * k, y - 0.02 * k, z + 0.07 * k), V(sg * HEAVY.thumb[0], HEAVY.thumb[1], HEAVY.thumb[2]), V(...HEAVY.fingers),
      { curl: 24, icurl: 18, thumb: 12, elbow: [0.35, -1, 0.55] });
  }
}
function keyHeavyCarry(P, r) { stance(P, r, { lean: 3, chest: 1.5, head: -5, dy: -0.008 }); heavyArms(P, r); }
function keyHeavyLow(P, r) {
  const d = r.dims, k = d.H / 1.67;
  // a deep crouch, the back bent over the load: the palms come down to ≈ 6 cm above the floor, 0.5 m ahead
  stance(P, r, { noLegs: true, dy: -0.56 * k, pz: 0.2 * k, pp: -34, lean: -32, chest: -22, neck: 14, head: -8 });
  for (const [s, sg] of [['r', 1], ['l', -1]]) P.leg(s, V(sg * 0.15 * k, d.ankleY, -0.04 * k), { knee: [sg * 0.35, 0.3, -1] });
  heavyArms(P, r, 0, { y: 0.06, z: -0.52 });
}
function keyHeavyEmpty(P, r) { stance(P, r, { lean: 0.5 }); armHang(P, 'l'); armHang(P, 'r'); }
export const BULL_CLIPS = {
  carry_heavy: {
    frames: 16, loop: true, rate: 0.2, grip: 'palm', hand: 'r',
    fn(P, r, ph) { keyHeavyCarry(P, r); breathe(P, ph, 0.7); },
  },
  carry_heavy_walk: {
    frames: 32, loop: true, stride: 'stride', grip: 'palm', hand: 'r',
    fn(P, r, ph) {
      walkBody(P, r, ph, { noArms: true });
      // the shoulders square to the load: the chest cancels the pelvis's and spine's twist (5° − 3°) and roll (3° − 1.5°)
      const sw = cos(TAU * ph);
      P.rot('chest', 0.5 + (r.dims.style === 'elder' ? -7 : 0), -2 * sw, -1.5 * sin(TAU * (ph - 0.05)));
      heavyArms(P, r, 0.005 * cos(2 * TAU * ph));
    },
  },
  lay_heavy: {
    frames: 24, loop: false, rate: 1 / 2.4, grip: 'palm', hand: 'r',
    fn: keyed([[0, keyHeavyCarry], [0.4, keyHeavyLow], [0.6, keyHeavyLow], [1, keyHeavyEmpty]]),
  },
  toss_heavy: {
    frames: 24, loop: false, rate: 1 / 1.8, grip: 'palm', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const back = smooth(0, 0.22, ph) * (1 - smooth(0.22, 0.4, ph));          // a short swing back to gather
      const up = smooth(0.25, 0.55, ph) * (1 - smooth(0.72, 1, ph));
      const rel = smooth(0.55, 0.9, ph);                                       // after the release the arms come down
      stance(P, r, { lean: 4 * back - 14 * up, chest: -6 * up, head: -8, dy: -0.04 * back * k, rz: 0.12 * k, lz: -0.04 * k });
      if (rel < 0.999) {
        const y = (HEAVY.y - 0.05 * back + 0.3 * up) * k, z = (HEAVY.z + 0.06 * back - 0.36 * up) * k;
        for (const [s, sg] of [['r', 1], ['l', -1]]) {
          openHand(P, s, V(sg * HEAVY.x * k, y - 0.02 * k, z + 0.07 * k), V(sg * HEAVY.thumb[0], HEAVY.thumb[1] + 0.3 * up, HEAVY.thumb[2]), V(0, HEAVY.fingers[1] + 0.5 * up, -1),
            { curl: 24 - 12 * up, icurl: 18, thumb: 12, elbow: [0.4, -1, 0.5] });
        }
      }
      if (rel > 0.001) {
        const A = _aux(r, 2);
        A.reset(); stance(A, r, { lean: -14 * up, chest: -6 * up, head: -8 }); armHang(A, 'l'); armHang(A, 'r');
        if (rel >= 0.999) { P.lp.q.set(A.lp.q); P.lp.t.set(A.lp.t); } else {
          const B = _aux(r, 3);
          B.lp.q.set(P.lp.q); B.lp.t.set(P.lp.t);
          blendPose(P.lp, B.lp, A.lp, rel);
        }
      }
    },
  },
  flay_kneel: {
    frames: 32, loop: true, rate: 0.35, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67;
      const cut = sin(ph * TAU), pull = 0.5 + 0.5 * sin(ph * TAU + 1.2);
      keyKneel(P, r);
      P.rot('spine', -24 + 2 * cut, 4 * cut, 0); P.rot('chest', -18, 3 * cut, 0); P.rot('neck', 10, 0, 0); P.rot('head', -24, 0, 0);
      // the knife edge-first along the line where hide meets fat, the left hand peeling the hide back toward him
      fist(P, r, 'r', V((0.05 + 0.04 * cut) * k, (0.34 + 0.03 * cut) * k, -(0.5 + 0.03 * cut) * k), V(-0.3, 0.2, -1), V(-1, -0.4, 0.1), { elbow: [0.6, -0.6, 0.6] });
      openHand(P, 'l', V((-0.17 - 0.02 * pull) * k, (0.36 + 0.05 * pull) * k, -(0.46 - 0.06 * pull) * k), V(1, 0.3, -0.2), V(0.1, -0.5, -1), { curl: 64, icurl: 58, thumb: 38, elbow: [0.6, -0.6, 0.6] });
    },
  },
  wipe: {
    frames: 24, loop: true, rate: 0.25, grip: 'palm', hand: 'r',
    fn(P, r, ph) {
      const d = r.dims, k = d.H / 1.67;
      const w = ph * TAU, c = cos(w), s = sin(w);
      stance(P, r, { lean: -24 - 2 * s, chest: -12, pp: -8, cy: -5 * c, neck: 8, head: -6, lz: 0.08 * k, rz: -0.12 * k, px: 0.02 * c * k });
      // broad rounds of the right palm on the wall (palm forward, fingers up, thumb in), pressed into the cloth
      openHand(P, 'r', V((0.12 + 0.2 * c) * k, (1.08 + 0.13 * s) * k, -0.72 * k), V(-1, 0, 0.08 * c), V(0.12 * s, 1, 0.05), { curl: 10, icurl: 6, thumb: 8, elbow: [0.7, -0.7, 0.4] });
      openHand(P, 'l', V(-0.24 * k, 1.16 * k, -0.71 * k), V(1, 0, 0), V(-0.15, 1, 0.05), { curl: 14, icurl: 8, thumb: 10, elbow: [-0.2, -0.8, 0.4] });
      breathe(P, ph, 1.3);
    },
  },
};
Object.assign(SERVICE_CLIPS, BULL_CLIPS);
Object.assign(HUMAN_CLIPS, BULL_CLIPS);

// name aliases for the sim's convenience
export const CLIP_ALIASES = {
  stand_still: 'stand', prostration: 'prostrate', kneel_down: 'kneel', lot: 'circle_lot', sleeping: 'sleep',
  kabbalah: 'receive', tenufah: 'wave', hefshet: 'flay', carry_limb: 'carry_limbs', led: 'walk_led', bind: 'bound',
  sit_ground: 'sit_floor', crier: 'call', muchni: 'windlass', sanctify: 'kiddush', nesech: 'pour_low',
  signal: 'wave_sudar', dress_lamp: 'tend_lamp', light_lamp: 'tend_lamp', immerse: 'bathe', tevilah: 'bathe',
  muchni_raise: 'windlass_raise', carry_wood: 'carry_log', carry_wood_walk: 'carry_log_walk',
  achilah: 'eat', lash: 'knead', galgal: 'crank', tenufah_under: 'wave_under', wave_beneath: 'wave_under',
};
// service clips baked for every human rig (the rest only for the men's rigs that serve — SERVICE_RIGS)
export const SERVICE_RIGS = new Set(['man', 'elder']);
// ------------------------------------------------------------------------------------------- the altar's wood and ash
// carry_load(_walk): four billets on the left shoulder, the left palm up under their front end; the prop in his left hand
//   (firewood_4 … firewood_1), so that his right is free.
// lay_wood, lay_wood_x: the right hand goes up to the load, closes on the uppermost billet (WOOD.take), draws it off
//   forward past his face and down before him, and lets it go (WOOD.go) — lying the way he faces, or across him (_x).
// scoop_shovel, hold_shovel(_walk), cast_shovel: ash on the magrefah's blade (Tamid 2:2): pushed under it, carried level
//   and cast up on the heap (SHOVEL.take, .go).
export const WOOD = { take: 0.27, go: 0.6 };
/** where his palms are under a load before him (m, for a man of 1.67) */
export const LOAD = { take: 0.42, hold: [0.2, 0.86, -0.42] };
export const SHOVEL = { take: 0.46, go: 0.5 };
function loadArm(P, r) {                               // logArm's mirror, wider: the load stands out from the neck
  const k = r.dims.H / 1.67, I = r.index, cw = P.world(I.clav_l);
  const a = V(-r.dims.shX * 0.86, r.rest[I.uarm_l].y + 0.072 * k, 0.03 * k).sub(r.rest[I.clav_l]).applyQuaternion(cw.q).add(cw.p);
  openHand(P, 'l', a.clone().add(V(-0.05 * k, -0.045 * k, -0.24 * k)), V(0.9, 0.15, -0.35), V(0.1, 0.5, -0.85), { curl: 40, icurl: 34, thumb: 30, elbow: [0.35, -1, -0.3] });
  return a;
}
const LOAD_LEAN = { cr: 3, hr: 6, hy: 4 };
function layWood(P, r, ph, across) {
  const k = r.dims.H / 1.67, e = smooth(WOOD.take + 0.04, WOOD.go - 0.03, ph) * (1 - smooth(WOOD.go + 0.08, 0.98, ph));
  stance(P, r, { ...LOAD_LEAN, dy: -0.05 * k * e, pz: 0.05 * k * e, pp: -5 * e, lean: -15 * e, chest: -8 * e, cy: 5 * (1 - e), head: -7 * e, neck: -3 * e, lz: -0.14 * e * k, rz: 0.06 * e * k });
  const a = loadArm(P, r);
  const keys = [                                       // [phase, centre of the fist, thumb, fingers, curl]
    [0, V(0.2 * k, 0.86 * k, -0.12 * k), V(-0.35, 0.15, -1), V(-0.1, -1, -0.15), 36],
    [WOOD.take - 0.07, a.clone().add(V(0.05, 0.27, -0.24).multiplyScalar(k)), V(0, 0.1, 1), V(-1, 0.25, 0), 14],
    [WOOD.take, a.clone().add(V(-0.01, 0.225, -0.21).multiplyScalar(k)), V(0, 0.05, 1), V(-1, -0.1, 0), 46],
    [WOOD.take + 0.1, a.clone().add(V(0.06, 0.21, -0.5).multiplyScalar(k)), V(0.05, 0.0, 1), V(-1, -0.1, 0), 50],
    [WOOD.go - 0.04, V(0.04 * k, 0.99 * k, -0.68 * k), across ? V(-1, 0.05, 0.1) : V(0, 0.12, 1), across ? V(0, -0.2, -1) : V(-1, -0.15, 0), 46],
    [WOOD.go + 0.06, V(0.05 * k, 1.0 * k, -0.72 * k), across ? V(-1, 0.05, 0.1) : V(0, 0.12, 1), across ? V(0, 0.1, -1) : V(-1, 0.1, 0), 10],
    [1, V(0.2 * k, 0.86 * k, -0.12 * k), V(-0.35, 0.15, -1), V(-0.1, -1, -0.15), 36],
  ];
  let i = 0;
  while (i < keys.length - 2 && ph >= keys[i + 1][0]) i++;
  const [p0, c0, t0, f0, q0] = keys[i], [p1, c1, t1, f1, q1] = keys[i + 1], u = smooth(p0, p1, ph);
  // (round the face, not through it: what comes off the shoulder goes out before it comes down)
  const c = c0.clone().lerp(c1, u);
  fist(P, r, 'r', c, t0.clone().lerp(t1, u), f0.clone().lerp(f1, u), { curl: lerp(q0, q1, u), icurl: lerp(q0, q1, u) * 0.9, thumb: 22, elbow: [0.75, -0.8, 0.2] });
}
/** the shovel's shaft: the right fist at its end `c`, the left 0.35 on; pitch: degrees below the level */
function shovelArms(P, r, c, pitch, x = -0.25) {
  const k = r.dims.H / 1.67, a = (pitch * Math.PI) / 180, ax = V(x, -sin(a), -cos(a)).normalize();
  fist(P, r, 'r', c, ax.clone().negate(), V(-1, 0, 0), { elbow: [0.6, -1, 0.5] });
  fist(P, r, 'l', c.clone().addScaledVector(ax, 0.35 * k), ax.clone().negate(), V(1, 0.15, 0), { elbow: [0.6, -1, 0.3] });
}
Object.assign(SERVICE_CLIPS, {
  carry_load: { frames: 16, loop: true, rate: 0.2, grip: 'shoulder', hand: 'l', fn(P, r, ph) { stance(P, r, LOAD_LEAN); armHang(P, 'r'); loadArm(P, r); breathe(P, ph); } },
  carry_load_walk: { frames: 32, loop: true, stride: 'stride', grip: 'shoulder', hand: 'l', fn(P, r, ph) { walkBody(P, r, ph); P.add('head', 0, 4, 6); loadArm(P, r); } },
  // a load off the pile by the ramp, its layer 0 … 3 (30 cm each): both palms go in under it (LOAD.take), and up before him
  ...Object.fromEntries([0, 1, 2, 3].map((q) => [`take_load_${q}`, {
    frames: 32, loop: false, rate: 1 / 2, grip: 'palm', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, y = [0.04, 0.2, 0.5, 0.9][q], low = (0.95 - y) / 0.89, e = smooth(0, LOAD.take - 0.04, ph) * (1 - smooth(LOAD.take + 0.06, 1, ph));
      stance(P, r, { noLegs: true, dy: -0.52 * low * low * k * e, pz: 0.19 * low * k * e, pp: (-8 - 26 * low) * e, lean: -9 - (1 + 20 * low) * e, chest: -4 - 14 * low * e, head: -6, neck: 6 * low * e });
      for (const [s, sg] of [['r', 1], ['l', -1]]) { const w = r.dims.hipX * 1.02 + 0.012; P.leg(s, V(sg * (w + 0.05 * e * low * k), r.dims.ankleY, -0.03 * e * k), { yaw: 7, knee: [sg * (0.2 + 0.35 * low) * e, 0.3 * e, -1] }); }
      const u = e, before = 1 - smooth(LOAD.take - 0.02, LOAD.take + 0.02, ph);          // (the hands come to it empty, from his sides)
      for (const [s, sg] of [['r', 1], ['l', -1]]) {
        const from = V(sg * lerp(LOAD.hold[0], 0.24, before) * k, lerp(LOAD.hold[1], 0.84, before) * k, lerp(LOAD.hold[2], -0.12, before) * k);
        openHand(P, s, from.lerp(V(sg * LOAD.hold[0] * k, y * k, (LOAD.hold[2] - 0.06) * k), u), V(sg * 0.98, 0.1, 0.1), V(0, lerp(0.05, -0.12, u), -1), { curl: 22, icurl: 18, thumb: 24, elbow: [sg * 0.5, -1, 0.5] });
      }
    },
  }])),
  // from both his hands up on the left shoulder: the right on the load, the left under its fore end
  shoulder_load: {
    frames: 32, loop: false, rate: 1 / 1.5, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, u = smooth(0.12, 0.86, ph), up = smooth(0.05, 0.66, ph), e = 1 - u;
      stance(P, r, { cr: 3 * u, hr: 6 * u, hy: 4 * u - 10 * sin(Math.PI * u), dy: -0.05 * k * sin(Math.PI * Math.min(1, ph * 1.6)), lean: -9 * e, chest: -4 * e, cy: 8 * sin(Math.PI * u), head: -6 * e, lz: -0.1 * k, rz: 0.05 * k });
      const a = loadArm(P, r), th = u * Math.PI / 2, out = 0.12 * sin(Math.PI * u);
      const c = V(lerp(0, a.x - 0.2 * k, u), lerp(1.17 * k, a.y + 0.225 * k, up), lerp(-0.52 * k, a.z - 0.05 * k, u) - out * k);
      fist(P, r, 'r', c, V(-cos(th), 0.03, sin(th)), V(-sin(th) * 0.6, -0.35, -cos(th) * 0.8 - 0.1), { curl: 30, icurl: 26, thumb: 20, elbow: [0.75, -0.7, 0.2] });
      const w0 = V(-0.2 * k, 0.86 * k, -0.42 * k), l0 = a.clone().add(V(-0.05 * k, -0.045 * k, -0.24 * k));
      openHand(P, 'l', w0.lerp(l0, u), V(0.9, 0.15, -0.35 * u), V(0.1 * u, 0.5, -0.85), { curl: 40, icurl: 34, thumb: 30, elbow: [0.35 * u - 0.5 * e, -1, -0.3 * u] });
    },
  },
  lay_wood: { frames: 48, loop: false, rate: 1 / 2.1, grip: 'fist', hand: 'r', grip2: 'shoulder', fn(P, r, ph) { layWood(P, r, ph, false); } },
  lay_wood_x: { frames: 48, loop: false, rate: 1 / 2.1, grip: 'fist', hand: 'r', grip2: 'shoulder', fn(P, r, ph) { layWood(P, r, ph, true); } },
  hold_shovel: { frames: 16, loop: true, rate: 0.2, grip: 'fist', hand: 'r', fn(P, r, ph) { const k = r.dims.H / 1.67; stance(P, r, { lean: -3, cy: 9, hy: -5 }); shovelArms(P, r, V(0.15 * k, 1.05 * k, 0.04 * k), 30); breathe(P, ph); } },
  hold_shovel_walk: { frames: 32, loop: true, stride: 'stride', grip: 'fist', hand: 'r', fn(P, r, ph) { const k = r.dims.H / 1.67; walkBody(P, r, ph, { noArms: true }); P.add('chest', -2, 7, 0); shovelArms(P, r, V(0.15 * k, (1.05 + 0.006 * cos(2 * TAU * ph)) * k, 0.04 * k), 30); } },
  scoop_shovel: {
    frames: 40, loop: false, rate: 1 / 2.4, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, e = smooth(0, 0.26, ph) * (1 - smooth(0.52, 0.94, ph)), f = smooth(0.26, 0.46, ph) * (1 - smooth(0.5, 0.86, ph));
      stance(P, r, { noLegs: true, dy: -0.2 * k * e, pz: (0.13 * e - 0.1 * f) * k, pp: -18 * e, lean: -3 - 17 * e, chest: -11 * e, cy: 9 + 7 * e, head: -4 * e, neck: 8 * e });
      for (const [s, sg] of [['r', 1], ['l', -1]]) { const w = r.dims.hipX * 1.02 + 0.012; P.leg(s, V(sg * (w + 0.03 * e * k), r.dims.ankleY, (s === 'l' ? -0.2 : 0.14) * e * k), { yaw: 7, knee: [sg * 0.25, 0.2 * e, -1] }); }
      shovelArms(P, r, V(0.15 * k, (1.05 - 0.31 * e) * k, (0.04 - 0.07 * e - 0.2 * f) * k), 30 + 1.5 * e);
    },
  },
  cast_shovel: {
    frames: 32, loop: false, rate: 1 / 1.7, grip: 'fist', hand: 'r',
    fn(P, r, ph) {
      const k = r.dims.H / 1.67, b = smooth(0, 0.22, ph) * (1 - smooth(0.24, 0.4, ph)), u = smooth(0.24, 0.52, ph) * (1 - smooth(0.66, 1, ph));
      stance(P, r, { dy: (-0.05 * b + 0.01 * u) * k, pz: (0.05 * b - 0.05 * u) * k, lean: -3 - 3 * b - 5 * u, chest: -4 * u, cy: 9 + 4 * b - 4 * u, head: -4 * u, lz: -0.16 * u * k, rz: 0.06 * u * k });
      shovelArms(P, r, V(0.15 * k, (1.05 - 0.06 * b + 0.08 * u) * k, (0.04 + 0.08 * b - 0.24 * u) * k), 30 + 6 * b - 36 * u);
    },
  },
});
Object.assign(SERVICE_CLIPS, slaughterClips({ keyKneel, fist, openHand }));
Object.assign(HUMAN_CLIPS, SERVICE_CLIPS);
/** the middle of what he lets go, at that moment (m, in the frame of a man of 1.67: before him, to his right, up) */
export const WOOD_GO = { lay_wood: [0.42, 0.06, 1.0], lay_wood_x: [0.62, -0.1, 0.97] };
export const SHOVEL_GO = [1.5, -0.18, 1.33];
/** … and of a load as he takes it up from its layer */
export const LOAD_AT = 0.54;

export const SERVICE_ANY = new Set(['sit_floor', 'warm', 'eat', 'reach_down', 'reach_table', 'give', 'change_hands']);
// … and for one rig besides: the women's coins at the chests, the cages of birds the mothers bring
export const SERVICE_ALSO = { woman: new Set(['hold_palm', 'hold_palm_walk', 'drop_coins', 'reach_down_10', 'reach_down_cage', 'change_hands']) };
export { handQ, fist };
/** what festival-clips.js builds its poses from */
export const CLIP_KIT = { bladeL: (P, r) => HOLD_ARMS.hold_blade(P, r, 'l', -1, 0), stance, armHang, fist, openHand, walkBody, breathe, glance, keyKneel, palmUp, feetCycle, keySitFloor, keySit, kneadAt };
