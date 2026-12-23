// The poses of Sukkot (docs/decisions/festivals.md "Sukkot"). clips.js hands its helpers in; nothing here is baked unless a
// Sukkot scene asks for it (sukkot.js).
//   lulav_hold / lulav_walk / lulav_wave   the bound lulav in the right hand, the etrog in the left, each the way it grows
//               (Sukkah 37b; Rambam Lulav 7:6). lulav_wave: out, back, up and down, its tip shaken three times at each (7:9–10)
//   flask_hold / flask_walk   the golden flask before his chest, one hand at its neck and one under it
//   pour_high   "raise your hand" (Sukkah 4:9): the golden flask by its neck in the right hand and its base on the left,
//               lifted over the bowl and tipped, and kept there till it is empty (contents.js RELEASE.pour_high)
//   branch_hold / branch_walk / branch_set   a willow branch of eleven amot, upright in both fists; branch_set lifts its foot onto the altar's
//               base (one amah up) and lets go: it then stands where BRANCH says, as a free prop
//   dance_round  one way round the ring, knees high, the torch held up; dance_step, dance_leap, dance_clap: in his place
//               ("dancing, clapping hands and thighs, leaping": Rambam Lulav 8:13)
//   juggle      eight torches (Sukkah 53a), four to a hand: the hands' way is JUGGLE.hand(side, phase), the torches' JUGGLE.torch(i, t)
//   juggle_hold, juggle_walk   the same torches held, four in each fist (FAN)
//   kindle      a torch's head held into another man's flame
//   climb_jar / climb_torch   up a ladder by one hand, the oil jar on the right shoulder / a burning brand in the right hand
//   tip_jar, light_high   at its head: the jar tipped over the bowl's rim; the brand held to the wicks
//   twist_wick  a strip of worn linen rolled between the palms (Sukkah 5:3)
import { Vector3 } from 'three';
import { TAU, smooth, lerp } from './util.js';
import { FLASK_NECK } from './contents.js';

const V = (x, y, z) => new Vector3(x, y, z);
const sin = Math.sin, cos = Math.cos, D2R = Math.PI / 180;
const UP = V(0, 1, 0);
const fr = (x) => x - Math.floor(x);

/** the willow: m from its foot to the right fist and to the left; where its foot comes to stand before a man (scale 1), and at what
 *  height above his feet; how far the stem has leaned forward at a height */
export const BRANCH = { grip: 0.95, low: 0.77, ahead: 0.37, up: 0.48, carry: 0.2, lean: (y) => 0.1 * y };
/** ladders: how steep (forward for a rise), rung to rung, the rails' distance, the line of the rungs before him at his feet (m) */
export const LADDER = { slope: 0.13, rung: 0.3, wide: 0.42, z: -0.3, sec: 2.1 };
/** a climber's rise for one turn of the clip */
export const CLIMB = LADDER.rung * 2;
/** the moments of lay_wick: the wick lies, the strip is in his hand */
export const WICK = { lay: 0.3, take: 0.66 };

