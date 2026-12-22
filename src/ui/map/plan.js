// The plan of the Mount, drawn only from ctx.site (the boxes, stairs and columns the world itself is built from). More of
// it shows as the visitor draws nearer: from far the walls and the Temple as one block, then the courts, then rooms,
// doorways and steps. Each kind fades in over a short range of scales, so nothing pops.
// The drawing is a list of short steps, coarse to fine: mappanel.js runs them within a time budget and drops the rest
// when a new gesture begins. No texture finer than 6 px is drawn: it would only be grey noise.
import { palette } from './palette.js';

const ramp = (k, a, b) => Math.max(0, Math.min(1, (k - a) / (b - a)));
const SANCTUARY = /^heichal\./;

/** the site's elements sorted by kind, once */
let index = null;
function indexOf(site) {
  if (index?.site === site) return index;
  const els = Object.values(site.elements || {}).filter((e) => e.box);
  const level = (e) => e.box.max[2] >= -1 && e.box.min[2] <= 30;
  const kind = (k, f) => els.filter((e) => e.kind === k && level(e) && (!f || f(e)));
  index = {
    site, by: site.elements || {},
    floors: els.filter((e) => e.kind === 'floor').sort((a, b) => a.box.max[2] - b.box.max[2]),
    stoas: els.filter((e) => e.id.startsWith('mount.stoa.')),
    rooms: kind('chamber', (e) => e.box.min[2] < 22.5 && !e.id.includes('.moked.chamber.')),
    inner: kind('chamber', (e) => e.id.includes('.moked.chamber.')),
    ramps: kind('ramp', (e) => !e.id.startsWith('context.')),
    stairs: kind('stair', (e) => e.params?.form !== 'spiral' && !/taim|mesibah/.test(e.id)),
    walls: kind('wall', (e) => e.id !== 'mount.soreg' && e.box.min[2] < 30),
    gates: els.filter((e) => e.kind === 'gate' && e.box.max[2] > -1),
    doors: kind('opening', (e) => e.box.min[2] <= 23 && !/lul|revuvah/.test(e.id)),
  };
  return index;
}

/** the Sanctuary seen as one building: the body and its wider front */
function blockOf(I) {
  if (I.block) return I.block;
  const b = [[Infinity, Infinity], [-Infinity, -Infinity]], f = [[Infinity, Infinity], [-Infinity, -Infinity]];
  for (const e of I.walls) {
    if (!SANCTUARY.test(e.id)) continue;
    const o = /ulam|wall\.east/.test(e.id) ? f : b;
    for (const i of [0, 1]) { o[0][i] = Math.min(o[0][i], e.box.min[i]); o[1][i] = Math.max(o[1][i], e.box.max[i]); }
  }
  return (I.block = { body: b, front: f, all: [[Math.min(b[0][0], f[0][0]), Math.min(b[0][1], f[0][1])], [Math.max(b[1][0], f[1][0]), Math.max(b[1][1], f[1][1])]] });
}
export const sanctuaryBlock = (site) => blockOf(indexOf(site || {})).all;

/**
 * What no name may run across at this scale: [l, b, r, t, solid] in amot. solid: nothing may lie on it (a wall, a ring);
 * otherwise a name lies wholly inside it or wholly outside (a room's outline, a table).
 */
