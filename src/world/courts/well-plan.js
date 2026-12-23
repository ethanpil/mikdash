// The well of Lishkat HaGolah in numbers (Middot 5:4 "the cistern stood there with the wheel placed on it, and from there
// they supplied water to the whole Azarah"), shared by what is built (chambers.js golah), by the man who works it
// (sim/choreo/chambers-daily.js) and by his hands (people/chamber-clips.js). Form, sizes and pace are reconstruction ⚙.
//
// One draw takes DRAW seconds. The rope is one piece: what is not wound on the drum runs straight from the drum's north side
// to the pail's bail; the wheel's angle follows from the length that hangs (R = the rope's middle line on the drum), so the
// coils, the wheel, the hands on its spokes and the pail can never disagree. All of it is a pure function of the second.
import { SITE } from '../../data/site.js';
import { AMAH } from '../../core/units.js';

const E = SITE.elements['azarah.chamber.golah'], cb = E.params.cistern.box;
const cx = (cb.min[0] + cb.max[0]) / 2, cy = (cb.min[1] + cb.max[1]) / 2, Z = E.box.min[2];
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
/** 0 → 1 at an even pace, setting off and stopping over the share e of the way */
const even = (u, e) => { u = clamp(u); const v = 1 / (1 - e); return u < e ? (v * u * u) / (2 * e) : u > 1 - e ? 1 - (v * (1 - u) * (1 - u)) / (2 * e) : v * (u - e / 2); };

const PULLS = 18;                     // spokes pulled for one pail: whole ones, so that he begins and ends with both hands on
const drum = { r: 0.7, half: 1.15 }, rope = { r: 0.017 / AMAH, pitch: 0.036 / AMAH, dead: 2.6 * 2 * Math.PI };
const R = drum.r + rope.r, axleZ = Z + 5.2, SPIN = PULLS * (Math.PI / 4), TOP = Z + 2.65;
export const WELL = {
  cx, cy, Z, mouth: 1.5, curb: { h: 1.3, w: 0.6, north: 0.4 }, waterZ: cb.min[2] + 6, axleZ, drum, rope, R, SPIN,
  // the pail hangs by its bail (amot): from the grip to the ears, the staves' height and radii
  pail: { bail: 0.42, h: 0.56, r: 0.27, base: 0.225 },
  // a stone trough at the mouth's north-west corner takes the water; a runnel along the walls leads it out to the court
  trough: { min: [cx - 2.15, cy + 1.95, Z], max: [cx - 0.7, cy + 3.25, Z + 1.45], wall: 0.16, floor: 0.75, low: 0.14, rise: 0.105, out: Z + 0.88 },
  // the wheelman's fellow, north of the mouth
  man: { at: [cx + 0.1, cy + 2.36, Z], face: 235 },
  TOP, low: TOP - SPIN * R, x0: cx - 0.085,
};
// seconds of one draw
export const DRAW = 66, RAISE = [0, 27], TAKE = [28, 40.5], LOWER = [40.5, 57.5];
const DIP = [57.5, 61];
const W = WELL, X0 = WELL.x0;      // the rope's place on the drum when the pail is down
/** the way of the bail's grip in his hands: seconds of TAKE, X, Y, Z and how far the pail is tipped west (deg) */
const POUR = [cx - 1.0, cy + 2.36];
const ease = (s, k) => smooth(k[0], k[1], s);
const IN = [1.7, 4.3], BACK = [8.9, 11.0], TILT = [4.5, 7.4], UPRIGHT = [7.9, 9.0];
export const HOLD = { grab: 1.6, right: [3.0, 4.2], leave: [9.4, 10.4], go: 11.4, end: TAKE[1] - TAKE[0], IN, BACK };
const tiltAt = (s) => 112 * (s < 7.6 ? smooth(TILT[0], TILT[1], s) : 1 - ease(s, UPRIGHT));
const D = Math.PI / 180;
/** how full a pail still is that has been tipped so far (its level, then what lies against its lower side) */
const left = (deg) => (deg < 45 ? 1 - 0.482 * Math.tan(deg * D) : Math.max(0, 0.518 * (1 - (deg - 45) / 50)));
const FULL = 0.9;