/** four burning torches in one fist, fanned: torch k's place in it, sideways (m), and its tilt (degrees) */
export const FAN = (k) => ({ x: (k - 1.5) * 0.017, z: k % 2 ? 0.012 : -0.012, tilt: -(k - 1.5) * 9 });
export const JUGGLE = (() => {
  const N = 8, tau = 0.5, dwell = 0.3, flight = (N / 2) * tau - dwell, g = 9.81;
  const y0 = 1.0, z0 = -0.27, inX = 0.12, outX = 0.49;   // thrown from near his middle, caught to the side ⚙
  const aR = 26, aC = 64;                                 // the brand's lean forward as it leaves and as it comes (degrees)
  /** the fist's centre at u (0 = the catch, dwell / tau = the throw, 1 = the next catch) */
  const path = (u) => {
    const d = dwell / tau, w = u < d ? u / d : (u - d) / (1 - d);
    if (u < d) { const e = w * w * (3 - 2 * w); return V(lerp(outX, inX, e), y0 - 0.17 * sin(Math.PI * w) + 0.03 * w, z0 + 0.03 * sin(Math.PI * w)); }
    const e = w * w * (3 - 2 * w);
    return V(lerp(inX, outX, e), y0 + 0.03 * (1 - w) + 0.05 * sin(Math.PI * w), z0 - 0.02 * sin(Math.PI * w));
  };
  const lean = (u) => { const w = Math.min(1, u / (dwell / tau)); return aC + (aR - aC) * w; };
  const off = { r: 0, l: 0.5 };
  return {
    N, tau, dwell, flight, sec: tau, g,
    hand(side, ph) { const u = fr(ph + off[side]), p = path(u); if (side === 'l') p.x = -p.x; return { p, lean: u < dwell / tau ? lean(u) : lerp(aR, aC, (u - dwell / tau) / (1 - dwell / tau)) }; },
    /** torch i (0 … N − 1) at t seconds: its grip's place in the figure's frame, its lean (degrees, 0 = upright, 90 = forward), held? */
    torch(i, t) {
      const side = i % 2 ? 'l' : 'r', k = i >> 1, n = N / 2;
      let u = t / tau + off[side] - k; u -= n * Math.floor(u / n);          // since its catch, in hand turns: a round has n
      const d = dwell / tau, sx = side === 'l' ? -1 : 1;
      if (u < d) { const p = path(u); p.x *= sx; return { p, a: lean(u), held: true }; }
      const s = (u - d) * tau, w = s / flight, a = path(d - 1e-9), b = path(0), vy = (b.y - a.y) / flight + 0.5 * g * flight;
      return { p: V(sx * lerp(a.x, b.x, w), a.y + vy * s - 0.5 * g * s * s, lerp(a.z, b.z, w)), a: lerp(aR, aC - 720, w), held: false };
    },
  };
})();