export function obstacles(ctx, model, { k, far, parts, things = [], x0, x1, y0, y1 }) {
  const I = indexOf(ctx.site || {}), out = [], near = 1 - far;
  const put = (mn, mx, solid) => { if (mx[0] > x0 && mn[0] < x1 && mx[1] > y0 && mn[1] < y1) out.push([mn[0], mn[1], mx[0], mx[1], solid]); };
  const box = (e, solid = false) => e && put(e.box.min, e.box.max, solid);
  for (const e of I.walls) if (e.id.startsWith('mount.') || (near > 0.3 && (parts > 0.3 || !SANCTUARY.test(e.id)))) box(e, true);
  for (const e of I.gates) if (parts > 0.3 || !SANCTUARY.test(e.id)) box(e, true);
  for (const e of I.stoas) box(e);
  if (near <= 0.3) { put(model.temple[0], model.temple[1], false); return out; }
  if (parts <= 0.3) { const b = blockOf(I).all; put(b[0], b[1], false); }
  const path = I.by['mount.soreg']?.params?.path;
  if (path) for (let i = 1; i < path.length; i++) { const [a, b] = [path[i - 1], path[i]]; put([Math.min(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.max(a[1], b[1])], true); }
  for (const e of I.rooms) if (parts > 0.3 || !SANCTUARY.test(e.id)) box(e);
  for (const e of I.doors) if (parts > 0.3 || !SANCTUARY.test(e.id)) box(e);
  for (const e of I.ramps) box(e);
  for (const e of I.stairs) {
    const p = e.params || {}, b = e.box, n = p.steps || p.stepRadii?.length || 0;
    box(e, n > 1 && (Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1]) / n) * k > 5.5);
  }
  for (const id of ['azarah.ezrat-yisrael', 'azarah.ezrat-kohanim', 'altar.yesod', 'altar.top']) box(I.by[id]);
  box(I.by['altar.kiyor'], true);
  const hall = I.by['azarah.moked.hall'], inn = hall?.params?.interior;
  if (inn) {
    const o = hall.box;
    put(o.min, [o.max[0], inn.min[1]], true); put([o.min[0], inn.max[1]], o.max, true); put(o.min, [inn.min[0], o.max[1]], true); put([inn.max[0], o.min[1]], o.max, true);
    if (k > 2.5) for (const e of I.inner) box(e);
  }
  for (const t of things) {
    if (k < t.from) continue;
    for (const s of t.shapes) {
      if (s[0] === 'rect') put(s[1][0], s[1][1], false);
      else if (s[0] === 'pile') put(s[1][0], s[1][1], true);
      else if (s[0] === 'line') { for (let i = 1; i < s[1].length; i++) { const [a, b] = [s[1][i - 1], s[1][i]]; put([Math.min(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.max(a[1], b[1])], true); } } else put([s[1] - s[3], s[2] - s[3]], [s[1] + s[3], s[2] + s[3]], true);
    }
  }
  return out;
}

/**
 * The steps that draw a rectangle of the site: opts { g (a 2d context), k (css px per amah), x0, y1 (site coordinates of
 * the top left), w, h (css px), dpr, far (1: the Temple as one block … 0: its courts), parts (0: the Sanctuary as one plain block … 1: its own rooms), first (begin with a quick sketch), things (map/things.js), land
 * (ctx.landMap: the streets and houses round the Mount, where the scene has built them) } → [fn]
 */
