// node src/people/dev/actions-check.mjs [--date 2026-12-22] [--from min] [--to min] [--step s] [--json file] [--only text]
// Every rite of a day, sampled densely without a browser (node-sim.mjs), each figure's pose worked out and held against what
// it is doing (docs/decisions/actions-real.md). It counts, by scene, pose and thing held:
//   slide     the bearing foot drifts over the floor (footwork.js answers for men who turn or shift where they stand)
//   glide     he is carried along in a pose that has no walk (turn: he turns on his heels like a post); footwork.js answers
//             for small shifts and turns, so with it only what is faster than 0.4 m/s counts
//   fast      he is moved faster than his legs can answer for, or a walk's stride does not match the way he goes
//   swing     something held that has no carrying pose of its own: it hangs at his side or swings with the arm
//   undrawn   something a hand is given that the pose does not draw in that hand (props.js inHands)
//   empty     a vessel that pours, throws or is carried full in this rite, with nothing in it
//   nowhere   a cast or a pouring whose landing place the script does not name, or which is out of reach
//   tempo     a gesture of the hands played far slower or faster than a man makes it
//   appears   a thing that comes into a hand or leaves it with nothing there to be taken up from or put down on
//   unseen    … his hands go to a place to take it or leave it, but nothing is seen lying there before or after
//   through   two figures in one place
//   itself    a log, a board or a shovelful of ash that comes onto the altar's piles (world/altar/wood-live.js) with no man
//             letting it go there at that minute, or that leaves a hand and comes to no pile
import { writeFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { openSim } from './node-sim.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const S = await openSim({ date: arg('date', '2026-12-22') });
if (S.errors.length) console.log(S.errors.join('\n').slice(0, 2000));
const { PoseBuilder } = await S.load('/src/people/pose.js'), { INSIDE, RELEASE } = await S.load('/src/people/contents.js');
const T0 = +arg('from', 0), T1 = +arg('to', 1440), STEP = +arg('step', 4) / 60, DT = 0.12, only = arg('only', '');
const { inHands, propAttach } = await S.load('/src/people/props.js'), held = [];
const PB = new Map(), pb = (rig) => { if (!PB.has(rig)) PB.set(rig, new PoseBuilder(rig)); return PB.get(rig); };
const F = {};
const flag = (kind, f, t, v, extra = '') => {
  const k = `${f.owner}|${f.pool}|${f.clip}|${f.prop?.name || ''}|${f.prop2?.name || ''}${extra ? `|${extra}` : ''}`;
  const o = (F[kind] ||= {})[k] ||= { n: 0, max: 0, t: +t.toFixed(3), i: f.i, at: [f.X, f.Y, f.Z].map((x) => +x.toFixed(1)) };
  o.n++; if (v > o.max) { o.max = +v.toFixed(3); o.t = +t.toFixed(3); o.i = f.i; }
};
const place = (f, p) => { const a = (-f.h * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return new Vector3(f.x + (c * p.x + s * p.z) * f.scale, f.y + p.y * f.scale, f.z + (-s * p.x + c * p.z) * f.scale); };
const pose = (f) => { const P = pb(f.rig); P.reset(); f.C.fn(P, f.rig, Number.isNaN(f.phase) ? 0 : f.phase); return P; };
const palm = (f, s) => { const P = pose(f), w = P.world(P.i(`hand_${s}`)); return place(f, new Vector3(0, -0.08, 0).applyQuaternion(w.q).add(w.p)); };
const STEPS = await S.load('/src/people/footwork.js').then(() => true, () => false);   // footwork.js: he steps round where he stands
const GW = await S.load('/src/people/giveway.js').catch(() => null);                                // giveway.js: they give way to each other
const wrapd = (x) => x - Math.round(x), angd = (a) => ((a + 540) % 360) - 180;
const TOOL = /^(knife|razor|fork|torch|trumpet|magrefah|taper|staff|key)/;
const later = [], HANDS = /^log_|_load|^lift_|^slab_|_palm|change_hands|reach|toss|give|receive|scoop|lift_mitre|hold_legs|lay_|flay|rinse|throw|cup_hands|kneel/;
// the wood and the ash as the altar draws them: what lands, when, from where, and what its man must be doing
// (altar-night makes its plan only when its hour comes: go there first, or the evening's logs are not looked at)
for (const m of [1000, 1100, 1200]) S.at(m);
const TH = S.rt.entries.find((e) => e.id === 'terumat-hadeshen')?.state?.plan, NIGHT = S.rt.entries.find((e) => e.id === 'altar-night')?.state?.plan;
const LANDS = !TH ? [] : [...TH.piles.great.lays.map((l) => ({ ...l, re: /^lay_wood/, w: 'log' })), ...TH.piles.incense.lays.map((l) => ({ ...l, re: /^lay_wood/, w: 'fig log' })),
  ...(NIGHT?.altar?.wood || []).map((l) => ({ ...l, re: /^lay_wood/, w: 'night log' })), ...TH.boards.map((l) => ({ ...l, re: /^toss_limb/, w: 'board' })), ...TH.casts.map((l) => ({ ...l, re: /^cast_shovel/, w: 'ash' }))].map((l) => ({ ...l, t: ((l.t % 1440) + 1440) % 1440 }));
const WOODEN = /^(firewood|figwood|billet)/, logs = (f) => [f.prop, f.prop2].reduce((n, p) => n + (!p || !WOODEN.test(p.name) ? 0 : /^billet/.test(p.name) ? 1 : +p.name.slice(-1)), 0);
/** what passes from his shoulder to his hand and from there to a pile, or the ash to and from his shovel, is accounted for */
const accounted = (a, b, t0, t1) => {
  const landed = (re) => LANDS.filter((l) => l.re.test(re) && l.t > t0 - 0.01 && l.t < t1 + 0.01 && Math.hypot(l.from[0] - b.X, l.from[1] - b.Y) < 3.8).length;
  if (WOODEN.test(a.prop?.name) || WOODEN.test(a.prop2?.name) || WOODEN.test(b.prop?.name) || WOODEN.test(b.prop2?.name)) { const n = logs(a) - logs(b); return n === 0 || (n > 0 && landed('lay_wood') >= n); }
  if (/^log/.test(a.prop?.name) && !b.prop) return landed('toss_limb') > 0;
  if (/^magrefah/.test(a.prop?.name) && /^magrefah/.test(b.prop?.name)) return b.prop.name === 'magrefah_ash' ? /scoop_shovel|hold_shovel/.test(b.clip) : landed('cast_shovel') > 0;
  return false;
};
const seen = new Set(), prev = new Map(), tick = new Map();
let samples = 0;
const t0 = Date.now();
for (let t = T0; t < T1; t += STEP) {
  S.at(t); const A = S.figures().filter((f) => !only || `${f.owner}|${f.pool}`.includes(only)).map((f) => ({ ...f }));
  const FP = S.props().map((p) => ({ name: p.name, x: p.X * S.AMAH, y: p.Z * S.AMAH, z: -p.Y * S.AMAH }));
  S.at(t + DT / 60); const B = new Map(S.figures().map((f) => [f.slot, { ...f }]));
  const people = [];
  for (const f of A) {
    samples++;
    if (f.animal) continue;
    people.push(f);
    const b = B.get(f.slot);
    if (b && b.clip === f.clip) {
      const dx = b.x - f.x, dz = b.z - f.z, d = Math.hypot(dx, dz), v = d / DT;
      if (f.C.stride && !Number.isNaN(f.phase)) {
        const slip = Math.abs(d - Math.abs(wrapd(b.phase - f.phase)) * f.stride) / DT, sideways = v > 0.08 ? -(dz * Math.cos((f.h * Math.PI) / 180) - dx * Math.sin((f.h * Math.PI) / 180)) / d : 1;
        if (sideways > 0.86 && slip > 0.09) flag('slide', f, t, slip);
        if (sideways <= 0.86 && v > 1.5) flag('fast', f, t, v, 'across');
        if (v > (f.clip.startsWith('run') ? 4 : 1.9)) flag('fast', f, t, v);
      } else if (!f.C.stride && v > (STEPS ? 0.4 : 0.03)) flag('glide', f, t, v);
      if (!STEPS && d < 0.01 && Math.abs(angd(b.h - f.h)) / DT > 25 && !f.C.stride) flag('turn', f, t, Math.abs(angd(b.h - f.h)) / DT);
      if (!f.C.loop && !Number.isNaN(f.phase)) { const r = Math.abs(wrapd(b.phase - f.phase)) / DT / f.C.rate; if (r > 0.01 && (r < 0.45 || r > 2.2) && !/prostrate|kneel|bow|bathe|circle_lot/.test(f.clip)) flag('tempo', f, t, r < 1 ? 1 / r : r, r < 1 ? 'slow' : 'fast'); }
    }
    const nh = inHands(f.C.name ? f.C : { ...f.C, name: f.clip }, f.prop, f.prop2, held);
    for (const [p, side] of [[f.prop, 'r'], [f.prop2, 'l']]) {
      if (!p) continue;
      let drawn = false; for (let q = 0; q < nh; q += 3) drawn ||= held[q] === p && !!propAttach(p.name, held[q + 2], held[q + 1], f.rig);
      if (!drawn) flag('undrawn', f, t, 1, p.name);
      if (/^(stand|walk|bow|run)(~\d)?$/.test(f.clip)) flag('swing', f, t, 1);
      if (INSIDE[p.name] && RELEASE[f.clip] && RELEASE[f.clip].kind !== 'fill' && !p.content && !/:none$/.test(p.str) && !/^cup_gold$/.test(p.name)) flag('empty', f, t, 1);
      if (p.content && RELEASE[f.clip] && p.f1 < p.f0 && !p.to && RELEASE[f.clip].kind !== 'sift' && RELEASE[f.clip].kind !== 'lap' && f.clip !== 'scoop_ash') flag('nowhere', f, t, 1);
      if (p.to && RELEASE[f.clip]) { const w = palm(f, side), D = Math.hypot(w.x - p.to.x, w.z - p.to.z); if (D > (RELEASE[f.clip].kind === 'throw' ? 3.4 : 1)) flag('nowhere', f, t, D, 'far'); }
    }
    // hands changing what they hold
    const q = prev.get(f.slot);
    if (q && t - q.t < STEP * 1.5) for (const [k, side] of [['prop', 'r'], ['prop2', 'l']]) {
      const a = q.f[k]?.name || null, c = f[k]?.name || null;
      if (a === c || (k === 'prop2' && f.prop?.name === a) || accounted(q.f, f, q.t, t)) continue;
      const who = a ? q.f : f, name = a || c, w = palm(who, side);
      const near = (L) => L.some((p) => p.name.replace(/_open|_l$/, '') === name.replace(/_open|_l$/, '') && Math.hypot(p.x - w.x, p.y - w.y, p.z - w.z) < 0.75);
      const hands = (L) => L.some((g) => g.slot !== f.slot && !g.animal && (g.prop?.name === name || g.prop2?.name === name) && Math.hypot(g.x - f.x, g.z - f.z) < 1.7);
      if (near(FP) || near(tick.get('fp') || []) || hands(A) || hands(tick.get('A') || [])) continue;
      later.push([{ ...f, slot: f.slot, clip: `${q.f.clip}>${f.clip}`, prop: { name: a || '-' }, prop2: { name: c || '-' } }, q.t, t]);
    }
    prev.set(f.slot, { t, f });
  }
  tick.set('fp', FP); tick.set('A', A);
  if (GW) {
    GW.begin();
    for (const f of people) f._gi = GW.add(f.x, f.y, f.z, (-f.h * Math.PI) / 180, GW.yields({ stride: f.C.stride, name: f.clip }));
    GW.giveWay();
    for (const f of people) { f.x += GW.OX[f._gi]; f.z += GW.OZ[f._gi]; }
  }
  for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
    const a = people[i], b = people[j], d = Math.hypot(a.x - b.x, a.z - b.z);
    if (d < 0.3 && Math.abs(a.y - b.y) < 1) flag('through', a, t, 0.3 - d, `${b.owner}|${b.pool}|${b.i}`);
  }
}
// the moments a thing changed hands, looked at again closely: was there a gesture of the hands between the two samples?
for (const [f, t0, t1] of later) {
  let how = f.clip;
  for (let t = t0; t <= t1 && !HANDS.test(how); t += 0.012) { S.at(t); const g = S.figures().find((x) => x.slot === f.slot); if (g) how += ' ' + g.clip; }
  flag(HANDS.test(how) ? 'unseen' : 'appears', f, t1, 1);
}
void seen;
for (const l of LANDS) {
  if (l.t < T0 || l.t >= T1) continue;
  S.at(l.t - 0.002);
  const [x, y, z] = [l.from[0] * S.AMAH, l.from[2] * S.AMAH, -l.from[1] * S.AMAH];
  const near = S.figures().filter((f) => !f.animal && l.re.test(f.clip)).map((f) => { const w = palm(f, 'r'); return [Math.hypot(w.x - x, w.y - y, w.z - z), f]; }).sort((a, b) => a[0] - b[0])[0];
  samples++;
  // (the shovel's blade is an arm's length and a shaft from the hand)
  if (!near || near[0] > (l.w === 'ash' ? 1.75 : 0.45)) flag('itself', near?.[1] || { owner: 'nobody', pool: '-', clip: l.w, X: l.from[0], Y: l.from[1], Z: l.from[2] }, l.t, near ? near[0] : 9, l.w);
}
{ const by = {}; for (const l of LANDS) { const o = (by[l.w] ||= [0, 0]); o[0]++; if (l.t >= T0 && l.t < T1) o[1]++; } console.log(`onto the altar (in the day / looked at): ${Object.entries(by).map(([k, [n, m]]) => `${k} ${n}/${m}`).join(', ')}`); }
console.log(`${arg('date', '2026-12-22')} ${S.ctx.time.dayType} ${S.ctx.time.occasions}: ${samples} figure samples, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
for (const k of ['slide', 'glide', 'turn', 'fast', 'swing', 'empty', 'nowhere', 'undrawn', 'tempo', 'appears', 'unseen', 'through', 'itself']) {
  const L = Object.entries(F[k] || {}).sort((a, b) => b[1].n - a[1].n);
  console.log(`${k.padEnd(8)} ${L.length} kinds, ${L.reduce((s, x) => s + x[1].n, 0)} samples`);
  if (process.argv.includes('--list')) for (const [n, o] of L.slice(0, +arg('max', 40))) console.log(`   ${n}  x${o.n} max ${o.max} t ${o.t} #${o.i} @${o.at}`);
}
if (arg('json')) writeFileSync(arg('json'), JSON.stringify(F));
await S.close(); process.exit(0);
