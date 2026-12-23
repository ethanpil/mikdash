// What a man's hands do with a thing depends on the thing: a pan and the ladle are taken by their handles, a basin by its
// rim. The scripts say 'reach_down' / 'reach_table' (down by 0.4 of the clip, up again from 0.7; clips.js) and the
// changes of props; here both halves of the movement get the clip that fits what is set down or taken up between them.
import { baseProp, landing, RELEASE } from '../../people/contents.js';
import { HUMAN_CLIPS } from '../../people/clips.js';
import { SITE } from '../../data/site.js';
import { clamp } from './core.js';
import { LET_GO, emptied } from './throw.js';

const LIMB = /^(limb|entrails|eimurim|solet(_cakes)?$|chavitin$)/, LONG = /^(log|gizrin|branch|fork|magrefah|torch|shovel)/;
const SUFFIX = (n, m) => (LIMB.test(n || m || '') ? (n && m ? '_limbs' : '_limb') : /^machtah/.test(n || '') ? '_pan' : /^kaf(_covered)?$/.test(n || '') ? '_kaf' : /^(magrefah|(flesh_)?fork|trumpet)$/.test(n || '') ? '_tool' : /^bird_cage/.test(n || '') ? '_cage' : (n || '') === 'lamb_carcass' ? '_body' : /^(knife|cup_gold|hide|kuz|salt$)/.test(n || '') ? '_small' : n === 'torch' ? '_brand' : '');
const isReach = (st) => /^(reach_(down|table|low)|give)$/.test(st.pose || '');
/** a part of a bow is no bow: it is a man bending to set down or take up (a whole one, [0, 1] or left to itself, is) */
const PART = (ph) => typeof ph === 'number' || (Array.isArray(ph) && Math.abs(ph[1] - ph[0]) < 0.75);
/** the pose of a step as staged: tz = the height (amot above his own floor) of what he reaches for, when it is known */
export const handPose = (pose, phase, tz) => (pose === 'bow' && PART(phase) ? (tz > 1 ? 'reach_table' : 'reach_down') : pose);

/**
 * The phase of a gesture of the hands staged over dMin minutes, elMin into them, for a phase range [a, b]: never slower than
 * a man makes it. What he casts or pours leaves his hand at the same moment as if the step had been stretched evenly; he
 * waits before it and stands on after it.
 */
/** gestures of the hands: played at a man's own pace */
export const isGesture = (pose) => GESTURE.has(pose);
const GESTURE = new Set(['throw', 'toss', 'toss_limb', 'toss_dish', 'pour', 'pour_low', 'pour_out', 'pour_high', 'pour_into', 'pour_pan', 'strike', 'lift_lamb', 'lay_heavy', 'toss_heavy', 'daub_horn', 'daub_horn_low', 'let_fall_2', 'change_hands', 'give', 'give_on_palm', 'give_on_palm_l', 'give_limb', 'give_limbs', 'give_out', 'reach_hook_limb', 'reach_hook_limbs', ...['down', 'table', 'low'].flatMap((w) => ['', '_small', '_brand', '_pan', '_kaf', '_cage', '_body', '_limb', '_limbs', '_tool', '_tool_by'].map((s) => `reach_${w}${s}`))]);
export function gesturePhase(pose, a, b, elMin, dMin) {
  const even = a + (b - a) * (dMin > 1e-9 ? clamp(elMin / dMin) : 1);
  if (!GESTURE.has(pose)) return even;
  const own = Math.abs(b - a) / (HUMAN_CLIPS[pose].rate * 60) * 1.12;
  if (!(dMin > own * 1.05)) return even;
  const r = RELEASE[pose]?.at[0] ?? (pose[0] === 'r' ? 0.55 : CAST.test(pose) ? LET_GO : 0.5), f = clamp((r - a) / (b - a || 1));
  return a + (b - a) * clamp((elMin - f * (dMin - own)) / own);
}

