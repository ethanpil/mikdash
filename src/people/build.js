// One figure's geometry, on the main thread or in the worker that builds the prepared ones (workshop.js).
import { BufferGeometry, BufferAttribute, Sphere, Vector3 } from 'three';
import { buildHumanGeometry } from './human.js';
import { buildAnimalGeometry } from './animals.js';

/** level `lod` of a person or an animal (roles.js), from the prepared parts `parts` where there are some */
export const buildFigure = (def, isAnimal, rig, lod, parts = null) => (isAnimal ? buildAnimalGeometry(def, rig, lod, parts) : buildHumanGeometry(def.recipe, rig, lod, parts));

/** a geometry as plain arrays, and the buffers to hand over with them */
export function toData(g) {
  const at = Object.entries(g.attributes).map(([name, a]) => ({ name, array: a.array, size: a.itemSize, norm: a.normalized })), s = g.boundingSphere;
  return { data: { at, index: g.index.array, sphere: [...s.center.toArray(), s.radius] }, buffers: [...at.map((a) => a.array.buffer), g.index.array.buffer] };
}
export function fromData({ at, index, sphere }) {
  const g = new BufferGeometry();
  for (const a of at) g.setAttribute(a.name, new BufferAttribute(a.array, a.size, a.norm));
  g.setIndex(new BufferAttribute(index, 1));
  g.boundingSphere = new Sphere(new Vector3().fromArray(sphere), sphere[3]);
  return g;
}
