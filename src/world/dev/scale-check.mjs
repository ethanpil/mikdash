// node src/world/dev/scale-check.mjs [--built low,high] [--keep DIR] [--md file] [--all] [--only text]
// Is everything to scale? Three layers, a line a thing (docs/scale-audit.md is what it found):
//   1. the site's data (src/data/site.js) against what the sources say, in amot;
//   2. with --built, the world as it is drawn on that tier (built-soup.mjs: a browser, minutes) against both;
//   3. what is carried (people/props.js), beasts and men: their real triangles, in cm and in litres.
// A thing is 'fixed' (a source gives the size), 'least' or 'most' (a source gives a bound), or 'ours' (no source: it is only
// held to the site's data, or shown). Fails on more than 3 % off where a source fixes the size, on a bound broken, and where a
// built thing is more than 3 % off the site's data. What differs and is known (KNOWN) is printed as such and does not fail.
//
// Measures: 6 tefachim to the amah, 4 etzba'ot to the tefach (Menachot 41b). Forty se'ah are an amah by an amah by three
// (Yoma 31a), six kav to the se'ah, four log to the kav; an issaron is 43 1/5 eggs, 7 1/5 log (Eruvin 83b; Rambam Bikkurim 6:15).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { el as EL } from '../../data/site.js';
import { AMAH } from '../../core/units.js';
import { PROPS } from '../../people/props.js';
import { MeshBuilder } from '../../people/builder.js';
import { INSIDE } from '../../people/contents.js';
import { getRig } from '../../people/rig.js';
import { addFestivalPeople } from '../../people/festival.js';
import { addSukkotPeople } from '../../people/sukkot.js';

const arg = (k, d = null) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : (process.argv[i + 1] ?? true); };
const TOL = 0.03, TF = 1 / 6, ETZ = 1 / 24, CM = AMAH * 100, T = CM / 6;
const SEAH = (3 * AMAH ** 3 * 1000) / 40, KAV = SEAH / 6, LOG = KAV / 4, ISSARON = 7.2 * LOG;
const box = (id) => EL(id).box, P = (id) => EL(id).params;
const dim = (b) => b.max.map((v, k) => v - b.min[k]), mid = (b, k) => (b.min[k] + b.max[k]) / 2;
const r3 = (x) => (Array.isArray(x) ? x.map(r3).join(' x ') : typeof x === 'number' ? String(Math.round(x * 1000) / 1000) : String(x ?? '-'));

/** what differs from a source and is known: it needs a decision (docs/scale-audit.md "Proposals"), so it is said, not failed */
const KNOWN = {
  'golden altar': 'five hands to its amah by both opinions of Kelim 17:10; built at six',
  'soreg height': 'ten hands are the whole height; built as ten hands of lattice on an amah of stone',
  'even shetiyah height': 'its uneven top is a little under three fingers',
};

const rows = [];
/** fix: 'fixed' | 'least' | 'most' | 'ours'; want, data, built: numbers or lists in one unit */
const row = (group, what, src, fix, want, o = {}) => rows.push({ group, what, src, fix, want, unit: 'amot', ...o });

// ------------------------------------------------------------------------------------------------ measuring what is built
/** lines and boxes through the soup of one tier */
function ruler(S) {
  const V = S.tris, own = (m) => m.name.split(' < ')[0];
  const SOFT = /leaf|leaves|curtain|drape|parochet|wheel|rope|pishpash|screens|fire|ash[-_](cast|burn)|:ash$|burning|bread|tapuach|firewood/i;
  const hard = S.meshes.filter((m) => !SOFT.test(own(m)));
  const pick = (rx) => S.meshes.filter((m) => rx.test(own(m)));
  /** every surface a line meets, in order: distances along unit d from o */
  const hits = (o, d, ms = hard) => {
    const out = [];
    for (const m of ms) for (let i = m.a * 9; i < m.b * 9; i += 9) {
      const ax = V[i + 3] - V[i], ay = V[i + 4] - V[i + 1], az = V[i + 5] - V[i + 2], bx = V[i + 6] - V[i], by = V[i + 7] - V[i + 1], bz = V[i + 8] - V[i + 2];
      const px = d[1] * bz - d[2] * by, py = d[2] * bx - d[0] * bz, pz = d[0] * by - d[1] * bx, det = ax * px + ay * py + az * pz;
      if (Math.abs(det) < 1e-9) continue;
      const tx = o[0] - V[i], ty = o[1] - V[i + 1], tz = o[2] - V[i + 2], u = (tx * px + ty * py + tz * pz) / det;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const qx = ty * az - tz * ay, qy = tz * ax - tx * az, qz = tx * ay - ty * ax, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      out.push((bx * qx + by * qy + bz * qz) / det);
    }
    return out.sort((a, b) => a - b);
  };
  const near = (o, d, ms) => hits(o, d, ms).find((t) => t > 1e-4) ?? NaN;
  const neg = (d) => d.map((v) => -v);
  return {
    pick, hits, near,
    /** clear width between the surfaces on both sides of a point */
    gap: (o, d, rx) => { const ms = rx ? pick(rx) : hard; return near(o, d, ms) + near(o, neg(d), ms); },
    /** from the first surface of a thing to its last along a line */
    span: (o, d, rx) => { const h = hits(o, d, pick(rx)); return h.length ? h.at(-1) - h[0] : NaN; },
    /** the height of the uppermost surface under (x, y, from) */
    top: (x, y, from = 200, rx) => from - near([x + 0.013, y + 0.017, from], [0, 0, -1], rx ? pick(rx) : hard),
    /** the size of the triangles of rx that lie wholly in a box, grown by pad */
    size: (rx, b, pad = 0.2) => {
      const g = (k) => (Array.isArray(pad) ? pad[k] : pad), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const m of pick(rx)) for (let i = m.a * 9; i < m.b * 9; i += 9) {
        let inside = true;
        for (let k = 0; k < 9 && inside; k++) inside = V[i + k] >= b.min[k % 3] - g(k % 3) && V[i + k] <= b.max[k % 3] + g(k % 3);
        if (inside) for (let k = 0; k < 9; k++) { lo[k % 3] = Math.min(lo[k % 3], V[i + k]); hi[k % 3] = Math.max(hi[k % 3], V[i + k]); }
      }
      return lo[0] > 1e8 ? [NaN, NaN, NaN] : hi.map((v, k) => v - lo[k]);
    },
    /** how many separate things of rx have a corner in a box: corners nearer than r are one thing's */
    count: (rx, b, r) => {
      const at = [];
      for (const m of pick(rx)) for (let i = m.a * 9; i < m.b * 9; i += 3) if ([0, 1, 2].every((k) => V[i + k] >= b.min[k] && V[i + k] <= b.max[k]) && !at.some(([x, y]) => Math.hypot(x - V[i], y - V[i + 1]) < r)) at.push([V[i], V[i + 1]]);
      return at.length;
    },
    /** a stair between two points: [how many rises, the mean rise, the mean tread between them] */
    stair: (a, b, from) => {
      const n = 900, L = Math.hypot(b[0] - a[0], b[1] - a[1]), at = [];
      let first = null, last = null;
      for (let i = 0; i <= n; i++) {
        const f = i / n, z = from - near([a[0] + (b[0] - a[0]) * f + 0.003, a[1] + (b[1] - a[1]) * f + 0.003, from], [0, 0, -1]);
        first ??= z;
        if (last !== null && z - last > 0.3) at.push(f * L);
        last = z;
      }
      return [at.length, (last - first) / at.length, (at.at(-1) - at[0]) / (at.length - 1)];
    },
  };
}

