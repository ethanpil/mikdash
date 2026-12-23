// The rejoicing of the water drawing (Sukkah 5:1–4). An example of a structure that stands on certain dates only, with
// fires of its own: the four golden lampstands of the women's court, fifty amot high (Sukkah 52b), four bowls each, and
// their ladders. By night: the young kohanim on the ladders, the wicks, the dance and the eight torches, the Levites on the
// fifteen steps, the women on the galleries and the men below, the trumpets at cockcrow (docs/decisions/festivals.md).
import { CylinderGeometry, SphereGeometry, Matrix4, MathUtils, Vector3, Quaternion, Euler } from 'three';
import { festivalModule, datedSet, datedFires } from '../festival/kit.js';
import { Script, runScripts, FreeProps, ahead, clipMin, headingOf } from '../g2/lib.js';
import { landing } from '../../../people/contents.js';
import { places } from '../g3/places.js';
import { D_SET } from '../g3/plan.js';
import { addSukkotPeople } from '../../../people/sukkot.js';
import { LADDER, CLIMB, JUGGLE, FAN, WICK } from '../../../people/sukkot-clips.js';
import { maamadLulav } from './four-kinds.js';
import { m2w, AMAH } from '../../../core/units.js';

const Z0 = 6, TALL = 50;
export const LAMPSTANDS = [[318, 296], [318, 365], [345, 296], [345, 365]];   // Ezrat Nashim, clear of the axis ⚙
const BOWL = 1.7;                                 // amot from the shaft to a bowl's middle ⚙
export const BOWLS = LAMPSTANDS.flatMap(([X, Y], i) => [0, 1, 2, 3].map((k) => {
  const a = MathUtils.degToRad(45 + 90 * k);
  return { id: `sbh.lamp-${i}-${k}`, lamp: i, pos: [X + BOWL * Math.cos(a), Y + BOWL * Math.sin(a), Z0 + TALL] };
}));

/** a turned shaft on a stepped base, two crossed arms and four open bowls */
function lampstand(b, X, Y) {
  const at = (g, x, y, z) => { const p = m2w(x, y, z); return g.applyMatrix4(new Matrix4().makeTranslation(p.x, p.y, p.z)); };
  const cyl = (r0, r1, z0, z1, n = 20) => at(new CylinderGeometry(r1 * AMAH, r0 * AMAH, (z1 - z0) * AMAH, n), X, Y, Z0 + (z0 + z1) / 2);
  const M = 'gold_vessel';
  b.geo(cyl(2.2, 2.0, 0, 0.6), M); b.geo(cyl(1.5, 1.2, 0.6, 1.4), M); b.geo(cyl(0.9, 0.55, 1.4, 3), M);
  b.geo(cyl(0.5, 0.32, 3, TALL - 1.1), M);
  for (let z = 8; z < TALL - 3; z += 8) b.geo(at(new SphereGeometry(0.72 * AMAH, 18, 10), X, Y, Z0 + z), M);   // the knops
  for (const k of [0, 1]) {
    const g = new CylinderGeometry(0.13 * AMAH, 0.13 * AMAH, 2 * BOWL * AMAH, 10);
    g.rotateZ(Math.PI / 2).rotateY(Math.PI / 4 + (k * Math.PI) / 2);
    b.geo(at(g, X, Y, Z0 + TALL - 1.0), M);
  }
  for (const q of BOWLS) if (LAMPSTANDS[q.lamp][0] === X && LAMPSTANDS[q.lamp][1] === Y) b.geo(at(new CylinderGeometry(0.95 * AMAH, 0.35 * AMAH, 0.9 * AMAH, 20), q.pos[0], q.pos[1], q.pos[2] - 0.45), M);
}
const sec = (s) => s / 60, frac = (x) => x - Math.floor(x), lean = (sim) => (sim.crowdScale ?? 1) < 0.5;
const SET = sec(D_SET);
const TEXT = {
  jars: { en: 'Four boys of the young kohanim to a lampstand, a ladder each, with jars of thirty log of oil (Sukkah 5:2; 52b)', he: 'וְאַרְבָּעָה יְלָדִים מִפִּרְחֵי כְהֻנָּה, וּבִידֵיהֶם כַּדֵּי שֶׁמֶן' },
  wicks: { en: 'From the worn trousers of the kohanim and their belts they tear wicks (Sukkah 5:3)', he: 'מִבְּלָאֵי מִכְנְסֵי כֹהֲנִים וּמֵהֶמְיָנֵיהֶן מֵהֶן הָיוּ מַפְקִיעִין' },
  light: { en: 'There was no courtyard in Jerusalem that was not lit by this light (Sukkah 5:3)', he: 'וְלֹא הָיְתָה חָצֵר בִּירוּשָׁלַיִם שֶׁאֵינָהּ מְאִירָה מֵאוֹר בֵּית הַשּׁוֹאֵבָה' },
  dance: { en: 'Pious men and men of good deeds dance before them with burning torches (Sukkah 5:4)', he: 'חֲסִידִים וְאַנְשֵׁי מַעֲשֶׂה הָיוּ מְרַקְּדִים בִּפְנֵיהֶם בַּאֲבוּקוֹת שֶׁל אוֹר שֶׁבִּידֵיהֶן' },
  steps: { en: 'The Levites play on the fifteen steps, as many as the songs of ascents in Tehillim (Sukkah 5:4)', he: 'וְהַלְוִיִּם בְּכִנּוֹרוֹת וּבִנְבָלִים וּבִמְצִלְתַּיִם וּבַחֲצוֹצְרוֹת, עַל חֲמֵשׁ עֶשְׂרֵה מַעֲלוֹת' },
  eight: { en: 'Eight torches of fire: he throws one and catches one, and none touches another. So Rabban Shimon ben Gamliel would do (Sukkah 53a)', he: 'הָיָה נוֹטֵל שְׁמוֹנֶה אֲבוּקוֹת שֶׁל אוּר, וְזוֹרֵק אַחַת וְנוֹטֵל אַחַת, וְאֵין נוֹגְעוֹת זוֹ בָּזוֹ' },
  crow: { en: 'The cock has crowed: a long blast, a broken one and a long one (Sukkah 5:4)', he: 'קָרָא הַגֶּבֶר, תָּקְעוּ וְהֵרִיעוּ וְתָקְעוּ' },
  tenth: { en: 'They have come to the tenth step: they blow again (Sukkah 5:4)', he: 'הִגִּיעוּ לְמַעֲלָה עֲשִׂירִית, תָּקְעוּ וְהֵרִיעוּ וְתָקְעוּ' },
  court: { en: 'They have come to the court: they blow again, and go on blowing to the gate that leads out to the east (Sukkah 5:4)', he: 'הִגִּיעוּ לָעֲזָרָה, תָּקְעוּ וְהֵרִיעוּ וְתָקְעוּ. הָיוּ תוֹקְעִין וְהוֹלְכִין עַד שֶׁמַּגִּיעִין לַשַּׁעַר הַיּוֹצֵא מִזְרָח' },
  west: { en: '"Our fathers who were in this place stood with their backs to the Temple. But we: our eyes are to God" (Sukkah 5:4)', he: 'אֲבוֹתֵינוּ שֶׁהָיוּ בַמָּקוֹם הַזֶּה אֲחוֹרֵיהֶם אֶל הֵיכַל ה׳... וְאָנוּ לְיָהּ עֵינֵינוּ' },
};

