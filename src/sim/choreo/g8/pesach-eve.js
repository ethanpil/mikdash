// The eve of Pesach (Pesachim 1:5, 5:1–10; Rambam KP 1): the two loaves on the roof of the stoa, the three groups with their
// lambs, the way home with the offering in its hide, and the washing of the court. docs/decisions/festivals.md "Pesach, the
// omer, Shavuot" says what is recorded and what is staging.
//
// A group: the people and their lambs come in until the gates shut (gates.js COURT_SHUT); a family goes to the north of the
// altar, an Israelite slaughters, a kohen receives and gives the bowl to the head of a row (rows.js); the lamb is carried to a
// hook, or hung from a staff on two men's shoulders, and flayed; its fats go to a marble table and from there up the ramp; the
// lamb is wrapped in its hide and slung behind. Four places of slaughter, one lamb every 12 seconds. The same figures come
// again as another family once they have gone back among the people.
import { BufferAttribute, Color, Group, LatheGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, Vector2 } from 'three';
import { festivalModule, CourtCrowd } from '../festival/kit.js';
import { m2w, AMAH } from '../../../core/units.js';
import { compileLater } from '../../../render/warmup.js';
import { since } from '../../lib/core.js';
import { places, rampUp, rampDown } from '../g2/places.js';
import { places as songPlaces } from '../g3/places.js';
import { Script, runScripts, evalScript, applyFigure, phaseFn, setLead, FreeProps, ahead, clipMin } from '../g2/lib.js';
import { landing } from '../../../people/contents.js';
import { addFestivalPeople } from '../../../people/festival.js';
import { STAFF_PAIR, ARMS_LOAD } from '../../../people/festival-clips.js';
import { slaughterStation, holdStation, receiveStation } from '../../../people/slaughter-clips.js';
import { restOf, standFor } from '../../lib/hands.js';
import { emptied, layThrown } from '../../lib/throw.js';
import { from } from './held.js';
import { BowlRow, FULL, ROW_HALF, ROW_TAU } from './rows.js';

const Z = 16, EY = 13.5;
const ROOF = 21.67;                               // the top of the roof's parapet, where all can see them ⚙
const LOAVES = [[247, 478.4], [253, 478.4]];
const TEXT = {
  loaves: [
    { en: 'One loaf is taken away: stop eating leaven, but do not burn it yet (Pesachim 1:5)', he: 'נִטְּלָה אַחַת, תּוֹלִין, לֹא אוֹכְלִין וְלֹא שׂוֹרְפִין' },
    { en: 'Both are taken away: now all the people burn their leaven (Pesachim 1:5)', he: 'נִטְּלוּ שְׁתֵּיהֶן, הִתְחִילוּ כָּל הָעָם שׂוֹרְפִין' },
  ],
  shut: { en: 'The court is full. They shut the gates and blow: a long blast, a broken one, a long one (Pesachim 5:5)', he: 'נִתְמַלְּאָה הָעֲזָרָה, נָעֲלוּ דַלְתוֹת הָעֲזָרָה, תָּקְעוּ הֵרִיעוּ וְתָקְעוּ' },
  rows: { en: 'A row all of silver and a row all of gold: each man takes the full bowl and gives back the empty one (Pesachim 5:5–6)', he: 'שׁוּרָה שֶׁכֻּלָּהּ כֶּסֶף כֶּסֶף, וְשׁוּרָה שֶׁכֻּלָּהּ זָהָב זָהָב… מְקַבֵּל אֶת הַמָּלֵא וּמַחֲזִיר אֶת הָרֵיקָן' },
  hallel: { en: 'The Levites say the Hallel while they slaughter. If they finish, they say it again (Pesachim 5:7)', he: 'קָרְאוּ אֶת הַהַלֵּל. אִם גָּמְרוּ שָׁנוּ' },
  staff: { en: 'Who has no hook lays a smooth staff on his shoulder and his fellow\'s, hangs the lamb on it and flays it (Pesachim 5:9)', he: 'מַנִּיחַ עַל כְּתֵפוֹ וְעַל כֶּתֶף חֲבֵרוֹ וְתוֹלֶה וּמַפְשִׁיט' },
  out: { en: 'Each man puts his Pesach in its hide and slings it behind him (Pesachim 65b)', he: 'כָּל אֶחָד וְאֶחָד נוֹתֵן פִּסְחוֹ בְּעוֹרוֹ וּמַפְשִׁיל לַאֲחוֹרָיו' },
  stop: { en: 'The channel is stopped up, and its water covers the floor (Pesachim 64a)', he: 'פּוֹקְקִין אוֹתָהּ' },
  open: { en: 'It is opened, and the floor is left clean as milk (Rambam KP 1:15)', he: 'פּוֹתְחִין אֶת הַמַּיִם וְהֵן יוֹצְאִין' },
};
/** a round loaf, 0.6 m across: far larger than a loaf is, so that it can be seen from the Mount ⚙; browner on its crown */
function loaf(X, Y) {
  const q = [[0.27, 0], [0.298, 0.03], [0.3, 0.06], [0.285, 0.095], [0.245, 0.125], [0.17, 0.146], [0.08, 0.155], [0, 0.157]].map(([r, y]) => new Vector2(r, y));
  const g = new LatheGeometry(q, 40), P = g.attributes.position, col = new Float32Array(P.count * 3), c = new Color(), p = m2w(X, Y, ROOF);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z) / 0.3, n = Math.sin(a * 5 + r * 7) * 0.5 + Math.sin(a * 11 - r * 13) * 0.3;
    P.setXYZ(i, x * (1 + 0.012 * Math.sin(3 * a)), y * (1 + 0.03 * n * r), z * (1 + 0.012 * Math.cos(2 * a)));
    c.set('#c99a5c').lerp(_crust, Math.min(1, Math.max(0, (y / 0.157) * 0.75 + 0.18 * n))).toArray(col, i * 3);
  }
  g.setAttribute('color', new BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new Mesh(g.translate(p.x, p.y, p.z), new MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }));
  m.name = 'ep.loaf:bread'; m.castShadow = true; m.receiveShadow = true;
  return m;
}
const _crust = new Color('#8a5426');

// ---------------------------------------------------------------------------------------------- the groups
/** minutes from the event's start: the first lamb, a place's next one, the last; the gates shut and open ⚙ */
const GROUPS = {
  'ep-group-1': { first: 3.1, every: 0.8, last: 25.6, open: 30, people: 1, second: 15 },
  'ep-group-2': { first: 3.1, every: 0.8, last: 23.6, open: 28, people: 1, second: 14 },
  'ep-group-3': { first: 3.1, every: 1.2, last: 15.6, open: 19, people: 0.5, second: 0 },   // few: never a second Hallel (Pesachim 5:7)
};
const TEAMS = 5, ROW_N = 8;
/** the places of slaughter: a ring of the northern court [X, Y], the row its blood goes to, its two hooks and its staff ⚙ */
const STATIONS = [
  { ring: [213, 363.5], row: 0, hooks: [2, 1], staff: [240.2, 375.8] },
  { ring: [229, 363.5], row: 1, hooks: [7, 6], staff: [240.2, 380.2] },
  { ring: [213, 367.5], row: 0, hooks: [3, 0], staff: [240.2, 384.6] },
  { ring: [229, 367.5], row: 1, hooks: [5, 4], staff: [240.2, 389] },
];
const LANE = 370.9, HANG = 377.2, EAST = 236.2;    // the ways: south of the marble tables, south of the hooks, east of the rings
const waitAt = (n) => [246.3 + (n % 2) * 3.4, 352.5 + (n >> 1) * 3.3, EY];
const S16 = (t0, p, h, name) => Script.from(t0, p, h, name).exact();