// ------------------------------------------------------------------------------------------------ 1, 2: the place
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
/** a gate's opening: the narrowest of three depths, and the height over its sill */
const opening = (id) => (R) => {
  const b = box(id), p = P(id), s = dim(b), thin = Math.abs(s[0] - p.width) < 1e-6 && s[0] !== s[1] ? 1 : 0, w = [], h = [];
  for (const f of [0.1, 0.5, 0.9]) {
    const o = [mid(b, 0) + 0.013, mid(b, 1) + 0.017, b.min[2] + p.height * 0.42];
    o[thin] = b.min[thin] + f * s[thin];
    w.push(R.gap(o, thin ? X : Y)); h.push(R.gap(o, Z));
  }
  return [Math.min(...w), Math.min(...h)];
};
const gate = (id, what, src, fix = 'fixed', want = [10, 20]) => row('gates', what, src, fix, want, { data: [P(id).width, P(id).height], built: opening(id) });
const MG = 'Middot 2:3; Rambam BhB 5:5';
for (const [id, n] of [['mount.gate.chuldah-w', 'Chuldah gate, west'], ['mount.gate.chuldah-e', 'Chuldah gate, east'], ['mount.gate.kiponus', 'Kiponus gate'], ['mount.gate.tadi', 'Tadi gate'], ['mount.gate.shushan', 'Shushan gate'],
  ['en.gate.east', 'women\'s court, east gate'], ['azarah.gate.nikanor', 'gate of Nikanor'], ['azarah.gate.delek', 'gate of the wood'], ['azarah.gate.bechorot', 'gate of the firstborn'], ['azarah.gate.korban', 'gate of the offering'], ['azarah.gate.moked', 'gate of Beit HaMoked'], ['heichal.gate.great', 'the great gate of the Heichal']]) gate(id, n, id.startsWith('heichal') ? 'Middot 4:1' : MG);
gate('heichal.ulam.opening', 'opening of the Ulam', 'Middot 2:3, 3:7', 'fixed', [20, 40]);
for (const [id, n] of [['azarah.gate.mayim', 'Water Gate'], ['azarah.gate.nitzotz', 'Nitzotz gate']]) {
  row('gates', `${n} clear width`, MG, 'fixed', 10, { data: P(id).width, built: (R) => opening(id)(R)[0] });
  row('gates', `${n} clear height`, MG, 'fixed', 20, { data: P(id).height, built: (R) => opening(id)(R)[1] });
}
for (const [id, n] of [['azarah.gate.nikanor.wicket-n', 'wicket beside Nikanor, north'], ['azarah.gate.nikanor.wicket-s', 'wicket beside Nikanor, south']]) row('gates', n, 'none (Middot 2:6 tells of them)', 'ours', null, { data: [P(id).width, P(id).height], built: (R) => {
  const b = box(id), o = [b.max[0] - 0.4, mid(b, 1) + 0.017, b.min[2] + 3]; return [R.gap(o, Y), R.gap(o, Z)]; } });
for (const id of ['heichal.chalifot.n.wicket', 'heichal.chalifot.s.wicket']) row('gates', `wicket of the knife room, ${id.includes('.n.') ? 'north' : 'south'}: height`, 'Zevachim 55b (wickets of 8 amot)', 'fixed', 8, { data: P(id).height, built: (R) => opening(id)(R)[1] });
row('gates', 'leaf of the great gate (four)', 'Middot 4:1', 'fixed', [5, 20], { data: [P('heichal.gate.great').leafWidth, 20], built: (R) => { const s = R.size(/leaves:gold-gate/, { min: [150, 320.5, 22], max: [157.4, 326.6, 42] }, 0.3); return [Math.max(s[0], s[1]) - 0, s[2]]; } });