export function sukkotClips({ stance, armHang, fist, openHand, walkBody, breathe, glance, keyKneel, feetCycle, keySitFloor }) {
  const K = (r) => r.dims.H / 1.67;
  // ---------------------------------------------------------------- the four kinds
  const kinds = (P, r, f = 0, u = 0, tip = 0, side = 0) => {      // f forward, u up (m), tip: the shaken head of the lulav (degrees)
    const k = K(r), H = r.dims.H, a = tip * D2R;
    fist(P, r, 'r', V((0.115 + side) * k, H * 0.615 + u, -0.29 * k - f), V(sin(side ? a : 0), cos(a), -sin(a) - 0.05), V(-1, 0, -0.25), { curl: 78, icurl: 72, thumb: 44, elbow: [0.5, -1, 0.35] });
    fist(P, r, 'l', V((-0.065 + side) * k, H * 0.6 + u, -0.29 * k - f), V(-0.05, 1, -0.12), V(1, 0.05, -0.25), { curl: 58, icurl: 52, thumb: 30, elbow: [0.5, -1, 0.35] });
  };
  /** the flask before his chest: its neck in the right fist, its base on the left palm */
  const flaskArms = (P, r, u = 0) => {
    const k = K(r), c = V(0.03 * k, r.dims.H * 0.63 + u, -0.3 * k), f = V(1, 0, -0.35).normalize(), n = V(0, 1, 0);
    fist(P, r, 'r', c, n, V(-1, 0, 0), { curl: 80, icurl: 76, thumb: 34, elbow: [0.9, -0.7, 0.25] });
    openHand(P, 'l', V(c.x, c.y - FLASK_NECK, c.z).addScaledVector(f, -0.075).addScaledVector(n, -0.03), new Vector3().crossVectors(n, f), f, { curl: 16, icurl: 12, thumb: 18, spread: 4, elbow: [0.8, -0.8, 0.3] });
  };
  const branchArms = (P, r, foot, z, open = 0, away = 0) => {     // both fists on the stem whose foot is at height `foot`, z ahead
    const at = (y) => V(0.02, foot + y, -z - BRANCH.lean(y));
    const g = { curl: 74 - 56 * open, icurl: 70 - 54 * open, thumb: 42 - 30 * open };
    const hang = V(0.22, 0.86, -0.12);
    const a = at(BRANCH.grip).lerp(hang, away), b = at(BRANCH.low).lerp(V(-0.22, 0.86, -0.12), away);
    fist(P, r, 'r', a, V(0, 1, -away * 0.8), V(-1 + away, -away, -0.1), { ...g, elbow: [0.6, -1, 0.3] });
    fist(P, r, 'l', b, V(0, 1, -away * 0.8), V(1 - away, -away, -0.1), { ...g, elbow: [0.6, -1, 0.3] });
  };
  const UPRIGHT = 0.3;   // the stem's foot ahead of him while he carries it

  // ---------------------------------------------------------------- the dance
  const torchHigh = (P, r, w, y = 0.93, x = 0.27) => fist(P, r, 'r', V((x + 0.05 * w) * K(r), r.dims.H * y, -0.16 * K(r)), V(0.1 + 0.16 * w, 1, -0.1), V(-1, 0.1, -0.25), { elbow: [0.8, -1, 0.2] });
  const armOut = (P, r, w, y = 0.8) => openHand(P, 'l', V((-0.42 - 0.03 * w) * K(r), r.dims.H * y + 0.05 * w, -0.14 * K(r)), V(0.1, 0.5, -1), V(-0.7, 0.8, -0.1), { curl: 26, icurl: 18, thumb: 14, spread: 6, elbow: [0.7, -1, 0.3] });
  const juggleFists = (P, r, ph) => {
    for (const s of ['r', 'l']) {
      const h = JUGGLE.hand(s, ph), a = h.lean * D2R, sg = s === 'r' ? 1 : -1, u = fr(ph + (s === 'r' ? 0 : 0.5)), dw = JUGGLE.dwell / JUGGLE.tau;
      const open = smooth(dw - 0.04, dw + 0.06, u) * (1 - smooth(0.96, 1, u)) + (u < 0.03 ? 1 - u / 0.03 : 0) * 0.3;
      fist(P, r, s, h.p, V(0, cos(a), -sin(a)), V(-sg, 0, 0), { curl: 80 - 48 * open, icurl: 76 - 48 * open, thumb: 40 - 26 * open, elbow: [0.6, -1, 0.35] });
    }
  };
  /** on the spot: right and left foot in turn come up under him and down where they were; returns the lift (0..1) of each */
  const inPlace = (P, r, ph, o = {}) => {
    const k = K(r), d = r.dims, up = (o.up ?? 0.2) * k, x = d.hipX * 1.02 + 0.03;
    const a = Math.max(0, sin(ph * TAU)) ** 0.8, b = Math.max(0, -sin(ph * TAU)) ** 0.8;
    const sw = -sin(ph * TAU);                                    // his weight over the foot that stands
    const bob = Math.abs(sin(ph * TAU));
    stance(P, r, { px: 0.05 * k * sw * (o.sway ?? 1), dy: (-0.055 + 0.045 * bob) * k, pr: 3.5 * sw, sr: -4 * sw, cr: -2.5 * sw, lean: o.lean ?? -2, py: 5 * sw, cy: -7 * sw, head: o.head ?? 3, hy: 3 * sw, noLegs: true });
    P.leg('r', V(x, d.ankleY + up * a, -0.13 * k * a), { yaw: 9, pitch: -24 * a, toe: -8 * a, knee: [0.12, 0, -1] });
    P.leg('l', V(-x, d.ankleY + up * b, -0.13 * k * b), { yaw: 9, pitch: -24 * b, toe: -8 * b, knee: [-0.12, 0, -1] });
    return sw;
  };

  // ---------------------------------------------------------------- the ladders
  /** the climber's body, feet and left hand at ph: he rises CLIMB in a turn, so what he stands on sinks past him */
  const climbing = (P, r, ph, o = {}) => {
    const k = K(r), d = r.dims, R = LADDER.rung, still = o.still;
    const line = (y) => LADDER.z - LADDER.slope * y;
    stance(P, r, { lean: -9, chest: -4, neck: -2, head: 8, dy: -0.02 * k, pr: still ? 0 : 2 * sin(ph * TAU), noLegs: true });
    const foot = (s, off) => {
      const u = fr(ph + off), up = 0.4;                           // 0 … up: from rung to rung; then it stands
      let y, z = line(0) + 0.115;
      if (still) y = off ? R : 0;
      else if (u < up) { const e = smooth(0, up, u); y = 2 * R * e - CLIMB * u; z += 0.07 * sin(Math.PI * e); y += 0.05 * sin(Math.PI * Math.min(1, e * 1.1)) * (1 - e); } else y = 2 * R - CLIMB * u;
      z += line(y) - line(0);
      P.leg(s, V((s === 'r' ? 1 : -1) * 0.1 * k, y + d.ankleY + 0.018, z), { pitch: 4, yaw: 3, knee: [s === 'r' ? 0.25 : -0.25, 0.2, -1] });
    };
    foot('r', 0); foot('l', 0.5);
    // the left hand goes up two rungs at the turn's end, while both feet stand
    const move = 0.14, u = fr(ph + 0.06), top = 5 * R - CLIMB * (move - 0.06), e = smooth(0, move, u);
    const y = still ? 4 * R : u < move ? lerp(top - CLIMB * (1 - move), top, e) : top - CLIMB * (u - move);
    const z = line(y) + (still || u >= move ? 0 : 0.06 * sin(Math.PI * e));
    fist(P, r, 'l', V(-0.13 * k, y, z), V(1, 0.1, 0), V(0, 0.5, -1), { curl: still ? 78 : 78 - 40 * (u < move ? sin(Math.PI * e) : 0), icurl: 74, thumb: 40, elbow: [0.6, -1, 0.3] });
  };
  const jarOnShoulder = (P, r) => { const k = K(r); openHand(P, 'r', V(0.31 * k, r.dims.H * 0.925, -0.07 * k), V(-0.1, 0.2, -1), V(-0.45, 0.85, 0.1), { curl: 40, icurl: 34, thumb: 18, elbow: [0.9, -0.6, -0.1] }); };
  const brandArm = (P, r, y = 0.86, z = -0.12, x = 0.36) => fist(P, r, 'r', V(x * K(r), r.dims.H * y, z * K(r)), V(0.32, 1, 0.12), V(-1, 0.2, -0.1), { elbow: [0.8, -1, 0.3] });

  return {
    lulav_hold: {
      frames: 40, loop: true, rate: 0.07, grip: 'fist', hand: 'r',
      fn(P, r, ph) { const w = sin(ph * TAU); stance(P, r, { px: 0.006 * w, pr: -0.7 * w, sr: 0.7 * w, head: -3, hy: 2 * w + glance(ph, 0.35, -9) }); kinds(P, r, 0, 0.002 * w); breathe(P, ph * 4); },
    },
    lulav_walk: {
      frames: 32, loop: true, stride: 'stride', grip: 'fist', hand: 'r',
      fn(P, r, ph) { walkBody(P, r, ph, { noArms: true }); kinds(P, r, 0, 0.006 * cos(2 * TAU * ph)); },
    },
    lulav_wave: {
      frames: 144, loop: true, rate: 1 / 12, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const q = ph * 4, i = Math.floor(q) % 4, f = q - Math.floor(q);
        const go = smooth(0, 0.26, f) * (1 - smooth(0.82, 1, f)), sh = smooth(0.26, 0.34, f) * (1 - smooth(0.76, 0.84, f));
        const shake = sh * 11 * sin(((f - 0.28) / 0.52) * 3 * TAU);
        const F = [0.2, -0.045, 0.03, 0.02][i] * go, U = [0.02, 0.01, 0.27, -0.13][i] * go;
        stance(P, r, { lean: [-5, 1.5, 0, -4][i] * go, head: -3 + [0, 0, 9, -6][i] * go });
        kinds(P, r, F + 0.012 * shake / 11, U, [10, -4, 0, 8][i] * go + shake);
      },
    },
    flask_hold: {
      frames: 32, loop: true, rate: 0.1, grip: 'fist', hand: 'r',
      fn(P, r, ph) { stance(P, r, { head: -4 + 2 * sin(ph * TAU), hy: 2 * sin(ph * TAU) }); flaskArms(P, r); breathe(P, ph * 3); },
    },
    flask_walk: {
      frames: 32, loop: true, stride: 'stride', grip: 'fist', hand: 'r',
      fn(P, r, ph) { walkBody(P, r, ph, { noArms: true }); flaskArms(P, r, 0.005 * cos(2 * TAU * ph)); },
    },
    pour_high: {
      frames: 112, loop: false, rate: 1 / 16, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const k = K(r), H = r.dims.H;
        const up = smooth(0.02, 0.24, ph) * (1 - smooth(0.88, 1, ph));
        const a = (74 * smooth(0.27, 0.4, ph) + 44 * smooth(0.42, 0.76, ph)) * (1 - smooth(0.82, 0.92, ph)) * D2R;
        const n = V(0, cos(a), -sin(a));                          // from the flask's base to its mouth
        stance(P, r, { lean: -3 * up, chest: 2 * up, head: -4 + 4 * up, lz: 0.06 * k, rz: -0.06 * k });
        const c = V(0.03 * k, H * 0.63, -0.3 * k).lerp(V(0.045 * k, H * 1.0, -0.36 * k), up);
        fist(P, r, 'r', c, n, V(-1, 0, 0), { curl: 80, icurl: 76, thumb: 34, elbow: [0.9, -0.7, 0.25] });
        const base = c.clone().addScaledVector(n, -FLASK_NECK);
        const f = V(1, 0, -0.35).lerp(V(0.25, 1, 0), smooth(20 * D2R, 85 * D2R, a)).normalize(), t = new Vector3().crossVectors(n, f);
        openHand(P, 'l', base.addScaledVector(f, -0.075).addScaledVector(n, -0.03), t, f, { curl: 16, icurl: 12, thumb: 18, spread: 4, elbow: [0.8, -0.8, 0.3] });
      },
    },
    branch_hold: {
      frames: 32, loop: true, rate: 0.1, grip: 'fist', hand: 'r',
      fn(P, r, ph) { stance(P, r, { lean: -1, head: 3 + 3 * sin(ph * TAU) }); branchArms(P, r, BRANCH.carry, UPRIGHT); breathe(P, ph * 2, 0.6); },
    },
    branch_walk: {
      frames: 32, loop: true, stride: 'stride', grip: 'fist', hand: 'r',
      fn(P, r, ph) { walkBody(P, r, ph, { noArms: true }); branchArms(P, r, BRANCH.carry + 0.008 * cos(2 * TAU * ph), UPRIGHT); },
    },
    branch_set: {
      frames: 64, loop: false, rate: 1 / 6.5, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const k = K(r), up = smooth(0.04, 0.32, ph), dn = smooth(0.46, 0.6, ph), fwd = smooth(0.24, 0.46, ph), away = smooth(0.74, 0.98, ph);
        stance(P, r, { lean: -5 * fwd * (1 - away), head: 8 * up * (1 - away), rz: -0.1 * k, lz: 0.08 * k });
        const foot = lerp(BRANCH.carry, BRANCH.up + 0.09, up) - 0.09 * dn;
        branchArms(P, r, foot, lerp(UPRIGHT, BRANCH.ahead, fwd), smooth(0.66, 0.74, ph), away);
      },
    },
    dance_round: {
      frames: 48, loop: true, stride: 1.0, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const k = K(r), w = cos(TAU * ph), hop = cos(2 * TAU * (ph - 0.27));
        P.off('pelvis', 0.022 * sin(TAU * (ph - 0.05)), (-0.055 + 0.032 * hop) * k, 0);
        P.rot('pelvis', -2, 7 * w, 4 * sin(TAU * (ph - 0.05)));
        P.rot('spine', -3, -5 * w, -3 * sin(TAU * (ph - 0.05))); P.rot('chest', 1, -6 * w, 0); P.rot('neck', 2, 2 * w, 0); P.rot('head', 4 + 2 * hop, 14 + 4 * w, 0);
        torchHigh(P, r, w); armOut(P, r, -w);
        feetCycle(P, r, ph, { L: 1.0 / 1, stanceF: 0.52, lift: 0.19, heelStrike: 5, toeOff: 34 });
      },
    },
    dance_step: {
      frames: 48, loop: true, rate: 1 / 1.35, grip: 'fist', hand: 'r',
      fn(P, r, ph) { const w = inPlace(P, r, ph); torchHigh(P, r, w, 0.97); armOut(P, r, w, 0.86); },
    },
    dance_clap: { // clapping his hands before him, stepping
      frames: 48, loop: true, rate: 1 / 1.35,
      fn(P, r, ph) {
        const k = K(r), H = r.dims.H; inPlace(P, r, ph, { up: 0.12, sway: 0.7 });
        const c = 0.5 - 0.5 * cos(2 * TAU * ph), g = 0.022 + 0.15 * c ** 0.8;       // together at 0 and ½
        for (const [s, sg] of [['r', 1], ['l', -1]]) openHand(P, s, V(sg * g * k, H * 0.72 + 0.03 * c, -0.27 * k), V(sg * 0.15, 0.75, 0.6), V(-sg * 0.1, 0.62, -0.78), { curl: 10, icurl: 6, thumb: 14, elbow: [0.8, -0.9, 0.2] });
      },
    },
    dance_leap: { // both feet leave the ground
      frames: 48, loop: true, rate: 1 / 1.3, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const k = K(r), d = r.dims, T = 0.3, q = (ph - 0.42) / T, air = q > 0 && q < 1 ? 4 * q * (1 - q) : 0;
        const dip = smooth(0.12, 0.3, ph) * (1 - smooth(0.32, 0.42, ph)) + 0.9 * smooth(0.72, 0.78, ph) * (1 - smooth(0.82, 0.99, ph));
        const y = 0.15 * k * air, x = d.hipX * 1.02 + 0.025;
        stance(P, r, { dy: -0.02 - 0.13 * k * dip + y, pp: -6 * dip, lean: -6 * dip, head: 5, noLegs: true });
        for (const [s, sg] of [['r', 1], ['l', -1]]) P.leg(s, V(sg * x, d.ankleY + y * 0.94 + 0.03 * air, 0.02 * k * air), { yaw: 9, pitch: -30 * Math.min(1, air * 2.2), toe: -6 * air });
        torchHigh(P, r, 0.3 * air, 0.95 + 0.06 * air); armOut(P, r, air, 0.8 + 0.05 * air);
      },
    },
    juggle: {
      frames: 24, loop: true, rate: 1 / JUGGLE.sec, grip: 'fist', hand: 'r',
      fn(P, r, ph) {
        const k = K(r), w = sin(TAU * ph);
        stance(P, r, { dy: (-0.03 + 0.008 * cos(2 * TAU * ph)) * k, px: 0.008 * w, lean: 3, chest: 3, neck: 12, head: 20, rx: 0.05 * k, lx: -0.05 * k, cy: 3 * w });
        juggleFists(P, r, ph);
      },
    },
    juggle_hold: { // the eight torches in his two fists, before and after
      frames: 32, loop: true, rate: 0.15, grip: 'fist', hand: 'r',
      fn(P, r, ph) { stance(P, r, { dy: -0.022 * K(r), lean: 1, head: 6, hy: 5 * sin(ph * TAU), rx: 0.05 * K(r), lx: -0.05 * K(r) }); juggleFists(P, r, 0); breathe(P, ph * 3, 0.5); },
    },
    juggle_walk: { frames: 32, loop: true, stride: 'stride', grip: 'fist', hand: 'r', fn(P, r, ph) { walkBody(P, r, ph, { noArms: true }); juggleFists(P, r, 0); } },
    kindle: { // his torch's head held into another man's flame
      frames: 32, loop: true, rate: 0.2, grip: 'fist', hand: 'r',
      fn(P, r, ph) { const w = sin(ph * TAU), k = K(r); stance(P, r, { lean: -4, head: 8 }); armHang(P, 'l'); fist(P, r, 'r', V((0.12 + 0.012 * w) * k, r.dims.H * 0.75, -0.36 * k), V(0, 0.9, -0.42 + 0.03 * w), V(-1, 0, -0.1), { elbow: [0.5, -1, 0.4] }); },
    },
    climb_jar: { frames: 40, loop: true, rate: 1 / LADDER.sec, grip: 'shoulder', hand: 'r', fn(P, r, ph) { climbing(P, r, ph); jarOnShoulder(P, r); } },
    climb_torch: { frames: 40, loop: true, rate: 1 / LADDER.sec, grip: 'fist', hand: 'r', fn(P, r, ph) { climbing(P, r, ph); brandArm(P, r); } },
    tip_jar: { // the jar's belly on the bowl's rim, its handle in the right hand, tipped
      frames: 64, loop: false, rate: 1 / 14, grip: 'pour', hand: 'r',
      fn(P, r, ph) {
        const k = K(r), H = r.dims.H; climbing(P, r, 0, { still: true });
        const a = 88 * D2R * smooth(0.18, 0.4, ph) * (1 - smooth(0.82, 0.95, ph));
        fist(P, r, 'r', V(0.16 * k, H * (0.82 + 0.09 * smooth(0.06, 0.24, ph) * (1 - smooth(0.92, 1, ph))), (-0.34 - 0.15 * smooth(0.16, 0.3, ph) * (1 - smooth(0.86, 0.96, ph))) * k), V(0, -sin(a), -cos(a)), V(0, -cos(a), sin(a)), { elbow: [0.9, -0.7, 0.3] });
      },
    },
    light_high: {
      frames: 40, loop: true, rate: 0.3, grip: 'fist', hand: 'r',
      fn(P, r, ph) { const w = sin(ph * TAU), k = K(r); climbing(P, r, 0, { still: true }); fist(P, r, 'r', V(0.12 * k, (1.1 + 0.008 * w) * k, -0.27 * k), V(-0.03 + 0.05 * w, -0.34, -1), V(-1, 0.1, 0), { elbow: [0.8, -0.9, 0.3] }); },   // (its head goes in between two rungs, over the rim, to the oil)
    },
    twist_wick: { // sitting back on his heels, the strip rolled between his palms
      frames: 48, loop: true, rate: 0.35, grip: 'fist', hand: 'l',
      fn(P, r, ph) {
        const k = K(r), w = sin(ph * 2 * TAU); keySitFloor(P, r);
        P.add('spine', -5, 0, 0); P.add('head', -14, 3 * sin(ph * TAU), 0);
        const y = 0.44 * k, z = -0.3 * k;
        fist(P, r, 'l', V(-0.075 * k, y, z), V(-1, 0.1, 0), V(0, -0.3, -1), { curl: 66, icurl: 60, thumb: 44, elbow: [0.6, -1, 0.35] });
        openHand(P, 'r', V(0.1 * k, y + 0.012, z + (0.065 + 0.03 * w) * k), V(-0.5, 0.75, 0.2), V(-0.45, -0.1, -1), { curl: 30 + 9 * w, icurl: 34 + 12 * w, thumb: 30 + 6 * w, elbow: [0.6, -1, 0.35] });
        breathe(P, ph);
      },
    },
    lay_wick: { // sitting: the finished wick laid at his left (at WICK.lay), the next strip taken from the heap before him (at WICK.take)
      frames: 48, loop: false, rate: 1 / 5, grip: 'fist', hand: 'l',
      fn(P, r, ph) {
        const k = K(r); keySitFloor(P, r);
        const a = smooth(0, WICK.lay, ph) * (1 - smooth(WICK.lay + 0.06, WICK.take - 0.08, ph)), b = smooth(WICK.lay + 0.06, WICK.take, ph) * (1 - smooth(WICK.take + 0.05, 1, ph));
        P.add('spine', -5 - 12 * a - 24 * b, 0, 0); P.add('chest', -4 * a - 14 * b, 8 * a, 0); P.add('head', -14 + 6 * b, 26 * a, 0);
        const p = V(-0.075 * k, 0.44 * k, -0.3 * k).lerp(V(-0.34 * k, 0.05 * k, -0.34 * k), a).lerp(V(-0.03 * k, 0.12 * k, -0.68 * k), b), open = smooth(WICK.lay, WICK.lay + 0.06, ph) * (1 - smooth(WICK.take - 0.06, WICK.take, ph));
        fist(P, r, 'l', p, V(-1, 0.1 * (1 - a), 0.35 * a), V(0, -0.3 - a - b, -1 + 0.8 * a), { curl: 66 - 40 * open, icurl: 60 - 36 * open, thumb: 44 - 24 * open, elbow: [0.6, -1, 0.35] });
        openHand(P, 'r', V(0.12 * k, 0.4 * k, (-0.24 - 0.02 * b) * k), V(-0.5, 0.75, 0.2), V(-0.45, -0.6, -1), { curl: 30, icurl: 34, thumb: 30, elbow: [0.6, -1, 0.35] });
      },
    },
  };
}
