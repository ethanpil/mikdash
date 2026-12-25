// The whole schedule in Node, without a browser: the real sim (src/sim) on the real clock (src/time), its figures recorded
// instead of drawn. For checks that go through every rite of a day (actions-check.mjs) and for a quick look (at.mjs).
//   const S = await openSim({ date: '2026-12-22' });  S.at(minute);  S.figures() → [{ owner, pool, i, role, arch, pose, clip,
//   phase, prop, prop2, X, Y, Z (site amot), x, y, z (m), h (deg), scale, … }], S.props() (standing free), S.close()
// The floor is the height the scripts state (no collision world): stairs are where the scripts put them. openSim({ world: true })
// also builds the real buildings with their moving parts (S.world; world-node.mjs).
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { Object3D, Vector3 } from 'three';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

export async function openSim({ date = '2026-12-22', q = 'medium', world = false, detail = 1 } = {}) {
  const server = await createServer({ root: ROOT, configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  const load = (p) => server.ssrLoadModule(p);
  const { createContext } = await load('/src/core/context.js');
  const { readParams } = await load('/src/core/params.js');
  const { AMAH } = await load('/src/core/units.js');
  const { ROLES, ARCHETYPES, ANIMALS } = await load('/src/people/roles.js');
  const { HUMAN_CLIPS, WINDLASS, WINDLASS_RAISE, STAFF, MITRE_GRASP, CRANK, WAVE_UNDER, KNEAD, EAT } = await load('/src/people/clips.js');
  const { QUAD_CLIPS, BIRD_CLIPS } = await load('/src/people/animal-clips.js');
  const { PROPS } = await load('/src/people/props.js');
  const { parseProp } = await load('/src/people/contents.js');
  const { getRig } = await load('/src/people/rig.js');
  const { poseAlongPath } = await load('/src/people/util.js');
  const updates = [];
  const engine = { renderer: null, scene: new Object3D(), camera: Object.assign(new Object3D(), { getWorldDirection: (v) => v.set(0, 0, -1) }), onUpdate: (fn) => { updates.push(fn); return () => {}; }, drawing: false };
  const ctx = createContext(engine, readParams(`?shot=1&date=${date}`), { key: q, maxFigures: 1e9, drawDistance: 1e9, detail });
  engine.camera.position.set(100, 10, -160);
  ctx.movables.set = Map.prototype.set.bind(ctx.movables);
  const door = () => { const ud = { openAmount: 0, open(f) { ud.openAmount = f; }, openGroup(g, f) { ud.openAmount = Math.max(ud.openAmount, f); } }; const o = new Object3D(); o.userData = ud; return o; };
  // the real buildings, tables, altar, laver, Menorah with their moving parts (world-node.mjs), or doors that only count
  const built = world ? await (await import('./world-node.mjs')).buildWorldNode(ctx, load) : null;
  for (const id of Object.keys(ctx.site.elements)) if (/gate|door|wicket/.test(id) && !ctx.movables.has(`door:${id}`)) ctx.movables.set(`door:${id}`, door());
  const actors = new Set(), props = [];
  const clipOf = (a) => {
    const set = a.animal ? (QUAD_CLIPS[a.pose] ? QUAD_CLIPS : BIRD_CLIPS) : HUMAN_CLIPS, pick = (n) => (n && set[n] ? n : null), pose = a.pose || 'stand';
    if (a.animal) return pick(pose) || 'stand';
    const A = a.prop && PROPS[a.prop.name], B = a.prop2 && PROPS[a.prop2.name], pa = A?.poses?.[pose], pb = B?.poses?.[pose];
    let n = null;
    if (A && B && A.poses2?.[pose]) n = pick(A.poses2[pose]); else if (!B || !pb) n = pick(pa); else if (!A) n = pick(`${pb}_l`); else n = pick(`${pa}_2`) || pick(pa) || pick(`${pb}_l`);
    return n || pick(pose) || 'stand';
  };
  const hash = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
  const mk = (role, o = {}) => {
    const def = o.animal ? { arch: role, scale: [0.92, 1.08] } : ROLES[role] || ROLES.israelite, s = def.scale || [1, 1];
    const a = { role, animal: !!o.animal, arch: def.arch, rig: getRig(o.animal ? ANIMALS[role].rig : ARCHETYPES[def.arch].rig), pose: def.pose || 'stand', phase: NaN, prop: null, prop2: null, x: 0, y: 0, z: 0, heading: 0, visible: false, scale: o.scale ?? s[0] + (s[1] - s[0]) * hash(o.seed || 1) };
    a.scale0 = a.scale; a.object3D = new Object3D();
    Object.assign(a, {
      setVisible(v) { a.visible = v; return a; }, setHeading(h) { a.heading = h; return a; }, setPose(p, ph) { a.pose = p; a.phase = ph == null ? NaN : ph; return a; },
      setProp(n, hand = 'right') { a.prop = n ? { ...parseProp(n), raw: n, side: /^l/i.test(hand) ? 'l' : 'r' } : null; a.prop2 = null; return a; },
      setProps(r, l) { a.prop = r ? { ...parseProp(r), raw: r, side: 'r' } : null; a.prop2 = l ? { ...parseProp(l), raw: l, side: 'l' } : null; return a; },
      setLaid(l) { a.laid = l || null; return a; }, setHeadgear() { return a; }, setShaven() { return a; }, setGarb() { return a; }, setLead(h) { a.lead = h; return a; }, setSpeed() { return a; }, setScale(v) { a.scale = v ?? a.scale0; return a; },
      setSite(X, Y, Z) { a.x = X * AMAH; a.z = -Y * AMAH; a.y = (Number.isFinite(Z) ? Z : 16) * AMAH; a.object3D.position.set(a.x, a.y, a.z); return a; },
      setPosition(v) { a.x = v.x; a.y = v.y; a.z = v.z; a.object3D.position.copy(v); return a; }, dispose() { actors.delete(a); },
    });
    actors.add(a);
    return a;
  };
  const phaseFor = (who, pose = 'walk', metres = 0) => {
    const a = typeof who === 'string' ? { pose, scale: 1, rig: getRig('man') } : who, was = a.pose;
    a.pose = pose; const n = clipOf(a); a.pose = was;
    const c = (a.animal ? QUAD_CLIPS[n] : HUMAN_CLIPS[n]), st = strideOf(a, c);
    const p = metres / (st || 1.45);
    return p - Math.floor(p);
  };
  const strideOf = (a, c) => (c?.stride ? (typeof c.stride === 'number' ? c.stride : a.rig.dims[c.stride] ?? 1.45) * a.scale : 0);
  const noop = () => {};
  ctx.people = {
    spawn: (o = {}) => mk(o.role || 'israelite', o), spawnAnimal: (k, o = {}) => mk(k, { ...o, animal: true }),
    spawnProp(name) { const o = new Object3D(), p = { name, c: null, X: 0, Y: 0, Z: 0, h: 0, visible: false, object3D: o }; Object.assign(p, { setVisible(v) { p.visible = v; return p; }, setSite(X, Y, Z) { p.X = X; p.Y = Y; p.Z = Z; o.position.set(X * AMAH, Z * AMAH, -Y * AMAH); return p; }, setHeading(h) { p.h = h; return p; }, setProp(n) { p.c = n ? parseProp(n) : null; p.raw = n; return p; }, setPosition(v) { p.X = v.x / AMAH; p.Y = -v.z / AMAH; p.Z = v.y / AMAH; return p; }, setPose() { return p; }, setScale() { return p; }, setProps(r) { return p.setProp(r); }, dispose() {} }); p.c = parseProp(name); p.name = p.c.name; props.push(p); return p; },
    crowd: () => ({ setVisible: noop, setPose: noop, setCount: noop, dispose: noop, place: noop, setMember: noop, setSite: noop, set: noop, setProp: noop, commit: noop }),
    util: { poseAlongPath, phaseFor }, stations: { windlass: WINDLASS, windlassRaise: WINDLASS_RAISE, staff: STAFF, mitreGrasp: MITRE_GRASP, crank: CRANK, waveUnder: WAVE_UNDER, knead: KNEAD, eat: EAT },
    poses: Object.keys(HUMAN_CLIPS), root: new Object3D(), system: { actors, setSnap: noop },
  };
  const fires = new Map();
  ctx.fx = { fires, add: (s) => { fires.set(s.id, { spec: s, target: 0 }); return fires.get(s.id); }, setFire: (id, v) => { const f = fires.get(id); if (f) f.target = v; }, remove: (id) => fires.delete(id?.spec?.id ?? id), snap: noop };
  // what the rites hand to the altar's fire (world/altar/burning.js), by owner
  if (!built) ctx.altarFire = { items: new Map(), lay(owner, items) { this.items.set(owner, items); }, aim: () => null, aside: () => {}, top: () => 27, list: () => [] };
  ctx.everywhere = true;                       // what is drawn only near the visitor (g4/bench.js) is here drawn everywhere
  ctx.player = { position: engine.camera.position, mode: 'walk', heading: 0, pitch: 0, eye: engine.camera.position };
  const err = console.error, errors = []; console.error = (...a) => { errors.push(a.map((x) => x?.stack || String(x)).join(' ')); };
  await (await load('/src/time/index.js')).init(ctx);
  await (await load('/src/sim/index.js')).init(ctx);
  // the day's heavy plans (private offerings, courts, chambers, Nikanor, the Sanhedrin) wait for the first image
  ctx.bus.emit('firstFrame');
  console.error = err;
  const rt = ctx.schedule.runtime;
  const S = {
    ctx, rt, errors, AMAH, world: built, HUMAN_CLIPS, QUAD_CLIPS, PROPS, clipOf, strideOf, server, load,
    at(t) { ctx.time.t = ((t % 1440) + 1440) % 1440; ctx.time.frameDelta = 0; ctx.bus.emit('time:jump', ctx.time.t); rt.update(); return S; },
    date(d) { ctx.time.setDate(d); return S; },
    figures() {
      const out = [];
      for (const e of rt.entries) for (const p of e.pools) for (const s of p.slots) {
        if (!s.want || !s.actor) continue;
        const a = s.actor, n = clipOf(a), c = a.animal ? QUAD_CLIPS[n] || BIRD_CLIPS[n] : HUMAN_CLIPS[n];
        out.push({ slot: s, a, owner: e.id, pool: p.name, i: s.index, role: a.role, animal: a.animal, arch: a.arch, rig: a.rig, pose: a.pose, clip: n, C: c, phase: a.phase, prop: a.prop, prop2: a.prop2, X: a.x / AMAH, Y: -a.z / AMAH, Z: a.y / AMAH, x: a.x, y: a.y, z: a.z, h: a.heading, scale: a.scale, stride: strideOf(a, c) });
      }
      return out;
    },
    props: () => props.filter((p) => p.visible),
    close: () => server.close(),
  };
  return S;
}
