// What happens when: plays one kind of day through (no browser) and writes down the moment every figure takes a new pose
// or object, with its place and heading. For choosing a stop's hour and view.
//
//   node src/tours/dev/daylog.mjs weekday out.tsv [from to] [--date 2026-11-02] [--step 2] [--only text]
//
// One line a change: clock, the minute from the nearest anchor (alot, sunrise, sunset, tzeit), who, what began, where
// (site amot) and which way he faces (degrees, 0 north, 90 east).
import fs from 'node:fs';
import { openStage, clockName, wrap } from './stage.mjs';

const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) { opt[args[i].slice(2)] = args[i + 1]; args.splice(i--, 2); }
const [kind = 'weekday', file = 'daylog.tsv', from = '00:00', to = '23:59'] = args;
const X = await openStage(opt.date), T = X.ctx.time;
if (!(await X.toKind(kind))) throw new Error(`no ${kind}`);
const a = T.resolve(from), len = wrap(T.resolve(to) - a), step = +(opt.step || 2) / 60;
const last = new Map(), rows = [];
for (let u = 0; u <= len; u += step) {
  const t = wrap(a + u), now = new Set();
  X.at(t);
  for (const f of X.figures()) {
    const id = `${f.owner}/${f.pool}#${f.i}`;
    if (opt.only && !id.includes(opt.only)) continue;
    now.add(id);
    const st = `${f.pose}${f.prop ? ` +${f.prop.str || f.prop.name}` : ''}${f.prop2 ? ` &${f.prop2.str || f.prop2.name}` : ''}`;
    if (last.get(id) !== st) { last.set(id, st); rows.push([T.format(t), clockName(X, t), id, st, [f.X, f.Y, f.Z].map((x) => x.toFixed(1)).join(','), Math.round(f.h)].join('\t')); }
  }
  for (const id of last.keys()) if (!now.has(id)) { last.delete(id); rows.push([T.format(t), clockName(X, t), id, '-', '', ''].join('\t')); }
}
fs.writeFileSync(file, rows.join('\n'));
console.log(`${T.dateString}: ${rows.length} changes`);
await X.close(); process.exit(0);
