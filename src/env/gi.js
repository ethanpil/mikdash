// Bounced light outdoors (docs/decisions/baked-light.md). The courts, the Mount and the stoas' fronts are lit by three
// things: the Sun or Moon itself (a live light with live shadows), the sky, and light that has already bounced off sunlit
// stone. The last two are baked: tools/bake/gi.cpp traces, on a 3 m grid over the Mount, how much sky each point sees and
// how much light reaches it by reflection, for 21 directions of the Sun. Here the terms round the present key light are
// mixed (in a Worker, whenever it has moved half a degree) into one small 3D texture that every lit program reads
// (interiors-glsl.js mkGi…). Rooms keep their own light (interiors.js).
import { Data3DTexture, UnsignedByteType, RGBAFormat, LinearFilter, ClampToEdgeWrapping, ShaderLib } from 'three';

import { AMAH } from '../core/units.js';

export const GI_UNIFORM = 'mkGiTex';
const NEAR = 40 * Math.PI / 180;     // a baked direction counts within this angle of the key light
const BAKED_AMAH = 0.48;              // the bake's geometry (tools/bake/export-soup.mjs): another amah scales the whole Mount
const MOVED = Math.cos(0.5 * Math.PI / 180);

class SharedData3DTexture extends Data3DTexture {
  // three clones a built-in material's uniforms for each material: one texture for all of them
  clone() { return this; }
}