// ------------------------------------------------------------------------------------------------ the ladders
// Four to a lampstand, one to a bowl (Sukkah 5:2), very steep (52b). A climber is a youth of scale YOUNG; the rungs are his clip's.
const YOUNG = 0.94, RUNG = (LADDER.rung * YOUNG) / AMAH, STEP = (CLIMB * YOUNG) / AMAH;     // amot
const TURNS = 41, TOP_Z = Z0 + TURNS * STEP, RIM = Z0 + TALL, UP_MIN = (TURNS * LADDER.sec) / 60 * 0.95;
const REST = BOWL + 0.95 + 0.12;                                      // the ladder rests on the bowl's rim: amot from the shaft
const lineR = (z) => REST + (RIM - z) * LADDER.slope;                 // the rungs' line at a height
const footR = (z) => lineR(z) - (LADDER.z * YOUNG) / AMAH;            // where the climber's feet are, whose rungs are before him
const DIAG = [45, 135, 225, 315].map(MathUtils.degToRad);
const onLadder = (q, z) => { const [X, Y] = LAMPSTANDS[q.lamp], a = DIAG[q.k]; return [X + footR(z) * Math.cos(a), Y + footR(z) * Math.sin(a), z]; };
const facing = (q) => headingOf(Math.cos(DIAG[q.k]), Math.sin(DIAG[q.k]), 0, 0);
BOWLS.forEach((q, i) => { q.k = i % 4; });

function ladders(b) {
  const UPV = new Vector3(0, 1, 0), v = new Vector3(), M = new Matrix4(), Q = new Quaternion(), one = new Vector3(1, 1, 1);
  const bar = (A, B, r, n = 5) => { const a = m2w(...A, new Vector3()), c = m2w(...B, new Vector3()), L = v.subVectors(c, a).length(); const g = new CylinderGeometry(r, r, L, n, 1, true); Q.setFromUnitVectors(UPV, v.normalize()); return g.applyMatrix4(M.compose(a.add(c).multiplyScalar(0.5), Q, one)); };
  const w = (LADDER.wide * 0.5) / AMAH, zt = RIM + 0.75;
  for (const q of BOWLS) {
    const [X, Y] = LAMPSTANDS[q.lamp], a = DIAG[q.k], at = (z, s) => [X + lineR(z) * Math.cos(a) - s * w * Math.sin(a), Y + lineR(z) * Math.sin(a) + s * w * Math.cos(a), z];
    for (const s of [-1, 1]) b.geo(bar(at(Z0, s), at(zt, s), 0.028, 7), 'cedar');
    for (let z = Z0 + RUNG; z < zt; z += RUNG) b.geo(bar(at(z, -1), at(z, 1), 0.018), 'cedar');
  }
}

/** the torch he takes out of its pot: metres before him and to his right, how far he bends, its foot's height in the pot (amot) */
const TAKE = [0.34, 0.14, 0.25, 0.12];
const LIT = 8, EACH = 6 / BOWLS.length;           // minutes into sbh-lighting (FESTIVAL_ACTIONS): one bowl after another
const OIL_DOOR = [280, 306.2, Z0];                // the chamber of oils (Middot 2:5): the jars come from there
/** the man with the burning torch by each lampstand, from whose flame the climbers light theirs ⚙ */
const LIGHTER = LAMPSTANDS.map(([X, Y]) => [X + 6.2, Y, Z0]);