// --- the courts
const g2 = 'the ground';
row(g2, 'Mount, inside', 'Middot 2:1', 'fixed', [500, 500], { data: dim(box('mount.floor')).slice(0, 2), built: (R) => [R.gap([250, 230, 1.5], X, /herodian_wall/), R.gap([450, 230, 1.5], Y, /herodian_wall/)] });
row(g2, 'women\'s court', 'Middot 2:5', 'fixed', [135, 135], { data: dim(box('en.floor')).slice(0, 2), built: (R) => [R.gap([310, 350, 25], X), R.gap([310, 330, 9], Y)] });
row(g2, 'its corner chambers, inside', 'Middot 2:5', 'fixed', [40, 40], { data: P('en.chamber.oil').interior, built: (R) => { const b = box('en.chamber.nazirites'), o = [mid(b, 0) + 12, mid(b, 1) + 2, 13]; return [R.gap(o, X), R.gap(o, Y)]; } });
row(g2, 'Azarah, north to south', 'Middot 5:1', 'fixed', 135, { data: dim(box('azarah.floor'))[1], built: (R) => R.gap([238, 330, 28], Y) });
row(g2, 'Azarah, east to west', 'Middot 5:1', 'fixed', 187, { data: box('azarah.ezrat-yisrael').max[0] - box('azarah.wall.west').max[0], built: (R) => R.gap([100, 280, 33], X, /herodian_wall/) });
row(g2, 'court of Israel: depth', 'Middot 2:6, 5:1', 'fixed', 11, { data: dim(box('azarah.ezrat-yisrael'))[0], built: (R) => R.gap([250, 300.03, 14.1], X) });
row(g2, 'court of the priests: depth', 'Middot 2:6, 5:1', 'fixed', 11, { data: dim(box('azarah.ezrat-kohanim'))[0] });
row(g2, 'Ulam to altar', 'Middot 3:6, 5:1', 'fixed', 22, { data: P('altar.bein-haulam').width, built: (R) => { const h = R.hits([195, 325.03, 16.4], X, R.pick(/altar:lime/)); return 195 + h[0] - box('heichal.ulam.wall-front').max[0]; } });
const floor = (id) => P(id).floorZ;
for (const [what, src, want, data, x, y, from, z0] of [
  ['women\'s court over the Mount', 'Middot 2:3 (12 steps of ½)', 6, floor('en.floor'), 300, 290, 12, 0],
  ['court of Israel over it', 'Middot 2:5 (15 steps of ½)', 7.5, floor('azarah.ezrat-yisrael') - floor('en.floor'), 249, 300, 18, floor('en.floor')],
  ['court of the priests over the court of Israel', 'Middot 2:6', 2.5, floor('azarah.ezrat-kohanim') - floor('azarah.ezrat-yisrael'), 238, 300, 20, floor('azarah.ezrat-yisrael')],
  ['Ulam and Heichal over the Azarah', 'Middot 3:6 (12 steps of ½)', 6, floor('heichal.kodesh') - floor('azarah.floor'), 120, 336, 30, floor('azarah.floor')],
]) row(g2, `rise: ${what}`, src, 'fixed', want, { data, built: (R) => R.top(x, y, from) - z0 });
row(g2, 'soreg height', 'Middot 2:3', 'fixed', 10 * TF, { data: dim(box('mount.soreg'))[2], built: (R) => R.size(/wood_lattice/, box('mount.soreg'), 0.6)[2] + P('mount.soreg').baseHeight - 0.12 });

// --- steps
const stairs = (what, src, want, a, b, from, data = want) => row('steps', `${what}: number, rise, tread`, src, 'fixed', want, { data, built: (R) => R.stair(a, b, from) });
stairs('to the women\'s court', 'Middot 2:3', [12, 0.5, 0.5], [408, 330], [399, 330], 15, [P('mount.chel.steps').steps, 0.5, 0.5]);
stairs('the fifteen', 'Middot 2:5, 2:3', [15, 0.5, 0.5], [279, 330.5], [269, 330.5], 16, [P('en.steps15').steps, P('en.steps15').rise, P('en.steps15').tread]);
row('steps', 'the duchan: one rise of an amah and three of half', 'Middot 2:6', 'fixed', [4, 0.625], { data: [P('azarah.duchan').profile.length, 0.625], built: (R) => R.stair([245, 300], [240, 300], 20).slice(0, 2) });
row('steps', 'of the Ulam: number, rise, first riser to last', 'Middot 3:6 (an amah, an amah and a landing of three)', 'fixed', [12, 0.5, 17], { data: [P('altar.ulam-steps').steps, P('altar.ulam-steps').rise, 200 - P('altar.ulam-steps').profile.at(-1).riserX], built: (R) => { const s = R.stair([200.6, 330], [177, 330], 26); return [s[0] || NaN, s[1], s[2] * (s[0] - 1)]; } });
row('steps', 'from a court gate down to the Chel', 'Middot 2:3 (every step ½ by ½)', 'fixed', [32, 0.5, 0.5], { data: [P('azarah.gate.delek.flight').steps, 0.5, 0.5], built: (R) => R.stair([112, 241], [112, 259], 20) });
row('steps', 'the stone before the Menorah', 'Tamid 3:9 (three steps)', 'fixed', 3, { data: P('heichal.menorah').stone.steps });

// --- walls' heights
for (const [n, id, x, y] of [['Mount, south', 'mount.wall.south', 250, -2.5], ['Mount, east', 'mount.wall.east', 502.5, 100], ['Mount, west', 'mount.wall.west', -2.5, 100], ['women\'s court, north', 'en.wall.north', 310, 400.5], ['women\'s court, east', 'en.wall.east', 397.5, 300], ['Azarah, north', 'azarah.wall.north', 150, 400.5], ['Azarah, east', 'azarah.wall.east', 257.5, 290], ['Azarah, west', 'azarah.wall.west', 65.5, 300]])
  row('walls (top over the Mount)', n, n.includes('east') ? 'none (low on the east: Middot 2:4)' : 'none', 'ours', null, { data: box(id).max[2], built: (R) => R.top(x, y) });

