// The feet of a man who turns or shifts where he stands (docs/decisions/actions-real.md).
//
// The clips move the feet only in a walk along the way he faces. Turning on the spot, a side step, a step back or the
// first pace of a walk begun while he still faces elsewhere would slide them over the floor. Here each foot of such a man
// stays where it stood in the world until his body has moved on from it, then steps to its new place while the other
// bears him; and a walk's phase follows the ground he covers (stridePhase). The legs reach the feet by the clips' own two-bone solution, everything above the hips is the pose's. It
// works on whatever moves the figure (every script, crowd-free), engages only while he moves so, costs two number
// compares a figure otherwise, and writes a scratch frame of the animation atlas like a cross-fade.
import { Vector3, Quaternion } from 'three';
import { PoseBuilder } from './pose.js';
import { clothCage } from './cloth.js';
import { smooth } from './util.js';

export const isRun = (clip) => (clip.base || clip.name).startsWith('run');
const JUMP = 0.6;            // m in one frame: a jump of the clock, not a step
const wrapPi = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
const _v = new Vector3(), _t = new Vector3(), _q = new Quaternion(), _k = new Vector3();
const BONES = ['thigh', 'shin', 'foot', 'toe'];
const _pb = new Map();
const builder = (rig) => { const k = rig.key || rig.type; let P = _pb.get(k); if (!P || P.rig !== rig) _pb.set(k, (P = new PoseBuilder(rig))); return P; };
const yawOf = (q) => { _k.set(0, 0, -1).applyQuaternion(q); return Math.atan2(-_k.x, -_k.z); };

// (where he is drawn: a man who gives way stands a little aside of his script's place — giveway.js)
const _pl = new Vector3();
const placeOf = (a) => { _pl.copy(a.object3D.position); _pl.x += a.gx || 0; _pl.z += a.gz || 0; return _pl; };
const foot = () => ({ x: 0, z: 0, yaw: 0, sx: 0, sz: 0, syaw: 0, k: -1, y0: 0, lx: 0, lz: 0, lyaw: 0, T: 0.4 });

/**
 * A walk's phase from the way he has really come: whatever moves him (a file closing up, a lane left or joined, a corner
 * cut), his legs answer for the ground he covers and the bearing foot stays put. phase: the script's own (kept after a
 * jump and wherever it already fits); S: the stride at his size, m. Call before watchFeet.
 */