function planLighting(k, ev, S) {
  const e = ev.t0, props = [], K = AMAH, climb = (S0, q, up, pose, pr) => {
    const t = S0.now(), a = up ? Z0 : TOP_Z, b = up ? TOP_Z : Z0;
    S0.shift(onLadder(q, b), UP_MIN, { pose, props: pr, heading: facing(q), phase: (now) => { const u = Math.min(1, Math.max(0, (((now - t) % 1440) + 1440) % 1440 / UP_MIN)); return frac((up ? u : 1 - u) * TURNS + 1e-7); } });
  };
  const men = BOWLS.map((q, i) => {
    const foot = onLadder(q, Z0), h = facing(q), [LX, LY] = LAMPSTANDS[q.lamp], out = (d, s = 0) => { const a = DIAG[q.k], r = footR(Z0) + d; return [LX + r * Math.cos(a) - s * Math.sin(a), LY + r * Math.sin(a) + s * Math.cos(a), Z0]; };
    const order = [2, 1, 3, 0].indexOf(q.k) + 4 * [1, 0, 3, 2].indexOf(q.lamp), M = Script.from(e - 0.3 + 0.055 * order, [OIL_DOOR[0], 302.5, Z0], 0, 'climber').exact();
    const J = 'oil_jar:oil/0.9', jar = [J, null];
    M.walk([OIL_DOOR, [300, LY < 330 ? 311 : 350, Z0], out(2.2), foot], { props: jar, speed: 1.15 });
    climb(M, q, true, 'climb_jar', jar);
    const d = clipMin('tip_jar'), R = BOWL + 0.35;
    M.act(d, { pose: 'tip_jar', phase: [0, 1], heading: h, props: [landing('oil_jar:oil/0.9>0', LX + R * Math.cos(DIAG[q.k]), LY + R * Math.sin(DIAG[q.k]), RIM), null] });
    climb(M, q, false, 'climb_jar', ['oil_jar:none', null]);
    // the jar set down behind the ladder's foot, the unlit torch taken up there
    const spot = out(1.6, 1.3), turned = h + 90, put = ahead(spot, turned, 0.42, 0, Z0), aside = h + 150, take = ahead(spot, aside, TAKE[0], TAKE[1], Z0);
    M.walk([spot], { props: ['oil_jar:none', null], speed: 0.8 }).act(0.04, { pose: 'carry_shoulder', heading: turned, props: ['oil_jar:none', null], turn: 0.035 });
    // (he lets it down from his shoulder between his two hands: it goes its own way, free, while he bends)
    const t1 = M.now(), from = ahead(spot, turned, 0.12, 0.27, Z0 + 1.38 / K);
    M.act(0.06, { pose: 'reach_down', phase: [0, 0.55], props: null }).act(0.035, { pose: 'reach_down', phase: [0.55, 1], props: null });
    props.push({ name: 'oil_jar', show: [t1, S.until], keys: [{ t: t1, X: from[0], Y: from[1], Z: from[2], h: turned }, { t: t1, X: put[0], Y: put[1], Z: Z0, h: turned, lerp: true, dur: 0.052 }] });
    const lit = e + LIT + i * EACH, burn = lit - UP_MIN - 0.32, L = LIGHTER[q.lamp], side = q.k === 0 || q.k === 3 ? 0 : 180;
    const by = ahead(L, side, 0.86, 0.47, Z0), go = burn - 0.1 - (Math.hypot(by[0] - spot[0], by[1] - spot[1]) * K) / 72;
    M.until(go - 0.1, { pose: 'stand', heading: h, sway: 5, seed: i }).act(0.05, { pose: 'stand', heading: aside, turn: 0.04 });
    // the unlit torch stands in a pot beside him ⚙: his hand closes on its middle, and he draws it out
    M.act(0.03, { pose: 'reach_down', phase: [0, TAKE[2]], heading: aside });
    const t2 = M.now();
    M.act(0.03, { pose: 'reach_down', phase: [TAKE[2], 0], heading: aside, props: ['torch_unlit', null] });
    props.push({ name: 'clay_pot', show: [e - 3, S.until], keys: [{ t: e - 3, X: take[0], Y: take[1], Z: Z0, h }] }, { name: 'torch_upright', show: [e - 3, t2], keys: [{ t: e - 3, X: take[0], Y: take[1], Z: Z0 + TAKE[3], h: h + 40 }] });
    M.walkBy(burn, [by], { pose: 'torch_walk', props: ['torch_unlit', null] });
    M.act(sec(2.6), { pose: 'kindle', heading: side + 180, props: ['torch_unlit', null] }).act(sec(1), { pose: 'kindle', props: ['torch', null] });
    M.walkBy(lit - UP_MIN - 0.03, [out(1.4), foot], { pose: 'torch_walk', props: ['torch', null] });
    climb(M, q, true, 'climb_torch', ['torch', null]);
    M.until(lit + 0.1, { pose: 'light_high', heading: h, props: ['torch', null] });
    climb(M, q, false, 'climb_torch', ['torch', null]);
    M.walk([out(2.2), [300, LY < 330 ? 312 : 349, Z0], OIL_DOOR, [OIL_DOOR[0], 303, Z0]], { pose: 'torch_walk', props: ['torch', null], speed: 1.25 });
    return M.hide(M.now() + 0.01);
  });
  const lighters = LIGHTER.map((L, i) => {
    const t0 = e - 0.95 + 0.07 * i, go = e + LIT + (4 * i + 4) * EACH - UP_MIN + 0.2, pr = ['torch', null], M = Script.from(t0, [OIL_DOOR[0], 302.5, Z0], 0, 'lighter').exact();
    M.walk([OIL_DOOR, [306, L[1] < 330 ? 313 : 348, Z0], L], { pose: 'torch_walk', props: pr });
    // he turns to the side a climber comes from
    for (let j = 0; j < 4; j++) { const s = j === 0 || j === 3 ? 0 : 180; M.until(e + LIT + (4 * i + j) * EACH - UP_MIN - 0.32 + sec(4), { pose: 'torch', heading: s, props: pr }); }
    M.until(Math.max(go, M.now()), { pose: 'torch', heading: 270, props: pr }).walk([[306, L[1] < 330 ? 313 : 348, Z0], OIL_DOOR, [280, 303, Z0]], { pose: 'torch_walk', props: pr });
    return M.hide(M.now() + 0.01);
  });
  return { e, men, lighters, props };
}
/** three who sit by the heap of worn linen and roll wicks (Sukkah 5:3), near the oil chamber ⚙ */
const WICKS = { heap: [296, 317.5], light: [293.2, 316, 60], from: -1.4, each: 1.4, n: 6 };
WICKS.men = [305, 42, 175].map((b) => { const a = MathUtils.degToRad(b); return [WICKS.heap[0] + 1.5 * Math.sin(a), WICKS.heap[1] + 1.5 * Math.cos(a), (b + 180) % 360]; });
/** where his wicks lie: at his left */
const wickHeap = ([x, y, h]) => ahead([x, y, Z0], h, 0.33, -0.34, Z0);
/** he rolls a wick, lays it with the others and takes the next strip; when he has his six he sits and looks up at the lamps ⚙ */
function rollWicks(k, S, e, t) {
  const lay = clipMin('lay_wick');
  WICKS.men.forEach(([x, y, h], i) => {
    const u = t - e - WICKS.from - i * 0.4, c = Math.floor(u / WICKS.each), w = u - c * WICKS.each - (WICKS.each - lay), s = S.wicks.slot(i).show().place(x, y, Z0).heading(h), q = w / lay;
    if (u < 0 || c < WICKS.n && w < 0) s.pose('twist_wick').prop('wick_strip');
    else if (c >= WICKS.n) s.pose('sit_floor').prop(null);
    else s.pose('lay_wick', q).prop(q < WICK.lay || (q > WICK.take && c < WICKS.n - 1) ? 'wick_strip' : null);
  });
}
const wickItems = (e, until) => WICKS.men.flatMap((m, i) => Array.from({ length: WICKS.n }, (_, c) => {
  const at = (j) => e + WICKS.from + i * 0.4 + (j + 1) * WICKS.each - clipMin('lay_wick') * (1 - WICK.lay), p = wickHeap(m);
  return { name: `wicks_${c + 1}`, show: [at(c), c < WICKS.n - 1 ? at(c + 1) : until], keys: [{ t: at(c), X: p[0], Y: p[1], Z: Z0, h: m[2] + 90 }] };
}));

