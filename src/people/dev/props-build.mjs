// Every prop's geometry built at every level of detail and grip, in Node: a builder that throws stops the people's
// updater in the app at the moment the prop is first shown (coals_scattered did). node src/people/dev/props-build.mjs
// Then the names: a set that is added later (chamber, festival, Sukkot) or a second key in one file silently takes the place of
// a thing or a pose of the same name (the showbread's golden reeds were once the omer's straw).
import { readFileSync, readdirSync } from 'node:fs';
import { parseAst } from 'vite';
import { PROPS, buildPropGeometry } from '../props.js';
import { HUMAN_CLIPS } from '../clips.js';
import { addChamberPeople } from '../chamber.js';
import { addFestivalPeople } from '../festival.js';
import { addSukkotPeople } from '../sukkot.js';
let n = 0, bad = 0;
for (const [set, add] of [['chamber', addChamberPeople], ['festival', addFestivalPeople], ['sukkot', addSukkotPeople]]) {
  const was = [['thing', PROPS, { ...PROPS }], ['pose', HUMAN_CLIPS, { ...HUMAN_CLIPS }]];
  add(null);
  for (const [what, now, old] of was) for (const k in old) if (now[k] !== old[k]) { bad++; console.log(`the ${set} set's ${what} "${k}" takes the place of another`); }
}
const twice = (o, f, src) => {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) { for (const x of o) twice(x, f, src); return; }
  if (o.type === 'ObjectExpression') {
    const seen = new Set();
    for (const q of o.properties) {
      const k = q.computed ? null : q.key?.name ?? q.key?.value; if (k == null) continue;
      if (seen.has(k)) { bad++; console.log(`${f}:${src.slice(0, q.start).split('\n').length}: "${k}" stands twice in one list`); }
      seen.add(k);
    }
  }
  for (const k in o) if (k !== 'type') twice(o[k], f, src);
};
for (const d of ['../', '../../data/', '../../sim/', '../../tours/data/', '../../ui/i18n/']) for (const n of readdirSync(new URL(d, import.meta.url))) {
  if (!n.endsWith('.js')) continue;
  const src = readFileSync(new URL(d + n, import.meta.url), 'utf8'); twice(parseAst(src), d.replace(/^[./]+/, '') + n, src);
}
for (const [name, P] of Object.entries(PROPS)) for (const cls of Object.keys(P.grips || { free: 1 })) for (const side of ['r', 'l']) for (const lod of [0, 1, 2]) {
  try { buildPropGeometry(name, cls, side, lod); n++; } catch (e) { bad++; console.log(`${name} ${cls} ${side} LOD${lod}: ${e.message}`); }
}
console.log(`${n} built, ${bad} wrong`);
process.exit(bad ? 1 : 0);
