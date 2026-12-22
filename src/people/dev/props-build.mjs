// Every prop's geometry built at every level of detail and grip, in Node: a builder that throws stops the people's
// updater in the app at the moment the prop is first shown (coals_scattered did). node src/people/dev/props-build.mjs
import { PROPS, buildPropGeometry } from '../props.js';
let n = 0, bad = 0;
for (const [name, P] of Object.entries(PROPS)) for (const cls of Object.keys(P.grips || { free: 1 })) for (const side of ['r', 'l']) for (const lod of [0, 1, 2]) {
  try { buildPropGeometry(name, cls, side, lod); n++; } catch (e) { bad++; console.log(`${name} ${cls} ${side} LOD${lod}: ${e.message}`); }
}
console.log(`${n} built, ${bad} failed`);
process.exit(bad ? 1 : 0);