// ------------------------------------------------------------------------------------------------ the dance
const MID = [322, 330.5], RAD = 3.5 / AMAH, P_MIN = 0.4, WALK = 16, HALF = Math.PI;       // a round of the figure: 24 s, half the ring in 16 s, then in their places
/** dancer i of n: a function of the clock that goes on through midnight (1440 minutes hold whole rings) */
function dancer(slot, i, n, t, ctx) {
  const c = t / P_MIN, turn = Math.floor(c), s = (c - turn) * P_MIN * 60, w = Math.min(1, s / WALK), base = (i / n) * Math.PI * 2;
  const a = base + (turn % 2) * HALF + w * HALF, X = MID[0] + RAD * Math.cos(a), Y = MID[1] + RAD * Math.sin(a);
  const tangent = 360 - MathUtils.radToDeg(a), rest = s - WALK, L = 24 - WALK;
  slot.show().place(X, Y, Z0);
  if (rest < 0) slot.heading(tangent).pose('dance_round', ctx.people.util.phaseFor(slot.ensure(), 'dance_round', (turn * HALF + w * HALF) * RAD * AMAH));
  else {
    const kIn = smooth01(rest / 0.9) * (1 - smooth01((rest - L + 0.9) / 0.9)), leap = (i + turn) % 3 === 0;
    slot.heading(tangent - 90 * kIn).pose(leap ? 'dance_leap' : 'dance_step', frac(rest / (leap ? 1.3334 : 1.6) + (leap ? 0 : (i % 2) * 0.5)));
  }
}
const smooth01 = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

/** the eight torches: every THREE minutes from the first, SHOW seconds long ⚙ */
export const SHOWS = { first: 1, every: 3, sec: 60 };
const _q = new Quaternion(), _q2 = new Quaternion(), _e = new Euler(), _v = new Vector3(), _w = new Vector3();
function eightTorches(S, on, T, h) {
  const { tau, dwell, N } = JUGGLE, n = N / 2, d = dwell / tau, stop = SHOWS.sec - n * tau * 1.5;
  const at = m2w(MID[0], MID[1], Z0, _w), yaw = -MathUtils.degToRad(h);
  _q2.setFromAxisAngle(_v.set(0, 1, 0), yaw);
  for (let i = 0; i < N; i++) {
    const a = (S.eight[i] ||= S.ctx.people.spawnProp('torch_thrown', { seed: 0x9500 + i }));
    if (!a) continue;
    if (a._on !== on) { a._on = on; a.setVisible(on); }
    if (!on) continue;
    // its round of n hand turns: caught at u = 0, thrown at u = d. Before its first throw and after its last catch it lies in the fan
    const side = i % 2 ? 'l' : 'r', k = i >> 1, x = T / tau + (side === 'l' ? 0.5 : 0) - k, u = x - n * Math.floor(x / n), thrown = T + (d - u) * tau, round = n * tau;
    const F = FAN(k), free = u >= d && thrown >= 0 && thrown < stop;
    let p, lean, f = 1;
    if (free) { const q = JUGGLE.torch(i, T); p = q.p; lean = q.a; f = 0; } else {
      const q = JUGGLE.hand(side, frac(T / tau)); p = q.p; lean = q.lean;
      if (u < d && thrown >= 0) {
        if (thrown < round) f = 1 - smooth01(u / d);                                   // out of the fan to be thrown first
        else if (thrown < stop) f = 0;
        else if (thrown - round < stop) f = smooth01(u / d);                           // caught for the last time
      }
    }
    _e.set(-MathUtils.degToRad(lean), 0, 0);
    _q.setFromEuler(_e);
    _v.set(F.x * f, 0, F.z * f).applyQuaternion(_q).add(p);
    if (f > 0) _q.multiply(_qz.setFromAxisAngle(_vz, MathUtils.degToRad(F.tilt * f)));
    _q.premultiply(_q2);
    _v.applyQuaternion(_q2).add(at);
    _v2.set(0, -0.3, 0).applyQuaternion(_q);                          // a free torch is drawn standing on its butt (props.js)
    a.object3D.position.copy(_v).add(_v2); a.object3D.quaternion.copy(_q);
    a.object3D.userData.posed = true;
    if (a._placed) a._placed(); else a.object3D.updateMatrix();
  }
}
const _qz = new Quaternion(), _vz = new Vector3(0, 0, 1), _v2 = new Vector3();