/** minutes he takes to bend to a thing on the floor, and to come up with it; his hands are at it at BEND of the gesture */
const DN = 0.045, UP = 0.035, BEND = 0.55;
/** takes up or lays down a thing on the floor before him at heading h → the minute it changes places */
function floor(S, h, before, after, pose = 'reach_down') {
  S.act(DN, { pose, phase: [0, BEND], heading: h, props: before });
  const t = S.now();
  S.act(UP, { pose, phase: [BEND, 1], heading: h, props: after });
  return t;
}
const lie = (name, pos, h, a, b) => { const q = restOf(name, pos, h, Z); return { name, show: [a, b], keys: [{ t: a, X: q.at[0], Y: q.at[1], Z: Z + 0.02, h: q.h }] }; };

/** a heavy thing goes between his arms and the floor in both hands: it is drawn on its own way (free) while he bends or
 *  rises, and in his arms from there on. at: where it lies; up: he takes it up, else he lays it down → when it left or lay */
function heave(S, items, name, at, h, up, th = h) {
  const c = ahead(S.cur, h, 0.32, 0, S.cur[2] + 0.92 / AMAH), a = { X: at[0], Y: at[1], Z: at[2], h: th }, b = { X: c[0], Y: c[1], Z: c[2], h: th };
  if (up) S.act(DN, { pose: 'reach_down', phase: [0, BEND], heading: h });
  const t = S.now(), d = up ? UP : DN, [p, q] = up ? [a, b] : [b, a];
  S.act(d, { pose: 'reach_down', phase: up ? [BEND, 1] : [0, BEND], heading: h });
  items.push({ name, show: [t, t + d], keys: [{ t, ...p }, { t, ...q, lerp: true, dur: d }] });
  if (!up) S.act(UP, { pose: 'reach_down', phase: [BEND, 1], heading: h });
  return up ? t : t + d;
}
/** one family's lamb: scripts for the owner (O), his companion (H), the lamb (L), the receiver's part, and the free props */
function visit(P, s, k, T, t0, tEnd) {
  const St = STATIONS[s], slot = s * TEAMS + (k % TEAMS), [rx, ry] = St.ring;
  const lamb = [rx + 0.15, ry + 1.05, Z], cut = slaughterStation('lamb', lamb[0], lamb[1]), hold = holdStation('lamb', lamb[0], lamb[1]), oAt = [...cut.p, Z], hAt = [...hold.p, Z];
  const third = k % 3 === 2, W = waitAt(slot), items = [];
  // (those for the western rings come in south of the rings, so they do not meet the men who carry theirs away)
  const west = rx < 220, tin = [[EAST + 4.5, 361 + (slot % 5) * 0.7, Z], ...(west ? [[EAST - 1.6, 360.4, Z], [rx + 7, 360.4, Z], [rx + 6, ry + 1.2, Z]] : [[EAST, LANE - 0.4, Z]])];
  const start = k < TEAMS ? t0 : T - 0.95;
  // ---- the owner leads the lamb in and slaughters: "an Israelite slaughters and a kohen receives" (Pesachim 5:6)
  const O = S16(start, W, 270, 'owner');
  const near = [rx + 3.2, ry + 0.9, Z];
  O.walkAt(T - 0.24, [...tin, near, oAt], { speed: 1.05, pose: 'lead_walk', zExact: false, wait: { pose: 'lead', heading: 270, zExact: false } });
  const tGo = O.steps[O.steps.length - 1].u0 + start;
  // the knife lies ready by the ring ⚙; he takes it up, and lays it back for the next man
  O.until(T - 0.195, { pose: 'lead', heading: 250 });
  O.act(DN, { pose: 'reach_down', phase: [0, BEND], heading: 180 });
  const knife = [O.now()], KN = { props: ['knife', null] };
  O.act(UP, { pose: 'reach_down', phase: [BEND, 1], heading: 180, ...KN });
  // (he turns to it and goes down on his knees: two seconds before the stroke)
  O.act(0.035, { pose: 'kneel', phase: [0.1, 0.3], heading: cut.h, turn: 0.03, ...KN }).until(T + 0.03, { pose: cut.pose, heading: cut.h, ...KN });
  knife.push(floor(O, 180, ['knife', null], null));
  // … and when the blood is taken he goes to its middle and lifts it
  const up = standFor('lamb_slain', lamb, 270, Z);
  O.until(T + 0.3, { pose: 'stand', heading: 250 });
  O.walkAt(T + 0.43 - DN, [up], { speed: 0.6, wait: { pose: 'stand', heading: 270 } });
  const LS = ['lamb_slain', null];
  heave(O, items, 'lamb_slain', [lamb[0], lamb[1], Z + 0.02], 270, true);
  O.act(0.05, { pose: 'carry_lamb', heading: 270, props: LS });
  // ---- his companion holds it
  const H = S16(start, [W[0] + 1.5, W[1] + 0.85, EY], 270, 'companion');
  H.walkAt(T - 0.13, [[EAST + 5.6, 362 + (slot % 5) * 0.7, Z], ...(west ? [[EAST - 0.8, 361.8, Z], [rx + 8.2, 361.6, Z], [rx + 7, ry + 1.8, Z]] : [[EAST + 1, LANE, Z]]), [hAt[0] + 1, hAt[1] + 0.6, Z], hAt], { speed: 1.1, zExact: false, wait: { pose: 'stand', heading: 270, sway: 8, seed: slot, zExact: false } });
  H.until(T - 0.1, { pose: 'stand', heading: hold.h }).until(T + 0.27, { pose: hold.pose, heading: hold.h });
  H.walk([[hAt[0] + 1, hAt[1] + 1.2, Z]], { speed: 0.7 });
  H.until(T + 0.42, { pose: 'stand', heading: 240 });
  // ---- the lamb: led behind him, laid down with its head to the south
  const L = S16(start, [W[0] + 0.9, W[1] - 0.95, EY], 270, 'lamb');
  L.until(tGo + 0.03, { pose: 'stand_led', heading: 262, sway: 12, seed: slot, zExact: false });
  L.walk([[EAST + 6, 361 + (slot % 5) * 0.7, Z], ...(west ? [[EAST - 0.2, 360.3, Z], [rx + 8, 360.3, Z], [rx + 7.2, ry + 1.2, Z]] : [[EAST + 1.4, LANE - 0.4, Z]]), [near[0] + 0.6, near[1] + 0.6, Z], [lamb[0] + 0.5, lamb[1] + 1.2, Z]], { until: T - 0.13, pose: 'walk_led', zExact: false });
  L.walk([lamb], { until: T - 0.14, pose: 'walk_led' });
  L.act(0.04, { pose: 'struggle', heading: 180 });
  L.until(T + 0.43, { pose: 'bound', heading: 180 });

  // ---- "they hang it and flay it" (Pesachim 5:9)
  const round = ry < 365 ? [[rx + 4.1, ry + 3, Z], [rx + 4.3, ry + 5.6, Z]] : [];   // past the next ring, where another is busy
  const props = third ? null : ['knife_flay', null];
  let tDown, hang, flayAt, flay, staff = null, knives, dish, dishAt, dishKey;      // flayAt: his place and the way he turns to the flaying knife on the floor
  if (!third) {
    const p = St.hooks[k % 3], hk = P.slaughter.hook(p), at = [hk[0], hk[1] - 1.35, Z], gx = tableGap(P, hk[0], rx);
    O.walk([[oAt[0] + 0.6, oAt[1] + 1.4, Z], ...round, [gx, LANE, Z], [gx, HANG - 1.2, Z], at], { speed: 1.15, pose: 'carry_shoulder_walk', props: ['lamb_slain', null] });
    O.act(0.04, { pose: 'carry_lamb', heading: 0, props: LS });
    const tHang = O.now();
    O.act(DN, { pose: 'reach_table', phase: [0, BEND], heading: 0 });
    hang = O.now();
    items.push({ name: 'lamb_hung', show: [tHang, hang], keys: [{ t: tHang, X: hk[0], Y: hk[1] - 0.7, Z: hk[2] - 1.1, h: 0 }, { t: tHang, X: hk[0], Y: hk[1], Z: hk[2], h: 0, lerp: true, dur: DN }] });
    O.act(UP, { pose: 'reach_table', phase: [BEND, 1], heading: 0 });
    flayAt = [at, 90]; flay = `h${p}`;
    knives = [floor(O, 90, null, props)];
    O.act(0.035, { pose: 'stand', heading: 0, turn: 0.03, props }); O.until(T + 1.5, { pose: 'flay', heading: 0, props });
    knives.push(floor(O, 90, props, null));
    // the hide comes away in his two hands, and he spreads it on the floor
    O.act(DN, { pose: 'reach_table', phase: [0, BEND], heading: 0 });
    const tHide = O.now(), HD = ['hide', null];
    O.act(UP, { pose: 'reach_table', phase: [BEND, 1], heading: 0, props: HD });
    const tSpread = floor(O, 270, HD, null), bed = restOf('hide', at, 270, Z).at;
    // his fellow holds a dish by the carcass; the fats go into it (KP 1:14)
    const dAt = [hk[0] + 1.55, hk[1] - 0.35, Z], DE = ['eimurim_empty', null], away = [dAt[0] + 0.3, dAt[1] - 1.7, Z];
    H.walk([...round.map((q) => [q[0] + 1.2, q[1], Z]), [hAt[0] + (ry < 365 ? 3 : 1.2), LANE + 0.2, Z], [gx + 0.6, LANE + 0.6, Z], [gx + 0.6, HANG - 1.6, Z], away], { speed: 1.05 });
    H.until(T + 1.42, { pose: 'stand', face: [hk[0], hk[1]], sway: 6, seed: slot + 9 });
    dish = floor(H, 90, null, DE); dishAt = [away, 90]; dishKey = `h${p}`;
    H.walk([dAt], { speed: 0.7, pose: 'carry_walk', props: DE });
    const toDish = (Math.atan2(dAt[0] - 0.7 - at[0], dAt[1] - at[1]) * 180) / Math.PI;
    O.act(DN, { pose: 'reach_table', phase: [0, BEND], heading: 0 });
    const FAT = { props: ['eimurim_held', null] };
    O.act(UP, { pose: 'reach_table', phase: [BEND, 1], heading: 0, ...FAT });
    O.act(DN, { pose: 'reach_table', phase: [0, BEND], heading: toDish, ...FAT });
    H.until(O.now(), { pose: 'carry', heading: 270, props: DE });
    H.act(0.03, { pose: 'carry', heading: 270, props: ['eimurim', null] });
    O.act(UP, { pose: 'reach_table', phase: [BEND, 1], heading: toDish });
    // off the hook, onto its hide on the floor, and tied in it (Pesachim 65b) ⚙ how
    O.act(DN, { pose: 'reach_table', phase: [0, BEND], heading: 0 });
    const tOff = O.now();                                           // (on his forearms: drawn on its own way, clear of his body)
    O.act(UP, { pose: 'carry_arms', heading: 0 });
    O.act(0.04, { pose: 'carry_arms', heading: 270 });
    const tLow = O.now(), kn = [bed[0] + 0.5 / AMAH, bed[1], Z];
    O.act(DN, { pose: 'reach_down', phase: [0, BEND], heading: 270 });
    O.act(UP, { pose: 'reach_down', phase: [BEND, 1], heading: 270 });
    O.walk([kn], { speed: 0.5 });
    O.until(T + 2.36, { pose: 'spread_grain', heading: 270 });
    tDown = O.now();
    O.walk([standFor('pesach_pack', bed, 270, Z)], { speed: 0.5 });
    O.act(DN, { pose: 'reach_down', phase: [0, BEND], heading: 270 });
    const arms = (h) => { const c = from(at, h, -ARMS_LOAD.z + 0.04, 0, ARMS_LOAD.y + 0.09); return { X: c[0], Y: c[1], Z: c[2], h: h + 90 }; };
    for (const [name, a, b] of [['lamb_hung', hang, T + 1.05], ['carcass_flaying', T + 1.05, tHide], ['carcass_hung', tHide, tOff]]) items.push({ name, show: [a, b], keys: [{ t: a, X: hk[0], Y: hk[1], Z: hk[2], h: 0 }] });
    items.push({ name: 'hide', show: [tSpread, tDown], keys: [{ t: tSpread, X: bed[0], Y: bed[1], Z: Z + 0.01, h: 270 }] });
    items.push({ name: 'lamb_carcass', show: [tOff, tDown], keys: [{ t: tOff, ...arms(0), Y: hk[1], Z: hk[2] - 1.2 }, { t: tOff, ...arms(0), lerp: true, dur: 0.02 }, { t: tOff + UP, ...arms(-90), lerp: true, dur: 0.03 }, { t: tLow, X: bed[0], Y: bed[1], Z: Z + 0.12, h: 270, lerp: true, dur: DN }] });
    items.push({ name: 'pesach_pack', show: [tDown, O.now()], keys: [{ t: tDown, X: bed[0], Y: bed[1], Z: Z + 0.02, h: 270 }] });
  } else {
    // no hook is free: the staff on his shoulder and on his fellow's
    const [cx, cy] = St.staff, d = STAFF_PAIR.apart / 2 / AMAH, x = cx - STAFF_PAIR.side / AMAH;
    O.walk([[oAt[0] + 0.8, oAt[1] + 1.6, Z], [EAST - 1, LANE, Z], [EAST, cy - d - 1, Z], [x, cy - d, Z]], { speed: 1.15, pose: 'carry_shoulder_walk', props: ['lamb_slain', null] });
    // the lamb is laid down by the staff; the two lift the staff to their shoulders with it, and lay it down again after ⚙
    O.act(0.04, { pose: 'carry_lamb', heading: 0, props: LS });
    const O2 = [x, cy - d, Z], H2 = [x, cy + d, Z], laid = heave(O, items, 'lamb_slain', lie('lamb_slain', O2, 0, 0, 0).keys.map((q) => [q.X, q.Y, q.Z])[0], 0, false);
    H.walk([[hAt[0] + 1, LANE + 0.4, Z], [EAST - 0.6, LANE + 0.6, Z], [EAST + 0.4, cy + d + 0.6, Z], H2], { until: O.now() + 0.01 });
    const KF = ['knife_flay', null];
    knives = [floor(H, 270, null, KF)];
    H.act(0.03, { pose: 'stand', heading: 180, props: KF });
    O.until(H.now(), { pose: 'stand', heading: 0 });
    O.act(DN, { pose: 'reach_down', phase: [0, BEND], heading: 0 }); H.act(DN, { pose: 'reach_down', phase: [0, BEND], heading: 180, props: KF });
    const lift = O.now();
    hang = lift + 0.03;
    const low = T + 1.55, mid = [cx, cy, Z];
    O.until(low, { pose: 'staff_bear', heading: 0 });
    H.until(low, { pose: 'staff_flay', heading: 180, props: KF });
    O.act(DN, { pose: 'reach_down', phase: [0, BEND], heading: 0 }); H.act(DN, { pose: 'reach_down', phase: [0, BEND], heading: 180, props: KF });
    const tLow = O.now();                                           // it lies on its own hide, which came away to the last
    flayAt = [H2, 270]; flay = `s${s}`;
    items.push({ ...lie('lamb_slain', O2, 0, laid, hang), keys: [lie('lamb_slain', O2, 0, laid, hang).keys[0], { ...lie('lamb_slain', O2, 0, laid, hang).keys[0], t: lift, Z: Z + 1.1, lerp: true, dur: 0.03 }] });
    staff = { lift, down: low };
    O.act(UP, { pose: 'reach_down', phase: [BEND, 1], heading: 0 });
    H.act(UP, { pose: 'reach_down', phase: [BEND, 1], heading: 180, props: KF });
    knives.push(floor(H, 270, KF, null));
    // the companion takes out its fats into the dish that stands by, the owner ties it in its hide
    H.walk([standFor('eimurim', mid, 180, Z)], { speed: 0.5 });
    H.act(DN, { pose: 'reach_down', phase: [0, BEND], heading: 180 });
    H.act(UP, { pose: 'reach_down', phase: [BEND, 1], heading: 180, props: ['eimurim_held', null] });
    dishAt = [H.cur.slice(), 90]; dishKey = `s${s}`;
    dish = floor(H, 90, ['eimurim_held', null], ['eimurim', null]);
    O.until(H.now() - 0.05, { pose: 'stand', heading: 0 });
    O.walk([[cx, cy - 0.5 / AMAH, Z]], { speed: 0.5 });
    O.until(T + 2.26, { pose: 'spread_grain', heading: 0 });
    tDown = O.now();
    O.walk([standFor('pesach_pack', mid, 0, Z)], { speed: 0.5 });
    O.act(DN, { pose: 'reach_down', phase: [0, BEND], heading: 0 });
    const zs = Z + STAFF_PAIR.y / AMAH + 0.03, dz = STAFF_PAIR.y / AMAH - 1.9;
    for (const [name, a, b] of [['lamb_hung', hang, T + 1.05], ['carcass_flaying', T + 1.05, tLow]]) items.push({ name, show: [a, b], keys: [{ t: a, X: cx, Y: cy, Z: zs - 0.03, h: 90 }, ...(b === tLow ? [{ t: low, X: cx, Y: cy, Z: zs - 0.03 - dz, h: 90, lerp: true, dur: DN }] : [])] });
    items.push({ name: 'hide', show: [tLow, tDown], keys: [{ t: tLow, X: cx, Y: cy, Z: Z + 0.01, h: 0 }] });
    items.push({ name: 'lamb_carcass', show: [tLow, tDown], keys: [{ t: tLow, X: cx, Y: cy, Z: Z + 0.12, h: 0 }] });
    items.push({ name: 'pesach_pack', show: [tDown, O.now()], keys: [{ t: tDown, X: cx, Y: cy, Z: Z + 0.02, h: 0 }] });
  }
  // ---- its fats: to the marble table, where the kohen takes them for the altar (KP 1:14: "takes out its fats")
  const tb = P.slaughter.tables[[2, 6, 3, 5][s]], tx = tb ? (tb.min[0] + tb.max[0]) / 2 : rx, tz = tb?.max[2] ?? 17.5;
  const stand = [tx, (tb?.max[1] ?? 374.25) + 0.75, Z], E = ['eimurim', null];
  H.walk([[stand[0] + (third ? 3 : 0), HANG - 1.4, Z], stand], { speed: 0.95, pose: 'carry_walk', props: E });
  const ph = 0.4, c = clipMin('reach_table');
  H.act(c * ph, { pose: 'reach_table', phase: [0, ph], heading: 180, props: E });
  const tLaid = H.now(), rest = restOf('eimurim', stand, 180, tz, true);
  H.act(c * (1 - ph), { pose: 'reach_table', phase: [0.7, 1], heading: 180 });
  items.push({ name: 'eimurim', show: [tLaid, null], keys: [{ t: tLaid, X: rest.at[0], Y: rest.at[1], Z: tz, h: 90 }] });
  // ---- wrapped in its hide and slung behind him (Pesachim 65b), and back among the people
  const PK = { props: ['pesach_pack', null] };
  O.act(UP, { pose: 'reach_down', phase: [BEND, 1], heading: O.h, ...PK });
  O.act(0.06, { pose: 'carry_shoulder', heading: O.h, ...PK });
  const home = [[EAST + 0.8, Math.min(O.cur[1], HANG), Z], [EAST + 4.6, 364.5 + (slot % 4) * 0.8, Z], [252.5, 366 + (slot % 8) * 2, EY]];
  O.walk(home, { speed: 1.2, pose: 'carry_shoulder_walk', zExact: false, ...PK });
  H.walk([[EAST + 1.8, HANG - 1, Z], [EAST + 5.4, 365.3 + (slot % 4) * 0.8, Z], [253.6, 367.4 + (slot % 8) * 2, EY]], { speed: 1.25, zExact: false });
  return { s, k, T, slot, O, H, L, items, knife, knives, flay, flayAt, dish, dishAt, dishKey, staff, oAt, tGo, tLaid, table: s, tEnd: Math.min(tEnd, Math.max(O.now(), H.now())), lead: [k < TEAMS ? t0 : start, T - 0.1] };
}
/** the gap between two of the marble tables, on the way from x0 to the hook at hx */
function tableGap(P, hx, x0) {
  const T = P.slaughter.tables;
  if (!T.length) return hx + 2;
  let best = hx + 2, d = 1e9;
  for (let i = 0; i + 1 < T.length; i++) { const g = (T[i].max[0] + T[i + 1].min[0]) / 2, q = Math.abs(g - hx) + 0.3 * Math.abs(g - x0); if (q < d) { d = q; best = g; } }
  return best;
}
/** the receiver of a place: down at its throat, up with the full bowl to the head of the row, back with an empty one */
function receiver(St, row, Ts, t0, tEnd) {
  const [rx, ry] = St.ring, lamb = [rx + 0.15, ry + 1.05], b0 = receiveStation('lamb', ...lamb), th = slaughterStation('lamb', ...lamb).throat, neck = [th[0], th[1], Z + th[2]];
  const at = [...b0.p, Z], h = b0.h, hd = row.head, v = row.vessel;
  const west = rx < row.x, side = [at[0] + (west ? 0.4 : -0.8), at[1] - 1.3, Z], give = [], EM = [v, null];
  const R = S16(t0, side, h, 'receiver');
  for (const T of Ts) {
    R.walkAt(T - 0.06, [at], { speed: 0.8, props: EM, wait: { pose: 'stand', heading: h, props: EM, sway: 5, seed: rx } });
    R.act(0.04, { pose: 'receive', phase: 0, heading: h, props: EM });
    R.act(0.26, { pose: 'receive', phase: [0, 1], heading: h, props: [landing(`${v}:blood/0>${FULL}`, ...neck), null] });
    const F = [`${v}:blood/${FULL}`, null];
    R.walk([side, [row.x - (west ? 0.6 : -0.6), hd[1] + 1.2, Z], hd], { speed: 1.1, props: F });
    R.act(0.03, { pose: 'stand', heading: 90, props: F });
    const ex = R.now() + ROW_HALF;                                  // the bowls change hands
    R.act(ROW_HALF, { pose: 'row_hand_r', phase: [0, 0.499], heading: 90, turn: 0, props: F });
    R.act(ROW_TAU * 0.34, { pose: 'row_hand_r', phase: [0.5, 0.839], heading: 90, turn: 0, props: [null, v] });
    R.act(ROW_TAU * 0.16, { pose: 'row_hand_r', phase: [0.84, 1], heading: 90, turn: 0, props: EM });
    give.push(ex);
    R.walk([[row.x - (west ? 0.6 : -0.6), hd[1] + 1.2, Z], side], { speed: 1.1, props: EM });
  }
  R.until(tEnd, { pose: 'stand', heading: h, props: EM, sway: 6, seed: ry });
  return { script: R, give };
}
/** a kohen with the fats of a few lambs: from the marble table up the ramp to the fire, and back (KP 1:14) */
function altarTrip(P, t, tb, until) {
  const x = (tb.min[0] + tb.max[0]) / 2, st = [x, tb.min[1] - 0.75, Z], a = P.altar, E = ['eimurim', null], c = clipMin('reach_table');
  const S = S16(t - 0.6, [EAST - 0.6, 352, Z], 0, 'fats');
  S.walkAt(t, [[EAST - 0.8, LANE - 1, Z], st], { props: null, wait: { pose: 'stand', heading: 300 } });
  S.act(c * 0.4, { pose: 'reach_table', phase: [0, 0.4], heading: 0 });
  const take = S.now();
  S.act(c * 0.3, { pose: 'reach_table', phase: [0.7, 1], heading: 0, props: E });
  S.walk([[EAST - 0.8, LANE - 0.6, Z], [EAST - 0.8, 302, Z], [234, 296, Z], [P.ramp.east + 3, P.ramp.foot - 2, Z], [P.ramp.east, P.ramp.foot - 0.6, Z], ...rampUp(P), [a.wk.E, a.wk.S + 0.3, a.ZT], [a.wk.E, a.greatFace[1], a.ZT]], { speed: 1.05, pose: 'carry_walk', props: E });
  const toss = S.now();
  S.once('toss', { face: [a.great.min[0] + 2, a.greatFace[1]], props: E });      // the fire has the fats from his hands on (lib/throw.js)
  const D = E.map(emptied);
  S.walk([[a.wk.E, a.wk.S, a.ZT], [P.ramp.west + 4, P.ramp.head + 0.6, a.ZT], ...rampDown(P)], { speed: 1.1, props: D });
  S.walk([[P.ramp.east + 3.6, P.ramp.foot - 3.2, Z], [235.4, 296, Z], [EAST + 1, 302, Z], [EAST + 1, 352, Z]], { speed: 1.2, props: D });
  void until;
  return { S, take, toss, x };
}

