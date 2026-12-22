// Reads the prepared parts and builds the figures' geometries from them off the main thread (workshop.js).
import { readLevel } from './prepared.js';
import { buildFigure, toData } from './build.js';
import { getRig } from './rig.js';
import { ARCHETYPES, ANIMALS } from './roles.js';

const levels = new Map();    // file level → promise of its parts

const jobs = {
  /** a file of parts: kept here for the builds, and a copy for the page */
  async read({ level, url }) {
    const p = readLevel(url);
    levels.set(level, p);
    const parts = structuredClone(await p), buffers = [];
    for (const q of Object.values(parts)) for (const v of Object.values(q)) if (ArrayBuffer.isView(v)) buffers.push(v.buffer);
    return { data: parts, buffers };
  },
  async build({ key, lod, level }) {
    const isAnimal = !!ANIMALS[key], def = isAnimal ? ANIMALS[key] : ARCHETYPES[key];
    return toData(buildFigure(def, isAnimal, getRig(def.rig), lod, await levels.get(level)));
  },
};

self.onmessage = async ({ data: { id, job, args } }) => {
  try {
    const { data, buffers } = await jobs[job](args);
    self.postMessage({ id, data }, buffers);
  } catch (e) { self.postMessage({ id, error: String(e?.message || e) }); }
};