// ------------------------------------------------------------------------------------------------ the Levites on the fifteen steps
const C15 = [260, 330.5];
/** by tier: how close the men stand, how many rows of them, how close the women and the Levites (1: as close as they would) */
const FILL = (sim) => { const c = sim.crowdScale ?? 1; return c < 0.5 ? { men: 0.68, rows: 3, women: 0.55, behind: 0, levites: 0.72 } : c < 0.9 ? { men: 0.9, rows: 4, women: 0.8, behind: 0.3, levites: 0.86 } : { men: 1, rows: 6, women: 1, behind: 0.7, levites: 1 }; };
/** a crowd at given places [X, Y, Z, heading], the first ones first when the budget is short */
const standing = (sim, at, roles, seed, spec = {}) => sim.crowd({ roles, seed, count: at.length / (sim.crowdScale || 1), points: at.map(([X, Y, Z, heading]) => ({ pos: [X, Y, Z], heading })), pose: 'stand', ...spec });
/** where a tour's visitor stands among them */
const PLACES = [[315.6, 319.4], [329.6, 320.2], [269.3, 325.2]], room = (X, Y) => PLACES.every(([x, y]) => Math.hypot(X - x, Y - y) > 1.7);
const ONLOOKER = { coarse: 0.5 };                 // most of them are drawn as cheap figures: who acts is what is looked at
const dither = (i, k = 0) => frac(Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453) - 0.5;    // -½ … ½, the same on every run

// Sukkah 5:4: "with lyres and harps and cymbals and trumpets and instruments of song without number, on the fifteen steps".
// Four rows on the half-round flight, an open way down the middle for the two with the trumpets at cockcrow ⚙ the rows.
const ROWS15 = [[16.3, 'kinnor', 'nevel', 'kinnor'], [14.6, 'nevel', 'kinnor', 'sing'], [12.9, 'sing', 'kinnor', 'nevel'], [11.2, 'sing', 'nevel', 'sing']], AISLE = 3.4;
// one by one, since they strike and blow with what is heard: row, side of the way, place from it
const SOLO = [['cymbal', 0, 1, 1], ['trumpet', 1, -1, 1], ['chalil', 0, -1, 2], ['kinnor', 0, 1, 0], ['nevel', 0, -1, 0], ['trumpet', 1, 1, 1], ['cymbal', 0, -1, 3], ['chalil', 1, 1, 3], ['cymbal', 2, -1, 2], ['cymbal', 2, 1, 3]];
function seats(close) {
  const by = { kinnor: [], nevel: [], sing: [] }, solo = new Map(SOLO.map(([inst, r, side, i], q) => [`${r},${side},${i}`, { inst, q }])), one = [];
  ROWS15.forEach(([R, ...kinds], r) => {
    const a0 = Math.asin(AISLE / R) + ((r & 1) * 0.5) / R, wide = MathUtils.degToRad(83) - a0, n = Math.max(2, Math.round((wide * R * close) / 1.95));
    for (const side of [1, -1]) for (let i = 0; i < n; i++) {
      const a = side * (a0 + (wide * i) / (n - 1)), at = [C15[0] + R * Math.cos(a), C15[1] + R * Math.sin(a)], h = 90 - MathUtils.radToDeg(a) * 0.75, x = solo.get(`${r},${side},${i}`);
      if (!room(...at)) continue;
      if (x) one[x.q] = { inst: x.inst, at, h }; else by[kinds[(i + (side > 0 ? 0 : 1)) % kinds.length]].push([...at, h + 5 * dither(i, r)]);
    }
  });
  return { by, one: one.filter(Boolean) };
}
const TOOT = 0.8, CLASH = 0.2;                    // minutes from one long blast to the next; between two strokes of the cymbal ⚙
function band(k, S, ev, playing) {
  const { t, say } = k, L15 = S.seats.one;
  L15.forEach((L, i) => {
    const s = S.band.slot(i).show().place(L.at[0], L.at[1], L.at[2]).heading(L.h);
    if (L.inst === 'cymbal') s.pose(playing ? 'play_cymbal' : 'stand', playing ? frac(t / CLASH + 0.5) : undefined).prop('cymbal');
    else if (L.inst === 'trumpet') { const u = frac(t / TOOT + (i % 2) * 0.5) * TOOT * 60; s.pose(playing && u < 3.4 ? 'blow_trumpet' : 'stand').prop('trumpet'); } else s.pose(playing ? `play_${L.inst}` : 'stand').prop(L.inst);
  });
  for (const [inst, c] of S.choir) c.show().pose(!playing ? 'stand' : inst === 'sing' ? 'sing' : `play_${inst}`);
  if (!playing) return;
  const c = Math.floor(t / 0.115), at = [274, 330.5, 11], up = (q) => [q.at[0], q.at[1], q.at[2] + 3];
  // what is heard: phrases of the flute and the lyres one after another, the cymbal and a trumpet with the men who strike and blow them
  say(`sbh-ph-${c}`, (c + 1) * 0.115, at, null, { sound: [['chalil', 'kinnor', 'nevel'][(c + 1) % 3], at] });
  const y = Math.floor(t / CLASH) + 1; say(`sbh-cy-${y}`, y * CLASH, at, null, { sound: ['cymbal', up(L15[0])] });
  const z = Math.floor(t / (TOOT / 2)) + 1; say(`sbh-tr-${z}`, (z * TOOT) / 2, at, null, { sound: ['trumpet-tekiah', up(L15[1])] });
}

