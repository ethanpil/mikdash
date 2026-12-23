// Yom Kippur outside the court of the altar (Yoma 6:3–7:2; Rambam Avodat Yom HaKippurim 3:7–11): the goat led out over its own ramp,
// the bull and the goat of the inner service carried away on poles, the waiting for the sign from the desert, and the High Priest's
// reading in the women's court. ⚙ = staging; where the goat's ramp stood is not recorded.
import { BoxGeometry } from 'three';
import { datedSet, CourtCrowd } from '../../festival/kit.js';
import { m2w, AMAH } from '../../../../core/units.js';
import { Script, Z, M, facing, give, ahead } from './stage.js';

const AX = 330.5, DECK = 6, D0 = 400.4, D1 = 470, D2 = 499.4;      // the goat's ramp: level from the head of the Chel's steps, down before the east gate
const deckZ = (x) => (x <= D1 ? DECK : x >= D2 ? 0 : (DECK * (D2 - x)) / (D2 - D1));

/** the wooden ramp over the heads of the crowd: planks on posts, a low rail at each side */
export function goatRamp(ctx) {
  return datedSet(ctx, 'yk.goat-ramp', (b) => {
    const wood = 'cedar_v', y0 = AX - 2, y1 = AX + 2;
    b.box([D0, y0, DECK - 0.35], [D1, y1, DECK], wood);
    const sloped = (yA, yB, lift, h) => {
      const L = Math.hypot(D2 - D1, DECK) * AMAH, g = new BoxGeometry(L, h * AMAH, (yB - yA) * AMAH);
      g.rotateZ(-Math.atan2(DECK, D2 - D1));
      const [x, y, z] = m2w((D1 + D2) / 2, (yA + yB) / 2, DECK / 2 + lift);
      g.translate(x, y, z);
      b.geo(g, wood);
    };
    sloped(y0, y1, -0.18, 0.35);
    for (const y of [y0, y1 - 0.12]) { b.box([D0, y, DECK + 0.8], [D1, y + 0.12, DECK + 1.0], wood); sloped(y, y + 0.12, 0.9, 0.2); }
    for (let x = D0 + 6; x < D2 - 3; x += 7) for (const y of [y0 + 0.1, y1 - 0.4]) {
      const z = deckZ(x);
      b.box([x, y, 0], [x + 0.3, y + 0.3, z - 0.3], wood);
      b.box([x + 0.05, y < AX ? y0 : y1 - 0.12, z], [x + 0.2, y < AX ? y0 + 0.12 : y1, z + 0.9], wood);
    }
  });
}

/** away: { S the leader's timeline, g the goat's, rope, at } from the service; elders walk with it to the first booth (Yoma 6:4) */
export function goatWay(C, away) {
  const { S, g, rope } = away, W = 0.8;
  const go = [[240.4, 338, Z], [240.8, 331, Z], [246.8, 329.8, 13.5], [256, AX, 13.5], [269.6, AX, 13.5], [277.8, AX, 6], [300, AX, 6], [394, AX, 6], [D0, AX, 6], [D1, AX, 6], [D2, AX, 0], [509, AX, 0], [540, AX, -4]];
  const t = S.now();
  S.walk(go, { speed: W, pose: 'lead_walk' });
  // three amot behind him on its rope: it stood 1.7 amot nearer the first corner
  g.until(Math.max(g.now(), t + (4.7 * AMAH) / (W * 60)), { pose: 'stand_led' });
  g.walk([...go.slice(0, -1), [537, AX, -3.6]], { speed: W, pose: 'walk_led' });
  rope.t1 = Math.min(S.now(), g.now());
  // when the leader is at a point of the way
  const at = (x) => { const st = S.steps.at(-1); let d = 0; const q = {}; while (d < st.L && st.path.sample(d, q).X < x) d += 0.3; return S.t0 + st.u0 + (d / st.L) * st.d; };
  const steps = at(277.8), deck = at(D0), gate = at(500);
  // the great men of Jerusalem join behind it at the foot of the fifteen steps
  for (let i = 0; i < 6; i++) {
    const y = i % 2 ? 0.85 : -0.85, back = 6.2 + 2.1 * (i >> 1) + (i % 2) * 0.6;      // behind the leader
    const E = C.start('elders', i, steps - 3 + 0.2 * i, [283 + (i >> 1) * 1.6, AX + y * 5.2, 6], i % 2 ? 200 : 340, i === 0 ? ['staff', null] : null);
    E.until(steps + ((back + 3.3) * AMAH) / (W * 60), { pose: i ? 'stand' : 'staff', face: [274, AX], sway: 8, seed: i });
    E.walk([[287 + (i >> 1), AX + y, 6], [394, AX + y, 6], [D0, AX + y, 6], [D1, AX + y, 6], [D2, AX + y, 0], [509, AX + y, 0], [534, AX + y, -3]], { speed: W, ...(i ? {} : { pose: 'staff_walk' }) });
  }
  return { steps, deck, slope: at(D1), gate, end: S.now() };
}