const topX = (a) => X0 + (rope.pitch * a) / (2 * Math.PI);                // where the rope leaves the drum, along it
/**
 * The state at second s of a draw, into o: a = the wheel's turn from the pail's lowest (rad), P = [X, Y, Z] of the bail's grip,
 * T = where the rope leaves the drum, tilt (deg, west), fill 0..1, pour (true while it runs over the lip), trough = the
 * water's height over its floor (amot), drip = how wet its outside is, held (he has it in his hand).
 */
export function wellAt(s, o) {
  const P = o.P, T = o.T;
  T[1] = cy + R; T[2] = axleZ;
  o.tilt = 0; o.held = false; o.pour = false;
  const up = s < RAISE[1] ? even(s / RAISE[1], 0.12) : s < LOWER[0] ? 1 : s < LOWER[1] ? 1 - even((s - LOWER[0]) / (LOWER[1] - LOWER[0]), 0.12) : 0;
  let L = (1 - up) * SPIN * R;                                              // rope out beyond the shortest
  const h = s - TAKE[0];
  if (h > 0 && h < HOLD.end) {
    const k = ease(h, IN) * (1 - ease(h, BACK)), q = tiltAt(h), hx = topX(SPIN);
    P[0] = hx + (POUR[0] - hx) * k; P[1] = T[1] + (POUR[1] - T[1]) * k;
    P[2] = TOP + 0.16 * smooth(0, 0.35, k) - 0.3 * smooth(0, 70, q);
    o.tilt = q; o.held = h > HOLD.grab && h < HOLD.go;
    L = Math.hypot(P[0] - hx, P[1] - T[1], P[2] - axleZ) - (axleZ - TOP);
    const f = left(q);
    o.fill = h < 7.4 ? Math.min(FULL, f) : 0; o.pour = h < 7.6 && f < FULL && h > TILT[0];
  } else {
    P[2] = TOP - L; P[1] = T[1];
    o.fill = s < TAKE[1] ? FULL : s < DIP[0] ? 0 : FULL * smooth(DIP[0] + 0.5, DIP[0] + 2.2, s);
    // it turns on its side as it meets the water, fills and rights itself
    if (s > LOWER[1] - 0.6) o.tilt = 58 * smooth(LOWER[1] - 0.6, DIP[0] + 0.5, s) * (1 - smooth(DIP[0] + 0.9, DIP[0] + 2.4, s));
  }
  o.a = SPIN - L / R;
  T[0] = topX(o.a);
  if (h <= 0 || h >= HOLD.end) {
    P[0] = T[0];
    // it swings a little when he lets it go, and on its way up
    const w = h > 0 ? h - HOLD.end : 0, A = h > 0 ? 0.05 * Math.exp(-w / 2.5) * Math.sin(w * 2.3) : 0.018 * up * (1 - smooth(RAISE[1] - 3, RAISE[1] + 1, s)) * Math.sin(s * 2.1);
    P[1] += A; P[0] -= 0.6 * A;
  }
  // the trough: what he pours in stands in it and runs out by its lip in about a minute
  const ago = (s - TAKE[0] - 5.2 + DRAW) % DRAW;
  o.trough = W.trough.low + W.trough.rise * (ago < 2.4 ? Math.max(1 - smooth(0, 2.4, ago), 0) * tail(ago + DRAW) + smooth(0, 2.4, ago) : tail(ago));
  o.drip = s < TAKE[0] ? 1 : s < TAKE[1] ? 0.6 : s < LOWER[1] ? 0.45 * (1 - smooth(LOWER[0], LOWER[1], s)) : 0;
  return o;
}
const tail = (ago) => Math.exp(-(ago - 2.4) / 20);
export const wellState = () => ({ P: [0, 0, 0], T: [0, 0, 0], a: 0, tilt: 0, fill: 0, trough: 0, drip: 0, pour: false, held: false });
/** a site point in his own frame (m: +x his right, y up from his floor, −z before him), and a direction */
export function toMan(p, out, dir = false) {
  const m = W.man, a = m.face * D, dx = p[0] - (dir ? 0 : m.at[0]), dy = p[1] - (dir ? 0 : m.at[1]), u = dir ? 1 : AMAH;
  return out.set((Math.cos(a) * dx - Math.sin(a) * dy) * u, (p[2] - (dir ? 0 : Z)) * u, -(Math.sin(a) * dx + Math.cos(a) * dy) * u);
}
