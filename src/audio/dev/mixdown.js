// The background as it is heard, mixed down offline (docs/decisions/sound-recordings.md): the real AudioEngine and
// Ambience on an OfflineAudioContext, with a stand-in for the rest of the app (the site model, a clock, the fires, a
// visitor who stands still). Run by mixdown.mjs in a page; the clocks the engine reads are the mixdown's own.
import { PerspectiveCamera, Vector3 } from 'three';
import { SITE } from '../../data/site.js';
import { m2w } from '../../core/units.js';
import { AudioEngine } from '../engine.js';
import { Ambience } from '../ambience.js';

const ZM = { alot: 268, sunrise: 342, sunset: 1141 };                    // Jerusalem, mid April (minutes, summer time)
const altitude = (t) => 68 * Math.sin(Math.PI * (t - ZM.sunrise) / (ZM.sunset - ZM.sunrise)) * (t > ZM.sunrise && t < ZM.sunset ? 1 : 0.6);

/** scene: { t (min after midnight), at: [X, Y, Z], look: [X, Y, Z], seconds, tier, month, cues: [[id, pos, opts, at s]], torches } */
export async function mixdown(scene) {
  const { t, at, look, seconds = 60, tier = 'medium', month = 4, cues = [], torches = [], ambience = true } = scene;
  const real = { now: performance.now.bind(performance), timeout: setTimeout, clear: clearTimeout };
  const tick = () => new Promise((r) => real.timeout.call(globalThis, r, 0));
  const elements = SITE.elements, el = (id) => elements[id] || null;
  const camera = new PerspectiveCamera(60, 1, 0.1, 100);
  m2w(at[0], at[1], at[2], camera.position); camera.lookAt(m2w(look[0], look[1], look[2]));
  const altar = scene.pyre;
  const fires = [...(altar ? [{ id: 'pyre', kind: 'pyre', intensity: 1, pos: altar }] : []), ...torches.map((p, i) => ({ id: `torch${i}`, kind: 'torch', intensity: 1, pos: p }))];
  const ctx = {
    quality: { key: tier }, camera, bus: null, site: { elements }, elOpt: el, params: {},
    time: { t, ms: Date.UTC(2027, month - 1, 14) + t * 60000, zmanim: ZM, speed: 1, sun: { altitude: altitude(t) }, date: { y: 2027, m: month, d: 14 } },
    fx: { list: () => fires },
  };
  const sr = 32000, oc = new OfflineAudioContext(2, seconds * sr, sr);
  Object.defineProperty(oc, 'state', { get: () => 'running' });
  Object.defineProperty(oc, 'baseLatency', { value: 0 });
  const engine = new AudioEngine(ctx);
  engine.ac = oc; engine.state = 'running'; engine.build();
  const amb = new Ambience(ctx, engine);
  if (ambience) amb.start();
  // everything the scene may play, decoded or rendered before the clock starts
  const R = engine.renderer, warm = [];
  if (ambience) {
    for (const [id, o] of [...amb.bedSpecs(), ['night-insects', {}], ['sparrows', {}], ['water-channel', {}]]) warm.push(R.get('loop', id, o, engine.synthRate, { pin: true }));
    for (const [id, n, k] of [['songbird', 6], ['doves', 5], ['swifts', 4], ['sheep', 6, 'lamb'], ['sheep', 2, 'ram']]) for (let v = 0; v < n; v++) warm.push(R.get('cue', id, { ...(k ? { kind: k } : {}), ...(v ? { v } : {}) }, engine.synthRate, { pin: true }));
  }
  for (const [id, , o] of cues) if (id === 'choir-psalm') warm.push(...engine.fetchSection(o)); else warm.push(R.get('cue', id, engine.synthOpts({}, o, 0), engine.rateFor(id)));
  warm.push(R.get('ir', 'court', { maxLen: 3.5 }, sr, { pin: true }));
  const failed = (await Promise.allSettled(warm)).filter((r) => r.status === 'rejected').map((r) => String(r.reason?.message || r.reason));

  // the mixdown's own clock for the engine: performance.now and setTimeout run on the offline context's time
  const timers = new Map(); let seq = 0;
  const base = real.now();
  performance.now = () => base + oc.currentTime * 1000;
  globalThis.setTimeout = (fn, ms = 0) => { timers.set(++seq, { at: oc.currentTime + ms / 1000, fn }); return seq; };
  globalThis.clearTimeout = (n) => timers.delete(n);
  const played = {}, loops = {};
  const cue = engine.cue.bind(engine);
  engine.cue = (id, pos, o) => { played[id] = (played[id] || 0) + 1; return cue(id, pos, o); };
  const todo = cues.map((c) => [...c]);
  const step = 0.1;
  const frame = () => {
    for (const [n, x] of [...timers]) if (x.at <= oc.currentTime + 1e-6) { timers.delete(n); x.fn(); }
    ctx.time.ms += step * 1000;
    while (todo.length && todo[0][3] <= oc.currentTime) { const [id, pos, o] = todo.shift(); engine.cue(id, pos, o); }
    engine.update(step);
    amb.update(step);
    for (const l of engine.loops) if (l.nodes) { const k = l.id + (l.sOpts.far ? ' (far)' : '') + (l.sOpts.size ? ` ${l.sOpts.size}` : ''); loops[k] = Math.max(loops[k] || -99, 20 * Math.log10(engine.estimate(l) + 1e-9)); }
  };
  for (let k = 1; k * step < seconds; k++) oc.suspend(k * step).then(async () => { frame(); await tick(); oc.resume(); });
  frame();
  let buf;
  try { buf = await oc.startRendering(); } finally { performance.now = real.now; globalThis.setTimeout = real.timeout; globalThis.clearTimeout = real.clear; }
  const L = buf.getChannelData(0), D = buf.getChannelData(1), pcm = new Int16Array(L.length * 2);
  for (let i = 0; i < L.length; i++) { pcm[2 * i] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[2 * i + 1] = Math.max(-1, Math.min(1, D[i])) * 32767; }
  const bytes = new Uint8Array(pcm.buffer); let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return { sr, pcm: btoa(s), played, loops: Object.fromEntries(Object.entries(loops).map(([k, v]) => [k, +v.toFixed(1)])), failed, files: R.recordings.stats };
}