function planGroup(P, id, t0) {
  const G = GROUPS[id], tEnd = t0 + G.open + 1.5, at0 = t0 - 2.6;
  const rows = [
    { x: 217, vessel: 'mizrak_silver' }, { x: 225, vessel: 'mizrak_gold' },
  ].map((r) => new BowlRow(null, 0, { ...r, y0: P.altar.yesod.max[1] + 2.9, n: ROW_N, base: [P.altar.yesod.max[1] - 0.05, P.altar.yesod.max[2] - 0.1] }));
  const visits = [], Ts = STATIONS.map(() => []);
  for (let k = 0; ; k++) {
    let any = false;
    for (let s = 0; s < STATIONS.length; s++) {
      const T = t0 + G.first + k * G.every + (s * G.every) / STATIONS.length;
      if (T > t0 + G.last) continue;
      any = true; Ts[s].push(T);
      visits.push(visit(P, s, k, T, at0, tEnd + 3));
    }
    if (!any) break;
  }
  const recv = STATIONS.map((St, s) => receiver(St, rows[St.row], Ts[s], at0 + 0.5, tEnd));
  rows.forEach((row, i) => row.setWaves(recv.flatMap((r, s) => (STATIONS[s].row === i ? r.give : []))));
  // the kohanim with the fats: each takes what lies on one table since the last came
  const trips = [], tables = [2, 6, 3, 5].map((i) => P.slaughter.tables[i]);
  if (tables.every(Boolean)) {
    for (let j = 0, t = t0 + G.first + 3.4; t < t0 + G.last + 3.6; j++, t += 0.8) trips.push({ ...altarTrip(P, t, tables[(j * 2 + (j >> 1)) % 4], tEnd), table: (j * 2 + (j >> 1)) % 4 });
  }
  const items = [];
  for (const v of visits) for (const it of v.items) {
    if (it.show[1] == null) { const tr = trips.find((q) => q.table === v.table && q.take > it.show[0] + 0.02); it.show = [it.show[0], tr ? tr.take : tEnd]; }
    items.push(it);
  }
  for (const r of rows) items.push(...r.items(t0 + 200));
  // what lies ready at its place between one family and the next: the knives, and the smooth staffs (Pesachim 5:9)
  const idle = (name, pos, h, uses) => { let a = at0; for (const [x, y] of uses) { items.push(lie(name, pos, h, a, x)); a = y; } items.push(lie(name, pos, h, a, tEnd)); };
  // (a dish for the fats stands by each: a third of the families, at a staff, find it by the companion's place)
  const spots = new Map(); for (const v of visits) { const q = spots.get(v.dishKey) || []; q.push(v); spots.set(v.dishKey, q); }
  for (const V of spots.values()) { let a = at0; for (const v of V) { items.push(lie('eimurim_empty', ...v.dishAt, a, v.dish)); a = v.dish + 0.6; } }
  STATIONS.forEach((St, s) => {
    const V = visits.filter((v) => v.s === s);
    if (!V.length) return;
    idle('knife', V[0].oAt, 180, V.map((v) => v.knife));
    for (const f of new Set(V.map((v) => v.flay))) { const W = V.filter((v) => v.flay === f); idle('knife_flay', ...W[0].flayAt, W.map((v) => v.knives)); }
    const [cx, cy] = St.staff, low = Z + 0.05, high = Z + STAFF_PAIR.y / AMAH + 0.03, key = (t, z) => ({ t, X: cx, Y: cy, Z: z, h: 90, lerp: true, dur: 0.045 });
    items.push({ name: 'staff_smooth', show: [at0, tEnd], keys: [key(at0, low), ...V.filter((v) => v.staff).flatMap((v) => [key(v.staff.lift, high), key(v.staff.down, low)])] });
  });
  return { G, t0, rows, visits, recv, trips, items };
}

