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
const _v = new Vector3(), _t = new Vector3(), _q = new Quaternion(), _k = new Vector3(), _yq = new Quaternion(), _b = new Vector3(), _up = new Vector3(0, 1, 0);
const BONES = ['thigh', 'shin', 'foot', 'toe'];
const _pb = new Map();
const builder = (rig) => { const k = rig.key || rig.type; let P = _pb.get(k); if (!P || P.rig !== rig) _pb.set(k, (P = new PoseBuilder(rig))); return P; };
const yawOf = (q) => { _k.set(0, 0, -1).applyQuaternion(q); return Math.atan2(-_k.x, -_k.z); };

// (where he is drawn: a man who gives way stands a little aside of his script's place — giveway.js)
const _pl = new Vector3();
const placeOf = (a) => { _pl.copy(a.object3D.position); _pl.x += a.gx || 0; _pl.z += a.gz || 0; return _pl; };
const foot = () => ({ x: 0, z: 0, yaw: 0, sx: 0, sz: 0, syaw: 0, k: -1, y0: 0, hx: 0, hz: 0, hy: 0, qz: NaN, wx: 0, wz: 0, wyaw: 0, bx: 0, bz: 0, cx: 0, cz: 0, cyaw: 0, fl: 0, lx: 0, lz: 0, lyaw: 0, T: 0.4 });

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
  const to = yaw + w.sk;               // (the way his legs swing: a little across, where he does)
  w.dp += (-Math.sin(to) * dx - Math.cos(to) * dz) / S - (phase - w.sp - Math.round(phase - w.sp));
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
  if (!w) { a._fw = w = { x: p.x, y: p.y, z: p.z, yaw, on: false, still: 0, w: 1, vx: 0, vz: 0, r: 0, L: foot(), R: foot(), px: p.x, pz: p.z, pyaw: yaw, fresh: false, clip: null, sp: 0, dp: 0, loco, run, halt: 0, sk: 0, held: false }; return false; }
  const dx = p.x - w.x, dz = p.z - w.z, dyaw = wrapPi(yaw - w.yaw);
  w.px = w.x; w.pz = w.z; w.pyaw = w.yaw;
  w.x = p.x; w.z = p.z; w.yaw = yaw;
  // he comes to a halt out of a walk: he closes his stride with a step, his feet are not drawn together under him
  if (w.loco && !loco && !w.run && a.fade > 0.5 && dt > 0) { w.halt = 0.45; if (!w.on) { w.on = true; w.fresh = true; w.w = 1; w.still = 0; } } else if (w.halt > 0) w.halt = loco ? 0 : w.halt - dt;
  w.loco = loco; w.run = run;
  if (dx === 0 && dz === 0 && dyaw === 0 && !w.on) return false;
  const d = Math.hypot(dx, dz);
  if (run || dt <= 0 || d > JUMP || d > 2.6 * dt + 0.02 || Math.abs(p.y - w.y) > 0.5) { w.on = false; w.held = false; w.sk = 0; w.y = p.y; return false; }
  w.y = p.y;
  const s = 1 - Math.exp(-dt / 0.06);
  w.vx += (dx / dt - w.vx) * s; w.vz += (dz / dt - w.vz) * s; w.r += (dyaw / dt - w.r) * s;
  const v = Math.hypot(w.vx, w.vz);
  let off;
  if (loco) {
    // the way he goes against the way he faces: up to some 40° his legs swing across with him; more, or round a corner
    // sharper than a walk bends, and he steps
    const across = v > 0.25 ? wrapPi(Math.atan2(-w.vx, -w.vz) - yaw) : 0;
    off = (v > 0.08 && Math.abs(across) > (w.on ? 0.5 : 0.7)) || Math.abs(w.r) > (w.on ? 1.4 : 2.6);
    if (w.on) w.sk = 0; else w.sk += (Math.max(-0.7, Math.min(0.7, across)) - w.sk) * (1 - Math.exp(-dt / 0.11));
    if (!w.on && !off) {
      const on = Math.abs(w.sk) > 0.04 || Math.abs(w.r) > 0.2;
      if (on && !w.held) { w.held = true; for (const F of [w.L, w.R]) { F.hx = F.hz = F.hy = F.fl = 0; F.qz = NaN; } }
      else if (w.held && !on && Math.abs(w.L.hx) + Math.abs(w.L.hz) + Math.abs(w.R.hx) + Math.abs(w.R.hz) + (Math.abs(w.L.hy) + Math.abs(w.R.hy)) * 0.1 + w.L.fl + w.R.fl < 0.006) w.held = false;
      return w.held;
    }
  } else { off = v > 0.015 || Math.abs(w.r) > 0.12; if (!off && !w.on) w.held = false; w.sk = 0; }
  if (!w.on) {
    if (!off) return false;
    w.on = true; w.fresh = true; w.w = 1; w.still = 0;
  } else if (loco) w.held = false;
  w.still = off ? 0 : w.still + dt;
  return true;
}