// --- the House
const h1 = 'the House';
const room = (id, at, want, src, ks = [0, 1, 2]) => row(h1, id[0], src, 'fixed', want, { data: ks.map((k) => dim(box(id[1]))[k]), built: (R) => ks.map((k) => R.gap(at, [X, Y, Z][k])) });
row(h1, 'the House: length, breadth, height', 'Middot 4:6–7', 'fixed', [100, 100, 100], { data: [179 - 79, dim(box('heichal.ulam.wall-front'))[1], box('heichal.kalya-orev').max[2] - 16], built: (R) => [NaN, R.span([176.03, 200, 80.03], Y, /heichal:(herodian|ashlar|marble)/) - 0, R.top(156, 316, 200, /^heichal:/) - 16] });
row(h1, 'Kodesh, the amah between and the Holy of Holies: length', 'Middot 4:7', 'fixed', 61, { data: dim(box('heichal.kodesh'))[0] + dim(box('heichal.amah-traksin'))[0] + dim(box('heichal.khk'))[0], built: (R) => R.gap([110, 336, 60.5], X) });
row(h1, 'Kodesh: length, breadth, height', 'Middot 4:6–7; Yoma 52a', 'fixed', [40, 20, 40], { data: dim(box('heichal.kodesh')), built: (R) => [NaN, R.gap([130, 331, 50], Y), R.gap([130, 331, 50], Z)] });
row(h1, 'Holy of Holies: breadth, height', 'Middot 4:7', 'fixed', [20, 40], { data: dim(box('heichal.khk')).slice(1), built: (R) => [R.gap([100, 333.4, 50], Y), R.near([100, 333.4, 50], Z) + 50 - 22] });
row(h1, 'the upper chamber: length, breadth, height', 'Middot 4:6', 'fixed', [61, 20, 40], { data: dim(box('heichal.aliyah')), built: (R) => { const o = [126.7, 331.9, 80]; return [X, Y, Z].map((d) => R.gap(o, d)); } });
row(h1, 'the Ulam: depth, length', 'Middot 4:7', 'fixed', [11, 90], { data: dim(box('heichal.ulam')).slice(0, 2), built: (R) => [R.gap([168, 350.5, 58], X), R.gap([168.7, 331.9, 60], Y)] });
row(h1, 'walls: of the Ulam, east of the Heichal, round the House', 'Middot 4:7', 'fixed', [5, 6, 7], { data: [dim(box('heichal.ulam.wall-front'))[0], dim(box('heichal.wall.east'))[0], dim(box('heichal.wall.north'))[1]] });
row(h1, 'the cells: number; breadth of the lowest, the middle, the upper', 'Middot 4:3–4', 'fixed', [38, 5, 6, 7], { data: (() => { const c = ['north', 'south', 'west'].flatMap((q) => P(`heichal.taim.${q}`).cells), w = (k) => dim(c.find((q) => q.side === 'N' && q.story === k).box)[1]; return [c.length, w(1), w(2), w(3)]; })() });
row(h1, 'the winding stair, the place of the water\'s descent: breadth', 'Middot 4:7', 'fixed', [3, 3], { data: [dim(box('heichal.mesibah'))[1], dim(box('heichal.beit-horadat-hamayim'))[1]] });
row(h1, 'the five beams over the opening', 'Middot 3:7', 'fixed', [22, 24, 26, 28, 30], { data: P('heichal.ulam.lintels').beams.map((b) => b.length), built: (R) => P('heichal.ulam.lintels').beams.map((b) => R.span([179.05, 300, (b.z[0] + b.z[1]) / 2], Y, /oak_milah/)) });
row(h1, 'kalya orev, the parapet', 'Middot 4:6', 'fixed', [1, 3], { data: [dim(box('heichal.kalya-orev'))[2], dim(box('heichal.maakeh'))[2]] });
const cloth = (id) => new RegExp(`drape:${id.replace(/\./g, '\\.')}$`);
for (const [id, n] of [['heichal.parochet.outer', 'the outer parochet'], ['heichal.parochet.inner', 'the inner parochet'], ['heichal.ulam-curtain', 'the curtain of the Ulam']])
  row(h1, `${n}: height`, 'Shekalim 8:5 (forty by twenty)', 'fixed', 40, { data: P(id).size[0], built: (R) => R.size(cloth(id), box(id), 25)[2] });
row(h1, 'between the two parochot', 'Yoma 5:1', 'fixed', 1, { data: dim(box('heichal.amah-traksin'))[0] });
row(h1, 'even shetiyah height', 'Yoma 5:2', 'fixed', 3 * ETZ, { data: P('heichal.even-shetiyah').height, built: (R) => { const b = box('heichal.even-shetiyah'); let z = 0; for (let i = 0; i < 9; i++) z = Math.max(z, R.top(b.min[0] + 0.5 + 0.12 * i, mid(b, 1) + 0.1 * (i - 4), 24)); return z - 22; } });
row(h1, 'the golden vine: breadth, height', 'none', 'ours', null, { data: dim(box('heichal.ulam.vine')).slice(1), built: (R) => R.size(/^heichal:vine/, box('heichal.ulam.vine'), 3).slice(1) });
row(h1, 'the golden lamp of Queen Helena', 'none', 'ours', null, { data: dim(box('heichal.ulam.nivreshet'))[2], built: (R) => R.size(/nivreshet/, box('heichal.ulam.nivreshet'), 2)[2] });

// --- the vessels of the House
const h2 = 'vessels of the House';
row(h2, 'table and Menorah: from the wall', 'Yoma 33b (2½)', 'fixed', [2.5, 2.5], { data: [box('heichal.kodesh').max[1] - box('heichal.shulchan').max[1], box('heichal.menorah').min[1] - box('heichal.kodesh').min[1]] });
row(h2, 'Menorah: height', 'Menachot 28b (18 hands)', 'fixed', 3, { data: P('heichal.menorah').height, built: (R) => R.size(/^heichal:gold_vessel|menorah/i, box('heichal.menorah'), [0.8, 0.6, 0.3])[2] });
row(h2, 'Menorah: breadth', 'none', 'ours', null, { data: P('heichal.menorah').span, built: (R) => R.span([125, mid(box('heichal.menorah'), 1), 24.93], X, /^heichal:gold_vessel|menorah/i), loose: true });
row(h2, 'table: length, breadth', 'Menachot 11:5 (R\' Yehudah: 10 by 5 hands)', 'fixed', [10 * TF, 5 * TF], { data: P('heichal.shulchan').top, built: (R) => { const b = box('heichal.shulchan'), z = b.max[2] - 0.08; return [R.span([128, mid(b, 1) + 0.013, z], X, /^heichal:gold_plate/), R.span([mid(b, 0) + 0.013, 336, z], Y, /^heichal:gold_plate/)]; } });
row(h2, 'table: height', 'Shemot 25:23 (1½ amot), five hands to its amah', 'fixed', 1.25, { data: P('heichal.shulchan').height, built: (R) => R.top(130.33, 337.5, 23.4, /^heichal:gold_plate/) - 22 });
row(h2, 'golden altar', 'Shemot 30:2; Kelim 17:10', 'fixed', [5 * TF, 5 * TF, 10 * TF], { data: P('heichal.mizbach-hazahav').size, built: (R) => { const b = box('heichal.mizbach-hazahav'); return [R.span([129, 330.52, 23], X, /^heichal:gold_vessel/), R.span([mid(b, 0) + 0.02, 328, 23], Y, /^heichal:gold_vessel/), R.size(/^heichal:gold_vessel/, b, 0.2)[2]]; } });
row(h2, 'loaf: its floor along the table, across it', 'Menachot 11:4–5, 96a', 'fixed', [5 * TF, 5 * TF], { data: [5 * TF, 5 * TF], built: (R) => { const b = box('heichal.shulchan'), z = b.max[2] + 0.03; return [R.span([128, 337.6, z], X, /bread:loaves/) / 2, R.span([129.93, 336, z], Y, /bread:loaves/)]; } });
row(h2, 'the two stacks of six, without the horns', 'Menachot 96a (15 hands: six loaves of 2½)', 'least', 15 * TF, { built: (R) => R.size(/bread:loaves/, box('heichal.shulchan'), [0.5, 0.5, 4])[2] });
row(h2, 'the Ulam\'s tables', 'none (Shekalim 6:4 names them)', 'ours', null, { data: dim(P('heichal.ulam.tables').marble), built: (R) => R.size(/^heichal:marble_white/, P('heichal.ulam.tables').marble, 0.1) });
row(h2, 'slab of the Sotah\'s dust', 'Sotah 2:2', 'fixed', [1, 1], { data: P('heichal.sotah-slab').size, built: (R) => R.size(/^heichal:/, box('heichal.sotah-slab'), 0.15).slice(0, 2) });