const groupPart = (id) => ({
  lead: 2.6, lag: 1,
  plan: ({ ctx }, ev) => {
    const P = planGroup(places(ctx), id, ev.t0);
    layThrown(ctx, `pesach:${id}`, P.trips.map((q) => q.S), { pace: 0.5 });
    return P;
  },
  update(k, m, S, ev) { updateGroup(k, m, S.plan, ev, k.shared()); },
  hide: (k) => k.shared().free.hideAll(),
});

let SH = null;                      // the groups' figures: one set for the three (they never stand in the court together)
function shared({ ctx, sim }) {
  addFestivalPeople(ctx);
  const D = songPlaces(ctx);
  return {
    D, free: new FreeProps(ctx), plan: null,
    owners: sim.pool({ name: 'pesach-owners', role: 'israelite', count: STATIONS.length * TEAMS, seed: 0x9201, importance: 2, scale: 1 }),
    fellows: sim.pool({ name: 'pesach-companions', role: 'israelite', count: STATIONS.length * TEAMS, seed: 0x9231, importance: 2, scale: 1 }),
    lambs: sim.pool({ name: 'pesach-lambs', animal: 'lamb', count: STATIONS.length * TEAMS, seed: 0x9261, importance: 2, scale: 1 }),
    row: sim.pool({ name: 'pesach-rows', role: 'kohen', count: ROW_N * 2, seed: 0x9281, importance: 3, scale: 1 }),
    recv: sim.pool({ name: 'pesach-receivers', role: 'kohen', count: STATIONS.length, seed: 0x92a1, importance: 3, scale: 1 }),
    fats: sim.pool({ name: 'pesach-fats', role: 'kohen', count: 6, seed: 0x92b1, importance: 2 }),
    levites: sim.pool({ name: 'pesach-levites', role: 'levi', count: 12, seed: 0x92c1, importance: 2 }),
    flutes: sim.pool({ name: 'pesach-flutes', role: 'levi', count: 2, seed: 0x92d1, importance: 2 }),
    horns: sim.pool({ name: 'pesach-trumpets', role: 'kohen', count: 2, seed: 0x92e1, importance: 2 }),
    crowds: [
      new CourtCrowd(sim, 'israelSouth', { count: 56, seed: 60 }),
      new CourtCrowd(sim, { min: [250.8, 349], max: [254.6, 386.5], z: EY, heading: 268, shared: true }, { count: 24, seed: 61 }),
    ],
    flocks: [
      new CourtCrowd(sim, { min: [245, 266], max: [254, 310], z: EY, heading: 276 }, { count: 18, roles: { lamb: 1 }, seed: 62, room: false }),
      new CourtCrowd(sim, { min: [250.4, 350], max: [254, 386], z: EY, heading: 268, shared: true }, { count: 8, roles: { lamb: 1 }, seed: 63, room: false }),
    ],
    come: new CourtCrowd(sim, 'nikanorIn', { count: 12, seed: 64, room: false }),
    comeLambs: new CourtCrowd(sim, { min: [249, 327.2], max: [262, 333.8], z: EY, heading: 270, flow: true }, { count: 6, roles: { lamb: 1 }, seed: 65, room: false }),
    go: new CourtCrowd(sim, { min: [245, 328.4], max: [259.6, 332.6], z: EY, heading: 90, flow: true }, { count: 12, roles: { israelite: 1 }, seed: 66, room: false, prop: 'pesach_pack', pose: 'carry_slain_walk' }),
    fO: [], fH: [], fL: [], fR: [], fF: [], out: {}, out2: {},
  };
}

