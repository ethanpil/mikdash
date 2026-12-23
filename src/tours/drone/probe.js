// Looking ahead. What the simulation shows is a pure function of the minute, so a choreography can be asked where its
// people will be in the next half minute: its own update() runs for that minute with stand-ins for the drawn figures,
// their places and poses are written down, and everything it touched is put back. Nothing is drawn, heard or lit by it.
//
//   createProbe(ctx) -> { read(entry, t, take), reader }
//     read(entry, t, take): take(slot, index) is called for each figure the choreography wants at minute t
//     points(slot, out): the points of a figure that matter to a camera, in world metres: out = Float64Array(PT):
//       feet 0–2, head 3–5, right hand 6–8, left hand 9–11, heading 12 (degrees), height 13 (metres)
// Call read() before the simulation's update of the same frame (PRIORITY.sim − 1): what is not a pooled figure (a door, a
// limb on the fire) is set by that update again before the frame is drawn.
import { Vector3 } from 'three';

export const PT = 14;
const EYE = 0.1; // metres above the head bone's joint: the eyes and brow
const same = (r) => () => r;

/** stands in for a drawn figure while a choreography is asked about another minute: takes everything, shows nothing */
class Ghost {
  constructor() { this.real = null; this.at = new Vector3(); this.object3D = { position: this.at, visible: false, userData: {}, updateMatrixWorld() {}, updateWorldMatrix() {} }; }
}
function ghostOf(real) {
  const g = new Ghost();
  g.real = real;
  const own = {
    object3D: g.object3D, setVisible: null, isGhost: true,
    setSite(X, Y, Z) {
      const A = g.real.sys?.amah;
      siteTo(g.real, X, Y, Z, g.at, A);
      return p;
    },
    setPosition(v) { g.at.copy(v); return p; },
  };
  const p = new Proxy(own, {
    get(t, k) {
      const v = t[k];
      if (v) return v;
      const r = g.real?.[k];
      return typeof r === 'function' ? same(p) : r;
    },
    set: () => true,
  });
  return p;
}
let m2wRef = null;
const req = { x: 0, z: 0, hint: null, ok: false };
function siteTo(real, X, Y, Z, out) {
  const exact = typeof Z === 'number' && Number.isFinite(Z), near = Z && Number.isFinite(Z.near) ? Z.near : null;
  m2wRef(X, Y, exact ? Z : near ?? 0, out);
  if (exact || !real.sys?.resolveFloor) return out;
  req.x = out.x; req.z = out.z; req.hint = near != null ? out.y : null; req.ok = false;
  out.y = real.sys.resolveFloor(req);
  return out;
}

const NONE = Object.freeze({ ok: false, from: 0, span: 0 });
const noop = () => null;

