// in the page: steps the app by hand and frames shots. window.__film
(() => {
  const c = globalThis.__mikdash, E = c.engine, T = c.time, P = c.player, cam = c.camera, DEG = Math.PI / 180;
  c.renderer.setAnimationLoop(null);
  const F = globalThis.__film = globalThis.__film || {};
  F.ts ??= performance.now() + 1e6;
  const A = c.units?.AMAH || 0.48;
  const V = (p) => ({ x: p[0] * A, y: p[2] * A, z: -p[1] * A });   // site amot -> world metres
  F.V = V;
  // catmull-rom over keys [[u, x,y,z], ...]
  const spline = (keys, u) => {
    if (keys.length === 1) return keys[0].slice(1);
    let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
    const k1 = keys[i], k2 = keys[i + 1], k0 = keys[i - 1] || k1, k3 = keys[i + 2] || k2;
    const h = k2[0] - k1[0] || 1, s = Math.max(0, Math.min(1, (u - k1[0]) / h)), s2 = s * s, s3 = s2 * s;
    return k1.slice(1).map((_, j) => { const a = k1[j + 1], b = k2[j + 1];
      const m1 = keys[i - 1] ? ((b - k0[j + 1]) / (k2[0] - k0[0])) * h : (b - a), m2 = keys[i + 2] ? ((k3[j + 1] - a) / (k3[0] - k1[0])) * h : (b - a);
      return (2 * s3 - 3 * s2 + 1) * a + (s3 - 2 * s2 + s) * m1 + (-2 * s3 + 3 * s2) * b + (s3 - s2) * m2; });
  };
  F.slots = function* () { for (const e of c.schedule.runtime.entries) { if (!e.relevant) continue; for (const p of e.pools) for (const q of p.slots) if (q.want && q.placed) yield { e, p, q }; } };
  F.who = (x, y, r = 12, z = null) => { const o = []; const w = V([x, y, z || 0]); for (const { e, p, q } of F.slots()) { const d = Math.hypot(q.pos.x - w.x, q.pos.z - w.z); if (d < r && (z == null || Math.abs(q.pos.y - w.y) < 3)) o.push([+d.toFixed(1), `${e.id || e.module?.id || e.mod?.id || '?'}/${p.id || p.name || p.key || '?'}#${q.index}`, q._pose, [q.pos.x / A, -q.pos.z / A, q.pos.y / A].map((v) => +v.toFixed(1)).join(','), Math.round(q.heading ?? q.h ?? -1)]); } return o.sort((a, b) => a[0] - b[0]); };
  const find = (spec) => { // 'pool#i' | 'pose:x' [near]
    for (const { e, p, q } of F.slots()) { const n = `${p.id || p.name || p.key}#${q.index}`; if (n === spec || `${e.id}/${n}` === spec) return q; }
    if (spec.startsWith('pose:')) for (const { q } of F.slots()) if (q._pose === spec.slice(5)) return q;
    return null;
  };
  F.find = find;
  let S = null, tr = null;
  const place = () => {
    if (!S) return;
    const u = Math.min(1, F.sec / S.len), e = S.ease === false ? u : S.ease === 'in' ? u * u : S.ease === 'io' ? u * u * (3 - 2 * u) : u;
    let p = V(spline(S.cam, e)), l = V(spline(S.look, e));
    if (S.follow) { const q = find(S.follow); if (q) { const t = { x: q.pos.x, y: q.pos.y, z: q.pos.z }, k = S.lag ?? 0.2; if (!tr) tr = t; else for (const a of ['x', 'y', 'z']) tr[a] += (t[a] - tr[a]) * k; }
      if (tr) { const o = V([0, 0, 0]); l = { x: l.x + tr.x - o.x, y: l.y + tr.y, z: l.z + tr.z }; if (S.rel !== 'look') p = { x: p.x + tr.x, y: p.y + tr.y, z: p.z + tr.z }; } }
    const sh = S.shake || 0, t = F.sec;
    if (sh) { p.x += sh * 0.02 * Math.sin(t * 7.1) ; p.y += sh * 0.02 * Math.sin(t * 9.3 + 1); l.x += sh * 0.05 * Math.sin(t * 6.1 + 2); l.y += sh * 0.05 * Math.sin(t * 8.7); }
    if (S.hit != null && t >= S.hit) { const k = (S.jolt ?? 1) * Math.exp(-(t - S.hit) * 6), w = t - S.hit; p.y += 0.05 * k * Math.sin(w * 55); l.y += 0.09 * k * Math.sin(w * 47 + 1); l.x += 0.06 * k * Math.sin(w * 39); l.z += 0.06 * k * Math.sin(w * 61); }
    F.ev = Array.isArray(S.ev) ? S.ev[0] + (S.ev[1] - S.ev[0]) * u : S.ev || 1;
    const fov = Array.isArray(S.fov) ? S.fov[0] + (S.fov[1] - S.fov[0]) * e : S.fov || 40;
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    const dx = l.x - p.x, dy = l.y - p.y, dz = l.z - p.z, pitch = Math.atan2(dy, Math.hypot(dx, dz)), yaw = Math.atan2(-dx, -dz);
    P.velocity?.set?.(0, 0, 0); P.position.set(p.x, p.y - 1.6, p.z); P.setLook(-yaw / DEG, pitch / DEG);
    cam.position.set(p.x, p.y, p.z); cam.rotation.set(pitch, yaw, (S.roll || 0) * DEG, 'YXZ'); cam.updateMatrixWorld(); F.focus?.();
  };
  if (!F.hooked) { F.hooked = 1; E.onUpdate(() => F.place(), 31); E.onUpdate(() => F.crowdStep?.(), 15); }
  F.place = place;
  // hide: [[x0,y0,x1,y1]] — the simulation's own bystanders who would stand while everyone lies prostrate (Tamid 7:3)
  F.late = () => { for (const h of S?.hide || []) for (const { q } of F.slots()) { const X = q.pos.x / A, Y = -q.pos.z / A; if (X > h[0] && X < h[2] && Y > h[1] && Y < h[3] && !/prostr/.test(q._pose || '')) q.actor?.setVisible(false); } };
  if (!F.hookLate) { F.hookLate = 1; E.onUpdate(() => F.late(), 15.5); }
  const tick = (dt) => { F.ts += dt * 1000; F.crowdStep?.(); E.tick(F.ts); };
  F.tick = tick;
  /** begin a shot: { t:'sunrise+3.2', len, speed, cam:[[u,X,Y,Z]..], look:[..], fov, follow, pre } */
  for (const x of [...(F.extras || []), ...(F.props || [])]) (x.c || x.a)?.dispose?.(); F.extras = []; F.props = [];
  const propStep = () => { for (const { s: q, a } of F.props || []) { // keys [[sec, X,Y,Z (its middle, amot), yaw, pitch], ...] in degrees
    const K = q.keys, t = F.sec; if (t < K[0][0]) { a.setVisible(false); continue; }
    let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++;
    const k = K[i], n = K[i + 1] || k, u = Math.max(0, Math.min(1, (t - k[0]) / ((n[0] - k[0]) || 1))), m = k.slice(1).map((v, j) => v + (n[j + 1] - v) * u);
    const o = a.object3D, p = V(m); o.rotation.set((m[5] || 0) * DEG, m[3] * DEG, m[4] * DEG, 'YZX'); o.quaternion.setFromEuler(o.rotation);
    const d = o.position.clone().set(q.mid || 0.9, 0, 0).applyQuaternion(o.quaternion); o.position.set(p.x - d.x, p.y - d.y, p.z - d.z); a._placed(); a.setVisible(true); } };
  const crowdStep = () => { propStep(); for (const x of F.extras) { const q = x.s; if (q.fall != null) { const u = Math.max(0, Math.min(0.56, (F.sec - q.fall) / (q.dur || 2.2))); x.c.setPose('prostrate', u); } } };
  F.begin = (s) => {
    for (const x of F.extras) x.c.dispose(); F.extras = [];
    for (const q of s.extras || []) F.extras.push({ s: q, c: c.people.crowd({ roles: q.roles || ['israelite'], count: q.count, region: { min: q.min, max: q.max, z: q.z }, heading: q.heading ?? 270, pose: q.pose || (q.fall != null ? 'prostrate' : 'stand'), layout: q.fall != null ? 'prostrate' : undefined, seed: q.seed || 5 }) });
    F.crowdStep = crowdStep;
    for (const x of F.props || []) x.a.dispose?.(); F.props = [];
    for (const q of s.props || []) { const a = c.people.spawnProp(q.name); a.setVisible(false); F.props.push({ s: q, a }); }
    S = s; tr = null; F.sec = 0; F.len = s.len; E.drawing = false;
    if (s.date && s.date !== T.dateString) T.setDate(s.date);
    P.setMode('fly'); T.pause(false); T.setSpeed(s.speed || 1);
    const t0 = T.parse(s.t), pre = s.pre ?? 1.5;
    T.set(t0 - pre * (s.speed || 1) / 60); place();
    for (let i = 0; i < pre * 24; i++) tick(1 / 24);
  };
  F.step = (dt, draw) => { E.drawing = draw; tick(dt); F.sec += dt; };
  F.draw1 = () => { E.drawing = true; F.ts += 0.01; E.tick(F.ts); };
  F.grab = async (type = 'image/jpeg', q = 0.95) => { const gl = c.renderer.getContext(); const cv = c.renderer.domElement; const b = await new Promise((r) => cv.toBlob(r, type, q)); const u = new Uint8Array(await b.arrayBuffer()); let o = ''; for (let i = 0; i < u.length; i += 32768) o += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(o); };
  // depth of field in scene-linear light, before bloom and the tone map
  F.dofReady ??= (async () => {
    const src = await (await fetch('/src/render/post.js')).text(), u = src.match(/from "([^"]*postprocessing[^"]*)"/)[1];
    const { DepthOfFieldEffect, EffectPass } = await import(u);
    const comp = c.post.composer, fx = comp.passes.findIndex((p) => p.getDepthTexture && p.constructor.name === 'FXPass');
    F.dof = new DepthOfFieldEffect(cam, { worldFocusDistance: 5, worldFocusRange: 6, bokehScale: 4, resolutionScale: 0.5 });
    F.dofPass = new EffectPass(cam, F.dof); F.dofPass.enabled = false;
    comp.addPass(F.dofPass, (fx < 0 ? 2 : fx) + 1);
    return comp.passes.map((p) => p.constructor.name);
  })();
  if (!F.evHook) { F.evHook = 1; const pl = c.post.pipeline, o = pl.updateFrame.bind(pl); pl.updateFrame = () => { o(); const k = F.ev || 1; if (k !== 1) { const ex = pl.exposureTotal * k; c.renderer.toneMappingExposure = ex; pl.post?.update(ex); } }; }
  F.focus = () => { const d = S?.dof, pass = F.dofPass; if (!pass) return; pass.enabled = !!d; if (!d) return;
    const u = Math.min(1, F.sec / S.len); let m;
    if (d.follow) { const q = find(d.follow); if (q) m = Math.hypot(q.pos.x - cam.position.x, q.pos.y + 1.3 - cam.position.y, q.pos.z - cam.position.z); else m = F.lastM || 6; }
    else { const k = d.at, i = Math.max(0, k.findLastIndex((x) => x[0] <= u)), a = k[i], b = k[i + 1] || a, w = b === a ? 0 : (u - a[0]) / (b[0] - a[0]), e = w * w * (3 - 2 * w);
      const L = (x) => { const p = V(x.slice(1)); return Math.hypot(p.x - cam.position.x, p.y - cam.position.y, p.z - cam.position.z); }; m = Math.exp(Math.log(L(a)) * (1 - e) + Math.log(L(b)) * e); }
    F.lastM = m; const M = F.dof.cocMaterial; M.worldFocusDistance = m; M.worldFocusRange = m * (d.range ?? 0.9); F.dof.bokehScale = (d.bokeh ?? 5) * innerHeight / 1080; };
  return 'ok';
})()