export function stridePhase(a, clip, phase, S, dt) {
  const w = a._fw;
  if (!w) return phase;
  const p = placeOf(a), yaw = a.object3D.rotation.y, dx = p.x - w.x, dz = p.z - w.z, d = Math.hypot(dx, dz);
  if (w.clip !== clip || dt <= 0 || d > JUMP || d > (isRun(clip) ? 4.5 : 2.6) * dt + 0.02) { w.clip = clip; w.sp = phase; w.dp = 0; return phase; }
  w.dp += (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / S - (phase - w.sp - Math.round(phase - w.sp));
  w.sp = phase;
  if (Math.abs(w.dp) < 1e-3) return phase;
  const q = phase + w.dp;
  return q - Math.floor(q);
}

/**
 * Follow one figure this frame. a: the actor; loco: its clip walks; returns true while the feet need placing (then call
 * placeFeet with the pose). dt: real seconds.
 */
export function watchFeet(a, loco, run, dt) {
  const o = a.object3D, p = placeOf(a), yaw = o.rotation.y;
  let w = a._fw;
  if (!w) { a._fw = w = { x: p.x, y: p.y, z: p.z, yaw, on: false, still: 0, w: 1, vx: 0, vz: 0, r: 0, L: foot(), R: foot(), px: p.x, pz: p.z, pyaw: yaw, fresh: false, clip: null, sp: 0, dp: 0, loco, run, halt: 0 }; return false; }
  const dx = p.x - w.x, dz = p.z - w.z, dyaw = wrapPi(yaw - w.yaw);
  w.px = w.x; w.pz = w.z; w.pyaw = w.yaw;
  w.x = p.x; w.z = p.z; w.yaw = yaw;
  // he comes to a halt out of a walk: he closes his stride with a step, his feet are not drawn together under him
  if (w.loco && !loco && !w.run && a.fade > 0.5 && dt > 0) { w.halt = 0.45; if (!w.on) { w.on = true; w.fresh = true; w.w = 1; w.still = 0; } } else if (w.halt > 0) w.halt = loco ? 0 : w.halt - dt;
  w.loco = loco; w.run = run;
  if (dx === 0 && dz === 0 && dyaw === 0 && !w.on) return false;
  const d = Math.hypot(dx, dz);
  if (run || dt <= 0 || d > JUMP || d > 2.6 * dt + 0.02 || Math.abs(p.y - w.y) > 0.5) { w.on = false; w.y = p.y; return false; }
  w.y = p.y;
  const s = Math.min(1, dt / 0.08);
  w.vx += (dx / dt - w.vx) * s; w.vz += (dz / dt - w.vz) * s; w.r += (dyaw / dt - w.r) * s;
  const v = Math.hypot(w.vx, w.vz);
  let off;
  if (loco) {
    // across or against the way he faces (a walk's own feet carry him along it)
    const along = (-Math.sin(yaw) * w.vx - Math.cos(yaw) * w.vz);
    off = (v > 0.08 && along < 0.86 * v) || Math.abs(w.r) > (w.on ? 0.9 : 1.5);    // (or round a corner sharper than a walk bends)
  } else off = v > 0.015 || Math.abs(w.r) > 0.12;
  if (!w.on) {
    if (!off) return false;
    w.on = true; w.fresh = true; w.w = 1; w.still = 0;
  }
  w.still = off ? 0 : w.still + dt;
  return true;
}

/** the feet placed: P.lp = the pose's local bones on entry (a PoseBuilder of the rig from poseFor), changed in place */
export function poseFor(rig) { return builder(rig); }
export function placeFeet(a, P, rig, loco, dt) {
  const w = a._fw, d = rig.dims, sc = a.scale || 1, ankle = d.ankleY, I = rig.index;
  const c = Math.cos(w.yaw), s = Math.sin(w.yaw), pc = Math.cos(w.pyaw), ps = Math.sin(w.pyaw);
  // where the pose has its feet (model space); none of this for a man whose feet are off the floor (kneeling, seated)
  for (const [F, b, sg] of [[w.L, I.foot_l, -1], [w.R, I.foot_r, 1]]) {
    const at = P.world(b);
    _v.copy(at.p || P._wp[b]);
    const fy = yawOf(at.q || P._wq[b]);
    if (!loco && _v.y > ankle + 0.06 && !(w.halt > 0)) { w.on = false; return false; }
    if (w.fresh) { // planted where the last frame drew it
      F.x = w.px + (pc * _v.x + ps * _v.z) * sc; F.z = w.pz + (-ps * _v.x + pc * _v.z) * sc; F.yaw = w.pyaw + fy; F.k = -1;
      if (loco || w.halt > 0) { F.x = w.x + (c * _v.x + s * _v.z) * sc; F.z = w.z + (-s * _v.x + c * _v.z) * sc; F.yaw = w.yaw + fy; }   // (in mid-walk: where this frame's stride has it)
      F.y0 = Math.max(0, _v.y - ankle);
    }
    if (loco) { F.lx = sg * d.hipX * 0.92; F.lz = -0.03; F.lyaw = -sg * 0.09; } else { F.lx = _v.x; F.lz = _v.z; F.lyaw = fy; }
  }
  // (a man taken in mid-stride: the foot in the air goes on to its place, it does not stop there)
  if (w.fresh && (loco || w.halt > 0) && Math.abs(w.L.y0 - w.R.y0) > 0.015) { const F = w.L.y0 > w.R.y0 ? w.L : w.R; F.sx = F.x; F.sz = F.z; F.syaw = F.yaw; F.k = 0; F.T = 0.24; }
  w.fresh = false;
  const v = Math.hypot(w.vx, w.vz);
  const T = Math.max(0.19, Math.min(0.42, 0.42 - 0.17 * v)), lead = Math.min(0.32, v * T * 0.75), lr = Math.max(-0.5, Math.min(0.5, w.r * T * 0.75));
  let worst = null, werr = 0, busy = false;
  for (const F of [w.L, w.R]) {
    const y2 = w.yaw + (F.k >= 0 || v > 0 || w.r ? lr : 0), c2 = Math.cos(y2), s2 = Math.sin(y2);
    F.tx = w.x + (c2 * F.lx + s2 * F.lz) * sc + (v > 1e-3 ? (w.vx / v) * lead : 0);
    F.tz = w.z + (-s2 * F.lx + c2 * F.lz) * sc + (v > 1e-3 ? (w.vz / v) * lead : 0);
    F.tyaw = y2 + F.lyaw;
    if (F.k >= 0) {
      F.k += dt / Math.min(F.T, T);   // (a man setting off quickens his step)
      if (F.k >= 1) { F.y0 = 0; F.x = F.tx; F.z = F.tz; F.yaw = F.tyaw; F.k = -1; } else busy = true;
    } else {
      const e = Math.hypot(F.tx - F.x, F.tz - F.z) + Math.abs(wrapPi(F.tyaw - F.yaw)) * 0.3;
      if (e > werr) { werr = e; worst = F; }
    }
  }
  if (!busy && worst && werr > (w.still > 0.05 ? 0.012 : 0.075)) { worst.sx = worst.x; worst.sz = worst.z; worst.syaw = worst.yaw; worst.k = 0; worst.T = T; busy = true; }
  if (!busy && w.still > 0.05) { w.w -= dt / 0.22; if (w.w <= 0) { w.on = false; return false; } } else if (w.still === 0) w.w = 1;
  if (loco && w.still > 0.12) { w.w = Math.min(w.w, 1 - (w.still - 0.12) / 0.22); if (w.w <= 0) { w.on = false; return false; } }
  // the body over the bearing foot, a little lower as it is borne on one
  const base = w.w < 1 ? BONES.flatMap((n) => ['l', 'r'].map((q) => { const i = I[`${n}_${q}`] * 4; return [i, P.lp.q[i], P.lp.q[i + 1], P.lp.q[i + 2], P.lp.q[i + 3]]; })) : null;
  const sw = w.L.k >= 0 ? w.L.k : w.R.k >= 0 ? w.R.k : -1, up = sw >= 0 ? Math.sin(Math.PI * sw) : 0;
  const pi = I.pelvis * 3;
  P.lp.t[pi] += (w.L.k >= 0 ? 1 : -1) * 0.012 * up * w.w;
  P.lp.t[pi + 1] -= 0.008 * up * w.w;
  P.touch?.();
  for (const [F, side] of [[w.L, 'l'], [w.R, 'r']]) {
    let x = F.x, z = F.z, y = 0, fy = F.yaw, pitch = 0;
    if (F.k >= 0) {
      const e = smooth(0, 1, F.k);
      x = F.sx + (F.tx - F.sx) * e; z = F.sz + (F.tz - F.sz) * e; fy = F.syaw + wrapPi(F.tyaw - F.syaw) * e;
      y = Math.max(0.055 * Math.sin(Math.PI * F.k), (F.y0 || 0) * (1 - F.k)); pitch = -14 * Math.sin(Math.PI * Math.min(1, F.k * 1.6)) * (1 - F.k);
    }
    const rx = (x - w.x) / sc, rz = (z - w.z) / sc;
    _t.set(c * rx - s * rz, ankle + y, s * rx + c * rz);
    // (never beyond the leg: the foot is dragged on rather than the hip pulled down)
    P.leg(side, _t, { yaw: (wrapPi(fy - w.yaw) * 180 / Math.PI) * (side === 'l' ? -1 : 1), pitch, toe: pitch ? -pitch * 0.6 : 0 });
  }
  if (base) for (const [i, x, y, z, ww] of base) {
    _q.set(x, y, z, ww);
    const q2 = new Quaternion(P.lp.q[i], P.lp.q[i + 1], P.lp.q[i + 2], P.lp.q[i + 3]);
    _q.slerp(q2, Math.max(0, w.w));
    P.lp.q[i] = _q.x; P.lp.q[i + 1] = _q.y; P.lp.q[i + 2] = _q.z; P.lp.q[i + 3] = _q.w;
  }
  clothCage(P, rig);
  return true;
}