// ------------------------------------------------------------------------------------------------ the people
// "All the people, men and women, come to see and to hear" (Rambam Lulav 8:14): they stand round an open floor and do not dance.
// Rows round the dance, the front ones full on every tier; open to the west, toward the Levites, and to the east, the way to the gate ⚙
const RINGS = [13.4, 15.3, 17.2, 19.3, 21.5, 23.8], OPEN = { east: 7, west: 10 };
function watchers({ men, rows }, from, to) {
  const out = [];
  for (let r = from; r < Math.min(rows, to); r++) for (const side of [1, -1]) {
    const R = RINGS[r], a0 = Math.asin(OPEN.east / R), a1 = Math.PI - Math.asin(OPEN.west / R), n = Math.round(((a1 - a0) * R * men) / (1.5 + 0.06 * r));
    for (let i = 0; i < n; i++) {
      const j = i + r * 40 + (side > 0 ? 400 : 0), q = R + 0.5 * dither(j, 1), a = side * (a0 + ((a1 - a0) * (i + 0.5 + 0.25 * dither(j))) / n), X = MID[0] + q * Math.cos(a), Y = MID[1] + q * Math.sin(a);
      if (room(X, Y)) out.push([X, Y, Z0, headingOf(X, Y, ...MID) + 26 * dither(j, 2)]);
    }
  }
  return out;
}
// the women above (Sukkah 51b–52a; Middot 2:5), a full row close to the parapet, so that they are seen from the waist up, some behind them
const GALLERY = [[[305.2, 394.95], [351.2, 394.95], [0, 1]], [[305.2, 266.05], [351.2, 266.05], [0, -1]], [[391.95, 308.3], [391.95, 321], [1, 0]], [[391.95, 340], [391.95, 352.8], [1, 0]]];
// The front row stands on a step of two tefachim along it, so ten tefachim of parapet are left before them ⚙
const STEP_UP = 1 / 3;
function steps(b) {
  for (const [A, B, [ax, ay]] of GALLERY) { const x = [A[0] - 0.7 * ax, B[0] + 0.8 * ax], y = [A[1] - 0.7 * ay, B[1] + 0.8 * ay]; b.box([Math.min(...x), Math.min(...y), 16], [Math.max(...x), Math.max(...y), 16 + STEP_UP], 'cedar'); }
}
function above({ women, behind }) {
  const out = [[], []];
  GALLERY.forEach(([A, B, away], g) => [women, behind].forEach((close, row) => {
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.round((L * close) / 1.3);
    for (let i = 0; i < n; i++) {
      const j = i + g * 60 + row * 300, u = (i + 0.5 + 0.25 * dither(j)) / n, d = row * 1.7 + 0.2 * (dither(j, 1) + 0.5), X = A[0] + (B[0] - A[0]) * u + away[0] * d, Y = A[1] + (B[1] - A[1]) * u + away[1] * d;
      out[row].push([X, Y, row ? 16 : 16 + STEP_UP, headingOf(X, Y, MID[0] + (X - MID[0]) * 0.4, MID[1]) + 24 * dither(j, 2)]);
    }
  }));
  return out[0].concat(out[1]);
}
const EARLY = 4;                                  // rows that leave the ladders' and the jars' way free while the lamps are lit; the rest come after
function people(S, all = true) { S.men.show().pose('stand'); S.women.show().pose('stand'); if (all) S.late?.show().pose('stand'); }