// --- the outer altar and what stands by it
const a1 = 'the altar', lime = /^altar:(lime|sikra)/;
const slice = (y, z) => (R) => R.span([190, y, z], X, lime);
row(a1, 'yesod, along its north side', 'Middot 3:1', 'fixed', 32, { data: dim(box('altar.yesod'))[0], built: slice(336.8, 16.5) });
row(a1, 'from the yesod to the sovev', 'Middot 3:1', 'fixed', 30, { data: dim(box('altar.body'))[0], built: slice(321.03, 18) });
row(a1, 'over the sovev', 'Middot 3:1', 'fixed', 28, { data: dim(box('altar.top'))[0], built: slice(321.03, 24) });
row(a1, 'place of the fire (inside the horns and the priests\' way)', 'Middot 3:1', 'fixed', 24, { data: P('altar.walkway').ringInner });
row(a1, 'heights: yesod, sovev, top', 'Middot 3:1', 'fixed', [1, 6, 9], { data: [17, 22, 25].map((z) => z - 16), built: (R) => [337, 336, 335.06].map((y) => R.top(215, y, 40, lime) - 16) });
row(a1, 'a horn', 'Middot 3:1', 'fixed', [1, 1, 1], { data: dim(box('altar.keren.sw')), built: (R) => { const b = box('altar.keren.sw'); return [...R.size(lime, b, 0.06).slice(0, 2), Math.max(...[0.3, 0.36, 0.4, 0.44].map((q) => R.top(mid(b, 0) + q, mid(b, 1) + 0.1, 30, lime))) - 25]; } });
row(a1, 'the red line, over the floor', 'Middot 3:1 (the middle)', 'fixed', 5, { data: P('altar.chut-hasikra').z - 16, built: (R) => { const s = R.hits([215.03, 330, 0], Z, R.pick(/sikra/)); return s.length ? s.at(-1) - 16 : (R.span([190, 321.03, 21], X, /sikra/) > 29.9 ? 5 : NaN); } });
row(a1, 'ramp: breadth, length', 'Middot 3:3', 'fixed', [16, 32], { data: [P('altar.kevesh').width, P('altar.kevesh').run], built: (R) => [R.span([200, 290.03, 16.2], X, lime), (() => { let y = 306.4; while (y < 307.6 && R.top(217, y, 30, lime) > 24.6 && R.top(217, y, 30, lime) < 24.999) y += 0.05; return y - box('altar.kevesh').min[1]; })()] });
row(a1, 'place of the disqualified birds on the ramp', 'Middot 3:3', 'fixed', [1, 1], { data: P('altar.kevesh.revuvah').size });
row(a1, 'slab over the shitin (a finger less all round: its joint)', 'Middot 3:3', 'fixed', [1, 1], { tol: 0.05, data: P('altar.shit-slab').size, built: (R) => R.size(/^altar:marble/, box('altar.shit-slab'), 0.15).slice(0, 2) });
row(a1, 'rings: number', 'Middot 3:5', 'fixed', 24, { data: P('altar.rings').positions.length, built: (R) => P('altar.rings').positions.filter(([x, y, z]) => R.size(/^altar:iron/, { min: [x - 0.5, y - 0.5, z], max: [x + 0.5, y + 0.5, z + 0.4] }, 0.3)[0] > 0.3).length });
row(a1, 'a ring, across', 'none', 'ours', null, { built: (R) => { const [x, y, z] = P('altar.rings').positions[0]; return R.size(/^altar:iron/, { min: [x - 0.5, y - 0.5, z], max: [x + 0.5, y + 0.5, z + 0.4] }, 0.3)[0]; } });
row(a1, 'marble tables: number', 'Middot 3:5; Shekalim 6:4', 'fixed', 8, { data: P('altar.marble-tables').tables.length, built: (R) => P('altar.marble-tables').tables.filter((t) => R.size(/^altar:marble_white/, t, 0.1)[0] > 1).length });
row(a1, 'a marble table', 'none', 'ours', null, { data: dim(P('altar.marble-tables').tables[0]), built: (R) => R.size(/^altar:marble_white/, P('altar.marble-tables').tables[0], 0.1) });
row(a1, 'the low pillars: number', 'Middot 3:5', 'fixed', 8, { data: P('altar.nanasin').pillars.length });
row(a1, 'a low pillar with its cedar', 'none', 'ours', null, { data: 4, built: (R) => { const [x, y] = P('altar.nanasin').pillars[0]; return R.top(x + 0.3, y + 0.3, 24, /^altar:cedar/) - 16; } });
for (const k of ['marble', 'silver']) row(a1, `${k} table by the ramp`, 'none (Shekalim 6:4 names it)', 'ours', null, { data: dim(box(`altar.table.${k}`)), built: (R) => { const b = box(`altar.table.${k}`), s = R.size(k === 'marble' ? /^altar:marble_white/ : /^altar:silver/, b, 0.1); return [s[0], s[1], R.top(mid(b, 0) + 0.45, mid(b, 1) + 0.9, 20) - 16]; } });
row(a1, 'laver: across, height', 'none', 'ours', null, { data: [P('altar.kiyor').diameter, dim(box('altar.kiyor'))[2]], built: (R) => { const b = box('altar.kiyor'), rx = /^altar\.kiyor:bronze/; let w = 0; for (let z = 16.5; z < 19; z += 0.1) w = Math.max(w, R.span([185, mid(b, 1) + 0.33, z], X, rx)); return [w, R.size(rx, b, 2)[2]]; }, loose: true });
row(a1, 'its spouts', 'Yoma 3:10', 'fixed', 12, { data: P('altar.kiyor').spigots });
row(a1, 'the great pile: breadth, length', 'none', 'ours', null, { data: dim(P('altar.maarachah-area').piles[0].box).slice(0, 2), built: (R) => R.size(/great\.pile/, P('altar.maarachah-area').piles[0].box, 1.6).slice(0, 2), loose: true });
row(a1, 'the pile fits the place of the fire', 'Middot 3:1', 'most', 24, { built: (R) => Math.max(...R.size(/great\.pile/, P('altar.maarachah-area').piles[0].box, 1.6).slice(0, 2)) });