export function createGI(ctx) {
  const url = `${import.meta.env?.BASE_URL ?? '/'}assets/gi/`;
  // a 1-cell stand-in until the first mix lands (and if it never does): the shader then lights an open field
  const tex = new SharedData3DTexture(new Uint8Array(8), 1, 2, 1);
  tex.format = RGBAFormat; tex.type = UnsignedByteType;
  tex.minFilter = tex.magFilter = LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = ClampToEdgeWrapping;
  tex.unpackAlignment = 1;
  tex.name = 'env:bounced-light';
  tex.needsUpdate = true;
  for (const lib of [ShaderLib.standard, ShaderLib.physical]) if (lib?.uniforms) lib.uniforms[GI_UNIFORM] = { value: tex };

  let meta = null, worker = null, busy = false, again = 0, id = 0, enabled = true;
  let sky = false, skyMax = 1, bounceMax = 1, landed = false;
  const want = { dir: [0, 1, 0], ratio: 0 }, have = { dir: [0, -1, 0], ratio: -1 }, sent = { dir: [0, -1, 0], ratio: -1 };
  let resolveReady;
  const ready = new Promise((r) => { resolveReady = r; });
  const stats = { terms: 0, mixes: 0, error: null };

  const fail = (e) => { stats.error = String(e); console.warn('[env] bounced light unavailable', e); resolveReady(false); };
  const waiting = new Map();
  const ask = (terms, next) => new Promise((res, rej) => { waiting.set(++id, { res, rej }); worker.postMessage({ id, terms, next }); });

  async function start() {
    const r = await fetch(`${url}index.json`);
    if (!r.ok) throw new Error(`${r.status} ${url}index.json`);
    meta = await r.json();
    worker = new Worker(new URL('./gi.worker.js', import.meta.url), { type: 'module', name: 'mikdash-gi' });
    worker.onmessage = (e) => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); if (e.data.error) w?.rej(new Error(e.data.error)); else w?.res(e.data); };
    worker.onerror = (e) => { for (const w of waiting.values()) w.rej(e); waiting.clear(); };
    worker.postMessage({ type: 'init', meta, base: new URL(url, globalThis.location?.href).href });
    const s = await ask([[0, 1]]);
    const [nx, ny, nz] = meta.dims;
    // one texture for both halves: the sky below, the bounced light above, slice by slice along y
    const data = new Uint8Array(nx * ny * 2 * nz * 4);
    tex.dispose();
    tex.image = { data, width: nx, height: ny * 2, depth: nz };
    put(s.data, 0);
    sky = true; skyMax = s.max;
    remix();
  }
  function put(half, at) {
    // the bake runs x, y, z with z slowest: the texture's own order, two y ranges interleaved per z layer
    const [nx, ny, nz] = meta.dims, row = nx * ny * 4, d = tex.image.data;
    for (let z = 0; z < nz; z++) d.set(half.subarray(z * row, (z + 1) * row), (z * 2 + at) * row);
    tex.needsUpdate = true;
  }

  /** the baked directions round `dir`, smoothly weighted (Σ = 1); `next`: those a little farther, to have at hand */
  function around(dir) {
    const list = [], next = [];
    let sum = 0;
    meta.dirs.forEach((d, i) => {
      const a = Math.acos(Math.min(1, d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2]));
      const w = a < NEAR ? (1 - a / NEAR) ** 2 : 0;
      if (w > 0.004) { list.push([i + 2, w]); sum += w; } else if (a < NEAR * 1.3) next.push(i + 2);
    });
    if (!list.length) {   // below every ring (a key light at the horizon in the far north): the nearest one
      let best = 0, bd = -2;
      meta.dirs.forEach((d, i) => { const c = d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2]; if (c > bd) { bd = c; best = i; } });
      list.push([best + 2, 1]); sum = 1;
    }
    for (const l of list) l[1] /= sum;
    return { list, next };
  }

  async function remix() {
    if (busy || !sky || performance.now() < again) return;
    busy = true;
    sent.dir = [...want.dir]; sent.ratio = want.ratio;
    try {
      const { list, next } = around(sent.dir);
      const m = await ask([[1, 1], ...list.map(([t, w]) => [t, w * sent.ratio])], next);
      put(m.data, 1);
      bounceMax = m.max; have.dir = sent.dir; have.ratio = sent.ratio; landed = true;
      // the share of the bounced light that was sky, for its colour
      const mean = list.reduce((s, [t, w]) => s + w * meta.mean[t], 0) * sent.ratio;
      stats.skyShare = meta.mean[1] / Math.max(meta.mean[1] + mean, 1e-9);
      stats.terms = list.length + 1; stats.mixes++;
      resolveReady(true);
    } catch (e) {
      // a term did not download: the light stays as it was and is asked for again (the worker forgets a failed term)
      fail(e);
      again = performance.now() + 5000;
    }
    busy = false;
    if (stale()) remix();   // the clock ran on (or jumped) meanwhile
  }

  const stale = () => !landed || want.dir[0] * have.dir[0] + want.dir[1] * have.dir[1] + want.dir[2] * have.dir[2] < MOVED
    || Math.abs(want.ratio - have.ratio) > 0.03 * Math.max(have.ratio, 0.05);

  start().catch(fail);

  return {
    texture: tex,
    stats,
    /** resolves when the first mix is in the texture (true) or cannot be (false) */
    ready: () => ready,
    get enabled() { return enabled; },
    set enabled(on) { enabled = !!on; },
    /**
     * per frame: the key light's direction (world, toward it) and its beam at normal incidence over the sky's irradiance on
     * open ground. Returns true while the texture does not hold this light yet.
     */
    update(dir, ratio) {
      const y = Math.max(dir.y, 0.02), l = Math.hypot(dir.x, y, dir.z);
      want.dir[0] = dir.x / l; want.dir[1] = y / l; want.dir[2] = dir.z / l; want.ratio = ratio;
      const st = stale();
      if (st) remix();
      return st;
    },
    /** the shader's block entries: out[0…3] origin and cell, out[4…7] dims and strength, out[8] / out[9] the halves' maxima */
    params(out) {
      if (!landed || !enabled) { out.fill(0); out[3] = 1; out[4] = out[5] = out[6] = 1; return out; }
      const k = AMAH / BAKED_AMAH;
      out[0] = meta.origin[0] * k; out[1] = meta.origin[1] * k; out[2] = meta.origin[2] * k; out[3] = meta.cell * k;
      out[4] = meta.dims[0]; out[5] = meta.dims[1]; out[6] = meta.dims[2]; out[7] = 1;
      out[8] = skyMax; out[9] = bounceMax;
      return out;
    },
    dispose() {
      worker?.terminate(); worker = null; sky = false;
      for (const lib of [ShaderLib.standard, ShaderLib.physical]) if (lib?.uniforms) delete lib.uniforms[GI_UNIFORM];
      tex.dispose();
    },
  };
}
