// The furniture and vessels of the courts and the Sanctuary on the plan: what each is called, where it stands and how it
// is drawn, all from ctx.site (src/data/site.js); only the hearth of Beit HaMoked and
// the thirteen chests, whose spots site.js leaves to the builder, are read from the scene's own fire and stations. Nothing is drawn here that the site model does not have.
import { N } from '../i18n/index.js';
import { AMAH } from '../../core/units.js';

const r = (b) => [[b.min[0], b.min[1]], [b.max[0], b.max[1]]];
const mid = (b) => [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2];

/**
 * → [{ id, ref (its card), name, en, he, main, anchor, from, named, shapes }]
 * from / named: the scale (px an amah) it is drawn from and named from; list: false keeps it out of the list of places
 * shapes: ['rect', box, fill, line] | ['disc', X, Y, radius, fill, line] | ['line', [[X, Y] …], colour, amot wide]
 *         | ['pile', box] (a fire of logs)
 */
export function createThings(ctx) {
  const el = ctx.site?.elements || {}, out = [];
  const box = (id) => (el[id]?.box ? r(el[id].box) : null);
  const add = (id, en, main, o = {}) => {
    if (!main) return;
    out.push({ id: `${o.ref || `el:${id}`}${o.n ? `#${o.n}` : ''}`, ref: o.ref || `el:${id}`, en, main, anchor: o.anchor || mid(main), from: o.from ?? 6, named: o.named ?? 7.5, beside: o.beside !== false, tier: o.tier || 1, shapes: o.shapes || [['rect', main, o.fill || 'stone', 'line']], list: o.list !== false && !o.n });
  };
  const p = (id) => el[id]?.params || {};

  // ---------------- the altar, from its base up
  const top = box('altar.top'), body = box('altar.body');
  if (body && top) {
    const y = p('altar.yesod').pieces || [];
    const west = y[1] || y[0];
    if (west) add('altar.yesod', N('Base of the altar'), r(west), { from: 3, named: 14, beside: false, shapes: y.map((b) => ['rect', r(b), 'altar1', 'line']) });
    add('altar.sovev', N('Ledge of the altar'), [[top[0][0], top[1][1]], [top[1][0], body[1][1]]], { from: 3, named: 14, beside: false, shapes: [['rect', body, 'altar2', 'line'], ['rect', top, 'altar3', 'line']] });
    add('altar.chut-hasikra', N('Red line'), [[body[0][0] + 24, body[0][1] - 0.15], [body[1][0], body[0][1] + 0.15]], { from: 5, named: 9, shapes: [['line', [body[0], [body[1][0], body[0][1]], body[1], [body[0][0], body[1][1]], body[0]], 'red', 0.16]] });
    const area = box('altar.maarachah-area');
    if (area) add('altar.top', N('Path of the priests'), [[area[0][0], area[1][1]], [area[1][0], box('altar.walkway')?.[1][1] ?? area[1][1] + 1]], { from: 6, named: 15, beside: false, list: false, shapes: [['rect', area, 'altar4', 'line']] });
    const m = p('altar.maarachah-area'), t = m.tapuach;
    if (t) add('altar.top', N('Heap of ashes'), [[t.center[0] - t.radius, t.center[1] - t.radius], [t.center[0] + t.radius, t.center[1] + t.radius]], { n: 'ash', from: 3, named: 7.5, shapes: [['disc', t.center[0], t.center[1], t.radius, 'ash', 'line']] });
    const FIRES = { great: ['fire:altar.maarachah.great', N('The great fire')], incense: ['fire:altar.maarachah.incense', N('Fire for the incense')], 'kiyum-haesh': ['fire:altar.maarachah.kiyum', N('Fire that never goes out')] };
    for (const q of m.piles || []) if (FIRES[q.id]) add(`pile-${q.id}`, FIRES[q.id][1], r(q.box), { ref: FIRES[q.id][0], from: 3, named: 7, shapes: [['pile', r(q.box)]] });
    for (const k of ['sw', 'se', 'ne', 'nw']) add(`altar.keren.${k}`, N('Horn of the altar'), box(`altar.keren.${k}`), { from: 3, named: 13, fill: 'altar1', list: k === 'sw' });
  }
  add('altar.libation-cups', N('Cups for wine and water'), box('altar.libation-cups'), { from: 12, named: 18, fill: 'silver' });
  const sh = box('altar.shitin');
  if (sh) add('altar.shitin', N('Drain holes'), sh, { from: 9, named: 14, shapes: [['disc', sh[0][0] + 0.3, sh[0][1] + 0.5, 0.16, 'dark'], ['disc', sh[0][0] + 0.7, sh[0][1] + 0.5, 0.16, 'dark']] });
  add('altar.shit-slab', N('Slab over the drain'), box('altar.shit-slab'), { from: 9, named: 18, list: false });
  // ---------------- the ramp and what stands by it
  add('altar.kevesh.ramp-sovev', N('Small ramp to the ledge'), box('altar.kevesh.ramp-sovev'), { from: 2.5, named: 7.5, fill: 'ramp' });
  const ry = p('altar.kevesh.ramp-yesod').segments;
  if (ry) add('altar.kevesh.ramp-yesod', N('Small ramp to the base'), r(ry[0].box), { from: 2.5, named: 7.5, shapes: ry.map((s) => ['rect', r(s.box), 'ramp', 'line']) });
  add('altar.table.marble', N('Marble table'), box('altar.table.marble'), { named: 7.5 });
  add('altar.table.silver', N('Silver table'), box('altar.table.silver'), { named: 7.5, fill: 'silver' });
  add('altar.machtah-niche', N('Place of the silver pan'), box('altar.machtah-niche'), { from: 9, named: 14 });
  add('altar.beit-hadeshen', N('Place of the ashes'), box('altar.beit-hadeshen'), { named: 9, fill: 'ash' });
  const ch = p('azarah.amah-channel').openSegments;
  if (ch) add('azarah.amah-channel', N('Water channel'), r(ch[0]), { from: 2.5, named: 7, shapes: ch.map((b) => ['rect', r(b), 'water']) });
  // ---------------- the north: rings, tables, pillars
  const rings = p('altar.rings').positions;
  if (rings) add('altar.rings', N('Rings for the animals'), box('altar.rings'), { from: 4, named: 5, tier: 2, shapes: rings.map((q) => ['ring', q[0], q[1], 0.55, 'line']) });
  const tables = p('altar.marble-tables').tables;
  if (tables) add('altar.marble-tables', N('Marble tables'), box('altar.marble-tables'), { from: 3, named: 6, shapes: tables.map((b) => ['rect', r(b), 'stone', 'line']) });
  const pillars = p('altar.nanasin').pillars;
  if (pillars) add('altar.nanasin', N('Pillars with hooks'), box('altar.nanasin'), { from: 3, named: 6, shapes: pillars.map((q) => ['rect', [[q[0] - 0.5, q[1] - 0.5], [q[0] + 0.5, q[1] + 0.5]], 'wood', 'line']) });
  const mu = p('altar.kiyor.muchni');
  if (mu.wheel) add('altar.kiyor.muchni', N('Wheel of the washbasin'), r(mu.wheel), { from: 4, named: 7.5, shapes: [['rect', r(mu.wheel), 'wood', 'line']] });
  // ---------------- the entrance hall and the Sanctuary
  const ut = p('heichal.ulam.tables');
  if (ut.marble) add('heichal.ulam.tables', N('Marble table'), r(ut.marble), { named: 7.5, shapes: [['rect', r(ut.marble), 'stone', 'line']] });
  if (ut.gold) add('heichal.ulam.tables', N('Golden table'), r(ut.gold), { n: 'gold', named: 7.5, shapes: [['rect', r(ut.gold), 'gold', 'line']] });
  add('heichal.shulchan', N('Table of the bread'), box('heichal.shulchan'), { from: 3, named: 5, tier: 2, fill: 'gold' });
  const men = box('heichal.menorah'), mp = p('heichal.menorah');
  if (men) {
    const lamps = Array.from({ length: mp.lamps || 7 }, (_, i) => ['disc', men[0][0] + ((i + 0.5) * (men[1][0] - men[0][0])) / (mp.lamps || 7), (men[0][1] + men[1][1]) / 2, 0.11, 'gold', 'line']);
    add('heichal.menorah', N('Menorah'), men, { from: 3, named: 5, tier: 2, shapes: [...(mp.stone ? [['rect', r(mp.stone.box), 'stone', 'line']] : []), ['rect', [[men[0][0], men[0][1] + 0.18], [men[1][0], men[1][1] - 0.18]], 'gold'], ...lamps] });
  }
  add('heichal.mizbach-hazahav', N('Golden altar'), box('heichal.mizbach-hazahav'), { from: 3, named: 5, tier: 2, fill: 'gold' });
  add('heichal.parochet.outer', N('The two curtains'), box('heichal.parochet.outer'), { from: 2, named: 7, shapes: [] });
  add('heichal.even-shetiyah', N('Foundation stone'), box('heichal.even-shetiyah'), { from: 3, named: 5 });
  // ---------------- the Hearth House
  const hall = p('azarah.moked.hall').interior, lambs = el['azarah.moked.chamber.lambs']?.box, down = el['azarah.moked.chamber.tevilah-descent']?.box;
  if (hall && lambs && down) {
    // three ledges, an amah each, along the free west and east walls (world/courts/moked.js)
    const y0 = lambs.max[1], y1 = down.min[1], sh2 = [];
    for (let i = 0; i < 3; i++) sh2.push(['rect', [[hall.min[0] + i, y0], [hall.min[0] + i + 1, y1]], 'stone', 'line'], ['rect', [[hall.max[0] - i - 1, y0], [hall.max[0] - i, y1]], 'stone', 'line']);
    add('azarah.moked.hall', N('Sleeping ledges'), [[hall.min[0], y0], [hall.min[0] + 3, y1]], { n: 'ledges', from: 3, named: 7, shapes: sh2 });
    const f = ctx.fires?.find?.((x) => x.id === 'courts.moked.hearth')?.pos, q = f && [f.x / AMAH, -f.z / AMAH];
    if (q) add('hearth', N('Fire of the Hearth House'), [[q[0] - 1.35, q[1] - 1.35], [q[0] + 1.35, q[1] + 1.35]], { ref: 'fire:courts.moked.hearth', from: 3, named: 7, shapes: [['disc', q[0], q[1], 1.35, 'stone', 'line'], ['disc', q[0], q[1], 0.95, 'fire']] });
    add('azarah.moked.keys-slab', N('Stone over the keys'), box('azarah.moked.keys-slab'), { from: 6, named: 9 });
  }
  for (const [k, en] of [['lambs', N('Room of the lambs')], ['showbread', N('Room of the bread makers')], ['altar-stones', N('Room of the altar stones')], ['tevilah-descent', N('Way down to the bath')]]) add(`azarah.moked.chamber.${k}`, en, box(`azarah.moked.chamber.${k}`), { named: 7, shapes: [] });
  // ---------------- the Women's Court, the well
  const sh13 = [];
  for (let i = 1; i <= 13; i++) { const c = ctx.anchors?.get?.(`courts.en.shofar.${i}`)?.chest; if (c) sh13.push(c); }
  if (sh13.length) {
    const xs = sh13.map((c) => c[0]), ys = sh13.map((c) => c[1]), b = [[Math.min(...xs) - 0.5, Math.min(...ys) - 0.5], [Math.max(...xs) + 0.5, Math.max(...ys) + 0.5]];
    add('en.shofarot', N('Thirteen money chests'), b, { from: 3, named: 5, shapes: sh13.map((c) => ['disc', c[0], c[1], 0.42, 'wood', 'line']) });
  }
  const w = p('azarah.chamber.golah').cistern?.box;
  if (w) add('azarah.chamber.golah', N('Well'), r(w), { n: 'well', from: 3, named: 7, shapes: [['rect', r(w), 'water', 'line']] });
  return out;
}