// --- the courts' things
const c1 = 'the courts\' things';
row(c1, 'chests for money: number', 'Shekalim 6:5', 'fixed', 13, { data: 13, built: (R) => R.count(/^courts:copper_worn$/, { min: [278, 340, 8.24], max: [292, 352, 8.32] }, 0.6) });
row(c1, 'a chest with its horn: height', 'none', 'ours', null, { built: (R) => R.size(/^courts:(cedar|copper_worn|iron)$/, { min: [284.2, 347.2, 6], max: [285.8, 348.8, 9] }, 0.1)[2] });
row(c1, 'slab over the keys (a finger less all round: its joint)', 'Middot 1:9', 'fixed', [1, 1], { tol: 0.05, data: P('azarah.moked.keys-slab').size, built: (R) => R.size(/keys-slab-tablet/, box('azarah.moked.keys-slab'), 2).slice(0, 2) });
row(c1, 'wheel of the well in the chamber of the Golah', 'none', 'ours', null, { built: (R) => R.size(/golah-wheel/, box('azarah.chamber.golah'), 3) });

// ------------------------------------------------------------------------------------------------ 3: what is carried
addFestivalPeople(); addSukkotPeople();
const made = new Map();
function make(n) {
  if (made.has(n)) return made.get(n);
  const B = new MeshBuilder(null);
  PROPS[n].build(B, 0, 'free');
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const i of B.idx) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], B.pos[i * 3 + k]); hi[k] = Math.max(hi[k], B.pos[i * 3 + k]); }
  const q = { B, lo, size: hi.map((v, k) => (v - lo[k]) * 100) };
  made.set(n, q);
  return q;
}
/** litres to the rim: by the inside its contents are drawn in, or cut in slices from its axis */
function holds(n) {
  const I = INSIDE[n];
  if (I && !I.sx) { let v = 0; for (let i = 1; i < I.inside.length; i++) { const [a, b] = I.inside[i - 1], [c, d] = I.inside[i]; v += (Math.PI * (d - b) * (a * a + a * c + c * c)) / 3; } return v * 1000; }
  const { B, size, lo } = make(n), p = B.pos, ix = B.idx, K = 24, N = 80, dy = size[1] / 100 / N;
  let v = 0;
  for (let s = 0; s < N; s++) {
    const y = lo[1] + (s + 0.5) * dy, best = Array(K).fill(1e9);
    for (let t = 0; t < ix.length; t += 3) {
      const Q = [0, 1, 2].map((e) => { const i = ix[t + e] * 3; return [p[i], p[i + 1], p[i + 2]]; }), cut = [];
      for (let e = 0; e < 3; e++) { const u = Q[e], w = Q[(e + 1) % 3]; if ((u[1] - y) * (w[1] - y) < 0) { const f = (y - u[1]) / (w[1] - u[1]); cut.push([u[0] + (w[0] - u[0]) * f, u[2] + (w[2] - u[2]) * f]); } }
      if (cut.length < 2) continue;
      const [A, C] = cut, ex = C[0] - A[0], ez = C[1] - A[1];
      for (let k = 0; k < K; k++) {
        const th = ((k + 0.37) / K) * Math.PI * 2, dx = Math.cos(th), dz = Math.sin(th), D = dx * ez - dz * ex;
        if (Math.abs(D) < 1e-12) continue;
        const r = (A[0] * ez - A[1] * ex) / D, q = (A[0] * dz - A[1] * dx) / D;
        if (r > 1e-4 && q >= -1e-6 && q <= 1 + 1e-6) best[k] = Math.min(best[k], r);
      }
    }
    if (best.some((x) => x > 1e8)) { if (v > 0) break; continue; }
    v += (best.reduce((a, r) => a + r * r, 0) * Math.PI * dy) / K;
  }
  return v * 1000;
}
/** a coal pan (props.js pan) with its coals to the rim, or heaped by `up` metres in the middle */
function panHolds(n, up) {
  const I = INSIDE[n], w = I.sx * 2, d = I.sz * 2, h = I.inside.at(-1)[1], N = 160, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let v = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = ((i + 0.5) / N) * 2 - 1, z = ((j + 0.5) / N) * 2 - 1, q = (Math.abs(x) ** 5 + Math.abs(z) ** 5) ** 0.2;
    if (q > 0.96) continue;
    v += Math.max(0, h * (1 - 0.5 * sm(-0.15, -0.95, z)) + up * (1 - q * q) - I.inside[0][1] - (q > 0.83 ? ((q - 0.83) / 0.13) * h * 0.8 : 0)) * (w / N) * (d / N);
  }
  return v * 1000;
}
const p1 = 'measures and vessels in hand', L = 'litres';
const cap = (n, what, src, want, fix = 'fixed') => row(p1, what, src, fix, want, { unit: L, props: () => holds(n), prop: n });
cap('measure', 'the tenth measure (issaron)', 'Menachot 9:1', ISSARON);
cap('solet', 'fine flour of a tenth in its bowl, heaped', 'Bamidbar 28:5; Tamid 4:3', ISSARON);
cap('teni', 'teni', 'Tamid 3:6 (2½ kav)', 2.5 * KAV);
cap('kaf', 'kaf', 'Tamid 5:4 (3 kav)', 3 * KAV);
cap('flask', 'the golden water flask', 'Sukkah 4:9 (3 log)', 3 * LOG);
cap('oil_jar', 'jar of oil for the lampstands', 'Sukkah 52b (30 log)', 30 * LOG);
cap('oil_flask', 'flask of oil', 'Menachot 9:3; Vayikra 14:10 (a log)', LOG);
cap('psachter', 'psachter', 'Tamid 5:5 (a letech)', 15 * SEAH);
for (const [n, k, what] of [['machtah_silver', 4, 'silver coal pan'], ['machtah_gold', 3, 'golden coal pan'], ['machtah_gold_yk', 3, 'golden pan of Yom Kippur']]) row(p1, `${what}, its coals heaped: to the rim, and 8 cm over it`, `${n === 'machtah_gold_yk' ? 'Yoma 4:4' : 'Tamid 5:5'} (${k} kav)`, 'between', k * KAV, { unit: L, props: () => [panHolds(n, 0), panHolds(n, 0.08)], prop: n });
cap('wine_jug', 'wine jug (half a hin with a bull)', 'Bamidbar 28:14', 6 * LOG, 'least');
cap('kuz', 'kuz (3½ log for the lamps)', 'Menachot 9:3', 3.5 * LOG, 'least');
cap('omer_vessel', 'vessel for the omer', 'Menachot 10:4', ISSARON, 'least');
cap('kuppah', 'basket for the omer (a se\'ah of three)', 'Menachot 10:1', SEAH, 'least');
for (const [n, what] of [['mizrak_gold', 'mizrak'], ['bowl', 'bowl'], ['cup_gold', 'golden cup'], ['bazach_open', 'bazach'], ['clay_pot', 'cooking pot'], ['marcheshet', 'deep pan (marcheshet)']]) row(p1, `${what}: holds`, 'none', 'ours', null, { unit: L, props: () => holds(n), prop: n });