/** steps: [{ pose, props: [right, left] }, …] in order; changes the pose names in place */
export function fitReaches(steps) {
  for (let i = 0; i < steps.length; i++) {
    if (!isReach(steps[i])) continue;
    // one movement: the run of reach steps from going down to coming up
    let j = i;
    const start = (st) => (Array.isArray(st.phase) ? st.phase[0] : st.phase ?? 0);
    while (j + 1 < steps.length && steps[j + 1].pose === steps[i].pose && start(steps[j + 1]) > 0.05) j++;
    let sfx = '';
    for (let q = i; q <= j && !sfx; q++) { const p = steps[q].props; if (p) sfx = SUFFIX(baseProp(p[0]), baseProp(p[1])); }
    if (/^_(small|brand)$/.test(sfx) ? !/^reach_(down|table)$/.test(steps[i].pose) : steps[i].pose === 'give' && !/^_limb/.test(sfx)) sfx = '';
    if (sfx === '_small' && (steps[i].slab === false || (steps[i].pose === 'reach_down' && !steps[i].props?.some((n) => /^(hide|kuz)/.test(n || '')) && !steps[j].props?.some((n) => /^(hide|kuz)/.test(n || ''))))) sfx = '';
    if (sfx === '_tool' && steps[i].props?.some((n) => SUFFIX(baseProp(n)) === '_tool')) sfx = '_tool_by';      // laid by, not taken up
    if (sfx) for (let q = i; q <= j; q++) steps[q].pose += sfx;
    i = j;
  }
  return steps;
}

const AMAH_M = 0.48;
/** what is left in his hands when a dish has been emptied onto the fire (the rest goes with what it carried) */
const DISH = { bowl: 'bowl', marcheshet: 'marcheshet' };
export const dishLeft = (prop) => DISH[baseProp(prop)] || emptied(prop);
/** what a vessel of the service holds, by the vessel (mizrak: from the receiving on), and how full */
const HOLDS = { mizrak_gold: ['blood', 0.8, 0], mizrak_silver: ['blood', 0.8, 0], wine_jug: ['wine', 0.85, 0], oil_flask: ['oil', 0.8, 0.45] };
const EMPTIES = /^(throw|pour|pour_low|pour_out|pour_high|pour_into)$/, CAST = /^(toss|toss_limb|toss_dish)$/;

/** where a cast or a pouring of a man at [X, Y, Z] facing h lands: on the altar's face when it is before him, else below */
function landsAt(alt, pos, h, cast) {
  const a = (h * Math.PI) / 180, dx = Math.sin(a), dy = Math.cos(a), D = (cast ? 1.5 : 0.42) / AMAH_M, [X, Y, Z] = pos;
  if (alt && Z < alt.max[2]) {
    const t = (c, d, lo, hi) => (Math.abs(d) < 1e-6 ? (c >= lo && c <= hi ? [-1e9, 1e9] : [1e9, -1e9]) : [(lo - c) / d, (hi - c) / d].sort((p, q) => p - q));
    const u = t(X, dx, alt.min[0], alt.max[0]), v = t(Y, dy, alt.min[1], alt.max[1]), near = Math.max(u[0], v[0]), far = Math.min(u[1], v[1]);
    // (the body of the altar stands an amah in from the base's edge: a cast is seen on its face, the rest runs on the base)
    if (near < far && near > 0 && near < (cast ? 6 : 2.2)) return cast ? [X + dx * (near + 0.06), Y + dy * (near + 0.06), Z + 2.45] : [X + dx * (near - 0.45), Y + dy * (near - 0.45), Z + 1];
  }
  return [X + dx * D, Y + dy * D, Z];
}

/**
 * The vessels of one man's whole itinerary given their contents, and what he casts let go. views: his steps in order, each
 * { pose, r, l (props), h, pos: [X, Y, Z] | null (walking), a, b (its phase range | NaN) }; changed in place: the prop
 * names get their contents ('mizrak_silver:blood/0.8>0.5@…'), a cast gets `drop`: { ph, r, l } = what he
 * holds from that phase on (dressSteps makes it a step of its own). A vessel whose contents the script states itself is left alone. alt: the altar's body { min, max }.
 */