// ------------------------------------------------------------------------------------------------ cockcrow
const GATE_E = 392.6;
/** minutes into sbh-cockcrow (FESTIVAL_ACTIONS): the blasts at the gate, on the tenth step, in the court, on the way (two), the turning west */
export const CROW = { gate: 0.6, tenth: 1.4, court: 2.2, way: [3.05, 3.9], turn: 4.85, leave: 9 };
function planCrow(k, ev, S) {
  const e = ev.t0, props = ['trumpet', null], T = { e, sets: [CROW.gate, CROW.tenth, CROW.court, ...CROW.way].map((x) => e + x) };
  const st = (X, Y) => [X, Y, k.own.P.steps15Z(X, Y)];
  T.priests = [-1, 1].map((s) => {
    const y = 330.5 + s * 1.5, M = Script.from(e - 1.2, [251, 330.5 + s * 1.5, 13.5], 90, 'crow');
    const tenth = 260 + 12.72, stops = [[262.5, y, 13.5], st(tenth, y), [279.5, y, Z0], [316, y, Z0], [352, y, Z0]];
    stops.forEach((p, i) => {
      M.walkAt(T.sets[i] - 0.05, i === 1 ? [st(270.6, y), p] : i === 2 ? [st(277.3, y), p] : [p], { props, speed: 0.95, wait: { pose: 'stand', heading: 90, props } });
      M.until(T.sets[i], { pose: 'stand', heading: 90, props }).until(T.sets[i] + SET - sec(0.5), { pose: 'blow_trumpet', heading: 90, props }).act(sec(0.6), { pose: 'stand', heading: 90, props });
    });
    M.walkBy(e + CROW.turn - 0.1, [[GATE_E, y, Z0]], { props }).until(e + CROW.leave, { pose: 'stand', heading: 270, props, turn: 0.04 });
    return M.walk([[405, y, Z0]], { props }).hide(M.now() + 0.01);
  });
  // the people come after them from the court; at the gate they turn too
  const n = lean(k.sim) ? 8 : 18;
  T.people = Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / 3), y = 330.5 + ((i % 3) - 1) * 2.7 + (r % 2 ? 0.7 : -0.5), back = 5 + 2.7 * r, from = [297 - 2.4 * r, 330.5 + ((i % 3) - 1.02) * 8.5 + (i % 3 === 1 ? (r % 2 ? 6 : -6) : 0), Z0];
    const M = Script.from(e - 1, from, 270, 'after').exact(), go = T.sets[2] + SET + 0.05 + ((from[0] - 279.5) * AMAH) / 57;
    M.until(go, { pose: 'stand', heading: headingOf(from[0], from[1], 268, 330.5), sway: 6, seed: i });
    M.walkBy(T.sets[3] + 0.02 * r, [[from[0] + 4, y, Z0], [316 - back + (r > 4 ? 1 : 0), y, Z0]], {}).until(T.sets[3] + SET + 0.03 * r, { pose: 'stand', heading: 90 });
    M.walkBy(T.sets[4] + 0.02 * r, [[352 - back, y, Z0]], {}).until(T.sets[4] + SET + 0.03 * r, { pose: 'stand', heading: 90 });
    M.walkBy(e + CROW.turn - 0.06 + 0.02 * r, [[GATE_E - back, y, Z0]], {}).until(e + CROW.leave + 0.08 + 0.05 * r, { pose: 'stand', heading: 270, sway: 3, seed: i, turn: 0.05 });
    return M.walk([[405, y, Z0]], {}).hide(M.now() + 0.01);
  });
  return T;
}

const dancing = (late) => ({
  lead: 0, lag: 0,
  update(k, m, S, ev) {
    const { sim, ctx, t, say } = k, O = k.own;
    for (const q of BOWLS) sim.fireWant(q.id, 1);
    people(O); band(k, O, ev, true);
    const n = lean(sim) ? 7 : 12;
    for (let i = 0; i < n; i++) dancer(O.dancers.slot(i).prop('torch'), i, n, t, ctx);
    const x = (m - SHOWS.first) / SHOWS.every, j = Math.floor(x), T = (x - j) * SHOWS.every * 60, on = x >= 0 && T < SHOWS.sec, J = O.juggler.slot(0), h = 270 + 40 * Math.sin(j * 2.4);
    J.show().place(MID[0], MID[1], Z0).heading(h).pose(on ? 'juggle' : 'juggle_hold', on ? frac(T / JUGGLE.tau) : undefined);
    const key = on ? 'none' : 'torches_4';
    if (J._k !== key) { J._k = key; J.ensure().setProps(...(on ? [null, null] : ['torches_4', 'torches_4'])); }
    eightTorches(O, on, T, h);
    if (!late) { say('sbh-dance', ev.t0 + 0.5, [322, 330.5, 7], TEXT.dance, { id: 'sbh-dance', dur: 10, range: 90 }); say('sbh-steps', ev.t0 + 2.3, [272, 330.5, 10], TEXT.steps, { id: 'sbh-steps', dur: 10, range: 90 }); }
    if (j >= -1) say(`sbh-eight-${j + 1}`, ev.t0 + SHOWS.first + SHOWS.every * (j + 1) + 0.05, [322, 330.5, 7], (j + 1) % 4 ? null : TEXT.eight, { id: 'sbh-eight', dur: 10, range: 60 });
  },
  hide: (k) => eightTorches(k.own, false, 0, 0),
});

