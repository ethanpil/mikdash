// The figures' skeletons (src/people/rig.js) as JSON, for the Python scripts beside this one.
//   node tools/bake/people/rigs.mjs > rigs.json
import { getRig, BODY_TYPES, QUAD_TYPES } from '../../../src/people/rig.js';

const out = {};
for (const k of [...Object.keys(BODY_TYPES), ...Object.keys(QUAD_TYPES), 'dove']) {
  const r = getRig(k);
  out[k] = { names: r.names, parent: r.parent, rest: r.rest.map((p) => p.toArray()), dims: r.dims };
}
process.stdout.write(JSON.stringify(out));