/** corners taken wide, as those must who carry a long pole between them: each corner a curve that begins r amot before it */
function wide(pts, r = 5) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.min(r, la * 0.48, lc * 0.48);
    const p = b.map((v, j) => v + ((a[j] - v) * k) / la), q = b.map((v, j) => v + ((c[j] - v) * k) / lc);
    for (let n = 0; n <= 6; n++) { const t = n / 6; out.push(b.map((v, j) => (1 - t) ** 2 * p[j] + 2 * t * (1 - t) * v + t * t * q[j])); }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

const korbanZ = (y) => (y <= 403 ? 16 : y >= 419 ? 0 : (16 * (419 - y)) / 16);
/** the bull and the goat on poles between four men, and between two, out by the north (they are burned north of the city: Zevachim 106a) */
export function bodiesOut(C, t0, bull, goat) {
  const k = C.g6.korban, x = k.x, z = (y) => korbanZ(y);
  const out = [[184.5, 387.6, Z], [x, 388.4, Z], [x, 403, Z], [x, 419, 0], [x, 424, 0], [x - 6, 446, 0], [x - 8, 470, 0], [x - 14, 488, 0]];
  const go = (S, t, first) => { S.until(t, { pose: 'stand' }); S.walk(wide([[S.cur[0], S.cur[1], Z], ...first, ...out]).slice(1), { speed: 0.75, pose: 'carry_shoulder_walk' }); return S; };
  const gather = (slot, S, fwd, right, from) => {
    const p = ahead(S.cur, S.h, fwd, right, Z), m = C.start('men', slot, S.t0 - 1.6, from, 180);
    m.walk([[k.passage[0], k.passage[1], Z], [k.inside[0] + 1, 389.4, Z], [182, 386.5, Z], [p[0] + (right > 0 ? -1.4 : 1.4), p[1] + 1, Z], p], { speed: 1 });
    m.until(S.t0, { pose: 'stand', heading: S.h });
  };
  const A = Script.from(t0 + 0.4, bull, 0, 'bull-litter'), a = 0.35, f = 1.9;
  const men = [[M.H[2], f, a], [M.H[3], f, -a], [M.H[4], -f, a], [M.H[5], -f, -a]];
  men.forEach(([s, fw, r], i) => gather(s, A, fw, r, [x + (i % 2), 404 - 0.8 * i, Z]));
  go(A, t0 + 0.9, [[188.6, 362, Z]]);
  C.gang({ S: A, men, beast: ['bull', 0], prop: 'litter_bull', lift: 0.5, z, flip: true });
  const B = Script.from(t0 + 1.4, goat, 0, 'goat-litter');
  const two = [[M.T[4], 1.35, 0], [M.T[5], -1.35, 0]];
  two.forEach(([s, fw, r], i) => gather(s, B, fw, r, [x + i, 399 - 0.8 * i, Z]));
  go(B, t0 + 1.9, [[goat[0] - 0.6, goat[1] + 9, Z]]);
  C.gang({ S: B, men: two, beast: ['goat', 0], prop: 'litter_goat', lift: 0.9, z, flip: true });
  return { end: Math.max(A.now(), B.now()) };
}

/** the lookout on the roof of the eastern stoa, and the cloth waved when the goat has reached the desert (Yoma 6:8) */
export function signal(C, t0, tw) {
  const L = C.start('levites', 0, t0 - 6, [487, 372, 20], 180), end = tw + 9;
  L.walk([[491.5, 352, 20]], { speed: 0.8 });
  L.until(tw - 0.7, { pose: 'stand', heading: 88, sway: 16, seed: 7 });
  L.act(0.4, { pose: 'point', heading: 88 });
  L.act(0.3, { pose: 'stand', heading: 262, props: ['sudar', null] });
  L.act(1.6, { pose: 'wave_sudar', phase: { cycle: 1 / 0.6 }, heading: 262, props: ['sudar', 'sudar'] });
  L.until(end, { pose: 'stand', heading: 262, sway: 6, seed: 8 });
  const N = C.start('levites', 1, t0 - 6, [466, 345, 0], 180);
  N.walk([[466.5, 340.5, 0]], { speed: 0.9 });
  N.until(tw + 0.5, { pose: 'stand', heading: 80, sway: 12, seed: 9 });
  N.walk([[440, 338, 0], [412, 332.4, 0], [407, 332, 0], [400, 332, 6], [380, 332, 6]], { speed: 2.4, pose: 'run' });
  // the strip of red wool at the door of the Ulam (Yoma 6:8; Rambam AYK 3:7 speaks of the watchmen alone)
  return { wool: [179.25, 341.0, 27.6], end };
}