export default festivalModule({
  importance: 3,
  always: true,                                   // the lampstands stand there by day too
  bounds: [[250, 263, 6], [406, 398, 40]],
  init({ ctx, sim }) {
    addSukkotPeople(ctx);
    const F = FILL(sim), P = places(ctx), row = seats(F.levites), up = (q) => { q.splice(2, 0, P.steps15Z(q[0], q[1])); return q; };
    for (const q of row.one) q.at[2] = P.steps15Z(...q.at);
    return {
      ctx, P, eight: [], seats: row,
      fires: datedFires(ctx, BOWLS.map((q) => ({ id: q.id, kind: 'brazier', pos: q.pos, size: 1.3 }))),
      stands: datedSet(ctx, 'sbh.lampstands', (b) => { for (const [X, Y] of LAMPSTANDS) lampstand(b, X, Y); ladders(b); steps(b); }),
      men: standing(sim, watchers(F, 0, EARLY), { israelite: 6, elder: 2, levi: 0.6, child: 0.4 }, 0x9046, ONLOOKER),
      late: F.rows > EARLY ? standing(sim, watchers(F, EARLY, 9), { israelite: 6, elder: 2, child: 0.3 }, 0x9047, ONLOOKER) : null,
      women: standing(sim, above(F), { woman: 1 }, 0x9050, ONLOOKER),
      choir: Object.entries(row.by).map(([inst, at], i) => [inst, standing(sim, at.map(up), { levi: 1 }, 0x9434 + i, { coarse: 0.55, ...(inst === 'sing' ? {} : { prop: inst }) })]),
      dancers: sim.pool({ name: 'sbh-dancers', role: 'elder', count: lean(sim) ? 7 : 12, seed: 0x9400, importance: 4, scale: 1 }),
      juggler: sim.pool({ name: 'sbh-juggler', role: 'elder', count: 1, seed: 0x9420, importance: 5, scale: 1 }),
      band: sim.pool({ name: 'sbh-levites', role: 'levi', count: row.one.length, seed: 0x9430, importance: 3 }),
    };
  },
  update({ ctx, sim }, S) {
    if (S.gen !== sim.generation) { S.gen = sim.generation; const h = sim.event('fest-hallel'); if (h) maamadLulav(ctx, h.t0); }
    const occ = ctx.time.occasions || [];
    const on = occ.includes('sbh-evening') || occ.includes('sbh-night');
    S.stands.show(on); S.fires.show(on);
  },
  release: (k, S) => eightTorches(S, false, 0, 0),
  parts: {
    'sbh-lighting': {
      lead: 1.2, lag: 0,
      init: ({ ctx, sim }) => ({
        out: {}, f: [[], []], props: new FreeProps(ctx),
        climbers: sim.pool({ name: 'sbh-climbers', role: 'kohen', count: BOWLS.length, seed: 0x9440, importance: 4, scale: YOUNG, avnet: false }),
        lighters: sim.pool({ name: 'sbh-lighters', role: 'kohen', count: LIGHTER.length, seed: 0x9460, importance: 3, scale: 1, avnet: false }),
        wicks: sim.pool({ name: 'sbh-wicks', role: 'kohen', count: 4, seed: 0x9470, importance: 3, avnet: false }),
      }),
      plan(k, ev, S) { S.until = ev.t1; const T = planLighting(k, ev, S); S.props.setPlan([...T.props, ...wickItems(ev.t0, ev.t1), { name: 'worn_linen', show: [ev.t0 - 3, ev.t1], keys: [{ t: ev.t0 - 3, X: WICKS.heap[0], Y: WICKS.heap[1], Z: Z0, h: 20 }] }]); return T; },
      update(k, m, S, ev) {
        const { ctx, sim, t, say } = k, T = S.plan;
        BOWLS.forEach((q, i) => sim.fireWant(q.id, m >= LIT + i * EACH ? 1 : 0));
        runScripts(ctx, S.climbers, T.men, t, S.out, S.f[0]);
        for (let i = 0; i < BOWLS.length; i++) { const a = S.climbers.slot(i).actor; if (a) a.aloft = a.object3D.position.y > (Z0 + 0.3) * AMAH; }   // (no shadow hangs in the air under him)
        runScripts(ctx, S.lighters, T.lighters, t, S.out, S.f[1]);
        S.props.update(t);
        rollWicks(k, S, ev.t0, t);
        S.wicks.slot(3).show().place(...WICKS.light.slice(0, 2), Z0).heading(WICKS.light[2]).pose('torch').prop('torch');   // they work by his light ⚙
        people(k.own, false); band(k, k.own, ev, false);
        say('sbh-jars', ev.t0 + 0.2, [318, 330, 8], TEXT.jars, { id: 'sbh-jars', dur: 10, range: 90 });
        say('sbh-wicks', ev.t0 + 3.4, [296, 317, 7], TEXT.wicks, { id: 'sbh-wicks', dur: 9, range: 40 });
        say('sbh-light', ev.t0 + LIT + 1, [330, 330, 10], TEXT.light, { id: 'sbh-light', dur: 10, range: 100 });
      },
      hide: (k, S) => S.props.hideAll(),
    },
    'sbh-dancing': dancing(false),
    'sbh-dancing-late': dancing(true),
    'sbh-cockcrow': {
      lead: 1, lag: 20,
      init: ({ sim }) => ({
        out: {}, f: [[], []],
        priests: sim.pool({ name: 'sbh-trumpets', role: 'kohen', count: 2, seed: 0x9480, importance: 4 }),
        after: sim.pool({ name: 'sbh-followers', role: 'israelite', count: lean(sim) ? 8 : 18, seed: 0x9490, importance: 3 }),
      }),
      plan: planCrow,
      update(k, m, S, ev) {
        const { ctx, sim, t, say } = k, T = S.plan;
        for (const q of BOWLS) sim.fireWant(q.id, m > -0.01 ? 0.8 : 1);
        if (m < 0) return;                         // (the dance is still on)
        runScripts(ctx, S.priests, T.priests, t, S.out, S.f[0]); runScripts(ctx, S.after, T.people, t, S.out, S.f[1]);
        if (m < CROW.leave + 1) { people(k.own); band(k, k.own, ev, false); }
        T.sets.forEach((x, i) => say(`sbh-crow-${i}`, x, [[262, 330.5, 15], [272, 330.5, 11], [280, 330.5, 8], [316, 330.5, 8], [352, 330.5, 8]][i], [TEXT.crow, TEXT.tenth, TEXT.court][i] || null, { id: 'sbh-crow', dur: 9, range: 110, sound: ['trumpet-set', [[262, 330.5, 16], [272, 330.5, 12], [280, 330.5, 9], [316, 330.5, 9], [352, 330.5, 9]][i]] }));
        say('sbh-west', ev.t0 + CROW.turn + 0.1, [388, 330.5, 8], TEXT.west, { id: 'sbh-west', dur: 13, range: 110 });
      },
    },
  },
});