export function fitVessels(views, alt = SITE.elements['altar.yesod'].box) {
  for (const hand of ['r', 'l']) for (let i = 0; i < views.length; i++) {
    const name = views[i][hand], H = HOLDS[name];
    if (!H) continue;
    let j = i, outs = 0, took = -1;
    for (; j < views.length && (views[j][hand] === name || views[j][hand === 'r' ? 'l' : 'r'] === name); j++) {
      const v = views[j];
      if (EMPTIES.test(v.pose) && !(v.b < RELEASE[v.pose].at[1])) outs++;
      if (v.pose === 'receive' && took < 0) took = j;
    }
    const [what, full, keep] = H, say = (v, str) => { if (v.r === name) v.r = str; else v.l = str; };
    let f = took >= 0 ? 0 : what === 'blood' && !outs ? 0 : full;      // carried to its place, or away, empty
    const n = outs;
    for (let q = i; q < j; q++) {
      const v = views[q];
      if (q === took) { say(v, `${name}:${what}/0>${full}`); f = full; continue; }
      if (EMPTIES.test(v.pose) && outs > 0 && !(v.b < RELEASE[v.pose].at[1])) {
        outs--;
        const g = outs ? f - (full - keep) * (v.pose === 'throw' ? 0.6 / Math.max(1, n - 1) : 1 / n) : keep, to = v.pos && v.h != null ? landsAt(alt, v.pos, v.h, v.pose === 'throw') : null;
        const str = `${name}:${what}/${f.toFixed(2)}>${Math.max(0, g).toFixed(2)}`;
        say(v, to ? landing(str, ...to) : str);
        f = Math.max(0, g);
      } else say(v, f > 0.001 ? `${name}:${what}/${f.toFixed(2)}` : `${name}:none`);
    }
    i = j - 1;
  }
  for (const v of views) {
    if (v.pose === 'throw' && v.r && !/^(mizrak|bowl|bazach|kuz|cup|dove_head|dove_crop)/.test(v.r)) v.pose = 'toss';     // no vessel: cast off the palms
    if (CAST.test(v.pose) && (v.r || v.l) && !(v.b <= LET_GO + 1e-6) && !(v.a >= LET_GO - 1e-6)) v.drop = { ph: LET_GO, r: dishLeft(v.r), l: null };
  }
  return views;
}

/**
 * Where a thing lies when a man at pos [X, Y, Z] facing heading (deg) sets it down or takes it up with reach_down or
 * reach_table: { at: [X, Y, Z], h } — a basin straight before him, a pan and the ladle with their handles to his hand, a
 * long shovel or fork across before him with its head to his right.
 * z: the height it stands on (his own floor by default). side: 1 / -1 = the one of two limbs in his right / left hand.
 */
export function restOf(prop, pos, heading, z = pos[2], table = false, side = 0) {
  const s = SUFFIX(baseProp(prop)), fwd = (table ? 0.15 : 0) + (s === '_pan' ? 0.555 : s === '_kaf' ? 0.57 : s === '_limb' ? 0.47 : s === '_tool' ? 0.36 - (table ? 0.01 : 0) : 0.41), right = side ? 0.17 * side : s === '_pan' || s === '_kaf' || s === '_tool' ? 0.1 : 0;
  const a = (heading * Math.PI) / 180, sn = Math.sin(a), cs = Math.cos(a);
  return { at: [pos[0] + (sn * fwd + cs * right) / AMAH_M, pos[1] + (cs * fwd - sn * right) / AMAH_M, z], h: heading };
}
/** … and the other way: where he stands, at the same heading, for a thing that lies at `at` */
export function standFor(prop, at, heading, z = at[2], table = false) {
  const r = restOf(prop, [0, 0, 0], heading, 0, table).at;
  return [at[0] - r[0], at[1] - r[1], z];
}

/** what he may have about him without a thing being taken up or put down where he stands */
const ABOUT_HIM = /^(handful|kometz|palm_oil|palm_blood|lot|coins|seal|sudar|staff|torch|taper|cymbal|kinnor|nevel|trumpet|shofar|chalil|migbaat|bread_piece|matzah_piece|loaf_piece|wipe_cloth|scroll|reed_pen|etrog|etrog_eaten|dove_head|dove_crop)$/;
const STILL = /^(stand|stand_hold|carry|carry_limbs|carry_limb|carry_shoulder|carry_heavy|sway|torch)$/, LOW = /^(basket|bird_cage|wine_jug|kuz|teni|folded|log|wood|clay_pot|sal_)/;
const STANDING = /^(stand|stand_hold|carry|hold_\w+)$/, PASS = 0.028;      // … and to pass a thing from hand to hand
const PRONE = /^(prostrate|kneel)/, BUSY = /^(throw|toss|pour_out|receive|give|sprinkle|daub_horn|palm_out|sprinkle_palm|anoint_\w+|change_hands|reach|lift_mitre|lead|slaughter|lay_heavy|lift_lamb|lay_wood|take_load|shoulder_load|scoop_shovel|cast_shovel|bow$)/;
const DOWN = 0.045, UP = 0.035;          // minutes a man takes to bend to a thing, and to come up with it ⚙