function updateGroup(k, m, plan, ev, S) {
  const { ctx, sim, t, say } = k, G = plan.G, D = S.D.duchan;
  if (S.plan !== plan) { S.plan = plan; S.free.setPlan(plan.items); plan.rows.forEach((r, i) => { r.pool = S.row; r.first = i * ROW_N; }); }
  // the people: they come in until the gates shut, stand with their lambs, and go out when they open
  const inside = m < G.open + 1.2;
  if (m < 1.45) { S.come.show('walk'); S.comeLambs.show('walk'); }
  if (inside) { for (const c of S.crowds) if (G.people > 0.7 || c === S.crowds[1]) c.show('stand'); if (m < G.last) for (const f of S.flocks) if (G.people > 0.7 || f === S.flocks[1]) f.show('stand'); }
  if (m > G.open + 0.3) S.go.show('carry_slain_walk');
  // the rows and the four who receive
  if (m > -1.5 && m < G.open + 1.3) {
    for (const r of plan.rows) r.update(t);
    runScripts(ctx, S.recv, plan.recv.map((r) => r.script), t, S.out, S.fR);
  }
  // the families
  for (const v of plan.visits) {
    if (t < v.O.t0 || t > v.tEnd) continue;
    const i = v.slot, o = S.owners.slot(i), h = S.fellows.slot(i), l = S.lambs.slot(i);
    applyFigure(o, evalScript(v.O, t, S.out, S.fO[i] ||= phaseFn(ctx, o)));
    applyFigure(h, evalScript(v.H, t, S.out, S.fH[i] ||= phaseFn(ctx, h)));
    const L = evalScript(v.L, t, S.out2, S.fL[i] ||= phaseFn(ctx, l));
    if (L.vis) {
      if (L.zx) l.place(L.X, L.Y, L.Z); else l.placeNear(L.X, L.Y, L.Z);
      l.heading(L.h).pose(L.pose, L.ph).show();
      setLead(l, t < v.lead[1] ? o : null);
    }
  }
  plan.trips.forEach((q, j) => {
    if (t < q.S.t0 || t > q.S.now()) return;
    const f = S.fats.slot(j % 6);
    applyFigure(f, evalScript(q.S, t, S.out, S.fF[j % 6] ||= phaseFn(ctx, f)));
  });
  S.free.update(t);
  // the Levites on their platform, the flute before the altar (Arachin 2:3), two trumpets ⚙ place
  const song = m > G.first - 0.4 && m < G.last + 1.2;
  for (let i = 0; i < 12; i++) S.levites.slot(i).show().place(D.X, 330.5 + (i - 5.5) * 2.1 + (i < 6 ? -1.2 : 1.2), S.D.duchanZ(D.X)).heading(270).pose(song ? 'sing' : 'stand');
  for (let i = 0; i < 2; i++) S.flutes.slot(i).show().place(D.efX - 2.2, 330.5 + (i ? 3.2 : -3.2), Z).heading(270).prop('chalil').pose(song ? 'play_chalil' : 'stand');
  const blasts = [2.2, ...(G.second ? [G.second] : [])], blow = blasts.some((b) => m > b - 0.02 && m < b + 0.16);
  for (let i = 0; i < 2; i++) S.horns.slot(i).show().place(D.efX - 1.6, 314 + i * 1.8, Z).heading(285).prop('trumpet').pose(blow ? 'blow_trumpet' : 'stand');
  const e = ev.t0, id = ev.id;
  blasts.forEach((b, i) => say(`${id}-blast-${i}`, e + b, [240, 315, Z], i ? null : TEXT.shut, { id: 'ep-group', dur: 8, range: 90, sound: ['trumpet-set', [D.efX - 1.6, 315, 18]] }));
  say(`${id}-rows`, e + 4.6, [221, 350, Z], TEXT.rows, { id: 'ep-group', dur: 11, range: 60 });
  say(`${id}-hallel`, e + 7, [240, 330, Z], TEXT.hallel, { id: 'ep-group', dur: 9, range: 60 });
  say(`${id}-staff`, e + 10, [238, 378, Z], TEXT.staff, { id: 'ep-group', dur: 9, range: 40 });
  for (let i = 0, n = Math.floor((G.last + 1 - G.first) / 0.22); i < n; i++) say(`${id}-flute-${i}`, e + G.first + i * 0.22, [240, 330.5, Z], null, { sound: ['chalil', [D.efX - 2.2, 330.5 + (i % 2 ? 3.2 : -3.2), 17]] });
  for (let i = 0; i < 9; i++) say(`${id}-sheep-${i}`, e - 1.5 + i * 2.7, [246, 350 - (i % 3) * 30, EY], null, { sound: ['sheep', null, { kind: 'lamb' }] });
  void sim;
}