/** the feet placed: P.lp = the pose's local bones on entry (a PoseBuilder of the rig from poseFor), changed in place */
export function poseFor(rig) { return builder(rig); }
export function placeFeet(a, P, rig, loco, dt, phase = NaN) {
  if (a._fw.held && !a._fw.on) return holdFeet(a, P, rig, dt);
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
      if (w.held) { F.x = F.wx; F.z = F.wz; F.yaw = F.wyaw; }      // (out of a bend: where he had it)
      F.y0 = Math.max(0, _v.y - ankle);
    }
    F.cx = _v.x; F.cz = _v.z; F.cyaw = fy;
    if (loco) { F.lx = sg * d.hipX * 0.92; F.lz = -0.03; F.lyaw = -sg * 0.09; } else { F.lx = _v.x; F.lz = _v.z; F.lyaw = fy; }
  }
  // (a man taken in mid-stride: the foot in the air goes on to its place, it does not stop there)
  if (w.fresh && (loco || w.halt > 0) && Math.abs(w.L.y0 - w.R.y0) > 0.015) { const F = w.L.y0 > w.R.y0 ? w.L : w.R; F.sx = F.x; F.sz = F.z; F.syaw = F.yaw; F.k = 0; F.T = 0.24; }
  w.fresh = false; w.held = false;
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
      if (loco && phase === phase && F.k < 1) {
        // the walk's own beat falls in with his steps: his foot comes down as the walk sets it down (clips.js feetCycle:
        // the right at 0, the left at a half), so arms go against legs, and he can walk on from it
        const left = (1 - F.k) * Math.min(F.T, T), e = (F === w.R ? 0 : 0.5) - phase - (v * left) / (rig.dims.stride * sc);
        w.dp += (e - Math.round(e)) * Math.min(1, dt / Math.max(left, dt));
      }
      if (F.k >= 1) { F.y0 = 0; F.x = F.tx; F.z = F.tz; F.yaw = F.tyaw; F.k = -1; } else busy = true;
    } else {
      const e = Math.hypot(F.tx - F.x, F.tz - F.z) + Math.abs(wrapPi(F.tyaw - F.yaw)) * 0.3;
      if (e > werr) { werr = e; worst = F; }
    }
  }
  // he goes straight on again: with a foot just down, its walk takes over, each foot from where it is
  if (loco && !busy && w.still > 0.05 && v > 0.25) {
    let far = 0;
    for (const F of [w.L, w.R]) {
      F.hx = F.x - (w.x + (c * F.cx + s * F.cz) * sc); F.hz = F.z - (w.z + (-s * F.cx + c * F.cz) * sc); F.hy = wrapPi(F.yaw - w.yaw - F.cyaw);
      far = Math.max(far, Math.hypot(F.hx, F.hz));
    }
    if (far < 0.24) { for (const F of [w.L, w.R]) { F.qz = NaN; F.fl = 1; F.wx = F.x; F.wz = F.z; } w.on = false; w.held = true; w.sk = 0; return holdFeet(a, P, rig, dt); }
  }
  if (!busy && worst && werr > (w.still > 0.05 && !loco ? 0.012 : 0.075)) { worst.sx = worst.x; worst.sz = worst.z; worst.syaw = worst.yaw; worst.k = 0; worst.T = T; busy = true; }
  if (!busy && !loco && w.still > 0.05) { w.w -= dt / 0.22; if (w.w <= 0) { w.on = false; return false; } } else if (w.still === 0) w.w = 1;
  if (loco && w.still > 0.7) { w.w = Math.min(w.w, 1 - (w.still - 0.7) / 0.22); if (w.w <= 0) { w.on = false; return false; } }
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

/**
 * A man who walks round a bend, or a little across the way he faces: the walk's own legs, swung the way he goes; and the
 * foot that bears him keeps its place and its bearing on the floor while his body turns over it, until he lifts it.
 */