/** what he puts on the floor and takes up again from the same place lies there meanwhile (people's setLaid): u.laid */
function layBeside(flat) {
  for (let i = 1; i < flat.length; i++) {
    const p = flat[i - 1], u = flat[i];
    if (p.pose !== 'reach_down' || u.pose !== 'reach_down' || !u.pos || u.whole) continue;
    for (const hand of ['r', 'l']) {
      const n = p[hand];
      if (!n || u.r === n || u.l === n) continue;
      let j = i, back = -1;
      for (; j < flat.length && j < i + 14; j++) {
        const v = flat[j];
        if (v.r === n || v.l === n) { back = j; break; }
        if (v.pos && Math.hypot(v.pos[0] - u.pos[0], v.pos[1] - u.pos[1]) > 2.5) break;
      }
      if (back < 0) continue;
      const lie = { name: n, ...restOf(n, u.pos, u.h) };
      for (let q = i; q < back; q++) flat[q].laid ||= lie;
    }
  }
}

/**
 * One man's whole itinerary dressed for what his hands do, whatever engine wrote it: a part of a bow becomes a reach, a
 * thing that comes into his hands or leaves them while he stands is taken up or put down (the end or the beginning of a
 * standing step is given to it), the reaches fit what is taken, the vessels have their contents, a cast is let go in the
 * middle of its throw. views: his steps in order, each { d (minutes), still (he stands), pose, r, l, h, pos, phase: [a, b] |
 * null, table } → for each its parts [{ d, pose, r, l, phase, whole (the step itself, unchanged but for its props) }].
 */