export function planSteps(ctx, model, { g, k, x0, y1, w, h, dpr = 1, far = 0, parts = 1, things = [], land = null, first = false }) {
  const P = palette(), I = indexOf(ctx.site || {}), by = (id) => I.by[id];
  const X1 = x0 + w / k, Y0 = y1 - h / k;
  const x = (X) => (X - x0) * k, y = (Y) => (y1 - Y) * k;
  const vis = (b) => b.max[0] >= x0 && b.min[0] <= X1 && b.max[1] >= Y0 && b.min[1] <= y1;
  const rect = (b, fill, stroke, lw = 1) => {
    if (!b || !vis(b)) return;
    const l = x(b.min[0]), t = y(b.max[1]), ww = (b.max[0] - b.min[0]) * k, hh = (b.max[1] - b.min[1]) * k;
    if (fill) { g.fillStyle = fill; g.fillRect(l, t, ww, hh); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.strokeRect(l + 0.5 * lw, t + 0.5 * lw, Math.max(0, ww - lw), Math.max(0, hh - lw)); }
  };
  const box = (r) => r && { min: r[0], max: r[1] };
  const at = (a, fn) => { if (a <= 0.02) return; const was = g.globalAlpha; g.globalAlpha = a; fn(); g.globalAlpha = was; };
  const arrowUp = (u, v, heading, s) => {
    if (!Number.isFinite(heading)) return;
    g.save();
    g.translate(u, v); g.rotate((heading * Math.PI) / 180);
    g.beginPath(); g.moveTo(0, s); g.lineTo(0, -s); g.moveTo(-s * 0.5, -s * 0.45); g.lineTo(0, -s); g.lineTo(s * 0.5, -s * 0.45);
    g.strokeStyle = P.dark ? '#17140f' : '#fffdf8'; g.lineWidth = 5; g.stroke();
    g.strokeStyle = P.dark ? '#fbf4e4' : '#4a361c'; g.lineWidth = 2; g.stroke();
    g.restore();
  };
  const near = 1 - far; // the courts as areas
  const rooms = ramp(k, 1.5, 2.1), inner = ramp(k, 2, 3);

  const city = ({ houses: q, streets, plaza }) => {
    if (x0 > -4 && X1 < 504 && Y0 > -4 && y1 < 504) return; // nothing of it in sight
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = P.road;
    if (plaza) { g.fillStyle = P.road; g.fillRect(x(plaza.x0), y(plaza.y1), (plaza.x1 - plaza.x0) * k, (plaza.y1 - plaza.y0) * k); }
    for (const s of streets) {
      g.lineWidth = Math.max(2, s.half * 2 * k);
      g.beginPath();
      s.pts.forEach(([X, Y], i) => (i ? g.lineTo(x(X), y(Y)) : g.moveTo(x(X), y(Y))));
      g.stroke();
    }
    g.lineCap = 'butt'; g.lineJoin = 'miter';
    g.fillStyle = P.house;
    g.beginPath();
    for (let i = 0; i < q.length; i += 8) {
      if (q[i] < x0 - 20 || q[i] > X1 + 20 || q[i + 1] < Y0 - 20 || q[i + 1] > y1 + 20) continue;
      g.moveTo(x(q[i]), y(q[i + 1])); g.lineTo(x(q[i + 2]), y(q[i + 3])); g.lineTo(x(q[i + 4]), y(q[i + 5])); g.lineTo(x(q[i + 6]), y(q[i + 7])); g.closePath();
    }
    g.fill();
  };

  const ground = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = P.ground;
    g.fillRect(0, 0, w, h);
  };

  return [
    // ---- as the map opens: the Mount and the Temple on it, at once
    ...(first ? [() => { ground(); rect(by('mount.floor')?.box, P.floor(0)); rect(box(model.temple), P.block, P.wall, Math.max(1.5, 5 * k)); }] : []),
    // ---- the ground: city, Mount, colonnades, the way over the valley
    () => {
      ground();
      if (land) city(land);
    },
    () => {
      rect(by('context.parah-causeway')?.box, P.tone(0.16));
      for (const e of I.floors) if (e.id === 'mount.floor' || near > 0.02) at(e.id === 'mount.floor' ? 1 : near, () => rect(e.box, P.floor(e.box.max[2])));
      for (const e of I.stoas) {
        rect(e.box, P.shade(0.16));
        const p = e.params || {}, b = e.box, bay = p.bay || 10, a = ramp(k * bay, 12, 18);
        if (!a || !vis(b)) continue;
        const along = p.along || (b.max[0] - b.min[0] > b.max[1] - b.min[1] ? 'X' : 'Y'), rr = Math.max(1, 0.9 * k);
        g.globalAlpha = a;
        g.fillStyle = P.ink(0.4);
        g.beginPath();
        for (const off of p.columnRowsFromWall || []) {
          // the rows run parallel to the outer wall; the wall side is the box side on the Mount's edge
          const fixed = along === 'X' ? (b.min[1] <= 0.5 ? b.min[1] + off : b.max[1] - off) : (b.min[0] <= 0.5 ? b.min[0] + off : b.max[0] - off);
          const v0 = along === 'X' ? Math.max(b.min[0], x0) : Math.max(b.min[1], Y0), v1 = along === 'X' ? Math.min(b.max[0], X1) : Math.min(b.max[1], y1), s0 = along === 'X' ? b.min[0] : b.min[1];
          if (along === 'X' ? fixed < Y0 - 2 || fixed > y1 + 2 : fixed < x0 - 2 || fixed > X1 + 2) continue;
          for (let v = s0 + bay * Math.max(1, Math.floor((v0 - s0) / bay)); v < v1 + 2 && v < (along === 'X' ? b.max[0] : b.max[1]); v += bay) {
            if ((p.gateGaps || []).some(([s, t]) => v > s - 1 && v < t + 1)) continue;
            const cx = x(along === 'X' ? v : fixed), cy = y(along === 'X' ? fixed : v);
            g.moveTo(cx + rr, cy); g.arc(cx, cy, rr, 0, Math.PI * 2);
          }
        }
        g.fill();
        g.globalAlpha = 1;
      }
      // the low fence round the courts
      const s = by('mount.soreg'), path = s?.params?.path;
      if (path?.length) at(0.35 + 0.65 * ramp(k, 1, 2), () => {
        g.strokeStyle = P.gold(0.6); g.lineWidth = Math.max(1, 0.4 * k);
        g.beginPath();
        path.forEach(([X, Y], i) => (i ? g.lineTo(x(X), y(Y)) : g.moveTo(x(X), y(Y))));
        if (s.params.closed) g.closePath();
        g.stroke();
      });
      if (far > 0.02) at(far, () => rect(box(model.temple), P.block, P.wall, Math.max(1.5, 5 * k)));
    },
    // ---- the courts and the Sanctuary's own parts
    () => at(near, () => {
      if (parts < 1) {
        const b = blockOf(I), T = [[b.body[0][0], b.body[0][1]], [b.front[0][0], b.body[0][1]], [b.front[0][0], b.front[0][1]], [b.front[1][0], b.front[0][1]], [b.front[1][0], b.front[1][1]], [b.front[0][0], b.front[1][1]], [b.front[0][0], b.body[1][1]], [b.body[0][0], b.body[1][1]]];
        g.beginPath(); T.forEach(([X, Y], i) => (i ? g.lineTo(x(X), y(Y)) : g.moveTo(x(X), y(Y)))); g.closePath();
        g.fillStyle = P.holy; g.fill(); g.strokeStyle = P.wall2; g.lineWidth = Math.max(1.5, 4 * k); g.lineJoin = 'miter'; g.stroke();
      }
      for (const [id, f] of [['azarah.ezrat-yisrael', P.tone(0.1)], ['azarah.ezrat-kohanim', P.tone(0.2)], ['heichal.otem', P.tone(0.14)], ['heichal.ulam', P.gold(0.12)], ['heichal.chalifot.n', P.gold(0.05)], ['heichal.chalifot.s', P.gold(0.05)],
        ['heichal.kodesh', P.gold(0.24)], ['heichal.amah-traksin', P.gold(0.4)], ['heichal.khk', P.gold(0.42)]]) at(near * (id.startsWith('heichal.') && id !== 'heichal.otem' ? parts : 1), () => rect(by(id)?.box, f));
    }),
    // ---- rooms: outlines until they are the subject
    () => at(near, () => {
      for (const e of I.rooms) {
        if (SANCTUARY.test(e.id) && parts < 0.5) continue;
        const own = SANCTUARY.test(e.id) ? inner : rooms;
        rect(e.box, own > 0.02 ? P.tone(0.24 * own) : null, P.ink(0.26 + 0.22 * own));
      }
      if (inner) for (const e of I.inner) rect(e.box, null, P.ink(0.4 * inner));
    }),
    // ---- stairs and ramps: plain blocks, their steps when a step is at least 6 px deep
    () => at(near, () => {
      for (const e of I.ramps) rect(e.box, P.tone(0.24), P.ink(0.4));
      for (const e of I.stairs) {
        const p = e.params || {}, b = e.box;
        if (!vis(b)) continue;
        const run = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1]);
        if (p.form === 'semicircle-east' && p.center) {
          const radii = (p.stepRadii || []).map((s) => s.rOuter), out = Math.max(p.outerRadius || 10, ...radii);
          const cx = x(p.center[0]), cy = y(p.center[1]), a = ramp((out / Math.max(1, radii.length)) * k, 5.5, 8);
          g.fillStyle = P.tone(0.2); g.strokeStyle = P.ink(0.36); g.lineWidth = 1;
          g.beginPath(); g.arc(cx, cy, out * k, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill(); g.stroke();
          if (a) { g.globalAlpha = near * a; g.beginPath(); for (const r of radii) { g.moveTo(cx, cy - r * k); g.arc(cx, cy, r * k, -Math.PI / 2, Math.PI / 2); } g.stroke(); g.globalAlpha = near; }
          continue;
        }
        rect(b, P.tone(0.2), P.ink(0.3));
        const n = p.steps || 0, ew = p.ascentHeading === 90 || p.ascentHeading === 270, len = ew ? b.max[0] - b.min[0] : p.ascentHeading === 0 || p.ascentHeading === 180 ? b.max[1] - b.min[1] : run;
        const a = n > 1 ? ramp((len / n) * k, 5.5, 8) : 0;
        if (!a) continue;
        g.globalAlpha = near * a; g.strokeStyle = P.ink(0.4); g.lineWidth = 1;
        g.beginPath();
        for (let i = 1; i < n; i++) {
          if (ew) { const u = Math.round(x(b.min[0] + (len * i) / n)) + 0.5; g.moveTo(u, y(b.min[1])); g.lineTo(u, y(b.max[1])); } else { const v = Math.round(y(b.min[1] + (len * i) / n)) + 0.5; g.moveTo(x(b.min[0]), v); g.lineTo(x(b.max[0]), v); }
        }
        g.stroke();
        g.globalAlpha = near;
        // which way it goes up
        const wide = (ew ? b.max[1] - b.min[1] : b.max[0] - b.min[0]) * k;
        if (len * k > 26 && wide > 30) arrowUp(x(b.min[0] + (b.max[0] - b.min[0]) * (ew ? 0.5 : 0.2)), y(b.min[1] + (b.max[1] - b.min[1]) * (ew ? 0.8 : 0.5)), p.ascentHeading, Math.min(16, len * k * 0.32));
      }
    }),
    // ---- the altar and the washbasin
    () => at(near, () => {
      rect(by('altar.yesod')?.box, P.altar(0.45), P.ink(0.5));
      const top = by('altar.top')?.box;
      if (top && vis(top)) {
        rect(top, P.altar(0.75), P.ink(0.4));
      }
      // (nearer, each fire has its own pile)
      const f = 1 - ramp(k, 2.8, 3.4);
      if (top && vis(top) && f) {
        g.globalAlpha = near * f;
        const c = by('altar.maarachah-area')?.box || top, cx = x((c.min[0] + c.max[0]) / 2), cy = y((c.min[1] + c.max[1]) / 2), r = Math.max(4, 7 * k);
        const glow = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        glow.addColorStop(0, 'rgba(255,170,80,.85)'); glow.addColorStop(1, 'rgba(255,120,40,0)');
        g.fillStyle = glow; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
        g.globalAlpha = near;
      }
      const b = by('altar.kiyor')?.box;
      if (b && vis(b)) { g.fillStyle = P.water; g.beginPath(); g.arc(x((b.min[0] + b.max[0]) / 2), y((b.min[1] + b.max[1]) / 2), Math.max(2.5, ((b.max[0] - b.min[0]) / 2) * k), 0, Math.PI * 2); g.fill(); }
    }),
    // ---- walls, then the ways through them
    () => {
      for (const e of I.walls) at(e.id.startsWith('mount.') ? 1 : SANCTUARY.test(e.id) ? near * parts : near, () => rect(e.box, SANCTUARY.test(e.id) ? P.wall2 : P.wall));
      // Beit HaMoked stands across the court's wall: its own walls and floor in place of that stretch
      const m = by('azarah.moked.hall'), inn = m?.params?.interior;
      if (inn) at(near, () => {
        rect(m.box, P.wall2);
        rect(inn, P.floor(m.params.floorZ));
        rect(inn, P.tone(0.24 * rooms));
        if (inner) for (const e of I.inner) rect(e.box, null, P.ink(0.4 * inner));
      });
      at(rooms * near, () => { for (const e of I.doors) if (parts > 0.5 || !SANCTUARY.test(e.id)) rect(e.box, P.open); });
      for (const e of I.gates) if (parts > 0.5 || !SANCTUARY.test(e.id)) at(e.id.startsWith('mount.') ? 1 : Math.max(near, 0.7), () => rect(e.box, P.gate));
      at(inner * near, () => { for (const id of ['heichal.parochet.outer', 'heichal.parochet.inner']) rect(by(id)?.box, P.curtain); });
    },
    // ---- furniture and vessels
    () => at(near, () => {
      const C = P.thing;
      for (const t of things) {
        const a = ramp(k, t.from * 0.9, t.from * 1.15), m = t.main;
        if (!a || m[1][0] < x0 - 34 || m[0][0] > X1 + 34 || m[1][1] < Y0 - 34 || m[0][1] > y1 + 34) continue;
        g.globalAlpha = near * a;
        g.lineWidth = 1;
        for (const s of t.shapes) {
          if (s[0] === 'rect') rect(box(s[1]), C[s[2]], s[3] && C[s[3]]);
          else if (s[0] === 'pile') {
            const [a0, b0] = s[1], l = x(a0[0]), tt = y(b0[1]), ww = (b0[0] - a0[0]) * k, hh = (b0[1] - a0[1]) * k, n = Math.max(2, Math.round(ww / Math.max(5, 0.7 * k)));
            g.fillStyle = C.wood; g.fillRect(l, tt, ww, hh);
            g.strokeStyle = C.dark; g.beginPath();
            for (let i = 0; i <= n; i++) { const u = l + (ww * i) / n; g.moveTo(u, tt); g.lineTo(u, tt + hh); }
            g.stroke();
            const rr = Math.max(ww, hh) * 0.75, glow = g.createRadialGradient(l + ww / 2, tt + hh / 2, 0, l + ww / 2, tt + hh / 2, rr);
            glow.addColorStop(0, 'rgba(255,196,84,.95)'); glow.addColorStop(0.45, 'rgba(245,130,30,.75)'); glow.addColorStop(1, 'rgba(240,110,20,0)');
            g.fillStyle = glow; g.fillRect(l - rr, tt - rr, ww + 2 * rr, hh + 2 * rr);
          } else if (s[0] === 'line') {
            g.strokeStyle = C[s[2]]; g.lineWidth = Math.max(1.6, s[3] * k);
            g.beginPath(); s[1].forEach(([X, Y], i) => (i ? g.lineTo(x(X), y(Y)) : g.moveTo(x(X), y(Y)))); g.stroke();
          } else {
            g.beginPath(); g.arc(x(s[1]), y(s[2]), Math.max(1, s[3] * k), 0, Math.PI * 2);
            if (s[0] === 'ring') { g.strokeStyle = C[s[4]]; g.lineWidth = Math.max(1.4, 0.16 * k); g.stroke(); continue; }
            if (s[4]) { g.fillStyle = C[s[4]]; g.fill(); }
            if (s[5]) { g.strokeStyle = C[s[5]]; g.lineWidth = 1; g.stroke(); }
          }
        }
      }
    }),
    // ---- storeys above (dashed) and below (dotted), close up
    () => {
      const a = ramp(k, 4, 5.5);
      if (a) at(a * near, () => {
        g.save();
        for (const z of model.stacked) {
          if (z.level === 'roof' || z.standless) continue; // (they coincide with the building beneath)
          const below = z.level === 'below';
          g.setLineDash(below ? [1.5, 5] : [7, 5]);
          g.lineWidth = below ? 1.8 : 1.1;
          g.strokeStyle = below ? P.below : P.ink(0.5);
          for (const b of z.boxes) if (vis(box(b))) g.strokeRect(x(b[0][0]) + 0.5, y(b[1][1]) + 0.5, Math.max(1, (b[1][0] - b[0][0]) * k - 1), Math.max(1, (b[1][1] - b[0][1]) * k - 1));
        }
        g.restore();
      });
    },
  ];
}