function holdFeet(a, P, rig, dt) {
  const w = a._fw, I = rig.index, sc = a.scale || 1, c = Math.cos(w.yaw), s = Math.sin(w.yaw), k = Math.exp(-dt / 0.09);
  const dyaw = wrapPi(w.yaw - w.pyaw), csk = Math.cos(w.sk), ssk = Math.sin(w.sk);
  for (const [F, side] of [[w.L, 'l'], [w.R, 'r']]) {
    const fi = I[`foot_${side}`], to = I[`toe_${side}`], ti = to * 4, at = P.world(fi);
    _v.copy(at.p || P._wp[fi]); _q.copy(at.q || P._wq[fi]);
    const bt = P.world(to); _k.copy(bt.p || P._wp[to]); _k.sub(_v);
    // the ankle, and the ball of the foot from it, swung the way he goes
    const x = _v.x + ssk * _v.z, z = csk * _v.z, hy = F.hy - dyaw;
    const turn = (yy) => { const cy = Math.cos(w.yaw + yy), sy = Math.sin(w.yaw + yy); _b.set(cy * _k.x + sy * _k.z, 0, -sy * _k.x + cy * _k.z); };
    const ax = w.x + (c * x + s * z) * sc, az = w.z + (-s * x + c * z) * sc;
    if (F.qz !== F.qz && F.fl === 0) { // taken up in this frame's turn: where it stood before it
      const pc = Math.cos(w.pyaw), ps = Math.sin(w.pyaw), z0 = z - Math.hypot(w.x - w.px, w.z - w.pz) / sc;
      F.wx = w.px + (pc * x + ps * z0) * sc; F.wz = w.pz + (-ps * x + pc * z0) * sc; F.qz = _v.z - 1e-3;
      F.bx = pc * _k.x + ps * _k.z; F.bz = -ps * _k.x + pc * _k.z;
    }
    if (F.qz === F.qz) {
      if (_v.z > F.qz + 1e-5) {       // (a bearing foot goes back under him as he goes on)
        // his heel or the ball of his foot keeps its place, whichever moves less
        F.hy = Math.max(-0.6, Math.min(0.6, hy)); turn(F.hy + w.sk * 0.5);
        const ex = ax + F.hx - F.wx, ez = az + F.hz - F.wz, bx = ex + (_b.x - F.bx) * sc, bz = ez + (_b.z - F.bz) * sc;
        if (Math.hypot(bx, bz) < Math.hypot(ex, ez)) { F.hx -= bx; F.hz -= bz; } else { F.hx -= ex; F.hz -= ez; }
        const l = Math.hypot(F.hx, F.hz); if (l > 0.25) { F.hx *= 0.25 / l; F.hz *= 0.25 / l; }
      } else { F.hx *= k; F.hz *= k; F.hy *= k; turn(F.hy + w.sk * 0.5); }
    } else turn(w.sk * 0.5);
    F.qz = _v.z; F.bx = _b.x; F.bz = _b.z;
    F.wx = ax + F.hx; F.wz = az + F.hz; F.wyaw = w.yaw + yawOf(_q) + F.hy;
    const t0 = P.lp.q[ti], t1 = P.lp.q[ti + 1], t2 = P.lp.q[ti + 2], t3 = P.lp.q[ti + 3];
    _t.set(x + (c * F.hx - s * F.hz) / sc, _v.y, z + (s * F.hx + c * F.hz) / sc);
    let fl = 0;
    if (F.fl > 0) { // (it lay flat: into the walk's own roll of the foot)
      F.fl = Math.max(0, F.fl - dt / 0.18); fl = smooth(0, 1, F.fl);
      _t.y += (rig.dims.ankleY - _t.y) * fl; _q.slerp(_yq.setFromAxisAngle(_up, yawOf(_q)), fl);
    }
    P.leg(side, _t, {});
    P.setWorldQ(fi, _q.premultiply(_yq.setFromAxisAngle(_up, F.hy + w.sk * 0.5)));
    _q.set(t0, t1, t2, t3).slerp(_yq.identity(), fl); P.lp.q[ti] = _q.x; P.lp.q[ti + 1] = _q.y; P.lp.q[ti + 2] = _q.z; P.lp.q[ti + 3] = _q.w;
  }
  P.touch?.();
  clothCage(P, rig);
  return true;
}