export function dressSteps(views) {
  const out = views.map((v) => {
    const u = { ...v, r: v.r || null, l: v.l || null };
    if (u.phase) { u.pose = handPose(u.pose, u.phase, u.table && u.table !== 'hand' ? 2 : 0); u.a = u.phase[0]; u.b = u.phase[1]; }
    return [Object.assign(u, { whole: true })];
  });
  const base = (u) => [baseProp(u.r), baseProp(u.l)].filter(Boolean).map((n) => n.replace(/_empty$/, ''));
  const reach = (from, pose, a, b, d, r, l) => ({ ...from, whole: false, pose, phase: [a, b], a, b, d, r, l });
  const less = (a, b) => { const B = [...b]; return a.filter((n) => { const k = B.indexOf(n); if (k >= 0) B.splice(k, 1); return k < 0; }); };
  for (let i = 1; i < views.length; i++) {
    const P = out[i - 1], p = P[P.length - 1], v = out[i][0], had = base(p), has = base(v);
    const came = less(has, had), went = less(had, has), what = came[0] || went[0];
    // the same thing in his other hand: passed across before him
    if (!came.length && !went.length && !p.r !== !v.r && (!v.r || !v.l) && (!p.r || !p.l) && !LIMB.test(baseProp(v.r || v.l))) {
      const q = v.still && STANDING.test(v.pose) && v.d > 1.6 * PASS ? v : p.still && STANDING.test(p.pose) && p.d > 1.6 * PASS ? p : null, f = v.r ? [1, 0.5, 0.5, 0] : [0, 0.5, 0.5, 1];
      if (q) {
        const two = [reach(q, 'change_hands', f[0], f[1], PASS / 2, p.r, p.l), reach(q, 'change_hands', f[2], f[3], PASS / 2, v.r, v.l)];
        q.d -= PASS;
        if (q === v) out[i] = [...two, v]; else P.push(...two);
      }
      continue;
    }
    // taken up or put down where he bends for it, and carried in his left hand alone: it is his right that reaches, and he
    // passes it across standing (a jug or a bowl would leap from the floor into the other hand)
    if (isReach(p) && isReach(v) && !p.r && !v.r && !p.l !== !v.l && p.pose === v.pose && !LIMB.test(what)) {
      const up = !!v.l, u = up ? v : p, n = u.l, t = Math.min(PASS, 0.45 * u.d) / 2;
      u.d -= 2 * t;
      const f = up ? [0, 0.5, 0.5, 1] : [1, 0.5, 0.5, 0], two = up ? [[n, null], [null, n]] : [[null, n], [n, null]];
      const pass = [0, 1].map((k) => ({ ...reach(u, 'change_hands', f[2 * k], f[2 * k + 1], t, ...two[k]), table: undefined }));
      u.r = n; u.l = null;
      if (up) out[i] = [v, ...pass]; else P.splice(P.length - 1, 0, ...pass);
      continue;
    }
    if (p.table === 'hand' || v.table === 'hand') continue;      // (from hand to hand: he bends to no table for it)
    if (!what || [...came, ...went].every((n) => ABOUT_HIM.test(n)) || !(p.whole || !p.phase)) continue;
    if (CAST.test(p.pose) && !came.length && (p.drop ? !baseProp(p.drop.r) : v.pose === p.pose)) continue;      // (cast from his hands: nothing of it is left to lay by)
    // on the floor beside him when he bows down or kneels, his face turned from it again
    const prone = PRONE.test(v.pose) || PRONE.test(p.pose), pose = !prone && (views[i].table ?? !LOW.test(what)) ? 'reach_table' : 'reach_down';
    const long = (u) => u.still && u.d > (STILL.test(u.pose) ? 2 : 2.5) * (DOWN + UP), q = long(v) && STILL.test(v.pose) && (!p.still || STILL.test(p.pose)) ? v : long(p) && STILL.test(p.pose) ? p : long(v) && !BUSY.test(v.pose) ? v : long(p) && !BUSY.test(p.pose) ? p : null;
    // both stand there: he goes down at the end of the one step and comes up in the next, so that the thing changes hands at
    // the very minute the script gives it to the table, the hook or the floor
    const spare = (u, d) => u.still && !BUSY.test(u.pose) && !isReach(u) && u.d > 2 * d;
    if (!prone && spare(p, DOWN) && spare(v, UP) && p.pos && v.pos && Math.hypot(p.pos[0] - v.pos[0], p.pos[1] - v.pos[1]) < 0.05) {
      P.push(reach(p, pose, 0, 0.55, DOWN, p.r, p.l)); p.d -= DOWN;
      out[i] = [reach(v, pose, 0.55, 1, UP, v.r, v.l), v]; v.d -= UP;
      continue;
    }
    if (!q) continue;
    const two = [reach(q, pose, 0, 0.55, DOWN, p.r, p.l), reach(q, pose, 0.55, 1, UP, v.r, v.l)];
    if (prone && q.h != null) for (const u of two) { u.h = q.h + 80; u.turn = (q.h + 80) % 360; }
    q.d -= DOWN + UP;
    if (q === v) out[i] = [...two, v]; else P.push(...two);
  }
  const flat = out.flat();
  layBeside(flat);
  for (const u of flat) u.props = [u.r, u.l];
  fitReaches(flat);
  fitVessels(flat);
  for (const L of out) for (let q = L.length - 1; q >= 0; q--) {
    const u = L[q];
    if (!u.drop) continue;
    const a = u.a ?? 0, b = u.b ?? 1, m = clamp((u.drop.ph - a) / (b - a || 1)), own = u.phase ? u.phase : [0, 1];
    // (the pace of the whole gesture is kept: `of` = the step it is a part of, `at` = the minutes gone when this begins)
    L.splice(q, 1, { ...u, d: u.d * m, of: { d: u.d, phase: own, at: 0 } }, { ...u, d: u.d * (1 - m), r: u.drop.r, l: u.drop.l, of: { d: u.d, phase: own, at: u.d * m } });
  }
  return out;
}
/** the phase of a dressed part m minutes into it (null: the engine's own) */
export const partPhase = (u, m) => {
  const F = u.of || (u.phase ? { d: u.d, phase: u.phase, at: 0 } : null);
  return F && (isGesture(u.pose) || !u.whole || u.of) ? gesturePhase(u.pose, F.phase[0], F.phase[1], m + F.at, F.d) : null;
};