/** the scroll from hand to hand, the reading, and the scroll held to his heart (Yoma 7:1) */
export function reading(C, K, t0) {
  const at = [299.4, AX, 6], sgAt = facing(at, 60), roshAt = facing(sgAt, 60), chazAt = facing(roshAt, 60);
  const sg = C.start('segan', 0, t0 - 2.6, [283, 334, 6], 90);
  sg.walk([[292, 333.6, 6], sgAt], { speed: 1 });
  const rosh = C.start('elders', 6, t0 - 3, [289, 344, 6], 120), chaz = C.start('elders', 7, t0 - 3.4, [291, 346, 6], 120, ['scroll', null]);
  rosh.walk([roshAt], { speed: 0.9 }); chaz.walk([chazAt], { speed: 0.9 });
  K.until(Math.max(K.now(), t0 + 1), { pose: 'stand', heading: 90, sway: 5, seed: 1 });
  give(chaz, rosh, null, ['scroll', null], t0 + 1);
  give(rosh, sg, null, ['scroll', null], t0 + 1.35);
  const got = give(sg, K, null, ['scroll', null], t0 + 1.7);
  // the others step back
  chaz.walk([[chazAt[0] - 1, chazAt[1] + 3, 6]], { speed: 0.7 }); rosh.walk([[roshAt[0] - 2.2, roshAt[1] + 3.2, 6]], { speed: 0.7 }); sg.walk([[at[0] - 0.6, at[1] + 2.4, 6]], { speed: 0.6 });
  const end = t0 + 26.4;
  for (const [S, h, u] of [[chaz, 175, end], [rosh, 170, end], [sg, 95, t0 + 19.8]]) S.until(u + 0.4, { pose: 'stand', heading: h, sway: 8, seed: h });
  K.until(t0 + 17.8, { pose: 'carry', heading: 90, sway: 9, seed: 2 });
  K.until(t0 + 20, { pose: 'carry', heading: 90 });
  K.until(t0 + 20.1, { pose: 'stand', heading: 90 });
  give(K, sg, null, ['scroll', null], t0 + 20.2);
  sg.until(end + 0.4, { pose: 'stand', heading: 95, sway: 8, seed: 95 });
  K.until(end, { pose: 'raise_hands_low', heading: 90, sway: 4, seed: 3 });
  for (const [S, p] of [[sg, [270, 332, 13.5]], [rosh, [289, 344, 6]], [chaz, [291, 346, 6]]]) S.walk(p[2] > 6 ? [[290, 332, 6], [277.6, 332, 6], p, [262, 332, 13.5]] : [p], { speed: 0.9 });
  return { got, heart: t0 + 18, bless: t0 + 20.4, end };
}

/** crowds of the places outside the court: made once, shown by the plan's windows */
export function crowdsOut(sim) {
  const P = { israelite: 5, elder: 1, child: 0.6 }, W = { woman: 5, child: 0.6 };
  const c = (min, max, z, heading, count, seed, roles = P) => new CourtCrowd(sim, { min, max, z, heading }, { count, seed, roles });
  return {
    bull: [c([198.6, 356], [206, 372], 16, 236, 36, 118, { kohen: 1 })],
    ramp: [c([436, 315], [470, 326.5], 0, 10, 54, 110), c([432, 335], [474, 346], 0, 170, 54, 111)],
    east: [c([458, 326], [476, 335], 0, 88, 20, 112), c([456, 337.5], [478, 347], 0, 90, 24, 113)],
    reading: [c([302.5, 306], [322, 326.6], 6, 292, 74, 114), c([305.5, 337.4], [323, 356], 6, 248, 74, 115), c([302.5, 394.8], [336, 397.2], 16, 215, 26, 116, W), c([302.5, 263.8], [336, 266.2], 16, 325, 26, 117, W)],
  };
}