const p2 = 'things in hand (cm)';
const len = (n, what, src, fix, want, k) => row(p2, what, src, fix, want, { unit: 'cm', props: () => (Array.isArray(k) ? k.map((i) => make(n).size[i]) : k === 'max' ? Math.max(...make(n).size) : make(n).size[k]), prop: n });
len('log', 'gizer: length, breadth', 'Zevachim 62b (an amah by an amah)', 'fixed', [CM, CM], [0, 2]);
const long = (n, what, src, fix = 'ours', want = null) => len(n, what, src, fix, want, 'max');
row(p2, 'shtei halechem: length, breadth', 'Menachot 11:4 (7 by 4 hands)', 'fixed', [7 * T, 4 * T], { unit: 'cm', prop: 'shtei_halechem', props: () => { const { B } = make('shtei_halechem'), s = [[1e9, -1e9], [1e9, -1e9]]; for (const i of B.idx) if (B.pos[i * 3 + 1] < 0.03) [0, 2].forEach((k, j) => { s[j][0] = Math.min(s[j][0], B.pos[i * 3 + k]); s[j][1] = Math.max(s[j][1], B.pos[i * 3 + k]); }); return s.map(([a, b]) => (b - a) * 100).sort((a, b) => b - a); } });
long('lulav', 'lulav (four hands and more)', 'Sukkah 3:1, 32b', 'least', 4 * T); long('lulav_small', 'a boy\'s lulav', 'Sukkah 3:1, 32b', 'least', 4 * T); long('shofar', 'shofar (a hand and more)', 'Niddah 26a', 'least', T); long('etrog', 'etrog (an egg and more)', 'Sukkah 3:7', 'least', 5.6);
row(p2, 'willow of the altar, along its stem', 'Sukkah 45a (eleven amot)', 'fixed', 11 * CM, { unit: 'cm', prop: 'willow_tall', props: () => { const { B } = make('willow_tall'), at = []; const seg = 7 + 1; for (let j = 0; j <= 20; j++) { let x = 0, y = 0, z = 0; for (let i = 0; i < seg - 1; i++) { const q = (j * seg + i) * 3; x += B.pos[q]; y += B.pos[q + 1]; z += B.pos[q + 2]; } at.push([x / 7, y / 7, z / 7]); } let s = 0; for (let j = 1; j < at.length; j++) s += Math.hypot(...at[j].map((v, k) => v - at[j - 1][k])); return s * 100; } });
for (const [n, what] of [['knife', 'slaughter knife'], ['knife_flay', 'flaying knife'], ['fork', 'fork'], ['magrefah', 'shovel (magrefah)'], ['trumpet', 'silver trumpet'], ['kinnor', 'lyre (kinnor)'], ['nevel', 'great lyre (nevel)'], ['cymbal', 'cymbal'], ['chalil', 'reed pipe'], ['torch', 'torch'], ['staff', 'staff'], ['lot', 'lot of the two goats'], ['keys', 'the keys'], ['bird_cage', 'bird cage'], ['basket', 'basket of first fruits'], ['kaf', 'kaf with its handle'], ['machtah_silver', 'silver pan with its handle'], ['machtah_gold_yk', 'Yom Kippur pan with its handle'], ['sal_matzot', 'nazir\'s basket'], ['loaves_todah', 'loaves of the todah on their tray'], ['clay_pot', 'cooking pot'], ['sudar', 'the segan\'s cloth']]) if (PROPS[n]) long(n, what, 'none');

const p3 = 'men and beasts (cm)';
for (const [n, what, src, lo, hi] of [['man', 'man, to the crown', 'none (an amah of 48 is a man of about 1.7 m)', 160, 178], ['elder', 'elder', 'none', 158, 176], ['woman', 'woman', 'none', 148, 168], ['boy', 'boy', 'none', 130, 158], ['child', 'child', 'none', 95, 130],
  ['lamb', 'lamb of the first year, at the shoulder', 'none (nature: 50–70)', 50, 70], ['ram', 'ram, at the shoulder', 'none (nature: 70–90)', 70, 90], ['goat', 'goat, at the shoulder', 'none (nature: 65–85)', 65, 85], ['bull', 'bull, at the shoulder', 'none (nature: 120–150)', 120, 150], ['dove', 'dove, standing', 'none (nature: 18–33)', 15, 33]])
  row(p3, what, src, 'range', [lo, hi], { unit: 'cm', props: () => getRig(n).dims.H * 100, prop: n });