// ---------------------------------------------------------------------------------------------- the way home
const HOME = 22, HOME_EVERY = 0.12;
/** down the fifteen steps and out through the women's court: a man with the offering on his back, his people with him */
function homeWalk(i, P0) {
  const y = 330.5 + ((i * 7) % 5 - 2) * 2.2, S = Script.from(P0, [250, 330.5 + (y - 330.5) * 0.5, EY], 90, 'home');
  S.walk([[258, 330.5 + (y - 330.5) * 0.6, EY], [262, y, EY], [277.8, y, 6], [300, y, 6], [391, 330.5 + (y - 330.5) * 0.6, 6], [401.5, 330.5 + (y - 330.5) * 0.6, 6]], { speed: 1.12, pose: 'carry_shoulder_walk', props: ['pesach_pack', null] });
  return S;
}

// ---------------------------------------------------------------------------------------------- the washing
const FLOOR = { x: [199.4, 243.6], y: [264, 305] };

export default festivalModule({
  importance: 3,
  bounds: [[195, 262, 0], [402, 400, 24]],
  init: (k) => { k.shared = () => (SH ||= shared(k)); SH = null; k.shared(); return {}; },
  parts: {
    'ep-two-loaves': {
      lead: 230, lag: 1.5,                        // they lie there from the morning
      init: ({ ctx, sim }) => {
        addFestivalPeople(ctx);
        return {
          sets: LOAVES.map((at, i) => looseSet(ctx, loaf(...at))),
          man: sim.pool({ name: 'pesach-loaves', role: 'levi', count: 1, seed: 0x9391, importance: 3, scale: 1 }), fns: [], out: {},
        };
      },
      plan: ({ z }) => {
        const taken = [4, 5].map((h) => z.sunrise + (h * (z.sunset - z.sunrise)) / 12);
        // he comes over the roof to the parapet, puts his forearms under the loaf, lifts it, and goes back with it ⚙ who
        const S = taken.map((tk, i) => {
          const [X, Y] = LOAVES[i], at = [X, Y + 1.55, 20], q = Script.from(tk - 0.5, [X + 3, 490, 20], 180, 'loaf').exact();
          q.walkAt(tk - 0.03, [at], { wait: { pose: 'stand', heading: 180 } });
          q.until(tk + 0.12, { pose: 'carry_arms', heading: 180 });
          q.walk([[X + 3, 490, 20]], { speed: 0.8, pose: 'carry_arms_walk' });
          return q;
        });
        return { taken, S };
      },
      update({ ctx, t, say }, m, S) {
        S.plan.taken.forEach((tk, i) => {
          const set = S.sets[i], [X, Y] = LOAVES[i], q = S.plan.S[i], u = since(t, tk) > 720 ? -1 : since(t, tk);
          if (t > q.t0 && t < q.now()) applyFigure(S.man.slot(0), evalScript(q, t, S.out, S.fns[0] ||= phaseFn(ctx, S.man.slot(0))));
          // it lies on the parapet until his arms are under it, then on his forearms
          const held = u > 0.012 && t < q.now(), r = Math.min(1, Math.max(0, (u - 0.012) / 0.03));
          let dx = 0, dy = 0, dz = 0;
          if (held) {
            const c = from([S.out.X, S.out.Y, S.out.Z], S.out.h, ARMS_LOAD.z < 0 ? -ARMS_LOAD.z : ARMS_LOAD.z, 0, ARMS_LOAD.y);
            dx = (c[0] - X) * AMAH * r; dz = -(c[1] - Y) * AMAH * r; dy = (c[2] - ROOF) * AMAH * r;
          }
          if (held || set.off) { set.group.position.set(dx, dy, dz); set.moved(); set.off = held; }
          set.show(u < 0 || held);
          say(`ep-loaf-${i}`, tk + 0.02, [250, 480, 20], TEXT.loaves[i], { id: 'ep-loaf', dur: 9, range: 140 });
        });
      },
      hide: (k, S) => { for (const s of S.sets) s.show(false); },
    },
    'ep-group-1': groupPart('ep-group-1'),
    'ep-group-2': groupPart('ep-group-2'),
    'ep-group-3': groupPart('ep-group-3'),
    'ep-going-out': {
      lead: 0, lag: 1,
      init: ({ sim }) => ({
        men: sim.pool({ name: 'pesach-home', role: 'israelite', count: HOME, seed: 0x9301, importance: 2 }),
        kin: sim.pool({ name: 'pesach-home-kin', role: 'israelite', count: HOME >> 1, seed: 0x9331, importance: 1 }),
        women: new CourtCrowd(sim, 'womenWest', { count: 24, roles: { woman: 5, child: 1.4 }, seed: 70 }), fns: [], fk: [], out: {},
      }),
      plan: (k, ev) => { const S = Array.from({ length: HOME }, (_, i) => homeWalk(i, 0)); return { S, L: S.map((s) => s.u), e: ev.t0, end: ev.t1 }; },
      update({ ctx, t, say }, m, S) {
        const cyc = HOME * HOME_EVERY;
        S.women.show('stand');
        for (let i = 0; i < HOME; i++) {
          const u0 = m - 0.4 - i * HOME_EVERY;
          if (u0 < 0) continue;
          const u = u0 % cyc, slot = S.men.slot(i);
          if (u > S.plan.L[i]) continue;
          if (t > S.plan.end + 0.5) continue;
          const o = evalScript(S.plan.S[i], u, S.out, S.fns[i] ||= phaseFn(ctx, slot));
          applyFigure(slot, o);
          if (i % 2) continue;
          const kin = S.kin.slot(i >> 1);           // one of his company beside him
          kin.show().placeNear(o.X - 0.9, o.Y + 1.7, o.Z).heading(o.h).pose('walk', o.ph);
        }
        say('ep-out', S.plan.e + 1.2, [300, 330, 6], TEXT.out, { id: 'ep-out', dur: 9, range: 80 });
      },
    },
    'ep-washing': {
      lead: 0.5, lag: 1,
      init: ({ ctx, sim }) => ({
        film: waterFilm(ctx, 4, 3),
        men: sim.pool({ name: 'pesach-wash', role: 'kohen', count: 6, seed: 0x9361, importance: 3, avnet: false }), free: new FreeProps(ctx), fns: [], out: {},
      }),
      plan: ({ ctx }, ev, slot) => {
        void ctx;
        const e = ev.t0, S = [], items = [], BOARD = 'sluice_board', H = { props: [BOARD, null] }, by = [218.2, 264.12, Z], put = (at, a, b) => items.push({ name: BOARD, show: [a, b], keys: [{ t: a, X: at[0], Y: at[1], Z: at[2], h: 0 }] });
        // one at the outlet: he stops it, waits, and opens it again
        const A = S16(e + 0.4, [226, 270, Z], 270, 'outlet'), wall = [by[0], by[1] + 0.95, Z], mouth = [210.7, 268.62, 15.02], over = [210.7, 269.5, Z];
        const reach = (h, before, after) => { A.act(DN, { pose: 'reach_down', phase: [0, BEND], heading: h, ...before }); const t = A.now(); A.act(UP, { pose: 'reach_down', phase: [BEND, 1], heading: h, ...after }); return t; };
        A.walk([[222, 268, Z], wall], { speed: 0.9 }); put(by, e - 5, reach(180, {}, H));
        A.walk([[216, 269.6, Z], over], { speed: 0.8, pose: 'carry_walk', ...H }); const t0 = reach(180, H, {});
        A.walk([[212.6, 270.2, Z]], { speed: 0.7 }); A.until(e + 13.9, { pose: 'stand', heading: 330, sway: 12, seed: 3 });
        A.walk([over], { speed: 0.7 }); const t1 = reach(180, {}, H); put(mouth, t0, t1);
        A.walk([[216, 269.6, Z], wall], { speed: 0.8, pose: 'carry_walk', ...H }); put(by, reach(180, H, {}), ev.t1 + 30);
        A.walk([[215, 268.6, Z]], { speed: 0.8 }); A.until(ev.t1 + 1, { pose: 'stand', heading: 330, sway: 10, seed: 4 });
        S.push(A);
        // the others go about in the water and look to the floor ⚙ (clear of the ramp's foot and the hearth)
        const WAYS = [[[216, 272], [221, 270.4], [225, 272.6], [219, 273.6]], [[230, 274], [234, 271.5], [238, 275], [232, 279]], [[229.5, 284], [233, 287], [231, 292], [228.6, 289]], [[241, 279], [239, 284], [241.4, 287.5], [236.6, 283]], [[231, 298], [233.4, 302], [229.4, 303.6], [228.6, 297]]];
        WAYS.forEach((W, i) => {
          const B = S16(e - 0.4, [...W[0], Z], 200 + i * 40, 'wash');
          B.until(e + 2 + i * 0.4, { pose: 'stand', heading: 230, sway: 14, seed: i });
          for (let n = 1; B.now() < ev.t1; n++) { B.walk([[...W[n % 4], Z]], { speed: 0.55 }); B.act(0.5, { pose: 'stand', heading: (n * 97 + i * 50) % 360, sway: 12, seed: n }); }
          S.push(B);
        });
        slot.free.setPlan(items);
        return { S, e };
      },
      update({ ctx, t, say }, m, S) {
        runScripts(ctx, S.men, S.plan.S, t, S.out, S.fns); S.free.update(t);
        // it rises over the stones in 8 minutes and is gone in 4: a finger's depth ⚙
        S.film.show((i) => {
          const d = i / 12, up = Math.min(1, Math.max(0, (m - 2 - d * 5) / 3)), dn = Math.min(1, Math.max(0, (m - 14 - (1 - d) * 2) / 2));
          return up * (1 - dn);
        });
        say('ep-wash-stop', S.plan.e + 1.1, [212, 268, Z], TEXT.stop, { id: 'ep-wash', dur: 8, range: 60 });
        say('ep-wash-open', S.plan.e + 14, [212, 268, Z], TEXT.open, { id: 'ep-wash', dur: 8, range: 60 });
      },
      hide: (k, S) => { S.film.show(null); S.free.hideAll(); },
    },
  },
});
/**
 * A thin, clear layer of water over FLOOR (nx × ny squares, from the channel outward): the wet stones show through it and it
 * mirrors the sky at a low angle. show(q): q(i) 0..1 how much water lies on square i; null hides it.
 */