export function createProbe(ctx, { m2w }) {
  m2wRef = m2w;
  const ghosts = new WeakMap();
  const dark = Object.create(ctx, { fx: { value: null }, audio: { value: null }, ui: { value: null }, probing: { value: true } });
  const sims = new WeakMap();
  const simOf = (e) => {
    let s = sims.get(e);
    if (!s) {
      const fire = { exists: false, set() { return fire; } };
      s = Object.create(e.sim, {
        ctx: { value: dark }, lod: { value: 0 }, forced: { value: true }, crossing: { value: NONE },
        fireWant: { value: (id, v) => v }, fire: { value: () => fire }, sound: { value: noop }, caption: { value: noop }, cueAt: { value: noop }, due: { value: () => true },
      });
      sims.set(e, s);
    }
    return s;
  };
  const ghost = (real) => { let g = ghosts.get(real); if (!g) ghosts.set(real, g = ghostOf(real)); return g; };

  /** run the entry's update at minute t with nothing of it to be seen, and hand each wanted figure to take(slot, n) */
  function read(e, t, take) {
    if (!e?.inited || e.failed) return false;
    const kept = [];
    let n = 0;
    for (const p of e.pools) {
      for (const s of p.slots) {
        const was = {}, vecs = [];
        for (const k of Object.keys(s)) {
          const v = s[k];
          was[k] = v;
          if (Array.isArray(v)) vecs.push(v, v.slice()); else if (v?.isVector3) vecs.push(v, v.clone());
        }
        kept.push(s, was, vecs);
        if (s.actor) s.actor = ghost(s.actor);
        s.want = false;
      }
    }
    const crowds = [];
    for (const c of e.crowds) { crowds.push(c, { ...c }); c.crowd = c.crowd ? ghost(c.crowd) : NOCROWD; c.want = false; }
    // (what stands only on some dates is shown and put away by the module itself: put back too, or the plan takes a coming
    // minute's things for this one's)
    const sets = [];
    for (const g of ctx.scene.children) if (g.userData.dated) sets.push(g, g.visible, g.userData.moves);
    const forced = e.forced, fx = ctx.fx, audio = ctx.audio;
    e.forced = true;
    // (what was made at the choreography's start holds the real ctx: no fire is lit and no sound made through that either)
    ctx.fx = ctx.audio = null;
    let ok = true;
    try {
      e.mod.update(dark, e.state, t, 0, simOf(e));
      for (const p of e.pools) for (const s of p.slots) {
        // (a figure the module called up only now, for the first time: it is real, and stays)
        const was = kept[n * 3 + 1];
        if (was && !was.actor && s.actor) was.actor = s.actor;
        if (was?.actor && s.want && s.placed && s.actor) take(s, n, was.actor);
        n++;
      }
    } catch (err) { ok = false; if (!e._probeWarned) { e._probeWarned = true; console.warn(`[drone] ${e.id}: cannot look ahead`, err); } }
    e.forced = forced; ctx.fx = fx; ctx.audio = audio;
    for (let i = 0; i < sets.length; i += 3) { sets[i].visible = sets[i + 1]; sets[i].userData.moves = sets[i + 2]; }
    for (let i = 0; i < kept.length; i += 3) {
      const s = kept[i], was = kept[i + 1], vecs = kept[i + 2];
      if (!was.actor && s.actor) was.actor = s.actor;
      for (const k of Object.keys(s)) if (!(k in was)) s[k] = undefined;
      Object.assign(s, was);
      for (let j = 0; j < vecs.length; j += 2) { const v = vecs[j], o = vecs[j + 1]; if (Array.isArray(v)) { v.length = o.length; for (let q = 0; q < o.length; q++) v[q] = o[q]; } else v.copy(o); }
    }
    for (let i = 0; i < crowds.length; i += 2) { const c = crowds[i], was = crowds[i + 1]; for (const k of Object.keys(c)) if (!(k in was)) c[k] = undefined; Object.assign(c, was); }
    e.nextAt = 0; // (the present minute again before anything is drawn)
    return ok;
  }

  // ---- the points of a figure
  const fr = [0, 0, 0], v = new Vector3();
  let mat = null;
  const bones = new Map(); // `${rig}|${clip}|${phase 1/24}` → [headx, heady, headz, rx, ry, rz, lx, ly, lz] in the figure's frame at scale 1
  function local(actor, pose, phase) {
    const arch = actor.arch, atlas = actor.sys?.atlas;
    if (!arch || !atlas) return null;
    const clip = arch.clip(pose) || arch.clip('stand');
    if (!clip) return null;
    const ph = Number.isFinite(phase) ? phase : 0, q = Math.round((clip.loop ? ph - Math.floor(ph) : Math.min(1, Math.max(0, ph))) * 24);
    const key = `${arch.key}|${clip.name}|${q}`;
    let b = bones.get(key);
    if (b) return b;
    if (bones.size > 4000) bones.clear();
    const I = arch.rig.index;
    atlas.sample(clip, q / 24, fr);
    b = new Float32Array(9);
    const put = (bone, o, up) => {
      if (bone == null) { b[o] = b[0]; b[o + 1] = b[1]; b[o + 2] = b[2]; return; }
      mat = atlas.boneMatrix(arch.rig, fr[0], fr[1], fr[2], bone, mat || undefined);
      v.set(0, up, 0).applyMatrix4(mat);
      b[o] = v.x; b[o + 1] = v.y; b[o + 2] = v.z;
    };
    put(I.head, 0, arch.isAnimal ? 0 : EYE);
    put(I.hand_r, 3, 0);
    put(I.hand_l, 6, 0);
    bones.set(key, b);
    return b;
  }
  /** slot: a pool's slot (live or while read() shows it); real: the drawn figure behind it */
  function points(slot, real, out) {
    const p = slot.pos, h = Number.isFinite(slot._heading) ? slot._heading : 0, yaw = -h * Math.PI / 180;
    const c = Math.cos(yaw), s = Math.sin(yaw), k = real.scale || 1, b = local(real, slot._pose || 'stand', slot._phase);
    out[0] = p.x; out[1] = p.y; out[2] = p.z;
    for (let i = 0; i < 3; i++) {
      const o = i * 3, x = b ? b[o] * k : 0, y = b ? b[o + 1] * k : 1.6, z = b ? b[o + 2] * k : 0;
      out[3 + o] = p.x + c * x + s * z; out[4 + o] = p.y + y; out[5 + o] = p.z - s * x + c * z;
    }
    out[12] = h;
    out[13] = (real.arch?.H || 1.7) * k;
    return out;
  }
  return { read, points };
}
const NOCROWD = { setPose() {}, setVisible() {}, setCount() {}, setProps() {} };