// ------------------------------------------------------------------------------------------------ the verdicts
const tiers = arg('built') ? String(arg('built')).split(',') : [], rulers = [];
if (tiers.length) {
  const { builtSoup } = await import('./built-soup.mjs'), dir = arg('keep');
  /** --keep DIR: a tier's triangles are kept there and read again by the next run */
  const soup = async (name, ...a) => {
    const f = `${dir}/${name}`;
    if (dir && existsSync(`${f}.json`)) { const b = readFileSync(`${f}.bin`); return { errors: [], ...JSON.parse(readFileSync(`${f}.json`, 'utf8')), tris: new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }; }
    const S = await builtSoup(...a);
    if (dir) { writeFileSync(`${f}.json`, JSON.stringify({ meshes: S.meshes, errors: S.errors })); writeFileSync(`${f}.bin`, Buffer.from(S.tris.buffer)); }
    return S;
  };
  for (const t of tiers) { const S = await soup(t, t); if (S.errors.length) console.log(t, 'page errors:', S.errors.join('; ').slice(0, 300)); console.log(`${t}: ${S.meshes.length} meshes, ${S.tris.length / 9} triangles measured`); rulers.push([t, ruler(S)]); }
  const S = await soup('sukkot', 'low', 'date=2026-09-27', 'sunset+90'), R = ruler(S), rx = /^sbh\.lampstands:gold/;   // a night of Sukkot (sim/choreo/g10/simchat-beit-hashoeva.js LAMPSTANDS, BOWL)
  row(c1, 'lampstand of the rejoicing: height', 'Sukkah 52b (fifty amot)', 'fixed', 50, { data: 50, value: { low: R.size(rx, { min: [310, 285, 5], max: [326, 305, 60] }, 0)[2] } });
  row(c1, 'its bowls (four, thirty log to each)', 'Sukkah 5:2, 52b', 'least', 30 * LOG, { unit: L, data: null, value: { low: (() => { const x = 318 + 1.7 * Math.SQRT1_2, y = 296 + 1.7 * Math.SQRT1_2, z = 56, w = (h) => { const q = R.hits([x - 1.2, y, h], X, R.pick(rx)).filter((t) => t > 0 && t < 2.4); return q.at(-1) - q[0]; }, a = w(z - 0.02), b = 2 * w(z - 0.46) - a; return ((Math.PI * 0.9 * (a * a + a * b + b * b)) / 12) * AMAH ** 3 * 1000; })() } });
}
const off = (v, w) => { const A = [v].flat(), B = [w].flat(); let m = 0; for (let i = 0; i < B.length; i++) { if (!Number.isFinite(A[i])) continue; m = Math.max(m, Math.abs(A[i] / B[i] - 1)); } return m; };
const lost = (v) => [v].flat().every((x) => !Number.isFinite(x));
let fails = 0;
const only = arg('only', ''), all = process.argv.includes('--all'), out = [];
for (const r of rows) {
  if (only && !`${r.group} ${r.what}`.includes(only)) continue;
  const v = { data: r.data }, bad = [];
  if (r.props) v.made = r.props();
  for (const [t, R] of rulers) if (r.built) v[t] = r.built(R);
  if (r.value) Object.assign(v, r.value);
  for (const [k, x] of Object.entries(v)) {
    if (x === undefined || x === null) continue;
    if (lost(x)) { bad.push(`${k}: not found`); continue; }
    if (r.fix === 'fixed' && off(x, r.want) > (r.tol || TOL)) bad.push(`${k} ${(off(x, r.want) * 100).toFixed(1)} % off`);
    if (r.fix === 'least' && [x].flat().some((q) => q < r.want * (1 - TOL))) bad.push(`${k} under the least`);
    if (r.fix === 'most' && [x].flat().some((q) => q > r.want * (1 + TOL))) bad.push(`${k} over the most`);
    if (r.fix === 'between' && !(x[0] <= r.want * (1 + TOL) && x[1] >= r.want * (1 - TOL))) bad.push(`${k} cannot hold it`);
    if (r.fix === 'range' && (x < r.want[0] || x > r.want[1])) bad.push(`${k} out of nature's range`);
    if (r.fix === 'ours' && k !== 'data' && k !== 'made' && r.data !== undefined && !r.loose && off(x, r.data) > TOL) bad.push(`${k} ${(off(x, r.data) * 100).toFixed(1)} % off the site's data`);
  }
  const known = KNOWN[r.what];
  const verdict = bad.length ? (known ? `KNOWN: ${known}` : `FAIL ${bad.join('; ')}`) : { fixed: 'ok', least: 'ok (bound)', most: 'ok (bound)', between: 'ok', range: 'ok (nature)', ours: 'ours' }[r.fix];
  if (bad.length && !known) fails++;
  out.push({ ...r, v, verdict });
}
const W = (s, n) => String(s).padEnd(n).slice(0, Math.max(n, 1));
let g = '';
for (const r of out) {
  if (!all && r.verdict === 'ours' && !tiers.length) continue;
  if (r.group !== g) console.log(`\n== ${g = r.group}`);
  console.log(`${W(r.what, 58)} ${W(r.want === null ? '-' : r3(r.want), 24)} ${Object.entries(r.v).filter(([, x]) => x !== undefined && x !== null).map(([k, x]) => `${k} ${r3(x)}`).join(' | ').padEnd(60)} ${r.unit === 'amot' ? '' : `${r.unit} `}${r.verdict}  [${r.src}]`);
}
const n = (f) => out.filter(f).length;
console.log(`\n${out.length} things: ${n((r) => /^ok/.test(r.verdict))} agree with their source or bound, ${n((r) => r.verdict === 'ours')} are ours and agree with the site's data or are only shown, ${n((r) => /^KNOWN/.test(r.verdict))} differ and are known, ${fails} fail`);
if (arg('md')) {
  let s = '';
  for (const q of [...new Set(out.map((r) => r.group))]) {
    s += `\n### ${q[0].toUpperCase()}${q.slice(1)}\n\n| Thing | Source | Expected | Data | Built low | Built high | Verdict |\n|---|---|---|---|---|---|---|\n`;
    for (const r of out.filter((o) => o.group === q)) s += `| ${r.what}${r.prop ? ` \`${r.prop}\`` : ''}${r.unit === 'amot' ? '' : `, ${r.unit}`} | ${r.src} | ${r.want === null ? 'none' : `${{ least: '≥ ', most: '≤ ' }[r.fix] || ''}${r.fix === 'range' ? r.want.join('–') : r3(r.want)}`} | ${r3(r.v.data)} | ${r3(r.v.low ?? r.v.made)} | ${r3(r.v.high)} | ${r.verdict} |\n`;
  }
  writeFileSync(arg('md'), s);
}
process.exit(fails ? 1 : 0);