/** a mesh of its own that is shown, hidden and moved as a dated set is (festival/kit.js), with a material of its own */
function looseSet(ctx, mesh) {
  const group = new Group(); group.add(mesh); group.name = mesh.name.split(':')[0]; group.userData.dated = true; group.visible = false; group.matrixAutoUpdate = false; ctx.scene?.add(group);
  let ready = false, want = false;
  Promise.resolve(ctx.renderer ? compileLater(ctx, group) : null).catch(() => {}).then(() => { ready = true; group.visible = want; });
  return { group, show(b = true) { want = !!b; group.visible = want && ready; return this; }, moved() { group.userData.moves = true; group.updateMatrix(); group.updateMatrixWorld(true); return this; } };
}
function waterFilm(ctx, nx, ny) {
  const group = new Group(), W = (FLOOR.x[1] - FLOOR.x[0]) / nx, D = (FLOOR.y[1] - FLOOR.y[0]) / ny, geo = new PlaneGeometry(W * AMAH, D * AMAH).rotateX(-Math.PI / 2);
  const parts = Array.from({ length: nx * ny }, (_, i) => {
    const mat = new MeshStandardMaterial({ color: '#3a4240', roughness: 0.07, metalness: 0, transparent: true, opacity: 0, depthWrite: false });
    const mesh = new Mesh(geo, mat), p = m2w(FLOOR.x[0] + ((i % nx) + 0.5) * W, FLOOR.y[0] + (Math.floor(i / nx) + 0.5) * D, Z);
    mesh.name = 'ep.wash'; mesh.matrixAutoUpdate = false; mesh.position.set(p.x, p.y + 0.012, p.z); mesh.updateMatrix(); mesh.visible = false;
    group.add(mesh);
    return mesh;
  });
  ctx.scene.add(group);
  let ready = false;
  for (const p of parts) p.visible = true;
  Promise.resolve(ctx.renderer ? compileLater(ctx, group) : null).catch(() => {}).then(() => { ready = true; });
  for (const p of parts) p.visible = false;
  return {
    show(q) { parts.forEach((p, i) => { const v = q ? q(i) : 0; p.visible = ready && v > 0.01; p.material.opacity = 0.42 * v; }); },
  };
}

