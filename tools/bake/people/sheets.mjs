// The smooth sheet of the mantle as human.js lays it over the man's rig, for drapes.py to drape:  node sheets.mjs <work dir>
import { writeFileSync } from 'node:fs';
import { MeshBuilder } from '../../../src/people/builder.js';
import { getRig } from '../../../src/people/rig.js';
import { mantle } from '../../../src/people/human.js';

const B = new MeshBuilder(getRig('man'));
const panel = 0.64;                              // (narrower front panels than the plain sheet's: draped, they are fuller)
mantle(B, B.rig, 0, { plain: true, tzitzit: false, panel });
const nu = 56, nv = 15;                          // mantle()'s grid at LOD 0; the outer sheet comes first
writeFileSync(`${process.argv[2]}/mantle.json`, JSON.stringify({ nu, nv, corner: panel / (2 * Math.PI - 1),  p: B.pos.slice(0, (nu + 1) * (nv + 1) * 3) }));
